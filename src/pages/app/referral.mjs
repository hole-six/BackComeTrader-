// BackComTrader /app — Referral program (source /dashboard/referral). Ledger APP-21, APP-112, APP-113.
import { appPage, both } from './_shell.mjs';
import { T, esc, icon, pageHead, skel, KIT_CSS, KIT_JS, refCodeCard } from './tools-kit.mjs';

import { SUPPORTED, VENUES } from '../../config/brokers.mjs';

// Eligible venues = the supported brokers (docs/DECISIONS.md "Supported brokers": Exness, XM, Vantage).
const ELIGIBLE = SUPPORTED.map((s) => (VENUES[s] ? VENUES[s].name : s));

function body(lang) {
  const t = T(lang);
  const r = (k, v) => t(`dashboard/referral:v2.${k}`, v);
  const kpi = (key, ic, valCls = '') => `<div class="ap-card rf-kpi"><p class="rf-kpi-l"><span class="pk-icsq">${icon(ic)}</span>${esc(r(`kpi_${key}`))}</p><p class="rf-kpi-v ${valCls}" data-kpi="${key}">${skel('is-h8 is-w24')}</p><p class="rf-kpi-h" data-kpi-hint="${key}">&nbsp;</p></div>`;
  const steps = [1, 2, 3].map((n) => `<li class="rf-step"><span class="pk-num is-ring">${n}</span><div><p class="rf-step-t">${esc(r(`step${n}`))}</p><p class="rf-step-d" ${n === 3 ? 'data-rf-step3' : ''}>${esc(r(`step${n}_d`, { rate: 10, max: 100 }))}</p></div></li>`).join('');
  return `<div class="ap-page rf" data-rf>
${pageHead({ title: r('title'), sub: r('subtitle', { rate: 10, max: 100 }) })}
<p class="ap-card rf-eligibility" data-rf-eligibility hidden>${lang === 'vi' ? 'Thưởng áp dụng sau khi tài khoản sàn của bạn được duyệt và có khối lượng giao dịch được ghi nhận.' : 'Rewards become available after your broker account is approved and has recorded trading volume.'} <a href="./rebates/forex">${lang === 'vi' ? 'Xem tài khoản liên kết' : 'View linked accounts'}</a></p>
<div class="rf-top">
${refCodeCard(lang, { cls: 'rf-code' })}
<section class="ap-card rf-claim" aria-labelledby="rf-claim-h"><p id="rf-claim-h" class="pk-eyebrow is-muted">${esc(r('claim_title'))}</p>
<p class="rf-claim-v"><span data-rf-pending>${skel('is-h10 is-w24')}</span> <span class="rf-claim-u">USDT</span></p>
<p class="rf-claim-s" data-rf-claimed>&nbsp;</p>
<button type="button" class="ap-btn is-lg rf-claim-btn" data-rf-claim disabled>${esc(r('nothing'))}</button></section>
</div>
<div class="rf-kpis">${kpi('friends', 'users')}${kpi('volume', 'chartLine')}${kpi('total', 'cash', 'is-accent')}</div>
<div class="rf-bottom">
<section class="ap-card rf-list" aria-labelledby="rf-list-h"><header class="rf-list-head"><h2 id="rf-list-h" class="pk-h2">${esc(r('list_title'))} <span class="rf-count" data-rf-count>· 0</span></h2>
<div class="rf-list-tools"><label class="pk-search is-sm">${icon('search')}<input type="search" data-rf-search placeholder="${esc(r('search'))}" aria-label="${esc(r('search'))}"></label>
<div class="pk-seg is-sm" role="group"><button type="button" class="pk-seg-b is-on" aria-pressed="true" data-sort="volume">${esc(r('sort_volume'))}</button><button type="button" class="pk-seg-b" aria-pressed="false" data-sort="recent">${esc(r('sort_recent'))}</button></div></div></header>
<div class="rf-list-body" data-rf-list><div class="pk-stack is-pad">${skel('is-h16 is-wfull')}${skel('is-h16 is-wfull')}</div></div></section>
<aside class="ap-card rf-how" aria-labelledby="rf-how-h"><h2 id="rf-how-h" class="pk-h2">${esc(r('how_title'))}</h2><ol class="rf-steps">${steps}</ol>
<div class="rf-elig"><p class="pk-eyebrow is-muted is-xs">${esc(r('eligible'))}</p><ul class="rf-chips">${ELIGIBLE.map((x) => `<li class="pk-chip">${x}</li>`).join('')}</ul></div></aside>
</div>
</div>`;
}

export default async (ctx) => both((lang) => appPage(ctx, { wrap: false,
  lang, path: '/referral', title: T(lang)('dashboard/referral:v2.title'), body: body(lang),
  css: [KIT_CSS, '/assets/css/app/referral.css'], modules: [KIT_JS, '/assets/js/app/referral.js'], i18n: ['dashboard/referral', 'dashboard/settings'],
}));
