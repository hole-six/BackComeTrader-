// T4-tools: /vi/tools/chi-so-so-hai-tham-lam + /en/tools/fear-greed-index (CoinMarketCap Fear & Greed, the index Binance
// shows). Build-time render from the snapshot src/data/tools/feargreed.json (same shape as /data/sentiment/fear-greed.json,
// refresh it with `node devtools/fear-greed-snapshot.mjs`); the browser then loads the live file.
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readJSON, supportedDeep, toolPage, jsonScript, tt, jsx, toolLangs } from './_shared.mjs';

export default async function (ctx) {
  await import(pathToFileURL(join(ctx.root, 'assets/js/pages/tools-feargreed.js')).href);
  const { BCFG } = globalThis;
  const snap = readJSON(ctx, 'src/data/tools/feargreed.json');
  const out = [];
  for (const lang of toolLangs(ctx, 'feargreed')) {
    const d = supportedDeep(readJSON(ctx, `src/data/tools/pages/${lang}.feargreed.json`), lang); // supported brokers only (src/config/brokers.mjs)
    const M = readJSON(ctx, `src/data/tools/messages.${lang}.json`).feargreed;
    BCFG.setMonths(lang === 'vi' || lang === 'en' ? null : tt(lang, 'js.fg.mon')); // month names of a translated language (vi / en are inline in the script)
    const tool = `<div class="fg" data-fg-root>${BCFG.render(snap, lang, M, { nowMs: snap.u })}</div>${jsonScript('fg-config', { lang, m: M, snap, ...jsx(lang, 'js.fg') })}`;
    out.push(toolPage(ctx, { lang, key: 'feargreed', d, tool, toolAttr: 'fear-greed', js: ['/assets/js/pages/tools-feargreed.js'] }));
  }
  return out;
}
