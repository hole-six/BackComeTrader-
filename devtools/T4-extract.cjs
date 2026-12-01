// T4-tools: extract verbatim content from captured backcom.io tool pages into src/data/tools/pages/*.json
// Usage: node T4-extract.cjs   (reads docs/research/T4-tools/src/*.html)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'docs', 'research', 'T4-tools', 'src');
const OUT = path.join(ROOT, 'src', 'data', 'tools', 'pages');
fs.mkdirSync(OUT, { recursive: true });

const PAGES = {
  'vi_tools_candlestick-patterns': ['vi', 'candlestick'],
  'en_tools_candlestick-patterns': ['en', 'candlestick'],
  'vi_tools_chi-so-so-hai-tham-lam': ['vi', 'feargreed'],
  'en_tools_fear-greed-index': ['en', 'feargreed'],
  'vi_tools_economic-calendar': ['vi', 'econcal'],
  'en_tools_economic-calendar': ['en', 'econcal'],
  'vi_tools_gio-giao-dich-forex': ['vi', 'sessions'],
  'en_tools_forex-market-hours': ['en', 'sessions'],
  'vi_tools_position-size-calculator': ['vi', 'lotsize'],
  'en_tools_position-size-calculator': ['en', 'lotsize'],
  'vi_tools_kiem-tra-tai-khoan': ['vi', 'account'],
  'en_tools_account-checker': ['en', 'account'],
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  const images = new Set();
  for (const [file, [lang, tool]] of Object.entries(PAGES)) {
    const p = path.join(SRC, file + '.html');
    if (!fs.existsSync(p)) { console.log('missing', file); continue; }
    let html = fs.readFileSync(p, 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');
    await page.setContent(html, { waitUntil: 'domcontentloaded' });
    const data = await page.evaluate(() => {
      const $ = (s, r = document) => r.querySelector(s);
      const $$ = (s, r = document) => [...r.querySelectorAll(s)];
      const txt = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
      // clean a node's innerHTML: drop class attrs except bct-*, drop style/data-* except data-tocl
      const clean = (el) => {
        if (!el) return '';
        const c = el.cloneNode(true);
        c.querySelectorAll('*').forEach((n) => {
          const cls = (n.getAttribute('class') || '').split(/\s+/).filter((x) => x.startsWith('bct-'));
          if (cls.length) n.setAttribute('class', cls.join(' ')); else n.removeAttribute('class');
          for (const a of [...n.attributes]) {
            if (/^(style|srcset|sizes|decoding|loading|data-(?!tocl).*)$/.test(a.name)) n.removeAttribute(a.name);
          }
        });
        c.querySelectorAll('source').forEach((s) => s.remove());
        return c.innerHTML.replace(/<!-- -->/g, '').replace(/<!--\$?-->|<!--\/\$-->/g, '').trim();
      };
      const svgOf = (el) => {
        const s = el && el.querySelector('svg');
        if (!s) return '';
        const c = s.cloneNode(true);
        c.removeAttribute('class');
        c.querySelectorAll('*').forEach((n) => n.removeAttribute('class'));
        return c.outerHTML;
      };
      const out = {};
      out.title = document.title;
      out.description = $('meta[name=description]')?.content || '';
      const main = $('main');
      const crumbs = $$('ol > li', $('nav', main)).map((li) => ({ label: txt(li.querySelector('a,span[aria-current]')), href: li.querySelector('a')?.getAttribute('href') || null }));
      out.crumbs = crumbs;
      out.crumbAria = $('nav[aria-label]', main)?.getAttribute('aria-label') || '';
      const header = $('header', main);
      out.h1 = txt($('h1', header));
      const ps = $$('p', header);
      out.badge = ps.length > 1 ? txt(ps[0]) : '';
      out.lead = txt(ps[ps.length - 1]);
      const ha = $('a', header);
      out.howto = ha ? { label: txt(ha), href: ha.getAttribute('href') } : null;
      // tool section SSR (reference only)
      const tool = $('[data-tool]', main);
      out.toolAttr = tool?.getAttribute('data-tool') || '';
      // guide
      const g = $('section.bct-guide', main);
      if (g) {
        const h2 = $('h2', g);
        const intro = [];
        for (const n of g.children) { if (n.tagName === 'P') intro.push(n.outerHTML); if (n.tagName === 'OL') break; }
        out.guide = {
          id: h2.id, h2: txt(h2),
          intro: intro.map((x) => { const d = document.createElement('div'); d.innerHTML = x; return clean(d); }),
          steps: $$('ol.bct-guide-steps > li', g).map((li) => {
            const body = $('.bct-guide-body .min-w-0', li) || $('.bct-guide-body > div', li);
            const h3 = $('h3', body);
            const rest = body.cloneNode(true); rest.querySelector('h3')?.remove();
            const img = $('img', li);
            return { num: txt($('.bct-guide-num', li)), h3: txt(h3), html: clean(rest), img: img?.getAttribute('src') || '', alt: img?.getAttribute('alt') || '', w: img?.getAttribute('width') || '', h: img?.getAttribute('height') || '' };
          }),
          tipsLabel: txt($('.bct-guide-tips-label', g)),
          tips: $('.bct-guide-tips ul', g) ? clean($('.bct-guide-tips ul', g)) : '',
        };
      }
      // article body (the div holding h2s that is not the guide)
      const art = $('.bct-article', main);
      if (art) {
        const tocNav = $$('nav', art)[0];
        out.tocTitle = tocNav ? txt($('p', tocNav)) : '';
        const blocks = [...art.children].filter((n) => !n.matches('section.bct-guide') && !n.querySelector('nav') && n.querySelector('h2,h3,p') && !n.querySelector('details'));
        out.article = blocks.map((b) => clean(b)).join('\n');
        const nested = $('article.bct-article', art);
        if (nested) { out.article = clean(nested); out.articleNested = true; }
        const faq = $$('section', art).find((s) => s.querySelector('details'));
        if (faq) out.faq = { id: $('h2', faq)?.id || '', h2: txt($('h2', faq)), items: $$('details', faq).map((d) => { const s = d.querySelector('summary').cloneNode(true); s.querySelectorAll('span').forEach((x) => x.remove()); const body = d.querySelector('summary').nextElementSibling; return { q: txt(s), a: clean(body.parentElement === d ? (() => { const w = document.createElement('div'); w.appendChild(body.cloneNode(true)); return w.firstChild; })() : body) }; }) };
      }
      // aside
      const aside = $('aside', main);
      if (aside) {
        const app = aside.firstElementChild;
        const ap = $$('p', app);
        const aa = $('a', app);
        out.app = { eyebrow: txt(ap[0]), title: txt(ap[1]), text: txt(ap[2]), cta: txt(aa), href: aa?.getAttribute('href') };
        const more = $('section', aside);
        if (more) out.more = { title: txt($('h3', more)), items: $$('li a', more).map((a) => ({ href: a.getAttribute('href'), label: txt(a), icon: svgOf(a) })), all: { label: txt(more.querySelector(':scope > a')), href: more.querySelector(':scope > a')?.getAttribute('href') } };
        const toc = $('nav', aside);
        if (toc) out.toc = { label: txt($('p', toc)), items: $$('a', toc).map((a) => ({ href: a.getAttribute('href'), label: txt(a) })) };
      }
      return out;
    });
    // collect images
    const s = JSON.stringify(data);
    for (const m of s.matchAll(/\/anh\/[^"\\ ]+\.(?:webp|png|jpe?g|avif|svg)/g)) images.add(m[0]);
    fs.writeFileSync(path.join(OUT, `${lang}.${tool}.json`), JSON.stringify(data, null, 1));
    console.log('ok', lang, tool, Object.keys(data).join(','));
  }
  fs.writeFileSync(path.join(ROOT, 'docs', 'research', 'T4-tools', 'images.txt'), [...images].join('\n'));
  await browser.close();
})();
