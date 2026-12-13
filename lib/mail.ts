import { createHash } from 'node:crypto';
import { lstat, readFile } from 'node:fs/promises';
import path from 'node:path';
import { zipSync } from 'fflate';
import nodemailer from 'nodemailer';
import { db, exportRoot, getExport } from './store';
import type { Delivery, ExportJob, ExportRecord } from './types';

type Entry = { file: string; sha256: string };
const limit = 15 * 1024 * 1024;
const active = new Map<string, Delivery>();

async function plan(job: ExportJob) {
  if (job.status !== 'done' || !job.copies || path.dirname(job.path) !== exportRoot) throw new Error();
  const { entries }: { entries: Entry[] } = JSON.parse(await readFile(path.join(job.path, '归档清单.json'), 'utf8'));
  if (entries.length !== job.copies || new Set(entries.map(e => e.file)).size !== entries.length) throw new Error();
  const groups: Entry[][] = [];
  let bytes = 0, used = 0, missing = 0;
  for (const entry of entries) {
    if (!/^[^/\\]+\/[^/\\]+\.(jpg|png|webp)$/i.test(entry.file) || /^\.{1,2}\//.test(entry.file)) throw new Error();
    const file = await lstat(path.join(job.path, entry.file)).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (!file) { missing++; continue; }
    if (!file.isFile()) throw new Error();
    const size = file.size + 128 + Buffer.byteLength(entry.file) * 2;
    if (size > limit) throw new RangeError();
    if (!used || used + size > limit) { groups.push([]); used = 0; }
    groups[groups.length - 1].push(entry);
    used += size;
    bytes += file.size;
  }
  if (!groups.length) throw new Error();
  return { groups, bytes, missing };
}

export async function listExports(): Promise<ExportRecord[]> {
  const rows = db().prepare("SELECT value FROM exports ORDER BY json_extract(value,'$.createdAt') DESC").all() as { value: string }[];
  return Promise.all(rows.map(async row => {
    const job: ExportRecord = { ...JSON.parse(row.value), bytes: 0, missing: 0, parts: 0 };
    job.delivery = active.get(job.id) || job.delivery;
    if (job.status !== 'done' || !job.copies) return job;
    try {
      const { groups, bytes, missing } = await plan(job);
      job.missing = missing;
      job.bytes = bytes;
      job.parts = groups.length;
    } catch (e) {
      job.issue = e instanceof RangeError ? '单张照片超过 15 MB' : '归档缺失或不完整';
    }
    return job;
  }));
}

export function prepareMail(id: string, to: string, expectedMissing: number) {
  if (to.length > 254 || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(to)) throw new Error('请输入一个有效的收件邮箱。');
  const job = getExport(id);
  if (!job || job.status !== 'done' || !job.copies) throw new Error('只能发送已完成且有照片的归档。');
  const { SMTP_USER: user, SMTP_PASS: pass } = process.env;
  if (!user || !pass) throw new Error('请先配置发件邮箱和授权码。');
  if (active.has(id)) throw new Error('此归档正在发送，请勿重复提交。');
  const delivery: Delivery = { to, sent: 0, status: 'sending' };
  active.set(id, delivery);
  return async () => {
    const smtp = nodemailer.createTransport({ host: 'smtp.163.com', port: 465, secure: true, auth: { user, pass }, pool: true, maxConnections: 1 });
    let issue = '请检查归档文件是否完整，单张照片不能超过 15 MB。';
    try {
      const { groups, missing } = await plan(job);
      if (missing !== expectedMissing) {
        issue = '归档内容已变化，请刷新后确认。';
        throw new Error();
      }
      const name = path.basename(job.path).replace(/[\r\n]/g, '').replace(/_[a-f0-9]{8}$/, '');
      for (const [index, group] of groups.entries()) {
        issue = '照片缺失或已更改，请重新导出。';
        const files: Record<string, Buffer> = {};
        for (const entry of group) {
          const bytes = await readFile(path.join(job.path, entry.file));
          if (createHash('sha256').update(bytes).digest('hex') !== entry.sha256) throw new Error();
          files[entry.file] = bytes;
        }
        const title = groups.length === 1 ? name : name + '_第' + (index + 1) + '包_共' + groups.length + '包';
        const content = Buffer.from(zipSync(files, { level: 1 }));
        issue = '邮件提交失败，请检查网络、发件授权和邮箱限额。';
        await smtp.sendMail({ from: { name: '拾光班级相册', address: user }, to, subject: title,
          text: title + '\n照片已按姓名整理，每个压缩包均可单独解压。请妥善保管班级照片。',
          attachments: [{ filename: title + '.zip', content }] });
        delivery.sent++;
      }
      delivery.status = 'sent';
    } catch {
      delivery.status = 'failed';
      delivery.error = issue;
    } finally {
      smtp.close();
      active.delete(id);
      db().prepare("UPDATE exports SET value=json_set(value,'$.delivery',json(?)) WHERE id=?").run(JSON.stringify(delivery), id);
    }
  };
}
