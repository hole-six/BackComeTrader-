// BackComTrader /app — Reward Hub: /app/rewards/tasks (source /dashboard/tasks) and /app/rewards/shop (/dashboard/rewards).
// Ledger APP-18, APP-19, APP-107…APP-111. Data is hydrated client-side by /assets/js/app/rewards.js through api.js.
import { appPage, both } from './_shell.mjs';
import { T, esc, icon, pageHead, skel, coin, KIT_CSS, KIT_JS, link } from './tools-kit.mjs';

const NS = ['dashboard/tasks', 'dashboard/rewards'];

function pointsCard(lang, t, mode) {
  const btn = mode === 'tasks'
    ? `<a href="${link(lang, '/rewards/shop')}" class="ap-btn is-sm">${icon('gift')}<span>${esc(t('dashboard/rewards:rk.redeem'))}</span></a>`
    : `<a href="${link(lang, '/rewards/tasks')}" class="ap-btn-ghost is-sm">${icon('list')}<span>${esc(t('dashboard/rewards:rk.earn'))}</span></a>`;
  return `<section class="pk-hero rw-points keep-dark" data-rw-points>
<span class="pk-hero-glow" aria-hidden="true"></span>
<div class="rw-points-top"><div class="pk-minw0"><p class="pk-eyebrow">${esc(t('dashboard/rewards:rk.your_points'))}</p>
<p class="rw-points-val">${coin('is-28')}<span data-rw-pts>${skel('is-w44')}</span></p></div>${btn}</div>
<div class="rw-points-foot" data-rw-next>${skel('is-h9 is-wfull')}</div>
</section>`;
}

function tasksBody(lang) {
  const t = T(lang);
  return `<div class="ap-page rw" data-rw="tasks">
${pageHead({ title: t('dashboard/tasks:v2.title'), sub: t('dashboard/tasks:v2.subtitle') })}
<div class="rw-top">${pointsCard(lang, t, 'tasks')}
<section class="ap-card rw-checkin" data-rw-checkin aria-labelledby="rw-ci-h">
<header class="rw-ci-head"><div class="pk-minw0"><h2 id="rw-ci-h" class="pk-h2">${esc(t('dashboard/tasks:v2.checkin_title'))}</h2><p class="pk-hint" data-rw-ci-hint>${esc(t('dashboard/tasks:v2.checkin_hint', { time: '07:00' }))}</p></div><div data-rw-ci-action></div></header>
<ol class="rw-days" data-rw-days>${Array.from({ length: 7 }, (_, i) => `<li class="rw-day${i === 6 ? ' is-last' : ''}"><span class="rw-day-n"><span class="pk-sm-only">${i + 1}</span><span class="pk-sm-up">${esc(t('dashboard/tasks:day_number', { day: i + 1 }))}</span></span><span class="rw-day-ic">${i === 6 ? icon('gift') : coin('is-16 is-dim')}</span><span class="rw-day-pts">-</span></li>`).join('')}</ol>
<p class="rw-ci-foot" data-rw-ci-foot></p>
</section></div>
<section class="ap-card rw-tasks" id="tasks" aria-labelledby="rw-t-h"><header class="ap-card-head"><h2 id="rw-t-h" class="pk-h2">${esc(t('dashboard/tasks:v2.tasks_title'))}</h2></header>
<div class="rw-tasks-body" data-rw-tasks><div class="pk-stack">${skel('is-h16 is-wfull')}${skel('is-h16 is-wfull')}${skel('is-h16 is-wfull')}</div></div></section>
</div>`;
}

function shopBody(lang) {
  const t = T(lang);
  const how = [1, 2, 3].map((n) => `<li class="rw-how-step"><span class="pk-num">${n}</span><div><p class="rw-how-t">${esc(t(`dashboard/rewards:v2.how_${n}`))}</p><p class="rw-how-d">${esc(t(`dashboard/rewards:v2.how_${n}_hint`))}</p></div></li>`).join('');
  const kinds = [['all', 'k_all'], ['cash', 'k_cash'], ['swag', 'k_swag']];
  return `<div class="ap-page rw" data-rw="shop">
${pageHead({ title: t('dashboard/rewards:v2.title'), sub: t('dashboard/rewards:v2.subtitle') })}
<div class="rw-top">${pointsCard(lang, t, 'shop')}
<section class="ap-card rw-how" aria-labelledby="rw-how-h"><h2 id="rw-how-h" class="pk-h2">${esc(t('dashboard/rewards:v2.how_title'))}</h2><ol class="rw-how-list">${how}</ol></section></div>
<div class="rw-bar">
<div class="pk-tabs" role="tablist" data-rw-tabs><button type="button" role="tab" class="pk-tab is-on" aria-selected="true" data-tab="shop">${esc(t('dashboard/rewards:v2.tab_shop'))}</button><button type="button" role="tab" class="pk-tab" aria-selected="false" data-tab="history">${esc(t('dashboard/rewards:v2.tab_history'))}</button></div>
<div class="rw-filters" data-rw-filters><div class="pk-seg" role="group">${kinds.map(([k, l], i) => `<button type="button" class="pk-seg-b${i === 0 ? ' is-on' : ''}" aria-pressed="${i === 0}" data-kind="${k}">${esc(t(`dashboard/rewards:v2.${l}`))}</button>`).join('')}</div>
<label class="pk-check"><input type="checkbox" data-afford><span>${esc(t('dashboard/rewards:v2.only_affordable'))}</span></label></div>
</div>
<div data-rw-shop><div class="rw-grid">${Array.from({ length: 6 }, () => `<div class="ap-card rw-item is-skel">${skel('is-h28 is-wfull')}${skel('is-h4 is-w24')}${skel('is-h9 is-wfull')}</div>`).join('')}</div></div>
<div data-rw-history hidden></div>
</div>`;
}

export default async (ctx) => [
  ...both((lang) => appPage(ctx, { wrap: false, lang, path: '/rewards/tasks', title: T(lang)('dashboard/tasks:v2.title'), body: tasksBody(lang), css: [KIT_CSS, '/assets/css/app/rewards.css'], modules: [KIT_JS, '/assets/js/app/rewards.js'], i18n: NS })),
  ...both((lang) => appPage(ctx, { wrap: false, lang, path: '/rewards/shop', title: T(lang)('dashboard/rewards:v2.title'), body: shopBody(lang), css: [KIT_CSS, '/assets/css/app/rewards.css'], modules: [KIT_JS, '/assets/js/app/rewards.js'], i18n: NS })),
];
