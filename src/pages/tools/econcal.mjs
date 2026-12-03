// T4-tools: /{vi,en}/tools/economic-calendar (+ /{lang}/tools/economic-calendar/econcal.json static fallback).
// Live data: /data/econ/calendar.json + /data/econ/<yyyy-mm>.json, written every 5 min (1 min around high-impact
// releases) by server/integrations/hub-econ.mjs (contract: src/api/tools.md §1). The build bakes no live data: it renders
// a small fallback (src/data/tools/econcal-fallback.json, refreshed by scripts/market/econcal-fallback.mjs) into the list
// for SEO / no-JS, and the client replaces it with the live file at once.
import { readJSON, supportedDeep, toolPage, jsonScript, esc, ROUTES } from './_shared.mjs';

export const CURS = ['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'NZD', 'CAD', 'CHF', 'CNY'];
export const TZS = ['Asia/Ho_Chi_Minh', 'UTC', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'Asia/Tokyo', 'Asia/Shanghai', 'Asia/Singapore', 'Australia/Sydney'];
const FLAG_FILE = { us: 'us.country', gb: 'gb.country', au: 'au.country', ca: 'ca.country', ch: 'ch.country', jp: 'jp', cn: 'cn', de: 'de', eu: 'eu', nz: 'nz', fr: 'fr', it: 'it', es: 'es', world: 'world' };
// US releases that link to our explainers (same articles the old calendar linked)
export const LINKS = [
  { re: '(^|[^a-z])pce([^a-z]|$)', vi: '/vi/pce-la-gi-fed-uu-tien-pce-hon-cpi', en: '/en/what-is-pce-index-fed-prefers-over-cpi' },
  { re: '(^|[^a-z])gdp([^a-z]|$)', vi: '/vi/gdp-la-gi-gdp-my-anh-huong-thi-truong', en: '/en/what-is-gdp-us-gdp-financial-markets' },
  { re: 'fomc|federal funds rate|fed interest rate', vi: '/vi/fomc-la-gi-lich-hop-fomc-2026', en: '/en/what-is-fomc-meeting-schedule-2026' },
];
const linkFor = (e, lang) => { if (e.currency !== 'USD') return ''; const l = LINKS.find((x) => new RegExp(x.re, 'i').test(e.title)); return l ? l[lang] : ''; };
export const flagSrc = (c) => `/assets/img/tools/flags/${FLAG_FILE[c] || 'world'}.svg`;

export const STR = {
  vi: {
    tabs: { yesterday: 'Hôm qua', today: 'Hôm nay', tomorrow: 'Ngày mai', week: 'Tuần này', week2: 'Tuần sau', range: 'Tùy chọn' },
    from: 'Từ ngày', to: 'Đến ngày', show: 'Xem', search: 'Tìm sự kiện: CPI, NFP, lãi suất…', searchLabel: 'Tìm sự kiện',
    impact: 'Tác động', imp: { low: 'Thấp', med: 'Trung bình', high: 'Cao', hol: 'Nghỉ lễ' }, onlyHigh: 'Chỉ tác động cao',
    ccy: 'Đồng tiền', all: 'Tất cả', none: 'Bỏ chọn', tz: 'Múi giờ', tzLocal: 'Giờ máy bạn',
    col: { time: 'Giờ', ccy: 'Tiền tệ', imp: 'Tác động', event: 'Sự kiện', actual: 'Thực tế', forecast: 'Dự báo', previous: 'Trước đó' },
    next: 'Tin quan trọng kế tiếp', nextAny: 'Kế tiếp', in: 'còn', now: 'đang công bố', released: 'Vừa công bố', waiting: 'Chờ số liệu',
    live: 'Trực tiếp', updated: 'Cập nhật', offline: 'Đang hiển thị bản lưu (không tải được dữ liệu trực tiếp)', allDay: 'Cả ngày', tentative: 'Chưa rõ giờ',
    better: 'Tốt hơn dự báo', worse: 'Kém hơn dự báo', same: 'Bằng dự báo', revised: 'Điều chỉnh thành', today: 'Hôm nay',
    noMatch: 'Không có sự kiện nào khớp bộ lọc.', empty: 'Chưa có dữ liệu cho khoảng ngày này.', loading: 'Đang tải lịch…', events: 'sự kiện',
    dow: ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'],
    rangeMax: 'Tối đa 62 ngày.', reset: 'Đặt lại bộ lọc',
    note: 'Nguồn: lịch tuần công khai của Forex Factory (giờ, mức tác động, dự báo, kỳ trước) và Nasdaq (số thực tế). Máy chủ làm mới 5 phút một lần, 1 phút một lần quanh giờ tin tác động cao; trang tự tải lại mỗi 60 giây. Số thực tế có thể về chậm vài phút đến vài chục phút so với giờ công bố.',
  },
  en: {
    tabs: { yesterday: 'Yesterday', today: 'Today', tomorrow: 'Tomorrow', week: 'This week', week2: 'Next week', range: 'Custom' },
    from: 'From', to: 'To', show: 'Show', search: 'Search events: CPI, NFP, rate…', searchLabel: 'Search events',
    impact: 'Impact', imp: { low: 'Low', med: 'Medium', high: 'High', hol: 'Holiday' }, onlyHigh: 'High impact only',
    ccy: 'Currency', all: 'All', none: 'Clear', tz: 'Time zone', tzLocal: 'Your device',
    col: { time: 'Time', ccy: 'Currency', imp: 'Impact', event: 'Event', actual: 'Actual', forecast: 'Forecast', previous: 'Previous' },
    next: 'Next high-impact release', nextAny: 'Next', in: 'in', now: 'releasing now', released: 'Just released', waiting: 'Awaiting data',
    live: 'Live', updated: 'Updated', offline: 'Showing the saved copy (live data unavailable)', allDay: 'All day', tentative: 'Tentative',
    better: 'Better than forecast', worse: 'Worse than forecast', same: 'In line with forecast', revised: 'Revised to', today: 'Today',
    noMatch: 'No event matches the filters.', empty: 'No data for this date range yet.', loading: 'Loading the calendar…', events: 'events',
    dow: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    rangeMax: 'Up to 62 days.', reset: 'Reset filters',
    note: 'Sources: the public Forex Factory weekly calendar (times, impact, forecast, previous) and Nasdaq (actual figures). The server refreshes every 5 minutes, every minute around high-impact releases; this page reloads every 60 seconds. Actual figures can arrive a few minutes to a few tens of minutes after the release time.',
  },
};

const TZ_NAME = { 'Asia/Ho_Chi_Minh': 'Việt Nam (GMT+7)', UTC: 'UTC', 'Europe/London': 'London', 'Europe/Berlin': 'Frankfurt', 'America/New_York': 'New York', 'America/Chicago': 'Chicago', 'Asia/Tokyo': 'Tokyo', 'Asia/Shanghai': 'Shanghai', 'Asia/Singapore': 'Singapore', 'Australia/Sydney': 'Sydney' };
const IMPN = { low: 1, med: 2, high: 3, hol: 0 };
const TZ0 = 'Asia/Ho_Chi_Minh';

function vnParts(ms) {
  const d = new Date(ms + 7 * 3600e3);
  return { key: d.toISOString().slice(0, 10), hm: d.toISOString().slice(11, 16), dow: d.getUTCDay() };
}
const dmy = (k) => `${k.slice(8, 10)}/${k.slice(5, 7)}/${k.slice(0, 4)}`;

/** One event row (the client renders the same markup). */
export function rowHtml(e, S, lang) {
  const t = Date.parse(e.time), p = vnParts(t), vi = lang === 'vi';
  const name = vi ? (e.title_vi || e.title) : e.title;
  const time = e.allDay ? S.allDay : e.tentative ? S.tentative : p.hm;
  const n = IMPN[e.impact] ?? 1;
  const bars = e.impact === 'hol' ? '<span class="ecx-i hol" title="' + esc(S.imp.hol) + '">⛱</span>' : `<span class="ecx-i i${n}" title="${esc(S.impact + ': ' + S.imp[e.impact])}" aria-label="${esc(S.impact + ': ' + S.imp[e.impact])}"><i></i><i></i><i></i></span>`;
  const better = e.better === 'better' ? ' up' : e.better === 'worse' ? ' dn' : '';
  return `<div class="ecx-r imp-${esc(e.impact)}${t < Date.now() ? ' is-past' : ''}" data-id="${esc(e.id)}"><span class="ecx-t"><time datetime="${esc(e.time)}">${esc(time)}</time></span>` +
    `<span class="ecx-c"><img src="${flagSrc(e.country)}" alt="" width="20" height="20" loading="lazy" decoding="async">${esc(e.currency === 'ALL' ? (vi ? 'Toàn cầu' : 'All') : e.currency)}</span>${bars}` +
    `<span class="ecx-n">${linkFor(e, lang) ? `<a class="ecx-nt" href="${linkFor(e, lang)}">${esc(name)}</a>` : `<span class="ecx-nt">${esc(name)}</span>`}</span>` +
    `<span class="ecx-v ecx-a${better}" data-l="${esc(S.col.actual)}">${esc(e.actual || '')}</span><span class="ecx-v ecx-f" data-l="${esc(S.col.forecast)}">${esc(e.forecast || '')}</span><span class="ecx-v ecx-p" data-l="${esc(S.col.previous)}">${esc(e.previous || '')}</span></div>`;
}

/** Server-rendered list (Vietnam time): the fallback's events grouped by day. */
export function listHtml(events, S, lang) {
  const days = new Map();
  for (const e of events) { const k = vnParts(Date.parse(e.time)).key; if (!days.has(k)) days.set(k, []); days.get(k).push(e); }
  return [...days.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, list]) =>
    `<section class="ecx-day"><h3 class="ecx-dh"><b>${esc(S.dow[new Date(k + 'T00:00:00Z').getUTCDay()])}, ${dmy(k)}</b><small>${list.length} ${esc(S.events)}</small></h3>${list.map((e) => rowHtml(e, S, lang)).join('')}</section>`).join('');
}

