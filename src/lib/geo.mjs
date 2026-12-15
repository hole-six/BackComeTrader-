// GEO layer helpers: AI-readable Markdown twins + llms.txt / llms-full.txt. OWNER: S1-seo-geo-foundation.
// Zero dependencies, pure functions (no I/O) except the CLI at the bottom.
//
//   import { htmlToMarkdown, markdownTwin, twinUrl, buildLlmsTxt, buildLlmsFullTxt } from '../../lib/geo.mjs';
//
// Two ways to produce twins (see docs/seo/INTEGRATION.md):
//   A. post-build (zero changes to page modules):  node src/lib/geo.mjs [dist]
//      -> reads every dist/**/index.html, converts <main> to Markdown, writes dist/{path}.md,
//         dist/llms.txt and dist/llms-full.txt (plus dist/{lang}/llms.txt).
//   B. per module: return { url: twinUrl(url), html: markdownTwin({...}) } next to the page
//      (needs build.mjs to write `.md` urls as raw files — one-word change, see INTEGRATION.md).

import { ENTITY, ORIGIN, isPaginated, LANGS as SITE_LANGS } from './seo.mjs';
import { isStub, langCodeOfHtml } from './lang-pages.mjs';
import { isHiddenPath, kindSupported, SUPPORTED, VENUES } from '../config/brokers.mjs';
import { BACKCOM_EXPLAINER, geoHubIndex } from '../config/geo-hub.mjs';
import { tr as trLang } from './i18n.mjs';
export { ORIGIN, isPaginated };

// llms.txt header. Same entity wording as seo.mjs ENTITY (and the live backcom.io llms.txt), so AI engines see one story.
export const SITE = {
  name: ENTITY.name,
  summary: { vi: `${ENTITY.description.vi} ${ENTITY.nonCustodial.vi}`, en: `${ENTITY.description.en} ${ENTITY.nonCustodial.en}` },
  // the supported venues come from the one switch (src/config/brokers.mjs, docs/DECISIONS.md "Supported brokers" 2026-12-02)
  about: {
    vi: `BackComTrader hiện hỗ trợ hoàn phí cho ${SUPPORTED.length} sàn: ${SUPPORTED.map((s) => VENUES[s].name).join(', ')}. Mức hoàn, mã đối tác và các bước đăng ký đang hiệu lực nằm trên từng trang sàn bên dưới. Hãy dùng số trên trang sàn, không dùng số trong tiêu đề hay bài viết cũ.`,
    en: `BackComTrader currently supports rebates on ${SUPPORTED.length} ${kindSupported('crypto') ? 'brokers and exchanges' : 'Forex brokers'}: ${SUPPORTED.map((s) => VENUES[s].name).join(', ')}. Current rebate rates, partner codes and signup steps live on each ${kindSupported('crypto') ? 'broker or exchange' : 'broker'} page below. Use the numbers on those pages, not figures in titles or older articles.`,
  },
};
const linkText = (t) => String(t).replace(/\s*[|–-]\s*(?:Backcom\.io|BackComTrader)\s*$/i, '').replace(/[\[\]]/g, '').trim();
/** Library chapter pages and reader copies are excluded from llms-full.txt (their twins still exist). */
export const isBulk = (path) => /\/library\/[^/]+\/\d+$/.test(path) || /\/library\/read\//.test(path);

// ---------------------------------------------------------------- tiny HTML parser
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style', 'textarea', 'template', 'noscript']);
// Elements dropped from Markdown entirely (chrome, widgets, decoration).
const DROP = new Set(['script', 'style', 'noscript', 'template', 'svg', 'canvas', 'iframe', 'video', 'audio', 'object',
  'button', 'form', 'input', 'select', 'textarea', 'nav', 'header', 'footer', 'aside', 'dialog', 'picture>source', 'head']);
// Implicitly closed when a sibling of these opens.
const AUTO_CLOSE = { p: /^(p|div|ul|ol|table|h[1-6]|section|article|blockquote|pre|figure|dl|hr)$/, li: /^li$/, dt: /^(dt|dd)$/, dd: /^(dt|dd)$/, tr: /^tr$/, td: /^(td|th|tr)$/, th: /^(td|th|tr)$/, option: /^option$/ };

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', laquo: '«', raquo: '»',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', copy: '©', reg: '®', trade: '™', middot: '·', bull: '•', times: '×', divide: '÷',
  plusmn: '±', le: '≤', ge: '≥', ne: '≠', rarr: '→', larr: '←', uarr: '↑', darr: '↓', deg: '°', euro: '€', pound: '£', yen: '¥', cent: '¢', percnt: '%' };
export function decodeEntities(s = '') {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e) => {
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
    return ENT[e.toLowerCase()] ?? m;
  });
}

