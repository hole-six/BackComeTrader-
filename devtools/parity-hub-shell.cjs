// parity-hub-shell — the chart hub shell (bottom tab bar, "Khác" popover, module loader, overlays) on /vi|en/tools/chart
// against the reference hub obligations:
//   docs/research/rea/turtle-hub/training-quant-more/LEDGER.md  HUB-training-quant-more-61..70 (KHC-1..KHC-9, QNT-23)
//   docs/research/rea/turtle-apps-auth/LEDGER.md                 AUTH-39 (overlay stack), AUTH-42 (keep-alive, LRU, pause)
//   docs/research/rea/turtle-apps/LEDGER.md                      #63 (hub structure, last tab remembered)
//   docs/research/rea/turtle-hub/training-quant-more/screens.md  §0 (bar geometry), §4 (Cài đặt), §5 (Thông báo)
//   test vectors H-1..H-5 in docs/research/rea/turtle-hub/training-quant-more/test-vectors.json
// Run from devtools/:  PORT=4411 node parity-hub-shell.cjs [--only=layout,tabs,...] [--headed] [--strict-modules]
//   (server: node scripts/serve.mjs 4411 after `MSYS_NO_PATHCONV=1 node build.mjs --only=src/pages/chart`)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const BASE = `http://localhost:${process.env.PORT || 4411}`;
const VEC = require(path.join(ROOT, 'docs/research/rea/turtle-hub/training-quant-more/test-vectors.json')).vectors;
const OUT = path.join(ROOT, 'docs/research/parity-hub-shell');
fs.mkdirSync(OUT, { recursive: true });
const ONLY = ((process.argv.find((a) => a.startsWith('--only=')) || '').slice(7)).split(',').filter(Boolean);
const STRICT_MODULES = process.argv.includes('--strict-modules');
const results = [];
const check = (name, pass, info) => { results.push({ name, pass: !!pass, info }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${!pass && info !== undefined ? '  → ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 500) : ''}`); };
const note = (s) => console.log('note: ' + s);
const want = (s) => !ONLY.length || ONLY.includes(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MODS = ['signal', 'structure', 'analysis', 'news', 'training', 'quant', 'bds', 'wiki'];
const vec = (id) => VEC.find((v) => v.id === id);

// fake modules are registered through window.BCHubQueue before chart-hub.js runs (see ctxFake), so shell behaviour
// is tested independently of the real modules (those are checked in the 'modules' step).

(async () => {
  const browser = await chromium.launch({ headless: !process.argv.includes('--headed') });
  const errs = [], turtle = [];
  const newCtx = async (opts = {}, init) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 1440, height: 900 } }, opts));
    await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('ph-init')) { localStorage.clear(); sessionStorage.setItem('ph-init', '1'); } localStorage.setItem('bc_disc_v1', String(Date.now())); } catch (e) { /* noop */ } });
    if (init) await ctx.addInitScript(init.fn, init.arg);
    ctx.on('request', (r) => { if (/turtletrading/i.test(r.url())) turtle.push(r.url()); });
    return ctx;
  };
  const watch = (p, tag) => {
    p.on('pageerror', (e) => errs.push(`[${tag}] pageerror: ${e.message}`));
    p.on('console', (m) => { if (m.type() === 'error' && !/favicon|status of 429/.test(m.text()) && !(tag === 'notifmodal' && /status of 501/.test(m.text()))) errs.push(`[${tag}] console: ${m.text()}`); });
  };
  const ready = (p) => p.waitForFunction(() => window.BCHub && BCHub.active && window.BCChart && BCChart.bars && BCChart.bars.length > 5, null, { timeout: 45000 });
  const step = async (name, fn) => { if (!want(name)) return; try { await fn(); } catch (e) { check(`${name}: exception`, false, e.message.split('\n').slice(0, 10).join(' | ')); } };
  const ctxFake = async (opts = {}, keepAlive = ['signal', 'structure', 'analysis', 'training', 'quant', 'wiki']) => newCtx(opts, { fn: ([ids, ka]) => {
    window.__ev = []; window.__keys = [];
    const q = (window.BCHubQueue = window.BCHubQueue || []);
    ids.forEach((id) => q.push({
      id, keepAlive: ka.indexOf(id) >= 0,
      mount(el, ctx) {
        window.__ev.push('mount:' + id); window['__ctx_' + id] = ctx;
        el.innerHTML = '<div class="fake" style="padding:20px">FAKE ' + id + ' <input id="fake-in-' + id + '"></div>';
        if (ctx.signal) ctx.signal.addEventListener('abort', () => window.__ev.push('abort:' + id));
        ctx.onKey((e) => window.__keys.push(id + ':' + e.key));
      },
      unmount() { window.__ev.push('unmount:' + id); },
      onHide() { window.__ev.push('hide:' + id); },
      onShow() { window.__ev.push('show:' + id); },
    }));
  }, arg: [MODS, keepAlive] });

  // ------------------------------------------------------------------ desktop layout (screens.md §0, KHC-1)
  const dctx = await ctxFake(); const p = await dctx.newPage(); watch(p, 'desktop');
  await p.goto(BASE + '/vi/tools/chart?sym=XAUUSD&tf=1m'); await ready(p);

  await step('layout', async () => {
    const r = await p.evaluate(() => {
      const bar = document.getElementById('hub-bar'), br = bar.getBoundingClientRect();
      const tabs = [...bar.querySelectorAll('[role=tab]')].map((b) => { const r = b.getBoundingClientRect(); const cs = getComputedStyle(b); return { id: b.dataset.tab, w: Math.round(r.width), h: Math.round(r.height), fs: cs.fontSize, dir: cs.flexDirection, label: b.querySelector('.hub-tl').innerText.trim() }; });
      const more = document.getElementById('hub-tab-more').getBoundingClientRect();
      const on = document.querySelector('.hub-tab.is-on'); const bef = getComputedStyle(on, '::before');
      return { barH: Math.round(br.height), barBottom: Math.round(br.bottom), vh: innerHeight, tabs, moreW: Math.round(more.width), moreRight: Math.round(more.right), vw: innerWidth,
        on: on.dataset.tab, sel: on.getAttribute('aria-selected'), beforeH: bef.height, beforeL: bef.left, onW: on.getBoundingClientRect().width, beforeBg: bef.backgroundColor, accent: getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim() };
    });
    check('KHC-1 bar: full width at the bottom, 50 px high', r.barH === 50 && r.barBottom === r.vh, { h: r.barH, bottom: r.barBottom, vh: r.vh });
    check('KHC-1 tab order: Chart · Signal · Market Structure · Phân tích · News · Training · Quant, then Khác', r.tabs.map((t) => t.id).join() === 'chart,signal,structure,analysis,news,training,quant' && r.moreRight > r.tabs[6].w, r.tabs.map((t) => t.id + ':' + t.label));
    const ws = r.tabs.map((t) => t.w);
    check('KHC-1 desktop: seven equal-width tabs, 40 px buttons, icon + label in a row at 13 px', Math.max(...ws) - Math.min(...ws) <= 1 && r.tabs.every((t) => t.h === 40 && t.dir === 'row' && t.fs === '13px'), r.tabs);
    check('KHC-1 desktop: "Market Structure" full label on wide screens', r.tabs[2].label === 'Market Structure', r.tabs[2].label);
    check('KHC-1 "Khác" is a narrow button at the far right', r.moreW < ws[0] / 2 && r.vw - r.moreRight <= 8, { moreW: r.moreW, tabW: ws[0], right: r.moreRight });
    const inset = parseFloat(r.beforeL) / r.onW;
    check('KHC-1 active: aria-selected, 2 px accent bar at the top inset 18 %', r.on === 'chart' && r.sel === 'true' && r.beforeH === '2px' && Math.abs(inset - 0.18) < 0.01, { inset, h: r.beforeH, bg: r.beforeBg });
    await p.screenshot({ path: path.join(OUT, 'desktop-chart.png') });
  });

  await step('tabs', async () => {
    const h0 = await p.evaluate(() => history.length);
    await p.click('#hub-tab-signal'); await p.waitForFunction(() => BCHub.active === 'signal');
    const r = await p.evaluate(() => ({ url: location.search, ls: localStorage.getItem('bc_hub_tab'), host: !document.getElementById('hub-host').hidden, vis: getComputedStyle(document.querySelector('.ch-app')).visibility,
      sel: document.querySelector('#hub-tab-signal').getAttribute('aria-selected'), chartSel: document.querySelector('#hub-tab-chart').getAttribute('aria-selected'), fake: !!document.querySelector('[data-mod=signal] .fake'), hl: history.length, paused: BCHub.chartPaused }));
    check('KHC-1 switching updates the address (?tab=signal) and pushes one history step', r.url === '?tab=signal' && r.hl === h0 + 1, r);
    check('KHC-1 last tab remembered per device (bc_hub_tab)', r.ls === 'signal', r.ls);
    check('tab switch: module host shown over the hidden chart, aria-selected moves', r.host && r.vis === 'hidden' && r.sel === 'true' && r.chartSel === 'false' && r.fake, r);
    check('AUTH-42 the chart is "pausable": its live feed is stopped while another tab is open', r.paused === true, r.paused);
    await p.click('#hub-tab-signal');
    check('re-clicking the active tab is a no-op (no reload, no history entry)', await p.evaluate((h) => history.length === h && window.__ev.filter((e) => e === 'mount:signal').length === 1, r.hl));
    await p.goBack(); await p.waitForFunction(() => BCHub.active === 'chart');
    const b = await p.evaluate(() => ({ url: location.search, vis: getComputedStyle(document.querySelector('.ch-app')).visibility, paused: BCHub.chartPaused, host: document.getElementById('hub-host').hidden }));
    check('browser Back returns to the previous tab (Chart), URL clean, chart visible and resumed', b.url === '' && b.vis === 'visible' && b.paused === false && b.host, b);
    await p.goForward(); await p.waitForFunction(() => BCHub.active === 'signal');
    check('browser Forward re-opens Signal; keep-alive module shown again, not re-mounted', await p.evaluate(() => window.__ev.filter((e) => e === 'mount:signal').length === 1 && window.__ev.includes('show:signal')), await p.evaluate(() => window.__ev));
    await p.click('#hub-tab-chart');
  });

  await step('lifecycle', async () => {
    await p.evaluate(() => { window.__ev = []; });
    await p.click('#hub-tab-news'); await p.waitForFunction(() => BCHub.active === 'news');
    await p.click('#hub-tab-analysis'); await p.waitForFunction(() => BCHub.active === 'analysis');
    const ev = await p.evaluate(() => window.__ev.slice());
    check('AUTH-42 non keep-alive module (News) is unmounted on leave and its ctx.signal aborted', ev.includes('mount:news') && ev.includes('unmount:news') && ev.includes('abort:news'), ev);
    await p.click('#hub-tab-training'); await p.click('#hub-tab-analysis'); await sleep(100);
    const ev2 = await p.evaluate(() => window.__ev.slice());
    check('AUTH-42 keep-alive module (Analysis) is hidden/shown with onHide/onShow, state kept (mounted once)', ev2.filter((e) => e === 'mount:analysis').length === 1 && ev2.includes('hide:analysis') && ev2.includes('show:analysis') && !ev2.includes('unmount:analysis'), ev2);
    // LRU cap (7 desktop / 4 iOS): shrink the cap and check the least recently used hidden module is evicted
    await p.evaluate(() => { window.__ev = []; BCHub._setKaCap(1); });
    const ev3 = await p.evaluate(() => ({ ev: window.__ev.slice(), mounted: BCHub.mounted }));
    check('AUTH-42 LRU: hidden keep-alive modules beyond the cap are unmounted, oldest first', ev3.ev.includes('unmount:signal') && !ev3.ev.includes('unmount:training') && ev3.mounted.includes('training') && ev3.mounted.includes('analysis'), ev3);
    await p.evaluate(() => BCHub._setKaCap(7));
    // ctx contract
    const c = await p.evaluate(() => { const x = window.__ctx_analysis; x.store.set('k', { a: 1 }); x.setParam('q', 'gold'); return { keys: ['id', 'lang', 't', 'theme', 'onTheme', 'params', 'param', 'setParam', 'store', 'sym', 'onSym', 'openChart', 'go', 'isMobile', 'active', 'signal', 'every', 'onKey', 'toast', 'data', 'chartData', 'loadScript', 'loadCss'].filter((k) => !(k in x)), t: x.t('vi', 'en'), lang: x.lang, sym: x.sym(), store: localStorage.getItem('bc_hub_analysis_k'), url: location.search, param: x.param('q'), active: x.active(), theme: x.theme() }; });
    check('module contract: ctx exposes the documented API (lang/t/theme/params/store/sym/every/signal/onKey/...)', !c.keys.length && c.t === 'vi' && c.lang === 'vi' && c.sym === 'XAUUSD' && c.store === '{"a":1}' && c.active && c.theme === 'dark', c);
    check('module contract: ctx.setParam keeps the tab query in the URL (?tab=analysis&q=gold)', c.url === '?tab=analysis&q=gold' && c.param === 'gold', c.url);
    await p.click('#hub-tab-chart'); await p.click('#hub-tab-analysis');
    check('per-tab query is remembered across switches', await p.evaluate(() => location.search === '?tab=analysis&q=gold'));
    await p.evaluate(() => window.__ctx_analysis.openChart('EURUSD')); await p.waitForFunction(() => BCHub.active === 'chart' && BCChart.layout.sym === 'EURUSD', null, { timeout: 30000 });
    check('ctx.openChart(sym) switches to Chart and loads that symbol', true);
    await p.evaluate(() => BCChart.setSymbol('XAUUSD'));
  });

  await step('keyboard', async () => {
    await p.click('#hub-tab-chart');
    await p.focus('#hub-tab-chart'); await p.keyboard.press('ArrowRight');
    let r = await p.evaluate(() => ({ f: document.activeElement.id, ti: [...document.querySelectorAll('[role=tab]')].map((b) => b.tabIndex).join(''), sym: BCChart.layout.sym, active: BCHub.active }));
    check('keyboard: ← → move focus along the tab list (roving tabindex) without switching or touching the chart', r.f === 'hub-tab-signal' && r.ti === '-10-1-1-1-1-1' && r.sym === 'XAUUSD' && r.active === 'chart', r);
    await p.keyboard.press('End'); const fEnd = await p.evaluate(() => document.activeElement.id);
    await p.keyboard.press('Home'); const fHome = await p.evaluate(() => document.activeElement.id);
    check('keyboard: Home / End jump to the first / last tab', fEnd === 'hub-tab-quant' && fHome === 'hub-tab-chart', { fEnd, fHome });
    await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await p.waitForFunction(() => BCHub.active === 'signal');
    check('keyboard: Enter opens the focused tab and keeps focus on it', await p.evaluate(() => document.activeElement.id === 'hub-tab-signal'));
    await p.evaluate(() => { window.__keys = []; document.activeElement.blur(); });
    await p.keyboard.press('e');
    r = await p.evaluate(() => ({ dlg: document.getElementById('ch-dlg').hidden, keys: window.__keys.slice() }));
    check('keyboard: on a module tab the chart shortcuts stay quiet (a letter does not open symbol search) and ctx.onKey gets the key', r.dlg === true && r.keys.includes('signal:e'), r);
    await p.click('#hub-tab-chart');
    const s0 = await p.evaluate(() => BCChart.layout.sym); await p.keyboard.press('ArrowDown'); await sleep(200);
    const s1 = await p.evaluate(() => BCChart.layout.sym);
    check('keyboard: after a click on the Chart tab, ↑ ↓ reach the chart (watchlist step), like the reference key forwarding', s0 !== s1, { s0, s1 });
    await p.evaluate((s) => BCChart.setSymbol(s), s0);
  });

  await step('more', async () => {
    await p.click('#hub-tab-more'); await sleep(200);
    const r = await p.evaluate(() => {
      const pop = document.getElementById('hub-pop');
      const rows = [...pop.children].map((c) => ({ go: c.dataset.go || (c.classList.contains('hub-pop-h') ? 'hdr' : '?'), shown: getComputedStyle(c).display !== 'none' && !c.hidden, text: c.innerText.trim(), tag: c.tagName, href: c.getAttribute('href'), ext: !!c.querySelector('.hub-pop-ext') }));
      const pr = pop.getBoundingClientRect(), br = document.getElementById('hub-bar').getBoundingClientRect(), cs = getComputedStyle(pop);
      return { open: !pop.hidden, exp: document.getElementById('hub-tab-more').getAttribute('aria-expanded'), rows, right: Math.round(innerWidth - pr.right), gap: Math.round(br.top - pr.bottom), radius: cs.borderRadius, pad: cs.padding, role: pop.getAttribute('role') };
    });
    const shown = r.rows.filter((x) => x.shown);
    check('KHC-2 popover opens (aria-expanded), anchored 8 px from the right and 6 px above the bar, 12 px radius, 5 px padding', r.open && r.exp === 'true' && r.right === 8 && r.gap === 6 && r.radius === '12px' && r.pad === '5px', r);
    check('KHC-2 rows in order: header "Công cụ khác", BĐS, Wiki, Blog, notification row, Cài đặt (install + Quant hidden on desktop)', shown.map((x) => x.go).join() === 'hdr,bds,wiki,blog,notify,settings' && /công cụ khác/i.test(shown[0].text), shown.map((x) => x.go + ':' + x.text));
    const blog = r.rows.find((x) => x.go === 'blog');
    check('KHC-2 Blog leaves the hub for our /library and carries the ↗ marker', blog.tag === 'A' && blog.href === '/vi/library' && blog.ext, blog);
    await p.click('#hub-scrim', { position: { x: 200, y: 200 } }); await sleep(100);
    check('KHC-2 the scrim closes the popover', await p.evaluate(() => document.getElementById('hub-pop').hidden && document.getElementById('hub-scrim').hidden));
    await p.focus('#hub-tab-more'); await p.keyboard.press('Enter'); await sleep(100);
    const f1 = await p.evaluate(() => document.activeElement.dataset.go); await p.keyboard.press('ArrowDown'); const f2 = await p.evaluate(() => document.activeElement.dataset.go);
    await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowUp'); const f3 = await p.evaluate(() => document.activeElement.dataset.go);
    await p.keyboard.press('Escape'); await sleep(50);
    const f4 = await p.evaluate(() => ({ f: document.activeElement.id, hidden: document.getElementById('hub-pop').hidden }));
    check('keyboard: Khác opens with Enter (focus on the first row), ↑ ↓ cycle, Esc closes and returns focus', f1 === 'bds' && f2 === 'wiki' && f3 === 'settings' && f4.f === 'hub-tab-more' && f4.hidden, { f1, f2, f3, f4 });
    await p.click('#hub-tab-more'); await p.click('[data-go=bds]'); await p.waitForFunction(() => BCHub.active === 'bds');
    const r2 = await p.evaluate(() => ({ url: location.search, moreOn: document.getElementById('hub-tab-more').classList.contains('is-on'), item: document.querySelector('[data-go=bds]').getAttribute('aria-current'), ls: localStorage.getItem('bc_hub_tab') }));
    check('KHC-2 a Khác row opens its tool in-app (?tab=bds) and "Khác" shows as active', r2.url === '?tab=bds' && r2.moreOn && r2.item === 'page', r2);
    check('#63 only the main tabs are remembered (a Khác tool does not overwrite the last main tab)', r2.ls !== 'bds', r2.ls);
    await p.click('#hub-tab-chart');
    check('KHC-9 no hidden long-press gesture on Khác (no debug flag written)', await p.evaluate(() => !Object.keys(localStorage).some((k) => /dbg/i.test(k))));
  });

  await step('settings', async () => {
    await p.click('#hub-tab-more'); await p.click('[data-go=settings]'); await sleep(200);
    const h0 = await p.evaluate(() => ({ open: !document.getElementById('hub-settings').hidden, modal: document.getElementById('hub-settings').getAttribute('aria-modal'), aria: document.getElementById('hub-theme-sw').getAttribute('aria-checked'), ai: /AI/.test(document.getElementById('hub-settings').innerText), full: (() => { const r = document.getElementById('hub-settings').getBoundingClientRect(); return r.width === innerWidth && r.height === innerHeight; })() }));
    check('KHC-7 Cài đặt opens as a full-screen modal overlay with the theme switch', h0.open && h0.modal === 'true' && h0.full && h0.aria === 'false', h0);
    await p.click('#hub-theme-sw'); await sleep(100);
    const V4 = vec('H-4');
    const t = await p.evaluate(() => ({ theme: document.documentElement.dataset.theme, ls: localStorage.getItem('bc-theme'), sw: document.getElementById('hub-theme-sw').getAttribute('aria-checked'), barBg: getComputedStyle(document.getElementById('hub-bar')).backgroundColor }));
    check(`H-4 theme switch: from dark → html[data-theme]=${V4.expected['html[data-theme]']}, stored (bc-theme), switch aria-checked=${V4.expected.switchAria}`, t.theme === V4.expected['html[data-theme]'] && t.ls === 'light' && t.sw === V4.expected.switchAria, t);
    await p.screenshot({ path: path.join(OUT, 'desktop-settings-light.png') });
    check('H-5 AI-icon switch: not shipped (BackComTrader has no assistant, ledger KHC-7 keeps the row only with one)', !h0.ai && vec('H-5').expected.th_copilot_hidden === '1', h0.ai);
    await p.click('#hub-open-guide'); await sleep(150);
    const g = await p.evaluate(() => ({ guide: !document.getElementById('hub-guide').hidden, settings: !document.getElementById('hub-settings').hidden }));
    await p.goBack(); await sleep(150);
    const g2 = await p.evaluate(() => ({ guide: !document.getElementById('hub-guide').hidden, settings: !document.getElementById('hub-settings').hidden, tab: BCHub.active }));
    check('AUTH-39 overlay stack: Hướng dẫn opens on top of Cài đặt; Back closes only the top layer', g.guide && g.settings && !g2.guide && g2.settings && g2.tab === 'chart', { g, g2 });
    await p.keyboard.press('Escape'); await sleep(150);
    check('AUTH-39 Esc / ✕ close through history.back (Cài đặt closed, tab unchanged)', await p.evaluate(() => document.getElementById('hub-settings').hidden && BCHub.active === 'chart'));
    await p.evaluate(() => { localStorage.setItem('bc-theme', 'dark'); document.documentElement.dataset.theme = 'dark'; });
    const dark = await p.evaluate(() => getComputedStyle(document.getElementById('hub-bar')).backgroundColor);
    check('dark + light: the bar re-themes from tokens', dark !== t.barBg, { dark, light: t.barBg });
  });

  await step('deeplink', async () => {
    const q = await dctx.newPage(); watch(q, 'deeplink');
    await q.goto(BASE + '/vi/tools/chart?tab=bds&sym=ETH'); await ready(q);
    const r = await q.evaluate(() => ({ active: BCHub.active, url: location.search, p: window.__ctx_bds && window.__ctx_bds.params.get('sym'), chart: BCChart.layout.sym }));
    check('deep link ?tab=bds&sym=ETH opens that tab with its own query; the chart does not consume the module\'s sym', r.active === 'bds' && r.url === '?tab=bds&sym=ETH' && r.p === 'ETH' && r.chart !== 'ETHUSDT', r);
    await q.goto(BASE + '/vi/tools/chart?tab=gex'); await ready(q);
    const a1 = await q.evaluate(() => BCHub.active);
    await q.goto(BASE + '/vi/tools/chart?tab=replay'); await ready(q);
    const a2 = await q.evaluate(() => BCHub.active);
    await q.goto(BASE + '/vi/tools/chart?tab=phantich'); await ready(q);
    const a3 = await q.evaluate(() => BCHub.active);
    check('deep link: reference slugs map to our tabs (gex → structure, replay → training, phantich → analysis)', a1 === 'structure' && a2 === 'training' && a3 === 'analysis', [a1, a2, a3]);
    await q.goto(BASE + '/vi/tools/chart?tab=nonsense'); await ready(q);
    check('deep link: an unknown ?tab= falls back to the remembered tab', await q.evaluate(() => BCHub.active === (localStorage.getItem('bc_hub_tab') || 'chart')));
    await q.goto(BASE + '/vi/tools/chart?tab=settings'); await ready(q);
    check('deep link ?tab=settings opens Cài đặt over the tool', await q.evaluate(() => !document.getElementById('hub-settings').hidden));
    await q.goto(BASE + '/vi/tools/chart?tab=blog'); await q.waitForURL(/\/vi\/library/, { timeout: 15000 });
    check('deep link ?tab=blog goes to our /library', /\/vi\/library/.test(q.url()), q.url());
    await q.close();
  });

  await step('persist', async () => {
    const q = await dctx.newPage(); watch(q, 'persist');
    await q.goto(BASE + '/vi/tools/chart'); await ready(q);
    await q.click('#hub-tab-news'); await q.waitForFunction(() => BCHub.active === 'news');
    await q.goto(BASE + '/vi/tools/chart'); await ready(q);
    const r = await q.evaluate(() => ({ active: BCHub.active, url: location.search, hl: history.state && history.state.hubTab }));
    check('#63 / KHC-8 a reload restores the last main tab (replaceState, no extra history step)', r.active === 'news' && r.url === '?tab=news' && r.hl === 'news', r);
    await q.evaluate(() => localStorage.setItem('bc_hub_tab', 'chart')); await q.close();
  });

  await step('lazy', async () => {
    // real module scripts: lazy-loaded once on first open, never before; tabs without a built file make no request
    const lctx = await newCtx(); const q = await lctx.newPage(); const reqs = [];
    q.on('request', (r) => { const m = r.url().match(/\/assets\/(?:js|css)\/pages\/(hub-[a-z-]+\.(?:js|css))/); if (m) reqs.push(m[1]); });
    await q.goto(BASE + '/vi/tools/chart'); await ready(q);
    const built = await q.evaluate(() => (document.getElementById('hub-bar').dataset.mods || '').split(',').filter(Boolean));
    check('lazy: no module script is requested while only the Chart tab has been open', reqs.length === 0, reqs);
    const unbuilt = MODS.filter((m) => !built.includes(m));
    if (built.length) {
      const id = built[0];
      await q.evaluate((t) => BCHub.open(t), id); await sleep(1500);
      await q.evaluate(() => BCHub.open('chart')); await q.evaluate((t) => BCHub.open(t), id); await sleep(500);
      const n = reqs.filter((x) => x === `hub-${id}.js`).length;
      check(`lazy: hub-${id}.js is loaded on the first open of its tab, exactly once`, n === 1, reqs);
    } else note('no module built yet — lazy load of a real module not exercised');
    if (unbuilt.length) {
      const id = unbuilt[0]; const before = reqs.length;
      await q.evaluate((t) => BCHub.open(t), id); await sleep(300);
      const ph = await q.evaluate((t) => ({ ph: !!document.querySelector(`[data-mod=${t}] .hub-state`), txt: (document.querySelector(`[data-mod=${t}] .hub-state`) || {}).innerText }), id);
      check(`a tab whose module is not built yet (${id}) shows a "coming soon" state and makes no request`, ph.ph && reqs.length === before, { ph, reqs: reqs.slice(before) });
    }
    // placeholder: drop one module from the build list before chart-hub.js reads it (deterministic even when all are built)
    {
      const pc = await newCtx({}, { fn: () => { document.addEventListener('readystatechange', () => { if (document.readyState !== 'interactive') return; const b = document.getElementById('hub-bar'); if (b) b.dataset.mods = (b.dataset.mods || '').split(',').filter((x) => x !== 'wiki').join(','); }); }, arg: null });
      const pq = await pc.newPage(); const preq = []; watch(pq, 'placeholder');
      pq.on('request', (r) => { if (/hub-wiki.(js|css)/.test(r.url())) preq.push(r.url()); });
      await pq.goto(BASE + '/vi/tools/chart?tab=wiki'); await ready(pq); await sleep(300);
      const ph = await pq.evaluate(() => { const st = document.querySelector('[data-mod=wiki] .hub-state'); return st ? { title: st.querySelector('h2').innerText, img: st.querySelector('img').getAttribute('src'), back: !!st.querySelector('[data-hub-go=chart]') } : null; });
      check('a tab whose module is not built shows a "coming soon" state (Muse icon, back to Chart) and makes no request', ph && ph.title === 'Wiki' && ph.img.includes('/icons3d/') && ph.back && !preq.length, { ph, preq });
      await pq.click('[data-mod=wiki] [data-hub-go=chart]'); await pq.waitForFunction(() => BCHub.active === 'chart');
      check('the placeholder "Về Chart" button returns to the chart', true);
      await pc.close();
    }
    if (built.length) note('modules built at test time: ' + built.join(', '));
    await lctx.close();
  });

  // ------------------------------------------------------------------ notifications (KHC-3..KHC-6, H-1..H-3)
  const notifCtx = (state) => ctxFake({}, undefined).then(async (c) => {
    await c.addInitScript((st) => {
      if (st === 'unsupported') { try { delete window.PushManager; } catch (e) { /* noop */ } window.PushManager = undefined; delete window.PushManager; }
      const perm = st === 'denied' ? 'denied' : (st === 'grant' || st === 'on') ? 'granted' : 'default';
      try {
        Object.defineProperty(Notification, 'permission', { configurable: true, get: () => window.__perm || perm });
        Notification.requestPermission = () => Promise.resolve(window.__askAnswer || 'denied');
      } catch (e) { /* noop */ }
      if (st === 'on' && navigator.serviceWorker) navigator.serviceWorker.getRegistration = () => Promise.resolve({ pushManager: { getSubscription: () => Promise.resolve({ endpoint: 'x' }) } });
    }, state);
    return c;
  });
  await step('notify', async () => {
    const V3 = vec('H-3'); const labels = {};
    for (const st of ['unsupported', 'denied', 'off', 'on']) {
      const c = await notifCtx(st); const q = await c.newPage(); watch(q, 'notif-' + st);
      await q.goto(BASE + '/vi/tools/chart'); await ready(q); await sleep(300);
      await q.click('#hub-tab-more'); await sleep(150);
      labels[st] = await q.evaluate(() => { const r = document.querySelector('[data-go=notify]'); return r.hidden || getComputedStyle(r).display === 'none' ? null : r.innerText.trim(); });
      if (st === 'denied') {
        let msg = null; q.once('dialog', (d) => { msg = d.message(); d.dismiss(); });
        await q.click('[data-go=notify]'); await sleep(200);
        check('KHC-3 denied: clicking the row explains how to unblock, naming our own host', msg && /bị chặn/.test(msg) && msg.includes('localhost'), msg);
      }
      if (st === 'unsupported') {
        let msg = null; q.once('dialog', (d) => { msg = d.message(); d.dismiss(); });
        await q.evaluate(() => BCHub.openNotif()); await sleep(200);
        check('KHC-3 unsupported: asking for the modal explains Add to Home Screen on iPhone', msg && /Thêm vào MH chính/.test(msg), msg);
      }
      await c.close();
    }
    const strip = (s) => (s == null ? null : s.replace(/^[^\p{L}]+/u, ''));
    const exp = V3.expected.map(strip);
    check('H-3 Khác row by state: unsupported → none, denied → "Thông báo bị chặn", off → "Bật thông báo", on → "Thông báo"', labels.unsupported === exp[0] && labels.denied === exp[1] && labels.off === exp[2] && labels.on === exp[3], { labels, exp });
  });

  await step('notifmodal', async () => {
    const c = await notifCtx('off'); const q = await c.newPage(); watch(q, 'notifmodal');
    let posted = null;
    await q.route('**/api/hub/push/**', async (route) => { posted = { url: route.request().url(), body: route.request().postDataJSON() }; await route.fulfill({ status: 501, contentType: 'application/json', body: JSON.stringify({ error: 'not_configured', message: 'push server not configured' }) }); });
    await q.goto(BASE + '/vi/tools/chart'); await ready(q);
    await q.click('#hub-tab-more'); await q.click('[data-go=notify]'); await sleep(200);
    const tabs = await q.evaluate(() => [...document.querySelectorAll('#hub-notif .hub-ntabs [data-nt]')].map((b) => b.innerText.trim()));
    check('KHC-4 modal tabs: Tín hiệu | Giá | Chỉ báo | Thanh lý | Cá mập | Sự kiện | Lịch sử; footer Huỷ / Lưu', tabs.join('|') === 'Tín hiệu|Giá|Chỉ báo|Thanh lý|Cá mập|Sự kiện|Lịch sử' && await q.evaluate(() => [...document.querySelectorAll('#hub-notif .hub-ov-foot button')].map((b) => b.innerText).join('|') === 'Huỷ|Lưu'), tabs);
    await q.click('#hub-notif [data-nsig="BTCUSDT"]');
    const dot = await q.evaluate(() => ({ dot: !!document.querySelector('#hub-notif [data-nt=signal] .hub-dot'), n: document.querySelector('#hub-notif .hub-nsel b').textContent }));
    check('KHC-4 a tab with selections shows the gold dot; "Đã chọn: n" counts', dot.dot && dot.n === '1', dot);
    await q.fill('#hub-nq', 'eth'); const vis = await q.evaluate(() => [...document.querySelectorAll('#hub-notif .hub-ck[data-q]')].filter((l) => !l.hidden).map((l) => l.querySelector('b').textContent));
    check('KHC-4 symbol search filters the list', vis.join() === 'ETHUSDT', vis);
    await q.click('#hub-notif [data-nt=price]'); await q.fill('#hub-np-lv', '3600'); await q.click('#hub-notif [data-npdir=below]'); await q.click('#hub-notif [data-nadd=price]');
    const pl = await q.evaluate(() => document.querySelectorAll('#hub-notif .hub-nlist li').length);
    await q.click('#hub-notif [data-nt=ind]'); const indEmpty = await q.evaluate(() => document.querySelector('#hub-notif .hub-nempty').innerText);
    await q.click('#hub-notif [data-nt=whale]'); await q.selectOption('#hub-notif [data-nthrv="whale:ETH"]', '1000000');
    await q.click('#hub-notif [data-nt=event]'); await q.click('#hub-notif [data-nk=calendar]'); await q.click('#hub-notif [data-nk=gex]'); await q.selectOption('#hub-notif [data-nrep]', '2');
    check('KHC-4 Giá: add form adds a rule to the list; Chỉ báo empty text', pl === 1 && indEmpty === 'Chưa có cảnh báo chỉ báo nào.', { pl, indEmpty });
    // permission not granted → message, nothing posted
    await q.evaluate(() => { window.__askAnswer = 'default'; });
    await q.click('#hub-nsave'); await sleep(300);
    const m1 = await q.evaluate(() => document.querySelector('#hub-notif .hub-nstat').innerText);
    check('KHC-4 Lưu without permission: "Bạn chưa cấp quyền thông báo." and nothing is sent', m1 === 'Bạn chưa cấp quyền thông báo.' && posted === null, { m1, posted });
    await q.evaluate(() => { window.__askAnswer = 'granted'; });
    await q.click('#hub-nsave'); await sleep(500);
    const m2 = await q.evaluate(() => ({ msg: document.querySelector('#hub-notif .hub-nstat').innerText, ls: JSON.parse(localStorage.getItem('bc_hub_notif_v1')) }));
    const prefs = posted && posted.body && posted.body.prefs;
    check('KHC-4 Lưu with permission: POSTs {prefs, price_alerts, indicator_alerts} to our /api/hub/push/subscribe; a server error reads "Không lưu được: …"', posted && /\/api\/hub\/push\/subscribe$/.test(posted.url) && posted.body.price_alerts.length === 1 && Array.isArray(posted.body.indicator_alerts) && /^Không lưu được: push server not configured/.test(m2.msg), { posted, msg: m2.msg });
    check('KHC-4 prefs payload: a type key only when its tab has a selection; calendar null = all currencies; gex null when on', prefs && JSON.stringify(Object.keys(prefs).sort()) === JSON.stringify(['calendar', 'gex', 'mtf', 'repeat', 'signal', 'whale']) && prefs.calendar === null && prefs.gex === null && prefs.whale.ETH === 1000000 && prefs.repeat === 2, prefs);
    check('KHC-5 the store (bc_hub_notif_v1) keeps the shape {signal, liq, whale, price_alerts, indicator_alerts, mtf, repeat, more}', m2.ls && ['signal', 'liq', 'whale', 'price_alerts', 'indicator_alerts', 'mtf', 'repeat', 'more'].every((k) => k in m2.ls) && m2.ls.price_alerts[0].dir === 'below' && m2.ls.price_alerts[0].rule_key, m2.ls);
    // H-1, H-2 vectors against the shipped functions
    const V1 = vec('H-1'), V2 = vec('H-2');
    const h = await q.evaluate(([v1, v2]) => {
      localStorage.setItem('bc_hub_notif_v1', JSON.stringify({ liq: v1, coins: ['BTC'], price_alerts: [{ coin: 'XAUUSD', level: 0, dir: 'above' }, { coin: 'XAUUSD', level: 3500, dir: 'sideways' }, { coin: 'XAUUSD', level: 3500, dir: 'above' }] }));
      const o = BCHub._loadNotif();
      const pay = BCHub._notifPayload({ signal: v2.signal, liq: v2.liq, whale: v2.whale, price_alerts: [], indicator_alerts: [], mtf: v2.mtf, repeat: v2.repeat, more: { calendar: v2.more.calendar, calendarCcy: v2.more.calendarCcy, radar: v2.more.radar, gex: v2.more.gex } }).prefs;
      return { liq: o.liq, signal: o.signal, pa: o.price_alerts.length, pay };
    }, [V1.input, V2.input]);
    check('H-1 legacy liq/whale list → per-coin threshold map (≥$250K); legacy "coins" read as signal; invalid rules dropped', JSON.stringify(h.liq) === JSON.stringify(V1.expected) && h.signal.join() === 'BTC' && h.pa === 1, h);
    check('H-2 push prefs payload matches the vector', JSON.stringify(h.pay) === JSON.stringify(V2.expected), { got: h.pay, want: V2.expected });
    // empty selection → disable
    await q.evaluate(() => localStorage.removeItem('bc_hub_notif_v1'));
    await q.goBack(); await sleep(200);
    await q.click('#hub-tab-more'); await q.click('[data-go=notify]'); await sleep(200);
    posted = null; await q.click('#hub-nsave'); await sleep(300);
    const m3 = await q.evaluate(() => document.querySelector('#hub-notif .hub-nstat').innerText);
    check('KHC-4 Lưu with nothing selected turns alerts off (unsubscribe)', m3 === 'Đã tắt thông báo.' && posted && /unsubscribe$/.test(posted.url), { m3, posted });
    await sleep(900);
    check('KHC-4 Huỷ / auto-close leaves the modal through history.back', await q.evaluate(() => document.getElementById('hub-notif').hidden));
    await c.close();
    // on state: "Tắt hết" visible
    const c2 = await notifCtx('on'); const q2 = await c2.newPage(); watch(q2, 'notif-on');
    await q2.goto(BASE + '/vi/tools/chart'); await ready(q2); await sleep(200);
    await q2.evaluate(() => BCHub.openNotif()); await sleep(300);
    check('KHC-4 "Tắt hết" shows only while subscribed', await q2.evaluate(() => !document.getElementById('hub-noff').hidden));
    await c2.close();
  });

  await step('chart', async () => {
    await p.click('#hub-tab-chart');
    const a = await p.evaluate(() => { const r = BCChart.pane.chartEl.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; });
    await p.click('#hub-tab-quant'); await sleep(300); await p.click('#hub-tab-chart'); await sleep(400);
    const b = await p.evaluate(() => { const r = BCChart.pane.chartEl.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), bars: BCChart.bars.length, vis: getComputedStyle(document.querySelector('.ch-app')).visibility }; });
    check('Chart tab unaffected by a round trip: same pane size, bars kept, visible', a.w === b.w && a.h === b.h && b.bars > 5 && b.vis === 'visible', { a, b });
    const toast = await p.evaluate(() => { const t = document.querySelector('.ch-toast'); return parseFloat(getComputedStyle(t).bottom); });
    check('chart toast sits above the hub bar', toast >= 46 + 50, toast);
  });

  // ------------------------------------------------------------------ phone 390 (KHC-1 phone, QNT-23)
  await step('mobile', async () => {
    const mc = await ctxFake({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); const m = await mc.newPage(); watch(m, 'mobile');
    await m.goto(BASE + '/vi/tools/chart'); await ready(m);
    const r = await m.evaluate(() => {
      const tabs = [...document.querySelectorAll('[role=tab]')].map((b) => { const r = b.getBoundingClientRect(); const cs = getComputedStyle(b); return { id: b.dataset.tab, shown: cs.display !== 'none', w: Math.round(r.width), h: Math.round(r.height), dir: cs.flexDirection, fs: cs.fontSize, label: b.querySelector('.hub-tl').innerText.trim() }; });
      const bar = document.getElementById('hub-bar').getBoundingClientRect(), more = document.getElementById('hub-tab-more').getBoundingClientRect();
      return { tabs, barBottom: Math.round(bar.bottom), vh: innerHeight, sw: document.documentElement.scrollWidth, moreW: Math.round(more.width), back: getComputedStyle(document.getElementById('hub-back')).display };
    });
    const shown = r.tabs.filter((t) => t.shown);
    check('KHC-1 phone: Chart, Signal, Structure (short), Phân tích, News, Training + Khác; Quant leaves the bar', shown.map((t) => t.id).join() === 'chart,signal,structure,analysis,news,training' && shown[2].label === 'Structure', shown.map((t) => t.label));
    check('KHC-1 phone: icon over label, ≥44 px touch targets, bar anchored at the bottom, no horizontal scroll', shown.every((t) => t.dir === 'column' && t.h >= 44 && t.w >= 44) && r.moreW >= 44 && r.barBottom === r.vh && r.sw <= 390, r);
    check('in-app Back is hidden while there is no hub history', r.back === 'none', r.back);
    await m.tap('#hub-tab-more'); await sleep(150);
    check('QNT-23 phone: Quant appears inside Khác', await m.evaluate(() => getComputedStyle(document.querySelector('[data-go=quant]')).display !== 'none'));
    await m.screenshot({ path: path.join(OUT, 'mobile-more.png') });
    await m.tap('[data-go=quant]'); await m.waitForFunction(() => BCHub.active === 'quant');
    const q = await m.evaluate(() => ({ moreOn: document.getElementById('hub-tab-more').classList.contains('is-on'), back: getComputedStyle(document.getElementById('hub-back')).display, ls: localStorage.getItem('bc_hub_tab') }));
    check('phone: Quant opens in-app from Khác; "Khác" shows active; in-app Back appears', q.moreOn && q.back !== 'none', q);
    await m.screenshot({ path: path.join(OUT, 'mobile-quant.png') });
    await m.tap('#hub-back'); await m.waitForFunction(() => BCHub.active === 'chart');
    check('phone: the in-app Back button returns to the previous tab', true);
    await m.evaluate(() => localStorage.setItem('bc_hub_tab', 'quant')); await m.reload(); await ready(m);
    check('KHC-1 phone: a remembered Quant tab is not restored (Chart instead)', await m.evaluate(() => BCHub.active === 'chart'));
    await m.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
    await m.screenshot({ path: path.join(OUT, 'mobile-chart-light.png') });
    await mc.close();
  });

  await step('en', async () => {
    const ec = await ctxFake(); const e = await ec.newPage(); watch(e, 'en');
    await e.goto(BASE + '/en/tools/chart'); await ready(e);
    await e.click('#hub-tab-more'); await sleep(100);
    const r = await e.evaluate(() => ({ tabs: [...document.querySelectorAll('[role=tab] .hub-tl')].map((x) => x.innerText.trim()), more: document.querySelector('#hub-tab-more .hub-tl').innerText, rows: [...document.querySelectorAll('#hub-pop > *')].filter((c) => getComputedStyle(c).display !== 'none').map((c) => c.innerText.trim()), blog: document.querySelector('[data-go=blog]').getAttribute('href') }));
    check('EN: English labels (Analysis, More, More tools, Real estate, Turn on alerts, Settings) and /en/library', r.tabs.includes('Analysis') && r.more === 'More' && /more tools/i.test(r.rows[0]) && r.rows.includes('Real estate') && r.rows.includes('Settings') && r.blog === '/en/library', r);
    await ec.close();
  });

  // ------------------------------------------------------------------ integration of the real modules (informational unless --strict-modules)
  await step('modules', async () => {
    const ic = await newCtx(); const q = await ic.newPage(); const merr = [];
    q.on('pageerror', (e) => merr.push(e.message.slice(0, 160)));
    await q.goto(BASE + '/vi/tools/chart'); await ready(q);
    const built = await q.evaluate(() => (document.getElementById('hub-bar').dataset.mods || '').split(',').filter(Boolean));
    for (const id of built) {
      const n0 = merr.length;
      await q.evaluate((t) => BCHub.open(t), id);
      const ok = await q.waitForFunction((t) => BCHub.mounted.includes(t), id, { timeout: 15000 }).then(() => true).catch(() => false);
      const st = await q.evaluate((t) => { const el = document.querySelector(`[data-mod=${t}]`); return { kids: el ? el.children.length : 0, err: !!(el && el.querySelector('[data-hub-retry]')) }; }, id);
      const pass = ok && st.kids > 0 && !st.err && merr.length === n0;
      if (STRICT_MODULES) check(`module ${id}: lazy-loads, registers and mounts without errors`, pass, { ok, st, errs: merr.slice(n0) });
      else note(`module ${id}: ${pass ? 'mounts OK' : 'NOT OK ' + JSON.stringify({ ok, st, errs: merr.slice(n0, n0 + 2) })}`);
      await q.evaluate(() => BCHub.open('chart'));
    }
    await ic.close();
  });

  check('never calls the reference product backend', !turtle.length, turtle.slice(0, 3));
  check('no page errors / console errors in the shell runs', !errs.length, errs.slice(0, 8));
  await browser.close();
  const fail = results.filter((r) => !r.pass);
  fs.writeFileSync(path.join(OUT, 'parity-results.json'), JSON.stringify({ date: new Date().toISOString(), pass: results.length - fail.length, fail: fail.length, results }, null, 1));
  console.log(`\n${results.length - fail.length}/${results.length} checks passed${fail.length ? ' — FAILED: ' + fail.map((f) => f.name).join(' | ') : ''}`);
  if (fail.length) process.exitCode = 1;
})();
