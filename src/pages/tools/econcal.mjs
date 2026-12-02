// T4-tools: /{vi,en}/tools/economic-calendar  (+ /{lang}/tools/economic-calendar/econcal.json snapshot)
import { readJSON, supportedDeep, toolPage, jsonScript, esc, titleCase, ROUTES } from './_shared.mjs';

const CURS = ['AUD', 'CAD', 'CHF', 'CNY', 'EUR', 'GBP', 'JPY', 'NZD', 'USD'];
const HEAD = { vi: { time: 'Giờ', cur: 'Đồng Tiền', event: 'Sự Kiện' }, en: { time: 'Time', cur: 'Currency', event: 'Event' } };

export function econWidget(lang, I, snapUrl, updatedAt) {
  const F = titleCase;
  const T = { ...HEAD[lang], actual: F(I.colActual), forecast: F(I.colForecast), previous: F(I.colPrevious) };
  const m = { ...I };
  for (const k of ['viewDay', 'viewWeek', 'viewWeek2', 'viewRange', 'impAll', 'impMed', 'impHigh', 'curAll', 'show']) m[k + 'T'] = F(I[k]);
  const btn = (attr, label) => `<button type="button" class="ec-seg-b tl-press" ${attr}>${esc(label)}</button>`;
  return `<div class="ec" data-ec-root>
${lang === 'vi' ? '' : '<p class="ec-tz" data-ec="tz"></p>'}
<div class="ec-strip"><button type="button" class="ec-arrow" data-ec="prev" aria-label="${esc(I.prevWeek)}">‹</button><div class="ec-days" data-ec="days"></div><button type="button" class="ec-arrow" data-ec="next" aria-label="${esc(I.nextWeek)}">›</button></div>
<p class="ec-week" data-ec="weeklabel"></p>
<div class="ec-ctrl"><div class="ec-seg">${btn('data-view="day"', m.viewDayT)}${btn('data-view="week"', m.viewWeekT)}${btn('data-view="week2"', m.viewWeek2T)}${btn('data-view="range"', m.viewRangeT)}</div>
<div class="ec-seg">${btn('data-imp="all"', m.impAllT)}${btn('data-imp="med"', m.impMedT)}${btn('data-imp="high"', m.impHighT)}</div></div>
<div class="ec-range" data-ec="range" hidden><div class="ec-range-row"><input type="date" data-ec="from" aria-label="${esc(I.fromDate)}"><span aria-hidden="true">→</span><input type="date" data-ec="to" aria-label="${esc(I.toDate)}"><button type="button" class="ec-show tl-press" data-ec="show">${esc(m.showT)}</button></div><span class="ec-viewing" data-ec="viewing"></span></div>
<div class="ec-curs">${[['all', m.curAllT], ...CURS.map((c) => [c, c])].map(([c, l]) => `<button type="button" class="ec-cur tl-press" data-cur="${c}" aria-pressed="${c === 'USD'}">${esc(l)}</button>`).join('')}</div>
<div class="ec-list is-busy" data-ec="list" aria-busy="true" aria-live="polite"></div>
<p class="ec-foot">${esc(I.note)}<br>${esc(I.updatedAt)} ${esc(updatedAt)}</p>
</div>${jsonScript('ec-config', { lang, m: I, t: T, snapshot: snapUrl })}`;
}

export default async function (ctx) {
  const out = [];
  for (const lang of ctx.langs) {
    const d = supportedDeep(readJSON(ctx, `src/data/tools/pages/${lang}.econcal.json`), lang); // supported brokers only (src/config/brokers.mjs)
    const I = readJSON(ctx, `src/data/tools/messages.${lang}.json`).econcal;
    const snap = readJSON(ctx, `src/data/tools/econcal.${lang}.json`);
    const snapUrl = `${ROUTES.econcal[lang]}/econcal.json`;
    out.push({ url: snapUrl, html: JSON.stringify(snap) });
    out.push(toolPage(ctx, { lang, key: 'econcal', d, tool: econWidget(lang, I, snapUrl, snap.updatedAtLabel), toolAttr: 'economic-calendar', js: ['/assets/js/pages/tools-econcal.js'] }));
  }
  return out;
}
