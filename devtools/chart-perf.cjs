// Chart load / interaction performance (docs/research/chart-perf/BASELINE.md, RESULT.md).
// Serves a local build of src/pages/chart the way nginx serves the live site (gzip level 5, ETag, the same Cache-Control
// rules; optional HTTP/2 over TLS with a throw-away self-signed cert), fakes a signed-in member (/api/auth/me) and proxies
// every other /api/* and /data/* request to the live site. Then drives Chromium (Playwright + CDP) on a desktop profile
// and on a throttled phone (iPhone 14 viewport, 4× CPU, DevTools "Fast 4G") and prints / saves JSON:
//   cold + warm loads: TTFB, FCP, LCP, first candle drawn, first websocket message, first live update, request count,
//   same-origin JS/CSS bytes (raw / transferred), long tasks during load and during pan + zoom,
//   symbol switch (BTCUSDT → XAUUSD → VN:HPG → US:AAPL, then the same list again = cached), timeframe switch,
//   4-pane layout, and (--soak=<min>) JS heap / DOM nodes after streaming for that long.
// Build first:  BUILD_OUT=.out-chartperf node build.mjs --only=pages/chart
// Usage (from devtools/): node chart-perf.cjs --dir=../.out-chartperf [--h2] [--profiles=desktop,phone] [--runs=3]
//                         [--soak=10] [--tick=30] [--out=result.json] [--serve-only] [--port=4392] [--assets=<dir holding assets/>]
const http = require('http');
const http2 = require('http2');
const https = require('https');
const zlib = require('zlib');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const arg = (k, d) => { const a = process.argv.find((x) => x === `--${k}` || x.startsWith(`--${k}=`)); return a ? (a.includes('=') ? a.slice(k.length + 3) : true) : d; };
const ROOT = path.resolve(__dirname, '..');
const DIR = path.resolve(__dirname, arg('dir', '../.out-chartperf'));
const PORT = Number(arg('port', 4392));
const ASSETS = path.resolve(__dirname, arg('assets', '..')); // parent of assets/: the working tree by default, or a frozen copy
const H2 = !!arg('h2', false);
const API = new URL(arg('api', 'https://backcomtrader.vn'));
const RUNS = Number(arg('runs', 3));
const SOAK = Number(arg('soak', 0));
const TICK = Number(arg('tick', 0));
const TICK_INDS = Number(arg('tickinds', 8)); // indicators added on top of volume for the tick scenario // seconds of streaming per profile for the tick-to-paint scenario (0 = skip)
const PROFILES = String(arg('profiles', 'desktop,phone')).split(',');
const OUT = arg('out', '');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.mjs': 'application/javascript', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const GZ = /^(text\/|application\/(javascript|json|manifest\+json)|image\/svg)/;
const USER = { id: 'qa-perf', name: 'QA Perf', email: 'qa@example.invalid', role: 'member' };

