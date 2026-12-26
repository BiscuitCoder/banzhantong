use crate::store::Library;
use anyhow::{bail, ensure, Context, Result};
use image::{ImageReader, Limits};
use serde_json::{json, Value};
use std::{collections::BTreeMap, fs, path::Path, time::Instant};

const STRICT_IMAGE_EXTS: &[&str] = &["jpg", "jpeg", "png", "webp", "gif", "bmp", "tif", "tiff"];

fn is_strict_image(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|s| STRICT_IMAGE_EXTS.contains(&s.to_ascii_lowercase().as_str()))
        .unwrap_or(false)
}

fn check_image_file_health(path: &Path) -> Option<&'static str> {
    let meta = fs::metadata(path).ok()?;
    if meta.len() == 0 {
        return Some("空文件（0 字节）");
    }
    if meta.len() > crate::files::MAX_IMAGE_BYTES {
        return Some("超过 500 MB 大小限制");
    }
    if is_strict_image(path) {
        let probe = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            let mut reader = ImageReader::open(path).ok()?.with_guessed_format().ok()?;
            let mut limits = Limits::default();
            limits.max_image_width = Some(25_000);
            limits.max_image_height = Some(25_000);
            limits.max_alloc = Some(512 * 1024 * 1024);
            reader.limits(limits);
            reader.into_dimensions().ok()
        }));
        match probe {
            Ok(Some((w, h))) if w > 0 && h > 0 => None,
            _ => Some("文件头损坏或无法安全解码"),
        }
    } else {
        None
    }
}

fn push_sample(samples: &mut Vec<String>, name: String) {
    if samples.len() < 5 && !samples.contains(&name) {
        samples.push(name);
    }
}

impl Library {
    pub fn reset_data(&mut self, op: &str, b: &Value) -> Result<Value> {
        let selected = b["items"].as_array().context("请选择重置范围")?;
        ensure!(!selected.is_empty(), "请选择重置范围");
        let has = |k: &str| selected.iter().any(|x| x == k);
        if op == "prepare" {
            let token: String =
                self.db
                    .query_row("SELECT lower(hex(randomblob(16)))", [], |r| r.get(0))?;
            self.reset = Some((b["items"].clone(), Instant::now(), token.clone()));
            return Ok(json!(token));
        }
        if op == "cancel" {
            self.reset = None;
            return Ok(Value::Null);
        }
        ensure!(op == "confirm", "无效操作");
        let (items, time, token) = self.reset.as_ref().context("请重新确认")?;
        ensure!(
            time.elapsed().as_secs() >= 5 && items == &b["items"] && b["token"] == *token,
            "请等待 5 秒后再次确认"
        );
        self.reset = None;
        let tx = self.db.transaction()?;
        if has("classes") {
            tx.execute("DELETE FROM classes", [])?;
        }
        if has("tags") {
            tx.execute_batch("DELETE FROM tags;UPDATE photos SET empty=0;")?;
        }
        if has("albums") {
            tx.execute("DELETE FROM albums", [])?;
        }
        if has("exports") {
            tx.execute("DELETE FROM exports", [])?;
        }
        let all = ["classes", "albums", "exports", "tags"]
            .iter()
            .all(|k| has(k));
        if all && tx.execute("DELETE FROM settings WHERE key='smtp'", [])? > 0 {
            match keyring::Entry::new("com.biscuitcoder.banzhaotong", "smtp")?.delete_credential() {
                Ok(()) | Err(keyring::Error::NoEntry) => (),
                Err(e) => bail!(e),
            }
        }
        tx.commit()?;
        // Clear previews left by earlier builds only on a full reset.
        if all && self.root.join("thumb").is_dir() {
            for item in fs::read_dir(self.root.join("thumb"))? {
                fs::remove_file(item?.path())?;
            }
        }
        if has("albums") {
            self.prune()?;
        }
        Ok(Value::Null)
    }

    fn count_orphan_rows(&self) -> Result<i64> {
        let mut total = 0i64;
        for sql in [
            "SELECT count(*) FROM tags t WHERE NOT EXISTS (SELECT 1 FROM photos p WHERE p.album=t.album AND p.id=t.photo) OR NOT EXISTS (SELECT 1 FROM members m WHERE m.album=t.album AND m.child=t.child)",
            "SELECT count(*) FROM members m WHERE NOT EXISTS (SELECT 1 FROM albums a WHERE a.id=m.album)",
            "SELECT count(*) FROM sources s WHERE NOT EXISTS (SELECT 1 FROM albums a WHERE a.id=s.album)",
            "SELECT count(*) FROM excluded e WHERE NOT EXISTS (SELECT 1 FROM albums a WHERE a.id=e.album)",
        ] {
            total += self.db.query_row(sql, [], |r| r.get::<_, i64>(0))?;
        }
        Ok(total)
    }

