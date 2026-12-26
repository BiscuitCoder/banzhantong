// Run after desktop:ui. Only the IPC boundary is simulated.
import { chromium, webkit } from '@playwright/test';
import { strict as assert } from 'node:assert';
import path from 'node:path';
const browser = process.env.WEBKIT ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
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
      name: i === 4 ? '第二张.JPG' : i === 1 ? '活动方案.pdf' : i === 2 ? '素材包.zip' : i === 3 ? '春季运动会团体接力比赛颁奖典礼全班大合影原始照片未压缩高清完整版摄影师备份第二批精选照片_0123.jpeg' : '运动会合照.jpg',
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
    const scanned = new Set();
    window.__TAURI_INTERNALS__ = {
      convertFileSrc: (path) =>
        String(path).startsWith('1_')
          ? 'data:image/invalid;base64,AAAA'
          : 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="60" height="40"%3E%3Crect width="60" height="40" fill="darkseagreen"/%3E%3C/svg%3E',
      invoke: async (_, { url, method, body }) => {
        if (url === 'hardware') {
          const threads = sessionStorage.getItem('mockThreads');
          return { intelMac: !threads, threads: Number(threads || 8) };
        }
        if (url === 'albums' && method === 'POST') {
          albums.push({ id: 'new', groups: [groups[0]], name: body.name, count: 0 });
          return { albumId: 'new' };
        }
        if (url === 'albums') return albums;
        if (url.startsWith('albums/new/photos')) return { photos: [], total: 0 };
        if (url.endsWith('/folder')) throw new Error('创建相册时不应打开文件夹');
        if (url === 'classes') return groups;
        if (url.endsWith('/reveal')) { window.__revealed = url; return null; }
        if (method === 'PATCH' && body.childId) {
          const photo = photos.find(p => url.endsWith('/photos/' + p.id));
          photo.children = body.bound ? [...photo.children, body.childId] : photo.children.filter(id => id !== body.childId);
          (window.memberChanges ??= []).push([body.childId, body.bound]);
          return null;
        }
        const albumId = url.split('/')[1];
        if (url.endsWith('/refresh')) {
          await new Promise(resolve => setTimeout(resolve, 180));
          const changed = !scanned.has(albumId);
          scanned.add(albumId);
          return { changed, failures: [] };
        }
        if (url.includes('/photos')) {
          // Until scanning completes, only previously tagged files are in the database.
          if (!scanned.has(albumId)) return { photos: [{ ...photos[0], children: ['0-0'] }], total: 1 };
          return { photos, total: photos.length };
        }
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
        if (url === 'health/check') {
          if (window.__healthRepaired) {
            return {
              healthy: true,
              items: [
                { id: 'database', title: '数据库完整性与关联记录', status: 'ok', count: 0, detail: 'SQLite 索引和关联关系均正常。', samples: [], repairable: false },
                { id: 'thumbCache', title: '缩略图与临时缓存', status: 'ok', count: 0, detail: '未发现损坏、残留或孤立缓存文件。', samples: [], repairable: false },
              ],
            };
          }
          return {
            healthy: false,
            items: [
              { id: 'database', title: '数据库完整性与关联记录', status: 'ok', count: 0, detail: 'SQLite 索引和关联关系均正常。', samples: [], repairable: false },
              { id: 'thumbCache', title: '缩略图与临时缓存', status: 'warn', count: 2, detail: '存在 0 字节缩略图或孤立缓存', sizeLabel: '0.1 MB', samples: ['broken.tmp', 'zero.jpg'], repairable: true },
            ],
          };
        }
        if (url === 'health/repair') {
          window.__healthRepaired = true;
          return { repaired: { thumbCache: 2 }, totalFixed: 2, backupPath: '/tmp/album.sqlite.bak' };
        }
        if (url === 'external/open') return null;
        return null;
      },
    };
  });
  await page.goto('http://desktop.test/');
  await page.waitForSelector('.photo-card', { timeout: 5000 });
  assert.match(await page.locator('.filter-tabs button.active').innerText(), /全部照片/);
  assert.equal(await page.locator('.photo-card').count(), 16, '首次进入全部照片应包含扫描到的未标注文件');
  assert.equal(await page.locator('.sidebar .back').count(), 0, '无历史记录时不应显示返回按钮');
  async function checkDismiss(trigger, title, field = 'input:not([type=checkbox])') {
    const dialog = page.getByRole('dialog', { name: title, exact: true });
    for (const label of ['关闭', '取消']) {
      await trigger.click({ timeout: 3000 });
      const input = dialog.locator(field).first();
      await input.waitFor({ timeout: 3000 });
      assert(await input.evaluate(el => el === document.activeElement), title + ' 未聚焦');
      if (label === '取消') {
        await input.fill('临时修改');
        if (field === 'textarea') await dialog.locator('.names input').first().focus();
      }
      const button = dialog.getByRole('button', { name: label, exact: true });
      await button.hover({ timeout: 3000 });
      await page.mouse.down();
      try {
        await dialog.waitFor({ state: 'detached', timeout: 1500 });
      } finally {
        await page.mouse.up();
      }
    }
    console.log(title, '关闭和取消通过');
  }
  await checkDismiss(page.getByText('管理相册', { exact: true }), '管理相册');
  await checkDismiss(page.locator('.sidebar-new-album'), '新建相册');
  await page.getByRole('link', { name: '标签管理' }).click();
  await checkDismiss(page.getByRole('button', { name: '新建标签组' }), '新建标签组');
  await checkDismiss(page.getByRole('button', { name: '编辑标签组' }), '编辑标签组');
  await checkDismiss(page.getByRole('button', { name: '编辑 陈晨' }), '编辑标签');
  await checkDismiss(page.getByRole('button', { name: '添加标签', exact: true }), '添加标签', 'textarea');
  assert.deepEqual(errors, []);
  await page.goto('http://desktop.test/');
  await page.waitForSelector('.photo-card', { timeout: 5000 });
  assert.equal(await page.locator('.sidebar .sidebar-new-album').innerText(), '新建');
  const resizer = page.getByRole('separator', { name: '调整侧栏宽度' });
  assert.equal(await page.locator('.sidebar').getByText('全部分组').count(), 0);
  await resizer.hover();
  assert.equal(await resizer.evaluate(el => getComputedStyle(el, '::after').opacity), '1');
  assert.match(await resizer.evaluate(el => getComputedStyle(el, '::after').backgroundImage), /linear-gradient/);
  await page.mouse.down();
  for (const [x, expected] of [[300, 300], [450, 400], [90, 64], [132, 64], [160, 192], [232, 232]]) {
    await page.mouse.move(x, 280);
    await page.waitForFunction(w => document.querySelector('.sidebar').offsetWidth === w, expected, { timeout: 2000 });
    assert.equal((await page.locator('main').boundingBox()).x, expected);
  }
  await page.mouse.up();
  await page.getByRole('button', { name: '收起侧栏' }).click();
  await resizer.hover();
  await page.mouse.down();
  await page.mouse.move(232, 280);
  await page.mouse.up();
  await page.getByRole('button', { name: '收起侧栏' }).waitFor({ timeout: 2000 });
  assert.equal(await page.locator('.album-link .album-link-count').first().innerText(), '16');
  await page.locator('.photo-card[data-photo-id="2"] .file-fallback').waitFor({ timeout: 3000 });
  assert.equal(await page.locator('.photo-card[data-photo-id="2"] img').count(), 0);
  assert.match(await page.locator('.photo-card[data-photo-id="2"] .file-fallback-name').innerText(), /素材包\.zip/);
  await page.locator('.photo-card[data-photo-id="1"] .file-fallback').waitFor({ timeout: 3000 });
  assert.match(await page.locator('.photo-card[data-photo-id="1"] .file-fallback-name').innerText(), /活动方案\.pdf/);
  const format = page.getByRole('combobox', { name: '文件格式' });
  await format.click();
  assert.deepEqual(await page.getByRole('option').allTextContents(), ['全部格式', 'JPEG', 'JPG', 'PDF', 'ZIP']);
  await page.getByRole('option', { name: 'PDF' }).click();
  assert.deepEqual(await page.locator('.photo-filename').allTextContents(), ['活动方案.pdf']);
  assert.equal(await page.locator('.toolbar-right').innerText(), '1 个文件（方向键选择照片 · Enter 打开标签列表）');
  assert.equal((await format.boundingBox()).height, 28);
  assert(await format.evaluate(el => el === el.parentElement.firstElementChild));
  await format.click();
  await page.getByRole('option', { name: 'JPG' }).click();
  assert.equal(await page.locator('.photo-card').count(), 13);
  await format.click();
  await page.getByRole('option', { name: '全部格式' }).click();
  assert.equal(await page.locator('.photo-card').count(), 16);
  assert(!/Space|R 旋转/.test(await page.locator('.toolbar-tip').innerText()));
  await page.locator('.photo-card .picker-trigger').first().focus();
  await page.keyboard.press('ArrowRight');
  assert(await page.locator('.photo-card .picker-trigger').nth(1).evaluate(el => el === document.activeElement));
  await page.keyboard.press('Enter');
  await page.getByRole('combobox', { name: '搜索标签' }).waitFor({ timeout: 2000 });
  await page.keyboard.press('Escape');
  await page.locator('.album-link', { hasText: '秋季出游' }).click();
  await page.waitForFunction(() => localStorage.getItem('zpf:lastAlbumId') === 'autumn');
  await page.reload();
  await page.waitForSelector('.photo-card', { timeout: 5000 });
  assert(await page.locator('.album-link', { hasText: '秋季出游' }).evaluate(el => el.classList.contains('active')));
  await page.locator('.album-link', { hasText: '春季运动会' }).click();
  await page.waitForFunction(() => localStorage.getItem('zpf:lastAlbumId') === 'spring');
  const card = page.locator('.photo-card').first();
  assert.equal(await card.locator('.no-tags').innerText(), '未标记');
  assert.equal(await card.locator('.no-tags').evaluate(el => getComputedStyle(el).webkitUserSelect || getComputedStyle(el).userSelect), 'none');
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
    const filename = page.locator('.photo-card[data-photo-id="3"] .photo-filename');
    assert(await filename.evaluate(el => {
      const [head, tail] = el.textContent.split('…');
      const range = document.createRange();
      range.setStart(el.firstChild, head.length);
      range.setEnd(el.firstChild, head.length + 1);
      const dot = range.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return head.startsWith('春季运动会') && tail.endsWith('_0123.jpeg') &&
        el.title.startsWith(head) && el.title.endsWith(tail) && el.scrollWidth <= el.clientWidth &&
        Math.abs(dot.x + dot.width / 2 - box.x - box.width / 2) < 16;
    }), '长文件名应保留末尾编号和扩展名');
    console.log(width, metrics);
    cols.push(metrics.cols);
    assert(metrics.width >= 220 && metrics.overflow <= 1 && !metrics.clipped);
  }
  assert(cols.at(-1) > cols[0]);
  const trigger = page.locator('.photo-card .picker-trigger').filter({ hasText: '添加标签' }).first();
  assert.equal(await page.getByRole('button', { name: '无人', exact: true }).count(), 0);
  assert(await trigger.evaluate((button) => {
    const arrow = button.querySelector('svg:last-child').getBoundingClientRect();
    const rect = button.getBoundingClientRect();
    return Math.abs(arrow.y + arrow.height / 2 - rect.y - rect.height / 2) < 1;
  }));
  const lastTrigger = page.locator('.photo-card .picker-trigger').last();
  await lastTrigger.evaluate((button) => button.scrollIntoView({ block: 'end' }));
  const scrollBefore = await page.evaluate(() => scrollY);
  // Move the mouse directly so Playwright doesn't scroll the button into view again.
  const beforeHover = await lastTrigger.boundingBox();
  await page.mouse.move(beforeHover.x + beforeHover.width / 2, beforeHover.y + beforeHover.height / 2);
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
  const search = popup.getByRole('combobox');
  const members = popup.getByRole('option');
  for (const [index, selected] of [[0, true], [1, true], [1, false], [0, false]]) {
    const option = members.nth(index);
    await option.hover();
    await page.mouse.down();
    assert.equal(await option.getAttribute('aria-selected'), String(selected));
    assert(await search.evaluate(el => document.activeElement === el));
    await page.mouse.up();
    assert.equal(await option.getAttribute('aria-selected'), String(selected));
  }
  await search.fill('陈晨');
  await members.first().click();
  assert.equal(await search.inputValue(), '');
  assert.equal(await members.nth(2).getAttribute('aria-selected'), 'true');
  await members.nth(2).click();
  assert.deepEqual(await page.evaluate(() => window.memberChanges), [
    ['0-0', true], ['0-2', true], ['0-2', false], ['0-0', false], ['0-1', true], ['0-1', false],
  ]);
  await page.keyboard.press('Escape');
  await page.getByText('标签管理', { exact: true }).click();
  await page.locator('.sidebar .back').waitFor({ timeout: 3000 });
  await page.setViewportSize({ width: 520, height: 800 });
  const classList = page.getByRole('navigation', { name: '标签组列表' });
  await classList.getByText('小二班').click({ timeout: 3000 });
  await page.getByRole('heading', { name: '小二班' }).waitFor({ timeout: 3000 });
  assert(await classList.locator('[aria-current="true"] .class-nav-count').isVisible());
  await page.getByRole('button', { name: '编辑标签组' }).click();
  const edit = page.getByRole('dialog', { name: '编辑标签组' });
  const groupName = edit.getByRole('textbox');
  assert(await groupName.evaluate(el => el === document.activeElement));
  await groupName.fill('临时修改');
  await edit.getByRole('button', { name: '关闭', exact: true }).hover();
  await page.mouse.down();
  await edit.waitFor({ state: 'detached', timeout: 1500 });
  await page.mouse.up();
  assert(await page.getByRole('heading', { name: '小二班' }).isVisible());
  await page.getByRole('button', { name: /关联相册/ }).click();
  assert(await page.locator('.related-album-row').first().isVisible());
  await page.getByRole('button', { name: /标签列表/ }).click();
  assert.deepEqual(await page.locator('.kid-name').allTextContents(), ['陈晨', '李明', '小雨']);
  await page.getByRole('button', { name: '编辑 陈晨' }).click();
  assert.equal(await page.getByLabel('标签名', { exact: true }).inputValue(), '陈晨');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '删除 陈晨' }).click();
  assert.match(await page.getByRole('alertdialog').innerText(), /陈晨/);
  await page.getByRole('alertdialog').getByText('取消').click();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByText('添加标签', { exact: true }).click();
  assert.equal(await page.locator('textarea').evaluate(el => getComputedStyle(el).webkitUserSelect || getComputedStyle(el).userSelect), 'text');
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
  const modes = page.getByRole('group', { name: '性能模式' });
  const shell = page.locator('.bzt.app-shell');
  assert.equal(await shell.getAttribute('data-light'), 'true');
  await modes.getByText('标准').click();
  assert.equal(await shell.getAttribute('data-light'), null);
  await page.reload();
  await modes.getByText('标准').waitFor();
  assert.equal(await modes.getByText('标准').getAttribute('aria-pressed'), 'true');
  assert.equal(await shell.getAttribute('data-light'), null);
  await modes.getByText('轻量').click();
  assert.equal(await shell.getAttribute('data-light'), 'true');
  await modes.getByText('自动').click();
  await page.getByText('已自动开启轻量模式（Intel Mac）').waitFor();
  await page.getByRole('button', { name: '开始自检' }).click();
  const healthDialog = page.getByRole('dialog', { name: '应用自检与修复' });
  await healthDialog.getByText('2 项 · 0.1 MB').waitFor({ timeout: 3000 });
  await healthDialog.getByRole('button', { name: '一键修复所选项（1）' }).click();
  await healthDialog.getByText('已安全修复 2 项问题（外部原图未删除，数据库已自动备份）。').waitFor({ timeout: 3000 });
  await healthDialog.getByText('状态健康').waitFor({ timeout: 3000 });
  await healthDialog.getByRole('button', { name: '关闭', exact: true }).first().click();
  await healthDialog.waitFor({ state: 'detached', timeout: 2000 });
  await page.getByRole('link', { name: '常用工具' }).click();
  await page.getByRole('link', { name: /批量重命名/ }).waitFor({ timeout: 3000 });
  await page.getByRole('link', { name: /批量改格式与压缩/ }).waitFor({ timeout: 3000 });
  await page.getByRole('link', { name: /豆包水印去除/ }).waitFor({ timeout: 3000 });
  await page.getByRole('link', { name: /批量重命名/ }).click();
  await page.getByRole('heading', { name: '批量重命名' }).waitFor({ timeout: 3000 });
  await page.getByLabel('重命名预览').getByText('春季运动会_001.jpg').waitFor({ timeout: 3000 });
  assert.equal(await page.getByText('起始编号', { exact: true }).count(), 1);
  assert.equal(await page.getByText('日期格式', { exact: true }).count(), 0);
  await page.getByLabel('命名模板').fill('{相册}_{日期}');
  assert.equal(await page.getByText('起始编号', { exact: true }).count(), 0);
  assert.equal(await page.getByText('日期格式', { exact: true }).count(), 1);
  await page.getByRole('link', { name: '常用工具' }).click();
  await page.getByRole('link', { name: /批量改格式与压缩/ }).click();
  await page.getByRole('heading', { name: '批量改格式与压缩' }).waitFor({ timeout: 3000 });
  await page.getByRole('button', { name: 'WEBP' }).click();
  await page.getByText('无损 WebP 编码').waitFor({ timeout: 3000 });
  await page.getByRole('link', { name: '系统设置' }).click();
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
  const notice = '照片整理完成后，可以按成员姓名导出归档。'.repeat(3);
  await page.route('**/notice.json', route => route.fulfill({
    headers: { 'access-control-allow-origin': '*' },
    json: { enabled: true, items: [{ id: 'test', content: notice, link: '/settings' }] },
  }));
  for (const threads of [4, 8]) {
    await page.evaluate(n => sessionStorage.setItem('mockThreads', String(n)), threads);
    await page.reload();
    await page.getByText(threads === 4 ? /可用逻辑处理器 4 个/ : '当前使用标准模式').waitFor({ timeout: 3000 });
    assert.equal(await shell.getAttribute('data-light'), threads === 4 ? 'true' : null);
    assert.equal(await page.locator('.sidebar').evaluate(el => getComputedStyle(el).transitionDuration === '0s'), threads === 4);
    await resizer.hover();
    await page.mouse.down();
    await page.mouse.move(292, 280);
    for (const selector of ['.sidebar', 'main']) {
      const duration = await page.locator(selector).evaluate(el => getComputedStyle(el).transitionDuration);
      assert.equal(duration, '0s');
    }
    await page.mouse.up();
    await page.setViewportSize({ width: 520, height: 800 });
    const full = page.getByRole('button', { name: '全文', exact: true });
    await full.waitFor({ timeout: 3000 });
    const bar = page.locator('.announcement-bar');
    assert.equal((await bar.boundingBox()).height, 38);
    const animation = () => bar.locator('.announcement-clip span').evaluate(el => getComputedStyle(el).animationName);
    assert.equal(await animation(), threads === 4 ? 'none' : 'announcement-pan');
    await full.click();
    const dialog = page.getByRole('dialog');
    const body = dialog.locator('p');
    assert.equal(await body.textContent(), notice);
    const paragraph = await body.boundingBox();
    const details = await dialog.getByRole('button', { name: '查看详情' }).boundingBox();
    assert(Math.abs(details.y - paragraph.y - paragraph.height - 18) < 1, '公告正文与详情按钮间距应为 18px');
    await page.keyboard.press('Escape');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await animation(), 'none');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 1800, height: 800 });
    await full.waitFor({ state: 'hidden', timeout: 3000 });
  }
  assert.deepEqual(errors, []);
  console.log('Desktop checks passed');
} finally {
  await browser.close();
}
