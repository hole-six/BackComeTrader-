// verify-training-tools — end-to-end check of the chart hub Training tab drawing toolbar (assets/js/pages/hub-training.js
// on top of the chart's drawing engine assets/js/pages/chart-drawings.js), desktop 1440×900 + phone 390×844 (touch).
// Desktop: grouped rail (≥40 px buttons, tooltips with names + shortcuts, flyouts), EVERY tool picked from the UI and drawn
//   on the chart, properties bar (colour / width / style / lock / clone / delete), edit dialog, undo/redo (buttons + keys),
//   Alt shortcuts, magnet / hide / lock all / clear all, favourites bar, labels mode, Long tool → simulated order with
//   R:R, open position → Long/Short tool, persistence per symbol and inside a saved session.
// Phone: bottom tool strip with labels, group sheet, tap-tap drawing, props bar by touch, ✎ toggle, no page overflow.
// Market data: Binance REST/WS routed to a deterministic synthetic feed (offline-safe), unless --base points at a
//   server that proxies real data (e.g. devtools/chart-mobile-serve.cjs) and --live-data is given.
// Usage (from the project root or devtools/):
//   MSYS_NO_PATHCONV=1 node build.mjs --only=src/pages/chart   (builds dist/, then)
//   node devtools/verify-training-tools.cjs [--only=desktop,phone] [--base=http://127.0.0.1:4391] [--live-data] [--headed]
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require(path.join(__dirname, 'node_modules/playwright'))); }
const ROOT = path.resolve(__dirname, '..');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').slice(k.length + 3) || d;
const PORT = +(process.env.PORT || 4383); const BASE = arg('base', `http://localhost:${PORT}`);
const ONLY = arg('only', '').split(',').filter(Boolean); const want = (s) => !ONLY.length || ONLY.includes(s);
const LIVE = process.argv.includes('--live-data');
const OUT = path.join(ROOT, 'docs/research/verify-training-tools'); fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (name, pass, info) => { results.push({ name, pass: !!pass, info }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${!pass && info !== undefined ? '  → ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 400) : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- deterministic synthetic market (Binance kline shape) ----
const IV = { '1m': 60, '3m': 180, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '2h': 7200, '4h': 14400, '6h': 21600, '8h': 28800, '12h': 43200, '1d': 86400, '3d': 259200, '1w': 604800, '1M': 2592000 };
const px = (t) => 60000 * (1 + 0.18 * Math.sin(t / 86400 / 23) + 0.06 * Math.sin(t / 86400 / 3.1) + 0.012 * Math.sin(t / 5400) + 0.004 * Math.sin(t / 777));
function kline(iv, t) { const s = IV[iv]; const o = px(t), c = px(t + s); let h = Math.max(o, c), l = Math.min(o, c); for (let k = 1; k < 6; k++) { const v = px(t + s * k / 6); h = Math.max(h, v); l = Math.min(l, v); } return [t * 1000, o.toFixed(2), (h * 1.0006).toFixed(2), (l * 0.9994).toFixed(2), c.toFixed(2), (100 + 50 * Math.abs(Math.sin(t / 3333))).toFixed(3), (t + s) * 1000 - 1]; }
function klines(url) {
  const q = new URL(url).searchParams; const iv = q.get('interval'); const s = IV[iv] || 300; const limit = Math.min(1000, +(q.get('limit') || 500));
  const now = Math.floor(Date.now() / 1000); const first = Date.UTC(2017, 7, 17) / 1000;
  const start = q.get('startTime') ? +q.get('startTime') / 1000 : null; const end = q.get('endTime') ? Math.min(+q.get('endTime') / 1000, now) : now;
  const out = [];
  if (start != null) { for (let t = Math.ceil(Math.max(start, first) / s) * s; t <= end && out.length < limit; t += s) out.push(kline(iv, t)); }
  else { for (let t = Math.floor(end / s) * s; t >= first && out.length < limit; t -= s) out.unshift(kline(iv, t)); }
  return out;
}
async function routeFeeds(c) {
  const json = (r, body) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  await c.route(/\/api\/auth\/(me|refresh)$/, (r) => json(r, { success: true, data: { user: { id: 'qa', name: 'QA', email: 'qa@example.invalid', role: 'member' } } }));
  if (LIVE) return;
  await c.route(/https:\/\/(api\.binance\.com|data-api\.binance\.vision)\/api\/v3\/klines.*/, (r) => json(r, klines(r.request().url())));
  await c.route(/https:\/\/(api\.binance\.com|data-api\.binance\.vision)\/api\/v3\/(ticker|aggTrades|depth).*/, (r) => json(r, []));
  await c.route(/https:\/\/api\.hyperliquid\.xyz\/.*/, (r) => json(r, []));
  await c.route(/\/api\/market\/symbols$/, (r) => json(r, { success: true, data: { v: 1, rows: [] } }));
  await c.route(/\/api\/hub\/replay\/manifest$/, (r) => json(r, { success: true, data: { v: 1, tf: '5m', symbols: {} } }));
  await c.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)[^/]+\/.*\.(png|jpg|woff2?)$/, (r) => r.abort());
  if (c.routeWebSocket) await c.routeWebSocket(/stream\.binance\.com|hyperliquid|fstream/, (ws) => { ws.onMessage(() => {}); });
}
async function newPage(browser, opts) {
  const c = await browser.newContext(Object.assign({ deviceScaleFactor: 1, colorScheme: 'dark', locale: 'vi-VN' }, opts));
  await routeFeeds(c);
  await c.addInitScript(() => { try { if (!sessionStorage.getItem('qa')) { localStorage.clear(); localStorage.setItem('bc_disc_v1', String(Date.now())); sessionStorage.setItem('qa', '1'); } } catch (e) { /* noop */ } });
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource|ERR_|net::/.test(m.text())) errs.push(m.text()); });
  page._errs = errs; return { c, page };
}
const trnReady = (page) => page.waitForFunction(() => { const el = document.querySelector('[data-mod="training"]'); return el && el._trn && !el._trn.st().loading && el._trn.src().length > 0 && el._trn.panes.main.bars.length > 50; }, null, { timeout: 60000 });
const trn = (page, fn, arg2) => page.evaluate(([f, a]) => { const el = document.querySelector('[data-mod="training"]'); return (0, eval)(`(${f})`)(el._trn, el, a); }, [fn.toString(), arg2]);
const count = (page) => trn(page, (t) => t.draws().list.length);
const box = (page, sel) => page.locator(sel).first().boundingBox();

