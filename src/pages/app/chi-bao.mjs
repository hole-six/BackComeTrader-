// BackComTrader /app — indicator library "Chỉ báo" (owner request 2026-12-05): /app/chi-bao (all), /app/chi-bao/mt5,
// /app/chi-bao/mt4 and the /vi/app/... twins. Signed-in members download the owner's MT4/MT5 indicators for free, watch
// the YouTube guide on the page (click-to-play) and read the install guide. Its own sidebar group (Chỉ báo → MT4 / MT5),
// no longer the chart's indicator menu. Data: GET /api/user/indicators; download: POST /api/user/indicators/:id/download
// -> short-lived signed URL (server/routes/indicators.mjs). Views: assets/js/app/indicators-view.js (shared with the
// public teaser /vi/chi-bao, /en/indicators). Detail pages are #slug on the same page (?i=slug is accepted).
import { appPage, both } from './_shell.mjs';

const PAGES = [
  { path: '/chi-bao', platform: '', title: { vi: 'Thư viện chỉ báo', en: 'Indicator library' } },
  { path: '/chi-bao/mt5', platform: 'MT5', title: { vi: 'Tải Metatrader 5 + chỉ báo MT5', en: 'Download MetaTrader 5 + MT5 indicators' } },
  { path: '/chi-bao/mt4', platform: 'MT4', title: { vi: 'Tải Metatrader 4 + chỉ báo MT4', en: 'Download MetaTrader 4 + MT4 indicators' } },
];

const body = (lang, platform) => `<div class="ib ib-app" data-ib-root data-ib-platform="${platform}" aria-busy="true">
  <div class="ib-skel" aria-hidden="true"><i class="ib-skel-hero"></i><i class="ib-skel-spot"></i><i class="ib-skel-row"></i></div>
  <p class="ib-sr" role="status">${lang === 'vi' ? 'Đang tải thư viện chỉ báo…' : 'Loading the indicator library…'}</p>
</div>`;

export default async (ctx) => PAGES.flatMap((p) => both((lang) => appPage(ctx, {
  wrap: false, lang, path: p.path, title: p.title[lang], body: body(lang, p.platform),
  css: ['/assets/css/app/chi-bao.css'], modules: ['/assets/js/app/chi-bao.js'],
})));
