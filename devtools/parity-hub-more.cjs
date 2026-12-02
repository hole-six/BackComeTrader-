// Parity suite for the chart hub "Khác" module more-wiki-settings: Wiki, Cài đặt (settings), Bật thông báo (notify).
// Obligations: docs/research/rea/turtle-hub/training-quant-more/LEDGER.md KHC-3…KHC-8, WIKI-1, WIKI-2, BLOG-1, X-1, X-3,
// X-4 (safe storage), X-7 (a11y/touch); test vectors H-1…H-5 (test-vectors.json).
// Run from the project root or devtools/:  node devtools/parity-hub-more.cjs [--node-only]   (server: node scripts/serve.mjs <PORT>)
// PORT defaults to 4391. Build first: MSYS_NO_PATHCONV=1 node build.mjs --only=src/pages/chart
const path = require('path');
const fs = require('fs');
const ROOT = path.join(__dirname, '..');
const BASE = `http://localhost:${process.env.PORT || 4391}`;
const NODE_ONLY = process.argv.includes('--node-only');
const WIKI = require(path.join(ROOT, 'assets/js/pages/hub-wiki.js'));
const SET = require(path.join(ROOT, 'assets/js/pages/hub-settings.js'));
const NOT = require(path.join(ROOT, 'assets/js/pages/hub-notify.js'));
const TV = require(path.join(ROOT, 'docs/research/rea/turtle-hub/training-quant-more/test-vectors.json')).vectors;
const vec = (id) => TV.find((v) => v.id === id);

