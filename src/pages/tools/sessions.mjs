// T4-tools: /vi/tools/gio-giao-dich-forex + /en/tools/forex-market-hours
import { readJSON, supportedDeep, toolPage, jsonScript, esc } from './_shared.mjs';

const WEEK_NOTE = {
  vi: 'Một phiên chỉ được tính là đang mở trong tuần giao dịch forex: từ 17:00 Chủ Nhật tới 17:00 thứ Sáu giờ New York — chuẩn liên ngân hàng mà phần lớn sàn MT4/MT5 bám. Vì vậy sáng thứ Hai, phiên Sydney mở cùng lúc với tuần: 07:00 giờ Sydney từ tháng 4 tới đầu tháng 10, nhưng 08:00 – 09:00 trong các tháng Úc dùng giờ mùa hè.',
  en: 'A session only counts as open inside the forex trading week, from 17:00 Sunday to 17:00 Friday New York time — the interbank convention most MT4/MT5 brokers follow. So on Monday morning Sydney opens together with the week: 07:00 Sydney time from April to early October, but 08:00–09:00 while Australia is on daylight time.',
};
const MAJORS = [['sydney', 'au.country', 'Sydney'], ['tokyo', 'jp', 'Tokyo'], ['london', 'gb.country', 'London'], ['newyork', 'us.country', 'New York']];

export function sessionsWidget(lang, S) {
  const ruler = Array.from({ length: 24 }, (_, h) => `<span${h === 7 ? ' class="is-day"' : h === 19 ? ' class="is-night"' : ''}>${h}</span>`).join('');
  const grid = '<span></span>'.repeat(24);
  const cards = MAJORS.map(([, f, n]) => `<div class="bcs-card"><div class="bcs-card-top"><img class="bcs-flag" src="/assets/img/tools/flags/${f}.svg" alt="" width="22" height="16" loading="lazy" decoding="async"><span class="bcs-card-name">${n}</span><span class="bcs-pill bcs-pill--off">—</span></div><div class="bcs-card-time"><b>—</b><span></span></div><div class="bcs-card-meta"></div><div class="bcs-card-cd">${esc(S.toOpen)} <b>—</b></div></div>`).join('');
  // v3 control panel (docs/brand/LAYOUT-V3.md §12.6): time-zone + 24h controls and the 4 live session cards in a side rail,
  // the 24-hour timeline, overlap profile and market table as the hero. Same classes and hooks as before.
  return `<div class="bcs" data-bcs-root><div class="bcs3">
<aside class="bcs3-rail"><div class="bcs-head"><div></div><div class="bcs-ctrl"><label class="bcs-field"><span>${esc(S.tz)}</span><select data-bcs="tz" disabled aria-busy="true"><option value="">—</option></select></label><label class="bcs-toggle"><input type="checkbox" data-bcs="h24" checked><i aria-hidden="true"></i><span>${esc(S.h24)}</span></label></div></div>
<div class="bcs-cards">${cards}</div></aside>
<div class="bcs3-main"><div class="bcs-board"><div class="bcs-timeline"><div class="bcs-ruler">${ruler}</div><div class="bcs-track"><div class="bcs-grid">${grid}</div><div class="bcs-now" style="left:0;visibility:hidden"><span class="bcs-now-chip" aria-label="${esc(S.now)}">—</span></div><div class="bcs-bars">${'<div class="bcs-row"></div>'.repeat(4)}</div></div>
<div class="bcs-ov"><div class="bcs-ov-head"><span class="bcs-ov-t">${esc(S.overlap)}</span></div><div class="bcs-ov-bars" style="visibility:hidden" role="img" aria-label="${esc(S.overlapAriaNone)}">${'<span data-n="0" style="height:8%"></span>'.repeat(96)}</div><p class="bcs-ov-note">${esc(S.overlapNote)}</p></div></div></div>
<div class="bcs-tblwrap"><h3 class="bcs-tbl-t">${esc(S.marketTbl)}</h3><p class="bcs-note bcs-note--top">${esc(S.majorsOnly)}</p><div class="bcs-scroll"><table class="bcs-tbl"><thead><tr><th>${esc(S.colMarket)}</th><th>${esc(S.colTime)}</th><th>${esc(S.hours)}</th><th>${esc(S.colState)}</th><th>${esc(S.colLeft)}</th></tr></thead><tbody></tbody></table></div>
<p class="bcs-note">${esc(S.hoursNote)}</p><p class="bcs-note">${esc(WEEK_NOTE[lang])}</p><p class="bcs-foot"></p></div></div>
</div></div>${jsonScript('bcs-config', { lang, m: S })}`;
}

export default async function (ctx) {
  const out = [];
  for (const lang of ctx.langs) {
    const d = supportedDeep(readJSON(ctx, `src/data/tools/pages/${lang}.sessions.json`), lang); // supported brokers only (src/config/brokers.mjs)
    const S = readJSON(ctx, `src/data/tools/messages.${lang}.json`).fxsessions;
    out.push(toolPage(ctx, { lang, key: 'sessions', d, tool: sessionsWidget(lang, S), toolAttr: 'forex-sessions', js: ['/assets/js/pages/tools-fxcore.js', '/assets/js/pages/tools-sessions.js'] }));
  }
  return out;
}
