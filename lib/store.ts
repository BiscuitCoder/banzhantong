import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { copyFile, mkdir, readFile, readdir, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { repairText } from './watermark';
import type { Album, Child, ExportJob, Filter, ImportResult, Photo, PhotoList, Stats } from './types';

// These runtime data directories are intentionally outside the server bundle.
export const dataRoot = path.resolve(/* turbopackIgnore: true */ process.env.CLASS_ALBUM_DATA || path.join(process.cwd(), 'data'));
export const exportRoot = path.resolve(/* turbopackIgnore: true */ process.env.CLASS_ALBUM_EXPORTS || path.join(process.cwd(), 'exports'));
const originals = path.join(dataRoot, 'originals');
const thumbnails = path.join(dataRoot, 'thumbnails');

// One connection per process, retained across development hot reloads.
const globalDb = globalThis as typeof globalThis & { classAlbumDb?: { root: string; db: DatabaseSync } };
export function db(): DatabaseSync {
  if (globalDb.classAlbumDb?.root === dataRoot) return globalDb.classAlbumDb.db;
  mkdirSync(originals, { recursive: true });
  mkdirSync(thumbnails, { recursive: true });
  const connection = new DatabaseSync(path.join(dataRoot, 'album.sqlite'));
  connection.exec(`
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
  `);
  globalDb.classAlbumDb = { root: dataRoot, db: connection };
  if (!connection.prepare("SELECT 1 FROM settings WHERE key='roster-seeded'").get()) {
    const names = [
      '钟传棋', '张舒茜', '程烁艳', '郭玉婷', '袁梓晨', '黄瀚林', '张乐滢', '张兴潼',
      '刘雨萱', '罗修远', '宋予汐', '税学睿', '万沐澄', '肖朝宇', '袁西', '万沛琳',
      '刘沐晨', '周妍汐', '周钰涵', '王芸汐', '李铭溪', '段欣怡', '罗天安', '官琦程',
      '费思梦', '唐语露', '龙昱西', '待确认姓名', '尹佳睿',
    ];
    const insert = connection.prepare('INSERT INTO children(id,name,sort_order) VALUES(?,?,?)');
    transaction(() => {
      names.forEach((name, i) => insert.run(randomUUID(), name, i));
      connection.prepare("INSERT INTO settings VALUES('roster-seeded','1')").run();
    });
  }
  // A previous process may have stopped in the middle of copying an archive.
  const unfinished = connection.prepare('SELECT value FROM exports').all() as { value: string }[];
  for (const row of unfinished) {
    const job = JSON.parse(row.value) as ExportJob;
    if (job.status === 'running') {
      job.status = 'failed';
      job.failures.push({ file: '', error: '服务在归档完成前退出，请重新生成一份归档。' });
      saveJob(job);
    }
  }
  return connection;
}

function transaction<T>(operation: () => T): T {
  const connection = db();
  connection.exec('BEGIN IMMEDIATE');
  try { const result = operation(); connection.exec('COMMIT'); return result; }
  catch (error) { connection.exec('ROLLBACK'); throw error; }
}

export function listChildren(): Child[] {
  return (db().prepare('SELECT id,name,aliases,active FROM children ORDER BY sort_order').all() as
    { id: string; name: string; aliases: string; active: number }[]).map(c => ({ ...c, active: !!c.active }));
}

export function saveChild(input: { id?: string; name: string; aliases: string; active: boolean }): Child {
  const name = input.name.trim();
  if (!name || name.length > 80) throw new Error('请输入有效的姓名（最多 80 字）。');
  if (input.aliases.length > 1000) throw new Error('搜索别名过长。');
  if (input.id) {
    const result = db().prepare('UPDATE children SET name=?,aliases=?,active=? WHERE id=?')
      .run(name, input.aliases.trim(), Number(input.active), input.id);
    if (!result.changes) throw new Error('未找到这个孩子。');
    return { id: input.id, name, aliases: input.aliases.trim(), active: input.active };
  }
  const id = randomUUID();
  db().prepare('INSERT INTO children(id,name,aliases,active,sort_order) VALUES(?,?,?,?,(SELECT COALESCE(MAX(sort_order),0)+1 FROM children))')
    .run(id, name, input.aliases.trim(), Number(input.active));
  return { id, name, aliases: input.aliases.trim(), active: input.active };
}

export function listAlbums(): Album[] {
  return db().prepare(`SELECT a.id,a.name,a.created_at AS createdAt,
    COUNT(ap.photo_id) AS count FROM albums a LEFT JOIN album_photos ap ON ap.album_id=a.id
    GROUP BY a.id ORDER BY a.created_at DESC`).all() as Omit<Album, "groups">[];
}

function requireAlbum(id: string) {
  const album = db().prepare('SELECT id,name FROM albums WHERE id=?').get(id) as { id: string; name: string } | undefined;
  if (!album) throw new Error('未找到相册。');
  return album;
}

export function getStats(albumId: string): Stats {
  requireAlbum(albumId);
  const children = db().prepare(`SELECT c.id,c.name,c.aliases,c.active,COUNT(ap.photo_id) AS count
    FROM children c LEFT JOIN photo_children pc ON pc.child_id=c.id
    LEFT JOIN album_photos ap ON ap.photo_id=pc.photo_id AND ap.album_id=? AND ap.trashed=0
    WHERE c.active=1 GROUP BY c.id ORDER BY c.sort_order`).all(albumId) as (Omit<Child, 'active'> & { active: number; count: number })[];
  const totals = db().prepare(`SELECT COUNT(*) AS totalPhotos,
    COALESCE(SUM(CASE WHEN EXISTS(SELECT 1 FROM photo_children pc WHERE pc.photo_id=p.id) THEN 1 ELSE 0 END),0) AS boundPhotos,
    COALESCE(SUM(p.checked_empty),0) AS emptyPhotos,
    COALESCE(SUM(CASE WHEN p.checked_empty=0 AND NOT EXISTS(SELECT 1 FROM photo_children pc WHERE pc.photo_id=p.id) THEN 1 ELSE 0 END),0) AS unmarkedPhotos
    FROM album_photos ap JOIN photos p ON p.id=ap.photo_id WHERE ap.album_id=? AND ap.trashed=0`).get(albumId) as
      Pick<Stats, 'totalPhotos' | 'boundPhotos' | 'emptyPhotos' | 'unmarkedPhotos'>;
  const trash = db().prepare('SELECT COUNT(*) AS n FROM album_photos WHERE album_id=? AND trashed=1').get(albumId) as { n: number };
  return { ...totals, trashPhotos: trash.n, children: children.map(c => ({ ...c, active: !!c.active })),
    totalChildren: children.length, coveredChildren: children.filter(c => c.count > 0).length };
}

// Only image-tool replacements reuse the same album slot, source and name.
// This also identifies replacements made before the restore prompt existed.
const replacement = `(SELECT newer.photo_id FROM album_photos newer
  WHERE newer.album_id=ap.album_id AND newer.sort_order=ap.sort_order
    AND newer.source_path=ap.source_path AND newer.original_name=ap.original_name
    AND newer.rowid>ap.rowid ORDER BY newer.rowid DESC LIMIT 1)`;

export function listPhotos(albumId: string, filter: Filter = 'all', childId = ''): PhotoList {
  requireAlbum(albumId);
  let where = 'ap.album_id=? AND ap.trashed=?';
  const args: (string | number)[] = [albumId, filter === 'trash' ? 1 : 0];
  if (filter === 'unmarked') where += ' AND p.checked_empty=0 AND NOT EXISTS(SELECT 1 FROM photo_children pc WHERE pc.photo_id=p.id)';
  if (filter === 'bound') where += ' AND EXISTS(SELECT 1 FROM photo_children pc WHERE pc.photo_id=p.id)';
  if (filter === 'empty') where += ' AND p.checked_empty=1';
  if (childId) {
    where += ' AND EXISTS(SELECT 1 FROM photo_children pc WHERE pc.photo_id=p.id AND pc.child_id=?)';
    args.push(childId);
  }
  const rows = db().prepare(`SELECT p.id,ap.original_name AS name,p.width,p.height,p.checked_empty AS checkedEmpty,ap.trashed,
    ${filter === 'trash' ? replacement + ' AS replacementId,' : ''}
    (SELECT json_group_array(child_id) FROM (
      SELECT child_id FROM photo_children pc WHERE pc.photo_id=p.id ORDER BY pc.rowid
    )) AS children
    FROM album_photos ap JOIN photos p ON p.id=ap.photo_id WHERE ${where}
    ORDER BY ap.sort_order,ap.photo_id`).all(...args) as
      (Omit<Photo, 'children' | 'trashed' | 'checkedEmpty'> & { children: string; trashed: number; checkedEmpty: number })[];
  return { photos: rows.map(r => ({ ...r, children: JSON.parse(r.children), checkedEmpty: !!r.checkedEmpty, trashed: !!r.trashed })), total: rows.length };
}

export function updatePhoto(albumId: string, photoId: string, patch: {
  childId?: string; bound?: boolean; checkedEmpty?: boolean; trashed?: boolean; confirmedReplacement?: string;
}): void {
  if (!db().prepare('SELECT 1 FROM album_photos WHERE album_id=? AND photo_id=?').get(albumId, photoId)) throw new Error('未找到照片。');
  transaction(() => {
    if (patch.childId !== undefined) {
      const child = db().prepare('SELECT active FROM children WHERE id=?').get(patch.childId) as { active: number } | undefined;
      if (!child || (patch.bound && !child.active)) throw new Error('该孩子不存在或已停用。');
      if (patch.bound) {
        db().prepare('INSERT OR IGNORE INTO photo_children VALUES(?,?)').run(photoId, patch.childId);
        db().prepare('UPDATE photos SET checked_empty=0 WHERE id=?').run(photoId);
      } else db().prepare('DELETE FROM photo_children WHERE photo_id=? AND child_id=?').run(photoId, patch.childId);
    }
    if (patch.checkedEmpty !== undefined) {
      if (patch.checkedEmpty && db().prepare('SELECT 1 FROM photo_children WHERE photo_id=? LIMIT 1').get(photoId)) {
        throw new Error('请先取消姓名绑定，再标记为没有名单中的孩子。');
      }
      db().prepare('UPDATE photos SET checked_empty=? WHERE id=?').run(Number(patch.checkedEmpty), photoId);
    }
    if (patch.trashed === false) {
      const original = db().prepare(`SELECT ${replacement} AS replacementId FROM album_photos ap
        WHERE ap.album_id=? AND ap.photo_id=? AND ap.trashed=1`).get(albumId, photoId) as
        { replacementId: string | null } | undefined;
      if (!original || (original.replacementId ?? undefined) !== patch.confirmedReplacement) {
        throw new Error('照片状态已变化，请刷新垃圾箱后重新确认。');
      }
      const restored = db().prepare(`SELECT 1 FROM album_photos ap JOIN album_photos older
        ON older.album_id=ap.album_id AND older.sort_order=ap.sort_order AND older.rowid<ap.rowid
        WHERE ap.album_id=? AND ap.photo_id=? AND older.trashed=0`).get(albumId, photoId);
      if (restored) throw new Error('该照片的原图已恢复，不能同时恢复处理版本。');
      if (original.replacementId) {
        db().prepare('UPDATE album_photos SET trashed=1 WHERE album_id=? AND photo_id=?').run(albumId, original.replacementId);
        removeTrashedPhoto(albumId, original.replacementId);
      }
    }
    if (patch.trashed !== undefined) db().prepare('UPDATE album_photos SET trashed=? WHERE album_id=? AND photo_id=?')
      .run(Number(patch.trashed), albumId, photoId);
  });
}

export function deleteTrashedPhoto(albumId: string, photoId: string): { shared: boolean } {
  return transaction(() => removeTrashedPhoto(albumId, photoId));
}

function removeTrashedPhoto(albumId: string, photoId: string) {
  const photo = db().prepare(`SELECT p.extension,ap.trashed FROM album_photos ap
    JOIN photos p ON p.id=ap.photo_id WHERE ap.album_id=? AND ap.photo_id=?`).get(albumId, photoId) as
    { extension: string; trashed: number } | undefined;
  if (!photo) throw new Error('照片不存在或已经删除。');
  if (!photo.trashed) throw new Error('只能彻底删除垃圾箱中的照片。');
  const shared = !!db().prepare('SELECT 1 FROM album_photos WHERE photo_id=? AND album_id<>? LIMIT 1').get(photoId, albumId);
  if (!shared) {
    if (db().prepare("SELECT 1 FROM exports WHERE json_extract(value,'$.status')='running' LIMIT 1").get()) {
      throw new Error('正在生成归档，请完成后再彻底删除。');
    }
    // Only managed copies are removed; source files and completed archives stay untouched.
    rmSync(path.join(originals, `${photoId}.${photo.extension}`), { force: true });
    for (const file of readdirSync(thumbnails)) {
      if (file === `${photoId}.webp` || file.startsWith(`${photoId}-`) || file.startsWith(`${photoId}.webp.`)) {
        rmSync(path.join(thumbnails, file), { force: true });
      }
    }
  }
  db().prepare('DELETE FROM album_photos WHERE album_id=? AND photo_id=?').run(albumId, photoId);
  if (!shared) {
    db().prepare('DELETE FROM photo_children WHERE photo_id=?').run(photoId);
    db().prepare('DELETE FROM photos WHERE id=?').run(photoId);
  }
  return { shared };
}

export async function importAlbum(directory: string, name: string): Promise<ImportResult> {
  const source = path.resolve(directory);
  if (!directory.trim() || !name.trim()) throw new Error('请填写相册名称和本机目录。');
  if (!(await stat(source)).isDirectory()) throw new Error('请选择文件夹路径。');
  const files: string[] = [];
  async function walk(folder: string) {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const file = path.join(folder, entry.name);
      if (entry.isDirectory() && !entry.name.startsWith('.')) await walk(file);
      else if (entry.isFile() && /\.(jpe?g|png|webp)$/i.test(entry.name)) files.push(file);
    }
  }
  await walk(source);
  files.sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true }));
  if (!files.length) throw new Error('目录中没有 JPEG、PNG 或 WebP 图片。');
  // Verify the known source report when it is available, without trusting it as an ID authority.
  let checksums = new Map<string, string>();
  try {
    const report = JSON.parse(await readFile(path.join(source, 'download-report.json'), 'utf8'));
    checksums = new Map(report.filter((r: { file?: string; sha256?: string }) => r.file && r.sha256)
      .map((r: { file: string; sha256: string }) => [r.file, r.sha256]));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw new Error('下载报告无法读取，请检查 download-report.json。');
  }
  let album = db().prepare('SELECT id FROM albums WHERE source=?').get(source) as { id: string } | undefined;
  if (!album) {
    album = { id: randomUUID() };
    db().prepare('INSERT INTO albums VALUES(?,?,?,?)').run(album.id, name.trim(), source, new Date().toISOString());
  }
  const result: ImportResult = { albumId: album.id, added: 0, existing: 0, failures: [] };
  for (const file of files) {
    try {
      const bytes = await readFile(file);
      const expected = checksums.get(path.relative(source, file));
      if (await storePhoto(album.id, bytes, path.basename(file), file, false, expected)) result.added++;
      else result.existing++;
    } catch (error) { result.failures.push({ file, error: (error as Error).message }); }
  }
  return result;
}

