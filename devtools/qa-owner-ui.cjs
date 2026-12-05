// Owner UI checks (docs/OWNER-REQUESTS.md): chart-page header menus open on click only; the home rebate network calculator
// (per-broker lot sliders animate, fill follows the thumb, profiles / account types / node taps / copy chips, 1440 + 390 px);
// chart Chart tab on phones shows one bottom bar; owner slogan in the hero.
// Usage (from devtools/): node qa-owner-ui.cjs [--base=https://backcomtrader.vn] [--shots=dir]
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const BASE = arg('base', 'https://backcomtrader.vn').replace(/\/$/, '');
const SHOTS = arg('shots', '');
const res = [];
const rec = (name, ok, info) => { res.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); };
const seed = () => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); } catch (e) {} };

(async () => {
  const browser = await chromium.launch({ headless: true });
  // 1) chart header menus: hover never opens, click opens/closes, chart interaction closes
  for (const lang of ['vi', 'en']) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(seed);
    const p = await ctx.newPage();
    await p.goto(`${BASE}/${lang}/tools/chart`, { waitUntil: 'load', timeout: 60000 });
    // the chart needs sign-in on the live site: test the same slim app header (core.js) on a library reader page instead
    let where = 'chart';
    if (!(await p.$('header[data-chrome="app"]')) || /\/app\/login/.test(p.url())) { where = 'reader (chart is sign-in only)'; await p.goto(`${BASE}/${lang}/library/money-mania-madness-of-crowds/1`, { waitUntil: 'load', timeout: 60000 }); }
    console.log(`  ${lang}: header menus tested on the ${where} page`);
    await p.waitForTimeout(1500);
    const openCount = () => p.evaluate(() => document.querySelectorAll('header[data-chrome="app"] details[data-bcnav][open]').length);
    rec(`${lang} chart: no header menu open on load`, (await openCount()) === 0);
    const sums = await p.$$('header[data-chrome="app"] details[data-bcnav-bar] > summary, header[data-chrome="app"] details[data-bc-lang] > summary');
    let hovered = 0;
    for (const s of sums) { if (!(await s.isVisible())) continue; await s.hover(); await p.waitForTimeout(350); hovered = Math.max(hovered, await openCount()); }
    // sweep the pointer from the header down into the chart toolbar
    const tb = await p.$('.ch-top'); const tbb = tb && (await tb.boundingBox());
    if (tbb) { await p.mouse.move(400, 20); await p.mouse.move(tbb.x + 300, tbb.y + tbb.height / 2, { steps: 15 }); await p.waitForTimeout(350); hovered = Math.max(hovered, await openCount()); }
    rec(`${lang} chart: hovering header items / moving into the toolbar opens no menu (${sums.length} items)`, hovered === 0, `max open ${hovered}`);
    const first = sums.length ? sums[0] : null; let clickOpen = 0, clickClose = -1, chartClose = -1, escClose = -1;
    if (first) {
      await first.click(); await p.waitForTimeout(200); clickOpen = await openCount();
      await first.click(); await p.waitForTimeout(200); clickClose = await openCount();
      await first.click(); await p.waitForTimeout(200);
      const st = (await p.$('#ch-stage')) || (await p.$('main')); const sb = st && (await st.boundingBox());
      if (sb) { await p.mouse.click(sb.x + sb.width / 2, sb.y + sb.height / 2); await p.waitForTimeout(200); }
      chartClose = await openCount();
      await first.click(); await p.waitForTimeout(200); await p.keyboard.press('Escape'); await p.waitForTimeout(150); escClose = await openCount();
    }
    rec(`${lang} chart: click opens a menu, second click closes it`, clickOpen === 1 && clickClose === 0, `open ${clickOpen} / after 2nd click ${clickClose}`);
    rec(`${lang} chart: clicking the chart closes an open menu; Escape closes it`, chartClose === 0 && escClose === 0, `chart ${chartClose} / esc ${escClose}`);
    await ctx.close();
  }
  // 2) home rebate network calculator (owner 2026-12-05): one lots slider per broker row, trading profiles, a donut total.
  //    Checked at 1440 and 390 px: drag animates the row's month (skew/blur spin) and the total, the fill follows the thumb,
  //    profiles set every broker, account type changes the $/lot, tapping a broker node selects its row, copy chip works,
  //    no horizontal scroll.
  for (const lang of ['vi', 'en']) for (const vw of [1440, 390]) {
    const m = vw < 600;
    const ctx = await browser.newContext({ viewport: { width: vw, height: m ? 844 : 900 }, isMobile: m, hasTouch: m, permissions: ['clipboard-read', 'clipboard-write'] });
    await ctx.addInitScript(seed);
    const p = await ctx.newPage();
    await p.goto(`${BASE}/${lang}`, { waitUntil: 'load', timeout: 60000 });
    await p.waitForTimeout(1200);
    const tag = `${lang} ${vw}px`;
    if (!m) {
      const h1 = await p.$eval('h1', (e) => e.textContent.replace(/\s+/g, ' ').trim());
      const tg = await p.$eval('.h3-tag', (e) => e.textContent.trim()).catch(() => '');
      const expH = lang === 'vi' ? ['Backcom Tự Động Cho Trader Việt', 'Hoàn đến 100% hoa hồng IB / Công cụ và kiến thức miễn phí'] : ['Automatic Backcom For Vietnamese Traders', 'Up to 100% of the IB commission back / Free tools and knowledge'];
      rec(`${lang} home: owner hero h1 + tagline`, h1 === expH[0] && tg === expH[1], `${h1} | ${tg}`);
    }
    const read = () => p.evaluate(() => {
      const root = document.querySelector('[data-terminal]');
      const rows = [...root.querySelectorAll('[data-calc-card]')].map((r) => { const rg = r.querySelector('[data-calc-range]'); return { v: +rg.value, max: +rg.max, qty: r.querySelector('[data-calc-qty]').textContent.trim(), p: rg.style.getPropertyValue('--p'), pn: +rg.style.getPropertyValue('--pn'), month: r.querySelector('[data-calc-month]').textContent.trim(), tf: r.querySelector('[data-calc-month]').style.transform || '', rate: r.querySelector('[data-calc-rate]').textContent.trim(), sel: r.getAttribute('aria-current') === 'true' }; });
      return { rows, total: root.querySelector('[data-calc-total]').textContent.trim(), seg: [...root.querySelectorAll('[data-seg]')].map((s) => s.getAttribute('stroke-dasharray')), wires: root.querySelectorAll('.bdx-w').length, sw: document.documentElement.scrollWidth, iw: innerWidth };
    });
    const r0 = await p.$('[data-calc-card="0"] [data-calc-range]');
    await r0.scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
    const before = await read();
    rec(`${tag} home calculator: one row + wire + donut arc per broker, no horizontal scroll`, before.rows.length >= 3 && before.wires === before.rows.length && before.seg.length === before.rows.length && before.sw <= before.iw, `rows ${before.rows.length} wires ${before.wires} scroll ${before.sw}/${before.iw}`);
    const box = await r0.boundingBox();
    await p.mouse.move(box.x + 12, box.y + box.height / 2); await p.mouse.down();
    await p.mouse.move(box.x + box.width * 0.6, box.y + box.height / 2, { steps: 12 }); await p.mouse.up();
    await p.waitForTimeout(120); const mid = await read();
    await p.waitForTimeout(1000); const after = await read();
    const a0 = after.rows[0], b0 = before.rows[0];
    rec(`${tag} home slider: drag updates the broker's lots, --p fill, month and the donut total`, a0.v !== b0.v && a0.qty !== b0.qty && a0.p !== b0.p && a0.month !== b0.month && after.total !== before.total && after.seg[0] !== before.seg[0], `${b0.qty} -> ${a0.qty}; ${b0.month} -> ${a0.month}; total ${before.total} -> ${after.total}`);
    rec(`${tag} home slider: numbers count up with the skew/blur animation (~700 ms)`, /skewX\(-?[1-9]/.test(mid.rows[0].tf) || mid.rows[0].month !== a0.month, `mid ${mid.rows[0].month} [${mid.rows[0].tf}]`);
    rec(`${tag} home slider: fill fraction --pn matches the thumb position`, Math.abs(a0.pn - a0.v / a0.max) < 1e-6, JSON.stringify({ v: a0.v, pn: a0.pn }));
    const money = (s) => +String(s).replace(/[^\d]/g, '');
    rec(`${tag} home calculator: total = sum of the brokers`, money(after.total) === after.rows.reduce((a, r) => a + money(r.month), 0) || Math.abs(money(after.total) - after.rows.reduce((a, r) => a + money(r.month), 0)) <= after.rows.length, `${after.total} vs ${after.rows.map((r) => r.month).join('+')}`);
    // profiles
    let profOk = true; const seen = [];
    for (const b of await p.$$('[data-profile]')) {
      const want = (await b.getAttribute('data-profile')).split(',').map(Number);
      await b.click(); await p.waitForTimeout(900); const s = await read();
      seen.push(`${want.join('/')}:${s.total}`);
      if (!s.rows.every((r, i) => r.v === want[i]) || (await b.getAttribute('aria-pressed')) !== 'true') profOk = false;
    }
    rec(`${tag} home calculator: profiles set every broker's lots`, profOk && seen.length === 3, seen.join(' '));
    // account type
    const sel = await p.$('[data-calc-card="0"] select[data-acct]');
    const opts = await sel.$$eval('option', (o) => o.map((x) => ({ v: x.value, per: x.getAttribute('data-per') })));
    if (opts.length > 1) {
      const pre = await read(); await sel.selectOption(opts[1].v); await p.waitForTimeout(900); const post = await read();
      rec(`${tag} home calculator: account type changes $/lot, month and total`, post.rows[0].rate.includes(opts[1].per) && (post.rows[0].month !== pre.rows[0].month || opts[1].per === opts[0].per), `${pre.rows[0].rate} -> ${post.rows[0].rate}; ${pre.rows[0].month} -> ${post.rows[0].month}`);
    }
    // broker node selects its row; copy chip; CTA link
    await p.click('[data-chip="1"]'); await p.waitForTimeout(400);
    const s1 = await read();
    const row1 = await p.$('[data-calc-card="1"]');
    const cta = await row1.$eval('[data-calc-cta]', (a) => ({ href: a.getAttribute('href'), vis: a.getBoundingClientRect().height > 0, t: a.textContent.trim() }));
    rec(`${tag} home calculator: tapping a broker node opens its row (CTA /${lang}/go/<broker>)`, s1.rows[1].sel && !s1.rows[0].sel && cta.vis && new RegExp(`^/${lang}/go/[a-z-]+$`).test(cta.href), `${cta.href} "${cta.t}"`);
    const chip = await row1.$('[data-copy-code]');
    if (chip) {
      const code = await chip.getAttribute('data-copy-code'); await chip.click(); await p.waitForTimeout(300);
      const clip = await p.evaluate(() => navigator.clipboard.readText().catch(() => '')).catch(() => '');
      rec(`${tag} home calculator: partner code chip copies`, clip === code, `${code} -> "${clip}"`);
    }
    if (SHOTS && lang === 'vi' && !m) { fs.mkdirSync(SHOTS, { recursive: true }); const t = await p.$('[data-terminal]'); await t.screenshot({ path: path.join(SHOTS, 'home-terminal.png') }); }
    await ctx.close();
  }
  // 3) chart mobile: one bottom bar on the Chart tab, chart actions reachable
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await ctx.addInitScript(seed);
    const p = await ctx.newPage();
    await p.goto(`${BASE}/vi/tools/chart`, { waitUntil: 'load', timeout: 60000 });
    await p.waitForTimeout(2500);
    if (!(await p.$('.ch-mnav'))) {
      // signed out on the live site: the chart redirects to the login page; check the shipped CSS rule instead
      const css = await (await fetch(`${BASE}/assets/css/pages/chart-hub.css`)).text();
      rec('mobile chart (sign-in only): the shipped chart-hub.css moves .ch-mnav out of the bottom (one bottom bar)', /\.hub-shell \.ch-mnav \{\s*order: -1/.test(css), p.url().replace(BASE, ''));
      await ctx.close(); await browser.close();
      const fail = res.filter((x) => !x.ok).length; console.log(`\n${res.length - fail}/${res.length} passed`); process.exit(fail ? 1 : 0);
    }
    const m = await p.evaluate(() => {
      const H = innerHeight; const r = (el) => el && el.getBoundingClientRect();
      const mn = document.querySelector('.ch-mnav'), hb = document.querySelector('.hub-bar');
      const bottomBars = [mn, hb].filter((el) => el && getComputedStyle(el).display !== 'none' && r(el).height > 0 && r(el).bottom > H - 130).map((el) => el.className);
      const acts = Object.fromEntries(['wl', 'ind', 'draw', 'alerts'].map((k) => { const b = document.querySelector(`.ch-mnav [data-m="${k}"]`); const bb = b && r(b); return [k, !!(bb && bb.width > 0 && bb.height >= 36)]; }));
      return { bottomBars, acts, mnavTop: mn && Math.round(r(mn).top), topBar: Math.round(r(document.querySelector('.ch-top')).bottom) };
    });
    rec('mobile chart: only the hub bar is a bottom bar on the Chart tab', m.bottomBars.length === 1 && /hub-bar/.test(m.bottomBars[0]), JSON.stringify(m));
    rec('mobile chart: watchlist / indicators / draw / alerts still one tap away', Object.values(m.acts).every(Boolean), JSON.stringify(m.acts));
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'chart-mobile.png') });
    await ctx.close();
  }
  await browser.close();
  const fail = res.filter((x) => !x.ok).length;
  console.log(`\n${res.length - fail}/${res.length} passed`);
  process.exit(fail ? 1 : 0);
})();
