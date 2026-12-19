// 简记 · 端到端交互测试
// 通过 Playwright 驱动真实的 Electron 窗口，使用独立测试数据目录，不影响正式账本。
import { _electron as electron } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as M from '../src/js/model.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = path.join(root, '.test-data');
const dataDir = path.join(base, 'smoke');
const demoDir = path.join(base, 'smoke-demo');
const balanceDir = path.join(base, 'smoke-balance');
const exportDir = path.join(base, 'smoke-exports');
for (const dir of [dataDir, demoDir, balanceDir, exportDir]) fs.rmSync(dir, { recursive: true, force: true });
for (const dir of [dataDir, demoDir, balanceDir, exportDir]) fs.mkdirSync(dir, { recursive: true });

const now = new Date();
const TODAY = M.todayKey(now);
const THIS_MONTH = M.currentMonthKey(now);
const PREV_MONTH = M.shiftMonth(THIS_MONTH, -1);
const BACKUP_FILE = path.join(exportDir, `简记备份-${TODAY}.json`);
const CSV_FILE = path.join(exportDir, `简记明细-${TODAY}.csv`);
let passed = 0;
const pageErrors = [];

function step(name) { passed++; console.log(`  ✓ ${String(passed).padStart(2, '0')} ${name}`); }

function readState(dir) {
  return JSON.parse(fs.readFileSync(path.join(dir, 'ledger-data.json'), 'utf8'));
}

async function waitState(dir, predicate, label = '持久化状态', timeout = 5000) {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeout) {
    try {
      last = readState(dir);
      if (predicate(last)) return last;
    } catch (error) { last = error.message; }
    await new Promise(resolve => setTimeout(resolve, 80));
  }
  throw new Error(`等待超时：${label}；当前=${typeof last === 'string' ? last : JSON.stringify(last?.transactions?.length)}`);
}

async function launch(dir, extraEnv = {}) {
  const env = { ...process.env, JIANJI_USER_DATA_DIR: dir, ...extraEnv };
  delete env.ELECTRON_RUN_AS_NODE;
  const packagedExe = process.env.JIANJI_TEST_EXECUTABLE;
  const launchOptions = packagedExe
    ? { executablePath: packagedExe, args: ['--no-sandbox'], cwd: root, env }
    : { args: ['--no-sandbox', root], cwd: root, env };
  const app = await electron.launch(launchOptions);
  const page = await app.firstWindow();
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') pageErrors.push(msg.text()); });
  await page.waitForLoadState('domcontentloaded');
  return { app, page };
}

async function text(page, selector) {
  return (await page.locator(selector).innerText()).replace(/\s+/g, ' ').trim();
}

async function mainText(page) {
  return text(page, '.main');
}

async function confirmDialog(page, accept = true) {
  await page.locator('.confirm-modal').waitFor({ state: 'visible' });
  await page.locator(`[data-confirm="${accept ? 'ok' : 'cancel'}"]`).click();
  await page.locator('.confirm-modal').waitFor({ state: 'detached' });
}

async function watchModalAnimation(page) {
  // 等待首次打开时的入场动画播完，再记录之后是否还有重复动画或 DOM 被替换。
  await page.waitForTimeout(280);
  await page.evaluate(() => {
    const modal = document.querySelector('#modal-root .modal');
    window.__modalAnimations = 0;
    window.__modalInstance = modal;
    modal.addEventListener('animationstart', () => { window.__modalAnimations += 1; });
  });
}

async function expectModalNotRecreated(page, label) {
  const state = await page.evaluate(() => ({
    animations: window.__modalAnimations,
    sameInstance: window.__modalInstance === document.querySelector('#modal-root .modal')
  }));
  assert.equal(state.animations, 0, `${label}：不应重新播放入场动画`);
  assert.equal(state.sameInstance, true, `${label}：应保持同一个弹窗 DOM`);
}

async function addExpense(page, { amount, category, note, account, date }) {
  await page.locator('[data-action="open-entry"]').first().click();
  await page.locator('.entry-modal').waitFor({ state: 'visible' });
  await page.locator('#entry-amount').fill(amount);
  if (category) {
    await page.locator(`[data-action="entry-category"][data-id="${category}"]`).click();
  }
  if (account) await page.locator('#entry-account').selectOption(account);
  if (date) await page.locator('#entry-date').fill(date);
  if (note !== undefined) await page.locator('#entry-note').fill(note);
  await page.locator('#entry-form button[type="submit"]').click();
  await page.locator('.entry-modal').waitFor({ state: 'detached' });
}

// ====================================================================
// 第一段：从零开始，完整使用一遍
// ====================================================================
console.log('\n【一】首次使用 → 记一笔 → 编辑 → 筛选 → 统计 → 预算 → 自定义 → 备份恢复');
let appInstance = await launch(dataDir, { JIANJI_TEST_EXPORT_DIR: exportDir, JIANJI_TEST_IMPORT_FILE: BACKUP_FILE });
let { app, page } = appInstance;

