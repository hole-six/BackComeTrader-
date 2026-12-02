// Side-by-side visual comparison of local /app screens against the REA source captures
// (docs/research/rea/app/screens/*.webp), task app-verify. Local pages are shot in demo mode with ?skin=source (the
// source colour tokens) so layout differences are not hidden by the gold re-skin, at the capture's own size.
// Also computes a coarse layout similarity: both images are reduced to a 48 x N luminance grid and compared.
//   node devtools/verify-app-compare-4379.cjs [--base=http://localhost:4379]
// Writes docs/research/rea/app/verify/compare/<screen>.png (source left, local right) and compare.json.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BASE = (process.argv.find((a) => a.startsWith('--base=')) || '--base=http://localhost:4379').slice(7);
const SHOTS = path.join(ROOT, 'docs', 'research', 'rea', 'app', 'screens');
const OUT = path.join(ROOT, 'docs', 'research', 'rea', 'app', 'verify', 'compare');

// [source capture (without -desktop/-390), local path, signed in]
const PAIRS = [
  ['auth-login', '/app/login', false], ['auth-register_skipIntro_true', '/app/register?skipIntro=true', false], ['auth-forgot-password', '/app/forgot-password', false],
  ['dashboard', '/app/dashboard', true], ['dashboard_exchanges', '/app/rebates/crypto', true], ['dashboard_forex-exchanges', '/app/rebates/forex', true],
  ['dashboard_exchanges_connect_type_forex', '/app/rebates/connect?type=forex', true], ['dashboard_exness-turbo', '/app/exness-turbo', true],
  ['dashboard_tasks', '/app/rewards/tasks', true], ['dashboard_rewards', '/app/rewards/shop', true], ['dashboard_referral', '/app/referral', true],
  ['dashboard_academy', '/app/academy', true], ['dashboard_support', '/app/support', true], ['dashboard_settings_profile', '/app/settings/profile', true],
  ['dashboard_settings_security', '/app/settings/security', true], ['dashboard_docs', '/app/docs', true], ['dashboard_install-app', '/app/install', true],
  ['dashboard_notifications', '/app/notifications', true], ['dashboard_404', '/app/404', true],
];
const extra = ['dashboard_transactions', 'dashboard_withdraw', 'dashboard_tools'];
for (const e of extra) if (fs.existsSync(path.join(SHOTS, e + '-desktop.webp'))) PAIRS.push([e, { dashboard_transactions: '/app/rebates/transactions', dashboard_withdraw: '/app/rebates/withdraw', dashboard_tools: '/app/tools' }[e], true]);

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const out = [];
  for (const [src, local, login] of PAIRS) for (const vp of ['desktop', '390']) {
    const file = path.join(SHOTS, `${src}-${vp}.webp`);
    if (!fs.existsSync(file)) continue;
    const w = vp === 'desktop' ? 1440 : 390;
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1, locale: 'en-US', timezoneId: 'Asia/Ho_Chi_Minh', serviceWorkers: 'block' });
    await ctx.route((u) => !/^https?:\/\/(localhost|127\.0\.0\.1)/.test(u.toString()), (r) => r.abort());
    await ctx.routeWebSocket(/.*/, () => {});
    await ctx.addInitScript((login) => { try { if (!sessionStorage.getItem('__i')) { sessionStorage.setItem('__i', '1'); localStorage.clear(); if (login) localStorage.setItem('bct_demo_session', '1'); localStorage.setItem('theme', 'dark'); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); localStorage.setItem('tg_link_prompt_snooze_until', String(Date.now() + 9e9)); } sessionStorage.setItem('bct_mode', 'demo'); } catch (e) {} }, login);
    const page = await ctx.newPage();
    // size of the source capture
    const b64 = fs.readFileSync(file).toString('base64');
    await page.setContent(`<img id=i src="data:image/webp;base64,${b64}">`);
    const [sw, sh] = await page.$eval('#i', (i) => [i.naturalWidth, i.naturalHeight]);
    await page.setViewportSize({ width: sw, height: Math.min(sh, 1600) });
    await page.goto(BASE + local + (local.includes('?') ? '&' : '?') + 'skin=source', { waitUntil: 'load' });
    await page.waitForTimeout(1500);
    const mine = await page.screenshot({ type: 'png' });
    // compose side by side + coarse similarity
    const res = await page.evaluate(async ({ a, b, sw, sh }) => {
      const load = (s) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = s; });
      const A = await load(a), B = await load(b);
      const h = Math.min(A.naturalHeight, B.naturalHeight, 1600);
      const c = document.createElement('canvas'); c.width = sw * 2 + 16; c.height = h; const x = c.getContext('2d');
      x.fillStyle = '#ff00ff'; x.fillRect(0, 0, c.width, h); x.drawImage(A, 0, 0); x.drawImage(B, sw + 16, 0);
      const grid = (img) => { const gw = 48, gh = Math.round(48 * h / sw); const k = document.createElement('canvas'); k.width = gw; k.height = gh; const g = k.getContext('2d'); g.drawImage(img, 0, 0, sw, h, 0, 0, gw, gh); const d = g.getImageData(0, 0, gw, gh).data; const v = []; for (let i = 0; i < d.length; i += 4) v.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]); return v; };
      const ga = grid(A), gb = grid(B); const ma = ga.reduce((s, v) => s + v, 0) / ga.length, mb = gb.reduce((s, v) => s + v, 0) / gb.length;
      let num = 0, da = 0, db = 0; for (let i = 0; i < ga.length; i++) { const p = ga[i] - ma, q = gb[i] - mb; num += p * q; da += p * p; db += q * q; }
      return { png: c.toDataURL('image/png'), corr: num / Math.sqrt(da * db || 1) };
    }, { a: `data:image/webp;base64,${b64}`, b: `data:image/png;base64,${mine.toString('base64')}`, sw, sh });
    const name = `${src}-${vp}.png`;
    fs.writeFileSync(path.join(OUT, name), Buffer.from(res.png.split(',')[1], 'base64'));
    out.push({ src, local, vp, size: [sw, sh], layoutCorr: Math.round(res.corr * 100) / 100, file: 'compare/' + name });
    console.log(vp.padEnd(7), String(Math.round(res.corr * 100) / 100).padEnd(5), local);
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, '..', 'compare.json'), JSON.stringify({ at: new Date().toISOString(), base: BASE, pairs: out }, null, 1));
})();
