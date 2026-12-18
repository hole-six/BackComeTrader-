// BackComTrader /app — Transaction History: /app/rebates/transactions (source /dashboard/transactions).
// Owner 2026-12-17: deposits / withdrawals are hidden for now (money goes straight to the broker). See docs/DECISIONS.md "Deposits and withdrawals hidden".
// The page is now a tiny redirect to the broker rebates list. The full page is in git history; /assets/js/app/history.js is still shipped.
import { both } from './_shell.mjs';
import { cryptoRedirect } from './rebates.mjs';

export default async (ctx) => both((lang) => cryptoRedirect(ctx, lang, '/rebates/transactions'));
