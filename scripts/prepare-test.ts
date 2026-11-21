import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { importAlbum } from '../lib/store';

if (!process.env.CLASS_ALBUM_TEST_ROOT) throw new Error('必须设置隔离测试目录。');
const source = path.join(process.env.CLASS_ALBUM_TEST_ROOT, 'fixtures');
await mkdir(source, { recursive: true });
for (let i = 0; i < 51; i++) {
  const image = await sharp({ create: { width: 160, height: 120, channels: 3, background: { r: 45 + i * 3, g: 130, b: 170 - i } } }).jpeg().toBuffer();
  await writeFile(path.join(source, `fixture_${String(i).padStart(3, '0')}.jpg`), image);
}
console.log(await importAlbum(source, '测试班级相册'));
const uploads = path.join(process.env.CLASS_ALBUM_TEST_ROOT, 'upload-fixtures');
await mkdir(uploads, { recursive: true });
for (const format of ['jpeg', 'png'] as const) {
  const bytes = await sharp({ create: { width: 200, height: 150, channels: 3, background: '#ab35dc' } }).toFormat(format).toBuffer();
  await writeFile(path.join(uploads, `new-photo.${format === 'jpeg' ? 'jpg' : format}`), bytes);
}
await writeFile(path.join(uploads, 'invalid.jpg'), 'not an image');