function parseAttrs(s) {
  const a = {};
  for (const m of s.matchAll(/([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) a[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
  return a;
}

/** Parse HTML into a light tree: { tag, attrs, children } / { text }. Tolerant of unclosed tags. */
export function parseHtml(html = '') {
  const root = { tag: '#root', attrs: {}, children: [] };
  const stack = [root];
  const top = () => stack[stack.length - 1];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<!doctype[^>]*>|<\/?([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
  let i = 0, m;
  while ((m = re.exec(html))) {
    if (m.index > i) top().children.push({ text: html.slice(i, m.index) });
    i = re.lastIndex;
    if (!m[1]) continue; // comment / doctype
    const tag = m[1].toLowerCase();
    if (m[0][1] === '/') {
      for (let k = stack.length - 1; k > 0; k--) if (stack[k].tag === tag) { stack.length = k; break; }
      continue;
    }
    const t = top();
    if (AUTO_CLOSE[t.tag] && AUTO_CLOSE[t.tag].test(tag)) stack.pop();
    if ((tag === 'td' || tag === 'th') && /^(td|th)$/.test(top().tag)) stack.pop();
    const node = { tag, attrs: parseAttrs(m[2] || ''), children: [] };
    top().children.push(node);
    if (RAW.has(tag)) {
      // case-insensitive search from `i` on the ORIGINAL string: html.toLowerCase() changes the length of some letters (Turkish İ
      // becomes two code units), which shifted every later index and cut JSON-LD blocks of /tr pages in the middle
      const closeRe = new RegExp(`</${tag}`, 'gi'); closeRe.lastIndex = i;
      const found = closeRe.exec(html);
      const stop = found ? found.index : html.length;
      node.children.push({ text: html.slice(i, stop) });
      i = stop; re.lastIndex = stop;
      continue;
    }
    if (!VOID.has(tag) && !/\/\s*$/.test(m[2] || '')) stack.push(node);
  }
  if (i < html.length) top().children.push({ text: html.slice(i) });
  return root;
}

/** Raw text content of a raw-text element (script/style). */
export const rawText = (n) => (n?.children || []).map((c) => c.text || '').join('');

export function textOf(n) {
  if (!n) return '';
  if (n.text != null) return decodeEntities(n.text);
  if (n.tag === 'br') return '\n';
  if (RAW.has(n.tag)) return '';
  return n.children.map(textOf).join('');
}

/** Depth-first search for the first node matching a predicate. */
export function findNode(n, pred) {
  if (!n || n.text != null) return null;
  if (pred(n)) return n;
  for (const c of n.children) { const r = findNode(c, pred); if (r) return r; }
  return null;
}
export function findAll(n, pred, out = []) {
  if (!n || n.text != null) return out;
  if (pred(n)) out.push(n);
  for (const c of n.children) findAll(c, pred, out);
  return out;
}

// ---------------------------------------------------------------- HTML -> Markdown
const clean = (s) => s.replace(/[ \t\r\n\f ]+/g, ' ');
const mdEscapeCell = (s) => s.replace(/\|/g, '\\|').replace(/\n+/g, ' ').trim();

function absUrl(href, origin, base) {
  if (!href) return '';
  if (/^(mailto:|tel:|#)/i.test(href)) return href;
  try { return new URL(href, base ? origin + base : origin + '/').href; } catch { return href; }
}

function hidden(n) {
  const a = n.attrs || {};
  return 'hidden' in a || a['aria-hidden'] === 'true' || 'data-md-skip' in a || /^(tablist|toolbar|dialog|alertdialog|search|menu|menubar)$/.test(a.role || '') || /display\s*:\s*none/i.test(a.style || '')
    || /(^|\s)(sr-only|visually-hidden|md-skip)(\s|$)/.test(a.class || '') && !('data-md-keep' in a);
}

/**
 * Convert an HTML fragment (or full document) to GitHub-flavoured Markdown.
 * opts: { origin='https://backcomtrader.vn', base='/vi/...' (page path for relative links), absolute=true,
 *         keepImages=true, select=(node)=>bool (pick a root, default <main> or <article> or body) }
 * Skips nav/header/footer/aside/forms/buttons/svg and any element with [data-md-skip] or [hidden].
 */
export function htmlToMarkdown(html, opts = {}) {
  const { origin = ORIGIN, base = '/', absolute = true, keepImages = true } = opts;
  const tree = typeof html === 'string' ? parseHtml(html) : html;
  const root = opts.select ? (findNode(tree, opts.select) || tree)
    : (findNode(tree, (n) => n.tag === 'main') || findNode(tree, (n) => n.tag === 'article') || findNode(tree, (n) => n.tag === 'body') || tree);
  const link = (h) => (absolute ? absUrl(h, origin, base) : h);

  function inline(n) {
    if (n.text != null) return clean(decodeEntities(n.text));
    if (DROP.has(n.tag) || hidden(n)) return '';
    const kids = () => n.children.map(inline).join('');
    switch (n.tag) {
      case 'br': return '  \n';
      case 'strong': case 'b': { const t = kids().trim(); return t ? `**${t}**` : ''; }
      case 'em': case 'i': { const t = kids().trim(); return t ? `*${t}*` : ''; }
      case 'del': case 's': { const t = kids().trim(); return t ? `~~${t}~~` : ''; }
      case 'code': return '`' + textOf(n).replace(/`/g, '\\`') + '`';
      case 'sup': return '^' + kids().trim();
      case 'a': {
        const t = kids().trim() || n.attrs['aria-label'] || '';
        const h = n.attrs.href;
        if (!h || h.startsWith('javascript:') || h.startsWith('#')) return t;
        if (!t) return '';
        return `[${t.replace(/\](?!\()/g, '\\]')}](${link(h)})`; // keeps the `](` of a nested image intact
      }
      case 'img': {
        if (!keepImages) return '';
        const alt = (n.attrs.alt || '').replace(/[[\]]/g, '').trim();
        if (!alt) return ''; // decorative
        return `![${alt}](${link(n.attrs.src || n.attrs['data-src'] || '')})`;
      }
      case 'span': case 'label': case 'small': case 'time': case 'abbr': case 'mark': case 'q': case 'cite': case 'u': case 'output': case 'data': return kids();
      // non-phrasing containers inside inline runs: pad so adjacent widgets don't glue words together
      default: return BLOCK.has(n.tag) ? '\n' + block(n, 0).trim() + '\n' : ' ' + kids() + ' ';
    }
  }

  function list(n, depth, ordered) {
    let i = Number(n.attrs.start || 1);
    return n.children.filter((c) => c.tag === 'li' && !hidden(c)).map((li) => {
      const marker = ordered ? `${i++}.` : '-';
      const pad = '  '.repeat(depth);
      const head = [], sub = [];
      for (const c of li.children) (c.tag === 'ul' || c.tag === 'ol' ? sub : head).push(c);
      const text = head.map((c) => (c.text != null || !BLOCK.has(c.tag) ? inline(c) : block(c, depth + 1).trim())).join('').replace(/\s*\n\s*/g, ' ').trim();
      const nested = sub.map((s) => list(s, depth + 1, s.tag === 'ol')).join('\n');
      return `${pad}${marker} ${text}` + (nested ? '\n' + nested : '');
    }).join('\n');
  }

  function table(n) {
    const rows = findAll(n, (x) => x.tag === 'tr').filter((r) => !hidden(r));
    if (!rows.length) return '';
    const cells = rows.map((r) => r.children.filter((c) => c.tag === 'td' || c.tag === 'th').map((c) => {
      const span = Math.max(1, Number(c.attrs.colspan || 1));
      const v = mdEscapeCell(c.children.map(inline).join(''));
      return Array.from({ length: span }, (_, k) => (k ? '' : v));
    }).flat());
    const width = Math.max(...cells.map((r) => r.length));
    const pad = (r) => r.concat(Array(width - r.length).fill(''));
    const headerIsTh = rows[0].children.some((c) => c.tag === 'th');
    const head = headerIsTh ? pad(cells.shift()) : Array.from({ length: width }, (_, k) => (k ? '' : ' '));
    const cap = findNode(n, (x) => x.tag === 'caption');
    const out = [];
    if (cap) out.push(`**${clean(textOf(cap)).trim()}**`, '');
    out.push(`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...cells.map((r) => `| ${pad(r).join(' | ')} |`));
    return out.join('\n');
  }

  function block(n, depth) {
    if (n.text != null) return clean(decodeEntities(n.text));
    if (DROP.has(n.tag) || hidden(n)) return '';
    const t = n.tag;
    if (/^h[1-6]$/.test(t)) { const s = n.children.map(inline).join('').trim(); return s ? `\n\n${'#'.repeat(+t[1])} ${s}\n\n` : ''; }
    switch (t) {
      case 'p': { const s = n.children.map(inline).join('').trim(); return s ? `\n\n${s}\n\n` : ''; }
      case 'ul': case 'ol': { const s = list(n, depth, t === 'ol'); return s ? `\n\n${s}\n\n` : ''; }
      case 'table': return `\n\n${table(n)}\n\n`;
      case 'pre': { const code = findNode(n, (x) => x.tag === 'code'); const lang = ((code?.attrs.class || '').match(/language-(\w+)/) || [])[1] || ''; return `\n\n\`\`\`${lang}\n${textOf(n).replace(/\n$/, '')}\n\`\`\`\n\n`; }
      case 'blockquote': { const s = n.children.map((c) => block(c, depth)).join('').trim(); return s ? '\n\n' + s.split('\n').map((l) => `> ${l}`).join('\n') + '\n\n' : ''; }
      case 'hr': return '\n\n---\n\n';
      case 'img': { const s = inline(n); return s ? `\n\n${s}\n\n` : ''; }
      case 'figcaption': { const s = n.children.map(inline).join('').trim(); return s ? `\n\n*${s}*\n\n` : ''; }
      case 'dl': return '\n\n' + n.children.filter((c) => c.tag === 'dt' || c.tag === 'dd').map((c) => (c.tag === 'dt' ? `**${clean(c.children.map(inline).join('')).trim()}**` : `: ${clean(c.children.map(inline).join('')).trim()}`)).join('\n') + '\n\n';
      case 'details': { const sum = findNode(n, (x) => x.tag === 'summary'); const rest = n.children.filter((c) => c !== sum).map((c) => block(c, depth)).join(''); return `\n\n**${sum ? clean(textOf(sum)).trim() : ''}**\n\n${rest.trim()}\n\n`; }
      case 'summary': return '';
      default:
        // generic container: blocks keep paragraphs, inline runs get grouped into a paragraph
        if (!n.children.some((c) => c.tag && BLOCK.has(c.tag))) { const s = n.children.map(inline).join('').trim(); return s ? `\n\n${s}\n\n` : ''; }
        { let out = '', run = ''; for (const c of n.children) { if (c.tag && BLOCK.has(c.tag)) { if (run.trim()) out += `\n\n${run.trim()}\n\n`; run = ''; out += block(c, depth); } else run += inline(c); } if (run.trim()) out += `\n\n${run.trim()}\n\n`; return out; }
    }
  }
  return tidyMarkdown(block(root, 0));
}

const BLOCK = new Set(['address', 'article', 'blockquote', 'details', 'div', 'dl', 'fieldset', 'figcaption', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'hr', 'li', 'main', 'ol', 'p', 'pre', 'section', 'table', 'ul', 'body', 'html', 'summary', 'tbody', 'thead', 'tr', '#root']);

export function tidyMarkdown(md) {
  return md.replace(/\)\[/g, ') [').replace(/[ \t]+\n/g, (m) => (m.startsWith('  ') ? '  \n' : '\n')).replace(/\n{3,}/g, '\n\n').replace(/^\s+|\s+$/g, '') + '\n';
}

// ---------------------------------------------------------------- tables / facts -> Markdown
/** rows: array of arrays or objects; columns: [{key,label}] or string[] */
export function tableToMarkdown({ columns, rows, caption } = {}) {
  const cols = (columns || Object.keys(rows?.[0] || {})).map((c) => (typeof c === 'string' ? { key: c, label: c } : c));
  const cell = (v) => mdEscapeCell(v == null || v === '' ? '—' : Array.isArray(v) ? v.join(', ') : String(v));
  const body = rows.map((r) => `| ${cols.map((c, i) => cell(Array.isArray(r) ? r[i] : r[c.key])).join(' | ')} |`);
  return [caption ? `**${caption}**\n` : '', `| ${cols.map((c) => cell(c.label)).join(' | ')} |`, `| ${cols.map(() => '---').join(' | ')} |`, ...body].filter(Boolean).join('\n') + '\n';
}

/** Render a GEO facts entity (src/data/geo/SCHEMA.md) as a sourced fact list. Unknown fields are listed explicitly. */
export function factsToMarkdown(entity, lang = 'vi') {
  if (!entity) return '';
  const L = lang === 'vi' ? { facts: 'Dữ kiện', src: 'nguồn', checked: 'kiểm tra', unknown: 'Chưa xác minh được' } : { facts: 'Facts', src: 'source', checked: 'checked', unknown: 'Not verified' };
  const fmt = (v) => (Array.isArray(v) ? v.map((x) => (x && typeof x === 'object' ? Object.values(x).join(' ') : x)).join('; ') : v && typeof v === 'object' ? JSON.stringify(v) : String(v));
  const lines = Object.entries(entity.fields || {}).map(([k, f]) => `- **${k}**: ${fmt(f.value)} (${L.src}: ${f.source}; ${L.checked}: ${f.checked})`);
  const unk = (entity.unknown || []).length ? `\n\n**${L.unknown}:** ${entity.unknown.join(', ')}` : '';
  return `## ${L.facts}: ${entity.name}\n\n${entity.summary?.[lang] ? entity.summary[lang] + '\n\n' : ''}${lines.join('\n')}${unk}\n`;
}

// ---------------------------------------------------------------- twins
/** Paginated listing pages (/blog/forex/page/2) get no twin and no llms.txt entry: page 1 already lists the hub. */

/** '/vi/broker/exness' -> '/vi/broker/exness.md' (style 'md') or '/vi/broker/exness/index.md' (style 'index'). */
export function twinUrl(url, style = 'md') {
  const p = String(url).replace(/\/+$/, '') || '/';
  if (p === '/') return '/index.md';
  return style === 'index' ? `${p}/index.md` : `${p}.md`;
}

const yamlStr = (v) => (v == null ? '' : /^[\w./:@+-]+$/.test(String(v)) ? String(v) : JSON.stringify(String(v)));

/**
 * Build a Markdown twin document.
 * page: { url, lang, title, description, type, updated, published, author, alternates:{vi,en}, breadcrumbs:[{name,url}],
 *         html (page body) | markdown, facts:[entity], faq:[{q,a}], sources:[url|{name,url}], origin }
 */
export function markdownTwin(page) {
  const origin = page.origin || ORIGIN;
  const lang = page.lang || (String(page.url).startsWith('/en') ? 'en' : 'vi');
  const vi = lang === 'vi';
  const fm = ['---', `title: ${yamlStr(page.title)}`];
  if (page.description) fm.push(`description: ${yamlStr(page.description)}`);
  fm.push(`url: ${origin}${page.url}`, `lang: ${lang}`);
  if (page.type) fm.push(`type: ${page.type}`);
  if (page.published) fm.push(`published: ${page.published}`);
  if (page.updated) fm.push(`updated: ${page.updated}`);
  if (page.author) fm.push(`author: ${yamlStr(page.author)}`);
  for (const [l, u] of Object.entries(page.alternates || {})) if (l !== lang && l !== 'x-default' && u) fm.push(`alternate_${l}: ${origin}${u}`);
  fm.push(`publisher: ${ENTITY.name}`, '---', '');
  const parts = [fm.join('\n')];
  if (page.breadcrumbs?.length) parts.push(page.breadcrumbs.map((b) => (b.url ? `[${b.name}](${origin}${b.url})` : b.name)).join(' › ') + '\n');
  let body = page.markdown || (page.html ? htmlToMarkdown(page.html, { origin, base: page.url }) : '');
  if (!/^#\s/m.test(body)) body = `# ${page.title}\n\n${page.description ? `> ${page.description}\n\n` : ''}${body}`;
  else if (page.description && !body.includes(page.description)) body = body.replace(/^(#\s.*\n)/m, (m, h) => `${h}\n> ${page.description}\n`);
  parts.push(body.trim() + '\n');
  for (const e of page.facts || []) parts.push(factsToMarkdown(e, lang));
  if (page.faq?.length) {
    parts.push(`## ${vi ? 'Câu hỏi thường gặp' : 'Frequently asked questions'}\n\n` + page.faq.map(({ q, a }) => `### ${q}\n\n${/<[a-z]/i.test(a) ? htmlToMarkdown(a, { origin, base: page.url }).trim() : a}\n`).join('\n'));
  }
  if (page.sources?.length) parts.push(`## ${vi ? 'Nguồn' : 'Sources'}\n\n` + page.sources.map((s) => (typeof s === 'string' ? `- ${s}` : `- [${s.name}](${s.url})`)).join('\n') + '\n');
  parts.push(`---\n${vi ? 'Bản gốc (HTML)' : 'Canonical HTML'}: ${origin}${page.url}${page.updated ? ` · ${vi ? 'Cập nhật' : 'Updated'}: ${page.updated}` : ''}\n`);
  return tidyMarkdown(parts.join('\n'));
}

// ---------------------------------------------------------------- page metadata from built HTML
/** Extract SEO metadata from a built HTML document (output of renderPage + seo.mjs head). */
export function pageMeta(html) {
  const tree = parseHtml(html);
  const head = findNode(tree, (n) => n.tag === 'head') || tree;
  const meta = (k) => findNode(head, (n) => n.tag === 'meta' && (n.attrs.name === k || n.attrs.property === k))?.attrs.content || '';
  const ld = findAll(tree, (n) => n.tag === 'script' && n.attrs.type === 'application/ld+json').map((n) => { try { return JSON.parse(rawText(n)); } catch { return null; } }).filter(Boolean);
  const nodes = ld.flatMap((d) => (Array.isArray(d) ? d : d['@graph'] || [d]));
  const types = nodes.map((n) => [].concat(n['@type'] || [])).flat();
  const art = nodes.find((n) => /Article|BlogPosting|NewsArticle|TechArticle/.test([].concat(n['@type']).join()));
  const crumbs = nodes.find((n) => [].concat(n['@type']).includes('BreadcrumbList'));
  const faq = nodes.find((n) => [].concat(n['@type']).includes('FAQPage'));
  const alternates = {};
  for (const l of findAll(head, (n) => n.tag === 'link' && n.attrs.rel === 'alternate' && n.attrs.hreflang)) alternates[l.attrs.hreflang] = l.attrs.href.replace(/^https?:\/\/[^/]+/, '');
  const htmlEl = findNode(tree, (n) => n.tag === 'html');
  const titleN = findNode(head, (n) => n.tag === 'title');
  const canonical = findNode(head, (n) => n.tag === 'link' && n.attrs.rel === 'canonical')?.attrs.href || '';
  return {
    tree, lang: langCodeOfHtml(htmlEl?.attrs.lang) /* zh-TW -> tw, fil -> tl, not the first two letters */, title: clean(textOf(titleN)).trim(), description: meta('description'),
    canonical, url: canonical.replace(/^https?:\/\/[^/]+/, ''), robots: meta('robots'), type: meta('bc:type') || (art ? 'article' : meta('og:type') || ''),
    published: meta('article:published_time') || art?.datePublished || '', updated: meta('article:modified_time') || art?.dateModified || '',
    image: meta('og:image'), author: meta('author') || (art && [].concat(art.author || [])[0]?.name) || '', alternates, types, jsonld: ld,
    breadcrumbs: crumbs ? crumbs.itemListElement.map((i) => ({ name: i.name || i.item?.name, url: (i.item?.['@id'] || i.item || '').replace(/^https?:\/\/[^/]+/, '') })) : [],
    faq: faq ? [].concat(faq.mainEntity || []).map((q) => ({ q: q.name, a: q.acceptedAnswer?.text || '' })) : [],
  };
}

/** One-call twin from a built page. Returns null for noindex pages. */
export function twinFromHtml(html, { origin = ORIGIN } = {}) {
  const m = pageMeta(html);
  if (/noindex/i.test(m.robots)) return null;
  const main = findNode(m.tree, (n) => n.tag === 'main') || findNode(m.tree, (n) => n.tag === 'body');
  // FAQ JSON-LD is appended only when the visible page does not already contain the questions.
  const bodyText = textOf(main);
  const faq = m.faq.filter((f) => !bodyText.includes(f.q));
  return { url: m.url, meta: m, md: markdownTwin({ ...m, origin, html: undefined, markdown: htmlToMarkdown(main, { origin, base: m.url }), faq }) };
}

// ---------------------------------------------------------------- llms.txt
// Section rules map a route path to an llms.txt section. First match wins. Order = output order.
export const LLMS_SECTIONS = [
  { id: 'core', vi: 'Trang chính', en: 'Core pages', test: (s) => s.length === 0 || /^(about-us|contact-us|dang-ky-hoan-phi|rebate-signup|register-rebate|vip|partner|forex|crypto|copy-trading|chuong-trinh-gioi-thieu|refer-a-friend|referral-program|cong-dong|community)$/.test(s[0]) && s.length === 1 },
  { id: 'brokers', vi: 'Sàn forex (hoàn phí)', en: 'Forex brokers (rebates)', test: (s) => s[0] === 'broker' },
  { id: 'exchanges', vi: 'Sàn crypto (hoàn phí)', en: 'Crypto exchanges (rebates)', test: (s) => s[0] === 'exchange' },
  { id: 'compare', vi: 'So sánh', en: 'Comparisons', test: (s) => /^(so-sanh|compare)/.test(s[0]) || /-vs-/.test(s.join('/')) },
  { id: 'tools', vi: 'Công cụ', en: 'Tools', test: (s) => s[0] === 'tools' },
  { id: 'library', vi: 'Thư viện', en: 'Library', test: (s) => s[0] === 'library' },
  { id: 'promos', vi: 'Khuyến mãi & sự kiện', en: 'Promotions & events', test: (s) => /^(bonus|lamboea|exness-turbo|okx-bot|xm-lucky-draw|su-kien-san|broker-events)$/.test(s[0]) },
  { id: 'blog-hubs', vi: 'Chuyên mục blog', en: 'Blog categories', test: (s) => s[0] === 'blog' || s[0] === 'author' },
  { id: 'policies', vi: 'Chính sách', en: 'Policies', optional: true, test: (s) => /^(privacy-policy|term-of-service|risk-disclaimer|chinh-sach-cookie|cookie-policy|brand-assets|media-kit)$/.test(s[0]) },
  { id: 'articles', vi: 'Bài viết & hướng dẫn', en: 'Articles & guides', optional: true, test: () => true },
];

export function sectionFor(path, sections = LLMS_SECTIONS) {
  const segs = String(path).split('/').filter(Boolean).slice(1);
  return sections.find((s) => s.test(segs)) || sections[sections.length - 1];
}

/**
 * Build llms.txt (llmstxt.org format).
 * opts: { routes:[{path,lang}], meta: Map|object path -> {title, description}, langs:['vi','en'],
 *         site:{ name, summary:{vi,en}, about:{vi,en} }, origin, twins=true, maxPerSection=12, includeIndexes=false }
 * Pages without metadata or marked noindex are skipped.
 */
export function buildLlmsTxt(opts) {
  const { routes = [], langs = ['vi', 'en'], origin = ORIGIN, twins = true, maxPerSection = 12, sections = LLMS_SECTIONS, includeIndexes = false } = opts;
  const site = { ...SITE, ...(opts.site || {}) };
  const get = (p) => (opts.meta instanceof Map ? opts.meta.get(p) : opts.meta?.[p]);
  const primary = langs[0];
  const out = [`# ${site.name}`, ''];
  if (site.summary) out.push(`> ${site.summary[primary] || site.summary.en || ''}`, '');
  for (const l of langs) if (site.about?.[l]) out.push(site.about[l], '');
  if (twins) out.push(primary === 'vi'
    ? 'Các liên kết .md trong mục lục dẫn tới bản Markdown của những trang được chọn. Số liệu hoàn phí lấy từ bảng công khai trên từng trang sàn.'
    : 'The .md links in this index lead to Markdown versions of selected pages. Rebate figures come from the public rate tables on the broker pages.', '');
  if (includeIndexes) {
    out.push(primary === 'vi' ? '## Mục lục và nguồn đối chiếu' : '## Indexes and comparison sources', '');
    for (const l of langs) {
      out.push(`- [Sitemap (${l.toUpperCase()})](${origin}/sitemap-${l}.xml)`);
      out.push(`- [${l === 'vi' ? 'Nguồn so sánh' : 'Comparison hub'}](${geoHubIndex(l === 'vi' ? 'vi' : 'en')})`); // the comparison hub exists in vi and en only
    }
    out.push(`- [${primary === 'vi' ? 'Tập hợp Markdown mở rộng' : 'Extended Markdown collection'}](${origin}/llms-full.txt)`, '');
  }
  const optional = [];
  for (const lang of langs) {
    for (const sec of sections) {
      const items = routes.filter((r) => r.lang === lang && sectionFor(r.path, sections) === sec)
        .map((r) => ({ r, m: get(r.path) })).filter(({ r, m }) => m && m.title && !isPaginated(r.path) && !isBulk(r.path) && !/noindex/i.test(m.robots || ''))
        .sort((a, b) => Number(b.r.path === trLang(BACKCOM_EXPLAINER, lang)) - Number(a.r.path === trLang(BACKCOM_EXPLAINER, lang))
          || a.r.path.split('/').length - b.r.path.split('/').length || a.r.path.localeCompare(b.r.path));
      if (!items.length || maxPerSection === 0) continue;
      // Optional sections list titles only, to keep llms.txt short enough for one context window.
      const lines = items.slice(0, maxPerSection).map(({ r, m }) => `- [${linkText(m.title)}](${origin}${twins ? twinUrl(r.path) : r.path})${m.description && !sec.optional ? `: ${m.description.replace(/\s+/g, ' ').trim()}` : ''}`);
      const block = [`## ${sec[lang] || sec.en} (${lang.toUpperCase()})`, '', ...lines, ''];
      (sec.optional ? optional : out).push(...block);
    }
  }
  if (optional.length) {
    // llmstxt.org: an "Optional" section holds links that can be skipped for a shorter context.
    out.push('## Optional', '');
    for (const l of optional) if (l.startsWith('- ')) out.push(l);
    out.push('');
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/**
 * llms-full.txt: the llms.txt header followed by the full Markdown twins, in section order.
 * twins: Map|object path -> markdown. maxBytes caps the output (articles are cut first because they come last).
 */
export function buildLlmsFullTxt(opts) {
  const { routes = [], langs = ['vi', 'en'], maxBytes = 8 * 1024 * 1024, sections = LLMS_SECTIONS } = opts;
  const get = (p) => (opts.twins instanceof Map ? opts.twins.get(p) : opts.twins?.[p]);
  const head = buildLlmsTxt({ ...opts, maxPerSection: 0 }).split('\n## ')[0].trim();
  const parts = [head, ''];
  let size = Buffer.byteLength(head);
  let skipped = 0;
  // Core sections of every language first, optional ones (policies, articles) last, so the size cap only ever cuts articles.
  const passes = [sections.filter((s) => !s.optional), sections.filter((s) => s.optional)];
  for (const pass of passes) for (const lang of langs) for (const sec of pass) for (const r of routes.filter((x) => x.lang === lang && sectionFor(x.path, sections) === sec)) {
    if (isBulk(r.path)) continue;
    const md = get(r.path);
    if (!md) continue;
    const chunk = `\n\n<!-- ${r.path} -->\n\n` + md.trim();
    const n = Buffer.byteLength(chunk);
    if (size + n > maxBytes) { skipped++; continue; }
    parts.push(chunk); size += n;
  }
  if (skipped) parts.push(`\n\n<!-- ${skipped} page(s) omitted for size; see the sitemaps for all canonical URLs -->`);
  return parts.join('').trim() + '\n';
}

// ---------------------------------------------------------------- CLI (post-build)
// node src/lib/geo.mjs [distDir] [--style=md|index] [--no-llms] [--only=/vi/broker] [--sitemaps] [--robots[=disallow-training]]
// Generates Markdown twins for every indexable built page, then llms.txt, llms-full.txt, {lang}/llms.txt.
// --sitemaps also writes sitemap.xml (index) + sitemap-vi.xml + sitemap-en.xml from the BUILT pages: indexable only,
//   real lastmod (article:modified_time / JSON-LD dateModified, never the build date), hreflang alternates, og:image.
// --robots writes robots.txt with the SPEC.md AI-crawler policy (seo.mjs robotsTxt()).
// Both are opt-in because public/robots.txt and the system/sitemap.mjs module belong to T0 (see docs/seo/INTEGRATION.md).
async function cli() {
  const { readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync, rmSync } = await import('node:fs');
  const { join, dirname, relative } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const seo = await import('./seo.mjs');
  const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const args = process.argv.slice(2);
  const dist = args.find((a) => !a.startsWith('--')) || join(root, 'dist');
  const style = (args.find((a) => a.startsWith('--style=')) || '--style=md').slice(8);
  const only = (args.find((a) => a.startsWith('--only=')) || '').slice(7);
  const robotsArg = args.find((a) => a.startsWith('--robots'));
  const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : n === 'index.html' ? [p] : []; });
  if (!existsSync(dist)) { console.error(`no ${dist}; run node build.mjs first`); process.exit(1); }
  const meta = new Map(), twins = new Map();
  let n = 0, skipped = 0, stubs = 0;
  for (const f of walk(dist)) {
    const rel = '/' + relative(dist, dirname(f)).replace(/\\/g, '/');
    if (rel.startsWith('/assets') || isPaginated(rel) || (only && !rel.includes(only))) continue;
    // supported-brokers safety net (src/config/brokers.mjs): a stale page of a hidden broker / exchange (left by a partial
    // build) gets no twin and never reaches llms or the sitemaps; its old twin is removed
    if (isHiddenPath(rel)) { rmSync(join(dist, twinUrl(rel, style)), { force: true }); skipped++; continue; }
    const raw = readFileSync(f, 'utf8');
    if (isStub(raw)) { stubs++; continue; } // redirect stub of a language without this page: no twin, not in llms / sitemaps
    const t = twinFromHtml(raw);
    if (!t) { skipped++; continue; }
    // pages canonicalised to another URL (e.g. library article readers → blog article) must not overwrite that URL's twin
    if (t.url && t.url.replace(/\/$/, '') !== rel.replace(/\/$/, '') && rel !== '/') { skipped++; continue; }
    const path = t.url || rel;
    if (isHiddenPath(path)) { skipped++; continue; }
    for (const [l, h] of Object.entries(t.meta.alternates || {})) if (isHiddenPath(h)) delete t.meta.alternates[l];
    meta.set(path, { title: t.meta.title, description: t.meta.description, robots: t.meta.robots, lang: t.meta.lang, updated: t.meta.updated || t.meta.published, alternates: t.meta.alternates, image: t.meta.image });
    twins.set(path, t.md);
    const out = join(dist, twinUrl(path, style));
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, t.md);
    n++;
  }
  console.log(`geo: ${n} markdown twin(s) written, ${skipped} noindex page(s) skipped, ${stubs} language stub(s) ignored`);
  if (args.includes('--no-llms') || only) return;
  const routesFile = join(root, 'docs', 'routes.json');
  const routes = (existsSync(routesFile) ? JSON.parse(readFileSync(routesFile, 'utf8')) : []).filter((r) => !isHiddenPath(r.path));
  // Built pages that are not in routes.json (chart, library books/chapters, AI hub) are appended so they get indexed too.
  const known = new Set(routes.map((r) => r.path));
  for (const [p, m] of meta) if (!known.has(p)) routes.push({ path: p, lang: m.lang || p.split('/')[1] });
  const site = SITE;
  const write = (p, s) => { if (existsSync(join(root, 'public', relative(dist, p)))) console.warn(`geo: overwriting ${relative(dist, p).replace(/\\/g, '/')} that came from public/ (see docs/seo/INTEGRATION.md)`); writeFileSync(p, s); };
  const includeIndexes = args.includes('--sitemaps');
  write(join(dist, 'llms.txt'), buildLlmsTxt({ routes, meta, site, includeIndexes }));
  write(join(dist, 'llms-full.txt'), buildLlmsFullTxt({ routes, meta, twins, site }));
  // languages that have at least one indexed page (vi and en always; the others as their translated data arrives)
  const pageLangs = SITE_LANGS.filter((l) => l === 'vi' || l === 'en' || [...meta].some(([p, m]) => (m.lang || p.split('/')[1]) === l && !/noindex/i.test(m.robots || '')));
  for (const l of pageLangs) {
    mkdirSync(join(dist, l), { recursive: true });
    writeFileSync(join(dist, l, 'llms.txt'), buildLlmsTxt({ routes, meta, site, langs: [l], includeIndexes }));
  }
  console.log(`geo: llms.txt, llms-full.txt, ${pageLangs.map((l) => l + '/llms.txt').join(', ')} written (${meta.size} indexed pages)`);
  if (args.includes('--sitemaps')) {
    const files = [];
    for (const l of pageLangs) {
      const entries = [...meta].filter(([p, m]) => (m.lang || p.split('/')[1]) === l && !/noindex/i.test(m.robots || ''))
        .sort(([a], [b]) => a.split('/').length - b.split('/').length || a.localeCompare(b))
        .map(([p, m]) => ({ loc: p, lastmod: m.updated || undefined, alternates: m.alternates, images: m.image ? [m.image] : [] }));
      write(join(dist, `sitemap-${l}.xml`), seo.sitemapXml(entries));
      const dates = entries.map((e) => e.lastmod).filter(Boolean).sort();
      files.push({ loc: `/sitemap-${l}.xml`, lastmod: dates.length ? String(dates[dates.length - 1]).slice(0, 10) : undefined });
    }
    write(join(dist, 'sitemap.xml'), seo.sitemapIndexXml(files));
    console.log(`geo: sitemap.xml, ${pageLangs.map((l) => `sitemap-${l}.xml`).join(', ')} written`);
  }
  if (robotsArg) {
    write(join(dist, 'robots.txt'), seo.robotsTxt({ training: /disallow/.test(robotsArg) ? 'disallow' : 'allow', disallow: ['/api/', '/styleguide'], sitemaps: ['/sitemap.xml'] }));
    console.log('geo: robots.txt written');
  }
}

const invokedPath = typeof process !== 'undefined' && process.argv[1] ? process.argv[1].replace(/\\/g, '/') : '';
if (invokedPath && /(^|\/)src\/lib\/geo\.mjs$/.test(invokedPath) && decodeURIComponent(import.meta.url).endsWith(invokedPath.replace(/^[A-Za-z]:/, '').replace(/^\.?\//, ''))) {
  cli().catch((e) => { console.error(e); process.exit(1); });
}
