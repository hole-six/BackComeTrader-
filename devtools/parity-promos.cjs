// Parity check for the promos area (T3) against docs/research/rea/promos/{LEDGER.md,test-vectors.json,endpoints.json}.
// Builds nothing: it loads the already-built dist pages from a local server and drives the real UI with Playwright.
//   node scripts/serve.mjs 4323            (from the project root, in another shell)
//   cd devtools && node parity-promos.cjs [base=http://localhost:4323] [--only=PROMO-05,TV-001]
// Prints one PASS/FAIL line per check (obligation id + vector id), then a per-obligation summary. Exit 1 on any FAIL.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..');
const RES = path.join(ROOT, 'docs/research/rea/promos');
const TV = require(path.join(RES, 'test-vectors.json')).vectors;
const EP = require(path.join(RES, 'endpoints.json'));
const OBL = require(path.join(RES, 'obligations.json'));
const routesJson = require(path.join(ROOT, 'docs/routes.json'));
const ROUTES = (Array.isArray(routesJson) ? routesJson : routesJson.routes).filter((r) => r.ticket && r.ticket.startsWith('T3')).map((r) => r.path);
const turboData = require(path.join(ROOT, 'src/data/promos/turbo.json'));
const board = require(path.join(ROOT, 'src/data/promos/turbo-leaderboard.json'));

const base = (process.argv.find((a) => /^https?:/.test(a)) || 'http://localhost:4323').replace(/\/$/, '');
const onlyArg = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
const ONLY = onlyArg ? onlyArg.split(',') : null;
const vec = (id) => TV.find((v) => v.id === id);

const results = []; // { obl, id, ok, msg }
function rec(obl, id, ok, msg) {
  results.push({ obl, id, ok: !!ok, msg });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${obl}${id ? ' ' + id : ''}  ${msg}`);
}
const want = (...ids) => !ONLY || ids.some((i) => ONLY.includes(i));
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

let browser;
// One context per scenario so storage/clock/permissions never leak. disc=true pre-accepts the T0 disclaimer + risk bar.
async function open(url, o = {}) {
  const ctx = await browser.newContext({
    viewport: o.vp || { width: 1440, height: 900 },
    reducedMotion: o.reduce ? 'reduce' : 'no-preference',
    permissions: o.clipboard === 'grant' ? ['clipboard-read', 'clipboard-write'] : [],
  });
  if (o.fixedTime) await ctx.clock.setFixedTime(new Date(o.fixedTime));
  await ctx.addInitScript(({ disc, clip, rb }) => {
    try { if (disc) localStorage.setItem('bc_disc_v1', String(Date.now())); if (rb) localStorage.setItem('bc_riskbar_v1', '1'); } catch (e) {}
    if (clip === 'reject' || clip === 'resolve' || clip === 'absent') {
      window.__clip = [];
      const fake = { writeText: (t) => { window.__clip.push(t); return clip === 'reject' ? Promise.reject(new DOMException('denied', 'NotAllowedError')) : Promise.resolve(); } };
      try { Object.defineProperty(Navigator.prototype, 'clipboard', { configurable: true, get: () => (clip === 'absent' ? undefined : fake) }); } catch (e) {}
      const ex = document.execCommand.bind(document);
      window.__exec = [];
      document.execCommand = (c, ...r) => { window.__exec.push(c); return c === 'copy' ? true : ex(c, ...r); };
    }
  }, { disc: o.disc !== false, clip: o.clip || null, rb: o.riskbar !== false });
  const page = await ctx.newPage();
  page.__errors = [];
  page.__reqs = [];
  page.on('pageerror', (e) => page.__errors.push(String(e)));
  page.on('request', (r) => page.__reqs.push({ url: r.url(), type: r.resourceType(), method: r.method() }));
  // never hit third parties from the parity run: answer YouTube / GA locally and record the request
  await ctx.route(/youtube(-nocookie)?\.com|google-analytics\.com|googletagmanager\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>stub</title>' }));
  if (url) await page.goto(base + url, { waitUntil: o.wait || 'load' });
  return page;
}
const close = (p) => p.context().close();
const txt = (p, sel) => p.locator(sel).first().innerText().then((s) => s.trim());

async function main() {
  browser = await chromium.launch();
  try {
    await routesExist();
    await topBar();
    await turboPure();
    await turboCalc();
    await turboRates();
    await turboCountdown();
    await turboGauge();
    await turboJoin();
    await turboCopy();
    await turboVideo();
    await turboBoard();
    await accordions();
    await luckyDraw();
    await lambo();
    await bonus();
    await okxAndEvents();
    await network();
    await disclaimer();
    await locale();
    await responsive();
    await seo();
  } finally { await browser.close(); }
  summary();
}

// ---------------------------------------------------------------- routes
async function routesExist() {
  if (!want('ROUTES', 'PROMO-34')) return;
  const p = await open(null);
  for (const r of ROUTES) {
    const res = await p.goto(base + r, { waitUntil: 'domcontentloaded' });
    rec('ROUTES', r, res.status() === 200 && (await p.locator('main#main').count()) === 1, `HTTP ${res.status()}`);
  }
  for (const r of ['/en/su-kien-san', '/en/bonus/xm-doi-ticket-nhan-backcash', '/en/bonus/v-race-season-1-event']) {
    const res = await p.goto(base + r, { waitUntil: 'domcontentloaded' });
    rec('PROMO-34', r, res.status() === 404, `VI-only program has no EN page (HTTP ${res.status()})`);
  }
  await close(p);
}

// ---------------------------------------------------------------- PROMO-01/02 top bar
async function topBar() {
  if (!want('PROMO-01', 'PROMO-02', 'TV-056', 'TV-057')) return;
  let p = await open(null);
  let allHave = true;
  for (const r of ROUTES) {
    await p.goto(base + r, { waitUntil: 'domcontentloaded' });
    const ok = await p.evaluate((lang) => { const b = document.getElementById('ldtb'); const a = b && b.querySelector('a.ldtb-link'); return !!(b && a && a.getAttribute('href') === `/${lang}/exness-turbo` && document.getElementById('ldtbClose')); }, r.split('/')[1]);
    if (!ok) { allHave = false; rec('PROMO-01', r, false, '#ldtb missing or wrong link'); }
  }
  rec('PROMO-01', 'all-pages', allHave, `#ldtb + a.ldtb-link[href=/{lang}/exness-turbo] + #ldtbClose on all ${ROUTES.length} promo pages`);
  await p.goto(base + '/vi/bonus', { waitUntil: 'load' });
  const t0 = await p.evaluate(() => Date.now());
  await p.click('#ldtbClose');
  const st = await p.evaluate(() => ({ off: document.documentElement.classList.contains('ldtb-off'), v: localStorage.getItem('bc_turbo_bar_until'), vis: getComputedStyle(document.getElementById('ldtb')).display }));
  const dv = Number(st.v) - t0;
  rec('PROMO-01', 'TV-056', st.off && st.vis === 'none' && typeof st.v === 'string' && dv >= 604800000 - 5000 && dv <= 604800000 + 5000, `close -> html.ldtb-off, bc_turbo_bar_until=now+${dv}ms`);
  await p.reload({ waitUntil: 'load' });
  const after = await p.evaluate(() => ({ off: document.documentElement.classList.contains('ldtb-off'), vis: getComputedStyle(document.getElementById('ldtb')).display, keys: Object.keys(localStorage) }));
  rec('PROMO-01', 'TV-056 reload', after.off && after.vis === 'none', 'bar stays hidden after reload');
  rec('PERSIST', 'keys', ['bc_disc_v1', 'bc_riskbar_v1', 'bc_turbo_bar_until'].every((k) => after.keys.includes(k)), `localStorage keys: ${after.keys.join(', ')}`);
  await close(p);
  p = await open('/vi/exness-turbo', { fixedTime: '2027-04-29T00:00:00Z' });
  rec('PROMO-01', 'TV-057', await p.evaluate(() => document.documentElement.classList.contains('ldtb-off')), 'after 2027-04-28T23:59:59Z the bar is hidden');
  await close(p);
  // PROMO-02 responsive
  for (const [w, exp] of [[1280, { txt: true, short: false, sep: true, go: true }], [800, { txt: false, short: true, sep: false, go: true }], [500, { txt: false, short: true, sep: false, go: false }]]) {
    p = await open('/vi/exness-turbo', { vp: { width: w, height: 800 } });
    const got = await p.evaluate(() => { const v = (s) => { const e = document.querySelector('#ldtb ' + s); return !!e && getComputedStyle(e).display !== 'none'; }; return { txt: v('.ldtb-txt'), short: v('.ldtb-short'), sep: v('.ldtb-sep'), go: v('.ldtb-go') }; });
    rec('PROMO-02', `${w}px`, eq(got, exp), `visible ${JSON.stringify(got)}`);
    await close(p);
  }
  p = await open('/vi/exness-turbo', { reduce: true });
  const sweep = await p.evaluate(() => getComputedStyle(document.getElementById('ldtb'), '::before').display);
  rec('PROMO-02', 'reduced-motion', sweep === 'none', `::before sweep display=${sweep} under prefers-reduced-motion`);
  await close(p);
}

