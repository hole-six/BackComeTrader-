// Parity check for the blog area (index, search, pagination, categories, authors, article template, embeds).
// Runs every automatable obligation of docs/research/rea/blog/LEDGER.md and the test vectors in test-vectors.json
// through the REAL UI of the local build (dist/, served on BASE). Builds nothing.
//   node scripts/serve.mjs 4325            (from the project root, in another shell)
//   node parity-blog.cjs [--only=blog.post] [--verbose]   (from devtools/)
// Never talks to backcom.io: every non-localhost request is aborted, and the /api/* routes are mocked per test.
// DECISIONS "NO backcom.io anywhere" (owner 2026-12-02): the site origin in canonical / hreflang / feed expectations is https://backcomtrader.vn
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const BASE = process.env.BASE || 'http://localhost:4325';
const ROOT = path.join(__dirname, '..');
// BackComTrader re-skin (docs/DECISIONS.md 2026-12-01): visible brand mentions in the captured vectors are compared after
// the same brand rule the site applies (src/config/brand.mjs brandText: "Backcom.io" and product names -> BackComTrader,
// the generic rebate word "Backcom" stays). Logic, numbers and URLs are unchanged.
const { brandText } = require('../src/config/brand.mjs');
const brandDeep = (v) => (typeof v === 'string' ? brandText(v) : Array.isArray(v) ? v.map(brandDeep) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, brandDeep(x)])) : v);
const V = brandDeep(JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/research/rea/blog/test-vectors.json'), 'utf8'))).vectors;
// Exness partner codes (docs/DECISIONS.md, owner 2026-12-02): the source captures carry backcom.io's Exness link and code
// (go.backcom.io/exness..., one.toexness.com/a/backcomio, code "backcomio"); the site ships the owner's partner link
// https://one.toexness.com/a/bc1000 and code bc1000. backcom.io's Exness ad campaign (exness-1111 -> campaign=44806)
// belonged to the old partner account and is no longer applied. exnessOwn() maps the captured values to ours.
const EXNESS_SIGNUP = 'https://one.toexness.com/a/bc1000';
const exnessOwn = (o) => (typeof o === 'string' ? (/^https?:\/\/(?:go\.backcom\.io\/exness(?![\w-])|one\.toexness\.com\/a\/backcomio)/.test(o) ? EXNESS_SIGNUP : o === 'backcomio' ? 'bc1000' : o)
  : Array.isArray(o) ? o.map(exnessOwn) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [exnessOwn(k), exnessOwn(v)])) : o);
for (const v of V) Object.assign(v, exnessOwn(v));
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
const VERBOSE = process.argv.includes('--verbose');
const SEARCH_CUTOFF = '2026-10-02'; // the source search index stops here (LEDGER blog.search.algorithm)
const ORIGIN = 'https://backcomtrader.vn';
// DECISIONS "NO backcom.io anywhere" (owner 2026-12-02): captured vectors name backcom.io URLs; the site's are on ORIGIN
const own = (u) => String(u).replace(/^https:\/\/backcom\.io(?=\/|$)/, ORIGIN).replace(/%2F%2Fbackcom\.io%2F/g, '%2F%2Fbackcomtrader.vn%2F');

const results = [];
function rec(id, status, detail = '') { results.push({ id, status, detail }); console.log(`${status.padEnd(6)} ${id}${detail ? '  — ' + detail : ''}`); }
const vec = (feature) => V.filter((v) => v.feature === feature);
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newCtx(browser, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...o });
  // the site-wide risk-disclaimer dialog (T0 core.js, #bcdc) would cover the page: mark it as acknowledged
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('bc_disc_v1')) localStorage.setItem('bc_disc_v1', String(Date.now())); } catch (e) { } });
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return r.continue();
    return r.abort();
  });
  return ctx;
}
async function go(page, url, wait = 'load') {
  const res = await page.goto(BASE + url, { waitUntil: wait });
  await page.waitForTimeout(150);
  return res;
}
const getJSON = async (u) => (await fetch(BASE + u)).json();
const status = async (u) => (await fetch(BASE + u, { redirect: 'manual' })).status;

// ------------------------------------------------------------------------------------------------ obligation checks
const CHECKS = [];
const check = (id, fn) => CHECKS.push({ id, fn });

// ---------------- A. Routing & query state
check('blog.url.index-pagination', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  const P = { vi: (await getJSON('/vi/blog/posts.json')).posts, en: (await getJSON('/en/blog/posts.json')).posts };
  const cards = () => page.$$eval('main [data-grid] a.bcx-card, main [data-feat] a.bcb-feat, main [data-feat] a.bcb-row', (a) => a.length);
  const canon = () => page.$eval('link[rel=canonical]', (l) => l.href).catch(() => null);
  for (const v of vec('pagination.index')) {
    const e = v.expected;
    if (v.page.includes('/page/')) {
      await go(page, v.page); await page.waitForURL(/\?pg=2/, { timeout: 4000 }).catch(() => {});
      if (!page.url().endsWith('/vi/blog?pg=2')) fails.push(`${v.id}: /blog/page/2 did not redirect (at ${page.url()})`);
      continue;
    }
    if (e.totalPosts) {
      const n = P.en.length, pages = Math.ceil(n / 9), last = n - 9 * (pages - 1);
      if (n !== e.totalPosts || pages !== e.pages || last !== e.lastPageCards) fails.push(`${v.id}: EN ${n} posts/${pages} pages/last ${last}`);
      await go(page, `/en/blog?pg=${pages}`); await page.waitForTimeout(400);
      if ((await cards()) !== last) fails.push(`${v.id}: EN last page shows ${await cards()} cards`);
      continue;
    }
    await go(page, v.page); await page.waitForTimeout(500);
    if (e.status === 404) {
      const h1 = await page.$eval('h1', (h) => h.textContent.replace(/\s+/g, ' ').trim()).catch(() => '');
      const robots = await page.$eval('meta[name=robots]', (m) => m.content).catch(() => '');
      const c = await canon();
      if (!/Không Tìm Thấy Trang/.test(h1) || !/noindex/.test(robots) || c) fails.push(`${v.id}: 404 state h1="${h1}" robots="${robots}" canonical=${c}`);
      continue;
    }
    if (e.cards != null && (await cards()) !== e.cards) fails.push(`${v.id}: cards ${await cards()} != ${e.cards}`);
    if (e.canonical && (await canon()) !== own(e.canonical)) fails.push(`${v.id}: canonical ${await canon()}`);
    if (e.showsPage) {
      const isP1 = await page.$('main [data-feat] a.bcb-feat');
      if ((e.showsPage === 1) !== !!isP1) fails.push(`${v.id}: shows page ${isP1 ? 1 : '>1'}`);
      if (e.showsPage === 2) { const first = await page.$eval('main [data-grid] a', (a) => a.getAttribute('href')); if (first !== `/vi/${P.vi[9].s}`) fails.push(`${v.id}: first card ${first}`); }
    }
    if (e.paginationLinks) {
      const got = await page.$$eval('main [data-pager] .bcb-pg', (els) => els.map((x) => x.textContent.trim() + (x.getAttribute('aria-current') ? '(current)' : '')));
      if (JSON.stringify(got) !== JSON.stringify(e.paginationLinks)) fails.push(`${v.id}: pager ${got.join(' ')}`);
    }
    if (e.sections) {
      const got = await page.$$eval('main h2', (h) => h.map((x) => x.textContent.trim()));
      for (const s of e.sections) if (!got.includes(s)) fails.push(`${v.id}: missing section "${s}"`);
    }
  }
  await page.close();
  return fails;
});

// cards rendered in the static HTML of an archive page (server-rendered, no JS needed: count from the document itself)
async function staticCards(u) {
  const h = await (await fetch(BASE + u)).text();
  const main = h.slice(h.indexOf('<main'), h.indexOf('</main>'));
  return (main.match(/class="bcx-card bcx-card--grid|class="bcb-feat |class="bcb-row"/g) || []).length;
}

check('blog.url.archive-pagination', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  const count = () => page.$$eval('main [data-grid] a.bcx-card, main [data-feat] a.bcb-feat, main [data-feat] a.bcb-row', (a) => a.length);
  let redirectChecked = false;
  for (const v of vec('pagination.category')) {
    const e = v.expected;
    if (!e.perPage) continue;
    const isFilter = v.page.includes('?');
    const [base, query] = v.page.split('?');
    for (let i = 1; i <= e.perPage.length; i++) {
      const u = (i === 1 ? base : `${base}/page/${i}`) + (query ? `?${query}` : '');
      let n;
      if (isFilter) { await go(page, u); await page.waitForTimeout(400); n = await count(); } else n = await staticCards(u);
      if (n !== e.perPage[i - 1]) { fails.push(`${u}: ${n} cards != ${e.perPage[i - 1]}`); break; }
    }
    if (!isFilter && e.lastPage) {
      const st = await status(`${base}/page/${e.lastPage + 1}`);
      if (st !== 404) fails.push(`${base}/page/${e.lastPage + 1}: HTTP ${st}`);
      const stub = await (await fetch(`${BASE}${base}/page/1`)).text();
      if (!stub.includes(`url=${base}"`) || !/noindex/.test(stub)) fails.push(`${base}/page/1 is not a redirect to ${base}`);
      if (!redirectChecked) {
        redirectChecked = true;
        await go(page, `${base}/page/1`); await page.waitForURL((x) => !String(x).includes('/page/'), { timeout: 4000 }).catch(() => {});
        if (!page.url().endsWith(base)) fails.push(`${base}/page/1 -> ${page.url()}`);
      }
    }
  }
  const P = (await getJSON('/vi/blog/posts.json')).posts.concat((await getJSON('/en/blog/posts.json')).posts.map((p) => ({ ...p, en: 1 })));
  for (const v of vec('pagination.author')) {
    const e = v.expected;
    const lang = v.page.split('/')[1], slug = v.page.split('/')[3];
    const stat = (await (await fetch(BASE + v.page)).text()).match(/<div class="bcb-stats"><span>(\d+) /);
    const dataTotal = stat ? Number(stat[1]) : P.filter((p) => p.au === slug && !!p.en === (lang === 'en')).length;
    // the partition rule is what matters (LEDGER: "totals change as posts are added"); an unpaginated author shows every post
    const perPage = e.perPage.length === 1 ? [dataTotal] : e.perPage.map((n, i) => (i === e.perPage.length - 1 ? n + dataTotal - e.total : n));
    if (dataTotal !== e.total && VERBOSE) console.log(`       ${v.page}: data has ${dataTotal} posts, source page listed ${e.total}`);
    for (let i = 1; i <= perPage.length; i++) {
      const u = i === 1 ? v.page : `${v.page}/page/${i}`;
      const n = await staticCards(u);
      if (n !== perPage[i - 1]) fails.push(`${u}: ${n} cards != ${perPage[i - 1]} (source ${e.perPage[i - 1]})`);
    }
    const st = await status(`${v.page}/page/${e.perPage.length + 1}`);
    if (st !== 404) fails.push(`${v.page}/page/${e.perPage.length + 1}: HTTP ${st}`);
    if (e.firstCards) {
      await go(page, v.page);
      const got = await page.$$eval('main [data-feat] a, main [data-grid] a', (a) => a.map((x) => x.getAttribute('href')));
      if (JSON.stringify(got.slice(0, e.firstCards.length)) !== JSON.stringify(e.firstCards)) fails.push(`${v.page}: first cards ${got.slice(0, 4).join(',')}`);
    }
  }
  if ((await status('/vi/blog/kien-thuc/page/abc')) !== 404) fails.push('non-numeric /page/abc is not 404');
  await page.close();
  return fails;
});

check('blog.url.market-filter', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  for (const v of vec('filter.market')) {
    await go(page, v.page);
    const chips = await page.$$eval('.bcb-chips-g:first-child .bcb-chip', (a) => a.map((x) => ({ label: x.childNodes[x.childNodes.length - 2] ? x.textContent.replace(/\d+$/, '').trim() : '', count: Number(x.querySelector('.bcb-chip-n').textContent), href: x.getAttribute('href'), current: x.getAttribute('aria-current') === 'page' })));
    v.expected.chips.forEach((c, i) => {
      const g = chips[i] || {};
      if (g.label !== c.label || g.count !== c.count || (c.href && g.href !== c.href) || (c.current && !g.current)) fails.push(`${v.page} chip ${i}: ${JSON.stringify(g)} != ${JSON.stringify(c)}`);
    });
  }
  // click Crypto on kien-thuc -> filtered list, chip current, canonical stays the unfiltered root, pagination keeps filter
  await go(page, '/vi/blog/kien-thuc');
  await Promise.all([page.waitForNavigation(), page.click('.bcb-chip[data-mkt="crypto"]')]);
  await page.waitForTimeout(500);
  if (!page.url().endsWith('/vi/blog/kien-thuc?thi-truong=crypto')) fails.push(`crypto chip -> ${page.url()}`);
  const cur = await page.$eval('.bcb-chip[aria-current="page"]', (a) => a.getAttribute('data-mkt')).catch(() => null);
  if (cur !== 'crypto') fails.push(`current chip ${cur}`);
  const can = await page.$eval('link[rel=canonical]', (l) => l.href);
  if (can !== `${ORIGIN}/vi/blog/kien-thuc`) fails.push(`canonical ${can}`);
  const n = await page.$$eval('main [data-grid] a.bcx-card, main [data-feat] a.bcb-feat, main [data-feat] a.bcb-row', (a) => a.length);
  if (n !== 10) fails.push(`crypto page 1 shows ${n} cards`);
  const pg2 = await page.$eval('[data-pager] a.bcb-pg', (a) => a.getAttribute('href')).catch(() => '');
  if (pg2 !== '/vi/blog/kien-thuc/page/2?thi-truong=crypto') fails.push(`filtered pager link ${pg2}`);
  await go(page, '/vi/blog/kien-thuc/page/2?thi-truong=crypto'); await page.waitForTimeout(500);
  const n2 = await page.$$eval('main [data-grid] a.bcx-card, main [data-feat] a.bcb-feat, main [data-feat] a.bcb-row', (a) => a.length);
  if (n2 !== 7) fails.push(`crypto page 2 shows ${n2} cards (expected 17-10)`);
  // EN uses the same Vietnamese parameter name
  await go(page, '/en/blog/knowledge');
  const enHref = await page.$eval('.bcb-chip[data-mkt="forex"]', (a) => a.getAttribute('href')).catch(() => '');
  if (enHref !== '/en/blog/knowledge?thi-truong=forex') fails.push(`EN market chip ${enHref}`);
  // on the blog index the chips link to the market categories
  await go(page, '/vi/blog');
  const idx = await page.$$eval('.bcb-chips-g:first-child .bcb-chip', (a) => a.map((x) => x.getAttribute('href')));
  if (idx.join() !== '/vi/blog,/vi/blog/forex,/vi/blog/crypto') fails.push(`index market chips ${idx}`);
  await page.close();
  return fails;
});

