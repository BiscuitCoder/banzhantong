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
      kids: ['小雨', '陈晨', '李明'].map((student, j) => ({
        id: i + '-' + j, active: true, name: student, aliases: '', group: name, count: 0,
      })),
    }));
    const photos = Array.from({ length: 16 }, (_, i) => ({
      id: String(i),
      name: i === 1 ? '活动方案.pdf' : i === 2 ? '素材包.zip' : '运动会合照.jpg',
      children: [],
      height: 900,
      width: 1200,
      checkedEmpty: false,
      trashed: false,
    }));
    const albums = [
      { id: 'spring', groups, name: '春季运动会', count: 16 },
      { id: 'autumn', groups, name: '秋季出游', count: 8 },
    ];
    window.__TAURI_INTERNALS__ = {
      convertFileSrc: (path) =>
        String(path).startsWith('1_')
          ? 'data:image/invalid;base64,AAAA'
          : 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="60" height="40"%3E%3Crect width="60" height="40" fill="darkseagreen"/%3E%3C/svg%3E',
      invoke: async (_, { url, method, body }) => {
        if (url === 'albums' && method === 'POST') {
          albums.push({ id: 'new', groups: [groups[0]], name: body.name, count: 0 });
          return { albumId: 'new' };
        }
        if (url === 'albums') return albums;
        if (url.startsWith('albums/new/photos')) return { photos: [], total: 0 };
        if (url.endsWith('/folder')) throw new Error('创建相册时不应打开文件夹');
        if (url === 'classes') return groups;
        if (url.endsWith('/reveal')) { window.__revealed = url; return null; }
        if (url.includes('/photos')) return { photos, total: photos.length };
        if (url.endsWith('/stats'))
          return {
            children: groups.flatMap((g) => g.kids),
            totalChildren: 6,
            coveredChildren: 0,
            totalPhotos: 16,
            unmarkedPhotos: 16,
            trashPhotos: 0,
            boundPhotos: 0,
            emptyPhotos: 0,
          };
        if (url === 'reset/prepare') return 'test';
        if (url === 'external/open') return null;
        return null;
      },
    };
  });
  await page.goto('http://desktop.test/');
  await page.waitForSelector('.photo-card', { timeout: 5000 });
  assert.equal(await page.locator('.topbar .back').count(), 0, '无历史记录时不应显示返回按钮');
  assert.equal(await page.locator('.sidebar .sidebar-new-album').innerText(), '新建');
  assert.equal(await page.locator('.album-link .album-link-count').first().innerText(), '16');
  await page.locator('.photo-card[data-photo-id="2"] .file-fallback').waitFor({ timeout: 3000 });
  assert.equal(await page.locator('.photo-card[data-photo-id="2"] img').count(), 0);
  assert.match(await page.locator('.photo-card[data-photo-id="2"] .file-fallback-name').innerText(), /素材包\.zip/);
  await page.locator('.photo-card[data-photo-id="1"] .file-fallback').waitFor({ timeout: 3000 });
  assert.match(await page.locator('.photo-card[data-photo-id="1"] .file-fallback-name').innerText(), /活动方案\.pdf/);
  await page.locator('.album-link', { hasText: '秋季出游' }).click();
  await page.waitForFunction(() => localStorage.getItem('zpf:lastAlbumId') === 'autumn');
  await page.reload();
  await page.waitForSelector('.photo-card', { timeout: 5000 });
  assert(await page.locator('.album-link', { hasText: '秋季出游' }).evaluate(el => el.classList.contains('active')));
  await page.locator('.album-link', { hasText: '春季运动会' }).click();
  await page.waitForFunction(() => localStorage.getItem('zpf:lastAlbumId') === 'spring');
  const card = page.locator('.photo-card').first();
  assert.equal(await card.locator('.no-tags').innerText(), '未标记');
  assert.equal(await card.locator('.no-tags').evaluate(el => getComputedStyle(el).userSelect), 'none');
  assert.equal(await card.locator('.photo-meta').count(), 0);
  assert.equal(await card.locator('.photo-filename').innerText(), '运动会合照.jpg');
  await card.locator('.photo-frame').hover();
  await card.getByRole('button', { name: '在文件夹中定位 运动会合照.jpg' }).click();
  await page.waitForFunction(() => window.__revealed === 'albums/spring/photos/0/reveal');
  await card.locator('.photo-surface').click();
  assert.deepEqual(await card.locator('.photo-meta span').allTextContents(), ['运动会合照.jpg', 'ID 0']);
  await page.keyboard.press('Escape');
  await card.locator('.photo-meta').waitFor({ state: 'detached', timeout: 3000 });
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
  const trigger = page.getByRole('button', { name: '添加成员' }).first();
  assert.equal(await page.getByRole('button', { name: '无人', exact: true }).count(), 0);
  assert(await trigger.evaluate((button) => {
    const arrow = button.querySelector('svg:last-child').getBoundingClientRect();
    const rect = button.getBoundingClientRect();
    return Math.abs(arrow.y + arrow.height / 2 - rect.y - rect.height / 2) < 1;
  }));
  const lastTrigger = page.locator('.photo-card .picker-trigger').last();
  await lastTrigger.evaluate((button) => button.scrollIntoView({ block: 'end' }));
  const scrollBefore = await page.evaluate(() => scrollY);
  await lastTrigger.hover();
  const popup = page.locator('.picker-reveal.showing');
  await popup.waitFor({ timeout: 3000 });
  await popup.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)));
  const buttonBox = await lastTrigger.boundingBox();
  const menuBox = await popup.boundingBox();
  assert.equal(await page.evaluate(() => scrollY), scrollBefore);
  assert(Math.abs(menuBox.y + menuBox.height + 6 - buttonBox.y) < 1);
  assert(menuBox.x >= 8 && menuBox.x + menuBox.width <= 1792);
  assert(await popup.evaluate(el => el.parentElement === document.body &&
    el.contains(document.elementFromPoint(el.getBoundingClientRect().x + 20, el.getBoundingClientRect().y + 20))));
  assert.equal(await lastTrigger.evaluate(
    el => el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))), false);
  assert(await popup.locator('input').evaluate(el =>
    el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))));
  await lastTrigger.evaluate(el => { el.style.transform = 'translate(-30px, -20px)'; });
  await page.waitForFunction(() => {
    const button = document.querySelector('.picker-trigger[aria-expanded="true"]').getBoundingClientRect();
    const menu = document.querySelector('.picker-reveal').getBoundingClientRect();
    return Math.abs(button.top - menu.bottom - 6) < 1;
  }, null, { timeout: 2000 });
  await page.keyboard.press('Escape');
  await page.locator('.picker-reveal').waitFor({ state: 'detached', timeout: 3000 });
  await trigger.hover();
  const nextTrigger = page.locator('.photo-card .picker-trigger').nth(1);
  await nextTrigger.hover();
  assert.equal(await popup.count(), 1);
  assert.equal(await nextTrigger.getAttribute('aria-expanded'), 'true');
  await page.locator('.group-title').first().waitFor({ timeout: 3000 });
  assert.deepEqual(await page.locator('.group-title').allTextContents(), ['小一班', '小二班']);
  assert.deepEqual(await page.locator('.picker-options .option-name').allTextContents(), [
    '小雨', '李明', '陈晨', '小雨', '李明', '陈晨',
  ]);
  await page.keyboard.press('Escape');
  await page.getByText('人员管理', { exact: true }).click();
  await page.locator('.topbar .back').waitFor({ timeout: 3000 });
  await page.setViewportSize({ width: 520, height: 800 });
  const classList = page.getByRole('navigation', { name: '分组列表' });
  await classList.getByText('小二班').click({ timeout: 3000 });
  await page.getByRole('heading', { name: '小二班' }).waitFor({ timeout: 3000 });
  assert(await classList.locator('[aria-current="true"] .class-nav-count').isVisible());
  await page.getByRole('button', { name: /关联相册/ }).click();
  assert(await page.locator('.related-album-row').first().isVisible());
  await page.getByRole('button', { name: /成员名单/ }).click();
  assert.deepEqual(await page.locator('.kid-name').allTextContents(), ['陈晨', '李明', '小雨']);
  await page.getByRole('button', { name: '编辑 陈晨' }).click();
  assert.equal(await page.getByLabel('显示名', { exact: true }).inputValue(), '陈晨');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '删除 陈晨' }).click();
  assert.match(await page.getByRole('alertdialog').innerText(), /陈晨/);
  await page.getByRole('alertdialog').getByText('取消').click();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByText('添加成员', { exact: true }).click();
  assert.equal(await page.locator('textarea').evaluate(el => getComputedStyle(el).userSelect), 'text');
  await page.locator('textarea').fill('甲 乙,丙；丁\n戊、己\t庚|辛，小雨');
  assert.equal(await page.locator('.names input').count(), 9);
  assert(await page.getByText('确认添加').isDisabled());
  await page.locator('.names input').last().fill('小雨（小）');
  assert(await page.getByText('确认添加').isEnabled());
  await page.keyboard.press('Escape');
  await page.getByLabel('新建相册').click();
  await page.getByLabel('全选小一班').check();
  const albumName = page.getByLabel('相册名称');
  assert.equal(await albumName.inputValue(), '');
  const defaultName = await albumName.getAttribute('placeholder');
  assert.match(defaultName, /^\d{4}\/\d{4}-\d{2}:\d{2}$/);
  assert.equal(await page.getByText(/创建后选择照片文件夹/).count(), 0);
  await page.getByText('创建相册', { exact: true }).click();
  await page.getByText('这里暂时没有照片').waitFor({ timeout: 4000 });
  await page.getByText(defaultName, { exact: true }).first().waitFor({ timeout: 3000 });
  assert.equal(await page.locator('.photo-card').count(), 0);
  assert(await page.locator('.empty-state').evaluate((el) => {
    const style = getComputedStyle(el);
    return style.backgroundColor === 'rgb(255, 255, 255)' && style.borderTopWidth === '1px';
  }));
  await page.getByText('系统设置', { exact: true }).click();
  await page.locator('.version-badge').waitFor({ timeout: 3000 });
  assert.match(await page.locator('.version-badge').innerText(), /^v\d+\.\d+\.\d+/);
  assert(await page.getByRole('button', { name: /f\.kkobj\.xyz/ }).isVisible());
  assert(await page.getByRole('button', { name: /GitHub 开源仓库/ }).isVisible());
  assert(await page.getByText('uunemail@qq.com').isVisible());
  const qrLoaded = await page.locator('img.wechat-qr-img').evaluate((img) => img.complete && img.naturalWidth > 0);
  assert(qrLoaded, '微信二维码图片未成功加载');
  await page.setViewportSize({ width: 520, height: 800 });
  const settingsOverflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert(settingsOverflow <= 1, `窄窗口设置页存在横向溢出: ${settingsOverflow}px`);
  await page.setViewportSize({ width: 1280, height: 800 });
  const exitBtn = page.getByRole('button', { name: '退出应用' });
  assert(await exitBtn.evaluate((el) => el.classList.contains('destructive')), '退出应用按钮应为红色样式');
  await exitBtn.click();
  await page.getByRole('alertdialog').getByText('取消').click();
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
