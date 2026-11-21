import path from 'node:path';
import { importAlbum } from '../lib/store';

const source = process.argv[2] || path.resolve(process.cwd(), '../qzone-2026-10-31');
const name = process.argv[3] || '2026-10-31 · 班级相册';
const result = await importAlbum(source, name);
console.log(JSON.stringify(result, null, 2));
if (result.failures.length) process.exitCode = 1;
