// T4-tools: /{vi,en}/tools/economic-calendar (+ /{lang}/tools/economic-calendar/econcal.json static fallback).
// Live data: /data/econ/calendar.json + live.json + history.json + /data/econ/<yyyy-mm>.json, written every 5 min (1 min
// around high-impact releases, 15 s within ±5 min of them) by server/integrations/hub-econ.mjs (contract: src/api/tools.md §1).
// The build bakes no live data: it renders a small fallback (src/data/tools/econcal-fallback.json, refreshed by
// scripts/market/econcal-fallback.mjs) into the list for SEO / no-JS, and the client replaces it with the live file at once.
// Country names / regions, categories and the "what it measures" texts come from the server's deterministic tables
// (server/lib/econ-class.mjs, server/lib/econ-info.mjs) so the page and the job never disagree.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readJSON, supportedDeep, toolPage, jsonScript, esc, ROUTES, tt, tl, toolLangs } from './_shared.mjs';
import { COUNTRIES, REGIONS, CATS } from '../../../server/lib/econ-class.mjs';
import { INFO } from '../../../server/lib/econ-info.mjs';
import { langView, hrefFor } from '../../lib/i18n.mjs';

export const CURS = ['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'NZD', 'CAD', 'CHF', 'CNY'];
// time zones offered (IANA; the label shows the live GMT offset, DST included), sorted by offset in the browser.
// The city labels per language: ui-tools.json "econcal.zone.<IANA id>".
export const TZ_IDS = ['Pacific/Pago_Pago', 'Pacific/Honolulu', 'America/Anchorage', 'America/Los_Angeles', 'America/Denver', 'America/Mexico_City', 'America/Chicago',
  'America/New_York', 'America/Halifax', 'America/Santiago', 'America/Sao_Paulo', 'Atlantic/South_Georgia', 'Atlantic/Azores', 'UTC', 'Europe/London', 'Africa/Lagos',
  'Europe/Berlin', 'Europe/Athens', 'Africa/Johannesburg', 'Europe/Istanbul', 'Europe/Moscow', 'Asia/Riyadh', 'Asia/Tehran', 'Asia/Dubai', 'Asia/Kabul', 'Asia/Karachi',
  'Asia/Kolkata', 'Asia/Kathmandu', 'Asia/Dhaka', 'Asia/Yangon', 'Asia/Ho_Chi_Minh', 'Asia/Singapore', 'Asia/Shanghai', 'Asia/Hong_Kong', 'Australia/Perth', 'Asia/Tokyo',
  'Australia/Adelaide', 'Australia/Sydney', 'Pacific/Noumea', 'Pacific/Auckland', 'Pacific/Tongatapu'];
const tzLabel = (lang, id) => tl(lang)('econcal.zone.' + id);
const TZ0 = 'Asia/Ho_Chi_Minh';
// US releases that link to our explainers (same articles the old calendar linked)
export const LINKS = [
  { re: '(^|[^a-z])pce([^a-z]|$)', vi: '/vi/pce-la-gi-fed-uu-tien-pce-hon-cpi', en: '/en/what-is-pce-index-fed-prefers-over-cpi' },
  { re: '(^|[^a-z])gdp([^a-z]|$)', vi: '/vi/gdp-la-gi-gdp-my-anh-huong-thi-truong', en: '/en/what-is-gdp-us-gdp-financial-markets' },
  { re: 'fomc|federal funds rate|fed interest rate', vi: '/vi/fomc-la-gi-lich-hop-fomc-2026', en: '/en/what-is-fomc-meeting-schedule-2026' },
];
const linkHref = (l, lang) => l[lang] || hrefFor(lang, l.en); // a translated language links the English article path under /<code>
const linkFor = (e, lang) => { if (e.currency !== 'USD') return ''; const l = LINKS.find((x) => new RegExp(x.re, 'i').test(e.title)); return l ? linkHref(l, lang) : ''; };

// flag files present in assets/img/tools/flags (us/gb/au/ca/ch/in/hk use <code>.country.svg)
let FLAG_FILE = null;
function flagFiles(root) {
  if (FLAG_FILE) return FLAG_FILE;
  FLAG_FILE = {};
  let files = [];
  try { files = readdirSync(join(root, 'assets/img/tools/flags')); } catch { /* build from another cwd */ }
  for (const code of Object.keys(COUNTRIES)) {
    if (files.includes(`${code}.country.svg`)) FLAG_FILE[code] = `${code}.country`;
    else if (files.includes(`${code}.svg`)) FLAG_FILE[code] = code;
  }
  return FLAG_FILE;
}
export const flagSrc = (c) => `/assets/img/tools/flags/${(FLAG_FILE && FLAG_FILE[c]) || 'world'}.svg`;

// Page text: ui-tools.json "econcal.*" (the same shape the old STR table had; the tz / country / info subtrees are looked up on their own).
export const STR = langView((lang) => { const S = tt(lang, 'econcal'); delete S.zone; delete S.country; delete S.info; return S; }, 'econcal-STR');

// country names and "what it measures" texts: vi / en come straight from the server tables (server/lib/econ-class.mjs, econ-info.mjs, the
// single source of the job and the page); a translated language reads "econcal.country.<code>" / "econcal.info.<key>" of its dictionary
// (English <- language; scripts/i18n-tools-sync.mjs keeps the English / Vietnamese halves equal to the server tables).
const own = (lang) => lang === 'vi' || lang === 'en';
const cname = (code, lang) => { const c = COUNTRIES[code]; if (!c) return code; return own(lang) ? c[lang] : tl(lang)('econcal.country.' + code) || c.en; };
const infoOf = (key, lang) => (own(lang) ? INFO[key][lang] : tl(lang)('econcal.info.' + key) || INFO[key].en);
// TradingView widget locale per site language (en for a language it does not offer)
const TV_LOCALE = { vi: 'vi_VN', ko: 'kr', fr: 'fr', id: 'id', th: 'th_TH', ja: 'ja', ms: 'ms_MY', ar: 'ar_AE', pt: 'br', hi: 'in', zh: 'zh_CN', tw: 'zh_TW', es: 'es', de: 'de_DE', ru: 'ru', tr: 'tr', fa: 'fa', he: 'he_IL', it: 'it', pl: 'pl', nl: 'nl_NL' };

const IMPN = { low: 1, med: 2, high: 3, hol: 0 };

function vnParts(ms) {
  const d = new Date(ms + 7 * 3600e3);
  return { key: d.toISOString().slice(0, 10), hm: d.toISOString().slice(11, 16), dow: d.getUTCDay() };
}
const dmy = (k) => `${k.slice(8, 10)}/${k.slice(5, 7)}/${k.slice(0, 4)}`;
const cName = cname;

/** One event row (the client renders the same markup). */
export function rowHtml(e, S, lang) {
  const t = Date.parse(e.time), p = vnParts(t), vi = lang === 'vi';
  const hol = e.impact === 'hol';
  const name = vi ? (e.title_vi || e.title) : e.title;
  const time = e.allDay || hol ? S.allDay : e.tentative ? S.tentative : p.hm;
  const n = IMPN[e.impact] ?? 1;
  const bars = hol ? `<span class="ecx-i hol" title="${esc(S.imp.hol)}"><i></i><i></i><i></i></span>` : `<span class="ecx-i i${n}" title="${esc(S.impShort + ': ' + S.imp[e.impact])}" aria-label="${esc(S.impShort + ': ' + S.imp[e.impact])}"><i></i><i></i><i></i></span>`;
  const better = e.better === 'better' ? ' up' : e.better === 'worse' ? ' dn' : '';
  const cty = `<span class="ecx-c"><img src="${flagSrc(e.country)}" alt="" width="20" height="14" loading="lazy" decoding="async"><span class="ecx-cn">${esc(cName(e.country, lang))}</span><small>${esc(e.currency === 'ALL' ? '' : e.currency)}</small></span>`;
  const ev = hol
    ? `<span class="ecx-n"><span class="ecx-nt">${esc(S.holiday)} · ${esc(S.holidayMkt.replace('{c}', cName(e.country, lang)))}</span><small class="ecx-en">${esc(name)}</small></span>`
    : `<span class="ecx-n">${linkFor(e, lang) ? `<a class="ecx-nt" href="${linkFor(e, lang)}">${esc(name)}</a>` : `<span class="ecx-nt">${esc(name)}</span>`}${e.category ? `<b class="ecx-cat c-${esc(e.category)}">${esc(S.cats[e.category] || '')}</b>` : ''}</span>`;
  return `<div class="ecx-r imp-${esc(e.impact)}${hol ? ' is-hol' : ''}${t < Date.now() ? ' is-past' : ''}" data-id="${esc(e.id)}"><span class="ecx-t"><time datetime="${esc(e.time)}">${esc(time)}</time></span>${cty}${bars}${ev}` +
    `<span class="ecx-v ecx-a${better}" data-l="${esc(S.col.actual)}">${esc(e.actual || '')}</span><span class="ecx-v ecx-f" data-l="${esc(S.col.forecast)}">${esc(e.forecast || '')}</span><span class="ecx-v ecx-p" data-l="${esc(S.col.previous)}">${esc(e.previous || '')}</span></div>`;
}

/** Server-rendered list (Vietnam time): the fallback's events grouped by day. */
export function listHtml(events, S, lang) {
  const days = new Map();
  for (const e of events) { const k = vnParts(Date.parse(e.time)).key; if (!days.has(k)) days.set(k, []); days.get(k).push(e); }
  return [...days.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, list]) =>
    `<section class="ecx-day"><h3 class="ecx-dh"><b>${esc(S.dow[new Date(k + 'T00:00:00Z').getUTCDay()])}, ${dmy(k)}</b><small>${list.length} ${esc(S.events)}</small></h3>${list.map((e) => rowHtml(e, S, lang)).join('')}</section>`).join('');
}

