use crate::store::Library;
use anyhow::{ensure, Context, Result};
use chrono::Local;
use image::{codecs::jpeg::JpegEncoder, DynamicImage, ImageDecoder, ImageReader};
use rusqlite::params;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::HashSet,
    fs,
    io::{Cursor, Write},
    path::{Path, PathBuf},
    sync::Mutex,
    thread,
};
use walkdir::WalkDir;

pub fn digest(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}
pub fn decode(bytes: &[u8]) -> Result<DynamicImage> {
    let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| -> Result<DynamicImage> {
        let mut reader = ImageReader::new(Cursor::new(bytes)).with_guessed_format()?;
        let mut limits = image::Limits::default();
        limits.max_image_width = Some(25_000);
        limits.max_image_height = Some(25_000);
        limits.max_alloc = Some(512 * 1024 * 1024);
        reader.limits(limits);
        let mut decoder = reader.into_decoder()?;
        let orientation = decoder.orientation()?;
        let mut img = DynamicImage::from_decoder(decoder)?;
        img.apply_orientation(orientation);
        Ok(img)
    }));
    match result {
        Ok(inner) => inner,
        Err(_) => anyhow::bail!("图片文件损坏或格式异常，无法安全解码"),
    }
}
pub const MAX_IMAGE_BYTES: u64 = 500 * 1024 * 1024;
const MAX_RUST_DECODE_BYTES: u64 = 100 * 1024 * 1024;

pub const IMAGE_EXTENSIONS: &[&str] = &[
    "jpg", "jpeg", "jpe", "jfif", "png", "apng", "webp", "gif", "bmp", "tif", "tiff", "ico",
    "icns", "svg", "heic", "heif", "hif", "avif", "jxl", "jp2", "tga", "dds", "qoi", "psd",
    "dng", "cr2", "cr3", "nef", "arw", "raf", "orf", "rw2", "pef", "srw", "rwl", "3fr", "iiq",
    "x3f",
];

#[allow(dead_code)]
pub const VIDEO_EXTENSIONS: &[&str] = &[
    "mp4", "mov", "m4v", "avi", "mkv", "webm", "wmv", "flv", "ts", "mts", "3gp",
];

pub const AUDIO_EXTENSIONS: &[&str] = &["mp3", "wav", "m4a", "aac", "flac", "ogg", "wma"];

#[allow(dead_code)]
pub const DOCUMENT_EXTENSIONS: &[&str] = &[
    "pdf", "doc", "docx", "rtf", "odt", "pages", "xls", "xlsx", "csv", "ods", "numbers", "ppt",
    "pptx", "odp", "key", "txt", "md", "markdown", "json", "xml", "html", "htm", "log", "epub",
];

pub const ARCHIVE_EXTENSIONS: &[&str] = &["zip", "rar", "7z", "tar", "gz", "bz2"];

pub const SUPPORTED_EXTENSIONS: &[&str] = &[
    // Images & RAW
    "jpg", "jpeg", "jpe", "jfif", "png", "apng", "webp", "gif", "bmp", "tif", "tiff", "ico",
    "icns", "svg", "heic", "heif", "hif", "avif", "jxl", "jp2", "tga", "dds", "qoi", "psd",
    "dng", "cr2", "cr3", "nef", "arw", "raf", "orf", "rw2", "pef", "srw", "rwl", "3fr", "iiq",
    "x3f",
    // Video
    "mp4", "mov", "m4v", "avi", "mkv", "webm", "wmv", "flv", "ts", "mts", "3gp",
    // Audio
    "mp3", "wav", "m4a", "aac", "flac", "ogg", "wma",
    // Documents
    "pdf", "doc", "docx", "rtf", "odt", "pages", "xls", "xlsx", "csv", "ods", "numbers", "ppt",
    "pptx", "odp", "key", "txt", "md", "markdown", "json", "xml", "html", "htm", "log", "epub",
    // Archives
    "zip", "rar", "7z", "tar", "gz", "bz2",
];

const BROWSER_NATIVE_IMAGE_EXTENSIONS: &[&str] = &[
    "jpg", "jpeg", "jpe", "jfif", "png", "apng", "webp", "gif", "bmp", "ico", "svg",
];

fn extension_lower(path: &Path) -> Option<String> {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
}

pub fn is_supported_extension(ext: &str) -> bool {
    let lower = ext.to_ascii_lowercase();
    SUPPORTED_EXTENSIONS.contains(&lower.as_str())
}

