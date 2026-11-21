import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

test('网格标注、拼音搜索、自动保存重试、统计、垃圾箱及归档', async ({ page, request }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  const rejected = await request.post('/api/children', { headers: { Origin: 'https://unrelated.example' }, data: { name: '不应新增' } });
  expect(rejected.status()).toBe(403);
  await expect(page.getByRole('heading', { name: '测试班级相册' })).toBeVisible();
  await expect(page.locator('.photo-card')).toHaveCount(48);
  await expect(page.locator('.coverage strong')).toHaveText('0/ 29 人');
  await expect(page.locator('.child-stat').first()).toHaveText('钟传棋0');
  await expect(page.locator('.photo-grid')).toHaveCSS('grid-template-columns', /(?:\d+(?:\.\d+)?px\s*){4}/);
  const first = page.locator('.photo-card').first();
  const photoId = await first.getAttribute('data-photo-id');
  await first.getByRole('button', { name: '添加孩子' }).click();
  const input = first.getByRole('combobox');
  await input.fill('Z C Q');
  await expect(first.getByRole('option', { name: '钟传棋' })).toBeVisible();
  await input.press('Enter');
  await expect(first.locator('.save-state')).toHaveText('已保存');
  await input.fill('zhangsq');
  await expect(first.getByRole('option', { name: '张舒茜' })).toBeVisible();
  await input.press('Enter'); await input.press('Escape');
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
  await expect(page.locator('.child-stat').first()).toHaveText('钟传棋2');
  await page.unroute('**/api/albums/*/photos/*');
  // Three rapid toggles finish unbound and must remain so after reload.
  await second.locator('.photo-surface').click({ clickCount: 3, delay: 30 });
  await expect(second.locator('.save-state')).toHaveText('已保存');
  await expect(page.locator('.child-stat').first()).toHaveText('钟传棋1');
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
  await expect(page.locator('.photo-card')).toHaveCount(48);

  await page.locator('.child-stat').first().click();
  await expect(page.locator('.photo-card')).toHaveCount(1);
  await expect(page.locator('.coverage strong')).toHaveText('2/ 29 人');
  await page.locator('.child-stat').first().click();
  await page.getByRole('button', { name: '下一页' }).click();
  await expect(page.locator('.photo-card')).toHaveCount(3);
  await expect(page.locator('.coverage strong')).toHaveText('2/ 29 人');
  await page.getByRole('button', { name: '上一页' }).click();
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
  await page.getByRole('button', { name: /孩子名单/ }).click();
  const row = page.locator('.roster-row').filter({ has: page.getByLabel('姓名 尹佳睿', { exact: true }) });
  await row.getByLabel('搜索别名 尹佳睿', { exact: true }).fill('abcxyz');
  await row.getByLabel('搜索别名 尹佳睿', { exact: true }).press('Tab');
  await expect(row.locator('.roster-state')).toHaveText('已保存');
  await row.getByRole('button', { name: '停用', exact: true }).click();
  await expect(row.getByRole('button', { name: '启用', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '相册工作台' }).click();
  await expect(page.locator('.statistics .stat-main').first().locator('strong')).toHaveText('28人');
  await page.getByRole('button', { name: /孩子名单/ }).click();
  await row.getByRole('button', { name: '启用', exact: true }).click();
  await expect(row.getByRole('button', { name: '停用', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '相册工作台' }).click();
  await page.getByRole('button', { name: '全部照片 51' }).click();
  await page.locator('.photo-card').first().getByRole('button', { name: '添加孩子' }).click();
  await page.getByRole('combobox').fill('abcxyz');
  await expect(page.getByRole('option', { name: '尹佳睿' })).toBeVisible();
  await page.getByRole('combobox').press('Escape');
  await page.getByRole('button', { name: '导入本机照片' }).click();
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
  await expect(page.locator('.photo-card').first().locator('img')).toHaveAttribute('src', /size=original/);
});
