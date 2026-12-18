// BackComTrader /app — Withdraw: /app/rebates/withdraw (source /dashboard/withdraw).
// Owner 2026-12-17: deposits / withdrawals are hidden for now (money goes straight to the broker). See docs/DECISIONS.md "Deposits and withdrawals hidden".
// The page is now a tiny redirect to the broker rebates list so old links and bookmarks keep working. The full page is in git history
// (commit before this change) together with /assets/js/app/withdraw.js, which is still shipped.
import { both } from './_shell.mjs';
import { cryptoRedirect } from './rebates.mjs';

export default async (ctx) => both((lang) => cryptoRedirect(ctx, lang, '/rebates/withdraw'));
