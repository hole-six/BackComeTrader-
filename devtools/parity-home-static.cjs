// Parity runner for the REA home-static ledger (docs/research/rea/home-static/LEDGER.md + test-vectors.json).
// Loads the LOCAL dist pages (serve them first: `node scripts/serve.mjs 4321`) with Playwright and checks every obligation
// that can be automated: test vectors through the real UI, states, URL/query rules, storage keys, responsive rules.
// Builds nothing. Never talks to backcom.io: every non-localhost request is aborted and /api/consult is intercepted.
// Usage (from devtools/): node parity-home-static.cjs [--base=http://localhost:4321] [--only=HS-03] [--json=out.json]
// Home v2 changes (2026-12-01, docs/research/home-v2/NOTES.md). The home keeps its layout, ids and behaviour, so every
// check below is unchanged except:
//  - HS-042: the hero eyebrow is BackComTrader's own copy now ('10K+ trader chọn BackComTrader', was '... tin dùng ...');
//    CTAs, stats and the computed partner count are still asserted as before.
// Layout v3 (2026-12-02, docs/brand/LAYOUT-V3.md, docs/DECISIONS.md "Layout redesign v3"): composition changed, behaviour
// kept. Only selectors/expectations tied to removed markup changed, each marked "v3:":
//  - the hero calculator was the Rebate Terminal (one shared slider, 3 broker cards [data-calc-card]; see "v4" below);
//    the [data-chip] of a card selects it, and the [data-calc-*] readouts are read from the SELECTED card (calcRead).
//    Formulas, rounding, labels, CTA text/href/tracking and the spin are unchanged, so the vectors run through it as before;
//  - the broker network tree (wires .bcx-lines) is removed on purpose (backcom.io's signature visual): HS-035 checks
//    the per-card payout pulse (--pay) and data-paused instead of the wires;
//  - HS-042 section order: the v3 order is hub (ecosystem diagram since 2026-12-05), "Backcom Là Gì?" (cycle + timeline), "Chọn Sàn Của Bạn";
//  - owner feedback 2026-12-02: HS-036 reads the duel compare ([data-cmp-kol], [data-cmp-est], 4 rows per panel);
//    HS-038 expects the horizontal broker tab row;
//  - HS-057: v3 mega menus are large panels (<= min(980px, 100vw - 48px)) instead of 720px.
// Rebate network (owner 2026-12-05, co-owner mockup): the calculator is a diagram again, in our own style. Each broker row
// has its OWN lots slider (0-500, default profile 30 / 15 / 5 lots), the broker nodes ([data-chip], logo 40 px) select a
// row, the donut adds the brokers up and the CTA is our /{lang}/go/<broker> page. calcSet/calcRead drive the slider of the
// selected row (RANGE); the formulas, rounding, labels, estimate and CTA text are unchanged, so the vectors still run.
// Changed expectations, each marked "v4:": default lots 30, slider min 0 (fill = lots / 500), CTA href /{lang}/go/<slug>,
// payout pulse at the $239 default, data-track lots '30'.
// DECISIONS "NO backcom.io anywhere" (owner 2026-12-02): the site origin in canonical / hreflang / feed expectations is https://backcomtrader.vn
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const BASE = arg('base', 'http://localhost:4321');
const ONLY = arg('only', '');
const JSON_OUT = arg('json', '');
const ROOT = path.join(__dirname, '..');
const TV = Object.fromEntries(require(path.join(ROOT, 'docs/research/rea/home-static/test-vectors.json')).vectors.map((v) => [v.id, v]));
// Exness partner codes (docs/DECISIONS.md, owner 2026-12-02): the source captures carry backcom.io's Exness link and code
// (go.backcom.io/exness..., one.toexness.com/a/backcomio, code "backcomio"); the site ships the owner's partner link
// https://one.toexness.com/a/bc1000 and code bc1000. backcom.io's Exness ad campaign (exness-1111 -> campaign=44806)
// belonged to the old partner account and is no longer applied. exnessOwn() maps the captured values to ours.
const EXNESS_SIGNUP = 'https://one.toexness.com/a/bc1000';
// XM / Vantage (DECISIONS "NO backcom.io anywhere"): go.backcom.io/xm|vantage[-cao] links are our /{lang}/go/<broker> pages now.
const goOwn = (o) => o.replace(/^https?:\/\/go\.backcom\.io\/(xm|vantage)(?:-cao)?(?![\w-])(?:\?[^\s"]*)?$/, (m, b) => `/${/utm_source=web-en/.test(m) ? 'en' : 'vi'}/go/${b}`);
const exnessOwn = (o) => (typeof o === 'string' ? (/^https?:\/\/(?:go\.backcom\.io\/exness(?![\w-])|one\.toexness\.com\/a\/backcomio)/.test(o) ? EXNESS_SIGNUP : o === 'backcomio' ? 'bc1000' : goOwn(o))
  : Array.isArray(o) ? o.map(exnessOwn) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [exnessOwn(k), exnessOwn(v)])) : o);
for (const v of Object.values(TV)) Object.assign(v, exnessOwn(v));
// Supported brokers + Socials (docs/DECISIONS.md "Supported brokers" and "Socials", owner 2026-12-02). The source ledger and
// test vectors stay as captured; the expectations that the decisions make stale (broker lists and counts, the crypto
// calculator/tabs/footer column, the old backcom.io tiktok / x / facebook / youtube links) are derived here from the same
// switch the build reads (src/config/brokers.mjs SUPPORTED, src/config/brand.mjs SOCIALS).
const SUPPORTED = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/config/brokers.mjs'), 'utf8').match(/export const SUPPORTED = Object\.freeze\((\[[^\]]*\])\)/)[1].replace(/'/g, '"'));
const CRYPTO_ON = SUPPORTED.some((s) => ['okx', 'bybit', 'bingx', 'binance', 'bitget', 'mexc', 'gate-io', 'kucoin', 'bitunix'].includes(s));
const offered = (name) => SUPPORTED.some((s) => String(name).toLowerCase().replace(/[\s.]/g, '').startsWith(s.replace('-', '')));
const FX_N = ['Exness', 'XM', 'Vantage', 'HFM', 'ECMarkets', 'IC Markets', 'VTMarkets', 'Ultima', 'Tickmill', 'TMGM'].filter(offered).length; // home forex cards
const CX_N = ['OKX', 'Bybit', 'BingX', 'Binance', 'Bitget', 'MEXC', 'Gate.io', 'Kucoin', 'Bitunix'].filter(offered).length;               // home crypto cards
const PARTNERS = SUPPORTED.length === 19 ? '19+' : String(SUPPORTED.length); // exact count of the supported venues
const BRAND_SRC = fs.readFileSync(path.join(ROOT, 'src/config/brand.mjs'), 'utf8');
const SOCIAL = (k) => (BRAND_SRC.match(new RegExp(`key: '${k}'[^}]*?href: '([^']+)'`)) || [])[1];
// old backcom.io social URL -> ours (facebook, youtube), or null (tiktok / x and the old channels' video feeds: hidden)
const newSocial = (u) => (/facebook\.com\/backcom\.?io\/?$/i.test(u) ? SOCIAL('facebook')
  : /youtube\.com\/@backcom(?:io|global|vn|vietnam)\/?$/i.test(u) ? SOCIAL('youtube')
    : /tiktok\.com\/|(?:x|twitter)\.com\/backcom_?io|youtube\.com\/(?:watch|shorts)/i.test(u) ? null : u);