// ---------------------------------------------------------------- PROMO-03/04 pure functions (window.BCTurbo = verbatim module 46519)
async function turboPure() {
  if (!want('PROMO-03', 'PROMO-04')) return;
  const p = await open('/vi/exness-turbo');
  const has = await p.evaluate(() => !!(window.BCTurbo && BCTurbo.turboTierFor && BCTurbo.turboBonus && BCTurbo.usd && BCTurbo.turboEstimate));
  rec('PROMO-03', 'api', has, 'window.BCTurbo exposes turboTierFor/turboBonus/turboEstimate/usd');
  if (has) {
    for (const v of TV.filter((x) => x.feature === 'turbo.tierFor+bonus')) {
      const s = v.inputs.holdSeconds === 'NaN' ? NaN : v.inputs.holdSeconds;
      const got = await p.evaluate(([s, r]) => { const t = BCTurbo.turboTierFor(s); return { tier: t ? { maxSeconds: t.maxSeconds, pct: t.pct } : null, txt: BCTurbo.usd(BCTurbo.turboBonus(r, s)) }; }, [s, v.inputs.rate]);
      rec('PROMO-03', v.id, eq(got.tier, v.expected.tier) && got.txt === v.expected.bonusUsdText, `hold ${v.inputs.holdSeconds}s -> ${JSON.stringify(got.tier)} ${got.txt}`);
    }
    for (const v of TV.filter((x) => x.feature === 'turbo.usd')) {
      const got = await p.evaluate((n) => BCTurbo.usd(n), v.inputs.value);
      rec('PROMO-04', v.id, got === v.expected.text, `usd(${v.inputs.value}) = ${got}`);
    }
    const e = await p.evaluate(() => BCTurbo.turboEstimate(-5, 7.96, 5));
    rec('PROMO-04', 'clamp', e.rebate === 0 && e.bonus === 0 && e.total === 0, 'turboEstimate clamps negative lots to 0');
  }
  await close(p);
}

// ---------------------------------------------------------------- PROMO-05 calculator, TV-001..011 through the real UI
async function turboCalc() {
  if (!want('PROMO-05')) return;
  for (const lang of ['vi', 'en']) {
    const p = await open(`/${lang}/exness-turbo`);
    const slider = p.locator('#tb-lots');
    const attrs = await slider.evaluate((e) => ({ type: e.type, min: e.min, max: e.max, step: e.step, value: e.value, out: document.querySelector('output[for=tb-lots]') && document.querySelector('output[for=tb-lots]').textContent.trim() }));
    rec('PROMO-05', `${lang} slider`, attrs.type === 'range' && attrs.min === '1' && attrs.max === '300' && attrs.step === '1' && attrs.value === '20' && attrs.out === (lang === 'vi' ? '20 lot' : '20 lots'), JSON.stringify(attrs));
    const live = await p.locator('[data-turbo-calc] [aria-live=polite]').count();
    rec('PROMO-05', `${lang} aria-live`, live === 1, 'result card aria-live=polite');
    const def = await p.evaluate(() => ({ acct: [...document.querySelectorAll('[data-acct]')].map((b) => b.getAttribute('aria-pressed')), tier: [...document.querySelectorAll('[data-tier]')].map((b) => b.getAttribute('aria-pressed')), tierLbl: [...document.querySelectorAll('[data-tier] .tb-opt__t')].map((b) => b.textContent.trim()) }));
    rec('PROMO-05', `${lang} defaults`, eq(def.acct, ['true', 'false', 'false']) && def.tier[0] === 'true' && eq(def.tierLbl, ['≤ 60s', '61–120s', '121–180s', '181–240s', '241–300s']), JSON.stringify(def));
    for (const v of TV.filter((x) => x.feature === 'turbo.calculator')) {
      await slider.fill(String(v.inputs.lots));
      await p.click(`[data-acct="${v.inputs.account}"]`);
      await p.click(`[data-tier="${v.inputs.tierIndex}"]`);
      const got = await p.evaluate(() => ({ rebate: document.querySelector('[data-rebate]').textContent.trim(), bonus: document.querySelector('[data-bonus]').parentElement.textContent.replace(/\s+/g, ' ').trim(), total: document.querySelector('[data-total]').textContent.trim(), slider: document.querySelector('#tb-lots').value, out: document.querySelector('output[for=tb-lots]').textContent.trim(), pct: document.querySelector('[data-pct-out]').textContent.trim() }));
      const exp = v.expected;
      const bonusExp = lang === 'vi' ? exp.bonusText.replace('/ month', '/ tháng') : exp.bonusText.replace('/ tháng', '/ month');
      const ok = got.rebate === exp.rebateText && got.bonus === bonusExp && got.total === exp.totalText && got.slider === exp.sliderValue && got.out === (lang === 'vi' ? `${v.inputs.lots} lot` : `${v.inputs.lots} lots`) && got.pct === exp.pctText;
      rec('PROMO-05', `${v.id} (${lang}${v.page.startsWith('/' + lang) ? '' : ', cross-locale'})`, ok, `${v.inputs.lots} ${v.inputs.account} t${v.inputs.tierIndex} -> ${got.rebate} | ${got.bonus} | ${got.total} | ${got.out} | ${got.pct}`);
    }
    await close(p);
  }
  // layout: 2 columns at >=1024, 1 column below
  for (const [w, cols] of [[1280, 2], [800, 1]]) {
    const p = await open('/vi/exness-turbo', { vp: { width: w, height: 900 } });
    const n = await p.evaluate(() => getComputedStyle(document.querySelector('[data-turbo-calc]')).gridTemplateColumns.split(' ').filter(Boolean).length);
    rec('PROMO-05', `layout ${w}px`, n === cols, `calculator grid columns = ${n}`);
    await close(p);
  }
}

// ---------------------------------------------------------------- PROMO-06 rates snapshot
async function turboRates() {
  if (!want('PROMO-06')) return;
  for (const lang of ['vi', 'en']) {
    const p = await open(`/${lang}/exness-turbo`);
    const r = turboData[lang].calcProps.rates;
    const got = await p.evaluate(() => ({ subs: [...document.querySelectorAll('[data-acct] .tb-opt__s')].map((e) => e.textContent.trim()), note: document.querySelector('.tb-calc__note').textContent }));
    const usd = (n) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const okSubs = eq(got.subs, [r.std, r.pro, r.raw].map((x) => `${usd(x)} / lot`));
    rec('PROMO-06', `${lang} rates`, okSubs && got.note.includes(r.liveAt), `buttons ${got.subs.join(' | ')}; note has liveAt "${r.liveAt}"`);
    const fmt = lang === 'vi' ? /^\d{2}:\d{2} \d{2}\/\d{2}\/\d{4}$/ : /^\d{2}:\d{2} UTC, \d{1,2} [A-Z][a-z]{2} \d{4}$/;
    rec('PROMO-06', `${lang} liveAt format`, fmt.test(r.liveAt), `liveAt "${r.liveAt}" (VI VN time HH:MM DD/MM/YYYY, EN "HH:MM UTC, D Mon YYYY")`);
    await close(p);
  }
}

// ---------------------------------------------------------------- PROMO-07 countdown (fixed clock)
async function turboCountdown() {
  if (!want('PROMO-07')) return;
  // SSR / no-JS state
  const raw = await (await fetch(base + '/vi/exness-turbo')).text();
  const boxes = [...raw.matchAll(/data-cd-v="\d">([^<]*)</g)].map((m) => m[1]);
  rec('PROMO-07', 'ssr', boxes.length === 4 && boxes.every((b) => b === '--') && /role="timer"/.test(raw), `no-JS boxes ${boxes.join(',')} + role=timer`);
  for (const v of TV.filter((x) => x.feature === 'turbo.countdown')) {
    for (const lang of ['vi', 'en']) {
      const p = await open(`/${lang}/exness-turbo`, { fixedTime: v.inputs.nowUtc });
      await p.waitForTimeout(150);
      const got = await p.evaluate(() => {
        const cd = document.querySelector('[data-turbo-cd]'); const end = document.querySelector('[data-cd-end]');
        return { hidden: cd.hidden || getComputedStyle(cd).display === 'none', lbl: cd.querySelector('[data-cd-lbl]').textContent.trim(), v: [...cd.querySelectorAll('[data-cd-v]')].map((e) => e.textContent), end: end && !end.hidden ? end.textContent.trim() : null };
      });
      const exp = v.expected; const label = lang === 'vi' ? exp.labelVi : exp.labelEn;
      let ok;
      if (exp.state === 'ended') ok = got.hidden && got.end && got.end.startsWith(label);
      else ok = !got.hidden && got.lbl === label && eq(got.v, exp.parts_d_h_m_s.map((n) => String(n).padStart(2, '0')));
      rec('PROMO-07', `${v.id} ${lang}`, ok, `${v.inputs.nowUtc} -> "${got.lbl || got.end}" ${got.v.join(':')}`);
      await close(p);
    }
  }
  // ticks every second
  const p = await open('/vi/exness-turbo');
  const a = await p.evaluate(() => [...document.querySelectorAll('[data-cd-v]')].map((e) => e.textContent).join(':'));
  await p.waitForTimeout(2100);
  const b = await p.evaluate(() => [...document.querySelectorAll('[data-cd-v]')].map((e) => e.textContent).join(':'));
  rec('PROMO-07', 'tick', a !== b, `1 s interval ${a} -> ${b}`);
  await close(p);
}

