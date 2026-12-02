// Chart mobile audit (docs/research/chart-mobile/): phone/tablet emulation with touch, screenshots + layout metrics for the
// chart, its dialogs/sheets and every hub tab. Server: node chart-mobile-serve.cjs --dir=<build> (fake signed-in user).
// Usage (from devtools/): node chart-mobile-audit.cjs --tag=before|after [--base=http://127.0.0.1:4391] [--dev=se,i14,...] [--no-shots]
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').slice(k.length + 3) || d;
const BASE = arg('base', 'http://127.0.0.1:4391');
const TAG = arg('tag', 'after');
const SHOTS = !process.argv.includes('--no-shots');
const OUT = path.resolve(__dirname, '../docs/research/chart-mobile', TAG);
fs.mkdirSync(OUT, { recursive: true });
const UA_IOS = devices['iPhone 14'].userAgent;
const UA_AND = devices['Galaxy S9+'].userAgent;
const DEVICES = {
  se: { name: 'iPhone SE', viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, ua: UA_IOS },
  i14: { name: 'iPhone 14', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, ua: UA_IOS },
  max: { name: 'iPhone 14 Pro Max', viewport: { width: 430, height: 932 }, deviceScaleFactor: 3, ua: UA_IOS },
  s20: { name: 'Galaxy S20', viewport: { width: 360, height: 800 }, deviceScaleFactor: 3, ua: UA_AND },
  land: { name: 'Landscape phone', viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, ua: UA_IOS },
  tab: { name: 'Tablet', viewport: { width: 768, height: 1024 }, deviceScaleFactor: 2, ua: devices['iPad Mini'].userAgent },
};
const pick = arg('dev', Object.keys(DEVICES).join(',')).split(',');
const HUB_TABS = ['signal', 'structure', 'analysis', 'news', 'training', 'quant', 'bds', 'wiki'];
const report = (() => { try { return JSON.parse(fs.readFileSync(path.join(OUT, 'audit.json'), 'utf8')); } catch (e) { return {}; } })(); // runs merge per device

// layout probe run inside the page: overflow, small targets / fonts, chrome heights
function probe(scope) {
  const vw = innerWidth, vh = innerHeight;
  const root = scope ? document.querySelector(scope) : document.body;
  const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && r.bottom > 0 && r.top < vh; };
  // inside a horizontally scrolling box, overflow is intended
  const inScroller = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if ((o === 'auto' || o === 'scroll' || o === 'hidden') && p.scrollWidth > p.clientWidth + 1) return true; } return false; };
  const desc = (e) => (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '') + '<' + e.tagName.toLowerCase() + '>' + (e.textContent || '').trim().slice(0, 18);
  const over = [], small = [], tiny = [];
  if (!root) return { missing: scope };
  root.querySelectorAll('*').forEach((e) => {
    if (!vis(e)) return;
    const r = e.getBoundingClientRect();
    if ((r.right > vw + 1 || r.left < -1) && !inScroller(e) && getComputedStyle(e).position !== 'fixed') over.push(desc(e) + ` [${Math.round(r.left)}..${Math.round(r.right)}]`);
    if (e.matches('button, a[href], [role=tab], select, input:not([type=hidden]), summary') && !e.closest('.ch-sprite,.hub-sprite') && !e.closest('canvas')) {
      // effective target = box + an absolutely positioned ::after hit slop (negative insets), if any
      let ew = r.width, eh = r.height; const a = getComputedStyle(e, '::after');
      if (a.content !== 'none' && a.position === 'absolute') { const n = (v) => Math.min(0, parseFloat(v) || 0); eh -= n(a.top) + n(a.bottom); ew -= n(a.left) + n(a.right); }
      if (eh < 40 || ew < 32) small.push(desc(e) + ` ${Math.round(ew)}×${Math.round(eh)}`);
    }
    const fs = parseFloat(getComputedStyle(e).fontSize);
    if (fs < 12 && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) tiny.push(desc(e) + ` ${fs}px`);
  });
  const h = (s) => { const e = document.querySelector(s); if (!e || !vis(e)) return 0; const r = e.getBoundingClientRect(); return Math.round(r.height); };
  const stage = document.querySelector('#ch-stage'); const sr = stage ? stage.getBoundingClientRect() : null;
  const top = document.querySelector('.ch-top');
  return {
    vw, vh, scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, bodyScrollW: document.body.scrollWidth,
    chrome: { header: h('body > header'), top: h('.ch-top'), mnav: h('.ch-mnav'), chips: h('.ch-wl-chips'), status: h('.ch-status'), hub: h('.hub-bar') },
    stage: sr && { top: Math.round(sr.top), h: Math.round(sr.height), w: Math.round(sr.width) },
    topScroll: top ? [top.scrollWidth, top.clientWidth] : null,
    over: [...new Set(over)].slice(0, 25), overN: over.length, small: [...new Set(small)].slice(0, 40), smallN: small.length, tiny: [...new Set(tiny)].slice(0, 30), tinyN: tiny.length,
  };
}

