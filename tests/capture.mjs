// 生成文档和验收用界面截图（使用示例账本，不影响正式数据）。
import { _electron as electron } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(root, '.test-data', 'capture');
const outDir = path.join(root, 'docs', 'screenshots');
fs.rmSync(dataDir, { recursive: true, force: true });
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(outDir, { recursive: true });
const env = { ...process.env, JIANJI_USER_DATA_DIR: dataDir };
delete env.ELECTRON_RUN_AS_NODE;
const errors = [];
const app = await electron.launch({ args: ['--no-sandbox', root], cwd: root, env });
try {
  const page = await app.firstWindow();
  page.on('pageerror', err => errors.push(err.message));
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(1000);
  console.log('viewport', await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio]));
  await page.screenshot({ path: path.join(outDir, '01-欢迎页.png') });

  await page.click('[data-action="onboard-demo"]');
  await page.waitForTimeout(3200); // 等待提示消失后再截图
  await page.mouse.move(720, 24);
  await page.screenshot({ path: path.join(outDir, '02-概览.png') });

  // 余额页与校准弹窗
  await page.click('[data-action="nav"][data-page="balance"]');
  await page.locator('.balance-equation').waitFor({ state: 'visible' });
  await page.waitForTimeout(400);
  await page.mouse.move(720, 24);
  await page.screenshot({ path: path.join(outDir, '12-余额.png') });
  await page.click('.balance-hero [data-action="open-balance-modal"]');
  await page.locator('.modal-balance').waitFor({ state: 'visible' });
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(outDir, '13-校准余额.png') });
  await page.keyboard.press('Escape');
  await page.locator('.modal-balance').waitFor({ state: 'detached' });

  for (const [nav, file] of [['records', '03-明细.png'], ['stats', '04-统计.png'], ['budget', '05-预算.png']]) {
    await page.click(`[data-action="nav"][data-page="${nav}"]`);
    await page.waitForTimeout(500);
    await page.mouse.move(720, 24);
    await page.screenshot({ path: path.join(outDir, file) });
    console.log(nav, 'scrollHeight', await page.locator('#main').evaluate(el => el.scrollHeight), 'clientHeight', await page.locator('#main').evaluate(el => el.clientHeight));
  }
  // 统计页下半部分
  await page.click('[data-action="nav"][data-page="stats"]');
  await page.waitForTimeout(350);
  await page.locator('#main').evaluate(el => el.scrollTop = el.scrollHeight);
  await page.waitForTimeout(350);
  await page.mouse.move(720, 24);
  await page.screenshot({ path: path.join(outDir, '04b-统计洞察.png') });

  // 预算页下半部分
  await page.click('[data-action="nav"][data-page="budget"]');
  await page.waitForTimeout(350);
  await page.locator('#main').evaluate(el => el.scrollTop = el.scrollHeight);
  await page.waitForTimeout(350);
  await page.mouse.move(720, 24);
  await page.screenshot({ path: path.join(outDir, '05b-分类预算.png') });

  // 设置：分类、账户、数据
  await page.click('[data-action="nav"][data-page="settings"]');
  await page.waitForTimeout(500);
  await page.mouse.move(720, 24);
  await page.screenshot({ path: path.join(outDir, '06-分类管理.png') });
  await page.click('[data-action="settings-tab"][data-tab="accounts"]');
  await page.waitForTimeout(400);
  await page.mouse.move(720, 24);
  await page.screenshot({ path: path.join(outDir, '06b-账户管理.png') });
  await page.click('[data-action="settings-tab"][data-tab="data"]');
  await page.waitForTimeout(500);
  await page.mouse.move(720, 24);
  await page.screenshot({ path: path.join(outDir, '07-数据管理.png') });

  // 分类编辑弹窗
  await page.click('[data-action="settings-tab"][data-tab="categories"]');
  await page.waitForTimeout(300);
  await page.click('.category-item [data-action="open-category-modal"]');
  await page.locator('#cat-modal-title').waitFor({ state: 'visible' });
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(outDir, '08-分类编辑.png') });
  await page.keyboard.press('Escape');
  await page.locator('#cat-modal-title').waitFor({ state: 'detached' });

  // 记一笔弹窗
  await page.click('.btn-add');
  await page.locator('.entry-modal').waitFor({ state: 'visible' });
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(outDir, '09-记一笔.png') });
  await page.keyboard.press('Escape');
  await page.locator('.entry-modal').waitFor({ state: 'detached' });

  // 预算弹窗
  await page.click('[data-action="nav"][data-page="budget"]');
  await page.waitForTimeout(350);
  await page.click('.budget-hero-top [data-action="open-budget-modal"]');
  await page.locator('.modal-budget').waitFor({ state: 'visible' });
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(outDir, '10-调整预算.png') });
  await page.keyboard.press('Escape');
  await page.locator('.modal-budget').waitFor({ state: 'detached' });

  // 最小窗口尺寸下的概览
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1120, 720));
  await page.waitForFunction(() => innerWidth <= 1130 && innerHeight <= 730);
  await page.click('[data-action="nav"][data-page="dashboard"]');
  await page.waitForTimeout(500);
  await page.mouse.move(720, 24);
  console.log('minimum viewport', await page.evaluate(() => [innerWidth, innerHeight]));
  await page.screenshot({ path: path.join(outDir, '11-最小窗口.png') });

  // 恢复窗口大小，清空示例后查看未校准余额页的空状态
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1320, 840));
  await page.waitForTimeout(500);
  await page.click('[data-action="nav"][data-page="dashboard"]');
  await page.waitForTimeout(350);
  await page.click('.demo-banner [data-action="clear-demo"]');
  await page.locator('.confirm-modal').waitFor({ state: 'visible' });
  await page.click('[data-confirm="ok"]');
  await page.locator('.confirm-modal').waitFor({ state: 'detached' });
  await page.waitForTimeout(3000);
  await page.click('[data-action="nav"][data-page="balance"]');
  await page.locator('.balance-hero.is-empty').waitFor({ state: 'visible' });
  await page.waitForTimeout(450);
  await page.mouse.move(720, 24);
  await page.screenshot({ path: path.join(outDir, '12b-余额未校准.png') });

  console.log('errors:', JSON.stringify(errors));
} finally {
  await app.close();
}
