// T5a content scraper. Zero-dependency Node (>=18, global fetch).
// Downloads every T5-blog article route listed in docs/routes.json from backcom.io and writes
//   src/data/{lang}/posts/<slug>.json   (Post JSON contract, ARCHITECTURE.md)
//   src/data/{lang}/authors.json        (from /{lang}/author/* pages)
//   src/data/{lang}/blog-index.json     (blog listing structure: categories, featured, pagination)
//   assets/img/posts/*                  (every image used by the posts, src rewritten to local paths)
//
// Usage:
//   node scripts/scrape-posts.mjs                 # fetch (cached) + parse + images, resumable
//   node scripts/scrape-posts.mjs --force         # re-write post JSON even if it already exists
//   node scripts/scrape-posts.mjs --refetch       # ignore the raw-HTML cache
//   node scripts/scrape-posts.mjs --only=<slug>   # one slug (substring match), handy for debugging
//   node scripts/scrape-posts.mjs --no-images     # skip image downloads
//   node scripts/scrape-posts.mjs --repair        # OFFLINE: re-clean existing post bodies from the cache (+ rating records)
//
// Politeness: concurrency <= 4, retries with backoff. Raw HTML is cached gzipped in
// docs/research/T5a-content-scraper/cache/ so re-runs never re-hit the origin.
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync, readdirSync, renameSync, unlinkSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ORIGIN = 'https://backcom.io';
const CACHE = join(ROOT, 'docs/research/T5a-content-scraper/cache');
const IMG_DIR = join(ROOT, 'assets/img/posts');
const IMG_URL = '/assets/img/posts';
const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const opt = (n) => (args.find((a) => a.startsWith(`--${n}=`)) || '').split('=').slice(1).join('=');
const FORCE = flag('force');
const REFETCH = flag('refetch');
const ONLY = opt('only');
const NO_IMAGES = flag('no-images');
const CONCURRENCY = Math.min(4, Number(opt('concurrency')) || 4);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

