// SEO/GEO self-checks. OWNER: S1-seo-geo-foundation. Zero dependencies.
//
//   node scripts/seo/check.mjs                       unit-style self-test of src/lib/seo.mjs + src/lib/geo.mjs
//   node scripts/seo/check.mjs dist/vi/broker/exness/index.html [more.html ...]   check built pages
//   node scripts/seo/check.mjs --dist [dist] [--only=/vi/broker] [--json] [--strict]  check every built page in dist/
//
// Page checks: title/description length, one canonical (absolute, no trailing slash, = page URL), <html lang>, hreflang
// vi/en/x-default (+ reciprocity in --dist mode), OG/Twitter tags, JSON-LD parse + shape (lintJsonLd), no ratings/reviews,
// Organization @id consistency, BreadcrumbList on inner pages, one <h1>, heading skips, <img> alt/width/height, FAQ JSON-LD
// questions visible on the page, Markdown twin present (--dist). Exit 1 on any error (warnings too with --strict).
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as seo from '../../src/lib/seo.mjs';
import * as geo from '../../src/lib/geo.mjs';
import { ALL_LANG_CODES as LANG_CODES, hreflangOf, isStub, langCodeOfHtml, liveLangCodesInDist } from '../../src/lib/lang-pages.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const opt = (n) => (args.find((a) => a.startsWith(`--${n}=`)) || '').split('=').slice(1).join('=');

// languages a hreflang may name: the live languages of the BUILT site (dist has a folder for them), every registry language without a dist
const liveMemo = new Map();
const hreflangsFor = (dist) => (dist ? (liveMemo.get(dist) || liveMemo.set(dist, liveLangCodesInDist(dist)).get(dist)) : LANG_CODES).map(hreflangOf);

