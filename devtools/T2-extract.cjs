// T2-brokers-exchanges extraction pipeline (dev tool, not shipped).
// Reads the downloaded backcom.io SSR HTML (docs/research/T2-brokers-exchanges/raw/*.html, JS disabled, offline)
// + the RSC client-component props, then writes:
//   src/data/brokers.json            structured broker data + per-page body markup (utility classes compiled)
//   docs/research/T2-brokers-exchanges/utilities.json   class-string -> generated class map (for the CSS step)
// Usage (from devtools/): node T2-extract.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { parseRows } = require('./T2-rscparse.cjs');

const ROOT = path.join(__dirname, '..');
const RES = path.join(ROOT, 'docs/research/T2-brokers-exchanges');
const RAW = path.join(RES, 'raw');
const OUT = path.join(ROOT, 'src/data/brokers.json');

const FOREX = ['exness', 'xm', 'vantage', 'hfm', 'ecmarkets', 'icmarkets', 'vtmarkets', 'ultima', 'tickmill', 'tmgm'];
const CRYPTO = ['okx', 'bybit', 'bingx', 'binance', 'bitget', 'mexc', 'gate-io', 'kucoin', 'bitunix'];

// backcom.io component CSS (shipped verbatim by T2-css.cjs) sometimes targets Tailwind utility names
// (e.g. `.bk2 .bg-surface-1 .bg-surface-1{background:transparent}`). Those tokens stay on the elements as plain
// classes (in addition to the generated utility class) so the verbatim rules keep matching.
const COMPONENT_CSS = ['1-3kksbfrs2e-.css', '0s2-5ojze550g.css', '2ek6jhta0u6-a.css', '35zm9i7s4no3c.css', '3kip7ih4t-6xv.css', '32nq3yg2t5ix5.css', '2ojd74hzl6o4r.css', '0gk8hazglq6in.css', '3xzj9d3ms8dq6.css'];
const KEEP_RE = /^(bk2-|bk4-|bkh-|bk-|bkc-|bct-|bc-|bcx-|bcx$|bk2$|bkh$|is-|group|peer|peek-rating|rv-|xp-|not-prose|prose)/;
function refTokens() {
  const set = new Set();
  for (const f of COMPONENT_CSS) {
    const css = fs.readFileSync(path.join(RES, 'js', f), 'utf8').replace(/\{[^{}]*\}/g, '{}');
    for (const m of css.matchAll(/\.((?:\\.|[\w-])+)/g)) {
      const t = m[1].replace(/\\(.)/g, '$1');
      if (!KEEP_RE.test(t) && !/^\d/.test(t)) set.add(t);
    }
  }
  return [...set].sort();
}
// deterministic short hash (FNV-1a 32 -> base36). Same function lives in assets/js/pages/brokers.js.
function hash(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); }

