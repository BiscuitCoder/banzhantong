import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

test('PC 宽屏轻量验证：五列、悬浮聚焦、标记、临时旋转、Esc 和 Toast', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.locator('.photo-card')).toHaveCount(51);
  await expect(page.locator('.photo-grid')).toHaveCSS('grid-template-columns', /(?:\d+(?:\.\d+)?px\s*){5}/);
  expect(await page.locator('.filter-tabs').evaluate(el => getComputedStyle(el).overflowX)).toBe('visible');
  const uploadBox = (await page.getByRole('button', { name: '上传照片', exact: true }).boundingBox())!;
  const tabsBox = (await page.locator('.filter-tabs').boundingBox())!;
  expect(Math.abs(uploadBox.x + uploadBox.width - tabsBox.x - tabsBox.width)).toBeLessThan(2);
  const card = page.locator('.photo-card').first();
  const originalHeight = (await card.boundingBox())!.height;
  await card.getByRole('button', { name: '添加孩子' }).hover();
  await expect(card.getByRole('combobox')).toBeFocused();
  await expect(card.locator('.picker-reveal')).toHaveCSS('opacity', '1');
  expect((await card.boundingBox())!.height).toBe(originalHeight);
  await expect(card.getByRole('option').first()).toHaveAttribute('title', '程烁艳');
  await card.getByRole('combobox').fill('zcq');
  await card.getByRole('combobox').press('Enter');
  await card.getByRole('combobox').press('Escape');
  await expect(card).toHaveClass(/marked/);
  await expect(card.locator('.marked-badge')).toHaveCount(0);
  await page.locator('.topbar').hover();
  await expect(card.locator('.photo-tools')).toHaveCSS('opacity', '0');
  await card.locator('.photo-frame').hover();
  await expect(card.locator('.photo-tools')).toHaveCSS('opacity', '1');
  await card.getByRole('button', { name: '旋转照片' }).click();
  await expect(card.locator('img')).toHaveAttribute('style', /rotate\(90deg\)/);
  await expect(card.locator('.save-state')).toHaveText('已保存');
  await page.reload();
  await expect(card.locator('img')).toHaveAttribute('style', /rotate\(0deg\)/);
  await expect(card).toHaveClass(/marked/);
  await card.locator('.photo-frame').hover();
  await card.getByRole('button', { name: '展开大图' }).click();
  await expect(card).toHaveClass(/expanded/);
  await page.keyboard.press('Escape');
  await expect(card).not.toHaveClass(/expanded/);
  await page.getByRole('button', { name: '生成姓名归档' }).click();
  await expect(page.locator('.toast')).toContainText('姓名归档已生成');
  await expect(page.locator('.export-result.done')).toHaveCount(0);
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 6000 });
  const albums = await (await request.get('/api/albums')).json();
  const roster = await (await request.get('/api/children')).json();
  const child = roster.find((c: { name: string }) => c.name === '钟传棋');
  await request.patch(`/api/albums/${albums[0].id}/photos/${await card.getAttribute('data-photo-id')}`, {
    data: { childId: child.id, bound: false },
  });
});

