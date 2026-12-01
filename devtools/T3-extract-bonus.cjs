// T3: extract bonus listing + detail data from saved source HTML into src/data/promos/bonus.json
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const RAW = path.join(__dirname, '../docs/research/T3-promos-events/raw');
const OUT = path.join(__dirname, '../src/data/promos/bonus.json');

const IMG = {
  'bonus-xm-nap-100-thuong-khoi-luong.webp': '/assets/img/promos/bonus/bonus-xm-nap-100-thuong-khoi-luong.webp',
  'cach-lay-uid-vantage-backcom-io.webp': '/assets/img/promos/bonus/cach-lay-uid-vantage-backcom-io.webp',
  'huong-dan-tham-gia-vantage-levelup-x3-backcom-io.webp': '/assets/img/promos/bonus/huong-dan-tham-gia-vantage-levelup-x3-backcom-io.webp',
  'vantage-levelup-x3-diem-thuong-backcom-io.webp': '/assets/img/promos/bonus/vantage-levelup-x3-diem-thuong-backcom-io.webp',
  'xm-doi-ticket-nhan-backcash-banner.webp': '/assets/img/promos/bonus/xm-doi-ticket-nhan-backcash-banner.webp',
  'xm-lucky-draw-5-giai-100.webp': '/assets/img/promos/bonus/xm-lucky-draw-5-giai-100.webp',
  'vantage-levelup-3x-points-en.webp': '/assets/img/promos/bonus/vantage-levelup-3x-points-en.webp',
  'xm-100-deposit-bonus-en.webp': '/assets/img/promos/bonus/xm-100-deposit-bonus-en.webp',
  'xm-lucky-draw-en.webp': '/assets/img/promos/bonus/xm-lucky-draw-en.webp',
  'xm-300x300.png': '/assets/img/promos/bonus/logo-xm.png',
  'idQAXq_VIl_logos.webp': '/assets/img/promos/bonus/logo-vantage.webp',
  'v-race-season-1-vantage-premium-gift-set-1024x576.png': '/assets/img/promos/bonus/v-race-season-1.webp',
};

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.route('**/*', (r) => r.abort());
  const result = { listing: {}, details: {} };
  const files = fs.readdirSync(RAW).filter((f) => /^(vi|en)__bonus.*\.full\.html$/.test(f));
  for (const f of files) {
    const lang = f.slice(0, 2);
    const slug = f.replace(/^(vi|en)__bonus(__)?/, '').replace('.full.html', '');
    await page.setContent(fs.readFileSync(path.join(RAW, f), 'utf8'), { waitUntil: 'domcontentloaded' });
    const data = await page.evaluate((IMG) => {
      const loc = (u) => { if (!u) return u; const b = u.split('/').pop().split('?')[0]; return IMG[b] || u; };
      const clean = (el) => {
        if (!el) return '';
        const c = el.cloneNode(true);
        c.querySelectorAll('svg,script,style').forEach((n) => n.remove());
        c.querySelectorAll('*').forEach((n) => {
          [...n.attributes].forEach((a) => { if (!['href', 'src', 'alt', 'width', 'height', 'target', 'rel', 'id', 'open', 'colspan', 'rowspan', 'start'].includes(a.name)) n.removeAttribute(a.name); });
          if (n.tagName === 'IMG') { n.setAttribute('src', loc(n.getAttribute('src'))); n.setAttribute('loading', 'lazy'); n.setAttribute('decoding', 'async'); }
          if (n.tagName === 'A') { const h = n.getAttribute('href') || ''; if (h.startsWith('https://backcom.io/')) n.setAttribute('href', h.replace('https://backcom.io', '')); }
        });
        return c.innerHTML.replace(/<!--[\s\S]*?-->/g, '').trim();
      };
      const txt = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
      const wrap = document.querySelector('.bnp');
      const out = {};
      const crumbs = [...wrap.querySelectorAll('nav[aria-label=breadcrumb] a, nav[aria-label=breadcrumb] span:not([aria-hidden])')].map((a) => ({ text: txt(a), href: a.getAttribute('href') }));
      out.crumbs = crumbs;
      // spotlight / ended cards (listing + other offers)
      const spot = (a) => ({
        img: loc(a.querySelector('img')?.getAttribute('src')),
        logo: loc(a.querySelectorAll('img')[1]?.getAttribute('src')),
        broker: txt(a.querySelector('.truncate .font-semibold')),
        category: (a.querySelector('.truncate')?.lastChild?.textContent || '').trim(),
        badge: txt(a.querySelector('.uppercase.rounded-full')),
        headline: txt(a.querySelector('p.text-h2')),
        title: txt(a.querySelector('h3 a')),
        href: a.querySelector('h3 a')?.getAttribute('href'),
        excerpt: txt(a.querySelector('p.line-clamp-3')),
        cta: txt(a.querySelector('.bk2-cta')),
        until: txt(a.querySelector('.tabular-nums.text-caption')),
      });
      const ended = (li) => ({
        img: loc(li.querySelector('img')?.getAttribute('src')),
        title: txt(li.querySelector('h3 a')),
        href: li.querySelector('h3 a')?.getAttribute('href'),
        broker: (li.querySelector('p.text-micro')?.firstChild?.textContent || '').trim(),
        end: (li.querySelector('p.text-micro')?.lastChild?.textContent || '').trim(),
      });
      const hdr = wrap.querySelector(':scope > header');
      if (wrap.querySelector('#bnp-live') || wrap.querySelector('#bnp-ended')) {
        out.type = 'listing';
        out.h1 = txt(hdr.querySelector('h1'));
        out.lead = txt(hdr.querySelector('p'));
        out.stats = [...hdr.querySelectorAll('dl > div')].map((d) => ({ v: txt(d.querySelector('dd')), l: txt(d.querySelector('dt')) }));
        const sec = [...wrap.querySelectorAll(':scope > section')];
        out.sections = sec.map((s) => {
          const o = { id: s.querySelector('h2')?.id, h2: txt(s.querySelector('h2')) };
          const sub = s.querySelector('h2 + p'); if (sub) o.sub = txt(sub);
          const more = s.querySelector('a.text-accent'); if (more) o.more = { text: txt(more), href: more.getAttribute('href') };
          if (s.querySelector('article.bc-spot')) o.spots = [...s.querySelectorAll('article.bc-spot')].map(spot);
          if (s.querySelector('.bnp-cell')) o.cells = [...s.querySelectorAll('.bnp-cell')].map((c) => ({ n: txt(c.querySelector('.bnp-num')), h: txt(c.querySelector('h3')), p: txt(c.querySelector('p')) }));
          if (s.querySelector('ul[role=list]')) o.ended = [...s.querySelectorAll('ul[role=list] > li')].map(ended);
          return o;
        });
        out.risk = txt(wrap.querySelector(':scope > p.text-caption'));
        return out;
      }
      out.type = 'detail';
      const status = wrap.querySelector('p[role=status]');
      if (status) out.statusNote = clean(status);
      const chips = [...hdr.querySelectorAll('.min-w-0 > .flex.flex-wrap > span')].map((s) => ({ text: txt(s), cls: s.className.includes('bg-cta') ? 'badge' : s.className.includes('accent') ? 'live' : s.className.includes('warn') ? 'ended' : 'type', raw: s.className }));
      out.chips = chips;
      out.h1 = txt(hdr.querySelector('h1'));
      out.lead = txt(hdr.querySelector('h1 + p'));
      out.ctas = [...hdr.querySelectorAll('.mt-7 a')].map((a) => ({ text: txt(a), href: a.getAttribute('href'), primary: a.className.includes('bk2-cta'), desktopOnly: a.className.includes('max-lg:hidden'), ext: /^https?:/.test(a.getAttribute('href') || '') }));
      const note = hdr.querySelector('p.mt-5'); if (note) out.note = txt(note);
      const hi = hdr.querySelector(':scope > span img'); out.hero = { src: loc(hi?.getAttribute('src')), alt: hi?.getAttribute('alt') || '' };
      out.stats = [...wrap.querySelectorAll(':scope > dl > div')].map((d) => ({ dt: txt(d.querySelector('dt')), dd: clean(d.querySelector('dd')), wide: d.className.includes('col-span-2'), accent: d.querySelector('dd').className.includes('text-accent'), body: d.querySelector('dd').className.includes('text-body') }));
      const main = wrap.querySelector(':scope > div.grid > div.min-w-0');
      out.sections = [...main.querySelectorAll(':scope > section')].map((s) => {
        const o = { id: s.id, h2: txt(s.querySelector('h2')) };
        if (s.querySelector('ol.bnp-steps')) { o.kind = 'steps'; o.items = [...s.querySelectorAll('ol.bnp-steps > li')].map(clean); }
        else if (s.querySelector('details')) { o.kind = 'faq'; o.items = [...s.querySelectorAll('details')].map((d) => ({ q: txt(d.querySelector('summary')), a: clean(d.querySelector('.bnp-faq-a')), open: d.hasAttribute('open') })); }
        else { o.kind = 'prose'; o.html = clean(s.querySelector('.bk2-prose')); }
        return o;
      });
      const side = wrap.querySelector('aside .bk2-side');
      out.aside = {
        h: txt(side.querySelector('h2')), headline: txt(side.querySelector('p')),
        cta: (() => { const a = side.querySelector('a.bk2-cta'); return a ? { text: txt(a), href: a.getAttribute('href'), ext: /^https?:/.test(a.getAttribute('href')) } : null; })(),
        rows: [...side.querySelectorAll('dl > div')].map((d) => ({ dt: txt(d.querySelector('dt')), dd: clean(d.querySelector('dd')) })),
        link: (() => { const a = side.querySelector(':scope > a:not(.bk2-cta)'); return a ? { text: txt(a), href: a.getAttribute('href') } : null; })(),
      };
      const other = wrap.querySelector('#uu-dai-khac');
      if (other) {
        out.other = { h2: txt(other.querySelector('h2')), more: { text: txt(other.querySelector('a.text-accent')), href: other.querySelector('a.text-accent')?.getAttribute('href') }, spots: [...other.querySelectorAll('article.bc-spot')].map(spot), ended: [...other.querySelectorAll('ul[role=list] > li')].map(ended) };
      }
      out.risk = txt(wrap.querySelector(':scope > p.text-caption'));
      const mb = wrap.querySelector('#bnp-mbar');
      if (mb) { const a = mb.querySelector('a'); out.mbar = { kicker: txt(mb.querySelectorAll('p')[0]), headline: txt(mb.querySelectorAll('p')[1]), cta: a ? { text: txt(a), href: a.getAttribute('href') } : null }; }
      return out;
    }, IMG);
    if (data.type === 'listing') result.listing[lang] = data;
    else { result.details[slug] = result.details[slug] || {}; result.details[slug][lang] = data; }
    console.log(f, data.type, (data.sections || []).length);
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(result, null, 1));
  await browser.close();
})();