const results = [];
function check(id, ok, detail) { const r = { id, ok: !!ok, detail: detail == null ? '' : String(detail).slice(0, 300) }; results.push(r); if (process.env.PHM_LIVE) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.id}${r.ok ? '' : '  -> ' + r.detail}`); }
const J = (x) => JSON.stringify(x);

async function nodeChecks() {
  const { pathToFileURL } = require('url');
  const gen = await import(pathToFileURL(path.join(ROOT, 'src/pages/chart/hub-wiki.mjs')).href);
  const push = await import(pathToFileURL(path.join(ROOT, 'server/integrations/hub-push.mjs')).href);
  const rep = await import(pathToFileURL(path.join(ROOT, 'server/integrations/hub-report.mjs')).href);
  const syn = await import(pathToFileURL(path.join(ROOT, 'server/integrations/hub-sync.mjs')).href);

  // ---------------- WIKI-2: data model built from our own content
  let W = null;
  try { W = gen.buildWiki(ROOT); check('WIKI-2 build validates (links, posts, tools, books, VI+EN)', true); } catch (e) { check('WIKI-2 build validates (links, posts, tools, books, VI+EN)', false, e.message); return; }
  const vi = W.vi, en = W.en, slugs = Object.keys(vi.pages);
  check('WIKI-2 same page set in VI and EN', J(slugs.sort()) === J(Object.keys(en.pages).sort()), slugs.length);
  check('WIKI-1 home: >= 80 concepts across >= 10 domains + navigation pages', slugs.filter((s) => vi.pages[s].d !== 'nav').length >= 80 && vi.domains.filter((d) => d.id !== 'nav' && d.n > 0).length >= 10 && vi.pages['start-here'] && vi.pages['how-to-use-wiki'], `${slugs.length} pages, ${vi.domains.length} domains`);
  check('WIKI-1 domain counts equal the pages per domain', vi.domains.every((d) => d.n === slugs.filter((s) => vi.pages[s].d === d.id).length));
  check('WIKI-2 backlinks are the reverse of links', slugs.every((s) => vi.pages[s].bl.every((b) => vi.pages[b].l.includes(s))) && slugs.every((s) => vi.pages[s].l.every((t) => vi.pages[t].bl.includes(s))));
  check('WIKI-2 every page is reachable (has a backlink or is a navigation page)', slugs.every((s) => vi.pages[s].bl.length > 0 || vi.pages[s].d === 'nav'), slugs.filter((s) => !vi.pages[s].bl.length).join(','));
  check('WIKI-2 tag counts match pages', Object.keys(vi.tags).every((t) => vi.tags[t] === slugs.filter((s) => vi.pages[s].tags.includes(t)).length));
  const allText = fs.readdirSync(path.join(ROOT, 'src/data/hub/wiki')).map((f) => fs.readFileSync(path.join(ROOT, 'src/data/hub/wiki', f), 'utf8')).join('\n');
  check('X-1/X-2 wiki content has no reference-product names or URLs', !/turtle|rùa|rua ai|quartz/i.test(allText));
  check('BLOG-1 wiki links into our blog posts and library (both languages)', slugs.some((s) => vi.pages[s].r.length) && slugs.some((s) => en.pages[s].r.length) && slugs.some((s) => vi.pages[s].k.length) && slugs.every((s) => vi.pages[s].r.every((r) => r.h.startsWith('/vi/')) && en.pages[s].r.every((r) => r.h.startsWith('/en/'))));
  check('WIKI tools resolve to our routes or hub tabs', Object.values(vi.tools).every((t) => t.hub || /^\/vi\//.test(t.h)) && Object.values(en.tools).every((t) => t.hub || /^\/en\//.test(t.h)));
  const out = await gen.default();
  check('WIKI generator emits /data/hub/wiki/{vi,en}.json', out.length === 2 && out[0].url === '/data/hub/wiki/vi.json' && JSON.parse(out[1].html).lang === 'en');

  // ---------------- WIKI-1 search, render, graph helpers
  vi.index = WIKI.buildIndex(vi); en.index = WIKI.buildIndex(en);
  check('WIKI fold strips Vietnamese diacritics (đ→d)', WIKI.fold('Rủi ro Đòn bẩy') === 'rui ro don bay');
  const r1 = WIKI.search(vi.index, 'rui ro chay');
  check('WIKI search: accent-free query finds "Rủi ro cháy tài khoản" first', r1[0] && r1[0].slug === 'risk-of-ruin', r1.slice(0, 3).map((x) => x.slug));
  const r2 = WIKI.search(vi.index, 'atr');
  check('WIKI search: title match ranks first ("atr")', r2[0] && r2[0].slug === 'atr', r2.slice(0, 3).map((x) => x.slug));
  const r3 = WIKI.search(en.index, 'fund');
  check('WIKI search: forward (prefix) tokens ("fund" → Funding rate)', r3.some((x) => x.slug === 'funding-rate') && r3[0].slug === 'funding-rate', r3.slice(0, 3).map((x) => x.slug));
  check('WIKI search: every token must match (AND)', WIKI.search(en.index, 'funding zzzz').length === 0);
  check('WIKI search: tag text is searchable ("tâm lý")', WIKI.search(vi.index, 'tam ly').some((x) => vi.pages[x.slug].tags.includes('psychology')));
  const sn = WIKI.snippet('Price makes a new high but CVD does not', ['cvd']);
  check('WIKI snippet highlights the match', sn.text.slice(sn.hl[0][0], sn.hl[0][1]).toLowerCase() === 'cvd', J(sn));
  const html = WIKI.renderBody(['Intro [[atr]] and **bold** `x`', '## Head', '- a', '- b', '$ R = a ÷ b', 'tail'], vi.pages);
  check('WIKI renderBody: links, bold, code, h2 ids, grouped list, formula', /<a class="hw-l" href="\?tab=wiki&amp;w=atr" data-w="atr"/.test(html) && html.includes('<strong>bold</strong>') && html.includes('<code>x</code>') && html.includes('<h2 id="h-0">Head</h2>') && html.includes('<ul><li>a</li><li>b</li></ul>') && html.includes('<div class="hw-f" role="math">'), html);
  check('WIKI renderBody: exponent x^n → superscript', WIKI.renderBody(['0,6^10 ≈ 0,6%'], vi.pages).includes('0,6<sup>10</sup>'));
  check('WIKI renderBody escapes HTML', !WIKI.renderBody(['<img src=x onerror=1>'], vi.pages).includes('<img'));
  check('WIKI toc from "## " blocks', J(WIKI.toc(vi.pages['stop-loss'].b).map((x) => x.id)) === J(['h-0']));
  const g = WIKI.localGraph(vi.pages, 'atr', 1);
  check('WIKI local graph = page + links + backlinks', g.nodes[0] === 'atr' && vi.pages.atr.l.concat(vi.pages.atr.bl).every((s) => g.nodes.includes(s)) && g.edges.every((e) => g.nodes.includes(e[0]) && g.nodes.includes(e[1])), g.nodes.length);
  const p1 = WIKI.layout(WIKI.localGraph(vi.pages, 'rsi', 1), 120), p2 = WIKI.layout(WIKI.localGraph(vi.pages, 'rsi', 1), 120);
  check('WIKI graph layout is deterministic and normalised to [-1, 1]', J(p1) === J(p2) && Object.values(p1).every((p) => Math.abs(p[0]) <= 1.0000001 && Math.abs(p[1]) <= 1.0000001));
  check('WIKI routes: home / page / tag / domain / unknown→home', WIKI.parseRoute('', vi).kind === 'home' && WIKI.parseRoute('rsi', vi).kind === 'page' && WIKI.parseRoute('tag:risk', vi).kind === 'tag' && WIKI.parseRoute('d:macro', vi).kind === 'domain' && WIKI.parseRoute('nope', vi).missing === 'nope');

  // ---------------- KHC-3…KHC-5 notify (H-1…H-3)
  const h1 = vec('H-1'), h2 = vec('H-2'), h3 = vec('H-3');
  check('H-1 legacy liq/whale list → {coin: 250000}', J(NOT.thrMap(h1.input)) === J(h1.expected), J(NOT.thrMap(h1.input)));
  check('H-1 legacy store via normalize() (coins → signal, arrays → map)', J(NOT.normalize({ coins: ['BTC'], liq: ['ETH'], whale: { SOL: 1000000, XRP: 123 } })) === J({ signal: ['BTC'], liq: { ETH: 250000 }, whale: { SOL: 1000000 }, price_alerts: [], indicator_alerts: [], mtf: false, repeat: 0, more: { calendar: false, radar: false, gex: false, calendarCcy: [] } }));
  const pay = NOT.prefsPayload(NOT.normalize(h2.input));
  check('H-2 prefs payload: key only when the tab has a selection; calendar null = all; gex null = on', J(pay) === J(h2.expected), J(pay));
  check('H-2 radar on → radar: null; calendar with currencies → list', J(NOT.prefsPayload(NOT.normalize({ more: { radar: true, calendar: true, calendarCcy: ['USD', 'XXX', 'JPY'] } }))) === J({ mtf: false, repeat: 0, calendar: ['USD', 'JPY'], radar: null }));
  check('H-2 server stub accepts the client payload unchanged', J(push.normalizePrefs({ prefs: pay, price_alerts: [], indicator_alerts: [] }).value.prefs) === J(pay));
  check('H-3 Khác row per state (unsupported → none)', J(h3.input.map((s) => { const m = NOT.menuItem(s); return m && m.vi; })) === J([null, 'Thông báo bị chặn', 'Bật thông báo', 'Thông báo']) && NOT.menuItem('denied').icon === 'belloff');
  check('KHC-3 state machine', NOT.stateOf({ sw: false, push: true, notif: true }) === 'unsupported' && NOT.stateOf({ sw: true, push: true, notif: true, permission: 'denied' }) === 'denied' && NOT.stateOf({ sw: true, push: true, notif: true, permission: 'granted', hasSub: true }) === 'on' && NOT.stateOf({ sw: true, push: true, notif: true, permission: 'default' }) === 'off');
  check('KHC-3 blocked text names our host, not the reference', NOT.blockedText('backcomtrader.vn', 'vi').includes('backcomtrader.vn') && !/turtle/i.test(NOT.blockedText('x', 'vi') + NOT.unsupportedText('vi')));
  const bad = NOT.normalize({ price_alerts: [{ coin: 'BTCUSDT', level: 0, dir: 'above' }, { coin: 'BTCUSDT', level: 5, dir: 'sideways' }, { coin: 'BTCUSDT', level: 5, dir: 'below' }], indicator_alerts: [{ coin: 'X', tf: '3m', kind: 'rsi_level', dir: 'up' }, { coin: 'X', tf: '1h', kind: 'rsi_level', dir: 'up' }], repeat: 9 });
  check('KHC-5 invalid rules dropped on load; repeat clamped 0..2', bad.price_alerts.length === 1 && bad.indicator_alerts.length === 1 && bad.repeat === 2);
  check('KHC-4 empty selection = turn off; tab dots', NOT.isEmpty(NOT.normalize({})) && !NOT.isEmpty(NOT.normalize({ more: { radar: true } })) && NOT.tabHas(NOT.normalize({ whale: { BTC: 500000 } }), 'whale') && !NOT.tabHas(NOT.normalize({}), 'event'));
  check('KHC-4 threshold presets ≥$100K…≥$5M, default ≥$250K', J(NOT.THR.map(NOT.fmtThr)) === J(['≥$100K', '≥$250K', '≥$500K', '≥$1M', '≥$2M', '≥$5M']) && NOT.DEF_THR === 250000);
  check('KHC-4 VAPID key decoding (base64url → bytes)', J(Array.from(NOT.urlB64ToUint8('AQID_-8'))) === J([1, 2, 3, 255, 239]));

  // ---------------- KHC-7 / KHC-8 settings (H-4 is checked in the browser; H-5 storage rule here)
  check('H-5 inverted storage: visible → "0", hidden → "1"; "1" reads as hidden', SET.fabStoreValue(false) === '1' && SET.fabStoreValue(true) === '0' && SET.fabHiddenFromStore('1') === true && SET.fabHiddenFromStore(null) === false);
  const store = { 'bc-theme': 'light', bc_hub_settings_fab_hidden: '1', bc_hub_notif_v1: '{"signal":["BTCUSDT"]}', other_key: 'x' };
  const code = SET.encodeSettings((k) => store[k] || null, 42);
  const dec = SET.decodeSettings(code);
  check('KHC-7 Sync code round-trips only allow-listed keys', dec.ok && J(dec.keys) === J({ 'bc-theme': 'light', bc_hub_settings_fab_hidden: '1', bc_hub_notif_v1: '{"signal":["BTCUSDT"]}' }) && dec.t === 42);
  const evil = 'BCT1.' + Buffer.from(JSON.stringify({ v: 1, t: 1, k: { 'bc-theme': 'pink', bc_chart_v1: '{bad', bc_admin: 'x', bc_hub_tab: 'wiki' } })).toString('base64');
  check('KHC-7 Sync code rejects bad values, malformed JSON and unknown keys', J(SET.decodeSettings(evil).keys) === J({ bc_hub_tab: 'wiki' }) && !SET.decodeSettings('hello').ok);
  check('KHC-7 Sync allow-list identical in client and server stub', J(SET.SYNC_KEYS.map((x) => x[0])) === J(syn.SYNC_KEYS) && J(syn.normalizeSnapshot({ t: 1, k: JSON.parse(Buffer.from(evil.slice(5), 'base64').toString()).k }).value.k) === J({ bc_hub_tab: 'wiki' }));
  check('KHC-8 device-sync labels exist in VI and EN', SET.SYNC_KEYS.every((x) => x[1] && x[2]));
  const rb = SET.reportBody('idea', '  short ', '', {}), rb2 = SET.reportBody('bug', 'The chart froze after switching tabs', 'me@x.y', { url: '/vi/tools/chart' });
  check('KHC-7 feedback: ≥10 chars; client and server validation agree', !rb.ok && rb2.ok && rep.normalizeReport(rb2.value).ok && !rep.normalizeReport({ message: 'short' }).ok && rep.relayText(rep.normalizeReport(rb2.value).value).startsWith('[hub bug]'));
}

async function browserChecks() {
  const { chromium } = require(path.join(ROOT, 'devtools/node_modules/playwright'));
  const browser = await chromium.launch();
  const turtle = [];
  async function page(opts = {}) {
    const ctx = await browser.newContext({ viewport: { width: opts.w || 1440, height: opts.h || 900 }, colorScheme: 'dark' });
    await ctx.addInitScript(([theme, extra]) => {
      try {
        if (!sessionStorage.getItem('phm-init')) { localStorage.clear(); sessionStorage.setItem('phm-init', '1'); if (extra) Object.keys(extra).forEach((k) => localStorage.setItem(k, extra[k])); if (theme) localStorage.setItem('bc-theme', theme); }
        localStorage.setItem('bc_disc_v1', String(Date.now()));
      } catch (e) { /* blocked */ }
    }, [opts.theme || 'dark', opts.ls || null]);
    if (opts.init) await ctx.addInitScript(opts.init);
    ctx.on('request', (r) => { if (/turtletrading/i.test(r.url())) turtle.push(r.url()); });
    ctx.setDefaultTimeout(15000);
    const p = await ctx.newPage();
    p.errors = [];
    p.on('pageerror', (e) => p.errors.push(e.message));
    return p;
  }
  const waitWiki = (p) => p.waitForSelector('.hw-grid', { timeout: 15000 });

  // ---------------- WIKI-1 desktop
  let p = await page();
  await p.goto(`${BASE}/vi/tools/chart?tab=wiki`, { waitUntil: 'load' });
  await waitWiki(p);
  const home = await p.evaluate(() => ({ doms: document.querySelectorAll('.hw-dom').length, navs: document.querySelectorAll('.hw-nav').length, folds: document.querySelectorAll('.hw-fold').length, cols: getComputedStyle(document.querySelector('.hw-grid')).gridTemplateColumns.split(' ').length, more: document.querySelector('#hub-tab-more').classList.contains('is-on') }));
  check('WIKI-1 home: domain cards with counts, navigation pages, explorer tree, three columns', home.doms === 11 && home.navs === 2 && home.folds === 12 && home.cols === 3 && home.more, J(home));
  await p.keyboard.press('Control+k');
  await p.waitForSelector('#hw-search:not([hidden])');
  const fs16 = await p.evaluate(() => getComputedStyle(document.querySelector('#hw-q')).fontSize);
  await p.keyboard.type('rui ro chay');
  await p.waitForTimeout(150);
  const res = await p.evaluate(() => ({ n: document.querySelectorAll('#hw-res [role=option]').length, first: (document.querySelector('#hw-res [role=option] b') || {}).textContent, prev: !!document.querySelector('#hw-prev h2') }));
  check('WIKI-1 search modal (Ctrl K): results + preview, 16 px input (no iOS zoom)', res.n > 0 && /Rủi ro cháy/.test(res.first) && res.prev && fs16 === '16px', J(res) + ' ' + fs16);
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => /w=risk-of-ruin/.test(location.search));
  const pg = await p.evaluate(() => ({ h1: document.querySelector('.hw-page h1').textContent, crumbs: document.querySelectorAll('.hw-crumbs a').length, bl: document.querySelectorAll('#hw-back .hw-bl a').length, on: (document.querySelector('.hw-tree a.is-on') || {}).dataset, visited: JSON.parse(localStorage.getItem('bc_hub_wiki_visited') || '[]') }));
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'dist/data/hub/wiki/vi.json'), 'utf8'));
  check('WIKI-1 page: breadcrumbs, backlinks list, explorer highlight, visited saved', /Rủi ro cháy tài khoản/.test(pg.h1) && pg.crumbs === 2 && pg.bl === data.pages['risk-of-ruin'].bl.length && pg.on && pg.on.w === 'risk-of-ruin' && pg.visited.includes('risk-of-ruin'), J(pg));
  const ink = await p.evaluate(() => { const c = document.querySelector('#hw-graph'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n; });
  check('WIKI-1 local graph is drawn', ink > 200, ink);
  await p.click('.hw-body a.hw-l');
  await p.waitForTimeout(200);
  const afterLink = await p.evaluate(() => new URLSearchParams(location.search).get('w'));
  await p.goBack();
  await p.waitForTimeout(250);
  const afterBack = await p.evaluate(() => ({ w: new URLSearchParams(location.search).get('w'), h1: document.querySelector('.hw-page h1') && document.querySelector('.hw-page h1').textContent }));
  check('WIKI-1 wiki links navigate in place; browser Back returns to the previous page', afterLink && afterLink !== 'risk-of-ruin' && afterBack.w === 'risk-of-ruin' && /Rủi ro cháy/.test(afterBack.h1), J({ afterLink, afterBack }));
  await p.click('[data-hw="reader"]');
  await p.evaluate(() => { const d = document.querySelector('.hw-fold[data-d="macro"]'); d.open = true; });
  await p.waitForTimeout(100);
  await p.reload({ waitUntil: 'load' }); await waitWiki(p); await p.waitForTimeout(300);
  const persist = await p.evaluate(() => ({ reader: document.querySelector('.hw').dataset.reader, macro: document.querySelector('.hw-fold[data-d="macro"]').open, w: new URLSearchParams(location.search).get('w') }));
  check('WIKI-1 reader mode and explorer state persist; deep link survives reload', persist.reader === '1' && persist.macro === true && persist.w === 'risk-of-ruin', J(persist));
  const th0 = await p.evaluate(() => document.documentElement.dataset.theme);
  await p.click('.hw-reader-pin [data-hw="theme"]');
  const th1 = await p.evaluate(() => ({ t: document.documentElement.dataset.theme, ls: localStorage.getItem('bc-theme') }));
  await p.click('.hw-reader-pin [data-hw="reader"]');
  const rdOff = await p.evaluate(() => document.querySelector('.hw').dataset.reader);
  check('WIKI-1 reader mode keeps search/theme/exit controls (pin) and exits', rdOff === '0', rdOff);
  check('X-3 wiki theme toggle switches the site theme (dark ↔ light)', th0 === 'dark' && th1.t === 'light' && th1.ls === 'light', J(th1));
  await p.goto(`${BASE}/vi/tools/chart?tab=wiki&w=tag:risk`, { waitUntil: 'load' }); await waitWiki(p);
  const tagN = await p.evaluate(() => document.querySelectorAll('.hw-card').length);
  check('WIKI-1 tag page lists every page with the tag', tagN === data.tags.risk, tagN + ' vs ' + data.tags.risk);
  const graphOnTag = await p.evaluate(() => document.querySelector('.hw-graphbox').hidden);
  await p.click('.hw-card[data-w]'); await p.waitForTimeout(250);
  await p.click('[data-hw="global"]');
  await p.waitForTimeout(300);
  const gm = await p.evaluate(() => !document.querySelector('#hw-gmodal').hidden);
  check('WIKI-1 graph only on concept pages; full graph modal opens', gm && graphOnTag);
  check('WIKI no page errors (desktop)', !p.errors.length, p.errors.join(' | '));
  const blog = await p.evaluate(() => { const a = document.querySelector('#hub-pop [data-go=blog]'); return a && a.getAttribute('href'); });
  check('BLOG-1 Khác → Blog opens our /library', blog === '/vi/library', blog);
  await p.context().close();

  // ---------------- EN + light + phone 390 (screens §6 phone: top bar + drawer)
  p = await page({ w: 390, h: 844, theme: 'light' });
  await p.goto(`${BASE}/en/tools/chart?tab=wiki&w=position-sizing`, { waitUntil: 'load' }); await waitWiki(p);
  const m1 = await p.evaluate(() => ({ h1: document.querySelector('.hw-page h1').textContent, bar: getComputedStyle(document.querySelector('.hw-mbar')).display, left: document.querySelector('.hw-left').getBoundingClientRect().right, over: document.documentElement.scrollWidth - innerWidth, btn: document.querySelector('.hw-mbar .hw-ibtn').getBoundingClientRect().height, theme: document.documentElement.dataset.theme, rightInMain: !!document.querySelector('.hw-main > .hw-right') }));
  check('WIKI phone: EN content, top bar, drawer hidden, right column under the article, no horizontal scroll, 44 px buttons, light theme', /Position sizing/.test(m1.h1) && m1.bar === 'flex' && m1.left <= 1 && m1.over <= 0 && m1.btn >= 44 && m1.theme === 'light' && m1.rightInMain, J(m1));
  await p.click('[data-hw="drawer"]'); await p.waitForTimeout(300);
  const dr = await p.evaluate(() => ({ x: document.querySelector('.hw-left').getBoundingClientRect().left, exp: document.querySelector('[data-hw="drawer"]').getAttribute('aria-expanded') }));
  await p.click('.hw-left .hw-tree .hw-fold[open] a[data-w]'); await p.waitForTimeout(300);
  const dr2 = await p.evaluate(() => ({ closed: !document.querySelector('.hw').classList.contains('is-drawer'), w: new URLSearchParams(location.search).get('w') }));
  check('WIKI phone drawer opens, navigates and closes', dr.x >= 0 && dr.exp === 'true' && dr2.closed && (dr2.w === 'how-to-use-wiki' || dr2.w === 'start-here'), J({ dr, dr2 }));
  check('WIKI no page errors (phone)', !p.errors.length, p.errors.join(' | '));
  await p.context().close();

  // ---------------- X-4 safe storage: the wiki still mounts when localStorage throws
  p = await page({ init: () => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new Error('blocked'); } }); } });
  await p.goto(`${BASE}/vi/tools/chart?tab=wiki&w=rsi`, { waitUntil: 'load' });
  let mounted = false; try { await waitWiki(p); mounted = await p.evaluate(() => !!document.querySelector('.hw-page h1')); } catch (e) { /* timeout */ }
  check('X-4 blocked storage → wiki still renders (defaults)', mounted && !p.errors.some((e) => /hub-wiki|BCHubWiki/.test(e)), p.errors.join(' | '));
  await p.context().close();

  // ---------------- KHC-7 settings module (H-4, H-5, overlay stack)
  p = await page({ w: 390, h: 844 });
  await p.goto(`${BASE}/vi/tools/chart`, { waitUntil: 'load' });
  await p.waitForSelector('#hub-bar');
  await p.addScriptTag({ url: '/assets/js/pages/hub-settings.js' });
  await p.waitForFunction(() => window.BCHubSettings && window.BCHub.registered('settings'));
  await p.evaluate(() => window.BCHubSettings.open());
  await p.waitForSelector('#hub-settings-m:not([hidden])');
  const sw = await p.evaluate(() => [...document.querySelectorAll('#hub-settings-m [role=switch]')].map((b) => b.getAttribute('aria-checked')));
  await p.click('#hub-settings-m [data-hs="theme"]');
  const h4 = await p.evaluate(() => ({ theme: document.documentElement.dataset.theme, ls: localStorage.getItem('bc-theme'), sw: document.querySelector('#hub-settings-m [data-hs="theme"]').getAttribute('aria-checked') }));
  const xIc = await p.evaluate(() => { const u = document.querySelector('#hub-settings-m .hub-ov-x use'); const id = u && u.getAttribute('href').slice(1); return !!(id && document.getElementById(id)); });
  check('KHC-7 overlay close icon resolves to a sprite symbol in the page', xIc);
  check('H-4 theme switch: html[data-theme]=light, bc-theme=light, aria-checked=true (role=switch)', sw[0] === 'false' && J(h4) === J({ theme: 'light', ls: 'light', sw: 'true' }), J(h4));
  const fabBefore = await p.evaluate(() => getComputedStyle(document.querySelector('.ch-mtf-fab')).display);
  await p.evaluate(() => document.querySelector('.ch-app').classList.add('mtf-sheet'));
  await p.click('#hub-settings-m [data-hs="fab"]');
  await p.waitForTimeout(150);
  const h5 = await p.evaluate(() => ({ ls: localStorage.getItem('bc_hub_settings_fab_hidden'), sw: document.querySelector('#hub-settings-m [data-hs="fab"]').getAttribute('aria-checked'), btn: getComputedStyle(document.querySelector('.ch-mtf-fab')).display, sheet: document.querySelector('.ch-app').classList.contains('mtf-sheet') }));
  check('H-5 floating-button switch, inverted storage: "1", aria-checked=false, button display:none, sheet closed', sw[1] === 'true' && fabBefore !== 'none' && J(h5) === J({ ls: '1', sw: 'false', btn: 'none', sheet: false }), J({ fabBefore, h5 }));
  await p.click('#hub-settings-m [data-hs="sync"]');
  await p.waitForSelector('#hub-sync-m:not([hidden])');
  await p.goBack(); await p.waitForTimeout(250);
  const stack1 = await p.evaluate(() => ({ sync: document.querySelector('#hub-sync-m').hidden, settings: document.querySelector('#hub-settings-m').hidden }));
  check('KHC-7 nested overlay: Back closes only the top layer (returns to Cài đặt)', stack1.sync === true && stack1.settings === false, J(stack1));
  await p.click('#hub-settings-m [data-hs="report"]');
  await p.waitForSelector('#hub-report-m:not([hidden])');
  await p.fill('#hub-report-m textarea', 'short');
  await p.click('#hub-report-m [data-hs-send]');
  const rs1 = await p.evaluate(() => document.querySelector('[data-hs-rstat]').textContent);
  await p.fill('#hub-report-m textarea', 'Biểu đồ đứng hình sau khi đổi tab Wiki');
  await p.fill('#hub-report-m input[name=contact]', 'me@example.com');
  await p.click('#hub-report-m [data-hs-send]');
  await p.waitForFunction(() => /Telegram/.test(document.querySelector('[data-hs-rstat]').textContent), null, { timeout: 8000 }).catch(() => {});
  const rs2 = await p.evaluate(() => ({ t: document.querySelector('[data-hs-rstat]').textContent, contact: localStorage.getItem('bc_hub_settings_report_contact') }));
  check('KHC-7 feedback: validation, then server-less fallback to Telegram; contact remembered', /10/.test(rs1) && /Telegram/.test(rs2.t) && rs2.contact === 'me@example.com', J({ rs1, rs2 }));
  await p.click('#hub-report-m [data-ov-close]'); await p.waitForTimeout(200);
  await p.click('#hub-settings-m [data-ov-close]'); await p.waitForTimeout(250);
  const closed = await p.evaluate(() => document.querySelector('#hub-settings-m').hidden && document.querySelector('#hub-report-m').hidden);
  check('KHC-7 ✕ closes with history.back, layer by layer', closed);
  await p.reload({ waitUntil: 'load' }); await p.waitForSelector('#hub-bar');
  await p.addScriptTag({ url: '/assets/js/pages/hub-settings.js' }); await p.waitForTimeout(200);
  const boot = await p.evaluate(() => ({ cls: document.documentElement.classList.contains('bc-hide-mtf-fab'), theme: document.documentElement.dataset.theme }));
  check('KHC-8 saved settings re-apply on load (theme, hidden MTF button)', boot.cls && boot.theme === 'light', J(boot));
  check('Settings: no page errors', !p.errors.length, p.errors.join(' | '));
  await p.context().close();

  // ---------------- KHC-3/KHC-4/KHC-6 notify module
  p = await page({ ls: { bc_hub_notif_v1: JSON.stringify({ coins: ['BTCUSDT'], whale: ['ETH'], price_alerts: [{ coin: 'XAUUSD', level: -1, dir: 'above' }] }) },
    init: () => { function N() {} N.permission = 'granted'; N.requestPermission = () => Promise.resolve('granted'); window.Notification = N; } });
  await p.goto(`${BASE}/vi/tools/chart`, { waitUntil: 'load' });
  await p.waitForSelector('#hub-bar');
  await p.addScriptTag({ url: '/assets/js/pages/hub-notify.js' });
  await p.waitForFunction(() => window.BCHubNotify && window.BCHub.registered('notify'));
  await p.evaluate(() => window.BCHubNotify.onClick());
  await p.waitForSelector('#hub-notif-m:not([hidden])');
  const n1 = await p.evaluate(() => ({ tabs: [...document.querySelectorAll('#hub-notif-m [data-nt]')].map((b) => b.dataset.nt), dots: [...document.querySelectorAll('#hub-notif-m [data-nt] .hub-dot')].map((d) => d.parentNode.dataset.nt), checked: [...document.querySelectorAll('#hub-notif-m [data-hns]:checked')].map((x) => x.dataset.hns), groups: document.querySelectorAll('#hub-notif-m .hub-ngrp').length }));
  check('KHC-4 seven tabs; legacy store migrated (coins → signal, whale list → map); dots on tabs with selections', J(n1.tabs) === J(['signal', 'price', 'ind', 'liq', 'whale', 'event', 'hist']) && J(n1.dots) === J(['signal', 'whale']) && J(n1.checked) === J(['BTCUSDT']) && n1.groups >= 4, J(n1));
  await p.click('#hub-notif-m [data-nt="event"]');
  await p.click('#hub-notif-m [data-hnk="radar"]');
  await p.click('#hub-notif-m [data-nt="price"]');
  await p.fill('#hub-notif-m [data-hnp="lv"]', '2450');
  await p.click('#hub-notif-m [data-hn-add="price"]');
  const n2 = await p.evaluate(() => ({ list: document.querySelectorAll('#hub-notif-m .hub-nlist li').length, dots: [...document.querySelectorAll('#hub-notif-m [data-nt] .hub-dot')].map((d) => d.parentNode.dataset.nt) }));
  check('KHC-4 price alert added; events radar toggled; dots follow', n2.list === 1 && n2.dots.includes('price') && n2.dots.includes('event'), J(n2));
  await p.click('#hub-notif-m [data-hn-save]');
  await p.waitForFunction(() => /Không lưu được|Đã lưu/.test(document.querySelector('#hub-notif-m .hn-stat').textContent), null, { timeout: 10000 }).catch(() => {});
  const n3 = await p.evaluate(() => ({ stat: document.querySelector('#hub-notif-m .hn-stat').textContent, store: JSON.parse(localStorage.getItem('bc_hub_notif_v1')) }));
  check('KHC-4 save without the push server: clear error, choices kept on the device', /Không lưu được: máy chủ thông báo đẩy chưa được bật/.test(n3.stat) && n3.store.signal[0] === 'BTCUSDT' && n3.store.price_alerts[0].level === 2450 && n3.store.more.radar === true && n3.store.whale.ETH === 250000, J(n3));
  await p.click('#hub-notif-m [data-nt="hist"]'); await p.waitForTimeout(300);
  const hist = await p.evaluate(() => document.querySelector('#hub-notif-m [data-hn-hist]').textContent);
  check('KHC-6 history tab: per-device, empty state', /Chưa có thông báo nào/.test(hist), hist);
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('bc_hub_notif_v1')); s.signal = []; s.whale = {}; s.price_alerts = []; s.more.radar = false; localStorage.setItem('bc_hub_notif_v1', JSON.stringify(s)); });
  await p.goBack(); await p.waitForTimeout(200);
  await p.evaluate(() => window.BCHubNotify.onClick()); await p.waitForSelector('#hub-notif-m:not([hidden])');
  await p.click('#hub-notif-m [data-hn-save]');
  await p.waitForFunction(() => /Đã tắt/.test(document.querySelector('#hub-notif-m .hn-stat').textContent), null, { timeout: 8000 }).catch(() => {});
  const off = await p.evaluate(() => document.querySelector('#hub-notif-m .hn-stat').textContent);
  check('KHC-4 nothing selected → turn off', /Đã tắt thông báo/.test(off), off);
  check('Notify: no page errors', !p.errors.length, p.errors.join(' | '));
  await p.context().close();

  // denied → alert naming our host (H-3 observed branch)
  p = await page({ init: () => { function N() {} N.permission = 'denied'; N.requestPermission = () => Promise.resolve('denied'); window.Notification = N; } });
  await p.goto(`${BASE}/en/tools/chart`, { waitUntil: 'load' }); await p.waitForSelector('#hub-bar');
  await p.addScriptTag({ url: '/assets/js/pages/hub-notify.js' }); await p.waitForFunction(() => !!window.BCHubNotify);
  let alertText = '';
  p.once('dialog', (d) => { alertText = d.message(); d.dismiss(); });
  await p.evaluate(() => window.BCHubNotify.onClick()); await p.waitForTimeout(300);
  const host = new URL(BASE).host;
  check('KHC-3 denied → alert explains how to unblock for our host', alertText.includes(host) && /blocked/i.test(alertText) && !/turtle/i.test(alertText), alertText);
  await p.context().close();

  check('X-1 no request to the reference product', turtle.length === 0, turtle.slice(0, 3).join(' '));
  await browser.close();
}

(async () => {
  try { await nodeChecks(); } catch (e) { check('node checks crashed', false, e.stack); }
  if (!NODE_ONLY) { try { await browserChecks(); } catch (e) { check('browser checks crashed', false, e.stack); } }
  const fail = results.filter((r) => !r.ok);
  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.id}${r.ok ? '' : '  -> ' + r.detail}`);
  console.log(`\n${results.length - fail.length}/${results.length} passed`);
  process.exitCode = fail.length ? 1 : 0;
})();
