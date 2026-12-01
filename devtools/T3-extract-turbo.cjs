// T3: extract Exness Turbo copy (vi/en) from saved SSR HTML + RSC client props -> src/data/promos/turbo.json
// and the live leaderboard snapshot -> src/data/promos/turbo-leaderboard.json
// Usage: node T3-extract-turbo.cjs [--live]   (--live re-downloads https://backcom.io/{vi,en}/exness-turbo first)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const RAW = path.join(__dirname, '../docs/research/T3-promos-events/raw');
const OUTD = path.join(__dirname, '../src/data/promos');

function rsc(html) {
  const re = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g; let m, out = '';
  while ((m = re.exec(html))) out += JSON.parse('"' + m[1] + '"');
  return out;
}
// parse the balanced JSON object that starts at index i
function objAt(s, i) {
  let d = 0, inS = false, esc = false;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (inS) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inS = false; continue; }
    if (c === '"') inS = true; else if (c === '{') d++; else if (c === '}') { d--; if (!d) return JSON.parse(s.slice(i, j + 1)); }
  }
}
function propsWith(s, key) { const k = s.indexOf(key); if (k < 0) return null; let i = s.lastIndexOf(',null,{', k); return objAt(s, i + 6); }

(async () => {
  if (process.argv.includes('--live')) {
    for (const l of ['vi', 'en']) {
      const r = await fetch(`https://backcom.io/${l}/exness-turbo`, { headers: { 'user-agent': 'Mozilla/5.0' } });
      fs.writeFileSync(path.join(RAW, `${l}__exness-turbo.html`), await r.text());
      const h = fs.readFileSync(path.join(RAW, `${l}__exness-turbo.html`), 'utf8');
      const i = h.indexOf('<main'), j = h.indexOf('</main>');
      fs.writeFileSync(path.join(RAW, `${l}__exness-turbo.full.html`), h.slice(i, j + 7).replace(/<script[\s\S]*?<\/script>/g, ''));
    }
  }
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.route('**/*', (r) => r.abort());
  const out = {};
  let board = null;
  for (const lang of ['vi', 'en']) {
    const html = fs.readFileSync(path.join(RAW, `${lang}__exness-turbo.html`), 'utf8');
    const flight = rsc(html);
    const gauge = propsWith(flight, '"gearsLabel"');
    const calc = propsWith(flight, '"tierRows"');
    const join = propsWith(flight, '"tabsLabel"');
    const cd = propsWith(flight, '"soon":');
    await page.setContent(fs.readFileSync(path.join(RAW, `${lang}__exness-turbo.full.html`), 'utf8'), { waitUntil: 'domcontentloaded' });
    const d = await page.evaluate(() => {
      const T = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
      const H = (el) => {
        if (!el) return ''; const c = el.cloneNode(true);
        c.querySelectorAll('*').forEach((n) => [...n.attributes].forEach((a) => { if (!['href', 'target', 'rel'].includes(a.name)) n.removeAttribute(a.name); }));
        return c.innerHTML.replace(/<!--[\s\S]*?-->/g, '').trim();
      };
      const svgInner = (el) => (el ? el.innerHTML : '');
      const root = document.querySelector('main > div');
      const secs = [...root.children].filter((n) => n.tagName === 'SECTION' || n.tagName === 'DIV');
      const hero = root.querySelector(':scope > section');
      const o = {};
      const L = hero.querySelector('.min-w-0');
      o.crumbs = [...L.querySelectorAll('nav a, nav span.text-ink-3')].map((a) => ({ text: T(a), href: a.getAttribute('href') }));
      o.navLabel = L.querySelector('nav').getAttribute('aria-label');
      o.tag = T(L.querySelector('p.uppercase'));
      const h1 = L.querySelector('h1'); o.h1 = { grad: T(h1.querySelector('.turbo-grad-text')), rest: T(h1).replace(T(h1.querySelector('.turbo-grad-text')), '').trim() };
      o.lead = T(h1.nextElementSibling);
      o.kpis = [...L.querySelectorAll('ul > li')].map((li) => ({ v: T(li.children[0]), l: T(li.children[1]), accent: li.children[0].className.includes('text-accent') }));
      o.ctas = [...L.querySelectorAll('div.mt-5.flex a')].map((a) => ({ text: T(a), href: a.getAttribute('href') }));
      const sw = L.querySelector('p.mt-3.text-small'); const swa = sw.querySelector('a');
      o.switchNote = { pre: T(sw.childNodes[0]), link: { text: T(swa), href: swa.getAttribute('href') }, post: T(sw.lastChild) };
      const aside = hero.querySelector('aside');
      o.ladder = { title: T(aside.querySelector('h2')), sub: T(aside.querySelector('h2 + p')), after: T(aside.querySelector(':scope > p:last-child')) };
      // 01 leaderboard
      const eyebrow = (s) => { const p = s.querySelector('p.uppercase'); return { n: T(p.querySelector('span')), t: T(p.lastChild) }; };
      const bs = root.querySelector('#bang-xep-hang, #leaderboard');
      const card = bs.querySelector('.overflow-hidden.rounded-\\[22px\\]');
      const head = card.children[0];
      const conn = card.children[1];
      const ths = [...card.querySelector('thead').querySelectorAll('th')].map(T);
      const rowsOf = (tb) => [...tb.querySelectorAll('tbody tr')].map((tr) => { const td = tr.querySelectorAll('td'); return { rank: Number(T(td[0].querySelector('.sr-only') || td[0])), acct: T(td[1]), orders: T(td[2]), lot: T(td[3]), bonus: T(td[4]) }; });
      const tables = card.querySelectorAll('table');
      o.board = { eyebrow: eyebrow(bs), h2: T(bs.querySelector('h2')), sub: T(bs.querySelector('h2 + p')),
        period: T(head.children[0]), count: T(head.children[1].querySelector('strong')), countLabel: T(head.children[1]).replace(T(head.children[1].querySelector('strong')), '').split('·')[0].trim(),
        updated: (T(head.children[1]).split('·')[1] || '').trim(), connect: { text: T(conn.querySelector('p')), cta: { text: T(conn.querySelector('a')), href: conn.querySelector('a').getAttribute('href') } },
        cols: ths, more: T(card.querySelector('details summary')), note: T(card.querySelector(':scope > p:last-child')),
        rows: [...rowsOf(tables[0]), ...(tables[1] ? rowsOf(tables[1]) : [])] };
      // generic numbered sections
      const numbered = [...root.querySelectorAll('section')].filter((s) => s.querySelector(':scope > p.uppercase span.font-mono'));
      const byN = Object.fromEntries(numbered.map((s) => [T(s.querySelector(':scope > p.uppercase span')), s]));
      const fit = byN['02'];
      const cardOf = (li) => ({ icon: svgInner(li.querySelector('span.grid svg')), h: T(li.querySelector('h3')), p: T(li.querySelector('p.mt-3')), range: T(li.querySelector('p.mt-4')),
        rangeCls: li.querySelector('p.mt-4').className.includes('text-down') ? 'down' : li.querySelector('p.mt-4').className.includes('text-accent') ? 'accent' : 'muted',
        bar: (() => { const b = li.querySelector('.relative.mt-3'); if (!b) return null; const segs = [...b.querySelectorAll('.flex-1')].map((s) => Number((s.getAttribute('style') || '').replace(/[^0-9.]/g, ''))); const r = b.querySelector('span.border-2'); const st = r.getAttribute('style'); return { segs, left: (st.match(/left:([0-9.]+)%/) || [])[1], width: (st.match(/width:([0-9.]+)%/) || [])[1], down: r.className.includes('border-down') }; })(),
        hold: T(li.querySelector('p.mt-2')) });
      o.fit = { eyebrow: eyebrow(fit), h2: T(fit.querySelector('h2')), sub: T(fit.querySelector('h2 + p')), cards: [...fit.querySelectorAll('ul')[0].children].map(cardOf),
        noneH: T(fit.querySelector(':scope > h3')), none: [...fit.querySelectorAll('ul')[1].children].map(cardOf), note: T(fit.querySelector(':scope > p:last-child')) };
      const how = byN['03'];
      o.how = { eyebrow: eyebrow(how), h2: T(how.querySelector('h2')), sub: T(how.querySelector('h2 + p')),
        steps: [...how.querySelectorAll('ol > li')].map((li) => ({ n: T(li.querySelector('span.font-mono')), h: T(li.querySelector('h3')), p: T(li.querySelector('p')), chip: T(li.querySelector('span.mt-auto')), hi: li.className.includes('accent-edge') })),
        formula: [...how.querySelectorAll(':scope > p:last-child > span')].map(T) };
      const calc = byN['04']; o.calc = { eyebrow: eyebrow(calc), h2: T(calc.querySelector('h2')) };
      const join = byN['05']; o.join = { eyebrow: eyebrow(join), h2: T(join.querySelector('h2')), sub: T(join.querySelector('h2 + p')) };
      const who = byN['06']; o.who = { eyebrow: eyebrow(who), h2: T(who.querySelector('h2')), items: [...who.querySelectorAll('ul > li')].map(T), notH: T(who.querySelector('.bg-warn-soft p')), notP: T(who.querySelector('.bg-warn-soft p + p')) };
      const sch = byN['07']; o.sched = { eyebrow: eyebrow(sch), h2: T(sch.querySelector('h2')), steps: [...sch.querySelectorAll('ol > li')].map((li) => ({ n: T(li.querySelector('span.grid')), when: T(li.querySelector('p.font-mono')), h: T(li.querySelector('h3')), p: T(li.querySelector('h3 + p')) })), note: T(sch.querySelector(':scope > p:last-child')) };
      const faq = byN['08']; o.faq = { eyebrow: eyebrow(faq), h2: T(faq.querySelector('h2')), items: [...faq.querySelectorAll('details')].map((d) => ({ q: T(d.querySelector('h3')), a: T(d.querySelector('summary + p')), open: d.hasAttribute('open') })) };
      const band = [...root.querySelectorAll(':scope > section')].pop();
      o.band = { h2: T(band.querySelector('h2')), p: T(band.querySelector('h2 + p')), links: [...band.querySelectorAll('a')].map((a) => ({ text: T(a), href: a.getAttribute('href') })) };
      o.risk = T(root.querySelector(':scope > p:last-child'));
      o.medals = [...card.querySelectorAll('tbody tr')].slice(0, 3).map((tr) => { const s = tr.querySelector('td span svg'); return s ? s.outerHTML.replace(/ class="[^"]*"/g, '') : ''; });
      return o;
    });
    d.gauge = gauge; d.calcProps = calc; d.joinProps = join; d.countdown = cd;
    if (lang === 'vi') board = { period: d.board.period, updated: d.board.updated, count: d.board.count, rows: d.board.rows, snapshotAt: new Date().toISOString() };
    delete d.board.rows;
    out[lang] = d;
    console.log(lang, Object.keys(d).join(','), 'rows', board && board.rows.length);
  }
  fs.writeFileSync(path.join(OUTD, 'turbo.json'), JSON.stringify(out, null, 1));
  fs.writeFileSync(path.join(OUTD, 'turbo-leaderboard.json'), JSON.stringify(board, null, 1));
  await browser.close();
})();