(async () => {
  const b = await chromium.launch();
  for (const key of pick) {
    const D = DEVICES[key]; if (!D) continue;
    const R = report[key] = { name: D.name, viewport: D.viewport, errors: [] };
    const ctx = await b.newContext({ viewport: D.viewport, deviceScaleFactor: D.deviceScaleFactor, isMobile: key !== 'tab' || true, hasTouch: true, userAgent: D.ua, locale: 'vi-VN' });
    await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('qa')) { localStorage.clear(); localStorage.setItem('bc_disc_v1', String(Date.now())); sessionStorage.setItem('qa', '1'); } } catch (e) { /* noop */ } });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => R.errors.push('pageerror ' + e.message));
    p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) R.errors.push('console ' + m.text().slice(0, 160)); });
    const shot = async (n) => { if (SHOTS) await p.screenshot({ path: path.join(OUT, `${key}-${n}.png`), scale: 'css', type: 'png' }); };
    await p.goto(`${BASE}/vi/tools/chart?sym=XAUUSD&tf=1h`, { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => window.BCChart && BCChart.bars && BCChart.bars.length > 5, null, { timeout: 30000 }).catch(() => R.errors.push('bars timeout'));
    await p.waitForTimeout(1200);
    R.chart = await p.evaluate(probe, null);
    R.dpr = await p.evaluate(() => { const c = document.querySelector('#ch-stage canvas'); return c ? { css: c.getBoundingClientRect().width, px: c.width, dpr: devicePixelRatio } : null; });
    R.touchAction = await p.evaluate(() => { const c = document.querySelector('#ch-stage canvas'); const st = document.querySelector('#ch-stage'); return { stage: getComputedStyle(st).touchAction, canvas: c && getComputedStyle(c).touchAction, userSelect: getComputedStyle(st).userSelect, viewport: (document.querySelector('meta[name=viewport]') || {}).content }; });
    await shot('chart');
    // dialogs / sheets
    const dlg = async (n, open, sel) => {
      try {
        await p.evaluate(open);
        await p.waitForTimeout(450);
        R[n] = await p.evaluate(([s]) => { const box = document.querySelector(s); if (!box) return { missing: s }; const r = box.getBoundingClientRect(); const x = box.querySelector('[data-close], .ch-dlg-x, [aria-label="Đóng"], [aria-label="Close"]'); return { box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], close: x ? Math.round(x.getBoundingClientRect().width) + '×' + Math.round(x.getBoundingClientRect().height) : null, scrollW: document.documentElement.scrollWidth }; }, [sel]);
        R[n].probe = await p.evaluate(probe, sel);
        await shot(n);
      } catch (e) { R.errors.push(n + ': ' + e.message); }
      await p.keyboard.press('Escape'); await p.waitForTimeout(250);
      await p.evaluate(() => { const a = document.querySelector('.ch-app'); a && a.classList.remove('sheet-open', 'tools-open', 'mtf-sheet'); });
    };
    await dlg('search', () => BCChart.openSearch(''), '#ch-dlg-box');
    await dlg('indicators', () => document.querySelector('#ch-ind-btn, [data-m=ind]').click(), '#ch-dlg-box');
    await dlg('settings', () => document.querySelector('#ch-settings-btn').click(), '#ch-dlg-box');
    await dlg('alerts', () => document.querySelector('#ch-alert-btn').click(), '#ch-dlg-box');
    await dlg('layout', () => document.querySelector('[data-dd=layout]').click(), '#ch-menu-layout');
    await dlg('watchlist', () => document.querySelector('[data-m=wl]') && document.querySelector('[data-m=wl]').offsetParent ? document.querySelector('[data-m=wl]').click() : document.querySelector('#ch-wl-toggle').click(), '#ch-side');
    await dlg('draw', () => { const m = document.querySelector('[data-m=draw]'); (m && m.offsetParent ? m : document.querySelector('[data-dd=draw]')).click(); }, '.ch-app');
    // hub tabs
    for (const t of HUB_TABS) {
      try {
        await p.goto(`${BASE}/vi/tools/chart?tab=${t}`, { waitUntil: 'load', timeout: 60000 });
        await p.waitForTimeout(3500);
        R['hub-' + t] = await p.evaluate(probe, '#hub-host');
        R['hub-' + t].docScrollW = await p.evaluate(() => document.documentElement.scrollWidth);
        await shot('hub-' + t);
      } catch (e) { R.errors.push('hub ' + t + ': ' + e.message); }
    }
    // Khác popover + overlays
    try {
      await p.goto(`${BASE}/vi/tools/chart`, { waitUntil: 'load' }); await p.waitForTimeout(1500);
      await p.click('.hub-more'); await p.waitForTimeout(300); await shot('hub-more');
      R['hub-more'] = await p.evaluate(probe, '.hub-pop');
      await p.keyboard.press('Escape');
      for (const ov of ['settings', 'notify']) {
        await p.goto(`${BASE}/vi/tools/chart?tab=${ov}`, { waitUntil: 'load' }); await p.waitForTimeout(1500);
        R['ov-' + ov] = await p.evaluate(probe, '.hub-ov:not([hidden])');
        await shot('ov-' + ov);
      }
    } catch (e) { R.errors.push('more: ' + e.message); }
    await ctx.close();
    const c = R.chart || {};
    console.log(`${D.name} ${D.viewport.width}×${D.viewport.height}: scrollW ${c.scrollW} stage ${JSON.stringify(c.stage)} chrome ${JSON.stringify(c.chrome)} over ${c.overN} small ${c.smallN} tiny ${c.tinyN} errors ${R.errors.length}`);
  }
  fs.writeFileSync(path.join(OUT, 'audit.json'), JSON.stringify(report, null, 1));
  await b.close();
})();
