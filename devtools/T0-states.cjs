// Capture header/menu/drawer/cookie states. usage: node T0-states.cjs <baseUrl> <prefix> [lang]
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const OUT = path.join(__dirname, '../docs/research/T0-foundation');
(async () => {
  const base = process.argv[2] || 'https://backcom.io'; const pre = process.argv[3] || 'src'; const lang = process.argv[4] || 'vi'; const PATH = process.argv[5] || ('/' + lang);
  const b = await chromium.launch();
  async function page(w, h, theme, extra = {}) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addInitScript(([theme, extra]) => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); localStorage.setItem('bc-theme', theme); for (const k in extra) localStorage.setItem(k, extra[k]); } catch (e) {} }, [theme, extra]);
    const p = await ctx.newPage(); await p.goto(base + PATH, { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(1200); return [ctx, p];
  }
  const shot = async (p, n, clip) => { for (let k = 0; k < 3; k++) { try { return await p.screenshot({ path: `${OUT}/shots/${pre}-${lang}-${n}.png`, clip, timeout: 15000 }); } catch (e) { console.error('retry', n); } } };
  for (const theme of ['dark', 'light']) {
    let [ctx, p] = await page(1440, 900, theme);
    await shot(p, `d-${theme}-header`, { x: 0, y: 0, width: 1440, height: 140 });
    const items = await p.$$('header nav details[data-bcnav-bar] > summary');
    for (let i = 0; i < items.length; i++) {
      await items[i].hover(); await p.waitForTimeout(450);
      await shot(p, `d-${theme}-menu${i}`, { x: 0, y: 0, width: 1440, height: 640 });
      if (i === 0) { const c = await p.$('header [data-sub=crypto]'); if (c) { await c.hover(); await p.waitForTimeout(400); await shot(p, `d-${theme}-menu0-crypto`, { x: 0, y: 0, width: 1440, height: 640 }); } }
      await p.mouse.move(700, 800); await p.waitForTimeout(400);
    }
    const lang = await p.$('header details[data-bc-lang] > summary, header .ml-auto > details:first-of-type > summary');
    if (lang) { await lang.click(); await p.waitForTimeout(300); await shot(p, `d-${theme}-lang`, { x: 700, y: 0, width: 740, height: 600 }); await p.keyboard.press('Escape'); }
    await ctx.close();
    [ctx, p] = await page(390, 844, theme);
    await shot(p, `m-${theme}-header`, { x: 0, y: 0, width: 390, height: 140 });
    const btn = await p.$('header details[data-bc-drawer] > summary, header .ml-auto > details:last-of-type > summary');
    if (btn) { await btn.click(); await p.waitForTimeout(500); await shot(p, `m-${theme}-drawer`); const secs = await p.$('header details[data-bc-drawer] nav details > summary, header .ml-auto > details:last-of-type nav details > summary'); if (secs[1]) { await secs[1].click(); await p.waitForTimeout(300); await shot(p, `m-${theme}-drawer-sec`); } }
    await ctx.close();
  }
  // cookie banner + panel (fresh consent)
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); } catch (e) {} });
  const p = await ctx.newPage(); await p.goto(base + PATH, { waitUntil: 'load' }); await p.waitForTimeout(2000);
  await shot(p, 'd-cookie-bar');
  fs.writeFileSync(`${OUT}/src/${pre}-${lang}-cookie-bar.html`, await p.evaluate(() => document.querySelector('.bc-ck-bar')?.outerHTML || ''));
  const set = await p.$('.bc-ck-bar .is-quiet, .bc-ck-bar button');
  if (set) { await set.click(); await p.waitForTimeout(600); await shot(p, 'd-cookie-panel'); fs.writeFileSync(`${OUT}/src/${pre}-${lang}-cookie-panel.html`, await p.evaluate(() => document.querySelector('.bc-ck-scrim')?.outerHTML || '')); }
  await b.close();
})();
