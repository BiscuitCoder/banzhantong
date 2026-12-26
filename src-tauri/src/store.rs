use anyhow::{bail, ensure, Context, Result};
use rusqlite::{params, Connection, OptionalExtension, Params};
use serde_json::{json, Value};
use std::{fs, path::PathBuf, time::Instant};
pub struct Library {
    pub root: PathBuf,
    pub db: Connection,
    pub reset: Option<(Value, Instant, String)>,
}
pub fn field<'a>(v: &'a Value, k: &str) -> Result<&'a str> {
    let s = v[k].as_str().unwrap_or("").trim();
    ensure!(
        !s.is_empty() && s.chars().count() <= 80,
        "请输入有效的名称或标识（最多 80 字）"
    );
    Ok(s)
}
fn rows(db: &Connection, sql: &str, args: impl Params) -> Result<Vec<Value>> {
    let mut stmt = db.prepare(sql)?;
    let mut result = vec![];
    for item in stmt.query_map(args, |r| r.get::<_, String>(0))? {
        result.push(serde_json::from_str(&item?)?)
    }
    Ok(result)
}
impl Library {
    pub fn open(root: PathBuf) -> Result<Self> {
        fs::create_dir_all(root.join("processed"))?;
        let db = Connection::open(root.join("album.sqlite"))?;
        db.execute_batch(include_str!("schema.sql"))?;
        Ok(Self {
            db,
            root,
            reset: None,
        })
    }
    fn roster(&self, id: &str) -> Result<Vec<Value>> {
        rows(&self.db, MEMBERS, [id])
    }
    fn stats(&self, id: &str) -> Result<Value> {
        let kids = self.roster(id)?;
        let covered = kids.iter().filter(|c| c["count"] != 0).count();
        let (total, bound, empty, trash): (i64, i64, i64, i64) = self.db.query_row(
            "SELECT count(*) FILTER(WHERE NOT trash),count(*) FILTER(WHERE NOT trash
                  AND EXISTS(SELECT 1 FROM tags WHERE photo=p.id)), count(*) FILTER(WHERE
                  NOT trash AND empty),count(*) FILTER(WHERE trash)+count(*) FILTER(WHERE
                  processed IS NOT NULL AND NOT original_hidden) FROM pictures p WHERE album=?",
            [id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )?;
        Ok(
            json!({"children":kids,"totalChildren":kids.len(),"coveredChildren":covered,
 "totalPhotos":total,"boundPhotos":bound,"emptyPhotos":empty,"unmarkedPhotos":total-bound-empty,"trashPhotos":trash}),
        )
    }
    fn list(&self, album: &str, query: &str) -> Result<Value> {
        let arg = |key: &str| {
            query
                .split('&')
                .find_map(|s| s.strip_prefix(key))
                .unwrap_or("")
        };
        let filter = arg("filter=");
        let mut photos = vec![];
        let records = rows(&self.db, PHOTOS, [album, arg("child=")])?;
        for mut p in records {
            if filter == "trash" && p["original"] == 1 {
                let mut old = p.clone();
                old["replacementId"] = p["version"].clone();
                old["id"] = json!(format!("{}-original", p["id"].as_str().unwrap()));
                old["trashed"] = json!(true);
                old["version"] = Value::Null;
                photos.push(old);
            }
            let tagged = !p["children"].as_array().unwrap().is_empty();
            if (p["trashed"] == true) != (filter == "trash")
                || match filter {
                    "unmarked" => tagged || p["checkedEmpty"] == true,
                    "bound" => !tagged,
                    "empty" => p["checkedEmpty"] != true,
                    _ => false,
                }
            {
                continue;
            }
            p["original"] = Value::Null;
            photos.push(p);
        }
        Ok(json!({"total":photos.len(),"photos":photos}))
    }
    fn edit(&mut self, album: &str, key: &str, b: &Value, delete: bool) -> Result<Value> {
        let id = key.trim_end_matches("-original");
        let tx = self.db.transaction()?;
        Self::remember(&tx, album, id)?;
        let (trash, version, hidden): (bool, Option<String>, bool) = tx.query_row(
            "SELECT trash,processed,original_hidden FROM photos WHERE album=? AND id=?",
            [album, id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )?;
        if key != id {
            ensure!(!hidden && version.is_some(), "原图状态已变化");
            if delete {
                ensure!(b["confirmed"] == true, "请确认删除");
                tx.execute("UPDATE photos SET original_hidden=1 WHERE id=?", [id])?;
            } else {
                ensure!(
                    b["trashed"] == false && json!(version) == b["confirmedReplacement"],
                    "请刷新后再恢复"
                );
                tx.execute("UPDATE photos SET processed=NULL,trash=0 WHERE id=?", [id])?;
            }
        } else if delete {
            ensure!(trash && b["confirmed"] == true, "请先移入垃圾箱并确认删除");
            if version.is_some() && !hidden {
                tx.execute("UPDATE photos SET processed=NULL WHERE id=?", [id])?;
            } else {
                tx.execute(
                    "INSERT OR IGNORE INTO excluded SELECT album,path FROM photos WHERE id=?",
                    [id],
                )?;
                tx.execute("DELETE FROM listing WHERE id=?", [id])?;
                tx.execute("DELETE FROM photos WHERE id=?", [id])?;
            }
        } else if let Some(v) = b["trashed"].as_bool() {
            tx.execute("UPDATE photos SET trash=? WHERE id=?", params![v, id])?;
        } else {
            ensure!(!trash, "请先恢复照片");
            if let Some(child) = b["childId"].as_str() {
                if b["bound"] == true {
                    tx.execute(
                        "INSERT OR IGNORE INTO tags VALUES(?,?,?)",
                        [album, id, child],
                    )?;
                    tx.execute("UPDATE photos SET empty=0 WHERE id=?", [id])?;
                } else {
                    tx.execute("DELETE FROM tags WHERE photo=? AND child=?", [id, child])?;
                }
            } else if let Some(empty) = b["checkedEmpty"].as_bool() {
                ensure!(
                    !empty
                        || !tx
                            .prepare("SELECT 1 FROM tags WHERE photo=?")?
                            .exists([id])?,
                    "请先取消姓名绑定"
                );
                tx.execute("UPDATE photos SET empty=? WHERE id=?", params![empty, id])?;
            }
        }
        tx.commit()?;
        if delete || key != id {
            self.prune()?;
        }
        Ok(Value::Null)
    }
    fn save_album(&mut self, existing: Option<&str>, b: &Value) -> Result<Value> {
        let ids = b["ids"].as_array().context("请选择标签")?;
        ensure!(!ids.is_empty(), "至少选择一个标签");
        let name = field(b, "name")?;
        let tx = self.db.transaction()?;
        let id: String = if let Some(id) = existing {
            ensure!(
                tx.execute("UPDATE albums SET name=? WHERE id=?", [name, id])? > 0,
                "找不到相册"
            );
            let selected = serde_json::to_string(ids)?;
            let affected: i64 = tx.query_row(
                "SELECT count(DISTINCT photo) FROM tags WHERE album=? AND child NOT IN
                  (SELECT value FROM json_each(?))",
                [id, &selected],
                |r| r.get(0),
            )?;
            if affected > 0 && b["confirmed"] != affected {
                return Ok(json!({"affected":affected}));
            }
            tx.execute(
                "DELETE
                 FROM members
                 WHERE album=?
                 AND child NOT IN (SELECT value
                 FROM json_each(?))",
                [id, &selected],
            )?;
            id.into()
        } else {
            tx.query_row(
                "INSERT INTO albums(name,created) VALUES(?,datetime('now')) RETURNING id",
                [name],
                |r| r.get(0),
            )?
        };
        for kid in ids {
            let kid = kid.as_str().context("标签格式错误")?;
            if tx
                .prepare("SELECT 1 FROM members WHERE album=? AND child=?")?
                .exists([&id, kid])?
            {
                continue;
            }
            let n = tx
                .execute(
                    "INSERT INTO members SELECT ?1,c.id,g.id,coalesce((SELECT class FROM
                  members WHERE album=?1 AND class_id=g.id LIMIT
                  1),g.name),c.name,c.original||','||c.aliases FROM children c JOIN classes
                  g ON g.id=c.class_id WHERE c.id=?2",
                    [&id, kid],
                )
                .context("相册内存在同组同名，请先修改显示名")?;
            ensure!(n == 1, "标签组列表已变化，请刷新");
        }
        tx.commit()?;
        Ok(json!({"albumId":id}))
    }
    pub fn handle(&mut self, method: &str, url: &str, b: &Value) -> Result<Value> {
        let (path, query) = url.split_once('?').unwrap_or((url, ""));
        let parts: Vec<_> = path.split('/').collect();
        let db = &self.db;
        match (method, parts.as_slice()) {
            ("GET", ["classes"]) => return Ok(Value::Array(rows(db, CLASSES, [])?)),
            ("POST", ["classes"]) => {
                return Ok(json!(db
                    .query_row(
                        "INSERT INTO classes(name) VALUES(?) RETURNING id",
                        [field(b, "name")?],
                        |r| r.get::<_, String>(0)
                    )
                    .context("标签组名称已存在")?))
            }
            ("PATCH", ["classes", id]) => {
                db.execute(
                    "UPDATE classes SET name=? WHERE id=?",
                    [field(b, "name")?, id],
                )
                .context("标签组名称已存在")?;
            }
            ("DELETE", ["classes", id]) => {
                db.execute("DELETE FROM classes WHERE id=?", [id])?;
            }
            ("POST", ["classes", id, "kids"]) => {
                let tx = self.db.transaction()?;
                for kid in b["kids"].as_array().context("请输入姓名")? {
                    tx.execute(
                        "INSERT INTO children(class_id,original,name,aliases) VALUES(?,?,?,?)",
                        [
                            *id,
                            field(kid, "original")?,
                            field(kid, "name")?,
                            kid["aliases"].as_str().unwrap_or(""),
                        ],
                    )
                    .context("同组显示名称重复，请手动区分")?;
                }
                tx.commit()?;
            }
            ("PATCH", ["kids", id]) => {
                db.execute(
                    "UPDATE children SET name=?,aliases=? WHERE id=?",
                    [field(b, "name")?, b["aliases"].as_str().unwrap_or(""), id],
                )
                .context("同组显示名重复")?;
            }
            ("DELETE", ["kids", id]) => {
                db.execute("DELETE FROM children WHERE id=?", [id])?;
            }
            ("GET", ["albums"]) => return Ok(Value::Array(rows(db, ALBUMS, [])?)),
            ("POST", ["albums"]) => return self.save_album(None, b),
            ("PATCH", ["albums", id]) => return self.save_album(Some(id), b),
            ("DELETE", ["albums", id]) => {
                db.execute("DELETE FROM albums WHERE id=?", [id])?;
                self.prune()?;
            }
            ("POST", ["albums", id, "refresh"]) => return self.open_sources(id, vec![]),
            ("GET", ["albums", id, "stats"]) => return self.stats(id),
            ("GET", ["albums", id, "photos"]) => return self.list(id, query),
            ("PATCH" | "DELETE", ["albums", album, "photos", id]) => {
                return self.edit(album, id, b, method == "DELETE")
            }
            ("POST", ["albums", _album, "photos", id, "reveal"]) => {
                crate::files::reveal_in_folder(&self.source_path(id)?)?;
            }
            ("POST", ["albums", album, "watermark", id]) => return self.watermark(album, id, b),
            ("GET", ["albums", id, "export"]) => {
                let record: Option<String> = db
                    .query_row(
                        "SELECT value FROM exports WHERE json_extract(value,'$.albumId')=? ORDER BY
                  rowid DESC LIMIT 1",
                        [id],
                        |r| r.get(0),
                    )
                    .optional()?;
                return Ok(serde_json::from_str(record.as_deref().unwrap_or("null"))?);
            }
            ("GET", ["exports"]) => {
                return Ok(Value::Array(rows(
                    db,
                    "SELECT value FROM exports ORDER BY rowid DESC",
                    [],
                )?))
            }
            ("POST", ["exports", id, "open"]) => {
                let path: String = db.query_row(
                    "SELECT json_extract(value,'$.path') FROM exports WHERE id=?",
                    [id],
                    |r| r.get(0),
                )?;
                ensure!(std::path::Path::new(&path).is_dir(), "归档目录已移动或删除");
                std::process::Command::new(if cfg!(windows) {
                    "explorer.exe"
                } else {
                    "open"
                })
                .arg(path)
                .spawn()?;
            }
            ("DELETE", ["exports", id]) => {
                if b["deleteFiles"] == true {
                    let value: String =
                        db.query_row("SELECT value FROM exports WHERE id=?", [id], |r| r.get(0))?;
                    crate::files::trash_export_files(&serde_json::from_str(&value)?)?;
                }
                db.execute("DELETE FROM exports WHERE id=?", [id])?;
            }
            ("POST", ["reset", op]) => return self.reset_data(op, b),
            ("POST", ["health", "check"]) => return self.health_check(),
            ("POST", ["health", "repair"]) => return self.health_repair(b),
            ("POST", ["tools", "scan-folder"]) => {
                let path = b["path"].as_str().context("请选择文件夹")?;
                return crate::tools::scan_folder(std::path::Path::new(path));
            }
            ("POST", ["tools", "rename"]) => return self.batch_rename(b),
            ("POST", ["tools", "convert"]) => return self.batch_convert(b),
            _ => bail!("不支持此操作"),
        }
        Ok(Value::Null)
    }
}

