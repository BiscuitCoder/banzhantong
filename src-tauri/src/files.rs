use crate::store::Library;
use anyhow::{ensure, Context, Result};
use chrono::Local;
use image::{ImageFormat, ImageReader};
use rusqlite::params;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{fs, io::Cursor, path::Path};
use walkdir::WalkDir;

impl Library {
    pub fn add(&mut self, album: &str, bytes: &[u8], source: Option<&Path>) -> Result<bool> {
        ensure!(bytes.len() <= 50 * 1024 * 1024, "照片超过 50 MB");
        let id = format!("{:x}", Sha256::digest(bytes));
        let tx = self.db.transaction()?;
        if tx
            .prepare("SELECT 1 FROM album_photos WHERE album_id=? AND photo_id=?")?
            .exists([album, &id])?
        {
            return Ok(false);
        }
        let format = image::guess_format(bytes)?;
        let ext = match format {
            ImageFormat::Png => "png",
            ImageFormat::Jpeg => "jpg",
            ImageFormat::WebP => "webp",
            _ => anyhow::bail!("图片格式不支持"),
        };
        let original = self.root.join("originals").join(&id);
        let thumb = self.root.join("thumbnails").join(&id);
        if !original.exists()
            || !thumb.exists()
            || !tx
                .prepare("SELECT 1 FROM photos WHERE id=?")?
                .exists([&id])?
        {
            use image::ImageDecoder;
            let mut decoder =
                ImageReader::with_format(Cursor::new(bytes), format).into_decoder()?;
            let orientation = decoder.orientation()?;
            let mut img = image::DynamicImage::from_decoder(decoder)?;
            img.apply_orientation(orientation);
            img.thumbnail(520, 520)
                .to_rgb8()
                .save_with_format(thumb, ImageFormat::Jpeg)?;
            fs::write(original, bytes)?;
            tx.execute(
                "INSERT OR IGNORE INTO photos(id,extension,width,height) VALUES(?,?,?,?)",
                params![id, ext, img.width(), img.height()],
            )?;
        }
        let name = source
            .and_then(Path::file_name)
            .map(|s| s.to_string_lossy().into_owned())
            .unwrap_or_else(|| format!("{}-{id}.{ext}", Local::now().format("%Y%m%d")));
        tx.execute("INSERT INTO album_photos(album_id,photo_id,original_name,source_path,sort_order) VALUES(?1,?2,?3,?4,(SELECT coalesce(max(sort_order),0)+1 FROM album_photos WHERE album_id=?1))",params![album,id,name,source.unwrap_or(Path::new("")).to_string_lossy()])?;
        tx.commit()?;
        Ok(true)
    }

    pub fn import(&mut self, path: &Path, name: &str) -> Result<Value> {
        ensure!(
            !name.trim().is_empty() && path.is_dir(),
            "请选择照片目录并填写相册名称"
        );
        let root = self.root.canonicalize()?;
        let path = path.canonicalize()?;
        ensure!(!path.starts_with(&root), "不能从应用数据目录导入");
        let album:String=self.db.query_row("INSERT INTO albums VALUES(lower(hex(randomblob(16))),?,?,?) ON CONFLICT(source) DO UPDATE SET name=excluded.name RETURNING id",params![name.trim(),path.to_string_lossy(),Local::now().to_rfc3339()],|r|r.get(0))?;
        let (mut added, mut existing, mut failures) = (0, 0, vec![]);
        for entry in WalkDir::new(path)
            .sort_by_file_name()
            .into_iter()
            .filter_entry(|e| e.path() != root)
        {
            let entry = match entry {
                Ok(e) => e,
                Err(e) => {
                    failures.push(json!({"file":"","error":e.to_string()}));
                    continue;
                }
            };
            let file = entry.path();
            if !entry.file_type().is_file()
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
            let result = (|| {
                ensure!(file.metadata()?.len() <= 50 * 1024 * 1024, "照片超过 50 MB");
                self.add(&album, &fs::read(file)?, Some(file))
            })();
            match result {
                Ok(true) => added += 1,
                Ok(false) => existing += 1,
                Err(e) => failures.push(json!({"file":file,"error":e.to_string()})),
            }
        }
        Ok(json!({"albumId":album,"added":added,"existing":existing,"failures":failures}))
    }