// ---------------------------------------------------------------- PROMO-08/09 gauge
async function needleSeconds(p) {
  return p.evaluate(() => { const n = document.querySelector('[data-needle]'); const x = +n.getAttribute('x2') - 130, y = +n.getAttribute('y2') - 124; let a = Math.atan2(y, x) * 180 / Math.PI; if (a < 0) a += 360; if (a < 150) a += 360; return (a - 150) * 360 / 240; });
}
async function turboGauge() {
  if (!want('PROMO-08', 'PROMO-09')) return;
  let p = await open('/vi/exness-turbo', { reduce: true });
  const geo = await p.evaluate(() => { const s = document.querySelector('[data-turbo-gauge] svg'); return { vb: s.getAttribute('viewBox'), arcs: s.querySelectorAll('path[data-s0]').length, ticks: s.querySelectorAll('line:not([data-needle])').length, labels: [...s.querySelectorAll('text')].map((t) => t.textContent), red: [...s.querySelectorAll('path[data-s0]')].filter((x) => x.getAttribute('data-arc-tier') === '-1').length }; });
  rec('PROMO-08', 'geometry', geo.vb === '0 0 260 186' && geo.arcs === 36 && geo.ticks === 37 && eq(geo.labels, ['60', '120', '180', '240', '300']) && geo.red === 6, JSON.stringify(geo));
  for (const lang of ['vi', 'en']) {
    if (lang === 'en') { await close(p); p = await open('/en/exness-turbo', { reduce: true }); }
    const labels = await p.evaluate(() => ({ gears: [...document.querySelectorAll('[data-gear] .tb-gear__l')].map((e) => e.textContent.trim()), group: document.querySelector('.tb-gears').getAttribute('aria-label') }));
    rec('PROMO-08', `${lang} gear labels`, eq(labels.gears, lang === 'vi' ? ['Phút 1', 'Phút 2', 'Phút 3', 'Phút 4', 'Phút 5'] : ['Min 1', 'Min 2', 'Min 3', 'Min 4', 'Min 5']) && labels.group === (lang === 'vi' ? 'Chọn phút đóng lệnh' : 'Pick the minute you close in'), JSON.stringify(labels));
    for (const v of TV.filter((x) => x.feature === 'turbo.gauge.gear' && x.page.startsWith('/' + lang))) {
      await p.click(`[data-gear="${v.inputs.gearIndex}"]`);
      await p.waitForTimeout(50);
      const got = await p.evaluate(() => ({ pressed: [...document.querySelectorAll('[data-gear]')].findIndex((b) => b.getAttribute('aria-pressed') === 'true'), pct: document.querySelector('[data-pct]').textContent.trim(), ex: document.querySelector('[data-example-out]').textContent.trim(), bars: document.querySelectorAll('[data-bars] .is-on').length, wash: +document.querySelector('[data-wash]').style.opacity, live: document.querySelector('[data-turbo-gauge] [data-live]').textContent.trim() }));
      const s = await needleSeconds(p);
      const exp = v.expected; const pctN = +exp.centerPct.replace(/\D/g, '');
      const ok = got.pressed === exp.pressedButtonIndex && got.pct === exp.centerPct && got.ex === exp.exampleText && Math.abs(s - exp.needleTargetSeconds) < 0.6 && got.bars === pctN && Math.abs(got.wash - pctN / 5) < 1e-6 && got.live.includes(`+${pctN}%`);
      rec('PROMO-08', v.id, ok, `gear ${v.inputs.gearIndex}: needle ${s.toFixed(1)}s pct ${got.pct} bars ${got.bars} wash ${got.wash} "${got.ex}"`);
    }
  }
  // arc opacity formula at 270 s (gear 5): lit k < 27
  const arcsOk = await p.evaluate(() => { const O = [1, 0.8, 0.62, 0.46, 0.32]; return [...document.querySelectorAll('path[data-s0]')].every((a) => { const s0 = +a.dataset.s0, t = +a.dataset.arcTier, lit = s0 < 270; const e = lit ? (t < 0 ? 0.9 : O[t]) : (t < 0 ? 0.16 : 0.1); return Math.abs(+a.getAttribute('opacity') - e) < 1e-6; }); });
  rec('PROMO-08', 'arc-opacity', arcsOk, 'segment opacity lit [1,.8,.62,.46,.32]/.9 red, unlit .1/.16 red');
  await close(p);
  // PROMO-09 motion (real timers)
  p = await open('/vi/exness-turbo', { vp: { width: 1440, height: 900 } });
  const samples = [];
  const t0 = Date.now();
  await p.locator('.tb-gauge__dial').scrollIntoViewIfNeeded();
  while (Date.now() - t0 < 3400) { samples.push(await needleSeconds(p)); await p.waitForTimeout(40); }
  const mx = Math.max(...samples), last = samples[samples.length - 1];
  rec('PROMO-09', 'intro', mx > 340 && Math.abs(last - 45) < 0.6, `IntersectionObserver intro peaks at ${mx.toFixed(0)}s and settles at ${last.toFixed(1)}s`);
  await p.click('[data-gear="4"]');
  await p.waitForTimeout(150);
  const mid = await needleSeconds(p);
  await p.waitForTimeout(800);
  const end = await needleSeconds(p);
  rec('PROMO-09', 'gear-anim', mid > 45 && mid < 290 && Math.abs(end - 270) < 0.6, `gear 5 animates (t=150ms ${mid.toFixed(0)}s) to ${end.toFixed(1)}s in 650 ms`);
  await p.click('[data-rev]');
  await p.waitForTimeout(120);
  await p.click('[data-gear="0"]'); // cancels the replay
  await p.waitForTimeout(900);
  const c = await needleSeconds(p);
  rec('PROMO-09', 'cancel', Math.abs(c - 45) < 0.6, `a new animation cancels the previous rAF (ends at ${c.toFixed(1)}s)`);
  const title = await p.getAttribute('[data-rev]', 'title');
  rec('PROMO-09', 'rev-title', title === 'Chạy lại kim từ 0 tới 6 phút', `"Nhấn Ga" title="${title}"`);
  await close(p);
  p = await open('/vi/exness-turbo', { reduce: true });
  await p.click('[data-gear="3"]');
  const r = await needleSeconds(p);
  rec('PROMO-09', 'reduced-motion', Math.abs(r - 210) < 0.6, `prefers-reduced-motion jumps straight to ${r.toFixed(1)}s`);
  await close(p);
}

// ---------------------------------------------------------------- PROMO-10 join tabs + hash
async function turboJoin() {
  if (!want('PROMO-10')) return;
  const sel = (p) => p.evaluate(() => ({ tab: document.querySelector('[data-turbo-join] [role=tab][aria-selected=true]').dataset.tab, hash: location.hash, len: history.length, ti: [...document.querySelectorAll('[data-turbo-join] [role=tab]')].map((t) => t.tabIndex), fresh: document.getElementById('tb-panel-fresh').hidden, have: document.getElementById('tb-panel-have').hidden }));
  let p = await open('/vi/exness-turbo#chuyen-doi-tac', { vp: { width: 390, height: 844 } });
  let s = await sel(p);
  rec('PROMO-10', 'TV-050', s.tab === 'have' && s.fresh && !s.have, `load #chuyen-doi-tac at 390px -> ${s.tab}`);
  await close(p);
  p = await open('/vi/exness-turbo');
  const len0 = await p.evaluate(() => history.length);
  const y0 = await p.evaluate(() => scrollY);
  await p.evaluate(() => document.getElementById('tb-tab-have').click());
  s = await sel(p);
  const y1 = await p.evaluate(() => scrollY);
  rec('PROMO-10', 'TV-051', s.tab === 'have' && s.hash === '#chuyen-doi-tac' && s.len === len0 && y0 === y1 && eq(s.ti, [-1, 0]), `click have -> ${s.tab} ${s.hash} history ${len0}->${s.len} tabIndex ${s.ti}`);
  await p.focus('#tb-tab-have'); await p.keyboard.press('ArrowRight');
  s = await sel(p);
  const focused = await p.evaluate(() => document.activeElement.id);
  rec('PROMO-10', 'arrow', s.tab === 'fresh' && s.hash === '#dang-ky' && focused === 'tb-tab-fresh', `ArrowRight toggles -> ${s.tab}, focus ${focused}`);
  await p.keyboard.press('ArrowLeft'); s = await sel(p);
  rec('PROMO-10', 'arrow-left', s.tab === 'have', `ArrowLeft toggles -> ${s.tab}`);
  await p.keyboard.press('Home'); s = await sel(p);
  rec('PROMO-10', 'home', s.tab === 'fresh', `Home -> ${s.tab}`);
  await p.evaluate(() => { location.hash = '#chuyen-doi-tac'; });
  await p.waitForTimeout(100); s = await sel(p);
  rec('PROMO-10', 'hashchange', s.tab === 'have', `hashchange #chuyen-doi-tac -> ${s.tab}`);
  // hero links select the tab through the hash
  const heroHrefs = await p.evaluate(() => [...document.querySelectorAll('.tb-hero a')].map((a) => a.getAttribute('href')).filter((h) => h && h.startsWith('#')));
  rec('PROMO-10', 'hero-links', heroHrefs.includes('#dang-ky') && heroHrefs.includes('#chuyen-doi-tac'), `hero anchors ${heroHrefs.join(', ')}`);
  await p.evaluate(() => { history.replaceState(null, '', location.pathname); });
  await p.click('.tb-hero a[href="#dang-ky"]'); await p.waitForTimeout(100); s = await sel(p);
  rec('PROMO-10', 'hero-click', s.tab === 'fresh' && s.hash === '#dang-ky', `hero "#dang-ky" -> ${s.tab}`);
  await close(p);
  p = await open('/en/exness-turbo');
  await p.focus('#tb-tab-fresh'); await p.keyboard.press('End');
  s = await sel(p);
  rec('PROMO-10', 'TV-052', s.tab === 'have' && s.hash === '#switch-partner' && (await p.evaluate(() => document.activeElement.id)) === 'tb-tab-have', `EN End -> ${s.tab} ${s.hash}`);
  await close(p);
}