// ---------- server: nginx look-alike (deploy/nginx-backcomtrader.vn.conf) ----------
const gzCache = new Map();
function cacheControl(p, q) {
  // live rule: ?h=<content hash> (src/layout/layout.mjs) is immutable, everything else revalidates. (An 8-hex ?v= is
  // accepted too: builds made before the parameter was renamed.)
  if (/^\/assets\/.+\.(js|css|mjs|json)$/i.test(p)) return q.has('h') || /^[0-9a-f]{8}$/.test(q.get('v') || '') ? 'public, max-age=31536000, immutable' : 'no-cache';
  if (p.startsWith('/assets/')) return 'public, max-age=2592000';
  return 'no-cache';
}
function serveFile(req, res, file, p, q) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('404'); return; }
    const etag = `W/"${st.mtimeMs.toString(16)}-${st.size.toString(16)}"`;
    const type = TYPES[path.extname(file)] || 'application/octet-stream';
    const head = { 'content-type': type, 'cache-control': cacheControl(p, q), etag };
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
function handler(req, res) {
  const u = new URL(req.url, 'http://x');
  const p = decodeURIComponent(u.pathname);
  if (p === '/api/auth/me' || p === '/api/auth/refresh') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ success: true, data: { user: USER } })); return; }
  if (p.startsWith('/api/') || p.startsWith('/data/')) {
    const hdr = { accept: req.headers.accept || '*/*', 'accept-encoding': req.headers['accept-encoding'] || '', 'user-agent': 'chart-perf', 'content-type': req.headers['content-type'] || 'application/json' };
    const up = https.request({ host: API.host, path: req.url, method: req.method, headers: hdr }, (r) => {
      const h = { 'content-type': r.headers['content-type'] || 'application/json' };
      for (const k of ['content-encoding', 'cache-control', 'etag', 'last-modified', 'vary']) if (r.headers[k]) h[k] = r.headers[k];
      res.writeHead(r.statusCode, h); r.pipe(res);
    });
    up.on('error', () => { try { res.writeHead(502, { 'content-type': 'application/json' }); } catch (e) { /* sent */ } res.end('{"success":false}'); });
    req.pipe(up); return;
  }
  const base = p.startsWith('/assets/') ? ASSETS : DIR;
  let file = path.join(base, p);
  if (!file.startsWith(base)) { res.writeHead(403); res.end(); return; }
  try { if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html'); } catch { if (!path.extname(file)) file = path.join(file, 'index.html'); }
  serveFile(req, res, file, p, u.searchParams);
}
function selfSigned() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'chart-perf-'));
  const key = path.join(d, 'k.pem'), crt = path.join(d, 'c.pem');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', crt, '-days', '2', '-subj', '/CN=localhost'], { stdio: 'ignore' });
  const r = { key: fs.readFileSync(key), cert: fs.readFileSync(crt) };
  fs.rmSync(d, { recursive: true, force: true });
  return r;
}
function startServer() {
  return new Promise((resolve) => {
    const srv = H2 ? http2.createSecureServer({ ...selfSigned(), allowHTTP1: true }, handler) : http.createServer(handler);
    srv.listen(PORT, '127.0.0.1', () => resolve(srv));
  });
}

// ---------- browser side ----------
const INIT = () => {
  const M = window.__perf = { lt: [], ws: null, phase: 'load' };
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) M.lt.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) M.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') M.fcp = e.startTime; }).observe({ type: 'paint', buffered: true });
  } catch (e) { /* old engine */ }
  const WS = window.WebSocket;
  if (WS) {
    window.WebSocket = function (u, pr) {
      const s = pr ? new WS(u, pr) : new WS(u);
      s.addEventListener('message', (ev) => {
        const t = performance.now(); if (M.ws == null) M.ws = t;
        // candle messages (Binance kline, Hyperliquid candle) start a tick-to-paint sample (see tickScenario)
        if (M.pend == null && typeof ev.data === 'string' && /"(kline|candle)"/.test(ev.data.slice(0, 120))) M.pend = t;
      });
      return s;
    };
    window.WebSocket.prototype = WS.prototype; Object.assign(window.WebSocket, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 });
  }
  let sig = null;
  const poll = () => {
    try {
      const C = window.BCChart;
      if (M.fresh == null && C && C.pane && C.pane.loadedSym && C.bars && C.bars.length) M.fresh = performance.now();
      if (C && C.pane && C.bars && C.bars.length && (C.pane.shownSym || C.pane.loadedSym) && C.pane.el.querySelector('.ch-state').hidden) {
        const b = C.bars[C.bars.length - 1]; const s = b.time + ':' + b.close + ':' + C.bars.length;
        if (M.candle == null) { M.candle = performance.now(); sig = s; } else if (M.tick == null && s !== sig) M.tick = performance.now();
      }
    } catch (e) { /* not ready */ }
    if ((M.tick == null || M.fresh == null) && performance.now() < 60000) requestAnimationFrame(poll);
  };
  requestAnimationFrame(poll);
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const med = (a) => { const v = a.filter((x) => typeof x === 'number' && isFinite(x)).sort((x, y) => x - y); return v.length ? v[Math.floor((v.length - 1) / 2)] : null; };
const r0 = (x) => (x == null ? null : Math.round(x));

