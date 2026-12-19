// 简记 · 线性图标库（24 × 24，统一 1.8 描边）
// 精简、克制，避免不同平台 Emoji 风格不一致。

export const ICONS = {
  grid: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01" stroke-width="3"/>',
  chartPie: '<path d="M21 12A9 9 0 1 1 12 3v9z"/><path d="M15.5 3.6A9 9 0 0 1 20.4 8.5h-4.9Z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.2"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/>',
  settings: '<path d="M4 6h9M19 6h1M4 12h2M10 12h10M4 18h6M16 18h4"/><circle cx="16" cy="6" r="2.2"/><circle cx="8" cy="12" r="2.2"/><circle cx="13" cy="18" r="2.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  chevronLeft: '<path d="m15 5-7 7 7 7"/>',
  chevronRight: '<path d="m9 5 7 7-7 7"/>',
  chevronDown: '<path d="m5 9 7 7 7-7"/>',
  chevronUp: '<path d="m5 15 7-7 7 7"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
  edit: '<path d="M4 20h4l11-11a2.2 2.2 0 0 0-3.1-3.1L5 16.8Z"/><path d="m14.5 6.5 3 3"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m5 12 4.2 4.2L19 6.5"/>',
  arrowRight: '<path d="M4 12h16M14 6l6 6-6 6"/>',
  arrowUpRight: '<path d="M7 17 17 7M8 7h9v9"/>',
  arrowDownLeft: '<path d="M17 7 7 17M16 17H7V8"/>',
  chevronDownSmall: '<path d="m6 9 6 6 6-6"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  fileText: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h5M9 12h6M9 16h6"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.5 3.1 7.9 7.5 9.5 4.4-1.6 7.5-5 7.5-9.5V6Z"/><path d="m8.5 12 2.3 2.3 4.7-4.8"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01" stroke-width="2.2"/>',
  alertTriangle: '<path d="M12 3.5 2.8 19.5h18.4Z"/><path d="M12 9v5M12 17h.01" stroke-width="2.1"/>',
  leaf: '<path d="M20 4C11 4 5 8.5 5 15c0 2.5 1.5 4 4 4 6.5 0 11-6 11-15Z"/><path d="M4 21c2-6 6-9.5 11-12"/>',
  utensils: '<path d="M6 3v7M3.5 3v4a2.5 2.5 0 0 0 5 0V3M6 10v11M17 3c-2 2-3 4.5-3 8h4M17 3v18"/>',
  coffee: '<path d="M4 8h14v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5Z"/><path d="M18 10h1.5a3 3 0 0 1 0 6H18M8 3v2M12 3v2"/>',
  bus: '<rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 11h16M8 18v3M16 18v3M8 14h.01M16 14h.01" stroke-width="2.1"/>',
  shoppingBag: '<path d="M5 7h14l1.2 14H3.8Z"/><path d="M8.5 10V7a3.5 3.5 0 0 1 7 0v3"/>',
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
  receipt: '<path d="M5 3h14v18l-2.3-1.6L14.3 21 12 19.4 9.7 21l-2.4-1.6L5 21Z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  gamepad: '<rect x="2.5" y="7.5" width="19" height="10" rx="5"/><path d="M7 10.5v4M5 12.5h4M15.5 11.5h.01M18 13.5h.01" stroke-width="2.1"/>',
  heartPulse: '<path d="M20.8 5.7a5.2 5.2 0 0 0-7.4 0L12 7.1l-1.4-1.4a5.2 5.2 0 0 0-7.4 7.4L12 21l8.8-7.9a5.2 5.2 0 0 0 0-7.4Z"/><path d="M3.5 12h5l1.5-3 3 6 1.5-3h6" stroke-width="1.6"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2Z"/><path d="M4 19a2 2 0 0 1 2-2h13M8 7h7M8 11h5"/>',
  gift: '<rect x="3" y="8" width="18" height="5" rx="1"/><path d="M5 13v8h14v-8M12 8v13"/><path d="M12 8H8.5A2.5 2.5 0 1 1 11 5.5ZM12 8h3.5A2.5 2.5 0 1 0 13 5.5Z"/>',
  more: '<circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
  award: '<circle cx="12" cy="9" r="5.5"/><path d="m8.5 13.5-1 7 4.5-2.3 4.5 2.3-1-7"/>',
  trendingUp: '<path d="m3 17 6-6 4 4 8-9"/><path d="M15 6h6v6"/>',
  wallet: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H18v4"/><rect x="3" y="7" width="18" height="13" rx="3"/><path d="M16 13.5h3"/><circle cx="16.3" cy="13.5" r=".7" fill="currentColor" stroke="none"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  plane: '<path d="M21 3 3 10.5l7 2.5 2.5 7L21 3ZM10 13l4.5-4.5"/>',
  phone: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.8"/><path d="M10.5 18.5h3"/>',
  baby: '<circle cx="12" cy="8.8" r="5"/><path d="M8.2 20c.3-2.4 1.8-4 3.8-4s3.5 1.6 3.8 4M9.8 8h.01M14.2 8h.01M10.4 10.6c1 .8 2.2.8 3.2 0"/>',
  flame: '<path d="M12 22c4 0 7-2.8 7-7 0-3-1.7-5.3-4.3-7.8-.3 2-1.4 3-2.7 3.8.4-3.8-1.3-7-4.3-9 .2 3.8-2.7 6.4-2.7 11.5C5 18.5 8 22 12 22Z"/><path d="M12 18c1.6 0 3-1.2 3-3 0-1.3-.8-2.3-2-3.3-.2 1-1 1.5-1.8 2.1-.7.5-1.2 1.2-1.2 2.2 0 1.3.9 2 2 2Z"/>',
  sparkles: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8ZM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8Z"/>',
  piggyBank: '<path d="M4.5 12.5A6.5 6.5 0 0 1 11 6h3.5l1.5-2 1.2 2.4c1.2.5 2.1 1.2 2.8 2.1l1.5.5v3l-1.5.4a6.6 6.6 0 0 1-1.8 2.6V18h-3v-1.5h-3V18h-3v-2.2a6.5 6.5 0 0 1-4.7-3.3Z"/><path d="M16 10.5h.01" stroke-width="2.2"/><path d="M2.5 11.5H2M15.5 19v1.5"/>',
  heart: '<path d="M20.8 5.7a5.2 5.2 0 0 0-7.4 0L12 7.1l-1.4-1.4a5.2 5.2 0 0 0-7.4 7.4L12 21l8.8-7.9a5.2 5.2 0 0 0 0-7.4Z"/>',
  folder: '<path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h4L12 7h6.5A2.5 2.5 0 0 1 21 9.5v8A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5Z"/>',
  refresh: '<path d="M20 4v6h-6M4 20v-6h6"/><path d="M6.2 8.5A7 7 0 0 1 19 10l1 2M3 12l1 2a7 7 0 0 0 12.8 1.5"/>',
  coins: '<circle cx="9" cy="9" r="6"/><path d="M15.5 5.3A6 6 0 1 1 8.7 16M9 6v6M7 8.2h4M7 10h4"/>',
  circleCheck: '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.8 2.8L16 9"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  lightbulb: '<path d="M9 18h6M10 21h4"/><path d="M8.5 15.5a6 6 0 1 1 7 0c-.8.7-1 1.4-1 2.5h-5c0-1.1-.2-1.8-1-2.5Z"/>',
  barChart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  mapPin: '<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  note: '<path d="M5 4h14v16H5Z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  gridSpark: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8Z"/>',
  emptyWallet: '<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M4 7V6.5A2.5 2.5 0 0 1 6.5 4H18v3M16 13.5h3"/><circle cx="16.3" cy="13.5" r=".7" fill="currentColor" stroke="none"/>',
  handCoins: '<path d="M12 4v8M9 7.5c1.5 1 4.5 1 6 0M9 10c1.5 1 4.5 1 6 0"/><path d="M3 14.5c2.5 0 4.5.5 6.5 1.8h3.2a1.8 1.8 0 0 1 0 3.6H8M3 14.5v6h5.2l7.3 1.2a3 3 0 0 0 3.7-2.1l1.8-5.1"/>'
};

