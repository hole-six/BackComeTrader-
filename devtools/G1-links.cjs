// G1: list referral links/codes offered on each backcom broker page (incl. "Or Choose Another Link")
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  for (const slug of process.argv.slice(2)) {
    await p.goto('https://backcom.io/en/broker/' + slug, { waitUntil: 'networkidle', timeout: 60000 });
    const t = p.getByText(/Or Choose Another Link/).first();
    if (await t.count()) { await t.click().catch(() => {}); await p.waitForTimeout(600); }
    const r = await p.evaluate(() => {
      const aside = document.querySelector('#bk2-cta') || document.body;
      const links = [...aside.querySelectorAll('a[href*="go.backcom.io"], a[href^="http"]')].map(a => a.href).filter((v, i, s) => s.indexOf(v) === i);
      return { text: aside.innerText.replace(/\n+/g, ' | ').slice(0, 1800), links };
    });
    console.log('##', slug, '\n', r.text, '\n', r.links.join('\n '));
  }
  await b.close();
})();