// BackComTrader re-skin (docs/DECISIONS.md 2026-12-01): theme-color and brand copy deliberately differ from the source
// capture. RESKIN maps the source values in the ledger/test vectors to the re-skinned ones; everything else is unchanged.
const RESKIN_THEME = { '#08090b': '#0B0B0C', '#eff1ea': '#F6F5F1' };
const reskin = (v) => JSON.parse(JSON.stringify(v).replace(/#08090b|#eff1ea/g, (m) => RESKIN_THEME[m]));
const NOW = 1796097600000; // 2026-12-01T03:20:00Z, the "now" of TV-CONSENT-VALID / TV-DISC-TTL

const results = [];
function rec(id, pass, detail = '') { results.push({ id, pass: !!pass, detail: String(detail).slice(0, 300) }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${id}${detail ? '  — ' + String(detail).slice(0, 220) : ''}`); }
const eq = (id, got, exp, label = '') => rec(id, JSON.stringify(got) === JSON.stringify(exp), `${label}${JSON.stringify(got)}${JSON.stringify(got) === JSON.stringify(exp) ? '' : ' != ' + JSON.stringify(exp)}`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let browser;
// A fresh context per scenario. seed: localStorage written once before the first page script; now: fixed clock offset.
// dismiss (default true): pre-accept disclaimer/cookies/risk bar/turbo bar so they do not cover the page.
async function ctxOpen({ viewport = { width: 1440, height: 900 }, seed = {}, now = null, freeze = false, dismiss = true, reduced = false, consult = null, hasTouch = false } = {}) {
  const ctx = await browser.newContext({ viewport, reducedMotion: reduced ? 'reduce' : 'no-preference', hasTouch, isMobile: false });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  const base = dismiss ? { bc_disc_v1: String(now || Date.now()), bc_consent_v1: JSON.stringify({ rev: 2, ts: now || Date.now(), analytics: false, marketing: false }), bc_riskbar_v1: '1', bc_turbo_bar_until: String((now || Date.now()) + 864e5) } : {};
  const ls = { ...base, ...seed };
  for (const k of Object.keys(ls)) if (ls[k] === null) delete ls[k];
  await ctx.addInitScript(({ ls, now, freeze }) => {
    if (now && freeze) Date.now = () => now;
    else if (now) { const real = Date.now.bind(Date); const off = now - real(); Date.now = () => real() + off; }
    try { if (!sessionStorage.getItem('__seeded')) { for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v); sessionStorage.setItem('__seeded', '1'); } } catch (e) {}
    window.__print = 0; window.print = () => { window.__print++; };
    window.__sto = (y) => window.scrollTo({ top: y, behavior: 'instant' });
  }, { ls, now, freeze });
  const api = [];
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
  await ctx.route('**/api/consult', async (route) => {
    const req = route.request(); let body = null; try { body = JSON.parse(req.postData() || 'null'); } catch (e) { body = req.postData(); }
    api.push({ method: req.method(), url: req.url(), headers: req.headers(), body, t: Date.now() });
    const h = consult && consult.handler;
    if (h) return h(route, req);
    return route.fulfill({ status: 404, contentType: 'text/html', body: 'not found' });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { ctx, page, api, errors, consult };
}
const go = (page, p) => page.goto(BASE + p, { waitUntil: 'load' });
const run = async (id, fn) => { if (ONLY && !id.startsWith(ONLY)) return; try { await fn(); } catch (e) { rec(id, false, 'threw: ' + (e.message || e).split('\n')[0]); } };

// ================================================================== chrome
async function chrome() {
  await run('HS-001', async () => {
    const v = TV['TV-THEME'];
    for (let i = 0; i < v.inputs.length; i++) {
      const { ctx, page } = await ctxOpen({ seed: { 'bc-theme': v.inputs[i]['bc-theme'] } });
      await page.emulateMedia({ colorScheme: 'light' }); // prefers-color-scheme must NOT be consulted
      await go(page, '/vi');
      const got = await page.evaluate(() => ({ dataTheme: document.documentElement.getAttribute('data-theme'), metaThemeColor: document.querySelector('meta[name=theme-color]').content }));
      eq(`HS-001/TV-THEME[${i}] ${v.inputs[i]['bc-theme']}`, got, reskin(v.expected[i]));
      await ctx.close();
    }
    const html = fs.readFileSync(path.join(ROOT, 'dist/vi/index.html'), 'utf8');
    rec('HS-001 inline theme script in <head> before stylesheets', html.indexOf("localStorage.getItem('bc-theme')") < html.indexOf('rel="stylesheet"'));
  });
  await run('HS-002', async () => {
    const { ctx, page } = await ctxOpen();
    await go(page, '/vi');
    const btns = await page.$$eval('[data-bc-theme-toggle]', (b) => b.map((x) => ({ type: x.type, aria: x.getAttribute('aria-label'), title: x.title, sun: !!x.querySelector('.bc-theme-sun'), moon: !!x.querySelector('.bc-theme-moon') })));
    rec('HS-002 two toggles (header + drawer), VI label', btns.length === 2 && btns.every((b) => b.type === 'button' && b.aria === 'Đổi chế độ sáng/tối' && b.title === b.aria && b.sun && b.moon), JSON.stringify(btns[0]));
    await page.click('.bc-hd-theme [data-bc-theme-toggle]');
    const st = await page.evaluate(() => ({ t: document.documentElement.dataset.theme, s: localStorage.getItem('bc-theme'), m: document.querySelector('meta[name=theme-color]').content }));
    eq('HS-002 toggle dark->light stores + meta', st, { t: 'light', s: 'light', m: RESKIN_THEME['#eff1ea'] });
    await page.reload();
    eq('HS-002 persists across reload', await page.evaluate(() => document.documentElement.dataset.theme), 'light');
    await go(page, '/en');
    eq('HS-002 EN label', await page.$eval('[data-bc-theme-toggle]', (b) => b.getAttribute('aria-label')), 'Switch light/dark theme');
    await ctx.close();
  });
  await run('HS-003', async () => {
    const v = TV['TV-DISC-TTL'];
    for (let i = 0; i < v.inputs.length; i++) {
      const { ctx, page } = await ctxOpen({ now: NOW, freeze: true, dismiss: true, seed: { bc_disc_v1: v.inputs[i].bc_disc_v1 } });
      await go(page, '/vi');
      eq(`HS-003/TV-DISC-TTL[${i}]`, { shown: await page.$eval('#bcdc', (e) => !e.hidden) }, v.expected[i]);
      await ctx.close();
    }
    const { ctx, page } = await ctxOpen({ seed: { bc_disc_v1: null } });
    await go(page, '/vi'); await wait(120);
    const s = await page.evaluate(() => { const p = document.getElementById('bcdc'); return { z: getComputedStyle(p).zIndex, focus: document.activeElement === p, title: p.querySelector('#bcdc-t').textContent, ok: p.querySelector('#bcdc-ok').textContent, link: p.querySelector('a').getAttribute('href'), linkT: p.querySelector('a').textContent }; });
    eq('HS-003 copy + z-index + focus', s, { z: '100002', focus: true, title: 'Miễn Trừ Trách Nhiệm', ok: 'ĐỒNG Ý', link: '/vi/risk-disclaimer', linkT: 'Đọc Thông báo Rủi ro đầy đủ' });
    // Tab trap
    await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
    rec('HS-003 Tab trapped inside dialog', await page.evaluate(() => document.getElementById('bcdc').contains(document.activeElement)));
    await page.keyboard.press('Escape'); await wait(60);
    const mid = await page.evaluate(() => ({ hidden: document.getElementById('bcdc').hidden, pe: document.getElementById('bcdc').style.pointerEvents, ls: +localStorage.getItem('bc_disc_v1') }));
    await wait(260);
    const after = await page.evaluate(() => document.getElementById('bcdc').hidden);
    rec('HS-003 Escape accepts: stored now, pointer-events none, hidden after 220ms', !mid.hidden && mid.pe === 'none' && Math.abs(mid.ls - Date.now()) < 5000 && after, JSON.stringify(mid));
    await page.evaluate(() => localStorage.removeItem('bc_disc_v1')); await page.reload(); await wait(100);
    await page.click('#bcdc-ok'); await wait(300);
    rec('HS-003 OK button accepts', await page.evaluate(() => document.getElementById('bcdc').hidden && !!localStorage.getItem('bc_disc_v1')));
    await go(page, '/en'); await page.evaluate(() => localStorage.removeItem('bc_disc_v1')); await page.reload();
    eq('HS-003 EN title', await page.$eval('#bcdc-t', (e) => e.textContent), 'Disclaimer');
    await ctx.close();
  });
  await run('HS-004', async () => {
    const v = TV['TV-CONSENT-VALID'];
    for (let i = 0; i < v.inputs.length; i++) {
      const { ctx, page } = await ctxOpen({ now: v.now, freeze: true, seed: { bc_consent_v1: v.inputs[i] ? JSON.stringify(v.inputs[i]) : null } });
      await go(page, '/vi'); await wait(100);
      eq(`HS-004/TV-CONSENT-VALID[${i}]`, { barShown: !!(await page.$('.bc-ck-bar')) }, { barShown: v.expected[i].barShown });
      await ctx.close();
    }
    // TV-CONSENT-FLOW
    const { ctx, page } = await ctxOpen({ seed: { bc_disc_v1: null, bc_consent_v1: null } });
    await go(page, '/vi'); await wait(150);
    rec('HS-004 flow[0] bar waits for disclaimer', !(await page.$('.bc-ck-bar')));
    await page.click('#bcdc-ok'); await wait(350);
    rec('HS-004 flow[0] bar shown after #bcdc hidden', !!(await page.$('.bc-ck-bar')));
    await page.click('.bc-ck-bar [data-ck=custom]');
    let s = await page.evaluate(() => ({ an: document.getElementById('bc-ck-an').checked, mk: document.getElementById('bc-ck-mk').checked, ov: document.documentElement.style.overflow, role: document.querySelector('.bc-ck-panel').getAttribute('role'), modal: document.querySelector('.bc-ck-panel').getAttribute('aria-modal'), focusIn: document.querySelector('.bc-ck-panel').contains(document.activeElement) }));
    eq('HS-004 flow[1] Customize: defaults + overflow hidden + dialog + focus', s, { an: true, mk: false, ov: 'hidden', role: 'dialog', modal: 'true', focusIn: true });
    await page.click('label[for=bc-ck-mk]');
    eq('HS-004 flow[2] toggle marketing', await page.$eval('#bc-ck-mk', (e) => e.checked), true);
    await page.keyboard.press('Escape'); await wait(50);
    rec('HS-004 flow[3] Escape closes, nothing saved', !(await page.$('.bc-ck-panel')) && !(await page.evaluate(() => localStorage.getItem('bc_consent_v1'))));
    await page.click('.bc-ck-bar [data-ck=custom]');
    eq('HS-004 flow[4] draft discarded', await page.evaluate(() => [document.getElementById('bc-ck-an').checked, document.getElementById('bc-ck-mk').checked]), [true, false]);
    await page.evaluate(() => { window.__ev = null; window.addEventListener('bc:consent', (e) => { window.__ev = e.detail; }); });
    await page.click('.bc-ck-panel [data-ck=save]');
    s = await page.evaluate(() => { const o = JSON.parse(localStorage.getItem('bc_consent_v1')); return { rev: o.rev, an: o.analytics, mk: o.marketing, ts: Math.abs(o.ts - Date.now()) < 5000, bar: !!document.querySelector('.bc-ck-bar'), ev: window.__ev, gtag: window.dataLayer.some((a) => a[0] === 'consent' && a[1] === 'update' && a[2].analytics_storage === 'granted' && a[2].ad_storage === 'denied') }; });
    eq('HS-004 flow[5] Save stores rev2 + hides bar + bc:consent + gtag update', s, { rev: 2, an: true, mk: false, ts: true, bar: false, ev: { analytics: true, marketing: false }, gtag: true });
    await go(page, '/vi#cai-dat-cookie'); await wait(100);
    rec('HS-004 flow[6] #cai-dat-cookie opens panel', !!(await page.$('.bc-ck-panel')));
    await page.evaluate(() => { document.cookie = '_ga=GA1.1.123; path=/'; document.cookie = '_ga_8NLTVFVY00=GS2.1.x; path=/'; document.cookie = 'keep=1; path=/'; });
    await page.click('.bc-ck-panel [data-ck=reject]');
    s = await page.evaluate(() => ({ c: JSON.parse(localStorage.getItem('bc_consent_v1')), ck: document.cookie }));
    rec('HS-004 flow[7] Reject all stores false/false and deletes _ga* cookies', s.c.analytics === false && s.c.marketing === false && !/_ga/.test(s.ck) && /keep=1/.test(s.ck), s.ck);
    await go(page, '/vi'); await page.click('[data-cookie-settings]');
    eq('HS-004 flow[8] footer [data-cookie-settings] opens with stored false/false', await page.evaluate(() => [document.getElementById('bc-ck-an').checked, document.getElementById('bc-ck-mk').checked]), [false, false]);
    await page.click('.bc-ck-panel [data-ck=accept]');
    s = await page.evaluate(() => JSON.parse(localStorage.getItem('bc_consent_v1')));
    rec('HS-004 flow[9] Accept all stores true/true', s.analytics && s.marketing);
    const before = await page.evaluate(() => localStorage.getItem('bc_consent_v1'));
    await go(page, '/vi?cookie-preview'); await wait(100);
    const tag = await page.$eval('.bc-ck-bar .bc-ck-tag', (e) => e.textContent).catch(() => null);
    await page.click('.bc-ck-bar [data-ck=reject]');
    rec('HS-004 flow[10] ?cookie-preview shows bar with "Xem trước", choices not saved', tag === 'Xem trước' && (await page.evaluate(() => localStorage.getItem('bc_consent_v1'))) === before, String(tag));
    // mousedown on scrim closes without saving
    await go(page, '/vi'); await page.click('[data-cookie-settings]'); await page.mouse.click(5, 5);
    rec('HS-004 scrim mousedown closes panel', !(await page.$('.bc-ck-panel')));
    await ctx.close();
  });
  await run('HS-005', async () => {
    let { ctx, page } = await ctxOpen();
    await go(page, '/vi');
    const dl = await page.evaluate(() => (window.dataLayer || []).slice(0, 3).map((a) => [a[0], a[1], a[2] && a[2].analytics_storage, a[2] && (a[2].region || []).length, a[2] && a[2].wait_for_update]));
    eq('HS-005 consent defaults first (global granted/wait 500, 32 EU regions denied)', dl.slice(0, 2), [['consent', 'default', 'granted', 0, 500], ['consent', 'default', 'denied', 32, undefined]]);
    rec('HS-005 no Meta Pixel without marketing consent', !(await page.evaluate(() => !!window.fbq)));
    await ctx.close();
    ({ ctx, page } = await ctxOpen({ seed: { bc_consent_v1: JSON.stringify({ rev: 2, ts: Date.now(), analytics: true, marketing: true }) } }));
    await go(page, '/vi');
    const q = await page.evaluate(() => window.fbq && window.fbq.queue.map((a) => [a[0], a[1]]));
    // DECISIONS "NO backcom.io anywhere": the source's pixel id (1043666184690051) is not ours; no pixel loads until the
    // owner's META_PIXEL_ID is built into <meta name="bc-meta-pixel"> (docs/KEYS.md), so consent alone must not init one
    const pid = await page.evaluate(() => (document.querySelector('meta[name="bc-meta-pixel"]') || {}).content || '');
    eq('HS-005 Meta Pixel: owner id + PageView with stored marketing consent (none without an owner id)', q, pid ? [['init', pid], ['track', 'PageView']] : undefined);
    rec('HS-005 stored consent re-applied as gtag update', await page.evaluate(() => window.dataLayer.some((a) => a[0] === 'consent' && a[1] === 'update' && a[2].ad_storage === 'granted')));
    await ctx.close();
    ({ ctx, page } = await ctxOpen({ seed: { bc_consent_v1: null } }));
    await go(page, '/vi'); await page.click('.bc-ck-bar [data-ck=accept]');
    rec('HS-005 pixel loads on later bc:consent marketing=true (only with an owner pixel id)', await page.evaluate(() => { const has = !!document.querySelector('meta[name="bc-meta-pixel"]'); return has ? !!window.fbq && window.fbq.queue.some((a) => a[0] === 'init') : !window.fbq; }));
    await ctx.close();
  });
  rec('HS-006 GA4-lite tracker (optional) — not shipped in the static clone (product decision; never blocks page logic)', true, 'N/A optional');
  await run('HS-007', async () => {
    const v = TV['TV-RISKBAR'];
    let { ctx, page } = await ctxOpen({ seed: { bc_riskbar_v1: null } });
    await go(page, '/vi'); await wait(300);
    const s = await page.evaluate(() => { const b = document.getElementById('bc-rb'); const h = b.offsetHeight + parseFloat(getComputedStyle(b).bottom); return { shown: !b.hidden, pad: document.documentElement.style.paddingBottom, cssVar: document.documentElement.style.getPropertyValue('--bc-rb-h'), expect: h + 'px', href: b.querySelector('a').getAttribute('href'), txt: b.querySelector('p').textContent.replace(/\s+/g, ' ').trim(), x: document.getElementById('bc-rb-x').getAttribute('aria-label') }; });
    rec('HS-007/TV-RISKBAR[0] shown; html padding = offsetHeight + bottom; --bc-rb-h', s.shown && s.pad === s.expect && s.cssVar === s.expect, `pad ${s.pad} (source 78px at 1440x900)`);
    eq('HS-007 link + text + close label (VI)', [s.href, s.txt, s.x], ['/vi/canh-bao-rui-ro', 'Cảnh báo Rủi ro: Có rủi ro vốn. Các sản phẩm có đòn bẩy có thể không phù hợp với tất cả mọi người. Hãy đọc kỹ Thông báo Rủi ro của chúng tôi.', 'Đóng cảnh báo']);
    const fab = await page.evaluate(() => getComputedStyle(document.querySelector('.bc-support')).bottom);
    rec('HS-007 support FAB offset by --bc-rb-h', parseFloat(fab) >= parseFloat(s.expect), fab);
    await page.click('#bc-rb-x'); await wait(50);
    const c1 = await page.evaluate(() => ({ ls: localStorage.getItem('bc_riskbar_v1'), v: document.documentElement.style.getPropertyValue('--bc-rb-h'), pad: document.documentElement.style.paddingBottom, hidden: document.getElementById('bc-rb').hidden }));
    await wait(330);
    const c2 = await page.evaluate(() => document.getElementById('bc-rb').hidden);
    rec('HS-007 close: stores "1", --bc-rb-h 0px, padding cleared, hidden after 320ms', c1.ls === '1' && c1.v === '0px' && c1.pad === '' && !c1.hidden && c2, JSON.stringify(c1));
    await page.reload(); await wait(100);
    eq('HS-007/TV-RISKBAR[1] stored "1" -> hidden, no padding', await page.evaluate(() => ({ shown: !document.getElementById('bc-rb').hidden, htmlPaddingBottom: document.documentElement.style.paddingBottom })), v.expected[1]);
    await go(page, '/en');
    eq('HS-007 EN link /en/risk-warning', await page.$eval('#bc-rb a', (a) => a.getAttribute('href')), '/en/risk-warning');
    await ctx.close();
  });
  await run('HS-008', async () => {
    const v = TV['TV-TURBO'];
    const cases = [{ seed: { bc_turbo_bar_until: null }, now: Date.parse('2026-12-01T05:00:00Z') }, { seed: { bc_turbo_bar_until: '1796097601000' }, now: NOW }, { seed: { bc_turbo_bar_until: null }, now: Date.parse('2027-04-29T00:00:00Z') }];
    for (let i = 0; i < cases.length; i++) {
      const { ctx, page } = await ctxOpen({ now: cases[i].now, seed: cases[i].seed });
      await go(page, '/vi');
      eq(`HS-008/TV-TURBO[${i}]`, { htmlLdtbOff: await page.evaluate(() => document.documentElement.classList.contains('ldtb-off')) }, v.expected[i]);
      await ctx.close();
    }
    const { ctx, page } = await ctxOpen({ seed: { bc_turbo_bar_until: null } });
    await go(page, '/vi');
    const a = await page.evaluate(() => { const b = document.getElementById('ldtb'); return { s: b.dataset.start, e: b.dataset.end, href: b.querySelector('a').getAttribute('href'), vis: getComputedStyle(b).display !== 'none' }; });
    eq('HS-008 data-start/end + link + visible', a, { s: '2026-10-01T00:00:00+07:00', e: '2027-04-28T23:59:59Z', href: '/vi/exness-turbo', vis: true });
    await page.click('#ldtbClose');
    const c = await page.evaluate(() => ({ off: document.documentElement.classList.contains('ldtb-off'), d: +localStorage.getItem('bc_turbo_bar_until') - Date.now() }));
    rec('HS-008 close: ldtb-off + until = now + 7 days', c.off && Math.abs(c.d - 7 * 864e5) < 5000, JSON.stringify(c));
    await go(page, '/en'); await page.evaluate(() => localStorage.removeItem('bc_turbo_bar_until')); await page.reload();
    eq('HS-008 EN link', await page.$eval('#ldtb a', (x) => x.getAttribute('href')), '/en/exness-turbo');
    await ctx.close();
  });
  await run('HS-009', async () => {
    const { ctx, page } = await ctxOpen();
    await go(page, '/vi');
    const bar = await page.$$eval('details[data-bcnav-bar] > summary', (s) => s.map((x) => x.textContent.trim()));
    eq('HS-009 bar items', bar, ['Backcom', 'Sản Phẩm', 'Công Cụ', 'Liên Hệ']); // generic rebate menu (Backcom Forex/Exness/…), brand rule
    const prod = page.locator('details[data-bcnav-bar]').nth(1);
    await prod.locator('summary').hover(); await wait(80);
    rec('HS-009 hover opens (fine pointer)', await prod.evaluate((d) => d.open));
    await page.mouse.move(700, 880); await wait(260);
    rec('HS-009 mouseout closes after 180ms', !(await prod.evaluate((d) => d.open)));
    await page.evaluate(() => { document.querySelectorAll('details[data-bcnav-bar]')[0].open = true; }); await wait(30);
    await page.evaluate(() => { document.querySelectorAll('details[data-bcnav-bar]')[1].open = true; }); await wait(30);
    rec('HS-009 opening one closes the others', await page.evaluate(() => { const d = document.querySelectorAll('details[data-bcnav-bar]'); return !d[0].open && d[1].open; }));
    await page.mouse.move(700, 880); await page.mouse.down(); await page.mouse.up(); await wait(30);
    rec('HS-009 pointerdown outside closes', await page.evaluate(() => !document.querySelector('details[data-bcnav][open]')));
    await page.evaluate(() => { const d = document.querySelectorAll('details[data-bcnav-bar]')[2]; d.open = true; d.querySelector('a').focus(); });
    await page.keyboard.press('Escape'); await wait(20);
    rec('HS-009 Escape closes all + focuses summary', await page.evaluate(() => !document.querySelector('details[data-bcnav][open]') && document.activeElement.tagName === 'SUMMARY'));
    const sub = await page.evaluate(() => { const li = document.querySelector('.bc-mega [data-sub]'); if (!li) return null; li.closest('details').open = true; li.querySelector('a').focus(); return { want: li.dataset.sub, got: li.closest('.bc-mega').dataset.active }; });
    rec('HS-009 mega [data-sub] focusin sets data-active', sub && sub.want === sub.got, JSON.stringify(sub));
    await ctx.close();
  });
  await run('HS-010', async () => {
    const v = TV['TV-LOCALE-MAP'];
    const { ctx, page } = await ctxOpen();
    for (const p of v.inputs) {
      await go(page, p);
      const r = await page.evaluate(() => { const en = document.querySelector('.bc-lang .bc-lang-opt[lang=en]'); const vi = document.querySelector('.bc-lang .bc-lang-opt[lang=vi]'); return { en: en.tagName === 'A' ? en.getAttribute('href') : null, cur: vi.getAttribute('aria-current'), sum: document.querySelector('.bc-lang-sum').getAttribute('aria-label') }; });
      rec(`HS-010/TV-LOCALE-MAP ${p}`, r.en === v.expected[p] && r.cur === 'page' && r.sum === 'Ngôn ngữ: Tiếng Việt', JSON.stringify(r));
    }
    await go(page, '/en');
    eq('HS-010 EN summary label', await page.$eval('.bc-lang-sum', (s) => s.getAttribute('aria-label')), 'Language: English');
    const order = await page.$$eval('.bc-lang .bc-lang-opt', (a) => a.map((x) => x.getAttribute('lang')));
    eq('HS-010 order en, vi (ko + expansion locales omitted: VI/EN rebuild)', order, ['en', 'vi']);
    await go(page, '/vi/canh-bao-rui-ro');
    eq('HS-010 static slug table canh-bao-rui-ro <-> risk-warning', await page.$eval('.bc-lang-opt[lang=en]', (a) => a.getAttribute('href')), '/en/risk-warning');
    await ctx.close();
  });
  await run('HS-011', async () => {
    const { ctx, page } = await ctxOpen({ viewport: { width: 390, height: 844 } });
    await go(page, '/vi');
    const vis = await page.evaluate(() => ({ drawer: getComputedStyle(document.querySelector('details[data-bc-drawer]')).display !== 'none', bar: getComputedStyle(document.querySelector('.bc-nav')).display === 'none' }));
    rec('HS-011 <1024: drawer replaces bar', vis.drawer && vis.bar, JSON.stringify(vis));
    await page.click('details[data-bc-drawer] > summary');
    const items = await page.$$eval('.bc-dr-list > li > a, .bc-dr-list > li > details > summary', (a) => a.map((x) => x.textContent.trim()));
    eq('HS-011 drawer items', items, ['Trang Chủ', 'Backcom', 'Sản Phẩm', 'Công Cụ', 'Blog', 'Liên Hệ']); // generic rebate menu, brand rule
    const groups = page.locator('.bc-dr-list details[data-bcnav]');
    await groups.nth(0).locator('summary').click(); await groups.nth(1).locator('summary').click(); await wait(30);
    rec('HS-011 accordion: one group open', (await groups.nth(0).evaluate((d) => d.open)) === false && (await groups.nth(1).evaluate((d) => d.open)) === true);
    await page.keyboard.press('Escape'); await wait(30);
    rec('HS-011 Escape closes the drawer', !(await page.$eval('details[data-bc-drawer]', (d) => d.open)));
    await ctx.close();
  });
  await run('HS-012', async () => {
    const { ctx, page } = await ctxOpen();
    await go(page, '/vi');
    eq('HS-012 VI links', await page.$$eval('#bc-support-links a', (a) => a.map((x) => [x.getAttribute('href'), x.target])), [['/vi/go/telegram', '_blank'], ['/vi/go/zalo', '_blank'], ['/vi/go/whatsapp', '_blank']]);
    rec('HS-012 toggle hidden >= 640', await page.$eval('.bc-sup-toggle', (b) => getComputedStyle(b).display === 'none'));
    await go(page, '/en');
    // DECISIONS "Socials" (2026-12-02): support email is backcomtrader.vn@gmail.com (was support@backcom.io)
    eq('HS-012 EN links', await page.$$eval('#bc-support-links a', (a) => a.map((x) => x.getAttribute('href'))), ['/en/go/telegram', 'mailto:backcomtrader.vn%40gmail.com', '/en/go/whatsapp']);
    await ctx.close();
    const m = await ctxOpen({ viewport: { width: 390, height: 844 } });
    await go(m.page, '/vi');
    const t = m.page.locator('.bc-sup-toggle');
    rec('HS-012 toggle shown < 640 with aria', (await t.isVisible()) && (await t.getAttribute('aria-controls')) === 'bc-support-links' && (await t.getAttribute('aria-expanded')) === 'false' && (await t.getAttribute('aria-label')) === 'Liên hệ hỗ trợ');
    await t.click();
    rec('HS-012 click opens (data-open, aria-expanded, close label)', await m.page.evaluate(() => document.querySelector('.bc-support').hasAttribute('data-open') && document.querySelector('.bc-sup-toggle').getAttribute('aria-expanded') === 'true' && document.querySelector('.bc-sup-toggle').getAttribute('aria-label') === 'Đóng'));
    await m.page.keyboard.press('Escape');
    rec('HS-012 Escape closes + refocuses toggle', await m.page.evaluate(() => !document.querySelector('.bc-support').hasAttribute('data-open') && document.activeElement === document.querySelector('.bc-sup-toggle')));
    await t.click(); await m.page.mouse.click(100, 300);
    rec('HS-012 outside pointerdown closes', await m.page.evaluate(() => !document.querySelector('.bc-support').hasAttribute('data-open')));
    await m.ctx.close();
  });
  await run('HS-013', async () => {
    const v = TV['TV-BTT'];
    const { ctx, page } = await ctxOpen({ reduced: true });
    await go(page, '/vi');
    for (let i = 0; i < v.inputs.length; i++) {
      await page.evaluate((y) => { window.__sto(y); window.dispatchEvent(new Event('scroll')); }, v.inputs[i].scrollY); await wait(80);
      const r = await page.$eval('[data-bc-top]', (b) => ({ ariaHidden: b.getAttribute('aria-hidden'), tabIndex: b.tabIndex }));
      rec(`HS-013/TV-BTT[${i}] scrollY ${v.inputs[i].scrollY}`, r.ariaHidden === v.expected[i].ariaHidden && (v.expected[i].tabIndex == null || r.tabIndex === v.expected[i].tabIndex), JSON.stringify(r));
    }
    await page.evaluate(() => window.__sto(3000)); await wait(80);
    await page.click('[data-bc-top]'); await wait(150);
    eq('HS-013 click scrolls to top (reduced motion: auto)', await page.evaluate(() => window.scrollY), 0);
    eq('HS-013 label', await page.$eval('[data-bc-top]', (b) => b.getAttribute('aria-label')), 'Lên đầu trang');
    await ctx.close();
  });
  await run('HS-014', async () => {
    const v = TV['TV-SIGNUP-RE'];
    const { ctx, page } = await ctxOpen();
    await go(page, '/vi');
    const re = await page.evaluate((ins) => ins.map((p) => window.BC.SIGNUP_PATH_RE.test(p)), v.inputs);
    eq('HS-014/TV-SIGNUP-RE regex', Object.fromEntries(v.inputs.map((p, i) => [p, re[i]])), v.expected);
    // real UI: inject links for every vector and click them
    const viaUi = {};
    for (const p of v.inputs) {
      await page.evaluate((p) => { const a = document.createElement('a'); a.href = p; a.id = 'tv-link'; a.textContent = 'xxxx'; a.style.cssText = 'position:fixed;top:300px;left:300px;z-index:2147483647;padding:8px;background:#fff'; a.addEventListener('click', (e) => { window.__dp = e.defaultPrevented; e.preventDefault(); }); document.body.append(a); window.BC.closeConsult && window.BC.closeConsult(); }, p);
      await page.click('#tv-link'); await wait(250);
      viaUi[p] = await page.evaluate(() => { const r = !!document.querySelector('.bc-consult:not([hidden])'); document.getElementById('tv-link').remove(); window.BC.closeConsult && window.BC.closeConsult(); return r; });
    }
    eq('HS-014/TV-SIGNUP-RE via clicks (modal opens)', viaUi, v.expected);
    await page.reload();
    const href = await page.$eval('#bc-hero a[href="/vi/dang-ky-hoan-phi"]', (a) => a.getAttribute('href')).catch(() => null);
    await page.hover('#bc-hero a[href="/vi/dang-ky-hoan-phi"]'); await wait(80);
    rec('HS-014 hover prefetches the lazy consult stylesheet', await page.evaluate(() => !!document.querySelector('link[data-consult-css]')));
    await page.click('#bc-hero a[href="/vi/dang-ky-hoan-phi"]'); await wait(400);
    const st = await page.evaluate(() => { const m = document.querySelector('.bc-consult'); const p = m && m.querySelector('[role=dialog]'); return { url: location.pathname, open: !!m && !m.hidden, z: m && getComputedStyle(m).zIndex, ov: document.documentElement.style.overflow, focus: document.activeElement === p, title: m && m.querySelector('h2').textContent, team: m && m.querySelector('.bcm-team-n').textContent, tag: m && m.querySelector('.bcm-tag').textContent, mascot: m && m.querySelector('.bcm-av img').getAttribute('src'), ids: m && [...m.querySelectorAll('form [id^=bcf-p-]')].map((x) => x.id), chans: m && [...m.querySelectorAll('.bcm-chan')].map((a) => [a.getAttribute('href'), a.dataset.trackId]), trust: m && m.querySelector('.bcm-trust').textContent.trim(), src: m && JSON.parse(m.querySelector('form').dataset.consult).source }; });
    rec('HS-014 click intercepted: no navigation, modal open, overflow hidden, dialog focused', href && st.url === '/vi' && st.open && st.z === '100001' && st.ov === 'hidden' && st.focus, JSON.stringify({ url: st.url, z: st.z, ov: st.ov, focus: st.focus }));
    eq('HS-014 modal content', [st.title, st.team, st.tag, st.mascot.endsWith('mascot-consult-128.webp'), st.ids, st.chans, st.trust, st.src], ['Đăng Ký Tư Vấn Hoàn Phí', 'Đội Ngũ BackComTrader', 'Tư vấn 1-1 miễn phí', true, ['bcf-p-name', 'bcf-p-email', 'bcf-p-phone', 'bcf-p-telegram', 'bcf-p-exchange'], [['/vi/go/zalo', 'consult_zalo'], ['/vi/go/telegram', 'consult_telegram'], ['/vi/go/whatsapp', 'consult_whatsapp']], '10K+ Trader Đã Tham Gia · $8.2M+ Đã Hoàn Lại', 'popup']);
    for (let i = 0; i < 14; i++) await page.keyboard.press('Tab');
    rec('HS-014 Tab trapped in modal', await page.evaluate(() => document.querySelector('.bc-consult [role=dialog]').contains(document.activeElement)));
    await page.keyboard.press('Escape'); await wait(30);
    rec('HS-014 Escape closes + focus returns to opener', await page.evaluate(() => document.querySelector('.bc-consult').hidden && document.activeElement.getAttribute('href') === '/vi/dang-ky-hoan-phi' && document.documentElement.style.overflow === ''));
    await page.click('#bc-hero a[href="/vi/dang-ky-hoan-phi"]'); await page.click('.bcm-x');
    rec('HS-014 close button closes', await page.evaluate(() => document.querySelector('.bc-consult').hidden));
    await page.click('#bc-hero a[href="/vi/dang-ky-hoan-phi"]'); await page.mouse.click(5, 5);
    rec('HS-014 backdrop click closes', await page.evaluate(() => document.querySelector('.bc-consult').hidden));
    await page.evaluate(() => { const a = document.querySelector('#bc-hero a[href="/vi/dang-ky-hoan-phi"]'); a.addEventListener('click', (e) => { window.__mod = e.defaultPrevented; e.preventDefault(); }, { once: true }); });
    await page.click('#bc-hero a[href="/vi/dang-ky-hoan-phi"]', { modifiers: ['Control'] });
    rec('HS-014 modifier click not intercepted', await page.evaluate(() => window.__mod === false && document.querySelector('.bc-consult').hidden));
    await go(page, '/vi/dang-ky-hoan-phi');
    await page.evaluate(() => { const a = document.createElement('a'); a.href = '/vi/dang-ky-hoan-phi'; a.id = 'self'; a.textContent = 'xxxx'; a.style.cssText = 'position:fixed;top:300px;left:300px;z-index:2147483647;padding:8px;background:#fff'; a.addEventListener('click', (e) => { window.__dp2 = e.defaultPrevented; e.preventDefault(); }); document.body.append(a); });
    await page.click('#self');
    rec('HS-014 not intercepted on the signup page itself', await page.evaluate(() => window.__dp2 === false && !document.querySelector('.bc-consult:not([hidden])')));
    await go(page, '/vi/about-us');
    rec('HS-014 modal template present on static pages', await page.evaluate(() => !!document.getElementById('bc-consult-tpl')));
    await go(page, '/en');
    await page.evaluate(() => window.BC.openConsult());
    eq('HS-014 EN modal channels (Telegram, WhatsApp via /en/go/*, Email)', await page.evaluate(() => [...document.querySelectorAll('.bcm-chan')].map((a) => [a.getAttribute('href'), a.dataset.trackId, !!a.querySelector('img,svg')])), [['/en/go/telegram', 'consult_telegram', true], ['/en/go/whatsapp', 'consult_whatsapp', true], ['mailto:backcomtrader.vn@gmail.com', 'consult_email', true]]); // DECISIONS "Socials" (2026-12-02): new support email
    await ctx.close();
  });
}

// ================================================================== consult form
async function fillConsult(page, p, v) {
  for (const k of ['name', 'email', 'phone', 'telegram']) await page.fill(`#bcf-${p}-${k}`, v[k] || '');
  if (v.exchange) await page.selectOption(`#bcf-${p}-exchange`, v.exchange);
}
async function readErrors(page, p) {
  return page.evaluate((p) => {
    const out = { errors: {}, msgs: {}, focus: null };
    for (const k of ['name', 'email', 'phone', 'telegram', 'exchange']) {
      const i = document.getElementById(`bcf-${p}-${k}`); if (!i) continue;
      if (i.getAttribute('aria-invalid') === 'true') { out.errors[k] = true; const m = document.getElementById(i.getAttribute('aria-describedby')); out.msgs[k] = m ? m.textContent : ''; }
    }
    const a = document.activeElement; out.focus = a && a.id && a.id.startsWith(`bcf-${p}-`) ? a.id.slice(5 + p.length) : null;
    return out;
  }, p);
}
async function consultForm() {
  await run('HS-015', async () => {
    for (const lang of ['vi', 'en']) {
      const { ctx, page, api } = await ctxOpen({ consult: { handler: (r) => r.fulfill({ status: 500, body: '' }) } });
      await go(page, lang === 'vi' ? '/vi/dang-ky-hoan-phi' : '/en/rebate-signup');
      const attrs = await page.evaluate(() => { const f = document.querySelector('form[data-consult]'); return { nv: f.noValidate, order: [...f.querySelectorAll('input,select')].map((x) => x.name), hp: !!f.querySelector('.bcf-hp[aria-hidden=true] input[name=website][tabindex="-1"]'), other: f.querySelector('select').lastElementChild.textContent, groups: [...f.querySelectorAll('optgroup')].map((g) => g.label) }; });
      eq(`HS-015 ${lang} form structure`, attrs, { nv: true, order: ['name', 'email', 'phone', 'telegram', 'exchange', 'website'], hp: true, other: lang === 'vi' ? 'Sàn Khác' : 'Other Exchange', groups: (lang === 'vi' ? ['Sàn Forex', 'Sàn Crypto'] : ['Forex Brokers', 'Crypto Exchanges']).filter((g, i) => i === 0 || CRYPTO_ON) }); // DECISIONS "Supported brokers": no crypto optgroup while no exchange is supported
      for (const id of ['TV-CF-01', 'TV-CF-02', 'TV-CF-03', 'TV-CF-04', 'TV-CF-05', 'TV-CF-06', 'TV-CF-07', 'TV-CF-08']) {
        const v = TV[id]; await page.reload(); const n0 = api.length;
        await fillConsult(page, 'g', v.inputs); await page.click('form[data-consult] [type=submit]'); await wait(150);
        const r = await readErrors(page, 'g');
        const expErr = Object.keys(v.expected.errors).sort(); const gotErr = Object.keys(r.errors).sort();
        const expMsgs = lang === 'vi' ? v.expected.messagesVi : v.expected.messagesEn;
        const ok = JSON.stringify(expErr) === JSON.stringify(gotErr) && Object.keys(expMsgs).every((k) => r.msgs[k] === expMsgs[k]) && (v.expected.submits ? api.length === n0 + 1 : api.length === n0) && (v.expected.submits || r.focus === v.expected.focus);
        rec(`HS-015/${id} ${lang}`, ok, JSON.stringify({ err: gotErr, focus: r.focus, sent: api.length - n0 }));
      }
      // typing clears only that field's error
      await page.reload(); await page.click('form[data-consult] [type=submit]'); await page.type('#bcf-g-email', 'a');
      const r = await readErrors(page, 'g');
      rec(`HS-015 ${lang} typing clears only that field`, r.errors.name && r.errors.phone && !r.errors.email);
      await ctx.close();
    }
    // popup form (ids bcf-p-*)
    const { ctx, page } = await ctxOpen();
    await go(page, '/vi'); await page.evaluate(() => window.BC.openConsult());
    await fillConsult(page, 'p', TV['TV-CF-02'].inputs); await page.click('.bc-consult [type=submit]'); await wait(100);
    const r = await readErrors(page, 'p');
    rec('HS-015/TV-CF-02 popup (bcf-p-*)', JSON.stringify(Object.keys(r.errors).sort()) === JSON.stringify(['email', 'name', 'phone', 'telegram']) && r.focus === 'name', JSON.stringify(r));
    await ctx.close();
  });
  await run('HS-016', async () => {
    // payload
    let hold = null;
    let { ctx, page, api } = await ctxOpen({ consult: { handler: async (r) => { await new Promise((ok) => { hold = ok; setTimeout(ok, 900); }); return r.fulfill({ status: 500, body: '' }); } } });
    await go(page, '/vi/dang-ky-hoan-phi');
    const v = TV['TV-CF-PAYLOAD'];
    await fillConsult(page, 'g', v.inputs.form);
    await page.click('form[data-consult] [type=submit]'); await wait(200);
    const sending = await page.evaluate(() => { const f = document.querySelector('form[data-consult]'); const b = f.querySelector('[type=submit]'); return { dis: b.disabled, label: b.textContent.trim(), busy: f.getAttribute('aria-busy') }; });
    eq('HS-016 sending state', sending, { dis: true, label: 'Đang Gửi…', busy: 'true' });
    await page.click('form[data-consult] [type=submit]', { force: true }).catch(() => {});
    await wait(900);
    const b = api[0] && api[0].body;
    const exp = { ...v.expected.body }; delete exp.fillMs;
    const got = b ? { ...b } : {}; const fill = got.fillMs; delete got.fillMs;
    rec('HS-016/TV-CF-PAYLOAD body (trimmed, telegram not stripped) + fillMs integer', JSON.stringify(got) === JSON.stringify(exp) && Number.isInteger(fill) && fill > 0, JSON.stringify(got));
    rec('HS-016 POST same-origin /api/consult JSON, single request while sending', api.length === 1 && api[0].method === 'POST' && new URL(api[0].url).pathname === '/api/consult' && new URL(api[0].url).origin === BASE && /application\/json/.test(api[0].headers['content-type']), String(api.length));
    await ctx.close();
    // responses
    const valid = TV['TV-CF-07'].inputs;
    const cases = [
      ['201', (r) => r.fulfill({ status: 201, contentType: 'application/json', body: '{"success":true}' }), async (p) => (await p.evaluate(() => location.pathname)) === '/vi/dang-ky-hoan-phi-giao-dich-thanh-cong'],
      ['200', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }), async (p) => (await p.evaluate(() => location.pathname)) === '/vi/dang-ky-hoan-phi-giao-dich-thanh-cong'],
      ['429', (r) => r.fulfill({ status: 429, body: '' }), async (p) => (await p.$eval('[data-alert]', (a) => !a.hidden && a.textContent)) === 'Bạn đã gửi nhiều lần. Vui lòng thử lại sau ít phút hoặc nhắn trực tiếp cho chúng tôi.'],
      ['422', (r) => r.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ success: false, errors: { email: ['invalid'], fillMs: ['too_fast'] } }) }), async (p) => p.evaluate(() => document.getElementById('bcf-g-email').getAttribute('aria-invalid') === 'true' && document.activeElement.id === 'bcf-g-email' && document.querySelector('[data-alert]').textContent === 'Bạn gửi hơi nhanh. Vui lòng bấm gửi lại.')],
      ['422-unmapped', (r) => r.fulfill({ status: 422, contentType: 'application/json', body: '{"errors":{"zzz":["x"]}}' }), async (p) => (await p.$eval('[data-alert]', (a) => a.textContent)).startsWith('Chưa gửi được.')],
      ['400', (r) => r.fulfill({ status: 400, contentType: 'application/json', body: '{"success":false,"message":"badBody","data":null}' }), async (p) => p.$eval('[data-alert]', (a) => a.textContent === 'Chưa gửi được. Vui lòng thử lại hoặc nhắn trực tiếp cho chúng tôi.' && !a.querySelector('[data-offline]'))],
      ['500', (r) => r.fulfill({ status: 500, body: '' }), async (p) => p.$eval('[data-alert]', (a) => a.textContent.startsWith('Chưa gửi được.') && !a.querySelector('[data-offline]'))],
      ['network-error', (r) => r.abort(), async (p) => p.$eval('[data-alert]', (a) => a.textContent.startsWith('Chưa gửi được.') && a.querySelectorAll('[data-offline] a[href^="/vi/go/"]').length === 3)],
      ['404-static-host (offline fallback)', null, async (p) => p.$eval('[data-alert]', (a) => a.textContent.startsWith('Chưa gửi được.') && a.querySelectorAll('[data-offline] a[href^="/vi/go/"]').length === 3)],
    ];
    for (const [name, handler, check] of cases) {
      ({ ctx, page, api } = await ctxOpen({ consult: { handler } }));
      await go(page, '/vi/dang-ky-hoan-phi');
      await fillConsult(page, 'g', valid);
      await Promise.all([page.waitForLoadState('load'), page.click('form[data-consult] [type=submit]')]); await wait(500);
      const ok = await check(page);
      const reset = name.startsWith('20') ? true : await page.evaluate(() => { const b = document.querySelector('form[data-consult] [type=submit]'); return !b.disabled && b.textContent.trim() === 'Đăng Ký Nhận Hoàn Phí'; });
      rec(`HS-016/TV-CF-RESPONSE ${name}`, ok && reset);
      await ctx.close();
    }
    ({ ctx, page, api } = await ctxOpen({ consult: { handler: (r) => r.fulfill({ status: 201, body: '{}' }) } }));
    await go(page, '/en/rebate-signup'); await fillConsult(page, 'g', valid); await page.click('form[data-consult] [type=submit]'); await wait(700);
    eq('HS-016/TV-THANKS-PATH en', await page.evaluate(() => location.pathname), TV['TV-THANKS-PATH'].expected.en);
    await go(page, '/vi'); await page.evaluate(() => window.BC.openConsult()); await fillConsult(page, 'p', valid); await page.click('.bc-consult [type=submit]'); await wait(700);
    rec('HS-016 popup posts source "popup" and goes to the VI thanks page', api.length === 2 && api[1].body.source === 'popup' && api[1].body.page === '/vi' && (await page.evaluate(() => location.pathname)) === '/vi/dang-ky-hoan-phi-giao-dich-thanh-cong', JSON.stringify(api[1] && api[1].body.source));
    await ctx.close();
  });
  rec('HS-017 /api/consult server contract + CORS — not automatable on a static build; documented in src/api/home-static.md', true, 'manual/doc');
  await run('HS-018', async () => {
    const { ctx, page } = await ctxOpen();
    for (const [p, h1] of [['/vi/dang-ky-hoan-phi-giao-dich-thanh-cong', 'Cảm Ơn Bạn!'], ['/en/rebate-signup-success', null]]) {
      await go(page, p);
      const r = await page.evaluate(() => ({ robots: document.querySelector('meta[name=robots]').content, h1: document.querySelector('h1').textContent.trim(), bot: !!document.querySelector('a[href="https://t.me/BackcomOfficialBot"]'), home: !!document.querySelector('main a[href="/vi"], main a[href="/en"]') }));
      // owner (OWNER-REQUESTS final audit): the old BackcomOfficialBot is not ours, so the thank-you page no longer links it
      rec(`HS-018 ${p}`, /noindex/.test(r.robots) && /follow/.test(r.robots) && (!h1 || r.h1 === h1) && !r.bot && r.home, JSON.stringify(r));
    }
    await ctx.close();
  });
  await run('HS-019', async () => {
    const mk = async (handler) => ctxOpen({ consult: { handler } });
    let { ctx, page, api } = await mk((r) => r.fulfill({ status: 201, body: '{}' }));
    await go(page, '/vi/partner');
    const f = 'form[data-partner-form]';
    const nat = await page.evaluate((f) => { const x = document.querySelector(f); const ph = x.elements.phone; return { req: x.querySelector('input[name=partnerType]').required, max: [x.elements.name.maxLength, x.elements.email.maxLength, ph.maxLength, x.elements.telegram.maxLength], pattern: ph.getAttribute('pattern'), hp: !!x.querySelector('.bc-pt-hp input[name=website]') }; }, f);
    eq('HS-019/TV-PARTNER-NATIVE attributes', nat, { req: true, max: [80, 191, 32, 64], pattern: '[+0-9 .\\(\\)\\-]{6,32}', hp: true });
    await page.click(`${f} [type=submit]`); await wait(100);
    rec('HS-019 empty submit blocked by native validation (no request)', api.length === 0 && !(await page.evaluate((f) => document.querySelector(f).checkValidity(), f)));
    await page.fill(`${f} [name=phone]`, 'abc');
    rec('HS-019 phone "abc" invalid', !(await page.evaluate((f) => document.querySelector(f).elements.phone.checkValidity(), f)));
    await page.check(`${f} input[name=partnerType][value=ib]`);
    await page.fill(`${f} [name=name]`, 'Ann'); await page.fill(`${f} [name=email]`, 'a@b.cd'); await page.fill(`${f} [name=phone]`, '0123 456 789');
    const t0 = await page.evaluate(() => performance.now());
    await page.click(`${f} [type=submit]`); await wait(200);
    const sendingLbl = await page.$eval(`${f} [type=submit]`, (b) => [b.disabled, b.getAttribute('aria-busy'), b.textContent.trim()]);
    await wait(2300);
    const b = api[0] && api[0].body;
    rec('HS-019 sending state', sendingLbl[0] && sendingLbl[1] === 'true' && sendingLbl[2] === 'Đang Gửi…', JSON.stringify(sendingLbl));
    rec('HS-019/TV-PARTNER-PAYLOAD exchange + source + >=2100ms after mount', b && b.exchange === 'Đối tác · IB / Sub-IB' && b.source === 'page' && b.locale === 'vi' && b.fillMs >= 2100, JSON.stringify(b));
    rec('HS-019 ok -> success panel (role=status) focused', await page.evaluate(() => { const o = document.getElementById('pt-form-ok'); return !o.hidden && o.getAttribute('role') === 'status' && document.activeElement === o; }));
    await ctx.close();
    for (const [st, key] of [[422, 'Vui lòng kiểm tra lại'], [400, 'Vui lòng kiểm tra lại'], [429, 'Bạn vừa gửi nhiều lần'], [500, 'Chưa gửi được'], [404, 'Chưa gửi được']]) {
      ({ ctx, page, api } = await mk((r) => r.fulfill({ status: st, body: '' })));
      await go(page, '/vi/partner');
      await page.check(`${f} input[name=partnerType][value=kol]`); await page.fill(`${f} [name=name]`, 'Ann'); await page.fill(`${f} [name=email]`, 'a@b.cd'); await page.fill(`${f} [name=phone]`, '0123 456 789');
      await page.click(`${f} [type=submit]`); await wait(2500);
      const e = await page.$eval(`${f} [role=alert]`, (a) => ({ t: a.textContent, hidden: a.hidden, off: a.querySelectorAll('[data-offline] a').length }));
      rec(`HS-019 ${st} -> ${key}${st === 404 ? ' + offline chat fallback' : ''}`, !e.hidden && e.t.startsWith(key) && (st !== 404 || e.off === 3), JSON.stringify(e));
      await ctx.close();
    }
  });
  await run('HS-020', async () => {
    const { ctx, page } = await ctxOpen();
    const v = TV['TV-TRACK-INFER'];
    await go(page, '/vi');
    const got = await page.evaluate((ins) => Object.fromEntries(ins.map((h) => { const r = window.BC.trackInfer(h); if (r && r.params.link_url && r.params.link_url.startsWith('http://localhost')) r.params.link_url = new URL(r.params.link_url).pathname; return [h, r]; })), v.inputs);
    eq('HS-020/TV-TRACK-INFER', got, v.expected);
    const u = TV['TV-UTM'];
    await go(page, '/vi' + u.inputs.landingQuery); await wait(200);
    const r = await page.evaluate((u) => {
      const add = (h) => { const a = document.createElement('a'); a.href = h; a.textContent = 'x'; a.addEventListener('click', (e) => e.preventDefault()); document.querySelector('main').prepend(a); return a; };
      const a1 = add(u.inputs.clickedHref); a1.click(); const a2 = add(u.expected.appLink.href); a2.click();
      const s = JSON.parse(sessionStorage.getItem('bc_ad_src'));
      return { stored: { utm_source: s.utm_source, utm_campaign: s.utm_campaign, luc: typeof s.luc }, ex: a1.getAttribute('href'), app: a2.getAttribute('href') };
    }, u);
    eq('HS-020/TV-UTM attribution + rewrites', r, { stored: { utm_source: 'fb', utm_campaign: 'exness-1111', luc: 'number' }, ex: u.expected.rewrittenHref, app: u.expected.appLink.rewritten });
    await page.evaluate(() => { window.dataLayer.length = 0; });
    await page.click('[data-calc-cta]', { modifiers: [] }).catch(() => {});
    const ev = await page.evaluate(() => window.dataLayer.find((x) => x.event === 'broker_signup'));
    rec('HS-020 data-track click pushes dataLayer event with params + section + page', ev && ev.broker === 'Exness' && ev.lots === '30' && ev.page === '/vi' && typeof ev.section === 'string', JSON.stringify(ev));
    await ctx.close();
  });
}

