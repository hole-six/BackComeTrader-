// Screenshots of the app money-flow pages (builder 3) in demo mode. Usage (from devtools/):
//   node shots-app-4372.cjs [--base=http://localhost:4372] [--only=crypto,forex] [--themes=dark,light] [--sizes=desktop,390] [--lang=en]
// Output: docs/research/app-money/shots/<page>-<size>-<theme>[-vi].png. Clock frozen at 2026-12-01T12:00Z (same as the REA vectors).
const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const BASE = arg('base', 'http://localhost:4372');
const OUT = path.join(__dirname, '..', 'docs', 'research', 'app-money', 'shots');
const PAGES = {
  crypto: '/rebates/crypto', forex: '/rebates/forex', 'crypto-detail': '/rebates/crypto/detail?id=11', 'forex-detail': '/rebates/forex/detail?id=7',
  'crypto-404': '/rebates/crypto/detail?id=1', connect: '/rebates/connect?type=crypto', 'connect-forex': '/rebates/connect?type=forex',
  transactions: '/rebates/transactions', withdraw: '/rebates/withdraw', turbo: '/exness-turbo',
};
// builder 1's api.js had raw U+2028/U+2029 inside a regex literal (a syntax error in browsers); escape them in flight
// for testing only (no-op once the file is fixed). Exported for parity-app-4372.cjs.
async function fixApi(ctx) {
  await ctx.route(/\/assets\/js\/app\/api\.js/, async (r) => {
    const res = await r.fetch(); const LS = String.fromCharCode(0x2028), PS = String.fromCharCode(0x2029); const body = (await res.text()).split(LS).join(String.fromCharCode(92) + 'u2028').split(PS).join(String.fromCharCode(92) + 'u2029');
    await r.fulfill({ response: res, body, headers: { ...res.headers(), 'content-type': 'text/javascript' } });
  });
}
module.exports = { fixApi };
const only = arg('only', ''); const themes = arg('themes', 'dark').split(','); const sizes = arg('sizes', 'desktop').split(','); const lang = arg('lang', 'en');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  for (const size of sizes) for (const theme of themes) {
    const ctx = await browser.newContext({ viewport: size === '390' ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: 1, colorScheme: theme, reducedMotion: 'reduce', timezoneId: 'Asia/Ho_Chi_Minh' });
    await ctx.addInitScript(([th]) => { try { localStorage.setItem('bct_demo_session', '1'); localStorage.setItem('theme', th); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.parse('2026-11-30T00:00:00Z'), analytics: false, marketing: false })); sessionStorage.setItem('bct_mode', 'demo'); } catch (e) {} }, [theme]);
    await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
    await fixApi(ctx);
    const page = await ctx.newPage();
    await page.clock.install({ time: new Date('2026-12-01T12:00:00Z') });
    page.on('pageerror', (e) => console.log('  pageerror', e.message));
    for (const [name, p] of Object.entries(PAGES)) {
      if (only && !only.split(',').includes(name)) continue;
      const url = `${BASE}${lang === 'vi' ? '/vi' : ''}/app${p}`;
      await page.goto(url, { waitUntil: 'load' });
      await page.clock.runFor(4000).catch(() => {});
      await page.waitForTimeout(400);
      const file = path.join(OUT, `${name}-${size}-${theme}${lang === 'vi' ? '-vi' : ''}.png`);
      await page.screenshot({ path: file, fullPage: true });
      console.log('shot', path.relative(process.cwd(), file));
    }
    await ctx.close();
  }
  await browser.close();
})();