check('blog.url.search-param', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  await go(page, '/vi/blog');
  const f = await page.$eval('form[role=search]', (f) => ({ action: f.getAttribute('action'), method: f.getAttribute('method'), name: f.querySelector('input').name, type: f.querySelector('input').type, ph: f.querySelector('input').placeholder, btn: f.querySelector('button[type=submit]').textContent.trim() }));
  if (f.action !== '/vi/blog' || f.method !== 'get' || f.name !== 'q' || f.type !== 'text' || f.ph !== 'Tìm kiếm bài viết…' || f.btn !== 'Tìm kiếm') fails.push(`form ${JSON.stringify(f)}`);
  await page.fill('form[role=search] input[name=q]', 'MT5');
  await Promise.all([page.waitForNavigation(), page.click('form[role=search] button[type=submit]')]);
  if (!page.url().endsWith('/vi/blog?q=MT5')) fails.push(`submit -> ${page.url()}`);
  await page.waitForSelector('[data-result-line]', { timeout: 5000 }).catch(() => fails.push('no result line'));
  const links = await page.$$eval('[data-pager] a.bcb-pg', (a) => a.map((x) => [x.getAttribute('href'), x.rel]));
  if (!links.length || !links.every(([h, r]) => /^\/vi\/blog\?q=MT5(&pg=\d+)?$/.test(h) && r === 'nofollow')) fails.push(`search pager ${JSON.stringify(links.slice(0, 3))}`);
  for (const q of ['', '%20%20']) {
    await go(page, `/vi/blog?q=${q}`); await page.waitForTimeout(300);
    if (!(await page.$('main [data-feat] a.bcb-feat')) || (await page.$('[data-result-line]'))) fails.push(`empty q "${q}" did not render the index`);
  }
  await go(page, '/vi/blog/kien-thuc?q=MT5'); await page.waitForTimeout(300);
  if (await page.$('[data-result-line]')) fails.push('q is not ignored on category pages');
  const hidden = await page.$$eval('aside .bcb-search', (x) => x.length);
  if (hidden) fails.push('sidebar search form rendered');
  await page.close();
  return fails;
});

check('blog.url.full-navigation', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  await go(page, '/vi/blog');
  const nonLink = await page.$$eval('.bcb-chip, [data-pager] .bcb-pg:not(.is-cur):not(.bcb-pg--dots)', (a) => a.filter((x) => x.tagName !== 'A' || !x.getAttribute('href')).length);
  if (nonLink) fails.push(`${nonLink} chip/pager items are not plain links`);
  let docs = 0; page.on('request', (r) => { if (r.resourceType() === 'document') docs++; });
  await Promise.all([page.waitForNavigation(), page.click('[data-pager] a.bcb-pg')]);
  if (docs < 1) fails.push('pager click did not load a new document');
  await page.close();
  return fails;
});

check('blog.url.404', async ({ ctx }) => {
  const fails = [];
  for (const u of ['/vi/blog/khong-ton-tai', '/vi/author/khong-ton-tai', '/vi/blog/kien-thuc/page/8']) { const s = await status(u); if (s !== 404) fails.push(`${u}: HTTP ${s}`); }
  const page = await ctx.newPage();
  // ?q=MT5&pg=<last+1>: computed from the local index (it covers every post)
  await go(page, '/vi/blog?q=MT5'); await page.waitForSelector('[data-result-line]');
  const total = Number((await page.textContent('[data-result-line]')).match(/—\s*(\d+)/)[1]);
  for (const u of ['/vi/blog?pg=31', `/vi/blog?q=MT5&pg=${Math.ceil(total / 9) + 1}`]) {
    await go(page, u); await page.waitForTimeout(600);
    const h1 = await page.$eval('h1', (h) => h.textContent.replace(/\s+/g, ' ')).catch(() => '');
    const robots = await page.$eval('meta[name=robots]', (m) => m.content).catch(() => '');
    const can = await page.$('link[rel=canonical]');
    if (!/Không Tìm Thấy Trang/.test(h1) || !/noindex/.test(robots) || can) fails.push(`${u}: h1="${h1.trim()}" robots="${robots}" canonical=${!!can}`);
  }
  await page.close();
  return fails;
});

// ---------------- B. Listing pages
check('blog.list.index-layout', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  await go(page, '/vi/blog');
  const t = await page.evaluate(() => ({
    crumb: document.querySelector('.bcb-crumb').textContent.replace(/\s*›\s*/g, ' › ').replace(/\s+/g, ' ').trim(),
    h1: document.querySelector('h1').textContent.replace(/\s+/g, ' ').trim(),
    sug: [...document.querySelectorAll('.bcb-suggest a')].map((a) => a.getAttribute('href')),
    h2: [...document.querySelectorAll('main h2')].map((h) => h.textContent.trim()),
    topics: document.querySelectorAll('.bcb-topic').length,
  }));
  if (!/Trang chủ › BackComTrader Blog/i.test(t.crumb)) fails.push(`crumb "${t.crumb}"`);
  if (t.h1 !== 'Kiến Thức Trading, Review Sàn & Hoàn Phí') fails.push(`h1 "${t.h1}"`);
  if (t.sug.join() !== '/vi/blog?q=1.1.1.1,/vi/blog?q=Trade%20qu%E1%BB%B9,/vi/blog?q=VPS,/vi/blog?q=MT5') fails.push(`suggestions ${t.sug}`);
  for (const s of ['Mới Cập Nhật', 'Bài Viết Mới Nhất', 'Khám Phá Theo Chủ Đề']) if (!t.h2.includes(s)) fails.push(`missing "${s}"`);
  if (t.topics !== 10) fails.push(`${t.topics} topic cards`);
  // Layout v3 (docs/brand/LAYOUT-V3.md §12.7, 2026-12-02) replaced backcom.io's geometry (722px lead card + 404px side list +
  // 418/272px 6-col grid, vector layout.listing.cardWidths): the lead story spans the wrap, the 3 picks share it in thirds,
  // the feed shows two half-width cards then full-width index rows. Same cards and counts, new widths derived from the layout.
  const w = await page.evaluate(() => ({ wrap: document.querySelector('[data-blog-list]').getBoundingClientRect().width, main: document.querySelector('[data-grid]').getBoundingClientRect().width, gap: parseFloat(getComputedStyle(document.querySelector('[data-grid]')).columnGap) || 0, rgap: parseFloat(getComputedStyle(document.querySelector('.bcb-rows')).columnGap) || 0, feat: document.querySelector('.bcb-feat').getBoundingClientRect().width, rows: [...document.querySelectorAll('.bcb-row')].map((r) => r.getBoundingClientRect().width), grid: [...document.querySelectorAll('[data-grid] .bcx-card')].map((r) => r.getBoundingClientRect().width) }));
  const tol = 24;
  const lv = { featured: w.wrap, rows: w.rows.map(() => (w.wrap - 2 * w.rgap) / 3), latest: w.grid.map((_, i) => (i < 2 ? (w.main - w.gap) / 2 : w.main)) };
  if (w.rows.length !== 3 || w.grid.length !== 5) fails.push(`page 1 shows ${w.rows.length} picks / ${w.grid.length} feed cards`);
  if (!near(w.feat, lv.featured, tol)) fails.push(`featured ${w.feat.toFixed(0)} != ${lv.featured}`);
  w.rows.forEach((x, i) => { if (!near(x, lv.rows[i], tol)) fails.push(`row ${i} ${x.toFixed(0)} != ${lv.rows[i]}`); });
  w.grid.forEach((x, i) => { if (!near(x, lv.latest[i], tol)) fails.push(`latest ${i} ${x.toFixed(0)} != ${lv.latest[i]}`); });
  await go(page, '/en/blog');
  if (await page.$('.bcb-suggest')) fails.push('EN shows suggestion chips');
  await go(page, '/vi/blog?pg=2'); await page.waitForTimeout(400);
  const p2 = await page.evaluate(() => ({ title: document.querySelector('[data-list-title]').textContent.trim(), main: document.querySelector('[data-grid]').getBoundingClientRect().width, gap: parseFloat(getComputedStyle(document.querySelector('[data-grid]')).columnGap) || 0, w: [...document.querySelectorAll('[data-grid] .bcx-card')].map((r) => Math.round(r.getBoundingClientRect().width)) }));
  if (p2.title !== 'Tất Cả Bài Viết') fails.push(`page 2 title "${p2.title}"`);
  // Layout v3: was 9 x 272px (3-up grid); now 2 half-width cards + 7 full-width index rows
  if (p2.w.length !== 9 || p2.w.some((x, i) => !near(x, i < 2 ? (p2.main - p2.gap) / 2 : p2.main, tol))) fails.push(`page 2 widths ${p2.w}`);
  await page.close();
  return fails;
});

check('blog.list.category-nav', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  for (const v of vec('counts.categories')) {
    const lang = v.page.split('/')[1];
    await go(page, v.page);
    const got = await page.$$eval('.bcb-chip', (a) => Object.fromEntries(a.map((x) => [x.textContent.replace(/\d+$/, '').trim(), Number(x.querySelector('.bcb-chip-n').textContent)])));
    for (const [k, n] of Object.entries(v.expected)) if (got[k] !== n) fails.push(`${lang} ${k}: ${got[k]} != ${n}`);
  }
  await go(page, '/vi/blog/phan-tich-co-ban');
  const cur = await page.$$eval('.bcb-chip[aria-current="page"]', (a) => a.map((x) => x.getAttribute('href')));
  if (!cur.includes('/vi/blog/phan-tich-co-ban')) fails.push(`active chip on phan-tich-co-ban: ${cur}`);
  // live evidence (ev/live-listing/en_blog.json, en_blog_binance.json): EN nav ends with Binance 8 / Bybit 6 and the chip is
  // active on its own page (the LEDGER prose says otherwise; the captured DOM wins)
  for (const u of ['/en/blog/binance', '/en/blog/bybit']) {
    await go(page, u);
    const c = await page.$$eval('.bcb-chip[aria-current="page"]', (a) => a.map((x) => x.getAttribute('href')));
    if (!c.includes(u)) fails.push(`${u}: own chip not active (${c})`);
    if ((await status(u)) !== 200) fails.push(`${u} missing`);
  }
  await page.close();
  return fails;
});

check('blog.list.category-layout', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  const P = (await getJSON('/vi/blog/posts.json')).posts.filter((p) => p.k.includes('kien-thuc'));
  for (const u of ['/vi/blog/kien-thuc', '/vi/blog/kien-thuc/page/2']) {
    await go(page, u);
    const t = await page.evaluate(() => ({ crumb: document.querySelector('.bcb-crumb').textContent.replace(/\s*›\s*/g, ' › ').replace(/\s+/g, ' ').trim(), h2: [...document.querySelectorAll('main h2')].map((h) => h.textContent.trim()), feat: document.querySelectorAll('[data-feat] .bcb-feat').length, rows: document.querySelectorAll('[data-feat] .bcb-row').length, grid: document.querySelectorAll('[data-grid] .bcx-card').length, stats: [...document.querySelectorAll('.bcb-stats span')].map((s) => s.textContent.trim()) }));
    if (!/^Blog › Kiến Thức Cơ Bản/.test(t.crumb)) fails.push(`${u} crumb "${t.crumb}"`);
    if (!t.h2.includes('Tiếp Theo Trong Chuyên Mục') || !t.h2.some((h) => /^Tất Cả Bài Kiến Thức Cơ Bản/.test(h))) fails.push(`${u} sections ${t.h2}`);
    if (t.feat !== 1 || t.rows !== 3 || t.grid !== 6) fails.push(`${u} layout ${t.feat}+${t.rows}+${t.grid}`);
    const newest = P.map((p) => p.d).sort().pop().split('-').reverse().join('.');
    if (t.stats[0] !== `${P.length} bài viết` || t.stats[1] !== `Cập nhật ${newest}`) fails.push(`${u} stats ${t.stats}`);
  }
  await page.close();
  return fails;
});

check('blog.list.author-layout', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  await go(page, '/vi/author/mrdat');
  const t = await page.evaluate(() => ({ crumb: document.querySelector('.bcb-crumb').textContent.replace(/\s*›\s*/g, ' › ').replace(/\s+/g, ' ').trim(), av: !!document.querySelector('.bcb-author-av'), h1: document.querySelector('h1').textContent.trim(), bio: document.querySelector('.bcb-sub').textContent, stats: document.querySelector('.bcb-stats').textContent, topics: document.querySelector('.bcb-author-topics') && document.querySelector('.bcb-author-topics').textContent, h2: [...document.querySelectorAll('main h2')].map((h) => h.textContent.trim()), feat: document.querySelectorAll('[data-feat] .bcb-feat').length, rows: document.querySelectorAll('[data-feat] .bcb-row').length, grid: document.querySelectorAll('[data-grid] .bcx-card').length }));
  if (t.crumb !== 'Blog › Tác Giả › Datji') fails.push(`crumb "${t.crumb}"`);
  if (!t.av || t.h1 !== 'Datji') fails.push(`avatar/h1 ${t.av} ${t.h1}`);
  const n = Number((t.stats.match(/(\d+) bài viết/) || [])[1]);
  if (!/đã viết (\d+) bài trên blog, chủ yếu về [^,]+, [^ ].* và .+\./.test(t.bio) || Number(t.bio.match(/đã viết (\d+)/)[1]) !== n) fails.push(`bio not computed from data: "${t.bio}" vs ${n} posts`);
  if (!/Đội Ngũ BackComTrader/.test(t.stats)) fails.push('team link missing');
  if (!t.topics || !/CHỦ ĐỀ VIẾT NHIỀU/i.test(t.topics)) fails.push('topics box missing');
  const lv = vec('layout.listing').find((v) => v.page === '/vi/author/mrdat').expected;
  if (t.feat !== lv.page1.featured || t.rows !== lv.page1.rows || t.grid !== lv.page1.grid) fails.push(`page1 ${t.feat}+${t.rows}+${t.grid}`);
  await go(page, '/vi/author/mrdat/page/2');
  const g2 = await page.$$eval('[data-grid] .bcx-card', (a) => a.length);
  if (g2 !== lv.page2.grid) fails.push(`page2 grid ${g2}`);
  await page.close();
  return fails;
});

check('blog.list.card', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  await go(page, '/vi/blog?pg=2'); await page.waitForTimeout(400);
  await go(page, '/vi/blog');
  const cards = await page.$$eval('[data-grid] a.bcx-card', (a) => a.map((x) => {
    const img = x.querySelector('img');
    return { href: x.getAttribute('href'), lazy: img.loading, prio: img.getAttribute('fetchpriority'), ratio: img.width / img.height, dot: !!x.querySelector('.bcx-dot[style*="background"]'), date: (x.querySelector('.bcx-card-meta') || {}).textContent, h3: !!x.querySelector('h3'), ex: (x.querySelector('p') || {}).textContent || '', min: (x.querySelector('.bcx-card-min') || {}).textContent || '', clock: !!x.querySelector('.bcx-card-min svg') };
  }));
  cards.forEach((c, i) => {
    if (!/^\/vi\/[a-z0-9-]+$/.test(c.href) || c.lazy !== 'lazy' || c.prio !== 'low' || !near(c.ratio, 16 / 9, 0.02) || !c.dot || !/\d{2}\.\d{2}\.\d{4}/.test(c.date) || !c.h3 || !c.ex || !/^\d+ phút đọc$/.test(c.min.trim()) || !c.clock) fails.push(`card ${i} ${JSON.stringify(c)}`);
  });
  await page.close();
  return fails;
});

