// /app/dashboard (EN) and /vi/app/dashboard (VI). OWNER: app UI v2.
// v2 bento (owner 2026-12-02): balance hero (welcome + balance + quick actions), rebate trend chart (3M/6M/1Y), 4 KPIs,
// the 3 supported brokers as cards with status and quick actions (docs/DECISIONS.md "Supported brokers": Exness, XM,
// Vantage), recent activity, next steps and "For you" (banners + BackComTrader campaigns). REA ledger APP-9, APP-69…81.
// Static HTML = layout + skeletons; /assets/js/app/dashboard.js hydrates from the API (or demo data) at runtime, so no
// account data is baked into the build.
import { appPage, both, T, icon, esc, appUrl, PARTNERS } from './_shell.mjs';
import { SUPPORTED } from '../../config/brokers.mjs';

const sk = (cls) => `<span class="ap-shimmer ${cls}" aria-hidden="true"></span>`;

function brokerCard(lang, t, slug) {
  const p = PARTNERS[slug]; if (!p) return '';
  const h = (k, v) => esc(t('app:' + k, v));
  return `<article class="dbk-card" data-broker="${slug}" data-name="${esc(p.name)}">
  <header class="dbk-h"><span class="ap-logo-tile dbk-logo"><img src="/assets/img/brand/brokers/${slug}.webp" alt="" width="30" height="30" loading="lazy" decoding="async"></span><div class="dbk-id"><h3 class="dbk-n">${esc(p.name)}</h3><p class="dbk-ref" data-ref>${sk('dbk-sk-s')}</p></div><span class="dbk-st" data-st>${sk('dbk-sk-chip')}</span></header>
  <dl class="dbk-stats"><div><dt>${h('brk_earned')}</dt><dd class="font-display" data-earned>${sk('dbk-sk-v')}</dd></div><div><dt>${h('brk_lots')}</dt><dd class="font-display" data-lots>${sk('dbk-sk-v')}</dd></div></dl>
  <div class="dbk-code"><span class="dbk-code-k">${h('brk_code')}</span><button type="button" class="dbk-code-v" data-copy-code="${esc(p.code)}" aria-label="${h('brk_copy')}: ${esc(p.code)}" data-l-copied="${h('brk_copied')}"><b>${esc(p.code)}</b>${icon('copy')}</button></div>
  <div class="dbk-acts"><a href="${appUrl(lang, `/rebates/connect?type=forex&exchange=${slug}`)}" class="ap-btn is-sm dbk-main" data-main data-l-view="${h('brk_view')}" data-l-connect="${h('brk_connect')}" data-href-view="${appUrl(lang, '/rebates/forex')}">${h('brk_connect')}</a><a href="${esc(p.href)}" target="_blank" rel="noopener sponsored" class="ap-btn-ghost is-sm dbk-open"${p.pending ? ` title="${h('brk_pending_owner')}"` : ''}>${h('brk_open')}${icon('external')}</a>${slug === 'exness' ? `<a href="${appUrl(lang, '/exness-turbo')}" class="dbk-turbo">${icon('bolt')}${h('brk_turbo')}</a>` : ''}</div>
</article>`;
}

