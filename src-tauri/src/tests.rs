use crate::store::Library;
use anyhow::Result;
use serde_json::{json, Value};
use std::{fs, path::Path, time::Duration};
fn confirm_reset(lib: &mut Library, items: Value) -> Result<()> {
    let token = lib.reset_data("prepare", &json!({"items":items}))?;
    let payload = json!({"items":items,"token":token});
    assert!(lib.reset_data("confirm", &payload).is_err());
    lib.reset.as_mut().unwrap().1 -= Duration::from_secs(6);
    assert!(lib
        .reset_data("confirm", &json!({"items":["unknown"],"token":token}))
        .is_err());
    lib.reset_data("confirm", &payload)?;
    assert!(lib.reset_data("confirm", &payload).is_err());
    Ok(())
}
#[test]
fn multi_class_lifecycle() -> Result<()> {
    let tmp = std::env::temp_dir().join(format!(
        "bzt-{}",
        chrono::Local::now().timestamp_nanos_opt().unwrap()
    ));
    let source = tmp.join("春游/原照片");
    fs::create_dir_all(&source)?;
    let file = source.join("合照.png");
    let mut img = image::RgbImage::from_pixel(800, 600, image::Rgb([60; 3]));
    for x in 700..740 {
        for y in 570..575 {
            img.put_pixel(x, y, image::Rgb([255; 3]));
        }
    }
    img.save(&file)?;
    let bytes = fs::read(&file)?;
    let mut lib = Library::open(tmp.join("app"))?;
    for name in ["小一班", "小二班"] {
        let id = lib.handle("POST", "classes", &json!({"name":name}))?;
        let endpoint = format!("classes/{}/kids", id.as_str().unwrap());
        let kid = json!({"name":"小雨","original":"小雨"});
        assert!(lib
            .handle("POST", &endpoint, &json!({"kids":[kid,kid]}))
            .is_err());
        lib.handle("POST", &endpoint, &json!({"kids":[kid]}))?;
    }
    let classes = lib.handle("GET", "classes", &Value::Null)?;
    let ids = classes
        .as_array()
        .unwrap()
        .iter()
        .map(|g| g["kids"][0]["id"].clone())
        .collect::<Vec<_>>();
    let mut albums = vec![];
    for name in ["运动会", "春游"] {
        let a = lib.handle("POST", "albums", &json!({"name":name,"ids":ids}))?;
        let id = a["albumId"].as_str().unwrap().to_owned();
        lib.open_sources(&id, vec![source.clone()])?;
        albums.push(id);
    }
    assert_eq!(
        lib.handle("GET", "albums", &Value::Null)?[0]["groups"]
            .as_array()
            .unwrap()
            .len(),
        2
    );
    assert!(!lib.root.join("originals").exists());
    let album = &albums[0];
    lib.open_sources(album, vec![])?;
    assert_eq!(
        lib.db
            .query_row("SELECT count(*) FROM photos", [], |r| r.get::<_, i64>(0))?,
        0
    );
    let path = format!("albums/{album}");
    let list = format!("{path}/photos");
    let photos = lib.handle("GET", &list, &Value::Null)?;
    let photo = photos["photos"][0]["id"].as_str().unwrap();
    let url = format!("{list}/{photo}");
    for id in &ids {
        lib.handle("PATCH", &url, &json!({"childId":id,"bound":true}))?;
    }
    assert_eq!(
        lib.handle("GET", &format!("albums/{}/stats", albums[1]), &Value::Null)?["boundPhotos"],
        0
    );
    assert_eq!(
        lib.handle("GET", &format!("{path}/stats"), &Value::Null)?["coveredChildren"],
        2
    );
    let wm = format!("{path}/watermark/{photo}");
    let preview = lib.handle("POST", &wm, &json!({}))?;
    lib.handle("POST", &wm, &json!({"confirmed":preview["hash"]}))?;
    assert_ne!(fs::read(lib.image_path(photo)?)?, bytes);
    let trash = lib.handle("GET", &format!("{list}?filter=trash"), &Value::Null)?;
    assert_eq!(trash["total"], 1);
    lib.handle(
        "PATCH",
        &format!("{url}-original"),
        &json!({"trashed":false,"confirmedReplacement":trash["photos"][0]["replacementId"]}),
    )?;
    assert_eq!(fs::read(lib.image_path(photo)?)?, bytes);
    confirm_reset(&mut lib, json!(["classes"]))?;
    assert_eq!(lib.handle("GET", "classes", &Value::Null)?, json!([]));
    assert_eq!(lib.image_path(photo)?, file.canonicalize()?);
    assert!(crate::files::thumb_path(&lib.root, photo, None).exists());
    let dest = tmp.join("移动后");
    fs::rename(&source, &dest)?;
    assert!(lib.export(album, &tmp).is_err());
    fs::rename(&dest, &source)?;
    let record = lib.export(album, &tmp)?;
    assert_eq!(record["copies"], 2);
    let export_id = record["id"].as_str().unwrap().to_owned();
    let exports_before = lib.handle("GET", "exports", &Value::Null)?;
    assert_eq!(exports_before.as_array().unwrap().len(), 1);
    lib.handle("DELETE", &format!("exports/{export_id}"), &Value::Null)?;
    let exports_after = lib.handle("GET", "exports", &Value::Null)?;
    assert_eq!(exports_after.as_array().unwrap().len(), 0);
    let dir = Path::new(record["path"].as_str().unwrap());
    assert!(dir.exists());
    for class in ["小一班", "小二班"] {
        assert!(dir.join(class).join("小雨").exists())
    }
    let second = lib.export(album, &tmp)?;
    let folder = Path::new(second["path"].as_str().unwrap());
    let delete_url = format!("exports/{}", second["id"].as_str().unwrap());
    let options = json!({"deleteFiles":true});
    let listing = folder.join("归档清单.json");
    let original = fs::read(&listing)?;
    fs::write(&listing, b"[]")?;
    assert!(lib.handle("DELETE", &delete_url, &options).is_err());
    assert_eq!(
        lib.handle("GET", "exports", &Value::Null)?
            .as_array()
            .unwrap()
            .len(),
        1
    );
    fs::write(listing, original)?;
    lib.handle("DELETE", &delete_url, &options)?;
    assert!(!folder.exists());
    assert!(dir.exists());
    assert_eq!(fs::read(lib.image_path(photo)?)?, bytes);
    let third = lib.export(album, &tmp)?;
    let folder = Path::new(third["path"].as_str().unwrap());
    let extra = folder.join("备注.txt");
    fs::write(&extra, "保留")?;
    lib.handle(
        "DELETE",
        &format!("exports/{}", third["id"].as_str().unwrap()),
        &options,
    )?;
    assert_eq!(fs::read_to_string(extra)?, "保留");
    assert_eq!(fs::read_dir(folder)?.count(), 1);
    let mut edit = json!({"ids":[ids[0]],"name":"运动会"});
    assert_eq!(lib.handle("PATCH", &path, &edit)?["affected"], 1);
    edit["confirmed"] = json!(1);
    lib.handle("PATCH", &path, &edit)?;
    assert_eq!(
        lib.handle("GET", &format!("{path}/stats"), &Value::Null)?["coveredChildren"],
        1
    );
    lib.handle("PATCH", &url, &json!({"trashed":true}))?;
    lib.handle("DELETE", &url, &json!({"confirmed":true}))?;
    confirm_reset(&mut lib, json!(["classes", "albums", "exports", "tags"]))?;
    assert_eq!(lib.handle("GET", "albums", &Value::Null)?, json!([]));
    assert!(!crate::files::thumb_path(&lib.root, photo, None).exists());
    assert!(dir.exists());
    assert_eq!(fs::read(source.join("合照.png"))?, bytes);
    drop(lib);
    fs::remove_dir_all(tmp)?;
    Ok(())
}