test('网格标注、拼音搜索、自动保存重试、统计、垃圾箱及归档', async ({ page, request }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  const rejected = await request.post('/api/children', { headers: { Origin: 'https://unrelated.example' }, data: { name: '不应新增' } });
  expect(rejected.status()).toBe(403);
  await expect(page.getByRole('heading', { name: '测试班级相册' })).toBeVisible();
  await expect(page.locator('.photo-card')).toHaveCount(51);
  await expect(page.getByRole('navigation', { name: '照片分页' })).toHaveCount(0);
  await expect(page.locator('.photo-card img').last()).toHaveAttribute('loading', 'lazy');
  expect(await page.locator('.photo-card img').last().evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(false);
  await expect(page.locator('.coverage strong')).toHaveText('0/ 29 人');
  await expect(page.locator('.child-stat').filter({ hasText: '钟传棋' })).toHaveText('钟传棋0');
  await expect(page.locator('.photo-grid')).toHaveCSS('grid-template-columns', /(?:\d+(?:\.\d+)?px\s*){5}/);
  const first = page.locator('.photo-card').first();
  const photoId = await first.getAttribute('data-photo-id');
  await page.setViewportSize({ width: 1265, height: 714 });
  await first.getByRole('button', { name: '添加孩子' }).click();
  await expect(first.getByRole('option')).toHaveCount(29);
  await expect(first.locator('.name-tag')).toHaveCount(0);
  const triggerBox = (await first.locator('.picker-trigger').boundingBox())!;
  const menuBox = (await first.locator('.picker-menu').boundingBox())!;
  expect(await first.getByRole('option', { name: '钟传棋' }).locator('.option-name').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(menuBox.x >= triggerBox.x + triggerBox.width || menuBox.x + menuBox.width <= triggerBox.x || menuBox.y >= triggerBox.y + triggerBox.height || menuBox.y + menuBox.height <= triggerBox.y).toBe(true);
  await first.getByRole('combobox').press('Escape');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await first.locator('.photo-surface').hover();
  await first.getByRole('button', { name: '添加孩子' }).hover();
  await expect(first.getByRole('option')).toHaveCount(29);
  await expect(first.locator('.picker-reveal')).toHaveCSS('opacity', '1');
  await expect(first.locator('.picker-options')).toHaveCSS('grid-template-columns', /(?:\d+(?:\.\d+)?px\s*){3}/);
  expect(await first.locator('.picker-options').evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
  expect((await first.locator('.picker-menu').boundingBox())!.width).toBeLessThanOrEqual(238);
  const imageBox = (await first.locator('.photo-frame').boundingBox())!;
  const popupBox = (await first.locator('.picker-menu').boundingBox())!;
  expect(popupBox.y >= imageBox.y + imageBox.height || popupBox.x >= imageBox.x + imageBox.width || popupBox.x + popupBox.width <= imageBox.x).toBe(true);
  await first.getByRole('option', { name: '尹佳睿' }).hover();
  await expect(first.getByRole('option', { name: '尹佳睿' })).toBeVisible();
  const input = first.getByRole('combobox');
  const inputTop = (await input.boundingBox())!.y;
  await input.fill('Z C Q');
  expect((await input.boundingBox())!.y).toBe(inputTop);
  await expect(first.getByRole('option', { name: '钟传棋' })).toBeVisible();
  await input.press('Enter');
  await expect(first.locator('.save-state')).toHaveText('已保存');
  await input.fill('zhangsq');
  await expect(first.getByRole('option', { name: '张舒茜' })).toBeVisible();
  await input.press('Enter'); await input.press('Escape');
  await expect(first.locator('.picker-reveal')).toHaveCount(0);
  await expect(page.locator('.coverage strong')).toHaveText('2/ 29 人');
  await expect(first.locator('.name-tag')).toHaveCount(2);
  await page.reload();
  await expect(page.locator('.photo-card').first().locator('.name-tag')).toHaveCount(2);

  await page.getByRole('button', { name: '按孩子连续标注' }).click();
  await page.getByRole('button', { name: '选择一个孩子' }).click();
  await page.getByRole('combobox').fill('钟cq');
  await expect(page.getByRole('option', { name: '钟传棋' })).toBeVisible();
  await page.getByRole('combobox').press('ArrowDown');
  await page.getByRole('combobox').press('Enter');
  const second = page.locator('.photo-card').nth(1);
  // Fail the first write, preserving the optimistic selection and exposing retry.
  let intercepted = false;
  await page.route('**/api/albums/*/photos/*', async route => {
    if (route.request().method() === 'PATCH' && !intercepted) {
      intercepted = true;
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: '测试：暂时无法保存' }) });
    } else await route.continue();
  });
  await second.locator('.photo-surface').click();
  await expect(second.getByText('保存失败', { exact: true })).toBeVisible();
  await expect(second.getByText('测试：暂时无法保存')).toBeVisible();
  await second.getByRole('button', { name: '重试保存' }).click();
  await expect(second.locator('.save-state')).toHaveText('已保存');
  await expect(page.locator('.child-stat').filter({ hasText: '钟传棋' })).toHaveText('钟传棋2');
  await page.unroute('**/api/albums/*/photos/*');
  // Three rapid toggles finish unbound and must remain so after reload.
  await second.locator('.photo-surface').click({ clickCount: 3, delay: 30 });
  await expect(second.locator('.save-state')).toHaveText('已保存');
  await expect(page.locator('.child-stat').filter({ hasText: '钟传棋' })).toHaveText('钟传棋1');
  await page.reload();
  await expect(page.locator('.photo-card').nth(1).locator('.name-tag')).toHaveCount(0);

  await page.locator('.photo-card').first().getByRole('button', { name: '丢弃 fixture_000.jpg' }).click();
  await expect(page.locator('.coverage strong')).toHaveText('0/ 29 人');
  await page.getByRole('button', { name: '垃圾箱 1' }).click();
  await expect(page.locator('.photo-card')).toHaveCount(1);
  await expect(page.locator('.photo-card .name-tag')).toHaveCount(2);
  await page.getByRole('button', { name: '恢复到相册' }).click();
  await expect(page.locator('.coverage strong')).toHaveText('2/ 29 人');
  await page.getByRole('button', { name: '全部照片 51' }).click();
  await expect(page.locator('.photo-card')).toHaveCount(51);

  await page.locator('.child-stat').filter({ hasText: '钟传棋' }).click();
  await expect(page.locator('.photo-card')).toHaveCount(1);
  await expect(page.locator('.coverage strong')).toHaveText('2/ 29 人');
  await page.locator('.child-stat').filter({ hasText: '钟传棋' }).click();
  await expect(page.locator('.photo-card')).toHaveCount(51);
  await page.locator('.photo-card').last().scrollIntoViewIfNeeded();
  await expect(page.locator('.photo-card').last().locator('img')).toBeVisible();
  await expect(page.locator('.coverage strong')).toHaveText('2/ 29 人');
  await page.locator('.photo-card').nth(2).getByRole('button', { name: '无人', exact: true }).click();
  await expect(page.getByRole('button', { name: '已检查无人 1' })).toBeVisible();

  await page.getByRole('button', { name: '生成姓名归档' }).click();
  await expect(page.getByText('姓名归档已生成', { exact: true })).toBeVisible();
  const albums = await (await request.get('/api/albums')).json();
  const job = await (await request.get(`/api/albums/${albums[0].id}/export`)).json();
  expect(job.photos).toBe(1); expect(job.copies).toBe(2); expect(job.status).toBe('done');
  const manifest = JSON.parse(await readFile(path.join(job.path, '归档清单.json'), 'utf8'));
  for (const entry of manifest.entries) {
    expect(createHash('sha256').update(await readFile(path.join(job.path, entry.file))).digest('hex')).toBe(photoId);
  }
  // A child with no assigned photographs still remains a selectable filter.
  await page.locator('.child-stat').nth(3).click();
  await expect(page.getByRole('heading', { name: '这里暂时没有照片' })).toBeVisible();
  await expect(page.locator('.coverage strong')).toHaveText('2/ 29 人');
  expect(errors).toEqual([]);
});

