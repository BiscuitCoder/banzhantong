// Run after desktop:ui. Only the IPC boundary is simulated.
import { chromium } from '@playwright/test';
import { strict as assert } from 'node:assert';
import path from 'node:path';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('http://desktop.test/**', (r) =>
    r.fulfill({
      path: path.join('desktop/dist', new URL(r.request().url()).pathname.slice(1) || 'index.html'),
    }),
  );
  await page.addInitScript(() => {
    const groups = ['小一班', '小二班'].map((name, i) => ({
      id: String(i),
      name,
      kids: [{ id: String(i), active: true, name: '小雨', aliases: '', group: name, count: 0 }],
    }));
    const photos = Array.from({ length: 16 }, (_, i) => ({
      id: String(i),
      name: '运动会合照.jpg',
      children: [],
      height: 900,
      width: 1200,
      checkedEmpty: false,
      trashed: false,
    }));
    window.__TAURI_INTERNALS__ = {
      convertFileSrc: () =>
        'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="60" height="40"%3E%3Crect width="60" height="40" fill="darkseagreen"/%3E%3C/svg%3E',
      invoke: async (_, { url }) => {
        if (url === 'albums') return [{ id: 'spring', groups, name: '春季运动会', count: 16 }];
        if (url === 'classes') return groups;
        if (url.includes('/photos')) return { photos, total: photos.length };
        if (url.endsWith('/stats'))
          return {
            children: groups.flatMap((g) => g.kids),
            totalChildren: 2,
            coveredChildren: 0,
            totalPhotos: 16,
            unmarkedPhotos: 16,
            trashPhotos: 0,
            boundPhotos: 0,
            emptyPhotos: 0,
          };
        if (url === 'reset/prepare') return 'test';
        return null;
      },
    };
  });
  await page.goto('http://desktop.test/');
  await page.waitForSelector('.photo-card', { timeout: 5000 });
  const cols = [];
  for (const width of [520, 760, 900, 1100, 1440, 1800]) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(330);
    const metrics = await page.evaluate(() => ({
      cols: getComputedStyle(document.querySelector('.photo-grid')).gridTemplateColumns.split(' ').length,
      width: document.querySelector('.photo-card').offsetWidth,
      overflow: document.documentElement.scrollWidth - innerWidth,
      clipped: [...document.querySelectorAll('.card-actions,.filter-tabs,.annotation-toolbar')].some(
        (el) => el.scrollWidth > el.clientWidth + 1,
      ),
    }));
    console.log(width, metrics);
    cols.push(metrics.cols);
    assert(metrics.width >= 220 && metrics.overflow <= 1 && !metrics.clipped);
  }
  assert(cols.at(-1) > cols[0]);
  await page.locator('.picker-trigger').first().hover();
  await page.locator('.group-title').first().waitFor({ timeout: 3000 });
  assert.deepEqual(await page.locator('.group-title').allTextContents(), ['小一班', '小二班']);
  await page.keyboard.press('Escape');
  await page.getByText('班级管理', { exact: true }).click();
  await page.getByText('添加孩子', { exact: true }).click();
  await page.locator('textarea').fill('甲 乙,丙；丁\n戊、己\t庚|辛，小雨');
  assert.equal(await page.locator('.names input').count(), 9);
  assert(await page.getByText('确认添加').isDisabled());
  await page.locator('.names input').last().fill('小雨（小）');
  assert(await page.getByText('确认添加').isEnabled());
  await page.keyboard.press('Escape');
  await page.getByLabel('新建相册').click();
  await page.getByLabel('全选小一班').check();
  await page.getByPlaceholder('例如 春季运动会').fill('春游');
  assert(await page.getByText('创建相册', { exact: true }).isEnabled());
  await page.keyboard.press('Escape');
  await page.getByText('系统设置', { exact: true }).click();
  await page.getByText('全部重置').click();
  await page.getByText('重置所选数据').click();
  const confirm = page.locator('dialog .destructive');
  assert(await confirm.isDisabled());
  await page.waitForTimeout(5300);
  assert(await confirm.isEnabled());
  await page.locator('dialog').getByText('取消').click();
  assert.deepEqual(errors, []);
  console.log('Desktop checks passed');
} finally {
  await browser.close();
}
