// node T2-sec.cjs <rawHtml> <selector> [keepClasses=0] -> cleaned outerHTML of selector (svg collapsed)
const { chromium } = require('playwright');
const fs = require('fs');
const [file, sel, keep = '0'] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ javaScriptEnabled: false });
  const p = await ctx.newPage();
  await p.route('**/*', r => r.abort());
  await p.setContent(fs.readFileSync(file, 'utf8').replace(/<script[\s\S]*?<\/script>/g, ''), { waitUntil: 'domcontentloaded' });
  const out = await p.evaluate(([sel, keep]) => {
    return [...document.querySelectorAll(sel)].map(el => {
      const c = el.cloneNode(true);
      c.querySelectorAll('svg').forEach(s => { s.innerHTML = ''; [...s.attributes].forEach(a => s.removeAttribute(a.name)); });
      if (keep !== '1') c.querySelectorAll('[class]').forEach(e => { const k = e.className.split(/\s+/).filter(x => /^(bk|bc-)/.test(x)).join(' '); if (k) e.setAttribute('class', k); else e.removeAttribute('class'); });
      if (keep !== '1' && c.getAttribute('class')) c.setAttribute('class', c.className.split(/\s+/).filter(x => /^(bk|bc-)/.test(x)).join(' '));
      c.querySelectorAll('[style]').forEach(e => { if (keep !== '1' && !/url|--/.test(e.getAttribute('style'))) e.removeAttribute('style'); });
      return c.outerHTML;
    }).join('\n\n');
  }, [sel, keep]);
  console.log(out);
  await b.close();
})();
