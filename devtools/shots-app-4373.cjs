// Screenshots + smoke for app builder "programs + settings" (port 4373): desktop 1440 and 390, dark and light.
//   node devtools/shots-app-4373.cjs [--base=http://localhost:4373] [--only=settings] [--themes=dark,light] [--no-shots]
// Writes docs/research/app-4373/shots/<slug>-<w>-<theme>.png and prints page errors + horizontal overflow per page.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const BASE = arg('base', 'http://localhost:4373');
const ONLY = arg('only', '');
const THEMES = arg('themes', 'dark,light').split(',');
const NOSHOTS = process.argv.includes('--no-shots');
const WIDTHS = arg('widths', '1440,390').split(',').map(Number);
const OUT = path.join(ROOT, 'docs', 'research', 'app-4373', 'shots');
const PAGES = [
  'rewards/tasks', 'rewards/shop', 'referral', 'academy', 'academy/forex-basics', 'academy/forex-basics/what-is-forex', 'academy/forex-basics/quiz/1',
  'tools', 'tools/position-size-calculator', 'tools/rebate-comparison', 'tools/economic-calendar', 'tools/fear-greed-index', 'tools/forex-market-hours', 'tools/candlestick-patterns',
  'support', 'support/new', 'support/1042', 'support/1',
  'settings/profile', 'settings/security', 'settings/wallets', 'settings/telegram', 'settings/emails',
  'docs', 'docs/start', 'docs/withdraw', 'docs/faq', 'docs/exchanges', 'docs/exchanges/okx', 'install',
];
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const bad = [];
  for (const theme of THEMES) for (const w of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: w > 500 ? 900 : 844 }, deviceScaleFactor: 1, timezoneId: 'Asia/Ho_Chi_Minh' });
    await ctx.addInitScript((theme) => { try { if (!sessionStorage.getItem('__i')) { sessionStorage.setItem('__i', '1'); localStorage.setItem('bct_demo_session', '1'); localStorage.setItem('theme', theme); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); localStorage.setItem('tg_link_prompt_snooze_until', String(Date.now() + 9e9)); } } catch (e) {} }, theme);
    await ctx.route(/binance|stream\./, (r) => r.abort());
    for (const p of PAGES.filter((x) => !ONLY || x.includes(ONLY))) {
      for (const lang of ['en']) {
        const page = await ctx.newPage();
        const errs = [];
        page.on('pageerror', (e) => errs.push(e.message));
        page.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|ERR_FAILED|net::/.test(m.text())) errs.push('console: ' + m.text()); });
        const u = `${BASE}${lang === 'vi' ? '/vi' : ''}/app/${p}?demo=1`;
        await page.goto(u, { waitUntil: 'networkidle' }).catch(() => {});
        await page.waitForTimeout(900);
        const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, demo: !!document.querySelector('.ap-demo'), h1: (document.querySelector('h1') || {}).textContent || '' }));
        const over = m.sw > m.cw + 1;
        if (errs.length || over) bad.push({ p, w, theme, errs, over: over ? `${m.sw}>${m.cw}` : '' });
        console.log(`${errs.length || over ? 'BAD ' : 'ok  '} ${w} ${theme} /app/${p}  h1="${m.h1.trim().slice(0, 40)}" demo=${m.demo}${over ? ` OVERFLOW ${m.sw}>${m.cw}` : ''}${errs.length ? '  ERR ' + errs.slice(0, 3).join(' | ') : ''}`);
        if (!NOSHOTS) await page.screenshot({ path: path.join(OUT, `${p.replace(/\//g, '_')}-${w}-${theme}.png`), fullPage: w < 500 ? false : true });
        await page.close();
      }
    }
    await ctx.close();
  }
  await browser.close();
  console.log(`\n${bad.length} problem page(s)`);
  process.exitCode = bad.length ? 1 : 0;
})();
