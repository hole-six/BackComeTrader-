// BackComTrader /app — Notifications (/app/notifications, source /dashboard/notifications, ledger APP-42) and the in-app
// 404 (/app/404, source /dashboard/404, ledger APP-48). OWNER: app-verify (added because the shell's bell "View all" and
// mobile bell link to /app/notifications). The list is hydrated by /assets/js/app/notifications.js from the shell's
// notification store (GET /api/user/notifications, demo data in demo mode); nothing account-specific is baked in.
import { appPage, both, T, esc, icon, appUrl } from './_shell.mjs';

function notificationsBody(lang) {
  const t = T(lang);
  const n = (k) => esc(t(`dashboard/notifications:page.${k}`));
  return `<div class="ap-page nf" data-nf>
<header class="nf-head"><div class="nf-head-l"><h1 class="nf-h1">${lang === 'vi' ? 'Thông báo' : 'Notifications'}</h1></div>
<div class="ap-push-links"><a class="ap-btn-ghost is-sm" href="${appUrl(lang, '/settings/push')}">${icon('bell')}${lang === 'vi' ? 'Thông báo trên thiết bị' : 'Device notifications'}</a>
</div></header>
<nav class="sc-nav" aria-label="${lang === 'vi' ? 'Thông báo và hỗ trợ' : 'Announcements and support'}"><a href="${appUrl(lang, '/notifications')}" class="ap-btn-ghost" aria-current="page">${lang === 'vi' ? 'Thông báo tổng' : 'Announcements'}</a><a href="${appUrl(lang, '/support')}" class="ap-btn-ghost">${lang === 'vi' ? 'Hỗ trợ trực tuyến' : 'Online support'}</a></nav>
<article class="ap-card nf-notice" data-nf-notice hidden aria-live="polite"><h2></h2><p></p><a class="ap-btn is-sm" hidden></a></article>
<section class="nf-broadcast" aria-labelledby="nf-broadcast-title"><h2 id="nf-broadcast-title">${lang === 'vi' ? 'Thông báo tổng' : 'Announcements'}</h2><div class="nf-announcements" data-nf-announcements><p class="nf-loading">${n('loading')}</p></div></section>
<div class="nf-personal-head"><h2>${lang === 'vi' ? 'Thông báo tài khoản' : 'Account notifications'}</h2><button type="button" class="ap-btn-ghost is-sm nf-all" data-nf-readall disabled>${icon('check')}<span>${n('mark_all_read')}</span></button></div>
<section class="nf-box" data-nf-list aria-live="polite" data-empty="${n('no_notifications')}"><p class="nf-loading">${n('loading')}</p></section>
</div>`;
}

function notFoundBody(lang) {
  const t = T(lang);
  const f = (k) => esc(t(`dashboard/404:${k}`));
  return `<div class="ap-page nf-404" data-nf-404>
<div class="nf-404-glow" aria-hidden="true"></div>
<p class="nf-404-code font-display" aria-hidden="true">404</p>
<h1 class="nf-404-t">${f('title')}</h1>
<p class="nf-404-d">${f('description')}</p>
<div class="nf-404-act"><a class="ap-btn is-lg" href="${appUrl(lang, '/dashboard')}">${icon('home')}<span>${f('back_to_dashboard')}</span></a><a class="ap-btn-ghost nf-404-ghost" href="${appUrl(lang, '/support')}">${icon('mail')}<span>${f('contact_support')}</span></a></div>
</div>`;
}

export default async (ctx) => [
  ...both((lang) => appPage(ctx, {
    lang, path: '/notifications', title: T(lang)('dashboard/notifications:page.title'),
    body: notificationsBody(lang), wrap: false,
    css: ['/assets/css/app/notifications.css', '/assets/css/app/support.css'], modules: ['/assets/js/app/notifications.js'],
    i18n: ['dashboard/notifications'],
  })),
  ...both((lang) => appPage(ctx, {
    lang, path: '/404', title: T(lang)('dashboard/404:title'),
    body: notFoundBody(lang), wrap: false,
    css: ['/assets/css/app/notifications.css'],
  })),
];