test('名单修改、别名、停用、导入与小屏布局', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: /孩子名单/ }).click();
  const row = page.locator('.roster-row').filter({ has: page.getByLabel('姓名 尹佳睿', { exact: true }) });
  await row.getByLabel('搜索别名 尹佳睿', { exact: true }).fill('abcxyz');
  await row.getByLabel('搜索别名 尹佳睿', { exact: true }).press('Tab');
  await expect(row.locator('.roster-state')).toHaveText('已保存');
  await row.getByRole('button', { name: '停用', exact: true }).click();
  await expect(row.getByRole('button', { name: '启用', exact: true })).toBeVisible();
  await page.getByRole('link', { name: '相册工作台' }).click();
  await expect(page.locator('.statistics .stat-main').first().locator('strong')).toHaveText('28人');
  await page.getByRole('link', { name: /孩子名单/ }).click();
  await row.getByRole('button', { name: '启用', exact: true }).click();
  await expect(row.getByRole('button', { name: '停用', exact: true })).toBeVisible();
  await page.getByRole('link', { name: '相册工作台' }).click();
  await page.getByRole('button', { name: '全部照片 51' }).click();
  await page.locator('.photo-card').first().getByRole('button', { name: '添加孩子' }).click();
  await page.getByRole('combobox').fill('abcxyz');
  await expect(page.getByRole('option', { name: '尹佳睿' })).toBeVisible();
  await page.getByRole('combobox').press('Escape');
  await page.getByRole('link', { name: '导入本机照片' }).click();
  await page.getByRole('textbox', { name: '相册名称' }).fill('重复导入测试');
  await page.getByRole('textbox', { name: '本机文件夹的完整路径' }).fill(path.join(process.env.CLASS_ALBUM_TEST_ROOT!, 'fixtures'));
  await page.getByRole('button', { name: '导入照片', exact: true }).click();
  await expect(page.getByText('新增 0 张 · 已存在 51 张 · 失败 0 张')).toBeVisible();
  await page.getByRole('button', { name: '查看相册' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.photo-grid')).toHaveCSS('grid-template-columns', /(?:\d+(?:\.\d+)?px\s*){2}/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  await page.locator('.photo-card').first().getByRole('button', { name: '展开大图' }).click();
  await expect(page.locator('.photo-card').first()).toHaveClass(/expanded/);
  await expect(page.locator('.photo-card').first().locator('img')).toHaveAttribute('src', /size=display/);
});