try {
  await page.locator('.onboarding').waitFor({ state: 'visible' });
  assert.match(await text(page, '.onboard-form'), /开始你的第一本账/);
  assert.match(await text(page, '.onboard-left'), /把每一笔/);
  assert.equal(await page.evaluate(() => innerWidth >= 1120 && innerHeight >= 700), true);
  step('首次启动展示引导页，界面铺满桌面窗口');

  // 预算校验与预设金额
  await page.locator('#onboard-budget').fill('abc');
  await page.locator('[data-action="onboard-start"]').click();
  assert.match(await text(page, '#onboard-error'), /请输入有效的预算金额/);
  assert.equal(await page.locator('.onboarding').isVisible(), true);
  await page.locator('[data-action="onboard-preset"][data-amount="5000"]').click();
  assert.equal(await page.locator('#onboard-budget').inputValue(), '5000');
  assert.equal(await page.locator('.preset-chip.is-active').innerText(), '¥5,000');
  await page.locator('[data-action="onboard-start"]').click();
  await page.locator('.sidebar').waitFor({ state: 'visible' });
  assert.equal(await page.locator('.onboarding').count(), 0);
  const afterOnboard = await waitState(dataDir, s => s.onboarded === true && s.settings.monthlyBudget === 500000, '完成引导并保存预算');
  assert.equal(afterOnboard.transactions.length, 0);
  assert.match(await text(page, '.hero-card'), /本月支出/);
  assert.match(await text(page, '.budget-glance'), /¥5,000\.00/);
  assert.match(await text(page, '.recent-card'), /这个月还没有记账/);
  assert.match(await text(page, '.composition-card'), /这个月还没有支出/);
  assert.match(await text(page, '.sidebar-budget'), /¥5,000\.00/);
  assert.match(await text(page, '#save-indicator'), /已保存到本机/);
  step('引导页设置每月预算，进入空白账本，预算与空状态正确');

  // 添加第一笔支出：空金额校验、金额清洗、备注
  await page.locator('.btn-add').click();
  await page.locator('.entry-modal').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#entry-title').innerText(), '记一笔');
  await watchModalAnimation(page);
  // 在同一个弹窗内反复切换收支类型、分类、校验状态，不应重建弹窗或重新播放动画
  await page.locator('[data-action="entry-type"][data-type="income"]').click();
  assert.match(await text(page, '#entry-subtitle'), /记下这笔收入/);
  assert.equal(await page.locator('.category-option[aria-pressed="true"]').getAttribute('data-id'), 'salary');
  assert.equal(await page.locator('[data-action="entry-type"][data-type="income"]').getAttribute('aria-pressed'), 'true');
  await page.locator('[data-action="entry-type"][data-type="expense"]').click();
  assert.match(await text(page, '#entry-subtitle'), /记下这笔开销/);
  assert.equal(await page.locator('.category-option[aria-pressed="true"]').getAttribute('data-id'), 'food');
  await page.locator('[data-action="entry-category"][data-id="transport"]').click();
  assert.equal(await page.locator('.category-option[aria-pressed="true"]').getAttribute('data-id'), 'transport');
  await page.locator('[data-action="entry-category"][data-id="food"]').click();
  await page.locator('#entry-form button[type="submit"]').click();
  assert.match(await text(page, '#entry-error'), /请输入大于 0 的金额/);
  assert.equal(await page.locator('.amount-field').evaluate(el => el.classList.contains('has-error')), true);
  await page.locator('#entry-amount').fill('28.569');
  assert.equal(await page.locator('#entry-amount').inputValue(), '28.56');
  assert.equal(await text(page, '#entry-error'), '');
  assert.equal(await page.locator('#entry-date').inputValue(), TODAY);
  const tomorrowKey = M.dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  await page.locator('#entry-date').fill(tomorrowKey);
  await page.locator('#entry-form button[type="submit"]').click();
  assert.match(await text(page, '#entry-error'), /日期不能晚于今天/);
  await page.locator('#entry-date').fill(TODAY);
  assert.equal(await text(page, '#entry-error'), '');
  assert.equal(await page.locator('#entry-account').inputValue(), 'wechat');
  await page.locator('#entry-note').fill('午餐 · 和同事吃面');
  assert.equal(await text(page, '#note-count'), '10/60');
  await expectModalNotRecreated(page, '记一笔弹窗的切换与校验');
  await page.locator('#entry-note').press('Enter');
  await page.locator('.entry-modal').waitFor({ state: 'detached' });
  let saved = await waitState(dataDir, s => s.transactions.length === 1, '保存第一笔支出');
  assert.equal(saved.transactions[0].type, 'expense');
  assert.equal(saved.transactions[0].amountCents, 2856);
  assert.equal(saved.transactions[0].categoryId, 'food');
  assert.equal(saved.transactions[0].accountId, 'wechat');
  assert.equal(saved.transactions[0].note, '午餐 · 和同事吃面');
  assert.equal(saved.transactions[0].date, TODAY);
  assert.equal(saved.transactions[0].demo, false);
  await page.locator('.toast').waitFor({ state: 'visible' });
  assert.match(await text(page, '.toast'), /已记下这笔支出 ¥28\.56/);
  const hero1 = await text(page, '.hero-card');
  assert.match(hero1, /28\.56/);
  assert.match(hero1, /已记录 1 笔/);
  assert.match(hero1, /-¥28\.56/);
  assert.match(await text(page, '.budget-glance'), /¥4,971\.44/);
  assert.match(await text(page, '.recent-list .tx-row'), /餐饮.*午餐 · 和同事吃面.*-¥28\.56/);
  step('记一笔：切换收支/分类/校验均在原弹窗内完成，无重建无闪动；金额清洗、备注、保存正确');

  // Ctrl+N 新增一笔收入
  await page.keyboard.press('Control+n');
  await page.locator('.entry-modal').waitFor({ state: 'visible' });
  await page.locator('[data-action="entry-type"][data-type="income"]').click();
  assert.equal(await page.locator('.category-option[aria-pressed="true"]').getAttribute('data-id'), 'salary');
  assert.match(await text(page, '.entry-modal .modal-header'), /记下这笔收入/);
  await page.locator('#entry-amount').fill('8500.50');
  await page.locator('#entry-account').selectOption('bank');
  await page.locator('#entry-note').fill('本月工资到账');
  await page.locator('#entry-form button[type="submit"]').click();
  await page.locator('.entry-modal').waitFor({ state: 'detached' });
  saved = await waitState(dataDir, s => s.transactions.length === 2, '保存第一笔收入');
  const incomeTx = saved.transactions.find(t => t.type === 'income');
  assert.equal(incomeTx.amountCents, 850050);
  assert.equal(incomeTx.categoryId, 'salary');
  assert.equal(incomeTx.accountId, 'bank');
  assert.match(await text(page, '.hero-card'), /8,500\.50.*8,471\.94/);
  assert.match(await text(page, '.recent-list .tx-row:has-text("工资")'), /工资.*本月工资到账.*\+¥8,500\.50/);
  assert.ok((await page.locator('.recent-list .tx-row').count()) === 2);
  step('Ctrl+N 快捷键新增收入，结余与最近记录即时更新');

  // 编辑支出
  await page.locator('.recent-list .tx-row').filter({ hasText: '餐饮' }).click();
  await page.locator('.entry-modal').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#entry-title').innerText(), '编辑这笔记录');
  assert.equal(await page.locator('#entry-amount').inputValue(), '28.56');
  assert.equal(await page.locator('#entry-note').inputValue(), '午餐 · 和同事吃面');
  await page.locator('#entry-amount').fill('32.5');
  await page.locator('#entry-note').fill('午餐 · 牛肉面');
  await page.locator('#entry-form button[type="submit"]').click();
  await page.locator('.entry-modal').waitFor({ state: 'detached' });
  saved = await waitState(dataDir, s => s.transactions.find(t => t.type === 'expense')?.amountCents === 3250, '编辑支出保存');
  assert.equal(saved.transactions.find(t => t.type === 'expense').note, '午餐 · 牛肉面');
  assert.equal(saved.transactions.length, 2);
  assert.match(await text(page, '.recent-list .tx-row:has-text("餐饮")'), /午餐 · 牛肉面.*-¥32\.50/);
  assert.equal(await page.locator('.hero-amount').getAttribute('aria-label'), '本月支出 ¥32.50');
  assert.match(await text(page, '.hero-card'), /本月结余 ¥8,468\.00/);
  step('编辑已有记录：金额与备注更新，记录数量不变');

  // 明细页：汇总、搜索、清除、空结果、重置、类型与分类筛选
  await page.locator('[data-action="nav"][data-page="records"]').first().click();
  await page.locator('.records-toolbar').waitFor({ state: 'visible' });
  let main = await mainText(page);
  assert.match(main, /12月支出 ¥32\.50/);
  assert.match(main, /12月收入 ¥8,500\.50/);
  assert.match(main, /12月结余 ¥8,468\.00/);
  assert.equal(await page.locator('#records-results .tx-row').count(), 2);
  assert.match(await text(page, '#records-results .day-head'), /今天/);
  await page.locator('#record-search').fill('牛肉面');
  assert.equal(await page.locator('#records-results .tx-row').count(), 1);
  assert.match(await text(page, '#records-results'), /餐饮.*午餐 · 牛肉面.*-¥32\.50/);
  assert.equal(await text(page, '#filter-result'), '筛选到 1 笔');
  assert.equal(await page.locator('#search-clear').isVisible(), true);
  await page.locator('#search-clear').click();
  assert.equal(await page.locator('#records-results .tx-row').count(), 2);
  assert.equal(await page.locator('#record-search').inputValue(), '');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'record-search');
  await page.locator('#record-search').fill('不存在的关键词');
  assert.equal(await page.locator('#records-results .tx-row').count(), 0);
  assert.match(await text(page, '#records-results'), /没有找到符合条件的记录/);
  await page.locator('#records-results [data-action="clear-record-filters"]').click();
  assert.equal(await page.locator('#records-results .tx-row').count(), 2);
  await page.locator('[data-action="select-record-type"][data-type="income"]').click();
  assert.equal(await page.locator('#records-results .tx-row').count(), 1);
  assert.match(await text(page, '#records-results'), /工资.*本月工资到账.*\+¥8,500\.50/);
  const incomeOpts = await page.locator('#record-category-select option').allInnerTexts();
  assert.ok(incomeOpts.includes('工资') && !incomeOpts.includes('餐饮'));
  await page.locator('[data-action="select-record-type"][data-type="expense"]').click();
  assert.equal(await page.locator('#records-results .tx-row').count(), 1);
  assert.match(await text(page, '#records-results'), /餐饮.*-¥32\.50/);
  await page.locator('#record-category-select').selectOption('transport');
  assert.equal(await page.locator('#records-results .tx-row').count(), 0);
  assert.match(await text(page, '#records-results'), /没有找到符合条件的记录/);
  await page.locator('#records-results [data-action="clear-record-filters"]').click();
  assert.equal(await page.locator('#records-results .tx-row').count(), 2);
  step('明细页：月度汇总、备注搜索、空态、重置、收支与分类筛选');

  // 月份选择：前后翻月、弹出年历选月、未来月份禁用
  const curLabel = M.monthLabel(THIS_MONTH);
  assert.match(await text(page, '.month-current'), new RegExp(curLabel));
  await page.locator('[data-action="prev-month"]').click();
  assert.match(await text(page, '.month-current'), new RegExp(M.monthLabel(PREV_MONTH)));
  assert.match(await text(page, '#records-results'), /还没有记账/);
  assert.equal(await page.locator('[data-action="next-month"]').isDisabled(), false);
  await page.locator('[data-action="next-month"]').click();
  assert.equal(await page.locator('#records-results .tx-row').count(), 2);
  assert.equal(await page.locator('[data-action="next-month"]').isDisabled(), true);
  await page.locator('.month-current').click();
  await page.locator('.month-popover').waitFor({ state: 'visible' });
  await page.locator(`.pop-month[data-month="${PREV_MONTH}"]`).click();
  assert.match(await text(page, '.month-current'), new RegExp(M.monthLabel(PREV_MONTH)));
  assert.equal(await page.locator('.month-popover').count(), 0);
  await page.locator('[data-action="next-month"]').click();
  assert.equal(await page.locator('#records-results .tx-row').count(), 2);
  step('月份控件：前后翻月、年历选月，未来月份不可选');

  // 统计页
  await page.locator('[data-action="nav"][data-page="stats"]').first().click();
  await page.locator('.stats-grid').waitFor({ state: 'visible' });
  assert.equal(await page.locator('.module-chip').count(), 10);
  assert.equal(await page.locator('.module-chip[aria-pressed="true"]').count(), 10);
  let trends = await text(page, '.trend-meta');
  assert.match(trends, /¥32\.50/);
  assert.match(trends, /共 1 笔/);
  assert.match(await text(page, '.trend-note'), /本月已过/);
  assert.match(await text(page, '.insights-grid'), /餐饮.*¥32\.50/);
  await page.locator('[data-action="toggle-module"][data-id="food"]').click();
  assert.equal(await page.locator('.module-chip[aria-pressed="true"]').count(), 9);
  assert.match(await text(page, '.modules-count'), /已选 9 \/ 10 个模块/);
  assert.match(await text(page, '.trend-meta'), /¥0\.00/);
  assert.match(await text(page, '.chart-wrap'), /这段时间还没有支出记录/);
  assert.match(await text(page, '.legend-empty'), /这段区间还没有支出/);
  assert.match(await text(page, '.insights-grid'), /暂无数据/);
  await page.locator('[data-action="toggle-module"][data-id="food"]').click();
  assert.equal(await page.locator('.module-chip[aria-pressed="true"]').count(), 10);
  assert.equal(await page.locator('[data-action="stats-select-all"]').isDisabled(), true);
  assert.match(await text(page, '.trend-meta'), /¥32\.50/);
  // 全部取消
  for (const id of ['food', 'transport', 'shopping', 'housing', 'bills', 'entertainment', 'health', 'learning', 'social', 'other_expense']) {
    await page.locator(`[data-action="toggle-module"][data-id="${id}"]`).click();
  }
  assert.equal(await page.locator('.module-chip[aria-pressed="true"]').count(), 0);
  assert.match(await text(page, '.legend-empty'), /还没有选择统计模块/);
  assert.match(await text(page, '.chart-empty'), /还没有选择统计模块/);
  await page.locator('[data-action="stats-select-all"]').click();
  assert.equal(await page.locator('.module-chip[aria-pressed="true"]').count(), 10);
  // 时间区间
  await page.locator('[data-action="stats-range"][data-range="lastMonth"]').click();
  assert.match(await text(page, '.trend-meta'), /¥0\.00/);
  await page.locator('[data-action="stats-range"][data-range="year"]').click();
  assert.match(await text(page, '.trend-meta'), /¥32\.50/);
  assert.match(await text(page, '.period-pill'), new RegExp(`${now.getFullYear()}年`));
  await page.locator('[data-action="stats-range"][data-range="last3Months"]').click();
  assert.match(await text(page, '.trend-meta'), /¥32\.50/);
  assert.ok((await page.locator('.chart-wrap svg').count()) >= 1);
  await page.locator('[data-action="stats-range"][data-range="thisMonth"]').click();
  assert.match(await page.locator('.chart-wrap svg').textContent(), /12月/);
  step('统计页：模块任意勾选/全选实时改变合计与图表，四个时间区间正确');

  // 预算页：未设置分类预算、编辑总预算和分类预算
  await page.locator('[data-action="nav"][data-page="budget"]').first().click();
  await page.locator('.budget-hero').waitFor({ state: 'visible' });
  main = await mainText(page);
  assert.match(main, /¥5,000\.00/);
  assert.match(main, /¥32\.50/);
  assert.match(main, /¥4,967\.50/);
  assert.match(main, /还没有设置分类预算/);
  await page.locator('.budget-hero [data-action="open-budget-modal"]').click();
  await page.locator('.modal-budget').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#budget-total-input').inputValue(), '5000');
  assert.equal(await page.locator('.budget-cat-input').count(), 10);
  await page.locator('#budget-total-input').fill('6000');
  await page.locator('#budget-cat-food').fill('800');
  await page.locator('#budget-cat-transport').fill('300');
  assert.match(await text(page, '#budget-cat-sum'), /¥1,100\.00/);
  await page.locator('#budget-form button[type="submit"]').click();
  await page.locator('.modal-budget').waitFor({ state: 'detached' });
  saved = await waitState(dataDir, s => s.settings.monthlyBudget === 600000 && s.categories.find(c => c.id === 'food').budget === 80000, '保存总预算与分类预算');
  assert.equal(saved.categories.find(c => c.id === 'transport').budget, 30000);
  main = await mainText(page);
  assert.match(main, /¥6,000\.00/);
  assert.match(main, /¥5,967\.50/);
  assert.match(main, /已设置 2 个分类 · 分类预算合计 ¥1,100\.00/);
  assert.equal(await page.locator('.budget-row').count(), 2);
  let foodRow = await text(page, '.budget-row:has-text("餐饮")');
  assert.match(foodRow, /已用 ¥32\.50 \/ ¥800\.00/);
  assert.match(foodRow, /还剩 ¥767\.50/);
  assert.match(foodRow, /已用 4%/);
  assert.match(await text(page, '.unallocated-row'), /未设预算的分类.*购物.*居住/);
  assert.equal(await page.locator('.unallocated-chip').count(), 8);
  await page.locator('.unallocated-chip').filter({ hasText: '交通' }).count().then(n => assert.equal(n, 0));
  // 预算超支显示：把餐饮额度调低到 20 元
  await page.locator('.budget-row:has-text("餐饮") [data-action="open-budget-modal"]').click();
  await page.locator('.budget-cat-input').first().waitFor({ state: 'visible' });
  assert.equal(await page.locator('[data-budget-cat="food"]').inputValue(), '800');
  await page.locator('[data-budget-cat="food"]').fill('20');
  await page.locator('#budget-form button[type="submit"]').click();
  await page.locator('.modal-budget').waitFor({ state: 'detached' });
  await waitState(dataDir, s => s.categories.find(c => c.id === 'food').budget === 2000, '分类预算改为 20 元');
  foodRow = await text(page, '.budget-row:has-text("餐饮")');
  assert.match(foodRow, /超支 ¥12\.50/);
  assert.match(foodRow, /已用 163%/);
  assert.equal(await page.locator('.budget-row:has-text("餐饮") .budget-row-bar span').evaluate(el => el.classList.contains('is-over')), true);
  // 调回 800 元
  await page.locator('.budget-row:has-text("餐饮") [data-action="open-budget-modal"]').click();
  await page.locator('[data-budget-cat="food"]').fill('800');
  await page.locator('#budget-form button[type="submit"]').click();
  await page.locator('.modal-budget').waitFor({ state: 'detached' });
  await waitState(dataDir, s => s.categories.find(c => c.id === 'food').budget === 80000, '分类预算恢复 800 元');
  step('预算页：总预算、分类预算、剩余与日均，超支预警颜色/文案正确');

  // 设置：分类管理
  await page.locator('[data-action="nav"][data-page="settings"]').first().click();
  await page.locator('.settings-tabs').waitFor({ state: 'visible' });
  assert.equal(await page.locator('.settings-tabs button').count(), 3);
  assert.equal(await page.locator('.category-item').count(), 10);
  await page.locator('.settings-card-head [data-action="open-category-modal"]').click();
  await page.locator('#cat-modal-title').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#cat-modal-title').innerText(), '新建分类');
  await watchModalAnimation(page);
  await page.locator('#category-form button[type="submit"]').click();
  assert.match(await text(page, '#cat-error'), /请填写分类名称/);
  await page.locator('[data-action="category-modal-type"][data-type="income"]').click();
  assert.equal(await text(page, '#cat-preview-sub'), '收入分类');
  assert.equal(await page.locator('[data-action="category-modal-type"][data-type="income"]').getAttribute('aria-pressed'), 'true');
  await page.locator('[data-action="category-modal-type"][data-type="expense"]').click();
  assert.equal(await text(page, '#cat-preview-sub'), '支出分类');
  await page.locator('#cat-name').fill('咖啡茶饮');
  assert.equal(await text(page, '#cat-preview-name'), '咖啡茶饮');
  await page.locator('[data-action="category-icon"][data-icon="coffee"]').click();
  assert.equal(await page.locator('#cat-name').inputValue(), '咖啡茶饮');
  assert.equal(await page.locator('[data-action="category-icon"][data-icon="coffee"]').getAttribute('aria-pressed'), 'true');
  await page.locator('[data-action="category-color"][data-color="#8B70C7"]').click();
  assert.equal(await page.locator('#cat-name').inputValue(), '咖啡茶饮');
  assert.equal((await page.locator('#cat-preview-icon').evaluate(el => el.style.getPropertyValue('--cat-color'))).toLowerCase(), '#8b70c7');
  await expectModalNotRecreated(page, '分类弹窗的类型/图标/颜色切换与校验');
  await page.locator('#category-form button[type="submit"]').click();
  await page.locator('#cat-name').waitFor({ state: 'detached' });
  saved = await waitState(dataDir, s => s.categories.some(c => c.name === '咖啡茶饮'), '创建自定义分类');
  const customCat = saved.categories.find(c => c.name === '咖啡茶饮');
  assert.equal(customCat.type, 'expense');
  assert.equal(customCat.icon, 'coffee');
  assert.equal(customCat.color, '#8B70C7');
  assert.match(await text(page, '.toast'), /已创建分类「咖啡茶饮」/);
  assert.equal(await page.locator('.category-item').count(), 11);
  assert.match(await text(page, '.category-item:has-text("咖啡茶饮")'), /咖啡茶饮.*支出分类 · 未设预算 · 0 笔记录/);
  step('分类管理：类型、图标、颜色切换均原地更新无闪动，新建自定义分类并保存');

  // 用新建分类记一笔支出
  await addExpense(page, { amount: '18', category: customCat.id, note: '手冲耶加雪菲' });
  saved = await waitState(dataDir, s => s.transactions.length === 3, '用自定义分类记账');
  const customTx = saved.transactions.find(t => t.categoryId === customCat.id);
  assert.ok(customTx && customTx.amountCents === 1800 && customTx.note === '手冲耶加雪菲');
  step('新建分类立即出现在记账分类面板中，并可用于记录支出');

  // 编辑自定义分类名称
  await page.locator('[data-action="nav"][data-page="settings"]').first().click();
  await page.locator(`.category-item:has-text("咖啡茶饮") [data-action="open-category-modal"]`).click();
  await page.locator('#cat-modal-title').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#cat-modal-title').innerText(), '编辑分类');
  await page.locator('#cat-name').fill('饮品咖啡');
  await page.locator('#category-form button[type="submit"]').click();
  await page.locator('#cat-name').waitFor({ state: 'detached' });
  saved = await waitState(dataDir, s => s.categories.some(c => c.name === '饮品咖啡'), '重命名自定义分类');
  assert.equal(saved.categories.find(c => c.id === customCat.id).name, '饮品咖啡');
  assert.match(await text(page, '.category-item:has-text("饮品咖啡")'), /饮品咖啡.*1 笔记录/);
  // 使用中的分类不可删除
  await page.locator(`.category-item:has-text("饮品咖啡") [data-action="delete-category"]`).click();
  await page.locator('.toast.info').waitFor({ state: 'visible' });
  assert.match(await text(page, '.toast.info'), /还有 1 笔记录，请先在明细中调整分类后再删除/);
  assert.equal(await page.locator('.category-item:has-text("饮品咖啡")').count(), 1);
  // 新建一个未使用的分类并删除（先取消再确认）
  await page.locator('.settings-card-head [data-action="open-category-modal"]').click();
  await page.locator('#cat-name').waitFor({ state: 'visible' });
  await page.locator('#cat-name').fill('临时分类');
  await page.locator('#category-form button[type="submit"]').click();
  await page.locator('#cat-name').waitFor({ state: 'detached' });
  await waitState(dataDir, s => s.categories.some(c => c.name === '临时分类'), '创建临时分类');
  await page.locator(`.category-item:has-text("临时分类") [data-action="delete-category"]`).click();
  await confirmDialog(page, false);
  assert.equal(await page.locator('.category-item:has-text("临时分类")').count(), 1);
  await page.locator(`.category-item:has-text("临时分类") [data-action="delete-category"]`).click();
  await confirmDialog(page, true);
  await waitState(dataDir, s => !s.categories.some(c => c.name === '临时分类'), '确认后删除未使用的分类');
  assert.equal(await page.locator('.category-item:has-text("临时分类")').count(), 0);
  // 收入分类视图可切换
  await page.locator('[data-action="category-type-view"][data-type="income"]').click();
  assert.equal(await page.locator('.category-item').count(), 6);
  assert.match(await text(page, '.category-item:has-text("工资")'), /收入分类 · 1 笔记录/);
  await page.locator('[data-action="category-type-view"][data-type="expense"]').click();
  step('分类可重命名；使用中的分类禁止删除，未使用的自定义分类可确认删除');

  // 设置：账户管理
  await page.locator('[data-action="settings-tab"][data-tab="accounts"]').click();
  await page.locator('.account-grid').waitFor({ state: 'visible' });
  assert.equal(await page.locator('.account-item').count(), 5);
  assert.match(await text(page, '.account-item:has-text("微信支付")'), /2 笔记录/);
  await page.locator('.settings-card-head [data-action="open-account-modal"]').click();
  await page.locator('#account-name').waitFor({ state: 'visible' });
  await watchModalAnimation(page);
  await page.locator('#account-form button[type="submit"]').click();
  assert.match(await text(page, '#account-error'), /请填写账户名称/);
  await page.locator('#account-name').fill('招商银行信用卡');
  assert.equal(await text(page, '#account-preview-name'), '招商银行信用卡');
  assert.equal(await text(page, '#account-preview-avatar'), '招');
  await page.locator('[data-action="account-color"][data-color="#4A86CE"]').click();
  assert.equal(await page.locator('#account-name').inputValue(), '招商银行信用卡');
  assert.equal((await page.locator('#account-preview-avatar').evaluate(el => el.style.getPropertyValue('--account-color'))).toLowerCase(), '#4a86ce');
  await expectModalNotRecreated(page, '账户弹窗的颜色切换与校验');
  await page.locator('#account-form button[type="submit"]').click();
  await page.locator('#account-name').waitFor({ state: 'detached' });
  saved = await waitState(dataDir, s => s.accounts.some(a => a.name === '招商银行信用卡'), '创建自定义账户');
  const customAcc = saved.accounts.find(a => a.name === '招商银行信用卡');
  assert.equal(customAcc.color, '#4A86CE');
  assert.match(await text(page, '.account-item:has-text("招商银行信用卡")'), /0 笔记录/);
  // 将自定义支出改到新账户
  await page.locator('[data-action="nav"][data-page="records"]').first().click();
  await page.locator('.records-card .tx-row').filter({ hasText: '饮品咖啡' }).click();
  await page.locator('.entry-modal').waitFor({ state: 'visible' });
  await page.locator('#entry-account').selectOption(customAcc.id);
  await page.locator('#entry-form button[type="submit"]').click();
  await page.locator('.entry-modal').waitFor({ state: 'detached' });
  saved = await waitState(dataDir, s => s.transactions.find(t => t.categoryId === customCat.id)?.accountId === customAcc.id, '修改记录账户');
  assert.match(await text(page, '.records-card .tx-row:has-text("饮品咖啡")'), /招商银行信用卡 ·/);
  await page.locator('[data-action="nav"][data-page="settings"]').first().click();
  await page.locator('[data-action="settings-tab"][data-tab="accounts"]').click();
  assert.match(await text(page, '.account-item:has-text("招商银行信用卡")'), /1 笔记录/);
  await page.locator('.account-item:has-text("招商银行信用卡") [data-action="delete-account"]').click();
  await page.locator('.toast.info').waitFor({ state: 'visible' });
  assert.match(await text(page, '.toast.info'), /还有 1 笔记录，请先在明细中调整账户后再删除/);
  assert.equal(await page.locator('.account-item').count(), 6);
  step('账户管理：新建自定义支付账户，记录可切换账户，使用中的账户禁止删除');

  // 数据导出与备份恢复
  await page.locator('[data-action="settings-tab"][data-tab="data"]').click();
  await page.locator('.data-grid').waitFor({ state: 'visible' });
  await page.waitForFunction(() => document.querySelector('#data-path')?.textContent?.includes('ledger-data.json'));
  assert.ok((await text(page, '#data-path')).includes(dataDir));
  await page.locator('[data-action="export-json"]').click();
  await page.waitForFunction(() => document.querySelector('#toast-root')?.textContent?.includes('备份已导出'));
  assert.equal(fs.existsSync(BACKUP_FILE), true);
  const backup = JSON.parse(fs.readFileSync(BACKUP_FILE, 'utf8'));
  assert.equal(backup.app, 'jianji');
  assert.equal(backup.transactions.length, 3);
  assert.equal(backup.transactions.find(t => t.categoryId === customCat.id).accountId, customAcc.id);
  assert.equal(backup.transactions.find(t => t.categoryId === customCat.id).note, '手冲耶加雪菲');
  assert.equal(backup.categories.some(c => c.name === '饮品咖啡'), true);
  assert.equal(backup.accounts.some(a => a.id === customAcc.id), true);
  await page.locator('[data-action="export-csv"]').click();
  await page.waitForFunction(() => document.querySelector('#toast-root')?.textContent?.includes('明细已导出'));
  assert.equal(fs.existsSync(CSV_FILE), true);
  const csvBuf = fs.readFileSync(CSV_FILE);
  assert.deepEqual([...csvBuf.subarray(0, 3)], [0xEF, 0xBB, 0xBF]);
  const csv = csvBuf.toString('utf8');
  assert.match(csv, /日期,类型,分类,金额（元）,账户,备注,是否示例/);
  assert.ok(csv.includes('支出,饮品咖啡,18.00,招商银行信用卡,手冲耶加雪菲,否'));
  assert.ok(csv.includes('收入,工资,8500.50,银行卡,本月工资到账,否'));
  step('数据管理：JSON 完整备份与 CSV 明细导出到磁盘，内容与界面一致');

  // 增加一条记录后，从刚才的备份恢复
  await addExpense(page, { amount: '1', category: 'food', note: '这条记录将被备份恢复覆盖' });
  saved = await waitState(dataDir, s => s.transactions.length === 4, '新增待覆盖记录');
  await page.locator('[data-action="nav"][data-page="settings"]').first().click();
  await page.locator('[data-action="settings-tab"][data-tab="data"]').click();
  await page.locator('[data-action="import-json"]').click();
  await page.locator('.confirm-modal').waitFor({ state: 'visible' });
  const importConfirm = await text(page, '.confirm-modal');
  assert.match(importConfirm, /导入并覆盖当前账本/);
  assert.match(importConfirm, /3 笔流水/);
  assert.match(importConfirm, /17 个分类/);
  await confirmDialog(page, true);
  saved = await waitState(dataDir, s => s.transactions.length === 3 && !s.transactions.some(t => t.note.includes('将被备份恢复覆盖')), '导入备份恢复账本');
  assert.equal(saved.settings.monthlyBudget, 600000);
  assert.ok(saved.categories.some(c => c.name === '饮品咖啡'));
  assert.ok(saved.accounts.some(a => a.id === customAcc.id));
  assert.equal(saved.categories.find(c => c.id === 'food').budget, 80000);
  assert.match(await text(page, '.toast'), /已从备份恢复 3 笔流水/);
  step('导入备份：二次确认后完整覆盖流水、分类、账户与预算，回到备份时状态');

  // 关闭后重新打开，验证持久化
  await app.close();
  appInstance = await launch(dataDir);
  app = appInstance.app; page = appInstance.page;
  await page.locator('.sidebar').waitFor({ state: 'visible' });
  assert.equal(await page.locator('.onboarding').count(), 0);
  assert.equal(await page.locator('.hero-amount').getAttribute('aria-label'), '本月支出 ¥50.50');
  const persistedHero = await text(page, '.hero-card');
  assert.match(persistedHero, /本月收入 ¥8,500\.50/);
  assert.match(persistedHero, /本月结余 ¥8,450\.00/);
  assert.match(await text(page, '.sidebar-budget'), /¥5,949\.50/);
  assert.match(await text(page, '.recent-list'), /饮品咖啡.*手冲耶加雪菲.*-¥18\.00/);
  await page.locator('[data-action="nav"][data-page="settings"]').first().click();
  assert.equal(await page.locator(`.category-item:has-text("饮品咖啡")`).count(), 1);
  await page.locator('[data-action="settings-tab"][data-tab="accounts"]').click();
  assert.match(await text(page, '.account-item:has-text("招商银行信用卡")'), /1 笔记录/);
  step('关闭并重新打开应用，流水、预算、自定义分类和账户全部保留');

  // 清空所有流水：先取消，再确认
  await page.locator('[data-action="settings-tab"][data-tab="data"]').click();
  await page.locator('[data-action="clear-all"]').click();
  let clearConfirm = await text(page, '.confirm-modal');
  assert.match(clearConfirm, /清空所有流水/);
  assert.match(clearConfirm, /3 笔收支记录/);
  await confirmDialog(page, false);
  assert.equal(readState(dataDir).transactions.length, 3);
  await page.locator('[data-action="clear-all"]').click();
  await confirmDialog(page, true);
  saved = await waitState(dataDir, s => s.transactions.length === 0, '清空所有流水');
  assert.equal(saved.settings.monthlyBudget, 600000);
  assert.equal(saved.categories.length, 17);
  assert.equal(saved.accounts.length, 6);
  assert.equal(saved.categories.find(c => c.id === 'food').budget, 80000);
  assert.match(await text(page, '.toast'), /已清空所有流水/);
  // 清空后原本被占用的分类可以删除
  await page.locator('[data-action="settings-tab"][data-tab="categories"]').click();
  await page.locator(`.category-item:has-text("饮品咖啡") [data-action="delete-category"]`).click();
  await confirmDialog(page, true);
  await waitState(dataDir, s => !s.categories.some(c => c.name === '饮品咖啡'), '清空流水后删除原有用分类');
  assert.match(await text(page, '.settings-card'), /分类管理/);
  step('清空全部流水：取消不生效，确认后只清流水并保留预算/分类/账户，随后分类可删除');

  assert.deepEqual(pageErrors, [], `渲染进程不应出现错误：${pageErrors.join('; ')}`);
  step('整个使用流程未出现页面错误或控制台错误');
} catch (error) {
  try {
    await page.screenshot({ path: path.join(base, 'smoke-failure.png') });
    console.log('\n当前主区域文本（截断）：\n', (await page.locator('body').innerText()).slice(0, 1600));
  } catch { /* ignore */ }
  console.error('\n!!! 测试失败：', error);
  await app.close().catch(() => {});
  process.exitCode = 1;
  process.exit();
}
await app.close();