check('blog.list.sidebar', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  for (const lang of ['vi', 'en']) {
    await go(page, `/${lang}/blog`);
    const s = await page.evaluate(() => {
      const a = document.querySelector('aside.bcb-side');
      const cta = a.querySelector('[data-track-id="blog_app"]');
      const ad = a.querySelector('a.bcx-ad');
      return { txt: a.textContent.replace(/\s+/g, ' '), cta: cta && cta.getAttribute('href'), ad: ad && ad.getAttribute('data-track-id'), adHref: ad && ad.getAttribute('href'), label: !!a.querySelector('[data-adtip]'), pos: getComputedStyle(a).position, top: getComputedStyle(a).top };
    });
    // DECISIONS "Identity sweep" (2026-12-02): the app lives on our domain, /vi/app and /app
    const app = lang === 'vi' ? '/vi/app/register' : '/app/register';
    if (s.cta !== app) fails.push(`${lang} app CTA ${s.cta}`);
    if (lang === 'vi' && !/Theo Dõi Hoàn Phí Mỗi Ngày/.test(s.txt)) fails.push('app card text');
    if (!/^blog_archive_ad_[abcd]$/.test(s.ad || '') || s.adHref !== EXNESS_SIGNUP) fails.push(`${lang} ad ${s.ad} ${s.adHref}`);
    if (!s.label) fails.push('ad label missing');
    if (s.pos !== 'sticky' || s.top !== '96px') fails.push(`${lang} sidebar position ${s.pos} top ${s.top}`);
  }
  await page.close();
  return fails;
});

check('blog.list.search-results', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  await go(page, '/vi/blog?q=MT5'); await page.waitForSelector('[data-result-line]');
  const r = await page.evaluate(() => ({ t: document.querySelector('[data-list-title]').textContent.trim(), line: document.querySelector('[data-result-line]').textContent, cards: document.querySelectorAll('[data-grid] .bcx-card').length, feat: document.querySelectorAll('[data-feat] a').length, can: document.querySelector('link[rel=canonical]').href, robots: document.querySelector('meta[name=robots]').content }));
  if (r.t !== 'Kết Quả Tìm Kiếm' || !/^Kết quả cho “MT5” — \d+ bài viết$/.test(r.line) || r.cards !== 9 || r.feat) fails.push(`results view ${JSON.stringify(r)}`);
  if (r.can !== `${ORIGIN}/vi/blog` || !/^index, follow/.test(r.robots)) fails.push(`seo ${r.can} ${r.robots}`);
  await go(page, '/vi/blog?q=%3Cscript%3E'); await page.waitForSelector('[data-result-line]');
  const e = await page.evaluate(() => ({ line: document.querySelector('[data-result-line]').textContent, empty: (document.querySelector('.bcb-empty') || {}).textContent, pager: document.querySelector('[data-pager]').innerHTML.trim(), injected: !!document.querySelector('main script:not([type])') }));
  if (e.line !== 'Kết quả cho “<script>” — 0 bài viết' || e.empty !== 'Không tìm thấy bài viết nào cho từ khoá này.' || e.pager || e.injected) fails.push(`empty state ${JSON.stringify(e)}`);
  await go(page, '/en/blog?q=zzzxqv'); await page.waitForSelector('[data-result-line]');
  const en = await page.evaluate(() => [document.querySelector('[data-result-line]').textContent, (document.querySelector('.bcb-empty') || {}).textContent]);
  if (en[0] !== 'Results for “zzzxqv” — 0 articles' || en[1] !== 'No articles found for this keyword.') fails.push(`EN empty ${en}`);
  await page.close();
  return fails;
});

// walk every result page of a search through the UI and return [{href, date}]
async function searchAll(page, lang, q) {
  await go(page, `/${lang}/blog?q=${encodeURIComponent(q)}`);
  await page.waitForSelector('[data-result-line]', { timeout: 8000 });
  const line = await page.textContent('[data-result-line]');
  const total = Number(line.match(/—\s*(\d+)/)[1]);
  const out = [];
  for (let pg = 1; pg <= Math.ceil(total / 9); pg++) {
    if (pg > 1) { await go(page, `/${lang}/blog?q=${encodeURIComponent(q)}&pg=${pg}`); await page.waitForSelector('[data-result-line]'); }
    out.push(...await page.$$eval('[data-grid] a.bcx-card', (a) => a.map((x) => ({ href: x.getAttribute('href'), date: x.querySelector('.bcx-card-meta').textContent.match(/(\d{2})\.(\d{2})\.(\d{4})/).slice(1).reverse().join('-') }))));
  }
  return { line, total, list: out };
}

// Independent reference of the documented rules over src/data posts: trimmed, case/diacritics-insensitive, whitespace terms
// ANDed as substrings of title or content (title + description + summary + body without the top-brokers carousel + FAQ +
// headings + tags); title matches first, each group by publish date desc (ties: listing order).
const foldR = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const plainR = (h) => String(h || '').replace(/<aside data-block="top-brokers"[\s\S]*?<\/aside>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#8217;|&rsquo;/g, '’').replace(/&#8211;|&ndash;/g, '–').replace(/&#8220;|&#8221;/g, '"').replace(/&#\d+;/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const decR = (s) => String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const REF = {};
async function refSearch(lang, q) {
  if (!REF[lang]) {
    const order = (await getJSON(`/${lang}/blog/posts.json`)).posts.map((p) => p.s);
    const dir = path.join(ROOT, 'src/data', lang, 'posts');
    REF[lang] = order.map((slug, i) => {
      const p = JSON.parse(fs.readFileSync(path.join(dir, slug + '.json'), 'utf8'));
      return { href: `/${lang}/${slug}`, i, d: p.published, t: foldR(decR(p.title)), b: foldR([p.description, p.summary, plainR(p.html), ...p.faq.map((x) => x.q + ' ' + x.a), ...p.toc.map((x) => x.text), ...p.tags].map(decR).join(' ')) };
    });
  }
  const terms = foldR(q).trim().split(/\s+/).filter(Boolean);
  const has = (h) => terms.every((t) => h.includes(t));
  const by = (a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : a.i - b.i);
  const A = REF[lang].filter((p) => has(p.t)).sort(by), Bx = REF[lang].filter((p) => !has(p.t) && has(p.t + ' ' + p.b)).sort(by);
  return A.concat(Bx);
}

check('blog.search.algorithm', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [], notes = [];
  let absErr = 0, srcTotal = 0;
  for (const v of vec('search.totals')) {
    const { line, total, list } = await searchAll(page, v.inputs.lang, v.inputs.q);
    if (list.length !== total) fails.push(`${v.id}: header says ${total}, pages list ${list.length}`);
    const hdr = v.expected.header.replace(/— \d+/, `— ${total}`);
    if (line !== hdr) fails.push(`${v.id}: header "${line}"`);
    const ref = (await refSearch(v.inputs.lang, v.inputs.q)).map((x) => x.href);
    if (JSON.stringify(ref) !== JSON.stringify(list.map((x) => x.href))) fails.push(`${v.id}: UI result list differs from the reference rules (${list.length} vs ${ref.length})`);
    if ((v.expected.emptyText != null) !== (total === 0) && v.expected.total === 0) notes.push(`${v.inputs.q}: source empty, local ${total}`);
    const old = list.filter((x) => x.date <= SEARCH_CUTOFF).length;
    absErr += Math.abs(old - v.expected.total); srcTotal += v.expected.total;
    if (old !== v.expected.total) notes.push(`${v.inputs.q}: ${old}/${v.expected.total}`);
  }
  console.log(`       search vs source totals on the shared (<= ${SEARCH_CUTOFF}) corpus: ${(100 * absErr / srcTotal).toFixed(1)}% abs deviation [${notes.join('; ')}]`);
  if (absErr / srcTotal > 0.1) fails.push(`search totals deviate ${(100 * absErr / srcTotal).toFixed(1)}% from the source on the shared corpus`);
  // equivalences (1)-(2)
  const eq = [['hoàn phí', 'hoan phi', 'HOÀN PHÍ', 'phí hoàn'], ['trade quỹ', 'quỹ trade'], ['MT5', 'mt5']];
  for (const g of eq) {
    const totals = [];
    for (const q of g) { await go(page, `/vi/blog?q=${encodeURIComponent(q)}`); await page.waitForSelector('[data-result-line]'); totals.push(Number((await page.textContent('[data-result-line]')).match(/—\s*(\d+)/)[1])); }
    if (new Set(totals).size !== 1) fails.push(`not equivalent: ${g.join(' / ')} -> ${totals}`);
  }
  // ranking (4): title matches first, each group newest first; order vs the source on the shared (<= cutoff) corpus
  for (const v of vec('search.order')) {
    const { list } = await searchAll(page, v.inputs.lang, v.inputs.q);
    // ranking rule on the hits both sides share: same relative order as the source
    const exp = v.expected.orderedHrefs, got = list.map((x) => x.href).filter((h) => exp.includes(h));
    const expShared = exp.filter((h) => got.includes(h));
    const firstDiff = expShared.findIndex((h, i) => got[i] !== h);
    if (firstDiff >= 0) fails.push(`${v.id}: order differs at #${firstDiff + 1}: ${got[firstDiff]} vs ${expShared[firstDiff]}`);
    if (expShared.length < exp.length * 0.9) fails.push(`${v.id}: only ${expShared.length}/${exp.length} source hits found`);
  }
  // (5) deviation by decision: posts newer than the source cutoff are searchable
  const s = await searchAll(page, 'vi', 'sideway');
  if (!s.list.some((x) => x.href.startsWith('/vi/sideway-la-gi'))) fails.push('newest posts are not indexed (sideway)');
  await page.close();
  return fails;
});

check('blog.list.seo', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  const head = () => page.evaluate(() => ({ can: (document.querySelector('link[rel=canonical]') || {}).href, hl: Object.fromEntries([...document.querySelectorAll('link[rel=alternate][hreflang]')].map((l) => [l.hreflang, l.href.replace('https://backcomtrader.vn', '')])), robots: (document.querySelector('meta[name=robots]') || {}).content, prev: !!document.querySelector('link[rel=prev],link[rel=next]') }));
  const ROB = 'index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1';
  const cases = [
    ['/vi/blog', '/vi/blog', { vi: '/vi/blog', en: '/en/blog', 'x-default': '/en/blog' }],
    ['/vi/blog?pg=2', '/vi/blog?pg=2', { vi: '/vi/blog?pg=2', en: '/en/blog', 'x-default': '/en/blog' }],
    ['/vi/blog?pg=abc', '/vi/blog', null],
    ['/vi/blog?q=MT5', '/vi/blog', null],
    ['/vi/blog/kien-thuc', '/vi/blog/kien-thuc', { vi: '/vi/blog/kien-thuc', en: '/en/blog/knowledge', 'x-default': '/en/blog/knowledge' }],
    ['/en/blog/knowledge', '/en/blog/knowledge', { vi: '/vi/blog/kien-thuc', en: '/en/blog/knowledge', 'x-default': '/en/blog/knowledge' }],
    ['/vi/blog/kien-thuc/page/2', '/vi/blog/kien-thuc/page/2', null],
    ['/vi/blog/kien-thuc?pg=2', '/vi/blog/kien-thuc', null],
    ['/vi/blog/kien-thuc?thi-truong=crypto', '/vi/blog/kien-thuc', null],
    ['/vi/author/mrdat', '/vi/author/mrdat', { vi: '/vi/author/mrdat', en: '/en/author/mrdat', 'x-default': '/en/author/mrdat' }],
    ['/vi/author/mrdat/page/2', '/vi/author/mrdat/page/2', null],
  ];
  for (const [u, canon, hl] of cases) {
    await go(page, u); await page.waitForTimeout(400);
    const h = await head();
    if (h.can !== ORIGIN + canon) fails.push(`${u}: canonical ${h.can}`);
    const srt = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
    if (hl && srt(h.hl) !== srt(hl)) fails.push(`${u}: hreflang ${JSON.stringify(h.hl)}`);
    if (Object.keys(h.hl).some((k) => !['vi', 'en', 'x-default'].includes(k))) fails.push(`${u}: extra hreflang`);
    if (h.robots !== ROB) fails.push(`${u}: robots "${h.robots}"`);
    if (h.prev) fails.push(`${u}: rel prev/next present`);
  }
  await page.close();
  return fails;
});

// ---------------- C. Article template
const GDP = '/vi/gdp-la-gi-gdp-my-anh-huong-thi-truong';
const EXP = '/vi/expectancy-la-gi-trong-trading-cong-thuc';

check('blog.post.header', async ({ ctx, ctx390 }) => {
  const fails = [];
  const page = await ctx.newPage();
  await go(page, GDP);
  const h = await page.evaluate(() => {
    const top = document.querySelector('header#bc-post-top');
    const crumbs = [...top.querySelectorAll('.bcp-crumbs a')].map((a) => [a.textContent.trim(), a.getAttribute('href')]);
    return { crumbs, h1: top.querySelector('h1').textContent.trim(), author: top.querySelector('.bcp-byline-name a').getAttribute('href'), meta: top.querySelector('.bcp-byline-date').textContent.replace(/\s*·\s*/g, ' · ').replace(/\s+/g, ' ').trim(), rate: [...top.querySelectorAll('.bcp-rate')].map((r) => [r.querySelector('.peek-rating').style.getPropertyValue('--pr-size'), getComputedStyle(r.closest('.bcp-meta-act,.bcp-meta-m')).display]), share: !!top.querySelector('.bcp-share') };
  });
  if (JSON.stringify(h.crumbs) !== JSON.stringify([['Trang Chủ', '/vi'], ['Phân Tích Cơ Bản', '/vi/blog/phan-tich-co-ban']])) fails.push(`crumbs ${JSON.stringify(h.crumbs)}`);
  if (!/^GDP Là Gì\?/.test(h.h1) || h.author !== '/vi/author/bermouth') fails.push(`h1/author ${h.h1} ${h.author}`);
  if (h.meta !== 'Đăng 25/08/2026 · Cập nhật 10/09/2026 · 14 phút đọc') fails.push(`meta "${h.meta}"`);
  if (JSON.stringify(h.rate) !== JSON.stringify([['16px', 'flex'], ['20px', 'none']]) || !h.share) fails.push(`header ratings ${JSON.stringify(h.rate)}`);
  const s = await page.evaluate(() => ({ sum: (document.querySelector('.bcp-summary .bcp-kicker') || {}).textContent, sumUp: document.querySelector('.bcp-summary .bcp-kicker') && getComputedStyle(document.querySelector('.bcp-summary .bcp-kicker')).textTransform, cover: !!document.querySelector('figure[data-bc-zoom] img') }));
  if (!/tóm tắt/i.test(s.sum || '') || s.sumUp !== 'uppercase' || !s.cover) fails.push(`summary/cover ${JSON.stringify(s)}`);
  // editorial-account post: "Ban Biên Tập BackComTrader" + "Người Duyệt: Nam Anh" (DECISIONS "Owners" 2026-12-02: the jack profile is Nam Anh)
  await go(page, EXP);
  const ed = await page.evaluate(() => document.querySelector('header#bc-post-top .bcp-byline-txt').textContent.replace(/\s+/g, ' '));
  const rv = await page.$eval('header#bc-post-top .bcp-byline-sub a[href="/vi/author/jack"]', (a) => a.textContent).catch(() => '');
  if (!/Ban Biên Tập BackComTrader/.test(ed) || !/Người Duyệt:/.test(ed) || rv !== 'Nam Anh') fails.push(`editorial byline "${ed}"`);
  await page.close();
  const m = await ctx390.newPage();
  await go(m, GDP);
  const mob = await m.evaluate(() => [...document.querySelectorAll('header#bc-post-top .bcp-rate')].map((r) => r.getBoundingClientRect().width > 0));
  if (JSON.stringify(mob) !== '[false,true]') fails.push(`mobile header rating visibility ${mob}`);
  await m.close();
  return fails;
});

