// T4-tools: /{vi,en}/tools/candlestick-patterns
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readJSON, supportedDeep, toolPage, jsonScript, esc, featuresFor, jsx, toolLangs } from './_shared.mjs';

export default async function (ctx) {
  await import(pathToFileURL(join(ctx.root, 'assets/js/pages/tools-candlestick.js')).href);
  const { BCCS } = globalThis;
  const out = [];
  for (const lang of toolLangs(ctx, 'candlestick')) {
    const d = supportedDeep(readJSON(ctx, `src/data/tools/pages/${lang}.candlestick.json`), lang); // supported brokers only (src/config/brokers.mjs)
    const M = readJSON(ctx, `src/data/tools/messages.${lang}.json`).candlestick;
    const cards = readJSON(ctx, `src/data/tools/candlestick.${lang}.json`);
    const isEn = lang === 'en'; // vi and translated languages show the card's own name (data: name) with the English name beside it
    const groups = BCCS.counts(cards).map((g) => `<button type="button" class="cs-g tl-press" data-group="${g.group}" aria-pressed="${g.group === 'all'}">${esc(M[BCCS.GKEY[g.group]])} <small>${g.count}</small></button>`).join('');
    const grid = cards.map((p) => `<div id="nen-${p.slug}" class="cs-cell" data-slug="${p.slug}"><button type="button" class="cs-card" aria-label="${esc(M.flipCard.replace('{name}', isEn ? p.en : p.name))}" aria-expanded="false">${BCCS.front(p, isEn, M)}</button></div>`).join('');
    // v3 control panel: group filters + search in a side rail, the flashcard grid as the hero (same hooks)
    const tool = `<div class="cs" data-cs-root><div class="cs3">
<div class="cs-bar"><div role="group" aria-label="${esc(M.filterAria)}" class="cs-groups">${groups}</div>
<label class="cs-search" for="cs-q"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="cs-q" data-cs="q" type="search" placeholder="${esc(M.searchPlaceholder)}" aria-label="${esc(M.searchAria)}" autocomplete="off" spellcheck="false"></label></div>
<div class="cs3-main"><p class="cs-empty" data-cs="empty" hidden aria-live="polite">${esc(M.empty)}</p>
<div class="cs-grid">${grid}</div>
<p class="cs-note">${esc(M.note)}</p></div></div>
<div class="cs-dialog" data-cs="dialog" role="dialog" aria-modal="true" aria-label="${esc(M.detailAria)}" hidden><button type="button" class="cs-close" data-cs-close aria-label="${esc(M.close)}"><span aria-hidden="true">×</span></button><div data-cs="body"></div></div>
<button type="button" class="cs-scrim" data-cs="scrim" tabindex="-1" aria-hidden="true" hidden></button>
</div>${jsonScript('cs-config', { lang, m: M, cards, ...jsx(lang, 'js.cs') })}`;
    out.push(toolPage(ctx, { lang, key: 'candlestick', d, tool, toolAttr: 'candlestick-patterns', js: ['/assets/js/pages/tools-candlestick.js'], features: featuresFor('candlestick', lang, cards.length) }));
  }
  return out;
}
