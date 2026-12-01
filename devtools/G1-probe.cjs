// G1: probe interactive link/tabs in a backcom broker page
const { chromium } = require('playwright');
(async () => {
  const url = process.argv[2];
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
  const info = await p.evaluate(() => {
    const out = [];
    document.querySelectorAll('button, [role=tab], summary, select').forEach(el => {
      const t = (el.innerText || '').trim().replace(/\s+/g, ' ');
      if (t && t.length < 80) out.push(el.tagName + '.' + (el.className || '').toString().slice(0, 40) + ' | ' + t + ' | aria=' + (el.getAttribute('aria-controls') || el.getAttribute('aria-selected') || ''));
    });
    const hidden = [...document.querySelectorAll('table')].map(t => ({ vis: !!t.offsetParent, cap: (t.caption ? t.caption.innerText : '').slice(0, 80), head: t.rows[0] ? t.rows[0].innerText.replace(/\s+/g, ' ') : '' }));
    return { out, hidden };
  });
  console.log(info.out.join('\n')); console.log(JSON.stringify(info.hidden, null, 1));
  await b.close();
})();