pub fn is_image_path(path: &Path) -> bool {
    extension_lower(path)
        .map(|e| IMAGE_EXTENSIONS.contains(&e.as_str()))
        .unwrap_or(false)
}

pub fn is_browser_native_image(path: &Path) -> bool {
    extension_lower(path)
        .map(|e| BROWSER_NATIVE_IMAGE_EXTENSIONS.contains(&e.as_str()))
        .unwrap_or(false)
}

pub fn is_svg_path(path: &Path) -> bool {
    extension_lower(path).as_deref() == Some("svg")
}

fn is_no_thumbnail_format(path: &Path) -> bool {
    extension_lower(path)
        .map(|e| AUDIO_EXTENSIONS.contains(&e.as_str()) || ARCHIVE_EXTENSIONS.contains(&e.as_str()))
        .unwrap_or(false)
}

const MANIFEST: &str = ".archive.json";
const LEGACY_MANIFEST: &str = "归档清单.json";

pub(crate) fn archive_manifest(dir: &Path) -> Option<PathBuf> {
    [MANIFEST, ".归档清单.json", LEGACY_MANIFEST]
        .into_iter()
        .map(|name| dir.join(name))
        .find(|path| path.is_file())
}

fn is_ignored_filename(name: &str) -> bool {
    name.starts_with('.')
        || name.eq_ignore_ascii_case("Thumbs.db")
        || name.eq_ignore_ascii_case("desktop.ini")
        || name == LEGACY_MANIFEST
}

pub fn mime_for_path(path: &Path, bytes: &[u8]) -> &'static str {
    if let Ok(format) = image::guess_format(bytes) {
        return format.to_mime_type();
    }
    match extension_lower(path).as_deref() {
        Some("svg") => "image/svg+xml",
        Some("ico") => "image/x-icon",
        Some("apng") => "image/apng",
        Some("heic") => "image/heic",
        Some("heif" | "hif") => "image/heif",
        Some("avif") => "image/avif",
        Some("tif" | "tiff") => "image/tiff",
        Some("bmp") => "image/bmp",
        Some("gif") => "image/gif",
        Some("webp") => "image/webp",
        Some("png") => "image/png",
        Some("jpg" | "jpeg" | "jpe" | "jfif") => "image/jpeg",
        _ => "application/octet-stream",
    }
}