    pub fn export(&self, album: &str, parent: &Path) -> Result<Value> {
        let mut stmt=self.db.prepare("SELECT p.id,p.extension,c.name,c.id,ap.original_name FROM album_photos ap JOIN photos p ON p.id=ap.photo_id JOIN photo_children pc ON pc.photo_id=p.id JOIN children c ON c.id=pc.child_id WHERE ap.album_id=? AND NOT ap.trashed AND c.active ORDER BY ap.sort_order,c.sort_order")?;
        let mut rows = stmt.query([album])?;
        let mut photos = std::collections::HashSet::new();
        let mut manifest = vec![];
        let mut bytes = 0;
        let now = Local::now();
        let id = now.format("%Y%m%d-%H%M%S-%f").to_string();
        let path = parent.join(format!("拾光归档-{id}"));
        let mut failures = vec![];
        let mut copies = 0;
        while let Some(r) = rows.next()? {
            if copies == 0 {
                fs::create_dir(&path).context("无法创建归档文件夹")?;
            }
            copies += 1;
            let hash: String = r.get(0)?;
            let ext: String = r.get(1)?;
            let name: String = r.get(2)?;
            let child: String = r.get(3)?;
            let file: String = r.get(4)?;
            photos.insert(hash.clone());
            let folder = format!(
                "{}-{}",
                name.replace(|c: char| c.is_control() || "<>:\"/\\|?*".contains(c), "_"),
                &child[..8]
            );
            let relative = Path::new(&folder).join(format!("{hash}.{ext}"));
            match fs::create_dir_all(path.join(&folder)).and_then(|_| {
                fs::copy(
                    self.root.join("originals").join(&hash),
                    path.join(&relative),
                )
            }) {
                Ok(size) => {
                    bytes += size;
                    manifest
                        .push(json!({"name":name,"original":file,"path":relative,"photoId":hash}));
                }
                Err(e) => failures.push(json!({"file":file,"error":e.to_string()})),
            }
        }
        ensure!(copies > 0, "请先为照片绑定启用的孩子");
        fs::write(
            path.join("归档清单.json"),
            serde_json::to_vec_pretty(&manifest)?,
        )?;
        let record = json!({"id":id,"albumId":album,"createdAt":now.to_rfc3339(),"status":if failures.is_empty(){"done"}else{"failed"},"photos":photos.len(),"copies":copies,"completed":copies,"failures":failures,"bytes":bytes,"path":path,"parts":1,"missing":failures.len()});
        self.db
            .execute("INSERT INTO exports VALUES(?,?)", [id, record.to_string()])?;
        Ok(record)
    }
}

#[test]
fn local_album_lifecycle() -> Result<()> {
    let tmp = std::env::temp_dir().join(format!(
        "album-test-{}",
        Local::now().timestamp_nanos_opt().unwrap()
    ));
    let a = tmp.join("一班/子目录");
    let b = tmp.join("二班");
    fs::create_dir_all(&a)?;
    fs::create_dir_all(&b)?;
    let original = a.join("合照.png");
    image::RgbImage::new(12, 8).save(&original)?;
    fs::copy(&original, b.join("other.png"))?;
    fs::write(a.join("坏图.jpg"), b"bad")?;
    let mut lib = Library::open(tmp.join("data"))?;
    let first = lib.import(a.parent().unwrap(), "第一册")?;
    assert_eq!(first["added"], 1);
    assert_eq!(first["failures"].as_array().unwrap().len(), 1);
    assert_eq!(lib.import(a.parent().unwrap(), "第一册")?["existing"], 1);
    let second = lib.import(&b, "第二册")?;
    let album = first["albumId"].as_str().unwrap();
    let page = format!("albums/{album}/photos");
    let list = lib.handle("GET", &page, &Value::Null)?;
    let id = list["photos"][0]["id"].as_str().unwrap();
    let edit = format!("{page}/{id}");
    lib.handle("POST", "children", &json!({"name":"小白"}))?;
    let children = lib.handle("GET", "children", &Value::Null)?;
    lib.handle(
        "PATCH",
        &edit,
        &json!({"childId":children[0]["id"],"bound":true}),
    )?;
    assert!(lib
        .handle("PATCH", &edit, &json!({"checkedEmpty":true}))
        .is_err());
    assert_eq!(
        lib.handle("GET", &format!("albums/{album}/stats"), &Value::Null)?["boundPhotos"],
        1
    );
    assert_eq!(lib.export(album, &tmp)?["copies"], 1);
    assert_eq!(lib.handle("GET", "exports", &Value::Null)?[0]["photos"], 1);
    drop(lib);
    let mut lib = Library::open(tmp.join("data"))?;
    let stored = lib.root.join("originals").join(id);
    for key in [album, second["albumId"].as_str().unwrap()] {
        let url = format!("albums/{key}/photos/{id}");
        assert!(stored.is_file());
        assert!(lib
            .handle("DELETE", &url, &json!({"confirmed":true}))
            .is_err());
        lib.handle("PATCH", &url, &json!({"trashed":true}))?;
        lib.handle("DELETE", &url, &json!({"confirmed":true}))?;
    }
    assert!(!stored.exists());
    assert!(original.is_file());
    drop(lib);
    fs::remove_dir_all(tmp)?;
    Ok(())
}
