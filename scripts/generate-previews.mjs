// Regenerates:
//   1. website/public/desktop-preview.png  (standalone 2x desktop app screenshot)
//   2. docs/github-banner.png              (composite banner: desktop window + red arrow + archive tree)
//
// Usage:
//   npm run desktop:ui && node scripts/generate-previews.mjs

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = path.resolve(import.meta.dirname, '..');
const DESKTOP_DIST = path.join(ROOT, 'desktop', 'dist');
const WEBSITE_OUT = path.join(ROOT, 'website', 'out');
const ASSETS_DIR = path.join(ROOT, 'scripts', 'preview-assets');
const PREVIEW_OUT = path.join(ROOT, 'website', 'public', 'desktop-preview.png');
const BANNER_OUT = path.join(ROOT, 'docs', 'github-banner.png');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

function startStaticServer(dir, extras = {}) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (extras[urlPath]) {
        const file = extras[urlPath];
        const ext = path.extname(file).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        fs.createReadStream(file).pipe(res);
        return;
      }
      let target = path.join(dir, urlPath === '/' ? 'index.html' : urlPath);
      if (!target.startsWith(dir)) {
        res.writeHead(403);
        res.end();
        return;
      }
      if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        const htmlCandidate = target.endsWith('/') ? path.join(target, 'index.html') : target + '.html';
        target = fs.existsSync(htmlCandidate) ? htmlCandidate : path.join(dir, 'index.html');
      }
      if (!fs.existsSync(target)) {
        res.writeHead(404);
        res.end();
        return;
      }
      const ext = path.extname(target).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(target).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}

async function captureDesktopPreview(browser) {
  if (!fs.existsSync(path.join(DESKTOP_DIST, 'index.html'))) {
    throw new Error('Missing desktop/dist. Run `npm run desktop:ui` first.');
  }
  const photoFiles = {};
  for (let i = 1; i <= 8; i++) {
    const file = path.join(ASSETS_DIR, `photo-${i}.jpg`);
    if (!fs.existsSync(file)) throw new Error(`Missing preview asset: ${file}`);
    photoFiles[`/__preview/photo-${i}.jpg`] = file;
  }

  const { server, url } = await startStaticServer(DESKTOP_DIST, photoFiles);
  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 840 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();

    await page.addInitScript(() => {
      const tags = [
        { id: 't-relay', name: '接力赛', active: true, aliases: 'jielisai,jls', group: '活动分类', count: 3 },
        { id: 't-lin', name: '林*雨', active: true, aliases: 'linyu,ly', group: '人员名单', count: 4 },
        { id: 't-chen', name: '陈*轩', active: true, aliases: 'chenxuan,cx', group: '人员名单', count: 3 },
        { id: 't-podium', name: '领奖台', active: true, aliases: 'lingjiangtai,ljt', group: '活动分类', count: 3 },
        { id: 't-zhou', name: '周*琪', active: true, aliases: 'zhouqi,zq', group: '人员名单', count: 4 },
        { id: 't-closeup', name: '特写', active: true, aliases: 'texie,tx', group: '拍摄模式', count: 3 },
      ];
      const groups = [
        { id: 'g-scene', name: '活动分类', kids: tags.filter((t) => t.group === '活动分类') },
        { id: 'g-people', name: '人员名单', kids: tags.filter((t) => t.group === '人员名单') },
        { id: 'g-mode', name: '拍摄模式', kids: tags.filter((t) => t.group === '拍摄模式') },
      ];
      const photoTags = [
        ['t-relay', 't-lin'],
        ['t-chen', 't-closeup'],
        ['t-zhou', 't-podium'],
        ['t-podium', 't-closeup'],
        ['t-relay', 't-zhou'],
        ['t-lin'],
        ['t-chen', 't-relay'],
        ['t-closeup', 't-zhou'],
        ['t-lin'],
        ['t-chen'],
        ['t-podium'],
        ['t-zhou'],
        [],
        [],
        [],
        [],
      ];
      const photos = Array.from({ length: 16 }, (_, i) => ({
        id: String((i % 8) + 1),
        name: `IMG_${String(321 + i * 3).padStart(4, '0')}.jpg`,
        children: photoTags[i],
        width: 1200,
        height: 900,
        checkedEmpty: false,
        trashed: false,
      }));
      const albums = [
        { id: 'sport', groups, name: '2026 春季运动会', count: 16 },
        { id: 'product', groups, name: '新款商品分类', count: 86 },
        { id: 'event', groups, name: '活动照片精选', count: 128 },
        { id: 'wedding', groups, name: '婚礼现场', count: 256 },
        { id: 'studio', groups, name: '摄影素材库', count: 72 },
        { id: 'inspect', groups, name: '设备巡检记录', count: 48 },
      ];
      localStorage.setItem('zpf:lastAlbumId', 'sport');
      localStorage.setItem('zpf:announcementDismissed', JSON.stringify(['*']));

      window.__TAURI_INTERNALS__ = {
        convertFileSrc: (p) => {
          const m = String(p).match(/^(\d+)/);
          const idx = m ? Number(m[1]) : 1;
          return `/__preview/photo-${((idx - 1) % 8) + 1}.jpg`;
        },
        invoke: async (_, { url: apiUrl }) => {
          if (apiUrl === 'hardware') return { intelMac: false, threads: 10 };
          if (apiUrl === 'albums') return albums;
          if (apiUrl === 'classes') return groups;
          if (apiUrl.endsWith('/refresh')) return { changed: false, failures: [] };
          if (apiUrl.includes('/photos')) return { photos, total: photos.length };
          if (apiUrl.endsWith('/stats')) {
            return {
              children: tags,
              totalChildren: tags.length,
              coveredChildren: tags.length,
              totalPhotos: 16,
              unmarkedPhotos: 4,
              trashPhotos: 0,
              boundPhotos: 12,
              emptyPhotos: 0,
            };
          }
          return null;
        },
      };
    });

    await page.route('**/notice.json', (route) =>
      route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { enabled: false, items: [] } }),
    );
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForSelector('.photo-card', { timeout: 10000 });
    await page.evaluate(async () => {
      await document.fonts.ready;
      const imgs = Array.from(document.querySelectorAll('.photo-card img'));
      await Promise.all(
        imgs.map((img) =>
          img.complete
            ? img.decode().catch(() => {})
            : new Promise((res) => {
                img.addEventListener('load', () => img.decode().catch(() => {}).finally(res), { once: true });
                img.addEventListener('error', res, { once: true });
              }),
        ),
      );
    });
    // Hide announcement bar if any dynamic request slipped through, and allow subtle transitions to settle
    await page.addStyleTag({ content: '.announcement-bar { display: none !important; }' });
    await page.waitForTimeout(250);
    await page.screenshot({ path: PREVIEW_OUT });
    await context.close();
    console.log('✓ Generated', path.relative(ROOT, PREVIEW_OUT));
  } finally {
    server.close();
  }
}

