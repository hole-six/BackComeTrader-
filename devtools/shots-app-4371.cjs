// Screenshots of the app shell + auth + dashboard (builder 1) in demo mode, plus side-by-side sheets next to the REA
// source screens. Usage (from the repo root, server on 4371):
//   node devtools/shots-app-4371.cjs [--base=http://localhost:4371] [--only=dashboard,login] [--themes=dark,light] [--sizes=desktop,390] [--lang=en]
// Output: docs/research/app-4371/shots/<name>-<size>-<theme>[-vi].png and .../compare/<name>-<size>-<theme>.png
// (ours left, source right). Clock frozen at 2026-12-01T12:00Z like the REA vectors; outside network blocked.
const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const ROOT = path.join(__dirname, '..');
const BASE = arg('base', 'http://localhost:4371');
const OUT = path.join(ROOT, 'docs', 'research', 'app-4371', 'shots');
const CMP = path.join(ROOT, 'docs', 'research', 'app-4371', 'compare');
const SRC = path.join(ROOT, 'docs', 'research', 'rea', 'app', 'screens');
// name: [app path, signed in, source screen stem (or {dark, light}), optional action]
const PAGES = {
  dashboard: ['/dashboard', true, { dark: 'state-dashboard--mock-populated', light: 'state-dashboard-light' }],
  notifications: ['/dashboard', true, 'state-notifications-dropdown--mock', async (p) => { await p.click('[data-bell] [data-dd-btn]'); await p.waitForTimeout(500); }, 'desktop'],
  'account-menu': ['/dashboard', true, 'state-account-menu', async (p) => { await p.click('.ap-dd-user [data-dd-btn]'); await p.waitForTimeout(300); }, 'desktop'],
  'lang-menu': ['/dashboard', true, 'state-language-menu', async (p) => { await p.click('.ap-dd-lang [data-dd-btn]'); await p.waitForTimeout(300); }, 'desktop'],
  collapsed: ['/dashboard', true, 'state-sidebar-collapsed', async (p) => { await p.click('[data-collapse]'); await p.waitForTimeout(500); }, 'desktop'],
  'balance-hidden': ['/dashboard', true, 'state-balance-hidden', async (p) => { await p.click('[data-eye]'); await p.waitForTimeout(300); }, 'desktop'],
  'campaign-modal': ['/dashboard', true, 'state-campaign-modal', async (p) => { await p.click('[data-camp="0"]'); await p.waitForTimeout(400); }, 'desktop'],
  drawer: ['/dashboard', true, 'state-mobile-drawer', async (p) => { await p.click('[data-drawer-open]'); await p.waitForTimeout(500); }, '390'],
  login: ['/login', false, 'auth-login'],
  'login-empty': ['/login?skipIntro=true', false, 'auth-login--empty-submit', async (p) => { await p.click('form [type=submit]'); await p.waitForTimeout(300); }, 'desktop'],
  register: ['/register', false, 'auth-register'],
  'register-form': ['/register?skipIntro=true', false, 'auth-register_skipIntro_true'],
  forgot: ['/forgot-password', false, 'auth-forgot-password'],
  reset: ['/reset-password?token=demo&email=demo@example.com', false, 'auth-auth_reset-password'],
};
const only = arg('only', ''); const themes = arg('themes', 'dark,light').split(','); const sizes = arg('sizes', 'desktop,390').split(','); const lang = arg('lang', 'en');

(async () => {
  fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(CMP, { recursive: true });
  const browser = await chromium.launch();
  const made = [];
  for (const size of sizes) for (const theme of themes) for (const signed of [true, false]) {
    const ctx = await browser.newContext({ viewport: size === '390' ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: 1, colorScheme: theme, locale: lang === 'vi' ? 'vi-VN' : 'en-US', timezoneId: 'Asia/Ho_Chi_Minh' });
    await ctx.addInitScript(([th, signed]) => { try { if (!sessionStorage.getItem('__s')) { sessionStorage.setItem('__s', '1'); localStorage.clear(); if (signed) localStorage.setItem('bct_demo_session', '1'); localStorage.setItem('theme', th); localStorage.setItem('tg_link_prompt_snooze_until', String(Date.now() + 9e9)); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.parse('2026-11-30T00:00:00Z'), analytics: false, marketing: false })); } sessionStorage.setItem('bct_mode', 'demo'); } catch (e) {} }, [theme, signed]);
    await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
    for (const [name, [p, needSign, src, act, onlySize]] of Object.entries(PAGES)) {
      if (needSign !== signed || (only && !only.split(',').includes(name)) || (onlySize && onlySize !== size)) continue;
      const page = await ctx.newPage();
      await page.clock.install({ time: new Date('2026-12-01T12:00:00Z') });
      page.on('pageerror', (e) => console.log('  pageerror', name, e.message));
      await page.goto(`${BASE}${lang === 'vi' ? '/vi' : ''}/app${p}`, { waitUntil: 'load' });
      await page.clock.runFor(3500).catch(() => {});
      await page.waitForTimeout(500);
      if (act) await act(page).catch((e) => console.log('  action failed', name, e.message.split('\n')[0]));
      await page.clock.runFor(1500).catch(() => {});
      const file = path.join(OUT, `${name}-${size}-${theme}${lang === 'vi' ? '-vi' : ''}.png`);
      await page.screenshot({ path: file, fullPage: size === '390' && !act });
      await page.close();
      const stem = typeof src === 'object' ? src[theme] || src.dark : src;
      const srcFile = path.join(SRC, `${stem}-${size}.webp`);
      made.push({ name, size, theme, file, src: fs.existsSync(srcFile) ? srcFile : null });
      console.log('shot', path.relative(ROOT, file));
    }
    await ctx.close();
  }
  // side-by-side sheets: ours | source
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  for (const m of made) {
    if (!m.src) continue;
    const a = 'data:image/png;base64,' + fs.readFileSync(m.file).toString('base64');
    const b = 'data:image/webp;base64,' + fs.readFileSync(m.src).toString('base64');
    const w = m.size === '390' ? 390 : 1440;
    await page.setViewportSize({ width: w * 2 + 48, height: 900 });
    await page.setContent(`<body style="margin:0;background:#222;font:14px system-ui;color:#eee;display:flex;gap:16px;padding:16px;align-items:flex-start"><figure style="margin:0;width:${w}px"><figcaption>BackComTrader (${m.theme})</figcaption><img src="${a}" style="width:${w}px"></figure><figure style="margin:0;width:${w}px"><figcaption>source: ${path.basename(m.src)}</figcaption><img src="${b}" style="width:${w}px"></figure></body>`);
    await page.waitForTimeout(100);
    await page.screenshot({ path: path.join(CMP, `${m.name}-${m.size}-${m.theme}.png`), fullPage: true });
  }
  await browser.close();
  console.log(`${made.length} shots, ${made.filter((m) => m.src).length} compare sheets -> ${path.relative(ROOT, CMP)}`);
})().catch((e) => { console.error(e); process.exit(1); });
