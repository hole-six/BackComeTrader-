// BackComTrader /app — Settings (source /dashboard/settings/**). Ledger APP-36…APP-41, APP-117…APP-122.
// Tabs: profile (default), security, wallets, telegram, emails + Cookie Settings (opens the site consent panel).
// Demo only until the backend exists; every form validates with the source rules (assets/js/app/settings.js).
import { appPage, both, activeLang, LANGS as APP_LANGS } from './_shell.mjs';
import { LANG_LIST } from '../../config/app-langs.mjs'; // live languages only
import { T, esc, icon, skel, KIT_CSS, KIT_JS, link, refCodeCard } from './tools-kit.mjs';
import { pushBody, pushTitle } from './_push.mjs';
import { cryptoRedirect } from './rebates.mjs';

const NS = ['dashboard/settings', 'dashboard/referral', 'auth/register'];
const TABS = [
  { key: 'profile', ic: 'user' },
  { key: 'security', ic: 'shield' },
  // 'wallets' (withdrawal wallets) tab hidden: Owner 2026-12-17: deposits / withdrawals are hidden for now (money goes straight to the broker). See docs/DECISIONS.md "Deposits and withdrawals hidden".
  { key: 'telegram', ic: 'send' },
  { key: 'push', ic: 'bell' },
  { key: 'emails', ic: 'mail' },
];

function nav(lang, t, active) {
  const n = (k) => t(`dashboard/settings:nav.${k}`);
  const items = TABS.map((x) => {
    const on = x.key === active;
    const title = x.key === 'push' ? pushTitle(lang) : n(x.key);
    const desc = x.key === 'push' ? (lang === 'vi' ? 'Signal, giá vàng và thông báo tổng' : 'Signals, gold and announcements') : n(`${x.key}_desc`);
    return `<a class="st-tab${on ? ' is-on' : ''}" href="${link(lang, `/settings/${x.key}`)}"${on ? ' aria-current="page"' : ''}>${icon(x.ic, 'st-tab-ic')}<span class="st-tab-txt"><span class="st-tab-t">${esc(title)}</span><span class="st-tab-d">${esc(desc)}</span></span></a>`;
  }).join('');
  const cookie = `<button type="button" class="st-tab is-cookie" data-cookie-settings data-st-cookie>${icon('chartLine', 'st-tab-ic')}<span class="st-tab-txt"><span class="st-tab-t">${esc(n('cookies'))}</span><span class="st-tab-d">${esc(n('cookies_desc'))}</span></span></button>`;
  return `<nav class="st-nav" aria-label="${esc(t('dashboard/settings:title'))}"><p class="st-nav-h">${esc(t('dashboard/settings:title'))}</p><div class="st-tabs" data-st-tabs>${items}<span class="st-sep" aria-hidden="true"></span>${cookie}</div></nav>`;
}

const head = (title, sub, right = '') => `<header class="st-head"><div class="pk-minw0"><h1 class="pk-h1">${esc(title)}</h1><p class="pk-sub">${esc(sub)}</p></div>${right}</header>`;

function profile(lang, t) {
  const f = (k) => t(`dashboard/settings:tabs.profile.fields.${k}`);
  return `${head(t('dashboard/settings:tabs.profile.title'), t('dashboard/settings:tabs.profile.description'))}
${refCodeCard(lang, { view: true })}
<section class="ap-card st-card" aria-labelledby="st-av-h"><h2 id="st-av-h" class="pk-h2">${esc(t('dashboard/settings:avatar.title'))}</h2>
<div class="st-avatar-row"><span class="st-avatar" data-st-avatar><span data-st-initial>U</span></span><div class="pk-minw0"><p class="st-avatar-hint">${esc(t('dashboard/settings:avatar.hint'))}</p>
<div class="st-avatar-btns"><button type="button" class="ap-btn is-sm" data-st-avatar-lib>${icon('gift')}${esc(t('dashboard/settings:avatar.choose'))}</button><label class="ap-btn-ghost is-sm">${icon('download', 'is-flip-y')}${esc(t('dashboard/settings:avatar.upload'))}<input type="file" accept="image/jpeg,image/png,image/webp" hidden data-st-avatar-file></label><button type="button" class="pk-btn-text is-sm" data-st-avatar-remove hidden>${esc(t('dashboard/settings:avatar.remove'))}</button></div></div></div></section>
<form class="ap-card st-card" data-st-profile novalidate aria-labelledby="st-pi-h"><h2 id="st-pi-h" class="pk-h2">${esc(t('dashboard/settings:personal_info'))}</h2>
<div class="st-grid2">
<label class="pk-field"><span class="ap-label">${esc(f('first_name'))}</span><input class="ap-input" name="first_name" maxlength="255" autocomplete="given-name"><span class="ap-err" data-err="first_name"></span></label>
<label class="pk-field"><span class="ap-label">${esc(f('last_name'))}</span><input class="ap-input" name="last_name" maxlength="255" autocomplete="family-name"><span class="ap-err" data-err="last_name"></span></label>
<label class="pk-field"><span class="ap-label">${esc(f('email'))}</span><input class="ap-input" name="email" readonly aria-readonly="true"></label>
<label class="pk-field"><span class="ap-label">${esc(f('country'))}</span><span class="pk-select"><select class="ap-input" name="country" data-st-country><option value="">—</option></select>${icon('chevronDown')}</span></label>
</div><div class="st-actions"><button type="submit" class="ap-btn" data-st-save>${esc(t('dashboard/settings:buttons.save'))}</button></div></form>
${langCard(lang, t)}`;
}