check('blog.post.toc-desktop', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  await go(page, EXP);
  const t = await page.evaluate(() => {
    const a = document.querySelector('.bcp-toc-col');
    return { w: a.getBoundingClientRect().width, vis: getComputedStyle(a).display, title: a.querySelector('.bcp-kicker').textContent.trim(), up: getComputedStyle(a.querySelector('.bcp-kicker')).textTransform, pct: !!a.querySelector('[data-read-pct]'), fill: !!a.querySelector('[data-read-fill]'), secs: a.querySelectorAll('li.bc-toc-sec > a.bc-toc-h[data-tocl]').length, top: a.querySelector('.bcp-toc-top').getAttribute('href'), topTxt: a.querySelector('.bcp-toc-top').textContent.trim(), cap: getComputedStyle(a.querySelector('a.bc-toc-h')).textTransform };
  });
  if (!near(t.w, 228, 2) || t.vis === 'none' || t.title !== 'Mục Lục' || t.up !== 'uppercase' || !t.pct || !t.fill || !t.secs || t.top !== '#bc-post-top' || t.topTxt !== 'Lên đầu bài' || t.cap !== 'capitalize') fails.push(JSON.stringify(t));
  // sub-lists only expanded for the active section
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 3)); await page.waitForTimeout(500);
  const sub = await page.evaluate(() => [...document.querySelectorAll('.bc-toc-sec')].filter((s) => s.querySelector('.bc-toc-sub')).map((s) => [!!s.querySelector('.is-on'), getComputedStyle(s.querySelector('.bc-toc-sub')).display]));
  if (sub.some(([on, disp]) => (on ? disp === 'none' : disp !== 'none'))) fails.push(`sub-list display ${JSON.stringify(sub)}`);
  await page.close();
  return fails;
});

// expected active TOC id after each programmatic jump: IntersectionObserver delivers entries for every target whose
// intersection with the band [15%, 30%] of the viewport changed; setActive runs for each newly intersecting one in
// document order, so the last of them wins; nothing changes when no target newly intersects.
async function spyRun(page, ys) {
  return page.evaluate(async (ys) => {
    const links = [...document.querySelectorAll('a[data-tocl]')];
    const ids = [...new Set(links.map((a) => decodeURIComponent(a.hash.slice(1))))];
    const els = ids.map((id) => document.getElementById(id)).filter(Boolean);
    els.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    const band = () => [0.15 * innerHeight, 0.3 * innerHeight];
    const inter = () => { const [t, b] = band(); return new Set(els.filter((e) => { const r = e.getBoundingClientRect(); return r.bottom >= t && r.top <= b && r.height + r.width > 0; }).map((e) => e.id)); };
    const wait = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 120))));
    const jump = (y) => window.scrollTo({ top: y, left: 0, behavior: 'instant' });
    jump(0); await wait();
    let prev = inter(), expected = [...prev].pop() || null;
    const out = [];
    for (const y of ys) {
      jump(y); await wait(); await wait();
      const now = inter();
      const fresh = els.filter((e) => now.has(e.id) && !prev.has(e.id)).map((e) => e.id);
      if (fresh.length) expected = fresh[fresh.length - 1];
      prev = now;
      const on = document.querySelector('a[data-tocl].is-on');
      const bar = document.querySelector('[data-toc-open]');
      out.push({ y, expected, got: on ? decodeURIComponent(on.hash.slice(1)) : null, bar: bar ? bar.textContent.replace(/\s+/g, ' ').trim() : null });
    }
    return out;
  }, ys);
}

check('blog.post.toc-spy', async ({ ctx, ctx390 }) => {
  const fails = [];
  for (const [c, vw] of [[ctx, 1440], [ctx390, 390]]) {
    const page = await c.newPage();
    await go(page, EXP);
    const ys = vec('toc.spy').filter((v) => v.inputs.viewport.width === vw).map((v) => v.inputs.scrollY);
    const r = await spyRun(page, ys.length ? ys : [1391, 3000, 5000, 7760]);
    r.forEach((x) => { if (x.expected !== x.got) fails.push(`${vw}px y=${x.y}: active ${x.got} != ${x.expected}`); });
    // mobile bar "Mục Lục · i/N" follows the active section
    if (vw === 390) {
      const groups = await page.$eval('[data-toc-sheet]', (d) => JSON.parse(d.getAttribute('data-toc-groups')).map((g) => g.split(' ')));
      r.forEach((x) => { if (!x.got) return; const i = groups.findIndex((g) => g.includes(x.got)) + 1; if (!x.bar.startsWith(`Mục Lục · ${i}/${groups.length}`)) fails.push(`bar "${x.bar.slice(0, 30)}" != ${i}/${groups.length}`); });
    }
    await page.close();
  }
  return fails;
});

check('blog.post.reading-progress', async ({ ctx, ctx390 }) => {
  const fails = [];
  for (const [c, vw] of [[ctx, 1440], [ctx390, 390]]) {
    const page = await c.newPage();
    await go(page, EXP);
    const init = await page.$eval('[data-read-left]', (e) => e.textContent);
    if (init !== 'còn khoảng 14 phút') fails.push(`${vw}: initial "${init}"`);
    for (const v of vec('reading.progress').filter((x) => x.inputs.viewport.width === vw)) {
      const r = await page.evaluate(async (y) => {
        window.scrollTo({ top: y, left: 0, behavior: 'instant' });
        await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(res, 60))));
        const a = document.getElementById('bc-article').getBoundingClientRect();
        const L = a.height - 0.6 * innerHeight, c = L <= 0 ? 1 : Math.min(1, Math.max(0, -a.top / L));
        return { c, pct: [...document.querySelectorAll('[data-read-pct]')].map((e) => e.textContent), left: document.querySelector('[data-read-left]').textContent, bar: document.querySelector('[data-read-bar]').style.transform, min: Number(document.getElementById('bc-article').dataset.readMinutes) };
      }, v.inputs.scrollY);
      const pct = Math.round(100 * r.c) + '%', left = `còn khoảng ${Math.max(1, Math.ceil(r.min * (1 - r.c)))} phút`;
      const sx = Number((r.bar.match(/scaleX\(([\d.e-]+)\)/) || [])[1]);
      if (r.pct.some((p) => p !== pct) || r.left !== left || !near(sx, r.c, 0.011)) fails.push(`${v.id}: ${r.pct[0]}/${r.left}/${r.bar} != ${pct}/${left}`);
    }
    await page.close();
  }
  return fails;
});

check('blog.post.toc-mobile', async ({ ctx390 }) => {
  const page = await ctx390.newPage();
  const fails = [];
  await go(page, GDP);
  const b = await page.evaluate(() => { const n = document.querySelector('[data-tocbar]'); const btn = n.querySelector('button'); return { vis: getComputedStyle(n).display !== 'none', aria: n.getAttribute('aria-label'), pop: btn.getAttribute('aria-haspopup'), txt: btn.textContent.replace(/\s+/g, ' ').trim(), pos: getComputedStyle(n).position, fill: !!btn.querySelector('[data-read-fill]') }; });
  if (!b.vis || b.aria !== 'Mục lục' || b.pop !== 'dialog' || !/^Mục Lục · 1\/\d+/.test(b.txt) || b.pos !== 'sticky' || !b.fill) fails.push(`bar ${JSON.stringify(b)}`);
  await page.click('[data-toc-open]');
  const s = await page.evaluate(() => { const d = document.querySelector('dialog[data-toc-sheet]'); return { open: d.open, lab: d.getAttribute('aria-labelledby'), meta: d.querySelector('.bcp-sheet-meta').textContent.replace(/\s+/g, ' ').trim(), close: d.querySelector('[data-toc-close]').getAttribute('aria-label') }; });
  if (!s.open || s.lab !== 'bc-toc-sheet-title' || !/^Đã đọc \d+% · còn khoảng \d+ phút$/.test(s.meta) || s.close !== 'Đóng') fails.push(`sheet ${JSON.stringify(s)}`);
  const third = await page.$eval('dialog[data-toc-sheet] .bcp-sheet-a[data-toc-i="2"]', (a) => a.getAttribute('href'));
  await page.click('dialog[data-toc-sheet] .bcp-sheet-a[data-toc-i="2"]'); await page.waitForTimeout(300);
  if (!page.url().endsWith(third) || await page.$eval('dialog[data-toc-sheet]', (d) => d.open)) fails.push(`link #3 -> ${page.url()} (sheet still open?)`);
  if (third !== '#bao_cao_gdp_my_ai_cong_bo_khi_nao') fails.push(`3rd section ${third}`);
  await page.click('[data-toc-open]');
  await page.mouse.click(5, 5); await page.waitForTimeout(200);
  if (await page.$eval('dialog[data-toc-sheet]', (d) => d.open)) fails.push('backdrop click did not close');
  await page.click('[data-toc-open]'); await page.click('[data-toc-close]');
  if (await page.$eval('dialog[data-toc-sheet]', (d) => d.open)) fails.push('close button did not close');
  await page.close();
  return fails;
});

const SAMPLE = [...new Set(vec('embeds.inventory').map((v) => v.page))];
check('blog.post.headings', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  for (const u of SAMPLE) {
    await go(page, u, 'domcontentloaded');
    const miss = await page.evaluate(() => [...document.querySelectorAll('a[data-tocl]')].map((a) => decodeURIComponent(a.hash.slice(1))).filter((id) => !document.getElementById(id)));
    const post = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data', u.split('/')[1], 'posts', u.split('/')[2] + '.json'), 'utf8'));
    const ids = await page.$$eval('a[data-tocl]', (a) => [...new Set(a.map((x) => decodeURIComponent(x.hash.slice(1))))]);
    if (miss.length) fails.push(`${u}: unresolved ${miss.slice(0, 3)}`);
    if (JSON.stringify(ids) !== JSON.stringify(post.toc.map((t) => t.id))) fails.push(`${u}: TOC ids differ from post JSON`);
  }
  await page.close();
  return fails;
});

check('blog.post.faq', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  await go(page, GDP);
  const f = await page.evaluate(() => [...document.querySelectorAll('.bcbf details.bcbf-i')].map((d) => [d.getAttribute('name'), d.open, !!d.querySelector('summary h3'), !!d.querySelector('.bcbf-a')]));
  if (!f.length || f.some((x) => x[0] !== 'bcbf' || !x[2] || !x[3]) || !f[0][1] || f.slice(1).some((x) => x[1])) fails.push(`markup ${JSON.stringify(f)}`);
  await page.click('.bcbf details.bcbf-i:nth-of-type(2) > summary'); await page.waitForTimeout(150);
  const st = await page.$$eval('.bcbf details.bcbf-i', (d) => d.map((x) => x.open));
  if (!st[1] || st[0]) fails.push(`exclusive toggle ${st}`);
  const ld = await page.$$eval('script[type="application/ld+json"]', (s) => s.map((x) => JSON.parse(x.textContent)));
  const faq = ld.flatMap((b) => b['@graph'] || [b]).find((n) => n['@type'] === 'FAQPage');
  if (!faq || faq.mainEntity.length !== f.length) fails.push('FAQPage JSON-LD missing or count differs');
  const tr = await page.$eval('.bcbf-i > summary', (s) => getComputedStyle(s).transitionDuration);
  void tr;
  await page.close();
  return fails;
});

check('blog.post.tables', async ({ ctx390 }) => {
  const page = await ctx390.newPage();
  const fails = [];
  await go(page, GDP);
  const t = await page.evaluate(() => [...document.querySelectorAll('.bct-tw')].map((w) => ({ t2: !!w.querySelector('table.bct-t2'), cols: w.querySelector('tr').children.length, after: getComputedStyle(w, '::after').content, minw: getComputedStyle(w.querySelector('td,th')).minWidth })));
  if (!t.length) fails.push('no .bct-tw tables');
  t.forEach((x, i) => {
    if (!x.t2) fails.push(`table ${i} no .bct-t2`);
    const want = x.cols >= 3 ? '"Vuốt ngang để xem đủ bảng →"' : 'none';
    if (x.after !== want) fails.push(`table ${i} (${x.cols} cols) ::after ${x.after}`);
    if (x.minw !== '136px') fails.push(`table ${i} cell min-width ${x.minw}`);
  });
  await go(page, '/en/exness-trading-fees');
  const en = await page.evaluate(() => [...document.querySelectorAll('.bct-tw')].filter((w) => w.querySelector('tr').children.length >= 3).map((w) => getComputedStyle(w, '::after').content));
  if (!en.length || en.some((c) => c !== '"Swipe to see the full table →"')) fails.push(`EN hint ${en}`);
  await page.close();
  return fails;
});

check('blog.post.image-zoom', async ({ ctx, ctxTouch }) => {
  const fails = [];
  const page = await ctx.newPage();
  await go(page, GDP);
  await page.evaluate(() => window.scrollTo(0, 0));
  const z = await page.evaluate(() => [...document.querySelectorAll('#bc-article img')].filter((i) => getComputedStyle(i).cursor === 'zoom-in').length);
  const fv = vec('zoom.flow')[0].expected;
  if (z < 2) fails.push(`only ${z} zoomable images`);
  const imgs = await page.$$('#bc-article img');
  const zoomable = [];
  for (const h of imgs) if (await h.evaluate((i) => getComputedStyle(i).cursor === 'zoom-in')) zoomable.push(h);
  await zoomable[1].scrollIntoViewIfNeeded(); await zoomable[1].click();
  await page.waitForTimeout(200);
  const o = await page.evaluate(() => ({ open: document.querySelector('dialog[data-zoom]').open, cnt: document.querySelector('.bcz-count').textContent, ov: document.documentElement.style.overflow, btns: [...document.querySelectorAll('dialog[data-zoom] button')].map((b) => b.getAttribute('aria-label')) }));
  if (!o.open || o.cnt !== `2 / ${z}` || o.ov !== fv.htmlOverflowWhileOpen || JSON.stringify(o.btns) !== JSON.stringify(fv.closeButtons)) fails.push(`open ${JSON.stringify(o)}`);
  await page.keyboard.press('ArrowRight');
  if ((await page.textContent('.bcz-count')) !== `3 / ${z}`) fails.push(`ArrowRight -> ${await page.textContent('.bcz-count')}`);
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
  if ((await page.textContent('.bcz-count')) !== `${z} / ${z}`) fails.push(`wrap-around -> ${await page.textContent('.bcz-count')}`);
  // zoom width = min(max(2w, natural), 3w)
  await page.waitForFunction(() => document.querySelector('.bcz-img').complete && document.querySelector('.bcz-img').naturalWidth > 0);
  const zr = await page.evaluate(() => { const b = document.querySelector('.bcz-img'); const r = b.getBoundingClientRect(); return { w: r.width, nat: b.naturalWidth, x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.click(zr.x, zr.y); await page.waitForTimeout(150);
  const zw = await page.$eval('.bcz-img', (b) => parseFloat(b.style.width));
  const want = Math.min(Math.max(2 * zr.w, zr.nat), 3 * zr.w);
  if (!near(zw, want, 1)) fails.push(`zoom width ${zw} != ${want}`);
  for (const v of vec('zoom.width')) { const w = Math.min(Math.max(2 * v.inputs.renderedWidth, v.inputs.naturalWidth), 3 * v.inputs.renderedWidth); if (Math.round(w) !== v.expected.zoomedWidth) fails.push(`${v.id}: ${w}`); }
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  if (await page.$eval('dialog[data-zoom]', (d) => d.open) || (await page.evaluate(() => document.documentElement.style.overflow))) fails.push('Escape did not close / restore overflow');
  // backdrop click closes; linked non-image anchors are not zoomable
  await zoomable[0].scrollIntoViewIfNeeded(); await zoomable[0].click(); await page.waitForTimeout(100);
  await page.mouse.click(10, 450); await page.waitForTimeout(100);
  if (await page.$eval('dialog[data-zoom]', (d) => d.open)) fails.push('backdrop click did not close');
  await page.close();
  // swipe vectors (touch) + prev/next hidden < 640
  const t = await ctxTouch.newPage();
  await go(t, GDP);
  const n = await t.evaluate(() => [...document.querySelectorAll('#bc-article img')].filter((i) => getComputedStyle(i).cursor === 'zoom-in').length);
  for (const v of vec('zoom.swipe')) {
    await t.evaluate(() => { if (document.querySelector('dialog[data-zoom]').open) document.querySelector('dialog[data-zoom]').close(); });
    const imgs2 = [];
    for (const h of await t.$$('#bc-article img')) if (await h.evaluate((i) => getComputedStyle(i).cursor === 'zoom-in')) imgs2.push(h);
    await imgs2[1].scrollIntoViewIfNeeded(); await imgs2[1].tap(); await t.waitForTimeout(150);
    const res = await t.evaluate(({ dx, dy }) => {
      const dlg = document.querySelector('dialog[data-zoom]');
      const mk = (x, y) => new Touch({ identifier: 1, target: dlg, clientX: x, clientY: y });
      dlg.dispatchEvent(new TouchEvent('touchstart', { touches: [mk(200, 300)], changedTouches: [mk(200, 300)], bubbles: true }));
      dlg.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [mk(200 + dx, 300 + dy)], bubbles: true }));
      return document.querySelector('.bcz-count').textContent;
    }, v.inputs);
    const exp = v.expected.action === 'next' ? `3 / ${n}` : v.expected.action === 'prev' ? `1 / ${n}` : `2 / ${n}`;
    if (res !== exp) fails.push(`${v.id}: ${res} != ${exp}`);
  }
  const hid = await t.evaluate(() => [...document.querySelectorAll('.bcz-prev,.bcz-next')].map((b) => getComputedStyle(b).display));
  if (hid.some((x) => x !== 'none')) fails.push(`prev/next visible on mobile ${hid}`);
  await t.close();
  return fails;
});