function page(lang) {
  const t = T(lang);
  const h = (k, v) => esc(t('dashboard:' + k, v));
  const a = (k, v) => esc(t('app:' + k, v));
  const qa = [
    ['/rebates/connect?type=forex', 'plus', a('qa_connect')],
    ['/rebates/withdraw', 'download', h('home.actions.withdraw')],
    ['/rebates/transactions', 'history', h('home.actions.history')],
    ['/rewards/tasks', 'gift', h('home.actions.earn')],
    ['/referral', 'users', h('home.actions.referral')],
    ['/exness-turbo', 'bolt', a('qa_turbo')],
  ];
  const kpi = (id, ic, label, accent) => `<div class="ap-card dk-card" data-kpi="${id}"><div class="dk-head"><span class="dk-ic${accent ? ' is-accent' : ''}">${icon(ic)}</span><span class="dk-label">${label}</span></div><div class="dk-val${accent ? ' is-accent' : ''} font-display" data-v>${sk('dk-sk')}</div><p class="dk-hint" data-h>&nbsp;</p></div>`;
  const brokers = SUPPORTED.filter((s) => PARTNERS[s]);

  return `
<div class="dv-banner" data-verify-banner hidden role="status"><span class="dv-ic">${icon('mail')}</span><div class="dv-txt"><p class="dv-t">${h('index.email_verification.title')}</p><p class="dv-d">${h('index.email_verification.description')}</p></div><button type="button" class="ap-btn-ghost is-sm" data-verify-resend data-l-resend="${h('index.email_verification.resend')}" data-l-in="${h('index.email_verification.resend_in', { seconds: '{s}' })}" data-l-sending="${h('index.email_verification.sending')}" data-l-ok="${h('index.email_verification.resend_success')}" data-l-err="${h('index.email_verification.resend_error')}">${h('index.email_verification.resend')}</button><button type="button" class="dv-x" data-verify-dismiss aria-label="${h('index.email_verification.dismiss')}">${icon('x')}</button></div>

<div class="dbento">
  <section class="keep-dark db" aria-labelledby="dw-name">
    <div class="db-fx" aria-hidden="true"><i></i><i></i><i></i></div>
    <img class="db-art" src="/assets/img/icons3d/bc-ic-coins-256.webp" alt="" width="128" height="128" decoding="async">
    <div class="dw-top">
      <span class="ap-avatar dw-av" data-u-avatar><span data-u-initial>U</span></span>
      <div class="dw-who">
        <p class="dw-greet" data-greeting data-morning="${h('home.greeting.morning')}" data-afternoon="${h('home.greeting.afternoon')}" data-evening="${h('home.greeting.evening')}">${h('home.greeting.evening')}</p>
        <div class="dw-row"><h1 id="dw-name" class="dw-name" data-u-name>&nbsp;</h1><span class="dw-tier is-silver" data-tier>Silver</span></div>
        <button type="button" class="dw-uid" data-uid hidden data-l-copied="${h('home.uid_copied')}"><span>UID <span data-uid-v></span></span><span data-uid-ic>${icon('copy')}</span></button>
      </div>
    </div>
    <div class="db-main">
      <div class="db-head"><p class="db-title">${h('home.balance.title')}</p><button type="button" class="db-eye" data-eye aria-pressed="false" aria-label="${h('home.balance.hide')}" data-l-hide="${h('home.balance.hide')}" data-l-show="${h('home.balance.show')}"><span data-eye-ic>${icon('eye')}</span></button></div>
      <div class="db-amt font-display" data-bal-wrap>${sk('db-sk')}</div>
      <div class="db-grid"><div><p class="db-k">${h('home.balance.withdrawn')}</p><p class="db-v" data-withdrawn>${sk('db-sk-s')}</p></div><div><p class="db-k">${h('home.balance.pending_withdraw')}</p><p class="db-v is-amber" data-withdrawing>${sk('db-sk-s')}</p></div></div>
      <div class="db-btns"><a href="${appUrl(lang, '/rebates/withdraw')}" class="ap-btn db-wd">${icon('download')}${h('home.balance.withdraw')}</a><a href="${appUrl(lang, '/rebates/transactions')}" class="ap-btn-ghost db-hist">${icon('history')}${h('home.balance.history')}</a></div>
    </div>
    <nav class="dqa" aria-label="${h('index.quick_actions')}">${qa.map(([href, ic, label]) => `<a href="${appUrl(lang, href)}" class="dqa-item"><span class="dqa-ic">${icon(ic)}</span><span class="dqa-l">${label}</span></a>`).join('')}</nav>
  </section>

  <section class="ap-card dc" data-chart data-l-other="${h('home.chart.other')}">
    <header class="ap-card-h"><div><h2 class="ap-card-title">${h('home.chart.title')}</h2><p class="ap-card-sub">${h('home.chart.subtitle')}</p></div>
      <div role="tablist" aria-label="${h('home.chart.title')}" class="ap-tabs">${['3m', '6m', '1y'].map((p) => `<button role="tab" type="button" class="ap-tab" data-period="${p}" aria-selected="${p === '6m'}">${p}</button>`).join('')}</div></header>
    <div class="ap-card-b">
      <div class="dc-top"><div><p class="dc-tl">${h('home.chart.total')}</p><p class="dc-total font-display" data-total>${sk('dc-sk')}</p></div><ul class="dc-legend" data-legend aria-label="${a('chart_legend')}"></ul></div>
      <div class="dc-plot" data-plot>${sk('dc-sk-plot')}</div>
      <template data-empty><div class="ap-state dc-empty"><img src="/assets/img/icons3d/bc-ic-coins-256.webp" alt="" width="84" height="84" loading="lazy"><p class="ap-state-t dc-empty-t">${h('home.chart.empty')}</p><p class="ap-state-d dc-empty-d">${h('home.chart.empty_hint')}</p></div></template>
    </div>
  </section>

  <div class="dk">
    ${kpi('earned', 'cash', h('home.kpi.earned'), true)}
    ${kpi('forex', 'chartLine', h('home.kpi.forex'), false)}
    ${kpi('lots', 'layers', a('kpi_lots'), false)}
    ${kpi('accounts', 'grid4', h('home.kpi.accounts'), false)}
  </div>

  <section class="ap-card dbk" data-brokers data-l-connected="${a('brk_connected')}" data-l-pending="${a('brk_pending')}" data-l-rejected="${a('brk_rejected')}" data-l-none="${a('brk_none')}" data-l-accounts="${a('brk_accounts', { n: '{n}' })}">
    <header class="ap-card-h"><div><h2 class="ap-card-title">${a('brk_title')}</h2><p class="ap-card-sub">${a('brk_sub')}</p></div><a href="${appUrl(lang, '/rebates/forex')}" class="ap-link-more">${h('home.accounts.view_forex')}${icon('arrowRight')}</a></header>
    <div class="ap-card-b dbk-grid">${brokers.map((s) => brokerCard(lang, t, s)).join('')}</div>
  </section>

  <section class="ap-card dact" data-activity>
    <header class="ap-card-h"><h2>${h('home.activity.title')}</h2><a href="${appUrl(lang, '/rebates/transactions')}" class="ap-link-more">${h('home.activity.view_all')}${icon('arrowRight')}</a></header>
    <div class="ap-card-b dact-b" data-act-body data-l-withdraw="${h('home.activity.withdraw')}" data-l-referral="${h('home.activity.referral_reward')}" data-l-cashback="${h('home.activity.cashback')}" data-l-today="${h('home.activity.today')}" data-l-yesterday="${h('home.activity.yesterday')}" data-st-completed="${h('index.recent_transactions.status.completed')}" data-st-pending="${h('index.recent_transactions.status.pending')}" data-st-approved="${h('index.recent_transactions.status.approved')}" data-st-failed="${h('index.recent_transactions.status.failed')}" data-empty="${h('home.activity.empty')}" data-empty-d="${a('empty_activity_d')}" data-l-error="${a('load_error')}" data-l-retry="${a('retry')}">
      <div class="dact-sk">${sk('dact-sk-row')}${sk('dact-sk-row')}${sk('dact-sk-row')}${sk('dact-sk-row')}${sk('dact-sk-row')}</div>
    </div>
  </section>

  <section class="ap-card dns" data-steps>
    <header class="ap-card-h"><div><h2 class="ap-card-title">${a('ns_title')}</h2><p class="ap-card-sub">${a('ns_sub')}</p></div><span class="dns-prog" data-steps-prog hidden></span></header>
    <div class="ap-card-b"><ol class="dns-list" data-steps-list>${sk('dns-sk')}${sk('dns-sk')}${sk('dns-sk')}</ol>
      <template data-step-tpl>
        <li class="dns-it"><a class="dns-a"><span class="dns-ic"></span><span class="dns-tx"><span class="dns-t"></span><span class="dns-d"></span></span><span class="dns-go">${icon('chevronRight')}</span></a></li>
      </template>
      <div class="dns-i18n" hidden
        data-verify="${a('ns_verify')}" data-verify-d="${a('ns_verify_d')}" data-connect="${a('ns_connect')}" data-connect-d="${a('ns_connect_d')}"
        data-more="${a('ns_more')}" data-more-d="${a('ns_more_d', { n: '{n}' })}" data-telegram="${a('ns_telegram')}" data-telegram-d="${a('ns_telegram_d')}"
        data-twofa="${a('ns_2fa')}" data-twofa-d="${a('ns_2fa_d')}" data-refer="${a('ns_refer')}" data-refer-d="${a('ns_refer_d')}" data-done="${a('ns_done')}"
        data-href-verify="${appUrl(lang, '/settings/security')}" data-href-connect="${appUrl(lang, '/rebates/connect?type=forex')}" data-href-telegram="${appUrl(lang, '/settings/telegram')}" data-href-twofa="${appUrl(lang, '/settings/security')}" data-href-refer="${appUrl(lang, '/referral')}"></div>
    </div>
  </section>

  <section class="ap-card dfy" data-foryou>
    <header class="ap-card-h"><h2>${h('home.promo.title')}</h2></header>
    <div class="ap-card-b dfy-b">
      <div class="dfy-car" data-carousel aria-roledescription="carousel">
        <div class="dfy-track">
          <a href="${appUrl(lang, '/referral')}" class="dfy-slide is-on is-ref" data-slide><img src="/assets/img/icons3d/bc-ic-community-256.webp" alt="" width="64" height="64" loading="lazy"><span class="dfy-s-t">${esc(t('app:banner_ref_1'))}</span><span class="dfy-s-d">${esc(t('app:banner_ref_2'))}</span></a>
          <a href="${appUrl(lang, '/exness-turbo')}" class="dfy-slide is-turbo" data-slide aria-hidden="true" tabindex="-1"><img src="/assets/img/icons3d/bc-ic-instant-256.webp" alt="" width="64" height="64" loading="lazy"><span class="dfy-s-t">${esc(t('app:banner_turbo_1'))}</span><span class="dfy-s-d">${esc(t('app:banner_turbo_2'))}</span></a>
        </div>
        <div class="dfy-dots">${[1, 2].map((n) => `<button type="button" class="dfy-dot${n === 1 ? ' is-on' : ''}" data-dot="${n - 1}" aria-label="Go to banner ${n}"></button>`).join('')}</div>
      </div>
      <div class="dfy-side"><p class="dfy-cap dfy-cap-row"><span>${h('home.promo.campaigns')}</span><a class="dfy-all" href="${appUrl(lang, '/events')}">${esc(t('app:events_view_all'))}</a></p>
      <div data-camps data-empty="${h('home.promo.no_campaigns')}"><div class="dfy-sk">${sk('dfy-sk-row')}${sk('dfy-sk-row')}</div></div></div>
    </div>
  </section>
</div>

<template data-tg-dialog>
  <div class="ap-modal-scrim" data-tg-scrim><div class="ap-modal dtg" role="dialog" aria-modal="true" aria-labelledby="dtg-t">
    <button type="button" class="ap-modal-x" data-tg-close aria-label="${esc(t('common:close'))}">${icon('x')}</button>
    <div class="dtg-head"><img class="dtg-art" src="/assets/img/icons3d/bc-ic-telegram-bot-256.webp" alt="" width="88" height="88"><h2 id="dtg-t" class="dtg-t">${esc(t('common:telegram_link.title'))}</h2><p class="dtg-d">${esc(t('common:telegram_link.description'))}</p></div>
    <ul class="dtg-list"><li><span>${icon('bolt')}</span>${esc(t('common:telegram_link.quick_login'))}</li><li><span>${icon('bellRing')}</span>${esc(t('common:telegram_link.benefit_1'))}</li><li><span>${icon('megaphone')}</span>${esc(t('common:telegram_link.benefit_2'))}</li></ul>
    <div class="dtg-foot"><a href="${appUrl(lang, '/settings/telegram')}" class="ap-btn is-lg dtg-go">${icon('send')}${esc(t('common:telegram_link.link_button'))}</a><button type="button" class="dtg-later" data-tg-later>${esc(t('common:telegram_link.later'))}</button></div>
  </div></div>
</template>
<template data-camp-dialog>
  <div class="ap-modal-scrim" data-camp-scrim><div class="ap-modal dcm" role="dialog" aria-modal="true" aria-labelledby="dcm-t">
    <button type="button" class="ap-modal-x" data-camp-close aria-label="${esc(t('common:close'))}">${icon('x')}</button>
    <div class="dcm-thumb"><img alt="" data-c-thumb></div>
    <div class="dcm-b"><h1 id="dcm-t" class="dcm-t" data-c-title></h1>
      <div class="dcm-dates"><span>${h('index.campaigns.card.start_date')}: <b data-c-start></b></span><span>${h('index.campaigns.card.end_date')}: <b data-c-end></b></span></div>
      <div class="dcm-content" data-c-content></div>
      <div class="dcm-foot"><button type="button" class="ap-btn is-lg" data-c-cta data-l-join="${esc(t('app:campaign_join'))}" data-l-close="${esc(t('app:campaign_close'))}"></button></div></div>
  </div></div>
</template>`;
}

export default async (ctx) => both((lang) => appPage(ctx, {
  lang,
  path: '/dashboard',
  title: `${T(lang)('dashboard:index.title')} | BackComTrader`,
  description: T(lang)('dashboard:home.subtitle'),
  body: page(lang),
  css: ['/assets/css/app/dashboard.css'],
  modules: ['/assets/js/app/dashboard.js'],
  i18n: ['dashboard'],
  bodyClass: 'ap-dash',
}));
