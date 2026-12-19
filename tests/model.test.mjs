import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/js/model.js';

const NOW = new Date(2026, 11, 19, 16, 30, 0);

test('金额解析：合法输入转为整数分，非法输入返回 null', () => {
  assert.equal(M.parseAmountToCents('28'), 2800);
  assert.equal(M.parseAmountToCents('28.5'), 2850);
  assert.equal(M.parseAmountToCents('28.50'), 2850);
  assert.equal(M.parseAmountToCents('28.'), 2800);
  assert.equal(M.parseAmountToCents(' 1,234.56 '), 123456);
  assert.equal(M.parseAmountToCents('¥0.01'), 1);
  assert.equal(M.parseAmountToCents('99999999.99'), M.MAX_AMOUNT_CENTS);
  for (const bad of ['', '0', '0.00', '-1', 'abc', '1.234', '1.2.3', '100000000', '1e3', '.5', '12元']) {
    assert.equal(M.parseAmountToCents(bad), null, `应拒绝：${bad}`);
  }
  assert.equal(M.parseAmountToCents(28.5), 2850);
  assert.equal(M.amountInputValue(2850), '28.5');
  assert.equal(M.amountInputValue(2800), '28');
  assert.equal(M.amountInputValue(0), '');
});

test('金额格式化：千分位、两位小数、负数与缩写', () => {
  assert.equal(M.formatMoney(448170), '4,481.70');
  assert.equal(M.formatYuan(448170), '¥4,481.70');
  assert.equal(M.formatSignedYuan(-12500), '-¥125.00');
  assert.equal(M.formatSignedYuan(12500), '¥125.00');
  assert.equal(M.formatCompactYuan(600000), '¥6,000');
  assert.equal(M.formatCompactYuan(1500000), '¥1.5万');
});

test('月份与日期工具：跨年、闰年与本地日期', () => {
  assert.equal(M.shiftMonth('2026-01', -1), '2025-12');
  assert.equal(M.shiftMonth('2025-12', 1), '2026-01');
  assert.equal(M.shiftMonth('2026-12', 1), '2027-01');
  assert.equal(M.monthLabel('2026-03'), '2026年3月');
  assert.deepEqual(M.monthRange('2024-02'), { start: '2024-02-01', end: '2024-02-29' });
  assert.deepEqual(M.monthRange('2026-02'), { start: '2026-02-01', end: '2026-02-28' });
  assert.equal(M.dateKey(NOW), '2026-12-19');
  assert.equal(M.isValidDateKey('2026-02-29'), false);
  assert.equal(M.isValidDateKey('2024-02-29'), true);
  assert.equal(M.dateKey(M.parseDateKey('2026-12-19')), '2026-12-19');
  assert.equal(M.formatDateLabel('2026-12-19', NOW), '今天');
  assert.equal(M.formatDateLabel('2026-12-18', NOW), '昨天');
  assert.equal(M.formatDateLabel('2026-12-17', NOW), '12月17日');
});

