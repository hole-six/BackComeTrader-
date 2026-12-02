// App verification sweep (task app-verify, port 4379).
// Walks every built /app and /vi/app page at 1440 and 390, dark and light, signed in (demo) and, for the public auth
// pages, signed out. Per page it records: page errors, console errors, same-origin responses >= 400, images that did not
// decode, horizontal overflow, and every same-origin link (then checks each link target exists in dist/).
//
//   node scripts/serve.mjs 4379 &      (after MSYS_NO_PATHCONV=1 node build.mjs --only=src/pages/app)
//   node devtools/verify-app-4379.cjs [--base=http://localhost:4379] [--only=/app/settings] [--quick]
// Writes docs/research/rea/app/verify/sweep.json. Exit code 1 when any page has a problem.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const BASE = (process.argv.find((a) => a.startsWith('--base=')) || '--base=http://localhost:4379').slice(7);
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
const QUICK = process.argv.includes('--quick');
const OUT = path.join(ROOT, 'docs', 'research', 'rea', 'app', 'verify');

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else if (e.name === 'index.html') out.push(p);
  }
  return out;
}
const toRoute = (f) => '/' + path.relative(DIST, path.dirname(f)).split(path.sep).join('/');
let routes = [...walk(path.join(DIST, 'app')), ...walk(path.join(DIST, 'vi', 'app'))].map(toRoute).sort();
if (ONLY) routes = routes.filter((r) => r.startsWith(ONLY) || r.replace(/^\/vi/, '').startsWith(ONLY));
if (QUICK) routes = routes.filter((r) => !/\/quiz\/\d+$|\/academy\/[^/]+\/[^/]+$|\/docs\/exchanges\/[^/]+$/.test(r) || /forex-basics\/(what-is-forex|quiz\/1)$|exchanges\/(exness|okx)$/.test(r));
const PUBLIC = /\/app\/(login|register|forgot-password|reset-password|auth\/reset-password|auth\/google|logout|auth\/logout)$/;

function existsInDist(u) {
  const p = decodeURIComponent(u.pathname);
  if (p.startsWith('/api/')) return true; // API calls are runtime, not pages
  const f = path.join(DIST, p);
  if (fs.existsSync(f) && fs.statSync(f).isFile()) return true;
  if (fs.existsSync(path.join(f, 'index.html'))) return true;
  if (fs.existsSync(f + '.html')) return true;
  return false;
}

async function makeCtx(browser, { w, theme, login }) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w > 800 ? 900 : 844 }, deviceScaleFactor: 1, locale: 'en-US', timezoneId: 'Asia/Ho_Chi_Minh', serviceWorkers: 'block' });
  await ctx.route((u) => !/^https?:\/\/(localhost|127\.0\.0\.1)/.test(u.toString()), (r) => r.abort());
  await ctx.addInitScript((o) => {
    try {
      if (!sessionStorage.getItem('__init')) {
        sessionStorage.setItem('__init', '1');
        localStorage.clear();
        localStorage.setItem('theme', o.theme);
        localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false }));
        localStorage.setItem('tg_link_prompt_snooze_until', String(Date.now() + 9e9));
      }
      sessionStorage.setItem('bct_mode', 'demo');
      if (o.login) localStorage.setItem('bct_demo_session', '1'); else localStorage.removeItem('bct_demo_session');
      // No real sockets in the sweep: the ticker is checked separately with a fake feed.
      window.WebSocket = function () { return { readyState: 3, close() {}, send() {}, addEventListener() {}, set onclose(f) {}, set onopen(f) {}, set onmessage(f) {}, set onerror(f) {} }; };
      window.WebSocket.OPEN = 1;
    } catch (e) {}
  }, { theme, login });
  return ctx;
}