// App language: every language of the registry (native names). A language without translated app pages yet is marked and
// opens the English app (redirect stub) while the choice is still saved for e-mails and notifications.
function langCard(lang0, t) {
  const cur = activeLang(lang0);
  const opts = LANG_LIST.map((l) => `<option value="${l.code}"${l.code === cur ? ' selected' : ''}>${esc(l.name)}${APP_LANGS.includes(l.code) ? '' : ` (${esc(t('dashboard/settings:language.fallback'))})`}</option>`).join('');
  return `<section class="ap-card st-card" aria-labelledby="st-lang-h"><h2 id="st-lang-h" class="pk-h2">${esc(t('dashboard/settings:language.title'))}</h2><p class="st-desc">${esc(t('dashboard/settings:language.description'))}</p>
<label class="pk-field"><span class="ap-label">${esc(t('dashboard/settings:language.label'))}</span><span class="pk-select"><select class="ap-input" data-st-lang>${opts}</select>${icon('chevronDown')}</span></label></section>`;
}

function security(lang, t) {
  const s = (k) => t(`dashboard/settings:tabs.security.${k}`);
  return `${head(s('title'), s('description'))}
<section class="ap-card st-card"><h2 class="pk-h2">${esc(s('password.title'))}</h2><p class="st-desc">${esc(s('password.description'))}</p><div class="st-pw" data-st-pw><button type="button" class="ap-btn is-sm st-mt" data-st-pw-open>${esc(s('password.button'))}</button></div></section>
<section class="ap-card st-card"><div class="st-row"><div class="pk-minw0"><h2 class="pk-h2">${esc(s('email.title'))}</h2><p class="st-desc">${esc(s('email.description'))}</p></div><span data-st-email-status>${skel('is-h6 is-w24')}</span></div></section>
<section class="ap-card st-card" data-st-2fa><div class="st-row"><div class="pk-minw0"><h2 class="pk-h2">${esc(s('two_factor.title'))}</h2><p class="st-desc">${esc(s('two_factor.description'))}</p></div><button type="button" class="pk-switch" role="switch" aria-checked="false" aria-label="${esc(s('two_factor.toggle'))}" data-st-2fa-toggle disabled><span></span></button></div>
<div class="st-2fa-box" data-st-2fa-box>${skel('is-h12 is-wfull')}</div></section>
<section class="ap-card st-card" data-st-sess aria-labelledby="st-sess-h"><div class="st-row"><div class="pk-minw0"><h2 id="st-sess-h" class="pk-h2">${esc(s('sessions.title'))}</h2><p class="st-desc">${esc(s('sessions.description'))}</p></div><button type="button" class="ap-btn-ghost is-sm st-sess-all" data-st-sess-all hidden>${esc(s('sessions.revoke_all'))}</button></div>
<div class="st-wlist" data-st-sess-list>${skel('is-h16 is-wfull')}</div></section>`;
}