async function newCtx(browser, profile, devices) {
  const opts = profile === 'phone'
    ? { ...devices['iPhone 14'], viewport: { width: 390, height: 844 }, locale: 'vi-VN', ignoreHTTPSErrors: true }
    : { viewport: { width: 1440, height: 900 }, locale: 'vi-VN', ignoreHTTPSErrors: true };
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('qa')) { localStorage.setItem('bc_disc_v1', String(Date.now())); sessionStorage.setItem('qa', '1'); } } catch (e) { /* noop */ } });
  await ctx.addInitScript(INIT);
  return ctx;
}
async function throttle(page, ctx, profile) {
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  if (profile === 'phone') {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    // DevTools "Fast 4G": 9 Mbps down, 1.5 Mbps up, 60 ms × 2.75 RTT
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 165, downloadThroughput: 9e6 / 8 * 0.9, uploadThroughput: 1.5e6 / 8 * 0.9 });
  }
  const net = { reqs: 0, bytes: 0, js: 0, css: 0, jsRaw: 0, cssRaw: 0, list: [] };
  const byId = new Map();
  cdp.on('Network.requestWillBeSent', (e) => { if (/^(https?|wss?):/.test(e.request.url)) { net.reqs++; byId.set(e.requestId, { url: e.request.url }); } });
  cdp.on('Network.responseReceived', (e) => { const r = byId.get(e.requestId); if (r) { r.status = e.response.status; r.mime = e.response.mimeType; r.cached = e.response.fromDiskCache || e.response.fromMemoryCache; } });
  cdp.on('Network.requestServedFromCache', (e) => { const r = byId.get(e.requestId); if (r) r.cached = true; });
  cdp.on('Network.loadingFinished', (e) => {
    const r = byId.get(e.requestId); if (!r) return;
    r.enc = e.encodedDataLength; net.bytes += e.encodedDataLength; net.list.push(r);
  });
  return { cdp, net };
}
// same-origin JS / CSS sizes from Resource Timing (decoded = raw, transfer = on the wire, 0 when served from cache)
const resSizes = (page) => page.evaluate(() => {
  const o = { jsRaw: 0, jsWire: 0, cssRaw: 0, cssWire: 0, jsN: 0, cssN: 0, sameOrigin: 0 };
  for (const e of performance.getEntriesByType('resource')) {
    if (!e.name.startsWith(location.origin)) continue;
    o.sameOrigin++;
    const k = /\.m?js(\?|$)/.test(e.name) ? 'js' : /\.css(\?|$)/.test(e.name) ? 'css' : '';
    if (!k) continue;
    o[k + 'Raw'] += e.decodedBodySize; o[k + 'Wire'] += e.transferSize; o[k + 'N']++;
  }
  return o;
});

async function loadOnce(page, url) {
  await page.goto(url, { waitUntil: 'commit', timeout: 60000 });
  await page.waitForFunction(() => window.__perf && window.__perf.candle != null && window.__perf.fresh != null, null, { timeout: 60000 });
  await page.waitForFunction(() => window.__perf.tick != null, null, { timeout: 20000 }).catch(() => {});
  await sleep(1500);
  return page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0] || {};
    const M = window.__perf;
    const lt = M.lt.filter(([s]) => s < (M.candle || 0) + 1500);
    return { sym: BCChart.pane.loadedSym + ' ' + BCChart.layout.tf, ttfb: n.responseStart, dcl: n.domContentLoadedEventEnd, fcp: M.fcp, lcp: M.lcp, candle: M.candle, fresh: M.fresh, ws: M.ws, tick: M.tick,
      ltCount: lt.length, ltTotal: lt.reduce((a, [, d]) => a + d, 0), ltMax: lt.reduce((a, [, d]) => Math.max(a, d), 0) };
  });
}

