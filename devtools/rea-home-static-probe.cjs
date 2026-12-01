// Probe the page open in the area's own CDP browser (port 9341) and print interactive controls / ids.
// Usage: node devtools/rea-home-static-probe.cjs <url|-> [jsExpressionFile]
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [url = '-', exprFile] = process.argv.slice(2);
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9341');
  const ctx = browser.contexts()[0];
  const page = ctx.pages()[0];
  if (url !== '-') await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch(e => console.error('goto', e.message));
  const expr = exprFile ? fs.readFileSync(exprFile, 'utf8') : `(() => {
    const out = [];
    const sel = el => el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.getAttribute('role') ? '[role=' + el.getAttribute('role') + ']' : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.split(/\\s+/).slice(0, 2).join('.') : '');
    document.querySelectorAll('[id]').forEach(e => out.push('ID ' + e.id + ' <' + e.tagName.toLowerCase() + '> hidden=' + e.hidden));
    document.querySelectorAll('button,[role=tab],[role=radio],input,select,textarea,form,details,dialog,summary').forEach(e => out.push((e.tagName) + ' ' + sel(e) + ' | ' + (e.getAttribute('aria-label') || e.textContent || e.name || '').replace(/\\s+/g, ' ').trim().slice(0, 70) + (e.name ? ' name=' + e.name : '') + (e.type ? ' type=' + e.type : '')));
    return out.join('\\n');
  })()`;
  console.log(await page.evaluate(expr));
  process.exit(0); // just drop the CDP connection; the browser keeps running
})();
