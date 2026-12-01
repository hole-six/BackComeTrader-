// QA final sweep: console errors, uncaught page errors, failed local requests and horizontal overflow at 375 px
// (plus a 1440 px pass for page errors) over ~60 representative pages of the local dist build.
// Every non-localhost request is aborted, so nothing reaches backcom.io or third parties; console noise caused by
// those aborts (net::ERR_FAILED on external URLs) is reported separately and does not count as a failure.
// Usage (from devtools/): node qa-final-sweep.cjs [--base=http://localhost:4341] [--json=out.json]
const { chromium } = require('playwright');
const fs = require('fs');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const BASE = arg('base', 'http://localhost:4341').replace(/\/$/, '');

const PAGES = [
  // home + static (T1)
  '/vi', '/en', '/vi/about-us', '/en/contact-us', '/vi/term-of-service', '/en/privacy-policy', '/vi/chinh-sach-cookie',
  '/vi/brand-assets', '/en/media-kit', '/vi/partner', '/vi/cong-dong', '/en/vip', '/vi/chuong-trinh-gioi-thieu',
  '/en/rebate-signup', '/vi/dang-ky-hoan-phi', '/vi/forex', '/en/ma-gioi-thieu-backcom-crypto', '/vi/copy-trading', '/vi/canh-bao-rui-ro',
  '/en/risk-warning', '/vi/go/telegram',
  // brokers / exchanges (T2)
  '/vi/broker', '/en/broker', '/vi/broker/exness', '/en/broker/xm', '/vi/broker/icmarkets', '/en/exchange',
  '/en/exchange/okx', '/en/exchange/binance', '/vi/exchange', '/vi/so-sanh-hoan-phi-cac-san', '/en/so-sanh-hoan-phi-cac-san',
  // promos (T3)
  '/vi/bonus', '/en/bonus', '/vi/exness-turbo', '/vi/xm-lucky-draw', '/vi/lamboea', '/en/okx-bot', '/vi/su-kien-san',
  // tools (T4) + chart (T6)
  '/vi/tools', '/en/tools', '/vi/tools/position-size-calculator', '/en/tools/economic-calendar',
  '/vi/tools/gio-giao-dich-forex', '/en/tools/candlestick-patterns', '/vi/tools/kiem-tra-tai-khoan',
  '/en/tools/fear-greed-index', '/vi/tools/chart', '/en/tools/chart',
  // blog (T5)
  '/vi/blog', '/en/blog', '/vi/blog/forex', '/vi/author/backcom', '/vi/sideway-la-gi-thi-truong-di-ngang-forex',
  '/vi/cach-tinh-lot-xm-theo-loai-tai-khoan', '/en/crypto-deposit-memo-tag-explained', '/en/oco-order-crypto-explained',
  // library (T7)
  '/vi/library', '/en/library', '/vi/library/books', '/vi/library/money-mania-madness-of-crowds',
  '/vi/library/money-mania-madness-of-crowds/1', '/vi/library/articles/1011-whale-la-ai', '/en/library/contact',
  // system + AI hub
  '/404.html', '/en/styleguide', '/ai/html/index.html', '/ai/html/en/index.html', '/ai/html/vi/entities/backcom.html',
  '/ai/html/en/compare/backcom-vn-vs-backcomhub.html',
];

(async () => {
  const browser = await chromium.launch({ headless: true });
  const results = [];
  for (const vp of [{ w: 375, h: 812, tag: '375' }, { w: 1440, h: 900, tag: '1440' }]) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, serviceWorkers: 'block' });
    await ctx.route('**/*', (r) => {
      const u = r.request().url();
      return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(u) ? r.continue() : r.abort();
    });
    for (const path of PAGES) {
      const page = await ctx.newPage();
      const rec = { path, vp: vp.tag, status: 0, consoleErrors: [], externalNoise: 0, pageErrors: [], localFailed: [], overflow: null };
      page.on('console', (m) => {
        if (m.type() !== 'error') return;
        const t = m.text(); const loc = (m.location() || {}).url || '';
        if (/ERR_FAILED|ERR_BLOCKED|net::/.test(t) && !/localhost|127\.0\.0\.1/.test(loc + t)) { rec.externalNoise++; return; }
        if (/Failed to load resource/.test(t) && loc && !/localhost|127\.0\.0\.1/.test(loc)) { rec.externalNoise++; return; }
        rec.consoleErrors.push((t + (loc ? ` @ ${loc.replace(BASE, '')}` : '')).slice(0, 300));
      });
      page.on('pageerror', (e) => rec.pageErrors.push(String(e.message || e).slice(0, 300)));
      page.on('response', (r) => { const u = r.url(); if (u.startsWith(BASE) && r.status() >= 400 && u !== BASE + path) rec.localFailed.push(`${r.status()} ${u.replace(BASE, '')}`); });
      try {
        const resp = await page.goto(BASE + path, { waitUntil: 'load', timeout: 45000 });
        rec.status = resp ? resp.status() : 0;
        await page.waitForTimeout(1200);
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
        await page.waitForTimeout(400);
        rec.overflow = await page.evaluate(() => {
          const de = document.documentElement; const vw = de.clientWidth;
          const sw = Math.max(de.scrollWidth, document.body ? document.body.scrollWidth : 0);
          if (sw <= vw + 1) return null;
          const offenders = [];
          for (const el of document.querySelectorAll('body *')) {
            const r = el.getBoundingClientRect();
            if (r.right > vw + 1 && r.width > 0) {
              let p = el.parentElement, clipped = false;
              while (p && p !== document.body) { const s = getComputedStyle(p); if (/(hidden|auto|scroll|clip)/.test(s.overflowX)) { clipped = true; break; } p = p.parentElement; }
              if (!clipped) offenders.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''} r=${Math.round(r.right)}`);
            }
            if (offenders.length >= 5) break;
          }
          return { scrollWidth: sw, viewport: vw, offenders };
        });
      } catch (e) { rec.pageErrors.push('NAV: ' + String(e.message).slice(0, 200)); }
      if (vp.tag !== '375') rec.overflow = null; // overflow is judged at 375 only
      results.push(rec);
      const bad = rec.consoleErrors.length + rec.pageErrors.length + rec.localFailed.length + (rec.overflow ? 1 : 0);
      console.log(`${bad ? 'FAIL' : 'ok  '} ${vp.tag} ${rec.status} ${path}${bad ? '  ' + JSON.stringify({ c: rec.consoleErrors, p: rec.pageErrors, f: rec.localFailed, o: rec.overflow }) : ''}`);
      await page.close();
    }
    await ctx.close();
  }
  await browser.close();
  const fails = results.filter((r) => r.consoleErrors.length || r.pageErrors.length || r.localFailed.length || r.overflow || r.status >= 400 && r.path !== '/404.html');
  const summary = { base: BASE, pages: PAGES.length, loads: results.length, failing: fails.length,
    consoleErrors: results.reduce((s, r) => s + r.consoleErrors.length, 0), pageErrors: results.reduce((s, r) => s + r.pageErrors.length, 0),
    localFailed: results.reduce((s, r) => s + r.localFailed.length, 0), overflow375: results.filter((r) => r.overflow).length,
    externalAbortNoise: results.reduce((s, r) => s + r.externalNoise, 0) };
  console.log('\nSUMMARY ' + JSON.stringify(summary));
  const j = arg('json', ''); if (j) fs.writeFileSync(j, JSON.stringify({ summary, results }, null, 1));
  process.exitCode = fails.length ? 1 : 0;
})();
