// T3: extract LamboEA landing + 5 bot pages (vi/en) from saved SSR HTML + RSC props -> src/data/promos/lamboea.json
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const RAW = path.join(__dirname, '../docs/research/T3-promos-events/raw');
const OUT = path.join(__dirname, '../src/data/promos/lamboea.json');
const BOTS = ['lambo-v10', 'keltner-break', 'lambo-copy', 'lambo-mirror', 'ha-scalp'];

function rsc(html) { const re = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g; let m, o = ''; while ((m = re.exec(html))) o += JSON.parse('"' + m[1] + '"'); return o; }
function objAt(s, i) { let d = 0, q = false, e = false; for (let j = i; j < s.length; j++) { const c = s[j]; if (q) { if (e) e = false; else if (c === '\\') e = true; else if (c === '"') q = false; continue; } if (c === '"') q = true; else if (c === '{') d++; else if (c === '}') { d--; if (!d) return JSON.parse(s.slice(i, j + 1)); } } }
function propsWith(s, key) { const k = s.indexOf(key); if (k < 0) return null; const i = s.lastIndexOf(',null,{', k); return objAt(s, i + 6); }
const localImg = (u) => (u || '').replace(/^\/lamboea\/logo\//, '/assets/img/promos/lamboea/').replace(/^\/lamboea\//, '/assets/img/promos/lamboea/');
const fixShot = (s) => s && ({ ...s, src: localImg(s.src), srcSet: s.srcSet ? s.srcSet.split(', ').map((p) => localImg(p)).join(', ') : undefined });

const DOMLIB = () => {
  window.T = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
  window.ICON = (el) => { const s = el && (el.tagName === 'svg' ? el : el.querySelector('svg')); return s ? [...s.querySelectorAll('path')].map((p) => p.getAttribute('d')).join('|') : ''; };
  window.EYE = (s) => { const p = s.querySelector(':scope > p.uppercase, :scope > div p.uppercase'); return p ? { n: T(p.querySelector('span')), t: T(p.lastChild) } : null; };
  window.CHECKS = (ul) => [...ul.querySelectorAll(':scope > li')].map((li) => T(li));
  window.PILL = (el) => el ? { text: T(el), kind: el.className.includes('accent') ? 'live' : el.className.includes('nav') ? 'demo' : 'soon' } : null;
};

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.route('**/*', (r) => r.abort());
  const out = { landing: {}, bots: {} };
  for (const lang of ['vi', 'en']) {
    const html = fs.readFileSync(path.join(RAW, `${lang}__lamboea.html`), 'utf8');
    const fl = rsc(html);
    const features = propsWith(fl, '"tabs":[{"id":"terminal"');
    const agent = propsWith(fl, '"steps":["');
    await page.setContent(fs.readFileSync(path.join(RAW, `${lang}__lamboea.full.html`), 'utf8'), { waitUntil: 'domcontentloaded' });
    await page.evaluate(DOMLIB);
    const d = await page.evaluate(() => {
      const root = document.querySelector('main > div');
      const secs = [...root.querySelectorAll(':scope > section')];
      const o = {};
      const hero = secs[0], L = hero.children[0];
      o.navLabel = L.querySelector('nav').getAttribute('aria-label');
      o.crumbs = [...L.querySelectorAll('nav a, nav span.text-ink-3')].map((a) => ({ text: T(a), href: a.getAttribute('href') }));
      o.lux = T(L.querySelector('.lb-lux-text'));
      o.luxIcon = ICON(L.querySelector('.lb-lux-icon'));
      const h1 = L.querySelector('h1'); o.h1 = { a: T(h1.childNodes[0]), b: T(h1.querySelector('span')), c: T(h1.lastChild) };
      o.lead = T(h1.nextElementSibling);
      o.points = CHECKS(L.querySelector('ul'));
      o.ctas = [...L.querySelectorAll('div.mt-8 a')].map((a) => ({ text: T(a), href: a.getAttribute('href') }));
      o.meta = T(L.querySelector('p.mt-4.text-small'));
      o.smartscreen = T(L.querySelector('p.mt-2'));
      const himg = hero.querySelector('figure img'); o.heroShot = { alt: himg.getAttribute('alt'), cap: T(hero.querySelector('figcaption')) };
      // 01 missed
      const s1 = secs[1];
      o.missed = { eyebrow: EYE(s1.querySelector('.min-w-0')), h2: T(s1.querySelector('h2')), sub: T(s1.querySelector('h2 + p')), points: CHECKS(s1.querySelector('ul')), cap: T(s1.querySelector('figcaption')), note: T(s1.querySelector(':scope > p')),
        crop: s1.querySelector('figure [style]').getAttribute('style'), alt: s1.querySelector('figure img').getAttribute('alt') };
      const s2 = secs[2]; o.features = { eyebrow: EYE(s2), h2: T(s2.querySelector('h2')), sub: T(s2.querySelector('h2 + p')) };
      const s3 = secs[3];
      o.guard = { eyebrow: EYE(s3), h2: T(s3.querySelector('h2')), sub: T(s3.querySelector('h2 + p')),
        brakes: [...s3.querySelectorAll('ol > li')].map((li) => ({ icon: ICON(li), h: T(li.querySelector('h3')), p: T(li.querySelector('p')) })),
        pause: (() => { const x = s3.querySelector('ol + div'); return { icon: ICON(x), h: T(x.querySelector('h3')), p: T(x.querySelector('p')) }; })(),
        alt: s3.querySelector('figure img').getAttribute('alt'), cap: T(s3.querySelector('figcaption')), warn: T(s3.querySelector('figure + p')) };
      const s4 = secs[4];
      o.bots = { eyebrow: EYE(s4), h2: T(s4.querySelector('h2')), sub: T(s4.querySelector('h2 + p')),
        cards: [...s4.querySelectorAll('article')].map((a) => ({ logo: a.querySelector('img').getAttribute('src'), name: T(a.querySelector('h3')), ver: T(a.querySelector('h3 + p')), pill: PILL(a.querySelector('.rounded-full.border')), p: T(a.querySelector('p.flex-1')), live: T(a.querySelector('p.border-t')), more: { text: T(a.querySelector('a')), href: a.querySelector('a').getAttribute('href') }, hi: a.className.includes('accent-edge') })),
        notes: [...s4.querySelectorAll(':scope > div.mt-4 > p')].map((p) => ({ text: T(p), warn: p.className.includes('warn'), icon: ICON(p) })) };
      const s5 = secs[5];
      o.start = { eyebrow: EYE(s5), h2: T(s5.querySelector('h2')), steps: [...s5.querySelectorAll('ol > li')].map((li) => ({ n: T(li.querySelector('span.font-mono')), h: T(li.querySelector('h3')), p: T(li.querySelector('p')), cta: li.querySelector('a') ? { text: T(li.querySelector('a')), href: li.querySelector('a').getAttribute('href') } : null, hi: li.className.includes('accent-edge') })) };
      const s6 = secs[6];
      const req = s6.querySelector('div.mt-8');
      o.req = { eyebrow: EYE(s6), h2: T(s6.querySelector('h2')), needH: T(req.querySelector('h3')), needs: [...req.querySelectorAll('ul > li')].map((li) => ({ icon: ICON(li), h: T(li.querySelector('p')), p: T(li.querySelector('p + p')) })),
        noH: T(req.querySelector('div.mt-6 h3')), noIcon: ICON(req.querySelector('div.mt-6 h3')), no: T(req.querySelector('div.mt-6 p')),
        modes: [...s6.querySelectorAll(':scope > div.mt-4 > div')].map((x) => ({ icon: ICON(x), h: T(x.querySelector('h3')), p: T(x.querySelector('p')), live: x.className.includes('accent-edge') })) };
      const s7 = secs[7]; o.faq = { eyebrow: EYE(s7), h2: T(s7.querySelector('h2')), items: [...s7.querySelectorAll('details')].map((x) => ({ q: T(x.querySelector('h3')), a: T(x.querySelector('summary + p')), open: x.hasAttribute('open') })) };
      const s8 = secs[8]; o.support = { eyebrow: EYE(s8), h2: T(s8.querySelector('h2')), sub: T(s8.querySelector('h2 + p')), links: [...s8.querySelectorAll('a')].map((a, i) => ({ href: a.getAttribute('href'), icon: ICON(a), arrow: ICON(a.lastElementChild), t: T(a.querySelector('.block')), s: T(a.querySelector('.block + .block')), hi: i === 0 })) };
      const s9 = secs[9]; o.band = { h2: T(s9.querySelector('h2')), p: T(s9.querySelector('h2 + p')), cta: { text: T(s9.querySelector('a')), href: s9.querySelector('a').getAttribute('href') }, meta: T(s9.querySelector('a + p')) };
      const as = root.querySelector(':scope > aside'); o.risk = { h: T(as.querySelector('h2')), ps: [...as.querySelectorAll('p')].map(T) };
      return o;
    });
    d.featureTabs = features.tabs; d.featureLabel = features.label; d.featureShots = Object.fromEntries(Object.entries(features.shots).map(([k, v]) => [k, fixShot(v)])); d.featureAlts = features.alts; d.featureNote = features.note;
    d.agent = { title: agent.title, sub: agent.sub, steps: agent.steps, note: agent.note, shots: agent.shots.map(fixShot), alts: agent.alts };
    d.bots.cards.forEach((c) => (c.logo = localImg(c.logo)));
    out.landing[lang] = d;
    console.log('landing', lang, Object.keys(d).length);

    for (const slug of BOTS) {
      const f = path.join(RAW, `${lang}__lamboea__${slug}.full.html`);
      if (!fs.existsSync(f)) continue;
      await page.setContent(fs.readFileSync(f, 'utf8'), { waitUntil: 'domcontentloaded' });
      await page.evaluate(DOMLIB);
      const b = await page.evaluate(() => {
        const root = document.querySelector('main > div');
        const hero = root.querySelector(':scope > section');
        const o = {};
        o.navLabel = hero.querySelector('nav').getAttribute('aria-label');
        o.crumbs = [...hero.querySelectorAll('nav a, nav span.text-ink-3')].map((a) => ({ text: T(a), href: a.getAttribute('href') }));
        o.logo = hero.querySelector('img').getAttribute('src');
        o.h1 = T(hero.querySelector('h1'));
        o.pill = PILL(hero.querySelector('h1 + span'));
        o.tagline = T(hero.querySelector('h1').parentElement.nextElementSibling);
        o.ctas = [...hero.querySelectorAll('div.shrink-0 a')].map((a) => ({ text: T(a), href: a.getAttribute('href'), primary: a.className.includes('bg-cta') }));
        o.facts = [...hero.querySelectorAll('dl > div')].map((x) => ({ dt: T(x.querySelector('dt')), dd: T(x.querySelector('dd')) }));
        const note = hero.querySelector(':scope > p'); o.note = note ? { text: T(note), icon: ICON(note) } : null;
        const grid = root.querySelector(':scope > div.grid');
        const card = (s) => {
          const c = { id: s.querySelector('h2').id, h2: T(s.querySelector('h2')) };
          const body = s.querySelector('h2 + div');
          if (s.querySelector('ol')) c.log = [...s.querySelectorAll('ol > li')].map((li) => ({ v: T(li.children[0]), t: T(li.children[1].childNodes[0]), date: T(li.querySelector('.ml-2')) }));
          else if (s.querySelector('ul.divide-y')) c.items = [...s.querySelectorAll('ul.divide-y > li')].map((li) => ({ icon: ICON(li), t: T(li.querySelector('.min-w-0.text-small')), d: T(li.querySelector('details p')), tone: (li.querySelector('svg') || { getAttribute: () => '' }).getAttribute('class') || '' }));
          else if (s.querySelector('span.rounded-full.border')) { const p = s.querySelector('span.rounded-full.border'); c.level = { text: T(p), cls: p.className.includes('warn') ? 'warn' : p.className.includes('down') ? 'down' : p.className.includes('accent') ? 'ok' : p.className.includes('nav') ? 'nav' : 'muted', icon: ICON(p) }; c.ps = [...body.querySelectorAll('p')].map((x) => ({ t: T(x), strong: x.className.includes('text-ink-2') })); }
          else { c.ps = [...body.querySelectorAll('p')].map((x) => ({ t: T(x), boxed: x.className.includes('bg-well') })); const a = body.querySelector('a'); if (a) c.cta = { text: T(a), href: a.getAttribute('href') }; }
          return c;
        };
        const cols = [...grid.children].map((col) => [...col.querySelectorAll('section')].map((s) => ({ ...card(s), mobile: !!s.closest('.lg\\:hidden'), desktop: !!s.closest('.hidden.lg\\:block') })));
        o.left = cols[0]; o.right = cols[1] || [];
        const oth = root.querySelector('#lbb-others').closest('section');
        o.othersH = T(oth.querySelector('h2'));
        o.others = [...oth.querySelectorAll('li a')].map((a) => ({ href: a.getAttribute('href'), logo: a.querySelector('img').getAttribute('src'), name: T(a.querySelector('.block')), status: T(a.querySelector('.block + .block')) }));
        const as = root.querySelector(':scope > aside'); o.risk = { h: T(as.querySelector('h2')), ps: [...as.querySelectorAll('p')].map(T) };
        return o;
      });
      b.logo = localImg(b.logo); b.others.forEach((x) => (x.logo = localImg(x.logo)));
      out.bots[slug] = out.bots[slug] || {}; out.bots[slug][lang] = b;
      console.log(' bot', slug, lang, b.left.length, b.right.length);
    }
  }
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  await browser.close();
})();
