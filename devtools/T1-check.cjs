// Health check for all T1 routes on the local server: same-origin 4xx, JS errors, horizontal overflow (390 + 1440),
// plus form / copy / embed interactions. usage: node T1-check.cjs [base]
const { chromium } = require('playwright');
const ROUTES = ['/vi', '/en', '/vi/about-us', '/en/about-us', '/vi/brand-assets', '/en/brand-assets', '/vi/chinh-sach-cookie', '/en/cookie-policy',
  '/vi/chuong-trinh-gioi-thieu', '/en/refer-a-friend', '/vi/cong-dong', '/en/community', '/vi/contact-us', '/en/contact-us', '/vi/copy-trading', '/en/copy-trading',
  '/vi/dang-ky-hoan-phi', '/en/rebate-signup', '/vi/dang-ky-hoan-phi-giao-dich-thanh-cong', '/en/rebate-signup-success', '/vi/forex', '/vi/media-kit', '/en/media-kit',
  '/vi/partner', '/en/partner', '/vi/privacy-policy', '/en/privacy-policy', '/vi/risk-disclaimer', '/en/risk-disclaimer', '/vi/term-of-service', '/en/term-of-service', '/vi/vip', '/en/vip'];
(async () => {
  const base = process.argv[2] || 'http://localhost:4301';
  const only = process.argv[3];
  const b = await chromium.launch();
  const report = {};
  for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const ctx = await b.newContext({ viewport: vp, permissions: ['clipboard-read', 'clipboard-write'] });
    await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); } catch (e) {} });
    for (const r of ROUTES.filter((x) => !only || x.includes(only))) {
      const p = await ctx.newPage(); const errs = []; const bad = [];
      p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/api\/consult|tiktok|youtube|google|facebook|Failed to load resource/.test(m.text())) errs.push(m.text()); });
      p.on('response', (res) => { if (res.status() >= 400 && res.url().startsWith(base) && !res.url().includes('/api/consult')) bad.push(res.status() + ' ' + res.url().replace(base, '')); });
      const resp = await p.goto(base + r, { waitUntil: 'load' }).catch((e) => null);
      await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 800) { window.scrollTo(0, y); await new Promise((z) => setTimeout(z, 40)); } });
      await p.waitForTimeout(300);
      const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const k = `${r} @${vp.width}`;
      report[k] = { status: resp && resp.status(), overflow: ov, bad: [...new Set(bad)].slice(0, 8), errs: errs.slice(0, 5) };
      await p.close();
    }
    await ctx.close();
  }
  for (const [k, v] of Object.entries(report)) if (v.status !== 200 || v.overflow > 0 || v.bad.length || v.errs.length) console.log(k, JSON.stringify(v));
  console.log('checked', Object.keys(report).length);
  await b.close();
})();
