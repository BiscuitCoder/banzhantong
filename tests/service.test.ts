import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import nodemailer, { type SendMailOptions } from 'nodemailer';
import { unzipSync } from 'fflate';

const root = await mkdtemp(path.join(os.tmpdir(), 'class-album-service-'));
process.env.CLASS_ALBUM_DATA = path.join(root, 'data');
process.env.CLASS_ALBUM_EXPORTS = path.join(root, 'exports');
const store = await import('../lib/store');
const { searchChildren } = await import('../lib/search');

test('人工标注、统计、垃圾箱、重复导入与快照归档', async () => {
  try {
    const source = path.join(root, 'source');
    await mkdir(path.join(source, 'nested'), { recursive: true });
    const red = await sharp({ create: { width: 100, height: 80, channels: 3, background: '#f44336' } }).jpeg().toBuffer();
    const green = await sharp({ create: { width: 80, height: 100, channels: 3, background: '#39a749' } }).png().toBuffer();
    const redId = createHash('sha256').update(red).digest('hex');
    const greenId = createHash('sha256').update(green).digest('hex');
    await writeFile(path.join(source, 'same.jpg'), red);
    await writeFile(path.join(source, 'renamed.jpg'), red);
    await writeFile(path.join(source, 'nested', 'same.jpg'), green);
    await writeFile(path.join(source, 'broken.jpg'), 'not an image');
    const imported = await store.importAlbum(source, '活动/相册');
    assert.equal(imported.added, 2);
    assert.equal(imported.existing, 1);
    assert.equal(imported.failures.length, 1);
    const again = await store.importAlbum(source, '活动/相册');
    assert.equal(again.added, 0); assert.equal(again.existing, 3);
    const album = imported.albumId;
    const roster = store.listChildren();
    assert.equal(roster.length, 29);
    assert.equal(roster.some(c => c.name === '张子萱'), false);
    const first = roster[0]; const second = roster[1];
    for (const query of ['钟', '钟传', 'zcq', 'Z C Q', 'zhongchuanqi', 'zhongcq', 'zhongch', 'zhōngcq', 'cq']) {
      assert(searchChildren(roster, query).some(c => c.id === first.id), `搜索未匹配：${query}`);
    }
    assert.equal(searchChildren(roster, 'zzzzzzzz').length, 0);
    store.saveChild({ ...first, aliases: '特殊别名,zhong' });
    assert.equal(searchChildren(store.listChildren(), '特殊别名')[0].id, first.id);
    assert.equal(store.getStats(album).coveredChildren, 0);
    assert.equal(store.getStats(album).unmarkedPhotos, 2);

    store.updatePhoto(album, redId, { childId: first.id, bound: true });
    store.updatePhoto(album, redId, { childId: first.id, bound: true });
    store.updatePhoto(album, redId, { childId: second.id, bound: true });
    store.updatePhoto(album, greenId, { childId: first.id, bound: true });
    let stats = store.getStats(album);
    assert.equal(stats.coveredChildren, 2);
    assert.equal(stats.children.find(c => c.id === first.id)?.count, 2);
    assert.equal(stats.children.find(c => c.id === second.id)?.count, 1);
    assert.equal(store.listPhotos(album, 'all', second.id).total, 1);
    assert.equal(store.listPhotos(album).photos.length, 2);
    assert.equal(store.getStats(album).totalPhotos, 2);
    assert.deepEqual(store.listPhotos(album).photos.find(p => p.id === redId)!.children, [first.id, second.id]);
    store.updatePhoto(album, redId, { childId: first.id, bound: false });
    store.updatePhoto(album, redId, { childId: first.id, bound: true });
    assert.deepEqual(store.listPhotos(album).photos.find(p => p.id === redId)!.children, [second.id, first.id]);
    assert.throws(() => store.updatePhoto(album, redId, { checkedEmpty: true }));

    store.updatePhoto(album, redId, { trashed: true });
    assert.equal(store.getStats(album).coveredChildren, 1);
    assert.equal(store.getStats(album).trashPhotos, 1);
    assert.equal(store.listPhotos(album, 'trash').photos[0].children.length, 2);
    store.updatePhoto(album, redId, { trashed: false });
    assert.equal(store.getStats(album).coveredChildren, 2);
    store.updatePhoto(album, greenId, { childId: first.id, bound: false });
    store.updatePhoto(album, greenId, { checkedEmpty: true });
    assert.equal(store.listPhotos(album, 'empty').total, 1);
    assert.equal(store.getStats(album).emptyPhotos, 1);
    store.updatePhoto(album, greenId, { childId: first.id, bound: true });
    assert.equal(store.getStats(album).emptyPhotos, 0);

    const otherSource = path.join(root, 'other');
    await mkdir(otherSource); await writeFile(path.join(otherSource, 'another.jpg'), red);
    const other = await store.importAlbum(otherSource, '另一个相册');
    assert.equal(store.listPhotos(other.albumId).photos[0].id, redId);
    assert.equal(store.listPhotos(other.albumId).photos[0].children.length, 2);
    store.updatePhoto(other.albumId, redId, { trashed: true });
    assert.equal(store.getStats(album).trashPhotos, 0);

    const job = store.startExport(album);
    assert.equal(job.photos, 2); assert.equal(job.copies, 3);
    // Edits after starting the export must not change its snapshot.
    store.updatePhoto(album, greenId, { childId: first.id, bound: false });
    store.saveChild({ ...first, name: '新/名字', aliases: '' });
    while (store.getExport(job.id)?.status === 'running') await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(store.getExport(job.id)?.status, 'done');
    const manifest = JSON.parse(await readFile(path.join(job.path, '归档清单.json'), 'utf8'));
    assert.equal(manifest.entries.length, 3);
    assert.equal(manifest.entries[0].childName, first.name);
    for (const entry of manifest.entries) {
      const bytes = await readFile(path.join(job.path, entry.file));
      assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256);
    }
    const { listExports, prepareMail } = await import('../lib/mail');
    const [record] = await listExports();
    assert.equal(record.parts, 1);
    assert.equal(record.missing, 0);
    assert.throws(() => prepareMail(job.id, 'a@example.org,b@example.org', 0));
    process.env.SMTP_USER = 'test@example.org';
    process.env.SMTP_PASS = 'test';
    const messages: SendMailOptions[] = [];
    const mock = test.mock.method(nodemailer, 'createTransport', () => ({
      close() {},
      async sendMail(message: SendMailOptions) {
        if (messages.length) throw new Error('mock SMTP rejection');
        messages.push(message);
      },
    }));
    const send = prepareMail(job.id, 'recipient@example.org', 0);
    assert.throws(() => prepareMail(job.id, 'recipient@example.org', 0), /正在发送/);
    await send();
    assert.equal((await listExports())[0].delivery?.status, 'sent');
    assert.equal(messages[0].to, 'recipient@example.org');
    const attachment = messages[0].attachments![0];
    assert.match(String(attachment.filename), /\.zip$/);
    const files = unzipSync(attachment.content as Buffer);
    assert.equal(Object.keys(files).length, 3);
    for (const entry of manifest.entries) assert.equal(createHash('sha256').update(files[entry.file]).digest('hex'), entry.sha256);
    await prepareMail(job.id, 'recipient@example.org', 0)();
    assert.equal((await listExports())[0].delivery?.status, 'failed');
    mock.mock.restore();
    store.saveChild({ ...second, active: false });
    stats = store.getStats(album);
    assert.equal(stats.totalChildren, 28);
    assert.equal(stats.coveredChildren, 1);
    const next = store.startExport(album);
    while (store.getExport(next.id)?.status === 'running') await new Promise(resolve => setTimeout(resolve, 10));
    assert.notEqual(next.path, job.path);
    assert.equal(next.copies, 1);
    assert.deepEqual((await readdir(next.path)).sort(), ['归档清单.json', '新_名字'].sort());

    store.updatePhoto(album, redId, { childId: first.id, bound: false });
    assert.equal(store.getStats(album).coveredChildren, 0);
    const thumb = await store.readPhoto(redId, true);
    assert.equal(thumb.type, 'image/webp');
    assert((await sharp(thumb.bytes).metadata()).width! <= 720);
    assert.deepEqual((await store.readPhoto(redId, false)).bytes, red);
    await assert.rejects(() => store.readPhoto('../invalid', false));

    // A present download report must be checked against real bytes.
    const bad = path.join(root, 'bad-report'); await mkdir(bad);
    await writeFile(path.join(bad, 'bad.jpg'), red);
    await writeFile(path.join(bad, 'download-report.json'), JSON.stringify([{ file: 'bad.jpg', sha256: 'wrong' }]));
    const badResult = await store.importAlbum(bad, '校验失败');
    assert.equal(badResult.added, 0); assert.equal(badResult.failures.length, 1);
    const blue = await sharp({ create: { width: 90, height: 70, channels: 3, background: '#0044ee' } }).webp().toBuffer();
    const uploaded = await store.uploadPhotos(album, [
      new File([new Uint8Array(blue)], '../../上传原名.jpg'),
      new File([new Uint8Array(blue)], '重复.webp'),
      new File(['broken'], '错误.jpg'),
    ]);
    assert.equal(uploaded.added, 1); assert.equal(uploaded.existing, 1); assert.equal(uploaded.failures.length, 1);
    const blueId = createHash('sha256').update(blue).digest('hex');
    const uploadedPhoto = store.listPhotos(album).photos.find(p => p.id === blueId)!;
    assert.match(uploadedPhoto.name, /^\d{4}-\d{2}-\d{2}_[a-f0-9]{12}\.webp$/);
    assert.deepEqual((await store.readPhoto(blueId, false)).bytes, blue);
    assert.throws(() => store.deleteTrashedPhoto(album, redId), /只能彻底删除垃圾箱/);
    // Removing a trashed reference must preserve the same image in another album.
    assert.deepEqual(store.deleteTrashedPhoto(other.albumId, redId), { shared: true });
    assert.deepEqual((await store.readPhoto(redId, false)).bytes, red);
    assert.equal(store.listPhotos(album).photos.some(p => p.id === redId), true);
    await writeFile(path.join(root, 'data', 'thumbnails', `${redId}-90.webp`), 'old rotated cache');
    store.updatePhoto(album, redId, { trashed: true });
    assert.deepEqual(store.deleteTrashedPhoto(album, redId), { shared: false });
    assert.equal(store.listPhotos(album, 'trash').photos.some(p => p.id === redId), false);
    await assert.rejects(() => store.readPhoto(redId, false), /未找到图片/);
    assert.equal((await readdir(path.join(root, 'data', 'originals'))).some(file => file.startsWith(redId)), false);
    assert.equal((await readdir(path.join(root, 'data', 'thumbnails'))).some(file => file.startsWith(redId)), false);
    assert.equal((store.db().prepare('SELECT COUNT(*) AS n FROM photo_children WHERE photo_id=?').get(redId) as { n: number }).n, 0);
    assert.deepEqual(await readFile(path.join(source, 'same.jpg')), red);
    assert((await readFile(path.join(job.path, '归档清单.json'))).length > 0);
    assert.throws(() => store.deleteTrashedPhoto(album, redId), /不存在或已经删除/);
    // Older albums retain the former persistent rotation column.
    store.db().exec('ALTER TABLE photos ADD COLUMN rotation INTEGER NOT NULL DEFAULT 0');
    const marked = await sharp({ create: { width: 200, height: 100, channels: 3, background: 'black' } })
      .composite([{ input: { create: { width: 20, height: 5, channels: 3, background: 'white' } }, gravity: 'southeast' }]).png().toBuffer();
    const file = new File([new Uint8Array(marked)], 'corner.png');
    await store.uploadPhotos(album, [file]);
    await store.uploadPhotos(other.albumId, [file]);
    const original = createHash('sha256').update(marked).digest('hex');
    store.updatePhoto(album, original, { childId: first.id, bound: true });
    const params = { corner: 'br', width: 20, height: 10 };
    const preview = await store.repairCorner(album, original, params);
    assert.notEqual(preview.before, preview.after);
    await assert.rejects(store.repairCorner(album, original, { ...params, confirmed: 'wrong' }), /预览/);
    assert(store.listPhotos(album).photos.some(p => p.id === original));
    await store.repairCorner(album, original, { ...params, confirmed: preview.hash });
    assert(store.listPhotos(album, 'trash').photos.some(p => p.id === original));
    assert(store.listPhotos(other.albumId).photos.some(p => p.id === original));
    assert.deepEqual(store.listPhotos(album).photos.find(p => p.id === preview.hash)?.children, [first.id]);
    const repaired = await store.readPhoto(preview.hash, false);
    assert.equal((await sharp(repaired.bytes).stats()).channels[0].max, 0);
    assert.equal(store.listPhotos(album, 'trash').photos.find(p => p.id === original)?.replacementId, preview.hash);
    assert.throws(() => store.updatePhoto(album, original, { trashed: false }), /重新确认/);
    assert.throws(() => store.updatePhoto(album, original, { trashed: false, confirmedReplacement: 'wrong' }), /重新确认/);
    assert(store.listPhotos(album).photos.some(p => p.id === preview.hash));
    store.updatePhoto(album, original, { trashed: false, confirmedReplacement: preview.hash });
    assert(store.listPhotos(album).photos.some(p => p.id === original));
    await assert.rejects(store.readPhoto(preview.hash, false), /未找到图片/);
  } finally { store.db().close(); await rm(root, { recursive: true, force: true }); }
});