test('默认账本包含可用的支出、收入分类和账户', () => {
  const s = M.createEmptyState(NOW);
  assert.equal(s.onboarded, false);
  assert.equal(s.settings.monthlyBudget, 0);
  assert.ok(M.expenseCategories(s).length >= 8);
  assert.ok(M.incomeCategories(s).length >= 4);
  assert.ok(s.accounts.length >= 4);
  for (const c of s.categories) {
    assert.ok(M.CATEGORY_ICONS.includes(c.icon));
    assert.match(c.color, /^#[0-9A-Fa-f]{6}$/);
  }
});

test('示例账本：金额合理、分类匹配、每笔都有备注且可再次校验', () => {
  const s = M.createDemoState(NOW);
  assert.equal(s.onboarded, true);
  assert.equal(s.settings.monthlyBudget, M.DEFAULT_SAMPLE_BUDGET);
  assert.ok(s.transactions.length > 50);
  const ids = new Set(s.transactions.map(t => t.id));
  assert.equal(ids.size, s.transactions.length);
  for (const t of s.transactions) {
    assert.equal(t.demo, true);
    assert.ok(Number.isInteger(t.amountCents) && t.amountCents > 0);
    assert.ok(t.note && t.note.trim().length > 0, '示例流水应当带有用途备注');
    const cat = M.categoryById(s, t.categoryId);
    assert.ok(cat && cat.type === t.type);
    assert.ok(M.accountById(s, t.accountId));
    assert.ok(t.date <= '2026-12-19');
  }
  const normalized = M.normalizeState(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(normalized.transactions, s.transactions);
  assert.deepEqual(normalized.categories, s.categories);
  assert.equal(normalized.isDemo, true);
  const cur = M.monthSummary(s, '2026-12');
  assert.ok(cur.expense > 0 && cur.income > 0 && cur.expenseCount > 20);
  const prev = M.monthSummary(s, '2026-11');
  assert.ok(prev.expense > 0 && prev.income > 0);
  assert.equal(M.monthSummary(s, '2026-10').expense, 0);
});

test('示例账本在月初与年末也能正常生成，不出现未来日期', () => {
  for (const day of [new Date(2026, 0, 1, 8), new Date(2026, 1, 28, 23), new Date(2026, 11, 31, 23)]) {
    const s = M.createDemoState(day);
    const cur = M.currentMonthKey(day);
    const today = M.dateKey(day);
    const curTx = s.transactions.filter(t => t.date.startsWith(cur + '-'));
    assert.ok(curTx.length > 0);
    assert.ok(curTx.every(t => t.date <= today));
    assert.ok(s.transactions.every(t => t.date <= today));
  }
});

test('总预算：额度、剩余、状态与日均可用', () => {
  const s = M.createEmptyState(NOW);
  assert.equal(M.budgetInfo(s, '2026-12', NOW).status, 'none');
  s.settings.monthlyBudget = 490000;
  s.transactions.push(...M.createDemoState(NOW).transactions.filter(t => t.date.startsWith('2026-12-')));
  const bi = M.budgetInfo(s, '2026-12', NOW);
  assert.equal(bi.spent, 448170);
  assert.equal(bi.remaining, 490000 - 448170);
  assert.equal(bi.status, 'tight');
  assert.equal(bi.daysLeft, 13);
  assert.equal(bi.dailyAvailable, Math.floor(bi.remaining / 13));
  s.transactions.push({ id: 'x', type: 'expense', amountCents: 100000, date: '2026-12-19', categoryId: 'food', accountId: 'wechat', note: '测试', demo: false, createdAt: NOW.toISOString(), updatedAt: NOW.toISOString() });
  const over = M.budgetInfo(s, '2026-12', NOW);
  assert.equal(over.status, 'over');
  assert.ok(over.remaining < 0);
  assert.equal(over.dailyAvailable, 0);
  assert.equal(M.budgetInfo(s, '2026-11', NOW).elapsed, 30);
  assert.equal(M.budgetInfo(s, '2026-11', NOW).daysLeft, 0);
});

test('明细筛选：月份、类型、分类与备注/账户搜索', () => {
  const s = M.createDemoState(NOW);
  const dec = M.filterTransactions(s, { monthKey: '2026-12' });
  assert.ok(dec.every(t => t.date.startsWith('2026-12-')));
  assert.equal(dec.length, M.monthSummary(s, '2026-12').count);
  const income = M.filterTransactions(s, { monthKey: '2026-12', type: 'income' });
  assert.ok(income.length > 0 && income.every(t => t.type === 'income'));
  const coffee = M.filterTransactions(s, { monthKey: '2026-12', type: 'expense', search: '拿铁' });
  assert.ok(coffee.length >= 1 && coffee.every(t => t.note.includes('拿铁')));
  const bank = M.filterTransactions(s, { monthKey: '2026-12', search: '银行卡' });
  assert.ok(bank.length >= 1 && bank.every(t => t.accountId === 'bank'));
  const byCat = M.filterTransactions(s, { monthKey: '2026-12', categoryId: 'food' });
  assert.ok(byCat.length > 0 && byCat.every(t => t.categoryId === 'food'));
  for (let i = 1; i < dec.length; i++) {
    assert.ok(dec[i - 1].date >= dec[i].date, '明细应按日期倒序');
  }
  const groups = M.groupByDate(dec);
  assert.equal(groups.reduce((sum, g) => sum + g.items.length, 0), dec.length);
  assert.ok(groups.every((g, i) => i === 0 || groups[i - 1].date > g.date));
});

test('统计模块选择：只统计被勾选的分类', () => {
  const s = M.createDemoState(NOW);
  const range = M.getStatsRange('thisMonth', NOW);
  const all = M.categoryBreakdown(s, range, null);
  assert.equal(all.total, M.monthSummary(s, '2026-12').expense);
  assert.ok(Math.abs(all.rows.reduce((sum, r) => sum + r.percent, 0) - 1) < 1e-9);
  const onlyFood = M.categoryBreakdown(s, range, ['food']);
  const expectedFood = s.transactions.filter(t => t.type === 'expense' && t.date >= range.start && t.date <= range.effectiveEnd && t.categoryId === 'food').reduce((sum, t) => sum + t.amountCents, 0);
  assert.equal(onlyFood.total, expectedFood);
  assert.deepEqual(onlyFood.rows.map(r => r.categoryId), ['food']);
  const selected = M.categoryBreakdown(s, range, ['food', 'transport']);
  assert.equal(selected.total, onlyFood.total + M.categoryBreakdown(s, range, ['transport']).total);
  const none = M.categoryBreakdown(s, range, []);
  assert.equal(none.total, 0);
  assert.equal(none.rows.length, 0);
  const invalid = M.categoryBreakdown(s, range, ['not-a-category']);
  assert.equal(invalid.total, 0);
  const trend = M.trendSeries(s, range, ['food', 'transport']);
  assert.equal(trend.reduce((sum, b) => sum + b.amount, 0), selected.total);
  assert.equal(trend.length, 19);
  assert.equal(trend[0].key, '2026-12-01');
  assert.equal(trend.at(-1).key, '2026-12-19');
});

test('统计区间：上月、近三月与本年', () => {
  const s = M.createDemoState(NOW);
  const last = M.getStatsRange('lastMonth', NOW);
  assert.equal(last.start, '2026-11-01');
  assert.equal(last.end, '2026-11-30');
  assert.equal(M.categoryBreakdown(s, last, null).total, M.monthSummary(s, '2026-11').expense);
  assert.equal(M.statsBuckets(last).length, 30);
  assert.equal(M.statsBuckets(last)[0].day, 1);
  assert.equal(M.statsBuckets(last).at(-1).day, 30);

  const three = M.getStatsRange('last3Months', NOW);
  assert.equal(three.start, '2026-10-01');
  assert.equal(three.effectiveEnd, '2026-12-19');
  assert.deepEqual(M.statsBuckets(three).map(b => b.key), ['2026-10', '2026-11', '2026-12']);
  const threeTotal = M.categoryBreakdown(s, three, null).total;
  assert.equal(threeTotal, M.monthSummary(s, '2026-10').expense + M.monthSummary(s, '2026-11').expense + M.monthSummary(s, '2026-12').expense);
  const trend3 = M.trendSeries(s, three, null);
  assert.equal(trend3.reduce((sum, b) => sum + b.amount, 0), threeTotal);
  assert.equal(trend3[0].amount, 0);
  assert.ok(trend3[1].amount > 0 && trend3[2].amount > 0);

  const year = M.getStatsRange('year', NOW);
  assert.equal(year.start, '2026-01-01');
  assert.equal(year.effectiveEnd, '2026-12-19');
  assert.equal(M.statsBuckets(year).length, 12);
  assert.equal(M.categoryBreakdown(s, year, null).total, threeTotal);
  for (const key of ['thisMonth', 'lastMonth', 'last3Months', 'year']) {
    const r = M.getStatsRange(key, NOW);
    const ins = M.computeInsights(s, r, null, NOW);
    const b = M.categoryBreakdown(s, r, null);
    assert.equal(ins.total, b.total);
    assert.equal(ins.count, b.count);
    assert.ok(ins.averagePerDay > 0);
    assert.ok(ins.biggest && ins.biggest.amountCents > 0);
    assert.ok(ins.top && ins.top.amount === b.rows[0].amount);
  }
});

test('洞察随模块选择变化；一行数据占满环形图', () => {
  const s = M.createDemoState(NOW);
  const range = M.getStatsRange('thisMonth', NOW);
  const ins = M.computeInsights(s, range, ['housing'], NOW);
  assert.equal(ins.top.category.name, '居住');
  assert.equal(ins.biggest.categoryId, 'housing');
  assert.equal(ins.count, 1);
  assert.equal(ins.total, 180000);
  assert.equal(ins.averagePerDay, Math.round(180000 / 19));
  const empty = M.computeInsights(s, M.getStatsRange('lastMonth', new Date(2025, 0, 1)), null, new Date(2025, 0, 1));
  assert.equal(empty.total, 0);
  assert.equal(empty.top, null);
  assert.equal(empty.biggest, null);
  assert.equal(empty.averagePerDay, 0);
});

test('数据校验：拒绝被破坏的账本，规范化合法备份', () => {
  assert.throws(() => M.normalizeState(null), /数据格式/);
  assert.throws(() => M.normalizeState({ app: 'other' }), /不是简记/);
  const s = M.createDemoState(NOW);
  const broken = M.clone(s);
  broken.transactions[0].categoryId = 'missing';
  assert.throws(() => M.normalizeState(broken), /不存在的分类/);
  const mismatch = M.clone(s);
  mismatch.transactions.find(t => t.type === 'income').categoryId = 'food';
  assert.throws(() => M.normalizeState(mismatch), /不一致/);
  const badAmount = M.clone(s);
  badAmount.transactions[0].amountCents = -5;
  assert.throws(() => M.normalizeState(badAmount), /金额不正确/);
  const badDate = M.clone(s);
  badDate.transactions[0].date = '2026-02-30';
  assert.throws(() => M.normalizeState(badDate), /日期不正确/);
  const badBudget = M.clone(s);
  badBudget.settings.monthlyBudget = -1;
  assert.throws(() => M.normalizeState(badBudget), /总预算/);
});

test('余额输入：支持 0、负数、千分位与尾随小数点，拒绝非法金额', () => {
  assert.equal(M.parseBalanceToCents('0'), 0);
  assert.equal(M.parseBalanceToCents('0.00'), 0);
  assert.equal(M.parseBalanceToCents('12800'), 1280000);
  assert.equal(M.parseBalanceToCents('12,800.5'), 1280050);
  assert.equal(M.parseBalanceToCents('¥1234.56'), 123456);
  assert.equal(M.parseBalanceToCents('1000.'), 100000);
  assert.equal(M.parseBalanceToCents('-100.25'), -10025);
  assert.equal(M.parseBalanceToCents('−100.25'), -10025);
  assert.equal(M.parseBalanceToCents('-0'), 0);
  assert.equal(M.parseBalanceToCents(-100.25), -10025);
  for (const bad of ['', ' ', '-', '.', '--1', 'abc', '1.234', '1.2.3', '100000000', '--', '1万']) {
    assert.equal(M.parseBalanceToCents(bad), null, `应拒绝余额：${JSON.stringify(bad)}`);
  }
  assert.equal(M.parseBalanceToCents('99999999.99'), M.MAX_AMOUNT_CENTS);
  assert.equal(M.parseBalanceToCents('-99999999.99'), -M.MAX_AMOUNT_CENTS);
  assert.equal(M.balanceInputValue(0), '0');
  assert.equal(M.balanceInputValue(1280050), '12800.5');
  assert.equal(M.balanceInputValue(-12350), '-123.5');
  assert.equal(M.balanceInputValue(null), '');
});

test('余额校准：只统计校准后的收入与支出，旧账和补记旧账不重复影响余额', () => {
  const s = M.createEmptyState(NOW);
  s.onboarded = true;
  const local = (d, hh, mm = 0) => new Date(2026, 11, d, hh, mm, 0).toISOString();
  const tx = (id, type, cents, date, when) => ({
    id, type, amountCents: cents, date, categoryId: type === 'expense' ? 'food' : 'salary',
    accountId: 'wechat', note: id, demo: false, createdAt: when, updatedAt: when
  });
  s.transactions = [
    tx('old', 'expense', 9900, '2026-12-10', local(10, 12)),
    tx('earlier-today', 'expense', 3500, '2026-12-19', local(19, 9)),
    tx('same-moment', 'expense', 700, '2026-12-19', local(19, 20, 30))
  ];
  s.balance = { amountCents: 500000, date: '2026-12-19', createdAt: local(19, 20, 30) };
  let bal = M.balanceStatus(s);
  assert.equal(bal.calibrated, true);
  assert.equal(bal.base, 500000);
  assert.equal(bal.current, 500000);
  assert.equal(bal.count, 0);
  assert.equal(bal.affecting.length, 0);
  assert.equal(M.transactionAffectsBalance(s.transactions[0], s.balance), false);
  assert.equal(M.transactionAffectsBalance(s.transactions[1], s.balance), false);
  assert.equal(M.transactionAffectsBalance(s.transactions[2], s.balance), false);

  s.transactions.push(
    tx('after-expense', 'expense', 2000, '2026-12-19', local(19, 21)),
    tx('after-income', 'income', 100000, '2026-12-19', local(19, 21, 5)),
    tx('backdated-old', 'expense', 8800, '2026-12-18', local(19, 21, 10)),
    tx('future-date', 'expense', 300, '2026-12-20', local(19, 21, 15))
  );
  bal = M.balanceStatus(s);
  assert.equal(bal.incomeSince, 100000);
  assert.equal(bal.expenseSince, 2300);
  assert.equal(bal.incomeCount, 1);
  assert.equal(bal.expenseCount, 2);
  assert.equal(bal.netChange, 97700);
  assert.equal(bal.current, 597700);
  assert.equal(bal.count, 3);
  assert.deepEqual(new Set(bal.affecting.map(t => t.id)), new Set(['after-income', 'after-expense', 'future-date']));
  assert.ok(bal.affecting.every(t => t.id !== 'old' && t.id !== 'earlier-today' && t.id !== 'backdated-old'));

  // 删除/修改校准后的记录会重新计算当前余额
  s.transactions = s.transactions.filter(t => t.id !== 'after-expense');
  assert.equal(M.balanceStatus(s).current, 599700);
  s.transactions.find(t => t.id === 'after-income').amountCents = 120000;
  assert.equal(M.balanceStatus(s).current, 619700);
  // 历史统计不受余额校准影响
  assert.equal(M.monthSummary(s, '2026-12').expense, 9900 + 3500 + 700 + 8800 + 300);
});

test('余额可以为 0 或负数，并在后续收支中继续计算', () => {
  const s = M.createEmptyState(NOW);
  s.onboarded = true;
  const anchorTime = new Date(2026, 11, 19, 20, 30, 0).toISOString();
  s.balance = { amountCents: 0, date: '2026-12-19', createdAt: anchorTime };
  s.transactions.push({
    id: 'after', type: 'expense', amountCents: 2000, date: '2026-12-19',
    categoryId: 'food', accountId: 'wechat', note: '透支', demo: false,
    createdAt: new Date(2026, 11, 19, 21, 0, 0).toISOString(), updatedAt: anchorTime
  });
  assert.equal(M.balanceStatus(s).current, -2000);
  assert.equal(M.formatSignedYuan(-2000), '-¥20.00');
  s.balance = { amountCents: -10000, date: '2026-12-19', createdAt: anchorTime };
  s.transactions.push({
    id: 'income', type: 'income', amountCents: 50000, date: '2026-12-20',
    categoryId: 'salary', accountId: 'bank', note: '还款后余额', demo: false,
    createdAt: new Date(2026, 11, 20, 9, 0, 0).toISOString(), updatedAt: anchorTime
  });
  assert.equal(M.balanceStatus(s).current, 38000);
});

test('余额校准的备份兼容与数据校验', () => {
  const oldBackup = M.createEmptyState(NOW);
  delete oldBackup.balance;
  assert.equal(M.normalizeState(oldBackup).balance, null);

  const s = M.createDemoState(NOW);
  const bal = M.balanceStatus(s);
  assert.equal(bal.calibrated, true);
  assert.equal(bal.base, 1280000);
  assert.equal(bal.anchor.demo, true);
  assert.ok(bal.expenseSince > 0 && bal.current === bal.base - bal.expenseSince);
  assert.ok(bal.affecting.every(t => t.date >= s.balance.date));
  const restored = M.normalizeState(JSON.parse(M.buildBackup(s)));
  assert.equal(restored.balance.amountCents, s.balance.amountCents);
  assert.equal(restored.balance.date, s.balance.date);
  assert.equal(restored.balance.createdAt, s.balance.createdAt);
  assert.equal(restored.balance.demo, true);
  assert.equal(M.balanceStatus(restored).current, bal.current);

  const negatives = M.clone(s);
  negatives.balance = { amountCents: -250000, date: '2026-12-19', createdAt: new Date().toISOString() };
  assert.equal(M.normalizeState(negatives).balance.amountCents, -250000);

  for (const patch of [
    { amountCents: 1.5 }, { amountCents: 10000000000 }, { date: '2026-02-30' },
    { createdAt: 'not-a-date' }, { createdAt: '' }, { amountCents: 'abc' }
  ]) {
    const broken = M.clone(s);
    Object.assign(broken.balance, patch);
    assert.throws(() => M.normalizeState(broken), /余额校准|校准余额/);
  }
  const arrayBalance = M.clone(s);
  arrayBalance.balance = [];
  assert.throws(() => M.normalizeState(arrayBalance), /余额校准/);
});

test('CSV 导出：带 BOM、正确转义逗号引号与换行', () => {
  const s = M.createEmptyState(NOW);
  s.onboarded = true;
  s.transactions = [
    { id: 't1', type: 'expense', amountCents: 2850, date: '2026-12-19', categoryId: 'food', accountId: 'wechat', note: '午餐, "超值"套餐', demo: false, createdAt: NOW.toISOString(), updatedAt: NOW.toISOString() },
    { id: 't2', type: 'income', amountCents: 850000, date: '2026-12-01', categoryId: 'salary', accountId: 'bank', note: '工资\n到账', demo: false, createdAt: NOW.toISOString(), updatedAt: NOW.toISOString() }
  ];
  const csv = M.buildCSV(s);
  assert.ok(csv.startsWith('\uFEFF日期,类型,分类,金额（元）,账户,备注,是否示例'));
  assert.ok(csv.includes('2026-12-19,支出,餐饮,28.50,微信支付,"午餐, ""超值""套餐",否'));
  assert.ok(csv.includes('"工资\n到账"'));
  assert.equal(M.buildCSV(s).endsWith('\r\n'), true);
});

test('完整备份导出后可原样恢复', () => {
  const s = M.createDemoState(NOW);
  s.transactions.push({ id: 'mine', type: 'expense', amountCents: 2500, date: '2026-12-19', categoryId: 'food', accountId: 'wechat', note: '我的第一条记录', demo: false, createdAt: NOW.toISOString(), updatedAt: NOW.toISOString() });
  const json = M.buildBackup(s);
  const raw = JSON.parse(json);
  assert.equal(raw.app, 'jianji');
  assert.equal(raw.schemaVersion, M.SCHEMA_VERSION);
  const restored = M.normalizeState(raw);
  assert.equal(restored.transactions.length, s.transactions.length);
  assert.equal(restored.transactions.find(t => t.id === 'mine').note, '我的第一条记录');
  assert.equal(restored.isDemo, true);
});