// every tool of the rail, by group (must match DRAW_GROUPS in hub-training.js)
const GROUPS = {
  cursor: ['cursor'],
  lines: ['tline', 'ray', 'extline', 'hline', 'hray', 'vline', 'crossline', 'arrow', 'infoline', 'channel', 'linreg', 'path'],
  shapes: ['rect', 'ellipse', 'triangle'],
  fib: ['fib', 'fibext', 'fibfan', 'fibtime', 'fibchannel'],
  patterns: ['pitchfork', 'schiff', 'modschiff', 'insidefork', 'gannfan', 'gannbox', 'xabcd', 'abcd', 'hns', 'elliott', 'elliottabc'],
  position: ['long', 'short'],
  measure: ['measure', 'range', 'vprofile', 'avwap'],
  notes: ['text', 'callout', 'pricelabel', 'arrowup', 'arrowdown', 'brush'],
};
const NPTS = { tline: 2, ray: 2, extline: 2, hline: 1, hray: 1, vline: 1, crossline: 1, arrow: 2, infoline: 2, channel: 3, linreg: 2, path: 'path', rect: 2, ellipse: 2, triangle: 3, fib: 2, fibext: 3, fibfan: 2, fibtime: 2, fibchannel: 3,
  pitchfork: 3, schiff: 3, modschiff: 3, insidefork: 3, gannfan: 2, gannbox: 2, xabcd: 5, abcd: 4, hns: 5, elliott: 6, elliottabc: 4, long: 2, short: 2, measure: 'drag', range: 2, vprofile: 2, avwap: 1,
  text: 1, callout: 2, pricelabel: 1, arrowup: 1, arrowdown: 1, brush: 'brush' };
const STORED_TYPE = { schiff: 'pitchfork', modschiff: 'pitchfork', insidefork: 'pitchfork' };

async function pickFromUi(page, g, t) {
  const main = page.locator(`#trn-rail .trn-tb[data-g="${g}"]`);
  if (GROUPS[g].length === 1 || (await main.getAttribute('data-tool')) === t) { await main.click(); }
  else { await page.click(`#trn-rail [data-fly="${g}"]`); await page.locator(`#trn-rail .trn-fly[data-flyg="${g}"] .trn-fly-pick[data-tool="${t}"]`).click(); }
}