// ====================================================================
// 第二段：示例账本 → 统计模块 → 区间 → 清空示例
// ====================================================================
console.log('\n【二】示例账本 → 按模块统计 → 时间区间 → 一键清空示例');
if (!process.exitCode) {
  pageErrors.length = 0;
  appInstance = await launch(demoDir);
  app = appInstance.app; page = appInstance.page;
  try {
    await page.locator('[data-action="onboard-demo"]').click();
    await page.locator('.sidebar').waitFor({ state: 'visible' });
    let demo = await waitState(demoDir, s => s.isDemo === true && s.transactions.length > 50, '载入示例账本');
    assert.ok(demo.transactions.every(t => t.demo === true));
    assert.equal(demo.settings.monthlyBudget, M.DEFAULT_SAMPLE_BUDGET);
    assert.match(await text(page, '.demo-banner'), /正在查看示例账本/);
    const curSummary = M.monthSummary(demo, THIS_MONTH);
    const hero = await text(page, '.hero-card');
    assert.ok((await page.locator('.hero-amount').getAttribute('aria-label')).includes(M.formatMoney(curSummary.expense)));
    assert.ok(hero.includes(M.formatMoney(curSummary.income)));
    assert.ok((await page.locator('.recent-list .tx-row').count()) === 5);
    assert.ok((await page.locator('.budget-glance .ring-value').count()) === 1);
    const demoBalance = M.balanceStatus(demo);
    assert.equal(demoBalance.calibrated, true);
    assert.equal(demoBalance.anchor.demo, true);
    assert.ok(demoBalance.current < demoBalance.base && demoBalance.expenseSince > 0);
    assert.ok((await text(page, '.hero-metric-balance')).includes(M.formatSignedYuan(demoBalance.current)));
    await page.locator('[data-action="nav"][data-page="balance"]').first().click();
    await page.locator('.balance-equation').waitFor({ state: 'visible' });
    const demoBalancePage = await text(page, '.balance-hero');
    assert.ok(demoBalancePage.includes(M.formatSignedYuan(demoBalance.base)));
    assert.ok(demoBalancePage.includes(M.formatSignedYuan(demoBalance.current)));
    assert.equal(await page.locator('.balance-tx-card .tx-row').count(), Math.min(8, demoBalance.affecting.length));
    assert.match(await text(page, '.balance-tip'), /不会影响当前余额/);
    step('载入示例账本：预算、收支、环形图与最近记录正确，示例当前余额按校准公式自动计算');

    await page.locator('[data-action="nav"][data-page="stats"]').first().click();
    await page.locator('.stats-grid').waitFor({ state: 'visible' });
    const thisRange = M.getStatsRange('thisMonth', now);
    const allBreak = M.categoryBreakdown(demo, thisRange, null);
    assert.match(await text(page, '.trend-meta'), new RegExp(M.formatYuan(allBreak.total).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.equal(await page.locator('.legend-list .legend-row').count(), allBreak.rows.length);
    const sel = allBreak.rows.slice(0, 3).map(r => r.categoryId);
    for (const id of sel) await page.locator(`[data-action="toggle-module"][data-id="${id}"]`).click();
    const remainingIds = M.expenseCategories(demo).map(c => c.id).filter(id => !sel.includes(id));
    const expected = M.categoryBreakdown(demo, thisRange, remainingIds);
    assert.ok(expected.total > 0 && expected.total < allBreak.total);
    const remainingCount = 10 - sel.length;
    assert.equal(await page.locator('.module-chip[aria-pressed="true"]').count(), remainingCount);
    assert.match(await text(page, '.trend-meta'), new RegExp(M.formatYuan(expected.total).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.equal(await page.locator('.legend-list .legend-row').count(), expected.rows.length);
    for (const id of sel) {
      const cat = M.categoryById(demo, id);
      assert.equal(await page.locator(`.legend-list .legend-name:has-text("${cat.name}")`).count(), 0);
    }
    assert.match(await text(page, '.insights-grid'), new RegExp(expected.rows[0].category.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    await page.locator('.stats-composition').screenshot({ path: path.join(base, 'demo-stats-selected.png') });
    step('示例账本中排除前三个支出模块后，环形图、趋势合计与洞察同步只统计其余模块');

    await page.locator('[data-action="stats-select-all"]').click();
    for (const [key, file] of [['lastMonth', 'demo-stats-last-month'], ['last3Months', 'demo-stats-3months'], ['year', 'demo-stats-year']]) {
      await page.locator(`[data-action="stats-range"][data-range="${key}"]`).click();
      const r = M.getStatsRange(key, now);
      const b = M.categoryBreakdown(demo, r, null);
      const meta = await text(page, '.trend-meta');
      assert.ok(meta.includes(M.formatYuan(b.total)), `${key} 合计不符：${meta} 应包含 ${M.formatYuan(b.total)}`);
      assert.ok(meta.includes(`共 ${b.count} 笔`), `${key} 笔数不符`);
      assert.equal(await page.locator('.legend-list .legend-row').count(), b.rows.length);
      const buckets = M.trendSeries(demo, r, null);
      assert.equal(buckets.reduce((s, x) => s + x.amount, 0), b.total);
      await page.screenshot({ path: path.join(base, `${file}.png`) });
    }
    await page.locator('.stats-grid').scrollIntoViewIfNeeded();
    await page.locator('#main').evaluate(el => el.scrollTop = el.scrollHeight);
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(base, 'demo-stats-lower.png') });
    step('四个统计区间切换正常：上月、近三月、本年合计/笔数/图例与数据模型一致');

    await page.locator('[data-action="nav"][data-page="budget"]').first().click();
    await page.locator('.category-budget-card').waitFor({ state: 'visible' });
    assert.equal(await page.locator('.budget-row').count(), 10);
    assert.match(await text(page, '.budget-hero'), /每月总预算/);
    await page.locator('[data-action="nav"][data-page="dashboard"]').first().click();
    await page.locator('.demo-banner [data-action="clear-demo"]').click();
    await page.locator('.confirm-modal').waitFor({ state: 'visible' });
    assert.match(await text(page, '.confirm-modal'), /只会移除|将移除/);
    await confirmDialog(page, true);
    demo = await waitState(demoDir, s => s.transactions.length === 0 && s.isDemo === false, '清空示例数据');
    assert.equal(demo.categories.length, 16);
    assert.equal(demo.settings.monthlyBudget, M.DEFAULT_SAMPLE_BUDGET);
    assert.equal(demo.balance, null);
    assert.ok(demo.categories.find(c => c.id === 'food').budget > 0);
    assert.equal(await page.locator('.demo-banner').count(), 0);
    assert.match(await text(page, '.recent-card'), /这个月还没有记账/);
    assert.match(await text(page, '.hero-card'), /0\.00/);
    assert.match(await text(page, '.hero-metric-balance'), /当前余额.*点击校准/);
    step('清空示例：演示流水与示例余额起点移除，预算与分类设置保留，回到干净的空白账本');

    assert.deepEqual(pageErrors, [], `渲染进程不应出现错误：${pageErrors.join('; ')}`);
    step('示例账本流程同样未出现页面错误或控制台错误');
  } catch (error) {
    try { await page.screenshot({ path: path.join(base, 'smoke-demo-failure.png') }); } catch { /* ignore */ }
    console.error('\n!!! 示例账本测试失败：', error);
    await app.close().catch(() => {});
    process.exitCode = 1;
    process.exit();
  }
  await app.close();
}

// ====================================================================
// 第三段：余额校准 → 后续收支自动增减 → 旧账不影响余额 → 重新校准 → 持久化
// ====================================================================
console.log('\n【三】余额校准 → 新收支自动增减 → 补记旧账不影响 → 重新校准 → 持久化');
if (!process.exitCode) {
  pageErrors.length = 0;
  appInstance = await launch(balanceDir);
  app = appInstance.app; page = appInstance.page;
  try {
    await page.locator('[data-action="onboard-start"]').click();
    await page.locator('.sidebar').waitFor({ state: 'visible' });
    let s = await waitState(balanceDir, st => st.onboarded === true, '空白账本');
    assert.equal(s.balance, null);
    assert.equal(s.schemaVersion, 2);
    assert.match(await text(page, '.hero-metric-balance'), /当前余额.*点击校准/);
    step('升级后旧格式/空白账本兼容：当前余额显示「点击校准」，不会自动改动历史数据');

    // 校准前已有的两笔历史记录：一笔今天、一笔更早日期
    await addExpense(page, { amount: '30', category: 'food', note: '校准前的午餐' });
    const priorDay = M.dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 10));
    await addExpense(page, { amount: '88', category: 'shopping', note: '校准前的旧账', date: priorDay });
    s = await waitState(balanceDir, st => st.transactions.length === 2, '校准前记录');
    assert.equal(s.balance, null);
    const priorIds = s.transactions.map(t => t.id);
    await page.locator('[data-action="nav"][data-page="balance"]').first().click();
    await page.locator('.balance-hero.is-empty').waitFor({ state: 'visible' });
    assert.match(await text(page, '.balance-hero'), /旧账再多，也能从现在重新对清/);
    assert.equal(await page.locator('.balance-guide').count(), 3);
    assert.match(await text(page, '.balance-guide-grid'), /输入实际余额.*新收支自动增减.*历史账目原样保留/);
    step('余额页未校准时展示清晰的空状态和三步说明，旧记录保持不变');

    // 余额弹窗：校验、输入清洗、实时预览、确认校准
    await page.locator('.balance-hero [data-action="open-balance-modal"]').click();
    await page.locator('.modal-balance').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#balance-modal-title').innerText(), '校准当前余额');
    assert.match(await text(page, '.balance-modal-note'), /不会删改任何历史流水.*支出统计、预算和月度结余/);
    await page.locator('#balance-form button[type="submit"]').click();
    assert.match(await text(page, '#balance-error'), /请输入有效的余额金额/);
    assert.equal(await page.locator('#balance-amount-input').evaluate(el => el.classList.contains('has-error')), true);
    await page.locator('#balance-amount-input').fill('abc');
    assert.equal(await page.locator('#balance-amount-input').inputValue(), '');
    assert.equal(await page.locator('#balance-amount-input').evaluate(el => el.classList.contains('has-error')), false);
    assert.match(await text(page, '#balance-preview-amount'), /—/);
    await page.locator('#balance-amount-input').fill('-');
    assert.equal(await page.locator('#balance-amount-input').inputValue(), '-');
    assert.equal(await text(page, '#balance-preview-amount'), '—');
    await page.locator('#balance-form button[type="submit"]').click();
    assert.match(await text(page, '#balance-error'), /请输入有效的余额金额/);
    await page.locator('#balance-amount-input').fill('12,800.50');
    assert.equal(await page.locator('#balance-amount-input').inputValue(), '12800.50');
    assert.equal(await text(page, '#balance-preview-amount'), '¥12,800.50');
    assert.equal(await text(page, '#balance-error'), '');
    await page.locator('#balance-form button[type="submit"]').click();
    await page.locator('.modal-balance').waitFor({ state: 'detached' });
    s = await waitState(balanceDir, st => st.balance?.amountCents === 1280050, '校准余额保存');
    assert.equal(s.balance.date, TODAY);
    assert.equal(s.balance.demo, undefined);
    assert.ok(!Number.isNaN(Date.parse(s.balance.createdAt)));
    assert.equal(s.transactions.length, 2);
    assert.deepEqual(s.transactions.map(t => t.id).sort(), [...priorIds].sort());
    assert.match(await text(page, '.toast'), /当前余额已校准为 ¥12,800\.50/);
    let bal = M.balanceStatus(s);
    assert.equal(bal.current, 1280050);
    assert.equal(bal.count, 0);
    assert.equal(await text(page, '.balance-total'), '¥12,800.50');
    assert.match(await text(page, '.balance-updated'), /上次校准：.*起点余额 ¥12,800\.50/);
    assert.match(await text(page, '.balance-term.balance-result'), /当前余额 ¥12,800\.50.*随新收支自动更新/);
    assert.match(await text(page, '.main'), /校准后还没有新的收支/);
    assert.equal(await page.locator('.balance-tx-card').count(), 0);
    step('输入实际余额 12,800.50 完成校准：旧记录不重复计入，当前余额立即对齐');

    // 概览中的当前余额入口
    await page.locator('[data-action="nav"][data-page="dashboard"]').first().click();
    assert.equal(await text(page, '.hero-metric-balance strong'), '¥12,800.50');
    await page.locator('.hero-metric-balance').click();
    await page.locator('.modal-balance').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#balance-amount-input').inputValue(), '12800.5');
    await page.keyboard.press('Escape');
    await page.locator('.modal-balance').waitFor({ state: 'detached' });
    assert.equal((await waitState(balanceDir, st => st.balance?.amountCents === 1280050)).transactions.length, 2);
    step('概览卡片直接显示当前余额，点击可打开校准窗口，取消不会改变任何数据');

    // 校准后的支出自动扣减
    await addExpense(page, { amount: '28.50', category: 'food', note: '校准后的午餐' });
    s = await waitState(balanceDir, st => st.transactions.length === 3, '校准后支出');
    bal = M.balanceStatus(s);
    assert.equal(bal.expenseSince, 2850);
    assert.equal(bal.incomeSince, 0);
    assert.equal(bal.current, 1277200);
    assert.equal(bal.count, 1);
    assert.equal(await text(page, '.hero-metric-balance strong'), '¥12,772.00');
    // 校准后的收入自动增加
    await page.keyboard.press('Control+n');
    await page.locator('.entry-modal').waitFor({ state: 'visible' });
    await page.locator('[data-action="entry-type"][data-type="income"]').click();
    await page.locator('#entry-amount').fill('1000');
    await page.locator('#entry-note').fill('报销到账');
    await page.locator('#entry-form button[type="submit"]').click();
    await page.locator('.entry-modal').waitFor({ state: 'detached' });
    s = await waitState(balanceDir, st => st.transactions.length === 4, '校准后收入');
    bal = M.balanceStatus(s);
    assert.equal(bal.incomeSince, 100000);
    assert.equal(bal.expenseSince, 2850);
    assert.equal(bal.current, 1377200);
    assert.equal(bal.count, 2);
    assert.equal(await text(page, '.hero-metric-balance strong'), '¥13,772.00');
    step('校准后新记支出自动扣减、收入自动增加，概览当前余额实时更新');

    // 补记更早日期的旧账不影响已校准余额
    const yesterday = M.dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    await addExpense(page, { amount: '99', category: 'shopping', note: '补记昨天的旧账', date: yesterday });
    s = await waitState(balanceDir, st => st.transactions.length === 5, '补记旧账');
    const oldTx = s.transactions.find(t => t.note === '补记昨天的旧账');
    assert.equal(oldTx.date, yesterday);
    bal = M.balanceStatus(s);
    assert.equal(bal.current, 1377200);
    assert.equal(bal.count, 2);
    assert.equal(bal.affecting.some(t => t.id === oldTx.id), false);
    assert.equal(await text(page, '.hero-metric-balance strong'), '¥13,772.00');
    await page.locator('[data-action="nav"][data-page="balance"]').first().click();
    await page.locator('.balance-equation').waitFor({ state: 'visible' });
    assert.equal(await text(page, '.balance-total'), '¥13,772.00');
    assert.equal(await page.locator('.balance-tx-card .tx-row').count(), 2);
    const balanceMain = await text(page, '.main');
    assert.ok(balanceMain.includes('校准后的午餐') && balanceMain.includes('报销到账'));
    assert.ok(!balanceMain.includes('补记昨天的旧账'), '补记旧账不应出现在影响余额的列表里');
    assert.match((await page.locator('.balance-term').nth(1).innerText()).replace(/\s+/g, ' '), /校准后收入 \+¥1,000\.00 1 笔/);
    assert.match(await text(page, '.balance-equation'), /校准起点 ¥12,800\.50.*\+¥1,000\.00.*−¥28\.50.*当前余额 ¥13,772\.00/);
    step('补记更早日期的旧账只进入历史明细，不重复扣减当前余额；公式与变动列表清晰');

    // 编辑一笔影响余额的支出 → 自动重算
    await page.locator('.balance-tx-card .tx-row').filter({ hasText: '校准后的午餐' }).click();
    await page.locator('.entry-modal').waitFor({ state: 'visible' });
    await page.locator('#entry-amount').fill('50.50');
    await page.locator('#entry-form button[type="submit"]').click();
    await page.locator('.entry-modal').waitFor({ state: 'detached' });
    s = await waitState(balanceDir, st => st.transactions.find(t => t.note === '校准后的午餐')?.amountCents === 5050, '修改影响余额的支出');
    bal = M.balanceStatus(s);
    assert.equal(bal.expenseSince, 5050);
    assert.equal(bal.current, 1375000);
    assert.equal(await text(page, '.balance-total'), '¥13,750.00');
    assert.match(await text(page, '.balance-tx-card .tx-row:has-text("校准后的午餐")'), /-¥50\.50/);
    step('修改校准后的支出金额，当前余额按新的支出自动重算');

    // 删除一笔影响余额的收入 → 自动重算
    await page.locator('.balance-tx-card .tx-row').filter({ hasText: '报销到账' }).click();
    await page.locator('.entry-modal').waitFor({ state: 'visible' });
    await page.locator('[data-action="delete-entry"]').click();
    await confirmDialog(page, true);
    await page.locator('.entry-modal').waitFor({ state: 'detached' });
    s = await waitState(balanceDir, st => st.transactions.length === 4 && !st.transactions.some(t => t.note === '报销到账'), '删除影响余额的收入');
    bal = M.balanceStatus(s);
    assert.equal(bal.incomeSince, 0);
    assert.equal(bal.expenseSince, 5050);
    assert.equal(bal.current, 1275000);
    assert.equal(bal.count, 1);
    assert.equal(await text(page, '.balance-total'), '¥12,750.00');
    assert.equal(await page.locator('.balance-tx-card .tx-row').count(), 1);
    step('删除校准后的收入后当前余额同步回退，其他旧记录保持不变');

    // 重新校准：验证旧值回填、覆盖起点、之后继续自动增减
    const firstAnchorTime = s.balance.createdAt;
    await page.locator('.balance-hero [data-action="open-balance-modal"]').click();
    await page.locator('.modal-balance').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#balance-amount-input').inputValue(), '12800.5');
    assert.match(await text(page, '#balance-form .btn-primary'), /确认重新校准/);
    await page.locator('#balance-amount-input').fill('10000');
    assert.equal(await text(page, '#balance-preview-amount'), '¥10,000.00');
    await page.locator('#balance-form button[type="submit"]').click();
    await page.locator('.modal-balance').waitFor({ state: 'detached' });
    s = await waitState(balanceDir, st => st.balance?.amountCents === 1000000 && st.balance.createdAt !== firstAnchorTime, '重新校准余额');
    assert.equal(s.transactions.length, 4);
    bal = M.balanceStatus(s);
    assert.equal(bal.current, 1000000);
    assert.equal(bal.count, 0);
    assert.equal(await text(page, '.balance-total'), '¥10,000.00');
    assert.match(await text(page, '.main'), /校准后还没有新的收支/);
    await addExpense(page, { amount: '20', category: 'food', note: '重新校准后的咖啡' });
    s = await waitState(balanceDir, st => st.transactions.length === 5 && st.balance.amountCents === 1000000, '重校后记账');
    bal = M.balanceStatus(s);
    assert.equal(bal.current, 998000);
    assert.equal(bal.count, 1);
    assert.equal(await text(page, '.balance-total'), '¥9,980.00');
    step('重新校准回填旧值并可覆盖起点：余额变为 10,000.00，之后新支出继续自动扣减');

    // 重启应用，余额校准及后续流水持久化
    await app.close();
    appInstance = await launch(balanceDir);
    app = appInstance.app; page = appInstance.page;
    await page.locator('.sidebar').waitFor({ state: 'visible' });
    assert.equal(await text(page, '.hero-metric-balance strong'), '¥9,980.00');
    await page.locator('[data-action="nav"][data-page="balance"]').first().click();
    await page.locator('.balance-equation').waitFor({ state: 'visible' });
    assert.equal(await text(page, '.balance-total'), '¥9,980.00');
    assert.match(await text(page, '.balance-equation'), /校准起点 ¥10,000\.00.*−¥20\.00.*当前余额 ¥9,980\.00/);
    assert.equal(await page.locator('.balance-tx-card .tx-row').count(), 1);
    step('关闭并重新打开应用，余额校准起点、当前余额和校准后的流水全部保留');

    assert.deepEqual(pageErrors, [], `渲染进程不应出现错误：${pageErrors.join('; ')}`);
    step('余额校准流程未出现页面错误或控制台错误');
  } catch (error) {
    try { await page.screenshot({ path: path.join(base, 'smoke-balance-failure.png') }); console.log('\n余额页文本：\n', (await page.locator('body').innerText()).slice(0, 2000)); } catch { /* ignore */ }
    console.error('\n!!! 余额校准测试失败：', error);
    await app.close().catch(() => {});
    process.exitCode = 1;
    process.exit();
  }
  await app.close();
}
console.log(`\n全部通过：${passed} 项端到端检查 ✅`);