async function panZoom(page, cdp, profile) {
  const box = await page.evaluate(() => { const r = BCChart.pane.el.querySelector('.ch-chart').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const t0 = await page.evaluate(() => { window.__perf.lt = []; return performance.now(); });
  const cx = box.x + box.w * 0.5, cy = box.y + box.h * 0.45;
  let frames = 0;
  if (profile === 'phone') {
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 })) });
    for (let rep = 0; rep < 3; rep++) {
      await touch('touchStart', [[cx + 100, cy]]);
      for (let i = 1; i <= 20; i++) { await touch('touchMove', [[cx + 100 - i * 10, cy]]); await sleep(16); frames++; }
      await touch('touchEnd', []);
      await touch('touchStart', [[cx - 40, cy], [cx + 40, cy]]);
      for (let i = 1; i <= 12; i++) { await touch('touchMove', [[cx - 40 - i * 5, cy], [cx + 40 + i * 5, cy]]); await sleep(16); frames++; }
      await touch('touchEnd', []);
    }
  } else {
    for (let rep = 0; rep < 3; rep++) {
      await page.mouse.move(cx + 200, cy); await page.mouse.down();
      for (let i = 1; i <= 25; i++) { await page.mouse.move(cx + 200 - i * 16, cy); await sleep(16); frames++; }
      await page.mouse.up();
      for (let i = 0; i < 10; i++) { await page.mouse.wheel(0, rep % 2 ? 120 : -120); await sleep(30); frames++; }
    }
  }
  await sleep(300);
  return page.evaluate((t0) => { const lt = window.__perf.lt; const dur = performance.now() - t0; return { ms: dur, ltCount: lt.length, ltTotal: lt.reduce((a, [, d]) => a + d, 0), ltMax: lt.reduce((a, [, d]) => Math.max(a, d), 0) }; }, t0);
}