// ---------------------------------------------------------------- PROMO-11 copy chips
// Exness partner code is bc1000 / one.toexness.com/a/bc1000 (docs/DECISIONS.md "Exness partner codes", owner 2026-12-02);
// the copy-chip behaviour checked below is unchanged, only the expected values follow the data.
const EXNESS_CODE = 'bc1000';
async function turboCopy() {
  if (!want('PROMO-11')) return;
  for (const [mode, label] of [['resolve', 'clipboard API'], ['reject', 'writeText rejects -> textarea fallback'], ['absent', 'no clipboard API -> textarea fallback']]) {
    const p = await open('/vi/exness-turbo', { clip: mode });
    const btn = p.locator('#tb-panel-fresh [data-copy="' + EXNESS_CODE + '"]').first();
    const aria = await btn.getAttribute('aria-label');
    await btn.click();
    await p.waitForTimeout(80);
    const s1 = await btn.evaluate((b) => b.classList.contains('is-done'));
    const st = await p.evaluate(() => ({ clip: window.__clip, exec: window.__exec }));
    await btn.click(); // ignored while is-done
    await p.waitForTimeout(40);
    const st2 = await p.evaluate(() => ({ clip: window.__clip.length, exec: window.__exec.length }));
    await p.waitForTimeout(1650);
    const s2 = await btn.evaluate((b) => b.classList.contains('is-done'));
    const path = mode === 'resolve' ? eq(st.clip, [EXNESS_CODE]) && st.exec.length === 0 : st.exec.includes('copy');
    rec('PROMO-11', `TV-053 ${mode}`, s1 && !s2 && path && st2.clip === st.clip.length && st2.exec === st.exec.length && aria === 'Sao chép: Mã giới thiệu', `${label}: .is-done ${s1} -> ${s2} after 1600ms, second click ignored, aria "${aria}"`);
    await close(p);
  }
  const p = await open('/vi/exness-turbo');
  const vals = await p.evaluate(() => [...new Set([...document.querySelectorAll('[data-copy]')].map((b) => b.dataset.copy))]);
  rec('PROMO-11', 'values', vals.includes(EXNESS_CODE) && vals.includes('https://one.toexness.com/a/' + EXNESS_CODE), `copy values ${vals.join(', ')}`);
  await close(p);
}

// ---------------------------------------------------------------- PROMO-12 video dialog
async function turboVideo() {
  if (!want('PROMO-12')) return;
  const ids = EP.endpoints.find((e) => e.id === 'EP-05').ids;
  for (const lang of ['vi', 'en']) {
    for (const k of ['fresh', 'have']) {
      const p = await open(`/${lang}/exness-turbo`);
      await p.evaluate((k) => document.getElementById('tb-tab-' + k).click(), k);
      await p.click(`#tb-panel-${k} [data-yt]`);
      await p.waitForTimeout(100);
      const o = await p.evaluate(() => { const d = document.querySelector('[data-yt-dialog]'); const f = d.querySelector('iframe'); return { open: d.open, modal: d.matches(':modal'), src: f && f.getAttribute('src'), allow: f && f.getAttribute('allow'), fs: f && f.hasAttribute('allowfullscreen') }; });
      const want = `https://www.youtube-nocookie.com/embed/${ids[`${lang}.${k}`]}?autoplay=1&rel=0`;
      const req = p.__reqs.some((r) => r.url.startsWith(want.split('?')[0]));
      rec('PROMO-12', `${lang}.${k}${lang === 'en' && k === 'have' ? ' TV-055' : ''}`, o.open && o.modal && o.src === want && o.allow === 'autoplay; encrypted-media; picture-in-picture' && o.fs && req, `showModal + iframe ${o.src} (request made: ${req})`);
      const how = k === 'fresh' ? 'Escape' : 'backdrop';
      if (how === 'Escape') await p.keyboard.press('Escape'); else await p.mouse.click(4, 4);
      await p.waitForTimeout(100);
      const c = await p.evaluate(() => { const d = document.querySelector('[data-yt-dialog]'); return { open: d.open, frames: d.querySelectorAll('iframe').length }; });
      rec('PROMO-12', `${lang}.${k} close-${how}`, !c.open && c.frames === 0, `${how} closes and unmounts the iframe`);
      if (k === 'have') {
        await p.click(`#tb-panel-${k} [data-yt]`); await p.click('[data-yt-close]'); await p.waitForTimeout(50);
        const x = await p.evaluate(() => { const d = document.querySelector('[data-yt-dialog]'); return { open: d.open, frames: d.querySelectorAll('iframe').length, aria: d.querySelector('[data-yt-close]').getAttribute('aria-label') }; });
        rec('PROMO-12', `${lang} close-button`, !x.open && x.frames === 0 && x.aria === (lang === 'vi' ? 'Đóng' : 'Close'), `close button aria "${x.aria}"`);
      }
      await close(p);
    }
  }
}

// ---------------------------------------------------------------- PROMO-13 leaderboard
async function turboBoard() {
  if (!want('PROMO-13')) return;
  const p = await open('/vi/exness-turbo');
  const N = board.rows.length;
  const got = await p.evaluate(() => {
    const b = document.querySelector('.tb-board');
    const vis = [...b.querySelectorAll(':scope > table tbody tr')];
    const rest = [...b.querySelectorAll('details tbody tr')];
    const rows = [...vis, ...rest].map((tr) => [...tr.cells].map((c) => c.textContent.replace(/s+/g, ' ').trim()));
    return { head: [...b.querySelectorAll(':scope > table thead th')].map((t) => t.textContent.trim()), meta: b.querySelector('.tb-board__meta').innerText.replace(/\s+/g, ' ').trim(), vis: vis.length, rest: rest.length, rows, summary: b.querySelector('details summary').innerText.trim(), cta: b.querySelector('.tb-board__connect a').getAttribute('href'), restVisible: b.querySelector('details tbody tr').checkVisibility() };
  });
  rec('PROMO-13', 'columns', eq(got.head, ['Hạng', 'Tài Khoản', 'Lệnh ≤ 5 phút', 'Lot', 'Thưởng dự kiến']), got.head.join(' | '));
  rec('PROMO-13', 'meta', got.meta.startsWith(`${N} tài khoản có thưởng`) && /Cập nhật \d{2}:\d{2} \d{2}\/\d{2}\/\d{4}/.test(got.meta), got.meta);
  rec('PROMO-13', 'split', got.vis === 10 && got.rest === N - 10 && !got.restVisible && got.summary === `Xem Hạng 11–${N}`, `${got.vis} visible + ${got.rest} in <details>, summary "${got.summary}"`);
  const masked = got.rows.every((r) => /^\d{3}\*\*\*\d{2}$/.test(r[1]));
  const money = got.rows.map((r) => Number(r[4].replace(/[$,]/g, '')));
  const sorted = money.every((m, i) => i === 0 || money[i - 1] >= m);
  const dp = got.rows.every((r) => /^\d+\.\d{2}$/.test(r[3].replace(/,/g, '')) && /^\$[\d,]+\.\d{2}$/.test(r[4]));
  rec('PROMO-13', 'rows', masked && sorted && dp, `masking 3***2 ${masked}, sorted by reward desc ${sorted}, lot/reward 2 dp ${dp}`);
  await p.click('.tb-board__more summary');
  const shown = await p.evaluate(() => [...document.querySelectorAll('.tb-board details tbody tr')].every((tr) => tr.checkVisibility()));
  rec('PROMO-13', 'TV-054', shown, `expand shows ranks 11..${N}`);
  // app on our own domain (docs/DECISIONS.md "NO backcom.io anywhere"): /vi/app/login replaced app.backcom.io/vi/login
  rec('PROMO-13', 'cta', got.cta === '/vi/app/login', `connect CTA ${got.cta}`);
  await close(p);
}

// ---------------------------------------------------------------- PROMO-14 accordions
async function accordions() {
  if (!want('PROMO-14')) return;
  for (const [url, sel, n] of [['/vi/exness-turbo', '.tb-faq', 6], ['/vi/lamboea', '.tb-faq', 7], ['/vi/bonus/vantage-levelup-x3-diem-thuong', '.pr-faq details', null], ['/vi/lamboea/keltner-break', '.lbb-items details', null]]) {
    const p = await open(url);
    const items = p.locator(sel);
    const cnt = await items.count();
    const st = await items.evaluateAll((d) => d.map((x) => ({ open: x.open, name: x.getAttribute('name') })));
    const faq = !sel.includes('lbb');
    let ok = cnt > 0 && (n == null || cnt === n) && st.every((s) => !s.name) && (faq ? st[0].open && st.slice(1).every((s) => !s.open) : st.every((s) => !s.open));
    if (cnt > 1) { await items.nth(1).locator('summary').click(); const both = await items.evaluateAll((d) => [d[0].open, d[1].open]); ok = ok && both[1] && both[0] === st[0].open; }
    rec('PROMO-14', url, ok, `${cnt} items, first open=${st[0] && st[0].open}, independent`);
    await close(p);
  }
}