async function visit(page, route) {
  const rec = { route, errors: [], console: [], bad: [], images: [], overflow: null, links: [], final: null, theme: null };
  const onErr = (e) => rec.errors.push(e.message);
  const onCon = (m) => { if (m.type() === 'error' && !/net::ERR_FAILED|ERR_BLOCKED|Failed to load resource: net::/.test(m.text())) rec.console.push(m.text().slice(0, 300)); };
  const onResp = (r) => { const u = r.url(); if (u.startsWith(BASE) && r.status() >= 400 && !/\/api\//.test(u)) rec.bad.push(r.status() + ' ' + u.slice(BASE.length)); };
  page.on('pageerror', onErr); page.on('console', onCon); page.on('response', onResp);
  try {
    await page.goto(BASE + route, { waitUntil: 'load', timeout: 30000 });
    await page.waitForTimeout(700);
    await page.waitForLoadState('load'); // a client redirect (guard, /app root) settles first
    // scroll through so lazy images load, then back to top
    await page.evaluate(async () => { const h = document.documentElement.scrollHeight; for (let y = 0; y < h; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 30)); } window.scrollTo(0, 0); });
    await page.waitForTimeout(250);
    const evalOnce = () => page.evaluate(() => {
      const de = document.documentElement;
      const over = de.scrollWidth - window.innerWidth;
      const wide = [];
      if (over > 1) for (const el of document.querySelectorAll('body *')) { const b = el.getBoundingClientRect(); if (b.right > window.innerWidth + 1 && b.width > 0 && getComputedStyle(el).position !== 'fixed') { wide.push((el.className && String(el.className).slice(0, 60)) || el.tagName); if (wide.length > 5) break; } }
      const imgs = [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && (i.currentSrc || i.src) && i.offsetParent !== null).map((i) => i.currentSrc || i.src);
      const links = [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href'));
      // visible legacy brand: the app shows BackComTrader for every company mention ("Backcom" alone is legacy)
      const legacy = [...new Set(((document.body ? document.body.innerText : '').match(/.{0,24}\bBackcom\b(?!Trader).{0,16}/g) || []).filter((m) => !/Backcom, Admin|Backcom, Admin/.test(m)))].slice(0, 4);
      return { over, wide, imgs, links, legacy, theme: de.getAttribute('data-theme'), lang: de.lang, path: location.pathname + location.search };
    });
    let r; try { r = await evalOnce(); } catch (e) { await page.waitForLoadState('load'); await page.waitForTimeout(800); r = await evalOnce(); }
    rec.overflow = r.over > 1 ? { px: r.over, els: r.wide } : null;
    rec.images = r.imgs.map((s) => s.replace(BASE, ''));
    rec.legacy = r.legacy.length ? r.legacy : null; rec.links = r.links; rec.theme = r.theme; rec.lang = r.lang; rec.final = r.path;
  } catch (e) {
    // action routes (OAuth callback, logout) redirect straight away by design: a destroyed context there is expected
    if (/\/(auth\/google|logout|auth\/logout)$/.test(route) && /context was destroyed|navigation/i.test(e.message)) rec.final = '(redirected) ' + page.url().slice(BASE.length);
    else rec.errors.push('NAV ' + e.message.split('\n')[0]);
  }
  page.off('pageerror', onErr); page.off('console', onCon); page.off('response', onResp);
  return rec;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const combos = [];
  for (const w of [1440, 390]) for (const theme of ['dark', 'light']) combos.push({ w, theme, login: true });
  const pub = routes.filter((r) => PUBLIC.test(r));
  for (const w of [1440, 390]) for (const theme of ['dark', 'light']) combos.push({ w, theme, login: false, only: pub });
  const all = [];
  await Promise.all(combos.map(async (c) => {
    const ctx = await makeCtx(browser, c);
    const page = await ctx.newPage();
    for (const route of (c.only || routes.filter((x) => !/\/(logout|auth\/logout|auth\/google)$/.test(x)))) {
      const rec = await visit(page, route);
      rec.w = c.w; rec.mode = c.theme; rec.login = c.login;
      if (rec.theme !== c.theme && !rec.errors.length) rec.themeMismatch = rec.theme;
      // a signed-in visit must stay in the app (no bounce to login); the /app root lands on the dashboard
      if (c.login && rec.final && /\/login/.test(rec.final)) rec.errors.push('bounced to ' + rec.final);
      all.push(rec);
    }
    await ctx.close();
  }));
  await browser.close();

  // Link check (same-origin targets must exist in dist/).
  const linkMap = new Map();
  for (const r of all) for (const h of r.links) {
    if (!h || /^(mailto:|tel:|javascript:|#)/.test(h)) continue;
    let u; try { u = new URL(h, BASE + r.route); } catch { continue; }
    if (u.origin !== new URL(BASE).origin) { if (/app\.backcom\.io/.test(u.host)) linkMap.set('EXT-APP ' + u.href, (linkMap.get('EXT-APP ' + u.href) || new Set()).add(r.route)); continue; }
    if (!existsInDist(u)) linkMap.set(u.pathname, (linkMap.get(u.pathname) || new Set()).add(r.route));
  }
  const broken = [...linkMap].map(([href, from]) => ({ href, from: [...from].slice(0, 5), count: from.size }));
  const problems = all.filter((r) => r.errors.length || r.console.length || r.bad.length || r.images.length || r.overflow || r.themeMismatch || r.legacy)
    .map(({ links, ...r }) => r);
  const summary = { base: BASE, at: new Date().toISOString(), routes: routes.length, visits: all.length, problemVisits: problems.length, brokenLinks: broken.length };
  fs.writeFileSync(path.join(OUT, 'sweep.json'), JSON.stringify({ summary, problems, broken }, null, 1));
  console.log(JSON.stringify(summary));
  for (const p of problems.slice(0, 80)) console.log(`${p.w} ${p.mode} ${p.login ? 'in ' : 'out'} ${p.route}`, JSON.stringify({ e: p.errors, c: p.console, b: p.bad, i: p.images, o: p.overflow, t: p.themeMismatch, brand: p.legacy }));
  for (const b of broken) console.log('BROKEN', b.href, '<-', b.from.join(', '), b.count);
  process.exit(problems.length || broken.length ? 1 : 0);
})();