// time from the call until the active pane shows bars of the new symbol / timeframe (next frame after the data is in)
const switchTo = (page, kind, v) => page.evaluate(async ([kind, v]) => {
  const C = window.BCChart;
  const t0 = performance.now();
  if (kind === 'sym') C.setSymbol(v); else C.setTf(v);
  const want = kind === 'sym' ? (window.BCChartData.resolve(v) || {}).id : v;
  let shown = null;
  await new Promise((res) => {
    const f = () => {
      const p = C.pane; const now = performance.now();
      const right = kind === 'sym' ? true : p.cell.tf === want;
      const vis = p.bars.length && p.el.querySelector('.ch-state').hidden && right;
      // shown: bars of the new symbol / TF on screen (cached or fresh); done: the fresh network bars are in
      if (shown == null && vis && (p.shownSym === want || p.loadedSym === want)) shown = now;
      if ((vis && (kind === 'sym' ? p.loadedSym === want : !!p.loadedSym)) || now - t0 > 30000) res(); else requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  await new Promise((r) => requestAnimationFrame(() => r()));
  const end = performance.now();
  return { shown: (shown == null ? end : shown) - t0, fresh: end - t0 };
}, [kind, v]);

const fourPanes = (page) => page.evaluate(async () => {
  const C = window.BCChart; const t0 = performance.now(); window.__perf.lt = [];
  C.setTemplate('4-2x2');
  await new Promise((res) => {
    const f = () => {
      const ps = C.panes.slice(0, 4);
      const ok = ps.length === 4 && ps.every((p) => p && p.loadedSym && p.bars.length && p.el.querySelector('.ch-state').hidden);
      if (ok || performance.now() - t0 > 40000) res(); else requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  const ms = performance.now() - t0; const lt = window.__perf.lt;
  return { ms, ltCount: lt.length, ltTotal: lt.reduce((a, [, d]) => a + d, 0), ltMax: lt.reduce((a, [, d]) => Math.max(a, d), 0) };
});

async function runProfile(browser, devices, base, profile) {
  const url = `${base}/vi/tools/chart?sym=BTCUSDT&tf=15m`;
  const res = { cold: [], warm: [], pan: [], symCold: {}, symWarm: {}, tf: {}, four: [], net: null };
  for (let run = 0; run < RUNS; run++) {
    const ctx = await newCtx(browser, profile, devices);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log('  pageerror', e.message));
    const { cdp, net } = await throttle(page, ctx, profile);
    const cold = await loadOnce(page, url);
    Object.assign(cold, await resSizes(page), { reqs: net.reqs, wire: net.bytes });
    res.cold.push(cold);
    // warm: same browser profile (HTTP cache + storage), second visit
    net.reqs = 0; net.bytes = 0; net.list.length = 0;
    const warm = await loadOnce(page, url);
    Object.assign(warm, await resSizes(page), { reqs: net.reqs, wire: net.bytes, revalidated: net.list.filter((r) => r.status === 304).length });
    res.warm.push(warm);
    res.pan.push(await panZoom(page, cdp, profile));
    const syms = ['XAUUSD', 'VN:HPG', 'US:AAPL', 'BTCUSDT'];
    for (const s of syms) (res.symCold[s] = res.symCold[s] || []).push(await switchTo(page, 'sym', s));
    for (const s of syms) (res.symWarm[s] = res.symWarm[s] || []).push(await switchTo(page, 'sym', s));
    const tfSeen = new Set();
    for (const t of ['1h', '4h', '15m', '1h']) { const k = tfSeen.has(t) ? t + '(again)' : t; tfSeen.add(t); (res.tf[k] = res.tf[k] || []).push(await switchTo(page, 'tf', t)); }
    await switchTo(page, 'tf', '15m');
    if (profile !== 'phone') res.four.push(await fourPanes(page)); // phones stack 1 pane of a 4-layout unless mobileN is raised
    console.log(`  ${profile} run ${run + 1}: cold candle ${r0(cold.candle)} ms (${cold.sym}), warm candle ${r0(warm.candle)} ms (${warm.sym})`);
    await ctx.close();
  }
  const pick = (arr, k) => r0(med(arr.map((x) => x[k])));
  const sumLoad = (arr) => ({ ttfb: pick(arr, 'ttfb'), fcp: pick(arr, 'fcp'), lcp: pick(arr, 'lcp'), dcl: pick(arr, 'dcl'), candle: pick(arr, 'candle'), fresh: pick(arr, 'fresh'), ws: pick(arr, 'ws'), tick: pick(arr, 'tick'),
    reqs: pick(arr, 'reqs'), wireKB: r0(med(arr.map((x) => x.wire)) / 1024), jsRawKB: r0(med(arr.map((x) => x.jsRaw)) / 1024), jsWireKB: r0(med(arr.map((x) => x.jsWire)) / 1024),
    cssRawKB: r0(med(arr.map((x) => x.cssRaw)) / 1024), cssWireKB: r0(med(arr.map((x) => x.cssWire)) / 1024), jsN: pick(arr, 'jsN'), cssN: pick(arr, 'cssN'), revalidated: pick(arr, 'revalidated'),
    ltCount: pick(arr, 'ltCount'), ltTotal: pick(arr, 'ltTotal'), ltMax: pick(arr, 'ltMax') });
  const mm = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { shown: r0(med(v.map((x) => x.shown))), fresh: r0(med(v.map((x) => x.fresh))) }]));
  return { cold: sumLoad(res.cold), warm: sumLoad(res.warm), pan: { ltCount: pick(res.pan, 'ltCount'), ltTotal: pick(res.pan, 'ltTotal'), ltMax: pick(res.pan, 'ltMax') },
    symFirst: mm(res.symCold), symCached: mm(res.symWarm), tf: mm(res.tf), four: { ms: pick(res.four, 'ms'), ltTotal: pick(res.four, 'ltTotal'), ltMax: pick(res.four, 'ltMax') }, raw: res };
}

// Live ticks with --tickinds indicators (default 8) on BTCUSDT 1m: tick-to-paint = candle websocket message -> the animation frame in which
// the chart draws the updated series (a rAF registered right after the first series update following the message runs
// in the same frame as the chart's own render callback). Also long tasks while streaming.
async function tickScenario(browser, devices, base, profile, secs) {
  const ctx = await newCtx(browser, profile, devices);
  const page = await ctx.newPage();
  await throttle(page, ctx, profile);
  await page.goto(`${base}/vi/tools/chart?sym=BTCUSDT&tf=1m`, { waitUntil: 'commit', timeout: 60000 });
  await page.waitForFunction(() => window.BCChart && BCChart.pane.loadedSym && BCChart.bars.length > 50, null, { timeout: 60000 });
  await page.evaluate(() => { BCChart.setSymbol('BTCUSDT'); BCChart.setTf('1m'); }); // (a deep link can be lost on slow networks before the hub fix)
  await page.waitForFunction(() => BCChart.pane.loadedSym === 'BTCUSDT' && BCChart.layout.tf === '1m' && BCChart.bars.length > 50, null, { timeout: 60000 });
  await page.evaluate((k) => { for (const id of ['EMA', 'SMA', 'BB', 'RSI', 'MACD', 'SUPERTREND', 'VWAP', 'STOCH'].slice(0, k)) { try { BCChart.addIndicator(id); } catch (e) { /* unknown id */ } } }, TICK_INDS);
  await sleep(1500);
  await page.evaluate(() => {
    const M = window.__perf; M.tp = []; M.lt = []; M.pend = null;
    const proto = Object.getPrototypeOf(BCChart.series);
    const wrap = (k) => { const o = proto[k]; proto[k] = function () { if (M.pend != null) { const t0 = M.pend; M.pend = null; requestAnimationFrame(() => M.tp.push(performance.now() - t0)); } return o.apply(this, arguments); }; };
    wrap('update'); wrap('setData');
  });
  await sleep(secs * 1000);
  const r = await page.evaluate(() => { const M = window.__perf; const lt = M.lt; return { inds: BCChart.layout.indicators.length, samples: M.tp.slice(), ltCount: lt.length, ltTotal: lt.reduce((a, [, d]) => a + d, 0), ltMax: lt.reduce((a, [, d]) => Math.max(a, d), 0) }; });
  await ctx.close();
  const v = r.samples.sort((a, b) => a - b); const q = (p) => (v.length ? Math.round(v[Math.min(v.length - 1, Math.floor(p * v.length))]) : null);
  return { secs, indicators: r.inds, n: v.length, p50: q(0.5), p90: q(0.9), max: v.length ? Math.round(v[v.length - 1]) : null, ltCount: r.ltCount, ltTotal: Math.round(r.ltTotal), ltMax: Math.round(r.ltMax) };
}

async function soak(browser, devices, base, minutes) {
  const ctx = await newCtx(browser, 'desktop', devices);
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page); await cdp.send('Performance.enable');
  await page.goto(`${base}/vi/tools/chart?sym=BTCUSDT&tf=1m`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__perf && window.__perf.candle != null, null, { timeout: 60000 });
  const snap = async () => { await cdp.send('HeapProfiler.collectGarbage').catch(() => {}); const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value])); return { heapMB: +(m.JSHeapUsedSize / 1048576).toFixed(1), nodes: m.Nodes, listeners: m.JSEventListeners }; };
  await sleep(5000);
  const start = await snap(); const marks = [start];
  for (let k = 1; k <= minutes; k++) { await sleep(60000); marks.push(await snap()); }
  await ctx.close();
  return { minutes, start, end: marks[marks.length - 1], marks };
}

