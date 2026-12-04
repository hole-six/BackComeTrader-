// Chart hub big-list performance (docs/research/chart-perf/HUB-LISTS-BASELINE.md, HUB-LISTS-RESULT.md).
// Serves a local build of src/pages/chart (HTML + its own assets/ copy) the way nginx serves the live site (gzip 5,
// ETag), fakes a signed-in member (/api/auth/me) and proxies every other /api/* and /data/* request to the live site.
// With --api=<origin of a local API> the list API (/api/hub/list/*) goes there instead (run the API with HUB_DATA_DIR
// pointing at a copy of the live /data files), so a build can be measured before its backend is deployed.
// Then drives Chromium (Playwright + CDP) on a desktop profile and a throttled phone (iPhone 14 viewport, 4× CPU,
// DevTools "Fast 4G") through every big list of the hub and prints / saves JSON:
//   bytes on the wire / decoded per data request, JSON parse time of the files (measured in the page, same throttling),
//   time to the first rows, long tasks while loading / expanding / scrolling / typing, DOM nodes and table rows,
//   scroll FPS, JS heap.
// Build first:  BUILD_OUT=.out-lists node build.mjs --only=pages/chart
// Usage (from devtools/): node hub-lists-perf.cjs --dir=../.out-lists [--profiles=desktop,phone] [--only=sigboard,…]
//                         [--api=http://127.0.0.1:4799] [--out=result.json] [--port=4393] [--live=https://backcomtrader.vn]
const http = require('http');
const https = require('https');
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

const arg = (k, d) => { const a = process.argv.find((x) => x === `--${k}` || x.startsWith(`--${k}=`)); return a ? (a.includes('=') ? a.slice(k.length + 3) : true) : d; };
const DIR = path.resolve(__dirname, arg('dir', '../.out-lists'));
const PORT = Number(arg('port', 4393));
const LIVE = new URL(arg('live', 'https://backcomtrader.vn'));
const API = arg('api', '') ? new URL(arg('api', '')) : null;
const PROFILES = String(arg('profiles', 'desktop,phone')).split(',');
const ONLY = arg('only', '') ? String(arg('only', '')).split(',') : null;
const OUT = arg('out', '');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const GZ = /^(text\/|application\/(javascript|json|manifest\+json)|image\/svg)/;
const USER = { id: 'qa-perf', name: 'QA Perf', email: 'qa@example.invalid', role: 'member' };

// ---------- server ----------
const gzCache = new Map();
function serveFile(req, res, file, p, q) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('404'); return; }
    const etag = `W/"${st.mtimeMs.toString(16)}-${st.size.toString(16)}"`;
    const type = TYPES[path.extname(file)] || 'application/octet-stream';
    const immutable = /^\/assets\//.test(p) && q.has('h');
    const head = { 'content-type': type, 'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache', etag };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, head); res.end(); return; }
    fs.readFile(file, (e2, body) => {
      if (e2) { res.writeHead(500); res.end(); return; }
      if (GZ.test(type) && body.length >= 1024 && /gzip/.test(req.headers['accept-encoding'] || '')) {
        const k = file + etag; let z = gzCache.get(k);
        if (!z) { z = zlib.gzipSync(body, { level: 5 }); gzCache.set(k, z); }
        head['content-encoding'] = 'gzip'; head.vary = 'Accept-Encoding'; body = z;
      }
      res.writeHead(200, head); res.end(body);
    });
  });
}
function proxy(req, res, target) {
  const mod = target.protocol === 'https:' ? https : http;
  const hdr = { accept: req.headers.accept || '*/*', 'accept-encoding': req.headers['accept-encoding'] || '', 'user-agent': 'hub-lists-perf', 'content-type': req.headers['content-type'] || 'application/json' };
  if (req.headers['if-none-match']) hdr['if-none-match'] = req.headers['if-none-match'];
  const up = mod.request({ protocol: target.protocol, host: target.hostname, port: target.port || undefined, path: req.url, method: req.method, headers: hdr }, (r) => {
    const h = { 'content-type': r.headers['content-type'] || 'application/json' };
    for (const k of ['content-encoding', 'cache-control', 'etag', 'last-modified', 'vary']) if (r.headers[k]) h[k] = r.headers[k];
    res.writeHead(r.statusCode, h); r.pipe(res);
  });
  up.on('error', () => { try { res.writeHead(502, { 'content-type': 'application/json' }); } catch (e) { /* sent */ } res.end('{"success":false}'); });
  req.pipe(up);
}
function handler(req, res) {
  const u = new URL(req.url, 'http://x');
  const p = decodeURIComponent(u.pathname);
  if (p === '/api/auth/me' || p === '/api/auth/refresh') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ success: true, data: { user: USER } })); return; }
  if (API && p.startsWith('/api/hub/list/')) return proxy(req, res, API);
  if (p.startsWith('/api/') || p.startsWith('/data/')) return proxy(req, res, LIVE);
  let file = path.join(DIR, p);
  if (!file.startsWith(DIR)) { res.writeHead(403); res.end(); return; }
  try { if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html'); } catch { if (!path.extname(file)) file = path.join(file, 'index.html'); }
  serveFile(req, res, file, p, u.searchParams);
}

