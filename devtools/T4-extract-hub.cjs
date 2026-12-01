// T4-tools: extract /tools hub content (vi + en) into src/data/tools/pages/{lang}.hub.json
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ javaScriptEnabled: false })).newPage();
  for (const lang of ['vi', 'en']) {
    const html = fs.readFileSync(path.join(ROOT, 'docs/research/T4-tools/src', `${lang}_tools.html`), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');
    await page.setContent(html, { waitUntil: 'domcontentloaded' });
    const d = await page.evaluate(() => {
      const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
      const txt = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const svg = (e) => { const s = e && e.querySelector('svg'); if (!s) return ''; const c = s.cloneNode(true); c.removeAttribute('class'); return c.outerHTML; };
      const main = $('main'), header = $('header', main);
      const left = header.children[1], right = header.children[2];
      const out = { title: document.title, description: $('meta[name=description]').content, crumbAria: $('nav', main).getAttribute('aria-label'),
        crumbs: $$('nav ol li', main).map((li) => ({ label: txt(li.querySelector('a,span[aria-current]')), href: li.querySelector('a')?.getAttribute('href') || null })) };
      out.eyebrow = txt($('p', left)); out.h1 = txt($('h1', left)); out.lead = txt($$('p', left)[1]);
      out.chips = $$('ul li', left).map((li) => ({ text: txt(li), icon: svg(li) }));
      out.ctas = $$('div a', left).map((a) => ({ href: a.getAttribute('href'), label: txt(a), icon: svg(a) }));
      out.secs = $$('section', main).map((s) => ({ id: $('h2', s)?.id || '', h2: txt($('h2', s)), p: txt(s.querySelector(':scope > p, :scope > div > p')) }));
      const tools = $$('section', main)[0];
      out.groups = $$(':scope > div > div', tools).map((g) => ({ h3: txt($('h3', g)), p: txt($('h3 + p', g)),
        cards: $$(':scope > div:last-child > a', g).map((a) => {
          const img = $('img', a), sp = $$(':scope > span:last-child > span', a);
          if (!img && a.getAttribute('target')) return { app: true, href: a.getAttribute('href'), eyebrow: txt(a.children[0]), title: txt(a.children[1]), text: txt(a.children[2]), cta: txt(a.children[3]) };
          return { href: a.getAttribute('href'), img: img?.getAttribute('src') || '', alt: img?.getAttribute('alt') || '', icon: img ? '' : svg(a), title: txt(sp[0]), text: txt(sp[1]), open: txt(sp[2]) };
        }) }));
      const steps = $$('section', main)[1];
      out.steps = $$('ol li', steps).map((li) => ({ n: txt(li.children[0]), h3: txt($('h3', li)), p: txt($('p', li)), href: $('a', li).getAttribute('href'), link: txt($('a', li)) }));
      const guides = $$('section', main)[2];
      out.guides = $$('a', guides).map((a) => ({ href: a.getAttribute('href'), cat: txt(a.children[0]), color: a.querySelector('[style]')?.style.background || '', title: txt(a.children[1]), with: txt(a.children[2]) }));
      const faq = $$('section', main)[3];
      out.faq = { h2: txt($('h2', faq)), p: txt($('h2 + p', faq)), items: $$('details', faq).map((d) => { const s = d.querySelector('summary').cloneNode(true); s.querySelectorAll('span').forEach((x) => x.remove()); return { q: txt(s), a: txt($('p', d)) }; }) };
      out.marketNow = { title: txt($('p', right)), top: txt($$('a', right)[3]) };
      return out;
    });
    fs.writeFileSync(path.join(ROOT, 'src/data/tools/pages', `${lang}.hub.json`), JSON.stringify(d, null, 1));
    console.log(lang, d.groups.map((g) => g.cards.length), d.steps.length, d.guides.length, d.faq.items.length);
  }
  await b.close();
})();
