// 简记 · 生活记账 —— 渲染与交互
import * as M from './model.js';
import { icon, brandMark } from './icons.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function attr(value) { return esc(value); }

function freshUi() {
  return {
    page: 'dashboard',
    selectedMonth: M.currentMonthKey(),
    monthPickerOpen: false,
    pickerYear: null,
    recordType: 'all',
    recordCategory: 'all',
    search: '',
    statsRange: 'thisMonth',
    statsModules: null,
    settingsTab: 'categories',
    categoryViewType: 'expense',
    onboardBudget: '',
    budgetFocus: null
  };
}

let state = M.createEmptyState(new Date());
let ui = freshUi();
let entryDraft = null;
let categoryDraft = null;
let accountDraft = null;
let confirmResolver = null;
let toastTimer = null;
let saveChain = Promise.resolve();
let appInfo = { version: '1.0.0', dataPath: '' };

// ============================================================
// 通用反馈与持久化
// ============================================================

function toast(message, type = 'success') {
  const root = $('#toast-root');
  if (!root) return;
  root.innerHTML = '';
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  const iconName = type === 'error' ? 'alertTriangle' : type === 'info' ? 'info' : 'circleCheck';
  el.innerHTML = `${icon(iconName, 17)}<span>${esc(message)}</span>`;
  root.appendChild(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 230);
  }, type === 'error' ? 3800 : 2700);
}

function setSaveIndicator(status) {
  const el = $('#save-indicator');
  if (!el) return;
  el.textContent = status === 'saving' ? '正在保存…' : status === 'saved' ? '已保存到本机' : '保存失败，请检查存储';
  const foot = el.closest('.sidebar-foot');
  if (foot) foot.dataset.state = status;
}

function persist() {
  const snapshot = M.clone(state);
  setSaveIndicator('saving');
  saveChain = saveChain.then(async () => {
    if (!window.ledger || !window.ledger.saveData) throw new Error('未连接到本机存储');
    const result = await window.ledger.saveData(snapshot);
    if (!result || !result.ok) throw new Error(result?.error || '写入失败');
    setSaveIndicator('saved');
  }).catch(error => {
    console.error('保存失败', error);
    setSaveIndicator('error');
    toast(`保存失败：${error.message || '无法写入本机'}`, 'error');
  });
  return saveChain;
}

function commit(options = {}) {
  renderApp(options);
  persist();
}

function gotoPage(page) {
  if (ui.page === page) return;
  ui.page = page;
  ui.monthPickerOpen = false;
  renderApp({ scrollTop: 0 });
}

// ============================================================
// 页面骨架
// ============================================================

function renderApp(options = {}) {
  const app = $('#app');
  if (!state.onboarded) {
    app.innerHTML = '';
    renderOnboarding();
    return;
  }
  $('#onboarding-root').innerHTML = '';
  const oldMain = $('#main');
  const keepScroll = options.scrollTop !== undefined ? options.scrollTop : (oldMain ? oldMain.scrollTop : 0);
  app.innerHTML = `<div class="window-drag" aria-hidden="true"></div>` + renderSidebar() + `<main class="main" id="main"><div class="content">${renderCurrentView()}</div></main>`;
  const main = $('#main');
  if (main) main.scrollTop = keepScroll;
  if (ui.page === 'settings' && ui.settingsTab === 'data') refreshDataInfo();
}

function renderSidebar() {
  const now = new Date();
  const month = M.currentMonthKey(now);
  const bi = M.budgetInfo(state, month, now);
  const navItems = [
    { id: 'dashboard', label: '概览', icon: 'grid' },
    { id: 'balance', label: '余额', icon: 'wallet' },
    { id: 'records', label: '明细', icon: 'list' },
    { id: 'stats', label: '统计', icon: 'chartPie' },
    { id: 'budget', label: '预算', icon: 'target' }
  ];
  let budgetWidget = '';
  if (bi.budget > 0) {
    const pct = Math.max(0, Math.round(bi.ratio * 100));
    budgetWidget = `<button type="button" class="sidebar-budget" data-action="goto-budget" title="查看预算详情">
      <div class="sb-budget-top"><span>${Number(month.slice(5))}月预算</span><b>${pct}%</b></div>
      <div class="sb-budget-amount ${bi.remaining < 0 ? 'is-over' : ''}"><strong>${M.formatYuan(Math.abs(bi.remaining))}</strong><span>${bi.remaining < 0 ? '已超支' : '剩余可用'}</span></div>
      <div class="progress tone-${bi.status}"><span style="width:${Math.min(100, pct)}%"></span></div>
    </button>`;
  } else {
    budgetWidget = `<button type="button" class="sidebar-budget" data-action="goto-budget" title="设置预算">
      <div class="sb-budget-top"><span>${Number(month.slice(5))}月预算</span></div>
      <div class="sidebar-budget-empty"><strong>给本月定个预算</strong><span>去设置 →</span></div>
    </button>`;
  }
  return `<aside class="sidebar">
    <div class="brand">${brandMark(40)}<div class="brand-text"><span class="brand-name">简记</span><span class="brand-sub">生活记账</span></div></div>
    <button type="button" class="btn btn-primary btn-add" data-action="open-entry" title="记一笔（Ctrl+N）">${icon('plus', 18)}<span>记一笔</span></button>
    <div class="nav-label">我的账本</div>
    <nav class="nav" aria-label="主导航">
      ${navItems.map(n => `<button type="button" class="nav-item ${ui.page === n.id ? 'active' : ''}" data-action="nav" data-page="${n.id}" ${ui.page === n.id ? 'aria-current="page"' : ''}>${icon(n.icon, 19)}<span>${n.label}</span></button>`).join('')}
    </nav>
    <div class="sidebar-spacer"></div>
    ${budgetWidget}
    <button type="button" class="nav-item nav-settings ${ui.page === 'settings' ? 'active' : ''}" data-action="nav" data-page="settings" ${ui.page === 'settings' ? 'aria-current="page"' : ''}>${icon('settings', 19)}<span>设置</span></button>
    <div class="sidebar-foot">${icon('shield', 13)}<span id="save-indicator">数据仅保存在本机</span></div>
  </aside>`;
}

function renderCurrentView() {
  switch (ui.page) {
    case 'balance': return renderBalance();
    case 'records': return renderRecords();
    case 'stats': return renderStats();
    case 'budget': return renderBudget();
    case 'settings': return renderSettings();
    default: return renderDashboard();
  }
}

function pageHead(title, subtitle, right = '') {
  return `<header class="page-head"><div><h1>${title}</h1><p>${subtitle}</p></div>${right ? `<div class="page-head-right">${right}</div>` : ''}</header>`;
}

function renderMonthControl() {
  const now = new Date();
  const current = M.currentMonthKey(now);
  const selected = ui.selectedMonth;
  const year = selected.slice(0, 4);
  const month = selected.slice(5, 7);
  const atMax = selected >= current;
  let popover = '';
  if (ui.monthPickerOpen) {
    if (!ui.pickerYear) ui.pickerYear = Number(year);
    const py = ui.pickerYear;
    const curYear = now.getFullYear();
    const cells = Array.from({ length: 12 }, (_, i) => {
      const key = `${py}-${String(i + 1).padStart(2, '0')}`;
      const disabled = key > current;
      return `<button type="button" class="pop-month ${key === selected ? 'active' : ''}" data-action="picker-pick-month" data-month="${key}" ${disabled ? 'disabled' : ''} ${key === selected ? 'aria-current="date"' : ''}>${i + 1}月</button>`;
    }).join('');
    popover = `<div class="month-popover" role="dialog" aria-label="选择月份">
      <div class="pop-year">
        <button type="button" class="icon-btn" data-action="picker-prev-year" aria-label="上一年" ${py <= 2000 ? 'disabled' : ''}>${icon('chevronLeft', 16)}</button>
        <strong>${py}年</strong>
        <button type="button" class="icon-btn" data-action="picker-next-year" aria-label="下一年" ${py >= curYear ? 'disabled' : ''}>${icon('chevronRight', 16)}</button>
      </div>
      <div class="pop-grid">${cells}</div>
    </div>`;
  }
  return `<div class="month-control">
    <button type="button" class="icon-btn" data-action="prev-month" aria-label="上个月" title="上个月">${icon('chevronLeft', 17)}</button>
    <button type="button" class="month-current" data-action="toggle-month-picker" aria-haspopup="dialog" aria-expanded="${ui.monthPickerOpen ? 'true' : 'false'}" title="选择月份">${icon('calendar', 15)}<span>${M.monthLabel(selected)}</span><span class="chev">${icon('chevronDown', 13)}</span></button>
    <button type="button" class="icon-btn" data-action="next-month" aria-label="下个月" title="下个月" ${atMax ? 'disabled' : ''}>${icon('chevronRight', 17)}</button>
    ${popover}
  </div>`;
}

function closeMonthPopoverUi() {
  ui.monthPickerOpen = false;
  const pop = $('.month-popover');
  if (pop) pop.remove();
  const btn = $('.month-current');
  if (btn) btn.setAttribute('aria-expanded', 'false');
  const root = $('#app');
  const main = $('#main');
  if (root && main && !root.contains(document.activeElement)) {
    // 让焦点回到触发按钮，方便继续用键盘操作
    const trigger = $('.month-current');
    if (trigger) trigger.focus({ preventScroll: true });
  }
}

// ============================================================
// 概览
// ============================================================

