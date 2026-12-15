// Per-language views of the site chrome strings: STR, ACCT_SHORT, V3 (rate ticker / CTA / mega feature tiles / footer lines)
// and QM (the centre "quick menu" sheet). The TEXT of every language lives in src/data/<code>/ui.json (see src/lib/i18n.mjs);
// this file only holds the English skeleton of the two structured tables (links, icons paths, ids) and turns the dictionary
// back into the shapes chrome.mjs has always read, for ANY language code (a language without ui.json shows the English text).
import { BRAND } from '../config/brand.mjs';
import { uiGroup, localizeTree, langView } from '../lib/i18n.mjs';

// chrome.* entries -> { skip, langLabel, theme, ... } (names are the old STR keys)
export const STR = langView((lang) => uiGroup(lang, 'chrome'), 'STR');
export const ACCT_SHORT = langView((lang) => uiGroup(lang, 'chrome').acctShort, 'ACCT_SHORT');

// ---- V3 skeleton (English; ids give stable dictionary keys, links of other languages are derived by hrefFor) ----
const V3_SKEL = {
  tick: 'Gold rebate', cta: 'Get Rebates', ctaHref: '/en/rebate-signup', line: ['Every lot', 'pays you back'], contact: 'Contact', contactHref: '/en/contact-us',
  ib: 'Official IB partner of Exness · XM · Vantage', ibK: 'Official IB partner',
  feat: [
    { id: 'terminal', k: 'Rebate Terminal', t: 'How much do you get back?', d: 'Drag your lots once and see the Exness, XM and Vantage rebates side by side.', href: '/en#bc-calc', img: 'bc-hero-home', go: 'Calculate' },
    { id: 'app', k: 'BackComTrader App', t: 'Track rebates every day', d: 'Fees, volume and rebates by broker, withdrawals in one place.', href: '/app', img: 'bc-hero-app', go: 'Open the App' },
    { id: 'chart', k: 'New', t: 'BackComTrader chart', d: 'Candles, indicators and drawing tools plus Signal, News, Training and Quant tabs.', href: '/en/tools/chart', img: 'bc-hero-chart', go: 'Open the chart' },
    { id: 'telegram', k: 'Community', t: 'BackComTrader on Telegram', d: 'Q&A, rebate updates and broker events every day.', href: 'https://t.me/backcomtrader_vn', img: 'bc-spot-users', go: 'Join' },
  ],
  soc: { Facebook: 'BackComTrader', YouTube: '@backcomtradervn', Telegram: BRAND.handles.telegramClub.slice(8), TikTok: '@backcomtrader.vn', X: '@backcomtradervn' },
};
export const V3 = langView((lang) => localizeTree(V3_SKEL, 'v3', lang), 'V3');

// ---- QM skeleton: [label, href, svg path] rows are objects here and tuples again in the view ----
const QM_SKEL = {
  title: 'Quick menu', home: 'Go to Home', homeD: 'BackComTrader home page', close: 'Close menu',
  brokers: 'Open an account & get rebates', tools: 'Trading tools', learn: 'Learn, perks & community',
  tool: [
    { id: 'gold', label: 'Gold price', href: '/en/gold-price', path: 'M12 3 4 9l8 12 8-12-8-6Zm-8 6h16M12 3v18' },
    { id: 'calendar', label: 'Economic calendar', href: '/en/tools/economic-calendar', path: 'M4 6h16v14H4zM4 10h16M8 3v4m8-4v4' },
    { id: 'position', label: 'Position size', href: '/en/tools/position-size-calculator', path: 'M6 3h12v18H6zM9 7h6M9 12h1m4 0h1M9 16h1m4 0h1' },
    { id: 'checker', label: 'Account checker', href: '/en/tools/account-checker', path: 'M12 3 5 6v6c0 4 3 7 7 9 4-2 7-5 7-9V6l-7-3Zm-3 9 2 2 4-4' },
    { id: 'compare', label: 'Compare rebates', href: '/en/so-sanh-hoan-phi-cac-san', path: 'M4 20V10m6 10V4m6 16v-7m4 7H2' },
    { id: 'hours', label: 'Market hours', href: '/en/tools/forex-market-hours', path: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2' },
    { id: 'feargreed', label: 'Fear & Greed', href: '/en/tools/fear-greed-index', path: 'M4 16a8 8 0 0 1 16 0M12 16l4-5M7 16h.01M17 16h.01M12 8v.01' },
    { id: 'all', label: 'All tools', href: '/en/tools', path: 'M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z' },
  ],
  learnL: [
    { id: 'academy', label: 'Academy', href: '/app/hoc-vien', path: 'M3 9l9-5 9 5-9 5-9-5Zm4 3v5c3 2 7 2 10 0v-5' },
    { id: 'library', label: 'Library', href: '/en/library', path: 'M5 4h4v16H5zm6 0h4v16h-4zm6 2 3 .8-3.6 13.2-3-.8' },
    { id: 'blog', label: 'Blog', href: '/en/blog', path: 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h4' },
    { id: 'vip', label: 'VIP', href: '/en/vip', path: 'm3 8 4 4 5-7 5 7 4-4-2 11H5L3 8Z' },
    { id: 'promos', label: 'Promotions', href: '/en/bonus', path: 'M20 12v8H4v-8m16 0H4m16 0V8H4v4m8-4v12m0-12c-2 0-5-1-5-3s3-2 5 3c2-5 5-5 5-3s-3 3-5 3Z' },
    { id: 'copy', label: 'Copy Trading', href: '/en/copy-trading', path: 'M9 9h10v11H9zM5 15V4h10' },
    { id: 'ib', label: 'IB partner', href: '/en/partner', path: 'M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-5 8c0-3 2-5 5-5s5 2 5 5m1-4c3 0 6 1 6 4' },
    { id: 'telegram', label: 'Telegram', href: 'https://t.me/backcomtrader_vn', path: 'M21 4 3 11l6 2m12-9-3 16-6-5m9-11-12 9m3 2v4l2-2' },
  ],
};
export const QM_KEYS = QM_SKEL;
export const QM = langView((lang) => {
  const q = localizeTree(QM_SKEL, 'qm', lang);
  const rows = (l) => l.map((r) => [r.label, r.href, r.path]);
  return { ...q, tool: rows(q.tool), learnL: rows(q.learnL) };
}, 'QM');
export const V3_SKELETON = V3_SKEL;