check('blog.post.feedback-share', async ({ browser }) => {
  const fails = [];
  const ctx = await newCtx(browser, { permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(() => { try { Object.defineProperty(Navigator.prototype, 'share', { value: undefined, configurable: true }); } catch (e) { } });
  const page = await ctx.newPage();
  await go(page, EXP);
  const v = vec('share.urls')[0];
  const sec = await page.evaluate(() => { const s = document.querySelector('section#bc-feedback'); const a = [...s.querySelectorAll('.bcp-share a')]; return { aria: s.getAttribute('aria-label'), links: a.map((x) => [x.getAttribute('aria-label'), x.href, x.target, x.rel]), copy: s.querySelector('[data-copy]').getAttribute('aria-label'), status: !!s.querySelector('[role=status].sr-only'), share: s.textContent.includes('Chia sẻ') }; });
  if (sec.aria !== 'Bài viết có hữu ích không?' || !sec.share || sec.copy !== 'Sao chép link' || !sec.status) fails.push(`section ${JSON.stringify(sec).slice(0, 200)}`);
  const want = { Facebook: own(v.expected.facebook), Telegram: own(v.expected.telegram), X: own(v.expected.x) };
  for (const [lab, href, tgt, rel] of sec.links) if (want[lab] !== href || tgt !== '_blank' || !/noopener/.test(rel)) fails.push(`${lab}: ${href}`);
  await page.click('section#bc-feedback [data-copy]');
  await page.waitForTimeout(150);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  const st = await page.$eval('section#bc-feedback [role=status]', (s) => s.textContent);
  const cls = await page.$eval('section#bc-feedback [data-copy]', (b) => b.classList.contains('is-copied'));
  if (clip !== ORIGIN + EXP || st !== 'Đã sao chép' || !cls) fails.push(`copy -> "${clip}" status "${st}" copied=${cls}`);
  await page.waitForTimeout(1300);
  if (!(await page.$eval('section#bc-feedback [data-copy]', (b) => b.classList.contains('is-copied')))) fails.push('copied state reverted before 1600ms');
  await page.waitForTimeout(400);
  if (await page.$eval('section#bc-feedback [data-copy]', (b) => b.classList.contains('is-copied'))) fails.push('copied state did not revert after 1600ms');
  await page.close(); await ctx.close();
  // header BlogShareButton (mobile): navigator.share when available
  const c2 = await newCtx(browser, { viewport: { width: 390, height: 844 } });
  await c2.addInitScript(() => { window.__shared = null; Object.defineProperty(Navigator.prototype, 'share', { value: function (d) { window.__shared = d; return Promise.resolve(); }, configurable: true }); });
  const m = await c2.newPage(); await go(m, EXP); await m.click('.bcp-sharebtn');
  const sh = await m.evaluate(() => window.__shared);
  if (!sh || sh.url !== ORIGIN + EXP || !sh.title) fails.push(`navigator.share ${JSON.stringify(sh)}`);
  await c2.close();
  return fails;
});

check('blog.post.author-box', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  await go(page, GDP);
  const a = await page.evaluate(() => { const b = document.querySelector('aside[aria-label="Về Tác Giả"]'); return b && { k: b.querySelector('.bcp-abox-k').textContent, up: getComputedStyle(b.querySelector('.bcp-abox-k')).textTransform, av: b.querySelector('.bcp-abox-av').getBoundingClientRect().width, name: b.querySelector('.bcp-abox-name').textContent.trim(), role: (b.querySelector('.bcp-abox-role') || {}).textContent, bio: (b.querySelector('.bcp-abox-bio') || {}).textContent, more: b.querySelector('.bcp-abox-more a').getAttribute('href') }; });
  const count = (await getJSON('/vi/blog/posts.json')).posts.filter((p) => p.au === 'bermouth').length;
  if (!a || a.k !== 'Về Tác Giả' || a.up !== 'uppercase' || !near(a.av, 64, 1) || a.name !== 'Bermouth' || a.role !== 'Cộng Tác Viên Nội Dung Tại BackComTrader' /* DECISIONS "Owners": Bermouth is a contributor, not CPO */ || a.more !== '/vi/author/bermouth') fails.push(JSON.stringify(a));
  const m = (a && a.bio || '').match(/đã viết (\d+) bài trên blog, chủ yếu về (.+)\./);
  if (!m || Number(m[1]) !== count) fails.push(`bio count ${m && m[1]} != ${count} (data)`);
  await go(page, EXP);
  const rev = await page.$eval('aside[aria-label="Về Tác Giả"] .bcp-abox-rev', (r) => ({ t: r.textContent.replace(/\s+/g, ' '), av: r.querySelector('img').getBoundingClientRect().width })).catch(() => null);
  if (!rev || !/Người Duyệt Nam Anh/.test(rev.t) /* DECISIONS "Owners" */ || !near(rev.av, 40, 1)) fails.push(`reviewer block ${JSON.stringify(rev)}`);
  await page.close();
  return fails;
});

check('blog.post.disclaimer', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  await go(page, GDP);
  const vis = () => page.evaluate(() => { const s = document.querySelector('.bcp-disc summary'); return [...s.querySelectorAll('span')].filter((x) => getComputedStyle(x).display !== 'none').map((x) => x.textContent).join(''); });
  const link = await page.$eval('.bcp-disc-head a', (a) => [a.textContent.trim(), a.getAttribute('href')]);
  if (link[0] !== 'Đọc đầy đủ →' || link[1] !== '/vi/risk-disclaimer') fails.push(`link ${link}`);
  if ((await status(link[1])) !== 200) fails.push(`${link[1]} not built`);
  if ((await vis()) !== 'Xem thêm') fails.push(`closed summary "${await vis()}"`);
  await page.click('.bcp-disc summary');
  if ((await vis()) !== 'Thu gọn') fails.push(`open summary "${await vis()}"`);
  await page.close();
  return fails;
});

check('blog.post.community', async ({ ctx, ctx390 }) => {
  const fails = [];
  const page = await ctx.newPage();
  await go(page, GDP);
  const c = await page.evaluate(() => { const s = document.querySelector('.bcp-com'); return { h: s.querySelector('h3').textContent.replace(/\s+/g, ' ').trim(), btns: [...s.querySelectorAll('.bcp-com-btn')].map((a) => [a.textContent.trim(), a.getAttribute('href')]), soc: [...s.querySelectorAll('.bcp-com-soc a')].map((a) => a.getAttribute('aria-label')), mascot: getComputedStyle(s.querySelector('.bcp-com-mascot')).cursor, app: getComputedStyle(document.querySelector('.bcp-app--inline')).display }; });
  if (c.h !== 'Tham Gia Cộng Đồng BackComTrader' || JSON.stringify(c.btns) !== JSON.stringify([['Tham Gia Kênh Telegram', 'https://t.me/backcomtradervn']])) fails.push(JSON.stringify(c)); // DECISIONS "Socials": the old site's invite channels are not ours
  // docs/DECISIONS.md "Socials" (2026-12-02): our Facebook, YouTube and Telegram; the old X / TikTok handles are not ours
  for (const s of ['Facebook', 'YouTube', 'Telegram']) if (!c.soc.includes(s)) fails.push(`social ${s} missing`);
  for (const s of ['X', 'TikTok']) if (c.soc.includes(s)) fails.push(`old social ${s} still shown`);
  if (c.mascot === 'zoom-in') fails.push('mascot is zoomable');
  if (c.app !== 'none') fails.push('inline app card visible at 1440');
  await page.close();
  const m = await ctx390.newPage(); await go(m, GDP);
  if ((await m.$eval('.bcp-app--inline', (e) => getComputedStyle(e).display)) === 'none') fails.push('inline app card hidden < 1280');
  await m.close();
  return fails;
});

check('blog.post.related', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  for (const v of vec('related.rule')) {
    await go(page, v.page, 'domcontentloaded');
    const r = await page.evaluate(() => { const s = document.querySelector('section[aria-labelledby="bc-related-title"]'); return { h: s.querySelector('h2#bc-related-title').textContent, all: s.querySelector('.bcp-rel-all').getAttribute('href'), cards: [...s.querySelectorAll('.bcp-rel-grid > a')].map((a) => a.getAttribute('href')), meta: s.querySelector('.bcx-card-meta').textContent.replace(/\s*·\s*/g, ' · ').replace(/\s+/g, ' ').trim() }; });
    const lang = v.page.split('/')[1];
    if (r.h !== (lang === 'vi' ? 'Bài Viết Liên Quan' : 'Related Posts') || r.all !== `/${lang}/blog`) fails.push(`${v.page}: head ${r.h} ${r.all}`);
    if (JSON.stringify(r.cards) !== JSON.stringify(v.expected.related)) fails.push(`${v.page}: ${r.cards.join(',')}`);
    if (!/· \d{2}\/\d{2}\/\d{4}$/.test(r.meta)) fails.push(`${v.page}: card meta "${r.meta}"`);
  }
  await page.close();
  return fails;
});

check('blog.post.sidebar', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  await go(page, GDP);
  const s = await page.evaluate(() => { const a = document.querySelector('aside.bcp-side'); return { w: a.getBoundingClientRect().width, app: a.querySelector('[data-track-id="blog_post_app"]') && a.querySelector('[data-track-id="blog_post_app"]').textContent.trim(), list: [...a.querySelectorAll('.bcp-sbro li a')].map((x) => [x.querySelector('.bcp-sbro-n').textContent, x.querySelector('.bcp-sbro-r').textContent.trim(), x.href]), title: a.querySelector('.bcp-sbro-t').textContent.trim(), ad: (a.querySelector('.bcp-side-sticky a.bcx-ad') || {}).dataset, sticky: getComputedStyle(a.querySelector('.bcp-side-sticky')).position, txt: a.textContent }; });
  if (!near(s.w, 260, 1) || s.app !== 'Mở BackComTrader App' || s.title !== 'Sàn Forex Uy Tín' || s.list.length !== 3) // 4 -> 3: Exness, XM, Vantage only (docs/DECISIONS.md "Supported brokers" (2026-12-02)) fails.push(JSON.stringify(s).slice(0, 300));
  for (const [n, r, href] of s.list) {
    const slug = n.toLowerCase();
    if (slug === 'exness' ? href !== EXNESS_SIGNUP : !href.endsWith(`utm_source=web-vi&utm_medium=blog_post_brokers&utm_campaign=broker-${slug}`)) fails.push(`${n} href ${href}`);
    if (/\d\.\d\s*\/\s*5|★/.test(r) || !/hoa hồng IB|\/ lot/.test(r)) fails.push(`${n}: "${r}" (self-scored rating must be replaced by the rebate offer)`);
  }
  if (!s.ad || !/^blog_post_ad_[abcd]$/.test(s.ad.trackId) || s.sticky !== 'sticky') fails.push(`ad ${JSON.stringify(s.ad)} ${s.sticky}`);
  await page.close();
  return fails;
});

check('blog.post.jsonld', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  for (const u of SAMPLE) {
    await go(page, u, 'domcontentloaded');
    const r = await page.evaluate(() => ({ ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent)), hl: [...document.querySelectorAll('link[rel=alternate][hreflang]')].map((l) => l.hreflang), faq: document.querySelectorAll('.bcbf details').length }));
    if (r.ld.length !== 1 || !r.ld[0]['@graph']) { fails.push(`${u}: ${r.ld.length} JSON-LD blocks`); continue; }
    const types = new Set();
    const walk = (o) => { if (Array.isArray(o)) return o.forEach(walk); if (o && typeof o === 'object') { [].concat(o['@type'] || []).forEach((t) => types.add(t)); Object.values(o).forEach(walk); } };
    walk(r.ld[0]['@graph']);
    for (const t of ['Organization', 'WebSite', 'ImageObject', 'BreadcrumbList', 'WebPage', 'BlogPosting']) if (!types.has(t)) fails.push(`${u}: no ${t}`);
    if (!types.has('Person') && !types.has('Organization')) fails.push(`${u}: no author node`);
    if ((r.faq > 0) !== types.has('FAQPage')) fails.push(`${u}: FAQPage ${types.has('FAQPage')} with ${r.faq} FAQ items`);
    for (const bad of ['Review', 'Rating', 'AggregateRating']) if (types.has(bad)) fails.push(`${u}: ${bad} present`);
    if (r.hl.some((l) => !['vi', 'en', 'x-default'].includes(l)) || !r.hl.includes('x-default')) fails.push(`${u}: hreflang ${r.hl}`);
  }
  await page.close();
  return fails;
});

check('blog.post.legacy-kk', async ({ ctx }) => {
  const page = await ctx.newPage();
  await go(page, '/en/access-broker-sites-with-1-1-1-1-app');
  const n = await page.$$eval('.kk-star-ratings', (k) => k.filter((x) => x.getBoundingClientRect().height > 0).length);
  await page.close();
  return n ? [`${n} visible kk-star blocks`] : [];
});

