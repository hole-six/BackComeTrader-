// node T2-outline.cjs <rawHtmlFile> [depth]  -> prints DOM outline of <main> (JS disabled, offline)
const { chromium } = require('playwright');
const fs = require('fs');
const [file, depth = 6] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ javaScriptEnabled: false });
  const p = await ctx.newPage();
  await p.route('**/*', r => r.abort());
  await p.setContent(fs.readFileSync(file, 'utf8').replace(/<script[\s\S]*?<\/script>/g, ''), { waitUntil: 'domcontentloaded' });
  const out = await p.evaluate((D) => {
    const lines = [];
    const walk = (el, d) => {
      if (d > D) return;
      const id = el.id ? '#' + el.id : '';
      const cls = (el.getAttribute('class') || '').split(/\s+/).filter(c => /^(bc-|bk|sec|rv)/.test(c) || c.length > 0 && !c.includes(':') && !/^(flex|grid|items|justify|gap|p[xytrbl]?|m[xytrbl]?|w|h|text|font|rounded|border|bg|relative|absolute|inset|z|overflow|leading|tracking|min|max|shrink|grow|col|row|hidden|block|inline|self|space|order|opacity|transition|duration|ease|top|left|right|bottom|ring|shadow|truncate|whitespace|uppercase|tabular|select|cursor|pointer|sr|aspect|object|isolate|backdrop|translate|scale|rotate|origin|line|underline|decoration|break|list|place|content|basis|fill|stroke|size|contents)/.test(c)).slice(0, 4).map(c => '.' + c).join('');
      const t = el.children.length === 0 ? (el.textContent || '').trim().slice(0, 70) : '';
      const extra = el.tagName === 'A' ? ' href=' + el.getAttribute('href') : el.tagName === 'IMG' ? ' src=' + el.getAttribute('src') : '';
      if (/^(H[1-6]|SECTION|A|IMG|BUTTON|TABLE|DETAILS|SUMMARY|ARTICLE|NAV|ASIDE|UL|INPUT|SELECT)$/.test(el.tagName) || id || cls.includes('bc-'))
        lines.push('  '.repeat(d) + el.tagName.toLowerCase() + id + cls + extra + (t ? ' | ' + t : ''));
      for (const c of el.children) walk(c, d + 1);
    };
    walk(document.querySelector('main') || document.body, 0);
    return lines.join('\n');
  }, +depth);
  console.log(out);
  await b.close();
})();
