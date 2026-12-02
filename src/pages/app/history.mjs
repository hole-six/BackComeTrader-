// BackComTrader /app — Transaction History: /app/rebates/transactions (source /dashboard/transactions).
// Ledger APP-15, APP-95…APP-100. OWNER: app builder 3 (money flows). Hydrated by /assets/js/app/history.js through api.js.
import { both, T } from './_shell.mjs';
import { moneyPage, moneyRoot, headSkeleton } from './rebates.mjs';

export default async (ctx) => both((lang) => {
  const t = T(lang);
  return moneyPage(ctx, lang, {
    path: '/rebates/transactions', title: t('dashboard/transactions:v2.title'),
    body: moneyRoot('transactions', 'dashboard/transactions', headSkeleton({ title: t('dashboard/transactions:v2.title'), desc: t('dashboard/transactions:v2.subtitle') })),
    css: ['/assets/css/app/history.css'], modules: ['/assets/js/app/history.js'],
  });
});
