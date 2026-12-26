use crate::files::{decode, is_image_path, is_supported_extension};
use crate::store::Library;
use anyhow::{bail, ensure, Context, Result};
use image::{
    codecs::jpeg::JpegEncoder, codecs::png::PngEncoder, codecs::webp::WebPEncoder,
    imageops::FilterType, DynamicImage, ExtendedColorType, ImageEncoder,
};
use serde_json::{json, Value};
use std::{
    collections::HashSet,
    fs,
    path::{Path, PathBuf},
};

fn validate_file_name(name: &str) -> Result<String> {
    let trimmed = name.trim();
    ensure!(!trimmed.is_empty(), "文件名不能为空");
    ensure!(trimmed.chars().count() <= 180, "文件名过长");
    ensure!(
        trimmed != "." && trimmed != "..",
        "文件名不能为 . 或 .."
    );
    ensure!(
        !trimmed
            .chars()
            .any(|c| c.is_control() || "<>:\"/\\|?*".contains(c)),
        "文件名包含非法字符"
    );
    ensure!(!trimmed.ends_with('.') && !trimmed.ends_with(' '), "文件名不能以空格或句点结尾");
    Ok(trimmed.to_owned())
}

fn unique_dest_path(dir: &Path, file_name: &str) -> PathBuf {
    let candidate = dir.join(file_name);
    if !candidate.exists() {
        return candidate;
    }
    let path = Path::new(file_name);
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or(file_name);
    let ext = path.extension().and_then(|s| s.to_str());
    for i in 1..10_000 {
        let name = match ext {
            Some(e) if !e.is_empty() => format!("{stem}_{i}.{e}"),
            _ => format!("{stem}_{i}"),
        };
        let next = dir.join(name);
        if !next.exists() {
            return next;
        }
    }
    dir.join(format!(
        "{}_{}",
        stem,
        chrono::Local::now().timestamp_millis()
    ))
}

pub fn scan_folder(dir: &Path) -> Result<Value> {
    ensure!(dir.is_dir(), "请选择有效的本地文件夹");
    let mut files = Vec::new();
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        let path = entry.path();
        let meta = match entry.metadata() {
            Ok(m) if m.is_file() => m,
            _ => continue,
        };
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with('.') {
            continue;
        }
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|s| s.to_ascii_lowercase())
            .unwrap_or_default();
        if !is_supported_extension(&ext) {
            continue;
        }
        files.push(json!({
            "path": path.to_string_lossy(),
            "name": name,
            "ext": ext,
            "size": meta.len(),
            "isImage": is_image_path(&path),
        }));
    }
    files.sort_by(|a, b| {
        a["name"]
            .as_str()
            .unwrap_or("")
            .cmp(b["name"].as_str().unwrap_or(""))
    });
    Ok(json!({ "dir": dir.to_string_lossy(), "files": files }))
}

fn load_image_for_convert(source: &Path) -> Result<DynamicImage> {
    ensure!(source.is_file(), "找不到源文件");
    let meta = source.metadata()?;
    ensure!(meta.len() > 0, "源文件为空");
    ensure!(meta.len() <= crate::files::MAX_IMAGE_BYTES, "文件超过 500 MB");
    let bytes = fs::read(source)?;
    if let Ok(img) = decode(&bytes) {
        return Ok(img);
    }
    #[cfg(target_os = "macos")]
    {
        let ext = source
            .extension()
            .and_then(|e| e.to_str())
            .map(|s| s.to_ascii_lowercase())
            .unwrap_or_default();
        if matches!(ext.as_str(), "heic" | "heif" | "hif" | "avif" | "dng" | "cr2" | "cr3" | "nef" | "arw") {
            let tmp_png = std::env::temp_dir().join(format!(
                "zpf-conv-{}-{}.png",
                std::process::id(),
                chrono::Local::now().timestamp_nanos_opt().unwrap_or_default()
            ));
            let ok = std::process::Command::new("/usr/bin/sips")
                .args(["-s", "format", "png"])
                .arg(source)
                .args(["--out"])
                .arg(&tmp_png)
                .output()
                .is_ok_and(|o| o.status.success() && tmp_png.is_file());
            if ok {
                let png_bytes = fs::read(&tmp_png);
                let _ = fs::remove_file(&tmp_png);
                if let Ok(data) = png_bytes {
                    return decode(&data);
                }
            }
            let _ = fs::remove_file(&tmp_png);
        }
    }
    bail!("无法解码该图像文件")
}

fn encode_image(img: &DynamicImage, format: &str, quality: u8) -> Result<Vec<u8>> {
    let mut out = Vec::new();
    match format {
        "jpg" => {
            let rgb = img.to_rgb8();
            JpegEncoder::new_with_quality(&mut out, quality.clamp(40, 100)).encode_image(&rgb)?;
        }
        "png" => {
            let rgba = img.to_rgba8();
            PngEncoder::new(&mut out).write_image(
                rgba.as_raw(),
                rgba.width(),
                rgba.height(),
                ExtendedColorType::Rgba8,
            )?;
        }
        "webp" => {
            let rgba = img.to_rgba8();
            WebPEncoder::new_lossless(&mut out).write_image(
                rgba.as_raw(),
                rgba.width(),
                rgba.height(),
                ExtendedColorType::Rgba8,
            )?;
        }
        _ => bail!("不支持的目标格式：{format}"),
    }
    Ok(out)
}

