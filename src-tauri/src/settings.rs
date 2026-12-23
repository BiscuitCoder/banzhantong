use crate::store::Library;
use anyhow::{bail, ensure, Context, Result};
use serde_json::{json, Value};
use std::{fs, time::Instant};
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
}