// ---------------- D. Post rating
async function ratingPage(browser, url, { mock, ls = {}, vw = 1440 } = {}) {
  const ctx = await newCtx(browser, { viewport: { width: vw, height: 900 } });
  const log = { get: [], post: [] };
  await ctx.route('**/api/post-rating**', (r) => {
    const req = r.request();
    if (req.method() === 'POST') { log.post.push({ body: JSON.parse(req.postData() || '{}'), ct: req.headers()['content-type'] }); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mock && mock.post ? mock.post : { success: true, data: { count: 1, sum: 4 } }) }); }
    log.get.push({ url: req.url().replace(BASE, ''), cache: req.headers()['cache-control'] || '' });
    if (!mock || !mock.get) return r.fulfill({ status: 404, contentType: 'text/html', body: 'not found' });
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mock.get) });
  });
  await ctx.addInitScript((ls) => { if (!sessionStorage.__init) { sessionStorage.__init = 1; for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v); } window.__ev = []; window.addEventListener('bc-rate', (e) => window.__ev.push(e.detail)); }, ls);
  const page = await ctx.newPage();
  await go(page, url); await page.waitForTimeout(250);
  return { ctx, page, log };
}
const rateState = (page) => page.$$eval('.bcp-rate', (b) => b.map((x) => ({ text: x.querySelector('.bcp-rate-txt').textContent, lit: x.querySelectorAll('.peek-rating__glyph[data-lit="true"]').length, compact: x.dataset.compact === '1', checked: [...x.querySelectorAll('[role=radio]')].map((r) => r.getAttribute('aria-checked')).indexOf('true') + 1 })));

check('blog.rating.render-condition', async ({ browser }) => {
  const fails = [];
  let r = await ratingPage(browser, GDP);
  const n = (await rateState(r.page)).length;
  if (n !== 3) fails.push(`gdp: ${n} widgets`);
  await r.ctx.close();
  r = await ratingPage(browser, EXP);
  const n2 = (await rateState(r.page)).length, fb = await r.page.$eval('#bc-feedback .bcp-feedback-q', (p) => p.textContent);
  const fv = vec('rating.fetch').find((v) => v.page === EXP).expected;
  if (n2 !== fv.starsRendered || r.log.get.length !== fv.getRequests || fb !== fv.feedbackText) fails.push(`expectancy: ${n2} widgets, ${r.log.get.length} GET, "${fb}"`);
  await r.ctx.close();
  return fails;
});

// Ratings task (docs/DECISIONS.md): real post votes stay but are labelled as reader votes; the captured texts are mapped.
const RV = (t) => String(t).replace(/(\d) lượt$/, '$1 lượt bình chọn của độc giả').replace(/(\d) votes$/, '$1 reader votes').replace('Chưa có đánh giá', 'Chưa có bình chọn của độc giả').replace('No ratings yet', 'No reader votes yet');
check('blog.rating.fetch', async ({ browser }) => {
  const fails = [];
  const fv = vec('rating.fetch').find((v) => v.page === GDP).expected;
  let r = await ratingPage(browser, GDP, { mock: { get: { success: true, data: { count: 2, sum: 9 } } } });
  if (r.log.get.length !== fv.getRequests || r.log.get[0].url !== fv.url) fails.push(`GET ${JSON.stringify(r.log.get)}`);
  const st = await rateState(r.page);
  if (st.some((x) => x.text !== RV('4.6/5 · 5 lượt'))) fails.push(`merged text ${st.map((x) => x.text)}`);
  await r.ctx.close();
  // vectors (rating.display) through the real widget with mocked live data + localStorage own vote
  for (const v of vec('rating.display')) {
    const i = v.inputs;
    // pick a page whose server record matches the vector's score/count
    const pages = { '4.7|3': GDP, '5|1': '/vi/backcom-1-lot-btc-exness', '0|0': i.lang === 'en' ? '/en/exness-trading-fees' : null };
    const url = pages[`${i.score}|${i.count}`];
    if (!url) { if (VERBOSE) console.log(`       skip ${v.id} (no page with that record)`); continue; }
    const pth = new URL(BASE + url).pathname;
    const get = i.liveResponse || (i.live ? { success: true, data: i.live } : null);
    r = await ratingPage(browser, url.replace('/en/', i.lang === 'en' ? '/en/' : '/vi/'), { mock: { get }, ls: i.ownVote ? { ['bc_rate_' + pth]: String(i.ownVote) } : {} });
    const s = (await rateState(r.page)).find((x) => (i.compact === false || i.showNone === false ? !x.compact : x.compact));
    if (!s) fails.push(`${v.id}: widget not found`);
    else {
      const pl = url.split('/')[1];
      const want = pl === i.lang ? v.expected.text : pl === 'vi' ? v.expected.text.replace('votes', 'lượt').replace('No ratings yet', 'Chưa có đánh giá') : v.expected.text.replace('lượt', 'votes').replace('Chưa có đánh giá', 'No ratings yet');
      if (s.text !== RV(want)) fails.push(`${v.id}: text "${s.text}" != "${want}"`);
      if (v.expected.litStars != null && s.lit !== v.expected.litStars) fails.push(`${v.id}: lit ${s.lit} != ${v.expected.litStars}`);
    }
    await r.ctx.close();
  }
  // offline fallback: no backend -> server score shown read-only, no error
  r = await ratingPage(browser, GDP);
  if ((await rateState(r.page)).some((x) => x.compact && x.text !== RV('4.7/5 · 3 lượt'))) fails.push('offline fallback text');
  await r.ctx.close();
  return fails;
});

check('blog.rating.vote', async ({ browser }) => {
  const fails = [];
  const v1 = vec('rating.vote')[0];
  let r = await ratingPage(browser, GDP, { mock: { get: { success: true, data: { count: 0, sum: 0 } }, post: { success: true, data: { count: 1, sum: 4 } } } });
  await r.page.click('#bc-feedback .peek-rating__star[data-v="4"]');
  await r.page.waitForTimeout(300);
  const ls = await r.page.evaluate(() => ({ ...localStorage }));
  const key = 'bc_rate_' + v1.inputs.path;
  if (ls[key] !== '4' || !/^[0-9a-f]{32}$/.test(ls.bc_voter || '')) fails.push(`localStorage ${JSON.stringify(ls)}`);
  const p = r.log.post[0];
  if (!p || p.ct !== 'application/json' || JSON.stringify(p.body) !== JSON.stringify({ path: v1.inputs.path, stars: 4, voter: ls.bc_voter })) fails.push(`POST ${JSON.stringify(p)}`);
  const ev = await r.page.evaluate(() => window.__ev);
  if (!ev.length || ev[0].key !== key || ev[0].v !== 4 || !ev.some((e) => e.live && e.live.count === 1)) fails.push(`events ${JSON.stringify(ev)}`);
  const st = await rateState(r.page);
  if (st.some((x) => x.lit !== 4) || st.some((x) => x.text !== RV('4.5/5 · 4 lượt'))) fails.push(`sync ${JSON.stringify(st)}`);
  // second tab: storage event syncs the own vote
  const p2 = await r.ctx.newPage(); await go(p2, GDP);
  await r.page.click('#bc-feedback .peek-rating__star[data-v="2"]'); await p2.waitForTimeout(300);
  if ((await rateState(p2)).some((x) => x.checked !== 2)) fails.push('cross-tab storage sync failed');
  // same star again -> clear (0), removeItem
  await r.page.click('#bc-feedback .peek-rating__star[data-v="2"]'); await r.page.waitForTimeout(200);
  const ls2 = await r.page.evaluate((k) => localStorage.getItem(k), key);
  if (ls2 !== null || r.log.post[r.log.post.length - 1].body.stars !== 0) fails.push(`clear: ls=${ls2} stars=${r.log.post[r.log.post.length - 1].body.stars}`);
  await r.ctx.close();
  // invalid stored voter is replaced
  r = await ratingPage(browser, GDP, { ls: { bc_voter: 'short' } });
  await r.page.click('#bc-feedback .peek-rating__star[data-v="3"]'); await r.page.waitForTimeout(200);
  const vo = await r.page.evaluate(() => localStorage.getItem('bc_voter'));
  if (!/^[0-9a-f]{32}$/.test(vo)) fails.push(`voter not replaced: ${vo}`);
  await r.ctx.close();
  return fails;
});

check('blog.rating.widget', async ({ browser }) => {
  const fails = [];
  const r = await ratingPage(browser, GDP);
  const w = await r.page.evaluate(() => { const g = document.querySelector('#bc-feedback [role=radiogroup]'); return { aria: g.getAttribute('aria-label'), radios: [...g.querySelectorAll('[role=radio]')].map((x) => [x.getAttribute('aria-label'), x.tabIndex]) }; });
  const labels = ['Tệ', 'Chưa tốt', 'Ổn', 'Hay', 'Rất hay'];
  if (w.aria !== 'Đánh giá bài viết' || JSON.stringify(w.radios.map((x) => x[0])) !== JSON.stringify(labels.map((l, i) => `${i + 1} of 5, ${l}`)) || w.radios.filter((x) => x[1] === 0).length !== 1) fails.push(JSON.stringify(w));
  await r.page.hover('#bc-feedback .peek-rating__star[data-v="3"]');
  const tip = await r.page.$eval('#bc-feedback .peek-rating__tip', (t) => [t.textContent, t.dataset.show]);
  if (tip[0] !== 'Ổn' || tip[1] !== 'true') fails.push(`hover tooltip ${tip}`);
  await r.page.mouse.move(0, 0);
  await r.page.focus('#bc-feedback .peek-rating__star[data-v="1"]');
  const own = () => r.page.$eval('#bc-feedback', (s) => [...s.querySelectorAll('[role=radio]')].map((x) => x.getAttribute('aria-checked')).indexOf('true') + 1);
  await r.page.keyboard.press('ArrowRight'); if ((await own()) !== 1) fails.push(`ArrowRight from 0 -> ${await own()}`);
  await r.page.keyboard.press('End'); if ((await own()) !== 5) fails.push(`End -> ${await own()}`);
  await r.page.keyboard.press('ArrowLeft'); if ((await own()) !== 4) fails.push(`ArrowLeft -> ${await own()}`);
  await r.page.keyboard.press('Home'); if ((await own()) !== 1) fails.push(`Home -> ${await own()}`);
  await r.page.keyboard.press('Backspace'); if ((await own()) !== 0) fails.push(`Backspace -> ${await own()}`);
  const focusOk = await r.page.evaluate(() => document.activeElement && document.activeElement.getAttribute('role') === 'radio' && document.activeElement.tabIndex === 0);
  if (!focusOk) fails.push('roving focus lost');
  // WAAPI pop (scale 1 -> 1.3 -> 1, 300ms) on commit, skipped under reduced motion
  await r.page.evaluate(() => { window.__anim = []; const o = Element.prototype.animate; Element.prototype.animate = function (k, t) { window.__anim.push(t); return o.call(this, k, t); }; });
  await r.page.click('#bc-feedback .peek-rating__star[data-v="5"]');
  const an = await r.page.evaluate(() => window.__anim);
  if (!an.length || an[0].duration !== 300 || an[0].easing !== 'cubic-bezier(0.23, 1, 0.32, 1)') fails.push(`pop ${JSON.stringify(an)}`);
  await r.ctx.close();
  return fails;
});

check('blog.api.post-rating-cors', async () => {
  const fails = [];
  const api = await import(pathToFileURL(path.join(ROOT, 'src/api/blog-rating.mjs')).href);
  const store = api.memoryStore();
  for (const v of vec('api.post-rating')) {
    const r = api.handlePostRating({ method: v.inputs.method, query: v.inputs.query }, store);
    if (r.status !== v.expected.status || JSON.stringify(r.json) !== JSON.stringify(v.expected.json) || r.headers['content-type'] !== 'application/json' || r.headers['cache-control'] !== 'no-store') fails.push(`${v.id}: ${r.status} ${JSON.stringify(r.json)}`);
  }
  const o = api.handlePostRating({ method: 'OPTIONS' }, store);
  if (o.status !== 204 || o.headers.allow !== 'GET, HEAD, OPTIONS, POST') fails.push(`OPTIONS ${o.status}`);
  const voter = 'a'.repeat(32);
  let p = api.handlePostRating({ method: 'POST', body: { path: '/vi/x', stars: 4, voter } }, store);
  if (JSON.stringify(p.json.data) !== '{"count":1,"sum":4}') fails.push(`POST vote ${JSON.stringify(p.json)}`);
  p = api.handlePostRating({ method: 'POST', body: { path: '/vi/x', stars: 0, voter } }, store);
  if (JSON.stringify(p.json.data) !== '{"count":0,"sum":0}') fails.push(`POST clear ${JSON.stringify(p.json)}`);
  if (!fs.existsSync(path.join(ROOT, 'src/api/blog.md'))) fails.push('src/api/blog.md missing');
  return fails;
});

// ---------------- E. Embedded blocks
check('blog.embed.inventory', async ({ ctx }) => {
  const SUP = await import(pathToFileURL(path.join(ROOT, 'src/config/brokers.mjs')).href);
  const page = await ctx.newPage();
  const fails = [];
  for (const v of vec('embeds.inventory')) {
    await go(page, v.page, 'domcontentloaded');
    const g = await page.evaluate(() => {
      const body = document.querySelector('[data-bc-blog-body]');
      const ds = body.dataset;
      return {
        bodyFlags: { bcBlogBody: ds.bcBlogBody, bcBlogCta: ds.bcBlogCta, bcBlogChecker: ds.bcBlogChecker, bcBlogTcx: ds.bcBlogTcx },
        cta: body.querySelectorAll('[data-bc-blog="cta"]').length, checker: body.querySelectorAll('[data-bc-blog="checker"]').length, checkerLocked: body.querySelectorAll('[data-checker-locked]').length,
        faqItems: body.querySelectorAll('.bcbf details').length, faqOpen: body.querySelectorAll('.bcbf details[open]').length, tables: body.querySelectorAll('.bct-article table').length,
        blockquotes: body.querySelectorAll('.bct-article blockquote').length, iframes: body.querySelectorAll('.bct-article iframe').length,
        tcx: [...body.querySelectorAll('[data-bc-tcx]')].map((a) => `${a.querySelectorAll('[data-tcx-card]').length}:${a.getAttribute('aria-label')}`),
        wpButtons: body.querySelectorAll('.wp-block-buttons').length, tocLinks: document.querySelectorAll('.bcp-toc a[data-tocl]').length,
        readMinutes: Number(document.getElementById('bc-article').dataset.readMinutes), ratingWidgets: document.querySelectorAll('.bcp-rate').length,
        relatedCards: document.querySelectorAll('.bcp-rel-grid > a').length,
      };
    });
    // docs/DECISIONS.md "Supported brokers" (2026-12-02): the top-brokers carousel keeps only the supported
    // brokers (8 -> 3 cards); the captured vectors predate the decision, so their card counts are capped here
    const exp = { ...v.expected, tcx: (v.expected.tcx || []).map((x) => x.replace(/^(\d+):/, (m, n) => `${Math.min(Number(n), SUP.SUPPORTED.length)}:`)) };
    // ... and the broker CTA boxes of hidden brokers (HFM, IC Markets, EC Markets) are removed from the body
    const [, vl, vs] = v.page.split('/');
    const src = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data', vl, 'posts', `${vs}.json`), 'utf8')).html;
    const hiddenCta = [...src.matchAll(/<aside data-block="broker-cta"[^>]*data-broker="([^"]*)"/g)].filter((m) => SUP.venueOf(m[1]) && !SUP.isSupported(m[1])).length;
    if (hiddenCta && typeof exp.cta === 'number') { exp.cta -= hiddenCta; exp.bodyFlags = { ...exp.bodyFlags, bcBlogCta: String(Number(exp.bodyFlags.bcBlogCta) - hiddenCta) }; }
    const diffs = Object.keys(g).filter((k) => JSON.stringify(g[k]) !== JSON.stringify(exp[k])).map((k) => `${k} ${JSON.stringify(g[k])}!=${JSON.stringify(exp[k])}`);
    if (diffs.length) fails.push(`${v.page}: ${diffs.join('; ')}`);
  }
  await page.close();
  return fails;
});

