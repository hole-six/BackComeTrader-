// Regression check for the in-app Tools section (/app/tools/*, /vi/app/tools/*): every tool must render and react to
// input on a DIRECT load and after an in-app ROUTER swap (dashboard -> Tools -> tool -> other tool -> back), in EN and
// VI, at desktop 1440 and phone 390, with no page errors and no horizontal scroll.
//
// It runs its own small server with a faked signed-in session (no demo flag, no real credentials):
//   /api/user/profile, /api/user/me, /api/auth/me -> a fake member (assets/js/app/mock/user.json profile)
//   /api/auth/refresh -> 200;  any other /api/* -> 404 {message:"not_found"} (api.js then uses its demo answers)
//   /data/* -> proxied to the live site (economic calendar feed)
//   HTML: from --dir (a local build) or, with --live, proxied from the live site
//   /assets/*: from the working tree, or with --live / --live-assets proxied from the live site (tests deployed JS/CSS)
//
//   BUILD_OUT=.out-apptools node build.mjs --only=app
//   node devtools/verify-app-tools.cjs --dir=.out-apptools            # local build + working-tree assets
//   node devtools/verify-app-tools.cjs --live                         # everything from https://backcomtrader.vn
//   [--port=4385] [--origin=https://backcomtrader.vn] [--only=economic-calendar] [--w=1440,390] [--lang=vi,en] [--shots=<dir>] [--headed] [--serve]
// Exit code 1 when any check fails.
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const flag = (k) => process.argv.includes(`--${k}`);
const ROOT = path.resolve(__dirname, '..');
const LIVE = flag('live');
const LIVE_ASSETS = LIVE || flag('live-assets');
const DIR = path.resolve(ROOT, arg('dir', '.out-apptools'));
const PORT = Number(arg('port', 4385));
const ORIGIN = new URL(arg('origin', 'https://backcomtrader.vn'));
const ONLY = arg('only', '');
const SHOTS = arg('shots', '');
const BASE = `http://127.0.0.1:${PORT}`;
const USER = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/js/app/mock/user.json'), 'utf8')).profile; } catch (e) { return { id: 1, name: 'QA', email: 'qa@example.invalid', email_verified_at: '2026-01-01T00:00:00Z' }; } })();
USER.email = 'qa@example.invalid'; USER.name = 'QA Tools';

// --------------------------------------------------------------------------------------------- server
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const json = (res, code, body) => res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));
function proxy(req, res) {
  const up = https.request({ host: ORIGIN.host, path: req.url, method: req.method, headers: { accept: req.headers.accept || '*/*', 'user-agent': 'bct-qa-tools', 'accept-encoding': 'identity' } }, (r) => {
    const h = { 'content-type': r.headers['content-type'] || 'application/octet-stream', 'cache-control': 'no-store' };
    if (r.headers.location) h.location = r.headers.location.replace(ORIGIN.origin, '');
    res.writeHead(r.statusCode, h); r.pipe(res);
  });
  up.on('error', () => { if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' }); res.end('bad gateway'); });
  up.end();
}
function sendFile(res, file) {
  fs.readFile(file, (err, body) => {
    if (err) { res.writeHead(404, { 'content-type': 'text/html' }).end('<!doctype html><title>404</title>404'); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
  });
}
function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://x');
      const p = decodeURIComponent(u.pathname);
      if (/^\/api\/(user\/profile|user\/me)$/.test(p)) return json(res, 200, { success: true, message: 'ok', data: USER });
      if (p === '/api/auth/me') return json(res, 200, { success: true, data: { user: USER } });
      if (p === '/api/auth/refresh') return json(res, 200, { success: true, data: {} });
      if (p.startsWith('/api/')) return json(res, 404, { success: false, message: 'not_found' });
      if (p.startsWith('/data/')) return proxy(req, res);
      if (p.startsWith('/assets/')) {
        if (LIVE_ASSETS) return proxy(req, res);
        const f = path.join(ROOT, p); if (!f.startsWith(path.join(ROOT, 'assets'))) return res.writeHead(403).end();
        return sendFile(res, f);
      }
      if (LIVE) return proxy(req, res);
      let file = path.join(DIR, p);
      if (!file.startsWith(DIR)) return res.writeHead(403).end();
      try { if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html'); } catch (e) { if (!path.extname(file)) file = path.join(file, 'index.html'); }
      if (!fs.existsSync(file) && fs.existsSync(path.join(ROOT, p)) && /^\/(fonts|img)\//.test(p)) file = path.join(ROOT, p);
      sendFile(res, file);
    });
    srv.listen(PORT, '127.0.0.1', () => resolve(srv));
  });
}