function greetingForNow() {
  const h = new Date().getHours();
  if (h < 5) return '夜深了';
  if (h < 11) return '早上好';
  if (h < 13) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

function hasDemoData() {
  return state.transactions.some(t => t.demo);
}

function demoBannerHTML() {
  if (!hasDemoData()) return '';
  return `<div class="demo-banner">${icon('sparkles', 17)}
    <div class="demo-text"><strong>正在查看示例账本</strong><span>这些是演示数据，用来感受统计与预算的效果。</span></div>
    <button type="button" class="btn btn-secondary btn-sm" data-action="clear-demo">${icon('trash', 14)} 清空示例数据</button>
  </div>`;
}

function donutHTML(rows, total, size, stroke, center) {
  const r = (size - stroke) / 2 - 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  let segments = '';
  if (total > 0) {
    segments = rows.map(row => {
      const fraction = row.amount / total;
      const length = fraction * c;
      const gap = rows.length > 1 ? Math.min(2.8, length * 0.22) : 0;
      const draw = Math.max(length - gap, 0.7);
      const seg = `<circle class="donut-seg" cx="${size / 2}" cy="${size / 2}" r="${r.toFixed(2)}" fill="none" stroke="${attr(row.category.color)}" stroke-width="${stroke}" stroke-dasharray="${draw.toFixed(2)} ${(c - draw).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}"><title>${esc(row.category.name)} · ${M.formatYuan(row.amount)} · ${Math.round(row.percent * 100)}%</title></circle>`;
      offset += length;
      return seg;
    }).join('');
  }
  const value = center?.value || '¥0.00';
  return `<div class="donut" style="width:${size}px;height:${size}px" role="img" aria-label="${attr(center?.aria || '支出分类占比')}">
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <circle class="donut-bg" cx="${size / 2}" cy="${size / 2}" r="${r.toFixed(2)}" fill="none" stroke-width="${stroke}"/>
      <g transform="rotate(-90 ${size / 2} ${size / 2})">${segments}</g>
    </svg>
    <div class="donut-center"><span>${esc(center?.title || '总支出')}</span><strong class="${value.length > 9 ? 'is-long' : ''}">${esc(value)}</strong>${center?.sub ? `<em>${esc(center.sub)}</em>` : ''}</div>
  </div>`;
}

function legendRowsHTML(rows, total, limit = null) {
  let display = rows;
  if (limit && rows.length > limit) {
    const top = rows.slice(0, limit - 1);
    const rest = rows.slice(limit - 1);
    const restAmount = rest.reduce((sum, r) => sum + r.amount, 0);
    display = [...top, {
      category: { name: `其余 ${rest.length} 个分类`, color: '#B8C6BC' },
      amount: restAmount,
      percent: total > 0 ? restAmount / total : 0
    }];
  }
  return display.map(row => `<div class="legend-row">
    <span class="legend-dot" style="--dot:${attr(row.category.color)}"></span>
    <span class="legend-name" title="${attr(row.category.name)}">${esc(row.category.name)}</span>
    <span class="legend-amount">${M.formatYuan(row.amount)}</span>
    <span class="legend-pct">${Math.round(row.percent * 100)}%</span>
  </div>`).join('');
}

function txRowHTML(t, { compact = false, showDate = false } = {}) {
  const cat = M.categoryById(state, t.categoryId);
  const acc = M.accountById(state, t.accountId);
  if (!cat) return '';
  const sign = t.type === 'expense' ? '-' : '+';
  const amountClass = t.type === 'expense' ? 'amount-expense' : 'amount-income';
  const meta = compact
    ? `${M.formatDateLabel(t.date)} ${M.formatTime(t.createdAt)}`
    : showDate
      ? `${M.formatDateShort(t.date)} ${M.formatTime(t.createdAt)} · ${esc(acc?.name || '未知账户')}`
      : `${esc(acc?.name || '未知账户')} · ${M.formatTime(t.createdAt)}`;
  return `<div class="tx-row" role="button" tabindex="0" data-action="open-entry" data-id="${attr(t.id)}" aria-label="编辑 ${M.formatDateWithWeekday(t.date)} ${attr(cat.name)} ${M.formatYuan(t.amountCents)}">
    <span class="tx-icon" style="--cat-color:${attr(cat.color)}">${icon(cat.icon, 18)}</span>
    <div class="tx-main">
      <div class="tx-title">${esc(cat.name)}</div>
      <div class="tx-note ${t.note ? '' : 'is-empty'}">${t.note ? esc(t.note) : '未填写备注'}</div>
    </div>
    <div class="tx-side">
      <span class="tx-amount ${amountClass}">${sign}¥${M.formatMoney(t.amountCents)}</span>
      <span class="tx-meta">${meta}</span>
    </div>
    <button type="button" class="icon-btn tx-edit" data-action="open-entry" data-id="${attr(t.id)}" title="编辑或删除这笔记录" aria-label="编辑这笔记录">${icon('edit', 15)}</button>
  </div>`;
}

function budgetStatusMeta(info) {
  if (info.status === 'over') return { tone: 'over', label: '已超出预算', foot: '已超支' };
  if (info.status === 'tight') return { tone: 'tight', label: '预算有些紧', foot: '注意节奏' };
  if (info.pace > 0.04) return { tone: 'good', label: '略快于时间进度', foot: '留意节奏' };
  return { tone: 'good', label: '节奏良好', foot: '保持节奏' };
}

function renderDashboard() {
  const now = new Date();
  const month = ui.selectedMonth;
  const current = M.currentMonthKey(now);
  const ms = M.monthSummary(state, month);
  const bi = M.budgetInfo(state, month, now);
  const bal = M.balanceStatus(state);
  const meta = budgetStatusMeta(bi);
  const elapsed = M.daysElapsedInMonth(month, now);
  const dailyAvg = elapsed > 0 ? Math.round(ms.expense / elapsed) : 0;
  const today = M.todaySummary(state, now);
  const scope = month === current ? '本月' : `${Number(month.slice(5))}月`;
  const [intPart, decPart] = M.formatMoney(ms.expense).split('.');
  const mr = M.monthRange(month);
  const breakdown = M.categoryBreakdown(state, { start: mr.start, effectiveEnd: mr.end }, null);
  const recent = M.sortTransactions(M.transactionsInMonth(state, month)).slice(0, 5);

  let budgetCard = '';
  if (bi.budget > 0) {
    const r = 50;
    const c = 2 * Math.PI * r;
    const ratio = Math.min(1, bi.ratio);
    const ringColor = bi.status === 'over' ? '#D56252' : bi.status === 'tight' ? '#D69A3D' : '#2F8D69';
    budgetCard = `<section class="card budget-glance" aria-label="本月预算概览">
      <div class="glance-head"><h3>本月预算</h3><button type="button" class="icon-btn small" data-action="open-budget-modal" title="调整预算" aria-label="调整预算">${icon('edit', 15)}</button></div>
      <div class="glance-body">
        <div class="budget-ring tone-${bi.status}">
          <svg viewBox="0 0 126 126" role="img" aria-label="预算已使用 ${Math.round(bi.ratio * 100)}%">
            <circle class="ring-track" cx="63" cy="63" r="${r}" fill="none" stroke-width="10"/>
            <circle class="ring-value" cx="63" cy="63" r="${r}" fill="none" stroke="${ringColor}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${(c * ratio).toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 63 63)"/>
          </svg>
          <div class="budget-ring-center"><strong>${Math.round(bi.ratio * 100)}%</strong><span>已用预算</span></div>
        </div>
        <div class="glance-info">
          <div class="glance-label">${bi.remaining >= 0 ? '剩余可用' : '已超出预算'}</div>
          <div class="glance-remain ${bi.remaining < 0 ? 'is-over' : ''}">${M.formatYuan(Math.abs(bi.remaining))}</div>
          <div class="glance-used">已用 <b>${M.formatYuan(bi.spent)}</b> / ${M.formatYuan(bi.budget)}</div>
        </div>
      </div>
      <div class="glance-foot">
        <span class="status-pill tone-${bi.tone}">${meta.label}</span>
        ${bi.daysLeft > 0 ? `<span class="glance-daily">日均可用 <b>${M.formatYuan(bi.dailyAvailable)}</b></span>` : '<span class="glance-daily">本月已结束</span>'}
      </div>
    </section>`;
  } else {
    budgetCard = `<section class="card budget-glance" aria-label="设置预算">
      <div class="glance-head"><h3>本月预算</h3></div>
      <div class="budget-empty">
        <span class="budget-empty-icon">${icon('target', 25)}</span>
        <h4>给这个月定个预算</h4>
        <p>不用很精确，先设一个让自己安心的数字。</p>
        <button type="button" class="btn btn-primary btn-sm" data-action="open-budget-modal">${icon('plus', 15)} 设置预算</button>
      </div>
    </section>`;
  }

  let compositionBody = '';
  if (breakdown.total > 0) {
    compositionBody = `<div class="donut-layout">
      ${donutHTML(breakdown.rows, breakdown.total, 132, 18, { title: '总支出', value: `${breakdown.count} 笔`, aria: `${M.monthLabel(month)}支出分类占比` })}
      <div class="donut-legend">${legendRowsHTML(breakdown.rows, breakdown.total, 5)}</div>
    </div>`;
  } else {
    compositionBody = `<div class="mini-empty">${icon('chartPie', 34)}<strong>这个月还没有支出</strong><span>记下第一笔后，就能看到钱都花在哪里。</span></div>`;
  }

  const recentBody = recent.length > 0
    ? `<div class="tx-list recent-list">${recent.map(t => txRowHTML(t, { compact: true })).join('')}</div>`
    : `<div class="empty-state compact"><span class="empty-art">${icon('leaf', 28)}</span><h3>这个月还没有记账</h3><p>从第一笔开始，慢慢看清生活的开销。</p><button type="button" class="btn btn-primary btn-sm" data-action="open-entry">${icon('plus', 15)} 记下第一笔</button></div>`;

  return `${pageHead(`${greetingForNow()}，今天也要好好生活`, `这是你 ${M.monthLabel(month)} 的生活账单`, renderMonthControl())}
    ${demoBannerHTML()}
    <div class="dashboard-top">
      <section class="hero-card" aria-label="${scope}收支概览">
        <span class="hero-deco">${icon('leaf', 112)}</span>
        <div class="hero-top"><span class="hero-label">${scope}支出</span>${bi.budget > 0 ? `<span class="hero-badge ${bi.status === 'over' ? 'is-over' : ''}">${bi.status === 'over' ? '已超出预算' : '预算内'} · ${Math.round(bi.ratio * 100)}%</span>` : ''}</div>
        <div class="hero-amount" aria-label="${scope}支出 ${M.formatYuan(ms.expense)}"><span class="hero-currency">¥</span><span class="hero-int">${intPart}</span><span class="hero-dec">.${decPart}</span></div>
        <div class="hero-sub">日均支出 ${M.formatYuan(dailyAvg)} · 已记录 ${ms.count} 笔</div>
        <div class="hero-metrics">
          <div class="hero-metric"><span>${scope}收入</span><strong>${M.formatYuan(ms.income)}</strong></div>
          <div class="hero-metric"><span>${scope}结余</span><strong>${M.formatSignedYuan(ms.balance)}</strong></div>
          <div class="hero-metric"><span>今日支出</span><strong>${M.formatYuan(today.expense)}</strong></div>
          <button type="button" class="hero-metric hero-metric-balance ${bal.calibrated ? '' : 'is-uncalibrated'}" data-action="open-balance-modal" title="${bal.calibrated ? `当前余额 ${M.formatSignedYuan(bal.current)}，点击重新校准` : '输入你现在实际可用的余额'}">
            <span>当前余额 ${icon('edit', 11)}</span>
            <strong title="${bal.calibrated ? M.formatSignedYuan(bal.current) : '点击校准'}">${bal.calibrated ? M.formatSignedYuan(bal.current) : '点击校准'}</strong>
          </button>
        </div>
      </section>
      ${budgetCard}
    </div>
    <div class="dashboard-bottom">
      <section class="card composition-card">
        <div class="section-head"><div><h3>支出构成</h3><div class="hint">${M.monthLabel(month)} · 按分类</div></div><button type="button" class="text-btn" data-action="nav" data-page="stats">查看统计 ${icon('arrowRight', 13)}</button></div>
        ${compositionBody}
      </section>
      <section class="card recent-card">
        <div class="section-head"><div><h3>最近记录</h3><div class="hint">最近记下的 ${recent.length} 笔收支</div></div><button type="button" class="text-btn" data-action="view-all-records">查看全部 ${icon('arrowRight', 13)}</button></div>
        ${recentBody}
      </section>
    </div>`;
}

// ============================================================
// 余额
// ============================================================

function balanceMomentLabel(anchor) {
  const d = M.parseDateKey(anchor.date);
  if (!d) return '';
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${M.formatTime(anchor.createdAt)}`;
}

function renderBalance() {
  const bal = M.balanceStatus(state);

  if (!bal.calibrated) {
    return `${pageHead('余额', '以你现在实际的余额为起点，之后的每一笔新收支都会自动增减它')}
      <section class="card balance-hero is-empty" aria-label="校准当前余额">
        <span class="balance-empty-art">${icon('wallet', 33)}</span>
        <div class="balance-empty-copy">
          <span class="eyebrow">当前余额</span>
          <h2>旧账再多，也能从现在重新对清</h2>
          <p>不用逐笔核对历史记录。把你现在实际可用的余额填进来，之后的收入会增加它，支出会减少它；历史流水、支出统计和预算都不会被改动。</p>
        </div>
        <button type="button" class="btn btn-primary" data-action="open-balance-modal">${icon('edit', 17)} 输入当前余额</button>
      </section>
      <div class="section-title-row"><div><h2 class="section-title">余额校准是怎么工作的</h2><p class="section-sub">只需校准一次，之后自动计算</p></div></div>
      <div class="balance-guide-grid">
        <article class="card balance-guide">
          <span class="guide-step">01</span>
          <span class="balance-guide-icon tint-wallet">${icon('wallet', 22)}</span>
          <h3>输入实际余额</h3>
          <p>把银行卡、微信、支付宝、现金等现在实际可用的余额合计填入，一步建立新的余额起点。</p>
        </article>
        <article class="card balance-guide">
          <span class="guide-step">02</span>
          <span class="balance-guide-icon tint-income">${icon('trendingUp', 22)}</span>
          <h3>新收支自动增减</h3>
          <p>校准后新记的支出会减少当前余额，收入会增加当前余额，不需要再自己手动加减。</p>
        </article>
        <article class="card balance-guide">
          <span class="guide-step">03</span>
          <span class="balance-guide-icon tint-blue">${icon('shield', 22)}</span>
          <h3>历史账目原样保留</h3>
          <p>已有的流水、统计和预算都不会被修改；补记更早日期的旧账，也不会重复扣减已经校准的余额。</p>
        </article>
      </div>`;
  }

  const date = M.parseDateKey(bal.anchor.date);
  const anchorShort = date ? `${date.getMonth() + 1}月${date.getDate()}日` : bal.anchor.date;
  const visible = bal.affecting.slice(0, 8);
  const list = visible.length > 0
    ? `<div class="card records-card balance-tx-card">
        <div class="tx-list">${visible.map(t => txRowHTML(t, { showDate: true })).join('')}</div>
        ${bal.affecting.length > visible.length ? `<div class="balance-list-more">仅显示最近 ${visible.length} 笔，共 ${bal.affecting.length} 笔</div>` : ''}
      </div>`
    : `<div class="card"><div class="empty-state compact"><span class="empty-art">${icon('wallet', 29)}</span><h3>校准后还没有新的收支</h3><p>接下来新记的支出会减少当前余额，收入会增加当前余额。</p><button type="button" class="btn btn-primary btn-sm" data-action="open-entry">${icon('plus', 15)} 记一笔</button></div></div>`;

  return `${pageHead('余额', '当前余额 = 上次校准的实际余额 + 校准后的收入 − 校准后的支出')}
    <section class="card balance-hero ${bal.current < 0 ? 'is-negative' : ''}" aria-label="当前余额">
      <div class="balance-hero-top">
        <div>
          <span class="eyebrow">当前余额</span>
          <div class="balance-total">${M.formatSignedYuan(bal.current)}</div>
          <div class="balance-updated">${icon('refresh', 13)} 上次校准：${esc(balanceMomentLabel(bal.anchor))} · 起点余额 ${M.formatSignedYuan(bal.base)}</div>
        </div>
        <button type="button" class="btn btn-secondary" data-action="open-balance-modal">${icon('edit', 16)} 重新校准余额</button>
      </div>
      <div class="balance-equation" aria-label="余额计算过程">
        <div class="balance-term">
          <span>校准起点</span>
          <strong>${M.formatSignedYuan(bal.base)}</strong>
          <em>${esc(anchorShort)} 的实际余额</em>
        </div>
        <span class="balance-op" aria-hidden="true">+</span>
        <div class="balance-term">
          <span>校准后收入</span>
          <strong class="amount-income">+${M.formatYuan(bal.incomeSince)}</strong>
          <em>${bal.incomeCount} 笔</em>
        </div>
        <span class="balance-op" aria-hidden="true">−</span>
        <div class="balance-term">
          <span>校准后支出</span>
          <strong class="amount-expense">−${M.formatYuan(bal.expenseSince)}</strong>
          <em>${bal.expenseCount} 笔</em>
        </div>
        <span class="balance-op" aria-hidden="true">=</span>
        <div class="balance-term balance-result">
          <span>当前余额</span>
          <strong class="${bal.current < 0 ? 'is-negative' : ''}">${M.formatSignedYuan(bal.current)}</strong>
          <em>随新收支自动更新</em>
        </div>
      </div>
      <div class="balance-tip">${icon('info', 15)}<span>校准只改变余额的计算起点：校准日之后，以及校准当天在此之后新记的收支会自动计入；补记更早日期的旧账不会影响当前余额。历史流水、统计和预算保持原样。</span></div>
    </section>
    <div class="section-title-row">
      <div><h2 class="section-title">影响当前余额的收支</h2><p class="section-sub">校准后新记入 ${bal.count} 笔 · 收入 +${M.formatYuan(bal.incomeSince)} / 支出 −${M.formatYuan(bal.expenseSince)}</p></div>
      <button type="button" class="text-btn" data-action="nav" data-page="records">查看全部明细 ${icon('arrowRight', 13)}</button>
    </div>
    ${list}`;
}

// ============================================================
// 明细
// ============================================================

function getRecordsData() {
  let category = ui.recordCategory;
  if (category !== 'all') {
    const c = M.categoryById(state, category);
    if (!c || (ui.recordType !== 'all' && c.type !== ui.recordType)) {
      category = 'all';
      ui.recordCategory = 'all';
    }
  }
  const txList = M.filterTransactions(state, {
    monthKey: ui.selectedMonth,
    type: ui.recordType,
    categoryId: category,
    search: ui.search
  });
  const groups = M.groupByDate(txList);
  const active = ui.recordType !== 'all' || ui.recordCategory !== 'all' || ui.search.trim() !== '';
  return { txList, groups, active };
}

function renderRecordsResults({ txList, groups, active }) {
  if (groups.length === 0) {
    if (active) {
      return `<div class="card"><div class="empty-state"><span class="empty-art">${icon('search', 28)}</span><h3>没有找到符合条件的记录</h3><p>试试换一个关键词，或者放宽收支类型和分类条件。</p><button type="button" class="btn btn-secondary btn-sm" data-action="clear-record-filters">重置筛选</button></div></div>`;
    }
    return `<div class="card"><div class="empty-state"><span class="empty-art">${icon('note', 28)}</span><h3>${M.monthLabel(ui.selectedMonth)}还没有记账</h3><p>把日常的小开销记下来，月底回看时会清晰很多。</p><button type="button" class="btn btn-primary btn-sm" data-action="open-entry">${icon('plus', 15)} 记一笔</button></div></div>`;
  }
  const today = M.todayKey();
  return `<div class="card records-card">${groups.map(group => {
    const d = M.parseDateKey(group.date);
    const dateText = d ? `${d.getMonth() + 1}月${d.getDate()}日 ${M.WEEKDAYS[d.getDay()]}` : group.date;
    const totals = [];
    if (group.expense > 0) totals.push(`<span class="expense">支出 <b>${M.formatYuan(group.expense)}</b></span>`);
    if (group.income > 0) totals.push(`<span class="income">收入 <b>${M.formatYuan(group.income)}</b></span>`);
    return `<section class="day-group">
      <div class="day-head"><div class="day-date-wrap"><span class="day-date">${dateText}</span>${group.date === today ? '<span class="day-chip">今天</span>' : ''}</div><div class="day-totals">${totals.join('')}</div></div>
      <div class="tx-list">${group.items.map(t => txRowHTML(t)).join('')}</div>
    </section>`;
  }).join('')}</div>`;
}

function updateRecordsResults() {
  const data = getRecordsData();
  const wrap = $('#records-results');
  if (wrap) wrap.innerHTML = renderRecordsResults(data);
  const fr = $('#filter-result');
  if (fr) fr.textContent = data.active ? `筛选到 ${data.txList.length} 笔` : '';
  const sc = $('#search-clear');
  if (sc) sc.hidden = !ui.search;
}

function renderRecords() {
  const ms = M.monthSummary(state, ui.selectedMonth);
  const data = getRecordsData();
  const monthNum = Number(ui.selectedMonth.slice(5));
  const type = ui.recordType;
  const catList = type === 'expense' ? M.expenseCategories(state) : type === 'income' ? M.incomeCategories(state) : state.categories;
  let options = `<option value="all" ${ui.recordCategory === 'all' ? 'selected' : ''}>全部分类</option>`;
  if (type === 'all') {
    const ex = catList.filter(c => c.type === 'expense');
    const inc = catList.filter(c => c.type === 'income');
    options += `<optgroup label="支出分类">${ex.map(c => `<option value="${attr(c.id)}" ${ui.recordCategory === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>`;
    options += `<optgroup label="收入分类">${inc.map(c => `<option value="${attr(c.id)}" ${ui.recordCategory === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>`;
  } else {
    options = `<option value="all" ${ui.recordCategory === 'all' ? 'selected' : ''}>全部分类</option>` + catList.map(c => `<option value="${attr(c.id)}" ${ui.recordCategory === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  }
  return `${pageHead('收支明细', '每一笔都清清楚楚，随时可以回看和修改', renderMonthControl())}
    <section class="card records-toolbar" aria-label="筛选和汇总">
      <div class="summary-row">
        <div class="summary-item"><span>${monthNum}月支出</span><strong class="expense">${M.formatYuan(ms.expense)}</strong></div>
        <div class="summary-item"><span>${monthNum}月收入</span><strong class="income">${M.formatYuan(ms.income)}</strong></div>
        <div class="summary-item"><span>${monthNum}月结余</span><strong>${M.formatSignedYuan(ms.balance)}</strong></div>
      </div>
      <div class="filters-row">
        <div class="search-box">${icon('search', 16)}
          <input id="record-search" type="search" placeholder="搜索备注、分类或账户" aria-label="搜索记录" value="${attr(ui.search)}" autocomplete="off" spellcheck="false">
          <button type="button" class="search-clear" id="search-clear" data-action="clear-search" aria-label="清除搜索" title="清除搜索" ${ui.search ? '' : 'hidden'}>${icon('close', 13)}</button>
        </div>
        <div class="segmented" role="group" aria-label="收支类型">
          <button type="button" data-action="select-record-type" data-type="all" aria-pressed="${type === 'all'}">全部</button>
          <button type="button" data-action="select-record-type" data-type="expense" aria-pressed="${type === 'expense'}">支出</button>
          <button type="button" data-action="select-record-type" data-type="income" aria-pressed="${type === 'income'}">收入</button>
        </div>
        <label class="filter-select">
          <select id="record-category-select" aria-label="按分类筛选">${options}</select>${icon('chevronDown', 14)}
        </label>
        ${data.active ? `<button type="button" class="text-btn muted" data-action="clear-record-filters">${icon('refresh', 13)} 重置</button>` : ''}
        <span class="filter-result" id="filter-result">${data.active ? `筛选到 ${data.txList.length} 笔` : ''}</span>
      </div>
    </section>
    <div id="records-results">${renderRecordsResults(data)}</div>`;
}

// ============================================================
// 统计
// ============================================================

function formatAxisTick(cents) {
  const yuan = cents / 100;
  if (yuan >= 100000000) return `¥${(yuan / 100000000).toFixed(1).replace(/\.0$/, '')}亿`;
  if (yuan >= 10000) return `¥${(yuan / 10000).toFixed(1).replace(/\.0$/, '')}万`;
  const rounded = Math.round(yuan);
  return `¥${rounded.toLocaleString('zh-CN')}`;
}

function niceAxisMax(value, intervals = 4) {
  if (!Number.isFinite(value) || value <= 0) return intervals;
  const rawStep = value / intervals;
  const exp = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const f = rawStep / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * exp * intervals;
}

function trendChartHTML(series, range, selectedCount) {
  const total = series.reduce((sum, b) => sum + b.amount, 0);
  if (total <= 0 || series.length === 0) {
    return `<div class="chart-empty"><div class="chart-empty-bars"><i></i><i></i><i></i><i></i><i></i></div><span>${selectedCount === 0 ? '还没有选择统计模块，请在下方勾选想分析的分类。' : '这段时间还没有支出记录'}</span></div>`;
  }
  const W = 560, H = 232, left = 47, right = 10, top = 14, bottom = 27;
  const plotW = W - left - right;
  const plotH = H - top - bottom;
  const maxValue = Math.max(...series.map(b => b.amount));
  const maxIndex = series.findIndex(b => b.amount === maxValue);
  const ticks = 4;
  const axisMax = niceAxisMax(maxValue, ticks);
  const slot = plotW / series.length;
  const barW = Math.max(4, Math.min(range.granularity === 'day' ? 17 : 44, slot * 0.54));
  let grid = '';
  for (let i = 0; i <= ticks; i++) {
    const val = axisMax * i / ticks;
    const y = top + plotH - (plotH * i / ticks);
    grid += `<line x1="${left}" y1="${y.toFixed(1)}" x2="${W - right}" y2="${y.toFixed(1)}" stroke="${i === 0 ? '#DDE6DD' : '#ECF1EC'}" stroke-width="1" ${i === 0 ? '' : 'stroke-dasharray="3 4"'}/>`;
    grid += `<text x="${left - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-size="10.5" fill="#8F9D94" font-family="Segoe UI, Microsoft YaHei UI, sans-serif">${formatAxisTick(val)}</text>`;
  }
  const last = series.length - 1;
  let bars = '';
  let xLabels = '';
  series.forEach((bucket, i) => {
    const cx = left + slot * i + slot / 2;
    if (bucket.amount > 0) {
      const h = Math.max(2, (bucket.amount / axisMax) * plotH);
      const y = top + plotH - h;
      const rx = Math.min(5, barW / 2);
      const fill = i === maxIndex ? '#2F8060' : '#9ECDB5';
      bars += `<g class="bar-group"><rect class="bar-rect" x="${(cx - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx}" fill="${fill}"><title>${esc(bucket.fullLabel)} · 支出 ${M.formatYuan(bucket.amount)} · ${bucket.count} 笔</title></rect></g>`;
    }
    let showLabel = false;
    if (range.granularity === 'day') {
      showLabel = bucket.day === 1 || bucket.day % 5 === 0 || i === last;
    } else {
      showLabel = true;
    }
    if (showLabel) {
      const anchor = i === 0 && range.granularity === 'month' ? 'start' : i === last && range.granularity === 'month' ? 'end' : 'middle';
      const labelX = anchor === 'start' ? left + 2 : anchor === 'end' ? W - right - 2 : cx;
      xLabels += `<text x="${labelX.toFixed(1)}" y="${H - 7}" text-anchor="${anchor}" font-size="10.5" fill="#8F9D94" font-family="Segoe UI, Microsoft YaHei UI, sans-serif">${esc(bucket.axisLabel)}</text>`;
    }
  });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="支出趋势柱状图，最高一笔柱形为深绿色">${grid}${bars}${xLabels}</svg>`;
}

function renderStats() {
  const now = new Date();
  const range = M.getStatsRange(ui.statsRange, now);
  const expCats = M.expenseCategories(state);
  const selectedIds = M.normalizeSelectedIds(ui.statsModules, expCats);
  const selectedSet = new Set(selectedIds);
  const breakdown = M.categoryBreakdown(state, range, ui.statsModules);
  const series = M.trendSeries(state, range, ui.statsModules);
  const ins = M.computeInsights(state, range, ui.statsModules, now);
  const allSelected = selectedIds.length === expCats.length;
  const rangeTabs = [['thisMonth', '本月'], ['lastMonth', '上月'], ['last3Months', '近3月'], ['year', '本年']];
  const tabs = `<div class="segmented range-tabs" role="group" aria-label="统计区间">${rangeTabs.map(([key, label]) => `<button type="button" data-action="stats-range" data-range="${key}" aria-pressed="${ui.statsRange === key}">${label}</button>`).join('')}</div>`;

  const chips = expCats.map(c => {
    const on = selectedSet.has(c.id);
    return `<button type="button" class="module-chip" data-action="toggle-module" data-id="${attr(c.id)}" aria-pressed="${on}" style="--cat-color:${attr(c.color)}" title="${on ? '点击从统计中排除' : '点击加入统计'}：${attr(c.name)}">${icon('check', 13, 'chip-check')}<span class="chip-dot"></span><span>${esc(c.name)}</span></button>`;
  }).join('');

  const donutCenter = { title: '总支出', value: `¥${M.formatMoney(breakdown.total)}`, sub: `${breakdown.count} 笔`, aria: `${range.label}所选模块支出占比` };
  let legend = '';
  if (breakdown.total > 0) {
    legend = breakdown.rows.map(row => `<div class="legend-row">
      <span class="legend-dot" style="--dot:${attr(row.category.color)}"></span>
      <span class="legend-name" title="${attr(row.category.name)}">${esc(row.category.name)}</span>
      <span class="legend-amount">${M.formatYuan(row.amount)}</span>
      <span class="legend-pct">${Math.round(row.percent * 100)}%</span>
    </div>`).join('');
  } else {
    const noneSelected = selectedIds.length === 0;
    legend = `<div class="legend-empty"><strong>${noneSelected ? '还没有选择统计模块' : '这段区间还没有支出'}</strong><span>${noneSelected ? '至少勾选一个分类模块，才能生成图表与洞察。' : '换个时间区间看看，或者记下一笔新的支出。'}</span></div>`;
  }

  let trendNote = '';
  if (range.key === 'thisMonth' && selectedIds.length > 0) {
    const bi = M.budgetInfo(state, M.currentMonthKey(now), now);
    if (bi.budget > 0) {
      const timePct = Math.round(bi.elapsed / bi.totalDays * 100);
      const spendPct = Math.round(bi.ratio * 100);
      let tail = '节奏刚刚好，继续保持。';
      if (bi.pace > 0.05) tail = '花得比时间稍快一点，接下来可以多留意非必要开销。';
      else if (bi.pace < -0.05) tail = '节奏很稳，比时间进度更从容。';
      trendNote = `本月已过 <b>${timePct}%</b> 的时间，支出进度为 <b>${spendPct}%</b>。${tail}`;
    } else {
      trendNote = `本月已过 <b>${Math.round(bi.elapsed / bi.totalDays * 100)}%</b> 的时间，目前共记录 <b>${ins.count}</b> 笔支出。设置预算后，还可以在这里对照支出节奏。`;
    }
  } else if (selectedIds.length > 0) {
    trendNote = ins.count > 0
      ? `这段区间共记录 <b>${ins.count}</b> 笔支出，笔均 <b>${M.formatYuan(ins.averagePerTx)}</b>，日均 <b>${M.formatYuan(ins.averagePerDay)}</b>。`
      : '这段时间还没有支出记录，换个区间看看，或从今天开始记一笔。';
  } else {
    trendNote = '请先在「统计模块」里勾选你想分析的分类。';
  }

  const top = ins.top;
  const biggest = ins.biggest;
  const insights = `<div class="insights-grid">
    <article class="card insight-card">
      <span class="insight-icon tint-terracotta">${icon('award', 21)}</span>
      <div class="insight-main"><div class="insight-label">花钱最多的模块</div><div class="insight-value">${top ? esc(top.category.name) : '暂无数据'}</div><div class="insight-sub">${top ? `${M.formatYuan(top.amount)} · 占总支出的 ${Math.round(top.percent * 100)}%` : '所选模块在区间内暂无支出'}</div></div>
    </article>
    <article class="card insight-card">
      <span class="insight-icon tint-gold">${icon('flame', 21)}</span>
      <div class="insight-main"><div class="insight-label">最大的一笔</div><div class="insight-value tnum">${biggest ? M.formatYuan(biggest.amountCents) : '—'}</div><div class="insight-sub" title="${biggest ? attr(`${biggest.category?.name || ''}${biggest.note ? ' · ' + biggest.note : ''} · ${M.formatDateShort(biggest.date)}`) : ''}">${biggest ? `${esc(biggest.category?.name || '')} · ${M.formatDateShort(biggest.date)}${biggest.note ? ' · ' + esc(biggest.note) : ''}` : '所选区间暂无支出'}</div></div>
    </article>
    <article class="card insight-card">
      <span class="insight-icon tint-blue">${icon('calendar', 21)}</span>
      <div class="insight-main"><div class="insight-label">日均支出</div><div class="insight-value tnum">${ins.total > 0 ? M.formatYuan(ins.averagePerDay) : '—'}</div><div class="insight-sub">${ins.total > 0 ? `按统计区间已过的 ${ins.days} 天计算` : '所选区间暂无支出'}</div></div>
    </article>
  </div>`;

  return `${pageHead('支出统计', '看见钱花在哪里，把预算留给真正重要的事', tabs)}
    <section class="card modules-card" aria-label="统计模块">
      <div class="modules-head">
        <div><h3>统计模块</h3><p>勾选想分析的支出分类，图表和洞察会立即更新</p></div>
        <div class="modules-count"><span>已选 <b>${selectedIds.length}</b> / ${expCats.length} 个模块</span><button type="button" class="text-btn" data-action="stats-select-all" ${ui.statsModules === null ? 'disabled' : ''}>${icon('check', 13)} 全选</button></div>
      </div>
      <div class="module-chips">${chips}</div>
    </section>
    <div class="stats-grid">
      <section class="card stats-composition">
        <div class="section-head"><div><h3>支出构成</h3><div class="hint">${esc(range.label)} · 按所选模块</div></div></div>
        <div class="stats-donut-wrap">${donutHTML(breakdown.rows, breakdown.total, 198, 24, donutCenter)}</div>
        <div class="legend-list" aria-label="各分类支出明细">${legend}</div>
      </section>
      <section class="card stats-trend">
        <div class="trend-head"><div class="section-head"><div><h3>支出趋势</h3><div class="hint">${range.granularity === 'day' ? '按日汇总' : '按月汇总'} · 深绿色为最高值</div></div></div><span class="period-pill">${esc(range.label)}</span></div>
        <div class="trend-meta">
          <div><span>区间支出</span><strong>${M.formatYuan(ins.total)}</strong></div>
          <div><span>日均支出</span><strong>${M.formatYuan(ins.averagePerDay)}</strong></div>
          <div class="meta-sub"><span>共 ${ins.count} 笔 · 笔均</span><strong>${M.formatYuan(ins.averagePerTx)}</strong></div>
        </div>
        <div class="chart-wrap">${trendChartHTML(series, range, selectedIds.length)}</div>
        <div class="trend-note">${icon('lightbulb', 15)}<span>${trendNote}</span></div>
      </section>
    </div>
    ${insights}`;
}

// ============================================================
// 预算
// ============================================================

function renderBudget() {
  const now = new Date();
  const month = M.currentMonthKey(now);
  const monthNum = Number(month.slice(5));
  const bi = M.budgetInfo(state, month, now);
  const meta = budgetStatusMeta(bi);
  const expCats = M.expenseCategories(state);
  const spentMap = new Map();
  for (const t of state.transactions) {
    if (t.type === 'expense' && t.date.startsWith(month + '-')) {
      spentMap.set(t.categoryId, (spentMap.get(t.categoryId) || 0) + t.amountCents);
    }
  }
  const budgeted = expCats.filter(c => c.budget > 0);
  const unallocated = expCats.filter(c => !(c.budget > 0));
  const budgetedSum = budgeted.reduce((sum, c) => sum + c.budget, 0);

  let hero = '';
  if (bi.budget > 0) {
    const pct = Math.min(100, (bi.ratio * 100));
    const remainTone = bi.remaining < 0 ? 'over' : bi.status === 'tight' ? 'warn' : 'accent';
    const footText = bi.status === 'over' ? `已超出预算 ${M.formatYuan(Math.abs(bi.remaining))}` : bi.status === 'tight' ? `已用 ${Math.round(bi.ratio * 100)}%，留意节奏` : `已用 ${Math.round(bi.ratio * 100)}%，${meta.label}`;
    hero = `<section class="card budget-hero" aria-label="每月总预算">
      <div class="budget-hero-top">
        <div><span class="eyebrow">每月总预算 · ${M.monthLabel(month)}</span><div class="budget-total">${M.formatYuan(bi.budget)}</div></div>
        <button type="button" class="btn btn-secondary btn-sm" data-action="open-budget-modal">${icon('edit', 15)} 调整预算</button>
      </div>
      <div class="budget-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, Math.round(bi.ratio * 100))}" aria-label="本月预算已使用比例"><span class="tone-${bi.status}" style="width:${Math.min(100, Math.max(0, bi.ratio * 100)).toFixed(1)}%"></span></div>
      <div class="budget-bar-labels"><span>已使用 ${M.formatYuan(bi.spent)}（${Math.round(bi.ratio * 100)}%）</span><span>${bi.remaining >= 0 ? `还剩 ${M.formatYuan(bi.remaining)}` : `已超支 ${M.formatYuan(-bi.remaining)}`}</span></div>
      <div class="budget-stats">
        <div class="budget-stat"><span>${monthNum}月已支出</span><strong>${M.formatYuan(bi.spent)}</strong><em>共 ${M.monthSummary(state, month).expenseCount} 笔日常开销</em></div>
        <div class="budget-stat"><span>${bi.remaining >= 0 ? '剩余可用' : '已超出预算'}</span><strong class="${remainTone}">${M.formatYuan(Math.abs(bi.remaining))}</strong><em>${footText}</em></div>
        <div class="budget-stat"><span>日均可用</span><strong>${M.formatYuan(bi.dailyAvailable)}</strong><em>${bi.daysLeft > 0 ? `${monthNum}月还剩 ${bi.daysLeft} 天` : `${monthNum}月已结束`}</em></div>
      </div>
    </section>`;
  } else {
    hero = `<section class="card budget-hero is-empty" aria-label="设置预算">
      <span class="budget-empty-art">${icon('target', 31)}</span>
      <div class="budget-empty-copy"><span class="eyebrow">每月总预算</span><h2>给每个月，定一个安心的上限</h2><p>预算不是限制生活，而是让每一笔花费更有方向。先设一个总数，再按需分配到餐饮、购物、交通等分类，超支时一眼就能看见。</p></div>
      <button type="button" class="btn btn-primary" data-action="open-budget-modal">${icon('target', 17)} 设置每月预算</button>
    </section>`;
  }

  let list;
  if (budgeted.length === 0) {
    list = `<div class="card"><div class="empty-state"><span class="empty-art">${icon('piggyBank', 29)}</span><h3>还没有设置分类预算</h3><p>给餐饮、购物、交通等分类分别设一个额度，就能清楚知道哪一类快花超了。</p><button type="button" class="btn btn-primary btn-sm" data-action="open-budget-modal">${icon('plus', 15)} 设置分类预算</button></div></div>`;
  } else {
    const rows = budgeted.map(c => {
      const spent = spentMap.get(c.id) || 0;
      const ratio = spent / c.budget;
      const over = spent > c.budget;
      const warn = !over && ratio >= 0.9;
      const remain = c.budget - spent;
      return `<div class="budget-row">
        <span class="cat-icon" style="--cat-color:${attr(c.color)}">${icon(c.icon, 19)}</span>
        <div class="budget-row-name" title="${attr(c.name)}">${esc(c.name)}</div>
        <div class="budget-row-progress">
          <div class="budget-row-bar"><span class="${over ? 'is-over' : ''}" style="width:${Math.min(100, Math.max(0, ratio * 100)).toFixed(1)}%;--cat-color:${attr(c.color)}"></span></div>
          <div class="budget-row-nums">已用 <b>${M.formatYuan(spent)}</b> / ${M.formatYuan(c.budget)}</div>
        </div>
        <div class="budget-row-status ${over ? 'is-over' : warn ? 'is-warn' : ''}"><strong>${over ? `超支 ${M.formatYuan(-remain)}` : `还剩 ${M.formatYuan(remain)}`}</strong><span>已用 ${Math.round(ratio * 100)}%</span></div>
        <button type="button" class="icon-btn small" data-action="open-budget-modal" data-cat="${attr(c.id)}" title="调整「${attr(c.name)}」的预算" aria-label="调整${attr(c.name)}预算">${icon('edit', 15)}</button>
      </div>`;
    }).join('');
    const unalloc = unallocated.length > 0 ? `<div class="unallocated-row"><span class="unallocated-label">未设预算的分类</span><div class="unallocated-chips">${unallocated.map(c => `<button type="button" class="unallocated-chip" data-action="open-budget-modal" data-cat="${attr(c.id)}" title="为${attr(c.name)}设置预算">+ ${esc(c.name)}</button>`).join('')}</div></div>` : '';
    list = `<div class="card category-budget-card">${rows}${unalloc}</div>`;
  }

  const subtitleParts = [`已设置 ${budgeted.length} 个分类`, `分类预算合计 ${M.formatYuan(budgetedSum)}`];
  if (bi.budget > 0 && budgetedSum > bi.budget) subtitleParts.push('高于总预算');
  const subtitle = budgeted.length > 0 ? subtitleParts.join(' · ') : '把总预算拆到具体分类，更容易发现哪里花超了';

  return `${pageHead('预算管理', '给每一类支出留好位置，花钱更有分寸', `<span class="budget-month-chip">${icon('calendar', 15)} ${M.monthLabel(month)}</span>`)}
    ${hero}
    <div class="section-title-row"><div><h2 class="section-title">分类预算</h2><p class="section-sub">${subtitle}</p></div>${budgeted.length > 0 ? `<button type="button" class="text-btn" data-action="open-budget-modal">管理分类预算 ${icon('arrowRight', 13)}</button>` : ''}</div>
    ${list}`;
}

// ============================================================
// 设置
// ============================================================

function renderSettings() {
  const tabs = [['categories', '分类管理', 'list'], ['accounts', '账户管理', 'wallet'], ['data', '数据管理', 'shield']];
  const tabBar = `<div class="segmented settings-tabs" role="tablist" aria-label="设置分类">${tabs.map(([id, label, ic]) => `<button type="button" role="tab" aria-selected="${ui.settingsTab === id}" aria-pressed="${ui.settingsTab === id}" data-action="settings-tab" data-tab="${id}">${icon(ic, 15)} ${label}</button>`).join('')}</div>`;
  let body = '';
  if (ui.settingsTab === 'accounts') body = renderAccountsSettings();
  else if (ui.settingsTab === 'data') body = renderDataSettings();
  else body = renderCategoriesSettings();
  return `${pageHead('设置', '把分类、账户和账本数据，都调成你喜欢的样子')}${tabBar}${body}`;
}

function renderCategoriesSettings() {
  const type = ui.categoryViewType === 'income' ? 'income' : 'expense';
  const list = type === 'expense' ? M.expenseCategories(state) : M.incomeCategories(state);
  const items = list.map(c => {
    const count = state.transactions.filter(t => t.categoryId === c.id).length;
    let sub;
    if (c.type === 'expense') sub = c.budget > 0 ? `每月预算 ${M.formatYuan(c.budget)} · ${count} 笔记录` : `支出分类 · 未设预算 · ${count} 笔记录`;
    else sub = `收入分类 · ${count} 笔记录`;
    return `<div class="category-item">
      <span class="cat-icon" style="--cat-color:${attr(c.color)}">${icon(c.icon, 19)}</span>
      <div class="item-text"><strong title="${attr(c.name)}">${esc(c.name)}</strong><span title="${attr(sub)}">${sub}</span></div>
      <div class="item-actions">
        <button type="button" class="icon-btn small" data-action="open-category-modal" data-id="${attr(c.id)}" title="编辑「${attr(c.name)}」" aria-label="编辑分类${attr(c.name)}">${icon('edit', 15)}</button>
        <button type="button" class="icon-btn small danger" data-action="delete-category" data-id="${attr(c.id)}" title="删除「${attr(c.name)}」" aria-label="删除分类${attr(c.name)}">${icon('trash', 15)}</button>
      </div>
    </div>`;
  }).join('');
  return `<section class="card settings-card">
    <div class="settings-card-head">
      <div><h3>分类管理</h3><p>分类的名称、图标、颜色和每月预算都可以自定义，让账本贴合你的生活方式。</p></div>
      <div class="head-actions">
        <div class="segmented compact" role="group" aria-label="分类类型">
          <button type="button" data-action="category-type-view" data-type="expense" aria-pressed="${type === 'expense'}">支出分类</button>
          <button type="button" data-action="category-type-view" data-type="income" aria-pressed="${type === 'income'}">收入分类</button>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-action="open-category-modal">${icon('plus', 15)} 新建分类</button>
      </div>
    </div>
    <div class="category-grid">${items}</div>
  </section>`;
}

function renderAccountsSettings() {
  const items = state.accounts.map(a => {
    const count = state.transactions.filter(t => t.accountId === a.id).length;
    return `<div class="account-item">
      <span class="account-avatar" style="--account-color:${attr(a.color)}">${esc(a.name.trim().slice(0, 1) || '账')}</span>
      <div class="item-text"><strong title="${attr(a.name)}">${esc(a.name)}</strong><span>支付账户 · ${count} 笔记录</span></div>
      <div class="item-actions">
        <button type="button" class="icon-btn small" data-action="open-account-modal" data-id="${attr(a.id)}" title="编辑「${attr(a.name)}」" aria-label="编辑账户${attr(a.name)}">${icon('edit', 15)}</button>
        <button type="button" class="icon-btn small danger" data-action="delete-account" data-id="${attr(a.id)}" title="删除「${attr(a.name)}」" aria-label="删除账户${attr(a.name)}">${icon('trash', 15)}</button>
      </div>
    </div>`;
  }).join('');
  return `<section class="card settings-card">
    <div class="settings-card-head">
      <div><h3>支付账户</h3><p>记录每一笔钱从哪里支出或收入，例如微信支付、支付宝、银行卡与现金。名称和颜色都可以修改。</p></div>
      <div class="head-actions"><button type="button" class="btn btn-primary btn-sm" data-action="open-account-modal">${icon('plus', 15)} 新建账户</button></div>
    </div>
    <div class="account-grid">${items}</div>
  </section>`;
}

function renderDataSettings() {
  const demoMode = hasDemoData();
  return `<div class="data-grid">
    <section class="card data-card">
      <div class="settings-card-head"><div><h3>备份与导出</h3><p>把账本握在自己手里。定期导出备份，换电脑时也能恢复。</p></div></div>
      <div class="data-action-list">
        <div class="data-action-row"><span class="da-icon">${icon('download', 18)}</span><div class="da-text"><strong>完整备份（JSON）</strong><span>包含流水、分类、账户和预算设置，用于恢复整个账本</span></div><button type="button" class="btn btn-secondary btn-sm" data-action="export-json">导出备份</button></div>
        <div class="data-action-row"><span class="da-icon gold">${icon('fileText', 18)}</span><div class="da-text"><strong>导出明细（CSV 表格）</strong><span>可用 Excel、WPS 等表格软件打开，方便汇总和打印</span></div><button type="button" class="btn btn-secondary btn-sm" data-action="export-csv">导出 CSV</button></div>
        <div class="data-action-row"><span class="da-icon blue">${icon('upload', 18)}</span><div class="da-text"><strong>从备份恢复</strong><span>选择之前导出的 JSON 备份，导入后将覆盖当前账本</span></div><button type="button" class="btn btn-secondary btn-sm" data-action="import-json">导入备份</button></div>
      </div>
    </section>
    <section class="card data-card privacy-card">
      <div class="privacy-hero"><span class="privacy-seal">${icon('shield', 25)}</span><div><h3>数据只属于你</h3><p>离线运行 · 无需账号 · 不上传云端</p></div></div>
      <div class="privacy-copy">简记不需要注册或登录，也不会联网上传你的记账信息。所有流水、分类和预算都保存在这台电脑的本机数据文件里，只有你自己可以查看和管理。</div>
      <div class="privacy-points"><span>${icon('check', 13)} 完全离线</span><span>${icon('check', 13)} 本地存储</span><span>${icon('check', 13)} 随时导出</span></div>
      <div class="data-path-box">
        <div class="path-label"><span>本机数据位置</span><button type="button" class="text-btn" data-action="open-data-folder">${icon('folder', 13)} 打开位置</button></div>
        <code id="data-path">${esc(appInfo.dataPath || '正在读取数据位置…')}</code>
      </div>
    </section>
  </div>
  <section class="card danger-card">
    <div><h3>数据清理</h3><p>清理前建议先导出一份备份。分类、账户和预算设置会保留。</p></div>
    <div class="danger-actions">
      ${demoMode ? `<button type="button" class="btn btn-secondary btn-sm" data-action="clear-demo">${icon('sparkles', 14)} 清除示例数据</button>` : ''}
      <button type="button" class="btn btn-danger-outline btn-sm" data-action="clear-all">${icon('trash', 14)} 清空所有流水</button>
    </div>
  </section>
  <p class="settings-footer">简记 v<span id="app-version">${esc(appInfo.version || '1.0.0')}</span> · 简单记录，清楚生活</p>`;
}

async function refreshDataInfo() {
  try {
    if (!window.ledger || !window.ledger.getInfo) return;
    appInfo = await window.ledger.getInfo();
    const pathEl = $('#data-path');
    if (pathEl && appInfo.dataPath) pathEl.textContent = appInfo.dataPath;
    const v = $('#app-version');
    if (v && appInfo.version) v.textContent = appInfo.version;
  } catch (error) {
    console.error('读取应用信息失败', error);
  }
}

// ============================================================
// 首次使用引导
// ============================================================

function renderOnboarding() {
  const root = $('#onboarding-root');
  if (!root) return;
  root.innerHTML = `<div class="onboarding">
    <section class="onboard-left">
      <div class="onboard-brand">${brandMark(44)}<div><strong>简记</strong><span>生活记账 · LIFE LEDGER</span></div></div>
      <div class="onboard-copy">
        <span class="onboard-kicker">简单记录 · 清楚生活</span>
        <h1>把每一笔，<br>记成生活的模样。</h1>
        <p>不必精打细算到每一分，只要知道钱去了哪里，就能更从容地安排生活。</p>
      </div>
      <div class="onboard-visual" aria-hidden="true">
        <div class="onboard-preview">
          <div class="op-head"><span>本月支出</span><span class="op-tag">预算内 · 68%</span></div>
          <div class="op-amount">¥4,082.50</div>
          <div class="op-chart"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
          <div class="op-foot"><span>日均 <b>¥214.87</b></span><span>餐饮 <b>28%</b></span><span>居住 <b>44%</b></span></div>
        </div>
        <div class="onboard-float"><span class="float-icon">${icon('coffee', 16)}</span><div><strong>已记下这笔午餐</strong><span>餐饮 · 和同事吃面</span></div><b>-¥28.00</b></div>
      </div>
      <div class="onboard-points"><span>${icon('circleCheck', 14)} 离线使用</span><span>${icon('circleCheck', 14)} 无需注册</span><span>${icon('circleCheck', 14)} 数据只存本机</span></div>
    </section>
    <section class="onboard-right">
      <div class="onboard-form">
        <span class="form-eyebrow">欢迎使用简记</span>
        <h2>开始你的第一本账</h2>
        <p>先定一个每月预算，之后随时可以调整。剩下的，就交给每天的简单记录。</p>
        <label class="onboard-field-label" for="onboard-budget"><span style="font-weight:600;color:#3B5042;font-size:12.5px">每月预算</span><span>选填 · 之后可在「预算」中修改</span></label>
        <div class="onboard-budget" id="onboard-budget-wrap"><span class="currency">¥</span><input id="onboard-budget" type="text" inputmode="decimal" maxlength="12" placeholder="例如 5000" autocomplete="off" spellcheck="false" value="${attr(ui.onboardBudget)}" aria-describedby="onboard-error"></div>
        <div class="onboard-presets" role="group" aria-label="常用预算金额">
          ${[3000, 5000, 8000].map(v => `<button type="button" class="preset-chip ${Number(String(ui.onboardBudget).replace(/[,，\s¥]/g, '')) === v ? 'is-active' : ''}" data-action="onboard-preset" data-amount="${v}">¥${v.toLocaleString('zh-CN')}</button>`).join('')}
        </div>
        <div class="onboard-error" id="onboard-error" role="alert"></div>
        <div class="onboard-hint">可以把它当作一个温柔的提醒：在这个范围内，安心地安排生活。</div>
        <div class="onboard-actions">
          <button type="button" class="btn btn-primary btn-lg" data-action="onboard-start">开始记账 ${icon('arrowRight', 18)}</button>
          <button type="button" class="onboard-demo" data-action="onboard-demo">${icon('sparkles', 16)} 先看看示例账本</button>
        </div>
        <div class="onboard-privacy">${icon('shield', 14)}<span>无需注册 · 完全离线 · 所有数据只保存在这台电脑</span></div>
      </div>
    </section>
  </div>`;
}

function startOnboarding(demo) {
  const errorEl = $('#onboard-error');
  if (demo) {
    state = M.createDemoState(new Date());
    ui = freshUi();
    $('#onboarding-root').innerHTML = '';
    commit();
    toast('已载入示例账本，可以随时清空示例数据', 'success');
    return;
  }
  const input = $('#onboard-budget');
  const raw = (input ? input.value : ui.onboardBudget || '').trim();
  let budget = 0;
  if (raw !== '') {
    const cents = M.parseAmountToCents(raw);
    if (!cents) {
      const wrap = $('#onboard-budget-wrap');
      if (wrap) wrap.classList.add('has-error');
      if (errorEl) errorEl.textContent = '请输入有效的预算金额，例如 5000；留空也可以，稍后再设置。';
      if (input) input.focus();
      return;
    }
    budget = cents;
  }
  const next = M.createEmptyState(new Date());
  next.onboarded = true;
  next.settings.monthlyBudget = budget;
  state = next;
  ui = freshUi();
  $('#onboarding-root').innerHTML = '';
  commit();
  toast(budget > 0 ? '预算已设好，开始记下第一笔吧' : '欢迎使用简记，开始记下第一笔吧');
}

// ============================================================
// 弹窗：基础设施
// ============================================================

function closeModal() {
  $('#modal-root').innerHTML = '';
  entryDraft = null;
  categoryDraft = null;
  accountDraft = null;
}

function renderConfirm() {
  const root = $('#confirm-root');
  if (!confirmResolver) {
    root.innerHTML = '';
    return;
  }
  const { title, message, confirmText, cancelText, danger } = confirmResolver.options;
  root.innerHTML = `<div class="modal-overlay confirm-overlay">
    <div class="modal confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-desc">
      <div class="confirm-icon ${danger ? 'danger' : ''}">${icon(danger ? 'alertTriangle' : 'info', 23)}</div>
      <h3 id="confirm-title">${title}</h3>
      <p id="confirm-desc">${message}</p>
      <div class="confirm-actions"><button type="button" class="btn btn-ghost" data-confirm="cancel">${esc(cancelText || '取消')}</button><button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-confirm="ok">${esc(confirmText || '确认')}</button></div>
    </div>
  </div>`;
  requestAnimationFrame(() => {
    const target = $(danger ? '[data-confirm="cancel"]' : '[data-confirm="ok"]');
    if (target) target.focus();
  });
}

function confirmDialog(options) {
  if (confirmResolver) resolveConfirm(false);
  return new Promise(resolve => {
    confirmResolver = { resolve, options };
    renderConfirm();
  });
}

function resolveConfirm(value) {
  const pending = confirmResolver;
  confirmResolver = null;
  $('#confirm-root').innerHTML = '';
  if (pending) pending.resolve(Boolean(value));
}

// ============================================================
// 记账弹窗
// ============================================================

function openEntryModal(txId = null) {
  let draft;
  if (txId) {
    const t = state.transactions.find(item => item.id === txId);
    if (!t) return;
    draft = {
      id: t.id, type: t.type, amount: M.amountInputValue(t.amountCents),
      categoryId: t.categoryId, accountId: t.accountId, date: t.date, note: t.note, error: '', errorField: ''
    };
  } else {
    const expense = M.expenseCategories(state)[0];
    draft = {
      id: null, type: 'expense', amount: '', categoryId: expense?.id || '',
      accountId: state.accounts[0]?.id || '', date: M.todayKey(), note: '', error: '', errorField: ''
    };
  }
  entryDraft = draft;
  renderEntryModal();
  requestAnimationFrame(() => {
    const amount = $('#entry-amount');
    if (amount) { amount.focus(); if (draft.amount) amount.select(); }
  });
}

function renderEntryModal() {
  if (!entryDraft) return;
  const d = entryDraft;
  const editing = Boolean(d.id);
  const cats = d.type === 'expense' ? M.expenseCategories(state) : M.incomeCategories(state);
  if (!cats.some(c => c.id === d.categoryId) && cats[0]) d.categoryId = cats[0].id;
  if (!state.accounts.some(a => a.id === d.accountId) && state.accounts[0]) d.accountId = state.accounts[0].id;
  const accountOptions = state.accounts.map(a => `<option value="${attr(a.id)}" ${a.id === d.accountId ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-overlay" data-action="backdrop-close">
    <div class="modal entry-modal" role="dialog" aria-modal="true" aria-labelledby="entry-title">
      <form id="entry-form" novalidate autocomplete="off">
        <div class="modal-header">
          <div><h2 id="entry-title">${editing ? '编辑这笔记录' : '记一笔'}</h2><p id="entry-subtitle">${d.type === 'expense' ? '记下这笔开销，清楚知道钱花在了哪里。' : '记下这笔收入，让这个月的结余更准确。'}</p></div>
          <button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭" title="关闭（Esc）">${icon('close', 19)}</button>
        </div>
        <div class="modal-body">
          <div class="entry-topline">
            <div class="segmented entry-type-toggle" role="group" aria-label="收支类型">
              <button type="button" data-action="entry-type" data-type="expense" aria-pressed="${d.type === 'expense'}">支出</button>
              <button type="button" data-action="entry-type" data-type="income" aria-pressed="${d.type === 'income'}">收入</button>
            </div>
            <span class="entry-date-hint">${editing ? '修改后保存即可生效' : '带 * 的为必填项'}</span>
          </div>
          <label class="amount-field ${d.errorField === 'amount' ? 'has-error' : ''}" for="entry-amount">
            <span class="amount-currency">¥</span>
            <input id="entry-amount" type="text" inputmode="decimal" maxlength="12" placeholder="0.00" value="${attr(d.amount)}" autocomplete="off" spellcheck="false" aria-label="金额（元）">
          </label>
          <div class="entry-error" id="entry-error" role="alert">${d.error ? esc(d.error) : ''}</div>
          <div class="form-section" style="margin-top:3px">
            <div class="form-label"><span>选择分类 *</span><span id="entry-category-hint">${d.type === 'expense' ? '这笔钱花在了哪里？' : '这笔钱从哪里来？'}</span></div>
            <div class="category-picker" id="entry-category-picker" role="group" aria-label="选择分类">${entryCategoryOptionsHTML(d, cats)}</div>
          </div>
          <div class="form-grid-2">
            <label class="field"><span class="field-label">日期 *</span><span class="date-input-wrap"><input id="entry-date" type="date" value="${attr(d.date)}" min="2000-01-01" max="${M.todayKey()}" aria-label="日期"></span></label>
            <label class="field"><span class="field-label">支付账户 *</span><span class="select-wrap"><select id="entry-account" aria-label="支付账户">${accountOptions}</select>${icon('chevronDown', 15)}</span></label>
          </div>
          <label class="field" for="entry-note">
            <span class="field-label"><span>备注</span><span class="optional">选填 · 写下这笔钱的用途，之后更容易回想</span></span>
            <span class="note-wrap"><span class="note-icon">${icon('edit', 15)}</span><input id="entry-note" type="text" maxlength="60" placeholder="例如：午餐 · 和同事吃面" value="${attr(d.note)}" autocomplete="off"><span class="note-count" id="note-count">${d.note.length}/60</span></span>
          </label>
        </div>
        <div class="modal-footer">
          ${editing ? `<button type="button" class="btn btn-ghost btn-danger-text" data-action="delete-entry">${icon('trash', 16)} 删除这笔</button>` : ''}
          <div class="footer-right">
            <button type="button" class="btn btn-ghost" data-action="close-modal">取消</button>
            <button type="submit" class="btn btn-primary">${editing ? '保存修改' : '保存记录'}</button>
          </div>
        </div>
      </form>
    </div>
  </div>`;
}

function entryCategoryOptionsHTML(draft, cats) {
  return cats.map(c => `<button type="button" class="category-option" data-action="entry-category" data-id="${attr(c.id)}" aria-pressed="${draft.categoryId === c.id}" style="--cat-color:${attr(c.color)}"><span class="cat-icon">${icon(c.icon, 19)}</span><span class="cat-name">${esc(c.name)}</span></button>`).join('');
}

function entrySetType(type) {
  if (!entryDraft || entryDraft.type === type) return;
  const d = entryDraft;
  d.type = type;
  const cats = type === 'expense' ? M.expenseCategories(state) : M.incomeCategories(state);
  if (!cats.some(c => c.id === d.categoryId)) d.categoryId = cats[0]?.id || '';
  clearEntryErrorUi(null);
  // 只更新与原弹窗有关的部分，不重建 DOM，因此不会重新播放入场动画，也不会丢失输入焦点。
  const root = $('#modal-root');
  $$('[data-action="entry-type"]', root).forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.type === type)));
  const subtitle = $('#entry-subtitle');
  if (subtitle) subtitle.textContent = type === 'expense' ? '记下这笔开销，清楚知道钱花在了哪里。' : '记下这笔收入，让这个月的结余更准确。';
  const hint = $('#entry-category-hint');
  if (hint) hint.textContent = type === 'expense' ? '这笔钱花在了哪里？' : '这笔钱从哪里来？';
  const picker = $('#entry-category-picker');
  if (picker) picker.innerHTML = entryCategoryOptionsHTML(d, cats);
}

function selectEntryCategory(id) {
  if (!entryDraft) return;
  entryDraft.categoryId = id;
  clearEntryErrorUi(null);
  $$('#entry-category-picker .category-option').forEach(btn => {
    btn.setAttribute('aria-pressed', String(btn.dataset.id === id));
  });
}

function sanitizeAmountInput(input) {
  let v = input.value.replace(/[^\d.]/g, '');
  if (v.startsWith('.')) v = '0' + v;
  const dot = v.indexOf('.');
  if (dot !== -1) {
    v = v.slice(0, dot + 1) + v.slice(dot + 1).replace(/\./g, '').slice(0, 2);
    v = v.slice(0, dot + 3);
  }
  v = v.replace(/^0+(?=\d)/, '');
  v = v.replace(/^(\d{8})\d+/, '$1');
  if (input.value !== v) input.value = v;
  return v;
}

function clearEntryErrorUi(input) {
  if (!entryDraft) return;
  entryDraft.error = '';
  entryDraft.errorField = '';
  const err = $('#entry-error');
  if (err) err.textContent = '';
  const amountField = input ? input.closest('.amount-field') : $('.entry-modal .amount-field');
  if (amountField) amountField.classList.remove('has-error');
}

function showEntryError(message, field = '') {
  if (!entryDraft) return;
  entryDraft.error = message;
  entryDraft.errorField = field;
  const err = $('#entry-error');
  if (err) err.textContent = message;
  const amountField = $('.entry-modal .amount-field');
  if (amountField) amountField.classList.toggle('has-error', field === 'amount');
}

function saveEntry() {
  if (!entryDraft) return;
  const d = entryDraft;
  const cents = M.parseAmountToCents(d.amount);
  if (!cents) {
    showEntryError('请输入大于 0 的金额，最多保留两位小数。', 'amount');
    $('#entry-amount')?.focus();
    return;
  }
  const cat = M.categoryById(state, d.categoryId);
  if (!cat || cat.type !== d.type) {
    showEntryError('请选择一个分类。');
    return;
  }
  if (!M.isValidDateKey(d.date)) {
    showEntryError('请选择一个有效的日期。');
    $('#entry-date')?.focus();
    return;
  }
  if (d.date > M.todayKey()) {
    showEntryError('日期不能晚于今天，请选择今天或之前的日期。');
    $('#entry-date')?.focus();
    return;
  }
  const account = M.accountById(state, d.accountId);
  if (!account) {
    showEntryError('请选择支付账户。');
    $('#entry-account')?.focus();
    return;
  }
  const iso = new Date().toISOString();
  const fields = {
    type: d.type, amountCents: cents, date: d.date, categoryId: d.categoryId,
    accountId: d.accountId, note: d.note.trim().slice(0, 60), updatedAt: iso
  };
  const editing = Boolean(d.id);
  if (editing) {
    const target = state.transactions.find(t => t.id === d.id);
    if (!target) { closeModal(); renderApp(); return; }
    Object.assign(target, fields);
  } else {
    state.transactions.push({ id: M.makeId('tx'), demo: false, createdAt: iso, ...fields });
  }
  state.meta.updatedAt = iso;
  if (state.isDemo && !state.transactions.some(t => t.demo)) {
    state.isDemo = false;
    if (state.balance && state.balance.demo) state.balance = null;
  }
  ui.selectedMonth = d.date.slice(0, 7);
  const message = editing ? '记录已更新' : (d.type === 'expense' ? `已记下这笔支出 ${M.formatYuan(cents)}` : `已记下这笔收入 ${M.formatYuan(cents)}`);
  closeModal();
  commit();
  toast(message);
}

async function deleteEntry() {
  if (!entryDraft || !entryDraft.id) return;
  const target = state.transactions.find(t => t.id === entryDraft.id);
  if (!target) { closeModal(); return; }
  const cat = M.categoryById(state, target.categoryId);
  const sign = target.type === 'expense' ? '-' : '+';
  const ok = await confirmDialog({
    title: '删除这笔记录？',
    message: `${M.formatDateWithWeekday(target.date)} · ${esc(cat?.name || '')}<br>${target.type === 'expense' ? '支出' : '收入'} ${sign}¥${M.formatMoney(target.amountCents)}${target.note ? ` · ${esc(target.note)}` : ''}<br>删除后无法恢复。`,
    confirmText: '删除记录', danger: true
  });
  if (!ok) return;
  state.transactions = state.transactions.filter(t => t.id !== target.id);
  state.meta.updatedAt = new Date().toISOString();
  if (state.isDemo && !state.transactions.some(t => t.demo)) {
    state.isDemo = false;
    if (state.balance && state.balance.demo) state.balance = null;
  }
  closeModal();
  commit();
  toast('已删除这笔记录');
}

// ============================================================
// 分类与账户管理
// ============================================================

function openCategoryModal(id = null) {
  if (id) {
    const c = M.categoryById(state, id);
    if (!c) return;
    categoryDraft = { id: c.id, type: c.type, name: c.name, icon: c.icon, color: c.color, isNew: false, error: '' };
  } else {
    const type = ui.categoryViewType === 'income' ? 'income' : 'expense';
    categoryDraft = type === 'expense'
      ? { id: null, type, name: '', icon: 'utensils', color: '#DE7359', isNew: true, error: '' }
      : { id: null, type, name: '', icon: 'wallet', color: '#3F9874', isNew: true, error: '' };
  }
  renderCategoryModal();
  requestAnimationFrame(() => { const input = $('#cat-name'); if (input) { input.focus(); input.select(); } });
}

function syncCategoryDraft() {
  const input = $('#cat-name');
  if (input && categoryDraft) categoryDraft.name = input.value;
}

function updateCategoryPreview() {
  if (!categoryDraft) return;
  const nameEl = $('#cat-preview-name');
  if (nameEl) nameEl.textContent = categoryDraft.name.trim() || '分类名称';
  const iconHost = $('#cat-preview-icon');
  if (iconHost) iconHost.innerHTML = icon(categoryDraft.icon, 23);
  const sub = $('#cat-preview-sub');
  if (sub) sub.textContent = categoryDraft.type === 'expense' ? '支出分类' : '收入分类';
}

function showCategoryError(message) {
  if (!categoryDraft) return;
  categoryDraft.error = message || '';
  const err = $('#cat-error');
  if (err) err.textContent = categoryDraft.error;
  const input = $('#cat-name');
  if (input) {
    input.classList.toggle('has-error', Boolean(categoryDraft.error));
    if (categoryDraft.error) input.focus();
  }
}

function updateCategoryModalUi() {
  if (!categoryDraft) return;
  const d = categoryDraft;
  const root = $('#modal-root');
  const iconHost = $('#cat-preview-icon');
  if (iconHost) {
    iconHost.style.setProperty('--cat-color', d.color);
    iconHost.innerHTML = icon(d.icon, 23);
  }
  const nameEl = $('#cat-preview-name');
  if (nameEl) nameEl.textContent = d.name.trim() || '分类名称';
  const sub = $('#cat-preview-sub');
  if (sub) sub.textContent = d.type === 'expense' ? '支出分类' : '收入分类';
  $$('[data-action="category-modal-type"]', root).forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.type === d.type)));
  $$('[data-action="category-icon"]', root).forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.icon === d.icon)));
  $$('[data-action="category-color"]', root).forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.color.toLowerCase() === String(d.color).toLowerCase())));
}

function renderCategoryModal() {
  if (!categoryDraft) return;
  const d = categoryDraft;
  const icons = M.CATEGORY_ICONS.map(name => `<button type="button" class="icon-choice" data-action="category-icon" data-icon="${name}" aria-pressed="${d.icon === name}" aria-label="选择图标 ${name}" title="${name}">${icon(name, 20)}</button>`).join('');
  const colors = M.COLOR_PALETTE.map(c => `<button type="button" class="color-choice" data-action="category-color" data-color="${c.value}" aria-pressed="${d.color.toLowerCase() === c.value.toLowerCase()}" aria-label="选择颜色 ${c.name}" title="${c.name}" style="--swatch:${c.value}"></button>`).join('');
  $('#modal-root').innerHTML = `<div class="modal-overlay" data-action="backdrop-close">
    <div class="modal modal-md" role="dialog" aria-modal="true" aria-labelledby="cat-modal-title">
      <form id="category-form" novalidate autocomplete="off">
        <div class="modal-header"><div><h2 id="cat-modal-title">${d.isNew ? '新建分类' : '编辑分类'}</h2><p>给这个分类起个好记的名字，再挑一个喜欢的图标和颜色。</p></div><button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭" title="关闭（Esc）">${icon('close', 19)}</button></div>
        <div class="modal-body">
          <div class="cat-preview"><span class="cat-icon" id="cat-preview-icon" style="--cat-color:${attr(d.color)}">${icon(d.icon, 23)}</span><div><strong id="cat-preview-name">${esc(d.name.trim() || '分类名称')}</strong><span id="cat-preview-sub">${d.type === 'expense' ? '支出分类' : '收入分类'}</span></div></div>
          ${d.isNew ? `<div class="segmented type-picker" role="group" aria-label="分类类型"><button type="button" data-action="category-modal-type" data-type="expense" aria-pressed="${d.type === 'expense'}">支出分类</button><button type="button" data-action="category-modal-type" data-type="income" aria-pressed="${d.type === 'income'}">收入分类</button></div>` : ''}
          <label class="field" style="margin-top:0" for="cat-name"><span class="field-label"><span>分类名称 *</span><span class="optional">1–10 个字</span></span><input id="cat-name" class="text-input ${d.error ? 'has-error' : ''}" type="text" maxlength="10" placeholder="例如：餐饮、交通、学习" value="${attr(d.name)}" autocomplete="off"></label>
          <div class="field-error" id="cat-error" role="alert">${d.error ? esc(d.error) : ''}</div>
          <div class="field" style="margin-top:0"><span class="field-label" style="margin-bottom:7px"><span>选择图标</span><span class="optional">点击换一个</span></span><div class="icon-picker">${icons}</div></div>
          <div class="field"><span class="field-label" style="margin-bottom:7px"><span>选择颜色</span><span class="optional">会用于图标和统计图表</span></span><div class="color-picker">${colors}</div></div>
        </div>
        <div class="modal-footer"><div class="footer-right"><button type="button" class="btn btn-ghost" data-action="close-modal">取消</button><button type="submit" class="btn btn-primary">${d.isNew ? '创建分类' : '保存修改'}</button></div></div>
      </form>
    </div>
  </div>`;
}

function saveCategory() {
  if (!categoryDraft) return;
  syncCategoryDraft();
  const d = categoryDraft;
  const name = d.name.trim();
  let error = '';
  if (!name) error = '请填写分类名称。';
  else if (name.length > 10) error = '分类名称最多 10 个字。';
  else if (state.categories.some(c => c.type === d.type && c.id !== d.id && c.name === name)) error = `已经有一个名为「${name}」的${d.type === 'expense' ? '支出' : '收入'}分类了。`;
  if (!error && !['expense', 'income'].includes(d.type)) error = '请选择分类类型。';
  if (!error && !M.CATEGORY_ICONS.includes(d.icon)) error = '请选择一个图标。';
  if (!error && !M.COLOR_PALETTE.some(c => c.value.toLowerCase() === String(d.color).toLowerCase())) error = '请选择一个颜色。';
  if (error) {
    showCategoryError(error);
    return;
  }
  d.error = '';
  if (d.isNew) {
    state.categories.push({ id: M.makeId('cat'), type: d.type, name, icon: d.icon, color: d.color, budget: 0 });
  } else {
    const target = state.categories.find(c => c.id === d.id);
    if (!target) { closeModal(); return; }
    target.name = name;
    target.icon = d.icon;
    target.color = d.color;
  }
  state.meta.updatedAt = new Date().toISOString();
  ui.categoryViewType = d.type;
  const wasNew = d.isNew;
  closeModal();
  commit();
  toast(wasNew ? `已创建分类「${name}」` : `已更新分类「${name}」`);
}

async function deleteCategory(id) {
  const cat = M.categoryById(state, id);
  if (!cat) return;
  const used = state.transactions.filter(t => t.categoryId === id).length;
  if (used > 0) {
    toast(`「${cat.name}」还有 ${used} 笔记录，请先在明细中调整分类后再删除。`, 'info');
    return;
  }
  const sameType = state.categories.filter(c => c.type === cat.type);
  if (sameType.length <= 1) {
    toast(`至少需要保留一个${cat.type === 'expense' ? '支出' : '收入'}分类。`, 'info');
    return;
  }
  const ok = await confirmDialog({
    title: `删除分类「${esc(cat.name)}」？`,
    message: '该分类下暂无收支记录。删除后，分类图标与预算设置也会一并移除，且不可恢复。',
    confirmText: '删除分类', danger: true
  });
  if (!ok) return;
  state.categories = state.categories.filter(c => c.id !== id);
  if (Array.isArray(ui.statsModules)) ui.statsModules = ui.statsModules.filter(x => x !== id);
  state.meta.updatedAt = new Date().toISOString();
  commit();
  toast('分类已删除');
}

function openAccountModal(id = null) {
  if (id) {
    const a = M.accountById(state, id);
    if (!a) return;
    accountDraft = { id: a.id, name: a.name, color: a.color, isNew: false, error: '' };
  } else {
    accountDraft = { id: null, name: '', color: '#2FAE67', isNew: true, error: '' };
  }
  renderAccountModal();
  requestAnimationFrame(() => { const input = $('#account-name'); if (input) { input.focus(); input.select(); } });
}

function syncAccountDraft() {
  const input = $('#account-name');
  if (input && accountDraft) accountDraft.name = input.value;
}

function updateAccountPreview() {
  if (!accountDraft) return;
  const nameEl = $('#account-preview-name');
  if (nameEl) nameEl.textContent = accountDraft.name.trim() || '账户名称';
  const av = $('#account-preview-avatar');
  if (av) av.textContent = accountDraft.name.trim().slice(0, 1) || '账';
}

function showAccountError(message) {
  if (!accountDraft) return;
  accountDraft.error = message || '';
  const err = $('#account-error');
  if (err) err.textContent = accountDraft.error;
  const input = $('#account-name');
  if (input) {
    input.classList.toggle('has-error', Boolean(accountDraft.error));
    if (accountDraft.error) input.focus();
  }
}

function updateAccountModalUi() {
  if (!accountDraft) return;
  const d = accountDraft;
  const av = $('#account-preview-avatar');
  if (av) {
    av.style.setProperty('--account-color', d.color);
    av.textContent = d.name.trim().slice(0, 1) || '账';
  }
  const nameEl = $('#account-preview-name');
  if (nameEl) nameEl.textContent = d.name.trim() || '账户名称';
  $$('#modal-root [data-action="account-color"]').forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.color.toLowerCase() === String(d.color).toLowerCase())));
}

function renderAccountModal() {
  if (!accountDraft) return;
  const d = accountDraft;
  const colors = M.COLOR_PALETTE.map(c => `<button type="button" class="color-choice" data-action="account-color" data-color="${c.value}" aria-pressed="${d.color.toLowerCase() === c.value.toLowerCase()}" aria-label="选择颜色 ${c.name}" title="${c.name}" style="--swatch:${c.value}"></button>`).join('');
  $('#modal-root').innerHTML = `<div class="modal-overlay" data-action="backdrop-close">
    <div class="modal modal-sm" role="dialog" aria-modal="true" aria-labelledby="account-modal-title">
      <form id="account-form" novalidate autocomplete="off">
        <div class="modal-header"><div><h2 id="account-modal-title">${d.isNew ? '新建支付账户' : '编辑支付账户'}</h2><p>例如微信支付、支付宝、银行卡或现金。</p></div><button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭" title="关闭（Esc）">${icon('close', 19)}</button></div>
        <div class="modal-body">
          <div class="account-preview"><span class="account-avatar" id="account-preview-avatar" style="--account-color:${attr(d.color)}">${esc(d.name.trim().slice(0, 1) || '账')}</span><div><strong id="account-preview-name">${esc(d.name.trim() || '账户名称')}</strong><span>支付账户</span></div></div>
          <label class="field" for="account-name"><span class="field-label"><span>账户名称 *</span><span class="optional">1–12 个字</span></span><input id="account-name" class="text-input ${d.error ? 'has-error' : ''}" type="text" maxlength="12" placeholder="例如：招商银行信用卡" value="${attr(d.name)}" autocomplete="off"></label>
          <div class="field-error" id="account-error" role="alert">${d.error ? esc(d.error) : ''}</div>
          <div class="field" style="margin-top:0"><span class="field-label" style="margin-bottom:7px"><span>标识颜色</span><span class="optional">头像会显示名称的第一个字</span></span><div class="color-picker">${colors}</div></div>
        </div>
        <div class="modal-footer"><div class="footer-right"><button type="button" class="btn btn-ghost" data-action="close-modal">取消</button><button type="submit" class="btn btn-primary">${d.isNew ? '创建账户' : '保存修改'}</button></div></div>
      </form>
    </div>
  </div>`;
}

function saveAccount() {
  if (!accountDraft) return;
  syncAccountDraft();
  const d = accountDraft;
  const name = d.name.trim();
  let error = '';
  if (!name) error = '请填写账户名称。';
  else if (name.length > 12) error = '账户名称最多 12 个字。';
  else if (state.accounts.some(a => a.id !== d.id && a.name === name)) error = `已经有一个名为「${name}」的账户了。`;
  if (!error && !M.COLOR_PALETTE.some(c => c.value.toLowerCase() === String(d.color).toLowerCase())) error = '请选择一个颜色。';
  if (error) {
    showAccountError(error);
    return;
  }
  d.error = '';
  if (d.isNew) state.accounts.push({ id: M.makeId('acc'), name, color: d.color });
  else {
    const target = M.accountById(state, d.id);
    if (!target) { closeModal(); return; }
    target.name = name;
    target.color = d.color;
  }
  state.meta.updatedAt = new Date().toISOString();
  const wasNew = d.isNew;
  closeModal();
  commit();
  toast(wasNew ? `已创建账户「${name}」` : `已更新账户「${name}」`);
}

async function deleteAccount(id) {
  const acc = M.accountById(state, id);
  if (!acc) return;
  const used = state.transactions.filter(t => t.accountId === id).length;
  if (used > 0) {
    toast(`「${acc.name}」还有 ${used} 笔记录，请先在明细中调整账户后再删除。`, 'info');
    return;
  }
  if (state.accounts.length <= 1) {
    toast('至少需要保留一个支付账户。', 'info');
    return;
  }
  const ok = await confirmDialog({
    title: `删除账户「${esc(acc.name)}」？`,
    message: '该账户下暂无收支记录。删除后不可恢复，但不会影响其他账户的记录。',
    confirmText: '删除账户', danger: true
  });
  if (!ok) return;
  state.accounts = state.accounts.filter(a => a.id !== id);
  state.meta.updatedAt = new Date().toISOString();
  commit();
  toast('账户已删除');
}

// ============================================================
// 预算弹窗
// ============================================================

function parseBudgetValue(raw) {
  const s = String(raw ?? '').trim().replace(/[,，\s¥]/g, '');
  if (s === '') return { ok: true, value: 0 };
  if (!/^\d{1,8}(\.\d{0,2})?$/.test(s)) return { ok: false, value: 0 };
  const [whole, frac = ''] = s.split('.');
  const cents = Number(whole) * 100 + Number((frac + '00').slice(0, 2));
  if (!Number.isSafeInteger(cents) || cents < 0 || cents > M.MAX_AMOUNT_CENTS) return { ok: false, value: 0 };
  return { ok: true, value: cents };
}

function openBudgetModal(focusCat = null) {
  const now = new Date();
  const expenseCats = M.expenseCategories(state);
  const bi = M.budgetInfo(state, M.currentMonthKey(now), now);
  const totalValue = M.amountInputValue(state.settings.monthlyBudget);
  const rows = expenseCats.map(c => `<label class="budget-edit-row" for="budget-cat-${attr(c.id)}">
      <span class="cat-icon" style="--cat-color:${attr(c.color)}">${icon(c.icon, 15)}</span>
      <span class="budget-cat-name">${esc(c.name)}</span>
      <span class="budget-money"><span>¥</span><input class="budget-cat-input" id="budget-cat-${attr(c.id)}" data-budget-cat="${attr(c.id)}" type="text" inputmode="decimal" maxlength="11" value="${attr(M.amountInputValue(c.budget))}" placeholder="未设" autocomplete="off" aria-label="${attr(c.name)}每月预算"></span>
    </label>`).join('');
  const totalCatSum = expenseCats.reduce((sum, c) => sum + c.budget, 0);
  $('#modal-root').innerHTML = `<div class="modal-overlay" data-action="backdrop-close">
    <div class="modal modal-budget" role="dialog" aria-modal="true" aria-labelledby="budget-modal-title">
      <form id="budget-form" novalidate autocomplete="off">
        <div class="modal-header"><div><h2 id="budget-modal-title">设置每月预算</h2><p>每月 1 日起按新预算计算额度，留空或填 0 表示暂不设置。</p></div><button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭" title="关闭（Esc）">${icon('close', 19)}</button></div>
        <div class="modal-body">
          <label for="budget-total-input"><span class="field-label" style="margin-bottom:4px"><span>每月总预算</span><span class="optional">推荐先设为月收入的一部分</span></span></label>
          <div class="budget-total-field"><span class="yen">¥</span><input id="budget-total-input" type="text" inputmode="decimal" maxlength="11" value="${attr(totalValue)}" placeholder="0.00" autocomplete="off" spellcheck="false"></div>
          <div class="budget-error" id="budget-error" role="alert"></div>
          <div class="budget-section-title"><span>分类预算（选填）</span><span>${M.monthLabel(M.currentMonthKey(now))} 已支出 ${M.formatYuan(bi.spent)}</span></div>
          <div class="budget-cat-grid">${rows}</div>
          <div class="budget-sum" id="budget-cat-sum">分类预算合计 <b>${M.formatYuan(totalCatSum)}</b></div>
        </div>
        <div class="modal-footer"><div class="footer-right"><button type="button" class="btn btn-ghost" data-action="close-modal">取消</button><button type="submit" class="btn btn-primary">保存预算</button></div></div>
      </form>
    </div>
  </div>`;
  requestAnimationFrame(() => {
    const input = focusCat ? document.querySelector(`[data-budget-cat="${CSS.escape(focusCat)}"]`) : $('#budget-total-input');
    if (input) { input.focus(); input.select?.(); }
  });
}

function updateBudgetSum() {
  if (!$('#budget-form')) return;
  const totalRes = parseBudgetValue($('#budget-total-input')?.value || '');
  let sum = 0;
  let invalid = false;
  $$('.budget-cat-input').forEach(input => {
    const res = parseBudgetValue(input.value);
    if (!res.ok) invalid = true; else sum += res.value;
  });
  const box = $('#budget-cat-sum');
  if (!box) return;
  box.innerHTML = `分类预算合计 <b>${M.formatYuan(sum)}</b>${invalid ? ' · 有输入格式不正确' : totalRes.ok && totalRes.value > 0 && sum > totalRes.value ? ' · 高于总预算' : ''}`;
  box.classList.toggle('is-over', invalid || (totalRes.ok && totalRes.value > 0 && sum > totalRes.value));
}

function saveBudget() {
  const totalInput = $('#budget-total-input');
  const errorEl = $('#budget-error');
  if (!totalInput) return;
  const totalRes = parseBudgetValue(totalInput.value);
  if (!totalRes.ok) {
    if (errorEl) errorEl.textContent = '请输入有效的总预算金额，最多保留两位小数。';
    totalInput.focus();
    return;
  }
  const updates = [];
  let invalidMessage = '';
  $$('.budget-cat-input').forEach(input => {
    const res = parseBudgetValue(input.value);
    if (!res.ok) {
      const c = M.categoryById(state, input.dataset.budgetCat);
      invalidMessage = `「${c?.name || '分类'}」的预算格式不正确，请输入数字（最多两位小数）。`;
    }
    updates.push({ id: input.dataset.budgetCat, value: res.value });
  });
  if (invalidMessage) {
    if (errorEl) errorEl.textContent = invalidMessage;
    const bad = $$('.budget-cat-input').find(input => !parseBudgetValue(input.value).ok);
    bad?.focus();
    return;
  }
  state.settings.monthlyBudget = totalRes.value;
  for (const update of updates) {
    const cat = state.categories.find(c => c.id === update.id && c.type === 'expense');
    if (cat) cat.budget = update.value;
  }
  state.meta.updatedAt = new Date().toISOString();
  closeModal();
  commit();
  toast('预算已更新');
}

// ============================================================
// 余额校准弹窗
// ============================================================

function openBalanceModal() {
  const previous = state.balance;
  const value = previous ? M.balanceInputValue(previous.amountCents) : '';
  $('#modal-root').innerHTML = `<div class="modal-overlay" data-action="backdrop-close">
    <div class="modal modal-balance" role="dialog" aria-modal="true" aria-labelledby="balance-modal-title">
      <form id="balance-form" novalidate autocomplete="off">
        <div class="modal-header">
          <div><h2 id="balance-modal-title">校准当前余额</h2><p>输入此时此刻你实际可用的余额，作为新的计算起点。</p></div>
          <button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭" title="关闭（Esc）">${icon('close', 19)}</button>
        </div>
        <div class="modal-body">
          <div class="balance-modal-note">${icon('info', 17)}<span>校准只更改余额的起点，<b>不会删改任何历史流水，也不会影响支出统计、预算和月度结余</b>。</span></div>
          <label for="balance-amount-input"><span class="field-label" style="margin-bottom:6px"><span>我的实际余额</span><span class="optional">所有支付账户合计，不是本月结余</span></span></label>
          <div class="balance-amount-field"><span class="currency">¥</span><input id="balance-amount-input" type="text" inputmode="decimal" maxlength="12" value="${attr(value)}" placeholder="0.00" autocomplete="off" spellcheck="false" aria-describedby="balance-error"></div>
          <div class="balance-error" id="balance-error" role="alert"></div>
          <div class="balance-formula-preview" id="balance-preview">${icon('wallet', 18)}<span>校准后，当前余额将从 <b id="balance-preview-amount">${value === '' ? '—' : esc(M.formatSignedYuan(previous.amountCents))}</b> 开始；之后新记的收支会自动增减它。</span></div>
          <p class="balance-modal-hint">例如：银行卡活期 + 微信零钱 + 支付宝余额 + 手里的现金，合计大约多少就填多少。余额可以是 0，支出大于余额时也可以记为负数。</p>
        </div>
        <div class="modal-footer"><div class="footer-right"><button type="button" class="btn btn-ghost" data-action="close-modal">取消</button><button type="submit" class="btn btn-primary">${previous ? '确认重新校准' : '确认校准'}</button></div></div>
      </form>
    </div>
  </div>`;
  requestAnimationFrame(() => {
    const input = $('#balance-amount-input');
    if (input) { input.focus(); if (value !== '') input.select(); }
  });
}

function updateBalancePreview() {
  const input = $('#balance-amount-input');
  const preview = $('#balance-preview-amount');
  if (!input || !preview) return;
  const cents = M.parseBalanceToCents(input.value);
  preview.textContent = cents === null ? '—' : M.formatSignedYuan(cents);
  const box = $('#balance-preview');
  if (box) box.classList.toggle('is-invalid', input.value.trim() !== '' && cents === null);
}

function saveBalance() {
  const input = $('#balance-amount-input');
  const errorEl = $('#balance-error');
  if (!input) return;
  const cents = M.parseBalanceToCents(input.value);
  if (cents === null) {
    if (errorEl) errorEl.textContent = '请输入有效的余额金额，例如 5000 或 5000.50；最多两位小数，也可以填负数。';
    input.classList.add('has-error');
    input.focus();
    return;
  }
  const now = new Date();
  state.balance = { amountCents: cents, date: M.todayKey(now), createdAt: now.toISOString() };
  state.meta.updatedAt = now.toISOString();
  closeModal();
  commit();
  toast(`当前余额已校准为 ${M.formatSignedYuan(cents)}`);
}

// ============================================================
// 数据管理
// ============================================================

function fileBaseName(filePath) {
  return String(filePath || '').split(/[\\/]/).pop() || '';
}

async function exportData(kind) {
  try {
    const day = M.todayKey();
    const payload = kind === 'csv'
      ? { kind: 'csv', defaultName: `简记明细-${day}.csv`, content: M.buildCSV(state) }
      : { kind: 'json', defaultName: `简记备份-${day}.json`, content: M.buildBackup(state) };
    const result = await window.ledger.exportFile(payload);
    if (!result || result.canceled) return;
    if (!result.ok) { toast(`导出失败：${result.error || '未知错误'}`, 'error'); return; }
    toast(kind === 'csv' ? `明细已导出：${fileBaseName(result.path)}` : `备份已导出：${fileBaseName(result.path)}`);
  } catch (error) {
    console.error('导出失败', error);
    toast(`导出失败：${error.message || '未知错误'}`, 'error');
  }
}

async function importData() {
  try {
    const result = await window.ledger.importFile();
    if (!result || result.canceled) return;
    if (!result.ok) { toast(result.error || '读取备份失败', 'error'); return; }
    let normalized;
    try {
      normalized = M.normalizeState(result.data);
    } catch (error) {
      toast(`无法导入：${error.message}`, 'error');
      return;
    }
    const ok = await confirmDialog({
      title: '导入并覆盖当前账本？',
      message: `将从备份恢复 <b>${normalized.transactions.length}</b> 笔流水、<b>${normalized.categories.length}</b> 个分类和 <b>${normalized.accounts.length}</b> 个账户。<br>当前账本的流水和设置会被替换，建议先导出备份。`,
      confirmText: '确认导入', danger: true
    });
    if (!ok) return;
    normalized.onboarded = true;
    normalized.isDemo = normalized.transactions.some(t => t.demo);
    state = normalized;
    ui = freshUi();
    ui.page = 'settings';
    ui.settingsTab = 'data';
    closeModal();
    commit({ scrollTop: 0 });
    toast(`已从备份恢复 ${state.transactions.length} 笔流水`);
  } catch (error) {
    console.error('导入失败', error);
    toast(`导入失败：${error.message || '未知错误'}`, 'error');
  }
}

async function clearDemoData() {
  const demoCount = state.transactions.filter(t => t.demo).length;
  if (demoCount === 0) { toast('当前没有示例数据需要清理', 'info'); return; }
  const ok = await confirmDialog({
    title: '清空示例数据？',
    message: `将移除 <b>${demoCount}</b> 笔带「示例」标记的演示流水。你自己新增或修改过的记录会保留。`,
    confirmText: '清空示例', danger: true
  });
  if (!ok) return;
  state.transactions = state.transactions.filter(t => !t.demo);
  if (state.balance && state.balance.demo) state.balance = null;
  state.isDemo = false;
  state.meta.updatedAt = new Date().toISOString();
  commit();
  toast('示例数据已清空，可以开始记自己的账了');
}

async function clearAllData() {
  const count = state.transactions.length;
  if (count === 0) { toast('当前没有流水需要清理', 'info'); return; }
  const ok = await confirmDialog({
    title: '清空所有流水？',
    message: `将删除全部 <b>${count}</b> 笔收支记录，分类、账户、预算和余额校准设置会保留。<br>此操作不可撤销，建议先导出一份备份。`,
    confirmText: '确认清空', danger: true
  });
  if (!ok) return;
  state.transactions = [];
  state.isDemo = false;
  state.meta.updatedAt = new Date().toISOString();
  commit();
  toast('已清空所有流水，分类、账户、预算和余额校准已保留');
}

// ============================================================
// 事件处理
// ============================================================

async function handleAction(action, el, event) {
  switch (action) {
    case 'nav': gotoPage(el.dataset.page); break;
    case 'view-all-records': gotoPage('records'); break;
    case 'goto-budget': gotoPage('budget'); break;
    case 'open-entry': openEntryModal(el.dataset.id || null); break;
    case 'close-modal': closeModal(); break;
    case 'backdrop-close': if (event.target === el) closeModal(); break;
    case 'entry-type': entrySetType(el.dataset.type); break;
    case 'entry-category': selectEntryCategory(el.dataset.id); break;
    case 'delete-entry': await deleteEntry(); break;
    case 'prev-month': changeMonth(-1); break;
    case 'next-month': changeMonth(1); break;
    case 'toggle-month-picker': {
      ui.monthPickerOpen = !ui.monthPickerOpen;
      if (ui.monthPickerOpen) ui.pickerYear = Number(ui.selectedMonth.slice(0, 4));
      renderApp();
      break;
    }
    case 'picker-prev-year': ui.pickerYear = Math.max(2000, (ui.pickerYear || Number(ui.selectedMonth.slice(0, 4))) - 1); renderApp(); break;
    case 'picker-next-year': ui.pickerYear = Math.min(new Date().getFullYear(), (ui.pickerYear || Number(ui.selectedMonth.slice(0, 4))) + 1); renderApp(); break;
    case 'picker-pick-month': {
      const m = el.dataset.month;
      if (m && m <= M.currentMonthKey()) {
        ui.selectedMonth = m;
        ui.monthPickerOpen = false;
        renderApp({ scrollTop: 0 });
      }
      break;
    }
    case 'select-record-type': {
      ui.recordType = el.dataset.type;
      if (ui.recordCategory !== 'all') {
        const c = M.categoryById(state, ui.recordCategory);
        if (!c || (ui.recordType !== 'all' && c.type !== ui.recordType)) ui.recordCategory = 'all';
      }
      renderApp();
      break;
    }
    case 'clear-record-filters': ui.recordType = 'all'; ui.recordCategory = 'all'; ui.search = ''; renderApp(); break;
    case 'clear-search': ui.search = ''; renderApp(); requestAnimationFrame(() => $('#record-search')?.focus()); break;
    case 'stats-range': ui.statsRange = el.dataset.range; renderApp(); break;
    case 'toggle-module': toggleStatsModule(el.dataset.id); break;
    case 'stats-select-all': ui.statsModules = null; renderApp(); break;
    case 'settings-tab': ui.settingsTab = el.dataset.tab; renderApp({ scrollTop: 0 }); break;
    case 'category-type-view': ui.categoryViewType = el.dataset.type; renderApp(); break;
    case 'open-category-modal': openCategoryModal(el.dataset.id || null); break;
    case 'category-modal-type': {
      syncCategoryDraft();
      if (categoryDraft && categoryDraft.isNew) {
        categoryDraft.type = el.dataset.type;
        if (categoryDraft.type === 'income') { categoryDraft.icon = 'wallet'; categoryDraft.color = '#3F9874'; }
        else { categoryDraft.icon = 'utensils'; categoryDraft.color = '#DE7359'; }
        showCategoryError('');
        updateCategoryModalUi();
      }
      break;
    }
    case 'category-icon': syncCategoryDraft(); if (categoryDraft) { categoryDraft.icon = el.dataset.icon; showCategoryError(''); updateCategoryModalUi(); } break;
    case 'category-color': syncCategoryDraft(); if (categoryDraft) { categoryDraft.color = el.dataset.color; showCategoryError(''); updateCategoryModalUi(); } break;
    case 'delete-category': await deleteCategory(el.dataset.id); break;
    case 'open-account-modal': openAccountModal(el.dataset.id || null); break;
    case 'account-color': syncAccountDraft(); if (accountDraft) { accountDraft.color = el.dataset.color; showAccountError(''); updateAccountModalUi(); } break;
    case 'delete-account': await deleteAccount(el.dataset.id); break;
    case 'open-budget-modal': openBudgetModal(el.dataset.cat || null); break;
    case 'open-balance-modal': openBalanceModal(); break;
    case 'export-json': await exportData('json'); break;
    case 'export-csv': await exportData('csv'); break;
    case 'import-json': await importData(); break;
    case 'open-data-folder': {
      const res = await window.ledger.openDataFolder();
      if (res && !res.ok) toast(`无法打开数据文件夹：${res.error || '未知错误'}`, 'error');
      break;
    }
    case 'clear-demo': await clearDemoData(); break;
    case 'clear-all': await clearAllData(); break;
    case 'onboard-preset': {
      if (!state.onboarded) {
        ui.onboardBudget = el.dataset.amount || '';
        const input = $('#onboard-budget');
        if (input) { input.value = ui.onboardBudget; input.focus(); }
        $$('.preset-chip').forEach(btn => btn.classList.toggle('is-active', btn.dataset.amount === ui.onboardBudget));
        $('#onboard-budget-wrap')?.classList.remove('has-error');
        const err = $('#onboard-error'); if (err) err.textContent = '';
      }
      break;
    }
    case 'onboard-start': startOnboarding(false); break;
    case 'onboard-demo': startOnboarding(true); break;
    default: break;
  }
}

function changeMonth(delta) {
  const next = M.shiftMonth(ui.selectedMonth, delta);
  const current = M.currentMonthKey();
  if (next > current || next < '2000-01') return;
  ui.selectedMonth = next;
  ui.monthPickerOpen = false;
  renderApp({ scrollTop: 0 });
}

function toggleStatsModule(id) {
  const allIds = M.expenseCategories(state).map(c => c.id);
  const current = new Set(M.normalizeSelectedIds(ui.statsModules, M.expenseCategories(state)));
  if (current.has(id)) current.delete(id); else current.add(id);
  if (current.size === allIds.length) ui.statsModules = null;
  else ui.statsModules = allIds.filter(x => current.has(x));
  renderApp();
}

function trapFocus(event) {
  const root = confirmResolver ? $('#confirm-root .modal') : $('#modal-root .modal');
  if (!root) return;
  const focusables = $$('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', root).filter(el => el.offsetParent !== null);
  if (focusables.length === 0) { event.preventDefault(); return; }
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;
  if (!root.contains(active)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
    return;
  }
  if (event.shiftKey && active === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && active === last) { event.preventDefault(); first.focus(); }
}

document.addEventListener('click', event => {
  const confirmBtn = event.target.closest('[data-confirm]');
  if (confirmBtn) {
    resolveConfirm(confirmBtn.dataset.confirm === 'ok');
    return;
  }
  if (event.target.classList && event.target.classList.contains('confirm-overlay')) {
    resolveConfirm(false);
    return;
  }
  const el = event.target.closest('[data-action]');
  if (el) {
    Promise.resolve(handleAction(el.dataset.action, el, event)).catch(error => {
      console.error('操作失败', error);
      toast(`操作没有完成：${error.message || '未知错误'}`, 'error');
    });
  }
  if (ui.monthPickerOpen && !event.target.closest('.month-control')) {
    closeMonthPopoverUi();
  }
});

document.addEventListener('input', event => {
  const target = event.target;
  if (!target || !target.id && !target.classList) return;
  if (target.id === 'record-search') {
    ui.search = target.value;
    const sc = $('#search-clear');
    if (sc) sc.hidden = !ui.search;
    updateRecordsResults();
    return;
  }
  if (!state.onboarded) {
    if (target.id === 'onboard-budget') {
      ui.onboardBudget = target.value;
      $$('.preset-chip').forEach(btn => btn.classList.toggle('is-active', btn.dataset.amount === String(ui.onboardBudget).replace(/[,，\s¥]/g, '')));
      $('#onboard-budget-wrap')?.classList.remove('has-error');
      const err = $('#onboard-error'); if (err) err.textContent = '';
    }
    return;
  }
  if (target.id === 'entry-amount' && entryDraft) {
    entryDraft.amount = sanitizeAmountInput(target);
    clearEntryErrorUi(target);
  } else if (target.id === 'entry-note' && entryDraft) {
    entryDraft.note = target.value;
    const count = $('#note-count');
    if (count) count.textContent = `${target.value.length}/60`;
  } else if (target.id === 'entry-date' && entryDraft) {
    entryDraft.date = target.value;
    if (entryDraft.error && entryDraft.errorField !== 'amount') clearEntryErrorUi(null);
  } else if (target.id === 'cat-name' && categoryDraft) {
    categoryDraft.name = target.value;
    categoryDraft.error = '';
    const err = $('#cat-error'); if (err) err.textContent = '';
    target.classList.remove('has-error');
    updateCategoryPreview();
  } else if (target.id === 'account-name' && accountDraft) {
    accountDraft.name = target.value;
    accountDraft.error = '';
    const err = $('#account-error'); if (err) err.textContent = '';
    target.classList.remove('has-error');
    updateAccountPreview();
  } else if (target.id === 'balance-amount-input') {
    target.value = sanitizeBalanceInput(target.value);
    const err = $('#balance-error'); if (err) err.textContent = '';
    target.classList.remove('has-error');
    updateBalancePreview();
  } else if (target.id === 'budget-total-input' || target.classList?.contains('budget-cat-input')) {
    target.value = sanitizeBudgetInput(target.value);
    const err = $('#budget-error'); if (err) err.textContent = '';
    updateBudgetSum();
  }
});

function sanitizeBudgetInput(value) {
  let v = String(value || '').replace(/[^\d.]/g, '');
  if (v.startsWith('.')) v = '0' + v;
  const dot = v.indexOf('.');
  if (dot !== -1) {
    v = v.slice(0, dot + 1) + v.slice(dot + 1).replace(/\./g, '').slice(0, 2);
    v = v.slice(0, dot + 3);
  }
  v = v.replace(/^0+(?=\d)/, '');
  v = v.replace(/^(\d{8})\d+/, '$1');
  return v;
}

function sanitizeBalanceInput(value) {
  const raw = String(value || '').replace(/[−–—]/g, '-').replace(/[^\d.-]/g, '');
  const negative = raw.startsWith('-');
  let v = raw.replace(/-/g, '');
  if (v.startsWith('.')) v = '0' + v;
  const dot = v.indexOf('.');
  if (dot !== -1) {
    v = v.slice(0, dot + 1) + v.slice(dot + 1).replace(/\./g, '').slice(0, 2);
    v = v.slice(0, dot + 3);
  }
  v = v.replace(/^0+(?=\d)/, '');
  v = v.replace(/^(\d{8})\d+/, '$1');
  if (v === '' && negative) return '-';
  return (negative ? '-' : '') + v;
}

document.addEventListener('change', event => {
  const target = event.target;
  if (!target) return;
  if (target.id === 'entry-account' && entryDraft) { entryDraft.accountId = target.value; clearEntryErrorUi(null); }
  else if (target.id === 'entry-date' && entryDraft) { entryDraft.date = target.value; if (entryDraft.error && entryDraft.errorField !== 'amount') clearEntryErrorUi(null); }
  else if (target.id === 'record-category-select') {
    ui.recordCategory = target.value;
    renderApp();
  }
});

document.addEventListener('submit', event => {
  const form = event.target;
  if (!form || !form.id) return;
  if (form.id === 'entry-form') { event.preventDefault(); saveEntry(); }
  else if (form.id === 'category-form') { event.preventDefault(); saveCategory(); }
  else if (form.id === 'account-form') { event.preventDefault(); saveAccount(); }
  else if (form.id === 'budget-form') { event.preventDefault(); saveBudget(); }
  else if (form.id === 'balance-form') { event.preventDefault(); saveBalance(); }
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    if (confirmResolver) { event.preventDefault(); resolveConfirm(false); return; }
    if ($('#modal-root').children.length) { event.preventDefault(); closeModal(); return; }
    if (ui.monthPickerOpen) { event.preventDefault(); closeMonthPopoverUi(); return; }
    return;
  }
  if (event.key === 'Tab' && (confirmResolver || $('#modal-root').children.length)) {
    trapFocus(event);
    return;
  }
  if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'n') {
    if (state.onboarded && !confirmResolver && !$('#modal-root').children.length) {
      event.preventDefault();
      openEntryModal();
    }
    return;
  }
  if (event.key === 'Enter' && state.onboarded && event.target && event.target.id === 'onboard-budget') {
    event.preventDefault();
    startOnboarding(false);
    return;
  }
  if ((event.key === 'Enter' || event.key === ' ') && event.target?.classList?.contains('tx-row')) {
    event.preventDefault();
    event.target.click();
  }
});

// ============================================================
// 启动
// ============================================================

async function init() {
  try {
    if (!window.ledger || !window.ledger.loadData) throw new Error('本机存储接口不可用');
    const loaded = await window.ledger.loadData();
    if (loaded && loaded.path) appInfo.dataPath = loaded.path;
    if (loaded && loaded.data) {
      try {
        state = M.normalizeState(loaded.data);
        state.isDemo = state.transactions.some(t => t.demo);
        if (loaded.recovered) {
          setTimeout(() => toast('主数据文件异常，已从最近备份恢复。', 'info'), 450);
        }
      } catch (error) {
        console.error('账本数据校验失败', error);
        state = M.createEmptyState(new Date());
        state.onboarded = false;
        setTimeout(() => toast(`原账本数据无法识别：${error.message}`, 'error'), 400);
      }
    } else {
      state = M.createEmptyState(new Date());
      if (loaded && loaded.error) {
        setTimeout(() => toast('账本文件无法读取，建议从备份恢复。', 'error'), 400);
      }
    }
    ui = freshUi();
    ui.selectedMonth = M.currentMonthKey(new Date());
    renderApp();
    if (state.onboarded) {
      try {
        appInfo = await window.ledger.getInfo();
        if ($('#data-path') && appInfo.dataPath) $('#data-path').textContent = appInfo.dataPath;
      } catch { /* 信息读取不影响使用 */ }
    }
  } catch (error) {
    console.error('初始化失败', error);
    state = M.createEmptyState(new Date());
    renderOnboarding();
    setTimeout(() => toast(`启动时遇到问题：${error.message || '未知错误'}`, 'error'), 300);
  }
}

init();