// ---------- browser ----------
const INIT = () => {
  const M = window.__perf = { lt: [] };
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) M.lt.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true }); } catch (e) { /* old engine */ }
  // in-page helpers used by the scenarios
  window.__waitFor = (fn, timeout = 60000) => new Promise((res) => { const t0 = performance.now(); const f = () => { let v = null; try { v = fn(); } catch (e) { v = null; } if (v || performance.now() - t0 > timeout) res(v ? performance.now() : null); else requestAnimationFrame(f); }; f(); });
  window.__lt = (from) => { const lt = M.lt.filter(([s]) => s >= from); return { n: lt.length, total: Math.round(lt.reduce((a, [, d]) => a + d, 0)), max: Math.round(lt.reduce((a, [, d]) => Math.max(a, d), 0)) }; };
  window.__scroller = (el) => { for (let n = el; n && n !== document.documentElement; n = n.parentElement) { const s = getComputedStyle(n); if (/(auto|scroll)/.test(s.overflowY) && n.scrollHeight > n.clientHeight + 4) return n; } return document.scrollingElement; };
  // scroll the element's scroll container top → bottom at `px` per frame (max `ms`), then measure frames + long tasks
  window.__scroll = (sel, px = 60, ms = 4000) => new Promise((res) => {
    const el = document.querySelector(sel); if (!el) return res(null);
    const sc = window.__scroller(el); sc.scrollTop = 0; const t0 = performance.now(); const frames = []; let last = t0;
    const f = (t) => { frames.push(t - last); last = t; const before = sc.scrollTop; sc.scrollTop += px; const end = sc.scrollTop === before || performance.now() - t0 > ms; if (end) { const dur = performance.now() - t0; const lt = window.__lt(t0); res({ frames: frames.length, ms: Math.round(dur), fps: Math.round(frames.length / dur * 1000), jank: frames.filter((d) => d > 50).length, worst: Math.round(Math.max(...frames)), lt, dist: sc.scrollTop }); } else requestAnimationFrame(f); };
    requestAnimationFrame(f);
  });
  window.__dom = () => ({ nodes: document.getElementsByTagName('*').length, rows: document.querySelectorAll('tbody tr').length });
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function newPage(browser, profile, devices) {
  const opts = profile === 'phone'
    ? { ...devices['iPhone 14'], viewport: { width: 390, height: 844 }, locale: 'vi-VN' }
    : { viewport: { width: 1440, height: 900 }, locale: 'vi-VN' };
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('qa')) { localStorage.setItem('bc_disc_v1', String(Date.now())); sessionStorage.setItem('qa', '1'); } } catch (e) { /* noop */ } });
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('  pageerror', e.message));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable'); await cdp.send('Performance.enable');
  if (profile === 'phone') {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 165, downloadThroughput: 9e6 / 8 * 0.9, uploadThroughput: 1.5e6 / 8 * 0.9 });
  }
  const net = new Map();
  cdp.on('Network.requestWillBeSent', (e) => net.set(e.requestId, { url: e.request.url, raw: 0, wire: 0 }));
  cdp.on('Network.dataReceived', (e) => { const r = net.get(e.requestId); if (r) r.raw += e.dataLength; });
  cdp.on('Network.loadingFinished', (e) => { const r = net.get(e.requestId); if (r) { r.wire = e.encodedDataLength; r.done = true; } });
  return { ctx, page, cdp, net };
}
// data requests (our /data + /api/hub/list + /api/market/symbols + public list sources), KB raw / on the wire
function dataBytes(net, re = /\/data\/|\/api\/hub\/list|\/api\/market\/symbols|ticker\/24hr/) {
  const rows = [...net.values()].filter((r) => r.done && re.test(r.url));
  const kb = (x) => Math.round(x / 1024);
  return { n: rows.length, rawKB: kb(rows.reduce((a, r) => a + r.raw, 0)), wireKB: kb(rows.reduce((a, r) => a + r.wire, 0)),
    top: rows.sort((a, b) => b.raw - a.raw).slice(0, 6).map((r) => `${r.url.replace(/^https?:\/\/[^/]+/, '').slice(0, 70)} ${kb(r.raw)}/${kb(r.wire)} KB`) };
}
async function heapMB(cdp) { await cdp.send('HeapProfiler.collectGarbage').catch(() => {}); const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value])); return +(m.JSHeapUsedSize / 1048576).toFixed(1); }

