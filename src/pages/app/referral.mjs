// BackComTrader /app — customer referral (source /dashboard/referral).
// Owner 2026-12-21: "giới thiệu khách" / referral code is hidden from the app (menu, page, dashboard, settings, sign-up field).
// The page is now a tiny redirect to the dashboard. The full page is in git history; the API, the stored codes and the personal
// XM / Vantage links stay on the server (a ?ref= / ?referral_code= link still fills the hidden sign-up field).
import { both } from './_shell.mjs';
import { cryptoRedirect } from './rebates.mjs';

export default async (ctx) => both((lang) => cryptoRedirect(ctx, lang, '/referral', '/'));
