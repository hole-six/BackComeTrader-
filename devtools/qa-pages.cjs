// QA-1 page sweep: local (port 4310) vs backcom.io at 1440 / 390, plus 375 overflow + console/network errors.
// usage: node qa-pages.cjs [--no-source] [--only=substr] [--shots]
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs/research/QA');
const SHOTS = path.join(OUT, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const LOCAL = 'http://localhost:4310';
const SRC = 'https://backcom.io';
const args = process.argv.slice(2);
const noSource = args.includes('--no-source');
const shots = args.includes('--shots');
const only = (args.find((a) => a.startsWith('--only=')) || '').slice(7);

const PAGES = [
  '/vi', '/en',
  '/vi/broker', '/vi/broker/exness', '/en/broker/xm',
  '/en/exchange', '/en/exchange/binance',
  '/vi/exness-turbo', '/vi/bonus',
  '/vi/tools', '/vi/tools/kiem-tra-tai-khoan', '/en/tools/economic-calendar',
  '/vi/blog',
  '/vi/cach-tinh-margin-margin-la-gi', '/en/backcom-xtb-rebate-supported-brokers', '/vi/bybit-co-uy-tin-khong',
  '/vi/about-us', '/en/contact-us',
  '/en/ma-gioi-thieu-backcom-crypto', '/en/refer-a-friend',
];
const APPS = ['/vi/tools/chart', '/en/library', '/vi/library/reminiscences-of-a-stock-operator/1'];

const INIT = () => {
  try {
    localStorage.setItem('bc_disc_v1', String(Date.now()));
    localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false }));
    localStorage.setItem('bc_riskbar_v1', '1');
  } catch (e) {}
};

async function settle(page) {
  await page.evaluate(async () => {
    const h = () => (document.documentElement || document.body || { scrollHeight: 0 }).scrollHeight;
    for (let y = 0; y < Math.min(h(), 30000); y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); }
    window.scrollTo(0, 0);
    document.querySelectorAll('[data-rv]').forEach((e) => e.classList.add('rv-in', 'rv-done'));
  }).catch(() => {});
  await page.waitForTimeout(500);
}

async function visit(ctx, url, { collect = false } = {}) {
  const page = await ctx.newPage();
  const errors = []; const bad = [];
  if (collect) {
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 240)); });
    page.on('pageerror', (e) => errors.push('pageerror: ' + String(e.message || e).slice(0, 240)));
    page.on('response', (r) => { const u = r.url(); if (u.startsWith(LOCAL) && r.status() >= 400) bad.push(r.status() + ' ' + u.replace(LOCAL, '')); });
    page.on('requestfailed', (r) => { const u = r.url(); if (u.startsWith(LOCAL)) bad.push('failed ' + u.replace(LOCAL, '')); });
  }
  let status = 0;
  try { const r = await page.goto(url, { waitUntil: 'load', timeout: 60000 }); status = r ? r.status() : 0; } catch (e) { errors.push('goto: ' + e.message.slice(0, 120)); }
  await page.waitForTimeout(800);
  await settle(page);
  return { page, errors, bad, status };
}

(async () => {
  const browser = await chromium.launch();
  const report = [];
  const list = [...PAGES, ...APPS].filter((p) => !only || p.includes(only));
  for (const p of list) {
    const isApp = APPS.includes(p);
    const row = { path: p };
    for (const vw of [1440, 390]) {
      const ctx = await browser.newContext({ viewport: { width: vw, height: 900 }, deviceScaleFactor: 1 });
      await ctx.addInitScript(INIT);
      const L = await visit(ctx, LOCAL + p, { collect: true });
      row[`local${vw}`] = { status: L.status, h: await L.page.evaluate(() => document.documentElement ? document.documentElement.scrollHeight : 0).catch(() => 0) };
      if (vw === 1440) { row.errors = L.errors; row.bad = [...new Set(L.bad)]; }
      if (shots) await L.page.screenshot({ path: path.join(SHOTS, `${p.replace(/\//g, '_')}.local.${vw}.png`), fullPage: true, clip: undefined }).catch(() => {});
      await L.page.close();
      if (!noSource && !isApp) {
        const S = await visit(ctx, SRC + p);
        row[`src${vw}`] = { status: S.status, h: await S.page.evaluate(() => document.documentElement ? document.documentElement.scrollHeight : 0).catch(() => 0) };
        if (shots) await S.page.screenshot({ path: path.join(SHOTS, `${p.replace(/\//g, '_')}.src.${vw}.png`), fullPage: true }).catch(() => {});
        await S.page.close();
      }
      await ctx.close();
    }
    // overflow at 375
    const ctx = await browser.newContext({ viewport: { width: 375, height: 800 } });
    await ctx.addInitScript(INIT);
    const O = await visit(ctx, LOCAL + p);
    row.overflow375 = await O.page.evaluate(() => {
      const vw = document.documentElement.clientWidth; const sw = document.documentElement.scrollWidth;
      const offenders = [];
      if (sw > vw + 1) {
        document.querySelectorAll('body *').forEach((el) => {
          const r = el.getBoundingClientRect(); if (r.width && r.right > vw + 1) {
            let clipped = false; for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) { const ov = getComputedStyle(a).overflowX; if (ov !== 'visible') { clipped = true; break; } }
            if (!clipped) offenders.push((el.tagName.toLowerCase() + '.' + [...el.classList].slice(0, 3).join('.')).slice(0, 80) + ' r=' + Math.round(r.right));
          }
        });
      }
      return { vw, sw, offenders: offenders.slice(0, 8) };
    });
    await O.page.close(); await ctx.close();
    report.push(row);
    const d = (a, b) => (a && b ? `${a.h}/${b.h} (${Math.round((a.h / b.h - 1) * 100)}%)` : a ? `${a.h}` : '-');
    console.log(`${p}\n  h1440 ${d(row.local1440, row.src1440)}  h390 ${d(row.local390, row.src390)}  overflow375 ${row.overflow375.sw > row.overflow375.vw + 1 ? 'YES ' + row.overflow375.sw + ' ' + row.overflow375.offenders.join(' | ') : 'no'}`);
    if (row.errors.length) console.log('  console:', row.errors.slice(0, 5).join(' || '));
    if (row.bad.length) console.log('  404s:', row.bad.slice(0, 6).join(' , '));
  }
  fs.writeFileSync(path.join(OUT, 'qa-pages.json'), JSON.stringify(report, null, 1));
  await browser.close();
})();
