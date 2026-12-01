// REA brokers area: connect to OUR browser (CDP 9342), open a URL and list interactive controls.
// Usage: node devtools/rea-brokers-probe.cjs <url> [outJson]
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [url, out] = process.argv.slice(2);
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9342');
  const ctx = browser.contexts()[0];
  const page = ctx.pages()[0];
  if (url) await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const data = await page.evaluate(() => {
    const sel = (el) => {
      if (el.id) return '#' + CSS.escape(el.id);
      const parts = [];
      let e = el;
      while (e && e.nodeType === 1 && parts.length < 5) {
        let p = e.tagName.toLowerCase();
        if (e.id) { parts.unshift('#' + CSS.escape(e.id)); break; }
        const cls = [...e.classList].filter((c) => /^(bk|bc|bkh|bct)/.test(c)).slice(0, 2);
        if (cls.length) p += '.' + cls.map((c) => CSS.escape(c)).join('.');
        const par = e.parentElement;
        if (par) {
          const same = [...par.children].filter((c) => c.tagName === e.tagName);
          if (same.length > 1) p += `:nth-of-type(${same.indexOf(e) + 1})`;
        }
        parts.unshift(p);
        e = par;
      }
      return parts.join(' > ');
    };
    const sec = (el) => el.closest('section[id],div[id^=bk2],div[id]')?.id || '';
    const items = [...document.querySelectorAll('main button, main input, main select, main textarea, main summary, main [role=tab], main [role=combobox], main label[for], main [data-tab], main [data-copy]')].map((el) => ({
      tag: el.tagName.toLowerCase(),
      type: el.getAttribute('type'),
      id: el.id || null,
      name: el.getAttribute('name'),
      cls: el.className && typeof el.className === 'string' ? el.className.slice(0, 80) : null,
      text: (el.innerText || el.value || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 60),
      data: Object.fromEntries(Object.entries(el.dataset).map(([k, v]) => [k, String(v).slice(0, 120)])),
      pressed: el.getAttribute('aria-pressed'),
      checked: el.checked ?? null,
      section: sec(el),
      selector: sel(el),
    }));
    const sections = [...document.querySelectorAll('main section[id], main [id].bk2-sec')].map((s) => ({ id: s.id, h: (s.querySelector('h2,h3')?.innerText || '').slice(0, 80) }));
    const ls = {};
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); ls[k] = localStorage.getItem(k).slice(0, 80); } } catch {}
    const ss = {};
    try { for (let i = 0; i < sessionStorage.length; i++) { const k = sessionStorage.key(i); ss[k] = sessionStorage.getItem(k).slice(0, 120); } } catch {}
    return { url: location.href, title: document.title, sections, items, localStorage: ls, sessionStorage: ss };
  });
  const s = JSON.stringify(data, null, 1);
  if (out) fs.writeFileSync(out, s);
  console.log(`url=${data.url} items=${data.items.length} sections=${data.sections.length}`);
  process.exit(0); // just drop the CDP connection; the browser (rea-browser.cjs 9342) keeps running
})();