// --------------------------------------------------------------------------------------------- checks per tool
// probe(page) runs in the page: returns {ok, detail}. act(page) exercises one control and returns {ok, detail}.
const TOOLS = [
  {
    slug: 'forex-market-hours',
    probe: () => { const r = document.querySelector('#main [data-bcs-root]'); if (!r) return { ok: false, detail: 'no [data-bcs-root]' };
      const sel = r.querySelector('[data-bcs=tz]'); const opts = sel ? sel.options.length : 0;
      const clocks = r.querySelectorAll('.bcs-pill').length;
      return { ok: opts > 3 && !sel.disabled && clocks > 3, detail: { opts, disabled: sel && sel.disabled, pills: clocks } }; },
    act: async (page) => {
      const before = await page.$eval('#main [data-bcs-root]', (r) => r.textContent.replace(/\s+/g, ' ').slice(0, 4000));
      await page.selectOption('#main [data-bcs=tz]', 'America/New_York').catch(() => page.selectOption('#main [data-bcs=tz]', { index: 3 }));
      await page.waitForTimeout(400);
      const after = await page.$eval('#main [data-bcs-root]', (r) => r.textContent.replace(/\s+/g, ' ').slice(0, 4000));
      return { ok: before !== after, detail: 'time zone change re-renders the board' };
    },
  },
  {
    slug: 'economic-calendar',
    // the build ships a static week + one time-zone option; the script fills the zone list (the filter panel may live
    // outside the root, e.g. moved to <body> as a drawer) and renders the chosen view
    probe: () => { const r = document.querySelector('#main [data-ecx]'); if (!r) return { ok: false, detail: 'no [data-ecx]' };
      const list = r.querySelector('[data-x="list"]'); const tz = r.querySelector('[data-x="tz"]') || document.querySelector('[data-x="tz"]');
      const days = list ? list.querySelectorAll('.ecx-day, .ecx-r, .ecx-empty').length : 0;
      return { ok: days > 0 && !!tz && tz.options.length > 1, detail: { days, tz: tz && tz.options.length } }; },
    act: async (page) => {
      const tab = await page.$('#main [data-ecx] [data-view="week"], #main [data-ecx] [data-tab="week"], #main [data-ecx] [data-view]:not([aria-pressed="true"]):not([aria-selected="true"])');
      if (!tab) return { ok: false, detail: 'no view tab' };
      const before = await page.$eval('#main [data-ecx]', (r) => r.textContent.length);
      await tab.click(); await page.waitForTimeout(500);
      const after = await page.$eval('#main [data-ecx]', (r) => r.textContent.length);
      const pressed = await tab.evaluate((b) => b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-selected') === 'true' || b.classList.contains('is-on'));
      return { ok: before !== after || pressed, detail: { before, after, pressed } };
    },
  },
  {
    slug: 'position-size-calculator',
    probe: () => { const r = document.querySelector('#main [data-lot-root]'); if (!r) return { ok: false, detail: 'no [data-lot-root]' };
      const lots = r.querySelector('[data-out=lots]'); return { ok: !!lots && /\d/.test(lots.textContent) && lots.textContent.trim() !== '0.00', detail: lots && lots.textContent }; },
    act: async (page) => {
      const before = await page.$eval('#main [data-lot-root] [data-out=lots]', (e) => e.textContent.trim());
      await page.fill('#main [data-lot-root] [data-k=balance]', '50000');
      await page.waitForTimeout(250);
      const after = await page.$eval('#main [data-lot-root] [data-out=lots]', (e) => e.textContent.trim());
      return { ok: before !== after && after !== '0.00', detail: { before, after } };
    },
  },
  {
    slug: 'candlestick-patterns',
    probe: () => { const r = document.querySelector('#main [data-cs-root]'); if (!r) return { ok: false, detail: 'no [data-cs-root]' };
      const cards = r.querySelectorAll('[data-slug]').length; return { ok: cards > 10, detail: { cards } }; },
    act: async (page) => {
      await page.click('#main [data-cs-root] [data-slug]:not([hidden]) > button');
      const open = await page.waitForFunction(() => { const d = document.querySelector('#main [data-cs-root] [data-cs=dialog]'); return d && !d.hidden && d.querySelector('[data-cs=body]').children.length > 0; }, null, { timeout: 3000 }).then(() => true).catch(() => false);
      if (open) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); }
      const closed = await page.$eval('#main [data-cs-root] [data-cs=dialog]', (d) => d.hidden).catch(() => false);
      const flt = await page.$('#main [data-cs-root] [data-group="bear"]');
      let filtered = false;
      if (flt) { await flt.click(); await page.waitForTimeout(150); filtered = await page.$$eval('#main [data-cs-root] [data-slug]', (l) => l.some((x) => x.hidden) && l.some((x) => !x.hidden)); await page.click('#main [data-cs-root] [data-group="all"]').catch(() => {}); }
      return { ok: open && closed && filtered, detail: { open, closed, filtered } };
    },
  },
  {
    slug: 'fear-greed-index',
    probe: () => { const r = document.querySelector('#main [data-fg-root]'); if (!r) return { ok: false, detail: 'no [data-fg-root]' };
      const txt = r.textContent.replace(/\s+/g, ' ').trim(); const svg = r.querySelector('svg');
      return { ok: txt.length > 40 && !!svg && /\d/.test(txt), detail: { len: txt.length, svg: !!svg } }; },
    act: async (page) => {
      const b = await page.$('#main [data-fg-root] button, #main [data-fg-root] [role=tab], #main [data-fg-root] a[href^="#"]');
      if (!b) return { ok: true, detail: 'static gauge (no control)' };
      await b.click().catch(() => {}); return { ok: true, detail: 'clicked' };
    },
  },
  {
    // routed, not listed on the index (as in the source app): reached from the tools index URL / other links
    slug: 'rebate-comparison', unlisted: true, sel: '#main [data-at-sort]',
    probe: () => { const r = document.querySelector('#main [data-at-sort]'); if (!r) return { ok: false, detail: 'no [data-at-sort] table' };
      const names = Array.from(r.querySelectorAll('tbody tr')).map((tr) => tr.dataset.name);
      const okSet = names.length === 3 && ['exness', 'xm', 'vantage'].every((n) => names.includes(n));
      return { ok: okSet && !/backcom.io/i.test(r.innerHTML), detail: { names } }; },
    act: async (page) => {
      const first = () => page.$eval('#main [data-at-sort] tbody tr', (tr) => tr.dataset.name);
      await page.click('#main [data-at-sort] th button[data-k="name"]'); const a = await first();
      await page.click('#main [data-at-sort] th button[data-k="name"]'); const z = await first();
      const sort = await page.$eval('#main [data-at-sort] th button[data-k="name"]', (b) => b.closest('th').getAttribute('aria-sort'));
      return { ok: a === 'exness' && z === 'xm' && sort === 'descending', detail: { a, z, sort } };
    },
  },
];

