// 简记 · 数据模型
// 所有金额均以「分」为单位的整数保存，避免浮点数误差。
// 本文件是纯函数模块，不依赖 DOM，可直接用 Node.js 进行测试。

export const APP_MARK = 'jianji';
export const SCHEMA_VERSION = 2;

export const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export const COLOR_PALETTE = [
  { value: '#DE7359', name: '陶土橙' },
  { value: '#4A86CE', name: '晴空蓝' },
  { value: '#D7983B', name: '暖阳黄' },
  { value: '#5B8F73', name: '松针绿' },
  { value: '#4A9A9F', name: '湖水青' },
  { value: '#8B70C7', name: '鸢尾紫' },
  { value: '#D46B8A', name: '蔷薇粉' },
  { value: '#5F7FAE', name: '雾霭蓝' },
  { value: '#BB815A', name: '焦糖棕' },
  { value: '#3F9874', name: '新芽绿' },
  { value: '#C9903A', name: '蜂蜜金' },
  { value: '#89938A', name: '青石灰' }
];

export const CATEGORY_ICONS = [
  'utensils', 'coffee', 'bus', 'shoppingBag', 'home', 'receipt',
  'gamepad', 'heartPulse', 'book', 'gift', 'more', 'briefcase',
  'award', 'trendingUp', 'wallet', 'leaf', 'music', 'plane',
  'phone', 'baby', 'flame', 'sparkles', 'piggyBank', 'heart'
];

const DEFAULT_EXPENSE_CATEGORIES = [
  { id: 'food', name: '餐饮', icon: 'utensils', color: '#DE7359', budget: 0 },
  { id: 'transport', name: '交通', icon: 'bus', color: '#4A86CE', budget: 0 },
  { id: 'shopping', name: '购物', icon: 'shoppingBag', color: '#D7983B', budget: 0 },
  { id: 'housing', name: '居住', icon: 'home', color: '#5B8F73', budget: 0 },
  { id: 'bills', name: '生活缴费', icon: 'receipt', color: '#4A9A9F', budget: 0 },
  { id: 'entertainment', name: '休闲娱乐', icon: 'gamepad', color: '#8B70C7', budget: 0 },
  { id: 'health', name: '医疗健康', icon: 'heartPulse', color: '#D46B8A', budget: 0 },
  { id: 'learning', name: '学习成长', icon: 'book', color: '#5F7FAE', budget: 0 },
  { id: 'social', name: '人情往来', icon: 'gift', color: '#BB815A', budget: 0 },
  { id: 'other_expense', name: '其他', icon: 'more', color: '#89938A', budget: 0 }
];

const DEFAULT_INCOME_CATEGORIES = [
  { id: 'salary', name: '工资', icon: 'wallet', color: '#3F9874', budget: 0 },
  { id: 'bonus', name: '奖金', icon: 'award', color: '#D7983B', budget: 0 },
  { id: 'parttime', name: '兼职', icon: 'briefcase', color: '#4A86CE', budget: 0 },
  { id: 'investment', name: '理财', icon: 'trendingUp', color: '#8B70C7', budget: 0 },
  { id: 'gift_income', name: '红包礼金', icon: 'gift', color: '#D46B8A', budget: 0 },
  { id: 'other_income', name: '其他收入', icon: 'more', color: '#89938A', budget: 0 }
];

const DEFAULT_ACCOUNTS = [
  { id: 'wechat', name: '微信支付', color: '#2FAE67' },
  { id: 'alipay', name: '支付宝', color: '#3E8DDA' },
  { id: 'bank', name: '银行卡', color: '#586B86' },
  { id: 'cash', name: '现金', color: '#D29A45' },
  { id: 'other_account', name: '其他', color: '#89938A' }
];

const SAMPLE_BUDGETS = {
  food: 150000,
  transport: 30000,
  shopping: 100000,
  housing: 180000,
  bills: 30000,
  entertainment: 30000,
  health: 30000,
  learning: 20000,
  social: 20000,
  other_expense: 10000
};

export const MAX_AMOUNT_CENTS = 9999999999; // ¥99,999,999.99
export const DEFAULT_SAMPLE_BUDGET = 700000; // ¥7,000.00

// ---------- 基础工具 ----------