impl Library {
    pub fn batch_rename(&mut self, b: &Value) -> Result<Value> {
        let mode = b["mode"].as_str().unwrap_or("copy");
        ensure!(mode == "copy" || mode == "inplace", "不支持的重命名模式");
        let album_id = b["albumId"].as_str().filter(|s| !s.is_empty());
        let entries = b["entries"].as_array().context("请选择需要重命名的文件")?;
        ensure!(!entries.is_empty(), "请至少选择一个文件");

        let copy_dir = if mode == "copy" {
            let dir = b["outputDir"]
                .as_str()
                .filter(|s| !s.is_empty())
                .context("请选择输出文件夹")?;
            let path = PathBuf::from(dir);
            fs::create_dir_all(&path)?;
            Some(path)
        } else {
            None
        };

        struct Plan {
            photo_id: Option<String>,
            src: PathBuf,
            dest: PathBuf,
            new_name: String,
        }

        let mut plans = Vec::with_capacity(entries.len());
        let mut seen_dest = HashSet::new();
        let mut failures = Vec::new();

        for item in entries {
            let photo_id = item["photoId"].as_str().filter(|s| !s.is_empty()).map(str::to_owned);
            let raw_name = item["newName"].as_str().unwrap_or("");
            let new_name = match validate_file_name(raw_name) {
                Ok(n) => n,
                Err(e) => {
                    failures.push(json!({ "name": raw_name, "error": e.to_string() }));
                    continue;
                }
            };
            let src = if let Some(pid) = photo_id.as_deref() {
                match self.source_path(pid) {
                    Ok(p) => p,
                    Err(e) => {
                        failures.push(json!({ "name": new_name, "error": e.to_string() }));
                        continue;
                    }
                }
            } else {
                let p = item["sourcePath"].as_str().unwrap_or("");
                PathBuf::from(p)
            };
            if !src.is_file() {
                failures.push(json!({ "name": new_name, "error": "找不到源文件" }));
                continue;
            }
            let dest = match &copy_dir {
                Some(dir) => dir.join(&new_name),
                None => src.parent().context("无法确定文件目录")?.join(&new_name),
            };
            let key = dest.to_string_lossy().to_lowercase();
            if !seen_dest.insert(key) {
                failures.push(json!({ "name": new_name, "error": "批次内存在重名冲突" }));
                continue;
            }
            plans.push(Plan {
                photo_id,
                src,
                dest,
                new_name,
            });
        }

        if mode == "copy" {
            let mut succeeded = 0usize;
            for plan in plans {
                let target = unique_dest_path(plan.dest.parent().unwrap(), &plan.new_name);
                match fs::copy(&plan.src, &target) {
                    Ok(_) => succeeded += 1,
                    Err(e) => failures.push(json!({ "name": plan.new_name, "error": e.to_string() })),
                }
            }
            return Ok(json!({
                "succeeded": succeeded,
                "failed": failures.len(),
                "failures": failures,
                "outputDir": copy_dir.map(|d| d.to_string_lossy().to_string()),
            }));
        }

        // In-place rename: reject collisions with unrelated existing files, then use two-phase temp rename
        // so case-only renames and swapped filenames succeed safely.
        let src_keys: HashSet<String> = plans
            .iter()
            .map(|p| p.src.to_string_lossy().to_lowercase())
            .collect();
        let mut safe_plans = Vec::new();
        for plan in plans {
            let dest_key = plan.dest.to_string_lossy().to_lowercase();
            if plan.dest.exists() && !src_keys.contains(&dest_key) {
                failures.push(json!({ "name": plan.new_name, "error": "目标目录已存在同名文件" }));
                continue;
            }
            safe_plans.push(plan);
        }

        let mut staged: Vec<(Plan, PathBuf)> = Vec::new();
        let stamp = chrono::Local::now().timestamp_nanos_opt().unwrap_or_default();
        for (idx, plan) in safe_plans.into_iter().enumerate() {
            if plan.src == plan.dest {
                staged.push((plan, PathBuf::new()));
                continue;
            }
            let tmp = plan
                .src
                .parent()
                .unwrap()
                .join(format!(".zpf-rename-{stamp}-{idx}.tmp"));
            match fs::rename(&plan.src, &tmp) {
                Ok(()) => staged.push((plan, tmp)),
                Err(e) => failures.push(json!({ "name": plan.new_name, "error": e.to_string() })),
            }
        }

        let mut completed: Vec<Plan> = Vec::new();
        for (plan, tmp) in staged {
            if tmp.as_os_str().is_empty() {
                completed.push(plan);
                continue;
            }
            match fs::rename(&tmp, &plan.dest) {
                Ok(()) => completed.push(plan),
                Err(e) => {
                    let _ = fs::rename(&tmp, &plan.src);
                    failures.push(json!({ "name": plan.new_name, "error": e.to_string() }));
                }
            }
        }

        // Sync SQLite paths & names using a two-phase update so swapped renames
        // satisfy UNIQUE(album, path) on `listing`.
        if let Some(album) = album_id {
            let tx = self.db.transaction()?;
            for (idx, plan) in completed.iter().enumerate() {
                if let Some(pid) = plan.photo_id.as_deref() {
                    let tmp_key = format!("__zpf_swap_{stamp}_{idx}");
                    tx.execute(
                        "UPDATE listing SET path=? WHERE album=? AND id=?",
                        [tmp_key.as_str(), album, pid],
                    )?;
                }
            }
            for plan in &completed {
                if let Some(pid) = plan.photo_id.as_deref() {
                    let dest_str = plan.dest.to_string_lossy();
                    tx.execute(
                        "UPDATE photos SET path=?, name=? WHERE album=? AND id=?",
                        [dest_str.as_ref(), plan.new_name.as_str(), album, pid],
                    )?;
                    tx.execute(
                        "UPDATE listing SET path=?, name=? WHERE album=? AND id=?",
                        [dest_str.as_ref(), plan.new_name.as_str(), album, pid],
                    )?;
                }
            }
            tx.commit()?;
        }

        let first_dir = completed
            .first()
            .and_then(|p| p.dest.parent())
            .map(|d| d.to_string_lossy().to_string());
        Ok(json!({
            "succeeded": completed.len(),
            "failed": failures.len(),
            "failures": failures,
            "outputDir": first_dir,
        }))
    }

