// BackComTrader /app — Connect Exchanges / Connect Brokers: /app/rebates/connect?type=crypto|forex
// (source /dashboard/exchanges/connect). Ledger APP-12, APP-91…APP-94. OWNER: app builder 3 (money flows).
// "My accounts" management lives in the Crypto/Forex Rebates lists (rebates.mjs: status tabs, reconnect, remove, verify).
import { both, T, esc } from './_shell.mjs';
import { moneyPage, moneyRoot } from './rebates.mjs';

const body = (lang) => {
  const t = T(lang);
  return moneyRoot('connect', 'dashboard/exchanges/connect', `<header class="m-dhead m-chead"><div class="m-dhead__l"><div class="m-min0"><h1 class="m-dh1">${esc(t('dashboard/exchanges/connect:v2.title'))}</h1><p class="m-csub">${esc(t('dashboard/exchanges/connect:v2.subtitle'))}</p></div></div></header><div class="m-cload"></div>`);
};

export default async (ctx) => both((lang) => moneyPage(ctx, lang, {
  path: '/rebates/connect', title: T(lang)('dashboard/exchanges/connect:v2.title'), body: body(lang),
  css: ['/assets/css/app/accounts.css'], modules: ['/assets/js/app/accounts.js'],
}));