// Directory imports and browser uploads share content IDs and deduplication.
async function storePhoto(albumId: string, bytes: Buffer, name: string, source: string, renameFile: boolean, expected?: string): Promise<boolean> {
  const id = createHash('sha256').update(bytes).digest('hex');
  if (expected && expected !== id) throw new Error('SHA-256 与下载报告不一致。');
  let photo = db().prepare('SELECT extension FROM photos WHERE id=?').get(id) as { extension: string } | undefined;
  if (!photo) {
    const metadata = await sharp(bytes).metadata();
    const extension = ({ jpeg: 'jpg', png: 'png', webp: 'webp' } as Record<string, string>)[metadata.format || ''];
    if (!extension || !metadata.width || !metadata.height) throw new Error('图片格式或尺寸无效，仅支持 JPEG、PNG、WebP。');
    await writeFile(path.join(originals, `${id}.${extension}`), bytes, { flag: 'wx' }).catch(error => {
      if (error.code !== 'EEXIST') throw error;
    });
    db().prepare('INSERT OR IGNORE INTO photos(id,extension,width,height) VALUES(?,?,?,?)').run(id, extension, metadata.width, metadata.height);
    photo = { extension };
  }
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());
  const storedName = renameFile ? `${date}_${id.slice(0, 12)}.${photo.extension}` : name;
  const inserted = db().prepare(`INSERT OR IGNORE INTO album_photos(album_id,photo_id,original_name,source_path,sort_order)
    VALUES(?,?,?,?,(SELECT COALESCE(MAX(sort_order),-1)+1 FROM album_photos WHERE album_id=?))`)
    .run(albumId, id, storedName, source, albumId);
  return !!inserted.changes;
}