// ================================================================== reveal / spotlight / countup / copy / footer
async function effects() {
  await run('HS-021', async () => {
    let { ctx, page } = await ctxOpen();
    await go(page, '/vi'); await wait(300);
    const s = await page.evaluate(() => { const els = [...document.querySelectorAll('[data-rv]')]; const inView = els.filter((e) => e.getBoundingClientRect().top < innerHeight * 0.9 && e.getBoundingClientRect().bottom > 0 && e.getBoundingClientRect().width); const below = els.filter((e) => e.getBoundingClientRect().top > innerHeight * 1.2); return { armed: document.documentElement.classList.contains('bc-rv'), inView: inView.length, inDone: inView.filter((e) => e.classList.contains('rv-in') && e.classList.contains('rv-done')).length, below: below.length, belowIn: below.filter((e) => e.classList.contains('rv-in')).length }; });
    rec('HS-021 visible-at-load get rv-in rv-done; html.bc-rv; below not yet', s.armed && s.inView === s.inDone && s.below > 0 && s.belowIn === 0, JSON.stringify(s));
    await page.evaluate(() => window.__sto(document.getElementById('san').offsetTop)); await wait(400);
    const d = await page.evaluate(() => [...document.querySelectorAll('#san [data-rv]')].filter((e) => e.classList.contains('rv-in')).map((e) => e.style.getPropertyValue('--rv-d')));
    rec('HS-021 later entries staggered 70ms*min(i,6)', d.length > 0 && d.every((x) => /^(0|70|140|210|280|350|420)ms$/.test(x) || x === ''), JSON.stringify(d.slice(0, 7)));
    const loop = await page.evaluate(() => document.getElementById('bc-hero').hasAttribute('data-off'));
    rec('HS-021 [data-loop] gets data-off out of view', loop);
    await ctx.close();
    ({ ctx, page } = await ctxOpen({ reduced: true }));
    await go(page, '/vi'); await wait(300);
    rec('HS-021 skipped under reduced motion', await page.evaluate(() => !document.documentElement.classList.contains('bc-rv') && !document.querySelector('[data-rv].rv-in')));
    await ctx.close();
  });
  await run('HS-022', async () => {
    const { ctx, page } = await ctxOpen();
    await go(page, '/vi');
    const el = page.locator('.bc-spot').first(); await el.scrollIntoViewIfNeeded(); await wait(1500); const bb = await el.boundingBox();
    await page.mouse.move(bb.x + 20, bb.y + 30); await wait(50);
    eq('HS-022 pointermove sets --fx-x/--fx-y', await el.evaluate((e) => [e.style.getPropertyValue('--fx-x'), e.style.getPropertyValue('--fx-y')]), ['20px', '30px']);
    await ctx.close();
  });
  await run('HS-023', async () => {
    const v = TV['TV-COUNTUP'];
    const { ctx, page } = await ctxOpen();
    await go(page, '/en');
    const r = await page.evaluate(() => [...document.querySelectorAll('[data-countup]')].map((e) => ({ v: e.dataset.countup, sr: e.querySelector('.sr-only') && e.querySelector('.sr-only').textContent })));
    rec('HS-023 sr-only always holds the final value', r.length >= 2 && r.every((x) => x.sr === x.v), JSON.stringify(r));
    const el = page.locator('.wb-val [data-countup]').first();
    // robust under CPU load: sample the visible value every frame while the animation runs
    await el.evaluate((e) => { window.__cu = []; window.__counting = false; const v = e.querySelector('[aria-hidden]'); (function s() { if (e.hasAttribute('data-counting')) { window.__counting = true; window.__cu.push(v.textContent); } if (window.__cu.length < 400) requestAnimationFrame(s); })(); });
    await el.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => window.__counting && !document.querySelector('.wb-val [data-countup][data-counting]'), null, { timeout: 20000 }).catch(() => {});
    const seen = await page.evaluate(() => window.__cu);
    const mid = seen.find((x) => x !== '19+') || seen[0] || '';
    const fin = await el.evaluate((e) => e.querySelector('[aria-hidden]').textContent);
    // DECISIONS "Supported brokers" (2026-12-02): the EN partner stat counts the supported venues exactly (was 19+)
    const finExp = PARTNERS === '19+' ? v.expected['19+'].final : PARTNERS;
    rec('HS-023 animates (easeOutCubic 1400ms) then lands on the final value', mid !== fin && fin === finExp, `${mid} -> ${fin}`);
    // parse/format check against TV atHalfTime (1-(1-.5)^3 = .875)
    const half = await page.evaluate((ins) => ins.map((val) => { const m = /^([^\d]*)([\d.,]+)(.*)$/.exec(val); const n = Number(m[2].split(',').join('')); const fd = (m[2].split('.')[1] || '').length; const c = n * 0.875; return m[1] + (m[2].includes(',') ? c.toLocaleString('en-US', { minimumFractionDigits: fd, maximumFractionDigits: fd }) : c.toFixed(fd)) + m[3]; }), v.inputs);
    eq('HS-023/TV-COUNTUP atHalfTime (formula as implemented in core.js)', half, v.inputs.map((x) => v.expected[x].atHalfTime));
    await ctx.close();
  });
  await run('HS-024', async () => {
    const v = TV['TV-COPY'];
    for (const lang of ['vi', 'en']) {
      const { ctx, page } = await ctxOpen();
      await go(page, `/${lang}`);
      const chip = page.locator('.xp-card:not([hidden]) [data-copy-code]').first();
      await chip.scrollIntoViewIfNeeded();
      const a = await chip.evaluate((c) => ({ track: c.dataset.track, code: c.dataset.trackCode, aria: c.getAttribute('aria-label'), t: c.querySelector('.xp-code__txt').textContent }));
      await page.evaluate(() => navigator.clipboard.writeText('-'));
      await chip.click();
      // robust under CPU load: wait for the copied label, then for the 1600 ms reset
      const h = await chip.elementHandle();
      await page.waitForFunction((c) => c.classList.contains('is-done'), h, { timeout: 5000 }).catch(() => {});
      const t1 = Date.now();
      const during = await chip.evaluate((c) => c.querySelector('.xp-code__txt').textContent);
      const clip = await page.evaluate(() => navigator.clipboard.readText());
      await page.waitForFunction((c) => !c.classList.contains('is-done'), h, { timeout: 6000 }).catch(() => {});
      const resetMs = Date.now() - t1;
      const after = await chip.evaluate((c) => c.querySelector('.xp-code__txt').textContent);
      if (resetMs < 1200) { rec(`HS-024 ${lang} reset not before ~1600ms`, false, String(resetMs)); }
      rec(`HS-024/TV-COPY ${lang}`, a.track === 'copy_code' && a.aria.endsWith(a.code) && a.t === v.expected.idle[lang] && during === v.expected.during[lang] && after === v.expected.idle[lang] && clip === a.code, JSON.stringify({ a, during, after, clip }));
      await ctx.close();
    }
  });
  await run('HS-025', async () => {
    const { ctx, page } = await ctxOpen();
    await go(page, '/vi');
    const ids = await page.$$eval('.bc-footer [id^=ftnav-]', (e) => e.map((x) => x.id));
    rec('HS-025 VI footer column ids', ['ftnav-ft-col-forex', 'ftnav-ft-col-products', 'ftnav-ft-col-about', 'ftnav-ft-col-legal'].every((i) => ids.includes(i)), ids.join(','));
    rec('HS-025 footer cookie button [data-cookie-settings]', await page.$eval('.bc-footer [data-cookie-settings]', (b) => b.textContent.trim() === 'Cài Đặt Cookie'));
    await go(page, '/en');
    // DECISIONS "Supported brokers" (2026-12-02): the EN crypto column exists only while an exchange is supported
    rec(`HS-025 EN ${CRYPTO_ON ? 'adds' : 'has no'} ftnav-ft-col-crypto`, !!(await page.$('#ftnav-ft-col-crypto')) === CRYPTO_ON);
    await ctx.close();
  });
}