#[test]
fn thumbnail_generates_caches_and_prunes() -> Result<()> {
    let tmp = std::env::temp_dir().join(format!(
        "bzt-thumb-{}",
        chrono::Local::now().timestamp_nanos_opt().unwrap()
    ));
    let source = tmp.join("album");
    fs::create_dir_all(&source)?;
    let png_file = source.join("large.png");
    let bmp_file = source.join("sample.bmp");
    let tif_file = source.join("sample.tif");
    let img = image::RgbImage::from_pixel(1600, 1200, image::Rgb([40, 120, 110]));
    img.save(&png_file)?;
    img.save(&bmp_file)?;
    img.save(&tif_file)?;

    #[cfg(target_os = "macos")]
    {
        let heic_file = source.join("iphone.heic");
        let _ = std::process::Command::new("/usr/bin/sips")
            .args(["-s", "format", "heic"])
            .arg(&png_file)
            .args(["--out"])
            .arg(&heic_file)
            .status();
    }

    let mut lib = Library::open(tmp.join("app"))?;
    let cid = lib.handle("POST", "classes", &json!({"name":"测试班"}))?;
    let kid_url = format!("classes/{}/kids", cid.as_str().unwrap());
    lib.handle("POST", &kid_url, &json!({"kids":[{"name":"小雨","original":"小雨"}]}))?;
    let classes = lib.handle("GET", "classes", &Value::Null)?;
    let kid_id = classes[0]["kids"][0]["id"].clone();
    let a = lib.handle("POST", "albums", &json!({"name":"测试相册","ids":[kid_id]}))?;
    let album = a["albumId"].as_str().unwrap().to_owned();
    lib.open_sources(&album, vec![source.clone()])?;

    let list = lib.handle("GET", &format!("albums/{album}/photos"), &Value::Null)?;
    let photos = list["photos"].as_array().unwrap();
    assert!(photos.len() >= 3);

    for entry in photos {
        let photo_id = entry["id"].as_str().unwrap();
        let cache = crate::files::thumb_path(&lib.root, photo_id, None);
        assert!(cache.exists(), "missing thumbnail for {}", entry["name"]);
        let cached_bytes = fs::read(&cache)?;
        assert_eq!(image::guess_format(&cached_bytes)?, image::ImageFormat::Jpeg);
        let decoded = image::load_from_memory(&cached_bytes)?;
        assert_eq!(decoded.width(), 640);
        assert_eq!(decoded.height(), 480);
    }

    let first_id = photos[0]["id"].as_str().unwrap().to_owned();
    let first_cache = crate::files::thumb_path(&lib.root, &first_id, None);
    let cached_bytes = fs::read(&first_cache)?;
    let first_src = lib.image_path(&first_id)?;
    let second = crate::files::ensure_thumbnail(&lib.root, &first_id, None, &first_src)?;
    assert_eq!(cached_bytes, second);

    // Deleting the album prunes all thumbnails automatically.
    lib.handle("DELETE", &format!("albums/{album}"), &Value::Null)?;
    assert!(!first_cache.exists());

    drop(lib);
    fs::remove_dir_all(tmp)?;
    Ok(())
}