const chk = (attrs, label, extra = '') => `<label class="ecx-ck"><input type="checkbox" ${attrs}><span class="ecx-box" aria-hidden="true"></span>${extra}<span>${esc(label)}</span></label>`;
const sw = (attr, label, hint = '') => `<label class="ecx-sw"${hint ? ` title="${esc(hint)}"` : ''}><input type="checkbox" role="switch" ${attr}><span class="ecx-track" aria-hidden="true"></span><span>${esc(label)}</span></label>`;

/** The filter panel (drawer on desktop, bottom sheet on phones). */
function panelHtml(lang, S) {
  const byRegion = REGIONS.map((r) => {
    const list = Object.entries(COUNTRIES).filter(([, c]) => c.region === r).sort((a, b) => (a[0] === 'eu' ? -1 : b[0] === 'eu' ? 1 : cname(a[0], lang).localeCompare(cname(b[0], lang), lang)));
    return `<fieldset class="ecx-rg" data-region="${r}"><legend>${esc(S.regions[r])}</legend><div class="ecx-cgrid">${list.map(([code, c]) =>
      `<label class="ecx-cty" data-name="${esc((c.vi + ' ' + c.en + ' ' + c.ccy + (own(lang) ? '' : ' ' + cname(code, lang))).toLowerCase())}"><input type="checkbox" name="ctry" value="${code}"><img src="${flagSrc(code)}" alt="" width="20" height="14" loading="lazy" decoding="async"><span>${esc(cname(code, lang))}</span></label>`).join('')}</div></fieldset>`;
  }).join('');
  const imps = [3, 2, 1].map((n) => {
    const k = { 1: 'low', 2: 'med', 3: 'high' }[n];
    return chk(`name="imp" value="${k}"`, S.imp[k], `<span class="ecx-i i${n}" aria-hidden="true"><i></i><i></i><i></i></span>`);
  }).join('');
  const cats = CATS.map((c) => chk(`name="cat" value="${c}"`, S.cats[c])).join('');
  return `<div class="ecx-ov" data-x="ov" hidden></div>
<div class="ecx-panel" data-x="panel" role="dialog" aria-modal="true" aria-labelledby="ecx-ph" hidden>
<div class="ecx-ph"><h2 id="ecx-ph">${esc(S.filters)}</h2><button type="button" class="ecx-x" data-x="close" aria-label="${esc(S.close)}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
<div class="ecx-pb">
<section class="ecx-ps"><h3>${esc(S.countries)}</h3>
<div class="ecx-ctools"><label class="ecx-csearch"><svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" data-x="cq" placeholder="${esc(S.countrySearch)}" aria-label="${esc(S.countrySearch)}" autocomplete="off"></label>
<button type="button" class="ecx-lnk" data-x="call">${esc(S.selectAll)}</button><button type="button" class="ecx-lnk" data-x="cnone">${esc(S.none)}</button></div>
<div class="ecx-regions">${byRegion}</div></section>
<section class="ecx-ps"><h3>${esc(S.impact)}</h3><div class="ecx-cks ecx-imps">${imps}</div></section>
<section class="ecx-ps"><h3>${esc(S.categories)}</h3><div class="ecx-cks ecx-cats">${cats}</div></section>
<section class="ecx-ps"><h3>${esc(S.showLbl)}</h3><div class="ecx-sws">${sw('name="show" value="ev"', S.showEv)}${sw('name="show" value="hol"', S.showHol)}${sw('name="show" value="sp"', S.showSp)}</div></section>
<section class="ecx-ps"><h3>${esc(S.timeLbl)}</h3><label class="ecx-tzl"><span>${esc(S.tz)}</span><select class="ecx-tz" data-x="tz"><option value="${TZ0}">GMT+7 ${esc(tzLabel(lang, TZ0))}</option></select></label>
<div class="ecx-sws">${sw('data-x="cd"', S.countdown, S.countdownHint)}</div></section>
</div>
<div class="ecx-pf"><button type="button" class="ecx-btn2" data-x="reset">${esc(S.reset)}</button><button type="button" class="ecx-btn" data-x="apply">${esc(S.apply)}</button></div>
</div>`;
}