check('blog.embed.tcx', async ({ ctx, browser }) => {
  const fails = [];
  const page = await ctx.newPage();
  await go(page, GDP);
  const t = await page.evaluate(() => { const a = document.querySelector('aside[data-bc-tcx="1"]'); return { cards: a.dataset.bcTcxCards, label: a.getAttribute('aria-label'), badge: a.querySelector('.bcp-tcx-badge').textContent.trim(), btns: [...a.querySelectorAll('.bcp-tcx-nav button')].map((b) => b.getAttribute('aria-label')), list: [...a.querySelectorAll('a[data-tcx-card]')].map((c) => [c.querySelector('.bcp-tcx-name').textContent, c.getAttribute('href'), c.target, c.rel, c.querySelector('.bcp-tcx-label').textContent, c.querySelector('.bcp-tcx-cta').textContent.trim()]), rating: /Điểm đánh giá/.test(a.textContent) }; });
  // docs/DECISIONS.md "Supported brokers" (2026-12-02): only Exness, XM and Vantage (was 8 cards: + HFM, IC Markets, VTMarkets, ECMarkets, Ultima)
  const want = [['Exness', EXNESS_SIGNUP], ['XM', 'https://go.backcom.io/xm'], ['Vantage', 'https://go.backcom.io/vantage']];
  if (t.list.length !== want.length) fails.push(`cards ${t.list.length} != ${want.length}`);
  if (t.cards !== '3' || t.label !== 'Top sàn Forex uy tín 2026' || t.badge !== '★ Đề xuất' || JSON.stringify(t.btns) !== '["Trước","Sau"]') fails.push(`head ${JSON.stringify(t).slice(0, 200)}`);
  // XM / Vantage (DECISIONS "NO backcom.io anywhere"): go.backcom.io/<b> in post data becomes our /vi/go/<b> page (source
  // defaults, or the CI scrub on the deployed build, which may write it absolute on backcomtrader.vn)
  const okHref = (h, w) => h === w || (/go\.backcom\.io\/(xm|vantage)$/.test(w) && new RegExp(`^(?:https://backcomtrader\\.vn|${BASE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})?/vi/go/${w.split('/').pop()}$`).test(h));
  t.list.forEach((c, i) => { if (c[0] !== want[i][0] || !okHref(c[1], want[i][1]) || c[2] !== '_blank' || c[3] !== 'sponsored nofollow noopener' || !c[4] || !/^Đăng ký \(mở tab mới\)$/.test(c[5])) fails.push(`card ${i} ${JSON.stringify(c)}`); });
  if (t.list[1] && t.list[1][4] !== '90% hoa hồng IB') fails.push(`XM label ${t.list[1][4]}`);
  // (the IC Markets '$4 / lot' card is gone with the decision above)
  if (t.rating) fails.push('self-scored "Điểm đánh giá" still shown (replaced by the rebate offer, docs/DECISIONS.md)');
  // scrollBy(dir * 2 * (cardWidth + 11)), smooth unless reduced motion
  const spy = async (p) => { await p.evaluate(() => { window.__sb = []; const o = Element.prototype.scrollBy; Element.prototype.scrollBy = function (a) { window.__sb.push(a); return o.call(this, a); }; }); };
  await spy(page);
  await page.click('aside[data-bc-tcx] [data-next]');
  const cw = await page.$eval('aside[data-bc-tcx] [data-tcx-card]', (c) => c.offsetWidth);
  const sb = await page.evaluate(() => window.__sb);
  if (!sb.length || sb[0].left !== 2 * (cw + 11) || sb[0].behavior !== 'smooth') fails.push(`scrollBy ${JSON.stringify(sb)} (card ${cw})`);
  for (const v of vec('tcx.scroll')) if (2 * (v.inputs.cardWidth + 11) !== v.expected.scrollByLeft) fails.push(v.id);
  await page.close();
  const c2 = await newCtx(browser, { reducedMotion: 'reduce' });
  const p2 = await c2.newPage(); await go(p2, GDP); await spy(p2);
  await p2.click('aside[data-bc-tcx] [data-prev]');
  const sb2 = await p2.evaluate(() => window.__sb);
  if (!sb2.length || sb2[0].behavior !== 'auto' || sb2[0].left >= 0) fails.push(`reduced-motion scrollBy ${JSON.stringify(sb2)}`);
  await c2.close();
  return fails;
});

check('blog.embed.cta', async ({ browser }) => {
  const fails = [];
  for (const v of vec('cta.countdown')) {
    const ctx = await newCtx(browser);
    const page = await ctx.newPage();
    const at = new Date(v.inputs.localNow);
    await page.clock.install({ time: new Date(at.getTime() - 60000) });
    await page.clock.pauseAt(at);
    await go(page, '/vi/so-sanh-san-exness-va-xm');
    const got = await page.$eval('[data-bc-blog="cta"] [role=timer]', (t) => [...t.querySelectorAll('b[data-u]')].map((b) => b.textContent));
    if (JSON.stringify(got) !== JSON.stringify(v.expected.d_h_m_s)) fails.push(`${v.id}: ${got}`);
    if (v.id.endsWith('101530')) {
      await page.clock.runFor(1000);
      const g2 = await page.$eval('[data-bc-blog="cta"] [role=timer] b[data-u="s"]', (b) => b.textContent);
      if (g2 !== '29') fails.push(`tick -> ${g2}`);
    }
    await ctx.close();
  }
  const ctx = await newCtx(browser, { permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(() => { window.__open = []; window.open = function (u, t, f) { window.__open.push([u, t, f]); return null; }; });
  const page = await ctx.newPage();
  await go(page, '/vi/so-sanh-san-exness-va-xm');
  const c = await page.evaluate(() => { const b = document.querySelector('[data-bc-blog="cta"]'); return { broker: b.dataset.broker, logo: b.querySelector('.bcp-cta-logo img').width, code: b.querySelector('.bcp-cta-code b').textContent, title: b.querySelector('.bcp-cta-code').title, timer: b.querySelector('[role=timer]').getAttribute('aria-label'), btn: [b.querySelector('a.bcp-cta-btn').rel, b.querySelector('a.bcp-cta-btn').target, b.querySelector('a.bcp-cta-btn .sr-only').textContent.trim()] }; });
  if (c.broker !== 'Exness' || c.logo !== 72 || c.code !== 'bc1000' || c.title !== 'Sao chép mã & mở link đăng ký' || c.timer !== 'Thời gian còn lại của ưu đãi hôm nay' || c.btn[0] !== 'nofollow noopener sponsored' || c.btn[1] !== '_blank' || c.btn[2] !== '(mở tab mới)') fails.push(JSON.stringify(c));
  await page.click('[data-bc-blog="cta"] .bcp-cta-code');
  await page.waitForTimeout(150);
  const s = await page.evaluate(async () => ({ clip: await navigator.clipboard.readText(), open: window.__open, st: document.querySelector('[data-bc-blog="cta"] [role=status]').textContent, cls: document.querySelector('[data-bc-blog="cta"] .bcp-cta-code').classList.contains('is-copied') }));
  if (s.clip !== 'bc1000' || !s.open.length || s.open[0][1] !== '_blank' || s.open[0][2] !== 'noopener' || s.st !== 'Đã sao chép' || !s.cls) fails.push(`copy ${JSON.stringify(s)}`);
  await page.waitForTimeout(1700);
  if (await page.$eval('[data-bc-blog="cta"] .bcp-cta-code', (b) => b.classList.contains('is-copied'))) fails.push('copied state stuck');
  await ctx.close();
  return fails;
});

check('blog.embed.checker', async ({ browser }) => {
  const fails = [];
  // EN: locked, no request
  {
    const ctx = await newCtx(browser); const page = await ctx.newPage(); let reqs = 0;
    page.on('request', (r) => { if (r.url().includes('/api/checkers/')) reqs++; });
    const lv = vec('checker.lock').find((v) => v.page.startsWith('/en/')).expected;
    await go(page, '/en/exness-trading-fees'); await page.waitForTimeout(400);
    const l = await page.evaluate(() => ({ wrap: !!document.querySelector('[data-checker-locked] > [inert]'), notice: (document.querySelector('[data-checker-locked] .bcp-lock-t') || {}).textContent, btns: [...document.querySelectorAll('[data-checker-locked] .bcp-lock-btns a')].map((a) => [a.textContent, a.dataset.trackId]) }));
    if (!l.wrap || l.notice !== lv.notice || reqs !== lv.checkerRequests || JSON.stringify(l.btns) !== JSON.stringify([['Open BackComTrader App', 'checker_lock_app'], ['Log In', 'checker_lock_login']])) fails.push(`EN locked ${JSON.stringify(l)} reqs=${reqs}`);
    await ctx.close();
  }
  // VI: functional. Mocked /api/checkers/exness/* (never the real backcom.io)
  const run = async (mock, fn) => {
    const ctx = await newCtx(browser); const log = [];
    await ctx.route('**/api/checkers/**', (r) => { const u = r.request().url().replace(BASE, ''); log.push(r.request().method() + ' ' + u); const m = mock(u, r.request()); return m ? r.fulfill({ status: m.status || 200, contentType: 'application/json', body: JSON.stringify(m.json) }) : r.fulfill({ status: 404, contentType: 'text/html', body: '<!doctype html>404' }); });
    const page = await ctx.newPage(); await go(page, '/vi/phi-giao-dich-exness'); await page.waitForTimeout(250);
    try { await fn(page, log); } finally { await ctx.close(); }
  };
  const C = '[data-bc-blog="checker"]';
  const result = (page) => page.$eval(`${C} [data-out] .bcp-ck-res`, (r) => ({ kind: r.dataset.kind, data: r.dataset.result ? JSON.parse(r.dataset.result) : null, text: (r.querySelector('.bcp-ck-msg span:last-child') || r).textContent.replace(/\s+/g, ' ').trim() })).catch(() => null);
  await run((u) => (u.includes('/symbols') ? { json: { groups: [{ key: 'metals', symbols: ['XAUUSD', 'XAGUSD'] }, { key: 'forex', symbols: ['EURUSD'] }] } } : null), async (page, log) => {
    const t = await page.$$eval(`${C} [role=tab]`, (b) => b.map((x) => x.textContent.trim()));
    const lv = vec('checker.lock').find((v) => v.page.startsWith('/vi/')).expected;
    if (JSON.stringify(t) !== JSON.stringify(lv.tabs) || await page.$(`${C} [data-checker-locked]`)) fails.push(`VI tabs ${t}`);
    if (!log.some((x) => x === 'GET /api/checkers/exness/symbols')) fails.push(`no symbols request on mount (${log})`);
    const opts = await page.$$eval(`${C} [data-f="symbol"] option`, (o) => o.map((x) => x.value));
    if (opts.join() !== 'XAUUSD,XAGUSD,EURUSD') fails.push(`symbols from API not applied: ${opts}`);
    await page.click(`${C} [role=tab][data-tab="report"]`);
    if (await page.$eval(`${C} [data-panel="report"]`, (p) => p.hidden)) fails.push('tab switch failed');
    await page.click(`${C} [role=tab][data-tab="calc"]`);
  });
  for (const v of vec('checker.calc')) {
    const i = v.inputs;
    await run((u) => (u.includes('/calc') ? (i.mockResponse ? { json: i.mockResponse } : i.lotsInput === '1' && !i.mockResponse && v.expected.sourceResponse ? { status: v.expected.sourceResponse.status, json: v.expected.sourceResponse.json } : null) : null), async (page, log) => {
      if (i.type) await page.selectOption(`${C} [data-f="type"]`, i.type);
      if (i.symbol) await page.selectOption(`${C} [data-f="symbol"]`, i.symbol);
      await page.fill(`${C} [data-f="lots"]`, '');
      if (i.lotsInput) await page.type(`${C} [data-f="lots"]`, i.lotsInput).catch(() => {});
      await page.evaluate(({ C, val }) => { const el = document.querySelector(`${C} [data-f="lots"]`); if (el.value !== val) { el.type = 'text'; el.value = val; } }, { C, val: i.lotsInput });
      await page.click(`${C} [data-act="calc"]`); await page.waitForTimeout(250);
      const r = await result(page);
      const calcReq = log.filter((x) => x.includes('/calc'));
      if (v.expected.warning) { if (!r || r.text !== v.expected.warning || calcReq.length) fails.push(`${v.id}: ${JSON.stringify(r)} reqs=${calcReq.length}`); return; }
      if (v.expected.message) { if (!r || !r.text.startsWith(v.expected.message)) fails.push(`${v.id}: ${JSON.stringify(r)}`); return; }
      if (!calcReq.length || !calcReq[0].includes(`type=${encodeURIComponent(i.type).replace(/%20/g, '+')}`) || !calcReq[0].includes(`symbol=${i.symbol}`)) fails.push(`${v.id}: request ${calcReq}`);
      for (const k of ['rate', 'total', 'otherMin', 'otherMax', 'otherMinTotal', 'otherMaxTotal', 'gain', 'pct']) if (!r || !near(r.data[k], v.expected[k], 1e-9)) fails.push(`${v.id}: ${k} ${r && r.data[k]} != ${v.expected[k]}`);
    });
  }
  // offline (no backend): error + support channels instead of a dead end
  await run(() => null, async (page) => {
    await page.click(`${C} [data-act="calc"]`); await page.waitForTimeout(300);
    const r = await result(page);
    const sup = await page.$$eval(`${C} .bcp-ck-sup a`, (a) => a.map((x) => x.getAttribute('href')));
    if (!r || r.kind !== 'error' || !sup.length) fails.push(`offline fallback ${JSON.stringify(r)} ${sup}`);
  });
  // validation vectors: account /^\d{6,}$/ after trim, date ranges
  await run((u) => (u.includes('/backcom') ? { json: { linked: false } } : u.includes('/transactions') ? { json: { rows: [] } } : null), async (page, log) => {
    await page.click(`${C} [role=tab][data-tab="backcom"]`);
    for (const [acc, ok] of Object.entries(vec('checker.validate')[0].inputs.cases)) {
      const before = log.length;
      await page.fill(`${C} [data-f="account"]`, acc); await page.click(`${C} [data-act="backcom"]`); await page.waitForTimeout(150);
      const r = await result(page); const sent = log.slice(before).some((x) => x.includes('/backcom?'));
      if (ok !== sent || (!ok && (!r || r.text !== 'Nhập số tài khoản hợp lệ (chỉ chữ số).'))) fails.push(`account "${acc}": sent=${sent} ${r && r.text}`);
      if (ok && (!r || r.kind !== 'notLinked')) fails.push(`account "${acc}" not-linked view ${r && r.kind}`);
    }
    await page.click(`${C} [role=tab][data-tab="report"]`);
    await page.fill(`${C} [data-f="rep-acc"]`, '1234567');
    for (const c of vec('checker.validate')[1].inputs.cases) {
      await page.fill(`${C} [data-f="from"]`, c.from); await page.fill(`${C} [data-f="to"]`, c.to);
      const before = log.length;
      await page.click(`${C} [data-act="report"]`); await page.waitForTimeout(150);
      const r = await result(page); const sent = log.slice(before).some((x) => x.includes('/transactions?'));
      if (c.ok !== sent) fails.push(`range ${c.from}..${c.to}: sent=${sent} ${r && r.text}`);
      if (!c.ok && (!r || r.data.warn !== c.msg)) fails.push(`range ${c.from}..${c.to}: ${JSON.stringify(r && r.data)}`);
    }
  });
  return fails;
});

check('blog.embed.elementor-countdown', async ({ browser }) => {
  const fails = [];
  const U = '/vi/cach-chuyen-ib-doi-tac-exness-de-nhan-hoan-phi';
  const t0 = new Date('2026-12-01T10:00:00');
  for (const v of vec('elementor.countdown')) {
    const ctx = await newCtx(browser); const page = await ctx.newPage();
    await page.clock.install({ time: new Date(t0.getTime() - 60000) });
    await page.clock.pauseAt(t0);
    const pre = {};
    for (const [k, val] of Object.entries(v.inputs.localStorageBefore || {})) pre[k] = val.replace('<now+3600000>', String(t0.getTime() + 3600000));
    await page.addInitScript((pre) => { if (!sessionStorage.__x) { sessionStorage.__x = 1; for (const [k, v] of Object.entries(pre)) localStorage.setItem(k, v); } }, pre);
    await go(page, U);
    const got = await page.$eval('.elementor-element[data-id="e217602"] .elementor-countdown-wrapper', (w) => ['days', 'hours', 'minutes', 'seconds'].map((u) => w.querySelector('.elementor-countdown-' + u).textContent)).catch(() => null);
    if (JSON.stringify(got) !== JSON.stringify(v.expected.display)) fails.push(`${v.id}: ${got}`);
    if (v.expected.localStorageAfter) {
      const ls = await page.evaluate(() => ({ ...localStorage }));
      if (ls['e217602-evergreen_interval'] !== '165540' || Number(ls['e217602-evergreen_due_date']) !== t0.getTime() + 165540000) fails.push(`${v.id}: storage ${JSON.stringify(ls)}`);
    }
    await ctx.close();
  }
  return fails;
});

check('blog.embed.youtube', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  await go(page, '/vi/backcom-1-lot-btc-exness', 'domcontentloaded');
  const y = await page.$$eval('figure.wp-block-embed.wp-block-embed-youtube iframe', (f) => f.map((x) => ({ src: x.src, ratio: x.getBoundingClientRect().width / x.getBoundingClientRect().height })));
  if (!y.length || y.some((x) => !/^https:\/\/www\.youtube-nocookie\.com\/embed\/[\w-]+/.test(x.src) || !near(x.ratio, 16 / 9, 0.02))) fails.push(JSON.stringify(y));
  await page.close();
  return fails;
});

check('blog.embed.wp-buttons', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  await go(page, '/vi/san-forex-spread-thap-chi-phi-giao-dich', 'domcontentloaded');
  const b = await page.$$eval('.wp-block-buttons > .wp-block-button > a', (a) => a.map((x) => [x.textContent.trim(), x.getAttribute('href')]));
  if (!b.length) fails.push('no .wp-block-buttons > .wp-block-button > a');
  await go(page, '/en/exness-trading-fees', 'domcontentloaded');
  const n = await page.$$eval('p.backcom-note-block', (p) => p.map((x) => getComputedStyle(x).borderLeftStyle));
  const want = (fs.readFileSync(path.join(ROOT, 'src/data/en/posts/exness-trading-fees.json'), 'utf8').match(/backcom-note-block/g) || []).length;
  if (n.length < 11 || n.length !== want || n.some((s) => s !== 'solid')) fails.push(`note blocks ${n.length}/${want} ${n[0]}`);
  // lost legacy inline styles restored (line-height:2 lists, resized images)
  await go(page, '/vi/1011-whale-la-ai', 'domcontentloaded');
  const lh = await page.$$eval('.bct-article li[style*="line-height"]', (l) => l.length);
  if (!lh) fails.push('legacy li line-height styles not restored');
  await page.close();
  return fails;
});

