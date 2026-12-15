// T4-tools: /{vi,en}/tools/position-size-calculator
import { readJSON, supportedDeep, toolPage, jsonScript, esc, toolLangs } from './_shared.mjs';

const SYMS = ['EURUSD', 'GBPUSD', 'AUDUSD', 'NZDUSD', 'USDJPY', 'USDCHF', 'USDCAD', 'XAUUSD'];

export function lotWidget(M) {
  const field = (inner, cls = '') => `<span class="lot-in ${cls}">${inner}</span>`;
  return `<div class="lot" data-lot-root><div class="lot-grid">
<div class="lot-form">
 <div class="lot-f"><label class="lot-lbl" for="lot-bal">${esc(M.balance)}</label>${field(`<em class="lot-unit">$</em><input id="lot-bal" data-k="balance" type="text" inputmode="decimal" value="10,000">`)}</div>
 <div class="lot-f"><span class="lot-lbl" id="lot-risk-lbl">${esc(M.riskPerTrade)}</span><div class="lot-risk-row"><div role="group" aria-labelledby="lot-risk-lbl" class="lot-risk-btns">${[0.5, 1, 2, 3].map((v) => `<button type="button" class="lot-chip tl-press" data-risk="${v}" aria-pressed="${v === 1}">${v}%</button>`).join('')}</div>${field(`<input data-k="risk" type="text" inputmode="decimal" aria-label="${esc(M.riskPerTradeAria)}" value="1"><em class="lot-unit">%</em>`, 'lot-in--risk')}</div></div>
 <div class="lot-f"><label class="lot-lbl" for="lot-sym">${esc(M.instrument)}</label>${field(`<select id="lot-sym" data-k="sym" class="lot-select">${SYMS.map((s) => `<option value="${s}"${s === 'XAUUSD' ? ' selected' : ''}>${s}</option>`).join('')}</select><em class="lot-unit lot-caret" aria-hidden="true">▾</em>`)}</div>
 <div class="lot-f"><span class="lot-lbl" id="lot-sl-lbl">${esc(M.stopLoss)}</span><div role="group" aria-labelledby="lot-sl-lbl" class="lot-seg"><button type="button" class="tl-press" data-mode="pip" aria-pressed="true">${esc(M.byPips)}</button><button type="button" class="tl-press" data-mode="price" aria-pressed="false">${esc(M.byPrice)}</button></div>
  <div class="lot-pane" data-pane="pip">${field(`<input data-k="pips" type="text" inputmode="decimal" aria-label="${esc(M.stopPipsAria)}" value="50"><em class="lot-unit" data-k="pipunit">pip (0.1)</em>`, 'lot-grow')}</div>
  <div class="lot-pane lot-pane--price" data-pane="price" hidden>${field(`<em class="lot-unit lot-unit--sm">${esc(M.entry)}</em><input data-k="entry" type="text" inputmode="decimal" aria-label="${esc(M.entryAria)}" placeholder="2650.00" value="">`, 'lot-grow')}${field(`<em class="lot-unit lot-unit--sm">${esc(M.stop)}</em><input data-k="stop" type="text" inputmode="decimal" aria-label="${esc(M.stopAria)}" placeholder="2645.00" value="">`, 'lot-grow')}</div></div>
 <div class="lot-f" data-pane="rate" hidden><label class="lot-lbl" for="lot-rate">${esc(M.currentPrice)}<b data-k="ratesym">(XAUUSD)</b></label>${field('<input id="lot-rate" data-k="rate" type="text" inputmode="decimal" placeholder="" value="">')}</div>
</div>
<div class="lot-out"><span class="lot-out-t">${esc(M.positionSize)}</span><div aria-live="polite" aria-atomic="true"><strong class="lot-big" data-out="lots">0.20</strong><span class="lot-units" data-out="units">lot  ·  20.00 oz</span></div>
 <div class="lot-warnbox" role="status" aria-live="polite" data-out="warn"></div>
 <dl class="lot-dl">${[['riskAmount', '$100.00'], ['pipValue', '$2.00'], ['stopDistance', '50 pip'], ['lossIfStopped', '$100.00']].map(([k, v]) => `<div><dt>${esc(M[k])}</dt><dd data-out="${k}">${v}</dd></div>`).join('')}</dl>
 <p class="lot-note">${esc(M.note)}</p></div>
</div></div>${jsonScript('lot-config', { m: M })}`;
}

export default async function (ctx) {
  const out = [];
  for (const lang of toolLangs(ctx, 'lotsize')) {
    const d = supportedDeep(readJSON(ctx, `src/data/tools/pages/${lang}.lotsize.json`), lang); // supported brokers only (src/config/brokers.mjs)
    const M = readJSON(ctx, `src/data/tools/messages.${lang}.json`).lotsize;
    out.push(toolPage(ctx, { lang, key: 'lotsize', d, tool: lotWidget(M), toolAttr: 'position-size-calculator', js: ['/assets/js/pages/tools-lotsize.js'] }));
  }
  return out;
}