    pub fn batch_convert(&self, b: &Value) -> Result<Value> {
        let format = b["format"].as_str().unwrap_or("jpg").to_ascii_lowercase();
        ensure!(
            matches!(format.as_str(), "jpg" | "png" | "webp"),
            "仅支持转换为 JPG、PNG 或 WebP"
        );
        let quality = b["quality"].as_u64().unwrap_or(85).clamp(40, 100) as u8;
        let max_edge = b["maxEdge"].as_u64().unwrap_or(0) as u32;
        let output_dir = b["outputDir"]
            .as_str()
            .filter(|s| !s.is_empty())
            .context("请选择输出文件夹")?;
        let out_root = PathBuf::from(output_dir);
        fs::create_dir_all(&out_root)?;

        let entries = b["entries"].as_array().context("请选择需要转换的图片")?;
        ensure!(!entries.is_empty(), "请至少选择一张图片");

        let mut succeeded = 0usize;
        let mut input_bytes = 0u64;
        let mut output_bytes = 0u64;
        let mut failures = Vec::new();

        for item in entries {
            let src = if let Some(pid) = item["photoId"].as_str().filter(|s| !s.is_empty()) {
                match self.source_path(pid) {
                    Ok(p) => p,
                    Err(e) => {
                        failures.push(json!({ "name": item["name"], "error": e.to_string() }));
                        continue;
                    }
                }
            } else {
                PathBuf::from(item["sourcePath"].as_str().unwrap_or(""))
            };
            let display_name = item["name"]
                .as_str()
                .filter(|s| !s.is_empty())
                .map(str::to_owned)
                .unwrap_or_else(|| {
                    src.file_name()
                        .and_then(|n| n.to_str())
                        .unwrap_or("image")
                        .to_owned()
                });
            let stem = Path::new(&display_name)
                .file_stem()
                .and_then(|s| s.to_str())
                .filter(|s| !s.is_empty())
                .unwrap_or("image");
            let result = (|| -> Result<(u64, u64)> {
                let in_len = src.metadata()?.len();
                let mut img = load_image_for_convert(&src)?;
                if max_edge > 0 && img.width().max(img.height()) > max_edge {
                    img = img.resize(max_edge, max_edge, FilterType::Lanczos3);
                }
                let encoded = encode_image(&img, &format, quality)?;
                let target_name = validate_file_name(&format!("{stem}.{format}"))?;
                let dest = unique_dest_path(&out_root, &target_name);
                fs::write(&dest, &encoded)?;
                Ok((in_len, encoded.len() as u64))
            })();
            match result {
                Ok((in_len, out_len)) => {
                    succeeded += 1;
                    input_bytes += in_len;
                    output_bytes += out_len;
                }
                Err(e) => failures.push(json!({ "name": display_name, "error": e.to_string() })),
            }
        }

        Ok(json!({
            "succeeded": succeeded,
            "failed": failures.len(),
            "failures": failures,
            "inputBytes": input_bytes,
            "outputBytes": output_bytes,
            "outputDir": out_root.to_string_lossy(),
        }))
    }
}
