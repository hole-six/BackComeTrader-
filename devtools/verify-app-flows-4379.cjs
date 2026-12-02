// App verification: interactive flows (task app-verify, port 4379). Complements verify-app-4379.cjs (static sweep).
//   1. auth guard + demo login (validation, callbackUrl) + logout
//   2. sidebar / drawer / bottom-bar navigation through every app nav target, EN and VI, 1440 and 390
//   3. theme toggle (persists across reload) and language switch (keeps route + query)
//   4. live ticker fed through a fake Binance WebSocket; dashboard chart period tabs
//   5. every form submitted empty shows a validation message and does not navigate
//   6. site header Login button and app links (src/layout/nav-data.mjs) point to the local app
// Writes docs/research/rea/app/verify/flows.json. Exit code 1 when any check fails.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BASE = (process.argv.find((a) => a.startsWith('--base=')) || '--base=http://localhost:4379').slice(7);
const OUT = path.join(ROOT, 'docs', 'research', 'rea', 'app', 'verify');
const results = [];
const check = (id, name, pass, detail = '') => { results.push({ id, name, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${name}${pass ? '' : '  -> ' + JSON.stringify(detail)}`); };

async function ctxOf(browser, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: o.w || 1440, height: o.w && o.w < 800 ? 844 : 900 }, locale: 'en-US', timezoneId: 'Asia/Ho_Chi_Minh', serviceWorkers: 'block' });
  await ctx.route((u) => !/^https?:\/\/(localhost|127\.0\.0\.1)/.test(u.toString()), (r) => r.abort());
  await ctx.addInitScript((o) => {
    try {
      if (!sessionStorage.getItem('__init')) {
        sessionStorage.setItem('__init', '1'); localStorage.clear();
        if (o.login) localStorage.setItem('bct_demo_session', '1');
        localStorage.setItem('theme', o.theme || 'dark');
        localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false }));
        localStorage.setItem('tg_link_prompt_snooze_until', String(Date.now() + 9e9));
      }
      sessionStorage.setItem('bct_mode', 'demo');
    } catch (e) {}
  }, o);
  if (!o.ws) await ctx.routeWebSocket(/.*/, () => {}); // swallow sockets (never connect to Binance)
  return ctx;
}
async function open(ctx, p) {
  const page = await ctx.newPage(); page.__errs = [];
  page.on('pageerror', (e) => page.__errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|WebSocket/.test(m.text())) page.__errs.push('console: ' + m.text()); });
  await page.goto(BASE + p, { waitUntil: 'load' }); await page.waitForTimeout(500);
  return page;
}
const vis = (page, sel) => page.$$eval(sel, (l) => l.filter((e) => !e.hidden && e.offsetParent !== null && e.textContent.trim()).map((e) => e.textContent.trim()));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();

  // ------------------------------------------------------------------ 1. guard, login, logout
  for (const lang of ['en', 'vi']) {
    const pre = lang === 'vi' ? '/vi/app' : '/app';
    const ctx = await ctxOf(browser, { login: false });
    const page = await open(ctx, pre + '/settings/profile');
    await page.waitForURL(/\/login/, { timeout: 8000 }).catch(() => {});
    const u = new URL(page.url());
    check(`F1.guard.${lang}`, 'signed-out /settings/profile redirects to login with callbackUrl', u.pathname === pre + '/login' && /settings\/profile/.test(u.searchParams.get('callbackUrl') || ''), page.url());
    await page.click('[data-login] button[type=submit]'); await page.waitForTimeout(300);
    const empty = await vis(page, '[data-login] .ap-err');
    check(`F1.login.empty.${lang}`, 'empty submit shows email + password required', empty.length >= 2, empty);
    await page.fill('[data-login] input[name=email]', 'not-an-email'); await page.fill('[data-login] input[name=password]', 'x');
    await page.click('[data-login] button[type=submit]'); await page.waitForTimeout(300);
    const bad = await vis(page, '[data-login] .ap-err');
    check(`F1.login.invalid.${lang}`, 'invalid email shows an email error and stays on login', bad.length >= 1 && /\/login/.test(page.url()), bad);
    await page.fill('[data-login] input[name=email]', 'demo@example.com'); await page.fill('[data-login] input[name=password]', 'Demo1234');
    await Promise.all([page.waitForURL(/settings\/profile/, { timeout: 10000 }).catch(() => {}), page.click('[data-login] button[type=submit]')]);
    check(`F1.login.ok.${lang}`, 'valid demo login returns to callbackUrl', new URL(page.url()).pathname === pre + '/settings/profile', page.url());
    // logout through the account menu link (desktop) -> /logout -> /login
    const out = await page.$eval('[data-signout]', (a) => a.getAttribute('href')).catch(() => null);
    await page.goto(BASE + (out || pre + '/logout')); await page.waitForURL(/\/login/, { timeout: 8000 }).catch(() => {});
    const sess = await page.evaluate(() => localStorage.getItem('bct_demo_session'));
    check(`F1.logout.${lang}`, 'sign out clears the demo session and lands on login', /\/login/.test(page.url()) && !sess && out === pre + '/logout', { url: page.url(), sess, out });
    await page.goto(BASE + pre + '/dashboard'); await page.waitForURL(/\/login/, { timeout: 8000 }).catch(() => {});
    check(`F1.relock.${lang}`, 'after logout /dashboard is guarded again', /\/login/.test(page.url()), page.url());
    check(`F1.errors.${lang}`, 'no page errors in the auth flow', page.__errs.length === 0, page.__errs);
    await ctx.close();
  }

  // ------------------------------------------------------------------ 2. navigation
  for (const w of [1440, 390]) for (const lang of ['en', 'vi']) {
    const pre = lang === 'vi' ? '/vi/app' : '/app';
    const ctx = await ctxOf(browser, { login: true, w });
    const page = await open(ctx, pre + '/dashboard');
    const sel = w > 1023 ? 'aside a[href^="' + pre + '/"]' : '#ap-drawer a[href^="' + pre + '/"], .ap-bnav a[href^="' + pre + '/"]';
    const hrefs = [...new Set(await page.$$eval(sel, (l) => l.map((a) => a.getAttribute('href'))))].filter((h) => !/\/logout$/.test(h));
    const bad = [];
    for (const h of hrefs) {
      await page.goto(BASE + pre + '/dashboard'); await page.waitForTimeout(250);
      if (w <= 1023 && !(await page.$(`.ap-bnav a[href="${h}"]`))) { await page.locator('[data-drawer-open]:visible').first().click().catch(() => {}); await page.waitForTimeout(250); await page.$$eval('#ap-drawer [data-group-toggle][aria-expanded=false]', (b) => b.forEach((x) => x.click())); }
      else if (w > 1023) await page.$$eval('aside [data-group-toggle][aria-expanded=false]', (b) => b.forEach((x) => x.click()));
      const loc = w > 1023 ? page.locator(`aside a[href="${h}"]`).first() : (await page.$(`.ap-bnav a[href="${h}"]`)) ? page.locator(`.ap-bnav a[href="${h}"]`).first() : page.locator(`#ap-drawer a[href="${h}"]`).first();
      try { await Promise.all([page.waitForURL((u) => u.pathname + u.search === h || u.pathname === h.split('?')[0] || u.pathname.startsWith(h.split('?')[0]), { timeout: 8000 }), loc.click({ timeout: 4000 })]); }
      catch (e) { bad.push({ h, err: e.message.split('\n')[0] }); continue; }
      await page.waitForTimeout(350);
      // the dashboard h1 is the user's name, filled after hydration: give it time under load
      await page.waitForFunction(() => { const e = document.querySelector('h1'); return e && e.textContent.trim(); }, null, { timeout: 6000 }).catch(() => {});
      const h1 = await page.$eval('h1', (e) => e.textContent.trim()).catch(() => '');
      if (!h1) bad.push({ h, err: 'no h1' });
    }
    check(`F2.nav.${w}.${lang}`, `${hrefs.length} nav targets reachable by click, each with an h1`, hrefs.length >= (w > 1023 ? 15 : 14) && !bad.length, { n: hrefs.length, bad });
    check(`F2.errors.${w}.${lang}`, 'no page errors while navigating', page.__errs.length === 0, page.__errs.slice(0, 5));
    await ctx.close();
  }

  // ------------------------------------------------------------------ 3. theme + language
  for (const w of [1440, 390]) {
    const ctx = await ctxOf(browser, { login: true, w, theme: 'dark' });
    const page = await open(ctx, '/app/rebates/connect?type=forex');
    await page.locator('[data-theme-toggle]:visible').first().click(); await page.waitForTimeout(200);
    const t1 = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    await page.reload(); await page.waitForTimeout(300);
    const t2 = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    check(`F3.theme.${w}`, 'theme toggle switches dark -> light and persists after reload', t1 === 'light' && t2 === 'light', { t1, t2, bg });
    if (await page.locator('.ap-langbtn:visible').count()) await page.locator('.ap-langbtn:visible').first().click();
    else await page.locator('[data-drawer-open]:visible').first().click().catch(() => {});
    await page.waitForTimeout(250);
    await Promise.all([page.waitForURL(/\/vi\/app\//, { timeout: 8000 }).catch(() => {}), page.locator('[data-lang="vi"]:visible').first().click().catch((e) => null)]);
    const u = new URL(page.url());
    const lang = await page.evaluate(() => document.documentElement.lang);
    check(`F3.lang.${w}`, 'language switch to VI keeps the route and query', u.pathname === '/vi/app/rebates/connect' && u.searchParams.get('type') === 'forex' && /^vi/.test(lang), { url: page.url(), lang });
    check(`F3.errors.${w}`, 'no page errors', page.__errs.length === 0, page.__errs);
    await ctx.close();
  }

  // ------------------------------------------------------------------ 4. ticker + chart
  {
    const ctx = await ctxOf(browser, { login: true, ws: true });
    const socks = [];
    await ctx.routeWebSocket(/binance/, (ws) => { socks.push(ws.url()); ws.__ok = true; global.__ws = global.__ws || []; global.__ws.push(ws); });
    const page = await open(ctx, '/app/dashboard');
    await page.waitForTimeout(800);
    const inst = await page.evaluate(async () => { const s = await import('/assets/js/app/shell.js'); return s.INSTRUMENTS.map((m) => ({ key: m.key, sym: m.binance, src: m.source, label: m.label })); });
    const spot = inst.find((m) => m.src === 'spot');
    for (const ws of global.__ws || []) if (/stream\.binance\.com/.test(ws.url())) ws.send(JSON.stringify({ stream: spot.sym.toLowerCase() + '@ticker', data: { s: spot.sym, c: '12345.67', P: '1.23' } }));
    await page.waitForTimeout(1600);
    const tk = await page.evaluate((k) => { const li = document.querySelector(`.ap-tk[data-k="${k}"]`); return li ? li.textContent : null; }, spot.key);
    const live = await page.$eval('[data-live]', (e) => e.classList.contains('is-on'));
    check('F4.ticker.ws', `fake Binance stream updates ${spot.label} in the ticker and lights LIVE`, !!tk && /12,?34[56]/.test(tk) && /1\.23%/.test(tk) && live, { tk, live, socks });
    const rows = await page.$$eval('.ap-tk-list:first-child .ap-tk', (l) => l.length);
    check('F4.ticker.rows', 'ticker renders the instrument list (demo snapshot + stream)', rows >= 5, rows);
    await page.waitForFunction(() => document.documentElement.getAttribute('data-dash-ready') === '1', null, { timeout: 15000 }).catch(() => {});
    const plot = async () => page.$eval('[data-plot]', (e) => ({ svg: !!e.querySelector('svg, canvas'), bars: e.querySelectorAll('rect, path, [data-bar]').length, html: e.innerHTML.length }));
    const p6 = await plot();
    await page.click('[data-period="3m"]'); await page.waitForTimeout(400); const p3 = await plot();
    await page.click('[data-period="1y"]'); await page.waitForTimeout(400); const p1 = await plot();
    const sel = await page.$eval('[data-period="1y"]', (e) => e.getAttribute('aria-selected'));
    check('F4.chart', 'monthly rebate chart renders and 3M / 6M / 1Y re-render it', p6.svg && p3.svg && p1.svg && sel === 'true' && (p3.html !== p6.html || p1.html !== p6.html), { p6, p3, p1, sel });
    check('F4.errors', 'no page errors on the dashboard', page.__errs.length === 0, page.__errs);
    await ctx.close();
  }

  // ------------------------------------------------------------------ 5. every form, empty submit
  {
    // [path, session, prep]: session 'out' = signed out (public pages redirect signed-in users), 'unverified' = demo
    // profile with email_verified_at = null (verify-email); prep opens the form first.
    const FORMS = [['/app/login', 'out'], ['/app/register?skipIntro=true', 'out'], ['/app/forgot-password', 'out'], ['/app/reset-password?token=x&email=a%40b.co', 'out'],
      ['/app/verify-email', 'unverified'], ['/app/complete-profile', 'in'], ['/app/support/new', 'in'], ['/app/settings/profile', 'in'],
      ['/app/settings/security', 'in', '[data-st-pw-open]'], ['/app/settings/wallets', 'in', '[data-st-wadd]'], ['/app/rebates/withdraw', 'in'],
      ['/app/rebates/connect?type=forex', 'in', ['.m-exitem[data-ex="22"]', '[data-fxadd]']], ['/app/support/1042', 'in']];
    // docs/DECISIONS.md 'Supported brokers' (owner 2026-12-02): the crypto connect form (?type=crypto, Binance UID) is gone; the
    // forex form is opened with XM's 'Connect another account' because the demo user already has XM connected.
    for (const lang of ['en', 'vi']) {
      for (const [p0, sess, prep] of FORMS) {
        const ctx = await ctxOf(browser, { login: sess !== 'out' });
        if (sess === 'unverified') await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('__uv')) { sessionStorage.setItem('__uv', '1'); localStorage.setItem('bct_demo_profile', JSON.stringify({ email_verified_at: null })); } } catch (e) {} });
        const p = lang === 'vi' ? '/vi' + p0 : p0;
        const page = await open(ctx, p);
        await page.waitForTimeout(900);
        for (const pr of prep ? [].concat(prep) : []) { await page.locator(pr + ':visible').first().click({ timeout: 4000 }).catch(() => {}); await page.waitForTimeout(500); }
        const forms = await page.$$('form');
        const found = [];
        for (const f of forms) {
          if (!(await f.isVisible())) continue;
          const btn = await f.$('button[type=submit]:not([disabled]), button:not([type]):not([disabled])');
          if (!btn || !(await btn.isVisible())) { const dis = await f.$('button[type=submit][disabled]'); found.push(dis ? { disabledUntilValid: true } : { skipped: 'no submit' }); continue; }
          await f.$$eval('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([readonly]):not([disabled]), textarea', (l) => l.forEach((i) => { i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); }));
          const before = page.url();
          await btn.click().catch(() => {}); await page.waitForTimeout(450);
          const msg = await page.evaluate((form) => {
            const out = [];
            for (const e of document.querySelectorAll('.ap-err, [data-err], .au-alert, [role=alert], .pk-err, .m-err, [aria-invalid=true], .is-invalid, .ap-toast, .bc-toast')) if (!e.hidden && e.offsetParent !== null && (e.textContent.trim() || e.matches('[aria-invalid=true], .is-invalid'))) out.push(e.textContent.trim().slice(0, 60) || e.getAttribute('name') || e.className);
            return out.slice(0, 4);
          }, f);
          found.push({ msgs: msg, stayed: page.url() === before });
        }
        const ok = found.some((x) => x.disabledUntilValid || x.msgs) && found.every((x) => x.skipped || x.disabledUntilValid || (x.msgs.length && x.stayed));
        check(`F5.form.${lang}.${p0}`, 'empty submit is blocked (validation message, or submit disabled until valid) and stays on the page', ok, { url: page.url(), found, errs: page.__errs });
        if (page.__errs.length) check(`F5.errors.${lang}.${p0}`, 'no page errors', false, page.__errs);
        await page.close(); await ctx.close();
      }
    }
  }

  // ------------------------------------------------------------------ 6. site header Login button + app links
  {
    const nav = await import('file://' + path.join(ROOT, 'src', 'layout', 'nav-data.mjs').replace(/\\/g, '/'));
    const all = JSON.stringify(nav.NAV) + JSON.stringify(nav.FOOTER);
    check('F6.nav.login', 'header Login: VI /vi/app/login, EN /app/login', nav.NAV.vi.login.href === '/vi/app/login' && nav.NAV.en.login.href === '/app/login', [nav.NAV.vi.login.href, nav.NAV.en.login.href]);
    check('F6.nav.noext', 'no app.backcom.io links left in nav-data', !/app\.backcom\.io/.test(all), (all.match(/https:\/\/app\.backcom\.io[^"]*/g) || []).slice(0, 3));
    const ctx = await ctxOf(browser, { login: false });
    for (const h of ['/vi/app/login', '/app/login', '/vi/app', '/app']) { const r = await ctx.request.get(BASE + h); check(`F6.target${h}`, `${h} is served`, r.status() === 200, r.status()); }
    await ctx.close();
  }

  await browser.close();
  const pass = results.filter((r) => r.pass).length;
  fs.writeFileSync(path.join(OUT, 'flows.json'), JSON.stringify({ base: BASE, at: new Date().toISOString(), pass, total: results.length, results }, null, 1));
  console.log(`\n${pass}/${results.length} passed`);
  process.exit(pass === results.length ? 0 : 1);
})();