// ---------------------------------------------------------------- PROMO-15..20 lucky draw
async function luckyDraw() {
  if (!want('PROMO-15', 'PROMO-16', 'PROMO-17', 'PROMO-18', 'PROMO-19', 'PROMO-20')) return;
  for (const v of TV.filter((x) => x.feature === 'xmLuckyDraw.countdown')) {
    for (const lang of ['vi', 'en']) {
      const p = await open(`/${lang}/xm-lucky-draw`, { fixedTime: v.inputs.nowUtc });
      await p.waitForTimeout(150);
      const g = await p.evaluate(() => ({ ph: document.querySelector('.ld').getAttribute('data-phase'), lbl: document.getElementById('ld-count-lbl').textContent.trim(), cells: ['d', 'h', 'm', 's'].map((u) => document.querySelector(`#ld-count [data-u="${u}"]`).textContent.trim()), op: getComputedStyle(document.querySelector('.ld-count-boxes')).opacity }));
      const e = v.expected;
      rec('PROMO-15', `${v.id} ${lang}`, g.ph === e.dataPhase && g.lbl === (lang === 'vi' ? e.labelVi : e.labelEn) && eq(g.cells, e.cells_d_h_m_s) && (e.dataPhase !== 'ended' || g.op === '0.45'), `${v.inputs.nowUtc} -> ${g.ph} "${g.lbl}" ${g.cells.join(':')} opacity ${g.op}`);
      await close(p);
    }
  }
  // PROMO-16 CSS-only radios
  let p = await open('/vi/xm-lucky-draw');
  const cdp = await p.context().newCDPSession(p);
  let jsL = 0;
  for (const s of ['#ldjoin1', '#ldjoin2', 'label[for=ldjoin2]', 'label[for=ldjoin1]']) {
    const { result } = await cdp.send('Runtime.evaluate', { expression: `document.querySelector(${JSON.stringify(s)})` });
    const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId });
    jsL += listeners.length;
  }
  const r0 = await p.evaluate(() => ({ c1: document.getElementById('ldjoin1').checked, p1: getComputedStyle(document.querySelector('.ld-jpanel1')).display }));
  await p.click('label[for=ldjoin2]');
  const r1 = await p.evaluate(() => ({ c2: document.getElementById('ldjoin2').checked, p1: getComputedStyle(document.querySelector('.ld-jpanel1')).display, p2: getComputedStyle(document.querySelector('.ld-jpanel2')).display, links: [...document.querySelectorAll('.ld-jpanel2 a')].map((a) => a.getAttribute('href')) }));
  await p.click('label[for=ldjoin1]');
  const r2 = await p.evaluate(() => getComputedStyle(document.querySelector('.ld-jpanel1')).display);
  rec('PROMO-16', 'TV-063', r0.c1 && r0.p1 === 'block' && r1.c2 && r1.p1 === 'none' && r1.p2 === 'block' && r2 === 'block' && jsL === 0 && r1.links.includes('/vi/cach-chuyen-ib-doi-tac-xm-de-nhan-hoan-phi') && (r1.links.includes('/vi/xm-checker') || r1.links.includes('/vi/tools/kiem-tra-tai-khoan?san=xm')), `radio tabs CSS-only (element listeners ${jsL}), panel2 links ${r1.links.length}`);
  await close(p);
  // PROMO-17 copy
  p = await open('/vi/xm-lucky-draw', { clip: 'reject' });
  await p.click('.ld-copy'); await p.waitForTimeout(400);
  const rej = await p.evaluate(() => ({ ok: document.querySelector('.ld-copy').classList.contains('is-ok'), clip: window.__clip, exec: window.__exec }));
  rec('PROMO-17', 'TV-064', !rej.ok && rej.exec.length === 0 && rej.clip.length === 1, `rejected writeText is silent (is-ok ${rej.ok}, no execCommand fallback)`);
  await close(p);
  p = await open('/vi/xm-lucky-draw', { clip: 'resolve' });
  await p.click('.ld-copy'); await p.waitForTimeout(60);
  const ok1 = await p.evaluate(() => ({ ok: document.querySelector('.ld-copy').classList.contains('is-ok'), clip: window.__clip, lbl: getComputedStyle(document.querySelector('.ld-copy-ok')).display !== 'none' ? document.querySelector('.ld-copy-ok').textContent : null, ic: getComputedStyle(document.querySelector('.ld-copy-ic')).display }));
  await p.waitForTimeout(1800);
  const ok2 = await p.evaluate(() => document.querySelector('.ld-copy').classList.contains('is-ok'));
  rec('PROMO-17', 'TV-065', ok1.ok && !ok2 && eq(ok1.clip, ['BCGLOBAL']) && ok1.lbl === 'Đã chép' && ok1.ic === 'none', `copy BCGLOBAL -> .is-ok "${ok1.lbl}" for 1800 ms (icon ${ok1.ic})`);
  rec('PROMO-20', 'once', ok1.clip.length === 1, `ld script bound once (writeText called ${ok1.clip.length}x per click)`);
  await close(p);
  p = await open('/vi/xm-lucky-draw', { clip: 'absent' });
  await p.click('.ld-copy'); await p.waitForTimeout(60);
  const ab = await p.evaluate(() => ({ ok: document.querySelector('.ld-copy').classList.contains('is-ok'), exec: window.__exec }));
  rec('PROMO-17', 'fallback', ab.ok && ab.exec.includes('copy'), 'execCommand fallback only when the clipboard API is absent');
  await close(p);
  // PROMO-18 video (source defect fixed: iframe must load)
  for (const [btnSel, id] of [['.ld-vid[data-v="2lIVW3ZmeAA"]', '2lIVW3ZmeAA'], ['.ld-vid[data-v="m54aacypP4Q"]', 'm54aacypP4Q']]) {
    p = await open('/vi/xm-lucky-draw');
    if (id === 'm54aacypP4Q') await p.click('label[for=ldjoin2]');
    await p.click(btnSel); await p.waitForTimeout(200);
    const o = await p.evaluate(() => { const b = document.getElementById('ld-vbox'); const f = b.querySelector('iframe'); return { vis: !b.hidden && getComputedStyle(b).display !== 'none', ov: document.body.style.overflow, src: f && f.getAttribute('src'), label: b.querySelector('[role=dialog]').getAttribute('aria-label') }; });
    const req = p.__reqs.some((r) => r.url.includes('youtube-nocookie.com/embed/' + id));
    rec('PROMO-18', `${id}${id === '2lIVW3ZmeAA' ? ' TV-066' : ''}`, o.vis && o.ov === 'hidden' && o.src === `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0` && req && o.label === 'Video hướng dẫn', `lightbox opens, iframe src ${o.src}, YouTube request made: ${req} (source defect fixed)`);
    if (id === '2lIVW3ZmeAA') await p.keyboard.press('Escape'); else await p.click('#ld-vbox .ld-vbox-bd', { position: { x: 5, y: 5 } });
    await p.waitForTimeout(80);
    const c = await p.evaluate(() => { const b = document.getElementById('ld-vbox'); return { hidden: b.hidden, frame: document.getElementById('ld-vbox-frame').innerHTML, ov: document.body.style.overflow }; });
    rec('PROMO-18', `${id} close`, c.hidden && c.frame === '' && c.ov === '', `${id === '2lIVW3ZmeAA' ? 'Escape' : 'backdrop'} closes: hidden, frame emptied, overflow restored`);
    await close(p);
  }
  // PROMO-19 content + eligibility vectors
  for (const lang of ['vi', 'en']) {
    p = await open(`/${lang}/xm-lucky-draw`);
    const t = await p.evaluate(() => document.querySelector('main').innerText);
    const checks = lang === 'vi' ? [/\$100/, /0[.,]5 lot/i, /1[.,]5 lot/i, /BCGLOBAL/, /Ultra Low/i, /5 người thắng/] : [/\$100/, /0\.5 (Standard )?lot/i, /1\.5 (Ultra Low )?lot/i, /BCGLOBAL/, /Ultra Low/i, /5 winners|five winners/i];
    const miss = checks.filter((r) => !r.test(t)).map(String);
    const noWidget = (await p.locator('main canvas, main [data-draw], main table.leaderboard').count()) === 0;
    rec('PROMO-19', lang, !miss.length && noWidget, miss.length ? `missing ${miss.join(' ')}` : '4 conditions + 5 x $100 random draw in copy; no on-page draw widget');
    await close(p);
  }
  const elig = (i) => i.depositUsd >= 100 && ((i.lotsStandard || 0) >= 0.5 || (i.lotsUltraLow || 0) >= 1.5) && i.code === 'BCGLOBAL' && ['GOLD', 'FX', 'BTCUSD'].includes(i.product);
  for (const id of ['TV-067', 'TV-068', 'TV-069']) { const v = vec(id); rec('PROMO-19', id, elig(v.inputs) === v.expected.eligible, `content rule (all 4 conditions) -> ${elig(v.inputs)} (content-only, no UI)`); }
}

