// T4-tools: /vi/tools/gio-giao-dich-forex + /en/tools/forex-market-hours
import { readJSON, supportedDeep, toolPage, jsonScript, esc, tl, jsx, toolLangs } from './_shared.mjs';

// weekend rule note: ui-tools.json "sessions.weekNote"; the city names: "js.fx.market.<key>"
const MAJORS = [['sydney', 'au.country'], ['tokyo', 'jp'], ['london', 'gb.country'], ['newyork', 'us.country']];

export function sessionsWidget(lang, S) {
  const ruler = Array.from({ length: 24 }, (_, h) => `<span${h === 7 ? ' class="is-day"' : h === 19 ? ' class="is-night"' : ''}>${h}</span>`).join('');
  const grid = '<span></span>'.repeat(24);
  const T = tl(lang);
  const cards = MAJORS.map(([k, f]) => `<div class="bcs-card"><div class="bcs-card-top"><img class="bcs-flag" src="/assets/img/tools/flags/${f}.svg" alt="" width="22" height="16" loading="lazy" decoding="async"><span class="bcs-card-name">${esc(T('js.fx.market.' + k))}</span><span class="bcs-pill bcs-pill--off">—</span></div><div class="bcs-card-time"><b>—</b><span></span></div><div class="bcs-card-meta"></div><div class="bcs-card-cd">${esc(S.toOpen)} <b>—</b></div></div>`).join('');
  // v3 control panel (docs/brand/LAYOUT-V3.md §12.6): time-zone + 24h controls and the 4 live session cards in a side rail,
  // the 24-hour timeline, overlap profile and market table as the hero. Same classes and hooks as before.
  return `<div class="bcs" data-bcs-root><div class="bcs3">
<aside class="bcs3-rail"><div class="bcs-head"><div></div><div class="bcs-ctrl"><label class="bcs-field"><span>${esc(S.tz)}</span><select data-bcs="tz" disabled aria-busy="true"><option value="">—</option></select></label><label class="bcs-toggle"><input type="checkbox" data-bcs="h24" checked><i aria-hidden="true"></i><span>${esc(S.h24)}</span></label></div></div>
<div class="bcs-cards">${cards}</div></aside>
<div class="bcs3-main"><div class="bcs-board"><div class="bcs-timeline"><div class="bcs-ruler">${ruler}</div><div class="bcs-track"><div class="bcs-grid">${grid}</div><div class="bcs-now" style="left:0;visibility:hidden"><span class="bcs-now-chip" aria-label="${esc(S.now)}">—</span></div><div class="bcs-bars">${'<div class="bcs-row"></div>'.repeat(4)}</div></div>
<div class="bcs-ov"><div class="bcs-ov-head"><span class="bcs-ov-t">${esc(S.overlap)}</span></div><div class="bcs-ov-bars" style="visibility:hidden" role="img" aria-label="${esc(S.overlapAriaNone)}">${'<span data-n="0" style="height:8%"></span>'.repeat(96)}</div><p class="bcs-ov-note">${esc(S.overlapNote)}</p></div></div></div>
<div class="bcs-tblwrap"><h2 class="bcs-tbl-t">${esc(S.marketTbl)}</h2><p class="bcs-note bcs-note--top">${esc(S.majorsOnly)}</p><div class="bcs-scroll"><table class="bcs-tbl"><thead><tr><th>${esc(S.colMarket)}</th><th>${esc(S.colTime)}</th><th>${esc(S.hours)}</th><th>${esc(S.colState)}</th><th>${esc(S.colLeft)}</th></tr></thead><tbody></tbody></table></div>
<p class="bcs-note">${esc(S.hoursNote)}</p><p class="bcs-note">${esc(T('sessions.weekNote'))}</p><p class="bcs-foot"></p></div></div>
</div></div>${jsonScript('bcs-config', { lang, m: S, ...jsx(lang, 'js.sessions', { market: 'js.fx.market' }) })}`;
}

export default async function (ctx) {
  const out = [];
  for (const lang of toolLangs(ctx, 'sessions')) {
    const d = supportedDeep(readJSON(ctx, `src/data/tools/pages/${lang}.sessions.json`), lang); // supported brokers only (src/config/brokers.mjs)
    const S = readJSON(ctx, `src/data/tools/messages.${lang}.json`).fxsessions;
    out.push(toolPage(ctx, { lang, key: 'sessions', d, tool: sessionsWidget(lang, S), toolAttr: 'forex-sessions', js: ['/assets/js/pages/tools-fxcore.js', '/assets/js/pages/tools-sessions.js'] }));
  }
  return out;
}
