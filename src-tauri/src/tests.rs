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
    crate::files::ensure_thumbnail(&lib.root, photo, None, &lib.image_path(photo)?)?;
    assert!(crate::files::thumb_path(&lib.root, photo, None).exists());
    let dest = tmp.join("移动后");
    fs::rename(&source, &dest)?;
    let default_name = lib.default_export_name(album)?;
    let timestamp = default_name.strip_prefix("运动会-").unwrap();
    assert_eq!(timestamp.len(), 14);
    assert!(timestamp.bytes().all(|c| c.is_ascii_digit()));
    let target = tmp.join(default_name);
    assert!(lib.export(album, &target).is_err());
    assert!(!target.exists());
    fs::rename(&dest, &source)?;
    let record = lib.export(album, &target)?;
    assert_eq!(Path::new(record["path"].as_str().unwrap()), target);
    assert!(lib.export(album, &target).is_err());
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
        assert!(!dir.join(class).exists());
        let member = dir.join(format!("小雨（{class}）"));
        assert!(fs::read_dir(member)?.next().unwrap()?.path().is_file());
    }
    let second = lib.export(album, &tmp.join("家长分享版"))?;
    assert_eq!(second["folderName"], "家长分享版");
    assert_eq!(second["name"], "运动会");
    let folder = Path::new(second["path"].as_str().unwrap());
    let delete_url = format!("exports/{}", second["id"].as_str().unwrap());
    let options = json!({"deleteFiles":true});
    let listing = folder.join(".archive.json");
    assert!(!folder.join("归档清单.json").exists());
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        assert_ne!(fs::metadata(&listing)?.file_attributes() & 0x2, 0);
    }
    assert_eq!(crate::files::archive_manifest(folder), Some(listing.clone()));
    let legacy = dir.join("归档清单.json");
    fs::rename(dir.join(".archive.json"), &legacy)?;
    assert_eq!(crate::files::archive_manifest(dir), Some(legacy));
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
    fs::write(&listing, original)?;
    let extra = folder.join("备注.txt");
    fs::write(&extra, "保留")?;
    assert!(lib.handle("DELETE", &delete_url, &options).is_err());
    assert_eq!(fs::read_to_string(&extra)?, "保留");
    fs::remove_file(extra)?;
    lib.handle("DELETE", &delete_url, &options)?;
    assert!(!folder.exists());
    assert!(dir.exists());
    assert_eq!(fs::read(lib.image_path(photo)?)?, bytes);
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
        assert!(!cache.exists(), "import should only index files");
        crate::files::ensure_thumbnail(&lib.root, photo_id, None, &lib.image_path(photo_id)?)?;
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

