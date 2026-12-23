PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS classes(id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),name TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS children(
 id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), class_id TEXT REFERENCES classes ON DELETE CASCADE,
 original TEXT NOT NULL,name TEXT NOT NULL,aliases TEXT NOT NULL, UNIQUE(class_id,name)
);
CREATE TABLE IF NOT EXISTS albums(id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), name TEXT NOT NULL, created TEXT NOT NULL);
-- Historical class and child IDs outlive the editable directory.
CREATE TABLE IF NOT EXISTS members(
 album TEXT REFERENCES albums ON DELETE CASCADE, child TEXT NOT NULL,class_id TEXT NOT NULL,
 class TEXT NOT NULL,name TEXT NOT NULL,aliases TEXT NOT NULL, PRIMARY KEY(album,child), UNIQUE(album,class,name)
);
CREATE TABLE IF NOT EXISTS photos(
 id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), album TEXT REFERENCES albums ON DELETE CASCADE,
 digest TEXT NOT NULL,path TEXT NOT NULL,name TEXT NOT NULL,width INTEGER,height INTEGER,
 empty INTEGER DEFAULT 0,trash INTEGER DEFAULT 0,processed TEXT,original_hidden INTEGER DEFAULT 0,
 UNIQUE(album,digest),UNIQUE(album,id)
);
CREATE TABLE IF NOT EXISTS tags(
 album TEXT,photo TEXT,child TEXT,PRIMARY KEY(photo,child),
 FOREIGN KEY(album,photo) REFERENCES photos(album,id) ON DELETE CASCADE,
 FOREIGN KEY(album,child) REFERENCES members(album,child) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS member_tags ON tags(album,child);
CREATE TABLE IF NOT EXISTS exports(id TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS sources(album TEXT REFERENCES albums ON DELETE CASCADE,path TEXT,PRIMARY KEY(album,path));
CREATE TABLE IF NOT EXISTS excluded(album TEXT REFERENCES albums ON DELETE CASCADE,path TEXT,PRIMARY KEY(album,path));
-- Only edits live in photos. Unedited directory entries last for this connection.
PRAGMA temp_store=MEMORY;
CREATE INDEX IF NOT EXISTS edited_paths ON photos(album,path);
CREATE TEMP TABLE listing(id TEXT PRIMARY KEY,album TEXT,path TEXT,name TEXT, UNIQUE(album,path));
CREATE TEMP VIEW pictures AS
 SELECT id,album,path,name,width,height,empty,trash,processed,original_hidden FROM photos
 UNION ALL
 SELECT id,album,path,name,1,1,0,0,NULL,0 FROM listing l
 WHERE NOT EXISTS(SELECT 1 FROM photos WHERE id=l.id);
CREATE TEMP TRIGGER clear_listing AFTER DELETE ON albums BEGIN DELETE FROM listing WHERE album=old.id; END;