    fn scan_cache_issues(&self) -> Result<(usize, u64, Vec<String>)> {
        let mut count = 0usize;
        let mut bytes = 0u64;
        let mut samples = Vec::new();
        let processed_dir = self.root.join("processed");
        if processed_dir.is_dir() {
            let mut stmt = self.db.prepare("SELECT 1 FROM photos WHERE processed=?")?;
            for entry in fs::read_dir(&processed_dir)? {
                let e = entry?;
                let meta = match e.metadata() {
                    Ok(m) if m.is_file() => m,
                    _ => continue,
                };
                let fname = e.file_name().to_string_lossy().to_string();
                if meta.len() == 0 || !stmt.exists([&fname])? {
                    count += 1;
                    bytes += meta.len();
                    push_sample(&mut samples, format!("processed/{fname}"));
                }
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
                let meta = match e.metadata() {
                    Ok(m) if m.is_file() => m,
                    _ => continue,
                };
                let name = e.file_name().to_string_lossy().to_string();
                if name.ends_with(".tmp") || name.ends_with(".none") {
                    count += 1;
                    bytes += meta.len();
                    push_sample(&mut samples, name);
                    continue;
                }
                let Some(stem) = name.strip_suffix(".jpg") else {
                    continue;
                };
                if meta.len() == 0 {
                    count += 1;
                    push_sample(&mut samples, name);
                    continue;
                }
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
                    count += 1;
                    bytes += meta.len();
                    push_sample(&mut samples, name);
                }
            }
        }
        Ok((count, bytes, samples))
    }

    pub fn health_check(&self) -> Result<Value> {
        let mut items = Vec::new();

        // 1. SQLite integrity + orphan rows
        let integrity: String = self
            .db
            .query_row("PRAGMA integrity_check", [], |r| r.get(0))?;
        let integrity_ok = integrity.eq_ignore_ascii_case("ok");
        let orphan_rows = self.count_orphan_rows()?;
        let db_issues = (if integrity_ok { 0 } else { 1 }) + orphan_rows as usize;
        items.push(json!({
            "id": "database",
            "title": "数据库完整性与关联记录",
            "status": if db_issues == 0 { "ok" } else { "warn" },
            "count": db_issues,
            "detail": if db_issues == 0 {
                "SQLite 索引和关联关系均正常。"
            } else if !integrity_ok {
                "数据库完整性检查发现异常，建议立即备份后修复。"
            } else {
                "存在已失效的孤立标签或相册关联记录，可安全清理。"
            },
            "samples": if !integrity_ok { vec![integrity] } else { Vec::<String>::new() },
            "repairable": integrity_ok && orphan_rows > 0
        }));

        // 2. Corrupt or oversized files & 3. Missing source files
        let mut corrupt_count = 0usize;
        let mut corrupt_samples = Vec::new();
        let mut missing_count = 0usize;
        let mut missing_samples = Vec::new();
        {
            let mut stmt = self.db.prepare("SELECT path, name FROM photos")?;
            let rows = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?;
            for row in rows {
                let (p, name) = row?;
                let path = Path::new(&p);
                if !path.is_file() {
                    missing_count += 1;
                    push_sample(&mut missing_samples, name);
                } else if let Some(reason) = check_image_file_health(path) {
                    corrupt_count += 1;
                    push_sample(&mut corrupt_samples, format!("{name}（{reason}）"));
                }
            }
        }
        {
            let mut stmt = self.db.prepare("SELECT path FROM sources")?;
            let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
            for row in rows {
                let p = row?;
                if !Path::new(&p).exists() {
                    missing_count += 1;
                    push_sample(&mut missing_samples, p);
                }
            }
        }

        items.push(json!({
            "id": "corruptFiles",
            "title": "异常或损坏的图像文件",
            "status": if corrupt_count == 0 { "ok" } else { "warn" },
            "count": corrupt_count,
            "detail": if corrupt_count == 0 {
                "已登记的图像文件均可正常读取，未发现空文件或畸形文件。"
            } else {
                "检测到空文件、超限文件或无法解码的图像。修复时仅移出索引并加入忽略列表，不会删除磁盘原图。"
            },
            "samples": corrupt_samples,
            "repairable": corrupt_count > 0
        }));

        items.push(json!({
            "id": "missingSources",
            "title": "失效的本地文件路径",
            "status": if missing_count == 0 { "ok" } else { "warn" },
            "count": missing_count,
            "detail": if missing_count == 0 {
                "所有已记录的源文件和目录路径均有效。"
            } else {
                "部分源文件或目录已被移动、重命名或删除，清理后可避免破图或导出报错（外部原图不受影响）。"
            },
            "samples": missing_samples,
            "repairable": missing_count > 0
        }));

        // 4. Thumbnails & temporary cache
        let (cache_count, cache_bytes, cache_samples) = self.scan_cache_issues()?;
        let cache_mb = format!("{:.1} MB", cache_bytes as f64 / (1024.0 * 1024.0));
        items.push(json!({
            "id": "thumbCache",
            "title": "缩略图与临时缓存",
            "status": if cache_count == 0 { "ok" } else { "warn" },
            "count": cache_count,
            "detail": if cache_count == 0 {
                "未发现损坏、残留或孤立缓存文件。"
            } else {
                "存在 0 字节缩略图、临时文件、失败标记或孤立缓存（约可清理）"
            },
            "sizeLabel": if cache_count == 0 { Value::Null } else { json!(cache_mb) },
            "samples": cache_samples,
            "repairable": cache_count > 0
        }));

        // 5. Stale export records
        let mut stale_exports = 0usize;
        let mut export_samples = Vec::new();
        {
            let mut stmt = self
                .db
                .prepare("SELECT json_extract(value,'$.path'), coalesce(json_extract(value,'$.folderName'), json_extract(value,'$.name'), id) FROM exports")?;
            let rows = stmt.query_map([], |r| {
                Ok((r.get::<_, Option<String>>(0)?, r.get::<_, String>(1)?))
            })?;
            for row in rows {
                let (path, name) = row?;
                if !path.as_deref().map(|p| Path::new(p).is_dir()).unwrap_or(false) {
                    stale_exports += 1;
                    push_sample(&mut export_samples, name);
                }
            }
        }
        items.push(json!({
            "id": "staleExports",
            "title": "失效的导出记录",
            "status": if stale_exports == 0 { "ok" } else { "warn" },
            "count": stale_exports,
            "detail": if stale_exports == 0 {
                "所有导出记录指向的归档目录均存在。"
            } else {
                "部分导出记录对应的归档文件夹已移动或删除，可安全清理记录。"
            },
            "samples": export_samples,
            "repairable": stale_exports > 0
        }));

        let healthy = items.iter().all(|item| item["status"] == "ok");
        Ok(json!({ "healthy": healthy, "items": items }))
    }

    pub fn health_repair(&mut self, b: &Value) -> Result<Value> {
        let selected = b["items"].as_array().context("请选择需要修复的项目")?;
        ensure!(!selected.is_empty(), "请选择需要修复的项目");
        let has = |k: &str| selected.iter().any(|x| x == k);

        // Always create a safety backup before mutating the database.
        let backup_path = self.root.join("album.sqlite.bak");
        let db_path = self.root.join("album.sqlite");
        if db_path.is_file() {
            let _ = self.db.execute_batch("PRAGMA wal_checkpoint(PASSIVE);");
            fs::copy(&db_path, &backup_path)?;
        }

        let mut repaired: BTreeMap<String, usize> = BTreeMap::new();

        if has("corruptFiles") {
            let mut targets = Vec::new();
            {
                let mut stmt = self.db.prepare("SELECT id, album, path FROM photos")?;
                let rows = stmt.query_map([], |r| {
                    Ok((
                        r.get::<_, String>(0)?,
                        r.get::<_, String>(1)?,
                        r.get::<_, String>(2)?,
                    ))
                })?;
                for row in rows {
                    let (id, album, p) = row?;
                    let path = Path::new(&p);
                    if path.is_file() && check_image_file_health(path).is_some() {
                        targets.push((id, album, p));
                    }
                }
            }
            let count = targets.len();
            if count > 0 {
                let tx = self.db.transaction()?;
                for (id, album, p) in targets {
                    tx.execute("INSERT OR IGNORE INTO excluded(album, path) VALUES(?, ?)", [&album, &p])?;
                    tx.execute("DELETE FROM listing WHERE id=?", [&id])?;
                    tx.execute("DELETE FROM photos WHERE id=?", [&id])?;
                }
                tx.commit()?;
            }
            repaired.insert("corruptFiles".into(), count);
        }

        if has("missingSources") {
            let mut missing_photos = Vec::new();
            {
                let mut stmt = self.db.prepare("SELECT id, path FROM photos")?;
                let rows = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?;
                for row in rows {
                    let (id, p) = row?;
                    if !Path::new(&p).is_file() {
                        missing_photos.push(id);
                    }
                }
            }
            let mut missing_sources = Vec::new();
            {
                let mut stmt = self.db.prepare("SELECT album, path FROM sources")?;
                let rows = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?;
                for row in rows {
                    let (album, p) = row?;
                    if !Path::new(&p).exists() {
                        missing_sources.push((album, p));
                    }
                }
            }
            let count = missing_photos.len() + missing_sources.len();
            if count > 0 {
                let tx = self.db.transaction()?;
                for id in missing_photos {
                    tx.execute("DELETE FROM listing WHERE id=?", [&id])?;
                    tx.execute("DELETE FROM photos WHERE id=?", [&id])?;
                }
                for (album, p) in missing_sources {
                    tx.execute("DELETE FROM sources WHERE album=? AND path=?", [&album, &p])?;
                }
                tx.commit()?;
            }
            repaired.insert("missingSources".into(), count);
        }

        if has("staleExports") {
            let mut stale_ids = Vec::new();
            {
                let mut stmt = self
                    .db
                    .prepare("SELECT id, json_extract(value,'$.path') FROM exports")?;
                let rows = stmt.query_map([], |r| {
                    Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))
                })?;
                for row in rows {
                    let (id, path) = row?;
                    if !path.as_deref().map(|p| Path::new(p).is_dir()).unwrap_or(false) {
                        stale_ids.push(id);
                    }
                }
            }
            let count = stale_ids.len();
            if count > 0 {
                let tx = self.db.transaction()?;
                for id in stale_ids {
                    tx.execute("DELETE FROM exports WHERE id=?", [&id])?;
                }
                tx.commit()?;
            }
            repaired.insert("staleExports".into(), count);
        }

        if has("database") {
            let mut cleaned = 0usize;
            for sql in [
                "DELETE FROM tags WHERE NOT EXISTS (SELECT 1 FROM photos p WHERE p.album=tags.album AND p.id=tags.photo) OR NOT EXISTS (SELECT 1 FROM members m WHERE m.album=tags.album AND m.child=tags.child)",
                "DELETE FROM members WHERE NOT EXISTS (SELECT 1 FROM albums a WHERE a.id=members.album)",
                "DELETE FROM sources WHERE NOT EXISTS (SELECT 1 FROM albums a WHERE a.id=sources.album)",
                "DELETE FROM excluded WHERE NOT EXISTS (SELECT 1 FROM albums a WHERE a.id=excluded.album)",
            ] {
                cleaned += self.db.execute(sql, [])?;
            }
            let _ = self
                .db
                .execute_batch("PRAGMA wal_checkpoint(TRUNCATE); VACUUM;");
            repaired.insert("database".into(), cleaned);
        }

        if has("thumbCache") {
            let mut cleaned = 0usize;
            let thumb_dir = self.root.join("thumb");
            if thumb_dir.is_dir() {
                for entry in fs::read_dir(&thumb_dir)? {
                    let e = entry?;
                    let meta = match e.metadata() {
                        Ok(m) if m.is_file() => m,
                        _ => continue,
                    };
                    let name = e.file_name().to_string_lossy().to_string();
                    if name.ends_with(".tmp") || name.ends_with(".none") || meta.len() == 0 {
                        if fs::remove_file(e.path()).is_ok() {
                            cleaned += 1;
                        }
                    }
                }
            }
            let processed_dir = self.root.join("processed");
            if processed_dir.is_dir() {
                for entry in fs::read_dir(&processed_dir)? {
                    let e = entry?;
                    let meta = match e.metadata() {
                        Ok(m) if m.is_file() => m,
                        _ => continue,
                    };
                    if meta.len() == 0 && fs::remove_file(e.path()).is_ok() {
                        cleaned += 1;
                    }
                }
            }
            let before = thumb_dir
                .is_dir()
                .then(|| fs::read_dir(&thumb_dir).ok().map(|r| r.count()).unwrap_or(0))
                .unwrap_or(0)
                + processed_dir
                    .is_dir()
                    .then(|| fs::read_dir(&processed_dir).ok().map(|r| r.count()).unwrap_or(0))
                    .unwrap_or(0);
            self.prune()?;
            let after = thumb_dir
                .is_dir()
                .then(|| fs::read_dir(&thumb_dir).ok().map(|r| r.count()).unwrap_or(0))
                .unwrap_or(0)
                + processed_dir
                    .is_dir()
                    .then(|| fs::read_dir(&processed_dir).ok().map(|r| r.count()).unwrap_or(0))
                    .unwrap_or(0);
            cleaned += before.saturating_sub(after);
            repaired.insert("thumbCache".into(), cleaned);
        }

        let total_fixed: usize = repaired.values().sum();
        Ok(json!({
            "repaired": repaired,
            "totalFixed": total_fixed,
            "backupPath": backup_path.to_string_lossy(),
        }))
    }
}
