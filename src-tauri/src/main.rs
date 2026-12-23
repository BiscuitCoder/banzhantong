#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod files;
mod store;
use anyhow::{ensure, Context, Result};
use serde_json::{json, Value};
use std::{fs, path::PathBuf, sync::Mutex};
use store::Library;
use tauri::{
    http::Response,
    ipc::{InvokeBody, Request},
    Manager, State,
};

struct Desktop {
    db: Mutex<Library>,
    selected: Mutex<Option<PathBuf>>,
    root: PathBuf,
}

impl Desktop {
    fn run(&self, method: &str, url: &str, body: &Value) -> Result<Value> {
        match (method, url) {
            ("GET", "choose-directory") => {
                let path = rfd::FileDialog::new()
                    .set_title("选择照片文件夹")
                    .pick_folder();
                if path.is_some() {
                    *self.selected.lock().unwrap() = path.clone();
                }
                Ok(json!(path))
            }
            ("POST", "albums") => {
                let dir = self
                    .selected
                    .lock()
                    .unwrap()
                    .clone()
                    .context("请先选择照片文件夹")?;
                ensure!(json!(dir) == body["directory"], "请重新选择照片文件夹");
                self.db
                    .lock()
                    .unwrap()
                    .import(&dir, body["name"].as_str().unwrap_or(""))
            }
            ("POST", s) if s.starts_with("albums/") && s.ends_with("/export") => {
                let Some(path) = rfd::FileDialog::new()
                    .set_title("选择归档保存位置")
                    .pick_folder()
                else {
                    return Ok(Value::Null);
                };
                self.db
                    .lock()
                    .unwrap()
                    .export(s.split('/').nth(1).unwrap(), &path)
            }
            _ => self.db.lock().unwrap().handle(method, url, body),
        }
    }
}

#[tauri::command]
async fn album(
    state: State<'_, Desktop>,
    method: String,
    url: String,
    body: Value,
) -> Result<Value, String> {
    state
        .run(&method, &url, &body)
        .map_err(|e| format!("{e:#}"))
}

#[tauri::command]
async fn upload(state: State<'_, Desktop>, request: Request<'_>) -> Result<Value, String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("无法读取照片".into());
    };
    let album = request
        .headers()
        .get("album-id")
        .and_then(|v| v.to_str().ok())
        .ok_or("未选择相册")?;
    let added = state
        .db
        .lock()
        .unwrap()
        .add(album, bytes, None)
        .map_err(|e| e.to_string())?;
    Ok(json!({"added":u8::from(added),"existing":u8::from(!added),"failures":[]}))
}

fn main() {
    let mut builder = tauri::Builder::default();
    for (scheme, folder) in [("photo", "originals"), ("thumb", "thumbnails")] {
        builder = builder.register_asynchronous_uri_scheme_protocol(
            scheme,
            move |ctx, req, responder| {
                let root = ctx.app_handle().state::<Desktop>().root.clone();
                tauri::async_runtime::spawn_blocking(move || {
                    let id = req.uri().path().trim_start_matches('/');
                    if id.len() == 64 && id.bytes().all(|b| b.is_ascii_hexdigit()) {
                        if let Ok(bytes) = fs::read(root.join(folder).join(id)) {
                            if let Ok(format) = image::guess_format(&bytes) {
                                responder.respond(
                                    Response::builder()
                                        .header("Content-Type", format.to_mime_type())
                                        .body(bytes)
                                        .unwrap(),
                                );
                                return;
                            }
                        }
                    }
                    responder.respond(
                        Response::builder()
                            .status(404)
                            .body(Vec::<u8>::new())
                            .unwrap(),
                    );
                });
            },
        );
    }
    builder
        .setup(|app| {
            let root = app.path().app_local_data_dir()?;
            app.manage(Desktop {
                db: Mutex::new(Library::open(root.clone())?),
                selected: Mutex::default(),
                root,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![album, upload])
        .run(tauri::generate_context!())
        .expect("客户端启动失败");
}