// ---------- RSC props ----------
function rscProps(file) {
  const html = fs.readFileSync(file, 'utf8');
  let s = '';
  for (const m of html.matchAll(/self\.__next_f\.push\((\[[\s\S]*?\])\)<\/script>/g)) {
    try { const a = JSON.parse(m[1]); if (a[0] === 1) s += a[1]; } catch (e) {}
  }
  const rows = parseRows(s);
  const imports = {};
  for (const [id, r] of Object.entries(rows)) if (r.t === 'import') imports[id] = r.v;
  const resolve = (v, d = 0) => {
    if (d > 30) return v;
    if (typeof v === 'string' && /^\$[0-9a-f]+$/.test(v)) { const r = rows[v.slice(1)]; return r ? resolve(r.v, d + 1) : v; }
    if (Array.isArray(v)) return v.map((x) => resolve(x, d + 1));
    if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = resolve(v[k], d + 1); return o; }
    return v;
  };
  const out = [];
  const walk = (o) => {
    if (Array.isArray(o)) {
      if (o[0] === '$' && typeof o[1] === 'string' && o[1].startsWith('$L') && o[3]) {
        const imp = imports[o[1].slice(2)];
        let name = imp ? imp[2] : o[1];
        if (name === 'default' && imp && imp[1].join(' ').includes('1kz88hnlrw7z_')) name = 'SortTable';
        const p = { ...o[3] }; delete p.children;
        out.push({ name, props: resolve(p) });
      }
      o.forEach(walk);
    } else if (o && typeof o === 'object') for (const k in o) walk(o[k]);
  };
  for (const r of Object.values(rows)) if (r.t === 'json') walk(r.v);
  return out;
}
// react element trees -> drop (or turn svg trees into markup)
function svgFromTree(t) {
  if (!Array.isArray(t) || t[0] !== '$') return '';
  const [, tag, , p = {}] = t;
  const attrs = Object.entries(p).filter(([k]) => k !== 'children').map(([k, v]) => {
    const name = { strokeWidth: 'stroke-width', strokeLinecap: 'stroke-linecap', strokeLinejoin: 'stroke-linejoin', viewBox: 'viewBox', fillRule: 'fill-rule', 'aria-hidden': 'aria-hidden' }[k] || k;
    return `${name}="${String(v)}"`;
  }).join(' ');
  const kids = Array.isArray(p.children) && p.children[0] !== '$' ? p.children.map(svgFromTree).join('') : svgFromTree(p.children);
  return `<${tag} ${attrs}>${kids}</${tag}>`;
}
function plain(v) {
  if (Array.isArray(v)) {
    if (v[0] === '$' && typeof v[1] === 'string') return v[1] === 'svg' ? svgFromTree(v) : undefined;
    return v.map(plain).filter((x) => x !== undefined);
  }
  if (v && typeof v === 'object') { const o = {}; for (const k in v) { const p = plain(v[k]); if (p !== undefined) o[k] = p; } return o; }
  if (v === '$undefined') return undefined;
  if (typeof v === 'string' && v.startsWith('$$')) return v.slice(1); // RSC escapes a leading $ as $$
  return v;
}