export async function uploadPhotos(albumId: string, files: File[]): Promise<ImportResult> {
  requireAlbum(albumId);
  if (!files.length) throw new Error('请选择要上传的照片。');
  const result: ImportResult = { albumId, added: 0, existing: 0, failures: [] };
  for (const file of files) {
    try {
      if (!file.size || file.size > 50 * 1024 * 1024) throw new Error('单张照片须大于 0 且不超过 50 MB。');
      const bytes = Buffer.from(await file.arrayBuffer());
      if (await storePhoto(albumId, bytes, file.name, `upload:${file.name}`, true)) result.added++;
      else result.existing++;
    } catch (error) { result.failures.push({ file: file.name, error: (error as Error).message }); }
  }
  return result;
}

export async function readPhoto(id: string, thumbnail: boolean, display = false): Promise<{ bytes: Buffer; type: string }> {
  const photo = db().prepare('SELECT extension FROM photos WHERE id=?').get(id) as { extension: string } | undefined;
  if (!photo) throw new Error('未找到图片。');
  const file = path.join(originals, `${id}.${photo.extension}`);
  if (!thumbnail) return { bytes: display ? await sharp(file).autoOrient().toBuffer() : await readFile(file), type: photo.extension === 'jpg' ? 'image/jpeg' : `image/${photo.extension}` };
  const thumb = path.join(thumbnails, `${id}.webp`);
  try { return { bytes: await readFile(thumb), type: 'image/webp' }; }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  const bytes = await sharp(file).autoOrient().resize(720, 540, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
  // An atomic rename keeps concurrent requests from seeing half a thumbnail.
  const temporary = `${thumb}.${randomUUID()}.tmp`;
  await writeFile(temporary, bytes);
  await rename(temporary, thumb);
  return { bytes, type: 'image/webp' };
}

function safeName(name: string): string {
  return name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/g, '').slice(0, 100) || '未命名';
}
function saveJob(job: ExportJob) {
  db().prepare('INSERT OR REPLACE INTO exports VALUES(?,?)').run(job.id, JSON.stringify(job));
}
export function getExport(id: string): ExportJob | undefined {
  const row = db().prepare('SELECT value FROM exports WHERE id=?').get(id) as { value: string } | undefined;
  return row ? JSON.parse(row.value) : undefined;
}
export function latestExport(albumId: string): ExportJob | undefined {
  const row = db().prepare("SELECT value FROM exports WHERE json_extract(value,'$.albumId')=? ORDER BY json_extract(value,'$.createdAt') DESC LIMIT 1")
    .get(albumId) as { value: string } | undefined;
  return row ? JSON.parse(row.value) : undefined;
}