pub fn read(path: &Path) -> Result<Vec<u8>> {
    ensure!(path.is_file(), "找不到源文件，请检查原目录");
    ensure!(path.metadata()?.len() <= MAX_IMAGE_BYTES, "文件超过 500 MB");
    Ok(fs::read(path)?)
}
pub fn reveal_in_folder(path: &Path) -> Result<()> {
    ensure!(path.is_file(), "找不到源文件，请检查原目录");
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("/usr/bin/open")
            .arg("-R")
            .arg(path)
            .spawn()
            .context("无法在访达中定位源文件")?;
    }
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        std::process::Command::new("explorer.exe")
            .raw_arg(format!("/select,\"{}\"", path.display()))
            .spawn()
            .context("无法在资源管理器中定位源文件")?;
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let dir = path.parent().context("找不到源文件目录")?;
        std::process::Command::new("xdg-open")
            .arg(dir)
            .spawn()
            .context("无法打开源文件目录")?;
    }
    Ok(())
}
pub fn thumb_path(root: &Path, id: &str, version: Option<&str>) -> PathBuf {
    let dir = root.join("thumb");
    match version.filter(|v| !v.is_empty() && *v != "source") {
        Some(v) => dir.join(format!("{id}_{v}.jpg")),
        None => dir.join(format!("{id}.jpg")),
    }
}
pub fn nothumb_path(root: &Path, id: &str, version: Option<&str>) -> PathBuf {
    let dir = root.join("thumb");
    match version.filter(|v| !v.is_empty() && *v != "source") {
        Some(v) => dir.join(format!("{id}_{v}.none")),
        None => dir.join(format!("{id}.none")),
    }
}
fn display_preview_path(root: &Path, id: &str, version: Option<&str>) -> PathBuf {
    let dir = root.join("thumb");
    match version.filter(|v| !v.is_empty() && *v != "source") {
        Some(v) => dir.join(format!("{id}_{v}_display.jpg")),
        None => dir.join(format!("{id}_display.jpg")),
    }
}
#[cfg(target_os = "macos")]
fn run_with_timeout(
    cmd: &mut std::process::Command,
    timeout: std::time::Duration,
) -> Result<std::process::ExitStatus> {
    let mut child = cmd
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()?;
    let deadline = std::time::Instant::now() + timeout;
    loop {
        if let Some(status) = child.try_wait()? {
            return Ok(status);
        }
        if std::time::Instant::now() >= deadline {
            let _ = child.kill();
            let _ = child.wait();
            anyhow::bail!("外部缩略图工具超时");
        }
        thread::sleep(std::time::Duration::from_millis(40));
    }
}
#[cfg(target_os = "macos")]
fn render_with_sips(source: &Path, dest: &Path, max_edge: u32, quality: u8) -> Result<Vec<u8>> {
    let thumb_dir = dest.parent().context("缩略图目录无效")?;
    fs::create_dir_all(thumb_dir)?;
    let tmp_path = thumb_dir.join(format!(
        "sips.{}.{:?}.jpg",
        std::process::id(),
        thread::current().id()
    ));
    let mut cmd = std::process::Command::new("/usr/bin/sips");
    cmd.args(["-s", "format", "jpeg", "-s", "formatOptions"])
        .arg(quality.to_string())
        .args(["-Z"])
        .arg(max_edge.to_string())
        .arg(source)
        .args(["--out"])
        .arg(&tmp_path);
    let status = match run_with_timeout(&mut cmd, std::time::Duration::from_secs(6)) {
        Ok(status) => status,
        Err(e) => {
            let _ = fs::remove_file(&tmp_path);
            return Err(e).context("无法调用 macOS sips 转换图片");
        }
    };
    if !status.success() {
        let _ = fs::remove_file(&tmp_path);
        anyhow::bail!("sips 转换失败");
    }
    let bytes = fs::read(&tmp_path)?;
    let _ = fs::rename(&tmp_path, dest);
    Ok(bytes)
}
#[cfg(target_os = "macos")]
fn render_with_quicklook(source: &Path, dest: &Path, max_edge: u32, quality: u8) -> Result<Vec<u8>> {
    let thumb_dir = dest.parent().context("缩略图目录无效")?;
    fs::create_dir_all(thumb_dir)?;
    let tmp_dir = thumb_dir.join(format!(
        "ql.{}.{:?}.{}",
        std::process::id(),
        thread::current().id(),
        chrono::Local::now().timestamp_nanos_opt().unwrap_or_default()
    ));
    fs::create_dir_all(&tmp_dir)?;
    let result = (|| -> Result<Vec<u8>> {
        let mut cmd = std::process::Command::new("/usr/bin/qlmanage");
        cmd.args(["-t", "-s"])
            .arg(max_edge.to_string())
            .args(["-o"])
            .arg(&tmp_dir)
            .arg(source);
        let status = run_with_timeout(&mut cmd, std::time::Duration::from_secs(6))
            .context("无法调用 macOS Quick Look 生成缩略图")?;
        ensure!(status.success(), "Quick Look 转换失败");
        let png_path = fs::read_dir(&tmp_dir)?
            .filter_map(|e| e.ok().map(|entry| entry.path()))
            .find(|p| {
                p.extension()
                    .and_then(|e| e.to_str())
                    .map(|e| e.eq_ignore_ascii_case("png"))
                    .unwrap_or(false)
            })
            .context("Quick Look 未生成缩略图")?;
        let png_bytes = fs::read(&png_path)?;
        let img = image::load_from_memory(&png_bytes)?.to_rgb8();
        let mut out = Vec::new();
        JpegEncoder::new_with_quality(&mut out, quality).encode_image(&img)?;
        let tmp_jpg = thumb_dir.join(format!(
            "ql.{}.{:?}.tmp",
            std::process::id(),
            thread::current().id()
        ));
        if fs::write(&tmp_jpg, &out).is_ok() {
            let _ = fs::rename(&tmp_jpg, dest);
        }
        Ok(out)
    })();
    let _ = fs::remove_dir_all(&tmp_dir);
    result
}
pub fn ensure_display_preview(
    root: &Path,
    id: &str,
    version: Option<&str>,
    source: &Path,
) -> Result<Vec<u8>> {
    let cache_path = display_preview_path(root, id, version);
    if let Ok(cached) = fs::read(&cache_path) {
        return Ok(cached);
    }
    ensure!(source.is_file(), "找不到源文件，请检查原目录");
    ensure!(source.metadata()?.len() <= MAX_IMAGE_BYTES, "文件超过 500 MB");
    ensure!(!is_no_thumbnail_format(source), "该文件类型不支持预览");
    #[cfg(target_os = "macos")]
    {
        if is_image_path(source) {
            if let Ok(bytes) = render_with_sips(source, &cache_path, 2400, 88) {
                return Ok(bytes);
            }
        }
        return render_with_quicklook(source, &cache_path, 2400, 88);
    }
    #[cfg(not(target_os = "macos"))]
    {
        ensure!(is_image_path(source), "该文件类型不支持预览");
        ensure!(source.metadata()?.len() <= MAX_RUST_DECODE_BYTES, "图片超过 100 MB");
        let raw = fs::read(source)?;
        let img = decode(&raw)?;
        let resized = img.thumbnail(2400, 2400).to_rgb8();
        let mut out = Vec::new();
        JpegEncoder::new_with_quality(&mut out, 88).encode_image(&resized)?;
        if let Some(parent) = cache_path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let _ = fs::write(&cache_path, &out);
        Ok(out)
    }
}
pub fn ensure_thumbnail(
    root: &Path,
    id: &str,
    version: Option<&str>,
    source: &Path,
) -> Result<Vec<u8>> {
    let cache_path = thumb_path(root, id, version);
    if let Ok(cached) = fs::read(&cache_path) {
        if !cached.is_empty() {
            return Ok(cached);
        }
        let _ = fs::remove_file(&cache_path);
    }
    let none_path = nothumb_path(root, id, version);
    if none_path.exists() {
        anyhow::bail!("该文件暂无缩略图");
    }
    // Bound full-resolution decodes and coalesce requests for the same photo.
    // Cache hits above never wait for a decoder.
    static DECODERS: [Mutex<()>; 2] = [Mutex::new(()), Mutex::new(())];
    let slot = id.as_bytes().first().copied().unwrap_or_default() as usize % DECODERS.len();
    let _guard = DECODERS[slot].lock().unwrap_or_else(|err| err.into_inner());
    if let Ok(cached) = fs::read(&cache_path) {
        if !cached.is_empty() {
            return Ok(cached);
        }
        let _ = fs::remove_file(&cache_path);
    }
    ensure!(!none_path.exists(), "该文件暂无缩略图");
    ensure!(source.is_file(), "找不到源文件，请检查原目录");
    let file_len = source.metadata()?.len();
    ensure!(file_len <= MAX_IMAGE_BYTES, "文件超过 500 MB");
    ensure!(
        !is_no_thumbnail_format(source) && !is_svg_path(source),
        "该文件类型无需生成栅格缩略图"
    );

    if is_image_path(source) && file_len <= MAX_RUST_DECODE_BYTES {
        if let Ok(raw) = fs::read(source) {
            if let Ok(img) = decode(&raw) {
                let small = img.thumbnail(640, 640).to_rgb8();
                let mut out = Vec::new();
                JpegEncoder::new_with_quality(&mut out, 82).encode_image(&small)?;
                let thumb_dir = root.join("thumb");
                if fs::create_dir_all(&thumb_dir).is_ok() {
                    let tmp_path = thumb_dir.join(format!(
                        "{}.{}.{:?}.tmp",
                        id,
                        std::process::id(),
                        thread::current().id()
                    ));
                    if fs::write(&tmp_path, &out).is_ok() {
                        let _ = fs::rename(&tmp_path, &cache_path);
                    }
                }
                return Ok(out);
            }
        }
    }

    #[cfg(target_os = "macos")]
    {
        if is_image_path(source) {
            if let Ok(bytes) = render_with_sips(source, &cache_path, 640, 82) {
                return Ok(bytes);
            }
        }
        if let Ok(bytes) = render_with_quicklook(source, &cache_path, 640, 82) {
            return Ok(bytes);
        }
    }

    if let Some(parent) = none_path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let _ = fs::write(&none_path, b"");
    anyhow::bail!("无法生成缩略图")
}
fn safe(name: &str) -> String {
    let s = name.replace(|c: char| c.is_control() || "<>:\"/\\|?*".contains(c), "_");
    let s = s.trim_matches([' ', '.']);
    if s.is_empty()
        || matches!(s.to_uppercase().as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || s.to_uppercase().starts_with("COM")
        || s.to_uppercase().starts_with("LPT")
    {
        format!("_{s}")
    } else {
        s.into()
    }
}
pub fn trash_export_files(record: &Value) -> Result<()> {
    let dir = Path::new(record["path"].as_str().context("缺少导出路径")?);
    if !dir.try_exists()? {
        return Ok(());
    }
    let expected = record["folderName"].as_str().map(str::to_owned).unwrap_or_else(|| format!(
        "{}-{}",
        safe(record["name"].as_str().unwrap_or_default()),
        record["id"].as_str().unwrap_or_default()
    ));
    ensure!(
        dir.file_name() == Some(expected.as_ref()) && !dir.is_symlink(),
        "导出目录已变更"
    );
    let listing = archive_manifest(dir).context("找不到归档清单，请手动检查导出目录")?;
    let bytes = fs::read(&listing).context("无法读取归档清单，请手动检查导出目录")?;
    ensure!(
        record["manifest"] == digest(&bytes),
        "归档清单已更改，无法安全删除"
    );
    let mut expected = HashSet::from([listing]);
    for entry in serde_json::from_slice::<Vec<Value>>(&bytes)? {
        let file = dir.join(entry["path"].as_str().context("归档路径无效")?);
        expected.extend(file.ancestors().take_while(|p| *p != dir).map(Path::to_owned));
    }
    // Keep the tree intact for recovery, without moving unrelated files.
    for item in WalkDir::new(dir).min_depth(1) {
        let item = item?;
        ensure!(
            !item.path_is_symlink() && expected.contains(item.path()),
            "导出目录中有新增文件或链接，请先移出后重试：{}",
            item.path().display()
        );
    }
    #[allow(unused_mut)]
    let mut trash = trash::TrashContext::default();
    #[cfg(target_os = "macos")]
    {
        use trash::macos::{DeleteMethod, TrashContextExtMacos};
        trash.set_delete_method(DeleteMethod::NsFileManager);
    }
    trash.delete(dir).context("无法移入系统回收站，已保留导出记录")?;
    Ok(())
}

impl Library {
    pub fn prune(&self) -> Result<()> {
        let mut stmt = self.db.prepare("SELECT 1 FROM photos WHERE processed=?")?;
        for entry in fs::read_dir(self.root.join("processed"))? {
            let e = entry?;
            if e.file_type()?.is_file() && !stmt.exists([e.file_name().to_string_lossy()])? {
                fs::remove_file(e.path())?;
            }
        }
        let thumb_dir = self.root.join("thumb");
        if thumb_dir.is_dir() {
            let mut has_pic = self.db.prepare("SELECT 1 FROM pictures WHERE id=?")?;
            let mut has_version = self
                .db
                .prepare("SELECT 1 FROM photos WHERE id=? AND processed=?")?;
            for entry in fs::read_dir(&thumb_dir)? {
                let e = entry?;
                if !e.file_type()?.is_file() {
                    continue;
                }
                let name = e.file_name().to_string_lossy().to_string();
                let Some(stem) = name
                    .strip_suffix(".jpg")
                    .or_else(|| name.strip_suffix(".none"))
                else {
                    continue;
                };
                let stem = stem.strip_suffix("_display").unwrap_or(stem);
                let (raw_id, version) = match stem.split_once('_') {
                    Some((id, ver)) => (id, Some(ver)),
                    None => (stem, None),
                };
                let id = raw_id.trim_end_matches("-original");
                let keep = if let Some(ver) = version {
                    has_version.exists([id, ver])?
                } else {
                    has_pic.exists([id])?
                };
                if !keep {
                    let _ = fs::remove_file(e.path());
                }
            }
        }
        Ok(())
    }
    pub fn image_path(&self, key: &str) -> Result<PathBuf> {
        let id = key.trim_end_matches("-original");
        let mut stmt = self
            .db
            .prepare_cached("SELECT path,processed FROM pictures WHERE id=?")?;
        Ok(stmt.query_row([id], |row| {
            if id == key {
                if let Some(file) = row.get::<_, Option<String>>(1)? {
                    return Ok(self.root.join("processed").join(file));
                }
            }
            Ok(PathBuf::from(row.get::<_, String>(0)?))
        })?)
    }
    pub fn source_path(&self, key: &str) -> Result<PathBuf> {
        let id = key.trim_end_matches("-original");
        let mut stmt = self
            .db
            .prepare_cached("SELECT path FROM pictures WHERE id=?")?;
        Ok(stmt.query_row([id], |row| Ok(PathBuf::from(row.get::<_, String>(0)?)))?)
    }
    pub fn remember(db: &rusqlite::Connection, album: &str, id: &str) -> Result<()> {
        db.execute(
            "INSERT OR IGNORE INTO photos(id,album,path,name,digest,width,height)
                    SELECT id,album,path,name,id,1,1 FROM listing WHERE album=? AND id=?",
            [album, id],
        )?;
        Ok(())
    }
    pub fn open_sources(&self, album: &str, paths: Vec<PathBuf>) -> Result<Value> {
        let root = self.root.canonicalize()?;
        let tx = self.db.unchecked_transaction()?;
        for path in paths {
            let path = path.canonicalize()?;
            ensure!(!path.starts_with(&root), "不能打开应用数据目录");
            tx.execute(
                "INSERT OR IGNORE INTO sources VALUES(?,?)",
                [album, path.to_str().context("路径无效")?],
            )?;
        }
        let mut failures = vec![];
        let before: HashSet<String> = {
            let mut stmt = tx.prepare("SELECT id FROM listing WHERE album=?")?;
            let set = stmt
                .query_map([album], |r| r.get::<_, String>(0))?
                .collect::<rusqlite::Result<_>>()?;
            set
        };
        tx.execute("DELETE FROM listing WHERE album=?", [album])?;
        {
            let mut roots = tx.prepare("SELECT path FROM sources WHERE album=?")?;
            let mut add = tx.prepare(
                "INSERT OR IGNORE INTO listing SELECT ?,?,?,?
                WHERE NOT EXISTS(SELECT 1 FROM excluded WHERE album=?2 AND path=?3)
                AND NOT EXISTS(SELECT 1 FROM photos WHERE album=?2 AND path=?3)",
            )?;
            for source in roots.query_map([album], |r| r.get::<_, String>(0))? {
                for entry in WalkDir::new(source?)
                    .sort_by_file_name()
                    .into_iter()
                    .filter_entry(|e| {
                        e.path() != root
                            && (!e.file_type().is_dir() || archive_manifest(e.path()).is_none())
                    })
                {
                    let e = match entry {
                        Ok(e) => e,
                        Err(e) => {
                            failures.push(json!({"file":"","error":e.to_string()}));
                            continue;
                        }
                    };
                    let file = e.path();
                    let file_name = e.file_name().to_string_lossy();
                    if !e.file_type().is_file()
                        || is_ignored_filename(&file_name)
                        || !is_supported_extension(
                            &file
                                .extension()
                                .unwrap_or_default()
                                .to_string_lossy(),
                        )
                    {
                        continue;
                    }
                    let path = file.to_str().context("路径无效")?;
                    // Stable per-album identity without reading the image.
                    let id = digest(format!("{album}\0{path}").as_bytes());
                    let short_id = &id[..32];
                    add.execute(params![
                        short_id,
                        album,
                        path,
                        file_name
                    ])?;
                }
            }
        }
        let after: HashSet<String> = {
            let mut stmt = tx.prepare("SELECT id FROM listing WHERE album=?")?;
            let set = stmt
                .query_map([album], |r| r.get::<_, String>(0))?
                .collect::<rusqlite::Result<_>>()?;
            set
        };
        let changed = before != after;
        tx.commit()?;
        Ok(json!({"albumId":album,"failures":failures,"changed":changed}))
    }
    fn album_name(&self, album: &str) -> Result<String> {
        Ok(self.db.query_row("SELECT name FROM albums WHERE id=?", [album], |r| r.get(0))?)
    }

    pub fn default_export_name(&self, album: &str) -> Result<String> {
        let name = safe(&self.album_name(album)?);
        Ok(format!("{name}-{}", Local::now().format("%Y%m%d%H%M%S")))
    }

    pub fn export(&self, album: &str, path: &Path) -> Result<Value> {
        let parent = path.parent().context("请选择归档保存位置")?;
        let folder_name = path.file_name().and_then(|s| s.to_str()).context("归档文件夹名称无效")?;
        ensure!(
            !parent.canonicalize()?.starts_with(self.root.canonicalize()?),
            "请选择应用数据目录以外的位置"
        );
        ensure!(!path.try_exists()?, "已存在同名文件或文件夹，请更换归档名称");
        let name = self.album_name(album)?;
        let now = Local::now();
        let id = now.format("%Y%m%d-%H%M%S-%f").to_string();
        let mut stmt=self.db.prepare("SELECT p.id,p.name,m.class,m.name FROM tags t JOIN photos p ON t.photo=p.id JOIN members m ON m.album=t.album AND m.child=t.child WHERE t.album=? AND NOT p.trash ORDER BY p.rowid,m.rowid")?;
        let mut rows = stmt.query([album])?;
        let mut tasks = vec![];
        let mut seen = HashSet::new();
        let mut missing = vec![];
        while let Some(r) = rows.next()? {
            let photo: String = r.get(0)?;
            let file: String = r.get(1)?;
            if seen.insert(photo.clone()) {
                if let Err(e) = self.image_path(&photo).and_then(|path| read(&path)) {
                    missing.push(format!("{file}（{e}）"));
                }
            }
            tasks.push((photo, file, r.get::<_, String>(2)?, r.get::<_, String>(3)?));
        }
        ensure!(!tasks.is_empty(), "请先标注照片");
        ensure!(
            missing.is_empty(),
            "{} 张照片无法读取，请检查原目录后重试：{}",
            missing.len(),
            missing.join("、")
        );
        // Disambiguate only names shared by different groups in this export.
        let mut groups = std::collections::HashMap::new();
        for (_, _, class, kid) in &tasks {
            groups.entry(safe(kid).to_lowercase()).or_insert_with(HashSet::new).insert(class);
        }
        fs::create_dir(path)?;
        let mut manifest = vec![];
        let mut bytes = 0;
        let mut failures = vec![];
        let mut folders = std::collections::HashMap::new();
        for (photo, file, class, kid) in &tasks {
            let result = (|| -> Result<()> {
                let src_path = self.image_path(photo)?;
                let data = read(&src_path)?;
                let ext = image::guess_format(&data)
                    .ok()
                    .map(|f| f.extensions_str()[0].to_owned())
                    .or_else(|| {
                        src_path
                            .extension()
                            .and_then(|e| e.to_str())
                            .map(|e| e.to_ascii_lowercase())
                    })
                    .unwrap_or_else(|| "jpg".to_owned());
                let mut member = safe(kid);
                if groups[&member.to_lowercase()].len() > 1 {
                    member.push_str(&format!("（{}）", safe(class)));
                }
                let folder = PathBuf::from(member);
                let relative = folder.join(format!(
                    "{}-{}.{}",
                    safe(
                        Path::new(file)
                            .file_stem()
                            .unwrap_or_default()
                            .to_str()
                            .unwrap_or("照片")
                    )
                    .chars()
                    .take(40)
                    .collect::<String>(),
                    &photo[..12],
                    ext
                ));
                let owner = folders
                    .entry(folder.to_string_lossy().to_lowercase())
                    .or_insert((class, kid));
                ensure!(*owner == (class, kid), "目录名冲突，请区分标签组或标签名");
                fs::create_dir_all(path.join(folder))?;
                fs::write(path.join(&relative), &data)?;
                bytes += data.len();
                manifest.push(json!({"class":class,"name":kid,"original":file,"path":relative,"digest":digest(&data)}));
                Ok(())
            })();
            if let Err(e) = result {
                failures.push(json!({"file":file,"error":e.to_string()}));
            }
        }
        let listing = serde_json::to_vec_pretty(&manifest)?;
        let mut options = fs::OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(windows)]
        {
            use std::os::windows::fs::OpenOptionsExt;
            // Explorer requires FILE_ATTRIBUTE_HIDDEN in addition to the leading dot.
            options.attributes(0x2);
        }
        options.open(path.join(MANIFEST))?.write_all(&listing)?;
        let record = json!({"id":id,"albumId":album,"name":name,"folderName":folder_name,"createdAt":now.to_rfc3339(),"status":if failures.is_empty(){"done"}else{"failed"},
 "photos":seen.len(),"copies":tasks.len(),"completed":tasks.len(),"failures":failures,"bytes":bytes,"path":path,
 "manifest":digest(&listing),"parts":1,"missing":failures.len()});
        self.db
            .execute("INSERT INTO exports VALUES(?,?)", [id, record.to_string()])?;
        Ok(record)
    }
}
