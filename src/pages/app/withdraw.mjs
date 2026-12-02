// BackComTrader /app — Withdraw: /app/rebates/withdraw (source /dashboard/withdraw).
// Ledger APP-16, APP-101…APP-104. OWNER: app builder 3 (money flows). Hydrated by /assets/js/app/withdraw.js through api.js;
// in demo mode every write is simulated (no funds move).
import { both, T } from './_shell.mjs';
import { moneyPage, moneyRoot, headSkeleton } from './rebates.mjs';

export default async (ctx) => both((lang) => {
  const t = T(lang);
  return moneyPage(ctx, lang, {
    path: '/rebates/withdraw', title: t('dashboard/transactions:wd.title'),
    body: moneyRoot('withdraw', 'dashboard/transactions', `${headSkeleton({ title: t('dashboard/transactions:wd.title'), desc: t('dashboard/transactions:wd.subtitle'), kpis: 0 })}<div class="m-wgridmain"><div class="m-wmain"><div class="m-sk" style="height:160px;border-radius:16px"></div><div class="m-sk" style="height:160px;border-radius:16px"></div><div class="m-sk" style="height:160px;border-radius:16px"></div></div><div class="m-sk" style="height:320px;border-radius:16px"></div></div>`),
    css: ['/assets/css/app/history.css', '/assets/css/app/withdraw.css'], modules: ['/assets/js/app/withdraw.js'],
  });
});
