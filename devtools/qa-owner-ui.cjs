// Owner UI checks (docs/OWNER-REQUESTS.md): chart-page header menus open on click only; home lot slider animates and the
// fill follows the thumb; chart Chart tab on phones shows one bottom bar; owner slogan in the hero.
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
  // 2) home slider
  for (const lang of ['vi', 'en']) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(seed);
    const p = await ctx.newPage();
    await p.goto(`${BASE}/${lang}`, { waitUntil: 'load', timeout: 60000 });
    await p.waitForTimeout(1200);
    const h1 = await p.$eval('h1', (e) => e.textContent.replace(/\s+/g, ' ').trim());
    const tag = await p.$eval('.h3-tag', (e) => e.textContent.trim()).catch(() => '');
    const expH = lang === 'vi' ? ['Backcom Tự Động Cho Trader Việt', 'Hoàn đến 100% hoa hồng IB / Công cụ và kiến thức miễn phí'] : ['Automatic Backcom For Vietnamese Traders', 'Up to 100% of the IB commission back / Free tools and knowledge'];
    rec(`${lang} home: owner hero h1 + tagline`, h1 === expH[0] && tag === expH[1], `${h1} | ${tag}`);
    const r = await p.$('[data-calc-range]');
    await r.scrollIntoViewIfNeeded(); await p.waitForTimeout(400);
    const read = () => p.evaluate(() => {
      const root = document.querySelector('[data-terminal]'); const rg = root.querySelector('[data-calc-range]');
      return { v: +rg.value, qty: root.querySelector('[data-calc-qty]').textContent.trim(), p: rg.style.getPropertyValue('--p'), pn: rg.style.getPropertyValue('--pn'),
        months: [...root.querySelectorAll('[data-calc-month]')].map((e) => e.textContent.trim()), years: [...root.querySelectorAll('[data-calc-year]')].map((e) => e.textContent.trim()),
        tf: [...root.querySelectorAll('[data-calc-month]')].map((e) => e.style.transform || '') };
    });
    const before = await read();
    const box = await r.boundingBox();
    await p.mouse.move(box.x + 11, box.y + box.height / 2); await p.mouse.down();
    await p.mouse.move(box.x + box.width * 0.6, box.y + box.height / 2, { steps: 12 }); await p.mouse.up();
    await p.waitForTimeout(120); const mid = await read();
    await p.waitForTimeout(900); const after = await read();
    const changed = after.v !== before.v && after.qty !== before.qty && after.p !== before.p && after.months.every((m, i) => m !== before.months[i]) && after.years.every((y, i) => y !== before.years[i]);
    rec(`${lang} home slider: drag updates qty, --p fill and all 3 cards' month/year`, changed, `${before.qty} -> ${after.qty}; ${before.months.join(',')} -> ${after.months.join(',')}`);
    const animating = mid.tf.some((t) => /skewX\(-?[1-9]/.test(t)) || mid.months.some((m, i) => m !== after.months[i]);
    rec(`${lang} home slider: numbers count up with the skew/blur animation (~700 ms)`, animating, `mid ${mid.months.join(',')} [${mid.tf.join(' ')}]`);
    // fill vs thumb geometry: fill end (11px + (W-22)*pn) vs thumb centre for the current value
    const geo = await p.evaluate(() => { const rg = document.querySelector('[data-calc-range]'); const w = rg.getBoundingClientRect().width; const f = (+rg.value - 1) / 499; return { w, f, pn: +rg.style.getPropertyValue('--pn') }; });
    rec(`${lang} home slider: fill fraction --pn matches the thumb position`, Math.abs(geo.pn - geo.f) < 1e-6, JSON.stringify(geo));
    let presetsOk = true; const seen = [];
    for (const v of [10, 50, 100, 250, 500]) {
      const b = await p.$(`[data-preset="${v}"]`); if (!b) { presetsOk = false; continue; }
      await b.click(); await p.waitForTimeout(800); const s = await read(); seen.push(`${v}:${s.qty}/${s.months[0]}`);
      if (s.v !== v || !s.qty.startsWith(String(v)) || s.p !== `${((v - 1) / 499) * 100}%`) presetsOk = false;
    }
    rec(`${lang} home slider: presets 10/50/100/250/500`, presetsOk, seen.join(' '));
    if (SHOTS && lang === 'vi') { fs.mkdirSync(SHOTS, { recursive: true }); const t = await p.$('[data-terminal]'); await t.screenshot({ path: path.join(SHOTS, 'home-terminal.png') }); }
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
