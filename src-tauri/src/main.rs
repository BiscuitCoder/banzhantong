#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod files;
mod settings;
mod store;
#[cfg(test)]
mod tests;
mod tools;
mod watermark;
use anyhow::Result;
use serde_json::Value;
use std::sync::Mutex;
use store::Library;
use tauri::{http::Response, Manager};

fn run(app: &tauri::AppHandle, method: &str, url: &str, b: &Value) -> Result<Value> {
    let state = app.state::<Mutex<Library>>();
    let parts: Vec<_> = url.split('/').collect();
    match (method, parts.as_slice()) {
        ("POST", ["albums", id, action @ ("folder" | "files" | "export")]) => {
            let dialog = rfd::FileDialog::new();
            if *action == "files" {
                let Some(paths) = dialog
                    .add_filter("所有支持的文件", files::SUPPORTED_EXTENSIONS)
                    .add_filter("图片", files::IMAGE_EXTENSIONS)
                    .pick_files()
                else {
                    return Ok(Value::Null);
                };
                return state.lock().unwrap().open_sources(id, paths);
            }
            if *action == "export" {
                let name = state.lock().unwrap().default_export_name(id)?;
                let Some(path) = dialog
                    .set_title("保存归档文件夹")
                    .set_file_name(name)
                    .save_file()
                else {
                    return Ok(Value::Null);
                };
                return state.lock().unwrap().export(id, &path);
            }
            let Some(path) = dialog.set_title("选择照片文件夹").pick_folder() else {
                return Ok(Value::Null);
            };
            state.lock().unwrap().open_sources(id, vec![path])
        }
        ("GET", ["hardware"]) => {
            // An x64 build can also run under Rosetta on Apple Silicon.
            #[cfg(all(target_os = "macos", target_arch = "x86_64"))]
            let intel_mac = !std::process::Command::new("/usr/sbin/sysctl")
                .args(["-n", "hw.optional.arm64"])
                .output()
                .is_ok_and(|out| out.stdout.starts_with(b"1"));
            #[cfg(not(all(target_os = "macos", target_arch = "x86_64")))]
            let intel_mac = false;
            let threads = std::thread::available_parallelism().ok().map(|n| n.get());
            Ok(serde_json::json!({"intelMac": intel_mac, "threads": threads}))
        }
        ("POST", ["tools", "pick-folder"]) => {
            let title = b
                .get("title")
                .and_then(|v| v.as_str())
                .unwrap_or("选择文件夹");
            let Some(path) = rfd::FileDialog::new().set_title(title).pick_folder() else {
                return Ok(Value::Null);
            };
            Ok(serde_json::json!(path.to_string_lossy()))
        }
        ("POST", ["tools", "open-folder"]) => {
            let path = b
                .get("path")
                .and_then(|v| v.as_str())
                .ok_or_else(|| anyhow::anyhow!("缺少文件夹路径"))?;
            anyhow::ensure!(std::path::Path::new(path).is_dir(), "目录不存在或已被移动");
            #[cfg(windows)]
            std::process::Command::new("explorer.exe")
                .arg(path)
                .spawn()?;
            #[cfg(not(windows))]
            std::process::Command::new("open").arg(path).spawn()?;
            Ok(Value::Null)
        }
        ("POST", ["external", "open"]) => {
            let url = b
                .get("url")
                .and_then(|v| v.as_str())
                .ok_or_else(|| anyhow::anyhow!("缺少链接地址"))?;
            anyhow::ensure!(
                url.starts_with("https://")
                    && !url.chars().any(|c| c.is_control() || c.is_whitespace()),
                "仅支持打开安全的 https 链接"
            );
            #[cfg(windows)]
            std::process::Command::new("cmd")
                .args(["/C", "start", "", url])
                .spawn()?;
            #[cfg(not(windows))]
            std::process::Command::new("open").arg(url).spawn()?;
            Ok(Value::Null)
        }
        _ => state.lock().unwrap().handle(method, url, b),
    }
}
#[tauri::command]
async fn album(
    app: tauri::AppHandle,
    method: String,
    url: String,
    body: Value,
) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        run(&app, &method, &url, &body).map_err(|e| format!("{e:#}"))
    })
    .await
    .map_err(|e| e.to_string())?
}
fn main() {
    tauri::Builder::default()
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    api.prevent_close();
                    if let Err(err) = window.minimize() {
                        eprintln!("无法最小化主窗口: {err}");
                    }
                }
            }
        })
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .register_asynchronous_uri_scheme_protocol("photo", move |ctx, req, responder| {
            let app = ctx.app_handle().clone();
            tauri::async_runtime::spawn_blocking(move || {
                let raw = req.uri().path().trim_start_matches('/');
                let parts: Vec<&str> = raw.split('_').collect();
                let id = parts.first().copied().unwrap_or("");
                let is_thumb = parts.last().copied() == Some("thumb");
                let version = parts
                    .get(1)
                    .copied()
                    .filter(|v| !v.is_empty() && *v != "source" && *v != "thumb");
                let (path, root) = {
                    let state = app.state::<Mutex<Library>>();
                    let lib = state.lock().unwrap();
                    (lib.image_path(id), lib.root.clone())
                };
                // Release the catalog lock before disk I/O and image decoding.
                if let Ok(p) = path {
                    if is_thumb {
                        if files::is_svg_path(&p) {
                            if let Ok(bytes) = files::read(&p) {
                                responder.respond(
                                    Response::builder()
                                        .header("Content-Type", "image/svg+xml")
                                        .header("Cache-Control", "public, max-age=31536000, immutable")
                                        .body(bytes)
                                        .unwrap(),
                                );
                                return;
                            }
                        } else if let Ok(bytes) = files::ensure_thumbnail(&root, id, version, &p) {
                            responder.respond(
                                Response::builder()
                                    .header("Content-Type", "image/jpeg")
                                    .header("Cache-Control", "public, max-age=31536000, immutable")
                                    .body(bytes)
                                    .unwrap(),
                            );
                            return;
                        } else if files::is_browser_native_image(&p) {
                            if let Ok(bytes) = files::read(&p) {
                                let mime = files::mime_for_path(&p, &bytes);
                                responder.respond(
                                    Response::builder()
                                        .header("Content-Type", mime)
                                        .header("Cache-Control", "public, max-age=31536000, immutable")
                                        .body(bytes)
                                        .unwrap(),
                                );
                                return;
                            }
                        }
                    } else if files::is_browser_native_image(&p) {
                        if let Ok(bytes) = files::read(&p) {
                            let mime = files::mime_for_path(&p, &bytes);
                            responder.respond(
                                Response::builder()
                                    .header("Content-Type", mime)
                                    .header("Cache-Control", "public, max-age=31536000, immutable")
                                    .body(bytes)
                                    .unwrap(),
                            );
                            return;
                        }
                    } else if let Ok(bytes) = files::ensure_display_preview(&root, id, version, &p) {
                        responder.respond(
                            Response::builder()
                                .header("Content-Type", "image/jpeg")
                                .header("Cache-Control", "public, max-age=31536000, immutable")
                                .body(bytes)
                                .unwrap(),
                        );
                        return;
                    }
                }
                responder.respond(
                    Response::builder()
                        .status(404)
                        .body(Vec::<u8>::new())
                        .unwrap(),
                );
            });
        })
        .setup(|app| {
            app.manage(Mutex::new(Library::open(app.path().app_local_data_dir()?)?));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![album])
        .run(tauri::generate_context!())
        .expect("照片分分启动失败");
}