// ---------------------------------------------------------------- PROMO-21..24 lamboea
async function lambo() {
  if (!want('PROMO-21', 'PROMO-22', 'PROMO-23', 'PROMO-24')) return;
  let p = await open('/vi/lamboea');
  const ft = () => p.evaluate(() => ({ sel: document.querySelector('[data-lb-tabs] [role=tab][aria-selected=true]').dataset.tab, focus: document.activeElement.dataset.tab, vis: [...document.querySelectorAll('[data-lb-tabs] [role=tabpanel]')].filter((x) => !x.hidden).map((x) => x.id) }));
  const cols = await p.evaluate(() => getComputedStyle(document.querySelector('[data-lb-tabs] [role=tablist]')).gridTemplateColumns.split(' ').length);
  rec('PROMO-21', 'tablist', cols === 3, `3-column tablist (${cols})`);
  await p.click('#lb-tab-tracker'); let s = await ft();
  rec('PROMO-21', 'TV-070', s.sel === 'tracker' && eq(s.vis, ['lb-panel-tracker']), `click Tracker -> ${s.sel}`);
  await p.keyboard.press('ArrowRight'); s = await ft();
  rec('PROMO-21', 'TV-071', s.sel === 'accounts' && s.focus === 'accounts', `ArrowRight -> ${s.sel}`);
  await p.keyboard.press('ArrowRight'); s = await ft();
  rec('PROMO-21', 'TV-072', s.sel === 'terminal', `ArrowRight wraps -> ${s.sel}`);
  await p.keyboard.press('ArrowLeft'); s = await ft();
  rec('PROMO-21', 'left-wrap', s.sel === 'accounts', `ArrowLeft wraps -> ${s.sel}`);
  await p.keyboard.press('Home'); s = await ft(); const h = s.sel; await p.keyboard.press('End'); s = await ft();
  rec('PROMO-21', 'home-end', h === 'terminal' && s.sel === 'accounts', `Home ${h}, End ${s.sel}`);
  const ag = () => p.evaluate(() => { const st = [...document.querySelectorAll('[data-lb-agent] [role=tab]')]; const im = [...document.querySelectorAll('[data-lb-agent] [data-shot]')]; return { sel: st.findIndex((x) => x.getAttribute('aria-selected') === 'true'), on: im.map((i) => getComputedStyle(i).opacity), alts: im.map((i) => i.getAttribute('alt')), focus: document.activeElement.dataset.step }; });
  const ori = await p.getAttribute('[data-lb-agent] [role=tablist]', 'aria-orientation');
  await p.click('#lb-step-2'); await p.waitForTimeout(260); let a = await ag();
  const one = (a, i) => a.sel === i && a.on.every((o, k) => (k === i ? o === '1' : o === '0')) && a.alts.every((t, k) => (k === i ? t.startsWith('Hướng Dẫn Gắn Agent, Bước ' + (i + 1)) : t === ''));
  rec('PROMO-22', 'TV-073', ori === 'vertical' && one(a, 2), `click step 3 -> step ${a.sel + 1}, only image 3 visible with alt`);
  await p.keyboard.press('ArrowDown'); await p.waitForTimeout(260); a = await ag();
  rec('PROMO-22', 'TV-074', one(a, 3) && a.focus === '3', `ArrowDown -> step ${a.sel + 1}`);
  await p.keyboard.press('End'); await p.waitForTimeout(260); a = await ag();
  rec('PROMO-22', 'TV-075', one(a, 4), `End -> step ${a.sel + 1}`);
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(260); a = await ag();
  rec('PROMO-22', 'TV-076', one(a, 0), `ArrowRight wraps -> step ${a.sel + 1}`);
  await p.keyboard.press('ArrowUp'); await p.waitForTimeout(260); a = await ag();
  rec('PROMO-22', 'up-wrap', one(a, 4), `ArrowUp wraps -> step ${a.sel + 1}`);
  const tr = await p.evaluate(() => getComputedStyle(document.querySelector('[data-lb-agent] [data-shot]')).transitionDuration);
  rec('PROMO-22', 'fade', tr.split(',')[0].trim() === '0.2s', `image opacity transition ${tr}`);
  // PROMO-23 content (club link = brand Telegram t.me/backcomtradervn per docs/DECISIONS.md, owner rule 2026-12-01)
  // Nam Anh EA (ex-LamboEA, OWNER-REQUESTS): download.backcom.io is gone, so the download CTAs (.lb-dl) open the owner's
  // build (NAM_ANH_EA_DOWNLOAD_URL) or, until the owner sends it, the contact page; the old 1-1 handle t.me/jacklambo is
  // replaced by the brand Telegram.
  const c = await p.evaluate(() => ({ dl: [...document.querySelectorAll('main a.lb-dl')].filter((x) => /\/(?:vi|en)\/contact-us$|^https:\/\//.test(x.getAttribute('href'))).length, meta: document.querySelector('.lb-meta').textContent.trim(), bots: [...document.querySelectorAll('.lb-bot')].map((b) => ({ n: b.querySelector('h3').textContent.trim(), v: b.querySelector('.lb-bot__name p').textContent.trim(), s: (b.querySelector('.lb-pill') || {}).textContent, href: b.querySelector('.lb-bot__more').getAttribute('href') })), tg: [...document.querySelectorAll('.lb-support a')].map((x) => x.href) }));
  const expBots = [['Lambo V10', 'v1.1.0', 'Đang Mở'], ['Keltner Break', 'v1.7.0', 'Chỉ Demo'], ['Lambo Copy', 'v1.0.0', 'Chỉ Demo'], ['Lambo Mirror', 'v1.2.0', 'Chỉ Demo'], ['HA Scalp', 'v1.1.0', 'Sắp Lên Kệ']];
  const botsOk = expBots.every(([n, v, s]) => c.bots.some((b) => b.n === n && b.v.includes(v) && (b.s || '').trim() === s && /^\/vi\/lamboea\/[a-z0-9-]+$/.test(b.href)));
  rec('PROMO-23', 'content', c.dl >= 2 && /1\.0\.0/.test(c.meta) && /114 MB/.test(c.meta) && botsOk && !c.tg.includes('https://t.me/jacklambo') && c.tg.includes('https://t.me/backcomtradervn'), `download links ${c.dl}, meta "${c.meta}", 5 bot cards ${botsOk}`);
  await close(p);
  // PROMO-24 EA pages
  const risks = { 'lambo-v10': 4, 'keltner-break': 6, 'lambo-copy': 4, 'lambo-mirror': 5 };
  for (const slug of ['lambo-v10', 'keltner-break', 'lambo-copy', 'lambo-mirror', 'ha-scalp']) {
    p = await open(`/vi/lamboea/${slug}`);
    const g = await p.evaluate(() => ({ canvas: document.querySelectorAll('main canvas').length, cta: [...document.querySelectorAll('.lbb-hero a.lb-dl')].length, facts: [...document.querySelectorAll('.lbb-facts dt')].map((d) => d.textContent.trim()), others: document.querySelectorAll('.lbb-others__list li').length, crumbs: [...document.querySelectorAll('.pr-crumbs a, .pr-crumbs span.pr-crumbs__here')].map((x) => x.textContent.trim()), riskDetails: (() => { const h = [...document.querySelectorAll('.lbb-card h2')].find((x) => /Rủi Ro Cần Biết/.test(x.textContent)); return h ? h.closest('.lbb-card').querySelectorAll('details').length : 0; })(), openDetails: [...document.querySelectorAll('.lbb-card details')].filter((d) => d.open).length, pct: /\d+(\.\d+)?\s?%\s*(lợi nhuận|profit|return)/i.test(document.querySelector('main').innerText) }));
    const ctaOk = slug === 'ha-scalp' ? g.cta === 0 : g.cta >= 1;
    const riskOk = slug in risks ? g.riskDetails === risks[slug] : true;
    rec('PROMO-24', slug, g.canvas === 0 && ctaOk && eq(g.facts, /lambo-(copy|mirror)/.test(slug) ? ['Mã', 'Khung', 'Kiểu', 'Bản'] : ['Mã', 'Khung', 'Kiểu', 'Loại Bot', 'Bản']) && g.others === 4 && g.crumbs[1] === 'Nam Anh EA' && riskOk && g.openDetails === 0 && !g.pct, `no charts, CTA ${g.cta}, facts ${g.facts.join('/')}, risk details ${g.riskDetails}, others ${g.others}`);
    await close(p);
  }
}

// ---------------------------------------------------------------- PROMO-25..29 bonus
function cashback(tiers, vol) { let sum = 0; for (const t of tiers) { const part = Math.max(0, Math.min(vol - t.lo, t.credit)); if (vol > t.lo) sum += (part / 400000) * t.usd; } return Math.round(sum * 100) / 100; }
async function bonus() {
  if (!want('PROMO-25', 'PROMO-26', 'PROMO-27', 'PROMO-28', 'PROMO-29')) return;
  for (const lang of ['vi', 'en']) {
    const p = await open(`/${lang}/bonus`);
    const g = await p.evaluate(() => ({ stats: [...document.querySelectorAll('.bn-stats > div')].map((d) => [d.querySelector('dd').textContent.trim(), d.querySelector('dt').textContent.trim()]), live: document.querySelectorAll('.bn-live .bn-spot').length, brokers: [...new Set([...document.querySelectorAll('.bn-live .bn-spot .bn-brand b')].map((b) => b.textContent.trim()))].length, ended: document.querySelectorAll('.bn-ended li').length, combo: document.querySelectorAll('.bn-cells li').length, more: document.querySelector('.bn-block .pr-link').getAttribute('href') }));
    const v = vec('TV-087').expected;
    const ok = g.stats[0][0] === String(v.liveOffers) && g.stats[1][0] === String(v.brokersWithOffers) && g.live === v.liveOffers && g.brokers === v.brokersWithOffers && g.ended === (lang === 'vi' ? v.endedVi : v.endedEn) && g.combo === 3 && g.more === `/${lang}/broker`;
    rec('PROMO-25', `TV-087 ${lang}`, ok, `stats ${JSON.stringify(g.stats)} live ${g.live} brokers ${g.brokers} ended ${g.ended} explainer ${g.combo} -> ${g.more}`);
    await close(p);
  }
  const details = { vi: ['vantage-levelup-x3-diem-thuong', 'xm-doi-ticket-nhan-backcash', 'xm-lucky-draw-event', 'bonus-xm-nap-100-thuong-khoi-luong-toi-1700', 'v-race-season-1-event'], en: ['vantage-levelup-x3-diem-thuong', 'xm-lucky-draw-event', 'bonus-xm-nap-100-thuong-khoi-luong-toi-1700'] };
  for (const lang of ['vi', 'en']) {
    for (const slug of details[lang]) {
      const p = await open(`/${lang}/bonus/${slug}`);
      const g = await p.evaluate((slug) => ({ banner: (document.querySelector('.bn-status') || {}).textContent || '', chips: [...document.querySelectorAll('.bn-chips .pr-pill')].map((c) => c.textContent.trim()), ctas: [...document.querySelectorAll('.bn-ctas a')].map((a) => [a.textContent.trim(), a.getAttribute('href')]), facts: document.querySelectorAll('.bn-facts > div').length, aside: getComputedStyle(document.querySelector('.bn-aside')).display, other: [...document.querySelectorAll('#uu-dai-khac a')].map((a) => a.getAttribute('href')), faqFirst: (document.querySelector('.pr-faq details') || {}).open, crumbs: document.querySelectorAll('.pr-crumbs a').length, self: slug }), slug);
      const ended = /kết thúc|ended/i.test(g.chips.join(' '));
      const endOk = ended ? /(Chương trình đã kết thúc ngày \d{2}\/\d{2}\/\d{4}|ended on)/i.test(g.banner) && g.ctas.some(([, h]) => h === `/${lang}/bonus`) : !g.banner && g.ctas.length >= 2;
      const otherOk = g.other.length > 0 && !g.other.some((h) => h && h.endsWith('/' + slug)) && g.other.includes(`/${lang}/bonus`);
      rec('PROMO-26', `${lang}/${slug}`, endOk && otherOk && g.facts >= 4 && g.aside !== 'none' && g.faqFirst !== false && g.crumbs >= 2, `${ended ? 'ended banner + CTA -> hub' : 'live, 2 CTAs'}; facts ${g.facts}; "Ưu Đãi Khác" excludes self ${otherOk}; aside ${g.aside}`);
      await close(p);
    }
  }
  // PROMO-27 + TV-086 mobile bar
  let p = await open('/vi/bonus/vantage-levelup-x3-diem-thuong', { vp: { width: 390, height: 844 }, riskbar: false });
  await p.waitForTimeout(400);
  const m = await p.evaluate(() => { const b = document.getElementById('bnp-mbar'); const a = b && b.querySelector('a'); const rb = document.getElementById('bc-rb'); const sup = document.querySelector('.bc-support'); return { vis: !!b && getComputedStyle(b).display !== 'none' && getComputedStyle(b).position === 'fixed', z: b && getComputedStyle(b).zIndex, cta: a && [a.textContent.trim(), a.getAttribute('href')], pad: getComputedStyle(document.documentElement).paddingBottom, rb: rb ? getComputedStyle(rb).display : 'absent', sup: sup ? getComputedStyle(sup).bottom : null, aside: getComputedStyle(document.querySelector('.bn-aside')).display }; });
  rec('PROMO-27', 'TV-086', m.vis && m.z === '1050' && m.cta && m.cta[0] === 'Đăng Ký Nhận X3' && m.cta[1] === 'https://forms.gle/5ixd8B16eyNa1p3ZA' && m.pad === '104px' && m.rb === 'none' && m.aside === 'none', `390px: bar ${m.vis} z ${m.z}, CTA ${JSON.stringify(m.cta)}, html padding-bottom ${m.pad}, risk bar ${m.rb}, aside ${m.aside}`);
  rec('PROMO-27', 'support', m.sup === null || parseFloat(m.sup) >= 104 + 16, `.bc-support bottom ${m.sup} (calc(1rem + 104px))`);
  await close(p);
  p = await open('/vi/bonus/vantage-levelup-x3-diem-thuong', { vp: { width: 1280, height: 900 } });
  rec('PROMO-27', 'desktop', await p.evaluate(() => getComputedStyle(document.getElementById('bnp-mbar')).display === 'none'), 'bar hidden at >=1024px');
  // PROMO-28
  const f = await p.evaluate(() => ({ links: [...document.querySelectorAll('a[href="https://forms.gle/5ixd8B16eyNa1p3ZA"]')].map((a) => [a.target, a.rel]), forms: document.querySelectorAll('main form').length, text: document.querySelector('main').innerText }));
  const relOk = f.links.every(([t, r]) => t === '_blank' && /noopener/.test(r) && /noreferrer/.test(r));
  rec('PROMO-28', 'form-link', f.links.length === 3 && relOk && f.forms === 0, `${f.links.length} Google Form links (target=_blank rel noopener noreferrer ${relOk}), on-site forms ${f.forms}`);
  rec('PROMO-28', 'TV-084', /500 VC[\s\S]{0,120}1[.,]500 VC/.test(f.text), 'content: 500 VC -> 1,500 VC after x3');
  rec('PROMO-28', 'TV-085', /10[.,]000 USD/.test(f.text) && /(100 VC|1 VC)/.test(f.text), 'content: 1 VC per 10,000 USD notional');
  await close(p);
  // PROMO-29 ticket tables -> compute every vector from the table the page renders
  p = await open('/vi/bonus/xm-doi-ticket-nhan-backcash');
  const rows = await p.evaluate(() => [...document.querySelector('.pr-prose table').tBodies[0].rows].map((r) => [...r.cells].map((c) => c.innerText.trim())));
  const num = (s) => { const m = s.match(/([\d,.]+)\s*(triệu|K)?/); if (!m) return Infinity; const n = parseFloat(m[1].replace(',', '.')); return m[2] === 'triệu' ? n * 1e6 : m[2] === 'K' ? n * 1e3 : n; };
  const tiers = rows.map((r) => ({ lo: /^Trên/.test(r[0]) ? num(r[0]) : num(r[0].split('–')[0] + (r[0].includes('triệu') && !/triệu/.test(r[0].split('–')[0]) ? ' triệu' : '')), credit: /Không giới hạn/.test(r[1]) ? Infinity : num(r[1]), usd: Number(r[3].replace('$', '')) }));
  tiers[0].lo = 0;
  rec('PROMO-29', 'table', tiers.length === 7 && eq(tiers.map((t) => t.usd), [3, 3, 4, 5, 6, 7, 8]), `tier table parsed from the page: ${tiers.map((t) => `${t.lo / 1e6}M/${t.credit === Infinity ? '∞' : t.credit / 1e6 + 'M'}@$${t.usd}`).join(' ')}`);
  for (const v of TV.filter((x) => x.feature === 'bonus.xmTicket.cashback')) {
    const got = cashback(tiers, v.inputs.volumeUsd);
    rec('PROMO-29', v.id, got === v.expected.cashbackUsd, `${v.inputs.volumeUsd.toLocaleString('en-US')} USD -> $${got}`);
  }
  const t2 = await p.evaluate(() => { const t = document.querySelectorAll('.pr-prose table')[1]; return t ? t.innerText : ''; });
  rec('PROMO-29', 'gold-table', /\$19,10\/lot/.test(t2) && /\$26,80\/lot/.test(t2), 'gold table verbatim ($19,10/lot ... $26,80/lot)');
  await close(p);
}

// ---------------------------------------------------------------- PROMO-30/31
async function okxAndEvents() {
  if (!want('PROMO-30', 'PROMO-31')) return;
  // Supported brokers (docs/DECISIONS.md "Supported brokers" 2026-12-02; switch src/config/brokers.mjs): /okx-bot is not built
  // while OKX is hidden, and /vi/su-kien-san lists only the events of offered brokers (no Bybit / HFM / LBank cards).
  const SUPB = require('../src/config/brokers.mjs');
  for (const lang of ['vi', 'en']) {
    if (SUPB.isHiddenPath(`/${lang}/okx-bot`)) { console.log(`SKIP PROMO-30 ${lang}  (/${lang}/okx-bot not built: OKX is hidden)`); continue; }
    const p = await open(`/${lang}/okx-bot`);
    const a = await p.evaluate(() => { const x = document.querySelector('.okx__cta a'); return { href: x.getAttribute('href'), t: x.textContent.trim(), target: x.target, rel: x.rel, h1: document.querySelector('h1').innerText.replace(/\s+/g, ' ').trim() }; });
    rec('PROMO-30', lang, a.href !== '#' && /^https:\/\/(www\.)?okx\.com\//.test(a.href) && a.target === '_blank' && /noopener/.test(a.rel), `CTA "${a.t}" -> ${a.href} (source href="#" fixed), H1 "${a.h1}"`);
    await close(p);
  }
  const p = await open('/vi/su-kien-san');
  const g = await p.evaluate(() => ({ h1: document.querySelector('h1').textContent.trim(), cards: [...document.querySelectorAll('.ev-card')].map((a) => ({ href: a.getAttribute('href'), h4: !!a.querySelector('h4'), date: (a.querySelector('.ev-date') || {}).textContent || null })), pag: document.querySelectorAll('main nav[aria-label*=agination], main .pagination').length }));
  const EVT = require(path.join(ROOT, 'src/data/promos/su-kien-san.json')).vi.items;
  const named = (t) => (t.match(/\b(Exness|XM|Vantage|HFM|IC Markets|EC ?Markets|VT ?Markets|Ultima|Tickmill|TMGM|OKX|Bybit|BingX|Binance|Bitget|MEXC|Gate\.io|KuCoin|Bitunix)\b/gi) || []);
  const offered = EVT.filter((it) => !(/\bLBank\b/i.test(it.title) && !SUPB.kindSupported('crypto')) && named(it.title).every((n) => SUPB.isSupported(n)));
  const lbank = offered.find((it) => /LBank/.test(it.title));
  const datesOk = g.cards.filter((c) => c.date).length === offered.filter((it) => it.date).length && (!lbank || /17\/12\/2025 - 31\/12\/2025/.test(g.cards.find((c) => c.date).date));
  let linksOk = true;
  for (const c of g.cards) { if (/^https?:/.test(c.href)) continue; const r = await fetch(base + c.href); if (r.status !== 200) linksOk = false; }
  rec('PROMO-31', 'cards', g.h1 === 'Tổng Hợp Sự Kiện' && g.cards.length === offered.length && g.cards.every((c) => c.h4 && (/^\/vi\/[a-z0-9/-]+$/.test(c.href) || /^https:\/\/backcom\.io\/vi\/[a-z0-9-]+$/.test(c.href))) && datesOk && g.pag === 0, `${offered.length} cards (of ${EVT.length}; the rest name hidden venues), dated ok ${datesOk}, no pagination; links root-relative, or absolute backcom.io where the T0 redirect map points at posts that are not cloned`);
  rec('PROMO-31', 'links-resolve', linksOk, 'every root-relative card link resolves locally (HTTP 200)');
  await close(p);
}

// ---------------------------------------------------------------- PROMO-32 network
async function network() {
  if (!want('PROMO-32')) return;
  const bad = [];
  for (const r of ROUTES) {
    const p = await open(r, { wait: 'networkidle' });
    for (const q of p.__reqs) {
      const u = new URL(q.url);
      const same = u.origin === base;
      if ((q.type === 'fetch' || q.type === 'xhr') && !(same && u.pathname === '/cdn-cgi/trace')) bad.push(`${r}: ${q.method} ${q.url}`);
      if (/backcom\.io$/.test(u.hostname) && q.type !== 'document') bad.push(`${r}: cross-origin ${q.url}`);
    }
    if (p.__errors.length) bad.push(`${r}: pageerror ${p.__errors[0]}`);
    await close(p);
  }
  rec('PROMO-32', 'no-app-api', bad.length === 0, bad.length ? bad.slice(0, 6).join(' || ') : `no fetch/XHR and no JS errors on ${ROUTES.length} pages (data is build-time JSON)`);
}

// ---------------------------------------------------------------- PROMO-33 T0 globals present on promo pages
async function disclaimer() {
  if (!want('PROMO-33')) return;
  const p = await open('/vi/exness-turbo', { disc: false, riskbar: false });
  await p.waitForTimeout(300);
  const d = await p.evaluate(() => { const x = document.getElementById('bcdc'); return { shown: !!x && !x.hidden, ok: !!document.getElementById('bcdc-ok'), rb: !!document.getElementById('bc-rb') }; });
  let blocked = false;
  try { await p.click('[data-gear="2"]', { timeout: 800 }); } catch (e) { blocked = true; }
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  const after = await p.evaluate(() => ({ hidden: document.getElementById('bcdc').hidden, v: localStorage.getItem('bc_disc_v1') }));
  rec('PROMO-33', 'bcdc', d.shown && d.ok && blocked && after.hidden && /^\d+$/.test(after.v || '') && d.rb, `disclaimer shown ${d.shown}, blocks clicks ${blocked}, Esc dismisses -> bc_disc_v1=${after.v}; risk bar present ${d.rb}`);
  await close(p);
}

// ---------------------------------------------------------------- PROMO-34 EN labels
async function locale() {
  if (!want('PROMO-34')) return;
  const p = await open('/en/exness-turbo', { fixedTime: '2026-12-01T03:35:59Z' });
  await p.waitForTimeout(150);
  const g = await p.evaluate(() => ({ cd: document.querySelector('[data-cd-lbl]').textContent.trim(), units: [...document.querySelectorAll('.tb-cd__u')].map((u) => u.textContent.trim()), state: document.querySelector('[data-state]').textContent.trim(), calc: [...document.querySelectorAll('.tb-calc__k')].map((k) => k.childNodes[0].textContent.trim()), anchors: [document.querySelector('[data-turbo-join]').dataset.anchorFresh, document.querySelector('[data-turbo-join]').dataset.anchorHave], lang: document.documentElement.lang }));
  rec('PROMO-34', 'en-turbo', g.cd === 'Period 12/2026 closes in' && eq(g.units, ['days', 'hrs', 'min', 'sec']) && g.state === 'Turbo' && g.calc[0].startsWith('Rebate paid by Exness') && g.calc.some((c) => c.startsWith('Total per month')) && eq(g.anchors, ['sign-up', 'switch-partner']) && g.lang === 'en', JSON.stringify(g));
  await close(p);
  const q = await open('/en/bonus');
  const e = await q.evaluate(() => [...document.querySelectorAll('.bn-ended li p')].map((x) => x.textContent.trim()));
  rec('PROMO-34', 'en-dates', e.some((t) => /Ended 31 Oct 2026/.test(t)), `EN ended date ${e.join(' | ')}`);
  await close(q);
}

// ---------------------------------------------------------------- responsive (no horizontal scroll at 375/768/1280/1920)
async function responsive() {
  if (!want('RESP')) return;
  for (const w of [375, 768, 1280, 1920]) {
    const ctxPage = await open(null, { vp: { width: w, height: 900 } });
    const over = [];
    for (const r of ROUTES) {
      await ctxPage.goto(base + r, { waitUntil: 'load' });
      const sw = await ctxPage.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (sw > 1) over.push(`${r}(+${sw})`);
    }
    rec('RESP', `${w}px`, over.length === 0, over.length ? `horizontal overflow: ${over.join(' ')}` : `no horizontal scroll on ${ROUTES.length} pages`);
    await close(ctxPage);
  }
}

// ---------------------------------------------------------------- SEO wiring (docs/seo/INTEGRATION.md T3): one @graph, no ratings, offer/app nodes, md-skip
async function seo() {
  if (!want('SEO')) return;
  const RATING = /"@type":"(Review|Rating|AggregateRating)"|"(aggregateRating|reviewRating|review)":/;
  const bad = [];
  for (const r of ROUTES) {
    const html = await (await fetch(base + r)).text();
    const lds = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    const g = lds.length === 1 ? JSON.parse(lds[0])['@graph'] || [] : [];
    const types = g.map((n) => n['@type']);
    const need = /\/bonus\/|exness-turbo|xm-lucky-draw/.test(r) ? ['Offer'] : /\/lamboea\/[a-z]/.test(r) ? ['SoftwareApplication'] : /\/bonus$|\/lamboea$|su-kien-san/.test(r) ? ['ItemList'] : [];
    const miss = need.filter((t) => !types.includes(t));
    const hre = [...html.matchAll(/hreflang="([^"]+)"/g)].map((m) => m[1]);
    if (lds.length !== 1) bad.push(`${r}: ${lds.length} JSON-LD blocks`);
    if (RATING.test(lds.join(''))) bad.push(`${r}: rating markup`);
    if (miss.length) bad.push(`${r}: missing ${miss}`);
    if (!hre.includes('x-default') || !hre.includes(r.split('/')[1])) bad.push(`${r}: hreflang ${hre}`);
    if (!/rel="alternate" type="text\/markdown"/.test(html)) bad.push(`${r}: no markdown alternate`);
    if (/exness-turbo/.test(r) && !(/class="tb-calc__in" data-md-skip/.test(html) && /class="tb-gears" data-md-skip/.test(html))) bad.push(`${r}: calculator/gauge controls not data-md-skip`);
    if (/xm-lucky-draw$/.test(r) && !/class="ld-copy" data-code="BCGLOBAL" data-md-skip/.test(html)) bad.push(`${r}: copy button not data-md-skip`);
  }
  rec('SEO', 'graph', bad.length === 0, bad.length ? bad.slice(0, 6).join(' || ') : `one @graph per page, no Review/Rating, Offer/SoftwareApplication/ItemList per page type, hreflang + x-default, md twin link, widgets data-md-skip (${ROUTES.length} pages)`);
  const t = await (await fetch(base + '/vi/exness-turbo')).text();
  const node = JSON.parse(t.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'].find((n) => n['@id'] && n['@id'].endsWith('#rebate'));
  const props = node ? Object.fromEntries(node.additionalProperty.map((p) => [p.name, p.value])) : {};
  rec('SEO', 'rebate-offer', props['XAUUSD Standard'] === turboData.vi.calcProps.rates.std && props['Mã đối tác'] === EXNESS_CODE, `factual rebate offer on Turbo: ${JSON.stringify(props)}`);
}

function summary() {
  const by = new Map();
  for (const r of results) { const o = by.get(r.obl) || { pass: 0, fail: 0 }; r.ok ? o.pass++ : o.fail++; by.set(r.obl, o); }
  console.log('\n=== per obligation ===');
  const ids = [...new Set([...OBL.map((o) => o.id), ...by.keys()])];
  const manual = { 'PROMO-06': 'live refresh needs backend (snapshot + timestamp verified)', 'PROMO-13': 'hourly refresh needs backend (snapshot verified)', 'PROMO-20': 'Elementor runtime not needed; single init verified' };
  for (const id of ids) {
    const o = by.get(id);
    const label = o ? (o.fail ? `FAIL (${o.pass} pass / ${o.fail} fail)` : `PASS (${o.pass})`) : 'not automated';
    console.log(`${id.padEnd(9)} ${label}${manual[id] ? '  - note: ' + manual[id] : ''}`);
  }
  console.log('ledger-derived (ledger.json obl_*): bc_turbo_bar_until x2 -> PROMO-01/PERSIST; bc-theme x2, bc_consent_v1 x2, 6 generic local-storage sites, /cdn-cgi/trace -> T0 globals (not promo code); endpoint "e" = Next runtime fetch, not an app API');
  const fails = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - fails}/${results.length} checks passed, ${fails} failed`);
  process.exitCode = fails ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exitCode = 2; });