export function econWidget(lang, S, fb) {
  const tabs = Object.entries(S.tabs).map(([k, l]) => `<button type="button" class="ecx-tab" data-view="${k}" aria-pressed="${k === 'today'}">${esc(l)}</button>`).join('');
  const imps = ['high', 'med', 'low'].map((k) => `<button type="button" class="ecx-chip ecx-ichip" data-imp="${k}" aria-pressed="true" title="${esc(S.impShort + ': ' + S.imp[k])}"><span class="ecx-i i${IMPN[k]}" aria-hidden="true"><i></i><i></i><i></i></span><span class="ecx-il">${esc(S.imp[k])}</span></button>`).join('');
  const ccys = [...CURS, 'OTHER'].map((c) => `<button type="button" class="ecx-chip" data-ccy="${c}" aria-pressed="true">${esc(c === 'OTHER' ? S.ccyOther : c)}</button>`).join('');
  const C = S.col;
  const at = fb.generated ? vnParts(Date.parse(fb.generated)) : null;
  const X = S.source;
  const pick = [['full', X.full, X.fullHint], ['own', X.own, X.ownHint]].map(([k, l, h]) => `<button type="button" class="ecx-srcb" data-src="${k}" aria-pressed="${k === 'full'}"><b>${esc(l)}</b><small>${esc(h)}</small></button>`).join('');
  return `<div class="ecx-src" role="group" aria-label="${esc(X.label)}" data-ecx-src>${pick}</div>
<div class="ecx-tv" data-ecx-tv data-lang="${TV_LOCALE[lang] || 'en'}">
<div class="tradingview-widget-container"><div class="tradingview-widget-container__widget"></div></div>
<p class="ecx-tvby"><a href="https://www.tradingview.com/economic-calendar/" target="_blank" rel="noopener nofollow">${esc(X.by)}</a></p>
<p class="ecx-tvfail" hidden>${esc(X.fail)}</p>
</div>
<div class="ecx" data-ecx>
<div class="ecx-next" data-x="next" hidden></div>
<div class="ecx-bar">
<div class="ecx-tabs" role="group" aria-label="${esc(S.tabs.today + ' / ' + S.tabs.week)}">${tabs}</div>
<div class="ecx-range" data-x="range" hidden><label><span>${esc(S.from)}</span><input type="date" data-x="from"></label><label><span>${esc(S.to)}</span><input type="date" data-x="to"></label><button type="button" class="ecx-go" data-x="go">${esc(S.show)}</button><small>${esc(S.rangeMax)}</small></div>
</div>
<div class="ecx-filters">
<div class="ecx-frow"><label class="ecx-search"><svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" data-x="q" placeholder="${esc(S.search)}" aria-label="${esc(S.searchLabel)}" autocomplete="off"></label>
<button type="button" class="ecx-fbtn" data-x="open" aria-haspopup="dialog"><svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M7 12h10M10 18h4"/></svg><span>${esc(S.filters)}</span><b class="ecx-badge" data-x="badge" hidden>0</b></button></div>
<div class="ecx-quick"><div class="ecx-fg"><span class="ecx-lbl">${esc(S.impShort)}</span><div class="ecx-chips">${imps}</div></div>
<div class="ecx-fg"><span class="ecx-lbl">${esc(S.ccy)}</span><div class="ecx-chips ecx-ccys"><button type="button" class="ecx-chip ecx-all" data-ccy="*">${esc(S.all)}</button>${ccys}</div></div></div>
</div>
<p class="ecx-legend"><span class="up">${esc(S.legend[0])}</span> · <span class="dn">${esc(S.legend[1])}</span></p>
<p class="ecx-status" data-x="status"><span class="ecx-dot" aria-hidden="true"></span><span data-x="stxt">${esc(S.updated)} ${at ? esc(at.hm + ' ' + dmy(at.key)) : ''}</span><span class="ecx-tzn" data-x="tzn">GMT+7</span></p>
<div class="ecx-head" aria-hidden="true"><span>${esc(C.time)}</span><span>${esc(C.country)}</span><span>${esc(C.imp)}</span><span>${esc(C.event)}</span><span class="v">${esc(C.actual)}</span><span class="v">${esc(C.forecast)}</span><span class="v">${esc(C.previous)}</span></div>
<div class="ecx-list" data-x="list" aria-live="polite">${listHtml(fb.events, S, lang)}</div>
<p class="ecx-note">${esc(S.note)}</p>
${panelHtml(lang, S)}
</div>`;
}