// ------------------------------------------------------------------ page checks
export function checkPage(html, { file = '', dist, pages } = {}) {
  const out = [];
  const add = (level, rule, msg) => out.push({ level, rule, msg });
  const tree = geo.parseHtml(html);
  const head = geo.findNode(tree, (n) => n.tag === 'head') || tree;
  const body = geo.findNode(tree, (n) => n.tag === 'body') || tree;
  const all = (pred, root = tree) => geo.findAll(root, pred);
  const metaV = (k) => all((n) => n.tag === 'meta' && (n.attrs.name === k || n.attrs.property === k), head).map((n) => n.attrs.content);
  const htmlEl = geo.findNode(tree, (n) => n.tag === 'html');
  const lang = langCodeOfHtml(htmlEl?.attrs.lang); // zh-TW -> tw, fil -> tl
  const robots = metaV('robots').join(',');
  const noindex = /noindex/i.test(robots);

  // title / description
  const titles = all((n) => n.tag === 'title', head);
  if (titles.length !== 1) add('error', 'title', `${titles.length} <title> elements`);
  const title = geo.textOf(titles[0] || { children: [] }).trim();
  if (!title) add('error', 'title', 'empty title');
  else if (title.length > 60) add('warn', 'title', `title ${title.length} chars > 60: "${title}"`);
  else if (title.length < 15) add('warn', 'title', `title ${title.length} chars < 15`);
  const descs = metaV('description');
  if (descs.length > 1 || (!noindex && !descs.length)) add('error', 'description', `${descs.length} meta descriptions`);
  const desc = descs[0] || '';
  if (!desc && !noindex) add('error', 'description', 'empty meta description');
  else if (desc.length > 160) add('warn', 'description', `description ${desc.length} chars > 160`);
  else if (desc && desc.length < 70) add('warn', 'description', `description ${desc.length} chars < 70`);

  // lang
  if (!LANG_CODES.includes(lang)) add('error', 'lang', `<html lang="${htmlEl?.attrs.lang || ''}"> is not a site language (src/config/langs.mjs)`);

  // canonical
  const canon = all((n) => n.tag === 'link' && n.attrs.rel === 'canonical', head).map((n) => n.attrs.href);
  if (canon.length > 1 || (!noindex && !canon.length)) add('error', 'canonical', `${canon.length} canonical links`);
  const canonical = canon[0] || '';
  if (canon.length && !canonical) add('error', 'canonical', 'empty canonical URL');
  if (canonical && !canonical.startsWith(seo.ORIGIN + '/')) add('error', 'canonical', `canonical not on ${seo.ORIGIN}: ${canonical}`);
  if (/\/$/.test(canonical)) add('error', 'canonical', `canonical has trailing slash: ${canonical}`);
  const url = canonical.replace(seo.ORIGIN, '');
  const expected = dist && file ? '/' + relative(dist, dirname(file)).replace(/\\/g, '/') : null;
  const readerPrefix = `/${lang}/library/articles/`;
  const duplicateReader = expected?.startsWith(readerPrefix) && url === `/${lang}/${expected.slice(readerPrefix.length)}`;
  if (!noindex && url && lang && url !== `/${lang}` && !url.startsWith(`/${lang}/`)) add('error', 'canonical', `canonical ${url} is not under /${lang}`);
  if (url && expected && expected !== url && expected !== '/') {
    if (duplicateReader) {
      const target = pages?.get(url);
      if (pages && (!target || target.noindex || target.url !== url)) add('error', 'canonical', `reader canonical is not an indexable page: ${url}`);
    } else add('warn', 'canonical', `canonical ${url} differs from file location ${expected}`);
  }

  // hreflang
  const hl = {};
  for (const l of all((n) => n.tag === 'link' && n.attrs.rel === 'alternate' && n.attrs.hreflang, head)) {
    if (hl[l.attrs.hreflang]) add('error', 'hreflang', `duplicate hreflang ${l.attrs.hreflang}`);
    hl[l.attrs.hreflang] = l.attrs.href;
  }
  if (!noindex) {
    for (const [l, h] of Object.entries(hl)) {
      if (!/^https:\/\//.test(h)) add('error', 'hreflang', `hreflang ${l} not absolute: ${h}`);
      if (!['x-default', ...hreflangsFor(dist)].includes(l)) add('error', 'hreflang', `unexpected hreflang ${l} (not a site language)`);
    }
    const self = hreflangOf(lang);
    if (lang && hl[self] !== canonical) add('error', 'hreflang', `self hreflang ${self} (${hl[self] || 'missing'}) != canonical`);
    if (Object.keys(hl).length && !hl['x-default']) add('warn', 'hreflang', 'missing x-default');
    const other = lang === 'vi' ? 'en' : 'vi';
    if ((lang === 'vi' || lang === 'en') && !hl[other]) add('warn', 'hreflang', `no ${other} alternate (fine only if the page has no translation)`);
    // every alternate (any language) must exist as a REAL page (never a redirect stub) and point back at this page
    if (pages) for (const [l, h] of Object.entries(hl)) {
      if (l === self || l === 'x-default') continue;
      const target = pages.get(h.replace(seo.ORIGIN, ''));
      if (!target) add('warn', 'hreflang', `alternate ${h} not found in dist`);
      else if (target.stub) add('error', 'hreflang', `alternate ${h} is a redirect stub, not a translated page`);
      else if (target.hreflang[self] !== canonical) add('error', 'hreflang', `not reciprocal: ${h} does not point back with hreflang=${self}`);
    }
  }

  // social
  if (!noindex) {
    for (const k of ['og:title', 'og:description', 'og:url', 'og:image', 'og:type', 'og:locale']) if (!metaV(k).length) add('warn', 'og', `missing ${k}`);
    if (metaV('og:url')[0] && metaV('og:url')[0] !== canonical) add('error', 'og', `og:url ${metaV('og:url')[0]} != canonical`);
    if (!metaV('twitter:card').length) add('warn', 'twitter', 'missing twitter:card');
    for (const v of metaV('og:image')) if (!/^https:\/\//.test(v)) add('error', 'og', `og:image not absolute https: ${v}`);
  }

  // JSON-LD
  const scripts = all((n) => n.tag === 'script' && (n.attrs.type || '').toLowerCase() === 'application/ld+json');
  const blocks = [];
  scripts.forEach((s, i) => { try { blocks.push(JSON.parse(geo.rawText(s))); } catch (e) { add('error', 'jsonld', `block ${i} does not parse: ${e.message}`); } });
  if (!blocks.length && !noindex) add('warn', 'jsonld', 'no JSON-LD');
  for (const iss of seo.lintJsonLd(blocks, { lang, url: canonical })) add(iss.level, 'jsonld', `${iss.path}: ${iss.msg}`);
  const nodes = blocks.flatMap((b) => (Array.isArray(b) ? b : b['@graph'] || [b]));
  const typesOf = (n) => [].concat(n['@type'] || []);
  const orgs = nodes.filter((n) => typesOf(n).includes('Organization') && /backcom/i.test(n.name || ''));
  for (const o of orgs) if (o['@id'] && o['@id'] !== seo.ENTITY.id && !/#author$/.test(o['@id'])) add('error', 'entity', `BackCom Organization uses @id ${o['@id']} (must be ${seo.ENTITY.id})`);
  for (const o of orgs) if (o.name && o.name !== seo.ENTITY.name && !/#author$/.test(o['@id'] || '')) add('warn', 'entity', `BackCom Organization named "${o.name}" (canonical: ${seo.ENTITY.name})`);
  const mainOrg = nodes.find((n) => n['@id'] === seo.ENTITY.id && typesOf(n).includes('Organization'));
  if (mainOrg) for (const k of ['logo', 'sameAs', 'description']) if (!mainOrg[k]) add('warn', 'entity', `BackCom Organization missing ${k}`);
  const isHome = /^\/(vi|en)$/.test(url);
  if (!noindex && !isHome && blocks.length && !nodes.some((n) => typesOf(n).includes('BreadcrumbList'))) add('warn', 'jsonld', 'inner page without BreadcrumbList');

  // headings
  const hs = all((n) => /^h[1-6]$/.test(n.tag), body).map((n) => ({ l: +n.tag[1], t: geo.textOf(n).trim() }));
  const h1 = hs.filter((h) => h.l === 1);
  if (h1.length !== 1 && !noindex) add(h1.length ? 'warn' : 'error', 'headings', `${h1.length} <h1> elements`);
  let skips = 0;
  for (let i = 1; i < hs.length; i++) if (hs[i].l - hs[i - 1].l > 1) skips++;
  if (skips) add('warn', 'headings', `${skips} heading level skip(s)`);
  if (hs.some((h) => !h.t)) add('warn', 'headings', 'empty heading');

  // images
  const imgs = all((n) => n.tag === 'img', body);
  const noAlt = imgs.filter((i) => !('alt' in i.attrs)).length;
  const noDims = imgs.filter((i) => !i.attrs.width || !i.attrs.height).length;
  if (noAlt) add('error', 'img', `${noAlt} <img> without alt attribute (use alt="" for decorative)`);
  if (noDims) add('warn', 'img', `${noDims} <img> without width/height (CLS)`);
  const bigEager = imgs.filter((i) => i.attrs.loading !== 'lazy').length;
  if (bigEager > 4) add('warn', 'img', `${bigEager} images without loading="lazy" (only the LCP image should be eager)`);

  // FAQ visible
  const text = geo.textOf(body).replace(/\s+/g, ' ');
  const faq = nodes.find((n) => typesOf(n).includes('FAQPage'));
  if (faq) {
    const hidden = [].concat(faq.mainEntity || []).filter((q) => q.name && !text.includes(q.name.replace(/\s+/g, ' ').trim()));
    if (hidden.length) add('warn', 'faq', `${hidden.length} FAQ question(s) in JSON-LD not visible on the page (e.g. "${hidden[0].name}")`);
  }

  // Markdown twin
  if (dist && url && !noindex && !duplicateReader && !geo.isPaginated(url)) {
    const twin = join(dist, geo.twinUrl(url));
    if (!existsSync(twin)) add('warn', 'twin', `no Markdown twin ${geo.twinUrl(url)} (run node src/lib/geo.mjs)`);
    const link = all((n) => n.tag === 'link' && n.attrs.rel === 'alternate' && n.attrs.type === 'text/markdown', head)[0];
    if (!link) add('warn', 'twin', 'no <link rel="alternate" type="text/markdown">');
  }
  return { url, lang, title, noindex, hreflang: hl, stub: isStub(html), issues: out };
}

// ------------------------------------------------------------------ self-test
function selfTest() {
  let pass = 0, fail = 0;
  const t = (name, fn) => {
    try { const r = fn(); if (r === false) throw new Error('returned false'); pass++; console.log(`  ok   ${name}`); }
    catch (e) { fail++; console.log(`  FAIL ${name}: ${e.message}`); }
  };
  const eq = (a, b, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
  const ok = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
  const noErrors = (data, o) => { const e = seo.lintJsonLd(data, o).filter((i) => i.level === 'error'); ok(!e.length, e.map((x) => `${x.path}: ${x.msg}`).join('; ')); };

  console.log('seo.mjs');
  t('abs()', () => { eq(seo.abs('/vi/x'), 'https://backcomtrader.vn/vi/x'); eq(seo.abs('https://x.com/a'), 'https://x.com/a'); });
  t('truncate() cuts on a word boundary', () => { const s = seo.truncate('một hai ba bốn năm sáu bảy tám chín mười', 20); ok(s.length <= 20 && s.endsWith('…'), s); });
  t('formatTitle() adds brand only when it fits', () => { eq(seo.formatTitle('Hoàn phí Exness'), 'Hoàn phí Exness | BackComTrader'); eq(seo.formatTitle('x'.repeat(55)), 'x'.repeat(55)); eq(seo.formatTitle('A | BackComTrader'), 'A | BackComTrader'); });
  t('normalizeAlternates() keeps site languages (pt -> pt-BR), drops unknown ones and adds x-default=en', () => eq(seo.normalizeAlternates({ vi: '/vi/a', en: '/en/a', ko: '/ko/a', pt: '/pt/a', xx: '/xx/a' }), { vi: '/vi/a', en: '/en/a', ko: '/ko/a', 'pt-BR': '/pt/a', 'x-default': '/en/a' }));
  t('x-default falls back to the only version', () => eq(seo.normalizeAlternates({ vi: '/vi/a' })['x-default'], '/vi/a'));
  // twitter:site is no longer expected: BackComTrader has no X account (docs/DECISIONS.md "Socials", 2026-12-02)
  t('metaTags() default omits LAYOUT_OWNS tags', () => { const h = seo.metaTags({ lang: 'vi', url: '/vi/a', title: 'T', description: 'D', alternates: { vi: '/vi/a', en: '/en/a' } }); ok(!h.includes('<title>') && !h.includes('rel="canonical"') && !h.includes('hreflang=') && !h.includes('og:title') && h.includes('og:type') && h.includes('og:image" content="https://') && h.includes('og:locale:alternate" content="en_US') && h.includes('twitter:site') && h.includes('text/markdown'), h); });
  t('metaTags() adds x-default when the layout cannot (no en alternate)', () => ok(seo.metaTags({ lang: 'vi', url: '/vi/a', alternates: { vi: '/vi/a' } }).includes('hreflang="x-default" href="https://backcomtrader.vn/vi/a"')));
  t('metaTags({full}) emits title/canonical/hreflang', () => { const h = seo.metaTags({ full: true, lang: 'en', url: '/en/a', title: 'T', alternates: { vi: '/vi/a', en: '/en/a' } }); ok(h.includes('<title>T</title>') && h.includes('canonical" href="https://backcomtrader.vn/en/a') && h.includes('hreflang="vi"')); });
  t('metaTags() article tags', () => { const h = seo.metaTags({ url: '/vi/p', type: 'article', published: '2026-11-01', modified: '2026-11-20', section: 'Forex', tags: ['a'] }); ok(h.includes('article:published_time" content="2026-11-01T00:00:00+07:00') && h.includes('article:tag')); });
  t('noindex page gets no Markdown twin link', () => ok(!seo.metaTags({ url: '/vi/x', robots: 'noindex,follow' }).includes('text/markdown')));
  t('jsonLdScript() escapes </script>', () => ok(!seo.jsonLdScript({ a: '</script><script>alert(1)</script>' }).slice(35, -9).includes('</script>')));
  t('organization + website + webPage + breadcrumbs lint clean', () => noErrors(seo.graph(seo.organization('vi'), seo.website('vi'), seo.webPage({ url: '/vi/about-us', name: 'Về chúng tôi', type: 'AboutPage' }), seo.breadcrumbs('/vi/about-us', [{ name: 'Về chúng tôi', url: '/vi/about-us' }])), { lang: 'vi', url: 'https://backcomtrader.vn/vi/about-us' }));
  t('breadcrumbs() home = language home, positions 1..n', () => { const b = seo.breadcrumbs('/en/broker/exness', [{ name: 'Brokers', url: '/en/broker' }, { name: 'Exness', url: '/en/broker/exness' }]); eq(b.itemListElement.map((i) => [i.position, i.item]), [[1, 'https://backcomtrader.vn/en'], [2, 'https://backcomtrader.vn/en/broker'], [3, 'https://backcomtrader.vn/en/broker/exness']]); });
  t('website() SearchAction only with searchUrl', () => { ok(!seo.website('vi').potentialAction); ok(seo.website('vi', { searchUrl: '/vi/blog?q={search_term_string}' }).potentialAction.target.urlTemplate.startsWith('https://')); });
  t('financialService() lint clean', () => noErrors(seo.graph(seo.organization(), seo.financialService({ lang: 'vi', url: '/vi', feesUrl: '/vi/broker', brokers: [{ name: 'Exness', url: '/vi/broker/exness' }] }))));
  t('rebateOffer() has no rating and lints clean', () => { const g = seo.graph(seo.organization(), seo.rebateOffer({ url: '/vi/broker/exness', broker: { name: 'Exness', website: 'https://www.exness.com' }, code: 'backcomio', payout: 'daily', rates: [{ name: 'XAUUSD Standard', value: 7.96, unit: 'USD/lot' }], checked: '2026-12-01' })); noErrors(g); ok(seo.assertNoRatings(g)); });
  t('article() lint clean, author = editorial team for "backcom"', () => { const a = seo.article({ url: '/vi/p', headline: 'H', description: 'D', image: { src: '/assets/img/posts/p.webp', w: 1200, h: 675 }, datePublished: '2026-11-01', dateModified: '2026-11-20', author: 'backcom', section: 'Forex', keywords: ['a', 'b'] }); eq(a.author[0].name, 'Ban Biên Tập BackComTrader'); noErrors(seo.graph(seo.organization(), seo.website(), seo.webPage({ url: '/vi/p', name: 'H' }), a)); });
  t('person() for a named author', () => { const p = seo.person({ slug: 'jack', name: 'Jack Lambo', jobTitle: 'Founder' }, 'vi'); eq(p.url, 'https://backcomtrader.vn/vi/author/jack'); });
  t('profilePage() lint clean', () => noErrors(seo.graph(seo.organization(), seo.website(), seo.profilePage({ url: '/vi/author/jack', name: 'Jack', author: { slug: 'jack', name: 'Jack Lambo' }, breadcrumb: false }))));
  t('faqPage() strips unsafe tags, keeps links', () => { const f = seo.faqPage([{ q: '<b>Q?</b>', a: '<div class="x">A <a href="/vi">link</a><script>x</script></div>' }]); eq(f.mainEntity[0].name, 'Q?'); ok(!/div|script/.test(f.mainEntity[0].acceptedAnswer.text) && /<a /.test(f.mainEntity[0].acceptedAnswer.text)); noErrors(seo.graph(f)); });
  t('howTo() lint clean', () => noErrors(seo.graph(seo.howTo({ url: '/vi/broker/exness', name: 'Mở tài khoản', steps: [{ name: 'Đăng ký', text: 'Đăng ký qua link' }, { text: 'KYC' }] }))));
  t('itemList() lint clean', () => noErrors(seo.graph(seo.itemList([{ name: 'Exness', url: '/vi/broker/exness' }], { url: '/vi/broker', name: 'Sàn' }))));
  t('comparisonTable() = ItemList + Dataset, unknown cells omitted', () => { const [l, d] = seo.comparisonTable({ url: '/vi/so-sanh-hoan-phi-cac-san', name: 'So sánh', columns: [{ key: 'gold', label: 'Vàng', unit: 'USD/lot' }, { key: 'pay', label: 'Trả' }], rows: [{ name: 'XM', url: '/vi/broker/xm', values: { gold: 18 } }], sources: ['/vi/broker/xm'], dateModified: '2026-12-01' }); eq(l.itemListElement[0].item.additionalProperty.length, 1); eq(d['@type'], 'Dataset'); noErrors(seo.graph(seo.organization(), l, d)); });
  t('softwareApplication() lint clean', () => noErrors(seo.graph(seo.organization(), seo.softwareApplication({ url: '/vi/tools/chart', name: 'Biểu đồ', description: 'x', features: ['a'] }))));
  t('book() + chapter() lint clean', () => { const b = { title: 'Reminiscences of a Stock Operator', author: 'Edwin Lefèvre', year: 1923, language: 'en', description: { vi: 'v', en: 'e' }, chapters: [{ n: 1, title: 'Chapter I' }], source: { url: 'https://www.gutenberg.org/ebooks/60979' } }; noErrors(seo.graph(seo.organization(), seo.book({ url: '/vi/library/x', book: b, chapterUrl: (n) => `/vi/library/x/${n}` }), seo.chapter({ url: '/vi/library/x/1', bookUrl: '/vi/library/x', book: b, chapter: b.chapters[0] }))); });
  t('promotion() marks ended offers Discontinued', () => eq(seo.promotion({ url: '/vi/bonus/a', name: 'A', validFrom: '2026-10-01', validThrough: '2026-10-31', now: '2026-12-01' }).availability, 'https://schema.org/Discontinued'));
  t('graph() merges duplicate @id', () => eq(seo.graph(seo.organization(), seo.organization())['@graph'].length, 1));
  t('graph() refuses ratings', () => { let threw = false; try { seo.graph({ '@type': 'Review', reviewRating: { '@type': 'Rating', ratingValue: 4.8 } }); } catch { threw = true; } ok(threw); });
  t('lint catches relative URL, bad date, bad positions, rating, missing @context', () => {
    const iss = seo.lintJsonLd([{ '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 2, name: 'x', item: '/vi' }] }, { '@context': 'https://schema.org', '@type': 'Article', headline: 'h', author: { '@type': 'Person', name: 'a' }, publisher: { '@type': 'Organization', name: 'B', url: 'https://backcomtrader.vn' }, datePublished: '01/11/2026', aggregateRating: {} }]);
    const msgs = iss.filter((i) => i.level === 'error').map((i) => i.msg).join(' | ');
    for (const k of ['@context', 'position should be 1', 'absolute', 'ISO 8601', 'aggregateRating']) ok(msgs.includes(k), `missing "${k}" in ${msgs}`);
  });
  t('lint flags @id reused with another @type', () => ok(seo.lintJsonLd({ '@context': 'https://schema.org', '@graph': [{ '@type': 'Organization', '@id': 'https://backcomtrader.vn/#x', name: 'a', url: 'https://backcomtrader.vn' }, { '@type': 'WebSite', '@id': 'https://backcomtrader.vn/#x', name: 'a', url: 'https://backcomtrader.vn' }] }).some((i) => /reused/.test(i.msg))));
  t('sitemapXml() lists every alternate + x-default', () => { const x = seo.sitemapXml([{ loc: '/vi/a', lastmod: '2026-11-20T10:00:00Z', alternates: { vi: '/vi/a', en: '/en/a' } }]); ok(x.includes('hreflang="x-default" href="https://backcomtrader.vn/en/a"') && x.includes('<lastmod>2026-11-20</lastmod>')); });
  t('robotsTxt() allows answer + training bots by default, closes /api/', () => { const r = seo.robotsTxt(); ok(r.includes('User-agent: OAI-SearchBot') && r.includes('User-agent: GPTBot') && r.includes('Disallow: /api/') && !/GPTBot[\s\S]*?Disallow: \/\n/.test(r)); ok(seo.robotsTxt({ training: 'disallow' }).match(/cohere-ai\nDisallow: \/\n/)); });

  console.log('geo.mjs');
  const sample = `<!doctype html><html lang="vi-VN"><head><title>Hoàn phí Exness | Backcom.io</title><meta name="description" content="Mô tả">
<link rel="canonical" href="https://backcomtrader.vn/vi/broker/exness"><link rel="alternate" hreflang="en" href="https://backcomtrader.vn/en/broker/exness">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Trang chủ","item":"https://backcomtrader.vn/vi"},{"@type":"ListItem","position":2,"name":"Exness","item":"https://backcomtrader.vn/vi/broker/exness"}]},{"@type":"FAQPage","mainEntity":[{"@type":"Question","name":"Hỏi ẩn?","acceptedAnswer":{"@type":"Answer","text":"Đáp"}}]}]}</script></head>
<body><header><nav><a href="/vi">Menu</a></nav></header><main><h1>Hoàn phí <em>Exness</em></h1><p>Đoạn &amp; <a href="/vi/broker">sàn</a> <strong>đậm</strong><br>dòng 2</p>
<ul><li>Một<ul><li>Một-một</li></ul></li><li>Hai</li></ul><ol start="3"><li>Ba</li></ol>
<table><caption>Bảng hoàn</caption><tr><th>Mã</th><th>Standard</th></tr><tr><td>XAUUSD</td><td>$7.96</td></tr><tr><td>A|B</td><td></td></tr></table>
<img src="/a.webp" alt="Ảnh minh hoạ"><img src="/deco.svg" alt=""><button>Bấm</button><div data-md-skip>widget</div><form><input></form>
<details><summary>Hỏi?</summary><p>Đáp.</p></details><pre><code class="language-js">a < b</code></pre></main><footer>© footer</footer></body></html>`;
  const md = geo.htmlToMarkdown(sample, { base: '/vi/broker/exness' });
  t('htmlToMarkdown(): headings + inline', () => ok(md.includes('# Hoàn phí *Exness*') && md.includes('Đoạn & [sàn](https://backcomtrader.vn/vi/broker) **đậm**  \ndòng 2'), md));
  t('htmlToMarkdown(): nested + ordered lists', () => ok(md.includes('- Một\n  - Một-một\n- Hai') && md.includes('3. Ba'), md));
  t('htmlToMarkdown(): table with caption, escaped pipe, empty cell', () => ok(md.includes('**Bảng hoàn**') && md.includes('| Mã | Standard |\n| --- | --- |\n| XAUUSD | $7.96 |\n| A\\|B |  |'), md));
  t('htmlToMarkdown(): drops nav/footer/button/form/[data-md-skip]/decorative img', () => ok(!/Menu|footer|Bấm|widget/.test(md) && !md.includes('deco.svg') && md.includes('![Ảnh minh hoạ](https://backcomtrader.vn/a.webp)'), md));
  t('htmlToMarkdown(): details + code block', () => ok(md.includes('**Hỏi?**\n\nĐáp.') && md.includes('```js\na < b\n```'), md));
  t('twinUrl()', () => { eq(geo.twinUrl('/vi/broker/exness'), '/vi/broker/exness.md'); eq(geo.twinUrl('/vi/'), '/vi.md'); eq(geo.twinUrl('/vi', 'index'), '/vi/index.md'); eq(geo.twinUrl('/vi/a'), seo.twinPath('/vi/a')); });
  t('pageMeta() reads title/canonical/alternates/breadcrumbs/faq', () => { const m = geo.pageMeta(sample); eq([m.lang, m.url, m.alternates.en, m.breadcrumbs.length, m.faq.length], ['vi', '/vi/broker/exness', '/en/broker/exness', 2, 1]); });
  t('twinFromHtml(): front matter, breadcrumb trail, hidden FAQ appended, canonical footer', () => { const tw = geo.twinFromHtml(sample).md; ok(tw.startsWith('---\ntitle: "Hoàn phí Exness | Backcom.io"') && tw.includes('url: https://backcomtrader.vn/vi/broker/exness') && tw.includes('alternate_en: https://backcomtrader.vn/en/broker/exness') && tw.includes('[Trang chủ](https://backcomtrader.vn/vi) › [Exness]') && tw.includes('### Hỏi ẩn?') && tw.includes('Bản gốc (HTML): https://backcomtrader.vn/vi/broker/exness'), tw); });
  t('twinFromHtml() skips noindex', () => eq(geo.twinFromHtml('<html><head><meta name="robots" content="noindex"></head><body></body></html>'), null));
  t('markdownTwin() with facts + sources', () => { const m = geo.markdownTwin({ url: '/en/broker/xm', title: 'XM rebates', markdown: '# XM rebates\n\nBody', facts: [{ name: 'XM', summary: { en: 'Broker.' }, fields: { founded: { value: 2009, source: 'https://x', checked: '2026-12-01' } }, unknown: ['max_leverage'] }], sources: ['https://x'] }); ok(m.includes('- **founded**: 2009 (source: https://x; checked: 2026-12-01)') && m.includes('**Not verified:** max_leverage') && m.includes('## Sources'), m); });
  t('tableToMarkdown() fills unknown with —', () => ok(geo.tableToMarkdown({ columns: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }], rows: [{ a: 1 }] }).includes('| 1 | — |')));
  const routes = [{ lang: 'vi', path: '/vi' }, { lang: 'vi', path: '/vi/broker/exness' }, { lang: 'vi', path: '/vi/tools/chart' }, { lang: 'vi', path: '/vi/privacy-policy' }, { lang: 'vi', path: '/vi/some-article' }, { lang: 'vi', path: '/vi/hidden' }, { lang: 'en', path: '/en/broker/exness' }];
  const meta = { '/vi': { title: 'Trang chủ', description: 'Mô tả' }, '/vi/broker/exness': { title: 'Hoàn phí Exness' }, '/vi/tools/chart': { title: 'Biểu đồ' }, '/vi/privacy-policy': { title: 'Chính sách' }, '/vi/some-article': { title: 'Bài' }, '/vi/hidden': { title: 'X', robots: 'noindex' }, '/en/broker/exness': { title: 'Exness rebates' } };
  const llms = geo.buildLlmsTxt({ routes, meta, site: { name: 'Backcom.io', summary: { vi: 'Tóm tắt' } } });
  t('buildLlmsTxt(): H1, summary, sections per lang, .md links, Optional last, noindex skipped', () => ok(llms.startsWith('# Backcom.io\n\n> Tóm tắt') && llms.includes('## Sàn forex (hoàn phí) (VI)') && llms.includes('- [Hoàn phí Exness](https://backcomtrader.vn/vi/broker/exness.md)') && llms.includes('## Forex brokers (rebates) (EN)') && llms.indexOf('## Optional') > llms.indexOf('(EN)') && llms.includes('some-article.md') && !llms.includes('/vi/hidden'), llms));
  t('buildLlmsFullTxt(): concatenates twins under the header, respects maxBytes', () => { const full = geo.buildLlmsFullTxt({ routes, meta, twins: { '/vi': '# Home\n\nA', '/vi/broker/exness': '# Exness\n\n' + 'x'.repeat(5000) }, site: { name: 'Backcom.io' }, maxBytes: 3000 }); ok(full.includes('<!-- /vi -->') && full.includes('omitted for size') && !full.includes('## Sàn'), full.slice(0, 400)); });

  console.log('page checks');
  t('checkPage() passes a page rendered with renderPage + seoHead (head: param)', () => { const r = checkPage(renderSample('head')); const e = r.issues.filter((i) => i.level === 'error'); ok(!e.length, JSON.stringify(e)); });
  t('checkPage() passes a page rendered with applySeo(renderPage(...))', () => { const r = checkPage(renderSample('apply')); const e = r.issues.filter((i) => i.level === 'error'); ok(!e.length, JSON.stringify(e)); });
  t('applySeo() leaves exactly one of each SEO tag', () => {
    const html = renderSample('apply');
    const head = html.slice(0, html.indexOf('</head>'));
    for (const re of [/<title/g, /name="description"/g, /rel="canonical"/g, /hreflang="x-default"/g, /hreflang="vi"/g, /property="og:image"/g, /property="og:title"/g, /name="twitter:card"/g, /application\/ld\+json/g]) eq((head.match(re) || []).length, 1, String(re));
    ok(head.includes('og:image" content="https://backcomtrader.vn/'), 'og:image must be absolute');
  });
  t('applySeo({replaceJsonLd}) drops ad-hoc JSON-LD from the head', () => { const html = seo.applySeo('<html><head><title>a</title><script type="application/ld+json">{"@type":"BreadcrumbList"}</script></head><body></body></html>', { url: '/vi/a', title: 'A', replaceJsonLd: true }); eq((html.match(/ld\+json/g) || []).length, 1); });
  t('checkPage() flags rating, foreign hreflang, missing alt, 2 canonicals', () => {
    const bad = `<html lang="vi-VN"><head><title>t</title><meta name="description" content="d"><link rel="canonical" href="https://backcomtrader.vn/vi/a"><link rel="canonical" href="https://backcomtrader.vn/vi/b"><link rel="alternate" hreflang="xx" href="https://backcomtrader.vn/xx/a"><script type="application/ld+json">{"@context":"https://schema.org","@type":"Review","reviewRating":{"@type":"Rating","ratingValue":"4.8"}}</script></head><body><h1>x</h1><img src="/a.png"></body></html>`;
    const rules = checkPage(bad).issues.filter((i) => i.level === 'error').map((i) => i.rule + ':' + i.msg).join(' | ');
    for (const k of ['canonical:2', 'hreflang xx', 'not allowed', 'without alt']) ok(rules.includes(k), `missing ${k} in ${rules}`);
  });
  t('noindex may omit marketing metadata, and indexable pages require it', () => {
    const shell = '<html lang="vi"><head><title>Vietnamese app shell</title><meta name="robots" content="noindex"></head><body><h1>App</h1></body></html>';
    const missing = (html) => checkPage(html).issues.filter((i) => i.level === 'error' && ['description', 'canonical'].includes(i.rule));
    eq(missing(shell).length, 0);
    ok(missing(shell.replace('noindex', 'index')).length > 0);
  });
  t('empty FAQ answers and paginated Markdown links are omitted', () => {
    eq(seo.faqPage([{ q: 'Visible question?', a: '<p>&nbsp;</p>' }]), undefined);
    const meta = seo.metaTags({ lang: 'vi', url: '/vi/blog/forex/page/2' }, { full: true });
    ok(!meta.includes('text/markdown'));
  });
  t('library readers must canonicalize to an existing, indexable article', () => {
    const dist = resolve(ROOT, 'dist');
    const file = join(dist, 'vi', 'library', 'articles', 'guide', 'index.html');
    const page = '<html lang="vi"><head><title>Vietnamese guide</title><link rel="canonical" href="https://backcomtrader.vn/vi/guide"></head><body><h1>Guide</h1></body></html>';
    const pages = new Map([['/vi/guide', { url: '/vi/guide', noindex: false, hreflang: {} }]]);
    const issues = (pages) => checkPage(page, { file, dist, pages }).issues.filter((i) => ['canonical', 'twin'].includes(i.rule));
    eq(issues(pages), []);
    ok(issues(new Map()).some((i) => i.rule === 'canonical' && i.level === 'error'));
  });
  console.log(`\n${pass} passed, ${fail} failed`);
  return fail;
}

let layout = null;
function renderSample(mode = 'head') {
  const lang = 'vi', url = '/vi/broker/exness', title = 'Hoàn Phí Exness: 100% Hoa Hồng IB | Backcom.io';
  const description = 'Hoàn phí Exness qua Backcom.io: bảng mức hoàn theo loại tài khoản và sản phẩm, lịch trả hằng ngày, mã đối tác backcomio.';
  const alternates = { vi: url, en: '/en/broker/exness' };
  const faq = [{ q: 'Hoàn phí Exness trả khi nào?', a: 'Hằng ngày, vào tài khoản giao dịch.' }];
  const page = {
    lang, url, title, description, alternates, image: '/assets/img/brand/og-home-vi.jpg', imageWidth: 1200, imageHeight: 630, type: 'article', modified: '2026-11-16',
    breadcrumbs: [{ name: 'Sàn forex', url: '/vi/broker' }, { name: 'Exness', url }],
    schema: [seo.rebateOffer({ lang, url, broker: { name: 'Exness', website: 'https://www.exness.com' }, code: 'backcomio', payout: 'daily', rates: [{ name: 'XAUUSD Standard', value: 7.96, unit: 'USD/lot' }], checked: '2026-12-01' }), seo.faqPage(faq, { url })],
  };
  const body = `<main id="main"><h1>Hoàn Phí Exness</h1><p>${description}</p><img src="/assets/img/brokers/exness.webp" alt="Logo Exness" width="64" height="64" loading="lazy"><h2>Câu hỏi thường gặp</h2><h3>${faq[0].q}</h3><p>${faq[0].a}</p></main>`;
  // chrome:'none' keeps the sample independent of the header/footer markup T0 is still building
  if (mode === 'apply') return seo.applySeo(layout.renderPage({ lang, url, title, description, body, alternates, chrome: 'none' }), page);
  return layout.renderPage({ lang, url, title, description, body, alternates, chrome: 'none', head: seo.seoHead(page) });
}

// ------------------------------------------------------------------ main
function walk(d) { return readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? (n === 'assets' ? [] : walk(p)) : n.endsWith('.html') ? [p] : []; }); }

async function main() {
  layout = await import(pathToFileURL(join(ROOT, 'src/layout/layout.mjs')).href);
  const files = args.filter((a) => !a.startsWith('--'));
  const distMode = flag('dist');
  if (!files.length && !distMode) { process.exitCode = selfTest() ? 1 : 0; return; }
  const dist = distMode ? resolve(files[0] || join(ROOT, 'dist')) : null;
  // dist/ai/ is the AI comparison hub mounted by scripts/geo/mount.mjs: its own origin (compare.*), checked by
  // scripts/geo/validate.mjs, so it is not part of the main-site check. dist/styleguide/ is the internal design
  // reference (noindex, Disallow in robots.txt, no language prefix by design), not a site page.
  const list = distMode ? walk(dist).filter((f) => !/^(ai|styleguide)[\\/]/.test(relative(dist, f))) : files.flatMap((f) => (statSync(f).isDirectory() ? walk(f) : [f]));
  const only = opt('only');
  const results = [];
  const pages = new Map();
  const parsed = list.map((f) => ({ f, html: readFileSync(f, 'utf8') }));
  if (distMode) for (const { f, html } of parsed) {
    const path = '/' + relative(dist, dirname(f)).replace(/\\/g, '/');
    pages.set(path, checkPage(html, { file: f, dist }));
  }
  for (const { f, html } of parsed) {
    if (isStub(html)) continue; // language redirect stubs (src/lib/lang-pages.mjs): only known to `pages`, verified by scripts/check-links.mjs
    const r = checkPage(html, { file: f, dist, pages: distMode ? pages : null });
    if (only && !r.url.includes(only)) continue;
    results.push({ file: relative(process.cwd(), f).replace(/\\/g, '/'), ...r });
  }
  // cross-page entity checks: duplicate titles / descriptions
  const titles = new Map();
  for (const r of results) {
    if (r.noindex || !r.title || !r.url) continue;
    const urls = titles.get(r.title) || new Set();
    urls.add(r.url);
    titles.set(r.title, urls);
  }
  const dupes = [...titles].filter(([, urls]) => urls.size > 1).map(([title, urls]) => [title, [...urls]]);
  if (flag('json')) { console.log(JSON.stringify({ results, duplicateTitles: dupes }, null, 1)); }
  else {
    for (const r of results) {
      const e = r.issues.filter((i) => i.level === 'error'), w = r.issues.filter((i) => i.level === 'warn');
      console.log(`${e.length ? 'FAIL' : 'ok  '} ${r.url || r.file}  (${e.length} errors, ${w.length} warnings)`);
      for (const i of [...e, ...(flag('quiet') ? [] : w)]) console.log(`     ${i.level === 'error' ? 'E' : 'w'} [${i.rule}] ${i.msg}`);
    }
    for (const [t, u] of dupes) console.log(`w duplicate title "${t}": ${u.join(', ')}`);
    const E = results.reduce((a, r) => a + r.issues.filter((i) => i.level === 'error').length, 0);
    const W = results.reduce((a, r) => a + r.issues.filter((i) => i.level === 'warn').length, 0);
    console.log(`\n${results.length} page(s): ${E} errors, ${W} warnings`);
  }
  const errs = results.some((r) => r.issues.some((i) => i.level === 'error' || (flag('strict') && i.level === 'warn')));
  process.exitCode = errs ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
