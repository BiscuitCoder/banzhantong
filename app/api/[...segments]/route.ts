import { listExports, prepareMail } from '@/lib/mail';
import { after, NextRequest, NextResponse } from 'next/server';
import { repairCorner, deleteTrashedPhoto, getExport, getStats, importAlbum, latestExport, listAlbums, listChildren, listPhotos, readPhoto, saveChild, startExport, updatePhoto, uploadPhotos } from '@/lib/store';
import type { Filter } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ segments: string[] }> };
const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
const text = (value: unknown) => typeof value === 'string' ? value : '';

async function handle(request: NextRequest, context: Context) {
  const { segments: s } = await context.params;
  try {
    if (request.method !== 'GET') {
      const host = request.headers.get('host') ?? '';
      const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host);
      if ((!local || request.headers.has('x-album-lan')) && (
        (s[0] === 'albums' && s.length === 1) || (s[0] === 'exports' && s[2] === 'email')
      )) return json({ error: '导入本机目录和发送邮件请使用本机地址 127.0.0.1。' }, 403);
      const origin = request.headers.get('origin');
      // Next may normalize request.url to localhost in production; Host retains the browser's address.
      if (origin && new URL(origin).host !== host) return json({ error: '不接受其他网站发起的修改。' }, 403);
    }
    if (request.method === 'GET') {
      if (s.length === 1 && s[0] === 'albums') return json(listAlbums());
      if (s.length === 1 && s[0] === 'children') return json(listChildren());
      if (s[0] === 'albums' && s.length === 3) {
        if (s[2] === 'stats') return json(getStats(s[1]));
        if (s[2] === 'export') return json(latestExport(s[1]) || null);
        if (s[2] === 'photos') {
          const filter = request.nextUrl.searchParams.get('filter') || 'all';
          if (!['all', 'bound', 'empty', 'unmarked', 'trash'].includes(filter)) return json({ error: '筛选条件无效。' }, 400);
          return json(listPhotos(s[1], filter as Filter, request.nextUrl.searchParams.get('child') || ''));
        }
      }
      if (s[0] === 'images' && s.length === 2 && /^[a-f0-9]{64}$/.test(s[1])) {
        const size = request.nextUrl.searchParams.get('size');
        const result = await readPhoto(s[1], size !== 'original' && size !== 'display', size === 'display');
        return new Response(new Uint8Array(result.bytes), { headers: { 'Content-Type': result.type, 'Cache-Control': 'private, max-age=31536000, immutable' } });
      }
      if (s.length === 1 && s[0] === 'exports') return json(await listExports());
      if (s[0] === 'exports' && s.length === 2) return json(getExport(s[1]) || null);
    } else if (request.method === 'DELETE' && s[0] === 'albums' && s.length === 4 && s[2] === 'photos') {
      if ((await request.json()).confirmed !== true) throw new Error('请先确认彻底删除。');
      return json(deleteTrashedPhoto(s[1], s[3]));
    } else if (request.method === 'POST' || request.method === 'PATCH') {
      if (s[0] === 'albums' && s.length === 3 && s[2] === 'uploads' && request.method === 'POST') {
        const form = await request.formData();
        const files = form.getAll('photos').filter((value): value is File => value instanceof File);
        return json(await uploadPhotos(s[1], files));
      }
      const body = await request.json();
      if (request.method === 'POST' && s.length === 4 && s[0] === 'albums' && s[2] === 'watermark') {
        return json(await repairCorner(s[1], s[3], body));
      }
      if (request.method === 'POST' && s.length === 3 && s[0] === 'exports' && s[2] === 'email') {
        if (!request.headers.get('content-type')?.startsWith('application/json') ||
            !['localhost', '127.0.0.1', '[::1]'].includes(new URL(request.headers.get('origin') || request.url).hostname)) {
          return json({ error: '仅允许从本机相册发送。' }, 403);
        }
        after(prepareMail(s[1], text(body.to).trim(), body.missing ?? 0));
        return json({ ok: true }, 202);
      }
      if (s[0] === 'albums' && s.length === 1 && request.method === 'POST') {
        return json(await importAlbum(text(body.directory), text(body.name)));
      }
      if (s[0] === 'children' && (s.length === 1 || s.length === 2)) {
        if (body.active !== undefined && typeof body.active !== 'boolean') throw new Error('名单状态无效。');
        return json(saveChild({ id: s[1], name: text(body.name), aliases: text(body.aliases), active: body.active ?? true }));
      }
      if (s[0] === 'albums' && s.length === 3 && s[2] === 'export' && request.method === 'POST') return json(startExport(s[1]), 202);
      if (s[0] === 'albums' && s.length === 4 && s[2] === 'photos') {
        const patch: Parameters<typeof updatePhoto>[2] = {};
        if ('childId' in body) {
          if (!text(body.childId) || typeof body.bound !== 'boolean') throw new Error('姓名绑定参数无效。');
          patch.childId = body.childId; patch.bound = body.bound;
        }
        for (const key of ['checkedEmpty', 'trashed'] as const) {
          if (key in body) { if (typeof body[key] !== 'boolean') throw new Error('照片状态无效。'); patch[key] = body[key]; }
        }
        if (patch.trashed === false && body.confirmedReplacement) patch.confirmedReplacement = text(body.confirmedReplacement);
        if (!Object.keys(patch).length) throw new Error('没有需要修改的内容。');
        updatePhoto(s[1], s[3], patch);
        return json({ ok: true });
      }
    }
    return json({ error: '未找到接口。' }, 404);
  } catch (error) {
    console.error('[album]', (error as Error).message);
    return json({ error: (error as Error).message || '操作失败，请重试。' }, 400);
  }
}
export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const DELETE = handle;
