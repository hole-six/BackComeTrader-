// BackComTrader /app — Rebates: Crypto Rebates (/app/rebates/crypto, source /dashboard/exchanges), Forex Rebates
// (/app/rebates/forex, source /dashboard/forex-exchanges) and their detail pages (/app/rebates/{crypto,forex}/detail?id=N,
// source /dashboard/exchanges/[id] and /dashboard/forex-exchanges/[id]; the JS also accepts /…/detail/N for a future backend).
// Ledger APP-10, APP-11, APP-13, APP-14, APP-82…APP-90. OWNER: app builder 3 (money flows).
// Pages are render functions only: data is hydrated client-side by /assets/js/app/rebates.js through api.js (demo fallback).
import { appPage, both, T, esc } from './_shell.mjs';

export const MONEY_CSS = '/assets/css/app/rebates.css';
export const MONEY_JS = '/assets/js/app/rebates.js';
export const NS_EX = ['dashboard/exchanges', 'dashboard/exchanges/connect', 'dashboard/transactions', 'dashboard/exness-turbo'];

const sk = (st) => `<div class="m-sk" style="${st}" aria-hidden="true"></div>`;
/** Server-rendered first paint (the client replaces it): page header + 4 KPI skeleton cards. */
export function headSkeleton({ title, desc, action = '', kpis = 4 }) {
  return `<div class="m-head"><div class="m-head__main"><div class="m-head__row"><h1 class="m-h1">${esc(title)}</h1></div><p class="m-sub">${esc(desc)}</p></div>${action}</div>
${kpis ? `<div class="m-kpis">${Array.from({ length: kpis }, () => `<div class="m-kpi">${sk('height:28px;width:60%;border-radius:8px')}${sk('height:28px;width:112px;margin-top:12px;border-radius:8px')}</div>`).join('')}</div>` : ''}`;
}
/** Root wrapper every money page uses: data-m-page selects the controller, data-m-ns the default i18n namespace. */
const NARROW = new Set(['crypto-detail', 'forex-detail', 'connect', 'withdraw', 'turbo']); // source max-w-[1200px] pages
export const moneyRoot = (page, ns, inner, attrs = '') => `<div class="m-root${NARROW.has(page) ? ' is-narrow' : ''}" data-m-page="${page}" data-m-ns="${ns}" ${attrs}><div data-m-body>${inner}</div><noscript><p class="m-noscript">JavaScript is required for the BackComTrader app.</p></noscript></div>`;

/** appPage wrapper with the money CSS/JS. extra: { css, modules } of the page itself. */
export function moneyPage(ctx, lang, { path, title, body, css = [], modules = [], i18n = NS_EX }) {
  return appPage(ctx, { lang, path, title, body, css: [MONEY_CSS, ...css], modules: [MONEY_JS, ...modules], i18n, wrap: false });
}

export default async (ctx) => [
  ...both((lang) => { const t = T(lang); return moneyPage(ctx, lang, { path: '/rebates/crypto', title: t('dashboard/exchanges:crypto.title'), body: moneyRoot('crypto', 'dashboard/exchanges', headSkeleton({ title: t('dashboard/exchanges:crypto.title'), desc: t('dashboard/exchanges:crypto.description') })) }); }),
  ...both((lang) => { const t = T(lang); return moneyPage(ctx, lang, { path: '/rebates/forex', title: t('dashboard/exchanges:forex.title'), body: moneyRoot('forex', 'dashboard/exchanges', headSkeleton({ title: t('dashboard/exchanges:forex.title'), desc: t('dashboard/exchanges:forex.description') })) }); }),
  ...both((lang) => { const t = T(lang); return moneyPage(ctx, lang, { path: '/rebates/crypto/detail', title: `Crypto — ${t('dashboard/exchanges:crypto.detail.title')}`, body: moneyRoot('crypto-detail', 'dashboard/exchanges', `<div class="m-dpage">${sk('height:40px;width:320px;border-radius:10px')}</div>`) }); }),
  ...both((lang) => { const t = T(lang); return moneyPage(ctx, lang, { path: '/rebates/forex/detail', title: `Forex — ${t('dashboard/exchanges:forex.detail.title')}`, body: moneyRoot('forex-detail', 'dashboard/exchanges', `<div class="m-dpage">${sk('height:40px;width:320px;border-radius:10px')}</div>`) }); }),
];