mkdirSync(CACHE, { recursive: true });
mkdirSync(IMG_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- polite fetch with retry + gz cache ----------
// global limiter: never more than CONCURRENCY requests in flight, whatever the call nesting
let inFlight = 0;
const waiters = [];
async function acquire() { if (inFlight < CONCURRENCY) { inFlight++; return; } await new Promise((r) => waiters.push(r)); }
function release() { const w = waiters.shift(); if (w) w(); else inFlight--; }
async function fetchRetry(url, o = {}) {
  await acquire();
  try { return await fetchRetryInner(url, o); } finally { release(); }
}
async function fetchRetryInner(url, { binary = false, tries = 4 } = {}) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': UA, accept: binary ? '*/*' : 'text/html,application/xhtml+xml' }, redirect: 'follow' });
      if (res.status === 404 || res.status === 410) return { status: res.status, url: res.url, body: null, type: res.headers.get('content-type') || '' };
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = binary ? Buffer.from(await res.arrayBuffer()) : await res.text();
      return { status: res.status, url: res.url, body, type: res.headers.get('content-type') || '' };
    } catch (e) {
      lastErr = e;
      await sleep(800 * 2 ** i);
    }
  }
  throw new Error(`${url}: ${lastErr && lastErr.message}`);
}

const cacheFile = (path) => join(CACHE, path.replace(/^\//, '').replace(/[\/?=&]/g, '__') + '.html.gz');

async function getPage(path) {
  const f = cacheFile(path);
  if (!REFETCH && existsSync(f)) {
    const raw = gunzipSync(readFileSync(f)).toString('utf8');
    const nl = raw.indexOf('\n');
    return { finalUrl: raw.slice(0, nl), html: raw.slice(nl + 1) };
  }
  const r = await fetchRetry(ORIGIN + path);
  if (!r.body) return { finalUrl: r.url, html: null, status: r.status };
  writeFileSync(f, gzipSync(r.url + '\n' + r.body));
  return { finalUrl: r.url, html: r.body };
}

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) {
      const k = i++;
      out[k] = await fn(items[k], k);
    }
  }));
  return out;
}


// ---------- DOM-light HTML parser ----------
const VOID = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
const RAWTEXT = new Set(['script', 'style', 'textarea', 'noscript']);
const CLOSES_P = new Set('address article aside blockquote details dialog div dl fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr main nav ol p pre section table ul'.split(' '));
const ATTR_RE = /([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
const TOKEN_RE = /<!--[\s\S]*?-->|<![^>]*>|<\/([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>/g;

function parseAttrs(s) {
  const a = {};
  for (const m of s.matchAll(ATTR_RE)) {
    const k = m[1].toLowerCase();
    if (!(k in a)) a[k] = m[2] ?? m[3]?.replace(/"/g, '&quot;') ?? m[4] ?? '';
  }
  return a;
}

function parseHTML(html) {
  const root = { type: 'el', tag: '#root', attrs: {}, children: [], parent: null };
  let cur = root;
  let last = 0;
  const add = (node) => { node.parent = cur; cur.children.push(node); };
  const closeTo = (pred) => { for (let p = cur; p && p !== root; p = p.parent) if (pred(p)) { cur = p.parent; return true; } return false; };
  TOKEN_RE.lastIndex = 0;
  let m;
  while ((m = TOKEN_RE.exec(html))) {
    if (m.index > last) add({ type: 'text', text: html.slice(last, m.index) });
    last = TOKEN_RE.lastIndex;
    if (m[1]) { // close tag
      const t = m[1].toLowerCase();
      closeTo((p) => p.tag === t);
      continue;
    }
    if (!m[2]) continue; // comment / doctype
    const tag = m[2].toLowerCase();
    // implicit closes
    if (cur.tag === 'p' && CLOSES_P.has(tag)) cur = cur.parent;
    if (tag === 'li') closeTo((p) => p.tag === 'li' && !hasAncestorBetween(p, cur, ['ul', 'ol']));
    if (tag === 'tr') closeTo((p) => p.tag === 'tr' && !hasAncestorBetween(p, cur, ['table']));
    if (tag === 'td' || tag === 'th') closeTo((p) => (p.tag === 'td' || p.tag === 'th') && !hasAncestorBetween(p, cur, ['tr', 'table']));
    if (tag === 'option') closeTo((p) => p.tag === 'option' && p === cur);
    const node = { type: 'el', tag, attrs: parseAttrs(m[3] || ''), children: [], parent: null };
    add(node);
    if (VOID.has(tag) || m[4]) continue;
    if (RAWTEXT.has(tag)) {
      const end = html.toLowerCase().indexOf(`</${tag}`, last);
      const stop = end < 0 ? html.length : end;
      if (stop > last) node.children.push({ type: 'text', text: html.slice(last, stop), parent: node });
      const gt = html.indexOf('>', stop);
      last = TOKEN_RE.lastIndex = gt < 0 ? html.length : gt + 1;
      continue;
    }
    cur = node;
  }
  if (last < html.length) add({ type: 'text', text: html.slice(last) });
  return root;
}
function hasAncestorBetween(anc, node, tags) {
  for (let p = node; p && p !== anc; p = p.parent) if (tags.includes(p.tag)) return true;
  return false;
}

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…', times: '×', rarr: '→', larr: '←', copy: '©', reg: '®', trade: '™', middot: '·', bull: '•', deg: '°', euro: '€', laquo: '«', raquo: '»' };
const decode = (s = '') => String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (all, e) => {
  if (e[0] === '#') { const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(cp) ? String.fromCodePoint(cp) : all; }
  return NAMED[e.toLowerCase()] ?? all;
});
const escText = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s = '') => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

const attr = (n, k) => (n && n.attrs && k in n.attrs ? decode(n.attrs[k]) : undefined);
const classes = (n) => (n && n.attrs && n.attrs.class ? n.attrs.class.split(/\s+/).filter(Boolean) : []);
const hasClass = (n, c) => classes(n).includes(c);
function* walkEls(n) { for (const c of n.children || []) if (c.type === 'el') { yield c; yield* walkEls(c); } }
const find = (n, pred) => { for (const e of walkEls(n)) if (pred(e)) return e; return null; };
const findAll = (n, pred) => [...walkEls(n)].filter(pred);
const textOf = (n) => (n.type === 'text' ? decode(n.text) : n.tag === 'script' || n.tag === 'style' || n.tag === 'svg' ? '' : (n.children || []).map(textOf).join(''));
const text = (n) => (n ? textOf(n).replace(/\s+/g, ' ').trim() : '');
function serialize(n) {
  if (n.type === 'text') return n.text;
  if (n.tag === '#root') return n.children.map(serialize).join('');
  const a = Object.entries(n.attrs).map(([k, v]) => (v === '' && BOOL_ATTRS.has(k) ? ` ${k}` : ` ${k}="${v}"`)).join('');
  if (VOID.has(n.tag)) return `<${n.tag}${a}>`;
  return `<${n.tag}${a}>${n.children.map(serialize).join('')}</${n.tag}>`;
}
const BOOL_ATTRS = new Set(['allowfullscreen', 'open', 'reversed', 'hidden', 'defer', 'async']);
const inner = (n) => n.children.map(serialize).join('');
// element factory: attrs given as plain (unescaped) values
const el = (tag, attrs = {}, children = []) => {
  const a = {};
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null && v !== false) a[k] = v === true ? '' : escAttr(v);
  const node = { type: 'el', tag, attrs: a, children: [], parent: null };
  for (const c of children) if (c) { const cc = typeof c === 'string' ? { type: 'text', text: escText(c) } : c; cc.parent = node; node.children.push(cc); }
  return node;
};

// ---------- URL helpers ----------
const LANG_LINK = /^https?:\/\/(?:www\.)?backcom\.io(\/(?:vi|en)(?:[\/?#]|$)[^\s]*)$/i;
function localHref(href) {
  if (!href) return href;
  const m = href.match(LANG_LINK);
  if (m) {
    const u = new URL(m[1], ORIGIN);
    return u.pathname.replace(/\/+$/, '') + u.search + u.hash;
  }
  if (/^https?:\/\/(?:www\.)?backcom\.io\/?$/i.test(href)) return '/';
  return href;
}
const pathOf = (href) => { try { return new URL(href, ORIGIN).pathname.replace(/\/+$/, ''); } catch { return ''; } };
const slugOfPath = (p) => p.split('/').filter(Boolean).pop() || '';

// image registry: absolute source URL -> local path (under /assets/img/posts)
const images = new Map(); // abs -> { local, file, status }
function imgAbs(src) {
  if (!src) return '';
  src = src.trim();
  if (src.startsWith('data:')) return '';
  try {
    const u = new URL(src, ORIGIN);
    if (u.pathname.startsWith('/_next/image') && u.searchParams.get('url')) return imgAbs(u.searchParams.get('url'));
    u.hash = '';
    return u.href;
  } catch { return ''; }
}
function imgLocal(abs) {
  if (!abs) return abs;
  if (images.has(abs)) return images.get(abs).local;
  const u = new URL(abs);
  let p = decodeURIComponent(u.pathname);
  if (u.host.replace(/^www\./, '') === 'backcom.io') p = p.replace(/^\/wp-content\/uploads\//, '/uploads/');
  else p = `/ext/${u.host}${p}`;
  p = p.replace(/[^\w.\/-]+/g, '-').replace(/\/+/g, '/');
  if (!extname(p)) p += '.img';
  const local = IMG_URL + p;
  images.set(abs, { local, file: join(IMG_DIR, p) });
  return local;
}

// ---------- article body cleaning ----------
const KEEP_TAGS = new Set('p h1 h2 h3 h4 h5 h6 ul ol li table thead tbody tfoot tr th td caption colgroup col figure figcaption img a strong b em i u s sub sup br hr blockquote cite code pre kbd mark small details summary iframe video source dl dt dd abbr q del ins time aside section'.split(' '));
const DROP_TAGS = new Set('script style noscript svg button input select textarea form template link meta dialog nav label option'.split(' '));
const KEEP_ATTRS = {
  '*': ['id'],
  a: ['href', 'target', 'rel', 'title'],
  img: ['src', 'alt', 'width', 'height', 'title'],
  td: ['colspan', 'rowspan', 'data-align'], th: ['colspan', 'rowspan', 'scope', 'data-align'],
  col: ['span'], colgroup: ['span'],
  ol: ['start', 'reversed', 'type'],
  iframe: ['src', 'title', 'width', 'height', 'allow', 'allowfullscreen', 'referrerpolicy'],
  video: ['src', 'controls', 'poster', 'width', 'height'], source: ['src', 'type'],
  time: ['datetime'], details: ['open'], abbr: ['title'], q: ['cite'], blockquote: ['cite'],
};
// inline style properties kept per tag (layout only)
const BOX = /^(line-height|font-size|text-align|padding(-top|-bottom|-left|-right)?|margin(-top|-bottom|-left|-right)?)\s*:/i;
const STYLE_KEEP = {
  p: BOX, h1: BOX, h2: BOX, h3: BOX, h4: BOX, h5: BOX, h6: BOX, li: BOX, ul: BOX, ol: BOX, blockquote: BOX, figure: BOX,
  img: /^(width|height|aspect-ratio)\s*:/i,
  table: /^(border-style|border-width)\s*:/i,
};
const BLOCKLEVEL = new Set('p h1 h2 h3 h4 h5 h6 ul ol li table thead tbody tfoot tr figure figcaption blockquote pre details summary aside section div dl dt dd hr iframe'.split(' '));

const T = {
  vi: { checker: 'Mở công cụ kiểm tra tài khoản', checkerUrl: '/vi/tools/kiem-tra-tai-khoan' },
  en: { checker: 'Open the account checker', checkerUrl: '/en/tools/account-checker' },
};

function isBlank(n) { return n.type === 'text' && !decode(n.text).replace(/[\s ]/g, ''); }
function txt(s) { return { type: 'text', text: escText(s) }; }
function els(n) { return n.children.filter((c) => c.type === 'el'); }

function cleanChildren(n, ctx) { return n.children.flatMap((c) => cleanNode(c, ctx)); }

function brokerCta(n, ctx) {
  const broker = attr(n, 'data-broker') || '';
  const img = find(n, (e) => e.tag === 'img');
  const msg = find(n, (e) => e.tag === 'p' && !find(e, (x) => x.tag === 'button'));
  const codeEl = find(n, (e) => e.tag === 'button' && find(e, (x) => x.tag === 'b'));
  const code = codeEl ? text(find(codeEl, (x) => x.tag === 'b')) : '';
  const codeP = codeEl && codeEl.parent && codeEl.parent.tag === 'p' ? codeEl.parent : null;
  const codeLabel = codeP ? text({ type: 'el', children: codeP.children.filter((c) => c.type === 'text') }) : '';
  const link = find(n, (e) => e.tag === 'a' && attr(e, 'href'));
  const timer = find(n, (e) => attr(e, 'role') === 'timer');
  const kids = [];
  if (img) kids.push(...cleanNode(img, ctx));
  if (msg) kids.push(el('p', {}, cleanChildren(msg, ctx)));
  if (code) kids.push(el('p', { 'data-role': 'code' }, [codeLabel ? `${codeLabel} ` : '', el('code', {}, [code])]));
  if (timer) kids.push(el('div', { 'data-role': 'timer', 'aria-label': attr(timer, 'aria-label') || '' }, []));
  if (link) kids.push(el('a', { href: localHref(attr(link, 'href')), target: '_blank', rel: attr(link, 'rel') || 'nofollow noopener sponsored', 'data-role': 'button' }, [text({ type: 'el', children: link.children.filter((c) => !(c.type === 'el' && (c.tag === 'span' || c.tag === 'svg'))) })]));
  ctx.blocks.add('broker-cta');
  return el('aside', { 'data-block': 'broker-cta', 'data-broker': broker, 'data-code': code || undefined, 'data-copy-url': link ? localHref(attr(link, 'href')) : undefined }, kids);
}

function checkerBlock(n, ctx) {
  const broker = attr(n, 'data-broker') || '';
  const anchors = n.children.filter((c) => c.type === 'el' && c.tag === 'span' && attr(c, 'id')).map((s) => el('span', { id: attr(s, 'id') }));
  const tabs = findAll(n, (e) => attr(e, 'role') === 'tab').map((b) => el('li', {}, [text(b)]));
  const t = T[ctx.lang];
  ctx.blocks.add('checker');
  return el('div', { 'data-block': 'checker', 'data-broker': broker, 'data-locked': find(n, (e) => 'data-checker-locked' in e.attrs) ? 'true' : undefined }, [
    ...anchors,
    tabs.length ? el('ul', { 'data-role': 'tabs' }, tabs) : null,
    el('p', {}, [el('a', { href: `${t.checkerUrl}?broker=${encodeURIComponent(broker)}`, 'data-role': 'button' }, [t.checker])]),
  ]);
}

function topBrokers(n, ctx) {
  const badge = find(n, (e) => e.tag === 'span' && /★/.test(text(e)) && !find(e, (x) => x.tag === 'span'));
  const title = find(n, (e) => e.tag === 'strong');
  const cards = findAll(n, (e) => e.tag === 'a' && 'data-tcx-card' in e.attrs).map((a) => {
    const spans = els(a).filter((e) => e.tag === 'span');
    const img = find(a, (e) => e.tag === 'img');
    const [, nameS, rateS, labelS, ctaS] = spans;
    const rating = rateS ? text({ type: 'el', children: rateS.children.filter((c) => c.type === 'text') }) : '';
    const cta = ctaS ? text({ type: 'el', children: ctaS.children.filter((c) => c.type === 'text') }) : '';
    return el('li', {}, [el('a', { href: attr(a, 'href'), target: '_blank', rel: attr(a, 'rel') || 'sponsored nofollow noopener' }, [
      img ? cleanNode(img, ctx)[0] : null,
      el('strong', {}, [text(nameS)]),
      rating ? el('span', { 'data-role': 'rating' }, [rating]) : null,
      labelS ? el('span', { 'data-role': 'label' }, [text(labelS)]) : null,
      cta ? el('span', { 'data-role': 'cta' }, [cta]) : null,
    ])]);
  });
  ctx.blocks.add('top-brokers');
  return el('aside', { 'data-block': 'top-brokers', 'aria-label': attr(n, 'aria-label') || undefined }, [
    badge ? el('p', { 'data-role': 'badge' }, [text(badge)]) : null,
    title ? el('p', { 'data-role': 'title' }, [text(title)]) : null,
    el('ul', {}, cards),
  ]);
}

// legacy Elementor CTA template (same content as the React broker CTA): image, text, "Mã:" + code, countdown, button
function elementorCta(n, ctx) {
  const widgets = findAll(n, (x) => 'data-widget_type' in x.attrs).map((w) => ({ type: attr(w, 'data-widget_type').split('.')[0], node: w }));
  if (!widgets.some((w) => w.type !== 'shortcode')) return [];
  const img = widgets.find((w) => w.type === 'image');
  const txtW = widgets.filter((w) => w.type === 'text-editor');
  const heads = widgets.filter((w) => w.type === 'heading');
  const btn = widgets.find((w) => w.type === 'button');
  const link = btn && find(btn.node, (e) => e.tag === 'a');
  const labelI = heads.findIndex((h) => /^(mã|code)\s*:?$/i.test(text(h.node)));
  const code = labelI >= 0 && heads[labelI + 1] ? text(heads[labelI + 1].node) : '';
  const imgEl = img && find(img.node, (e) => e.tag === 'img');
  const href = link ? attr(link, 'href') : '';
  const broker = (imgEl && (attr(imgEl, 'alt') || '').replace(/^logo\s+(sàn\s+giao\s+dịch\s+)?/i, '')) || slugOfPath(pathOf(href));
  const kids = [];
  if (imgEl) kids.push(...cleanNode(imgEl, ctx));
  for (const w of txtW) kids.push(...cleanChildren(w.node, ctx).filter((c) => !isBlank(c)));
  heads.forEach((h, i) => { if (i !== labelI && i !== labelI + 1) kids.push(el('p', {}, [text(h.node)])); });
  if (code) kids.push(el('p', { 'data-role': 'code' }, [`${text(heads[labelI].node)} `, el('code', {}, [code])]));
  const cd = widgets.find((w) => w.type === 'countdown');
  if (cd) {
    // Elementor evergreen countdown: keep its widget id + interval so the page can run the source's BlogElementorRuntime
    const wrap = find(cd.node, (e) => hasClass(e, 'elementor-countdown-wrapper'));
    kids.push(el('div', {
      'data-role': 'timer',
      'data-elementor-id': attr(cd.node, 'data-id') || undefined,
      'data-evergreen-interval': wrap ? attr(wrap, 'data-evergreen-interval') || undefined : undefined,
      'data-date': wrap ? attr(wrap, 'data-date') || undefined : undefined,
    }, []));
  }
  if (link) kids.push(el('a', { href: localHref(href), target: '_blank', rel: attr(link, 'rel') || 'sponsored nofollow noopener', 'data-role': 'button' }, [text(link)]));
  ctx.blocks.add('broker-cta');
  return [el('aside', { 'data-block': 'broker-cta', 'data-broker': broker, 'data-code': code || undefined, 'data-copy-url': href ? localHref(href) : undefined, 'data-source': 'elementor' }, kids)];
}

function buttonFrom(a, ctx) {
  const label = text(a);
  if (!label) return [];
  const attrs = { href: localHref(attr(a, 'href')), 'data-role': 'button' };
  if (attr(a, 'target')) attrs.target = attr(a, 'target');
  if (attr(a, 'rel')) attrs.rel = attr(a, 'rel');
  ctx.blocks.add('button');
  return [el('p', { 'data-block': 'button' }, [el('a', attrs, [label])])];
}

function cleanNode(n, ctx) {
  if (n.type === 'text') return [n];
  const t = n.tag;
  const cls = classes(n);
  if (DROP_TAGS.has(t)) return [];
  if (cls.includes('kk-star-ratings') || cls.includes('sr-only') || cls.includes('screen-reader-text')) return [];
  // --- source components ---
  const bcb = attr(n, 'data-bc-blog');
  if (bcb === 'cta') return [brokerCta(n, ctx)];
  if (bcb === 'checker') return [checkerBlock(n, ctx)];
  if (bcb) ctx.warn.add(`data-bc-blog=${bcb}`);
  if ('data-bc-tcx' in n.attrs) return [topBrokers(n, ctx)];
  if ('data-elementor-type' in n.attrs) return elementorCta(n, ctx);
  if (cls.some((c) => c === 'elementor-widget-countdown' || c === 'elementor-countdown-wrapper')) return [];
  if (cls.includes('elementor-button')) return buttonFrom(n, ctx);
  if (cls.includes('wp-block-button__link')) return buttonFrom(n, ctx);
  if (cls.includes('wp-block-embed')) {
    const f = find(n, (e) => e.tag === 'iframe');
    if (!f) return cleanChildren(n, ctx);
    ctx.blocks.add('video');
    const cap = find(n, (e) => e.tag === 'figcaption');
    return [el('figure', { 'data-block': 'video' }, [cleanNode(f, ctx)[0], cap ? cleanNode(cap, ctx)[0] : null])];
  }
  if (cls.includes('bct-tw')) { ctx.blocks.add('table'); return [el('div', { 'data-block': 'table' }, cleanChildren(n, ctx))]; }
  if (cls.includes('bcbf')) { ctx.blocks.add('faq'); return [el('div', { 'data-block': 'faq' }, cleanChildren(n, ctx))]; }
  if (cls.includes('bcbf-a')) return [el('div', { 'data-role': 'answer' }, cleanChildren(n, ctx))];
  for (const c of cls) if (/^(bct?|bcbf)-/.test(c) && !['bct-article', 'bct-t2', 'bcbf-i', 'bc-fx-elev', 'bc-cta'].includes(c)) ctx.warn.add(`class ${c}`);
  if (t === 'picture') return cleanChildren(n, ctx).filter((c) => c.type === 'el' && c.tag === 'img');
  if (t === 'div' || t === 'span' || t === 'font' || t === 'center' || t === 'main' || t === 'article' || t === 'header' || t === 'footer') {
    const kids = cleanChildren(n, ctx);
    if (attr(n, 'id') && !/^_R_/.test(attr(n, 'id'))) return [el(t === 'span' ? 'span' : 'div', { id: attr(n, 'id') }, kids)];
    return kids;
  }
  if (!KEEP_TAGS.has(t)) { ctx.warn.add(`tag ${t}`); return cleanChildren(n, ctx); }

  // --- generic element ---
  const allow = new Set([...KEEP_ATTRS['*'], ...(KEEP_ATTRS[t] || [])]);
  const a = {};
  for (const k of Object.keys(n.attrs)) if (allow.has(k)) a[k] = k === 'alt' || k === 'title' ? attr(n, k).replace(/\s+/g, ' ').trim() : attr(n, k);
  if (a.id && /^_R_/.test(a.id)) delete a.id;
  // legacy Gutenberg blocks carry layout in inline style (line-height:2, padding-top, resized images...): keep only the
  // layout properties (no colours, so both themes keep working)
  if (n.attrs.style && STYLE_KEEP[t]) {
    const keep = (attr(n, 'style') || '').split(';').map((s) => s.trim())
      .filter((s) => STYLE_KEEP[t].test(s) && /:\s*[-\w.%# ]+$/i.test(s));
    if (keep.length) a.style = keep.join(';');
  }
  // highlighted legacy note paragraphs (p.backcom-note-block) keep their class
  if (t === 'p' && cls.includes('backcom-note-block')) a.class = 'backcom-note-block';
  const align = cls.find((c) => /^has-text-align-(left|center|right)$/.test(c));
  if (align && t !== 'p' && t !== 'li' && !/^h\d$/.test(t)) a['data-align'] = align.slice(15);
  else if (align && align !== 'has-text-align-left') a['data-align'] = align.slice(15);
  if (t === 'a') {
    a.href = localHref(a.href);
    if (!a.href) delete a.href;
  }
  if (t === 'img') {
    const abs = imgAbs(attr(n, 'src') || attr(n, 'data-src'));
    if (!abs) return [];
    a.src = abs; // rewritten to the local path at write time
    ctx.imgs.add(abs);
    a.loading = 'lazy';
    a.decoding = 'async';
  }
  if (t === 'iframe') { a.loading = 'lazy'; if ('allowfullscreen' in n.attrs) a.allowfullscreen = true; }
  if (t === 'table') { const kids = cleanChildren(n, ctx); return [el('table', a, kids)]; }
  let kids = cleanChildren(n, ctx);
  // heading: <h2><span id=x>Text</span></h2> -> <h2 id=x>Text</h2>
  if (/^h[1-6]$/.test(t)) {
    const real = kids.filter((c) => !isBlank(c));
    if (real.length === 1 && real[0].type === 'el' && real[0].tag === 'span' && real[0].attrs.id) {
      if (!a.id) a.id = decode(real[0].attrs.id);
      kids = real[0].children;
    }
    const r2 = kids.filter((c) => !isBlank(c));
    if (r2.length === 1 && r2[0].type === 'el' && (r2[0].tag === 'strong' || r2[0].tag === 'b')) kids = r2[0].children;
  }
  if ((t === 'p' || t === 'li' || t === 'figcaption' || t === 'strong' || t === 'em' || t === 'b') && !kids.some((c) => c.type === 'el' && (c.tag === 'img' || c.tag === 'iframe' || c.tag === 'br' || c.tag === 'span')) && !kids.map(textOf).join('').replace(/[\s ]/g, '') && !kids.some((c) => c.type === 'el')) return [];
  return [el(t, a, kids.map((c) => (c.type === 'text' ? c : c)))];
}

// collapse whitespace-only text between block elements, re-indent lightly
function tidy(nodes, parentTag = '#root') {
  const out = [];
  for (const c of nodes) {
    if (c.type === 'text') {
      if (isBlank(c)) {
        const prev = out[out.length - 1];
        if (!prev || (prev.type === 'el' && BLOCKLEVEL.has(prev.tag))) continue;
        out.push({ type: 'text', text: ' ' });
        continue;
      }
      out.push({ type: 'text', text: c.text.replace(/[\r\n\t]+/g, ' ') });
      continue;
    }
    if (c.tag !== 'pre') c.children = tidy(c.children, c.tag);
    // drop a trailing blank text before a block sibling
    if (BLOCKLEVEL.has(c.tag) && out.length && out[out.length - 1].type === 'text' && out[out.length - 1].text === ' ') out.pop();
    out.push(c);
  }
  // trim blank at edges of block containers
  while (out.length && out[out.length - 1].type === 'text' && out[out.length - 1].text === ' ' && BLOCKLEVEL.has(parentTag) ) out.pop();
  return out;
}
function serializeBlocks(nodes) {
  return nodes.map((n) => serialize(n)).join('').replace(/(<\/(?:p|h[1-6]|ul|ol|table|figure|blockquote|aside|div|details|pre|section|dl|hr)>)(?=<)/g, '$1\n').replace(/(<hr>)/g, '$1\n').trim();
}

// ---------- page-level helpers ----------
function metaOf(h, key) {
  const re = new RegExp(`<meta\\s+(?:name|property)="${key.replace(/[.:]/g, '\\$&')}"\\s+content="([^"]*)"`, 'i');
  const m = h.match(re);
  return m ? decode(m[1]) : '';
}
function titleOf(h) { const m = h.match(/<title>([^<]*)<\/title>/i); return m ? decode(m[1]).trim() : ''; }
function alternatesOf(h) {
  const out = {};
  for (const m of h.matchAll(/<link\s+rel="alternate"\s+hrefLang="(vi|en)"\s+href="([^"]+)"/gi)) out[m[1].toLowerCase()] = pathOf(decode(m[2]));
  return out;
}
function jsonLdOf(h) {
  const nodes = [];
  for (const m of h.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const j = JSON.parse(m[1]);
      const push = (x) => { if (Array.isArray(x)) x.forEach(push); else if (x && typeof x === 'object') { nodes.push(x); if (x['@graph']) push(x['@graph']); } };
      push(j);
    } catch { /* ignore broken block */ }
  }
  return nodes;
}
const ldType = (nodes, t) => nodes.find((n) => [].concat(n['@type'] || []).includes(t));
const isoDate = (s) => (s ? String(s).slice(0, 10) : '');
const mainOf = (h) => { const i = h.indexOf('<main'); const j = h.lastIndexOf('</main>'); return i >= 0 ? h.slice(i, j > i ? j + 7 : undefined) : h; };
const minutesOf = (s) => { const m = String(s).match(/(\d+)\s*(?:phút đọc|min read|min)/i); return m ? Number(m[1]) : null; };
function srcsetSmallest(img) {
  const ss = attr(img, 'srcset');
  if (!ss) return '';
  const c = ss.split(',').map((x) => x.trim().split(/\s+/)).filter((x) => x[0]).map(([u, w]) => ({ u, w: parseInt(w, 10) || 0 }));
  c.sort((a, b) => a.w - b.w);
  return c.length ? c[0].u : '';
}
// strip classes/framework attrs but keep inline structure (for small rich snippets like the blog H1)
function cleanInline(n) {
  if (n.type === 'text') return [n];
  if (DROP_TAGS.has(n.tag)) return [];
  const kids = n.children.flatMap(cleanInline);
  if (n.tag === 'div') return kids;
  const a = {};
  if (n.tag === 'a' && n.attrs.href) a.href = localHref(attr(n, 'href'));
  return [el(n.tag, a, kids)];
}