// ---------- scenarios ----------
// The owner's flow: the chart is open (first candles drawn, settled 3 s), then a hub tab is opened (BCHub.open = the tab
// click). Every timing / long-task window below starts at that click. (S.sigdeep measures a cold ?tab= deep link.)
async function openTab(page, base, tab, params) {
  await page.goto(`${base}/vi/tools/chart?sym=BTCUSDT&tf=1h`, { waitUntil: 'commit', timeout: 60000 });
  await page.waitForFunction(() => window.BCChart && BCChart.pane && BCChart.pane.loadedSym && window.BCHub && BCHub.open, null, { timeout: 90000 });
  await sleep(3000);
  return page.evaluate(([t, p]) => { const t0 = performance.now(); BCHub.open(t, p); return t0; }, [tab, params]);
}
const since = (page, fnSrc, t0, timeout) => page.evaluate(([src, t0, to]) => window.__waitFor(new Function('return ' + src), to).then((t) => (t == null ? null : Math.round(t - t0))), [fnSrc, t0, timeout || 60000]);
const ltSince = (page, t0) => page.evaluate((t0) => window.__lt(t0), t0);
const S = {};
// Signal board (?sig=all): perp table from the bundle, VN / spot / US tables
const SIG_HAS = (tb) => `!!document.querySelector('[data-tbl="${tb}"] tbody tr .sig-sbadge')`;
async function sigBoardRest(page, cdp, net, r) {
  await sleep(2500);
  Object.assign(r, { dom: await page.evaluate(() => window.__dom()), bytes: dataBytes(net), heapMB: await heapMB(cdp) });
  // expand the three long tables ("show more")
  r.expand = await page.evaluate(async () => {
    const t0 = performance.now(); const n0 = document.querySelectorAll('tbody tr').length;
    for (const tb of ['vn', 'spot', 'us']) { const b = document.querySelector(`[data-more="${tb}"]`); if (b && !b.hidden) b.click(); }
    const t1 = await window.__waitFor(() => document.querySelectorAll('tbody tr').length > n0 + 30, 30000);
    await new Promise((res) => setTimeout(res, 1500));
    return { rowsMs: t1 == null ? null : Math.round(t1 - t0), lt: window.__lt(t0), dom: window.__dom() };
  });
  r.scroll = await page.evaluate(() => window.__scroll('[data-k="bbody"] [data-tbl="us"]', 80, 5000));
  r.domAfterScroll = await page.evaluate(() => window.__dom());
  r.heapExpandedMB = await heapMB(cdp);
  // search: type "ap" (two keystrokes 120 ms apart), time until the tables settle
  r.search = await page.evaluate(async () => {
    document.querySelector('[data-k="bbody"]').scrollTop = 0;
    const inp = document.querySelector('[data-k="bq"]'); const t0 = performance.now(); let lastMut = t0;
    const mo = new MutationObserver(() => { lastMut = performance.now(); }); mo.observe(document.querySelector('.sig-board'), { childList: true, subtree: true });
    inp.value = 'a'; inp.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((res) => setTimeout(res, 120));
    const t1 = performance.now(); inp.value = 'ap'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((res) => { const f = () => { if (performance.now() - lastMut > 600 && lastMut > t1) res(); else if (performance.now() - t1 > 15000) res(); else setTimeout(f, 50); }; f(); });
    mo.disconnect();
    return { settleMs: Math.round(lastMut - t1), lt: window.__lt(t0), rows: document.querySelectorAll('tbody tr').length };
  });
  return r;
}
S.sigboard = async (base, h) => {
  const { page, cdp, net } = h;
  const t0 = await openTab(page, base, 'signal', { sig: 'all' }); net.clear();
  const first = {}; const tbs = ['coin', 'vn', 'spot', 'us']; (await Promise.all(tbs.map((tb) => since(page, SIG_HAS(tb), t0, 30000)))).forEach((v, i) => { first[tbs[i]] = v; });
  const r = { firstRows: first, openLt: await ltSince(page, t0) };
  return sigBoardRest(page, cdp, net, r);
};
S.sigdeep = async (base, h) => {
  const { page, net } = h;
  await page.goto(`${base}/vi/tools/chart?tab=signal&sig=all`, { waitUntil: 'commit', timeout: 60000 });
  const first = {}; const tbs = ['vn', 'spot', 'us']; (await Promise.all(tbs.map((tb) => since(page, SIG_HAS(tb), 0)))).forEach((v, i) => { first[tbs[i]] = v; });
  await sleep(2000);
  return { firstRowsFromNav: first, lt: await ltSince(page, 0), bytes: dataBytes(net) };
};
// Signal asset page of a US stock (one row needed)
S.sigstock = async (base, h) => {
  const { page, net } = h;
  const t0 = await openTab(page, base, 'signal', { sig: 'u:aapl' }); net.clear();
  const ready = await since(page, 'window.BCHubSigTest && window.BCHubSigTest.state().data', t0);
  await sleep(1500);
  return { ready, lt: await ltSince(page, t0), bytes: dataBytes(net, /\/data\/hub|\/api\/hub\/list/) };
};
// Analysis screeners
const screener = (av, rowSel) => async (base, h) => {
  const { page, cdp, net } = h;
  const t0 = await openTab(page, base, 'analysis', { a_v: av }); net.clear();
  const first = await since(page, `document.querySelector('${rowSel}')`, t0);
  await sleep(2000);
  const r = { firstRows: first, openLt: await ltSince(page, t0), dom: await page.evaluate(() => window.__dom()), bytes: dataBytes(net, /\/data\/analysis|\/api\/hub\/list/), heapMB: await heapMB(cdp) };
  r.scroll = await page.evaluate((s) => window.__scroll(s, 80, 5000), rowSel);
  r.domAfterScroll = await page.evaluate(() => window.__dom());
  r.sort = await page.evaluate(async () => { const th = document.querySelector('.an-res th[data-sort="pe"], .an-res th[data-sort="p"]'); const t0 = performance.now(); th.click(); await new Promise((res) => requestAnimationFrame(() => setTimeout(res, 0))); return { ms: Math.round(performance.now() - t0), lt: window.__lt(t0) }; });
  r.type = await page.evaluate(async () => {
    const inp = document.querySelector('.an-side [data-f="q"]'); if (!inp) return null; const t0 = performance.now();
    for (const v of ['a', 'ac', 'a']) { inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((res) => setTimeout(res, 100)); }
    await new Promise((res) => setTimeout(res, 600));
    return { lt: window.__lt(t0), rows: document.querySelectorAll('tbody tr').length };
  });
  return r;
};
S.anvn = screener('vn', '.an-t-vn tbody tr[data-s]');
S.anus = screener('us', '.an-res tbody tr td.an-sym');
S.ancrypto = screener('crypto', '.an-res tbody tr td.an-sym');
// News (home), BĐS screener
S.news = async (base, h) => {
  const { page, cdp, net } = h;
  const t0 = await openTab(page, base, 'news'); net.clear();
  const first = await since(page, "document.querySelector('.nw-it, .nw-card li')", t0);
  await sleep(2000);
  return { firstRows: first, openLt: await ltSince(page, t0), dom: await page.evaluate(() => window.__dom()), bytes: dataBytes(net, /\/data\/news|\/api\/hub\/list/), heapMB: await heapMB(cdp) };
};
S.bds = async (base, h) => {
  const { page, cdp, net } = h;
  const t0 = await openTab(page, base, 'bds'); net.clear();
  const first = await since(page, "document.querySelector('.bd-t tbody tr td a')", t0);
  await sleep(2000);
  const r = { firstRows: first, openLt: await ltSince(page, t0), dom: await page.evaluate(() => window.__dom()), bytes: dataBytes(net, /\/data\/bds|\/api\/hub\/list/), heapMB: await heapMB(cdp) };
  r.scroll = await page.evaluate(() => window.__scroll('.bd-t tbody tr', 80, 5000));
  return r;
};
// Chart symbol search: open the dialog, first results, then typing "eth" → results
S.search = async (base, h) => {
  const { page, net } = h;
  await page.goto(`${base}/vi/tools/chart?sym=BTCUSDT&tf=1h`, { waitUntil: 'commit', timeout: 60000 });
  await page.waitForFunction(() => window.BCChart && BCChart.pane && BCChart.pane.loadedSym, null, { timeout: 90000 });
  await sleep(3000); // the universe refresh starts after the first candles
  const r = await page.evaluate(async () => {
    const t0 = performance.now(); document.querySelector('#ch-sym').click();
    await window.__waitFor(() => document.querySelector('#ch-slist .ch-sitem'));
    const open = performance.now() - t0; const inp = document.querySelector('#ch-sq'); const t1 = performance.now();
    for (const v of ['e', 'et', 'eth']) { inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((res) => setTimeout(res, 60)); }
    await window.__waitFor(() => { const b = document.querySelector('#ch-slist .ch-sitem b'); return b && /ETH/.test(b.textContent); }, 10000);
    return { openMs: Math.round(open), typeMs: Math.round(performance.now() - t1), lt: window.__lt(t0), items: document.querySelectorAll('#ch-slist li').length, n: window.BCChartData.SYMBOLS.length };
  });
  r.bytes = dataBytes(net, /\/api\/market\/symbols|ticker\/price/);
  return r;
};
// JSON.parse time of each big file, measured in the page (same CPU throttling)
S.parse = async (base, h) => {
  const { page } = h;
  await page.goto(`${base}/vi/tools/chart?tab=wiki`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  const files = ['/data/hub/signals/bundle.json', '/data/hub/signals/spot.json', '/data/hub/signals/vn.json', '/data/hub/signals/us.json', '/data/analysis/vn-stocks.json', '/data/analysis/us-stocks.json', '/data/analysis/crypto.json', '/data/news/feed.json', '/data/bds/districts.json', '/api/market/symbols',
    ...(arg('parse-extra', '') ? String(arg('parse-extra', '')).split(',') : [])];
  return page.evaluate(async (files) => {
    const out = {};
    for (const f of files) {
      try { const txt = await (await fetch(f)).text(); const t0 = performance.now(); JSON.parse(txt); out[f] = { kb: Math.round(txt.length / 1024), parseMs: Math.round((performance.now() - t0) * 10) / 10 }; } catch (e) { out[f] = { err: e.message }; }
    }
    return out;
  }, files);
};


(async () => {
  const srv = http.createServer(handler);
  await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));
  const base = `http://127.0.0.1:${PORT}`;
  console.log(`hub lists perf server ${base} (html ${DIR}${API ? ', list API ' + API.origin : ''})`);
  if (arg('serve-only', false)) return;
  const { chromium, devices } = require('playwright');
  const browser = await chromium.launch({ args: ['--enable-precise-memory-info'] });
  const out = { at: new Date().toISOString() };
  for (const profile of PROFILES) {
    out[profile] = {};
    for (const [name, fn] of Object.entries(S)) {
      if (ONLY && !ONLY.includes(name)) continue;
      const h = await newPage(browser, profile, devices);
      try { out[profile][name] = await fn(base, h); } catch (e) { out[profile][name] = { error: e.message.split('\n')[0] }; }
      console.log(`${profile} ${name}: ${JSON.stringify(out[profile][name])}`);
      await h.ctx.close();
    }
  }
  await browser.close(); srv.close();
  if (OUT) fs.writeFileSync(path.resolve(OUT), JSON.stringify(out, null, 1));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