export function econWidget(lang, S, fb) {
  const tabs = Object.entries(S.tabs).map(([k, l]) => `<button type="button" class="ecx-tab" data-view="${k}" aria-pressed="${k === 'today'}">${esc(l)}</button>`).join('');
  const imps = ['high', 'med', 'low'].map((k) => `<button type="button" class="ecx-chip ecx-ichip" data-imp="${k}" aria-pressed="true"><span class="ecx-i i${IMPN[k]}" aria-hidden="true"><i></i><i></i><i></i></span>${esc(S.imp[k])}</button>`).join('');
  const ccys = CURS.map((c) => `<button type="button" class="ecx-chip" data-ccy="${c}" aria-pressed="true">${c}</button>`).join('');
  const tzs = TZS.map((z) => `<option value="${z}"${z === TZ0 ? ' selected' : ''}>${esc(TZ_NAME[z])}</option>`).join('');
  const C = S.col;
  return `<div class="ecx" data-ecx>
<div class="ecx-next" data-x="next" hidden></div>
<div class="ecx-bar">
<div class="ecx-tabs" role="group" aria-label="${esc(S.tabs.today + ' / ' + S.tabs.week)}">${tabs}</div>
<div class="ecx-range" data-x="range" hidden><label><span>${esc(S.from)}</span><input type="date" data-x="from"></label><label><span>${esc(S.to)}</span><input type="date" data-x="to"></label><button type="button" class="ecx-go" data-x="go">${esc(S.show)}</button><small>${esc(S.rangeMax)}</small></div>
</div>
<div class="ecx-filters">
<label class="ecx-search"><svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" data-x="q" placeholder="${esc(S.search)}" aria-label="${esc(S.searchLabel)}" autocomplete="off"></label>
<div class="ecx-fg"><span class="ecx-lbl">${esc(S.impact)}</span><div class="ecx-chips">${imps}</div><label class="ecx-hi"><input type="checkbox" data-x="hi"><span>${esc(S.onlyHigh)}</span></label></div>
<div class="ecx-fg"><span class="ecx-lbl">${esc(S.ccy)}</span><div class="ecx-chips ecx-ccys"><button type="button" class="ecx-chip ecx-all" data-ccy="*">${esc(S.all)}</button>${ccys}</div></div>
<div class="ecx-fg ecx-tzg"><label class="ecx-lbl" for="ecx-tz">${esc(S.tz)}</label><select id="ecx-tz" class="ecx-tz" data-x="tz">${tzs}</select></div>
</div>
<p class="ecx-status" data-x="status"><span class="ecx-dot" aria-hidden="true"></span><span data-x="stxt">${esc(S.updated)} ${esc(fb.generated ? vnParts(Date.parse(fb.generated)).hm + ' ' + dmy(vnParts(Date.parse(fb.generated)).key) : '')}</span></p>
<div class="ecx-head" aria-hidden="true"><span>${esc(C.time)}</span><span>${esc(C.ccy)}</span><span>${esc(C.imp)}</span><span>${esc(C.event)}</span><span class="v">${esc(C.actual)}</span><span class="v">${esc(C.forecast)}</span><span class="v">${esc(C.previous)}</span></div>
<div class="ecx-list" data-x="list" aria-live="polite">${listHtml(fb.events, S, lang)}</div>
<p class="ecx-note">${esc(S.note)}</p>
</div>`;
}

