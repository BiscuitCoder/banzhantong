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
    io::Cursor,
    path::{Path, PathBuf},
    time::UNIX_EPOCH,
};
use walkdir::WalkDir;

pub fn digest(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}
pub fn decode(bytes: &[u8]) -> Result<DynamicImage> {
    let mut decoder = ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()?
        .into_decoder()?;
    let orientation = decoder.orientation()?;
    let mut img = DynamicImage::from_decoder(decoder)?;
    img.apply_orientation(orientation);
    Ok(img)
}
pub fn read(path: &Path) -> Result<Vec<u8>> {
    ensure!(path.is_file(), "找不到源文件，请检查原目录");
    ensure!(path.metadata()?.len() <= 50 * 1024 * 1024, "图片超过 50 MB");
    Ok(fs::read(path)?)
}
pub fn thumbnail(root: &Path, path: &Path) -> Result<Vec<u8>> {
    ensure!(path.is_file(), "找不到源文件，请检查原目录");
    let meta = path.metadata()?;
    let len = meta.len();
    ensure!(len <= 50 * 1024 * 1024, "图片超过 50 MB");
    let mtime = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let key = digest(format!("{}:{}:{}", path.display(), len, mtime).as_bytes());
    let thumb_dir = root.join("thumb");
    let cache_path = thumb_dir.join(format!("{key}.jpg"));
    if let Ok(cached) = fs::read(&cache_path) {
        return Ok(cached);
    }
    let raw = fs::read(path)?;
    let img = decode(&raw)?;
    let small = img.thumbnail(640, 640).to_rgb8();
    let mut out = Vec::new();
    JpegEncoder::new_with_quality(&mut out, 82).encode_image(&small)?;
    if fs::create_dir_all(&thumb_dir).is_ok() {
        let tmp_path = thumb_dir.join(format!("{key}.{}.tmp", std::process::id()));
        if fs::write(&tmp_path, &out).is_ok() {
            let _ = fs::rename(&tmp_path, &cache_path);
        }
    }
    Ok(out)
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
impl Library {
    pub fn prune(&self) -> Result<()> {
        let mut stmt = self.db.prepare("SELECT 1 FROM photos WHERE processed=?")?;
        for entry in fs::read_dir(self.root.join("processed"))? {
            let e = entry?;
            if e.file_type()?.is_file() && !stmt.exists([e.file_name().to_string_lossy()])? {
                fs::remove_file(e.path())?;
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
            stmt.query_map([album], |r| r.get::<_, String>(0))?
                .collect::<rusqlite::Result<_>>()?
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
                            && (!e.file_type().is_dir() || !e.path().join("归档清单.json").exists())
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
                    if !e.file_type().is_file()
                        || !matches!(
                            file.extension()
                                .unwrap_or_default()
                                .to_string_lossy()
                                .to_lowercase()
                                .as_str(),
                            "jpg" | "jpeg" | "png" | "webp"
                        )
                    {
                        continue;
                    }
                    let path = file.to_str().context("路径无效")?;
                    // Stable per-album identity without reading the image.
                    let id = digest(format!("{album}\0{path}").as_bytes());
                    add.execute(params![
                        &id[..32],
                        album,
                        path,
                        e.file_name().to_string_lossy()
                    ])?;
                }
            }
        }
        let after: HashSet<String> = {
            let mut stmt = tx.prepare("SELECT id FROM listing WHERE album=?")?;
            stmt.query_map([album], |r| r.get::<_, String>(0))?
                .collect::<rusqlite::Result<_>>()?
        };
        let changed = before != after;
        tx.commit()?;
        Ok(json!({"albumId":album,"failures":failures,"changed":changed}))
    }
    pub fn export(&self, album: &str, parent: &Path) -> Result<Value> {
        ensure!(
            !parent
                .canonicalize()?
                .starts_with(self.root.canonicalize()?),
            "请选择应用数据目录以外的位置"
        );
        let name: String =
            self.db
                .query_row("SELECT name FROM albums WHERE id=?", [album], |r| r.get(0))?;
        let now = Local::now();
        let id = now.format("%Y%m%d-%H%M%S-%f").to_string();
        let path = parent.join(format!("{}-{id}", safe(&name)));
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
        fs::create_dir(&path)?;
        let mut manifest = vec![];
        let mut bytes = 0;
        let mut failures = vec![];
        let mut folders = std::collections::HashMap::new();
        for (photo, file, class, kid) in &tasks {
            let result = (|| -> Result<()> {
                let data = read(&self.image_path(photo)?)?;
                let ext = image::guess_format(&data)?.extensions_str()[0];
                let folder = PathBuf::from(safe(class)).join(safe(kid));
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
                ensure!(*owner == (class, kid), "目录名冲突，请区分班级或姓名");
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
        fs::write(path.join("归档清单.json"), &listing)?;
        let record = json!({"id":id,"albumId":album,"name":name,"createdAt":now.to_rfc3339(),"status":if failures.is_empty(){"done"}else{"failed"},
 "photos":seen.len(),"copies":tasks.len(),"completed":tasks.len(),"failures":failures,"bytes":bytes,"path":path,
 "manifest":digest(&listing),"parts":1,"missing":failures.len()});
        self.db
            .execute("INSERT INTO exports VALUES(?,?)", [id, record.to_string()])?;
        Ok(record)
    }
}