// ---------------- F. Ads & tracking
check('blog.ad.banner', async ({ browser }) => {
  const fails = [];
  const R = { a: 0.1, b: 0.3, c: 0.6, d: 0.9 };
  for (const v of vec('ad.variant')) {
    const ctx = await newCtx(browser);
    await ctx.addInitScript((x) => { Math.random = () => x; }, R[v.inputs.random]);
    const page = await ctx.newPage(); await go(page, GDP);
    const a = await page.$eval('.bcp-side a.bcx-ad', (x) => ({ href: x.getAttribute('href'), img: x.querySelector('[data-ad-img]').getAttribute('src'), id: x.dataset.trackId, alt: x.querySelector('[data-ad-img]').alt }));
    if (a.href !== v.expected.href || a.id !== v.expected.dataTrackId || !a.img.endsWith(v.expected.image.split('/').pop().replace(/^(\w)-/, 'ad-exness-$1-')) || a.alt !== 'Exness: hoàn 40% spread qua BackComTrader') fails.push(`${v.id}: ${JSON.stringify(a)}`);
    await ctx.close();
  }
  return fails;
});

check('blog.ad.label', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  await go(page, GDP);
  const S = '.bcp-side [data-adtip]';
  const st = () => page.$eval(S, (b) => [!b.querySelector('[role=tooltip]').hidden, b.querySelector('button').getAttribute('aria-expanded')]);
  const info = await page.$eval(S, (b) => ({ label: b.querySelector('p').textContent, up: getComputedStyle(b.querySelector('p')).textTransform, aria: b.querySelector('button').getAttribute('aria-label'), title: b.querySelector('.bcx-adtip-t').textContent.trim(), body: b.querySelector('.bcx-adtip-b').textContent }));
  if (info.label.toUpperCase() !== 'QUẢNG CÁO' || info.aria !== 'Thông tin về quảng cáo' || info.title !== 'Lưu ý trước khi bấm' || !/^Đây là quảng cáo của sàn đối tác\. BackComTrader là đối tác giới thiệu \(IB\)/.test(info.body)) fails.push(JSON.stringify(info));
  const nos = await page.$eval(`${S} [role=tooltip]`, (t) => t.hasAttribute('data-nosnippet'));
  if (!nos) fails.push('tooltip lacks data-nosnippet');
  await page.hover(`${S} button`); if (!(await st())[0]) fails.push('mouseenter did not open');
  await page.mouse.move(5, 5); await page.waitForTimeout(50); if ((await st())[0]) fails.push('mouseleave did not close');
  await page.click(`${S} button`); if (JSON.stringify(await st()) !== '[true,"true"]') fails.push('click did not open');
  await page.keyboard.press('Escape'); if ((await st())[0]) fails.push('Escape did not close');
  await page.click(`${S} button`); await page.mouse.click(5, 300); if ((await st())[0]) fails.push('outside pointerdown did not close');
  await page.close();
  return fails;
});

check('blog.track.attributes', async ({ ctx }) => {
  const page = await ctx.newPage();
  const fails = [];
  const ids = async () => page.$$eval('[data-track="cta_click"]', (a) => a.map((x) => x.dataset.trackId));
  await go(page, '/vi/blog');
  let got = await ids();
  for (const re of [/^blog_app$/, /^blog_archive_ad_[abcd]$/]) if (!got.some((x) => re.test(x))) fails.push(`listing: no ${re}`);
  await go(page, GDP);
  got = await ids();
  for (const re of [/^blog_post_app$/, /^blog_post_ad_[abcd]$/]) if (!got.some((x) => re.test(x))) fails.push(`article: no ${re}`);
  const foot = ['review_myfxbook_footer', 'review_trustpilot_footer', 'footer'].filter((x) => !got.includes(x));
  if (foot.length && VERBOSE) console.log(`       footer track ids owned by T0 layout, missing: ${foot}`);
  await page.close();
  return fails;
});

// ---------------- G. Responsive & motion
check('blog.resp.breakpoints', async ({ browser }) => {
  const fails = [];
  for (const v of vec('responsive.article')) {
    const ctx = await newCtx(browser, { viewport: { width: v.inputs.viewport, height: 900 } });
    const page = await ctx.newPage(); await go(page, GDP);
    const vis = (s) => `(()=>{const e=document.querySelector('${s}');if(!e)return false;const r=e.getBoundingClientRect();return getComputedStyle(e).display!=='none'&&r.width>0&&r.height>0})()`;
    const g = await page.evaluate(`({leftToc:${vis('.bcp-toc-col')},mobileTocBar:${vis('[data-tocbar]')},rightSidebar:${vis('aside.bcp-side')},carouselButtons:${vis('aside[data-bc-tcx] [data-next]')},horizontalScroll:document.documentElement.scrollWidth>innerWidth,leftW:document.querySelector('.bcp-toc-col').getBoundingClientRect().width,sideW:document.querySelector('aside.bcp-side').getBoundingClientRect().width,artW:document.querySelector('.bcp-col').getBoundingClientRect().width})`);
    for (const k of Object.keys(v.expected)) if (g[k] !== v.expected[k]) fails.push(`${v.inputs.viewport}px ${k}=${g[k]}`);
    if (g.leftToc && !near(g.leftW, 228, 1)) fails.push(`${v.inputs.viewport}px left TOC ${g.leftW}`);
    // Layout v3 (docs/brand/LAYOUT-V3.md §12.8, 2026-12-02): #bc-article now also holds the wide hero, so the reading column
    // is measured on .bcp-col; 1280px = 1216px wrap - 228px TOC - 260px rail - 2 x 48px gaps = 632px (backcom.io: 664px, 40px gaps)
    if (v.inputs.viewport === 1280 && (!near(g.sideW, 260, 1) || !near(g.artW, 632, 2))) fails.push(`1280px side ${g.sideW} article ${g.artW}`);
    await ctx.close();
  }
  return fails;
});

check('blog.resp.listing', async ({ ctx390, ctx }) => {
  const fails = [];
  const m = await ctx390.newPage();
  for (const u of ['/vi/blog', '/vi/blog/kien-thuc', '/vi/author/mrdat', '/vi/blog?q=MT5']) {
    await go(m, u); await m.waitForTimeout(300);
    const r = await m.evaluate(() => { const side = document.querySelector('aside.bcb-side').getBoundingClientRect(); const main = document.querySelector('.bcb-main').getBoundingClientRect(); const xs = new Set([...document.querySelectorAll('[data-grid] .bcx-card')].map((c) => Math.round(c.getBoundingClientRect().left))); const rows = [...document.querySelectorAll('.bcb-chips-row')].map((r) => r.scrollWidth <= r.clientWidth + 1); return { hs: document.documentElement.scrollWidth > innerWidth, below: side.top >= main.bottom - 1, sideW: side.width, cols: xs.size, wrap: rows.every(Boolean) }; });
    if (r.hs || !r.below || !near(r.sideW, 358, 2) || r.cols > 1 || !r.wrap) fails.push(`${u} @390 ${JSON.stringify(r)}`);
  }
  await m.close();
  const d = await ctx.newPage(); await go(d, '/vi/blog');
  const s = await d.$eval('aside.bcb-side', (a) => [a.getBoundingClientRect().width, getComputedStyle(a).position]);
  if (!near(s[0], 300, 1) || s[1] !== 'sticky') fails.push(`1440 sidebar ${s}`);
  await d.close();
  return fails;
});

check('blog.motion.reduced', async ({ browser }) => {
  const fails = [];
  const ctx = await newCtx(browser, { reducedMotion: 'reduce' });
  const page = await ctx.newPage(); await go(page, GDP);
  const r = await page.evaluate(() => ({ faq: getComputedStyle(document.querySelector('.bcbf-i > summary')).transitionDuration, track: getComputedStyle(document.querySelector('.bcp-tcx-track')).scrollBehavior, lift: getComputedStyle(document.querySelector('.peek-rating__lift')).transitionDuration }));
  if (!/^0s(, 0s)*$/.test(r.faq) || r.track !== 'auto' || !/^0s(, 0s)*$/.test(r.lift)) fails.push(JSON.stringify(r));
  await page.evaluate(() => { window.__anim = 0; const o = Element.prototype.animate; Element.prototype.animate = function () { window.__anim++; return o.apply(this, arguments); }; });
  await page.route('**/api/post-rating**', (x) => x.fulfill({ status: 404, body: '' }));
  await page.click('#bc-feedback .peek-rating__star[data-v="4"]');
  if (await page.evaluate(() => window.__anim)) fails.push('rating pop animated under reduced motion');
  await ctx.close();
  return fails;
});

check('blog.global.cdn-trace', async ({ ctx }) => {
  const page = await ctx.newPage(); const hits = [];
  page.on('request', (r) => { if (r.url().includes('/cdn-cgi/trace')) hits.push(r.frame() && r.url()); });
  await go(page, GDP);
  await page.close();
  return hits.length > 1 ? [`${hits.length} /cdn-cgi/trace requests (blog must not duplicate the layout one)`] : [];
});

// extra task requirements
check('task.search-all-posts', async ({ ctx }) => {
  const page = await ctx.newPage(); const fails = [];
  for (const [lang, q, slug] of [['vi', 'expectancy', '/vi/expectancy-la-gi-trong-trading-cong-thuc'], ['en', 'sideways', '/en/sideways-market-forex-spot-range-trade']]) {
    const { list } = await searchAll(page, lang, q);
    if (!list.some((x) => x.href === slug)) fails.push(`${lang} "${q}" misses ${slug}`);
  }
  await page.close();
  return fails;
});

check('task.internal-links', async () => {
  // docs/DECISIONS.md "Supported brokers" (2026-12-02): pages of hidden brokers / exchanges are not built (gone from routes.json); the article module unlinks them
  // at render time (src/pages/blog/_supported.mjs), so the post bodies are checked after that same filter
  const { supportedPostHtml } = await import(pathToFileURL(path.join(ROOT, 'src/pages/blog/_supported.mjs')).href);
  const routes = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/routes.json'), 'utf8')).map((r) => r.path));
  const bad = [];
  for (const lang of ['vi', 'en']) {
    const dir = path.join(ROOT, 'src/data', lang, 'posts');
    for (const f of fs.readdirSync(dir)) {
      const p = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      for (const m of supportedPostHtml(p.html, lang).matchAll(/href="(\/[^"#?]*)/g)) { const h = m[1].replace(/\/$/, '') || '/'; if (!h.startsWith('/assets/') && !routes.has(h) && !/^\/(vi|en)\/(blog|author)\//.test(h)) bad.push(`${lang}/${p.slug} -> ${h}`); }
    }
  }
  return bad;
});

// ------------------------------------------------------------------------------------------------ runner
(async () => {
  const t0 = Date.now();
  const browser = await chromium.launch({ headless: true });
  const ctx = await newCtx(browser);
  const ctx390 = await newCtx(browser, { viewport: { width: 390, height: 844 }, isMobile: false });
  const ctxTouch = await newCtx(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const env = { browser, ctx, ctx390, ctxTouch };
  for (const c of CHECKS) {
    if (ONLY && !ONLY.split(",").some((x) => c.id.includes(x))) continue;
    try {
      const fails = await c.fn(env);
      if (fails && fails.length) rec(c.id, 'FAIL', fails.slice(0, 6).join(' | ') + (fails.length > 6 ? ` (+${fails.length - 6} more)` : ''));
      else rec(c.id, 'PASS');
    } catch (e) { rec(c.id, 'FAIL', 'error: ' + (e && e.message ? e.message.split('\n')[0] : e)); }
  }
  // obligations that cannot be fully automated (verified manually / by screenshot, see report)
  if (!ONLY) for (const [id, why] of [
    ['blog.post.toc-desktop:css-visual', 'active-section highlight colours vs backcom.io screenshot'],
  ]) rec(id, 'MANUAL', why);
  await browser.close();
  const pass = results.filter((r) => r.status === 'PASS').length, fail = results.filter((r) => r.status === 'FAIL').length;
  console.log(`\n${pass} pass, ${fail} fail, ${results.filter((r) => r.status === 'MANUAL').length} manual — ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  fs.writeFileSync(path.join(__dirname, 'parity-blog.last.json'), JSON.stringify(results, null, 1));
  process.exitCode = fail ? 1 : 0;
})();
