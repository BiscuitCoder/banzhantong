use crate::{
    files::{decode, digest, read},
    store::Library,
};
use anyhow::{ensure, Context, Result};
use base64::{engine::general_purpose::STANDARD, Engine};
use image::{codecs::jpeg::JpegEncoder, imageops, RgbImage};
use serde_json::{json, Value};
use std::fs;
fn jpeg(img: &RgbImage) -> Result<Vec<u8>> {
    let mut bytes = vec![];
    JpegEncoder::new_with_quality(&mut bytes, 94).encode_image(img)?;
    Ok(bytes)
}
fn data(img: &RgbImage) -> Result<String> {
    Ok(format!(
        "data:image/jpeg;base64,{}",
        STANDARD.encode(jpeg(img)?)
    ))
}
fn repair(img: &mut RgbImage, right: bool, bottom: bool, scale: f32) -> Result<()> {
    let (w, h) = (img.width() as usize, img.height() as usize);
    ensure!(w >= 5 && h >= 5, "选区太小");
    let light: Vec<_> = img
        .pixels()
        .map(|p| (p[0] as i32 + 2 * p[1] as i32 + p[2] as i32) / 4)
        .collect();
    let mut mask = vec![false; w * h];
    let size = |n: f32| (n * scale).round() as usize;
    let (mw, mh, dx, dy) = (size(286.), size(76.), size(30.), size(26.));
    if w >= mw + dx && h >= mh + dy && mh >= 10 {
        let template = image::load_from_memory(include_bytes!("../../lib/doubao-mask.png"))?
            .resize_exact(mw as u32, mh as u32, imageops::FilterType::Triangle)
            .to_luma8();
        let mut sum = [0i64; 2];
        let mut counts = [0i64; 2];
        for (x, y, v) in template.enumerate_pixels() {
            let i = (y as usize + if bottom { h - dy - mh } else { dy }) * w
                + x as usize
                + if right { w - dx - mw } else { dx };
            mask[i] = v[0] > 100;
            let k = mask[i] as usize;
            sum[k] += light[i] as i64;
            counts[k] += 1;
        }
        if sum[1] / counts[1].max(1) - sum[0] / counts[0].max(1) < 10 {
            mask.fill(false)
        }
    }
    let matched = mask.contains(&true);
    if !matched {
        let r = size(12.).max(6);
        for i in 0..mask.len() {
            let x = i % w;
            let y = i / w;
            mask[i] = [
                i - x.min(r),
                i + r.min(w - 1 - x),
                i - y.min(r) * w,
                i + r.min(h - 1 - y) * w,
            ]
            .iter()
            .any(|&j| light[i] - light[j] > 36);
        }
    }
    let radius = size(if matched { 6. } else { 3. }).max(1);
    let mut expanded = vec![false; w * h];
    for (i, &on) in mask.iter().enumerate() {
        if !on {
            continue;
        }
        let (x, y) = (i % w, i / w);
        for row in y.saturating_sub(radius)..=(y + radius).min(h - 1) {
            expanded[row * w + x.saturating_sub(radius)..=row * w + (x + radius).min(w - 1)]
                .fill(true);
        }
    }
    // Interpolate only masked strokes, keeping the crop border fixed.
    let points: Vec<_> = (w..w * (h - 1))
        .filter(|i| expanded[*i] && i % w > 0 && i % w < w - 1)
        .collect();
    ensure!(!points.is_empty(), "未检测到浅色笔画，请调整选区");
    let mut values: Vec<_> = img.as_raw().iter().map(|&v| v as f32).collect();
    for _ in 0..200 {
        let mut delta = 0f32;
        for i in &points {
            for c in 0..3 {
                let p = i * 3 + c;
                let diff = (values[p - 3] + values[p + 3] + values[p - w * 3] + values[p + w * 3])
                    / 4.
                    - values[p];
                values[p] += 1.65 * diff;
                delta = delta.max(diff.abs());
            }
        }
        if delta < 0.01 {
            break;
        }
    }
    for i in points {
        for c in 0..3 {
            img.as_mut()[3 * i + c] = values[3 * i + c].round().clamp(0., 255.) as u8;
        }
    }
    Ok(())
}
impl Library {
    pub fn watermark(&self, album: &str, id: &str, b: &Value) -> Result<Value> {
        ensure!(self.db.prepare("SELECT 1 FROM pictures WHERE album=? AND id=? AND processed IS NULL AND NOT trash")?.exists([album,id])?,"已处理的照片请先恢复原图");
        let mut img = decode(&read(&self.image_path(id)?)?)
            .context("该文件格式不支持去水印处理")?
            .to_rgb8();
        let corner = b["corner"].as_str().unwrap_or("br");
        let (right, bottom) = (corner.ends_with('r'), corner.starts_with('b'));
        let w = img.width() * b["width"].as_u64().unwrap_or(20).clamp(1, 45) as u32 / 100;
        let h = img.height() * b["height"].as_u64().unwrap_or(8).clamp(1, 30) as u32 / 100;
        let (x, y) = (
            if right { img.width() - w } else { 0 },
            if bottom { img.height() - h } else { 0 },
        );
        let before = imageops::crop_imm(&img, x, y, w, h).to_image();
        let mut after = before.clone();
        repair(
            &mut after,
            right,
            bottom,
            img.width().min(img.height()) as f32 / 1728.,
        )?;
        imageops::replace(&mut img, &after, x.into(), y.into());
        let bytes = jpeg(&img)?;
        let hash = digest(&bytes);
        if !b["confirmed"].is_null() {
            ensure!(b["confirmed"] == hash, "预览已变化，请重新处理");
            Self::remember(&self.db, album, id)?;
            fs::write(self.root.join("processed").join(&hash), bytes)?;
            self.db.execute(
                "UPDATE photos SET processed=?,original_hidden=0 WHERE id=?",
                [&hash, id],
            )?;
            return Ok(Value::Null);
        }
        if !b["full"].is_null() {
            return Ok(
                json!({"full":data(&imageops::thumbnail(&img,img.width().min(1800),img.height().min(1800)))?}),
            );
        }
        Ok(json!({"before":data(&before)?,"after":data(&after)?,"hash":hash}))
    }
}