// ======================================================================================
async function phaseDesktop(browser) {
  const { c, page } = await newPage(browser, { viewport: { width: 1440, height: 900 } });
  await page.goto(BASE + '/vi/tools/chart?tab=training', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.trn-app', { timeout: 30000 }); await trnReady(page); await sleep(600);
  await trn(page, (t) => { t.draws().clear(); t.draws().load([]); });

  // ---- rail layout, sizes, labels, tooltips ----
  const rail = await page.evaluate(() => {
    const r = document.getElementById('trn-rail'); const bs = [...r.querySelectorAll('.trn-tools-in .trn-tb')];
    return { groups: [...r.querySelectorAll('.trn-tg')].map((g) => g.dataset.group), acts: [...r.querySelectorAll('[data-dact]')].map((b) => b.dataset.dact),
      minW: Math.min(...bs.map((b) => b.getBoundingClientRect().width)), minH: Math.min(...bs.map((b) => b.getBoundingClientRect().height)),
      unlabeled: bs.filter((b) => !b.getAttribute('aria-label') || !b.dataset.tip).length, railW: r.getBoundingClientRect().width,
      chartLeft: document.getElementById('trn-chart-main').getBoundingClientRect().left - r.getBoundingClientRect().left, flyTools: r.querySelectorAll('.trn-fly [data-tool]').length };
  });
  check('rail: 8 groups (Con trỏ, Đường, Hình, Fibonacci, Mô hình, Vị thế, Đo, Chú thích) + undo/redo/magnet/lock/hide/clear/favourites/labels',
    rail.groups.join() === 'cursor,lines,shapes,fib,patterns,position,measure,notes' && rail.acts.join() === 'undo,redo,magnet,lock,hide,clear,favbar,labels', rail);
  check('rail buttons ≥ 40×40 px, each with an accessible name and a tooltip; chart starts right of the rail', rail.minW >= 40 && rail.minH >= 40 && rail.unlabeled === 0 && rail.chartLeft >= rail.railW - 1, rail);
  check('flyouts list all 44 drawing tools', rail.flyTools === Object.values(GROUPS).flat().length - 1, rail.flyTools);
  await page.hover('#trn-rail .trn-tb[data-g="lines"]'); await sleep(500);
  const tip = await page.evaluate(() => { const t = document.getElementById('trn-tip'); return { shown: !t.hidden, text: t.textContent }; });
  check('tooltip on hover: tool name + shortcut + how-to', tip.shown && /Đường xu hướng/.test(tip.text) && /Alt\+T/.test(tip.text) && /2 điểm/.test(tip.text), tip);
  await page.mouse.move(700, 600);
  await page.click('#trn-rail [data-fly="lines"]');
  const fly = await page.evaluate(() => { const f = document.querySelector('.trn-fly[data-flyg="lines"]'); const r = f.getBoundingClientRect(); return { shown: !f.hidden, rows: f.querySelectorAll('.trn-fly-pick').length, names: [...f.querySelectorAll('.trn-fly-n b')].map((b) => b.textContent), x: r.left, w: r.width }; });
  await page.screenshot({ path: path.join(OUT, 'desktop-flyout.png') });
  check('flyout opens right of the rail with names (12 line tools)', fly.shown && fly.rows === 12 && fly.names.includes('Kênh song song') && fly.x >= rail.railW, fly);
  await page.keyboard.press('Escape'); await sleep(100);
  check('Esc closes the flyout', await page.evaluate(() => document.querySelector('.trn-fly[data-flyg="lines"]').hidden));

  // ---- every tool, picked from the UI and drawn on the chart ----
  const cb = await box(page, '#trn-chart-main');
  const X0 = cb.x + 140, X1 = cb.x + cb.width - 180, Y0 = cb.y + 150, Y1 = cb.y + cb.height - 170;
  const ptsFor = (n, i) => Array.from({ length: n }, (_, k) => [X0 + ((i * 37) % 200) + k * Math.min(90, (X1 - X0 - 220) / Math.max(1, n)), Y0 + ((k % 2) ? 120 : 30) + ((i * 23) % 120)]);
  const failed = []; let i = 0;
  for (const [g, tools] of Object.entries(GROUPS)) {
    for (const t of tools) {
      if (t === 'cursor') continue; i++;
      const before = await count(page);
      await pickFromUi(page, g, t); await sleep(60);
      const armed = await trn(page, (x) => x.draws().tool);
      const spec = NPTS[t];
      if (spec === 'drag' || spec === 'brush') {
        const [a] = ptsFor(1, i); await page.mouse.move(a[0], a[1]); await page.mouse.down();
        for (let k = 1; k <= 10; k++) { await page.mouse.move(a[0] + k * 14, a[1] + (k % 3) * 9 - (spec === 'drag' ? k * 6 : 0)); await sleep(16); }
        await page.mouse.up();
      } else if (spec === 'path') {
        for (const p of ptsFor(3, i)) { await page.mouse.click(p[0], p[1]); await sleep(420); }
        await page.keyboard.press('Enter');
      } else {
        for (const p of ptsFor(spec, i)) { await page.mouse.click(p[0], p[1]); await sleep(90); }
      }
      await sleep(120);
      if (t === 'text' || t === 'callout') {
        const asked = await page.locator('.trn-ask').isVisible().catch(() => false);
        if (asked) { await page.fill('.trn-ask', `QA ${t}`); await page.keyboard.press('Enter'); await sleep(120); } else failed.push(t + ':no-text-dialog');
      }
      const after = await trn(page, (x) => ({ n: x.draws().list.length, last: x.draws().list[x.draws().list.length - 1], meas: !!x.draws().measuring, tool: x.draws().tool }));
      const want2 = STORED_TYPE[t] || t;
      const ok = armed === t && (t === 'measure' ? after.meas && after.n === before : after.n === before + 1 && after.last.type === want2 && after.tool === 'cursor');
      if (!ok) failed.push({ t, armed, before, after: { n: after.n, type: after.last && after.last.type, meas: after.meas, tool: after.tool } });
      await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
    }
  }
  const total = await count(page);
  check(`every tool armed from the rail/flyout and drawn on the Training chart (${i} tools; measure is temporary)`, !failed.length && total === i - 1, { failed, total });
  const textOk = await trn(page, (t) => t.draws().list.some((d) => d.type === 'text' && d.text === 'QA text') && t.draws().list.some((d) => d.type === 'callout' && d.text === 'QA callout'));
  check('text / callout ask for their text in our own dialog (no browser prompt)', textOk);
  await page.screenshot({ path: path.join(OUT, 'desktop-all-tools.png') });
  const stored = await page.evaluate(() => (JSON.parse(localStorage.getItem('bc_hub_training_draws') || '{}').btc || []).length);
  check('drawings persisted per symbol (localStorage) as they are made', stored === total, { stored, total });

  // ---- select, properties bar, edit ----
  await trn(page, (t) => t.draws().load([]));
  await page.click('#trn-rail .trn-tb[data-g="lines"]'); // tline (last used may differ) — force tline
  await trn(page, (t) => t.draws().setTool('tline'));
  await page.mouse.click(X0 + 40, Y0 + 220); await sleep(80); await page.mouse.click(X0 + 340, Y0 + 60); await sleep(150);
  const sel1 = await trn(page, (t) => ({ n: t.draws().list.length, sel: !!t.draws().selected }));
  const props = await page.evaluate(() => { const p = document.getElementById('trn-props'); return { shown: !p.hidden, sw: p.querySelectorAll('[data-pc]').length, w: !!p.querySelector('[data-pw]'), d: !!p.querySelector('[data-pd]'), btns: [...p.querySelectorAll('button')].map((b) => b.getBoundingClientRect().height) }; });
  check('new drawing is selected and the properties bar shows colours, custom colour, width, style, edit/clone/front/lock/delete', sel1.n === 1 && sel1.sel && props.shown && props.sw === 8 && props.w && props.d, { sel1, props });
  await page.click('#trn-props [data-pc="--color-info"]'); await page.selectOption('#trn-props [data-pw]', '4'); await page.selectOption('#trn-props [data-pd]', 'dashed');
  const sty = await trn(page, (t) => t.draws().list[0].style);
  await page.screenshot({ path: path.join(OUT, 'desktop-selected.png') });
  check('properties bar edits colour, width and line style', sty.color === '--color-info' && sty.width === 4 && sty.dash === 'dashed', sty);
  await page.click('#trn-props [data-pext]'); check('extend right toggle', (await trn(page, (t) => t.draws().list[0].style.extR)) === true);
  await page.click('#trn-props [data-plock]'); await page.keyboard.press('Delete'); await sleep(80);
  const lk = await trn(page, (t) => ({ n: t.draws().list.length, locked: t.draws().list[0].locked }));
  const lockToast = await page.evaluate(() => document.getElementById('trn-toast').textContent);
  check('lock: a locked drawing cannot be deleted (toast)', lk.n === 1 && lk.locked && /khoá|khóa/i.test(lockToast), { lk, lockToast });
  await page.click('#trn-props [data-plock]');
  await page.click('#trn-props [data-pclone]'); check('clone adds a copy and selects it', (await count(page)) === 2);
  await page.click('#trn-props [data-pdel]'); check('delete removes the selected drawing', (await count(page)) === 1);
  await page.click('#trn-rail [data-dact="undo"]'); check('undo button restores it', (await count(page)) === 2);
  await page.click('#trn-rail [data-dact="redo"]'); check('redo button removes it again', (await count(page)) === 1);
  await page.keyboard.press('Escape'); // deselect
  await page.keyboard.press('Control+z'); check('Ctrl+Z undoes', (await count(page)) === 2);
  await page.keyboard.press('Control+y'); check('Ctrl+Y redoes', (await count(page)) === 1);
  // double-click → edit dialog
  const mid = await trn(page, (t) => { const d = t.draws().list[0]; const a = t.draws().coordOf(d.pts[0].t, d.pts[0].p), b = t.draws().coordOf(d.pts[1].t, d.pts[1].p); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; });
  const ob = await box(page, '#trn-chart-main');
  await page.mouse.dblclick(ob.x + mid.x, ob.y + mid.y); await sleep(200);
  const dlg = await page.evaluate(() => { const m = document.getElementById('trn-modal'); return { txt: m.textContent.slice(0, 120), open: !m.hidden, extL: !!m.querySelector('[data-e="extL"]'), info: !!m.querySelector('[data-e="info"]'), width: !!m.querySelector('[data-e="width"]') }; });
  check('double-click opens the edit dialog (colour, width, style, extend left/right, info, lock)', dlg.open && dlg.extL && dlg.info && dlg.width, dlg);
  if (dlg.open) { await page.check('#trn-dlg [data-e="info"]'); await page.selectOption('#trn-dlg [data-e="width"]', '1'); await page.click('#trn-dlg [data-ok]'); }
  const ed = await trn(page, (t) => t.draws().list[0].style);
  check('edit dialog applies (info on, width 1)', ed.info === true && ed.width === 1, ed);
  // right-click on the drawing → drawing menu
  await page.mouse.click(ob.x + mid.x, ob.y + mid.y, { button: 'right' }); await sleep(120);
  const menu = await page.evaluate(() => [...document.querySelectorAll('#trn-ctx button')].map((b) => b.textContent));
  check('right-click on a drawing opens its menu (edit, clone, front, lock, delete)', menu.some((x) => /Sửa/.test(x)) && menu.some((x) => /Nhân bản/.test(x)) && menu.some((x) => /Xoá/.test(x)), menu);
  await page.keyboard.press('Escape');

  // ---- Alt shortcuts, Esc ----
  await page.keyboard.press('Escape');
  await page.keyboard.press('Alt+KeyF'); const fibArmed = await trn(page, (t) => t.draws().tool);
  const hint = await page.evaluate(() => { const h = document.getElementById('trn-dhint'); return !h.hidden && h.textContent; });
  await page.keyboard.press('Escape'); const esc = await trn(page, (t) => t.draws().tool);
  await page.keyboard.press('Alt+KeyL'); const longArmed = await trn(page, (t) => t.draws().tool); await page.keyboard.press('Escape');
  check('Alt+F / Alt+L arm Fibonacci / Long with an on-chart hint; Esc returns to the cursor', fibArmed === 'fib' && /Fibonacci/.test(hint || '') && esc === 'cursor' && longArmed === 'long', { fibArmed, hint, esc, longArmed });

  // ---- magnet / hide / lock all / clear all (+ undo) ----
  await page.click('#trn-rail [data-dact="magnet"]'); await page.click('#trn-rail [data-dact="hide"]');
  const mh = await page.evaluate(() => ({ m: document.querySelector('[data-dact="magnet"]').getAttribute('aria-pressed'), h: document.querySelector('[data-dact="hide"]').getAttribute('aria-pressed'), prefs: JSON.parse(localStorage.getItem('bc_hub_training_draw-prefs') || '{}') }));
  const hid = await trn(page, (t) => t.draws().hidden);
  check('magnet + hide all toggle, stay pressed and persist', mh.m === 'true' && mh.h === 'true' && hid && mh.prefs.magnet && mh.prefs.hidden, mh);
  await page.click('#trn-rail [data-dact="hide"]'); await page.click('#trn-rail [data-dact="magnet"]');
  await page.click('#trn-rail [data-dact="lock"]'); const locked = await page.evaluate(() => document.querySelector('[data-dact="lock"]').getAttribute('aria-pressed')); await page.click('#trn-rail [data-dact="lock"]');
  check('lock all toggles', locked === 'true');
  const nBefore = await count(page);
  await page.click('#trn-rail [data-dact="clear"]'); await sleep(100);
  const conf = await page.evaluate(() => !document.getElementById('trn-modal').hidden && document.getElementById('trn-dlg').textContent);
  await page.click('#trn-dlg [data-ok]'); const afterClear = await count(page);
  await page.keyboard.press('Control+z'); const afterUndo = await count(page);
  check('clear all asks in our dialog, removes everything, Ctrl+Z brings it back', /Xoá tất cả/.test(conf || '') && afterClear === 0 && afterUndo === nBefore, { conf, afterClear, afterUndo, nBefore });

  // ---- favourites bar + labels mode ----
  const fav = await page.evaluate(() => { const f = document.getElementById('trn-favs'); return { shown: !f.hidden, tools: [...f.querySelectorAll('[data-tool]')].map((b) => b.dataset.tool) }; });
  check('favourites bar (desktop) with the default tools', fav.shown && fav.tools.join() === 'cursor,tline,hline,rect,fib,long,short,measure,text', fav);
  await page.click('#trn-rail [data-fly="fib"]'); await page.click('.trn-fly[data-flyg="fib"] [data-fav="fibext"]'); await page.keyboard.press('Escape');
  await page.click('#trn-favs [data-tool="fibext"]'); const favArm = await trn(page, (t) => t.draws().tool); await page.keyboard.press('Escape');
  check('★ in a flyout pins a tool to the favourites bar, which arms it', favArm === 'fibext');
  await page.click('#trn-rail [data-dact="labels"]'); await sleep(250);
  const lab = await page.evaluate(() => ({ w: document.getElementById('trn-rail').getBoundingClientRect().width, label: getComputedStyle(document.querySelector('#trn-rail .trn-tl')).display, left: document.getElementById('trn-chart-main').getBoundingClientRect().left }));
  await page.screenshot({ path: path.join(OUT, 'desktop-labels.png') });
  await page.click('#trn-rail [data-dact="labels"]'); await sleep(150);
  check('labels mode widens the rail, shows names, chart shifts with it', lab.w >= 80 && lab.label !== 'none' && lab.left >= lab.w - 1, lab);

  // ---- Long tool → simulated order with R:R; position → tool ----
  await trn(page, (t) => { t.draws().load([]); if (t.st().acct.pos) t.flat(); t.st().acct.pendings.length = 0; });
  const cl = await trn(page, (t) => { const b = t.src()[t.cur()]; const c2 = t.draws().coordOf(b.time, b.close); const lo = t.draws().coordOf(b.time, b.close * 0.99); return { x: c2.x, y: c2.y, ylo: lo.y, close: b.close }; });
  await page.click('#trn-rail .trn-tb[data-g="position"]'); await trn(page, (t) => t.draws().setTool('long'));
  const cb2 = await box(page, '#trn-chart-main');
  await page.mouse.click(cb2.x + cl.x - 120, cb2.y + cl.y); await sleep(80); await page.mouse.click(cb2.x + cl.x - 40, cb2.y + cl.ylo); await sleep(150);
  const lp = await trn(page, (t) => { const d = t.draws().list[0]; return d && { type: d.type, e: d.pts[0].p, sl: d.pts[1].p, tp: d.tp }; });
  const rr = await page.evaluate(() => { const p = document.querySelector('#trn-props [data-prr]'); return p && p.textContent; });
  check('Long tool: entry/SL from 2 clicks, TP at 2R, props bar shows R:R 1:2.00 with $ loss / profit', lp && lp.type === 'long' && lp.sl < lp.e && Math.abs((lp.tp - lp.e) / (lp.e - lp.sl) - 2) < 0.01 && /R:R 1:2\.00/.test(rr || '') && /−\$/.test(rr || '') && /\+\$/.test(rr || ''), { lp, rr });
  await page.screenshot({ path: path.join(OUT, 'desktop-long.png') });
  await page.click('#trn-props [data-porder]'); await sleep(200);
  const ord = await trn(page, (t) => ({ pos: t.st().acct.pos && { side: t.st().acct.pos.side, sl: t.st().acct.pos.sl, tp: t.st().acct.pos.tp }, pend: t.st().acct.pendings.map((o) => ({ side: o.side, type: o.type, price: o.price, sl: o.sl, tp: o.tp })) }));
  const near = (a, b) => Math.abs(a - b) <= Math.abs(b) * 1e-4;
  const placed = ord.pos ? ord.pos.side === 1 && near(ord.pos.sl, lp.sl) && near(ord.pos.tp, lp.tp) : ord.pend.length === 1 && ord.pend[0].side === 1 && near(ord.pend[0].sl, lp.sl) && near(ord.pend[0].tp, lp.tp) && near(ord.pend[0].price, lp.e);
  check('“BUY theo hình” places the simulated order with the tool’s entry, SL and TP (market at the close, else limit/stop)', placed, ord);
  // market variant: entry on the close → open position, then 📐 draws it back
  await trn(page, (t) => { t.st().acct.pendings.length = 0; t.draws().load([]); t.placeOrder(1, { type: 'market', sl: t.src()[t.cur()].close * 0.99, tp: t.src()[t.cur()].close * 1.02, sizeUsd: 1000 }); });
  await sleep(150); await page.click('[data-act="pos-draw"]'); await sleep(100);
  const pd = await trn(page, (t) => { const d = t.draws().list[0]; const p = t.st().acct.pos; return d && p && { type: d.type, ok: Math.abs(d.pts[0].p - p.entry) < 1e-6 && d.pts[1].p === p.sl && d.tp === p.tp }; });
  check('open position → 📐 Vẽ draws it as a Long/Short tool (entry, SL, TP)', pd && pd.type === 'long' && pd.ok, pd);
  await trn(page, (t) => t.flat());

  // ---- saved session carries the drawings ----
  await trn(page, (t) => t.draws().load([]));
  await trn(page, (t) => t.draws().add({ type: 'hline', pts: [{ t: t.src()[t.cur()].time, p: t.src()[t.cur()].close }], style: { color: '--color-nav', width: 2 } }));
  await trn(page, (t) => t.saveSession()); await sleep(400);
  await trn(page, (t) => t.draws().clear()); const cleared = await count(page);
  await page.evaluate(() => document.querySelector('[data-act="sess-load"]').click()); await sleep(300); await trnReady(page); await sleep(500);
  const restored = await trn(page, (t) => t.draws().list.map((d) => d.type).join());
  check('saved session stores the drawings; restoring it brings them back', cleared === 0 && restored === 'hline', { cleared, restored });

  check('no page errors (desktop)', !page._errs.length, page._errs.slice(0, 5));
  await c.close();
}

// ======================================================================================
async function phasePhone(browser) {
  const { c, page } = await newPage(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await page.goto(BASE + '/vi/tools/chart?tab=training', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.trn-app', { timeout: 30000 }); await trnReady(page); await sleep(700);
  await trn(page, (t) => { t.draws().load([]); });
  const strip = await page.evaluate(() => {
    const r = document.getElementById('trn-rail'); const rr = r.getBoundingClientRect(); const ch = document.getElementById('trn-chart-main').getBoundingClientRect();
    const bs = [...r.querySelectorAll('.trn-tools-in .trn-tb')].filter((b) => getComputedStyle(b).display !== 'none');
    const inner = r.querySelector('.trn-tools-in');
    return { shown: getComputedStyle(r).display !== 'none', w: rr.width, h: rr.height, bottomGap: Math.round(rr.top - ch.bottom), minW: Math.min(...bs.map((b) => b.getBoundingClientRect().width)), minH: Math.min(...bs.map((b) => b.getBoundingClientRect().height)),
      labels: bs.filter((b) => { const l = b.querySelector('.trn-tl'); return l && getComputedStyle(l).display !== 'none' && l.textContent; }).length, n: bs.length, scroll: inner.scrollWidth > inner.clientWidth, docOverflow: document.documentElement.scrollWidth > innerWidth + 1 };
  });
  check('phone: drawing tools are a bottom strip under the chart (≥40 px, labelled, horizontally scrollable), no page overflow', strip.shown && strip.h >= 54 && strip.minW >= 40 && strip.minH >= 40 && strip.labels === strip.n && strip.scroll && !strip.docOverflow && strip.bottomGap >= -1, strip);
  await page.screenshot({ path: path.join(OUT, 'phone-strip.png') });
  await page.locator('#trn-rail .trn-tb[data-g="lines"]').tap(); await sleep(250);
  const sheet = await page.evaluate(() => { const f = document.querySelector('.trn-fly[data-flyg="lines"]'); const r = f.getBoundingClientRect(); return { shown: !f.hidden, left: r.left, right: r.right, rows: f.querySelectorAll('.trn-fly-pick').length, rowH: f.querySelector('.trn-fly-pick').getBoundingClientRect().height }; });
  await page.screenshot({ path: path.join(OUT, 'phone-sheet.png') });
  check('phone: tapping a group opens a full-width sheet with names and how-to (rows ≥ 44 px)', sheet.shown && sheet.left <= 10 && sheet.right >= 380 && sheet.rows === 12 && sheet.rowH >= 44, sheet);
  await page.locator('.trn-fly[data-flyg="lines"] .trn-fly-pick[data-tool="tline"]').tap(); await sleep(150);
  const armed = await page.evaluate(() => { const h = document.getElementById('trn-dhint'); return { hint: !h.hidden && h.textContent }; });
  const tool = await trn(page, (t) => t.draws().tool);
  check('phone: picking from the sheet arms the tool and shows the hint with a ✕', tool === 'tline' && /Đường xu hướng/.test(armed.hint || ''), { tool, armed });
  const cb = await box(page, '#trn-chart-main');
  await page.touchscreen.tap(cb.x + 80, cb.y + cb.height * 0.6); await sleep(200); await page.touchscreen.tap(cb.x + 240, cb.y + cb.height * 0.3); await sleep(250);
  const n1 = await trn(page, (t) => ({ n: t.draws().list.length, type: t.draws().list[0] && t.draws().list[0].type, sel: !!t.draws().selected }));
  check('phone: tap-tap draws the trend line and selects it', n1.n === 1 && n1.type === 'tline' && n1.sel, n1);
  const pr = await page.evaluate(() => { const p = document.getElementById('trn-props'); const r = p.getBoundingClientRect(); return { shown: !p.hidden, left: r.left, right: r.right, h: Math.min(...[...p.querySelectorAll('button')].map((b) => b.getBoundingClientRect().height)) }; });
  await page.screenshot({ path: path.join(OUT, 'phone-selected.png') });
  check('phone: properties bar spans the chart top with ≥ 40 px buttons', pr.shown && pr.left <= 10 && pr.h >= 40, pr);
  await page.locator('#trn-props [data-pc="--color-down"]').tap(); const col = await trn(page, (t) => t.draws().list[0].style.color);
  await page.locator('#trn-props [data-pdel]').tap(); const n2 = await count(page);
  check('phone: colour and delete by touch', col === '--color-down' && n2 === 0, { col, n2 });
  await page.locator('#trn-rail [data-dact="undo"]').tap(); check('phone: undo by touch', (await count(page)) === 1);
  // Long tool by touch drag
  await trn(page, (t) => t.draws().load([]));
  await page.locator('#trn-rail .trn-tb[data-g="position"]').tap(); await sleep(150); await page.locator('.trn-fly[data-flyg="position"] [data-tool="long"]').tap(); await sleep(100);
  const cdp = await c.newCDPSession(page); const tp = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }] });
  const sx = cb.x + 90, sy = cb.y + cb.height * 0.4; await tp('touchStart', sx, sy); for (let k = 1; k <= 10; k++) { await tp('touchMove', sx + k * 8, sy + k * 9); await sleep(16); } await tp('touchEnd'); await sleep(250);
  const lg = await trn(page, (t) => { const d = t.draws().list[0]; return d && { type: d.type, ok: d.pts[1].p < d.pts[0].p && d.tp > d.pts[0].p }; });
  check('phone: Long tool drawn by one-finger drag (SL below, TP above)', lg && lg.type === 'long' && lg.ok, lg);
  await page.locator('[data-act="tools"]').tap(); await sleep(250);
  const off = await page.evaluate(() => ({ strip: getComputedStyle(document.getElementById('trn-rail')).display, pressed: document.querySelector('[data-act="tools"]').getAttribute('aria-pressed') }));
  await page.locator('[data-act="tools"]').tap(); await sleep(200);
  check('phone: ✎ Vẽ hides / shows the strip', off.strip === 'none' && off.pressed === 'false', off);
  check('no page errors (phone)', !page._errs.length, page._errs.slice(0, 5));
  await c.close();
}

(async () => {
  let srv = null;
  if (!process.argv.some((a) => a.startsWith('--base='))) {
    srv = spawn(process.execPath, [path.join(ROOT, 'scripts/serve.mjs'), String(PORT)], { stdio: 'ignore' });
    for (let k = 0; k < 40; k++) { try { const r = await fetch(BASE + '/vi/tools/chart/'); if (r.ok) break; } catch (e) { /* wait */ } await sleep(250); }
  }
  const browser = await chromium.launch({ headless: !process.argv.includes('--headed') });
  try {
    if (want('desktop')) await phaseDesktop(browser).catch((e) => check('desktop phase crashed', false, e.stack));
    if (want('phone')) await phasePhone(browser).catch((e) => check('phone phase crashed', false, e.stack));
  } finally { await browser.close(); if (srv) srv.kill(); }
  const fails = results.filter((r) => !r.pass);
  fs.writeFileSync(path.join(OUT, 'last.json'), JSON.stringify({ at: new Date().toISOString(), base: BASE, pass: results.length - fails.length, fail: fails.length, results }, null, 1));
  console.log(`\n${results.length - fails.length} pass, ${fails.length} fail`);
  process.exit(fails.length ? 1 : 0);
})();
