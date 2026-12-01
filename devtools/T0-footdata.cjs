const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const D = path.join(__dirname, '../docs/research/T0-foundation');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  for (const lang of ['vi', 'en']) {
    await p.setContent(fs.readFileSync(`${D}/src/${lang}-footer.html`, 'utf8'));
    const d = await p.evaluate(() => {
      const T = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const f = document.querySelector('footer');
      const top = f.querySelector('[class*="max-w-[560px]"]');
      const reviews = [...top.querySelectorAll('ul a')].map((a) => ({ href: a.getAttribute('href'), track: a.dataset.trackId, sr: T(a.querySelector('.sr-only')), label: T(a.querySelector('.font-semibold')) }));
      const cta = f.querySelector('a.bc-press');
      const cols = [...f.querySelectorAll('nav[aria-labelledby]')].map((n) => ({ id: n.getAttribute('aria-labelledby'), title: T(n.querySelector('p')), links: [...n.querySelectorAll('li > *')].map((a) => a.tagName === 'A' ? { label: T(a), href: a.getAttribute('href'), rel: a.getAttribute('rel'), target: a.getAttribute('target') } : { label: T(a), button: 'cookie-settings' }) }));
      const info = f.querySelector('.col-span-2');
      const infoLinks = [...info.querySelectorAll('ul')[0].querySelectorAll('a')].map((a) => ({ href: a.getAttribute('href'), rel: a.getAttribute('rel'), icon: a.querySelector('span svg')?.outerHTML.replace(/ class="[^"]*"/, ''), sr: T(a.querySelector('.sr-only')), text: T(a.querySelector(':scope > span:last-child')).replace(T(a.querySelector('.sr-only')), '').trim() }));
      const socials = [...info.querySelectorAll('ul')[1].querySelectorAll('a')].map((a) => ({ href: a.getAttribute('href'), label: a.getAttribute('aria-label'), rel: a.getAttribute('rel'), img: a.querySelector('img').getAttribute('src') }));
      const ps = info.querySelectorAll(':scope > p');
      const risk = f.querySelector('h3'); const riskPs = [...risk.parentElement.querySelectorAll('p')].map((x) => x.innerHTML);
      return { intro: T(top.querySelector('p')), reviewsLabel: T(top.querySelector('span.text-caption')), reviews, cta: { label: T(cta), href: cta.getAttribute('href'), icon: cta.querySelector('svg')?.outerHTML }, cols, infoTitle: T(ps[0]), followTitle: T(ps[1]), infoLinks, socials, riskTitle: T(risk), riskIcon: risk.querySelector('svg')?.outerHTML, riskPs, copyright: T(f.querySelector('.py-6 p')), bottomExtra: [...f.querySelectorAll('.py-6 > *')].slice(1).map((e) => e.outerHTML) };
    });
    fs.writeFileSync(`${D}/footer-${lang}.json`, JSON.stringify(d, null, 1));
  }
  await b.close();
})();
