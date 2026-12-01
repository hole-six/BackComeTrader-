// Build src/data/{lang}/static/home.json from the SSR <main> of backcom.io/{lang} + RSC client props.
// usage: node T1-homedata.cjs vi|en
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..');
const RAW = path.join(ROOT, 'docs/research/T1-home-static/raw');
const lang = process.argv[2] || 'vi';
const refs = lang === 'vi' ? { ex: 'L94', cmp: 'L99', calc: 'L87' } : { ex: 'L98', cmp: 'L9d', calc: 'L8d' };

(async () => {
  const html = fs.readFileSync(path.join(RAW, `${lang}.main.html`), 'utf8');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><html><body>${html}</body></html>`, { waitUntil: 'domcontentloaded' });
  const d = await page.evaluate(() => {
    const T = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
    const A = (el) => (el ? el.getAttribute('href') : null);
    const cleanSvg = (svg) => { if (!svg) return ''; const c = svg.cloneNode(true); c.removeAttribute('class'); c.querySelectorAll('[class]').forEach((n) => { const k = [...n.classList].filter((x) => /^(bc-|bcx|eco|sb-|wb-|hs-)/.test(x)); if (k.length) n.setAttribute('class', k.join(' ')); else n.removeAttribute('class'); }); return c.outerHTML; };
    const secs = [...document.querySelectorAll('main section')].filter((s) => !s.parentElement.closest('section'));
    const byH2 = (re) => secs.find((s) => re.test(T(s.querySelector('h2'))));
    const out = {};
    // HERO
    const hero = document.getElementById('bc-hero');
    const badge = hero.querySelector('p');
    out.hero = {
      avatars: [...badge.querySelectorAll('span[style]')].map((s) => /url\(([^)]+)\)/.exec(s.getAttribute('style'))[1]),
      badgeCount: T(badge.querySelector('.font-bold')), badgeText: T(badge.querySelector('.whitespace-nowrap')).replace(T(badge.querySelector('.font-bold')), '').trim(),
      h1a: T(hero.querySelector('h1 .bc-grad-text')), h1b: T(hero.querySelector('h1 .block')),
      h1html: hero.querySelector('h1').innerHTML.replace(/ class="block"/g, ' class="hm-h1__b"').replace(/ class="(?!bc-grad-text|hm-h1__b)[^"]*"/g, ''),
      sub: T(hero.querySelector('h1 + p')),
      ctas: [...hero.querySelectorAll('h1 ~ div a')].map((a) => ({ text: T(a), href: A(a) })),
      stats: [...hero.querySelectorAll('dl > div')].map((x) => ({ label: T(x.querySelector('dt')), value: T(x.querySelector('dd')) })),
      calcTitle: T(hero.querySelector('.bcx-stage p')),
      sticky: T(document.querySelector('main a[href="#san"]')),
    };
    // WHAT IS
    const w = secs[1];
    const ps = [...w.querySelectorAll('h2 ~ p')];
    out.what = {
      h2: T(w.querySelector('h2')), p: ps.slice(0, 2).map(T),
      ctas: [...w.querySelectorAll('h2 ~ div a')].map((a) => ({ text: T(a), href: A(a) })),
      readLabel: ps[2] ? ps[2].childNodes[0].textContent.trim() : '', read: ps[2] ? { text: T(ps[2].querySelector('a')), href: A(ps[2].querySelector('a')) } : null,
      note: T(ps[3]),
      cycleSvg: cleanSvg(w.querySelector('.bc-cycle-glow + svg')),
      amount: T(w.querySelector('.bc-cycle-glow ~ div p span [aria-hidden]')) || T(w.querySelector('.bc-cycle-glow ~ div p')),
      caption: T(w.querySelector('.bc-cycle-glow ~ div p + p')),
      chips: [...w.querySelectorAll('[hidden] .bc-cycle-chip, .bc-cycle-glow ~ .bc-cycle-chip')].map((c) => ({ text: T(c), style: c.getAttribute('style') })),
      cards: [...w.querySelectorAll('.bc-cycle-glow ~ .bc-cycle-card')].map((c) => ({ style: c.getAttribute('style'), title: T(c.querySelector('.text-small')), desc: T(c.querySelector('.text-micro')), svg: cleanSvg(c.querySelector('.bc-c3d svg')), avatar: (/url\(([^)]+)\)/.exec(c.querySelector('[style*=background]')?.getAttribute('style') || '') || [])[1] || null, wide: c.className.includes('w-[46%]') })),
    };
    // EXCHANGES header link
    const ex = document.getElementById('san');
    out.exHead = { allText: T(ex.querySelector('h2').closest('div').parentElement.querySelector('a')), allHref: A(ex.querySelector('h2').closest('div').parentElement.querySelector('a')) };
    // CMP header
    const cmpS = secs.find((s) => s.querySelector('.cmp'));
    out.cmpHead = { h2: T(cmpS.querySelector('h2')), sub: T(cmpS.querySelector('h2 + p')) };
    // STEPS
    const st = secs.find((s) => s.querySelector('.hs'));
    out.steps = {
      h2: T(st.querySelector('h2')),
      items: [...st.querySelectorAll('.hs-card')].map((li) => ({ n: T(li.querySelector('.font-mono')), title: T(li.querySelector('h3')), desc: li.querySelector('p').innerHTML.replace(/ class="[^"]*"/g, ''), svg: cleanSvg(li.querySelector('.hs-ic svg')) })),
      foot: [...st.querySelectorAll('.hs ~ p > span:last-child')].map((x) => [T(x.childNodes[0]), T(x.querySelector('.block'))])[0],
    };
    // APP
    const sb = secs.find((s) => s.querySelector('.sb-stage'));
    out.app = {
      h2: T(sb.querySelector('h2')), sub: T(sb.querySelector('h2 + p')),
      eyebrow: T(sb.querySelector('.sb-stage p')), title: T(sb.querySelector('.sb-stage h3')), desc: T(sb.querySelector('.sb-stage h3 + p')),
      platforms: [...sb.querySelectorAll('ul[aria-label] li')].map((li) => ({ name: T(li.querySelector('.text-small')), status: T(li.querySelector('.text-micro')), on: li.className.includes('accent-edge'), img: li.querySelector('img')?.getAttribute('src') || null, svg: cleanSvg(li.querySelector('svg')) })),
      platformsLabel: sb.querySelector('ul[aria-label]').getAttribute('aria-label'),
      cta: { text: T(sb.querySelector('.sb-stage a')), href: A(sb.querySelector('.sb-stage a')) },
      img: sb.querySelector('.sb-phone-img').getAttribute('src'), alt: sb.querySelector('.sb-phone-img').getAttribute('alt'),
      chips: [...sb.querySelectorAll('.sb-chip')].map((c) => ({ text: T(c), svg: cleanSvg(c.querySelector('svg')) })),
    };
    // WHY
    const wb = secs.find((s) => s.querySelector('.wb-stats'));
    out.why = {
      h2: T(wb.querySelector('h2')), sub: T(wb.querySelector('h2 + p')),
      stats: [...wb.querySelectorAll('.wb-stat')].map((li) => ({ value: T(li.querySelector('p [aria-hidden]')) || (li.querySelector('p svg') ? '' : T(li.querySelector('p'))), sr: T(li.querySelector('p .sr-only')), svg: cleanSvg(li.querySelector('p svg')), title: T(li.querySelector('h3')), desc: T(li.querySelector('h3 + p')) })),
    };
    // ECO
    const eco = secs.find((s) => s.querySelector('.eco'));
    const h2e = eco.querySelector('h2');
    out.eco = {
      h2a: h2e.childNodes[0].textContent.trim(), h2b: T(h2e.querySelector('.block')), p: T(eco.querySelector('h2 + p')),
      cta: { text: T(eco.querySelector('h2 ~ div a')), href: A(eco.querySelector('h2 ~ div a')) }, live: T(eco.querySelector('h2 ~ div > span')),
      stars: [...eco.querySelectorAll('.eco-star')].map((s) => s.getAttribute('style')),
      hubSvg: cleanSvg(eco.querySelector('.eco-hub svg')),
      spokes: [...eco.querySelectorAll('.eco-spoke')].map((s) => s.getAttribute('style')),
      nodes: [...eco.querySelectorAll('.eco-node')].map((n) => ({ style: n.getAttribute('style'), img: n.querySelector('img').getAttribute('src'), name: T(n.querySelector('.eco-name')) })),
    };
    // TESTIMONIALS
    const tw = secs.find((s) => s.querySelector('.tw-wall'));
    out.tw = {
      h2: T(tw.querySelector('h2')), sub: T(tw.querySelector('h2 + p')),
      joinAvatars: [...tw.querySelectorAll('h2')[0].closest('.flex').querySelectorAll(':scope > div[data-rv] img')].map((i) => i.getAttribute('src')),
      joinCount: T(tw.querySelector('h2').closest('.flex').querySelector(':scope > div[data-rv] b')), joinLabel: T(tw.querySelector('h2').closest('.flex').querySelector(':scope > div[data-rv] b + span')),
      cols: [...tw.querySelectorAll('.tw-col')].map((c) => [...c.querySelectorAll('figure')].map((f) => ({ quote: T(f.querySelector('blockquote')).replace(/^“|”$/g, ''), name: T(f.querySelector('b')), role: T(f.querySelector('b + span')), avatar: f.querySelector('img')?.getAttribute('src') || null }))),
      note: T(tw.querySelector('.tw-wall + p')),
      reviewsLabel: T(tw.querySelector('.tw-wall ~ div p')),
      reviews: [...tw.querySelectorAll('.tw-wall ~ div li a')].map((a) => ({ href: A(a), name: T(a.querySelector('.text-small.font-semibold')) || 'Trustpilot', label: T(a.querySelector('.text-caption')), sr: T(a.querySelector('.sr-only')) })),
    };
    // BLOG
    const bl = byH2(/Kiến Thức|Guides/);
    out.blog = {
      h2: T(bl.querySelector('h2')), sub: T(bl.querySelector('h2 + p')),
      links: [...bl.querySelectorAll('h2')[0].closest('.flex').querySelectorAll(':scope > div[data-rv] a')].map((a) => ({ text: T(a), href: A(a) })),
      posts: [...bl.querySelectorAll('a[href^="/"]')].filter((a) => a.querySelector('h3')).map((a) => ({ href: A(a), img: a.querySelector('img')?.getAttribute('src') || null, cat: T(a.querySelector('.uppercase')), date: T(a.querySelector('.tabular-nums')), title: T(a.querySelector('h3')), desc: T(a.querySelector('h3 + p')) })),
    };
    // FAQ
    const fq = secs.find((s) => s.querySelector('#bc-faq-more'));
    out.faq = {
      h2: T(fq.querySelector('h2')), sub: T(fq.querySelector('h2 + p')),
      contacts: [...fq.querySelectorAll('ul a')].map((a) => ({ href: A(a), title: T(a.querySelector('.block.text-small')), desc: T(a.querySelector('.block.text-caption')), svg: cleanSvg(a.querySelector('svg')) })),
      items: [...fq.querySelectorAll('details')].map((d) => ({ q: T(d.querySelector('summary .flex-1')), a: d.querySelector('summary + div').innerHTML.replace(/ class="[^"]*"/g, '') })),
      more: T(fq.querySelector('label[for=bc-faq-more]')),
    };
    // PARTNER
    const pt = secs.find((s) => s.querySelector('.pt-card'));
    const h2p = pt.querySelector('h2');
    out.partner = {
      h2a: h2p.childNodes[0].textContent.trim(), h2b: T(h2p.querySelector('.text-accent')), p: T(pt.querySelector('h2 + p')),
      ctas: [...pt.querySelectorAll('h2 ~ div a')].map((a) => ({ text: T(a), href: A(a) })), note: T(pt.querySelector('h2 ~ p.text-caption')),
      achvLabel: pt.querySelector('[aria-label]').getAttribute('aria-label'),
      achv: [...pt.querySelectorAll('.pt-achv')].map((li) => ({ img: li.querySelector('img').getAttribute('src'), b: T(li.querySelector('b')), s: T(li.querySelector('b + span')), year: T(li.querySelector('.font-mono')) })),
      foot: [T(pt.querySelector('ol + div > span')), T(pt.querySelector('ol + div > span + span'))],
      logos: [...pt.querySelectorAll('.pt-track img')].slice(0, 10).map((i) => ({ src: i.getAttribute('src'), h: parseInt(i.getAttribute('style').replace(/\D+/g, ''), 10) })),
      quick: [...pt.querySelectorAll('nav a')].map((a) => ({ text: T(a), href: A(a) })), quickLabel: pt.querySelector('nav')?.getAttribute('aria-label'),
    };
    // TOOLS
    const tl = secs[secs.length - 1];
    out.tools = { h2: T(tl.querySelector('h2')), more: { text: T(tl.querySelector('h2 + a').childNodes[0]), href: A(tl.querySelector('h2 + a')) }, items: [...tl.querySelectorAll('li a')].map((a) => ({ text: T(a), href: A(a) })) };
    return out;
  });
  await browser.close();
  const P = (r) => JSON.parse(fs.readFileSync(path.join(RAW, 'props', `${lang}-${r}.json`), 'utf8'));
  const exP = P(refs.ex); const cmpP = P(refs.cmp); const calcP = P(refs.calc);
  d.calc = calcP.calc; d.calcUi = calcP.ui; d.ex = exP.ex; d.ui = exP.ui; d.exAllHref = exP.allHref; d.cmp = cmpP.cmp; d.cmpCtaHref = cmpP.ctaHref;
  const outDir = path.join(ROOT, 'src/data', lang, 'static'); fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'home.json'), JSON.stringify(d, null, 1));
  console.log('wrote', lang, JSON.stringify(d).length);
})();
