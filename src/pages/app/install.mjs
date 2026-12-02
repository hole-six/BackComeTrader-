// BackComTrader /app — Install App (source /dashboard/install-app). Ledger APP-47, APP-124.
// Device detection + install prompt run in /assets/js/app/tools.js ([data-in]). The source app shipped no manifest or
// service worker (404), so BackComTrader ships its own: /app-manifest.webmanifest (EN, scope /app/), /vi/app/manifest.json
// (VI, scope /vi/app/) and /app-sw.js (registered by tools.js on app pages for both scopes).
import { appPage, both } from './_shell.mjs';
import { T, esc, icon, muse, KIT_CSS, KIT_JS, readJSON } from './tools-kit.mjs';

function steps(items) {
  return `<ol class="in-steps">${items.map((x, i) => `<li class="in-step"><span class="pk-num">${i + 1}</span><div class="pk-minw0"><p class="in-step-t">${esc(x.t)}</p><p class="in-step-d">${esc(x.d)}</p></div></li>`).join('')}</ol>`;
}
const card = (key, title, badge, inner) => `<section class="ap-card in-card" data-in-card="${key}"><header class="in-card-h"><h2 class="pk-h2">${esc(title)}</h2><span class="in-badge" data-in-badge="${key}" hidden>${esc(badge)}</span></header><div class="in-card-b">${inner}</div></section>`;

function body(lang) {
  const t = T(lang);
  // The source copy names its own host (app.backcom.io); show this app's real host instead (filled by tools.js [data-in-host]).
  const N = (k, v) => t(`dashboard/navigation:install.${k}`, v).split('app.backcom.io').join('HOSTTOKEN').split('backcomtrader.vn/app').join('HOSTTOKEN');
  const badge = N('this_device');
  const ios = [1, 2, 3, 4].map((n) => ({ t: N(`ios_s${n}_t`), d: N(`ios_s${n}_d`), img: N(`img${n}`) }));
  const stepper = `<div class="in-ios" data-in-steps>
<ol class="in-dots" role="list">${ios.map((_, i) => `<li><button type="button" class="in-dotb${i === 0 ? ' is-on' : ''}" data-in-dot="${i}" aria-label="${esc(N('step_of', { n: i + 1, total: 4 }))}">${i + 1}</button></li>`).join('<li class="in-line" aria-hidden="true"></li>')}</ol>
<div class="in-ios-body"><div class="in-phone" aria-hidden="true"><div class="in-phone-scr">${muse('bc-hero-app', 160, '', 'in-phone-art')}<div class="in-phone-bar"><span></span></div></div></div>
<div class="in-ios-steps">${ios.map((s, i) => `<div class="in-ios-step" data-in-step${i ? ' hidden' : ''}><p class="pk-eyebrow is-muted is-xs" data-in-of>${esc(N('step_of', { n: 1, total: 4 }).toUpperCase())}</p><h3 class="in-ios-t">${esc(s.t)}</h3><p class="in-ios-d">${esc(s.d)}</p><p class="sr-only">${esc(s.img)}</p></div>`).join('')}
<div class="in-ios-nav"><button type="button" class="ap-btn-ghost" data-in-back disabled>${esc(N('back'))}</button><button type="button" class="ap-btn" data-in-next>${esc(N('next'))}</button></div></div></div>
<p class="in-note">${icon('alert')}<span>${esc(N('ios_note'))}</span></p></div>`;
  const out = `<div class="ap-page in" data-in>
<header class="pk-head"><div class="pk-head-l"><h1 class="pk-h1">${esc(N('page_title'))}</h1><p class="pk-sub is-wide">${esc(N('page_sub'))}</p></div></header>
<section class="ap-card in-card in-this"><header class="in-card-h"><h2 class="pk-h2">${esc(badge)}</h2></header><div class="in-card-b"><p class="in-devline" data-in-device>&nbsp;</p><div class="in-status" data-in-status><p class="in-txt">${esc(N('checking'))}</p></div></div></section>
<div class="in-cards" data-in-cards>
${card('desktop', N('dev_desktop'), badge, steps([{ t: N('desk_s1_t'), d: N('desk_s1_d') }, { t: N('desk_s2_t'), d: N('desk_s2_d') }]))}
${card('ios', 'iPhone / iPad', badge, stepper)}
${card('android', 'Android', badge, steps([1, 2, 3].map((n) => ({ t: N(`and_s${n}_t`), d: N(`and_s${n}_d`) }))))}
</div>
</div>`;
  return out.split('HOSTTOKEN').join('<span data-in-host>BackComTrader</span>');
}

export default async (ctx) => {
  const base = readJSON('public/app-manifest.webmanifest');
  const vi = { ...base, id: '/vi/app/', lang: 'vi', name: 'BackComTrader App', description: 'BackComTrader: hoàn phí Exness, XM, Vantage, thưởng và rút tiền trong một ứng dụng.', start_url: '/vi/app/dashboard?source=pwa', scope: '/vi/app/', shortcuts: [{ name: 'Tổng quan', url: '/vi/app/dashboard?source=pwa' }, { name: 'Rút tiền', url: '/vi/app/rebates/withdraw?source=pwa' }, { name: 'Trung tâm thưởng', url: '/vi/app/rewards/tasks?source=pwa' }] };
  return [
    ...both((lang) => appPage(ctx, { wrap: false, lang, path: '/install', title: T(lang)('dashboard/navigation:install.page_title'), body: body(lang), css: [KIT_CSS], modules: [KIT_JS], head: `<link rel="manifest" href="${lang === 'vi' ? '/vi/app/manifest.json' : '/app-manifest.webmanifest'}" data-app-manifest>` })),
    { url: '/vi/app/manifest.json', html: JSON.stringify(vi, null, 2) },
  ];
};