#[test]
fn indexes_multiformat_files_skips_hidden_and_exports() -> Result<()> {
    let tmp = std::env::temp_dir().join(format!(
        "bzt-multi-{}",
        chrono::Local::now().timestamp_nanos_opt().unwrap()
    ));
    let source = tmp.join("files");
    fs::create_dir_all(&source)?;

    // Animated GIF (1x1 minimal valid GIF)
    let gif_bytes: &[u8] = b"GIF89a\x01\x00\x01\x00\x80\x00\x00\xff\xff\xff\x00\x00\x00!\xf9\x04\x01\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;";
    fs::write(source.join("动图.gif"), gif_bytes)?;
    fs::write(source.join("说明.txt"), "活动说明内容")?;
    fs::write(source.join("报告.pdf"), b"%PDF-1.4\n%invalid test pdf\n")?;
    fs::write(source.join("方案.docx"), b"not-a-real-docx")?;
    fs::write(source.join("素材包.zip"), b"PK\x03\x04mockzip")?;
    fs::write(source.join("录音.mp3"), b"ID3mockmp3")?;
    // Hidden / system files that must be skipped.
    fs::write(source.join("._hidden.jpg"), b"appledouble")?;
    fs::write(source.join(".DS_Store"), b"dsstore")?;
    fs::write(source.join("Thumbs.db"), b"thumbs")?;

    let mut lib = Library::open(tmp.join("app"))?;
    let cid = lib.handle("POST", "classes", &json!({"name":"资料组"}))?;
    let kid_url = format!("classes/{}/kids", cid.as_str().unwrap());
    lib.handle("POST", &kid_url, &json!({"kids":[{"name":"小雨","original":"小雨"}]}))?;
    let classes = lib.handle("GET", "classes", &Value::Null)?;
    let kid_id = classes[0]["kids"][0]["id"].as_str().unwrap().to_owned();
    let a = lib.handle("POST", "albums", &json!({"name":"混合资料","ids":[kid_id]}))?;
    let album = a["albumId"].as_str().unwrap().to_owned();
    lib.open_sources(&album, vec![source.clone()])?;

    let list = lib.handle("GET", &format!("albums/{album}/photos"), &Value::Null)?;
    let photos = list["photos"].as_array().unwrap();
    let names: Vec<&str> = photos.iter().map(|p| p["name"].as_str().unwrap()).collect();
    assert_eq!(photos.len(), 6, "unexpected indexed files: {names:?}");
    for expected in ["动图.gif", "说明.txt", "报告.pdf", "方案.docx", "素材包.zip", "录音.mp3"] {
        assert!(names.contains(&expected), "missing {expected} in {names:?}");
    }
    for ignored in ["._hidden.jpg", ".DS_Store", "Thumbs.db"] {
        assert!(!names.contains(&ignored), "should ignore {ignored}");
    }

    // Corrupt docx should fail thumbnail generation and record a .none negative cache marker.
    let docx_entry = photos.iter().find(|p| p["name"] == "方案.docx").unwrap();
    let docx_id = docx_entry["id"].as_str().unwrap();
    let docx_src = lib.image_path(docx_id)?;
    let _ = crate::files::ensure_thumbnail(&lib.root, docx_id, None, &docx_src);
    let none_marker = crate::files::nothumb_path(&lib.root, docx_id, None);
    let docx_jpg = crate::files::thumb_path(&lib.root, docx_id, None);
    assert!(none_marker.exists() || docx_jpg.exists());

    // Tag zip and gif, then export and confirm original extensions are preserved.
    let zip_id = photos.iter().find(|p| p["name"] == "素材包.zip").unwrap()["id"].as_str().unwrap();
    let gif_id = photos.iter().find(|p| p["name"] == "动图.gif").unwrap()["id"].as_str().unwrap();
    for pid in [zip_id, gif_id] {
        lib.handle(
            "PATCH",
            &format!("albums/{album}/photos/{pid}"),
            &json!({"childId": kid_id, "bound": true}),
        )?;
    }
    let exported = lib.export(&album, &tmp.join("资料归档"))?;
    assert_eq!(exported["copies"], 2);
    let export_dir = Path::new(exported["path"].as_str().unwrap()).join("小雨");
    let exported_exts: Vec<String> = fs::read_dir(&export_dir)?
        .filter_map(|e| e.ok()?.path().extension()?.to_str().map(|s| s.to_ascii_lowercase()))
        .collect();
    assert!(exported_exts.contains(&"zip".to_owned()), "expected .zip in {exported_exts:?}");
    assert!(exported_exts.contains(&"gif".to_owned()), "expected .gif in {exported_exts:?}");

    // Deleting the album prunes both .jpg thumbnails and .none negative cache markers.
    lib.handle("DELETE", &format!("albums/{album}"), &Value::Null)?;
    assert!(!none_marker.exists());
    assert!(!docx_jpg.exists());

    drop(lib);
    fs::remove_dir_all(tmp)?;
    Ok(())
}

