// Snapshot blog listing structure from backcom.io (research only). Output: docs/research/T5b-blog/listing/<lang>.json
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'); const OUT = path.join(ROOT, 'docs/research/T5b-blog/listing'); fs.mkdirSync(OUT, { recursive: true });
const CACHE = path.join(OUT, 'cache'); fs.mkdirSync(CACHE, { recursive: true });
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36';
const routes = require(path.join(ROOT, 'docs/routes.json'));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function get(p) {
  const f = path.join(CACHE, p.replace(/^\//, '').replace(/[\/?=&]/g, '_') + '.html');
  if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
  for (let i = 0; i < 4; i++) { try { const r = await fetch('https://backcom.io' + p, { headers: { 'user-agent': UA } }); if (r.status === 404) return ''; if (!r.ok) throw new Error(r.status); const t = await r.text(); fs.writeFileSync(f, t); await sleep(250); return t; } catch (e) { await sleep(1000 * 2 ** i); } }
  throw new Error('fail ' + p);
}
function mainOf(h) { const i = h.indexOf('<main'), j = h.indexOf('</main>'); return i < 0 ? '' : h.slice(i, j); }
function parseListing(h, lang) {
  const m = mainOf(h);
  const feat = (m.match(/<a href="\/(?:vi|en)\/([^"\/?#]+)" class="bcb-card bcb-card--feat/) || [])[1] || null;
  const rows = [...m.matchAll(/<a href="\/(?:vi|en)\/([^"\/?#]+)" class="bcb-row /g)].map(x => x[1]);
  const grid = [...m.matchAll(/<a href="\/(?:vi|en)\/([^"\/?#]+)" class="bcb-card bc-spot/g)].map(x => x[1]);
  const pages = (m.match(/(?:Trang|Page) (\d+) (?:\/|of) (\d+)/) || []).slice(1).map(Number);
  return { feat, rows, grid, pages };
}
(async () => {
  for (const lang of ['vi', 'en']) {
    const lists = routes.filter(r => r.lang === lang && r.ticket === 'T5-blog' && /\/(blog|author)(\/|$)/.test(r.path)).map(r => r.path);
    const out = { lang, lists: {} };
    for (const base of lists) {
      const first = parseListing(await get(base), lang); const total = first.pages[1] || 1;
      const pgs = [first];
      for (let n = 2; n <= total; n++) {
        const url = base === `/${lang}/blog` ? `${base}?pg=${n}` : `${base}/page/${n}`;
        pgs.push(parseListing(await get(url), lang));
      }
      out.lists[base] = pgs;
      console.log(lang, base, total, pgs.map(p => (p.feat ? 1 : 0) + p.rows.length + p.grid.length).join(','));
    }
    fs.writeFileSync(path.join(OUT, `${lang}.json`), JSON.stringify(out, null, 1));
  }
})();