export function startExport(albumId: string): ExportJob {
  const album = requireAlbum(albumId);
  const running = latestExport(albumId);
  if (running?.status === 'running') return running;
  const snapshot = db().prepare(`SELECT p.id AS photoId,p.extension,ap.original_name AS originalName,c.id AS childId,c.name AS childName
    FROM album_photos ap JOIN photos p ON p.id=ap.photo_id JOIN photo_children pc ON pc.photo_id=p.id
    JOIN children c ON c.id=pc.child_id WHERE ap.album_id=? AND ap.trashed=0 AND c.active=1
    ORDER BY c.sort_order,ap.sort_order`).all(albumId) as
      { photoId: string; extension: string; originalName: string; childId: string; childName: string }[];
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  const stamp = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'medium' })
    .format(new Date()).replace(/[: ]/g, '-');
  const job: ExportJob = { id, albumId, createdAt, status: 'running', photos: new Set(snapshot.map(p => p.photoId)).size,
    copies: snapshot.length, completed: 0, failures: [], path: path.join(exportRoot, `${safeName(album.name)}_${stamp}_${id.slice(0, 8)}`) };
  saveJob(job);
  // The immutable snapshot is copied locally; no separate job server is needed.
  void (async () => {
    const entries: object[] = [];
    const folderByChild = new Map<string, string>();
    const usedFolders = new Set<string>();
    const usedFiles = new Set<string>();
    try {
      await mkdir(job.path, { recursive: true });
      for (const photo of snapshot) {
        let folder = folderByChild.get(photo.childId);
        if (!folder) {
          folder = safeName(photo.childName);
          if (usedFolders.has(folder)) folder += `_${photo.childId.slice(0, 8)}`;
          usedFolders.add(folder); folderByChild.set(photo.childId, folder);
        }
        const base = safeName(path.parse(photo.originalName).name);
        let relative = path.join(folder, `${base}_${photo.photoId.slice(0, 12)}.${photo.extension}`);
        if (usedFiles.has(relative)) relative = path.join(folder, `${base}_${photo.photoId}.${photo.extension}`);
        usedFiles.add(relative);
        try {
          await mkdir(path.join(/* turbopackIgnore: true */ job.path, folder), { recursive: true });
          await copyFile(path.join(originals, `${photo.photoId}.${photo.extension}`), path.join(job.path, relative), 1);
          entries.push({ ...photo, file: relative, sha256: photo.photoId });
        } catch (error) { job.failures.push({ file: relative, error: (error as Error).message }); }
        job.completed++; saveJob(job);
      }
      job.status = job.failures.length ? 'failed' : 'done';
      await writeFile(path.join(job.path, '归档清单.json'), JSON.stringify({ ...job, entries }, null, 2));
    } catch (error) { job.status = 'failed'; job.failures.push({ file: job.path, error: (error as Error).message }); }
    saveJob(job);
  })();
  return { ...job };
}