export function icon(name, size = 20, className = '') {
  const body = ICONS[name] || ICONS.more;
  return `<svg class="icon ${className}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}

export function brandMark(size = 38) {
  return `<svg class="brand-mark" width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="brandGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#317A5D"/><stop offset="1" stop-color="#245C47"/>
      </linearGradient>
    </defs>
    <rect width="48" height="48" rx="14" fill="url(#brandGrad)"/>
    <path d="M12.5 14.5c0-1.4 1.1-2.5 2.5-2.5h5.5c1.4 0 2.5 1.1 2.5 2.5v21l-5.2-2.8-5.3 2.8Z" fill="#FBFDF9"/>
    <path d="M24.5 14.5c0-1.4 1.1-2.5 2.5-2.5H33c1.4 0 2.5 1.1 2.5 2.5v21l-5.3-2.8-5.2 2.8-1.5-.8V14.5Z" fill="#DCEDE2"/>
    <path d="M16.5 18h3.5M16.5 22h3.5M28.5 18H32M28.5 22H32" stroke="#3B8064" stroke-width="1.7" stroke-linecap="round"/>
    <path d="M34 9.5c2.8-.1 4.7 1.1 5.3 3.6-2.6.4-4.5-.8-5.3-3.6Z" fill="#F0CB74"/>
  </svg>`;
}