function wallets(lang, t) {
  const w = (k) => t(`dashboard/settings:whitelist.${k}`);
  return `${head(w('title') === 'Whitelist Addresses' ? t('dashboard/settings:nav.wallets') : t('dashboard/settings:nav.wallets'), w('description'), `<a class="ap-btn-ghost st-head-btn" href="${link(lang, '/rebates/withdraw')}">${icon('arrowUpRight')}${esc(t('dashboard/navigation:withdraw'))}</a>`)}
<section class="ap-card st-card"><div class="st-row"><h2 class="pk-h2">${esc(w('addresses.title'))}</h2><span class="pk-chip is-count" data-st-wcount>${esc(t('dashboard/settings:wallets_count', { n: 0 }))}</span></div><div class="st-wlist" data-st-wlist>${skel('is-h16 is-wfull')}</div></section>
<form class="ap-card st-card" data-st-wadd novalidate><h2 class="pk-h2">${esc(w('add_addresses.title'))}</h2>
<p class="st-note">${esc(t('app:wallet_note'))}</p>
<div class="st-wrow"><label class="pk-field st-wnet"><span class="ap-label">${esc(w('add_addresses.network'))}</span><span class="pk-select"><select class="ap-input" name="chain" data-st-net></select>${icon('chevronDown')}</span></label>
<label class="pk-field st-waddr"><span class="ap-label">${esc(w('add_addresses.address'))}</span><input class="ap-input" name="address" placeholder="${esc(w('add_addresses.address_placeholder'))}" autocomplete="off"><span class="ap-err" data-err="address"></span></label>
<label class="pk-field st-wlabel"><span class="ap-label">${esc(w('add_addresses.label'))}</span><input class="ap-input" name="label" placeholder="${esc(w('addresses.unnamed_address'))}" autocomplete="off"><span class="ap-err" data-err="label"></span></label></div>
<div class="st-actions"><button type="submit" class="ap-btn" data-st-wsubmit>${esc(t('dashboard/settings:buttons.add_addresses'))}</button></div></form>`;
}

function telegram(lang, t) {
  const g = (k) => t(`dashboard/settings:tabs.notifications.telegram.${k}`);
  return `${head(t('dashboard/settings:nav.telegram'), g('description'))}
<section class="ap-card st-card" data-st-tg><h2 class="pk-h2">${esc(g('title'))}</h2><div data-st-tg-body>${skel('is-h28 is-wfull')}</div></section>`;
}

function emails(lang, t) {
  const e = (k) => t(`dashboard/settings:emails.${k}`);
  return `${head(e('title'), e('intro'))}
<section class="ap-card st-card"><div class="st-row"><div class="pk-minw0"><h2 class="pk-h2">${esc(e('master.title'))}</h2><p class="st-desc">${esc(e('master.description'))}</p></div><button type="button" class="pk-switch" role="switch" aria-checked="true" aria-label="${esc(e('master.title'))}" data-st-master disabled><span></span></button></div></section>
<section class="ap-card st-card" data-st-cats><h2 class="pk-h2">${esc(e('categories_title'))}</h2><div class="st-cats" data-st-cats-list>${skel('is-h12 is-wfull')}${skel('is-h12 is-wfull')}</div></section>
<p class="st-secnote">${icon('shield')}${esc(e('security_note'))}</p>`;
}

const RENDER = { profile, security, wallets, telegram, emails };
const TITLE = {
  profile: (t) => `${t('dashboard/settings:nav.profile')} · ${t('dashboard/settings:title')}`,
  security: (t) => `${t('dashboard/settings:nav.security')} · ${t('dashboard/settings:title')}`,
  wallets: (t) => `${t('dashboard/settings:nav.wallets')} · ${t('dashboard/settings:title')}`,
  telegram: (t) => `${t('dashboard/settings:nav.telegram')} · ${t('dashboard/settings:title')}`,
  emails: (t) => `${t('dashboard/settings:emails.title')} · ${t('dashboard/settings:title')}`,
};

function body(lang, tab) {
  const t = T(lang);
  return `<div class="ap-page st" data-st="${tab}">${nav(lang, t, tab)}<div class="st-main">${tab === 'push' ? pushBody(lang) : RENDER[tab](lang, t)}</div></div>`;
}

export default async (ctx) => {
  const out = [];
  const page = (lang, path, tab) => appPage(ctx, { wrap: false, lang, path, title: tab === 'push' ? pushTitle(lang) : TITLE[tab](T(lang)), body: body(lang, tab), css: [KIT_CSS, '/assets/css/app/settings.css'], modules: [KIT_JS, '/assets/js/app/settings.js', ...(tab === 'push' ? ['/assets/js/app/pwa-push.js'] : [])], i18n: NS });
  out.push(...both((lang) => page(lang, '/settings', 'profile')));
  for (const x of TABS) out.push(...both((lang) => page(lang, `/settings/${x.key}`, x.key)));
  // withdrawal wallets hidden (owner 2026-12-17): the old URL redirects to the profile tab (help articles still link to it)
  out.push(...both((lang) => cryptoRedirect(ctx, lang, '/settings/wallets', '/settings/profile')));
  return out;
};
