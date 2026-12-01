const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const paths = ['vi/library', 'en/library', 'vi/library/reminiscences-of-a-stock-operator', 'en/library/money-mania-madness-of-crowds', 'vi/library/theory-of-stock-exchange-speculation/3', 'en/library/the-psychology-of-speculation/3', 'vi/library/articles/sideway-la-gi-thi-truong-di-ngang-forex', 'vi/library?type=article', 'en/library/money-mania-madness-of-crowds/2'];
  for (const w of [375, 768, 1280, 1920]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 } });
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    p.on('response', (r) => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
    for (const path of paths) {
      await p.goto('http://localhost:4307/' + path, { waitUntil: 'networkidle' });
      await p.waitForTimeout(250);
      const r = await p.evaluate(() => {
        const cw = document.documentElement.clientWidth, sw = document.documentElement.scrollWidth;
        const off = sw > cw ? [...document.querySelectorAll('main *, .rd *')].filter((e) => e.getBoundingClientRect().right > cw + 1).slice(0, 3).map((e) => e.tagName + '.' + e.className) : [];
        return { cw, sw, off };
      });
      if (r.sw > r.cw || errs.length) console.log(w, path, JSON.stringify(r), errs.splice(0).join(' | '));
    }
    await ctx.close();
  }
  console.log('done');
  await b.close();
})();
