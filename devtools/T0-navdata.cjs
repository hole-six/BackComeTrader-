// Extract structured nav data from captured source header HTML -> docs/research/T0-foundation/nav-<lang>.json
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const D = path.join(__dirname, '../docs/research/T0-foundation');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  for (const lang of ['vi', 'en']) {
    await p.setContent(fs.readFileSync(`${D}/src/${lang}-header.html`, 'utf8'));
    const data = await p.evaluate(() => {
      const T = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const ownText = (e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
      const svg = (e) => (e ? e.outerHTML.replace(/ class="[^"]*"/, '') : '');
      const bar = [...document.querySelectorAll('header > div > nav > ul > li')].map((li) => {
        const a = li.querySelector(':scope > a');
        if (a) return { type: 'link', label: T(a), href: a.getAttribute('href') };
        const d = li.querySelector(':scope > details'); const sum = d.querySelector('summary'); const mega = d.querySelector('.bc-mega');
        const item = { type: 'mega', label: ownText(sum), width: (mega.className.match(/w-\[([^\]]+)\]/) || [])[1] };
        const subs = mega.querySelector('.bc-subs');
        const mi = (li2) => {
          const a = li2.querySelector('a.bc-mi'); if (!a) return null;
          const t = a.querySelector('.text-small');
          return { kind: 'mi', href: a.getAttribute('href'), rel: a.getAttribute('rel'), target: a.getAttribute('target'), icon: svg(a.querySelector('.bc-ni svg')), title: ownText(t) || T(t), badge: T(t.querySelector('em')) || null, desc: T(a.querySelector('.text-caption')) || null, span2: li2.classList.contains('col-span-2'), sub: li2.dataset.sub || null };
        };
        const mg = (li2) => {
          const g = li2.querySelector('.bc-mg'); if (!g) return null;
          return { kind: 'mg', icon: svg(g.querySelector('.bc-ni svg')), title: T(g.querySelector('p.text-small')), desc: T(g.querySelector('p.text-caption')), chips: [...g.querySelectorAll('ul a')].map((a) => ({ label: T(a), href: a.getAttribute('href'), rel: a.getAttribute('rel') })), span2: li2.classList.contains('col-span-2') };
        };
        const list = mega.querySelector('ul');
        item.cols = /grid-cols-2/.test(list.className) ? 2 : 1;
        item.items = [...list.children].map((li2) => mi(li2) || mg(li2)).filter(Boolean);
        if (subs) {
          item.subs = [...subs.querySelectorAll('.bc-sub')].map((s) => {
            const key = s.className.match(/bc-sub-(\w+)/)[1];
            const links = [...s.querySelectorAll('a.bc-sub-link')].map((a) => ({ label: T(a), href: a.getAttribute('href'), img: a.querySelector('img')?.getAttribute('src') }));
            const allA = [...s.querySelectorAll(':scope > a')].pop();
            const na = s.querySelector('.bc-lens.mx-1');
            return { key, heading: T(s.querySelector('p')), links, all: allA ? { label: T(allA), href: allA.getAttribute('href') } : null,
              notice: na ? { icon: svg(na.querySelector('svg')), title: T(na.querySelectorAll('p')[0]), text: T(na.querySelectorAll('p')[1]), cta: { label: T(na.querySelector('a')), href: na.querySelector('a').getAttribute('href') } } : null };
          });
        }
        return item;
      });
      // mobile drawer
      const drawer = [...document.querySelectorAll('header .ml-auto > details:last-of-type nav > ul > li')].map((li) => {
        const a = li.querySelector(':scope > a'); if (a) return { type: 'link', label: T(a), href: a.getAttribute('href') };
        const d = li.querySelector(':scope > details');
        return { type: 'sec', label: ownText(d.querySelector('summary')), items: [...d.querySelectorAll(':scope > ul > li')].map((l) => {
          const g = l.querySelector(':scope > div'); if (g) return { kind: 'group', title: T(g.querySelector('p')), desc: T(g.querySelectorAll('p')[1]), chips: [...g.querySelectorAll('a')].map((a) => ({ label: T(a), href: a.getAttribute('href'), rel: a.getAttribute('rel') })) };
          const a = l.querySelector('a'); const t = a.querySelector('span');
          return { kind: 'link', href: a.getAttribute('href'), rel: a.getAttribute('rel'), title: ownText(t) || T(t), badge: T(t.querySelector('em')) || null, desc: T(a.querySelectorAll(':scope > span')[1]) || null };
        }) };
      });
      const logo = document.querySelector('header img.bc-logo');
      const theme = document.querySelector('header button[aria-label]');
      const langSum = document.querySelector('header details.relative > summary');
      const login = document.querySelector('header a.bc-cta');
      return { logoAlt: logo.alt, themeLabel: theme.getAttribute('aria-label'), langLabel: langSum.getAttribute('aria-label'), login: { label: login.getAttribute('aria-label'), href: login.getAttribute('href') }, menuLabel: document.querySelector('header nav').getAttribute('aria-label'), bar, drawer };
    });
    fs.writeFileSync(`${D}/nav-${lang}.json`, JSON.stringify(data, null, 1));
    console.log(lang, data.bar.map((x) => x.label + (x.items ? `(${x.items.length})` : '')).join(' | '), '| drawer', data.drawer.length);
  }
  await b.close();
})();
