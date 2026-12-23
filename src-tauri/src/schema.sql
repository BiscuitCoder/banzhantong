PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS albums (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, source TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY, extension TEXT NOT NULL, width INTEGER NOT NULL,
  height INTEGER NOT NULL, checked_empty INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS album_photos (
  album_id TEXT NOT NULL REFERENCES albums(id), photo_id TEXT NOT NULL REFERENCES photos(id),
  original_name TEXT NOT NULL, source_path TEXT NOT NULL, sort_order INTEGER NOT NULL,
  trashed INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(album_id, photo_id)
);
CREATE TABLE IF NOT EXISTS children (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, aliases TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1, sort_order INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS photo_children (
  photo_id TEXT NOT NULL REFERENCES photos(id), child_id TEXT NOT NULL REFERENCES children(id),
  PRIMARY KEY(photo_id, child_id)
);
CREATE INDEX IF NOT EXISTS photo_children_child ON photo_children(child_id, photo_id);
CREATE TABLE IF NOT EXISTS exports (id TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