#[test]
fn health_check_and_repair_covers_corrupt_missing_cache_and_exports() -> Result<()> {
    let tmp = std::env::temp_dir().join(format!(
        "bzt-health-{}",
        chrono::Local::now().timestamp_nanos_opt().unwrap()
    ));
    let source = tmp.join("素材");
    fs::create_dir_all(&source)?;

    // Corrupt decode must return Err without panicking.
    assert!(crate::files::decode(b"not a real jpeg").is_err());

    let bad_img = source.join("损坏.jpg");
    fs::write(&bad_img, b"<html>not an image</html>")?;
    let gone_img = source.join("消失.jpg");
    fs::write(&gone_img, b"missing-after-insert")?;

    let mut lib = Library::open(tmp.join("app"))?;
    let cid = lib.handle("POST", "classes", &json!({"name":"测试组"}))?;
    let cid = cid.as_str().unwrap();
    lib.handle(
        "POST",
        &format!("classes/{cid}/kids"),
        &json!({"kids":[{"name":"标签A","original":"标签A"}]}),
    )?;
    let kid_id = lib.handle("GET", "classes", &Value::Null)?[0]["kids"][0]["id"]
        .as_str()
        .unwrap()
        .to_owned();
    let album_id = lib
        .handle("POST", "albums", &json!({"name":"测试相册","ids":[kid_id]}))?["albumId"]
        .as_str()
        .unwrap()
        .to_owned();

    // Seed corrupt and missing photo rows directly into photos.
    lib.db.execute(
        "INSERT INTO photos(id, album, digest, path, name, width, height) VALUES(?,?,?,?,?,?,?)",
        [
            "p-bad",
            &album_id,
            "d-bad",
            bad_img.to_str().unwrap(),
            "损坏.jpg",
            "100",
            "100",
        ],
    )?;
    lib.db.execute(
        "INSERT INTO photos(id, album, digest, path, name, width, height) VALUES(?,?,?,?,?,?,?)",
        [
            "p-gone",
            &album_id,
            "d-gone",
            gone_img.to_str().unwrap(),
            "消失.jpg",
            "100",
            "100",
        ],
    )?;
    fs::remove_file(&gone_img)?;

    // Seed broken/orphan caches.
    let thumb_dir = lib.root.join("thumb");
    fs::create_dir_all(&thumb_dir)?;
    fs::write(thumb_dir.join("zero.jpg"), b"")?;
    fs::write(thumb_dir.join("orphan.jpg"), b"12345")?;
    fs::write(thumb_dir.join("leftover.tmp"), b"tmp")?;
    fs::write(thumb_dir.join("failed.none"), b"")?;

    // Seed stale export record.
    let gone_export = tmp.join("不存在的归档");
    lib.db.execute(
        "INSERT INTO exports(id, value) VALUES(?, ?)",
        [
            "exp-1",
            &json!({"id":"exp-1","path":gone_export,"name":"旧归档"}).to_string(),
        ],
    )?;

    let report = lib.handle("POST", "health/check", &Value::Null)?;
    assert_eq!(report["healthy"], false);
    let items = report["items"].as_array().unwrap();
    let count_of = |id: &str| {
        items
            .iter()
            .find(|i| i["id"] == id)
            .unwrap()["count"]
            .as_u64()
            .unwrap()
    };
    assert_eq!(count_of("corruptFiles"), 1);
    assert_eq!(count_of("missingSources"), 1);
    assert_eq!(count_of("thumbCache"), 4);
    assert_eq!(count_of("staleExports"), 1);

    let result = lib.handle(
        "POST",
        "health/repair",
        &json!({"items":["corruptFiles","missingSources","thumbCache","staleExports","database"]}),
    )?;
    assert!(result["totalFixed"].as_u64().unwrap() >= 7);
    assert!(lib.root.join("album.sqlite.bak").is_file());
    // Original file on disk must never be deleted by repair.
    assert!(bad_img.is_file());
    // Corrupt file should be added to excluded so refresh won't re-import it.
    let excluded_count: i64 = lib.db.query_row("SELECT count(*) FROM excluded", [], |r| r.get(0))?;
    assert_eq!(excluded_count, 1);

    let after = lib.handle("POST", "health/check", &Value::Null)?;
    assert_eq!(after["healthy"], true);

    drop(lib);
    fs::remove_dir_all(tmp)?;
    Ok(())
}

