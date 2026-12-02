// parity-brokers: automated obligation check of the LOCAL rebuild (dist/) against the brokers REA ledger
// (docs/research/rea/brokers/LEDGER.md, test-vectors.json, endpoints.json). Builds nothing; serve dist first:
//   node scripts/serve.mjs 4322            (from the project root)
//   node parity-brokers.cjs [--base=http://localhost:4322] [--only=BRK-13,TV-012]   (from devtools/)
// Prints PASS/FAIL per obligation id. One headless chromium, closed at the end. Never touches backcom.io:
// every /api/* request is answered by page.route mocks or the local static server.
// DECISIONS "NO backcom.io anywhere" (owner 2026-12-02): the site origin in canonical / hreflang / feed expectations is https://backcomtrader.vn
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const RD = path.join(ROOT, 'docs/research/rea/brokers');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const BASE = arg('base', 'http://localhost:4322');
const ONLY = (arg('only', '') || '').split(',').filter(Boolean);
// BackComTrader re-skin (docs/DECISIONS.md 2026-12-01): the visible brand "Backcom.io" in the captured vectors is renamed
// to BackComTrader on the site, so expected strings go through the same brand rule (src/config/brand.mjs brandText):
// "Backcom.io" and product names become BackComTrader, the generic rebate word stays ("link Backcom Cao", "Backcom Exness").
// Logic and numbers are unchanged.
const { brandText } = require('../src/config/brand.mjs');
const brandDeep = (v) => (typeof v === 'string' ? brandText(v) : Array.isArray(v) ? v.map(brandDeep) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, brandDeep(x)])) : v);
const TV = brandDeep(JSON.parse(fs.readFileSync(path.join(RD, 'test-vectors.json'), 'utf8'))).vectors;
const tv = (id) => TV.find((v) => v.id === id);
const LINKS = JSON.parse(fs.readFileSync(path.join(RD, 'data/partner-links.json'), 'utf8'));
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/brokers.json'), 'utf8'));
// Exness partner codes (docs/DECISIONS.md, owner 2026-12-02): the source captures carry backcom.io's Exness link and code
// (go.backcom.io/exness..., one.toexness.com/a/backcomio, code "backcomio"); the site ships the owner's partner link
// https://one.toexness.com/a/bc1000 and code bc1000. backcom.io's Exness ad campaign (exness-1111 -> campaign=44806)
// belonged to the old partner account and is no longer applied. exnessOwn() maps the captured values to ours.
const EXNESS_SIGNUP = 'https://one.toexness.com/a/bc1000';
// XM / Vantage (DECISIONS "NO backcom.io anywhere"): go.backcom.io/xm|vantage[-cao] links are our /{lang}/go/<broker> pages now
// (PARTNER_GO in src/config/brand.mjs; the owner's XM / Vantage partner links are still pending, docs/PARTNER-CODES.md).
const goOwn = (o) => o.replace(/^https?:\/\/go\.backcom\.io\/(xm|vantage)(?:-cao)?(?![\w-])(?:\?[^\s"]*)?$/, (m, b) => `/${/utm_source=web-en/.test(m) ? 'en' : 'vi'}/go/${b}`);
const exnessOwn = (o) => (typeof o === 'string' ? (/^https?:\/\/(?:go\.backcom\.io\/exness(?![\w-])|one\.toexness\.com\/a\/backcomio)/.test(o) ? EXNESS_SIGNUP : o === 'backcomio' ? 'bc1000' : goOwn(o))
  : Array.isArray(o) ? o.map(exnessOwn) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [exnessOwn(k), exnessOwn(v)])) : o);
for (const v of TV) Object.assign(v, exnessOwn(v));
Object.assign(LINKS, exnessOwn(LINKS));
// Ratings task (docs/DECISIONS.md "Ratings": no self-scored ratings): the source's "BackComTrader Score" sort and the
// compare page's "Rating" column are gone. Hub default/tie-break ordering now uses the max rebate (forex) / total rebate
// (crypto), and the compare column is the licence count. The captured vectors TV-020..026 are adapted here: score labels
// and inputs are renamed, and the expected row orders for the affected sorts are re-derived from brokers.json with the
// comparators below (written independently of assets/js/pages/brokers.js). Filters, counts, selection, compare cards and
// the A–Z / fastest-payout orders stay exactly as captured.
(function ratingsOverlay() {
  const HUBL = { vi: { max: 'Hoàn tối đa', partnerOld: 'Đang xếp: đối tác ưu tiên trước, rồi theo Điểm BackComTrader', partner: 'Đang xếp: đối tác ưu tiên trước, rồi theo hoàn tối đa', scoreOld: 'Điểm BackComTrader', inOld: 'Điểm' },
    en: { max: 'Highest max rebate', partnerOld: 'Sorted by: priority partners first, then BackComTrader Score', partner: 'Sorted by: priority partners first, then highest max rebate', scoreOld: 'BackComTrader Score', inOld: 'Score' } };
  const amt = (g) => (g && g !== 'unknown' ? g.amount : -1);
  const byN = (a, b) => a.name.localeCompare(b.name, 'en');
  const fxCmp = (key, normal) => {
    const G = (e) => amt(normal ? e.goldN : e.gold), M = (e) => amt(normal ? e.maxN : e.max);
    const mx = (a, b) => M(b) - M(a) || G(b) - G(a) || byN(a, b);
    return { partner: (a, b) => (b.partner ? 1 : 0) - (a.partner ? 1 : 0) || mx(a, b), max: mx, gold: (a, b) => G(b) - G(a) || M(b) - M(a) || byN(a, b), dep: (a, b) => (a.dep ?? Infinity) - (b.dep ?? Infinity) || M(b) - M(a) || byN(a, b) }[key];
  };
  const cxCmp = (key) => ({ total: (a, b) => b.total - a.total || (b.joined || 0) - (a.joined || 0) || byN(a, b) }[key]);
  const ren = (s, L, isCx) => (typeof s === 'string' ? s.split(L.partnerOld).join(L.partner).split(L.scoreOld).join(isCx ? 'Highest rebate' : L.max) : s);
  const fixPressed = (o, L, isCx) => { if (o && o.pressed) o.pressed = o.pressed.map((g) => g.map((x) => ren(x, L, isCx))); if (o && o.footer) o.footer = ren(o.footer, L, isCx); };
  for (const v of TV) {
    if (/^(FxTable|CxTable) hub$/.test(v.feature) && /^\/(vi|en)\/(broker|exchange)$/.test(v.page)) {
      const lang = v.page.split('/')[1], isCx = v.feature === 'CxTable hub', L = HUBL[lang];
      const rows = isCx ? DATA.pages[v.page].islands.CxTable[0].rows : DATA.pages[v.page].islands.FxTable[0].rows;
      const resort = (names, key, normal) => { const cmp = isCx ? cxCmp(key) : fxCmp(key, normal); return cmp ? names.map((n) => rows.find((r) => r.name === n)).sort(cmp).map((r) => r.name) : names; };
      let key = isCx ? 'total' : 'partner', normal = false;
      const KEYS = isCx ? [[/^(Score|Highest)/, 'total'], [/^Fastest/, 'fast'], [/^A–Z/, 'az']] : [[/^(Điểm|Score|Hoàn tối đa|Highest max)/, 'max'], [/^(Hoàn vàng|Highest gold)/, 'gold'], [/^(Nạp thấp|Lowest)/, 'dep'], [/^A–Z/, 'az'], [/^(Đối tác|Priority)/, 'partner']];
      fixPressed(v.initial, L, isCx); if (v.initial.rows) v.initial.rows = resort(v.initial.rows, key, normal);
      for (const st of v.steps) {
        const s = st.input;
        if (s.sort) { if (s.sort === L.inOld) s.sort = isCx ? 'Highest' : L.max; const k = KEYS.find(([re]) => re.test(s.sort)); if (k) key = k[1]; }
        if (s.toggle) normal = !normal;
        fixPressed(st.expected, L, isCx);
        // rows, and the selected / disabled lists (read in row order), follow the new order
        if (key !== 'az' && key !== 'fast') for (const f of ['rows', 'selected', 'disabled']) if (Array.isArray(st.expected[f])) st.expected[f] = resort(st.expected[f], key, normal);
      }
    }
    if (v.feature === 'compare page table sort') {
      const lang = v.page.split('/')[1], P = DATA.pages[v.page].islands.SortTable.find((x) => x.rows);
      const lic = (name) => { const r = P.rows.find((x) => x.name === name); const b = DATA.brokers[String(r.id).split('/').pop()]; const h = (b.hub || {})[lang] || {}; const own = h.lic && h.lic.length ? h.lic : (b.i18n[lang].licenses || []); if (own.length) return own.length; /* else the sourced geo entity's regulator names (same fallback as src/pages/brokers licOf) */ let g = null; try { g = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/geo/entities', b.slug + '.json'), 'utf8')); } catch {} const reg = (((g || {}).fields || {}).regulators || {}).value; return Array.isArray(reg) ? new Set(reg.map((x) => String(x.name || '').replace(/\s*\(.*\)$/, '')).filter(Boolean)).size : 0; };
      const [o, n, O, N] = lang === 'vi' ? ['Đánh giá', 'Giấy phép', 'ĐÁNH GIÁ', 'GIẤY PHÉP'] : ['Rating', 'Licences', 'RATING', 'LICENCES'];
      const sub = (x) => (typeof x === 'string' ? x.split(o).join(n).split(O).join(N) : x);
      for (const st of v.steps) {
        if (st.input.click !== o) continue;
        st.input.click = n;
        const e = st.expected; e.caption = sub(e.caption); e.status = sub(e.status); e.ariaSort = (e.ariaSort || []).map(sub);
        // first click = high to low; rows without licence data last; ties keep the table's original order
        const base = v.initial.rows.slice();
        e.rows = base.slice().sort((a, b) => { const la = lic(a), lb = lic(b); if (!la || !lb) return !la === !lb ? 0 : !la ? 1 : -1; return lb - la; });
      }
    }
  }
})();
// Supported brokers (docs/DECISIONS.md "Supported brokers", owner 2026-12-02; switch: src/config/brokers.mjs SUPPORTED):
// only Exness, XM and Vantage are offered. Pages of hidden brokers and every exchange page are not built, so their vectors
// and page checks are skipped (printed as SKIP, not counted). The hub and compare vectors keep their flows, limited to the
// supported rows: expected row lists, counts, group labels and the monthly-calculator bars are re-derived from brokers.json
// for the supported rows; steps that click a hidden broker's row, or a quick-pick button the hub no longer shows (a pick
// with a single broker becomes a link), are dropped; the selection fields (selected / disabled / compare bar / cards) are
// re-derived by replaying the documented hub state machine (max 3 selected, others disabled at 3, pick = its brokers + open).
const SUPB = require('../src/config/brokers.mjs');
const pageHidden = (u) => SUPB.isHiddenPath(u);
const skipped = [];
const skip = (id, why) => { skipped.push(id); console.log(`SKIP  ${id}  (${why || 'page not built: docs/DECISIONS.md "Supported brokers"'})`); };
(function supportedOverlay() {
  const HL = {
    vi: { picked: 'Đã chọn', compare: 'So Sánh ({n})', hide: 'Ẩn So Sánh', clear: 'Bỏ Chọn', pick: (n) => `So Sánh ${n} Sàn` },
    en: { picked: 'Selected', compare: 'Compare ({n})', hide: 'Hide Comparison', clear: 'Clear', pick: (n) => `Compare ${n} Brokers` },
  };
  for (const v of TV) {
    if (v.feature === 'FxTable hub' && !pageHidden(v.page)) {
      const lang = v.page.split('/')[1], L = HL[lang];
      const all = DATA.pages[v.page].islands.FxTable[0].rows;
      const keep = all.filter((r) => SUPB.isSupported(r.slug));
      if (keep.length === all.length) continue;
      const names = new Set(keep.map((r) => r.name)), row = (n) => all.find((r) => r.name === n), N = keep.length;
      const [pinL, restL] = v.initial.groupLabels;
      // the hub's quick-pick buttons, computed over a row set: most licences, highest standard-spread gold rebate
      const lics = (rs) => { const m = Math.max(...rs.map((r) => (r.lic || []).length)); return rs.filter((r) => (r.lic || []).length === m); };
      const gN = (r) => { const g = r.goldN === undefined ? r.gold : r.goldN; return g && g !== 'unknown' ? g.amount : -1; };
      const golds = (rs) => { const m = Math.max(...rs.map(gN)); return rs.filter((r) => gN(r) === m); };
      const oldPick = (label) => { const n = Number((label.match(/\d+/) || [])[0]); return lics(all).length === n ? lics(keep) : golds(keep); };
      let sel = [], open = false;
      const order = (list) => keep.filter((r) => list.includes(r.name)).map((r) => r.name);
      const fix = (e) => {
        if (Array.isArray(e.rows)) e.rows = e.rows.filter((n) => names.has(n));
        if (typeof e.count === 'string') e.count = e.count.replace(/^\d+ (\/|of) \d+/, (m, sep) => `${e.rows.length} ${sep} ${N}`);
        if (Array.isArray(e.groupLabels) && e.groupLabels.length) e.groupLabels = [e.rows.some((n) => row(n).partner) && pinL, e.rows.some((n) => !row(n).partner) && restL].filter(Boolean);
        if (e.fxCalc && Array.isArray(e.fxCalc.rows)) {
          const rs = e.fxCalc.rows.filter((r) => keep.some((k) => r.text.startsWith(`${k.name} `)));
          const amt = (r) => { const m = r.text.match(/\$([\d,.]+)\//); return m ? Number(m[1].replace(/,/g, '')) : null; };
          const c = (rs[0] && amt(rs[0])) || 1;
          e.fxCalc.rows = rs.map((r, i) => ({ ...r, bar: amt(r) == null ? '0%' : `${Math.max(2, Math.round(amt(r) / c * 100))}%`, top: i === 0 }));
        }
        if ('selected' in e) e.selected = (e.rows || []).filter((n) => sel.includes(n));
        if ('disabled' in e) e.disabled = sel.length >= 3 ? (e.rows || []).filter((n) => !sel.includes(n)) : [];
        if ('cmpbar' in e) e.cmpbar = sel.length ? `${L.picked}: ${order(sel).join(', ')} ${open ? L.hide : L.compare.replace('{n}', sel.length)} ${L.clear}` : null;
        if ('cmpCards' in e) e.cmpCards = open && sel.length ? sel.length : 0;
      };
      fix(v.initial);
      const steps = [];
      for (const st of v.steps) {
        const s = st.input;
        if (s.select && !names.has(s.select)) continue; // that row is not on the page
        if (s.pick) { const list = oldPick(s.pick); if (list.length < 2) continue; s.pick = L.pick(list.length); sel = list.slice(0, 3).map((r) => r.name); open = true; }
        if (s.select) { sel = sel.includes(s.select) ? sel.filter((x) => x !== s.select) : sel.length >= 3 ? sel : [...sel, s.select]; if (!sel.length) open = false; }
        if (s.openCompare) open = sel.length ? !open : false;
        if (s.clear) { sel = []; open = false; }
        fix(st.expected);
        steps.push(st);
      }
      v.steps = steps;
    }
    if (v.feature === 'compare page table sort' && !pageHidden(v.page)) {
      const P = DATA.pages[v.page].islands.SortTable.find((x) => x.rows);
      const keep = P.rows.filter((r) => SUPB.isSupported(String(r.id).split('/').pop()));
      if (keep.length === P.rows.length) continue;
      const names = new Set(keep.map((r) => r.name));
      const cnt = new RegExp(`\\b${P.rows.length} (sàn|forex brokers)`);
      for (const e of [v.initial, ...v.steps.map((s) => s.expected)]) {
        if (Array.isArray(e.rows)) e.rows = e.rows.filter((n) => names.has(n));
        if (typeof e.caption === 'string') e.caption = e.caption.replace(cnt, (m, w) => `${keep.length} ${w}`);
      }
    }
  }
})();
const JS = fs.readFileSync(path.join(ROOT, 'assets/js/pages/brokers.js'), 'utf8');
const T = 8000;

const results = [];
function rec(id, pass, detail = '') {
  results.push({ id, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${id}${detail ? '  ' + detail : ''}`);
}
const want = (id) => !ONLY.length || ONLY.some((o) => id.startsWith(o));
const J = (v) => JSON.stringify(v);
function diff(a, b, p = '') { // first difference between expected a and actual b
  if (J(a) === J(b)) return null;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { if (a[k] === undefined) continue; const d = diff(a[k], b[k], p + '.' + k); if (d) return d; }
    return null;
  }
  return `${p}: expected ${J(a)} got ${J(b)}`;
}
const settle = (p, ms = 200) => p.waitForTimeout(ms);
async function setNative(loc, value) {
  await loc.evaluate((el, v) => {
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set;
    setter.call(el, String(v));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

// ---------------------------------------------------------------- network guard (BRK-80 / BRK-81)
const net = { offOrigin: [], apiCalls: [], interaction: [] };
let phase = 'load';
function guard(ctx) {
  ctx.on('request', (r) => {
    const u = r.url();
    if (/^data:|^blob:/.test(u)) return;
    if (/backcom\.io\/api|^https?:\/\/(www\.)?backcom\.io\//.test(u)) net.offOrigin.push(u);
    if (u.startsWith(BASE + '/api/')) net.apiCalls.push(`${r.method()} ${u.slice(BASE.length)}`);
    // Live broker data (owner 2026-12-02 "Admin must be able to edit these numbers and what is displayed"): every page load
    // reads GET /api/public/brokers once (assets/js/broker-live.js) to swap in the admin-edited rates and codes. It is a
    // page-load read, not a request caused by an interaction, so BRK-81 does not count it.
    if (phase === 'interact' && r.method() === 'GET' && /\/api\/public\/brokers$/.test(u)) return;
    if (phase === 'interact' && !(r.method() === 'POST' && /\/api\/(reviews|post-rating)$/.test(u)) && !(r.method() === 'GET' && /\/api\/post-rating\?path=/.test(u)) &&!/\.(css|js|svg|png|jpe?g|webp|avif|gif|woff2?|ico|mp4)(\?|$)/.test(u) && r.resourceType() !== 'document') net.interaction.push(`${r.method()} ${u}`);
  });
}
async function newCtx(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', ...opts });
  await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_turbo_bar_until', String(Date.now() + 864e5)); } catch {} });
  guard(ctx);
  return ctx;
}
async function open(page, url, sel) {
  phase = 'load';
  await page.goto(BASE + url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  if (sel) await page.locator(sel).first().waitFor({ state: 'attached', timeout: 15000 });
  await settle(page, 400);
  phase = 'interact';
}

// ---------------------------------------------------------------- readers (same as devtools/rea-brokers-measure.cjs)
async function fxRead(page) {
  return page.evaluate(() => {
    const r = document.querySelector('.bk4-calc');
    const q = (s) => r.querySelector(s);
    const txt = (e) => (e ? e.innerText.replace(/\s+/g, ' ').trim() : null);
    const seg = [...r.querySelectorAll('.bk4-seg-btn')];
    const picks = [...r.querySelectorAll('button[role=combobox]')];
    return {
      tierUi: seg.length ? 'segmented' : 'combobox',
      tier: seg.length ? txt(seg.find((b) => b.getAttribute('aria-pressed') === 'true')) : txt(picks[0]),
      symbol: txt(picks[picks.length - 1]),
      lotsInput: q('input.bk4-num')?.value,
      range: q('input[type=range]')?.value,
      rangeP: q('.bk4-rangewrap')?.style.getPropertyValue('--p'),
      bubble: txt(q('.bk4-bubble')),
      chips: [...r.querySelectorAll('.bk4-chip-btn')].map((b) => [txt(b), b.getAttribute('aria-pressed')]),
      month: txt(q('.bk4-big')),
      year: txt(q('.bk4-calc-out p.text-lead')) ?? txt(q('.bk4-calc-out .bk4-year')),
      formula: txt(q('.bk4-formula')),
      none: q('.bk4-big') ? null : txt(q('.bk4-calc-out p.text-body')) ?? txt(q('.bk4-calc-out .bk4-none')),
      cmp: [...r.querySelectorAll('.bk4-cmpbar')].map((b) => ({ text: txt(b), pressed: b.getAttribute('aria-pressed'), fill: b.querySelector('.bk4-fill')?.style.transform })),
      cta: q('a.bk2-cta') ? { href: q('a.bk2-cta').getAttribute('href'), target: q('a.bk2-cta').getAttribute('target'), rel: q('a.bk2-cta').getAttribute('rel'), text: txt(q('a.bk2-cta')) } : null,
    };
  });
}
async function fxOpts(page, which) {
  const picks = page.locator('.bk4-calc button[role=combobox]');
  const n = await picks.count();
  if (!n || (which === 'tier' && n < 2)) return null;
  await (which === 'tier' ? picks.first() : picks.last()).click({ timeout: T });
  await settle(page);
  const opts = await page.evaluate(() => [...document.querySelectorAll('.bk4-menu[data-open] .bk4-opt')].map((o) => ({ text: o.innerText.replace(/\s+/g, ' ').trim(), selected: o.getAttribute('aria-selected'), hot: o.querySelector('.bk4-opt-meta')?.classList.contains('is-hot') || false })));
  await page.keyboard.press('Escape');
  await settle(page);
  return opts;
}
async function fxPick(page, which, label) {
  const seg = page.locator('.bk4-calc .bk4-seg-btn');
  if (which === 'tier' && (await seg.count())) {
    await seg.filter({ hasText: label }).first().click({ timeout: T });
  } else {
    const picks = page.locator('.bk4-calc button[role=combobox]');
    await (which === 'tier' ? picks.first() : picks.last()).dispatchEvent('click');
    await settle(page, 150);
    await page.locator('.bk4-menu[data-open] .bk4-opt').filter({ hasText: label }).first().dispatchEvent('click');
  }
  await settle(page);
}
const fxPickOut = (o) => ({ tier: o.tier, symbol: o.symbol, lotsInput: o.lotsInput, range: o.range, rangeP: o.rangeP, bubble: o.bubble, month: o.month, year: o.year, formula: o.formula, none: o.none, chipsPressed: o.chips.filter((c) => c[1] === 'true').map((c) => c[0]), cmp: o.cmp.map((c) => ({ text: c.text.replace(/\s+/g, ' '), pressed: c.pressed === 'true', fill: c.fill })) });

async function cxRead(page) {
  return page.evaluate(() => {
    const r = document.querySelector('.bk4-calc');
    const txt = (e) => (e ? e.innerText.replace(/\s+/g, ' ').trim() : null);
    const nums = [...r.querySelectorAll('input.bk4-num')];
    const out = r.querySelector('.bk4-calc-out');
    return { volume: nums[0]?.value, rate: nums[1]?.value, chips: [...r.querySelectorAll('.bk4-chip-btn')].map((b) => [txt(b), b.getAttribute('aria-pressed')]), fees: txt(out.querySelector('p:first-child span:last-child')), result: txt(out.querySelector('.bk4-big')), lines: [...out.querySelectorAll('ul li')].map(txt) };
  });
}
async function hubRead(page) {
  return page.evaluate(() => {
    const txt = (e) => (e ? e.innerText.replace(/\s+/g, ' ').trim() : null);
    const bar = document.querySelector('.bkh-bar');
    const groups = [...bar.querySelectorAll('.bkh-chips')].map((g) => ({ label: txt(g.querySelector('span')), chips: [...g.querySelectorAll('button')].map((b) => [txt(b), b.getAttribute('aria-pressed')]) }));
    const table = document.querySelector('.bkh-table');
    return {
      count: txt(bar.querySelector('[aria-live]')),
      toggle: bar.querySelector('.bkh-toggle')?.getAttribute('aria-pressed') ?? null,
      groups,
      groupLabels: [...table.querySelectorAll('.bkh-group')].map(txt),
      rows: [...table.querySelectorAll('li.bkh-row')].map((li) => ({ name: txt(li.querySelector('[data-a=name] a')), sel: li.querySelector('.bkh-check')?.getAttribute('aria-pressed'), selDisabled: li.querySelector('.bkh-check')?.disabled || false, gold: txt(li.querySelector('[data-a=gold]')), total: txt(li.querySelector('[data-a=total]')), cta: li.querySelector('[data-a=act] a.bk2-cta')?.getAttribute('href') || null, existing: li.querySelector('[data-a=act] span a:last-child')?.getAttribute('href') || null })),
      empty: txt(table.querySelector('.border-dashed p')),
      footer: [...document.querySelectorAll('.bkh-table + div p')].map(txt),
      cmpbar: txt(document.querySelector('.bkh-cmpbar')),
      cmpCards: [...document.querySelectorAll('#hub-cmp dl')].map((dl) => txt(dl.parentElement)),
    };
  });
}
async function fxCalcRead(page) {
  return page.evaluate(() => {
    const txt = (e) => (e ? e.innerText.replace(/\s+/g, ' ').trim() : null);
    const box = [...document.querySelectorAll('div.rounded-3xl')].find((d) => d.querySelector('ol') && d.querySelector('.bk4-chip-btn') && !d.querySelector('#cx-vol'));
    if (!box) return null;
    return { chips: [...box.querySelectorAll('.bk4-chip-btn')].map((b) => [txt(b), b.getAttribute('aria-pressed')]), mode: txt(box.querySelector('.sm\\:ml-auto')) ?? txt(box.querySelector('[data-mode]')), rows: [...box.querySelectorAll('ol li')].map((li) => ({ text: txt(li), bar: li.querySelector('.bkh-track span')?.style.width, cls: li.querySelector('.bkh-track span')?.className })) };
  });
}
const hubPickOut = (x) => ({ count: x.count, toggle: x.toggle, groupLabels: x.groupLabels, pressed: x.groups.map((g) => g.chips.filter((c) => c[1] === 'true').map((c) => c[0])), rows: x.rows.map((r) => r.name), selected: x.rows.filter((r) => r.sel === 'true').map((r) => r.name), disabled: x.rows.filter((r) => r.selDisabled).map((r) => r.name), empty: x.empty, footer: x.footer[0], cmpbar: x.cmpbar, cmpCards: x.cmpCards.length, fxCalc: x.fxCalc ? { pressed: x.fxCalc.chips.filter((c) => c[1] === 'true').map((c) => c[0]), mode: x.fxCalc.mode, rows: x.fxCalc.rows.map((r) => ({ text: r.text, bar: r.bar, top: /is-top/.test(r.cls) })) } : undefined });
async function cxCalcRead(page) {
  return page.evaluate(() => {
    const txt = (e) => (e ? e.innerText.replace(/\s+/g, ' ').trim() : null);
    const vol = document.getElementById('cx-vol');
    const box = vol.closest('div.rounded-3xl');
    return { slider: vol.value, ariaValueText: vol.getAttribute('aria-valuetext'), out: txt(box.querySelector('output')), rates: [...box.querySelectorAll('.bk4-chip-btn')].map((b) => [txt(b), b.getAttribute('aria-pressed')]), dl: [...box.querySelectorAll('dl > div')].map(txt), rows: [...box.querySelectorAll('ol li')].map(txt) };
  });
}
async function cmpRead(page) {
  return page.evaluate(() => {
    const txt = (e) => (e ? e.innerText.replace(/\s+/g, ' ').trim() : null);
    const t = document.querySelector('section.bct-tool table');
    const ths = [...t.querySelectorAll('thead th')].map((th) => ({ text: txt(th), sort: th.getAttribute('aria-sort') }));
    return { caption: txt(t.querySelector('caption')), ariaSort: ths.filter((x) => x.sort).map((x) => `${x.text}:${x.sort}`), rows: [...t.querySelectorAll('tbody tr')].map((tr) => [...tr.querySelectorAll('td,th')].map(txt).filter(Boolean)[0]), status: txt(document.querySelector('section.bct-tool [role=status]')) };
  });
}

// ---------------------------------------------------------------- vector runners
async function runFxVector(page, v) {
  await open(page, v.page, '.bk4-calc');
  const fails = [];
  const init = await fxRead(page);
  let d = diff(v.initial, fxPickOut(init)); if (d) fails.push('initial' + d);
  if (v.cta) { d = diff(v.cta, init.cta); if (d) fails.push('cta' + d); }
  if (v.tierOptions) { const o = await fxOpts(page, 'tier').catch((e) => 'ERR ' + e.message.split('\n')[0]); d = diff(v.tierOptions, o); if (d) fails.push('tierOptions' + d); }
  if (v.symbolOptions) { const o = await fxOpts(page, 'symbol').catch((e) => 'ERR ' + e.message.split('\n')[0]); d = diff(v.symbolOptions, o); if (d) fails.push('symbolOptions' + d); }
  for (const [i, s] of v.steps.entries()) {
    const x = s.input;
    try {
      if (x.chip) await page.locator('.bk4-calc .bk4-chip-btn').filter({ hasText: new RegExp(`^${x.chip} `) }).first().click({ timeout: T });
      if (x.lots !== undefined) await page.locator('.bk4-calc input.bk4-num').first().fill(String(x.lots), { timeout: T });
      if (x.range !== undefined) await setNative(page.locator('.bk4-calc input[type=range]').first(), x.range);
      if (x.tier) await fxPick(page, 'tier', x.tier);
      if (x.symbol) await fxPick(page, 'symbol', x.symbol);
      if (x.cmp !== undefined) await page.locator('.bk4-calc .bk4-cmpbar').nth(x.cmp).click({ timeout: T });
      await settle(page, 150);
      d = diff(s.expected, fxPickOut(await fxRead(page))); if (d) fails.push(`step${i} ${J(x)}${d}`);
    } catch (e) { fails.push(`step${i} ${J(x)} ERR ${e.message.split('\n')[0]}`); }
  }
  return fails;
}
async function runCxVector(page, v) {
  await open(page, v.page, '.bk4-calc');
  const fails = [];
  let d = diff(v.initial, await cxRead(page)); if (d) fails.push('initial' + d);
  for (const [i, s] of v.steps.entries()) {
    const x = s.input;
    try {
      if (x.volChip) await page.locator('.bk4-calc .bk4-chip-btn').filter({ hasText: new RegExp(`^\\${x.volChip}$`) }).first().click({ timeout: T });
      if (x.rateChip) await page.locator('.bk4-calc .bk4-chip-btn').filter({ hasText: new RegExp(`^${x.rateChip.replace('.', '\\.')}%$`) }).first().click({ timeout: T });
      if (x.volume !== undefined) await page.locator('.bk4-calc input.bk4-num').nth(0).fill(String(x.volume), { timeout: T });
      if (x.rate !== undefined) await page.locator('.bk4-calc input.bk4-num').nth(1).fill(String(x.rate), { timeout: T });
      await settle(page, 150);
      d = diff(s.expected, await cxRead(page)); if (d) fails.push(`step${i} ${J(x)}${d}`);
    } catch (e) { fails.push(`step${i} ${J(x)} ERR ${e.message.split('\n')[0]}`); }
  }
  return fails;
}
async function runHubVector(page, v) {
  await open(page, v.page, '.bkh-bar');
  const fails = [];
  let d = diff(v.initial, hubPickOut(await hubRead(page))); if (d) fails.push('initial' + d);
  for (const [i, st] of v.steps.entries()) {
    const s = st.input;
    try {
      if (s.sort) await page.locator('.bkh-bar .bkh-chips').nth(0).locator('button').filter({ hasText: s.sort }).first().click({ timeout: T });
      if (s.filter) await page.locator('.bkh-bar .bkh-chips').nth(1).locator('button').filter({ hasText: s.filter }).first().click({ timeout: T });
      if (s.q !== undefined) await page.locator('.bkh-bar input.bkh-q').fill(s.q, { timeout: T });
      if (s.toggle) await page.locator('.bkh-bar .bkh-toggle').click({ timeout: T });
      if (s.select) await page.locator('li.bkh-row').filter({ has: page.locator(`[data-a=name] a:text-is("${s.select}")`) }).locator('.bkh-check').click({ timeout: T });
      if (s.openCompare) await page.locator('.bkh-cmpbar .bk2-cta').dispatchEvent('click');
      if (s.clear) await page.locator('.bkh-cmpbar button').last().dispatchEvent('click');
      if (s.reset) await page.locator('.bkh-table .border-dashed button').click({ timeout: T });
      if (s.pick) await page.locator('button', { hasText: s.pick }).first().click({ timeout: T });
      if (s.fxCalcChip) await page.locator('div.rounded-3xl:has(ol) .bk4-chip-btn').filter({ hasText: new RegExp(`^${s.fxCalcChip} `) }).first().click({ timeout: T });
      await settle(page, 200);
      const o = await hubRead(page);
      if (s.readFxCalc) o.fxCalc = await fxCalcRead(page);
      d = diff(st.expected, hubPickOut(o)); if (d) fails.push(`step${i} ${J(s)}${d}`);
    } catch (e) { fails.push(`step${i} ${J(s)} ERR ${e.message.split('\n')[0]}`); }
  }
  return fails;
}
async function runCxCalcVector(page, v) {
  await open(page, v.page, '#cx-vol');
  const fails = [];
  const c0 = await cxCalcRead(page); if (process.env.DEBUG) console.log(J(c0));
  let d = diff(v.initial, c0); if (d) fails.push("initial" + d);
  for (const [i, st] of v.steps.entries()) {
    const s = st.input;
    try {
      if (s.slider !== undefined) await setNative(page.locator('#cx-vol'), s.slider);
      if (s.rate) await page.locator('#cx-vol').locator('xpath=ancestor::div[contains(@class,"rounded-3xl")][1]').locator('.bk4-chip-btn').filter({ hasText: s.rate }).first().click({ timeout: T });
      await settle(page, 150);
      d = diff(st.expected, await cxCalcRead(page)); if (d) fails.push(`step${i} ${J(s)}${d}`);
    } catch (e) { fails.push(`step${i} ${J(s)} ERR ${e.message.split('\n')[0]}`); }
  }
  return fails;
}
async function runCmpVector(page, v) {
  await open(page, v.page, 'section.bct-tool table');
  const fails = [];
  const init = await cmpRead(page);
  let d = diff(v.initial, init); if (d) fails.push('initial' + d);
  for (const [i, st] of v.steps.entries()) {
    try {
      await page.locator('section.bct-tool thead th button').filter({ hasText: st.input.click }).first().click({ timeout: T });
      await settle(page, 150);
      d = diff(st.expected, await cmpRead(page)); if (d) fails.push(`step${i} ${J(st.input)}${d}`);
    } catch (e) { fails.push(`step${i} ERR ${e.message.split('\n')[0]}`); }
  }
  return fails;
}

// ---------------------------------------------------------------- pure functions, evaluated from the shipped brokers.js
function pureFns() {
  const grab = (name) => { const m = JS.match(new RegExp(`function ${name}\\(\\w\\) \\{[^\\n]*\\}`)); return m ? m[0] : null; };
  const src = ['money', 'num', 'money2', 'dollars', 'kfmt'].map(grab);
  const clampSrc = (JS.match(/function clamp\(v, a, b\) \{[^\n]*\}/) || [])[0];
  const fr = (JS.match(/var freqRank = function \(e\) \{[\s\S]*?\n    \};/) || [])[0];
  const tw = /from \+ \(to - from\) \* \(1 - Math\.pow\(1 - o, 3\)\)/.test(JS) && /ms \|\| 380/.test(JS);
  const fmtSrc = (JS.match(/function fmt\(tpl, o\) \{[^\n]*\}/) || [])[0];
  const cad = (JS.match(/var cadTxt = function \(p\) \{[^\n]*\};/) || [])[0];
  // eslint-disable-next-line no-new-func
  const f = new Function(`${src.join('\n')}\n${clampSrc}\n${fr}\n${fmtSrc}\nvar every='every {day}',days=['','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'],cad={instant:'Instant',hourly:'Hourly',daily:'Daily',weekly:'Weekly',monthly:'Monthly'};\n${cad}\nreturn {y:money,w:num,p:money2,x:dollars,k:kfmt,v:clamp,a:freqRank,u:cadTxt};`)();
  const run = (id, fn, conv = (x) => x) => {
    const v = tv(id);
    const bad = v.cases.filter((c) => { const inp = Array.isArray(c.input) ? c.input.map((z) => (z === 'NaN' ? NaN : z === 'Infinity' ? Infinity : z)) : c.input; const got = conv(Array.isArray(c.input) ? fn(...inp) : fn(inp)); return J(got) !== J(c.expected); });
    rec(`${v.obligation} ${id} ${v.function}`, !bad.length, bad.length ? `${bad.length}/${v.cases.length} wrong, e.g. ${J(bad[0])}` : `${v.cases.length} cases`);
  };
  run('TV-001', f.y); run('TV-002', f.w); run('TV-003', f.x); run('TV-004', f.p); run('TV-005', f.v);
  run('TV-006', (l) => `${100 * ((Math.min(Math.max(l, 1), 500) - 1) / 499)}%`);
  run('TV-007', f.k); run('TV-008', f.a, (x) => (x === Infinity ? 'Infinity' : x)); run('TV-009', f.u);
  rec('BRK-17 TV-010 easeOutCubic 380ms in shipped tween()', tw);
  // the slider formula is also checked through the UI (TV-012 rangeP); here make sure the shipped code uses it
  rec('BRK-13 slider --p formula in shipped code', /Math\.min\(Math\.max\([a-zA-Z.]+, 1\), 500\) - 1\) \/ 499/.test(JS));
}

// ---------------------------------------------------------------- page lists
// only pages that are built while the supported-brokers switch hides the others (docs/DECISIONS.md "Supported brokers" 2026-12-02)
const FX_PAGES = Object.keys(DATA.pages).filter((u) => DATA.pages[u].kind === 'forex' && !pageHidden(u));
const CX_PAGES = Object.keys(DATA.pages).filter((u) => DATA.pages[u].kind === 'crypto' && !pageHidden(u));
const DETAIL = [...FX_PAGES, ...CX_PAGES];
const SECTIONS = {
  '/vi/broker/exness': 'huong-dan hoan-phi tinh-hoan-phi tong-quan reviews dieu-kien tai-khoan dang-ky faq chi-tiet bat-dau san-khac ve-bai-danh-gia',
  '/vi/broker/xm': 'huong-dan hoan-phi tinh-hoan-phi tong-quan reviews dieu-kien tai-khoan dang-ky faq chi-tiet bat-dau san-khac ve-bai-danh-gia khuyen-mai',
  '/vi/broker/hfm': 'huong-dan hoan-phi tinh-hoan-phi tong-quan reviews dieu-kien tai-khoan dang-ky faq chi-tiet bat-dau san-khac ve-bai-danh-gia chon-link',
  '/vi/broker/vtmarkets': 'huong-dan hoan-phi tinh-hoan-phi chon-link',
  '/en/broker/exness': 'how-to rebates calculator overview reviews payout accounts sign-up faq guide get-started others about',
  '/en/exchange/okx': 'how-to existing-account notes calculator payout how-it-works overview guide others faq reviews about',
  '/en/exchange/binance': 'how-to existing-account calculator payout overview others faq reviews about',
};
for (const u of Object.keys(SECTIONS)) if (pageHidden(u)) delete SECTIONS[u]; // not built (supported brokers)

// ---------------------------------------------------------------- main
(async () => {
  const browser = await chromium.launch();
  try {
    if (want('BRK-4') || want('BRK-13') || want('BRK-17') || want('TV-00')) pureFns();
    let ctx = await newCtx(browser);
    let page = await ctx.newPage();

    // ---- UI vectors TV-012..TV-026
    for (const v of TV.filter((x) => x.kind === 'ui-flow' && /RebateCalc|hub|CxCalc|compare page/.test(x.feature))) {
      const id = `${v.obligation} ${v.id} ${v.feature} ${v.page}`;
      if (!want(v.id) && !want(v.obligation.split(',')[0])) continue;
      if (pageHidden(v.page)) { skip(id); continue; }
      const fn = v.feature === 'forex RebateCalc' ? runFxVector : v.feature === 'crypto RebateCalc' ? runCxVector : v.feature.startsWith('CxCalc') ? runCxCalcVector : /hub/.test(v.feature) ? runHubVector : runCmpVector;
      const fails = await fn(page, v).catch((e) => ['ERR ' + e.message.split('\n')[0]]);
      rec(id, !fails.length, fails.length ? `${fails.length} diffs: ${fails.slice(0, 3).join(' || ')}` : `${(v.steps || []).length} steps`);
    }

    // ---- BRK-01 / BRK-10 / BRK-11 / BRK-18 across every forex detail page
    if (want('BRK-1')) {
      const bad10 = [], bad11 = [], bad18 = [], bad01 = [];
      for (const u of FX_PAGES) {
        const P = DATA.pages[u].islands.RebateCalc[0];
        await open(page, u, '.bk4-calc');
        const r = await fxRead(page);
        const firstTier = P.tiers[0].label, xau = P.rows.find((x) => x.symbol === 'XAUUSD');
        if (r.tier !== firstTier || (xau && r.symbol !== xau.label)) bad10.push(`${u}: ${r.tier} / ${r.symbol}`);
        const seg = P.tiers.length <= 3 && P.tiers.every((t) => t.label.length <= 24);
        if ((r.tierUi === 'segmented') !== seg) bad11.push(`${u}: ${r.tierUi} expected ${seg ? 'segmented' : 'combobox'}`);
        const exp = LINKS.detailCta[u.slice(1).replace(/\//g, '_')];
        if (!r.cta || r.cta.href !== P.cta.href || r.cta.target !== P.cta.target || r.cta.rel !== P.cta.rel || (exp && r.cta.href !== exp)) bad18.push(`${u}: ${J(r.cta)}`);
        const foot = await page.evaluate(() => { const s = document.getElementById('hoan-phi') || document.getElementById('rebates'); return s ? s.innerText : ''; });
        // live tables (Exness) carry "Live … cập nhật hh:mm dd/mm/yyyy"; fixed-rate tables say "mức cố định" / "fixed rates"
        const srcFoot = (DATA.pages[u].body.match(/USD\/lot · [^<]{0,120}/) || [''])[0].replace(/&amp;/g, '&');
        if (!/USD\/lot/.test(foot) || !srcFoot || !foot.includes(srcFoot.trim().slice(0, 40))) bad01.push(`${u}: ${srcFoot.slice(0, 50)}`);
      }
      rec('BRK-01 rate table prerendered, USD/lot + the source footer (live+updated / fixed / estimate note) on all forex pages', !bad01.length, bad01.join(', '));
      rec('BRK-10 default tier = first tier, symbol = XAUUSD (20 forex pages)', !bad10.length, bad10.slice(0, 3).join(' | '));
      rec('BRK-11 segmented iff <=3 tiers and labels <=24 chars (20 forex pages)', !bad11.length, bad11.join(' | '));
      rec('BRK-18 calculator CTA href/target/rel = source (20 forex pages)', !bad18.length, bad18.slice(0, 2).join(' | '));
    }

    // ---- BRK-19 combobox keyboard
    if (want('BRK-19')) {
      await open(page, '/vi/broker/exness', '.bk4-calc');
      const pick = page.locator('.bk4-calc button[role=combobox]').first();
      const st = () => page.evaluate(() => { const m = document.querySelector('.bk4-menu[data-open]'); const act = m && m.querySelector('.bk4-opt[data-act]'); const b = document.querySelector('.bk4-calc button[role=combobox]'); return { open: !!m, act: act ? act.innerText.split('\n')[0].trim() : null, value: b.innerText.replace(/\s+/g, ' ').trim(), expanded: b.getAttribute('aria-expanded') }; });
      const log = [];
      await pick.focus(); await page.keyboard.press('ArrowDown'); await settle(page, 80); log.push(['open', await st()]);
      await page.keyboard.press('End'); await settle(page, 50); log.push(['end', await st()]);
      await page.keyboard.press('Home'); await settle(page, 50); log.push(['home', await st()]);
      await page.keyboard.press('ArrowDown'); await settle(page, 50); log.push(['down', await st()]);
      await page.keyboard.press('Enter'); await settle(page, 80); log.push(['enter', await st()]);
      await page.keyboard.press('Enter'); await settle(page, 80); log.push(['reopen', await st()]);
      await page.keyboard.press('Escape'); await settle(page, 80); log.push(['esc', await st()]);
      await page.keyboard.press('ArrowDown'); await page.keyboard.type('raw'); await settle(page, 80); log.push(['typeahead', await st()]);
      await page.keyboard.press('Tab'); await settle(page, 80); log.push(['tab', await st()]);
      await pick.click(); await settle(page, 80); await page.mouse.click(5, 5); await settle(page, 80); log.push(['outside', await st()]);
      const L = Object.fromEntries(log);
      const ok = L.open.open && L.end.act === 'Standard Cent' && L.home.act === 'Standard' && L.down.act === 'Pro' && !L.enter.open && L.enter.value === 'Pro' && L.reopen.open && !L.esc.open && L.typeahead.act === 'Raw Spread & Zero' && !L.tab.open && L.tab.value === 'Raw Spread & Zero' && !L.outside.open;
      rec('BRK-19 combobox keys: ArrowDown/Home/End/Enter/Escape/Tab/typeahead/outside', ok, ok ? '' : J(log));
      // flip-up when there is no room below
      await page.evaluate(() => { const b = document.querySelector('.bk4-calc button[role=combobox]'); window.scrollTo({ top: scrollY + b.getBoundingClientRect().bottom - innerHeight + 20, behavior: 'instant' }); });
      await settle(page, 100);
      await pick.dispatchEvent('click'); await settle(page, 100);
      const up = await page.evaluate(() => document.querySelector('.bk4-menu[data-open]')?.hasAttribute('data-up'));
      await page.keyboard.press('Escape');
      rec('BRK-19 menu flips up (data-up) near the viewport bottom', !!up);
    }

    // ---- BRK-37 hub row rendering details
    if (want('BRK-37')) {
      await open(page, '/vi/broker', '.bkh-bar');
      const r0 = await hubRead(page);
      const ex = r0.rows.find((r) => r.name === 'Exness');
      const okEx = ex.cta === LINKS.hub['vi:exness'].go.url && ex.existing === '/vi/broker/exness#da-co-tai-khoan';
      await page.locator('.bkh-bar .bkh-toggle').click(); await settle(page, 150);
      const vtOn = SUPB.isSupported('vtmarkets'); // hidden broker: its row is not on the hub (docs/DECISIONS.md "Supported brokers" 2026-12-02)
      const vt = (await hubRead(page)).rows.find((r) => r.name === 'VTMarkets');
      const vtg = await page.evaluate(() => [...document.querySelectorAll('li.bkh-row')].find((li) => /VTMarkets/.test(li.innerText))?.querySelector('[data-a=gold]')?.innerText.replace(/\s+/g, ' ').trim());
      const okVt = vtOn ? !!vt && vt.cta === '/vi/broker/vtmarkets#chon-link' && /Chưa xác nhận/.test(vtg || '') : !vt;
      await page.locator('.bkh-bar .bkh-toggle').click(); await settle(page, 150);
      const code = page.locator('li.bkh-row .bkh-code').first();
      await code.click(); await settle(page, 200);
      const done = await code.evaluate((b) => b.innerText + '|' + (b.querySelector('[aria-live]')?.textContent || '') + '|' + b.getAttribute('aria-label'));
      await settle(page, 1600);
      const back = await code.evaluate((b) => b.querySelector('[aria-live]')?.textContent || '');
      const hrefs = await page.evaluate(() => [...document.querySelectorAll('li.bkh-row [data-a=act] a.bk2-cta')].map((a) => [a.getAttribute('href'), a.getAttribute('target'), a.getAttribute('rel')]));
      const relOk = hrefs.every(([h, t, r]) => !/^https?:/.test(h) || (t === '_blank' && r === 'nofollow noopener sponsored'));
      rec('BRK-37 hub CTA / existing-account / unknown / VTMarkets #chon-link', okEx && okVt, okEx && okVt ? '' : J({ ex, vt, vtg }));
      rec('BRK-37 code chip copies, shows "Đã sao chép" for 1600ms', /Đã sao chép/.test(done) && back === '', J({ done, back }));
      rec('BRK-37 external hub CTAs target=_blank rel="nofollow noopener sponsored"', relOk);
    }

    // ---- BRK-02 VI exchange routes
    if (want('BRK-02') && pageHidden('/vi/exchange')) skip('BRK-02 /vi/exchange + /vi/exchange/<slug>');
    else if (want('BRK-02')) {
      await open(page, '/vi/exchange');
      const vi = await page.evaluate(() => ({ title: document.title, robots: document.querySelector('meta[name=robots]')?.content }));
      await page.goto(BASE + '/vi/exchange/okx', { waitUntil: 'load' }); await settle(page, 500);
      const redir = page.url();
      rec('BRK-02 /vi/exchange noindex,follow + VI title', /noindex/.test(vi.robots || '') && /follow/.test(vi.robots || '') && /Sàn Crypto/.test(vi.title), J(vi));
      rec('BRK-02 /vi/exchange/<slug> -> /en/exchange/<slug>', redir.endsWith('/en/exchange/okx'), redir);
    }

    // ---- BRK-03 page-local datasets
    if (want('BRK-03')) {
      await open(page, '/vi/so-sanh-hoan-phi-cac-san', 'section.bct-tool table');
      const cmpEx = await page.evaluate(() => [...document.querySelectorAll('section.bct-tool tbody tr')].find((tr) => /Exness/.test(tr.innerText))?.innerText.replace(/\s+/g, ' '));
      const scEx = /data-name="exness"[^>]*data-max="14\.4"/.test(DATA.pages['/vi/so-sanh-hoan-phi-cac-san'].body);
      await open(page, '/vi/broker', '.bkh-bar');
      const hubTxt = await page.evaluate(() => [...document.querySelectorAll('li.bkh-row')].find((li) => /Exness/.test(li.innerText))?.innerText.replace(/\s+/g, ' '));
      const sc = await (async () => { await open(page, '/vi/so-sanh-hoan-phi-cac-san', 'section.bct-tool table'); return page.evaluate(() => [...document.querySelectorAll('section.bct-tool tbody tr')].map((tr) => [tr.dataset.name, tr.dataset.max, tr.hasAttribute('data-score')])); })();
      // ratings task: the compare page's score snapshot is no longer rendered; its own max-rebate snapshot is (XM 18 vs hub $81)
      const scores = Object.fromEntries(sc.map((x) => [x[0], x[1]])), anyScore = sc.some((x) => x[2]);
      rec('BRK-03 compare page keeps its own snapshot (Exness max $14.4 vs hub $34; XM 18 vs hub $81; no score attribute)', /\$14\.4/.test(cmpEx || '') && scEx && /\$34/.test(hubTxt || '') && Number(scores.vantage) === 18 && Number(scores.xm) === 18 && !anyScore, J({ cmpEx, hubTxt, scores }));
    }

    // ---- BRK-60/61/63/64/65/67 detail shell on /vi/broker/exness
    if (want('BRK-6')) {
      const cctx = await newCtx(browser, { permissions: ['clipboard-read', 'clipboard-write'] });
      const p2 = await cctx.newPage();
      await open(p2, '/vi/broker/xm', '#bk2-cta');
      const copy = p2.locator('#bk2-cta [data-copy]').first();
      const lbl = () => copy.evaluate((e) => [e.querySelector('.bk2-copy-lbl span')?.textContent ?? e.innerText, e.classList.contains('is-done')]);
      const c0 = await lbl(); await copy.click(); await settle(p2, 200); const c1 = await lbl();
      const clip = await p2.evaluate(() => navigator.clipboard.readText().catch(() => null));
      await settle(p2, 1700); const c2 = await lbl();
      const e28 = tv('TV-028').expected;
      const got28 = { dataCopy: await copy.getAttribute('data-copy'), dataDone: await copy.getAttribute('data-done'), before: c0, after200ms: c1, clipboard: clip, after1900ms: c2 };
      const d28 = diff(e28, got28);
      rec('BRK-60 TV-028 copy button label/is-done/clipboard/1600ms', !d28, d28 || '');
      await cctx.close();

      await open(page, '/vi/broker/exness', '.bk2');
      const t0 = await page.evaluate(() => document.getElementById('bk2g2')?.checked);
      await page.locator('.bk2 [data-tab=bk2g2]').first().click();
      const t1 = await page.evaluate(() => document.getElementById('bk2g2')?.checked);
      rec('BRK-61 [data-tab] link checks #bk2g2 (CSS tab)', t0 === false && t1 === true, J({ t0, t1 }));
      const more = await page.evaluate(() => { const m = document.querySelector('.bk2 .bk2-more'); const b = m && m.querySelector('.bk2-more-body'); const inner = b && [...b.querySelectorAll('[id]')].find((x) => document.querySelector(`a[href="#${x.id}"]`)); return { has: !!m, checked: document.getElementById('bk2-more')?.checked, short: m?.classList.contains('is-short'), target: inner?.id || null }; });
      let moreOk = more.has && more.checked === false;
      if (more.target) { await page.evaluate((id) => document.querySelector(`a[href="#${id}"]`).click(), more.target); await settle(page, 200); moreOk = moreOk && (await page.evaluate(() => document.getElementById('bk2-more').checked)); }
      rec('BRK-63 read-more exists, auto-opens for in-body anchors', moreOk, J(more));
      const spy = await page.evaluate(async () => { const s = document.getElementById('faq'); s.scrollIntoView({ block: 'start' }); window.scrollBy(0, -window.innerHeight * 0.3); await new Promise((r) => setTimeout(r, 400)); return [...document.querySelectorAll('.bk2 [data-spy].is-on')].map((a) => a.dataset.spy); });
      rec('BRK-64 scroll-spy marks the visible section link .is-on', spy.length > 0, J(spy));
      const pct = await page.evaluate(() => [...document.querySelectorAll('.bk2 [data-read-pct]')].map((e) => e.textContent));
      const fill = await page.evaluate(() => document.querySelector('.bk2 [data-read-fill]')?.style.transform);
      rec('BRK-65 reading progress pct + scaleX fill update on scroll', pct.length > 0 && pct.every((x) => /^\d+%$/.test(x) && x !== '0%') && /scaleX\(0\.\d+|scaleX\(1\)/.test(fill || ''), J({ pct, fill }));
      await page.evaluate(() => document.querySelector('[data-slider]')?.scrollIntoView({ block: 'center' }));
      await settle(page, 200);
      const sl0 = await page.evaluate(() => { const t = document.querySelector('[data-acct-track]'); const s = t?.closest('[data-slider]'); return t ? { x: t.scrollLeft, prev: s.querySelector('[data-prev]')?.disabled, next: s.querySelector('[data-next]')?.disabled, nav: s.querySelector('[data-snav]')?.hidden, r: t.hasAttribute('data-r') } : null; });
      if (sl0 && !sl0.nav) { await page.locator('[data-slider] [data-next]').first().click(); await settle(page, 500); }
      const sl1 = await page.evaluate(() => { const t = document.querySelector('[data-acct-track]'); const s = t?.closest('[data-slider]'); return t ? { x: t.scrollLeft, prev: s.querySelector('[data-prev]')?.disabled, l: t.hasAttribute('data-l') } : null; });
      rec('BRK-67 account carousel: prev disabled at start, next scrolls, data-l/r', !!sl0 && sl0.prev === true && sl0.next === false && sl0.r && sl1.x > sl0.x && sl1.prev === false && sl1.l, J({ sl0, sl1 }));
      // template differences
      const missing = [];
      for (const [u, ids] of Object.entries(SECTIONS)) {
        await open(page, u, 'main');
        const m = await page.evaluate((list) => list.split(' ').filter((id) => !document.getElementById(id)), ids);
        if (m.length) missing.push(`${u}: ${m.join(',')}`);
      }
      const vt = pageHidden('/vi/broker/vtmarkets') ? null : await (async () => { await open(page, '/vi/broker/vtmarkets', 'main'); return page.evaluate(() => ({ faq: !!document.getElementById('faq'), more: !!document.querySelector('.bk2-more'), slider: !!document.querySelector('[data-slider]'), copies: document.querySelectorAll('.bk2 [data-copy]').length })); })();
      rec('BRK-45 template sections per page type', !missing.length, missing.join(' | '));
      if (!vt) skip('BRK-45 VTMarkets: no faq/carousel/read-more'); else rec('BRK-45 VTMarkets: no faq/carousel/read-more', !vt.faq && !vt.more && !vt.slider, J(vt));
      const noMbar = [];
      for (const u of DETAIL) { await page.goto(BASE + u, { waitUntil: 'domcontentloaded' }); if (!(await page.evaluate(() => !!document.getElementById('bk2-mbar') && !!document.querySelector('[data-read-pct]')))) noMbar.push(u); }
      rec('BRK-45 every detail page has #bk2-mbar + reading progress (29 pages)', !noMbar.length, noMbar.join(', '));
    }

    // ---- BRK-62 / BRK-66 / BRK-95 (TV-030) mobile
    if (want('BRK-62') || want('BRK-66') || want('BRK-95') || want('TV-030')) {
      const mctx = await newCtx(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
      const mp = await mctx.newPage();
      await open(mp, '/vi/broker/exness#da-co-tai-khoan', '.bk4-calc');
      await settle(mp, 800);
      const hash = await mp.evaluate(() => ({ bk2g1: document.getElementById('bk2g1')?.checked, bk2g2: document.getElementById('bk2g2')?.checked, guideTop: Math.round(document.getElementById('huong-dan').getBoundingClientRect().top) }));
      rec('BRK-62 TV-030 #da-co-tai-khoan checks bk2g2 and scrolls the guide to top', hash.bk2g2 === true && hash.bk2g1 === false && Math.abs(hash.guideTop) < 300, J(hash));
      const mbar0 = await mp.evaluate(() => { const b = document.getElementById('bk2-mbar'); return { exists: !!b, hidden: b?.hidden, htmlAttr: document.documentElement.hasAttribute('data-bk-mbar'), h: document.documentElement.style.getPropertyValue('--bk-mbar-h') }; });
      await mp.evaluate(() => document.getElementById('tinh-hoan-phi').scrollIntoView());
      await mp.mouse.wheel(0, 300); await settle(mp, 600);
      const mbar1 = await mp.evaluate(() => { const b = document.getElementById('bk2-mbar'); return { hidden: b?.hidden, htmlAttr: document.documentElement.hasAttribute('data-bk-mbar'), h: document.documentElement.style.getPropertyValue('--bk-mbar-h'), text: b?.innerText.replace(/\s+/g, ' ').trim().slice(0, 160) }; });
      const e30 = tv('TV-030').expected;
      rec('BRK-66 TV-030 mobile CTA bar visible + html[data-bk-mbar] + --bk-mbar-h', mbar0.exists && !mbar0.hidden && mbar0.htmlAttr && /^\d+px$/.test(mbar0.h) && !mbar1.hidden && mbar1.text === e30.mobileBarAfterScroll.text, J({ mbar0, mbar1 }));
      await mp.evaluate(() => document.getElementById('bk2-cta').scrollIntoView({ block: 'center' })); await settle(mp, 500);
      const mbar2 = await mp.evaluate(() => ({ hidden: document.getElementById('bk2-mbar').hidden, attr: document.documentElement.hasAttribute('data-bk-mbar') }));
      rec('BRK-66 bar hides while #bk2-cta is on screen', mbar2.hidden && !mbar2.attr, J(mbar2));
      const calc = await mp.evaluate(() => { const c = document.querySelector('.bk4-calc'); const cs = getComputedStyle(c); return { cols: cs.gridTemplateColumns.split(' ').length, w: Math.round(c.getBoundingClientRect().width) }; });
      const docW = await mp.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      await open(mp, '/vi/broker', '.bkh-bar'); await settle(mp, 300);
      const hub = await mp.evaluate(() => { const head = document.querySelector('.bkh-head'); const lbl = document.querySelector('.bkh-row .bkh-lbl'); return { headDisplay: head && getComputedStyle(head).display, rowLabelDisplay: lbl && getComputedStyle(lbl).display, docW: document.documentElement.scrollWidth }; });
      await open(mp, '/vi/so-sanh-hoan-phi-cac-san', 'section.bct-tool table');
      const cmp = await mp.evaluate(() => { const t = document.querySelector('section.bct-tool table'); const ths = [...t.querySelectorAll('thead th')]; return { minW: getComputedStyle(t).minWidth, hidden: ths.filter((th) => getComputedStyle(th).display === 'none').map((th) => th.innerText.trim()), scroller: getComputedStyle(t.parentElement).overflowX, docW: document.documentElement.scrollWidth }; });
      const overflow = [];
      for (const u of ['/en/exchange', '/en/broker/xm', '/en/exchange/okx', '/en/so-sanh-hoan-phi-cac-san'].filter((x) => !pageHidden(x))) { await mp.goto(BASE + u, { waitUntil: 'domcontentloaded' }); await settle(mp, 300); const w = await mp.evaluate(() => document.documentElement.scrollWidth); if (w > 390) overflow.push(`${u}:${w}`); }
      await mctx.close();
      rec('BRK-95 TV-030 calculator single column at 390 + no horizontal scroll', calc.cols === 1 && docW[0] <= docW[1], J({ calc, docW }));
      rec('BRK-95 TV-030 hub .bkh-head hidden at 390, row labels shown', hub.headDisplay === 'none' && hub.rowLabelDisplay === 'block' && hub.docW <= 390, J(hub));
      rec('BRK-95 compare table min-width 640 in scroller, freq+platform hidden <620', cmp.minW === '640px' && /auto|scroll/.test(cmp.scroller) && cmp.hidden.length === 2 && cmp.docW <= 390, J(cmp));
      rec('BRK-95 no horizontal scroll at 390 (exchange hub, xm, okx, EN compare)', !overflow.length, overflow.join(', '));
      await open(page, '/vi/broker', '.bkh-bar');
      const desk = await page.evaluate(() => getComputedStyle(document.querySelector('.bkh-head')).display);
      await page.setViewportSize({ width: 800, height: 900 });
      await open(page, '/vi/broker/exness', '.bk4-calc');
      const md = await page.evaluate(() => getComputedStyle(document.querySelector('.bk4-calc')).gridTemplateColumns.split(' ').length);
      await page.setViewportSize({ width: 1280, height: 900 });
      rec('BRK-95 hub head = grid on desktop, calculator 2 columns at md', desk === 'grid' && md === 2, J({ desk, md }));
    }

    // ---- BRK-17 count-up (TV-029), no reduced motion
    if (want('BRK-17') || want('TV-029')) {
      const actx = await newCtx(browser, { reducedMotion: 'no-preference' });
      const ap = await actx.newPage();
      await open(ap, '/vi/broker/exness', '.bk4-calc'); await settle(ap, 600);
      const s = await ap.evaluate(async () => {
        const big = () => document.querySelector('.bk4-calc .bk4-big'); // re-queried: the vanilla renderer may replace the node
        const chip = [...document.querySelectorAll('.bk4-calc .bk4-chip-btn')].find((b) => b.textContent.startsWith('200'));
        const out = []; const t0 = performance.now(); chip.click();
        await new Promise((res) => { const tick = () => { out.push([Math.round(performance.now() - t0), big().textContent]); if (performance.now() - t0 < 700) requestAnimationFrame(tick); else res(); }; requestAnimationFrame(tick); });
        return out;
      });
      await actx.close();
      const final = s[s.length - 1][1];
      const at = s.find((x) => x[1] === '$1,592');
      const distinct = new Set(s.map((x) => x[1])).size;
      rec('BRK-17 TV-029 count-up animates to $1,592 within ~400ms', final === '$1,592' && at && at[0] <= 480 && distinct >= 4, J({ distinct, reachedAt: at && at[0] }));
    }

    // ---- BRK-68 review form (all responses mocked; nothing leaves the machine)
    if (want('BRK-68') || want('BRK-80')) {
      await open(page, '/vi/broker/exness', '.bk2-rvform');
      const reqs = [];
      let mode = 404;
      await page.route('**/api/reviews', (route) => {
        const r = route.request(); reqs.push({ url: r.url(), method: r.method(), body: r.postDataJSON() });
        if (mode === 404) return route.fulfill({ status: 404, body: 'not found' });
        if (mode === 201) return route.fulfill({ status: 201, contentType: 'application/json', body: '{"success":true}' });
        if (mode === 429) return route.fulfill({ status: 429, body: '' });
        return route.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ success: false, errors: mode === 'fast' ? { fillMs: ['too_fast'] } : { captcha: ['missing'] } }) });
      });
      const f = page.locator('.bk2-rvform').first();
      const note = () => f.locator('.bk2-rvnote').innerText().catch(() => '');
      // too short a body is stopped by native validation (minlength=10, as on the source); two links pass the browser but
      // break the server rule (max 1 link) -> invalid message
      await f.locator('[name=author]').fill('Test'); await f.locator('[name=comment]').fill('see https://a.example and https://b.example');
      await f.locator('button[type=submit]').click(); await settle(page, 200);
      const nInvalid = await note();
      await page.waitForTimeout(3100);
      await f.locator('[name=comment]').fill('Một đánh giá thử nghiệm đủ dài để hợp lệ.');
      const submit = async (m) => { mode = m; await f.locator('button[type=submit]').evaluate((b) => { b.disabled = false; }); await f.locator('button[type=submit]').click(); await settle(page, 300); return note(); };
      const nFail = await submit(404);
      const nLimit = await submit(429);
      const nFast = await submit('fast');
      const nOk = await submit(201);
      const after = await f.evaluate((el) => ({ comment: el.querySelector('[name=comment]').value, disabled: el.querySelector('button[type=submit]').disabled }));
      const M = { invalid: 'Đánh giá chưa hợp lệ: tên 1–40 ký tự, nội dung 10–4000 ký tự, tối đa 1 đường dẫn.', fail: 'Chưa gửi được đánh giá. Vui lòng thử lại.', limit: 'Bạn đã gửi quá nhiều đánh giá. Vui lòng thử lại sau.', fast: 'Bạn gửi hơi nhanh — vui lòng đợi vài giây rồi gửi lại.', ok: 'Đã nhận đánh giá, đang chờ duyệt.' };
      const b0 = reqs[0] && reqs[0].body;
      const shape = b0 && b0.exchange === 'exness' && b0.authorName === 'Test' && b0.categoryRatings && b0.categoryRatings.management === 5 && typeof b0.fillMs === 'number' && b0.website === '';
      rec('BRK-68 review form messages invalid/fail/limit/fast/ok verbatim', nInvalid.startsWith(M.invalid) && nFail.startsWith(M.fail) && nLimit.startsWith(M.limit) && nFast.startsWith(M.fast) && nOk.startsWith(M.ok) && after.comment === '' && after.disabled, J({ nInvalid, nFail, nLimit, nFast, nOk, after }));
      rec('BRK-68 payload shape (exchange, authorName, body, categoryRatings, fillMs, website)', !!shape, J(b0));
      rec('BRK-80 review POST goes to same-origin relative /api/reviews', reqs.length > 0 && reqs.every((r) => r.url === BASE + '/api/reviews' && r.method === 'POST'), J(reqs.map((r) => r.url)));
      const fb = await f.evaluate((el) => !!el.querySelector('[data-rv-fallback] a[href]'));
      rec('BRK-80 offline fallback: review form offers a chat channel when no backend answers', fb);
      await page.unroute('**/api/reviews');
    }

    // ---- BRK-69 star rating
    if (want('BRK-69') || want('BRK-80')) {
      const rctx = await newCtx(browser);
      const rp = await rctx.newPage();
      const calls = [];
      await rp.route('**/api/post-rating**', (route) => {
        const r = route.request(); calls.push({ method: r.method(), url: r.url(), body: r.method() === 'POST' ? r.postDataJSON() : null });
        if (r.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true,"data":{"count":4,"sum":20}}' });
        return route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true,"data":{"count":5,"sum":24}}' });
      });
      await open(rp, '/vi/broker/exness', '.peek-rating'); await settle(rp, 400);
      const sum0 = await rp.evaluate(() => { const g = document.querySelector('.peek-rating'); return g.parentElement.parentElement.querySelector('[aria-live]')?.innerText.trim(); });
      await rp.locator('.peek-rating__star').nth(3).click(); await settle(rp, 400);
      const st = await rp.evaluate(() => ({ v: localStorage.getItem('bc_rate_/vi/broker/exness'), voter: localStorage.getItem('bc_voter'), checked: [...document.querySelectorAll('.peek-rating__star')].map((s) => s.getAttribute('aria-checked')), sum: document.querySelector('.peek-rating').parentElement.parentElement.querySelector('[aria-live]')?.innerText.trim() }));
      const post = calls.find((c) => c.method === 'POST');
      const get = calls.find((c) => c.method === 'GET');
      rec('BRK-69 initial summary 5.0/5 · 4 lượt from snapshot', /5\.0\/5 · 4 lượt/.test(sum0 || ''), sum0);
      rec('BRK-69 vote saves bc_rate_{id}, bc_voter (32 hex), POST {path,stars,voter}', st.v === '4' && /^[0-9a-f]{32}$/.test(st.voter || '') && post && post.body.path === '/vi/broker/exness' && post.body.stars === 4 && post.body.voter === st.voter && st.checked[3] === 'true', J({ st, post }));
      rec('BRK-69 live aggregate replaces snapshot after POST', /4\.8\/5 · 5 lượt/.test(st.sum || ''), st.sum);
      rec('BRK-80 rating GET on load = same-origin /api/post-rating?path=', !!get && get.url === `${BASE}/api/post-rating?path=${encodeURIComponent('/vi/broker/exness')}`, J(get));
      await rp.reload({ waitUntil: 'domcontentloaded' }); await settle(rp, 400);
      const keep = await rp.evaluate(() => [...document.querySelectorAll('.peek-rating__star')].map((s) => s.getAttribute('aria-checked'))[3]);
      await rp.locator('.peek-rating__star').nth(3).click(); await settle(rp, 200);
      const cleared = await rp.evaluate(() => localStorage.getItem('bc_rate_/vi/broker/exness'));
      rec('BRK-69 vote persists across reload; clicking it again clears the key', keep === 'true' && cleared === null, J({ keep, cleared }));
      await rp.unroute('**/api/post-rating**');
      // offline: no backend -> snapshot stays, no error thrown
      const errs = []; rp.on('pageerror', (e) => errs.push(e.message));
      await open(rp, '/vi/broker/exness', '.peek-rating'); await settle(rp, 400);
      const offline = await rp.evaluate(() => document.querySelector('.peek-rating').parentElement.parentElement.querySelector('[aria-live]')?.innerText.trim());
      rec('BRK-80 offline fallback: rating keeps the snapshot when /api is absent', /5\.0\/5 · 4 lượt/.test(offline || '') && !errs.length, J({ offline, errs }));
      await rctx.close();
    }

    // ---- BRK-70 partner link inventory
    if (want('BRK-70')) {
      const bad = [];
      for (const u of DETAIL) {
        const k = u.slice(1).replace(/\//g, '_');
        await page.goto(BASE + u, { waitUntil: 'domcontentloaded' });
        const info = await page.evaluate(() => ({ hrefs: [...document.querySelectorAll('main a[href*="go.backcom.io"], main a[href*="one.toexness.com"], main a[href^="/vi/go/"], main a[href^="/en/go/"]')].map((a) => [a.getAttribute('href'), a.getAttribute('rel') || '']), copies: [...document.querySelectorAll('main [data-copy]')].map((e) => e.dataset.copy) }));
        if (LINKS.detailCta[k] && !info.hrefs.some(([h]) => h === LINKS.detailCta[k])) bad.push(`${u}: missing ${LINKS.detailCta[k]}`);
        const relBad = info.hrefs.filter(([, r]) => !/sponsored/.test(r) || !/nofollow/.test(r));
        if (relBad.length) bad.push(`${u}: rel ${relBad[0][1]} on ${relBad[0][0]}`);
        const codes = (LINKS.copyCodes[k] || []).filter((c) => !info.copies.includes(c));
        if (codes.length) bad.push(`${u}: copy codes missing ${codes.join(',')}`);
      }
      for (const lang of ['vi', 'en']) {
        await open(page, `/${lang}/broker`, '.bkh-bar');
        const rows = await hubRead(page);
        for (const r of rows.rows) { const slug = Object.keys(LINKS.hub).find((k) => k.startsWith(lang + ':') && LINKS.hub[k].go && DATA.pages[`/${lang}/broker`].islands.FxTable[0].rows.find((x) => x.slug === k.split(':')[1] && x.name === r.name)); if (slug) { const g = LINKS.hub[slug].go; const exp = g.ext ? g.url : `/${lang}/broker/${slug.split(':')[1]}${g.url}`; if (r.cta !== exp) bad.push(`/${lang}/broker ${r.name}: ${r.cta} != ${exp}`); } }
      }
      rec('BRK-70 partner links, codes and rel=sponsored nofollow on every detail page + hubs', !bad.length, bad.slice(0, 4).join(' | '));
    }

    // ---- BRK-71 UTM attribution (TV-027) + BRK-72 click analytics
    if (want('BRK-71') || want('BRK-72') || want('TV-027')) {
      const uctx = await newCtx(browser);
      const up = await uctx.newPage();
      const v = tv('TV-027');
      const out = {};
      for (const c of v.cases.filter((x) => x.query)) {
        await open(up, '/vi/broker/exness' + c.query, '#bk2-cta'); await settle(up, 300);
        const ss = await up.evaluate(() => sessionStorage.getItem('bc_ad_src'));
        const a = up.locator('#bk2-cta a.bk2-cta').first();
        const before = await a.getAttribute('href'); await a.dispatchEvent('contextmenu'); const after = await a.getAttribute('href');
        const app = up.locator('a[href^="https://app.backcom.io"]').first();
        const appBefore = await app.getAttribute('href').catch(() => null); await app.dispatchEvent('contextmenu').catch(() => {}); const appAfter = await app.getAttribute('href').catch(() => null);
        const ssObj = ss ? JSON.parse(ss) : {}; const expObj = JSON.parse(c.sessionStorage_bc_ad_src); delete ssObj.luc; delete expObj.luc;
        out[c.label] = { ss: J(ssObj) === J(expObj), cta: before === c.cta.before && after === c.cta.after, app: !appBefore || (appAfter === c.appLink.after) };
        if (!out[c.label].cta || !out[c.label].ss || !out[c.label].app) out[c.label].got = { ssObj, before, after, appBefore, appAfter };
      }
      await open(up, '/vi/broker/xm', '#bk2-cta');
      const a2 = up.locator('#bk2-cta a.bk2-cta').first();
      const b2 = await a2.getAttribute('href'); await a2.dispatchEvent('contextmenu');
      const sec = v.cases.find((x) => x.label === 'secondPageNoUtm');
      out.secondPage = { cta: b2 === sec.cta.before && (await a2.getAttribute('href')) === sec.cta.after, ss: !!(await up.evaluate(() => sessionStorage.getItem('bc_ad_src'))) };
      const ok = Object.values(out).every((o) => Object.entries(o).every(([k, x]) => k === 'got' || x === true));
      rec('BRK-71 TV-027 UTM capture in sessionStorage bc_ad_src + exness-1111 rewrite + app link utm', ok, J(out));
      await up.evaluate(() => { window.dataLayer = []; document.addEventListener('click', (e) => { if (e.target.closest('a')) e.preventDefault(); }, true); });
      await up.locator('#bk2-cta a.bk2-cta').first().click({ modifiers: [] }).catch(() => {});
      await settle(up, 200);
      const dl = await up.evaluate(() => (window.dataLayer || []).map((x) => (x && x.event) || (x && x[1]) || null));
      rec('BRK-72 partner CTA click pushes broker_signup to dataLayer', dl.includes('broker_signup'), J(dl));
      await uctx.close();
    }

    // ---- BRK-90 no state persisted / written to the URL; BRK-81 no network on interaction
    if (want('BRK-90') || want('BRK-81')) {
      await open(page, '/vi/broker', '.bkh-bar');
      const keys0 = await page.evaluate(() => Object.keys(localStorage).sort());
      await page.locator('.bkh-bar .bkh-chips').nth(0).locator('button').filter({ hasText: 'A–Z' }).first().click();
      await page.locator('.bkh-bar .bkh-chips').nth(1).locator('button').filter({ hasText: 'FCA' }).first().click();
      await page.locator('.bkh-bar input.bkh-q').fill('ex');
      await page.locator('div.rounded-3xl:has(ol) .bk4-chip-btn').filter({ hasText: /^50 / }).first().click();
      const url1 = page.url();
      const keys1 = await page.evaluate(() => Object.keys(localStorage).sort());
      await page.reload({ waitUntil: 'domcontentloaded' }); await settle(page, 300);
      const r = hubPickOut(await hubRead(page));
      const ALLOWED = /^(bc-theme|bc_disc_v1|bc_riskbar_v1|bc_turbo_bar_until|bc_rate_.*|bc_voter)$/;
      // default count = every supported row (was '10 / 10 sàn'; docs/DECISIONS.md "Supported brokers" 2026-12-02)
      const HUB_COUNT_VI = ((n) => n + ' / ' + n + ' sàn')(DATA.pages['/vi/broker'].islands.FxTable[0].rows.filter((x) => SUPB.isSupported(x.slug)).length);
      rec('BRK-90 hub state not persisted: URL unchanged, no new storage keys, reload = defaults', url1 === BASE + '/vi/broker' && J(keys0) === J(keys1) && keys1.every((k) => ALLOWED.test(k)) && r.count === HUB_COUNT_VI && J(r.pressed) === J([['Đối tác ưu tiên'], []]), J({ url1, keys0, keys1, count: r.count, pressed: r.pressed }));
      await open(page, '/vi/broker/exness', '.bk4-calc');
      await page.locator('.bk4-calc .bk4-chip-btn').filter({ hasText: /^200 / }).first().click();
      await page.reload({ waitUntil: 'domcontentloaded' }); await settle(page, 300);
      const lots = await page.locator('.bk4-calc input.bk4-num').first().inputValue();
      rec('BRK-90 calculator resets to 10 lots on reload', lots === '10' && !page.url().includes('?'), lots);
      rec('BRK-81 no network request caused by any interaction (all flows above)', !net.interaction.length, net.interaction.slice(0, 5).join(', '));
      rec('BRK-80 no request ever reaches backcom.io (APIs are same-origin relative)', !net.offOrigin.length, net.offOrigin.slice(0, 3).join(', '));
    }

    // ---- SEO obligations (task 4), read from the built files in dist/ (what crawlers and src/lib/geo.mjs see)
    if (want('SEO')) {
      const bad = { selfScore: [], brand: [], rating: [], graph: [], type: [], offer: [], hreflang: [], recip: [], desc: [], skip: [], faq: [], canon: [] };
      const file = (u) => fs.readFileSync(path.join(ROOT, 'dist', u, 'index.html'), 'utf8');
      const hrefl = {};
      for (const u of Object.keys(DATA.pages).filter((x) => !pageHidden(x))) {
        const h = file(u);
        const lds = [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
        let g = []; try { g = JSON.parse(lds[0] || '{}')['@graph'] || []; } catch (e) { g = [{ '@type': 'PARSE-ERROR' }]; }
        const types = g.map((n) => [].concat(n['@type']).join('+'));
        const robots = (h.match(/<meta name="robots" content="([^"]*)"/) || [])[1] || '';
        const hl = Object.fromEntries([...h.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1], m[2].replace('https://backcomtrader.vn', '')]));
        hrefl[u] = hl;
        const canon = [...h.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map((m) => m[1]);
        if (lds.some((t) => /"@type":"(Review|AggregateRating|Rating)"|"review"|"aggregateRating"|reviewRating|ratingValue/.test(t))) bad.rating.push(u);
        // ratings task: no visible self-score outside real visitor input (peek-rating votes, review form, approved reviews)
        const vis = h.slice(h.indexOf('<main'), h.indexOf('</main>')).replace(/<div role="radiogroup"[^>]*class="peek-rating"[\s\S]*?<span class="x1prcki6"/g, '').replace(/<form class="bk2-rvform[\s\S]*?<\/form>/g, '').replace(/<ul class="x10feb99">[\s\S]*?<\/ul>/g, '');
        if (/★|>\/5<|Điểm BackComTrader|BackComTrader Score|data-score=|bk4-bar|bkh-score/.test(vis)) bad.selfScore.push(u);
        if (g.some((n) => n['@type'] === 'Brand')) bad.brand.push(u);
        if (lds.length !== 1) bad.graph.push(`${u}:${lds.length}`);
        if ((h.match(/<meta name="description"/g) || []).length !== 1) bad.desc.push(u);
        if (canon.length !== 1 || canon[0] !== 'https://backcomtrader.vn' + u) bad.canon.push(`${u}:${canon.join(',')}`);
        if (Object.keys(hl).some((k) => !['vi', 'en', 'x-default'].includes(k)) || Object.values(hl).some((v) => /^\/vi\/exchange/.test(v) && v !== u)) bad.hreflang.push(u);
        if (/noindex/.test(robots)) continue;
        const kind = DATA.pages[u].kind;
        if ((kind === 'forex' || kind === 'crypto') && (!types.includes('ItemPage') || !g.some((n) => /#rebate$/.test(n['@id'] || '') && (n.additionalProperty || []).some((p) => p.unitText)))) bad.offer.push(`${u}:${types.join(',')}`);
        if (/\/(broker|exchange)$/.test(u) && !types.includes('CollectionPage')) bad.type.push(`${u}:${types.join(',')}`);
        const main = h.slice(h.indexOf('<main'), h.indexOf('</main>'));
        const widgets = [...main.matchAll(/<[a-z]+[^>]*class="[^"]*(bk4-calc|bkh-bar|bk2-rvform)(?![-w])[^"]*"[^>]*>/g)].map((m) => m[0]);
        if (widgets.some((w) => !/data-md-skip/.test(w))) bad.skip.push(u);
        const faq = g.find((n) => n['@type'] === 'FAQPage');
        const text = main.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
        if (faq && faq.mainEntity.some((q) => !text.includes(q.name))) bad.faq.push(u);
      }
      for (const [u, hl] of Object.entries(hrefl)) for (const [l, v] of Object.entries(hl)) if (l !== 'x-default' && v !== u && hrefl[v] && hrefl[v][DATA.pages[u].lang] !== u) bad.recip.push(`${u}->${v}`);
      rec('RAT-1 no visible self-scored rating on any brokers page (votes/reviews from readers excepted)', !bad.selfScore.length, bad.selfScore.join(', '));
      rec('RAT-2 every broker/exchange entity is an Organization with a sourced url (no Brand fallback)', !bad.brand.length, bad.brand.join(', '));
      rec('SEO-1 no Review / Rating / AggregateRating in any brokers page JSON-LD', !bad.rating.length, bad.rating.join(', '));
      rec('SEO-2 exactly one JSON-LD @graph per page', !bad.graph.length, bad.graph.join(', '));
      rec('SEO-3 one meta description + one self canonical per page', !bad.desc.length && !bad.canon.length, [...bad.desc, ...bad.canon].join(', '));
      rec('SEO-4 hreflang only vi / en / x-default, never towards /vi/exchange/*', !bad.hreflang.length, bad.hreflang.join(', '));
      rec('SEO-4 hreflang reciprocal between VI and EN pairs', !bad.recip.length, bad.recip.join(', '));
      rec('SEO-5 detail pages = ItemPage + factual rebate Service (#rebate) with unit-tagged rates', !bad.offer.length, bad.offer.slice(0, 3).join(' | '));
      rec('SEO-6 hubs = CollectionPage', !bad.type.length, bad.type.join(' | '));
      rec('SEO-7 calculators / filter bars / review form marked data-md-skip', !bad.skip.length, bad.skip.slice(0, 4).join(', '));
      rec('SEO-8 FAQPage only holds questions visible on the page', !bad.faq.length, bad.faq.join(', '));
    }
    await ctx.close();
  } finally {
    await browser.close();
  }
  const fail = results.filter((r) => !r.pass);
  if (skipped.length) console.log(`${skipped.length} skipped (hidden by the supported-brokers switch)`);
  console.log(`\n${results.length - fail.length}/${results.length} obligations pass${fail.length ? '; failing: ' + fail.map((f) => f.id.split(' ')[0] + (f.id.split(' ')[1] && /^TV/.test(f.id.split(' ')[1]) ? '/' + f.id.split(' ')[1] : '')).join(', ') : ''}`);
  process.exit(fail.length ? 1 : 0);
})();