// ---- legacy static snapshot (old URL, same shape as /data/econ/econcal.<lang>.json) from the fallback
const LEG_IMP = { high: 'high', med: 'medium', low: 'low', hol: 'low' };
const FLAG = { us: '🇺🇸', eu: '🇪🇺', de: '🇩🇪', fr: '🇫🇷', it: '🇮🇹', es: '🇪🇸', gb: '🇬🇧', jp: '🇯🇵', au: '🇦🇺', nz: '🇳🇿', ca: '🇨🇦', ch: '🇨🇭', cn: '🇨🇳', world: '🌐' };
export function legacy(fb, lang) {
  const days = new Map();
  for (const e of fb.events) {
    if (!CURS.includes(e.currency) && e.currency !== 'ALL') continue;
    const t = Date.parse(e.time), off = lang === 'vi' ? 7 * 3600e3 : 0, d = new Date(t + off).toISOString();
    const key = d.slice(0, 10);
    if (!days.has(key)) days.set(key, { key, high: 0, rows: [] });
    const day = days.get(key);
    if (e.impact === 'high') day.high++;
    day.rows.push({ iso: d.slice(0, 19) + (lang === 'vi' ? '+07:00' : '+00:00'), time: d.slice(11, 16), cur: e.currency === 'ALL' ? 'All' : e.currency, flag: FLAG[e.country] || '', imp: LEG_IMP[e.impact] || 'low',
      name: lang === 'vi' ? (e.title_vi || e.title) : e.title, titleEn: e.title, actual: e.actual || '—', forecast: e.forecast || '—', previous: e.previous || '—', past: false });
  }
  const list = [...days.values()].sort((a, b) => (a.key < b.key ? -1 : 1));
  return { snapshotAt: fb.generated, source: 'fallback', live: '/data/econ/calendar.json', data: { from: list[0]?.key || '', to: list[list.length - 1]?.key || '', days: list } };
}