export function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function dateKey(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function monthKeyOf(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

export function todayKey(now = new Date()) {
  return dateKey(now);
}

export function currentMonthKey(now = new Date()) {
  return monthKeyOf(now);
}

export function parseDateKey(key) {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return date;
}

export function isValidDateKey(key) {
  return parseDateKey(key) !== null;
}

export function getDaysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

export function shiftMonth(monthKey, delta) {
  const [y, m] = monthKey.split('-').map(Number);
  const date = new Date(y, m - 1 + delta, 1);
  return monthKeyOf(date);
}

export function monthLabel(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  return `${y}年${m}月`;
}

export function monthRange(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  return {
    start: `${y}-${pad2(m)}-01`,
    end: `${y}-${pad2(m)}-${pad2(getDaysInMonth(y, m))}`
  };
}

export function formatDateLabel(key, now = new Date()) {
  const date = parseDateKey(key);
  if (!date) return key;
  const today = todayKey(now);
  if (key === today) return '今天';
  const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (key === dateKey(yest)) return '昨天';
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

export function formatDateWithWeekday(key) {
  const date = parseDateKey(key);
  if (!date) return key;
  return `${date.getMonth() + 1}月${date.getDate()}日 ${WEEKDAYS[date.getDay()]}`;
}

export function formatDateShort(key) {
  const date = parseDateKey(key);
  if (!date) return key;
  return `${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function formatTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

// ---------- 金额 ----------

const moneyFormatter = new Intl.NumberFormat('zh-CN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

export function formatMoney(cents) {
  const n = Math.round(Number(cents) || 0);
  const sign = n < 0 ? '-' : '';
  return `${sign}${moneyFormatter.format(Math.abs(n) / 100)}`;
}

export function formatYuan(cents) {
  return `¥${formatMoney(cents)}`;
}

export function formatSignedYuan(cents) {
  return `${cents < 0 ? '-' : ''}¥${formatMoney(Math.abs(cents))}`;
}

export function amountInputValue(cents) {
  if (!cents) return '';
  return (cents / 100).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
}

export function balanceInputValue(cents) {
  if (cents === null || cents === undefined) return '';
  const n = Math.round(Number(cents));
  if (!Number.isFinite(n)) return '';
  if (n === 0) return '0';
  return `${n < 0 ? '-' : ''}${amountInputValue(Math.abs(n))}`;
}

/**
 * 将用户输入的金额（元）转换为分。非法、零或超出上限时返回 null。
 */
export function parseAmountToCents(input) {
  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input <= 0) return null;
    return parseAmountToCents(input.toFixed(2));
  }
  const cleaned = String(input ?? '').trim().replace(/[,，\s]/g, '').replace(/^¥/, '');
  if (!/^\d{1,8}(\.\d{0,2})?$/.test(cleaned)) return null;
  const [whole, frac = ''] = cleaned.split('.');
  const cents = Number(whole) * 100 + Number((frac + '00').slice(0, 2));
  if (!Number.isSafeInteger(cents) || cents <= 0 || cents > MAX_AMOUNT_CENTS) return null;
  return cents;
}

/**
 * 将用户输入的「实际余额」转换为分。余额可以为 0 或负数，非法或超出上限时返回 null。
 */
export function parseBalanceToCents(input) {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return null;
    const rounded = Math.round(input * 100);
    if (!Number.isSafeInteger(rounded) || Math.abs(rounded) > MAX_AMOUNT_CENTS) return null;
    return rounded === 0 ? 0 : rounded;
  }
  let cleaned = String(input ?? '').trim().replace(/[,，\s]/g, '').replace(/^¥/, '').replace(/^−/, '-');
  if (!/^-?\d{1,8}(\.\d{0,2})?$/.test(cleaned)) return null;
  const negative = cleaned.startsWith('-');
  if (negative) cleaned = cleaned.slice(1);
  const [whole, frac = ''] = cleaned.split('.');
  const cents = Number(whole) * 100 + Number((frac + '00').slice(0, 2));
  if (!Number.isSafeInteger(cents) || cents > MAX_AMOUNT_CENTS) return null;
  if (cents === 0) return 0;
  return negative ? -cents : cents;
}

export function formatCompactYuan(cents) {
  const yuan = (Number(cents) || 0) / 100;
  if (Math.abs(yuan) >= 100000000) return `¥${(yuan / 100000000).toFixed(yuan % 100000000 === 0 ? 0 : 1)}亿`;
  if (Math.abs(yuan) >= 10000) return `¥${(yuan / 10000).toFixed(yuan % 10000 === 0 ? 0 : 1)}万`;
  if (Math.abs(yuan) >= 1000) return `¥${Math.round(yuan).toLocaleString('zh-CN')}`;
  return `¥${Number.isInteger(yuan) ? yuan : yuan.toFixed(1)}`;
}

// ---------- 初始状态 ----------

function defaultCategories() {
  return [
    ...DEFAULT_EXPENSE_CATEGORIES.map(c => ({ ...c, type: 'expense' })),
    ...DEFAULT_INCOME_CATEGORIES.map(c => ({ ...c, type: 'income' }))
  ];
}

function defaultAccounts() {
  return DEFAULT_ACCOUNTS.map(a => ({ ...a }));
}

export function createEmptyState(now = new Date()) {
  const iso = now.toISOString();
  return {
    app: APP_MARK,
    schemaVersion: SCHEMA_VERSION,
    onboarded: false,
    isDemo: false,
    balance: null,
    settings: { monthlyBudget: 0 },
    categories: defaultCategories(),
    accounts: defaultAccounts(),
    transactions: [],
    meta: { createdAt: iso, updatedAt: iso }
  };
}

export function makeId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

// ---------- 状态校验 / 规范化 ----------

function fail(message) {
  throw new Error(message);
}

export function normalizeState(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail('数据格式不正确');
  if (raw.app && raw.app !== APP_MARK) fail('这不是简记导出的账本数据');
  if (!Array.isArray(raw.categories) || raw.categories.length === 0) fail('账本缺少分类数据');
  if (!Array.isArray(raw.accounts) || raw.accounts.length === 0) fail('账本缺少账户数据');
  if (!Array.isArray(raw.transactions)) fail('账本缺少流水数据');

  const categoryIds = new Set();
  const categories = raw.categories.map((c, index) => {
    if (!c || typeof c !== 'object') fail(`第 ${index + 1} 个分类格式不正确`);
    const id = String(c.id ?? '').trim();
    const name = String(c.name ?? '').trim();
    if (!id || !name) fail(`第 ${index + 1} 个分类缺少名称或编号`);
    if (categoryIds.has(id)) fail(`分类编号重复：${id}`);
    categoryIds.add(id);
    if (c.type !== 'expense' && c.type !== 'income') fail(`分类「${name}」的类型不正确`);
    if (!CATEGORY_ICONS.includes(c.icon)) fail(`分类「${name}」的图标不正确`);
    if (!/^#[0-9a-fA-F]{6}$/.test(String(c.color ?? ''))) fail(`分类「${name}」的颜色不正确`);
    const budget = Number(c.budget ?? 0);
    if (!Number.isFinite(budget) || budget < 0) fail(`分类「${name}」的预算不正确`);
    return {
      id, name, type: c.type, icon: c.icon, color: c.color,
      budget: c.type === 'expense' ? Math.round(budget) : 0
    };
  });
  if (!categories.some(c => c.type === 'expense')) fail('账本里至少需要一个支出分类');
  if (!categories.some(c => c.type === 'income')) fail('账本里至少需要一个收入分类');
  const categoryMap = new Map(categories.map(c => [c.id, c]));

  const accountIds = new Set();
  const accounts = raw.accounts.map((a, index) => {
    if (!a || typeof a !== 'object') fail(`第 ${index + 1} 个账户格式不正确`);
    const id = String(a.id ?? '').trim();
    const name = String(a.name ?? '').trim();
    if (!id || !name) fail(`第 ${index + 1} 个账户缺少名称或编号`);
    if (accountIds.has(id)) fail(`账户编号重复：${id}`);
    accountIds.add(id);
    if (!/^#[0-9a-fA-F]{6}$/.test(String(a.color ?? ''))) fail(`账户「${name}」的颜色不正确`);
    return { id, name, color: a.color };
  });
  const accountMap = new Map(accounts.map(a => [a.id, a]));

  const txIds = new Set();
  const transactions = raw.transactions.map((t, index) => {
    if (!t || typeof t !== 'object') fail(`第 ${index + 1} 笔流水格式不正确`);
    const id = String(t.id ?? '').trim();
    if (!id) fail(`第 ${index + 1} 笔流水缺少编号`);
    if (txIds.has(id)) fail(`流水编号重复：${id}`);
    txIds.add(id);
    if (t.type !== 'expense' && t.type !== 'income') fail(`第 ${index + 1} 笔流水的类型不正确`);
    const amountCents = Number(t.amountCents);
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0 || amountCents > MAX_AMOUNT_CENTS) fail(`第 ${index + 1} 笔流水的金额不正确`);
    if (!isValidDateKey(t.date)) fail(`第 ${index + 1} 笔流水的日期不正确`);
    const cat = categoryMap.get(t.categoryId);
    if (!cat) fail(`第 ${index + 1} 笔流水引用了不存在的分类`);
    if (cat.type !== t.type) fail(`第 ${index + 1} 笔流水的分类与收支类型不一致`);
    if (!accountMap.has(t.accountId)) fail(`第 ${index + 1} 笔流水引用了不存在的账户`);
    const createdAt = typeof t.createdAt === 'string' && !Number.isNaN(new Date(t.createdAt).getTime())
      ? t.createdAt : `${t.date}T12:00:00.000Z`;
    return {
      id,
      type: t.type,
      amountCents,
      date: t.date,
      categoryId: t.categoryId,
      accountId: t.accountId,
      note: String(t.note ?? '').slice(0, 100),
      demo: Boolean(t.demo),
      createdAt,
      updatedAt: typeof t.updatedAt === 'string' ? t.updatedAt : createdAt
    };
  });

  const monthlyBudgetRaw = Number(raw.settings?.monthlyBudget ?? 0);
  if (!Number.isFinite(monthlyBudgetRaw) || monthlyBudgetRaw < 0) fail('总预算设置不正确');
  const monthlyBudget = Math.round(monthlyBudgetRaw);

  let balance = null;
  if (raw.balance !== undefined && raw.balance !== null) {
    if (typeof raw.balance !== 'object' || Array.isArray(raw.balance)) fail('余额校准数据格式不正确');
    const amount = Number(raw.balance.amountCents);
    if (!Number.isSafeInteger(amount) || Math.abs(amount) > MAX_AMOUNT_CENTS) fail('校准余额的金额不正确');
    if (!isValidDateKey(raw.balance.date)) fail('余额校准的日期不正确');
    const created = new Date(raw.balance.createdAt);
    if (typeof raw.balance.createdAt !== 'string' || Number.isNaN(created.getTime())) fail('余额校准的时间不正确');
    balance = { amountCents: amount, date: raw.balance.date, createdAt: created.toISOString() };
    if (raw.balance.demo) balance.demo = true;
  }

  const nowIso = new Date().toISOString();
  return {
    app: APP_MARK,
    schemaVersion: SCHEMA_VERSION,
    onboarded: raw.onboarded !== false,
    isDemo: transactions.some(t => t.demo),
    balance,
    settings: { monthlyBudget },
    categories,
    accounts,
    transactions,
    meta: {
      createdAt: typeof raw.meta?.createdAt === 'string' ? raw.meta.createdAt : nowIso,
      updatedAt: typeof raw.meta?.updatedAt === 'string' ? raw.meta.updatedAt : nowIso
    }
  };
}

// ---------- 示例账本 ----------

const FOOD_BREAKFAST_NOTES = [
  '早餐 · 豆浆和鸡蛋饼',
  '早餐 · 小笼包配豆浆',
  '早餐 · 全麦三明治和咖啡',
  '早餐 · 小米粥和茶叶蛋'
];
const FOOD_LUNCH_NOTES = [
  '午餐 · 公司附近简餐',
  '午餐 · 番茄牛腩饭',
  '午餐 · 轻食沙拉',
  '午餐 · 和同事吃面',
  '午餐 · 照烧鸡腿饭'
];
const FOOD_DINNER_NOTES = [
  '晚餐 · 家常小炒',
  '晚餐 · 牛肉面',
  '晚餐 · 买菜回家做饭',
  '晚餐 · 菌菇鸡汤锅'
];

function localIso(dateKeyStr, time = '12:00') {
  const [y, m, d] = dateKeyStr.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm, 0, 0).toISOString();
}

function buildSampleMonth(year, month, now, periodKey, style = 'current') {
  const tx = [];
  const monthKey = `${year}-${pad2(month)}`;
  const monthEnd = new Date(year, month, 0).getDate();
  const isCurrent = monthKey === currentMonthKey(now);
  const isFuture = monthKey > currentMonthKey(now);
  if (isFuture) return tx;
  const limit = isCurrent ? now.getDate() : monthEnd;
  const bump = style === 'previous' ? 1.04 : 1;

  const add = (day, type, categoryId, cents, note, time, accountId) => {
    if (day > limit) return;
    const date = `${monthKey}-${pad2(day)}`;
    const account = accountId || ({
      food: 'wechat', transport: 'alipay', shopping: 'alipay', housing: 'bank',
      bills: 'wechat', entertainment: 'alipay', health: 'wechat', learning: 'wechat',
      social: 'wechat', other_expense: 'wechat', salary: 'bank', bonus: 'bank',
      parttime: 'alipay', investment: 'bank', gift_income: 'wechat', other_income: 'wechat'
    }[categoryId] || 'wechat');
    tx.push({
      id: `demo_${periodKey}_${pad2(day)}_${String(tx.length + 1).padStart(2, '0')}`,
      type, amountCents: Math.round(cents * bump / 10) * 10,
      date, categoryId, accountId: account, note,
      demo: true,
      createdAt: localIso(date, time),
      updatedAt: localIso(date, time)
    });
  };

  for (let d = 1; d <= limit; d++) {
    const weekday = new Date(year, month - 1, d).getDay();
    if (d % 3 !== 0) {
      add(d, 'expense', 'food', 900 + (d % 4) * 250, FOOD_BREAKFAST_NOTES[d % FOOD_BREAKFAST_NOTES.length], '07:45');
    }
    add(d, 'expense', 'food', 2200 + (d % 5) * 350, FOOD_LUNCH_NOTES[d % FOOD_LUNCH_NOTES.length], '12:10');
    if (d % 2 === 1 || weekday === 6) {
      add(d, 'expense', 'food', 3200 + (d % 4) * 600, FOOD_DINNER_NOTES[d % FOOD_DINNER_NOTES.length], '18:50');
    }
    if (weekday >= 1 && weekday <= 5) {
      add(d, 'expense', 'transport', 600, '地铁通勤 · 单程', '08:20', 'alipay');
    }
  }

  add(1, 'expense', 'housing', 180000, '本月房租', '09:30', 'bank');
  add(1, 'income', 'salary', 850000, '本月工资到账', '10:00', 'bank');
  add(2, 'expense', 'shopping', 6890 + (style === 'previous' ? 1200 : 0), '超市采购 · 牛奶、水果和纸巾', '19:35', 'alipay');
  add(3, 'expense', 'bills', 18650, '水电燃气缴费', '20:10', 'wechat');
  add(4, 'expense', 'entertainment', 6800, '电影票 · 周末场', '15:20', 'alipay');
  add(5, 'expense', 'food', 4800, '周末早午餐 · 街角面包店', '11:30', 'wechat');
  add(6, 'expense', 'shopping', 15600, '换季衣物 · 针织开衫', '16:40', 'alipay');
  add(7, 'expense', 'health', 4580, '药店 · 维生素和创可贴', '18:15', 'wechat');
  add(8, 'expense', 'bills', 9900, '手机话费充值', '09:10', 'wechat');
  add(9, 'expense', 'learning', 5900, '买书 ·《金钱心理学》', '21:05', 'wechat');
  add(10, 'expense', 'social', 8800, '朋友生日礼物', '17:30', 'wechat');
  add(11, 'expense', 'transport', 3600, '打车 · 雨天回家', '21:40', 'wechat');
  add(12, 'expense', 'shopping', 12300, '日用品补货 · 洗发水和牙膏', '19:20', 'alipay');
  add(13, 'expense', 'entertainment', 3500, '视频会员月卡', '10:05', 'alipay');
  add(14, 'expense', 'entertainment', 12800, '和朋友看展 · 门票', '14:30', 'alipay');
  add(15, 'income', 'parttime', 80000, '周末兼职结算', '18:00', 'alipay');
  add(16, 'expense', 'health', 12000, '体检 · 基础检查', '09:00', 'wechat');
  add(17, 'expense', 'shopping', 7500, '生鲜采购 · 周末做饭食材', '10:40', 'alipay');
  add(18, 'expense', 'learning', 2900, '线上课程 · Excel 进阶', '20:20', 'wechat');
  add(19, 'expense', 'food', 3800, '下午茶 · 拿铁和可颂', '15:50', 'wechat');
  add(20, 'expense', 'other_expense', 1500, '给家里换了一盆绿植', '16:10', 'wechat');
  add(22, 'expense', 'social', 6200, '同事聚餐 · 分摊', '19:30', 'wechat');
  add(24, 'expense', 'entertainment', 4900, '周末书店 · 咖啡和明信片', '15:15', 'wechat');
  add(26, 'expense', 'health', 3980, '洗牙 · 预约挂号', '10:30', 'wechat');
  add(28, 'expense', 'shopping', 9800, '厨房小物 · 密封罐和收纳架', '20:30', 'alipay');
  add(29, 'expense', 'other_expense', 4200, '给朋友寄了一箱家乡特产', '11:00', 'wechat');

  if (style === 'previous') {
    add(21, 'expense', 'bills', 6500, '视频和音乐会员续费', '08:15', 'wechat');
    add(23, 'expense', 'shopping', 8200, '给家里添了一套新毛巾', '18:20', 'alipay');
    add(25, 'expense', 'entertainment', 4200, '周末羽毛球场地费', '14:00', 'wechat');
  }

  return tx;
}

export function createDemoState(now = new Date(), budget = DEFAULT_SAMPLE_BUDGET) {
  const state = createEmptyState(now);
  state.onboarded = true;
  state.isDemo = true;
  state.settings.monthlyBudget = DEFAULT_SAMPLE_BUDGET;
  if (budget && budget !== DEFAULT_SAMPLE_BUDGET) state.settings.monthlyBudget = budget;
  for (const c of state.categories) {
    if (c.type === 'expense') c.budget = SAMPLE_BUDGETS[c.id] ?? 0;
  }
  const cur = new Date(now.getFullYear(), now.getMonth(), 1);
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  state.transactions = [
    ...buildSampleMonth(prev.getFullYear(), prev.getMonth() + 1, now, 'prev', 'previous'),
    ...buildSampleMonth(cur.getFullYear(), cur.getMonth() + 1, now, 'cur', 'current')
  ];
  // 示例账本：以昨天为起点的示例实际余额。今天新增的示例收支会自动增减它，用于演示余额校准。
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const anchorDate = dateKey(yesterday);
  state.balance = { amountCents: 1280000, date: anchorDate, createdAt: localIso(anchorDate, '12:00'), demo: true };
  state.meta.updatedAt = now.toISOString();
  return state;
}

// ---------- 查询与汇总 ----------

export function expenseCategories(state) {
  return state.categories.filter(c => c.type === 'expense');
}

export function incomeCategories(state) {
  return state.categories.filter(c => c.type === 'income');
}

export function categoryById(state, id) {
  return state.categories.find(c => c.id === id) || null;
}

export function accountById(state, id) {
  return state.accounts.find(a => a.id === id) || null;
}

export function sortTransactions(list) {
  return [...list].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    const ca = new Date(a.createdAt).getTime() || 0;
    const cb = new Date(b.createdAt).getTime() || 0;
    if (ca !== cb) return cb - ca;
    return String(b.id).localeCompare(String(a.id));
  });
}

/**
 * 判断某笔流水是否应计入「校准后的当前余额」。
 * - 校准日之后发生的收支一定计入；
 * - 校准当天只计入校准时刻之后新记的收支，避免把校准前已有的记录重复计算；
 * - 更早日期的补记旧账不会影响已经校准的当前余额。
 */
export function transactionAffectsBalance(tx, anchor) {
  if (!anchor) return false;
  if (tx.date > anchor.date) return true;
  if (tx.date < anchor.date) return false;
  const anchorTime = new Date(anchor.createdAt).getTime();
  const txTime = new Date(tx.createdAt).getTime();
  return Number.isFinite(txTime) && txTime > anchorTime;
}

export function balanceStatus(state) {
  const anchor = state.balance || null;
  if (!anchor) {
    return {
      calibrated: false, anchor: null, base: 0, current: null, netChange: 0,
      incomeSince: 0, expenseSince: 0, incomeCount: 0, expenseCount: 0, count: 0, affecting: []
    };
  }
  const affecting = sortTransactions(state.transactions.filter(t => transactionAffectsBalance(t, anchor)));
  let incomeSince = 0;
  let expenseSince = 0;
  let incomeCount = 0;
  let expenseCount = 0;
  for (const t of affecting) {
    if (t.type === 'income') { incomeSince += t.amountCents; incomeCount += 1; }
    else { expenseSince += t.amountCents; expenseCount += 1; }
  }
  const netChange = incomeSince - expenseSince;
  return {
    calibrated: true, anchor, base: anchor.amountCents, current: anchor.amountCents + netChange,
    netChange, incomeSince, expenseSince, incomeCount, expenseCount,
    count: incomeCount + expenseCount, affecting
  };
}

export function transactionsInMonth(state, monthKey) {
  return state.transactions.filter(t => t.date.startsWith(monthKey + '-'));
}

export function monthSummary(state, monthKey) {
  let expense = 0, income = 0, expenseCount = 0, incomeCount = 0;
  for (const t of state.transactions) {
    if (!t.date.startsWith(monthKey + '-')) continue;
    if (t.type === 'expense') { expense += t.amountCents; expenseCount++; }
    else { income += t.amountCents; incomeCount++; }
  }
  return { expense, income, balance: income - expense, expenseCount, incomeCount, count: expenseCount + incomeCount };
}

export function todaySummary(state, now = new Date()) {
  const key = todayKey(now);
  let expense = 0, income = 0;
  for (const t of state.transactions) {
    if (t.date !== key) continue;
    if (t.type === 'expense') expense += t.amountCents; else income += t.amountCents;
  }
  return { expense, income };
}

export function daysElapsedInMonth(monthKey, now = new Date()) {
  const [y, m] = monthKey.split('-').map(Number);
  const total = getDaysInMonth(y, m);
  const cur = currentMonthKey(now);
  if (monthKey < cur) return total;
  if (monthKey > cur) return 0;
  return now.getDate();
}

export function daysRemainingInMonth(monthKey, now = new Date()) {
  const [y, m] = monthKey.split('-').map(Number);
  const total = getDaysInMonth(y, m);
  const cur = currentMonthKey(now);
  if (monthKey < cur) return 0;
  if (monthKey > cur) return total;
  return total - now.getDate() + 1;
}

export function budgetInfo(state, monthKey, now = new Date()) {
  const budget = Math.max(0, Number(state.settings?.monthlyBudget) || 0);
  const summary = monthSummary(state, monthKey);
  const spent = summary.expense;
  const remaining = budget - spent;
  const ratio = budget > 0 ? spent / budget : 0;
  let status = 'none';
  if (budget > 0) {
    if (spent > budget) status = 'over';
    else if (ratio >= 0.9) status = 'tight';
    else status = 'good';
  }
  const elapsed = daysElapsedInMonth(monthKey, now);
  const daysLeft = daysRemainingInMonth(monthKey, now);
  const totalDays = getDaysInMonth(Number(monthKey.slice(0, 4)), Number(monthKey.slice(5, 7)));
  const dailyAvailable = budget > 0 && daysLeft > 0 ? Math.max(0, Math.floor(remaining / daysLeft)) : 0;
  const pace = budget > 0 && elapsed > 0 ? ratio - elapsed / totalDays : 0;
  return { budget, spent, remaining, ratio, status, elapsed, daysLeft, totalDays, dailyAvailable, pace };
}

// ---------- 统计区间 ----------

export function getStatsRange(rangeKey, now = new Date()) {
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const cur = currentMonthKey(now);
  const today = todayKey(now);
  const lastDay = (yy, mm) => getDaysInMonth(yy, mm);

  if (rangeKey === 'lastMonth') {
    const d = new Date(y, m - 2, 1);
    const yy = d.getFullYear(), mm = d.getMonth() + 1;
    const start = `${yy}-${pad2(mm)}-01`;
    const end = `${yy}-${pad2(mm)}-${pad2(lastDay(yy, mm))}`;
    return { key: rangeKey, label: `${yy}年${mm}月`, start, end, effectiveEnd: end, granularity: 'day', year: yy, month: mm };
  }
  if (rangeKey === 'last3Months') {
    const d = new Date(y, m - 3, 1);
    const start = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-01`;
    const end = today;
    const label = d.getFullYear() === y
      ? `${y}年${d.getMonth() + 1}月 - ${m}月`
      : `${d.getFullYear()}年${d.getMonth() + 1}月 - ${y}年${m}月`;
    return { key: rangeKey, label, start, end, effectiveEnd: today, granularity: 'month', startDate: d, endMonth: cur };
  }
  if (rangeKey === 'year') {
    return {
      key: rangeKey, label: `${y}年`, start: `${y}-01-01`, end: today,
      effectiveEnd: today, granularity: 'month', year: y
    };
  }
  const start = `${y}-${pad2(m)}-01`;
  const end = `${y}-${pad2(m)}-${pad2(lastDay(y, m))}`;
  return { key: 'thisMonth', label: `${y}年${m}月`, start, end, effectiveEnd: today, granularity: 'day', year: y, month: m };
}

export function rangeDayCount(range) {
  const start = parseDateKey(range.start);
  const end = parseDateKey(range.effectiveEnd) || parseDateKey(range.end);
  if (!start || !end) return 0;
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);
}

export function statsBuckets(range) {
  const buckets = [];
  if (range.granularity === 'day') {
    const [y, m, d] = range.start.split('-').map(Number);
    const endDate = parseDateKey(range.effectiveEnd) || parseDateKey(range.end);
    const endDay = endDate.getFullYear() === y && endDate.getMonth() + 1 === m ? endDate.getDate() : getDaysInMonth(y, m);
    for (let day = 1; day <= endDay; day++) {
      buckets.push({
        key: `${y}-${pad2(m)}-${pad2(day)}`,
        axisLabel: String(day),
        fullLabel: `${m}月${day}日`,
        day
      });
    }
  } else {
    const [sy, sm] = range.start.split('-').map(Number);
    let y = sy, m = sm;
    const endDate = parseDateKey(range.effectiveEnd) || new Date();
    // 月粒度只展示到有效结束日期所在月份
    let guard = 0;
    while ((y < endDate.getFullYear() || (y === endDate.getFullYear() && m <= endDate.getMonth() + 1)) && guard < 60) {
      buckets.push({
        key: `${y}-${pad2(m)}`,
        axisLabel: `${m}月`,
        fullLabel: `${y}年${m}月`
      });
      m++;
      if (m > 12) { m = 1; y++; }
      guard++;
    }
  }
  return buckets;
}

export function normalizeSelectedIds(selected, expenseCats) {
  const allIds = expenseCats.map(c => c.id);
  if (selected === null || selected === undefined) return allIds;
  if (!Array.isArray(selected)) return allIds;
  const valid = new Set(allIds);
  return selected.filter(id => valid.has(id));
}

export function categoryBreakdown(state, range, selectedIds = null) {
  const all = expenseCategories(state).map(c => c.id);
  const allowed = new Set(normalizeSelectedIds(selectedIds, expenseCategories(state)));
  const totals = new Map();
  let total = 0;
  for (const t of state.transactions) {
    if (t.type !== 'expense') continue;
    if (t.date < range.start || t.date > range.effectiveEnd) continue;
    if (!allowed.has(t.categoryId)) continue;
    total += t.amountCents;
    const entry = totals.get(t.categoryId) || { categoryId: t.categoryId, amount: 0, count: 0 };
    entry.amount += t.amountCents;
    entry.count += 1;
    totals.set(t.categoryId, entry);
  }
  const rows = [...totals.values()].map(row => ({
    ...row,
    category: categoryById(state, row.categoryId),
    percent: total > 0 ? row.amount / total : 0
  })).filter(r => r.category);
  rows.sort((a, b) => b.amount - a.amount || a.category.name.localeCompare(b.category.name, 'zh-CN'));
  return { total, rows, allowedIds: all.filter(id => allowed.has(id)), count: rows.reduce((s, r) => s + r.count, 0) };
}

export function trendSeries(state, range, selectedIds = null) {
  const allowed = new Set(normalizeSelectedIds(selectedIds, expenseCategories(state)));
  const buckets = statsBuckets(range).map(b => ({ ...b, amount: 0, count: 0 }));
  const map = new Map(buckets.map(b => [b.key, b]));
  for (const t of state.transactions) {
    if (t.type !== 'expense') continue;
    if (t.date < range.start || t.date > range.effectiveEnd) continue;
    if (!allowed.has(t.categoryId)) continue;
    const key = range.granularity === 'day' ? t.date : t.date.slice(0, 7);
    const bucket = map.get(key);
    if (!bucket) continue;
    bucket.amount += t.amountCents;
    bucket.count += 1;
  }
  return buckets;
}

export function computeInsights(state, range, selectedIds = null, now = new Date()) {
  const breakdown = categoryBreakdown(state, range, selectedIds);
  const allowed = new Set(normalizeSelectedIds(selectedIds, expenseCategories(state)));
  const days = rangeDayCount(range);
  let biggest = null;
  for (const t of state.transactions) {
    if (t.type !== 'expense') continue;
    if (t.date < range.start || t.date > range.effectiveEnd) continue;
    if (!allowed.has(t.categoryId)) continue;
    if (!biggest || t.amountCents > biggest.amountCents) biggest = t;
  }
  const top = breakdown.rows[0] || null;
  const averagePerDay = days > 0 ? Math.round(breakdown.total / days) : 0;
  const averagePerTx = breakdown.count > 0 ? Math.round(breakdown.total / breakdown.count) : 0;
  return {
    total: breakdown.total,
    count: breakdown.count,
    days,
    top,
    biggest: biggest ? { ...biggest, category: categoryById(state, biggest.categoryId) } : null,
    averagePerDay,
    averagePerTx
  };
}

// ---------- 明细筛选 ----------

export function filterTransactions(state, { monthKey, type = 'all', categoryId = 'all', search = '' }) {
  const q = String(search || '').trim().toLowerCase();
  return sortTransactions(state.transactions.filter(t => {
    if (monthKey && !t.date.startsWith(monthKey + '-')) return false;
    if (type !== 'all' && t.type !== type) return false;
    if (categoryId !== 'all' && t.categoryId !== categoryId) return false;
    if (q) {
      const cat = categoryById(state, t.categoryId);
      const acc = accountById(state, t.accountId);
      const hay = `${t.note || ''} ${cat?.name || ''} ${acc?.name || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }));
}

export function groupByDate(transactions) {
  const groups = [];
  const map = new Map();
  for (const t of transactions) {
    if (!map.has(t.date)) {
      map.set(t.date, { date: t.date, items: [], expense: 0, income: 0 });
      groups.push(map.get(t.date));
    }
    const g = map.get(t.date);
    g.items.push(t);
    if (t.type === 'expense') g.expense += t.amountCents; else g.income += t.amountCents;
  }
  return groups;
}

// ---------- CSV ----------

function csvCell(value) {
  const s = String(value ?? '');
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function buildCSV(state) {
  const header = ['日期', '类型', '分类', '金额（元）', '账户', '备注', '是否示例'];
  const lines = [header.map(csvCell).join(',')];
  for (const t of sortTransactions(state.transactions)) {
    const cat = categoryById(state, t.categoryId);
    const acc = accountById(state, t.accountId);
    lines.push([
      t.date,
      t.type === 'expense' ? '支出' : '收入',
      cat?.name || '',
      (t.amountCents / 100).toFixed(2),
      acc?.name || '',
      t.note || '',
      t.demo ? '是' : '否'
    ].map(csvCell).join(','));
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

export function buildBackup(state) {
  return JSON.stringify({
    ...clone(state),
    app: APP_MARK,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString()
  }, null, 2);
}
