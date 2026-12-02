// /app/dashboard (EN) and /vi/app/dashboard (VI). OWNER: app builder 1.
// Rebuild of app.backcom.io /dashboard (REA ledger APP-9, APP-69…APP-81): greeting + tier + UID, 6 quick actions,
// available balance with hide toggle, 4 KPIs, Monthly Rebates chart (3M/6M/1Y), My Accounts, Recent Activity, For You.
// Static HTML = layout + skeletons; /assets/js/app/dashboard.js hydrates from the API (or demo data) at runtime, so no
// account data is baked into the build.
import { appPage, both, T, icon, esc, appUrl } from './_shell.mjs';

const sk = (cls) => `<span class="ap-shimmer ${cls}" aria-hidden="true"></span>`;

function page(lang) {
  const t = T(lang);
  const h = (k, v) => esc(t('dashboard:' + k, v));
  const qa = [
    ['/rebates/connect?type=crypto', 'bitcoin', 'home.actions.connect_exchanges'],
    ['/rebates/connect?type=forex', 'chartLine', 'home.actions.connect_brokers'],
    ['/rebates/withdraw', 'download', 'home.actions.withdraw'],
    ['/rebates/transactions', 'history', 'home.actions.history'],
    ['/rewards/tasks', 'gift', 'home.actions.earn'],
    ['/referral', 'users', 'home.actions.referral'],
  ];
  const kpi = (id, ic, label, accent) => `<div class="ap-card dk-card" data-kpi="${id}"><div class="dk-head"><span class="dk-ic${accent ? ' is-accent' : ''}">${icon(ic)}</span><span class="dk-label">${h(label)}</span></div><div class="dk-val${accent ? ' is-accent' : ''} font-display" data-v>${sk('dk-sk')}</div><p class="dk-hint" data-h>&nbsp;</p></div>`;

  const body = `
<div class="dv-banner" data-verify-banner hidden role="status"><span class="dv-ic">${icon('mail')}</span><div class="dv-txt"><p class="dv-t">${h('index.email_verification.title')}</p><p class="dv-d">${h('index.email_verification.description')}</p></div><button type="button" class="ap-btn-ghost is-sm" data-verify-resend data-l-resend="${h('index.email_verification.resend')}" data-l-in="${h('index.email_verification.resend_in', { seconds: '{s}' })}" data-l-sending="${h('index.email_verification.sending')}" data-l-ok="${h('index.email_verification.resend_success')}" data-l-err="${h('index.email_verification.resend_error')}">${h('index.email_verification.resend')}</button><button type="button" class="dv-x" data-verify-dismiss aria-label="${h('index.email_verification.dismiss')}">${icon('x')}</button></div>

<div class="dg-3">
  <section class="ap-card dw" aria-labelledby="dw-name">
    <div class="fx-dots fx-dots--right dw-dots" aria-hidden="true"></div>
    <div class="dw-top">
      <span class="ap-avatar dw-av" data-u-avatar><span data-u-initial>U</span></span>
      <div class="dw-who">
        <p class="dw-greet" data-greeting data-morning="${h('home.greeting.morning')}" data-afternoon="${h('home.greeting.afternoon')}" data-evening="${h('home.greeting.evening')}">${h('home.greeting.evening')}</p>
        <div class="dw-row"><h1 id="dw-name" class="dw-name" data-u-name>&nbsp;</h1><span class="dw-tier is-silver" data-tier>Silver</span></div>
        <button type="button" class="dw-uid" data-uid hidden data-l-copied="${h('home.uid_copied')}"><span>UID <span data-uid-v></span></span><span data-uid-ic>${icon('copy')}</span></button>
      </div>
    </div>
    <nav class="dqa" aria-label="${h('index.quick_actions')}">${qa.map(([href, ic, k]) => `<a href="${appUrl(lang, href)}" class="dqa-item"><span class="dqa-ic">${icon(ic)}</span><span class="dqa-l">${h(k)}</span></a>`).join('')}</nav>
  </section>

  <section class="keep-dark hero-ink db" aria-label="${h('home.balance.title')}">
    <div class="db-glow" aria-hidden="true"><div></div></div>
    <div class="db-head"><p class="db-title">${h('home.balance.title')}</p><button type="button" class="db-eye" data-eye aria-pressed="false" aria-label="${h('home.balance.hide')}" data-l-hide="${h('home.balance.hide')}" data-l-show="${h('home.balance.show')}"><span data-eye-ic>${icon('eye')}</span></button></div>
    <div class="db-amt font-display" data-bal-wrap>${sk('db-sk')}</div>
    <div class="db-grid"><div><p class="db-k">${h('home.balance.withdrawn')}</p><p class="db-v" data-withdrawn>${sk('db-sk-s')}</p></div><div><p class="db-k">${h('home.balance.pending_withdraw')}</p><p class="db-v is-amber" data-withdrawing>${sk('db-sk-s')}</p></div></div>
    <div class="db-btns"><a href="${appUrl(lang, '/rebates/withdraw')}" class="ap-btn db-wd">${icon('download')}${h('home.balance.withdraw')}</a><a href="${appUrl(lang, '/rebates/transactions')}" class="ap-btn-ghost db-hist">${icon('history')}${h('home.balance.history')}</a></div>
  </section>
</div>

<div class="dk">
  ${kpi('earned', 'cash', 'home.kpi.earned', true)}
  ${kpi('forex', 'chartLine', 'home.kpi.forex', false)}
  ${kpi('volume', 'layers', 'home.kpi.volume', false)}
  ${kpi('accounts', 'grid4', 'home.kpi.accounts', false)}
</div>

<div class="dg-3">
  <section class="ap-card dc" data-chart data-l-other="${h('home.chart.other')}">
    <header class="ap-card-h"><div><h2 class="ap-card-title">${h('home.chart.title')}</h2><p class="ap-card-sub">${h('home.chart.subtitle')}</p></div>
      <div role="tablist" aria-label="${h('home.chart.title')}" class="ap-tabs">${['3m', '6m', '1y'].map((p) => `<button role="tab" type="button" class="ap-tab" data-period="${p}" aria-selected="${p === '6m'}">${p}</button>`).join('')}</div></header>
    <div class="ap-card-b">
      <div class="dc-top"><div><p class="dc-tl">${h('home.chart.total')}</p><p class="dc-total font-display" data-total>${sk('dc-sk')}</p></div><ul class="dc-legend" data-legend></ul></div>
      <div class="dc-plot" data-plot>${sk('dc-sk-plot')}</div>
      <template data-empty><div class="dc-empty"><p class="dc-empty-t">${h('home.chart.empty')}</p><p class="dc-empty-d">${h('home.chart.empty_hint')}</p></div></template>
    </div>
  </section>

  <section class="ap-card da" data-accounts>
    <header class="ap-card-h"><h2>${h('home.accounts.title')}</h2><span class="da-count" data-acc-count hidden data-tpl="{c} ${h('home.accounts.crypto')} · {f} ${h('home.accounts.forex')}"></span></header>
    <div class="ap-card-b da-b" data-acc-body data-l-crypto="${h('home.accounts.crypto')}" data-l-forex="${h('home.accounts.forex')}" data-href-crypto="${appUrl(lang, '/rebates/crypto')}" data-href-forex="${appUrl(lang, '/rebates/forex')}" data-st-pending="${esc(t('dashboard/exchanges:status.pending'))}" data-st-rejected="${esc(t('dashboard/exchanges:status.rejected'))}" data-st-inactive="${esc(t('dashboard/exchanges:status.inactive'))}">
      <div class="da-sk">${sk('da-sk-row')}${sk('da-sk-row')}${sk('da-sk-row')}${sk('da-sk-row')}</div>
    </div>
    <template data-acc-empty><div class="ap-empty da-empty"><p class="ap-empty-t">${h('home.accounts.empty_title')}</p><p class="ap-empty-d">${h('home.accounts.empty_desc')}</p><div class="da-empty-btns"><a href="${appUrl(lang, '/rebates/connect?type=crypto')}" class="ap-btn is-sm">${h('home.accounts.connect_exchanges')}</a><a href="${appUrl(lang, '/rebates/connect?type=forex')}" class="ap-btn-ghost is-sm">${h('home.accounts.connect_brokers')}</a></div></div></template>
    <template data-acc-foot><div class="da-foot"><a href="${appUrl(lang, '/rebates/crypto')}" class="da-fbtn">${h('home.accounts.view_crypto')}${icon('arrowUpRight')}</a><a href="${appUrl(lang, '/rebates/forex')}" class="da-fbtn">${h('home.accounts.view_forex')}${icon('arrowUpRight')}</a></div></template>
  </section>
</div>

<div class="dg-3">
  <section class="ap-card dact" data-activity>
    <header class="ap-card-h"><h2>${h('home.activity.title')}</h2><a href="${appUrl(lang, '/rebates/transactions')}" class="ap-link-more">${h('home.activity.view_all')}${icon('arrowRight')}</a></header>
    <div class="ap-card-b dact-b" data-act-body data-l-withdraw="${h('home.activity.withdraw')}" data-l-referral="${h('home.activity.referral_reward')}" data-l-cashback="${h('home.activity.cashback')}" data-l-today="${h('home.activity.today')}" data-l-yesterday="${h('home.activity.yesterday')}" data-st-completed="${h('index.recent_transactions.status.completed')}" data-st-pending="${h('index.recent_transactions.status.pending')}" data-st-approved="${h('index.recent_transactions.status.approved')}" data-st-failed="${h('index.recent_transactions.status.failed')}" data-empty="${h('home.activity.empty')}">
      <div class="dact-sk">${sk('dact-sk-row')}${sk('dact-sk-row')}${sk('dact-sk-row')}${sk('dact-sk-row')}${sk('dact-sk-row')}</div>
    </div>
  </section>

  <section class="ap-card dfy" data-foryou>
    <header class="ap-card-h"><h2>${h('home.promo.title')}</h2></header>
    <div class="ap-card-b">
      <div class="dfy-car" data-carousel aria-roledescription="carousel">
        <div class="dfy-track">
          <a href="${appUrl(lang, '/referral')}" class="dfy-slide is-on is-ref" data-slide><img src="/assets/img/icons3d/bc-ic-community-256.webp" alt="" width="56" height="56" loading="lazy"><span class="dfy-s-t">${esc(t('app:banner_ref_1'))}</span><span class="dfy-s-d">${esc(t('app:banner_ref_2'))}</span></a>
          <a href="/en/exchange/okx" class="dfy-slide is-okx" data-slide aria-hidden="true" tabindex="-1"><span class="dfy-okx">OKX</span><span class="dfy-s-t">${esc(t('app:banner_okx_1'))}</span><span class="dfy-s-d">${esc(t('app:banner_okx_2'))}</span></a>
        </div>
        <div class="dfy-dots">${[1, 2].map((n) => `<button type="button" class="dfy-dot${n === 1 ? ' is-on' : ''}" data-dot="${n - 1}" aria-label="Go to banner ${n}"></button>`).join('')}</div>
      </div>
      <p class="dfy-cap">${h('home.promo.campaigns')}</p>
      <div data-camps data-empty="${h('home.promo.no_campaigns')}"><div class="dfy-sk">${sk('dfy-sk-row')}${sk('dfy-sk-row')}</div></div>
    </div>
  </section>
</div>

<template data-tg-dialog>
  <div class="ap-modal-scrim" data-tg-scrim><div class="ap-modal dtg" role="dialog" aria-modal="true" aria-labelledby="dtg-t">
    <button type="button" class="ap-modal-x" data-tg-close aria-label="${esc(t('common:close'))}">${icon('x')}</button>
    <div class="dtg-head"><span class="dtg-logo">${icon('telegram')}</span><h2 id="dtg-t" class="dtg-t">${esc(t('common:telegram_link.title'))}</h2><p class="dtg-d">${esc(t('common:telegram_link.description'))}</p></div>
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
  return body;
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
