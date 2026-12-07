// T4-tools: /{vi,en}/tools/economic-calendar (+ /{lang}/tools/economic-calendar/econcal.json static fallback).
// Live data: /data/econ/calendar.json + live.json + history.json + /data/econ/<yyyy-mm>.json, written every 5 min (1 min
// around high-impact releases, 15 s within ±5 min of them) by server/integrations/hub-econ.mjs (contract: src/api/tools.md §1).
// The build bakes no live data: it renders a small fallback (src/data/tools/econcal-fallback.json, refreshed by
// scripts/market/econcal-fallback.mjs) into the list for SEO / no-JS, and the client replaces it with the live file at once.
// Country names / regions, categories and the "what it measures" texts come from the server's deterministic tables
// (server/lib/econ-class.mjs, server/lib/econ-info.mjs) so the page and the job never disagree.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readJSON, supportedDeep, toolPage, jsonScript, esc, ROUTES } from './_shared.mjs';
import { COUNTRIES, REGIONS, CATS } from '../../../server/lib/econ-class.mjs';
import { INFO } from '../../../server/lib/econ-info.mjs';

export const CURS = ['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'NZD', 'CAD', 'CHF', 'CNY'];
// time zones offered (IANA; the label shows the live GMT offset, DST included), sorted by offset in the browser
export const TZS = [
  ['Pacific/Pago_Pago', 'Pago Pago', 'Pago Pago'], ['Pacific/Honolulu', 'Honolulu', 'Honolulu'], ['America/Anchorage', 'Anchorage', 'Anchorage'],
  ['America/Los_Angeles', 'Los Angeles, Vancouver', 'Los Angeles, Vancouver'], ['America/Denver', 'Denver', 'Denver'],
  ['America/Mexico_City', 'Mexico City', 'Mexico City'], ['America/Chicago', 'Chicago', 'Chicago'], ['America/New_York', 'New York, Toronto', 'New York, Toronto'],
  ['America/Halifax', 'Halifax', 'Halifax'], ['America/Santiago', 'Santiago', 'Santiago'], ['America/Sao_Paulo', 'São Paulo, Buenos Aires', 'São Paulo, Buenos Aires'],
  ['Atlantic/South_Georgia', 'Nam Georgia', 'South Georgia'], ['Atlantic/Azores', 'Azores', 'Azores'], ['UTC', 'UTC', 'UTC'],
  ['Europe/London', 'London, Dublin, Lisbon', 'London, Dublin, Lisbon'], ['Africa/Lagos', 'Lagos', 'Lagos'], ['Europe/Berlin', 'Frankfurt, Paris, Zürich', 'Frankfurt, Paris, Zurich'],
  ['Europe/Athens', 'Athens, Kyiv', 'Athens, Kyiv'], ['Africa/Johannesburg', 'Johannesburg, Cairo', 'Johannesburg, Cairo'], ['Europe/Istanbul', 'Istanbul', 'Istanbul'],
  ['Europe/Moscow', 'Moskva', 'Moscow'], ['Asia/Riyadh', 'Riyadh', 'Riyadh'], ['Asia/Tehran', 'Tehran', 'Tehran'], ['Asia/Dubai', 'Dubai', 'Dubai'],
  ['Asia/Kabul', 'Kabul', 'Kabul'], ['Asia/Karachi', 'Karachi', 'Karachi'], ['Asia/Kolkata', 'Mumbai, New Delhi', 'Mumbai, New Delhi'],
  ['Asia/Kathmandu', 'Kathmandu', 'Kathmandu'], ['Asia/Dhaka', 'Dhaka', 'Dhaka'], ['Asia/Yangon', 'Yangon', 'Yangon'],
  ['Asia/Ho_Chi_Minh', 'Hà Nội, TP.HCM, Bangkok', 'Hanoi, Ho Chi Minh City, Bangkok'], ['Asia/Singapore', 'Singapore, Kuala Lumpur, Manila', 'Singapore, Kuala Lumpur, Manila'],
  ['Asia/Shanghai', 'Bắc Kinh, Thượng Hải', 'Beijing, Shanghai'], ['Asia/Hong_Kong', 'Hồng Kông, Đài Bắc', 'Hong Kong, Taipei'], ['Australia/Perth', 'Perth', 'Perth'],
  ['Asia/Tokyo', 'Tokyo, Seoul', 'Tokyo, Seoul'], ['Australia/Adelaide', 'Adelaide', 'Adelaide'], ['Australia/Sydney', 'Sydney, Melbourne', 'Sydney, Melbourne'],
  ['Pacific/Noumea', 'Nouméa', 'Noumea'], ['Pacific/Auckland', 'Auckland, Wellington', 'Auckland, Wellington'], ['Pacific/Tongatapu', "Nuku'alofa", "Nuku'alofa"],
];
const TZ0 = 'Asia/Ho_Chi_Minh';
// US releases that link to our explainers (same articles the old calendar linked)
export const LINKS = [
  { re: '(^|[^a-z])pce([^a-z]|$)', vi: '/vi/pce-la-gi-fed-uu-tien-pce-hon-cpi', en: '/en/what-is-pce-index-fed-prefers-over-cpi' },
  { re: '(^|[^a-z])gdp([^a-z]|$)', vi: '/vi/gdp-la-gi-gdp-my-anh-huong-thi-truong', en: '/en/what-is-gdp-us-gdp-financial-markets' },
  { re: 'fomc|federal funds rate|fed interest rate', vi: '/vi/fomc-la-gi-lich-hop-fomc-2026', en: '/en/what-is-fomc-meeting-schedule-2026' },
];
const linkFor = (e, lang) => { if (e.currency !== 'USD') return ''; const l = LINKS.find((x) => new RegExp(x.re, 'i').test(e.title)); return l ? l[lang] : ''; };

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

export const STR = {
  vi: {
    source: { label: 'Chọn lịch', full: 'Lịch đầy đủ', own: 'Lịch BackComTrader', fullHint: 'Nhiều tin nhất, dữ liệu TradingView', ownHint: 'Tên tiếng Việt, đếm ngược, bộ lọc chi tiết', by: 'Lịch kinh tế do TradingView cung cấp', fail: 'Không tải được lịch đầy đủ. Hãy tải lại trang hoặc chuyển sang Lịch BackComTrader.' },
    tabs: { yesterday: 'Hôm qua', today: 'Hôm nay', tomorrow: 'Ngày mai', week: 'Tuần này', week2: 'Tuần sau', month: 'Tháng này', range: 'Tùy chọn' },
    from: 'Từ ngày', to: 'Đến ngày', show: 'Xem', search: 'Tìm sự kiện, quốc gia: CPI, NFP, lãi suất, Nhật Bản…', searchLabel: 'Tìm sự kiện',
    impact: 'Mức độ quan trọng', impShort: 'Mức độ', imp: { low: 'Thấp', med: 'Trung bình', high: 'Cao', hol: 'Nghỉ lễ' },
    ccy: 'Tiền tệ', ccyOther: 'Khác', all: 'Tất cả', none: 'Bỏ chọn', selectAll: 'Chọn tất cả', tz: 'Múi giờ', tzLocal: 'Giờ máy bạn',
    filters: 'Bộ lọc', apply: 'Áp dụng', reset: 'Mặc định', close: 'Đóng', active: 'đang lọc',
    countries: 'Quốc gia', countrySearch: 'Tìm quốc gia…', categories: 'Danh mục', showLbl: 'Hiển thị', timeLbl: 'Thời gian',
    showEv: 'Sự kiện kinh tế', showHol: 'Ngày nghỉ lễ', showSp: 'Phát biểu', countdown: 'Giờ còn lại', countdownHint: 'Cột giờ hiện thời gian còn lại tới lúc công bố',
    regions: { ap: 'Châu Á – Thái Bình Dương', eu: 'Châu Âu', am: 'Châu Mỹ', mea: 'Trung Đông – Châu Phi', w: 'Khác' },
    cats: { employment: 'Việc làm', activity: 'Hoạt động kinh tế', inflation: 'Lạm phát', credit: 'Tín dụng', cb: 'Ngân hàng trung ương', confidence: 'Chỉ số niềm tin', balance: 'Cán cân', bonds: 'Trái phiếu', other: 'Khác' },
    col: { time: 'Giờ', country: 'Quốc gia', imp: 'Mức độ', event: 'Sự kiện', actual: 'Thực tế', forecast: 'Dự báo', previous: 'Trước đó' },
    next: 'Tin quan trọng kế tiếp', in: 'còn', now: 'đang công bố', released: 'Vừa công bố', published: 'Đã công bố', waiting: 'Chờ số liệu', liveNow: 'Đang cập nhật nhanh',
    live: 'Trực tiếp', updated: 'Cập nhật', offline: 'Đang hiển thị bản lưu (không tải được dữ liệu trực tiếp)', allDay: 'Cả ngày', tentative: 'Chưa rõ giờ',
    better: 'Tốt cho đồng tiền (so với dự báo)', worse: 'Xấu cho đồng tiền (so với dự báo)', same: 'Bằng dự báo', legend: ['Xanh: tốt cho đồng tiền', 'Đỏ: xấu cho đồng tiền'], revised: 'Điều chỉnh thành', today: 'Hôm nay',
    holiday: 'Ngày lễ', holidayMkt: 'Thị trường {c} nghỉ',
    noMatch: 'Không có sự kiện nào khớp bộ lọc.', empty: 'Chưa có dữ liệu cho khoảng ngày này.', loading: 'Đang tải lịch…', events: 'sự kiện',
    dow: ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'],
    rangeMax: 'Tối đa 62 ngày.', resetAll: 'Đặt lại bộ lọc',
    left: { d: 'ngày', h: 'giờ', m: 'phút', s: 'giây', soon: 'sắp công bố', pre: 'còn ' },
    det: {
      about: 'Chỉ số này đo gì', noAbout: 'Chưa có mô tả cho sự kiện này.', country: 'Quốc gia', currency: 'Tiền tệ', category: 'Danh mục', importance: 'Mức độ',
      freq: 'Tần suất', org: 'Cơ quan công bố', source: 'Nguồn dữ liệu', next: 'Lần công bố tới', history: 'Các lần công bố gần nhất', date: 'Ngày',
      noHist: 'Máy chủ chưa lưu được lần công bố nào trước đây của sự kiện này.', histLoading: 'Đang tải lịch sử…', notScheduled: 'Chưa có trong lịch 2 tuần tới',
      chart: 'Diễn biến số thực tế', close: 'Thu gọn', open: 'Xem chi tiết',
    },
    freq: { w: 'Hằng tuần', m: 'Hằng tháng', q: 'Hằng quý', mt: 'Theo lịch họp chính sách', x: 'Nhiều lần mỗi tháng' },
    src: { ff: 'Forex Factory (lịch, dự báo)', 'ff+nasdaq': 'Forex Factory (lịch, dự báo) + Nasdaq (số thực tế)', nasdaq: 'Nasdaq (lịch kinh tế công khai)' },
    note: 'Nguồn: lịch tuần công khai của Forex Factory (giờ, mức độ quan trọng, dự báo, kỳ trước) và Nasdaq (số thực tế, tin bổ sung, các nước ngoài nhóm chính). Một số tin Mỹ quan trọng với trader (tồn kho dầu thô, doanh số nhà, JOLTS, ADP, đơn trợ cấp thất nghiệp, PMI ISM…) được xếp mức Cao. Máy chủ làm mới 5 phút một lần, 1 phút một lần quanh giờ tin quan trọng và 15 giây một lần trong ±5 phút quanh giờ công bố; trang tự tải lại mỗi 60 giây, mỗi 12 giây trong khung giờ đó. Số thực tế phụ thuộc tốc độ cập nhật của Nasdaq và có thể về chậm vài phút. Danh sách quốc gia chỉ có sự kiện khi nguồn dữ liệu có lịch cho nước đó.',
  },
  en: {
    source: { label: 'Choose a calendar', full: 'Full calendar', own: 'BackComTrader calendar', fullHint: 'The most events, TradingView data', ownHint: 'Countdown and detailed filters', by: 'Economic calendar by TradingView', fail: 'The full calendar did not load. Reload the page or switch to the BackComTrader calendar.' },
    tabs: { yesterday: 'Yesterday', today: 'Today', tomorrow: 'Tomorrow', week: 'This week', week2: 'Next week', month: 'This month', range: 'Custom' },
    from: 'From', to: 'To', show: 'Show', search: 'Search events, countries: CPI, NFP, rate, Japan…', searchLabel: 'Search events',
    impact: 'Importance', impShort: 'Importance', imp: { low: 'Low', med: 'Medium', high: 'High', hol: 'Holiday' },
    ccy: 'Currency', ccyOther: 'Other', all: 'All', none: 'Clear', selectAll: 'Select all', tz: 'Time zone', tzLocal: 'Your device',
    filters: 'Filters', apply: 'Apply', reset: 'Default', close: 'Close', active: 'active',
    countries: 'Countries', countrySearch: 'Find a country…', categories: 'Categories', showLbl: 'Show', timeLbl: 'Time',
    showEv: 'Economic events', showHol: 'Holidays', showSp: 'Speeches', countdown: 'Time left', countdownHint: 'The time column shows the time left until the release',
    regions: { ap: 'Asia–Pacific', eu: 'Europe', am: 'Americas', mea: 'Middle East – Africa', w: 'Other' },
    cats: { employment: 'Employment', activity: 'Economic activity', inflation: 'Inflation', credit: 'Credit', cb: 'Central banks', confidence: 'Confidence', balance: 'Balance', bonds: 'Bonds', other: 'Other' },
    col: { time: 'Time', country: 'Country', imp: 'Impact', event: 'Event', actual: 'Actual', forecast: 'Forecast', previous: 'Previous' },
    next: 'Next high-impact release', in: 'in', now: 'releasing now', released: 'Just released', published: 'Released', waiting: 'Awaiting data', liveNow: 'Fast updates on',
    live: 'Live', updated: 'Updated', offline: 'Showing the saved copy (live data unavailable)', allDay: 'All day', tentative: 'Tentative',
    better: 'Good for the currency (vs forecast)', worse: 'Bad for the currency (vs forecast)', same: 'In line with forecast', legend: ['Green: good for the currency', 'Red: bad for the currency'], revised: 'Revised to', today: 'Today',
    holiday: 'Holiday', holidayMkt: '{c} market closed',
    noMatch: 'No event matches the filters.', empty: 'No data for this date range yet.', loading: 'Loading the calendar…', events: 'events',
    dow: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    rangeMax: 'Up to 62 days.', resetAll: 'Reset filters',
    left: { d: 'd', h: 'h', m: 'min', s: 's', soon: 'due now', pre: 'in ' },
    det: {
      about: 'What it measures', noAbout: 'No description for this event yet.', country: 'Country', currency: 'Currency', category: 'Category', importance: 'Importance',
      freq: 'Frequency', org: 'Published by', source: 'Data source', next: 'Next release', history: 'Latest releases', date: 'Date',
      noHist: 'Our server has not stored an earlier release of this event yet.', histLoading: 'Loading the history…', notScheduled: 'Not in the next two weeks’ schedule',
      chart: 'Actual figures over time', close: 'Collapse', open: 'Show details',
    },
    freq: { w: 'Weekly', m: 'Monthly', q: 'Quarterly', mt: 'At each policy meeting', x: 'Several times a month' },
    src: { ff: 'Forex Factory (schedule, forecast)', 'ff+nasdaq': 'Forex Factory (schedule, forecast) + Nasdaq (actual)', nasdaq: 'Nasdaq (public economic calendar)' },
    note: 'Sources: the public Forex Factory weekly calendar (times, importance, forecast, previous) and Nasdaq (actual figures, additional releases, countries beyond the majors). Some US releases traders watch closely (crude oil inventories, home sales, JOLTS, ADP, jobless claims, ISM PMI…) are rated High. The server refreshes every 5 minutes, every minute around high-impact releases and every 15 seconds within ±5 minutes of them; this page reloads every 60 seconds, every 12 seconds in that window. Actual figures depend on how fast Nasdaq publishes them and can arrive a few minutes late. A country only has events when the sources list releases for it.',
  },
};

const IMPN = { low: 1, med: 2, high: 3, hol: 0 };

function vnParts(ms) {
  const d = new Date(ms + 7 * 3600e3);
  return { key: d.toISOString().slice(0, 10), hm: d.toISOString().slice(11, 16), dow: d.getUTCDay() };
}
const dmy = (k) => `${k.slice(8, 10)}/${k.slice(5, 7)}/${k.slice(0, 4)}`;
const cName = (c, lang) => (COUNTRIES[c] ? COUNTRIES[c][lang] : c);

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
    const list = Object.entries(COUNTRIES).filter(([, c]) => c.region === r).sort((a, b) => (a[0] === 'eu' ? -1 : b[0] === 'eu' ? 1 : a[1][lang].localeCompare(b[1][lang], lang)));
    return `<fieldset class="ecx-rg" data-region="${r}"><legend>${esc(S.regions[r])}</legend><div class="ecx-cgrid">${list.map(([code, c]) =>
      `<label class="ecx-cty" data-name="${esc((c.vi + ' ' + c.en + ' ' + c.ccy).toLowerCase())}"><input type="checkbox" name="ctry" value="${code}"><img src="${flagSrc(code)}" alt="" width="20" height="14" loading="lazy" decoding="async"><span>${esc(c[lang])}</span></label>`).join('')}</div></fieldset>`;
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
<section class="ecx-ps"><h3>${esc(S.timeLbl)}</h3><label class="ecx-tzl"><span>${esc(S.tz)}</span><select class="ecx-tz" data-x="tz"><option value="${TZ0}">GMT+7 ${esc(TZS.find((z) => z[0] === TZ0)[lang === 'vi' ? 1 : 2])}</option></select></label>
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
<div class="ecx-tv" data-ecx-tv data-lang="${lang === 'vi' ? 'vi_VN' : 'en'}">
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
  for (const lang of ctx.langs) {
    const d = supportedDeep(readJSON(ctx, `src/data/tools/pages/${lang}.econcal.json`), lang); // supported brokers only (src/config/brokers.mjs)
    const S = STR[lang];
    const snapUrl = `${ROUTES.econcal[lang]}/econcal.json`;
    out.push({ url: snapUrl, html: JSON.stringify(legacy(fb, lang)) });
    const countries = Object.fromEntries(Object.entries(COUNTRIES).map(([k, c]) => [k, [c[lang], c.region, c.ccy, (FLAG_FILE && FLAG_FILE[k]) || 'world', lang === 'vi' ? c.en : c.vi]]));
    const info = Object.fromEntries(Object.entries(INFO).map(([k, v]) => [k, v[lang]]));
    const tool = econWidget(lang, S, fb) + jsonScript('ecx-config', {
      lang, s: S, live: '/data/econ/calendar.json', fast: '/data/econ/live.json', history: '/data/econ/history.json', month: '/data/econ/{m}.json',
      curs: CURS, tzs: TZS.map((z) => [z[0], z[lang === 'vi' ? 1 : 2]]), tz0: TZ0, links: LINKS.map((l) => ({ re: l.re, href: l[lang] })),
      countries, regions: REGIONS, cats: CATS, info, fb: fb.events, fbAt: fb.generated,
    });
    out.push(toolPage(ctx, { lang, key: 'econcal', d, tool, toolAttr: 'economic-calendar', js: ['/assets/js/pages/tools-econcal.js'], head: '<link rel="stylesheet" href="/assets/css/pages/tools-econcal.css">' }));
  }
  return out;
}
