// QA-1: read html/body background on backcom.io in light theme for a page (compare to local).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext();
  await ctx.addInitScript(() => { try { localStorage.setItem('bc-theme', 'light'); localStorage.setItem('theme', 'light'); } catch (e) {} });
  for (const base of ['https://backcom.io', 'http://localhost:4310']) for (const p of process.argv.slice(2)) {
    const pg = await ctx.newPage(); await pg.goto(base + '/' + p.replace(/^[/]/, ''), { waitUntil: 'domcontentloaded', timeout: 90000 }); await pg.waitForTimeout(800);
    console.log(base, p, JSON.stringify(await pg.evaluate(() => ({ theme: document.documentElement.dataset.theme, html: getComputedStyle(document.documentElement).backgroundColor, body: getComputedStyle(document.body).backgroundColor, main: document.querySelector('main') && getComputedStyle(document.querySelector('main')).backgroundColor }))));
    await pg.close();
  }
  await b.close();
})();
