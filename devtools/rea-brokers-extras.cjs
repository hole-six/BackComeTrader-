// REA brokers area: extra behaviour probes on live backcom.io (one headless chromium, closed at the end).
// 1) UTM attribution -> partner link rewrite, 2) count-up animation timing, 3) hash deep-link to "existing account" tab,
// 4) copy button state, 5) mobile (390px) layout facts: sticky mobile CTA bar, table/card switches.
// Usage: node devtools/rea-brokers-extras.cjs <outJson>
const { chromium } = require('playwright');
const fs = require('fs');
const dismiss = () => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_turbo_bar_until', String(Date.now() + 864e5)); } catch {} };
(async () => {
  const out = {};
  const browser = await chromium.launch();
  const step = async (name, fn) => { const t = Date.now(); try { out[name] = await fn(); } catch (e) { out[name] = { error: e.message.split('\n')[0] }; } console.log(name, ((Date.now() - t) / 1000).toFixed(0) + 's', out[name].error || 'ok'); };
  try {
    // 1) attribution
    if (!process.env.ONLY_HASH) await step('attribution', async () => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
      await ctx.addInitScript(dismiss);
      const page = await ctx.newPage();
      const res = {};
      for (const [label, qs] of [['other-campaign', '?utm_source=fb&utm_campaign=summer'], ['exness-1111', '?utm_source=fb&utm_medium=cpc&utm_campaign=exness-1111&fbclid=abc']]) {
        await page.goto('https://backcom.io/vi/broker/exness' + qs, { waitUntil: 'domcontentloaded', timeout: 90000 });
        await page.locator('.bk4-calc').waitFor({ state: 'visible', timeout: 60000 });
        await page.waitForTimeout(9000);
        const ss = await page.evaluate(() => sessionStorage.getItem('bc_ad_src'));
        const a = page.locator('#bk2-cta a.bk2-cta').first();
        const before = await a.getAttribute('href');
        await a.dispatchEvent('contextmenu');
        const after = await a.getAttribute('href');
        // app.backcom.io login link gets utm_* appended
        const app = page.locator('a[href^="https://app.backcom.io"]').first();
        const appBefore = await app.getAttribute('href').catch(() => null);
        await app.dispatchEvent('contextmenu').catch(() => {});
        const appAfter = await app.getAttribute('href').catch(() => null);
        res[label] = { query: qs, sessionStorage_bc_ad_src: ss, cta: { before, after }, appLink: { before: appBefore, after: appAfter } };
      }
      // persistence across navigation within the session (no utm on second page)
      await page.goto('https://backcom.io/vi/broker/xm', { waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.waitForTimeout(4000);
      const a2 = page.locator('#bk2-cta a.bk2-cta').first();
      const b2 = await a2.getAttribute('href');
      await a2.dispatchEvent('contextmenu');
      res.secondPageNoUtm = { sessionStorage_bc_ad_src: await page.evaluate(() => sessionStorage.getItem('bc_ad_src')), cta: { before: b2, after: await a2.getAttribute('href') } };
      // copy button
      const copy = page.locator('#bk2-cta [data-copy]').first();
      const lbl = async () => copy.evaluate((e) => [e.querySelector('.bk2-copy-lbl span')?.textContent ?? e.innerText, e.classList.contains('is-done')]);
      const c0 = await lbl();
      await copy.click({ timeout: 15000 });
      await page.waitForTimeout(200);
      const c1 = await lbl();
      const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => null));
      await page.waitForTimeout(1700);
      const c2 = await lbl();
      res.copyButton = { dataCopy: await copy.getAttribute('data-copy'), dataDone: await copy.getAttribute('data-done'), before: c0, after200ms: c1, clipboard: clip, after1900ms: c2 };
      await ctx.close();
      return res;
    });
    // 2) count-up animation timing (no reduced motion)
    if (!process.env.ONLY_HASH) await step('countup', async () => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'no-preference' });
      await ctx.addInitScript(dismiss);
      const page = await ctx.newPage();
      await page.goto('https://backcom.io/vi/broker/exness', { waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.locator('.bk4-calc').waitFor({ state: 'visible', timeout: 60000 });
      await page.waitForTimeout(1500);
      const samples = await page.evaluate(async () => {
        const big = document.querySelector('.bk4-calc .bk4-big');
        const chip = [...document.querySelectorAll('.bk4-calc .bk4-chip-btn')].find((b) => b.textContent.startsWith('200'));
        const s = [];
        const t0 = performance.now();
        chip.click();
        await new Promise((res) => { const tick = () => { s.push([Math.round(performance.now() - t0), big.textContent]); if (performance.now() - t0 < 600) requestAnimationFrame(tick); else res(); }; requestAnimationFrame(tick); });
        return s.filter((x, i, a) => i === 0 || x[1] !== a[i - 1][1]);
      });
      await ctx.close();
      return { from: '$79.6 (10 lot)', to: '$1,592 (200 lot)', samples };
    });
    // 3) hash deep link to existing-account tab + 5) mobile facts
    await step('hashAndMobile', async () => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
      await ctx.addInitScript(dismiss);
      const page = await ctx.newPage();
      await page.goto('https://backcom.io/vi/broker/exness#da-co-tai-khoan', { waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.locator('.bk4-calc').waitFor({ state: 'attached', timeout: 60000 });
      await page.waitForTimeout(9000);
      const hash = await page.evaluate(() => ({ bk2g1: document.getElementById('bk2g1')?.checked, bk2g2: document.getElementById('bk2g2')?.checked, scrollY: Math.round(scrollY), guideTop: Math.round(document.getElementById('huong-dan').getBoundingClientRect().top) }));
      const mbar0 = await page.evaluate(() => { const b = document.getElementById('bk2-mbar'); return { exists: !!b, hidden: b?.hidden, htmlAttr: document.documentElement.hasAttribute('data-bk-mbar'), h: document.documentElement.style.getPropertyValue('--bk-mbar-h') }; });
      await page.evaluate(() => document.getElementById('tinh-hoan-phi').scrollIntoView());
      await page.mouse.wheel(0, 300);
      await page.waitForTimeout(1200);
      const mbar1 = await page.evaluate(() => { const b = document.getElementById('bk2-mbar'); return { hidden: b?.hidden, htmlAttr: document.documentElement.hasAttribute('data-bk-mbar'), h: document.documentElement.style.getPropertyValue('--bk-mbar-h'), text: b?.innerText.replace(/\s+/g, ' ').trim().slice(0, 160), readPct: [...document.querySelectorAll('.bk2 [data-read-pct]')].map((e) => e.textContent) }; });
      const calc = await page.evaluate(() => { const c = document.querySelector('.bk4-calc'); const cs = getComputedStyle(c); return { gridTemplateColumns: cs.gridTemplateColumns, width: c.getBoundingClientRect().width }; });
      const docW = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      await page.goto('https://backcom.io/vi/broker', { waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.waitForTimeout(4000);
      const hub = await page.evaluate(() => { const head = document.querySelector('.bkh-head'); const lbl = document.querySelector('.bkh-row .bkh-lbl'); return { headDisplay: head && getComputedStyle(head).display, rowLabelDisplay: lbl && getComputedStyle(lbl).display, docW: document.documentElement.scrollWidth }; });
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForTimeout(500);
      const hubDesk = await page.evaluate(() => { const head = document.querySelector('.bkh-head'); const lbl = document.querySelector('.bkh-row .bkh-lbl'); return { headDisplay: head && getComputedStyle(head).display, rowLabelDisplay: lbl && getComputedStyle(lbl).display }; });
      await ctx.close();
      return { hashDeepLink: hash, mobileBarAtTop: mbar0, mobileBarAfterScroll: mbar1, calcAt390: calc, docScrollWidthVsViewport: docW, hubAt390: hub, hubAt1440: hubDesk };
    });
  } finally {
    await browser.close();
  }
  const prev = fs.existsSync(process.argv[2]) ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) : {};
  fs.writeFileSync(process.argv[2], JSON.stringify({ ...prev, ...out }, null, 1));
})();