// ---------- post extraction ----------
function extractPost(route, h) {
  const lang = route.lang;
  const slug = slugOfPath(route.path);
  const root = parseHTML(mainOf(h));
  const article = find(root, (e) => attr(e, 'id') === 'bc-article');
  if (!article) return { error: 'no #bc-article (not an article page)' };
  const header = find(article, (e) => attr(e, 'id') === 'bc-post-top');
  const ld = jsonLdOf(h);
  const posting = ldType(ld, 'BlogPosting') || ldType(ld, 'Article') || {};
  const webpage = ldType(ld, 'WebPage') || {};
  const faqLd = ldType(ld, 'FAQPage');
  const crumbs = ldType(ld, 'BreadcrumbList');

  const h1 = header && find(header, (e) => e.tag === 'h1');
  const catLink = header && find(header, (e) => e.tag === 'a' && /\/blog\/[^/]+$/.test(pathOf(attr(e, 'href') || '')));
  let category = catLink ? slugOfPath(pathOf(attr(catLink, 'href'))) : '';
  let categoryName = catLink ? text(catLink) : '';
  if (!category && crumbs && crumbs.itemListElement && crumbs.itemListElement[1]) {
    const it = crumbs.itemListElement[1].item || {};
    category = slugOfPath(pathOf(it['@id'] || ''));
    categoryName = it.name || '';
  }
  const sections = String(posting.articleSection || '').split(',').map((s) => s.trim()).filter(Boolean);
  const authorId = (posting.author && (posting.author['@id'] || posting.author.url)) || '';
  const authorLink = header && find(header, (e) => e.tag === 'a' && /\/author\//.test(attr(e, 'href') || ''));
  // the visible byline link wins: JSON-LD sometimes carries a legacy id (bermouth2 -> 301 /author/bermouth)
  const author = (authorLink ? slugOfPath(pathOf(attr(authorLink, 'href'))) : '') || slugOfPath(pathOf(authorId));
  const reviewer = webpage.reviewedBy ? slugOfPath(pathOf(webpage.reviewedBy['@id'] || webpage.reviewedBy.url || '')) : '';
  const headerText = header ? text(header) : '';

  // summary box ("Tóm tắt" / "Summary") sits between the header and the cover
  let summary = '';
  let summaryLabel = '';
  for (const c of els(article)) {
    if (c === header) continue;
    if ('data-bc-blog-body' in c.attrs || c.tag === 'figure') break;
    const ps = findAll(c, (e) => e.tag === 'p');
    if (ps.length >= 2) { summaryLabel = text(ps[0]); summary = text(ps[1]); break; }
  }
  const coverFig = find(article, (e) => e.tag === 'figure' && 'data-bc-zoom' in e.attrs);
  const coverImg = coverFig && find(coverFig, (e) => e.tag === 'img');
  const og = metaOf(h, 'og:image');
  const coverAbs = imgAbs(coverImg ? attr(coverImg, 'src') : og);
  const coverAlt = coverImg ? attr(coverImg, 'alt') || '' : metaOf(h, 'og:image:alt');

  // TOC: the mobile sheet <dialog> holds the full nested list
  const toc = [];
  const dialog = find(root, (e) => e.tag === 'dialog' && find(e, (x) => x.tag === 'a' && (attr(x, 'href') || '').startsWith('#')));
  const tocRoot = dialog ? find(dialog, (e) => e.tag === 'ol') : null;
  const walkToc = (ol, level) => {
    for (const li of els(ol).filter((e) => e.tag === 'li')) {
      const a = els(li).find((e) => e.tag === 'a');
      if (a) {
        const spans = els(a).filter((e) => e.tag === 'span');
        const label = spans.length >= 2 ? text(spans[spans.length - 1]) : text(a);
        toc.push({ id: decodeURIComponent((attr(a, 'href') || '').slice(1)), text: label, level });
      }
      for (const sub of els(li).filter((e) => e.tag === 'ol' || e.tag === 'ul')) walkToc(sub, level + 1);
    }
  };
  if (tocRoot) walkToc(tocRoot, 2);

  // body
  const body = find(article, (e) => 'data-bc-blog-body' in e.attrs);
  const ctx = { lang, warn: new Set(), blocks: new Set(), imgs: new Set() };
  const nodes = tidy(body ? body.children.flatMap((c) => cleanNode(c, ctx)) : []);
  // Some source TOCs reference generated ids that the headings do not carry (the source fixes this client-side).
  // Re-link those entries to the matching heading by text so every TOC anchor resolves.
  {
    const fake = { type: 'el', tag: '#root', attrs: {}, children: nodes };
    const ids = new Set(findAll(fake, (e) => e.attrs.id).map((e) => decode(e.attrs.id)));
    const norm = (s) => s.toLowerCase().normalize('NFC').replace(/^\s*\d+[.)]\s*/, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const heads = findAll(fake, (e) => /^h[2-6]$/.test(e.tag));
    const used = new Set();
    for (const t of toc) {
      if (ids.has(t.id)) continue;
      const h = heads.find((x) => !used.has(x) && norm(text(x)) === norm(t.text));
      if (!h) continue;
      used.add(h);
      if (h.attrs.id) t.id = decode(h.attrs.id);
      else { h.attrs.id = escAttr(t.id); ids.add(t.id); }
    }
  }
  const html = serializeBlocks(nodes);

  // FAQ (JSON-LD first, DOM fallback)
  let faq = [];
  if (faqLd && Array.isArray(faqLd.mainEntity)) {
    faq = faqLd.mainEntity.map((q) => ({ q: decode(q.name || '').trim(), a: decode((q.acceptedAnswer && q.acceptedAnswer.text) || '').replace(/<[^>]+>/g, '').trim() }));
  } else if (body) {
    faq = findAll(body, (e) => e.tag === 'details' && hasClass(e, 'bcbf-i')).map((d) => ({ q: text(find(d, (x) => x.tag === 'summary')), a: text(find(d, (x) => hasClass(x, 'bcbf-a')) || d) }));
  }

  // related posts
  const relTitle = find(root, (e) => attr(e, 'id') === 'bc-related-title');
  let relSection = relTitle; while (relSection && relSection.tag !== 'section') relSection = relSection.parent;
  const related = [];
  if (relSection) for (const a of findAll(relSection, (e) => e.tag === 'a' && attr(e, 'href'))) {
    const p = pathOf(localHref(attr(a, 'href')));
    const s = slugOfPath(p);
    if (p.split('/').filter(Boolean).length === 2 && s !== slug && !related.includes(s)) related.push(s);
  }

  // author box (bio snippet shown under every post)
  const authorBox = {};
  const aboutLabel = find(article, (e) => e.tag === 'p' && /^(Về Tác Giả|About The Author|About the author)$/i.test(text(e)));
  if (aboutLabel && aboutLabel.parent) {
    const box = aboutLabel.parent;
    const ps = findAll(box, (e) => e.tag === 'p');
    const nameP = ps.find((p) => find(p, (x) => x.tag === 'a' && /\/author\//.test(attr(x, 'href') || '')));
    if (nameP) {
      const i = ps.indexOf(nameP);
      authorBox[author] = { role: text(ps[i + 1] || { type: 'text', text: '' }), bio: text(ps[i + 2] || { type: 'text', text: '' }) };
    }
    const revLink = find(box, (e) => e.tag === 'a' && reviewer && pathOf(attr(e, 'href') || '').endsWith(`/author/${reviewer}`) && e.parent && e.parent.tag === 'p' && /Người Duyệt|Reviewed/i.test(text(e.parent)));
    if (revLink) {
      const p = revLink.parent;
      const roleSpan = els(p).find((x) => x.tag === 'span');
      const bioP = p.parent && els(p.parent).filter((x) => x.tag === 'p')[1];
      authorBox[reviewer] = { role: roleSpan ? text(roleSpan).replace(/^·\s*/, '') : '', bio: bioP ? text(bioP) : '' };
    }
  }

  return {
    post: {
      slug, lang, url: route.path,
      title: text(h1) || posting.headline || titleOf(h),
      seoTitle: titleOf(h),
      description: metaOf(h, 'description'),
      excerpt: '',
      category, categoryName,
      categories: [],
      tags: sections.filter((s) => s !== categoryName),
      author, reviewer,
      published: isoDate(metaOf(h, 'article:published_time') || posting.datePublished),
      updated: isoDate(metaOf(h, 'article:modified_time') || posting.dateModified),
      publishedAt: metaOf(h, 'article:published_time') || posting.datePublished || '',
      updatedAt: metaOf(h, 'article:modified_time') || posting.dateModified || '',
      readingMinutes: minutesOf(headerText),
      cover: coverAbs, coverAlt,
      coverCard: '',
      summaryLabel, summary,
      toc, html, faq, related,
      alternates: alternatesOf(h),
      blocks: [...ctx.blocks].sort(),
      source: ORIGIN + route.path,
    },
    imgs: [...ctx.imgs, coverAbs].filter(Boolean),
    warn: [...ctx.warn],
    authorBox,
  };
}

// ---------- listing (blog index / category / author) extraction ----------
function cardsOf(root, lang) {
  const cards = {};
  for (const a of findAll(root, (e) => e.tag === 'a' && (hasClass(e, 'bcb-card') || hasClass(e, 'bcb-row')))) {
    const p = pathOf(attr(a, 'href') || '');
    if (p.split('/').filter(Boolean).length !== 2) continue;
    const slug = slugOfPath(p);
    const img = find(a, (e) => e.tag === 'img');
    const h3 = find(a, (e) => e.tag === 'h3');
    const ex = find(a, (e) => (e.tag === 'p' || e.tag === 'span') && !find(e, (x) => x.tag === 'span' || x.tag === 'h3' || x.tag === 'img') && text(e).length > 40 && text(e) !== text(h3));
    const t = text(a);
    const dm = t.match(/(\d{2})\.(\d{2})\.(\d{4})/);
    const catDot = find(a, (e) => e.tag === 'span' && find(e, (x) => x.tag === 'span' && /--dot|bg-\[var\(--dot\)\]/.test((x.attrs.class || '') + (x.attrs.style || ''))));
    const pill = find(a, (e) => e.tag === 'span' && hasClass(e, 'rounded-full') && hasClass(e, 'bg-accent-soft'));
    cards[slug] = {
      slug, url: p, title: text(h3),
      excerpt: ex ? text(ex) : '',
      date: dm ? `${dm[3]}-${dm[2]}-${dm[1]}` : '',
      readingMinutes: minutesOf(t),
      categoryName: catDot ? text(catDot) : pill ? text(pill) : '',
      cover: img ? imgAbs(attr(img, 'src')) : '',
      coverCard: img ? imgAbs(srcsetSmallest(img)) : '',
      coverAlt: img ? attr(img, 'alt') || '' : '',
    };
  }
  return cards;
}
const slugsOf = (container) => (container ? findAll(container, (e) => e.tag === 'a' && (hasClass(e, 'bcb-card') || hasClass(e, 'bcb-row'))).map((a) => slugOfPath(pathOf(attr(a, 'href')))) : []);
const dotOf = (n) => { const s = find(n, (e) => /--(dot|fc1):/.test(e.attrs.style || '')) || (/--(dot|fc1):/.test(n.attrs.style || '') ? n : null); const m = s && decode(s.attrs.style).match(/--(?:dot|fc1):\s*([^;]+)/); return m ? m[1].trim() : ''; };

function extractListing(h, lang) {
  const root = parseHTML(mainOf(h));
  const head = find(root, (e) => e.tag === 'header' && hasClass(e, 'bcb-head'));
  const h1 = head && find(head, (e) => e.tag === 'h1');
  const sub = head && find(head, (e) => hasClass(e, 'bcb-sub'));
  const crumb = head && find(head, (e) => hasClass(e, 'bcb-crumb') || hasClass(e, 'bcb-hero-crumb'));
  const iconWrap = h1 && h1.parent && els(h1.parent).find((e) => e.tag === 'span' && find(e, (x) => x.tag === 'svg'));
  const stats = head ? findAll(head, (e) => e.tag === 'span' && /(bài viết|posts?|articles?|Cập nhật|Updated)/i.test(text(e)) && !find(e, (x) => x.tag === 'span')).map(text) : [];
  const suggest = head ? findAll(head, (e) => e.tag === 'a' && /[?&]q=/.test(attr(e, 'href') || '')).map((a) => ({ text: text(a), q: new URL(attr(a, 'href'), ORIGIN).searchParams.get('q') })) : [];
  const search = head && find(head, (e) => e.tag === 'input');
  const searchBtn = head && find(head, (e) => e.tag === 'button');
  const chipsNav = find(root, (e) => e.tag === 'nav' && hasClass(e, 'bcb-chips-t'));
  const chipGroups = chipsNav ? els(chipsNav).map((g) => {
    const label = els(g).find((e) => e.tag === 'span');
    return {
      label: text(label),
      items: findAll(g, (e) => e.tag === 'a').map((a) => {
        const cnt = els(a).filter((e) => e.tag === 'span').pop();
        const href = attr(a, 'href');
        return { name: text({ type: 'el', children: a.children.filter((c) => c.type === 'text') }), href, count: cnt ? Number(text(cnt)) || null : null, dot: dotOf(a) || undefined, current: attr(a, 'aria-current') === 'page' || undefined };
      }),
    };
  }) : [];
  const feat = find(root, (e) => e.tag === 'a' && hasClass(e, 'bcb-card--feat'));
  const side = feat && feat.parent ? els(feat.parent).find((e) => e.tag === 'section') : null;
  const sideTitle = side && find(side, (e) => e.tag === 'h2');
  const sideHead = sideTitle && sideTitle.parent;
  const sideDate = sideHead && find(sideHead, (e) => e.tag === 'span' && /^\d{2}\.\d{2}\.\d{4}$/.test(text(e)));
  const mainCol = find(root, (e) => hasClass(e, 'bcb-main'));
  const mainTitle = mainCol && find(mainCol, (e) => e.tag === 'h2');
  const pagerEl = mainCol && find(mainCol, (e) => e.tag === 'span' && /^(?:Trang|Page)\s+\d+\s*(?:\/|of)\s*\d+$/i.test(text(e)));
  const pagerText = (pagerEl && text(pagerEl).match(/(\d+)\s*(?:\/|of)\s*(\d+)/i)) || [];
  const grid = mainCol && find(mainCol, (e) => hasClass(e, 'bcb-grid'));
  // pagination URL pattern: main blog uses ?pg=N, categories/authors use /page/N
  const pager = mainCol && find(mainCol, (e) => e.tag === 'nav' && hasClass(e, 'bcb-pager'));
  const p2 = pager && findAll(pager, (e) => e.tag === 'a' && /(?:[?&]pg=|\/page\/)\d+$/.test(attr(e, 'href') || ''))[0];
  const pagePattern = p2 ? attr(p2, 'href').replace(/(\?pg=|&pg=|\/page\/)\d+$/, '$1{n}') : '';
  const topicsSec = findAll(root, (e) => e.tag === 'section' && find(e, (x) => x.tag === 'a' && hasClass(x, 'bcb-topic'))).pop();
  const topics = topicsSec ? findAll(topicsSec, (e) => e.tag === 'a' && hasClass(e, 'bcb-topic')).map((a) => {
    const spans = els(a).filter((e) => e.tag === 'span');
    const svg = find(a, (e) => e.tag === 'svg');
    const h3 = find(a, (e) => e.tag === 'h3');
    const cnt = h3 && h3.parent ? els(h3.parent).find((e) => e.tag === 'span') : null;
    return { href: attr(a, 'href'), name: text(h3), countLabel: cnt ? text(cnt) : '', description: spans[2] ? text(spans[2]) : '', cta: spans[3] ? text(spans[3]) : '', color: dotOf(a) || undefined, icon: svg ? serialize(svg).replace(/ class="[^"]*"/g, '') : '' };
  }) : [];
  // sidebar: category list + ad slot
  const sideLists = mainCol && mainCol.parent ? els(mainCol.parent).filter((e) => e !== mainCol) : [];
  const sidebar = [];
  for (const blk of sideLists) for (const w of findAll(blk, (e) => hasClass(e, 'bcb-w'))) {
    const title = find(w, (e) => /^(h2|h3|p)$/.test(e.tag));
    const links = findAll(w, (e) => e.tag === 'a' && attr(e, 'href'));
    const adImg = find(w, (e) => e.tag === 'img' && /\/ads\//.test(attr(e, 'src') || ''));
    if (hasClass(w, 'bcb-adslot') || adImg) {
      const a = links.find((x) => /go\.backcom\.io|^https?:/.test(attr(x, 'href')));
      const note = findAll(w, (e) => e.tag === 'p').map(text);
      sidebar.push({ type: 'ad', label: note[0] || '', noteTitle: note[1] || '', note: note[2] || '', href: a ? attr(a, 'href') : '', image: adImg ? imgAbs(attr(adImg, 'src')) : '', logos: findAll(a || w, (e) => e.tag === 'img' && e !== adImg).map((i) => ({ src: imgAbs(attr(i, 'src')), alt: attr(i, 'alt') || '' })) });
    } else {
      sidebar.push({ type: 'links', title: title ? text(title) : '', items: links.map((a) => ({ name: text(find(a, (e) => e.tag === 'span') || a), href: localHref(attr(a, 'href')), count: (() => { const em = find(a, (e) => e.tag === 'em'); return em ? Number(text(em).replace(/\D/g, '')) || null : null; })(), dot: dotOf(a) || undefined })) });
    }
  }
  return {
    root,
    data: {
      crumb: crumb ? text(crumb) : '',
      h1Html: h1 ? h1.children.flatMap(cleanInline).map(serialize).join('').replace(/\s+/g, ' ').trim() : '',
      title: text(h1),
      intro: sub ? text(sub) : '',
      icon: iconWrap ? serialize(find(iconWrap, (x) => x.tag === 'svg')).replace(/ class="[^"]*"/g, '') : undefined,
      color: iconWrap ? dotOf(iconWrap) || undefined : undefined,
      stats,
      search: search ? { placeholder: attr(search, 'placeholder') || '', button: searchBtn ? text(searchBtn) : '', suggestLabel: suggest.length ? text(find(head, (e) => e.tag === 'span' && /Gợi ý|Suggest|Popular|Try/i.test(text(e)) && !find(e, (x) => x.tag === 'span')) || { type: 'text', text: '' }) : '', suggestions: suggest } : undefined,
      chipGroups,
      featured: feat ? slugOfPath(pathOf(attr(feat, 'href'))) : '',
      featuredLabel: feat ? text(find(feat, (e) => e.tag === 'span' && hasClass(e, 'bg-accent-soft')) || { type: 'text', text: '' }) : '',
      side: side ? { title: text(sideTitle), date: sideDate ? text(sideDate) : '', posts: slugsOf(side) } : undefined,
      listTitle: text(mainTitle),
      totalPages: Math.min(Number(pagerText[2]) || 1, 80),
      pagePattern,
      page1: slugsOf(grid),
      topics: topics.length ? { title: text(find(topicsSec, (e) => e.tag === 'h2')), items: topics } : undefined,
      sidebar,
    },
    cards: cardsOf(root, lang),
  };
}

function extractAuthor(route, h) {
  const root = parseHTML(mainOf(h));
  const head = find(root, (e) => e.tag === 'header' && hasClass(e, 'bcb-head'));
  const ld = jsonLdOf(h);
  const profile = ldType(ld, 'ProfilePage');
  const person = (profile && profile.mainEntity) || ldType(ld, 'Person') || {};
  const h1 = head && find(head, (e) => e.tag === 'h1');
  const role = h1 && h1.parent ? els(h1.parent).find((e) => e.tag === 'p') : null;
  const img = head && find(head, (e) => e.tag === 'img');
  const sub = head && find(head, (e) => hasClass(e, 'bcb-sub'));
  const chips = head ? findAll(head, (e) => (e.tag === 'span' || e.tag === 'a') && hasClass(e, 'rounded-full') && !find(e, (x) => x.tag === 'span' && hasClass(x, 'rounded-full'))) : [];
  const topicsBox = head && find(head, (e) => e.tag === 'ul');
  const topics = topicsBox ? els(topicsBox).map((li) => ({ name: text(find(li, (e) => hasClass(e, 'truncate')) || li), count: Number(text(find(li, (e) => e.tag === 'em') || li).replace(/\D/g, '')) || null, dot: dotOf(li) || undefined })) : [];
  const topicsTitle = topicsBox && topicsBox.parent ? text(els(topicsBox.parent).find((e) => e.tag === 'p') || { type: 'text', text: '' }) : '';
  const listing = extractListing(h, route.lang);
  return {
    author: {
      slug: slugOfPath(route.path),
      name: text(h1) || person.name || '',
      role: role ? text(role) : person.jobTitle || '',
      bio: sub ? text(sub) : person.description || '',
      avatar: img ? imgAbs(attr(img, 'src')) : '',
      avatarAlt: img ? attr(img, 'alt') || '' : '',
      url: route.path,
      seoTitle: titleOf(h),
      description: metaOf(h, 'description'),
      jobTitle: person.jobTitle || '',
      sameAs: person.sameAs || [],
      knowsAbout: person.knowsAbout || undefined,
      chips: chips.filter((c) => text(c)).map((c) => (c.tag === 'a' ? { text: text(c), href: localHref(attr(c, 'href')) } : { text: text(c) })),
      postCount: (() => { const c = chips.map(text).find((t) => /(bài viết|posts?|articles?)/i.test(t)); return c ? Number(c.replace(/\D/g, '')) || null : null; })(),
      topicsTitle, topics,
      featured: listing.data.featured,
      side: listing.data.side,
      listTitle: listing.data.listTitle,
      totalPages: listing.data.totalPages,
      pagePattern: listing.data.pagePattern,
      posts: [],
      alternates: alternatesOf(h),
    },
    listing,
  };
}

// ---------- image download ----------
const SNIFF = [
  [[0xff, 0xd8, 0xff], 'image/jpeg'], [[0x89, 0x50, 0x4e, 0x47], 'image/png'], [[0x47, 0x49, 0x46, 0x38], 'image/gif'],
  [[0x52, 0x49, 0x46, 0x46], 'image/webp'], [[0x00, 0x00, 0x00], 'image/avif'],
];
function sniff(buf) {
  for (const [sig, t] of SNIFF) if (sig.every((b, i) => buf[i] === b)) return t;
  const head = buf.slice(0, 256).toString('utf8').trimStart();
  if (/^(<\?xml|<svg)/i.test(head)) return 'image/svg+xml';
  return '';
}
const nonEmpty = (f) => existsSync(f) && statSync(f).size > 0;
function saveImage(file, buf) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file + '.part', buf); // write-then-rename so an interrupted run never leaves a truncated image
  renameSync(file + '.part', file);
}
async function fetchImage(url) {
  const r = await fetchRetry(url, { binary: true, tries: 3 });
  if (!r.body) return { error: `HTTP ${r.status}` };
  const kind = sniff(r.body);
  const ct = r.type.split(';')[0].trim();
  if (!kind || !/^image\//.test(ct || kind)) return { error: `not an image (${r.type || 'no content-type'})` };
  return { body: r.body, kind };
}
// The origin keeps a .webp sibling for most PNG/JPEG uploads (same image, 5-10x smaller). The source page itself serves
// the PNG/JPEG; we prefer the identical-looking WebP to keep assets/img/posts small and fall back to the original.
const webpSibling = (abs) => (/^https:\/\/backcom\.io\/(wp-content\/uploads|media)\/.+\.(png|jpe?g)$/i.test(abs) ? abs.replace(/\.(png|jpe?g)$/i, '.webp') : '');
async function downloadImage(abs) {
  const rec = images.get(abs);
  if (!rec) return;
  const sib = webpSibling(abs);
  const sibFile = sib ? rec.file.replace(/\.(png|jpe?g)$/i, '.webp') : '';
  const useSib = () => { rec.file = sibFile; rec.local = rec.local.replace(/\.(png|jpe?g)$/i, '.webp'); rec.status = 'ok'; rec.via = 'webp-sibling'; };
  try {
    if (sib && nonEmpty(sibFile)) return useSib();
    if (sib && !rec.noSibling) {
      const s = await fetchImage(sib);
      if (s.body && s.kind === 'image/webp') { saveImage(sibFile, s.body); return useSib(); }
    }
    if (nonEmpty(rec.file)) { rec.status = 'ok'; return; }
    const r = await fetchImage(abs);
    if (r.error) { rec.status = r.error; return; }
    saveImage(rec.file, r.body);
    rec.status = 'ok';
  } catch (e) { rec.status = e.message; }
}
// one redirect hop, no body (used to resolve /go/* style links)
async function headLocation(url) {
  await acquire();
  try {
    const r = await fetch(url, { method: 'GET', redirect: 'manual', headers: { 'user-agent': UA } });
    return r.status >= 300 && r.status < 400 ? r.headers.get('location') : '';
  } catch { return ''; } finally { release(); }
}
// remove downloaded files no post/listing references any more (e.g. a PNG superseded by its WebP sibling)
function pruneImages() {
  const keep = new Set([...images.values()].filter((r) => r.status === 'ok').map((r) => r.file.replace(/\\/g, '/')));
  let removed = 0;
  const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (!keep.has(p.replace(/\\/g, '/'))) { unlinkSync(p); removed++; } } };
  if (existsSync(IMG_DIR)) walk(IMG_DIR);
  return removed;
}
const localize = (abs) => { const r = abs && images.get(abs); return r && r.status === 'ok' ? r.local : abs; };
function localizeHtml(html) {
  return html.replace(/(<img\b[^>]*?\ssrc=")([^"]+)(")/g, (all, a, src, b) => a + localize(decode(src)) + b);
}

export { parseHTML, serialize, decode, attr, classes, hasClass, find, findAll, text, inner, el, walkEls, cleanNode, tidy, serializeBlocks, localHref, images, imgLocal, extractPost, extractListing, extractAuthor };
export { getPage, fetchRetry, pool };
const IS_MAIN = /scripts[\\/]scrape-posts\.mjs$/.test(process.argv[1] || '');

// every card on one listing page, in display order: featured, side list, grid
const pageAll = (d) => [...new Set([...(d.featured ? [d.featured] : []), ...((d.side && d.side.posts) || []), ...d.page1])];

// ---------- main ----------
async function main() {
  const t0 = Date.now();
  const routes = JSON.parse(readFileSync(join(ROOT, 'docs/routes.json'), 'utf8')).filter((r) => r.ticket === 'T5-blog');
  const segs = (p) => p.split('/').filter(Boolean);
  const articleRoutes = routes.filter((r) => segs(r.path).length === 2 && segs(r.path)[1] !== 'blog');
  const blogRoutes = routes.filter((r) => segs(r.path)[1] === 'blog');
  const authorRoutes = routes.filter((r) => segs(r.path)[1] === 'author');
  const routeSet = new Set(routes.map((r) => r.path));
  const articleSet = new Set(articleRoutes.map((r) => r.path));
  const allRouteSet = new Set(JSON.parse(readFileSync(join(ROOT, 'docs/routes.json'), 'utf8')).map((r) => r.path));
  const report = { startedAt: new Date().toISOString(), articles: articleRoutes.length, written: 0, skippedExisting: 0, failed: [], nonArticle: [], warnings: {}, images: { total: 0, ok: 0, failed: [] }, tocMissingIds: [], missingAlternates: [], listingPages: 0 };
  const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);

  // 1) blog listings (+ pagination) -> blog-index.json
  const cards = { vi: {}, en: {} };
  const index = { vi: null, en: null };
  for (const lang of ['vi', 'en']) {
    const mine = blogRoutes.filter((r) => r.lang === lang);
    const pages = await pool(mine, CONCURRENCY, async (r) => {
      const pg = await getPage(r.path);
      if (!pg.html) return { r, error: `HTTP ${pg.status}` };
      const L = extractListing(pg.html, lang);
      Object.assign(cards[lang], L.cards);
      const order = pageAll(L.data);
      const pagesSlugs = [order];
      const extra = [];
      for (let p = 2; p <= L.data.totalPages; p++) extra.push(p);
      const more = await pool(extra, CONCURRENCY, async (p) => {
        const q = await getPage((L.data.pagePattern || `${r.path}?pg={n}`).replace('{n}', p));
        if (!q.html) return [];
        const M = extractListing(q.html, lang);
        Object.assign(cards[lang], M.cards);
        return pageAll(M.data);
      });
      pagesSlugs.push(...more);
      report.listingPages += 1 + extra.length;
      const all = [];
      for (const s of [...order, ...more.flat()]) if (!all.includes(s)) all.push(s);
      return { r, data: L.data, pages: pagesSlugs, all };
    });
    const main = pages.find((p) => p.r.path === `/${lang}/blog`);
    const cats = [];
    const chipIndex = {};
    for (const g of main.data.chipGroups) g.items.forEach((it, i) => { chipIndex[it.href] = { group: g.label, order: i }; });
    pages.filter((p) => p !== main).forEach((p, i) => {
      const slug = slugOfPath(p.r.path);
      const topic = main.data.topics && main.data.topics.items.find((t) => t.href === p.r.path);
      const chip = chipIndex[p.r.path] || {};
      const chipItem = main.data.chipGroups.flatMap((g) => g.items).find((it) => it.href === p.r.path) || {};
      cats.push({
        slug, url: p.r.path, name: p.data.title || chipItem.name, group: chip.group || '', groupOrder: chip.order ?? i, order: i,
        count: chipItem.count ?? null, color: chipItem.dot || p.data.color || (topic && topic.color) || undefined,
        intro: p.data.intro, description: topic ? topic.description : '', icon: p.data.icon || (topic && topic.icon) || undefined,
        stats: p.data.stats, chipGroups: p.data.chipGroups, featured: p.data.featured, side: p.data.side, listTitle: p.data.listTitle,
        perPage: 9, totalPages: p.data.totalPages, pagePattern: p.data.pagePattern, pages: p.pages, posts: p.all,
      });
    });
    index[lang] = {
      lang, url: `/${lang}/blog`, crumb: main.data.crumb, h1Html: main.data.h1Html, title: main.data.title, intro: main.data.intro,
      search: main.data.search, chipGroups: main.data.chipGroups,
      featured: main.data.featured, featuredLabel: main.data.featuredLabel, side: main.data.side,
      listTitle: main.data.listTitle, perPage: 9, totalPages: main.data.totalPages, pagePattern: main.data.pagePattern, pages: main.pages, posts: main.all,
      topics: main.data.topics, sidebar: main.data.sidebar,
      categories: cats,
      notes: 'Pagination on the source: main blog ?pg=N, categories/authors /page/N (see pagePattern; 9 cards per page; those paginated URLs are NOT in routes.json). pages[i] = every card on source page i+1 in display order (featured, side list, grid). posts = de-duplicated full order. Search on the source is server-side ?q=; rebuild it client-side over src/data/{lang}/posts. Category pages also filter by market via ?thi-truong=forex|crypto (VI) / ?market= (EN) - filter by post.categories.',
    };
    log(`${lang}: blog index ${pages.length} listing routes, ${Object.keys(cards[lang]).length} cards`);
  }
  // category name -> slug map (for post.categories)
  const catByName = { vi: {}, en: {} };
  for (const lang of ['vi', 'en']) for (const c of index[lang].categories) catByName[lang][c.name.toLowerCase()] = c.slug;

  // 2) authors
  const authors = { vi: [], en: [] };
  for (const r of authorRoutes) {
    const pg = await getPage(r.path);
    if (!pg.html) { report.failed.push({ path: r.path, error: `HTTP ${pg.status}` }); continue; }
    const A = extractAuthor(r, pg.html);
    Object.assign(cards[r.lang], A.listing.cards);
    const list = [...(A.author.featured ? [A.author.featured] : []), ...((A.author.side && A.author.side.posts) || []), ...A.listing.data.page1];
    for (let p = 2; p <= A.author.totalPages; p++) {
      const q = await getPage((A.listing.data.pagePattern || `${r.path}/page/{n}`).replace('{n}', p));
      if (!q.html) continue;
      const M = extractListing(q.html, r.lang);
      Object.assign(cards[r.lang], M.cards);
      list.push(...pageAll(M.data));
      report.listingPages++;
    }
    A.author.posts = [...new Set(list)];
    imgLocal(A.author.avatar);
    authors[r.lang].push(A.author);
  }
  log(`authors: vi ${authors.vi.length}, en ${authors.en.length}`);

  // 3) posts
  const results = [];
  const authorBoxes = { vi: {}, en: {} };
  const todo = articleRoutes.filter((r) => !ONLY || r.path.includes(ONLY));
  let n = 0;
  await pool(todo, CONCURRENCY, async (r) => {
    const out = join(ROOT, 'src/data', r.lang, 'posts', `${slugOfPath(r.path)}.json`);
    try {
      const pg = await getPage(r.path);
      if (!pg.html) { report.failed.push({ path: r.path, error: `HTTP ${pg.status}` }); return; }
      if (pathOf(pg.finalUrl) !== r.path) report.warnings[r.path] = [`redirected to ${pg.finalUrl}`];
      const res = extractPost(r, pg.html);
      if (res.error) { report.nonArticle.push({ path: r.path, title: titleOf(pg.html), reason: res.error }); return; }
      Object.assign(authorBoxes[r.lang], res.authorBox);
      if (res.warn.length) report.warnings[r.path] = [...(report.warnings[r.path] || []), ...res.warn];
      for (const u of res.imgs) imgLocal(u); // register even when skipping, so the downloader keeps (and prune never deletes) them
      if (existsSync(out) && !FORCE) { report.skippedExisting++; return; }
      results.push({ r, out, res });
    } catch (e) {
      report.failed.push({ path: r.path, error: e.message });
    }
    if (++n % 50 === 0) log(`parsed ${n}/${todo.length}`);
  });
  log(`parsed ${todo.length}: to write ${results.length}, existing ${report.skippedExisting}, non-article ${report.nonArticle.length}, failed ${report.failed.length}`);

  // card thumbnails + listing covers + sidebar ad
  for (const lang of ['vi', 'en']) {
    for (const c of Object.values(cards[lang])) { imgLocal(c.cover); imgLocal(c.coverCard); }
    for (const w of index[lang].sidebar || []) if (w.type === 'ad') { imgLocal(w.image); (w.logos || []).forEach((l) => imgLocal(l.src)); }
  }

  // 4) images
  if (!NO_IMAGES) {
    const list = [...images.keys()];
    let k = 0;
    await pool(list, CONCURRENCY, async (abs) => { await downloadImage(abs); if (++k % 200 === 0) log(`images ${k}/${list.length}`); });
  }
  report.images.total = images.size;
  for (const [abs, rec] of images) { if (rec.status === 'ok') report.images.ok++; else if (!NO_IMAGES) report.images.failed.push({ url: abs, status: rec.status }); }
  report.images.webpSiblings = [...images.values()].filter((r) => r.via === 'webp-sibling').length;
  if (!NO_IMAGES && !ONLY) report.images.pruned = pruneImages();
  log(`images ok ${report.images.ok}/${images.size} (webp siblings ${report.images.webpSiblings}, pruned ${report.images.pruned || 0})`);

  // 4b) internal links whose path is not a local route: ask the origin where it redirects (e.g. /vi/go/telegram -> t.me/TM_Backcom)
  const linkMap = {};
  {
    const unknown = new Set();
    for (const { res } of results) for (const m of res.post.html.matchAll(/<a\b[^>]*?\shref="(\/[^"#?]*)/g)) {
      const pth = m[1].replace(/\/$/, '') || '/';
      if (pth !== '/' && !allRouteSet.has(pth) && !pth.startsWith('/assets/')) unknown.add(m[1]);
    }
    await pool([...unknown], CONCURRENCY, async (pth) => {
      const loc = await headLocation(ORIGIN + pth);
      if (!loc) return;
      const u = new URL(loc, ORIGIN);
      if (/^(www\.)?backcom\.io$/.test(u.host)) { const lp = u.pathname.replace(/\/$/, ''); if (allRouteSet.has(lp)) linkMap[pth] = lp + u.search + u.hash; }
      else linkMap[pth] = u.href;
    });
    report.linkRedirects = linkMap;
    report.unresolvedInternalLinks = [...unknown].filter((p) => !linkMap[p]);
  }
  const fixLinks = (html) => html.replace(/(<a\b[^>]*?\shref=")(\/[^"#?]*)([^"]*")/g, (all, a, pth, rest) => { const to = DEAD_LINKS[pth] || linkMap[pth]; return to ? a + escAttr(to) + rest : all; });

  // 5) write posts
  for (const { r, out, res } of results) {
    const p = res.post;
    const card = cards[r.lang][p.slug] || {};
    p.excerpt = card.excerpt || '';
    p.listReadingMinutes = card.readingMinutes || undefined;
    p.coverCard = localize(card.coverCard) || '';
    p.cover = localize(p.cover);
    p.html = fixLinks(localizeHtml(p.html)).replace(/(<a\b[^>]*?\shref=")\/(")/g, `$1/${r.lang}$2`); // bare https://backcom.io/ -> language home
    p.categories = [p.category, ...p.tags.map((t) => catByName[r.lang][t.toLowerCase()]).filter(Boolean)].filter((v, i, a) => v && a.indexOf(v) === i);
    p.images = [...new Set([...p.html.matchAll(/<img\b[^>]*?\ssrc="([^"]+)"/g)].map((m) => m[1]))];
    // validation
    const ids = new Set([...p.html.matchAll(/\sid="([^"]+)"/g)].map((m) => decode(m[1])));
    const miss = p.toc.filter((t) => !ids.has(t.id)).map((t) => t.id);
    if (miss.length) report.tocMissingIds.push({ path: r.path, ids: miss });
    for (const [l, href] of Object.entries(p.alternates)) if (!allRouteSet.has(href)) { report.missingAlternates.push({ path: r.path, lang: l, href }); delete p.alternates[l]; }
    p.related = p.related.filter((s) => articleSet.has(`/${r.lang}/${s}`));
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, JSON.stringify(p, null, 1));
    report.written++;
  }

  // 6) authors.json + blog-index.json (always rebuilt from the cache; cheap)
  {
    for (const lang of ['vi', 'en']) {
      for (const a of authors[lang]) {
        a.avatar = localize(a.avatar);
        const box = authorBoxes[lang][a.slug];
        if (box) { a.boxRole = box.role; a.boxBio = box.bio; }
      }
      writeFileSync(join(ROOT, 'src/data', lang, 'authors.json'), JSON.stringify(authors[lang], null, 1));
      const idx = index[lang];
      for (const w of idx.sidebar || []) if (w.type === 'ad') { w.image = localize(w.image); (w.logos || []).forEach((l) => { l.src = localize(l.src); }); }
      idx.cards = Object.fromEntries(Object.entries(cards[lang]).map(([s, c]) => [s, { ...c, cover: localize(c.cover), coverCard: localize(c.coverCard) }]));
      writeFileSync(join(ROOT, 'src/data', lang, 'blog-index.json'), JSON.stringify(idx, null, 1));
    }
  }

  // 7) count check
  const counts = {};
  for (const lang of ['vi', 'en']) {
    const dir = join(ROOT, 'src/data', lang, 'posts');
    const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')) : [];
    const expected = articleRoutes.filter((r) => r.lang === lang).map((r) => slugOfPath(r.path));
    counts[lang] = { routes: expected.length, files: files.length, missing: expected.filter((s) => !files.includes(`${s}.json`)) };
  }
  report.counts = counts;
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(ROOT, 'docs/research/T5a-content-scraper/scrape-report.json'), JSON.stringify(report, null, 1));
  log('counts', JSON.stringify(Object.fromEntries(Object.entries(counts).map(([l, c]) => [l, { routes: c.routes, files: c.files, missing: c.missing.length }]))));
  log(`written ${report.written}, failed ${report.failed.length}, non-article ${report.nonArticle.length}, images failed ${report.images.failed.length}, toc-missing ${report.tocMissingIds.length}, alt-missing ${report.missingAlternates.length}`);
}

// Internal links that 404 on the source too (no such page): point them at the closest existing local page.
const DEAD_LINKS = {
  '/vi/phi-giao-dich-bitget-cap-nhat-moi-nhat-2026': '/en/bitget-trading-fees-explained', // no VI Bitget fee article exists
  '/en/thi-truong/crypto': '/en/blog/crypto', // "crypto market page" = the EN crypto blog category
};

// ---------- offline repair (--repair): re-clean every existing post body from the raw-HTML cache ----------
// Never touches the network: pages come from the gz cache, images resolve to files already in assets/img/posts (else the
// src the post already has), internal-link redirects come from the last scrape-report.json. Only `html`, `images`,
// `blocks` and `rating` are rewritten; every other field of the post JSON is kept as it is.
async function repair() {
  const rep = (() => { try { return JSON.parse(readFileSync(join(ROOT, 'docs/research/T5a-content-scraper/scrape-report.json'), 'utf8')); } catch { return {}; } })();
  const linkMap = rep.linkRedirects || {};
  const fixLinks = (html) => html.replace(/(<a\b[^>]*?\shref=")(\/[^"#?]*)([^"]*")/g, (all, a, pth, rest) => { const to = DEAD_LINKS[pth] || linkMap[pth]; return to ? a + escAttr(to) + rest : all; });
  const offline = (abs) => {
    if (!abs || !/^https?:/.test(abs)) return '';
    imgLocal(abs);
    const rec = images.get(abs);
    const sib = webpSibling(abs);
    const sibFile = sib ? rec.file.replace(/\.(png|jpe?g)$/i, '.webp') : '';
    if (sib && nonEmpty(sibFile)) return rec.local.replace(/\.(png|jpe?g)$/i, '.webp');
    return nonEmpty(rec.file) ? rec.local : '';
  };
  const stats = { posts: 0, changed: 0, rated: 0, noCache: [], tocMissing: [], imgFallback: 0 };
  for (const lang of ['vi', 'en']) {
    const dir = join(ROOT, 'src/data', lang, 'posts');
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      const file = join(dir, f);
      const old = JSON.parse(readFileSync(file, 'utf8'));
      if (ONLY && !old.slug.includes(ONLY)) continue;
      const path = `/${lang}/${old.slug}`;
      if (!existsSync(cacheFile(path))) { stats.noCache.push(path); continue; }
      const pg = await getPage(path);
      const res = extractPost({ lang, path }, pg.html);
      if (res.error) { stats.noCache.push(`${path} (${res.error})`); continue; }
      stats.posts++;
      const oldSrcs = [...String(old.html).matchAll(/<img\b[^>]*?\ssrc="([^"]+)"/g)].map((m) => m[1]);
      let i = 0;
      let html = res.post.html.replace(/(<img\b[^>]*?\ssrc=")([^"]+)(")/g, (all, a, src, b) => {
        const abs = decode(src);
        const loc = offline(abs) || oldSrcs[i] || abs;
        if (!offline(abs)) stats.imgFallback++;
        i++;
        return a + loc + b;
      });
      html = fixLinks(html).replace(/(<a\b[^>]*?\shref=")\/(")/g, `$1/${lang}$2`);
      const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => decode(m[1])));
      const miss = (old.toc || []).filter((t) => !ids.has(t.id)).map((t) => t.id);
      if (miss.length) stats.tocMissing.push({ path, ids: miss });
      // BlogRating record passed by the server (RSC props {id, score, count}); present on legacy posts only
      const esc = path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rm = pg.html.match(new RegExp(`\\\\"id\\\\":\\\\"${esc}\\\\",\\\\"score\\\\":([\\d.]+),\\\\"count\\\\":(\\d+)`));
      const rating = rm ? { score: Number(rm[1]), count: Number(rm[2]) } : undefined;
      if (rating) stats.rated++;
      const next = { ...old, html, images: [...new Set([...html.matchAll(/<img\b[^>]*?\ssrc="([^"]+)"/g)].map((m) => m[1]))], blocks: res.post.blocks };
      if (rating) next.rating = rating; else delete next.rating;
      const before = JSON.stringify(old);
      const after = JSON.stringify(next, null, 1);
      if (JSON.stringify(next) !== before) { writeFileSync(file, after); stats.changed++; }
    }
  }
  console.log(JSON.stringify(stats, null, 1));
}

if (IS_MAIN && flag('repair')) await repair();
else if (IS_MAIN) await main();