test('多选上传、自动重命名、重复去重和无效图片提示', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '测试班级相册' })).toBeVisible();
  const files = ['new-photo.jpg', 'new-photo.png'].map(file => path.join(process.env.CLASS_ALBUM_TEST_ROOT!, 'upload-fixtures', file));
  const chooser = page.locator('input[type=file]');
  await expect(chooser).toHaveAttribute('multiple', '');
  await chooser.setInputFiles(files);
  await expect(page.getByRole('status')).toContainText('上传完成：新增 2 张 · 重复 0 张 · 失败 0 张');
  await expect(page.locator('.photo-card')).toHaveCount(53);
  const albums = await (await request.get('/api/albums')).json();
  const photos = await (await request.get(`/api/albums/${albums[0].id}/photos`)).json();
  for (const photo of photos.photos.slice(-2)) {
    expect(photo.name).toMatch(/^\d{4}-\d{2}-\d{2}_[a-f0-9]{12}\.(jpg|png)$/);
    const bytes = await (await request.get(`/api/images/${photo.id}?size=original`)).body();
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(photo.id);
  }
  await page.reload();
  await expect(page.locator('.photo-card')).toHaveCount(53);
  await chooser.setInputFiles([...files, path.join(process.env.CLASS_ALBUM_TEST_ROOT!, 'upload-fixtures', 'invalid.jpg')]);
  await expect(page.getByRole('status')).toContainText('上传完成：新增 0 张 · 重复 2 张 · 失败 1 张');
  await expect(page.locator('.photo-card')).toHaveCount(53);
});


test('独立路由支持刷新、前进后退，保留当前相册', async ({ page, request }) => {
  const [album] = await (await request.get('/api/albums')).json();
  const query = '?album=' + album.id;
  const photos: string[] = [];
  page.on('request', req => { if (req.url().includes('/photos?')) photos.push(req.url()); });
  await page.goto('/exports' + query);
  await expect(page.locator('h1')).toContainText('导出记录');
  await page.getByRole('link', { name: /孩子名单/ }).click();
  await expect(page).toHaveURL('/roster' + query);
  await page.reload();
  await expect(page.locator('.roster-row').first()).toBeVisible();
  await page.goBack();
  await expect(page.locator('h1')).toContainText('导出记录');
  await page.goForward();
  await expect(page.locator('.roster-row').first()).toBeVisible();
  expect(photos).toEqual([]);
  await page.getByRole('link', { name: '相册工作台' }).click();
  await expect(page).toHaveURL('/' + query);
  await expect(page.locator('h1')).toHaveText(album.name);
});

test('添加孩子浮层跟随滚动和网格重排，按钮离屏后自动收起', async ({ page }) => {
  await page.goto('/');
  const card = page.locator('.photo-card').nth(6);
  const trigger = card.locator('.picker-trigger');
  await trigger.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().top - 320));
  await trigger.hover();
  const menu = card.locator('.picker-menu');
  await expect(card.locator('.picker-reveal')).toHaveCSS('opacity', '1');
  const gap = () => card.evaluate(el => {
    const anchor = el.querySelector('.picker-trigger')!.getBoundingClientRect();
    const popup = el.querySelector('.picker-menu')!.getBoundingClientRect();
    return Math.max(Math.abs(anchor.left - popup.left), Math.abs(anchor.bottom + 6 - popup.top));
  });
  await page.evaluate(() => window.scrollBy(0, 90));
  await expect.poll(gap).toBeLessThan(1);
  await page.setViewportSize({ width: 1100, height: 900 });
  await expect.poll(gap).toBeLessThan(1);
  await page.evaluate(() => window.scrollBy(0, 600));
  await expect(menu).toHaveCount(0);
});