// ---- legacy static snapshot (old URL, same shape as /data/econ/econcal.<lang>.json) from the fallback
const LEG_IMP = { high: 'high', med: 'medium', low: 'low', hol: 'low' };
const FLAG = { us: '🇺🇸', eu: '🇪🇺', de: '🇩🇪', fr: '🇫🇷', it: '🇮🇹', es: '🇪🇸', gb: '🇬🇧', jp: '🇯🇵', au: '🇦🇺', nz: '🇳🇿', ca: '🇨🇦', ch: '🇨🇭', cn: '🇨🇳', world: '🌐' };
export function legacy(fb, lang) {
  const days = new Map();
  for (const e of fb.events) {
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
  const fb = readJSON(ctx, 'src/data/tools/econcal-fallback.json');
  for (const lang of ctx.langs) {
    const d = supportedDeep(readJSON(ctx, `src/data/tools/pages/${lang}.econcal.json`), lang); // supported brokers only (src/config/brokers.mjs)
    const S = STR[lang];
    const snapUrl = `${ROUTES.econcal[lang]}/econcal.json`;
    out.push({ url: snapUrl, html: JSON.stringify(legacy(fb, lang)) });
    const tool = econWidget(lang, S, fb) + jsonScript('ecx-config', { lang, s: S, live: '/data/econ/calendar.json', month: '/data/econ/{m}.json', curs: CURS, tzs: TZS, links: LINKS.map((l) => ({ re: l.re, href: l[lang] })), tzNames: TZ_NAME, fb: fb.events, fbAt: fb.generated });
    out.push(toolPage(ctx, { lang, key: 'econcal', d, tool, toolAttr: 'economic-calendar', js: ['/assets/js/pages/tools-econcal.js'], head: '<link rel="stylesheet" href="/assets/css/pages/tools-econcal.css">' }));
  }
  return out;
}