// ---------- in-page extraction (runs in the browser) ----------
function pageExtract(arg) {
  const { kind, hashSrc, refs } = arg;
  const REF = new Set(refs);
  // eslint-disable-next-line no-new-func
  const hash = new Function('return ' + hashSrc)();
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const T = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
  const KEEP = /^(bk2-|bk4-|bkh-|bk-|bkc-|bct-|bc-|bcx-|bcx$|bk2$|bkh$|is-|group|peer|peek-rating|rv-|xp-|not-prose|prose)/;
  const utils = {};
  const assets = new Set();
  const localImg = (u) => {
    if (!u) return u;
    let m = u.match(/^(?:https:\/\/backcom\.io)?(\/(?:wp-content|media|anh|flags|symbols|brand|images)\/[^"'\s)]+)$/);
    if (!m) return u;
    assets.add(m[1]);
    return '@@IMG' + m[1];
  };
  const localHref = (h) => {
    if (!h) return h;
    const m = h.match(/^https:\/\/backcom\.io(\/(?:vi|en)(?:\/[^#?]*)?)([#?].*)?$/);
    return m ? m[1].replace(/\/$/, '') + (m[2] || '') : h;
  };
  const main = $('main');
  const c = main.cloneNode(true);
  // scripts/templates are replaced by an inert placeholder so :last-child based spacing (space-y-*) stays identical
  c.querySelectorAll('script, template, noscript, link, style').forEach((e) => { const i = document.createElement('i'); i.hidden = true; e.replaceWith(i); });
  for (const e of [c, ...c.querySelectorAll('*')]) {
    const cls = e.getAttribute('class');
    if (cls != null) {
      const toks = cls.split(/\s+/).filter(Boolean);
      const keep = toks.filter((t) => KEEP.test(t) || REF.has(t));
      const u = toks.filter((t) => !KEEP.test(t));
      if (u.length) { const key = u.join(' '); const h = 'x' + hash(key); utils[h] = key; keep.push(h); }
      if (keep.length) e.setAttribute('class', keep.join(' ')); else e.removeAttribute('class');
    }
    if (e.id && /^_R_|^«|^_r_/.test(e.id)) e.setAttribute('id', 'r' + hash(e.id));
    for (const a of ['aria-labelledby', 'aria-controls', 'for', 'aria-activedescendant']) {
      const v = e.getAttribute(a);
      if (v && /_R_|«/.test(v)) e.setAttribute(a, v.split(/\s+/).map((x) => (/_R_|«/.test(x) ? 'r' + hash(x) : x)).join(' '));
    }
    if (e.tagName === 'IMG' || e.tagName === 'SOURCE') {
      if (e.getAttribute('src')) e.setAttribute('src', localImg(e.getAttribute('src')));
      const ss = e.getAttribute('srcset');
      if (ss) e.setAttribute('srcset', ss.split(',').map((p) => { const [u, w] = p.trim().split(/\s+/); return localImg(u) + (w ? ' ' + w : ''); }).join(', '));
      e.removeAttribute('fetchpriority');
    }
    const st = e.getAttribute('style');
    if (st && /url\(/.test(st)) e.setAttribute('style', st.replace(/url\(([^)]+)\)/g, (m, u) => `url(${localImg(u.replace(/["']/g, ''))})`));
    if (e.tagName === 'A' && e.getAttribute('href')) e.setAttribute('href', localHref(e.getAttribute('href')));
  }
  const html = c.innerHTML.replace(/<!-- -->/g, '').replace(/<!--\$!?-->|<!--\/\$-->/g, '');
  const mainClass = (main.getAttribute('class') || '').split(/\s+/).filter((t) => !KEEP.test(t)).join(' ');
  if (mainClass) utils['x' + hash(mainClass)] = mainClass;

  // structured profile bits for forex/crypto detail pages
  let profile = null;
  if (kind === 'forex' || kind === 'crypto') {
    const offer = $('#bk2-cta');
    const go = offer && offer.querySelector('a.bk2-cta');
    const code = offer && offer.querySelector('[data-copy]');
    const hero = $('.bk2-hero');
    const lic = $$('header ul[aria-label] li').filter((li) => li.querySelector('img[src*="/flags/"]')).map((li) => ({ code: T(li.querySelector('b')), flag: li.querySelector('img').getAttribute('src') }));
    const licFull = $$('section ul li').filter((li) => li.querySelector('img[src*="/flags/"]') && li.querySelectorAll('span').length >= 2).map((li) => ({ code: T(li.querySelector('b')), country: T(li.querySelectorAll('span')[0]), number: T(li.querySelectorAll('span')[1]), flag: li.querySelector('img').getAttribute('src') }));
    const two = $$('.bk2-two').map((d) => ({ title: T(d.querySelector('h3')).replace(/\d+$/, '').trim(), good: d.classList.contains('is-good'), items: $$('li', d).map((li) => T(li)) }));
    const faq = $$('#faq details').map((d) => ({ q: T(d.querySelector('summary')), a: d.querySelector('summary').nextElementSibling ? d.querySelector('summary').nextElementSibling.innerHTML.replace(/ class="[^"]*"/g, '') : '' }));
    const specs = $$('#tong-quan dl, #overview dl').filter((dl) => !dl.classList.contains('bk2-acct-dl')).slice(0, 1).flatMap((dl) => $$(':scope > div', dl).map((d) => { const dd = d.querySelector('dd'); const tags = dd ? $$('span', dd).filter((s) => !s.querySelector('span')).map(T).filter(Boolean) : []; return { k: T(d.querySelector('dt')), v: tags.length ? tags.join(', ') : T(dd) }; })).filter((x) => x.k);
    const steps = $$('.bk2-steps').map((s) => ({ title: T(s.parentElement.querySelector('h2')), items: $$('li', s).map((li) => T(li.querySelector('span') || li)) }));
    const accounts = $$('.bk2-acct').map((li) => ({ name: T(li.querySelector('p')), tag: T(li.querySelector('.bk2-chip')), rebate: T(li.querySelector('p b')), specs: $$('dt', li).map((dt) => ({ k: T(dt), v: T(dt.nextElementSibling) })), features: $$('ul li', li).map(T), art: (li.querySelector('img') || {}).getAttribute ? li.querySelector('img').getAttribute('src') : null }));
    const cats = $$('header ul[aria-label] li').filter((li) => li.querySelector('.bk4-bar')).map((li) => ({ label: T(li.querySelector('span span')), value: parseFloat(T(li.querySelector('b'))) }));
    const rates = (() => { const t = $('table.bk2-table'); if (!t) return null; return { cols: $$('thead th', t).map(T), rows: $$('tbody tr', t).map((tr) => [T(tr.querySelector('th')), ...$$('td', tr).map(T)]) }; })();
    profile = {
      name: hero ? (hero.querySelector('img') || {}).alt : '',
      h1: hero ? T(hero.querySelector('h1')) : '',
      logo: hero && hero.querySelector('img') ? hero.querySelector('img').getAttribute('src') : null,
      score: hero ? parseFloat(T(hero.querySelector('b'))) : null,
      chips: hero ? $$('.bk2-chip', hero).map(T) : [],
      signup: go ? go.getAttribute('href') : null,
      code: code ? code.dataset.copy : null,
      offer: offer ? $$('p', offer).map(T).filter(Boolean) : [],
      cats, lic, licenses: licFull, specs, steps, prosCons: two, faq, accounts, rates,
      links: [...new Set($$('a[href*="go.backcom.io"], a[href*="okx.com/ul"], a[href*="partner"]').map((a) => a.getAttribute('href')))],
    };
  }
  const head = {
    title: document.title,
    description: ($('meta[name=description]') || {}).content || '',
    alternates: Object.fromEntries($$('link[rel=alternate][hreflang]').map((l) => [l.hreflang, new URL(l.href).pathname.replace(/\/$/, '')])),
    ld: $$('script[type="application/ld+json"]').map((s) => s.textContent).filter((t) => !/"@type":"Organization","@id":"https:\/\/backcom\.io\/#organization"/.test(t.slice(0, 200))),
  };
  return { head, mainClass: mainClass ? 'x' + hash(mainClass) : '', html, utils, assets: [...assets], profile };
}

async function run() {
  const REFS = refTokens();
  fs.writeFileSync(path.join(RES, 'ref-tokens.json'), JSON.stringify(REFS));
  const b = await chromium.launch();
  const ctx = await b.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.route('**/*', (r) => r.abort());
  const data = { generated: new Date().toISOString(), source: 'https://backcom.io', note: 'Snapshot of backcom.io broker/exchange pages. Rates are the live values at snapshot time.', brokers: {}, pages: {} };
  const utils = {};
  const assets = new Set();
  const doPage = async (file, url, kind, extra = {}) => {
    const raw = fs.readFileSync(path.join(RAW, file), 'utf8').replace(/<script(?![^>]*ld\+json)[\s\S]*?<\/script>/g, '<i hidden></i>');
    await page.setContent(raw, { waitUntil: 'domcontentloaded' });
    const o = await page.evaluate(pageExtract, { kind, hashSrc: hash.toString(), refs: REFS });
    Object.assign(utils, o.utils);
    o.assets.forEach((a) => assets.add(a));
    const props = rscProps(path.join(RAW, file));
    const pick = (n) => props.filter((p) => p.name === n).map((p) => plain(p.props));
    const p = { lang: url.split('/')[1], kind, head: o.head, mainClass: o.mainClass, body: o.html, ...extra };
    const islands = {};
    for (const n of ['RebateCalc', 'BlogRating', 'FxTable', 'FxCalc', 'CxTable', 'CxCalc', 'PickCompare', 'SortTable', 'CountUp']) { const v = pick(n); if (v.length) islands[n] = v; }
    p.islands = islands;
    data.pages[url] = p;
    return o;
  };
  for (const slug of FOREX) {
    for (const lang of ['vi', 'en']) {
      const o = await doPage(`${lang}_broker_${slug}.html`, `/${lang}/broker/${slug}`, 'forex');
      data.brokers[slug] = data.brokers[slug] || { slug, kind: 'forex', i18n: {} };
      data.brokers[slug].i18n[lang] = o.profile;
    }
  }
  for (const slug of CRYPTO) {
    const o = await doPage(`en_exchange_${slug}.html`, `/en/exchange/${slug}`, 'crypto');
    data.brokers[slug] = { slug, kind: 'crypto', i18n: { en: o.profile } };
  }
  await doPage('vi_broker.html', '/vi/broker', 'hub-fx');
  await doPage('en_broker.html', '/en/broker', 'hub-fx');
  await doPage('en_exchange.html', '/en/exchange', 'hub-cx');
  await doPage('vi_so-sanh-hoan-phi-cac-san.html', '/vi/so-sanh-hoan-phi-cac-san', 'compare');
  await doPage('en_so-sanh-hoan-phi-cac-san.html', '/en/so-sanh-hoan-phi-cac-san', 'compare');
  await doPage('vi_exchange.html', '/vi/exchange', 'unavailable');
  // hub rows carry the comparable per-broker numbers (gold/max/ib/pay/licences/deposit/score/joined/partner codes)
  for (const url of ['/vi/broker', '/en/broker', '/en/exchange']) {
    const isl = data.pages[url].islands;
    const rows = (isl.FxTable || isl.CxTable || [])[0]?.rows || [];
    const lang = url.split('/')[1];
    for (const r of rows) if (data.brokers[r.slug]) { data.brokers[r.slug].hub = data.brokers[r.slug].hub || {}; data.brokers[r.slug].hub[lang] = r; }
  }
  await b.close();
  // per-broker rebate schedule (account type x product, USD/lot or fee share) straight from the calculator props
  for (const [url, pg] of Object.entries(data.pages)) {
    const m = url.match(/^\/(vi|en)\/(?:broker|exchange)\/([^/]+)$/);
    const rc = m && pg.islands.RebateCalc && pg.islands.RebateCalc[0];
    if (!m || !rc || !data.brokers[m[2]]) continue;
    const prof = data.brokers[m[2]].i18n[m[1]];
    prof.url = url;
    prof.rebates = rc.kind === 'forex'
      ? { kind: 'forex', unit: 'USD/lot', tiers: rc.tiers.map((t) => ({ key: t.key, label: t.label })), rows: rc.rows, defaultTier: rc.tier, defaultSymbol: rc.symbol }
      : { kind: 'crypto', unit: '% of fees', total: rc.total, upTo: rc.upTo, split: rc.split };
  }
  // image paths in the structured part point at the local copies
  const loc = (s) => s.replace(/(?:https:\/\/backcom\.io)?(\/(?:wp-content|media|anh|flags|symbols|brand)\/[^"\\]+?\.(?:png|jpe?g|webp|svg|gif))/g, '/assets/img/brokers$1');
  data.brokers = JSON.parse(loc(JSON.stringify(data.brokers)));
  data.assets = [...assets].sort();
  return { data, utils };
}

module.exports = { run, rscProps, plain, hash };
if (require.main === module) {
  run().then(({ data, utils }) => {
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, JSON.stringify(data, null, 1));
    fs.writeFileSync(path.join(RES, 'utilities.json'), JSON.stringify(utils, null, 1));
    console.log('pages', Object.keys(data.pages).length, 'brokers', Object.keys(data.brokers).length, 'assets', data.assets.length, 'utility sets', Object.keys(utils).length, 'size', fs.statSync(OUT).size);
  });
}