// Preview and confirmation render from the same immutable source. Only the
// confirmed content hash may become a new album entry.
export async function repairCorner(album: string, id: string, options: {
  corner: string; width: number; height: number; confirmed?: string; full?: string;
}) {
  const { corner, width, height, confirmed } = options;
  if (!['br','bl','tr','tl'].includes(corner) || !Number.isInteger(width) || width < 1 || width > 45 ||
      !Number.isInteger(height) || height < 1 || height > 30) throw new Error('修复范围无效。');
  const source = db().prepare(`SELECT extension FROM photos JOIN album_photos ON id=photo_id
    WHERE album_id=? AND photo_id=? AND trashed=0`).get(album, id) as { extension: string } | undefined;
  if (!source) throw new Error('照片已移除或已替换。');
  const input = sharp(path.join(originals, `${id}.${source.extension}`));
  const metadata = await input.metadata();
  if ((metadata.pages ?? 1) > 1) throw new Error('暂不支持动图。');
  const { data, info } = await input.autoOrient().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h, channels } = info;
  const dx = Math.ceil(w * width / 100), dy = Math.ceil(h * height / 100);
  if (dx * 2 > w || dy * 2 > h) throw new Error('图片太小。');
  const left = corner.endsWith('l'), top = corner.startsWith('t');
  const crop = { left: left ? 0 : w - dx * 2, top: top ? 0 : h - dy * 2, width: dx * 2, height: dy * 2 };
  const preview = async (image: sharp.Sharp) => 'data:image/webp;base64,' +
    (await image.extract(crop).resize(600, 360, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 95 }).toBuffer()).toString('base64');
  const before = confirmed || options.full ? '' : await preview(sharp(data, { raw: info }));
  await repairText(data, info, { left: left ? 0 : w-dx, top: top ? 0 : h-dy, width: dx, height: dy });
  const result = sharp(data, { raw: info });
  const bytes = await (source.extension === 'jpg' ? result.jpeg({ quality: 96, chromaSubsampling: '4:4:4' })
    : source.extension === 'png' ? result.png() : result.webp({ lossless: true })).toBuffer();
  const hash = createHash('sha256').update(bytes).digest('hex');
  if (options.full) {
    if (options.full !== hash) throw new Error('预览已变化，请重新处理。');
    return { hash, full: 'data:image/' + (source.extension === 'jpg' ? 'jpeg' : source.extension) + ';base64,' + bytes.toString('base64') };
  }
  if (!confirmed) return { hash, before, after: await preview(sharp(bytes)) };
  if (hash !== confirmed) throw new Error('预览已变化，请重新处理。');
  await writeFile(path.join(originals, `${hash}.${source.extension}`), bytes, { flag: 'wx' }).catch(error => {
    if (error.code !== 'EEXIST') throw error;
  });
  transaction(() => {
    if (db().prepare('SELECT 1 FROM photos WHERE id=?').get(hash)) throw new Error('结果与已有照片重复，已跳过。');
    const moved = db().prepare('UPDATE album_photos SET trashed=1 WHERE album_id=? AND photo_id=? AND trashed=0').run(album,id);
    if (!moved.changes) throw new Error('原图已变更。');
    db().prepare('INSERT INTO photos(id,extension,width,height,checked_empty) SELECT ?,extension,?,?,checked_empty FROM photos WHERE id=?').run(hash,w,h,id);
    db().prepare('INSERT INTO photo_children(photo_id,child_id) SELECT ?,child_id FROM photo_children WHERE photo_id=?').run(hash,id);
    db().prepare(`INSERT INTO album_photos(album_id,photo_id,original_name,source_path,sort_order,trashed)
      SELECT album_id,?,original_name,source_path,sort_order,0
      FROM album_photos WHERE album_id=? AND photo_id=?`).run(hash,album,id);
  });
  return { hash };
}
