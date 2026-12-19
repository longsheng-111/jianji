// 验证主数据文件意外损坏时，自动从最近一次备份恢复。
import { _electron as electron } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, '.test-data', 'recovery');
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
const env = { ...process.env, JIANJI_USER_DATA_DIR: dir };
delete env.ELECTRON_RUN_AS_NODE;
const packagedExe = process.env.JIANJI_TEST_EXECUTABLE;
const launchOptions = packagedExe
  ? { executablePath: packagedExe, args: ['--no-sandbox'], cwd: root, env }
  : { args: ['--no-sandbox', root], cwd: root, env };

async function add(page, amount, note) {
  await page.locator('.btn-add').click();
  await page.locator('#entry-amount').fill(amount);
  await page.locator('#entry-note').fill(note);
  await page.locator('#entry-form button[type="submit"]').click();
  await page.locator('.entry-modal').waitFor({ state: 'detached' });
}
const file = path.join(dir, 'ledger-data.json');
const backup = `${file}.bak`;

let app = await electron.launch(launchOptions);
let page = await app.firstWindow();
await page.locator('[data-action="onboard-start"]').click();
await page.locator('.sidebar').waitFor({ state: 'visible' });
await add(page, '12.5', '第一次保存的记录');
await page.waitForFunction(() => document.querySelector('#save-indicator')?.textContent?.includes('已保存'));
// 第二次保存时，主程序会把上一份有效数据复制为 .bak
await add(page, '8', '第二次保存的记录');
await page.waitForFunction(() => document.querySelector('#save-indicator')?.textContent?.includes('已保存'));
await page.waitForTimeout(250);
assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).transactions.length, 2);
assert.equal(JSON.parse(fs.readFileSync(backup, 'utf8')).transactions.length, 1);
await app.close();

// 模拟异常断电/磁盘问题导致主文件损坏
fs.writeFileSync(file, '{ this is not valid json', 'utf8');
app = await electron.launch(launchOptions);
page = await app.firstWindow();
await page.locator('.sidebar').waitFor({ state: 'visible' });
assert.match((await page.locator('.hero-amount').getAttribute('aria-label')), /¥12\.50/);
assert.equal(await page.locator('.recent-list .tx-row').count(), 1);
assert.match(await page.locator('.toast.info').innerText(), /已从最近备份恢复/);
// 恢复后的下一次保存应重新写出有效主文件
await add(page, '3', '恢复后新记的一笔');
await page.waitForFunction(() => document.querySelector('#save-indicator')?.textContent?.includes('已保存'));
await page.waitForTimeout(250);
const restored = JSON.parse(fs.readFileSync(file, 'utf8'));
assert.equal(restored.transactions.length, 2);
assert.ok(restored.transactions.some(t => t.note === '恢复后新记的一笔'));
await app.close();
console.log('备份恢复检查通过：主文件损坏时从 .bak 恢复，并在下一次保存时重写有效主文件。');