#[test]
fn batch_rename_and_convert_tools() -> Result<()> {
    let tmp = std::env::temp_dir().join(format!(
        "bzt-tools-{}",
        chrono::Local::now().timestamp_nanos_opt().unwrap()
    ));
    let src_dir = tmp.join("source");
    let copy_dir = tmp.join("renamed");
    let conv_dir = tmp.join("converted");
    fs::create_dir_all(&src_dir)?;

    let p1 = src_dir.join("a.png");
    let p2 = src_dir.join("b.png");
    image::RgbImage::from_pixel(1200, 800, image::Rgb([40, 120, 110])).save(&p1)?;
    image::RgbImage::from_pixel(600, 400, image::Rgb([200, 160, 80])).save(&p2)?;

    let mut lib = Library::open(tmp.join("app"))?;
    let cid = lib.handle("POST", "classes", &json!({"name":"工具测试"}))?;
    let cid = cid.as_str().unwrap();
    lib.handle(
        "POST",
        &format!("classes/{cid}/kids"),
        &json!({"kids":[{"name":"精选","original":"精选"}]}),
    )?;
    let kid_id = lib.handle("GET", "classes", &Value::Null)?[0]["kids"][0]["id"]
        .as_str()
        .unwrap()
        .to_owned();
    let album_id = lib
        .handle("POST", "albums", &json!({"name":"商品图","ids":[kid_id]}))?["albumId"]
        .as_str()
        .unwrap()
        .to_owned();
    lib.open_sources(&album_id, vec![src_dir.clone()])?;
    let photos = lib.handle("GET", &format!("albums/{album_id}/photos"), &Value::Null)?;
    let a_id = photos["photos"]
        .as_array()
        .unwrap()
        .iter()
        .find(|p| p["name"] == "a.png")
        .unwrap()["id"]
        .as_str()
        .unwrap()
        .to_owned();
    let b_id = photos["photos"]
        .as_array()
        .unwrap()
        .iter()
        .find(|p| p["name"] == "b.png")
        .unwrap()["id"]
        .as_str()
        .unwrap()
        .to_owned();
    lib.handle(
        "PATCH",
        &format!("albums/{album_id}/photos/{a_id}"),
        &json!({"childId": kid_id, "bound": true}),
    )?;

    // 1. Copy rename leaves originals intact.
    let copy_res = lib.handle(
        "POST",
        "tools/rename",
        &json!({
            "mode": "copy",
            "albumId": album_id,
            "outputDir": copy_dir,
            "entries": [
                {"photoId": a_id, "newName": "商品_001.png"},
                {"photoId": b_id, "newName": "商品_002.png"}
            ]
        }),
    )?;
    assert_eq!(copy_res["succeeded"], 2);
    assert!(copy_dir.join("商品_001.png").is_file());
    assert!(p1.is_file());

    // 2. In-place swapped rename keeps tags intact and updates DB name/path.
    let swap_res = lib.handle(
        "POST",
        "tools/rename",
        &json!({
            "mode": "inplace",
            "albumId": album_id,
            "entries": [
                {"photoId": a_id, "newName": "b.png"},
                {"photoId": b_id, "newName": "a.png"}
            ]
        }),
    )?;
    assert_eq!(swap_res["succeeded"], 2);
    let after_photos = lib.handle("GET", &format!("albums/{album_id}/photos"), &Value::Null)?;
    let moved_a = after_photos["photos"]
        .as_array()
        .unwrap()
        .iter()
        .find(|p| p["id"] == a_id)
        .unwrap();
    assert_eq!(moved_a["name"], "b.png");
    assert_eq!(moved_a["children"][0], kid_id);

    // 3. Batch convert PNG -> JPG with maxEdge resize.
    let conv_res = lib.handle(
        "POST",
        "tools/convert",
        &json!({
            "format": "jpg",
            "quality": 82,
            "maxEdge": 600,
            "outputDir": conv_dir,
            "entries": [
                {"photoId": a_id, "name": "b.png"}
            ]
        }),
    )?;
    assert_eq!(conv_res["succeeded"], 1);
    let out_jpg = conv_dir.join("b.jpg");
    assert!(out_jpg.is_file());
    let (w, h) = image::image_dimensions(&out_jpg)?;
    assert_eq!(w.max(h), 600);

    // 4. Folder scan detects supported files.
    let scanned = lib.handle("POST", "tools/scan-folder", &json!({"path": conv_dir}))?;
    assert_eq!(scanned["files"].as_array().unwrap().len(), 1);

    drop(lib);
    fs::remove_dir_all(tmp)?;
    Ok(())
}