const CLASSES: &str = "SELECT json_object('id',g.id,'name',g.name,'kids', (SELECT
                  json_group_array(json_object('id',id,'name',name,'original',original,'aliases',aliases,'active',json('true')))
                  FROM children WHERE class_id=g.id)) FROM classes g ORDER BY rowid";

const ALBUMS: &str = "SELECT
                  json_object('id',a.id,'name',name,'createdAt',created,'count',(SELECT
                  count(*) FROM pictures WHERE album=a.id AND NOT trash), 'groups',(SELECT
                  json_group_array(json_object('id',class_id,'name',class)) FROM (SELECT
                  DISTINCT class_id,class FROM members WHERE album=a.id))) FROM albums a
                  ORDER BY rowid DESC";

const PHOTOS: &str = "SELECT json_object('id',id,'name',name,'width',width,'height',height,
                  'children',(SELECT json_group_array(child ORDER BY rowid) FROM tags WHERE
                  photo=p.id),
                  'checkedEmpty',json(iif(empty,'true','false')),'trashed',json(iif(trash,'true','false')),
                  'version',processed,'original',processed IS NOT NULL AND NOT
                  original_hidden) FROM pictures p WHERE album=?1 AND (?2='' OR EXISTS(SELECT
                  1 FROM tags WHERE photo=p.id AND child=?2)) ORDER BY path";

const MEMBERS: &str = "SELECT
                  json_object('id',child,'name',name,'classId',class_id,'group',class,'aliases',aliases,'active',json('true'),
                  'count',(SELECT count(*) FROM tags t JOIN pictures p ON t.photo=p.id WHERE
                  t.album=m.album AND t.child=m.child AND NOT p.trash), 'links',(SELECT
                  count(*) FROM tags t WHERE t.album=m.album AND t.child=m.child)) FROM
                  members m WHERE album=? ORDER BY class";