async function captureGithubBanner(browser) {
  const { server, url } = await startStaticServer(WEBSITE_OUT);
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1092 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForSelector('.hero-visual .desktop-screenshot-img', { timeout: 10000 });

    // Isolate .hero-visual cleanly on the website's warm light background so the banner
    // captures the complete composite composition: desktop window + red arrow + floating archive card.
    await page.evaluate(async () => {
      await document.fonts.ready;
      const img = document.querySelector('.desktop-screenshot-img');
      if (img && img.decode) await img.decode().catch(() => {});

      const visual = document.querySelector('.hero-visual');
      const stage = document.createElement('div');
      stage.id = 'banner-stage';
      Object.assign(stage.style, {
        width: '1200px',
        padding: '44px 56px 52px',
        background: 'linear-gradient(180deg, #f7f8fa 0%, #f1f3f5 100%)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'flex-start',
        boxSizing: 'border-box',
      });
      Object.assign(visual.style, {
        width: '100%',
        maxWidth: '1060px',
      });
      stage.appendChild(visual);
      document.body.innerHTML = '';
      Object.assign(document.body.style, {
        margin: '0',
        padding: '0',
        background: '#f3f5f7',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'flex-start',
      });
      document.body.appendChild(stage);
    });

    await page.waitForTimeout(250);
    const stage = page.locator('#banner-stage');
    fs.mkdirSync(path.dirname(BANNER_OUT), { recursive: true });
    await stage.screenshot({ path: BANNER_OUT });
    await context.close();
    console.log('✓ Generated', path.relative(ROOT, BANNER_OUT));
  } finally {
    server.close();
  }
}

const browser = await chromium.launch({ channel: 'chrome' });
try {
  await captureDesktopPreview(browser);
  console.log('• Building website...');
  execSync('npm run website:build', { cwd: ROOT, stdio: 'inherit' });
  await captureGithubBanner(browser);
} finally {
  await browser.close();
}