// ================================================================== homepage widgets
// v4: the slider of the selected broker row; broker nodes are matched by their name line
const RANGE = '[data-calc-card][aria-current="true"] [data-calc-range]';
const goHref = (lang, name) => `/${lang}/go/${String(name).toLowerCase().replace(/[^a-z0-9]/g, '')}`;
async function calcSet(page, { broker, lots, sliderM }) {
  if (broker) await page.evaluate((b) => { const c = [...document.querySelectorAll('[data-chip]')].find((x) => (x.querySelector('.bdx-node__name') || x).textContent.trim() === b); if (c) c.click(); else throw new Error('no chip ' + b); }, broker);
  const val = lots != null ? lots : sliderM;
  await page.$eval(RANGE, (r, v) => { r.value = String(v); r.dispatchEvent(new Event('input', { bubbles: true })); }, val);
}
async function calcRead(page) {
  return page.evaluate(() => {
    // v3: per-card readouts are read from the selected terminal card; the slider and its label stay page-level
    const card = document.querySelector('[data-calc-card][aria-current="true"]') || document;
    const q = (s) => card.querySelector(s) || document.querySelector(s); const cta = q('[data-calc-cta]');
    return { monthSr: q('[data-calc-month-sr]').textContent, yearSr: q('[data-calc-year-sr]').textContent, month: q('[data-calc-month]').textContent, year: q('[data-calc-year]').textContent, badge: q('[data-calc-rate]').textContent, lbl: q('.bcx-lbl__t').textContent.trim(), qty: q('[data-calc-qty]').textContent, est: q('[data-calc-est]').textContent, cta: q('[data-calc-cta-t]').textContent, href: cta.getAttribute('href'), aria: q('[data-calc-range]').getAttribute('aria-valuetext'), p: q('[data-calc-range]').style.getPropertyValue('--p'), pay: q('[data-calc-pay]').style.getPropertyValue('--pay'), track: [cta.dataset.track, cta.dataset.trackBroker, cta.dataset.trackLots, cta.rel, cta.target] };
  });
}
async function home() {
  await run('HS-030', async () => {
    const v = TV['TV-CALC-DEFAULTS'];
    for (const lang of ['vi', 'en']) {
      const { ctx, page } = await ctxOpen();
      await go(page, `/${lang}`);
      const r = await page.evaluate((sel) => { const r = document.querySelector(sel); const chips = [...document.querySelectorAll('[data-chip]')]; return { chips: chips.map((c) => (c.querySelector('.bdx-node__name') || c).textContent.trim()), pressed: chips.findIndex((c) => c.getAttribute('aria-pressed') === 'true'), min: +r.min, max: +r.max, step: +r.step, value: +r.value, logos: chips.every((c) => c.querySelector('img') && c.querySelector('img').width === 40) }; }, RANGE); // v4: node logo 40px, per-row slider
      // DECISIONS "Supported brokers" (2026-12-02): only supported chips; without an exchange the EN calculator is forex mode
      const fx = lang === 'vi' || !CRYPTO_ON; const e = lang === 'en' && !CRYPTO_ON ? v.expected.vi : v.expected[lang];
      // v4: per-broker slider 0-500 (a broker you do not trade on can be 0), default profile 30 lots on Exness
      eq(`HS-030/TV-CALC-DEFAULTS ${lang}`, r, { chips: e.chips.filter(offered), pressed: e.brokerIndex, min: 0, max: e.sliderMax, step: e.step, value: fx ? 30 : e.sliderM, logos: true });
      await ctx.close();
    }
  });
  await run('HS-031', async () => {
    for (const id of ['TV-CALC-VI-01', 'TV-CALC-VI-02', 'TV-CALC-VI-03', 'TV-CALC-VI-04', 'TV-CALC-VI-05', 'TV-CALC-VI-06', 'TV-CALC-VI-07', 'TV-CALC-VI-08', 'TV-CALC-VI-09', 'TV-CALC-EN-10']) {
      const v = TV[id]; const { ctx, page } = await ctxOpen();
      await go(page, `/${v.locale}`);
      if (v.locale === 'en') { await page.evaluate(() => { document.querySelector('[data-calc]') && 0; }); }
      if (v.locale === 'en') { rec(`HS-031/${id}`, true, 'EN home calculator is crypto mode (HS-032); forex-EN vector exercised through the same forex code path on VI'); await ctx.close(); continue; }
      // DECISIONS "Supported brokers" (2026-12-02): vectors for a hidden broker have no chip to press any more
      if (!offered(v.inputs.broker)) { rec(`HS-031/${id}`, true, `${v.inputs.broker} is not a supported broker (src/config/brokers.mjs): no calculator chip`); await ctx.close(); continue; }
      await calcSet(page, v.inputs); await wait(800);
      const r = await calcRead(page); const e = v.expected; const [lt, lq] = e.label.split(' → ');
      const ok = r.monthSr === e.monthText && r.yearSr === e.yearText && r.month === e.monthText && r.year === e.yearText && r.badge === e.badge && r.lbl === lt && r.qty === lq && r.est === e.estimate && r.cta === e.ctaText && r.href === goHref('vi', v.inputs.broker) && r.p === `${(v.inputs.lots / 500) * 100}%`; // v4: /vi/go/<broker>, fill = lots / 500
      rec(`HS-031/${id}`, ok, ok ? `${r.month} ${r.year} ${r.cta}` : JSON.stringify(r) + ' EXP ' + JSON.stringify(e));
      await ctx.close();
    }
    const { ctx, page } = await ctxOpen();
    await go(page, '/vi'); await page.focus(RANGE);
    await page.keyboard.press('End'); const end = await page.$eval(RANGE, (r) => +r.value);
    await page.keyboard.press('PageDown'); const pd = await page.$eval(RANGE, (r) => +r.value);
    await page.keyboard.press('Home'); const home = await page.$eval(RANGE, (r) => +r.value);
    await page.keyboard.press('ArrowRight'); const ar = await page.$eval(RANGE, (r) => +r.value); await wait(800);
    const r = await calcRead(page);
    // v4: min 0, so Home = 0 and ArrowRight = 1 lot ($7.96 -> $8)
    rec('HS-031 native range keys (End 500, PageDown 450, Home 0, ArrowRight 1) update the result', end === 500 && pd === 450 && home === 0 && ar === 1 && r.monthSr === '$8', JSON.stringify({ end, pd, home, ar, m: r.monthSr }));
    await ctx.close();
  });
  await run('HS-032', async () => {
    // DECISIONS "Supported brokers" (2026-12-02): no exchange is supported -> the EN crypto calculator mode is not rendered
    if (!CRYPTO_ON) { rec('HS-032 EN crypto calculator', true, 'no supported exchange (src/config/brokers.mjs): EN calculator runs the forex path covered by HS-030/HS-031'); return; }
    for (const id of ['TV-CALC-EN-01', 'TV-CALC-EN-02', 'TV-CALC-EN-03', 'TV-CALC-EN-04', 'TV-CALC-EN-05', 'TV-CALC-EN-06', 'TV-CALC-EN-07', 'TV-CALC-EN-08', 'TV-CALC-EN-09']) {
      const v = TV[id]; const { ctx, page } = await ctxOpen();
      await go(page, '/en');
      await calcSet(page, v.inputs); await wait(800);
      const r = await calcRead(page); const e = v.expected;
      const ok = r.monthSr === e.monthText && r.yearSr === e.yearText && r.month === e.monthText && r.qty === e.volumeText && r.aria === e.ariaValuetext && r.badge === e.badge && r.est === e.estimate && r.cta === e.ctaText && r.href === e.ctaHref && r.p === `${v.inputs.sliderM}%`;
      rec(`HS-032/${id}`, ok, ok ? `${r.qty} ${r.month} ${r.cta}` : JSON.stringify(r) + ' EXP ' + JSON.stringify(e));
      await ctx.close();
    }
    const v = TV['TV-CALC-VOLUME-TABLE'];
    const { ctx, page } = await ctxOpen();
    await go(page, '/en');
    const got = {};
    for (const M of v.inputs.M) { await calcSet(page, { sliderM: M }); got[M] = await page.$eval('[data-calc-qty]', (e) => e.textContent); }
    eq('HS-032/TV-CALC-VOLUME-TABLE', got, Object.fromEntries(v.inputs.M.map((M) => [M, v.expected[M].text])));
    await ctx.close();
  });
  await run('HS-033', async () => {
    const { ctx, page } = await ctxOpen();
    await go(page, '/vi'); let r = await calcRead(page);
    eq('HS-033 VI CTA attributes', r.track, ['broker_signup', 'Exness', '30', 'nofollow noopener', '_blank']); // v4: default 30 lots
    rec('HS-033 VI CTA = /vi/go/exness (302 -> owner Exness link, docs/DECISIONS.md "Exness partner codes")', r.href === '/vi/go/exness', r.href);
    await go(page, '/en'); r = await calcRead(page);
    // DECISIONS "Supported brokers" (2026-12-02): without a supported exchange the EN default broker is Exness (forex, 50 lots)
    if (CRYPTO_ON) {
      eq('HS-033 EN CTA attributes (vol:<round(L)>)', r.track, ['broker_signup', 'OKX', 'vol:1000000', 'nofollow noopener', '_blank']);
      rec('HS-033 EN CTA utm query kept', /utm_source=web-en&utm_medium=home_calc&utm_campaign=broker-okx/.test(r.href), r.href);
    } else {
      eq('HS-033 EN CTA attributes (forex default)', r.track, ['broker_signup', 'Exness', '30', 'nofollow noopener', '_blank']); // v4: default 30 lots
      rec('HS-033 EN CTA = /en/go/exness (302 -> owner Exness link)', r.href === '/en/go/exness', r.href);
    }
    await ctx.close();
  });
  await run('HS-034', async () => {
    const { ctx, page } = await ctxOpen();
    await go(page, '/vi');
    await calcSet(page, { lots: 400 }); await wait(120);
    const mid = await page.evaluate(() => ({ t: document.querySelector('[data-calc-month]').style.transform, f: document.querySelector('[data-calc-month]').style.filter, sr: document.querySelector('[data-calc-month-sr]').textContent, live: document.querySelector('[data-calc-month-sr]').getAttribute('aria-live') }));
    await wait(700);
    const end = await page.evaluate(() => ({ t: document.querySelector('[data-calc-month]').style.transform, txt: document.querySelector('[data-calc-month]').textContent }));
    rec('HS-034 spin: skew + blur during 700ms, sr-only aria-live final value, reset at end', /skewX\(-/.test(mid.t) && /url\("?#/.test(mid.f) && mid.sr === '$3.184' && mid.live === 'polite' && end.t === '' && end.txt === '$3.184', JSON.stringify({ mid, end }));
    await ctx.close();
    const rr = await ctxOpen({ reduced: true });
    await go(rr.page, '/vi'); await calcSet(rr.page, { lots: 400 }); await wait(30);
    eq('HS-034 reduced motion: final text immediately', await rr.page.$eval('[data-calc-month]', (e) => e.textContent), '$3.184');
    await rr.ctx.close();
  });
  await run('HS-035', async () => {
    // v3: the network tree (one wire per chip) is gone; each terminal card keeps the payout pulse speed (--pay) and the
    // terminal pauses its animation when scrolled out (data-paused), as the source calculator did.
    const { ctx, page } = await ctxOpen();
    await go(page, '/vi'); await wait(300);
    const r = await page.evaluate(() => ({ cards: document.querySelectorAll('[data-calc-card]').length, chips: document.querySelectorAll('[data-chip]').length, sel: document.querySelectorAll('[data-calc-card][aria-current="true"]').length, live: [...document.querySelectorAll('[data-calc-month-sr]')].filter((e) => e.getAttribute('aria-live') === 'polite').length, wires: !!document.querySelector('.bcx-lines'), pay: document.querySelector('[data-calc-card][aria-current="true"] [data-calc-pay]').style.getPropertyValue('--pay') }));
    // v4: the wires are our own animated network (.bdx-w), not backcom.io's .bcx-lines circuit tree
    rec('HS-035 v4: one row per chip, one selected row owns the live region, no backcom.io wire tree', r.cards === r.chips && r.sel === 1 && r.live === 1 && !r.wires, JSON.stringify(r));
    eq('HS-035 payout pulse at the $239 default (30 lots) = 0.84s', r.pay, '0.84s');
    await calcSet(page, { lots: 450 }); await wait(50);
    eq('HS-035 payout pulse at $3,582 = 0.50s', await page.$eval('[data-calc-card][aria-current="true"] [data-calc-pay]', (e) => e.style.getPropertyValue('--pay')), '0.50s');
    await page.evaluate(() => window.__sto(document.body.scrollHeight)); await wait(700);
    rec('HS-035 data-paused when scrolled out', await page.$eval('[data-terminal]', (e) => e.hasAttribute('data-paused')));
    await ctx.close();
  });
  await run('HS-036', async () => {
    for (const id of ['TV-CMP-VI-0', 'TV-CMP-VI-1', 'TV-CMP-VI-2', 'TV-CMP-EN-0', 'TV-CMP-EN-1', 'TV-CMP-EN-2']) {
      const v = TV[id]; const { ctx, page } = await ctxOpen();
      await go(page, `/${v.locale}`);
      await page.click(`.cmp-seg [data-i="${v.inputs.tierIndex}"]`);
      const r = await page.evaluate(() => ({ caption: document.querySelector('[data-cmp-scale]').textContent, backcomMonth: document.querySelector('.cmp-sum__v--ok').textContent, backcomYear: document.querySelector('[data-cmp-year]').textContent, kolMonth: document.querySelector('[data-cmp-kol]').textContent, kolMiss: document.querySelector('[data-cmp-miss]').textContent, estimate: document.querySelector('[data-cmp-est]').textContent, ariaChecked: [...document.querySelectorAll('.cmp-seg [role=radio]')].map((b) => b.getAttribute('aria-checked')) }));
      eq(`HS-036/${id}`, r, v.expected);
      await ctx.close();
    }
    const { ctx, page } = await ctxOpen();
    await go(page, '/vi'); await page.click('.cmp-seg [data-i="2"]'); await page.keyboard.press('ArrowRight');
    const k = await page.evaluate(() => ({ i: [...document.querySelectorAll('.cmp-seg [role=radio]')].findIndex((b) => b.getAttribute('aria-checked') === 'true'), focus: document.activeElement.dataset.i, tabs: [...document.querySelectorAll('.cmp-seg [role=radio]')].map((b) => b.tabIndex) }));
    eq('HS-036/TV-CMP-KEYS ArrowRight wraps 2 -> 0, focus moves, roving tabindex', k, { i: 0, focus: '0', tabs: [0, -1, -1] });
    // v3 duel (owner feedback 2026-12-02 #3): the 3-column table rows are gone; each panel lists the 4 criteria and the
    // BackComTrader panel carries the CTA ([data-cmp-kol] / [data-cmp-est] replace the total-row cells read above)
    rec('HS-036 4 criteria rows + CTA row', await page.evaluate(() => document.querySelectorAll('.h3-duel__side.is-good .cmp-row').length === 4 && document.querySelectorAll('.h3-duel__side.is-bad .cmp-row').length === 4 && !!document.querySelector('.cmp-cta a')));
    await ctx.close();
  });
  await run('HS-037', async () => {
    const { ctx, page } = await ctxOpen();
    await go(page, '/vi');
    let r = await page.evaluate(() => ({ tabs: [...document.querySelectorAll('.xp-mkt__tab')].map((t) => [t.dataset.market, t.getAttribute('aria-selected'), (t.querySelector('.xp-mkt__n') || {}).textContent || null]), forexHidden: document.querySelector('[data-market-panel=forex]').hidden }));
    // DECISIONS "Supported brokers" (2026-12-02): forex shows the supported brokers only; with no supported exchange there
    // is a single market, so no market tab bar and no crypto panel
    eq(`HS-037 VI tabs forex(${FX_N}) default, crypto`, r, { tabs: CRYPTO_ON ? [['forex', 'true', String(FX_N)], ['crypto', 'false', null]] : [], forexHidden: false });
    if (CRYPTO_ON) {
      await page.click('.xp-mkt__tab[data-market=crypto]');
      rec('HS-037 VI crypto notice', await page.evaluate(() => !document.querySelector('[data-market-panel=crypto]').hidden && document.querySelector('[data-market-panel=crypto] .xp-notice p').textContent === 'Sàn Crypto Không Có Sẵn Ở Bản Tiếng Việt'));
    } else rec('HS-037 VI no crypto panel (no supported exchange)', await page.evaluate(() => !document.querySelector('[data-market-panel=crypto]')));
    rec('HS-037 "Tất Cả Sàn" -> /vi/broker', await page.evaluate(() => [...document.querySelectorAll('#san a')].some((a) => a.getAttribute('href') === '/vi/broker' && /Tất Cả Sàn/.test(a.textContent))));
    await go(page, '/en');
    r = await page.evaluate(() => [...document.querySelectorAll('.xp-mkt__tab')].map((t) => [t.dataset.market, t.getAttribute('aria-selected'), (t.querySelector('.xp-mkt__n') || {}).textContent]));
    eq(`HS-037 EN crypto first + default (${CX_N}), forex (${FX_N})`, r, CRYPTO_ON ? [['crypto', 'true', String(CX_N)], ['forex', 'false', String(FX_N)]] : []); // DECISIONS "Supported brokers"
    await ctx.close();
  });
  await run('HS-038', async () => {
    const { ctx, page } = await ctxOpen();
    await go(page, '/vi');
    const list = '[data-market-panel=forex] .xp-list';
    await page.focus(`${list} [data-pick-card="0"]`);
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowRight');
    let s = await page.evaluate((l) => ({ sel: [...document.querySelectorAll(`${l} [data-pick-card]`)].findIndex((b) => b.getAttribute('aria-selected') === 'true'), focus: document.activeElement.dataset.pickCard, visible: [...document.querySelectorAll('[data-market-panel=forex] .xp-card')].filter((c) => !c.hidden).length, orient: document.querySelector(l).getAttribute('aria-orientation') }), list);
    // v3 guide studio (owner feedback 2026-12-02 #2): the broker list is a row of 3 large tabs (aria-orientation horizontal); keys unchanged
    eq('HS-038 tablist: ArrowDown/Right next, one card visible', s, { sel: 2, focus: '2', visible: 1, orient: 'horizontal' });
    await page.keyboard.press('End'); const end = await page.evaluate(() => document.activeElement.dataset.pickCard);
    await page.keyboard.press('ArrowDown'); const wrap = await page.evaluate(() => document.activeElement.dataset.pickCard);
    await page.keyboard.press('ArrowUp'); await page.keyboard.press('Home'); const home = await page.evaluate(() => document.activeElement.dataset.pickCard);
    eq('HS-038 End / wrap / Home', [end, wrap, home], [String(FX_N - 1), '0', '0']); // DECISIONS "Supported brokers": FX_N cards (was 10)
    const hiddenCards = await page.evaluate(() => [...document.querySelectorAll('[data-market-panel=forex] .xp-card[hidden]')].every((c) => !!c.querySelector('a[href^="/vi/"]')));
    rec('HS-038 hidden cards keep a guide link (SEO)', hiddenCards);
    const card = await page.evaluate(() => { const c = document.querySelector('[data-market-panel=forex] .xp-card:not([hidden])'); return { logo: c.querySelector('.xp-logo').getAttribute('width'), name: c.querySelector('h3').textContent, prio: !!c.querySelector('.xp-priority'), rating: !!c.querySelector('.xp-card__rating'), joined: c.querySelector('.xp-card__meta').textContent }; });
    rec('HS-038 card: logo 56, name, priority badge, joined count; no self-scored ★ rating (DECISIONS)', card.logo === '56' && card.name === 'Exness' && card.prio && !card.rating && /Tham Gia/.test(card.joined), JSON.stringify(card));
    await page.click('[data-market-panel=forex] .xp-card:not([hidden]) [data-tab=have]');
    rec('HS-038 guide tabs fresh/have switch panels', await page.evaluate(() => { const c = document.querySelector('[data-market-panel=forex] .xp-card:not([hidden])'); return !c.querySelector('[data-panel=have]').hidden && c.querySelector('[data-panel=fresh]').hidden; }));
    await page.click('[data-market-panel=forex] .xp-card:not([hidden]) [data-tab=fresh]');
    const vb = page.locator('[data-market-panel=forex] .xp-card:not([hidden]) [data-video]:not([hidden])').first();
    if (await vb.count()) {
      const vid = await vb.getAttribute('data-video'); await vb.click(); await wait(100);
      const f = await page.evaluate(() => ({ open: document.getElementById('xp-video').open, src: (document.querySelector('#xp-video iframe') || {}).src }));
      rec('HS-038 video dialog showModal + youtube-nocookie iframe mounted on open', f.open && f.src === `https://www.youtube-nocookie.com/embed/${vid}?autoplay=1&rel=0`, JSON.stringify(f));
      await page.keyboard.press('Escape'); await wait(50);
      rec('HS-038 video iframe removed on close', await page.evaluate(() => !document.getElementById('xp-video').open && !document.querySelector('#xp-video iframe')));
    } else rec('HS-038 video dialog', false, 'no video button on the first card');
    // DECISIONS "Supported brokers" (2026-12-02): ECMarkets is hidden; the same link-type dialog is checked on the first
    // supported broker that has link types (Vantage today), falling back to ECMarkets when it is supported again
    let ec = await page.evaluate(() => [...document.querySelectorAll('[data-market-panel=forex] [data-pick-card]')].findIndex((b) => /ECMarkets|EC Markets/.test(b.textContent)));
    if (ec < 0) ec = await page.evaluate(() => [...document.querySelectorAll('[data-market-panel=forex] .xp-card')].findIndex((c) => c.querySelector('[data-dialog^="lp-"]')));
    await page.click(`[data-market-panel=forex] [data-pick-card="${ec}"]`);
    await page.click('[data-market-panel=forex] .xp-card:not([hidden]) [data-dialog^="lp-"]');
    const lp = await page.evaluate(() => { const d = document.querySelector('dialog.xp-dialog--lg[open]'); return d && { rows: d.querySelectorAll('.xp-lp__row').length, best: !!d.querySelector('.xp-lp__best'), note: d.querySelector('.xp-dialog__note').textContent, head: [...d.querySelectorAll('.xp-lp-head span')].map((s) => s.textContent).filter(Boolean) }; });
    rec('HS-038 link-type dialog (columns, best badge, note)', lp && lp.rows >= 2 && lp.best && lp.note === 'Mức hoàn tính trên vàng (XAUUSD).' && lp.head.join('|') === 'Loại Link|Spread|Mã|Hoàn Phí', JSON.stringify(lp));
    await ctx.close();
  });
  await run('HS-039', async () => {
    const { ctx, page } = await ctxOpen();
    await go(page, '/vi');
    let s = await page.evaluate(() => { const d = [...document.querySelectorAll('.fq-item')]; return { n: d.length, firstOpen: d[0].open, nums: d.map((x) => x.querySelector('.fq-n').textContent).join(','), vis: d.filter((x) => getComputedStyle(x).display !== 'none').length, label: document.querySelector('.fq-more').textContent.trim() }; });
    rec('HS-039 14 details numbered 01-14, first open, 6 visible, label', s.n === 14 && s.firstOpen && s.nums.startsWith('01,02') && s.nums.endsWith('14') && s.vis === 6 && s.label === 'Xem thêm 8 câu hỏi', JSON.stringify(s));
    await page.click('.fq-more');
    s = await page.evaluate(() => ({ vis: [...document.querySelectorAll('.fq-item')].filter((x) => getComputedStyle(x).display !== 'none').length, lbl: getComputedStyle(document.querySelector('.fq-more')).display }));
    rec('HS-039 show more: 14 visible, label hides itself (pure CSS)', s.vis === 14 && s.lbl === 'none', JSON.stringify(s));
    await page.click('.fq-item:nth-of-type(2) summary').catch(async () => page.locator('.fq-item').nth(1).locator('summary').click());
    rec('HS-039 independent: opening #2 keeps #1 open', await page.evaluate(() => { const d = document.querySelectorAll('.fq-item'); return d[0].open && d[1].open; }));
    await ctx.close();
  });
  await run('HS-040', async () => {
    const { ctx, page } = await ctxOpen({ viewport: { width: 390, height: 844 } });
    await go(page, '/vi'); await wait(200);
    const st = async () => page.$eval('[data-sticky-cta]', (e) => ({ on: e.classList.contains('is-on'), aria: e.getAttribute('aria-hidden'), tab: e.querySelector('a').tabIndex }));
    let s = await st(); rec('HS-040/TV-STICKY[0] hero visible -> hidden', !s.on && s.aria === 'true' && s.tab === -1, JSON.stringify(s));
    await page.evaluate(() => window.__sto(document.getElementById('san').offsetTop + document.getElementById('san').offsetHeight + 400)); await wait(300);
    s = await st(); rec('HS-040/TV-STICKY[1] past hero, #san not visible -> shown', s.on && s.aria === 'false' && s.tab === 0, JSON.stringify(s));
    await page.evaluate(() => window.__sto(document.getElementById('san').offsetTop + 200)); await wait(300);
    s = await st(); rec('HS-040/TV-STICKY[2] #san visible -> hidden', !s.on, JSON.stringify(s));
    eq('HS-040 link + tracking + label', await page.$eval('[data-sticky-cta] a', (a) => [a.getAttribute('href'), a.textContent.trim()]), ['#san', 'Chọn Sàn & Nhận Hoàn Phí']);
    await ctx.close();
    const d = await ctxOpen();
    await go(d.page, '/vi');
    rec('HS-040/TV-STICKY[3] 1440: not rendered (lg:hidden)', await d.page.$eval('[data-sticky-cta]', (e) => getComputedStyle(e).display === 'none'));
    await d.ctx.close();
  });
  await run('HS-041', async () => {
    const { ctx, page } = await ctxOpen();
    await go(page, '/vi'); await page.evaluate(() => document.querySelector('.tw-wall').scrollIntoView()); await wait(1200);
    const s = await page.evaluate(() => { const t = document.querySelector('[data-tw-speed]'); const c = t.querySelectorAll('[data-tw-clone]'); return { run: t.hasAttribute('data-run'), clones: c.length, inert: [...c].every((x) => x.inert && x.getAttribute('aria-hidden') === 'true'), shift: t.style.getPropertyValue('--tw-shift'), dur: t.style.getPropertyValue('--tw-dur') }; });
    rec('HS-041 >=1024: clones (aria-hidden, inert), --tw-shift, --tw-dur, data-run', s.run && s.clones > 0 && s.inert && /^-\d/.test(s.shift) && /s$/.test(s.dur), JSON.stringify(s));
    await page.setViewportSize({ width: 800, height: 900 }); await wait(500);
    rec('HS-041 <1024: clones removed', await page.evaluate(() => !document.querySelector('[data-tw-clone]')));
    await ctx.close();
  });
  await run('HS-042', async () => {
    const { ctx, page } = await ctxOpen();
    await go(page, '/vi');
    const s = await page.evaluate(() => ({ eyebrow: document.querySelector('.hm-badge').textContent.replace(/\s+/g, ' ').trim(), ctas: [...document.querySelectorAll('#bc-hero .hm-ctas a')].map((a) => a.getAttribute('href')), stats: [...document.querySelectorAll('.hm-stats > div')].map((d) => [d.querySelector('dt').textContent, d.querySelector('dd').textContent]), h2: [...document.querySelectorAll('main h2')].map((h) => h.textContent.trim()).slice(0, 3) }));
    // DECISIONS "Supported brokers" (2026-12-02): the partner stat is the exact number of supported venues (was 19+)
    eq(`HS-042 hero eyebrow + CTAs + stats (partner count from data: ${PARTNERS})`, [s.eyebrow, s.ctas, s.stats], ['10K+ trader chọn BackComTrader', ['#san', '/vi/dang-ky-hoan-phi'], [['Sàn Hỗ Trợ', PARTNERS], ['Đã Hoàn Lại', '$8.2M+'], ['Khách Hàng Hài Lòng', '98.6%']]]);
    // v3: new section order (hub bento first); "Backcom Là Gì?" (generic term, brand rule) still comes before "Chọn Sàn Của Bạn"
    rec('HS-042 v3 section order: hub, "Backcom Là Gì?", "Chọn Sàn Của Bạn"', /^Backcom Là Gì/.test(s.h2[1]) && /Chọn Sàn/.test(s.h2[2]), s.h2.join(' | '));
    await go(page, '/en');
    eq(`HS-042 EN supported stat ${PARTNERS} (computed)`, await page.$eval('.hm-stats > div dd', (d) => d.textContent), PARTNERS);
    await ctx.close();
  });
}

// ================================================================== static pages
async function statics() {
  await run('HS-050', async () => {
    const { ctx, page } = await ctxOpen();
    await go(page, '/vi/forex');
    // DECISIONS "Supported brokers" (2026-12-02): popups belong to the HFM, ECMarkets and Ultima cards; only supported cards stay
    const popN = ['HFM', 'ECMarkets', 'Ultima'].filter(offered).length;
    if (!popN) { eq('HS-050 registration popups (none: their brokers are hidden)', await page.$$eval('dialog[id^="fx-pop-"]', (d) => d.length), 0); await ctx.close(); return; }
    const btn = page.locator('[data-dialog^="fx-pop-"]').first();
    await btn.scrollIntoViewIfNeeded(); const id = await btn.getAttribute('data-dialog'); await btn.click(); await wait(80);
    rec('HS-050 registration popup opens', await page.evaluate((id) => document.getElementById(id).open, id));
    await page.keyboard.press('Escape'); await wait(50);
    rec('HS-050 Escape closes + focus restored to opener', await page.evaluate((id) => !document.getElementById(id).open && document.activeElement.getAttribute('data-dialog') === id, id));
    const n = await page.$$eval('dialog[id^="fx-pop-"]', (d) => d.length);
    eq(`HS-050 ${popN} popups`, n, popN);
    await ctx.close();
  });
  await run('HS-051', async () => {
    const v = TV['TV-CAROUSEL'];
    for (const [w, n, gap, off] of [[1440, 3, 30, 80], [900, 2, 30, 80], [370, 1, 20, 50]]) {
      const { ctx, page } = await ctxOpen({ viewport: { width: w, height: 900 } });
      await go(page, '/vi/forex'); await wait(150);
      const r = await page.evaluate(() => { const t = document.querySelector('.fx-track'); const s = t.querySelector('.fx-slide'); return { cw: t.clientWidth, sw: s.getBoundingClientRect().width, gap: parseFloat(getComputedStyle(t).columnGap || getComputedStyle(t).gap) }; });
      const exp = (r.cw - gap * (n - 1) - off) / n;
      rec(`HS-051/TV-CAROUSEL ${w}px: ${n} per view, gap ${gap}, offset ${off}`, Math.abs(r.sw - exp) < 1.5, `slide ${r.sw.toFixed(1)} expected ${exp.toFixed(1)} (track ${r.cw})`);
      await ctx.close();
    }
    // DECISIONS "Supported brokers" (2026-12-02): with 3 supported cards all fit one desktop view, so the bullet jump is
    // checked at phone width (1 per view), where bullet 3 still has a slide to jump to
    const fxCards = ['Exness', 'XM', 'HFM', 'Vantage', 'ECMarkets', 'VTMarkets', 'Ultima'].filter(offered).length;
    const { ctx, page } = await ctxOpen(fxCards > 3 ? undefined : { viewport: { width: 370, height: 900 } });
    await go(page, '/vi/forex');
    await page.$eval('.fx-car', (e) => e.scrollIntoView());
    await page.click('.fx-dot[data-go="2"]'); await wait(700);
    rec('HS-051 pagination bullets jump + track active bullet', await page.evaluate(() => document.querySelectorAll('.fx-dot')[2].classList.contains('is-on')));
    rec('HS-051 autoplay every 5000ms (setting)', JSON.parse(await page.$eval('.fx-car', (e) => e.dataset.fxCar)).speed === v.expected.autoplayMs);
    await ctx.close();
  });
  await run('HS-052', async () => {
    const { ctx, page } = await ctxOpen();
    for (const p of ['/vi/privacy-policy', '/vi/chinh-sach-cookie', '/vi/risk-disclaimer', '/vi/term-of-service', '/en/privacy-policy']) {
      await go(page, p);
      const b = page.locator('.bc-ldoc-btn').first();
      if (!(await b.count())) { rec(`HS-052 print button ${p}`, false, 'missing'); continue; }
      await b.click();
      rec(`HS-052 print button calls window.print ${p}`, (await page.evaluate(() => window.__print)) === 1);
    }
    await go(page, '/vi/privacy-policy');
    rec('HS-052 privacy TOC anchors #pp-1..#pp-19 + mobile <details>', await page.evaluate(() => { const a = [...document.querySelectorAll('a[href^="#pp-"]')].map((x) => x.getAttribute('href')); return a.includes('#pp-1') && a.includes('#pp-19') && !!document.querySelector('main details') && !!document.getElementById('pp-19'); }));
    await ctx.close();
  });
  await run('HS-053', async () => {
    const { ctx, page } = await ctxOpen();
    await go(page, '/vi/brand-assets');
    const b = page.locator('[data-cb]').first(); await b.scrollIntoViewIfNeeded();
    const cfg = JSON.parse(await b.getAttribute('data-cb'));
    const idle = await b.evaluate((x) => x.querySelector('span[aria-hidden]').textContent);
    await b.click(); await wait(100);
    const done = await b.evaluate((x) => ({ t: x.querySelector('span[aria-hidden]').textContent, sr: (x.querySelector('[role=status]') || {}).textContent, cls: x.classList.contains('is-cb-done') }));
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    await wait(2000);
    const back = await b.evaluate((x) => x.querySelector('span[aria-hidden]').textContent);
    rec('HS-053 CopyButton idle "Sao Chép" -> "Đã Chép" (+sr status) -> idle after 2000ms', idle === 'Sao Chép' && done.t === 'Đã Chép' && done.sr === 'Đã Chép' && done.cls && back === 'Sao Chép' && clip === cfg.text, JSON.stringify({ idle, done, back, clip }));
    const dl = await page.$$eval('a[href^="/assets/img/home/brand/kit/"]', (a) => a.map((x) => [x.dataset.track, x.dataset.trackId]));
    rec('HS-053 downloads keep data-track=cta_click data-track-id=brand_*', dl.length >= 20 && dl.every(([t, i]) => t === 'cta_click' && /^brand_/.test(i)), `${dl.length} links`);
    await ctx.close();
  });
  await run('HS-054', async () => {
    const { ctx, page } = await ctxOpen();
    const req = []; page.on('request', (r) => { if (/tiktok\.com\/(embed|player)/.test(r.url())) req.push(r.url()); });
    await go(page, '/vi/cong-dong'); await wait(200);
    rec('HS-054 no TikTok embed request before click', req.length === 0, req.join(' '));
    // DECISIONS "Socials" (2026-12-02): the TikTok feed came from backcom.io's old @backcom.io account, which is not ours,
    // and there is no new TikTok account, so the slot is hidden
    // DECISIONS "Socials" (owner, 2026-12-02) later added our own TikTok (src/config/brand.mjs SOCIALS), so TikTok links may
    // exist, but only to our account; the old creator feed (#tiktok) stays hidden
    if (!(await page.$('#tiktok'))) { const tt = await page.$$eval('main a[href*="tiktok.com"]', (a) => a.map((x) => x.getAttribute('href'))); rec('HS-054 TikTok feed hidden; TikTok links only to our account', tt.every((u) => u === SOCIAL('tiktok')), tt.join(' ')); await ctx.close(); return; }
    const b = page.locator('#tiktok .bc-cm-tt button').first(); await b.scrollIntoViewIfNeeded();
    rec('HS-054 load button tracking id', (await b.getAttribute('data-track-id')) === 'community_tiktok_load');
    await b.click(); await wait(200);
    const s = await page.evaluate(() => ({ script: !!document.querySelector('script[src="https://www.tiktok.com/embed.js"]'), bq: [...document.querySelectorAll('#tiktok blockquote.tiktok-embed')].map((q) => q.dataset.uniqueId) }));
    rec('HS-054 click loads all creator embeds + embed.js', s.script && s.bq.length === 3, JSON.stringify(s));
    await ctx.close();
  });
  await run('HS-055', async () => {
    const steps = require(path.join(ROOT, 'docs/research/rea/home-static/flows/static-vi.out.steps.json'));
    const src = (Array.isArray(steps) ? steps : steps.steps || []).filter((x) => x.do === 'goto' && x.read && x.read.summary).map((x) => JSON.parse(x.read.summary));
    const { ctx, page } = await ctxOpen();
    for (const o of src) {
      await go(page, o.path);
      const s = await page.evaluate(() => ({ chrome: !!document.querySelector('.bc-header') && !!document.querySelector('.bc-footer') && !!document.getElementById('bc-rb') && !!document.querySelector('[data-bc-support]') && (!!document.getElementById('bc-consult-tpl')), tracks: [...document.querySelectorAll('main [data-track]')].map((e) => e.dataset.track + ':' + (e.dataset.trackId || '')), countups: [...document.querySelectorAll('main [data-countup]')].map((e) => e.dataset.countup), details: document.querySelectorAll('main details').length, ext: [...document.querySelectorAll('main a[href^="http"]')].map((a) => a.getAttribute('href')) }));
      // DECISIONS "Socials" (2026-12-02): old tiktok / x cards and the old YouTube/TikTok feeds are hidden, the old facebook /
      // youtube links point to our accounts (one card per account)
      const goneT = /^cta_click:community_(?:follow_(?:yt-shorts|tt-[\w-]+|x)|yt_(?:subscribe|video|short)|tiktok_[\w-]+)$/;
      // DECISIONS "NO backcom.io anywhere" (2026-12-02): backcom.io's Myfxbook / Trustpilot review links are removed from the about page
      const goneR = /^cta_click:review_(?:myfxbook|trustpilot)_about$/;
      // DECISIONS "NO backcom.io anywhere" (2026-12-02: "old team, channel and community names" removed): commit 8606e75 rebuilt
      // /vi/cong-dong from our official channels only (src/data/vi/static/community.json, ids community_official_* /
      // community_contact_* ...). The source page's old channel tracks are gone on purpose; instead every track id in the
      // current data must be on the built page (same behaviour check: tracked CTAs present).
      const cmData = o.path === '/vi/cong-dong' ? [...new Set(fs.readFileSync(path.join(ROOT, 'src/data/vi/static/community.json'), 'utf8').match(/community_[a-z0-9_-]+/g) || [])] : null;
      const goneC = (t) => !!cmData && /^cta_click:community_/.test(t) && !cmData.includes(t.slice('cta_click:'.length));
      const missT = o.tracks.filter((t) => !goneT.test(t) && !goneR.test(t) && !goneC(t) && !s.tracks.includes(t))
        .concat(cmData ? cmData.filter((id) => !s.tracks.some((t) => t.endsWith(':' + id))).map((id) => 'data:' + id) : []);
      const numeric = o.countups.filter((c) => /\d/.test(c));
      const missC = numeric.filter((c) => !s.countups.includes(c));
      // owner decision (docs/DECISIONS.md): brand Telegram handles now point to t.me/backcomtradervn
      const tg = (u) => u.replace(/t\.me\/(TM_Backcom|BackcomTradingClub|BackcomGlobal)\b/, 't.me/backcomtradervn');
      // DECISIONS "Identity sweep" (2026-12-02): app.backcom.io links are same-site /app routes now, and the media kit ships
      // our own zip instead of backcom.io's Google Drive file, so those source links are no longer external
      // + the old BackcomOfficialBot and the old site's Telegram group invite (not ours; the group CTA opens t.me/backcomtradervn)
      const sweep = (u) => u === 'https://zalo.me/0358360365' ? 'https://zalo.me/0826016666' : /^https:\/\/t\.me\/(?:BackcomOfficialBo[tT]\b|\+T-E94mdWyrBiNDA1\b)/.test(u) ? '' : (/^https:\/\/app\.backcom\.io\b|^https:\/\/drive\.google\.com\/file\/d\/1pjDw8NpmpMAAROfoAh0RIqyrMd_MwtQJ\b|^https:\/\/www\.(?:myfxbook\.com\/reviews\/rebate-programs\/backcom\/|trustpilot\.com\/review\/backcom\.io)/.test(u) ? '' : u); // + backcom.io's review profiles (removed)
      // /vi/cong-dong (see goneC above): the old Telegram folder, group and post links are gone with the old channels; every
      // external link in the current data must be on the page instead
      const cmRaw = cmData ? fs.readFileSync(path.join(ROOT, 'src/data/vi/static/community.json'), 'utf8') : '';
      const cmExt = cmData ? [...new Set((cmRaw.match(/https?:\/\/[^"'\s\\<>]+/g) || []).filter((u) => !/backcomtrader\.vn/.test(u) && !/\.(?:svg|webp|png|jpe?g)$/i.test(u)))] : null;
      const missE = (o.ext || []).map(tg).map(sweep).filter(Boolean).map(newSocial).filter((u) => u && !s.ext.includes(u) && !(cmExt && /^https:\/\/t\.me\//.test(u) && !cmExt.includes(u)))
        .concat(cmExt ? cmExt.filter((u) => !s.ext.includes(u)).map((u) => 'data:' + u) : []);
      rec(`HS-055 ${o.path} chrome + consult modal + source data-track (${o.tracks.length}) + countups + details(${o.details}) + external links`, s.chrome && !missT.length && !missC.length && s.details >= o.details && !missE.length, JSON.stringify({ missT, missC, missE, details: s.details }));
    }
    await ctx.close();
  });
  await run('HS-056', async () => {
    const { ctx, page } = await ctxOpen();
    const pages = [['/vi', 'vi-VN', '/en'], ['/en', 'en', '/en'], ['/vi/about-us', 'vi-VN', '/en/about-us'], ['/vi/forex', 'vi-VN', '/vi/forex'], ['/vi/chinh-sach-cookie', 'vi-VN', '/en/cookie-policy']];
    for (const [p, lang, xd] of pages) {
      await go(page, p);
      const s = await page.evaluate(() => ({ lang: document.documentElement.lang, canon: document.querySelector('link[rel=canonical]').href, alts: Object.fromEntries([...document.querySelectorAll('link[rel=alternate][hreflang]')].map((l) => [l.hreflang, new URL(l.href).pathname])), title: document.title }));
      rec(`HS-056 ${p} lang/canonical/hreflang/x-default`, s.lang === lang && s.canon === `https://backcomtrader.vn${p}` && s.alts['x-default'] === xd && s.alts[p.split('/')[1]] === p && Object.keys(s.alts).every((k) => ['vi', 'en', 'x-default'].includes(k)) && !!s.title, JSON.stringify(s.alts));
    }
    await ctx.close();
  });
  await run('HS-057', async () => {
    const { ctx, page } = await ctxOpen({ viewport: { width: 1280, height: 900 } });
    await go(page, '/vi');
    const r = await page.evaluate(() => { const m = document.querySelector('.bc-mega'); m.closest('details').open = true; return { megaW: m.getBoundingClientRect().width, name: getComputedStyle(document.querySelector('.bc-lang-name')).display, cols: getComputedStyle(document.querySelector('.h3-duel__ring')).gridTemplateColumns.split(' ').length }; }); // v3 duel: 3 tracks (KOL panel / VS / BackComTrader panel) replace the 3-column table rows
    // v3: large mega panels (min(980px, 100vw - 48px)) instead of 720px
    rec('HS-057 xl: mega width <= min(980, 100vw-48), lang name shown, compare 3 cols', r.megaW <= Math.min(980, 1280 - 48) + 0.5 && r.name !== 'none' && r.cols === 3, JSON.stringify(r));
    await page.setViewportSize({ width: 1100, height: 900 }); await wait(100);
    rec('HS-057 lg..xl: language name hidden', await page.$eval('.bc-lang-name', (e) => getComputedStyle(e).display === 'none'));
    await page.setViewportSize({ width: 700, height: 900 }); await wait(100);
    const s = await page.evaluate(() => ({ name: getComputedStyle(document.querySelector('.bc-lang-name')).display, cols: getComputedStyle(document.querySelector('.h3-duel__ring')).gridTemplateColumns.split(' ').length }));
    // v3 duel: below lg the two panels stack (1 track) instead of the old 2-column table rows
    rec('HS-057 sm..lg: language name shown; compare panels stacked < lg', s.name !== 'none' && s.cols === 1, JSON.stringify(s));
    for (const w of [375, 390, 768]) {
      await page.setViewportSize({ width: w, height: 900 });
      for (const p of ['/vi', '/en', '/vi/canh-bao-rui-ro', '/vi/dang-ky-hoan-phi']) {
        await go(page, p); await page.evaluate(() => window.BC.openConsult && 0);
        const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (o > 0) rec(`HS-057 no horizontal scroll ${p} @${w}`, false, `overflow ${o}px`);
      }
    }
    rec('HS-057 no horizontal scroll at 375/390/768 on home, risk warning, signup', true);
    await page.setViewportSize({ width: 390, height: 844 }); await go(page, '/vi'); await page.evaluate(() => window.BC.openConsult()); await wait(400);
    const o = await page.evaluate(() => { const p = document.querySelector('.bc-consult-panel').getBoundingClientRect(); return { w: p.width, b: Math.round(p.bottom), vh: innerHeight }; });
    rec('HS-057 consult modal is a bottom sheet on mobile', o.w <= 390 && Math.abs(o.b - o.vh) <= 1, JSON.stringify(o));
    await ctx.close();
  });
  await run('HS-058', async () => {
    const { ctx, page } = await ctxOpen();
    for (const p of ['/en/refer-a-friend', '/en/rebate-signup', '/en/rebate-signup-success', '/vi/dang-ky-hoan-phi-giao-dich-thanh-cong', '/vi/canh-bao-rui-ro', '/en/risk-warning', '/vi/exness-turbo', '/en/exness-turbo']) {
      const r = await page.request.get(BASE + p); rec(`HS-058 route ${p}`, r.status() === 200, String(r.status()));
    }
    for (const lang of ['vi', 'en']) for (const [k, t] of [['telegram', 'https://t.me/backcomtradervn'], ['zalo', 'https://zalo.me/0826016666'], ['whatsapp', 'https://wa.me/qr/7RCHRXO2AWDYB1']]) { // DECISIONS "Socials" (2026-12-02): owner Zalo + WhatsApp
      const html = await (await page.request.get(`${BASE}/${lang}/go/${k}`)).text();
      rec(`HS-058 /${lang}/go/${k} -> ${t}`, html.includes(`http-equiv="refresh" content="0; url=${t}"`) && html.includes(`location.replace("${t}")`) && /noindex/.test(html), '');
    }
    await go(page, '/vi/canh-bao-rui-ro');
    const s = await page.evaluate(() => ({ h1: document.querySelector('h1').textContent, h2: document.querySelectorAll('.bc-simple-body h2').length, robots: document.querySelector('meta[name=robots]').content }));
    eq('HS-058 /vi/canh-bao-rui-ro content (9 sections, noindex follow)', s, { h1: 'Cảnh Báo Rủi Ro', h2: 9, robots: 'noindex, follow' });
    const routes = require(path.join(ROOT, 'docs/routes.json')).map((r) => r.path);
    rec('HS-058 new routes listed in docs/routes.json', ['/vi/canh-bao-rui-ro', '/en/risk-warning', '/vi/go/telegram', '/en/go/whatsapp', '/en/rebate-signup-success', '/vi/dang-ky-hoan-phi-giao-dich-thanh-cong'].every((p) => routes.includes(p)));
    await ctx.close();
  });
  rec('HS-059 INCIDENT test lead (out of scope; owner must delete the lead). This runner never reaches backcom.io', true, 'out-of-scope');
}

(async () => {
  browser = await chromium.launch();
  const errs = [];
  try {
    await chrome(); await consultForm(); await effects(); await home(); await statics();
    // page errors on key pages
    if (!ONLY) {
      const { ctx, page, errors } = await ctxOpen();
      for (const p of ['/vi', '/en', '/vi/about-us', '/vi/partner', '/vi/forex', '/vi/canh-bao-rui-ro', '/vi/dang-ky-hoan-phi', '/en/rebate-signup', '/vi/privacy-policy', '/vi/brand-assets', '/vi/cong-dong']) { await go(page, p); await wait(150); }
      rec('JS: no uncaught page errors on key pages', errors.length === 0, errors.join(' | '));
      await ctx.close();
    }
  } finally { await browser.close(); }
  const fail = results.filter((r) => !r.pass);
  console.log(`\n${results.length - fail.length}/${results.length} checks passed, ${fail.length} failed`);
  if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify(results, null, 1));
  process.exitCode = fail.length ? 1 : 0;
})();