// ------------------------------------------------------------------------------------------------ runner
const results = [];
function check(id, pass, detail) { results.push({ id, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id}${pass ? '' : '  -> ' + JSON.stringify(detail).slice(0, 400)}`); }
const appBase = (lang) => (lang === 'vi' ? '/vi/app' : '/app');

async function newCtx(browser, w) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w < 600 ? 844 : 900 }, isMobile: w < 600, hasTouch: w < 600, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', serviceWorkers: 'block' });
  await ctx.addInitScript(() => {
    try {
      if (!sessionStorage.getItem('__qa')) {
        sessionStorage.setItem('__qa', '1');
        localStorage.clear();
        localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false }));
        localStorage.setItem('tg_link_prompt_snooze_until', String(Date.now() + 9e9));
      }
    } catch (e) { /* noop */ }
  });
  ctx.setDefaultTimeout(6000);
  await ctx.route(/googletagmanager|google-analytics|facebook\.net|clarity\.ms|telegram\.org|binance/, (r) => r.abort());
  return ctx;
}
function watch(page) {
  page.__errs = [];
  page.on('pageerror', (e) => page.__errs.push(`pageerror: ${e.message} @ ${String(e.stack || '').split('\n').slice(1, 3).join(' ').replace(/\s+/g, ' ').slice(0, 220)} (on ${page.url()})`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|favicon|alternative\.me|CORS/i.test(m.text())) page.__errs.push('console: ' + m.text().slice(0, 200)); });
}
async function verifyTool(page, x, tag) {
  const ok = await page.waitForFunction(x.probe, null, { timeout: 12000, polling: 200 }).then(() => true).catch(() => false);
  const pr = await page.evaluate(x.probe).catch((e) => ({ ok: false, detail: String(e) }));
  check(`${tag} renders`, ok && pr.ok, pr.detail);
  // one retry: a click can land while a transient overlay (toast, view transition) is up
  const run = () => x.act(page).catch((e) => ({ ok: false, detail: String(e).split('\n').filter((l) => /Error|intercepts|not visible|not stable|outside/.test(l)).slice(-3).join(' | ') }));
  let a = await run();
  if (!a.ok) { const first = a.detail; await page.waitForTimeout(600); a = await run(); if (a.ok) console.log(`  (retry) ${tag} interactive: first try ${JSON.stringify(first).slice(0, 240)}`); }
  check(`${tag} interactive`, a.ok, a.detail);
  const sx = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  check(`${tag} no horizontal scroll`, sx.sw <= sx.cw + 1, sx);
  const css = await page.evaluate((sel) => { const r = document.querySelector(sel || '#main .bct-tool'); if (!r) return null; const s = getComputedStyle(r); return { display: s.display, w: r.getBoundingClientRect().width }; }, x.sel);
  check(`${tag} tool CSS applied`, css && css.w > 200, css);
}

(async () => {
  const srv = await serve();
  console.log(`server ${BASE} (html ${LIVE ? ORIGIN.origin : DIR}, assets ${LIVE_ASSETS ? ORIGIN.origin : 'working tree'})`);
  if (flag('serve')) return; // --serve: only run the fake-session server (manual QA)
  const browser = await chromium.launch({ headless: !flag('headed') });
  const tools = TOOLS.filter((x) => !ONLY || x.slug === ONLY);
  try {
    for (const w of (arg('w', '1440,390')).split(',').map(Number)) {
      for (const lang of arg('lang', 'vi,en').split(',')) {
        const ctx = await newCtx(browser, w);
        // 1. direct loads
        for (const x of tools) {
          const page = await ctx.newPage(); watch(page);
          const res = await page.goto(BASE + appBase(lang) + '/tools/' + x.slug, { waitUntil: 'domcontentloaded' });
          const tag = `${lang} ${w} direct ${x.slug}`;
          if (!res || res.status() !== 200) { check(`${tag} HTTP 200`, false, res && res.status()); await page.close(); continue; }
          await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
          await verifyTool(page, x, tag);
          if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `${lang}-${w}-direct-${x.slug}.png`), fullPage: false }); }
          check(`${tag} no page errors`, page.__errs.length === 0, page.__errs);
          await page.close();
        }
        // 2. router: dashboard -> Tools (sidebar / bottom-bar link) -> each tool card -> other tool -> back
        {
          const page = await ctx.newPage(); watch(page);
          await page.goto(BASE + appBase(lang) + '/dashboard', { waitUntil: 'domcontentloaded' });
          await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
          const hasRouter = await page.waitForFunction(() => !!window.BCTRouter, null, { timeout: 8000 }).then(() => true).catch(() => false);
          check(`${lang} ${w} router active on dashboard`, hasRouter, '');
          const loadsBefore = await page.evaluate(() => performance.getEntriesByType('navigation').length && performance.timeOrigin);
          const toolsHref = appBase(lang) + '/tools';
          // the sidebar "Tools" item (desktop; on a phone it sits in the drawer, so the router is driven directly)
          const navLink = page.locator(`a[data-nav="tools"][href="${toolsHref}"]:visible`).first();
          if (await navLink.count()) await navLink.click(); else await page.evaluate((href) => window.BCTRouter.go(href), toolsHref);
          const idx = await page.waitForFunction(() => document.querySelectorAll('#main .at-grid .at-card').length >= 5, null, { timeout: 8000 }).then(() => true).catch(() => false);
          check(`${lang} ${w} router tools index`, idx && (await page.evaluate(() => performance.timeOrigin)) === loadsBefore, page.url());
          for (const x of tools) {
            const tag = `${lang} ${w} router ${x.slug}`;
            // click the card / link in the page like a user (router intercepts it)
            const sel = `#main a[href="${appBase(lang)}/tools/${x.slug}"]`;
            if (x.unlisted) await page.evaluate((href) => window.BCTRouter.go(href), appBase(lang) + '/tools/' + x.slug);
            else {
              if (!(await page.$(sel))) { await page.evaluate((href) => window.BCTRouter.go(href), toolsHref); await page.waitForSelector(sel, { timeout: 6000 }).catch(() => {}); }
              await page.click(sel);
            }
            await page.waitForFunction((s) => location.pathname.endsWith('/tools/' + s) && document.querySelector(`#main [data-tool="${s}"]`), x.slug, { timeout: 8000 }).catch(() => {});
            check(`${tag} same document (no full reload)`, (await page.evaluate(() => performance.timeOrigin)) === loadsBefore, page.url());
            await verifyTool(page, x, tag);
            if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${lang}-${w}-router-${x.slug}.png`), fullPage: false });
          }
          // back through history re-initialises the previous tool
          if (tools.length > 1) {
            await page.goBack(); const prev = tools[tools.length - 2];
            await page.waitForFunction((s) => location.pathname.endsWith('/tools/' + s) && document.querySelector(`#main [data-tool="${s}"]`), prev.slug, { timeout: 8000 }).catch(() => {});
            await verifyTool(page, prev, `${lang} ${w} back ${prev.slug}`);
          }
          // leave to the dashboard and come back to a tool again (second visit: fresh init, no duplicate timers)
          await page.evaluate((href) => window.BCTRouter.go(href), appBase(lang) + '/dashboard');
          await page.waitForFunction(() => /\/dashboard$/.test(location.pathname) && !document.querySelector('#main [data-tool]'), null, { timeout: 8000 }).catch(() => {});
          const leak = await page.evaluate(() => ({ bodyWidgets: document.querySelectorAll('body > [data-x], body > .ecx-panel, body > .ecx-ov').length, pageScripts: document.querySelectorAll('script[src*="/assets/js/pages/"]').length, overflow: document.body.style.overflow || document.documentElement.style.overflow }));
          check(`${lang} ${w} leaving tools leaves nothing behind`, !leak.bodyWidgets && !leak.pageScripts && leak.overflow !== 'hidden', leak);
          const again = tools[0];
          await page.evaluate((href) => window.BCTRouter.go(href), appBase(lang) + '/tools/' + again.slug);
          await page.waitForFunction((s) => document.querySelector(`#main [data-tool="${s}"]`), again.slug, { timeout: 8000 }).catch(() => {});
          await verifyTool(page, again, `${lang} ${w} revisit ${again.slug}`);
          check(`${lang} ${w} router no page errors`, page.__errs.length === 0, page.__errs);
          await page.close();
        }
        await ctx.close();
      }
    }
  } finally {
    await browser.close(); srv.close();
  }
  const fail = results.filter((r) => !r.pass);
  console.log(`\n${results.length - fail.length}/${results.length} passed`);
  process.exit(fail.length ? 1 : 0);
})();
