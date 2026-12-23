use anyhow::{bail, ensure, Result};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;

pub struct Library {
    pub root: PathBuf,
    pub db: Connection,
}

impl Library {
    pub fn open(root: PathBuf) -> Result<Self> {
        for dir in ["originals", "thumbnails"] {
            fs::create_dir_all(root.join(dir))?;
        }
        let db = Connection::open(root.join("album.sqlite"))?;
        db.execute_batch(include_str!("schema.sql"))?;
        Ok(Self { root, db })
    }

    fn children(&self, album: Option<&str>) -> Result<Vec<Value>> {
        let mut stmt = self.db.prepare(
            "SELECT c.id,c.name,c.aliases,c.active,count(ap.photo_id)
 FROM children c LEFT JOIN photo_children pc ON pc.child_id=c.id
 LEFT JOIN album_photos ap ON ap.photo_id=pc.photo_id AND ap.album_id=?1 AND ap.trashed=0
 WHERE ?1 IS NULL OR c.active=1 GROUP BY c.id ORDER BY c.sort_order",
        )?;
        let rows=stmt.query_map([album],|r|Ok(json!({"id":r.get::<_,String>(0)?,"name":r.get::<_,String>(1)?,"aliases":r.get::<_,String>(2)?,"active":r.get::<_,bool>(3)?,"count":r.get::<_,i64>(4)?})))?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    fn stats(&self, id: &str) -> Result<Value> {
        let children = self.children(Some(id))?;
        let covered = children.iter().filter(|c| c["count"] != 0).count();
        let (total, bound, empty, trash): (i64, i64, i64, i64) = self.db.query_row(
            "SELECT count(*) FILTER(WHERE NOT trashed),
 count(*) FILTER(WHERE NOT trashed AND EXISTS(SELECT 1 FROM photo_children WHERE photo_id=p.id)),
 count(*) FILTER(WHERE NOT trashed AND checked_empty),count(*) FILTER(WHERE trashed)
 FROM album_photos ap JOIN photos p ON ap.photo_id=p.id WHERE album_id=?",
            [id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )?;
        Ok(
            json!({"children":children,"totalChildren":children.len(),"coveredChildren":covered,"totalPhotos":total,"boundPhotos":bound,"emptyPhotos":empty,"unmarkedPhotos":total-bound-empty,"trashPhotos":trash}),
        )
    }

    fn photos(&self, id: &str, query: &str) -> Result<Value> {
        let arg = |name: &str| {
            query
                .split('&')
                .find_map(|s| s.strip_prefix(name))
                .unwrap_or("")
        };
        let filter = arg("filter=");
        let child = arg("child=");
        let mut stmt=self.db.prepare("SELECT p.id,original_name,width,height,checked_empty,trashed,
 (SELECT json_group_array(child_id ORDER BY rowid) FROM photo_children WHERE photo_id=p.id)
 FROM album_photos ap JOIN photos p ON p.id=ap.photo_id WHERE album_id=? AND trashed=? ORDER BY sort_order,ap.rowid")?;
        let mut rows = stmt.query(params![id, filter == "trash"])?;
        let mut photos = vec![];
        while let Some(r) = rows.next()? {
            let children: Vec<String> = serde_json::from_str(&r.get::<_, String>(6)?)?;
            let empty: bool = r.get(4)?;
            if !child.is_empty() && !children.iter().any(|c| c == child) {
                continue;
            }
            if match filter {
                "bound" => children.is_empty(),
                "empty" => !empty,
                "unmarked" => empty || !children.is_empty(),
                _ => false,
            } {
                continue;
            }
            photos.push(json!({"id":r.get::<_,String>(0)?,"name":r.get::<_,String>(1)?,"width":r.get::<_,i64>(2)?,"height":r.get::<_,i64>(3)?,"checkedEmpty":empty,"trashed":r.get::<_,bool>(5)?,"children":children}));
        }
        Ok(json!({"total":photos.len(),"photos":photos}))
    }

    fn edit(&mut self, album: &str, id: &str, body: &Value, delete: bool) -> Result<()> {
        let tx = self.db.transaction()?;
        let trash: bool = tx.query_row(
            "SELECT trashed FROM album_photos WHERE album_id=? AND photo_id=?",
            [album, id],
            |r| r.get(0),
        )?;
        if delete {
            ensure!(
                trash && body["confirmed"] == true,
                "请先移到垃圾箱并确认删除"
            );
            tx.execute(
                "DELETE FROM album_photos WHERE album_id=? AND photo_id=?",
                [album, id],
            )?;
            if !tx
                .prepare("SELECT 1 FROM album_photos WHERE photo_id=?")?
                .exists([id])?
            {
                tx.execute("DELETE FROM photo_children WHERE photo_id=?", [id])?;
                tx.execute("DELETE FROM photos WHERE id=?", [id])?;
                tx.commit()?;
                fs::remove_file(self.root.join("originals").join(id))?;
                fs::remove_file(self.root.join("thumbnails").join(id))?;
                return Ok(());
            }
        } else if let Some(child) = body["childId"].as_str() {
            if body["bound"] == true {
                ensure!(
                    tx.prepare("SELECT 1 FROM children WHERE id=? AND active=1")?
                        .exists([child])?,
                    "孩子已停用"
                );
                tx.execute(
                    "INSERT OR IGNORE INTO photo_children VALUES(?,?)",
                    [id, child],
                )?;
                tx.execute("UPDATE photos SET checked_empty=0 WHERE id=?", [id])?;
            } else {
                tx.execute(
                    "DELETE FROM photo_children WHERE photo_id=? AND child_id=?",
                    [id, child],
                )?;
            }
        } else if let Some(empty) = body["checkedEmpty"].as_bool() {
            ensure!(
                !empty
                    || !tx
                        .prepare("SELECT 1 FROM photo_children WHERE photo_id=?")?
                        .exists([id])?,
                "请先取消姓名绑定"
            );
            tx.execute(
                "UPDATE photos SET checked_empty=? WHERE id=?",
                params![empty, id],
            )?;
        } else if let Some(value) = body["trashed"].as_bool() {
            tx.execute(
                "UPDATE album_photos SET trashed=? WHERE album_id=? AND photo_id=?",
                params![value, album, id],
            )?;
        }
        tx.commit()?;
        Ok(())
    }

    pub fn handle(&mut self, method: &str, url: &str, body: &Value) -> Result<Value> {
        let (path, query) = url.split_once('?').unwrap_or((url, ""));
        let parts: Vec<_> = path.split('/').collect();
        match (method, parts.as_slice()) {
            ("GET", ["albums"]) => {
                let mut stmt=self.db.prepare("SELECT a.id,a.name,a.created_at,count(ap.photo_id) FROM albums a LEFT JOIN album_photos ap ON a.id=ap.album_id GROUP BY a.id ORDER BY a.created_at DESC")?;
                let rows=stmt.query_map([],|r|Ok(json!({"id":r.get::<_,String>(0)?,"name":r.get::<_,String>(1)?,"createdAt":r.get::<_,String>(2)?,"count":r.get::<_,i64>(3)?})))?;
                Ok(Value::Array(rows.collect::<rusqlite::Result<_>>()?))
            }
            ("GET", ["children"]) => Ok(Value::Array(self.children(None)?)),
            ("POST", ["children"]) | ("PATCH", ["children", _]) => {
                let name = body["name"].as_str().unwrap_or("").trim();
                let aliases = body["aliases"].as_str().unwrap_or("").trim();
                let active = body["active"].as_bool().unwrap_or(true);
                ensure!(
                    !name.is_empty()
                        && name.chars().count() <= 80
                        && aliases.chars().count() <= 1000,
                    "姓名或别名无效"
                );
                if let Some(id) = parts.get(1) {
                    ensure!(
                        self.db.execute(
                            "UPDATE children SET name=?,aliases=?,active=? WHERE id=?",
                            params![name, aliases, active, id]
                        )? > 0,
                        "找不到孩子"
                    );
                } else {
                    self.db.execute("INSERT INTO children VALUES(lower(hex(randomblob(16))),?,?,?,(SELECT count(*) FROM children))",params![name,aliases,active])?;
                }
                Ok(Value::Null)
            }
            ("GET", ["albums", id, "stats"]) => self.stats(id),
            ("GET", ["albums", id, "photos"]) => self.photos(id, query),
            ("PATCH" | "DELETE", ["albums", album, "photos", id]) => {
                self.edit(album, id, body, method == "DELETE")?;
                Ok(Value::Null)
            }
            ("GET", ["albums", id, "export"]) => {
                let record:Option<String>=self.db.query_row("SELECT value FROM exports WHERE json_extract(value,'$.albumId')=? ORDER BY rowid DESC LIMIT 1",[id],|r|r.get(0)).optional()?;
                Ok(serde_json::from_str(record.as_deref().unwrap_or("null"))?)
            }
            ("GET", ["exports"]) => {
                let mut stmt = self
                    .db
                    .prepare("SELECT value FROM exports ORDER BY rowid DESC")?;
                let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
                let mut data = vec![];
                for row in rows {
                    data.push(serde_json::from_str(&row?)?);
                }
                Ok(Value::Array(data))
            }
            ("POST", ["exports", id, "open"]) => {
                let path: String = self.db.query_row(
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
                Ok(Value::Null)
            }
            _ => bail!("不支持此操作"),
        }
    }
}