export default async function (ctx) {
  const out = [];
  flagFiles(ctx.root || process.cwd());
  const fb = readJSON(ctx, 'src/data/tools/econcal-fallback.json');
  for (const lang of toolLangs(ctx, 'econcal')) {
    const d = supportedDeep(readJSON(ctx, `src/data/tools/pages/${lang}.econcal.json`), lang); // supported brokers only (src/config/brokers.mjs)
    const S = STR[lang];
    const snapUrl = `${ROUTES.econcal[lang]}/econcal.json`;
    out.push({ url: snapUrl, html: JSON.stringify(legacy(fb, lang)) });
    const countries = Object.fromEntries(Object.entries(COUNTRIES).map(([k, c]) => [k, [cname(k, lang), c.region, c.ccy, (FLAG_FILE && FLAG_FILE[k]) || 'world', lang === 'vi' ? c.en : own(lang) ? c.vi : c.en]]));
    const info = Object.fromEntries(Object.keys(INFO).map((k) => [k, infoOf(k, lang)]));
    const tool = econWidget(lang, S, fb) + jsonScript('ecx-config', {
      lang, s: S, live: '/data/econ/calendar.json', fast: '/data/econ/live.json', history: '/data/econ/history.json', month: '/data/econ/{m}.json',
      curs: CURS, tzs: TZ_IDS.map((z) => [z, tzLabel(lang, z)]), tz0: TZ0, links: LINKS.map((l) => ({ re: l.re, href: linkHref(l, lang) })),
      countries, regions: REGIONS, cats: CATS, info, fb: fb.events, fbAt: fb.generated,
    });
    out.push(toolPage(ctx, { lang, key: 'econcal', d, tool, toolAttr: 'economic-calendar', js: ['/assets/js/pages/tools-econcal.js'], head: '<link rel="stylesheet" href="/assets/css/pages/tools-econcal.css">' }));
  }
  return out;
}
