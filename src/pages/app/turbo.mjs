// BackComTrader /app — Exness Turbo user page: /app/exness-turbo (source /dashboard/exness-turbo).
// Ledger APP-17, APP-105, APP-106. OWNER: app builder 3 (money flows). Hydrated by /assets/js/app/turbo.js through api.js
// (GET /api/user/exness-turbo?period=YYYY-MM&page=N; demo fallback in rebates.js).
import { both, T, esc } from './_shell.mjs';
import { moneyPage, moneyRoot } from './rebates.mjs';

const body = (lang) => {
  const t = T(lang);
  const U = (k) => t(`dashboard/exness-turbo:${k}`);
  return moneyRoot('turbo', 'dashboard/exness-turbo', `<header class="m-thead2"><div class="m-thead2__l"><span class="m-exmono"><img src="/assets/img/brand/brokers/exness.webp" alt="Exness" width="28" height="28"><b>exness</b></span><div class="m-min0"><p class="m-tcob">${esc(U('cobrand'))}</p><h1 class="m-th1">${esc(U('title'))}</h1><p class="m-tsub">${esc(U('subtitle'))}</p></div></div></header><div class="m-tbody0"><div class="m-sk" style="height:160px;border-radius:12px"></div></div>`);
};

export default async (ctx) => both((lang) => moneyPage(ctx, lang, {
  path: '/exness-turbo', title: T(lang)('dashboard/exness-turbo:title'), body: body(lang),
  css: ['/assets/css/app/turbo.css'], modules: ['/assets/js/app/turbo.js'],
}));