(async () => {
  const srv = await startServer();
  const base = `${H2 ? 'https' : 'http'}://127.0.0.1:${PORT}`;
  console.log(`chart perf server ${base} (${H2 ? 'h2' : 'http/1.1'}; html ${DIR})`);
  if (arg('serve-only', false)) return;
  const { chromium, devices } = require('playwright');
  const browser = await chromium.launch({ args: ['--enable-precise-memory-info'] });
  const out = { at: new Date().toISOString(), proto: H2 ? 'h2' : 'http/1.1', runs: RUNS };
  if (RUNS > 0) for (const p of PROFILES) { console.log(`profile ${p}`); out[p] = await runProfile(browser, devices, base, p); }
  if (TICK) { out.tick = {}; for (const p of PROFILES) { console.log(`tick ${p}`); out.tick[p] = await tickScenario(browser, devices, base, p, TICK); } }
  if (SOAK) { console.log(`soak ${SOAK} min`); out.soak = await soak(browser, devices, base, SOAK); }
  await browser.close(); srv.close();
  const brief = JSON.parse(JSON.stringify(out)); for (const p of PROFILES) if (brief[p]) delete brief[p].raw;
  console.log(JSON.stringify(brief, null, 1));
  if (OUT) fs.writeFileSync(path.resolve(OUT), JSON.stringify(out, null, 1));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
