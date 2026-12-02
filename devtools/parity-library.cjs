// parity-library — automated parity checks for /{lang}/library against the reading-hub obligations in
// docs/research/rea/turtle-apps/LEDGER.md (R-HUB-1..9, R-THEME-1..2, R-RESP-1..2, R-PTR-1) + test-vectors.json (R-*),
// plus the BackCom reader extensions (TOC, progress, settings, bookmarks, highlights, notes, search in book, resume,
// keyboard, focus, Vietnamese summaries, Mackay illustrations + zoom), plus the library delta (DELTA.md L1/L2): diacritic-
// insensitive search fallback, article readers canonical to the blog article, indexable books/chapters, RSS feeds.
// Usage (from devtools/, after `MSYS_NO_PATHCONV=1 node build.mjs --only=pages/library` and `node scripts/serve.mjs 4327`):
//   node parity-library.cjs [port]        exit code 1 when any check fails
// DECISIONS "NO backcom.io anywhere" (owner 2026-12-02): the site origin in canonical / hreflang / feed expectations is https://backcomtrader.vn
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const PORT = process.argv[2] || 4327;
const B = `http://127.0.0.1:${PORT}`;
const ROOT = path.resolve(__dirname, '..');
const VECTORS = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/research/rea/turtle-apps/test-vectors.json'), 'utf8'));
const results = [];
function check(id, name, ok, detail) {
  results.push({ id, name, ok: !!ok, detail: detail == null ? '' : String(detail).slice(0, 300) });
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${id}] ${name}${!ok && detail != null ? ' :: ' + String(detail).slice(0, 300) : ''}`);
}
const vecList = (VECTORS.vectors || VECTORS).filter ? (VECTORS.vectors || VECTORS) : Object.values(VECTORS).find(Array.isArray);
const vectors = vecList.filter((v) => /^R-/.test(v.ledger || ''));
const PREDISMISS = () => { try { localStorage.bc_disc_v1 = String(Date.now()); localStorage.bc_consent_v1 = JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false }); localStorage.bc_riskbar_v1 = '1'; } catch (e) {} };
const get = async (u) => { const r = await fetch(B + u); return { status: r.status, text: await r.text() }; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const shared = await import(pathToFileURL(path.join(ROOT, 'src/pages/library/shared.mjs')).href);
  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/library/catalog.json'), 'utf8'));
  const bookFiles = fs.readdirSync(path.join(ROOT, 'src/data/library/books')).filter((f) => f.endsWith('.json'));
  const books = bookFiles.map((f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/library/books', f), 'utf8')));
  const browser = await chromium.launch();
  const newCtx = async (opts = {}) => { const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts }); await c.addInitScript(PREDISMISS); return c; };

  // ======================= HUB STRUCTURE (desktop) =======================
  let ctx = await newCtx();
  let page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(B + '/vi/library', { waitUntil: 'networkidle' });
  const hub = await page.evaluate(() => {
    const q = (s) => document.querySelector(s), qa = (s) => [...document.querySelectorAll(s)];
    const side = q('.lib-side');
    return {
      framed: window.top !== window, iframes: qa('main iframe').length,
      brand: q('.lib-brand') && q('.lib-brand').getAttribute('href'),
      langsw: q('.lib-langsw') && { href: q('.lib-langsw').getAttribute('href'), hreflang: q('.lib-langsw').getAttribute('hreflang'), text: q('.lib-langsw').textContent.trim() },
      nav: qa('.lib-nav a').map((a) => ({ t: a.textContent.trim(), href: a.getAttribute('href'), cur: a.getAttribute('aria-current') })),
      h1: qa('h1').map((h) => h.textContent.trim()),
      featured: q('.lib-feat') && { h2: q('.lib-feat h2 a').textContent.trim(), href: q('.lib-feat h2 a').getAttribute('href'), thumb: !!q('.lib-feat__thumb img, .lib-feat__thumb .lib-cover'), date: q('.lib-feat .lib-date time').textContent.trim(), ex: q('.lib-feat .lib-excerpt').textContent },
      cards: qa('.lib-cards > .lib-c').map((c) => ({ thumb: !!c.querySelector('.lib-c__thumb img, .lib-c__thumb .lib-cover, .lib-c__thumb .lib-thumb-gen'), date: c.querySelector('.lib-date time').textContent.trim(), title: c.querySelector('h3 a').textContent.trim(), href: c.querySelector('h3 a').getAttribute('href'), ex: c.querySelector('.lib-excerpt').textContent })),
      pager: qa('.lib-pager > *').map((x) => ({ t: x.textContent.trim(), tag: x.tagName, cur: x.getAttribute('aria-current'), href: x.getAttribute('href') })),
      widgets: side ? [...side.children].map((w) => (w.querySelector('.lib-w__h') ? w.querySelector('.lib-w__h').textContent.trim() : w.querySelector('input') ? 'search:' + w.querySelector('input').placeholder : '?')) : [],
      pops: qa('.lib-side .lib-w:nth-child(2) .lib-pop').map((p) => ({ thumb: !!p.querySelector('.lib-pop__thumb'), t: p.querySelector('.lib-pop__t').textContent.trim(), href: p.querySelector('.lib-pop__t').getAttribute('href') })),
      labels: qa('.lib-labels a').map((a) => ({ t: a.firstChild.textContent.trim(), n: +a.querySelector('span').textContent, href: a.getAttribute('href') })),
      arch: qa('.lib-arch details').map((d) => ({ open: d.open, y: d.querySelector('summary a').textContent.trim(), href: d.querySelector('summary a').getAttribute('href'), n: +d.querySelector('summary span').textContent, months: [...d.querySelectorAll('.lib-arch__m a')].map((a) => ({ t: a.firstChild.textContent.trim(), n: +a.querySelector('span').textContent, href: a.getAttribute('href') })) })),
      idx: JSON.parse(q('#lib-idx').textContent),
      title: document.title,
    };
  });
  const N = hub.idx.length, TOTAL = Math.ceil((N - 1) / 12);
  check('R-HUB-1', 'hub is a normal page (not framed, no iframe shell)', !hub.framed && hub.iframes === 0);
  {
    const sample = [hub.featured.href, ...hub.cards.map((c) => c.href)].map((h) => h.split('?')[0]);
    const st = await Promise.all(sample.map((u) => fetch(B + u).then((r) => r.status)));
    check('R-HUB-1', 'every hub item resolves under /{lang}/library/<path> (200)', sample.every((u) => /^\/vi\/library\//.test(u)) && st.every((s) => s === 200), JSON.stringify(st));
  }
  check('R-HUB-2', 'header: brand link + language switch (hreflang en -> /en/library)', hub.brand && hub.brand.startsWith('/vi/library') && hub.langsw && hub.langsw.hreflang === 'en' && hub.langsw.href.startsWith('/en/library') && hub.langsw.text === 'EN', JSON.stringify(hub.langsw));
  check('R-HUB-2', 'nav: Trang chủ · Blog · Sách · Liên hệ, current page aria-current', hub.nav.map((n) => n.t).join('|') === 'Trang chủ|Blog|Sách|Liên hệ' && hub.nav[0].cur === 'page' && hub.nav.filter((n) => n.cur).length === 1, JSON.stringify(hub.nav));
  check('R-HUB-2', 'featured (pinned) item: thumbnail + h2 + excerpt + date', hub.featured && hub.featured.thumb && hub.featured.href.includes(catalog.featured) && /^\d{1,2} Th\d{1,2} \d{4}$/.test(hub.featured.date), JSON.stringify(hub.featured));
  check('R-HUB-2', '12 cards per page with thumbnail, date (“28 Th10 2026”), title link, excerpt', hub.cards.length === 12 && hub.cards.every((c) => c.thumb && /^\d{1,2} Th\d{1,2} \d{4}$/.test(c.date) && c.title && c.href), JSON.stringify(hub.cards.slice(0, 2)));
  check('R-HUB-2', 'excerpts are 180 characters max, “…” when cut', [hub.featured, ...hub.cards].every((c) => c.ex.length <= 181 && (c.ex.length <= 180 || c.ex.endsWith('…'))));
  check('R-HUB-2', 'pinned item excluded from the stream', !hub.cards.some((c) => c.href === hub.featured.href));
  check('R-HUB-2', 'sidebar widgets in order: search, Bài nổi bật, Chủ đề, Lưu trữ', hub.widgets.join('|') === 'search:Tìm bài viết…|Bài nổi bật|Chủ đề|Lưu trữ', hub.widgets.join('|'));
  check('R-HUB-2', '“Bài nổi bật”: 8 entries with thumbnail + title, pinned item last', hub.pops.length === 8 && hub.pops.every((p) => p.thumb && p.t) && hub.pops[7].href === hub.featured.href, JSON.stringify(hub.pops.map((p) => p.t)));
  check('R-HUB-2', '“Chủ đề”: topics with counts, sorted by count, counts sum to all items', hub.labels.length > 0 && hub.labels.every((l, i) => i === 0 || hub.labels[i - 1].n >= l.n) && hub.labels.reduce((s, l) => s + l.n, 0) === N, `${hub.labels.reduce((s, l) => s + l.n, 0)} vs ${N}`);
  check('R-HUB-2', '“Lưu trữ”: years -> months tree, first year open, month counts sum to year', hub.arch.length > 0 && hub.arch[0].open && hub.arch.slice(1).every((y) => !y.open) && hub.arch.every((y) => y.months.reduce((s, m) => s + m.n, 0) === y.n && y.months.every((m) => /^Th\d{1,2}$/.test(m.t))) && hub.arch.reduce((s, y) => s + y.n, 0) === N);
  check('R-HUB-4', 'title/url index of every item embedded in the page', N >= 6 && hub.idx.every((x) => Array.isArray(x) && x.length === 2 && x[1].startsWith('/vi/library/')), N);

  // ---- R-HUB-3 pagination ----
  {
    const vec = vectors.find((v) => v.feature === 'blog.pagination');
    const items = shared.pagerItems(vec.inputs.page, vec.inputs.totalPages);
    const links = items.filter((x) => x.type === 'page' || x.type === 'next').map((x) => (x.type === 'next' ? 'Sau ›' : String(x.n)));
    check('R-HUB-3', `vector: page ${vec.inputs.page}/${vec.inputs.totalPages} -> links ${vec.expected.links.join(',')}, no prev`, JSON.stringify(links) === JSON.stringify(vec.expected.links) && !items.some((x) => x.type === 'prev'), JSON.stringify(links));
    const p2 = shared.pagerItems(2, 10).map((x) => x.type === 'cur' ? '2(cur)' : x.type === 'next' ? 'Sau ›' : x.type === 'dots' ? '…' : String(x.n));
    check('R-HUB-3', 'page 2/10 -> 2(cur), 3, …, 10, Sau › (observed)', p2.join(',') === '2(cur),3,…,10,Sau ›', p2.join(','));
  }
  check('R-HUB-3', `page 1 pager: 1(cur) 2 … ${TOTAL} Sau ›`, hub.pager.map((p) => p.t).join(',') === `1,2,…,${TOTAL},Sau ›` && hub.pager[0].cur === 'page' && hub.pager[0].tag === 'SPAN' && /\/vi\/library\/page\/2\?hubtheme=dark$/.test(hub.pager[1].href), JSON.stringify(hub.pager));
  await page.goto(B + '/vi/library/page/2', { waitUntil: 'domcontentloaded' });
  const p2 = await page.evaluate(() => ({ title: document.title, cards: document.querySelectorAll('.lib-cards > .lib-c').length, feat: !!document.querySelector('.lib-feat'), pager: [...document.querySelectorAll('.lib-pager > *')].map((x) => x.textContent.trim()), navCur: [...document.querySelectorAll('.lib-nav a[aria-current]')].length }));
  check('R-HUB-3', '/page/2: title suffix “ — trang 2”, 12 cards, pager 2(cur),3,…,last,Sau ›', /— trang 2/.test(p2.title) && p2.cards === 12 && !p2.feat && p2.pager.join(',') === `2,3,…,${TOTAL},Sau ›` && p2.navCur === 0, JSON.stringify(p2));
  await page.goto(B + `/vi/library/page/${TOTAL}`, { waitUntil: 'domcontentloaded' });
  const pl = await page.evaluate(() => ({ cards: document.querySelectorAll('.lib-cards > .lib-c').length, pager: [...document.querySelectorAll('.lib-pager > *')].map((x) => x.textContent.trim()) }));
  check('R-HUB-3', 'last page: remaining cards, pager shows only the current page', pl.cards === (N - 1) - (TOTAL - 1) * 12 && pl.pager.join(',') === String(TOTAL), JSON.stringify(pl));
  check('R-HUB-3', 'no page beyond the last (404)', (await get(`/vi/library/page/${TOTAL + 1}`)).status === 404);

  // ---- R-HUB-4 title search ----
  await page.goto(B + '/vi/library', { waitUntil: 'networkidle' });
  for (const v of vectors.filter((x) => x.feature === 'blog.titleSearch')) {
    const out = await page.evaluate(({ q, titles }) => window.bcLibTitleSearch(q, titles.map((t) => [t, '/x'])), { q: v.inputs.query, titles: v.inputs.titles });
    const got = out ? out.map((x) => x[0]) : [];
    check('R-HUB-4', `vector: “${v.inputs.query}” -> ${JSON.stringify(v.expected.results)}`, JSON.stringify(got) === JSON.stringify(v.expected.results), JSON.stringify(got));
  }
  {
    const many = Array.from({ length: 20 }, (_, i) => ['Bài a ' + i, '/x']);
    const out = await page.evaluate((m) => window.bcLibTitleSearch('A', m), many);
    check('R-HUB-4', 'results capped at 8', out.length === 8);
    const t0 = hub.idx.find((x) => /[À-ỹ]/.test(x[0]) && x[0].length > 12) || hub.idx[1];
    const word = t0[0].split(/\s+/).find((w) => /[À-ỹ]/.test(w)) || t0[0].slice(0, 6);
    await page.fill('#lib-q', '  ' + word.toUpperCase() + ' ');
    const live = await page.evaluate(() => [...document.querySelectorAll('#lib-sres a')].map((a) => [a.textContent, a.getAttribute('href')]));
    const expect = hub.idx.filter((x) => x[0].toLowerCase().includes(word.toLowerCase())).slice(0, 8).map((x) => x[0]);
    check('R-HUB-4', `live: upper-case “${word.toUpperCase()}” (padded) matches case-insensitively`, live.length > 0 && JSON.stringify(live.map((x) => x[0])) === JSON.stringify(expect) && live.every((x) => /hubtheme=dark/.test(x[1])), JSON.stringify(live.slice(0, 3)));
    // BackComTrader delta: exact (reference) matching first; only when it finds nothing, a diacritic-insensitive fallback runs
    // (Vietnamese users type without accents). bcLibTitleSearch itself stays exact (vectors above).
    const foldKey = (x) => String(x).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
    // An accented title word whose unaccented form appears in no title as typed, so only the fallback can find it.
    const words = [...new Set(hub.idx.flatMap((x) => x[0].split(/\s+/)).filter((w) => /[À-ỹ]/.test(w) && w.length >= 4))];
    const fword = words.find((w) => { const f = foldKey(w).replace(/[^a-z0-9 ]/g, ''); return f.length >= 4 && !hub.idx.some((x) => x[0].toLowerCase().includes(f)); }) || word;
    const folded = foldKey(fword).replace(/[^a-z0-9 ]/g, '');
    const exactHits = hub.idx.filter((x) => x[0].toLowerCase().includes(folded)).slice(0, 8).map((x) => x[0]);
    const foldHits = hub.idx.filter((x) => foldKey(x[0]).includes(folded)).slice(0, 8).map((x) => x[0]);
    await page.fill('#lib-q', folded);
    const fl = await page.evaluate(() => ({ hits: [...document.querySelectorAll('#lib-sres a')].map((a) => a.textContent), note: (document.querySelector('#lib-sres .lib-sres__fold') || {}).textContent || '', folded: document.querySelector('#lib-sres').getAttribute('data-folded') }));
    const wantFl = exactHits.length ? exactHits : foldHits;
    check('DELTA-SEARCH', `live: unaccented “${folded}” falls back to diacritic-insensitive matches (with a note)`, wantFl.length > 0 && JSON.stringify(fl.hits) === JSON.stringify(wantFl) && (exactHits.length ? fl.folded === '0' : fl.folded === '1' && /bỏ dấu/.test(fl.note)), JSON.stringify({ fl, wantFl }));
    for (const v of vectors.filter((x) => x.feature === 'blog.titleSearch')) {
      const r = await page.evaluate(({ q, titles }) => window.bcLibTitleSearchLoose(q, titles.map((t) => [t, '/x'])), { q: v.inputs.query, titles: v.inputs.titles });
      const want = !v.inputs.query.trim() ? null : v.expected.results.length ? { hits: v.expected.results, folded: false } : { hits: v.inputs.titles.filter((t) => foldKey(t).includes(foldKey(v.inputs.query))), folded: true };
      const got = r && { hits: r.hits.map((x) => x[0]), folded: r.folded };
      check('DELTA-SEARCH', `loose: “${v.inputs.query}” -> exact first, folded only when exact is empty`, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got));
    }
    await page.fill('#lib-q', 'zzqxv');
    check('R-HUB-4', 'live: no match -> “Không thấy bài nào.”', (await page.textContent('#lib-sres')).trim() === 'Không thấy bài nào.');
    await page.fill('#lib-q', '   ');
    check('R-HUB-4', 'live: blank query clears the results', (await page.innerHTML('#lib-sres')) === '');
    await page.fill('#lib-q', 'a');
    check('R-HUB-4', 'live: common letter -> 8 results', (await page.$$('#lib-sres a')).length === 8);
    const net = [];
    page.on('request', (r) => net.push(r.url()));
    await page.fill('#lib-q', 'trad');
    await sleep(200);
    check('R-HUB-4', 'search makes no network request', net.length === 0, net.join(' '));
  }

  // ---- R-HUB-5 tag + archive pages ----
  {
    const lab = hub.labels[0];
    await page.goto(B + lab.href, { waitUntil: 'domcontentloaded' });
    const tg = await page.evaluate(() => ({ h1: document.querySelector('h1').textContent.trim(), title: document.title, cards: document.querySelectorAll('.lib-cards > .lib-c').length, pager: document.querySelectorAll('.lib-pager').length }));
    check('R-HUB-5', `tag page: h1 “Chủ đề: ${lab.t}”, title “${lab.t} · …”, all ${lab.n} items unpaginated`, tg.h1 === `Chủ đề: ${lab.t}` && tg.title.startsWith(`${lab.t} · `) && tg.cards === lab.n && tg.pager === 0, JSON.stringify(tg));
    const bookTag = hub.labels.find((l) => /hoi-ky-trader/.test(l.href));
    check('R-HUB-5', 'book topics have tag pages too', bookTag && (await get(bookTag.href.split('?')[0])).status === 200);
    const y = hub.arch[0];
    await page.goto(B + y.href, { waitUntil: 'domcontentloaded' });
    const ar = await page.evaluate(() => ({ h1: document.querySelector('h1').textContent.trim(), title: document.title, cards: document.querySelectorAll('.lib-cards > .lib-c').length, pager: document.querySelectorAll('.lib-pager').length }));
    check('R-HUB-5', `archive page: h1 “Lưu trữ: ${y.y}”, all ${y.n} items of the year unpaginated`, ar.h1 === `Lưu trữ: ${y.y}` && ar.title.startsWith(`Lưu trữ ${y.y} · `) && ar.cards === y.n && ar.pager === 0, JSON.stringify(ar));
    const m = y.months[0];
    await page.goto(B + m.href, { waitUntil: 'domcontentloaded' });
    const am = await page.evaluate(() => ({ h1: document.querySelector('h1').textContent.trim(), cards: document.querySelectorAll('.lib-cards > .lib-c').length }));
    check('R-HUB-5', `month archive: h1 “Lưu trữ: ${m.t} ${y.y}”, ${m.n} items`, am.h1 === `Lưu trữ: ${m.t} ${y.y}` && am.cards === m.n, JSON.stringify(am));
  }

  // ---- R-HUB-6 detail pages ----
  {
    await page.goto(B + '/vi/library/reminiscences-of-a-stock-operator', { waitUntil: 'networkidle' });
    const bd = await page.evaluate(() => {
      const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent));
      const g = ld.flatMap((x) => x['@graph'] || [x]);
      return { h1: document.querySelector('h1').textContent.trim(), date: !!document.querySelector('.lib-bk__by time'), types: g.map((n) => n['@type']), rel: document.querySelectorAll('.lib-related .lib-c').length, all: document.querySelector('.lib-allposts a') && document.querySelector('.lib-allposts a').getAttribute('href'), side: document.querySelectorAll('.lib-side .lib-w').length, hdr: !!document.querySelector('.lib-hdr') };
    });
    check('R-HUB-6', 'book detail: title, date line, JSON-LD Book, 3 related cards, “Tất cả bài viết”, same header + sidebar', bd.h1 === 'Reminiscences of a Stock Operator' && bd.date && bd.types.includes('Book') && bd.rel === 3 && /^\/vi\/library(\?|$)/.test(bd.all) && bd.side === 4 && bd.hdr, JSON.stringify(bd));
    const art = hub.cards.find((c) => /\/articles\//.test(c.href));
    await page.goto(B + art.href, { waitUntil: 'networkidle' });
    const ad = await page.evaluate(() => {
      const g = [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap((s) => { const x = JSON.parse(s.textContent); return x['@graph'] || [x]; });
      const a = g.find((n) => /Article|BlogPosting/.test(n['@type']));
      return { h1: document.querySelector('h1').textContent.trim(), time: document.querySelector('.rd-kicker time') && document.querySelector('.rd-kicker time').textContent, a: a && { headline: a.headline, datePublished: a.datePublished, image: !!a.image, desc: !!a.description }, rel: document.querySelectorAll('.rd-related .lib-c').length, all: document.querySelector('.rd-related .lib-allposts a') && document.querySelector('.rd-related .lib-allposts a').getAttribute('href'), robots: document.querySelector('meta[name=robots]').content };
    });
    check('R-HUB-6', 'article page: title, date “D ThM YYYY”, JSON-LD Article (headline, description, datePublished, image), 3 related, “Tất cả bài viết”', ad.h1 === art.title && /^\d{1,2} Th\d{1,2} \d{4}$/.test(ad.time) && ad.a && ad.a.headline && ad.a.datePublished && ad.a.image && ad.a.desc && ad.rel === 3 && /^\/vi\/library(\?|$)/.test(ad.all), JSON.stringify(ad));
  }

  // ---- R-HUB-7 / R-HUB-8 ----
  {
    await page.goto(B + '/vi/library/books', { waitUntil: 'networkidle' });
    const bk = await page.evaluate(() => ({ books: document.querySelectorAll('.lib-books .lib-book').length, cur: document.querySelector('.lib-nav a[aria-current]') && document.querySelector('.lib-nav a[aria-current]').textContent.trim(), external: [...document.querySelectorAll('.lib-nav a')].filter((a) => a.host !== location.host).length }));
    check('R-HUB-7', '“Sách” nav item opens BackCom\'s own catalogue page (no external store link)', bk.books === books.length && bk.cur === 'Sách' && bk.external === 0, JSON.stringify(bk));
    await page.goto(B + '/vi/library/contact', { waitUntil: 'networkidle' });
    const ct = await page.evaluate(() => ({ forms: document.querySelectorAll('main form').length, inputs: document.querySelectorAll('main .lib-main input, main .lib-main textarea').length, links: [...document.querySelectorAll('.lib-contact a')].map((a) => a.href), cur: document.querySelector('.lib-nav a[aria-current]').textContent.trim() }));
    check('R-HUB-8', 'contact page: static text + Telegram/Zalo/WhatsApp/Email links, no form', ct.forms === 0 && ct.inputs === 0 && ct.links.some((l) => l.includes('t.me/')) && ct.links.some((l) => l.startsWith('mailto:')) && ct.cur === 'Liên hệ', JSON.stringify(ct));
  }

  // ---- R-HUB-9 bilingual mirror ----
  {
    await page.goto(B + '/en/library', { waitUntil: 'networkidle' });
    const en = await page.evaluate(() => ({
      nav: [...document.querySelectorAll('.lib-nav a')].map((a) => a.textContent.trim()), widgets: [...document.querySelectorAll('.lib-w__h')].map((h) => h.textContent.trim()),
      next: [...document.querySelectorAll('.lib-pager a')].pop().textContent.trim(), nextHref: [...document.querySelectorAll('.lib-pager a')].pop().getAttribute('href'),
      langsw: document.querySelector('.lib-langsw').getAttribute('href'), date: document.querySelector('.lib-c .lib-date time').textContent.trim(), ph: document.querySelector('#lib-q').placeholder,
      alt: [...document.querySelectorAll('link[rel=alternate][hreflang]')].map((l) => l.hreflang + '=' + new URL(l.href).pathname),
    }));
    check('R-HUB-9', 'EN mirror: Home/Blog/Books/Contact, Featured/Topics/Archive, “Next ›” -> /en/library/page/2', en.nav.join('|') === 'Home|Blog|Books|Contact' && en.widgets.join('|') === 'Featured|Topics|Archive' && en.next === 'Next ›' && /^\/en\/library\/page\/2/.test(en.nextHref) && /^\d{1,2} [A-Z][a-z]{2} \d{4}$/.test(en.date) && en.ph === 'Search posts…', JSON.stringify(en));
    check('R-HUB-9', 'language switch toggles /en/library <-> /vi/library; hreflang alternates reciprocal', en.langsw.startsWith('/vi/library') && hub.langsw.href.startsWith('/en/library') && en.alt.includes('vi=/vi/library') && en.alt.includes('en=/en/library'), JSON.stringify(en.alt));
    await page.click('.lib-langsw');
    await page.waitForLoadState('domcontentloaded');
    check('R-HUB-9', 'clicking the switch lands on the VI hub', new URL(page.url()).pathname === '/vi/library');
  }
  check('JS', 'no page errors on hub pages', errors.length === 0, errors.join(' | '));
  await ctx.close();

  // ======================= THEME =======================
  ctx = await newCtx();
  page = await ctx.newPage();
  const themeState = () => page.evaluate(() => ({ theme: document.documentElement.getAttribute('data-theme'), stored: localStorage.getItem('bc-theme') }));
  for (const v of vectors.filter((x) => x.feature === 'theme.param')) {
    await page.goto(B + '/vi/library/contact', { waitUntil: 'domcontentloaded' });
    await page.evaluate((s) => { if (s == null) localStorage.removeItem('bc-theme'); else localStorage.setItem('bc-theme', s); }, v.inputs.stored);
    await page.goto(B + '/vi/library/contact' + v.inputs.query, { waitUntil: 'domcontentloaded' });
    const st = await themeState();
    check('R-THEME-1', `vector: query “${v.inputs.query}”, stored ${v.inputs.stored} -> ${v.expected.theme}, stored after ${v.expected.storedAfter}`, st.theme === v.expected.theme && st.stored === v.expected.storedAfter, JSON.stringify(st));
  }
  {
    await page.evaluate(() => localStorage.setItem('bc-theme', 'dark'));
    await page.goto(B + '/vi/library?hubtheme=light', { waitUntil: 'domcontentloaded' });
    await page.goto(B + '/vi/library/page/2', { waitUntil: 'domcontentloaded' });
    check('R-THEME-1', 'next visit without the parameter keeps the URL-chosen theme (light)', (await themeState()).theme === 'light');
    // applied before first paint: the attribute is already set while the document is still loading
    await ctx.addInitScript(() => { document.addEventListener('readystatechange', () => { if (!window.__firstTheme) window.__firstTheme = document.documentElement.getAttribute('data-theme'); }, { once: true }); });
    await page.goto(B + '/vi/library?hubtheme=dark', { waitUntil: 'domcontentloaded' });
    check('R-THEME-1', '?hubtheme applied before first paint (set during parsing, no flash)', (await page.evaluate(() => window.__firstTheme)) === 'dark');
    await page.evaluate(() => window.postMessage({ type: 'hubtheme', v: 'light' }, '*'));
    await sleep(100);
    const m = await themeState();
    const carried = await page.evaluate(() => document.querySelector('.lib-pager a').getAttribute('href'));
    check('R-THEME-1', 'live message {type:"hubtheme", v} switches, saves and re-carries links', m.theme === 'light' && m.stored === 'light' && /hubtheme=light/.test(carried), JSON.stringify({ ...m, carried }));
    await page.evaluate(() => { localStorage.setItem('bc-theme', 'dark'); window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); });
    check('R-THEME-1', 'pageshow (bfcache) re-applies the stored theme', (await themeState()).theme === 'dark');
    await page.goto(B + '/vi/library?hubtheme=dark', { waitUntil: 'networkidle' });
    const links = await page.evaluate(() => {
      const all = [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href'));
      const lib = all.filter((h) => /^\/(vi|en)\/library(\/|$|\?)/.test(h));
      return { lib: lib.length, carried: lib.filter((h) => /[?&]hubtheme=dark(&|#|$)/.test(h)).length, hash: all.filter((h) => h.startsWith('#')).filter((h) => h.includes('hubtheme')).length, ext: all.filter((h) => /^https?:/.test(h) && h.includes('hubtheme')).length, other: all.filter((h) => /^\/(vi|en)\//.test(h) && !/^\/(vi|en)\/library/.test(h) && h.includes('hubtheme')).length };
    });
    check('R-THEME-2', 'every same-origin library link carries hubtheme=<theme>; hash-only and external links untouched', links.lib > 50 && links.carried === links.lib && links.hash === 0 && links.ext === 0, JSON.stringify(links));
    const vec = vectors.find((x) => x.feature === 'theme.linkCarry');
    const got = await page.evaluate((h) => window.__bcHub.withTheme(h), '/vi/library' + vec.inputs.href);
    check('R-THEME-2', `vector: theme ${vec.inputs.theme}, “${vec.inputs.href}” -> “${vec.expected.href}”`, got === '/vi/library' + vec.expected.href, got);
    await page.evaluate(() => { const a = document.createElement('a'); a.id = 'dyn'; a.href = '/vi/library/books'; a.textContent = 'x'; document.querySelector('.lib-main').appendChild(a); });
    await sleep(80);
    check('R-THEME-2', 'links added later (DOM mutation) are carried too', /hubtheme=dark/.test(await page.getAttribute('#dyn', 'href')));
    await page.evaluate(() => window.BC && window.BC.setTheme ? window.BC.setTheme('light') : document.querySelector('[data-bc-theme-toggle]') && document.querySelector('[data-bc-theme-toggle]').click());
    await sleep(80);
    check('R-THEME-2', 'site theme toggle re-carries the new theme', /hubtheme=light/.test(await page.getAttribute('.lib-pager a', 'href')));
  }
  await ctx.close();

  // ======================= RESPONSIVE =======================
  ctx = await newCtx();
  page = await ctx.newPage();
  await page.goto(B + '/vi/library', { waitUntil: 'networkidle' });
  const g1440 = await page.evaluate(() => { const c = document.querySelector('.lib-container'), cs = getComputedStyle(c); return { cols: cs.gridTemplateColumns, gap: cs.columnGap, w: c.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), thumb: [document.querySelector('.lib-c__thumb').offsetWidth, document.querySelector('.lib-c__thumb').offsetHeight] }; });
  check('R-RESP-1', '1440: content 1116px = 786px main + 292px sidebar, gap 38px; card thumb 186×116', g1440.cols === '786px 292px' && g1440.gap === '38px' && g1440.w === 1116 && g1440.thumb.join('x') === '186x116', JSON.stringify(g1440));
  await page.setViewportSize({ width: 820, height: 900 });
  const g820 = await page.evaluate(() => { const c = getComputedStyle(document.querySelector('.lib-container')); const m = document.querySelector('.lib-main').getBoundingClientRect(), s = document.querySelector('.lib-side').getBoundingClientRect(); return { cols: c.gridTemplateColumns.split(' ').length, gap: c.rowGap, sideAfter: s.top >= m.bottom }; });
  check('R-RESP-1', '≤860: one column, gap 30px, sidebar after the content', g820.cols === 1 && g820.gap === '30px' && g820.sideAfter, JSON.stringify(g820));
  await page.setViewportSize({ width: 600, height: 900 });
  check('R-RESP-1', '≤600: body text 16px', (await page.evaluate(() => getComputedStyle(document.querySelector('.lib')).fontSize)) === '16px');
  await ctx.close();
  for (const [w, brandPx] of [[390, '24px'], [360, '21px']]) {
    ctx = await newCtx({ viewport: { width: w, height: 844 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
    page = await ctx.newPage();
    await page.goto(B + '/vi/library', { waitUntil: 'networkidle' });
    const m = await page.evaluate(() => {
      const c = document.querySelector('.lib-c'), th = c.querySelector('.lib-c__thumb').getBoundingClientRect(), tt = c.querySelector('h3').getBoundingClientRect();
      const cont = document.querySelector('.lib-container'), cs = getComputedStyle(cont);
      return { sw: document.documentElement.scrollWidth, iw: innerWidth, above: th.bottom <= tt.top, content: cont.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), brand: getComputedStyle(document.querySelector('.lib-brand')).fontSize, top: window.top === window };
    });
    check('R-RESP-1', `${w}px: no horizontal scroll, card image above text, brand ${brandPx}${w === 390 ? ', content 366px' : ''}`, m.sw <= m.iw && m.above && m.brand === brandPx && (w !== 390 || m.content === 366), JSON.stringify(m));
    if (w === 390) {
      const before = page.url();
      await page.evaluate(() => window.scrollTo({ top: 1500, behavior: 'instant' }));
      await sleep(100);
      const y = await page.evaluate(() => scrollY);
      check('R-RESP-2', 'mobile UA: standalone (not framed, no redirect), scrolls natively', m.top && page.url() === before && y >= 1400, `${page.url()} y=${y}`);
      // R-PTR-1 pull to refresh (optional parity)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await sleep(100);
      const cdp = await ctx.newCDPSession(page);
      const pull = async (dist) => {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 260 }] });
        for (let k = 1; k <= 6; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y: 260 + Math.round(dist * k / 6) }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      };
      await page.evaluate(() => { window.__marker = 1; });
      await pull(40);
      await sleep(500);
      const kept = await page.evaluate(() => window.__marker === 1).catch(() => false);
      check('R-PTR-1', 'short pull (40px) does not reload', kept);
      const nav = page.waitForNavigation({ timeout: 4000 }).then(() => true).catch(() => false);
      await pull(120);
      const reloaded = await nav;
      const fresh = reloaded && (await page.evaluate(() => window.__marker === undefined && performance.getEntriesByType('navigation')[0].type === 'reload'));
      check('R-PTR-1', 'pull ≥72px from the top on a touch device reloads the page', fresh, `reloaded=${reloaded}`);
      await page.evaluate(() => window.scrollTo({ top: 600, behavior: 'instant' }));
      await sleep(100);
      await page.evaluate(() => { window.__marker = 2; });
      await pull(120);
      await sleep(600);
      check('R-PTR-1', 'pull is ignored when the page is not scrolled to the top', await page.evaluate(() => window.__marker === 2).catch(() => false));
    }
    await ctx.close();
  }
  {
    ctx = await newCtx();
    page = await ctx.newPage();
    await page.goto(B + '/vi/library', { waitUntil: 'domcontentloaded' });
    const html = await page.content();
    check('R-RESP-2', 'no frame-busting / top-level redirect script in the hub', !/top\.location|location\.replace\(/.test(html) && !/frame-ancestors/.test(html));
    await ctx.close();
  }

  // ======================= STATIC: VI SUMMARIES, MACKAY, ROUTES =======================
  {
    let viOk = 0, viTotal = 0, enLeak = 0, missing = [];
    for (const b of books) {
      for (const c of b.chapters) {
        viTotal++;
        const v = await get(`/vi/library/${b.slug}/${c.n}`);
        if (v.status === 200 && /data-vi-summary/.test(v.text) && /Tóm tắt của BackCom/.test(v.text) && /không phải bản dịch/.test(v.text)) viOk++; else missing.push(`${b.slug}/${c.n}`);
        if (c.n === 1) { const e = await get(`/en/library/${b.slug}/1`); if (/data-vi-summary/.test(e.text)) enLeak++; }
      }
      const bp = await get(`/vi/library/${b.slug}`);
      if (!/lib-vi__badge/.test(bp.text)) missing.push(b.slug + ' intro');
    }
    check('VI', `Vietnamese BackCom summary on every /vi chapter page (${viOk}/${viTotal}) + book introduction, labelled “not a translation”`, viOk === viTotal && !missing.length, missing.join(', '));
    check('VI', 'no Vietnamese summary block on /en pages', enLeak === 0);
    const mk = books.find((b) => b.slug === 'money-mania-madness-of-crowds');
    const figs = mk.chapters.map((c) => [...c.html.matchAll(/data-fig="(\d+)"/g)].map((m) => m[1]));
    const all = figs.flat();
    check('MACKAY', '33 engravings (frontispiece, vignette, 31 in-text) as <figure> with captions where the source has one', all.length === 33 && new Set(all).size === 33 && !all.includes('34'), JSON.stringify(figs));
    check('MACKAY', 'chapter-opening engravings moved to their chapters (JOHN LAW, SOUTH-SEA HOUSE, CONRAD GESNER open ch. 2/3/4)', figs[1][0] === '03' && figs[2][0] === '18' && figs[3][0] === '33' && figs[0].join() === '01,02', JSON.stringify(figs.map((f) => f[0])));
    const urls = [...new Set(mk.chapters.flatMap((c) => [...c.html.matchAll(/(?:src|href)="(\/assets\/img\/library\/[^"]+)"/g)].map((m) => m[1])))];
    const st = await Promise.all(urls.map((u) => fetch(B + u).then((r) => r.status)));
    check('MACKAY', `every thumbnail + full-size file is served (${urls.length})`, urls.length === 66 && st.every((s) => s === 200), urls.filter((u, i) => st[i] !== 200).join(' '));
    check('MACKAY', 'every figure image has width/height', mk.chapters.every((c) => [...c.html.matchAll(/<img [^>]*>/g)].every((m) => /width="\d+"/.test(m[0]) && /height="\d+"/.test(m[0]))));
    const sitemapOk = (await get('/vi/library/books')).status === 200 && (await get('/en/library/contact')).status === 200 && (await get('/en/library/tag/trader-memoir')).status === 200;
    check('ROUTES', 'books, contact and tag routes exist in both languages', sitemapOk);
  }

  // ======================= READER EXTENSIONS =======================
  ctx = await newCtx();
  page = await ctx.newPage();
  const rErr = [];
  page.on('pageerror', (e) => rErr.push(e.message));
  page.on('dialog', (d) => d.accept());
  const DOC = 'book:money-mania-madness-of-crowds';
  const ls = (k) => page.evaluate((k) => { try { return JSON.parse(localStorage.getItem('bc-lib:' + k)); } catch (e) { return null; } }, k);
  await page.goto(B + '/vi/library/money-mania-madness-of-crowds/2', { waitUntil: 'networkidle' });
  await sleep(500);
  {
    await page.keyboard.press('t');
    await sleep(350);
    const toc = await page.evaluate(() => ({ open: !document.getElementById('rd-drawer').hidden, items: document.querySelectorAll('#rd-drawer .rd-toc li').length, cur: document.querySelector('#rd-drawer .rd-toc li.is-current') && document.querySelector('#rd-drawer .rd-toc li.is-current').dataset.ch }));
    check('READER', 'TOC drawer (T): all chapters, current marked', toc.open && toc.items === 4 && toc.cur === '2', JSON.stringify(toc));
    await page.keyboard.press('Escape');
    await sleep(300);
    await page.mouse.move(700, 500); await page.mouse.wheel(0, 40); await sleep(200);
    await page.evaluate(() => window.scrollTo({ top: document.getElementById('rd-text').offsetTop + document.getElementById('rd-text').offsetHeight * 0.4, behavior: 'instant' }));
    await sleep(1200);
    const pr = await page.evaluate(() => ({ pct: document.querySelector('[data-pct]').textContent, left: document.querySelector('[data-left]').textContent }));
    const pos = await ls('pos:' + DOC);
    check('READER', 'progress % + time left update while scrolling; position saved', parseInt(pr.pct, 10) > 10 && /còn/.test(pr.left) && pos && pos.ch === '2' && pos.pi > 5, JSON.stringify({ pr, pos }));
    await page.reload({ waitUntil: 'networkidle' });
    await sleep(1200);
    const resume = await page.evaluate(() => ({ y: scrollY, toast: document.querySelector('.rd-toast').textContent }));
    check('READER', 'reopening the chapter resumes where the reader left off (toast + scroll)', resume.y > 500 && /Tiếp tục/.test(resume.toast), JSON.stringify(resume));
    await page.click('[data-act="settings"]');
    await sleep(300);
    await page.click('[data-set="font"][data-val="serif"]');
    await page.click('[data-step="size"][data-d="1"]');
    const set = await ls('settings');
    const font = await page.evaluate(() => document.getElementById('rd').dataset.font);
    check('READER', 'settings: font + size change apply and persist', set && set.font === 'serif' && font === 'serif' && set.size >= 15, JSON.stringify(set));
    await page.keyboard.press('Escape');
    await sleep(300);
    await page.keyboard.press('b');
    await sleep(200);
    const bm = await ls('bm:' + DOC);
    check('READER', 'bookmark (B) saved', Array.isArray(bm) && bm.length === 1, JSON.stringify(bm));
    const sel = async () => page.evaluate(() => {
      const p = [...document.querySelectorAll('#rd-text p')].find((x) => x.textContent.length > 120 && x.getBoundingClientRect().top > 120 && x.getBoundingClientRect().bottom < innerHeight - 80) || [...document.querySelectorAll('#rd-text p')].find((x) => x.textContent.length > 120);
      p.scrollIntoView({ block: 'center', behavior: 'instant' });
      window.__selP = p;
      return null;
    }).then(() => new Promise((r) => setTimeout(r, 400))).then(() => page.evaluate(() => {
      const p = window.__selP;
      const tn = [...p.childNodes].find((n) => n.nodeType === 3 && n.textContent.length > 40);
      const r = document.createRange(); r.setStart(tn, 2); r.setEnd(tn, 32);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      document.dispatchEvent(new Event('selectionchange'));
      return r.toString();
    }));
    const quote = await sel();
    await page.waitForSelector('#rd-selpop:not([hidden])', { timeout: 3000 }).catch(() => {});
    await page.click('[data-hl="green"]');
    await sleep(200);
    const hl = await ls('hl:' + DOC);
    const marks = await page.evaluate(() => document.querySelectorAll('#rd-text mark.rd-hl').length);
    check('READER', 'highlight on selection (colour) saved and painted', Array.isArray(hl) && hl.length >= 1 && hl[0].color === 'green' && marks >= 1, `${quote} ${JSON.stringify(hl && hl[0])}`);
    await page.evaluate(() => { getSelection().removeAllRanges(); });
    await sleep(300);
    await page.evaluate(() => { const ps = [...document.querySelectorAll('#rd-text p')].filter((x) => x.textContent.length > 120 && !x.querySelector('mark')); window.__selP = ps[3]; ps[3].scrollIntoView({ block: 'center', behavior: 'instant' }); });
    await sleep(400);
    await page.evaluate(() => { const p = window.__selP; const tn = [...p.childNodes].find((n) => n.nodeType === 3 && n.textContent.length > 40); const r = document.createRange(); r.setStart(tn, 0); r.setEnd(tn, 25); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.dispatchEvent(new Event('selectionchange')); });
    await page.waitForSelector('#rd-selpop:not([hidden])', { timeout: 3000 }).catch(() => {});
    await page.click('[data-sel="note"]');
    await sleep(300);
    await page.fill('[data-note-text]', 'Ghi chú kiểm thử parity');
    await page.click('[data-note-save]');
    await sleep(200);
    const hl2 = await ls('hl:' + DOC);
    check('READER', 'note on selection saved', Array.isArray(hl2) && hl2.some((h) => h.note === 'Ghi chú kiểm thử parity'), JSON.stringify(hl2));
    await page.keyboard.press('t');
    await sleep(300);
    await page.click('[data-tab="hl"]');
    const notesList = await page.evaluate(() => document.querySelectorAll('[data-list-hl] li').length);
    await page.click('[data-tab="bm"]');
    const bmList = await page.evaluate(() => document.querySelectorAll('[data-list-bm] li').length);
    check('READER', 'drawer tabs list bookmarks and notes', notesList >= 2 && bmList === 1, `notes=${notesList} bm=${bmList}`);
    await page.keyboard.press('Escape');
    await sleep(300);
    await page.click('[data-act="search"]');
    await sleep(300);
    await page.fill('[data-search-q]', 'tulip');
    await page.waitForFunction(() => document.querySelectorAll('[data-search-list] [data-hit-ch]').length > 0, null, { timeout: 5000 }).catch(() => {});
    const hits = await page.evaluate(() => [...document.querySelectorAll('[data-search-list] [data-hit-ch]')].map((h) => h.dataset.hitCh));
    check('READER', 'search inside the whole book (results grouped by chapter)', hits.length > 0 && hits.includes('4'), JSON.stringify(hits.slice(0, 8)));
    await page.click('[data-search-list] [data-hit-ch="4"]');
    await page.waitForLoadState('networkidle');
    await sleep(600);
    const found = await page.evaluate(() => ({ url: location.pathname + location.search, marks: document.querySelectorAll('mark.rd-find').length, cur: document.querySelectorAll('mark.rd-find.is-cur').length }));
    check('READER', 'hit in another chapter opens it and marks the matches', /\/4\?/.test(found.url) && /hubtheme=/.test(found.url) && found.marks > 0 && found.cur > 0, JSON.stringify(found));
    await page.keyboard.press('ArrowLeft');
    await page.waitForLoadState('domcontentloaded');
    await sleep(900);
    const back = await page.evaluate(() => ({ path: location.pathname, toast: document.querySelector('.rd-toast').textContent, y: scrollY }));
    check('READER', 'keyboard ← goes to the previous chapter', back.path.endsWith('/money-mania-madness-of-crowds/3') || back.path.endsWith('/3'), JSON.stringify(back));
    await page.goto(B + '/vi/library/money-mania-madness-of-crowds/2', { waitUntil: 'networkidle' });
    await page.keyboard.press('f');
    await sleep(200);
    const focus = await page.evaluate(() => document.getElementById('rd').classList.contains('is-focus'));
    await page.keyboard.press('Escape');
    await sleep(200);
    const unfocus = await page.evaluate(() => !document.getElementById('rd').classList.contains('is-focus'));
    check('READER', 'focus mode (F) on, Esc off', focus && unfocus);
    await page.evaluate(() => document.querySelector('a[data-zoom]').scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.click('a[data-zoom]');
    await sleep(500);
    const z = await page.evaluate(() => { const i = document.querySelector('[data-zoom-img]'); return { open: !document.getElementById('rd-zoom').hidden, w: i.naturalWidth, src: i.getAttribute('src'), cap: document.querySelector('[data-zoom-cap]').textContent }; });
    await page.keyboard.press('Escape');
    await sleep(150);
    const zc = await page.evaluate(() => document.getElementById('rd-zoom').hidden);
    check('MACKAY', 'clicking an engraving opens the full-size image with its caption; Esc closes', z.open && z.w > 400 && /image\d+\.webp$/.test(z.src) && z.cap && zc, JSON.stringify(z));
    const imgs = await page.evaluate(async () => { const list = [...document.querySelectorAll('#rd-text .rd-fig img')]; for (const i of list) { i.loading = 'eager'; } await new Promise((r) => setTimeout(r, 1500)); return list.map((i) => i.complete && i.naturalWidth > 0); });
    check('MACKAY', `all ${imgs.length} engravings in ch. 2 load`, imgs.length === 15 && imgs.every(Boolean), JSON.stringify(imgs));
    await page.goto(B + '/vi/library/money-mania-madness-of-crowds', { waitUntil: 'networkidle' });
    const bp = await page.evaluate(() => ({ pct: document.querySelector('[data-book-pct]').textContent, resume: document.querySelector('[data-resume-label]').textContent, annots: document.querySelectorAll('[data-annots-list] .lib-annot').length }));
    check('READER', 'book page shows progress, “Đọc tiếp” and the reader\'s bookmarks/notes', parseInt(bp.pct, 10) > 0 && /Đọc tiếp/.test(bp.resume) && bp.annots >= 3, JSON.stringify(bp));
    await page.goto(B + '/vi/library/books', { waitUntil: 'networkidle' });
    const shelf = await page.evaluate(() => ({ shown: !document.querySelector('[data-continue]').hidden, n: document.querySelectorAll('[data-continue-list] .lib-cont').length }));
    check('READER', 'catalogue “Đọc tiếp” shelf lists the book being read', shelf.shown && shelf.n >= 1, JSON.stringify(shelf));
    await page.goto(B + '/vi/library', { waitUntil: 'networkidle' });
    const cardProg = await page.evaluate(() => [...document.querySelectorAll('.lib-c[data-doc="book:money-mania-madness-of-crowds"] [data-prog]')].some((p) => !p.hidden));
    check('READER', 'hub card shows reading progress for a started book', cardProg);
  }
  check('JS', 'no page errors in the reader', rErr.length === 0, rErr.join(' | '));

  // ======================= DELTA: canonical article readers, indexable books/chapters, RSS feeds =======================
  {
    const headOf = (html) => html.slice(0, html.search(/<\/head>/i));
    const attr = (head, re) => { const m = head.match(re); return m ? m[1] : null; };
    const ld = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => { try { const d = JSON.parse(m[1]); return d['@graph'] || [d]; } catch { return []; } });
    const types = (html) => ld(html).flatMap((n) => [].concat(n['@type'] || []));
    const postsDir = (l) => path.join(ROOT, 'src/data', l, 'posts');
    for (const l of ['vi', 'en']) {
      const files = fs.readdirSync(postsDir(l)).filter((f) => f.endsWith('.json')).sort();
      const sample = [files[0], files[Math.floor(files.length / 2)]].map((f) => JSON.parse(fs.readFileSync(path.join(postsDir(l), f), 'utf8')));
      for (const p of sample) {
        const r = await get(`/${l}/library/articles/${p.slug}`);
        const head = headOf(r.text);
        const canon = attr(head, /<link rel="canonical" href="([^"]+)"/);
        const robots = attr(head, /<meta name="robots" content="([^"]+)"/) || '';
        const ogUrl = attr(head, /<meta property="og:url" content="([^"]+)"/);
        const hlSelf = attr(head, new RegExp(`<link rel="alternate" hreflang="${l}" href="([^"]+)"`));
        const art = ld(r.text).find((n) => n['@type'] === 'Article');
        const want = 'https://backcomtrader.vn' + p.url;
        check('DELTA-SEO', `${l} article reader: canonical = original blog URL, indexable, og:url/hreflang/Article.url follow (${p.slug})`,
          r.status === 200 && canon === want && !/noindex/.test(robots) && ogUrl === want && hlSelf === want && art && art.url === want && !/type="text\/markdown"/.test(head),
          JSON.stringify({ status: r.status, canon, robots, ogUrl, hlSelf, artUrl: art && art.url }));
        const blog = await get(p.url);
        check('DELTA-SEO', `${l} canonical target is a built page (${p.url})`, blog.status === 200, blog.status);
      }
    }
    const b0 = books[0];
    for (const [u, t] of [[`/vi/library/${b0.slug}`, 'Book'], [`/en/library/${b0.slug}/1`, 'Chapter']]) {
      const r = await get(u);
      const head = headOf(r.text);
      const canon = attr(head, /<link rel="canonical" href="([^"]+)"/);
      const robots = attr(head, /<meta name="robots" content="([^"]+)"/) || '';
      check('DELTA-SEO', `${t} page stays indexable and self-canonical, with ${t} JSON-LD (${u})`, canon === 'https://backcomtrader.vn' + u && !/noindex/.test(robots) && types(r.text).includes(t), JSON.stringify({ canon, robots, types: types(r.text) }));
    }
    const hubHead = headOf((await get('/vi/library')).text);
    check('DELTA-RSS', 'hub head advertises the library and blog feeds (RSS autodiscovery)', /<link rel="alternate" type="application\/rss\+xml" href="\/vi\/library\/rss\.xml"/.test(hubHead) && /<link rel="alternate" type="application\/rss\+xml" href="\/vi\/blog\/rss\.xml"/.test(hubHead));
    const xp = await browser.newPage();
    await xp.goto(B + '/vi/library/contact', { waitUntil: 'domcontentloaded' });
    for (const l of ['vi', 'en']) for (const kind of ['library', 'blog']) {
      const u = `/${l}/${kind}/rss.xml`;
      const res = await fetch(B + u);
      const xml = await res.text();
      const info = await xp.evaluate((s) => {
        const doc = new DOMParser().parseFromString(s, 'application/xml');
        if (doc.querySelector('parsererror')) return { err: doc.querySelector('parsererror').textContent.slice(0, 200) };
        const ch = doc.querySelector('rss > channel');
        const items = [...doc.querySelectorAll('channel > item')];
        return { ver: doc.documentElement.getAttribute('version'), lang: ch && ch.querySelector('language').textContent, self: ch && ch.getElementsByTagName('atom:link')[0] && ch.getElementsByTagName('atom:link')[0].getAttribute('href'), n: items.length,
          links: items.map((i) => i.querySelector('link').textContent), dates: items.map((i) => (i.querySelector('pubDate') || {}).textContent || ''), titles: items.map((i) => i.querySelector('title').textContent) };
      }, xml);
      const okLinks = !!info.links && info.links.every((x) => x.startsWith(`https://backcomtrader.vn/${l}/`) && (kind === 'blog' ? !x.includes('/library/') : x.includes('/library/')));
      const okDates = !!info.dates && info.dates.every((d) => !isNaN(Date.parse(d)));
      check('DELTA-RSS', `${u}: well-formed RSS 2.0, language ${l}, self link, 1–50 items with absolute ${kind} links and RFC 822 dates`,
        res.status === 200 && /xml/.test(res.headers.get('content-type') || '') && !info.err && info.ver === '2.0' && info.lang === l && info.self === `https://backcomtrader.vn${u}` && info.n > 0 && info.n <= 50 && okLinks && okDates && info.titles.every(Boolean),
        JSON.stringify({ status: res.status, ct: res.headers.get('content-type'), err: info.err, ver: info.ver, lang: info.lang, self: info.self, n: info.n, links: (info.links || []).slice(0, 2) }));
      if (kind === 'blog' && info.links) {
        const lk = info.links.slice(0, 3).map((x) => x.replace('https://backcomtrader.vn', ''));
        const st = await Promise.all(lk.map((p) => get(p).then((r) => r.status)));
        check('DELTA-RSS', `${u}: first items resolve to built blog articles`, st.every((x) => x === 200), JSON.stringify(st));
      }
    }
    await xp.close();
  }
  await ctx.close();
  ctx = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  page = await ctx.newPage();
  for (const u of ['/vi/library/money-mania-madness-of-crowds/2', '/vi/library/reminiscences-of-a-stock-operator', '/vi/library/contact', '/en/library/books']) {
    await page.goto(B + u, { waitUntil: 'networkidle' });
    const sw = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    check('R-RESP-1', `390px no horizontal scroll: ${u}`, sw[0] <= sw[1], JSON.stringify(sw));
  }
  await ctx.close();
  await browser.close();

  const fail = results.filter((r) => !r.ok);
  console.log(`\n${results.length - fail.length}/${results.length} checks passed`);
  const ids = [...new Set(results.map((r) => r.id))];
  console.log(ids.map((id) => `${id}: ${results.filter((r) => r.id === id && r.ok).length}/${results.filter((r) => r.id === id).length}`).join('  '));
  fs.writeFileSync(path.join(ROOT, 'docs/research/T7-reader-app/parity-library-results.json'), JSON.stringify({ date: new Date().toISOString(), port: PORT, passed: results.length - fail.length, total: results.length, results }, null, 1));
  process.exit(fail.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
