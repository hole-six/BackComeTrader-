/* BackComTrader — tiny, safe Markdown for the indicator library texts (app /chi-bao, public /vi/chi-bao, admin preview).
 * Pure ES module, no DOM: the build (src/pages/indicators/index.mjs) imports it too.
 * Everything is HTML-escaped first; only this subset becomes markup:
 *   ## / ### headings · - or * bullets · 1. numbered lists · > callout · --- rule · **bold** · *italic* / _italic_
 *   `code` · [text](https://… or /path) · ![alt](https://… or /api/storage-file/… or /assets/…) on its own line or inline
 * Links to other sites open in a new tab (rel=noopener nofollow). javascript:, data: and protocol-relative URLs are dropped.
 */
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);

/** A URL we are willing to put in href/src (already HTML-escaped text in, so & is &amp;). */
function safeUrl(u, img) {
  const s = String(u || '').trim();
  if (/^https:\/\/[^\s"'<>]+$/i.test(s)) return s;
  if (img) return /^\/(?:api\/storage-file|assets)\/[^\s"'<>]*$/.test(s) ? s : null;
  return /^\/(?!\/)[^\s"'<>]*$/.test(s) || /^#[\w-]+$/.test(s) ? s : null;
}

/** Inline markup on one escaped line. */
export function inline(text) {
  const codes = [];
  let s = escHtml(text).replace(/`([^`]+)`/g, (m, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, u) => {
    const url = safeUrl(u, true);
    return url ? `<img src="${url}" alt="${alt}" loading="lazy" decoding="async">` : alt;
  });
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => {
    const url = safeUrl(u, false);
    if (!url) return t;
    const ext = /^https:/i.test(url);
    return `<a href="${url}"${ext ? ' target="_blank" rel="noopener nofollow"' : ''}>${t}</a>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\s][^*]*?)\*(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>')
    .replace(/(^|[\s(])_([^_\s][^_]*?)_(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>');
  return s.replace(/\u0000(\d+)\u0000/g, (m, i) => `<code>${codes[Number(i)]}</code>`);
}

/** Markdown subset -> HTML. `h` = level of the top heading (## becomes <h{h}>). */
export function renderMd(src, { h = 3 } = {}) {
  const lines = String(src || '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let para = [];
  let list = null; // { tag, items: [] }
  let quote = [];
  const flushPara = () => { if (para.length) { out.push(`<p>${para.map(inline).join('<br>')}</p>`); para = []; } };
  const flushList = () => { if (list) { out.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.tag}>`); list = null; } };
  const flushQuote = () => { if (quote.length) { out.push(`<blockquote>${renderMd(quote.join('\n'), { h })}</blockquote>`); quote = []; } };
  const flush = () => { flushPara(); flushList(); flushQuote(); };
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '');
    let m;
    if (/^\s*>/.test(line)) { flushPara(); flushList(); quote.push(line.replace(/^\s*>\s?/, '')); continue; }
    flushQuote();
    if (!line.trim()) { flushPara(); flushList(); continue; }
    if ((m = /^(#{1,4})\s+(.+)$/.exec(line))) {
      flush();
      const level = Math.min(6, h + Math.max(0, m[1].length - 2));
      out.push(`<h${level}>${inline(m[2])}</h${level}>`);
      continue;
    }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { flush(); out.push('<hr>'); continue; }
    if ((m = /^\s*[-*•]\s+(.+)$/.exec(line))) {
      flushPara();
      if (!list || list.tag !== 'ul') { flushList(); list = { tag: 'ul', items: [] }; }
      list.items.push(m[1]);
      continue;
    }
    if ((m = /^\s*\d{1,3}[.)]\s+(.+)$/.exec(line))) {
      flushPara();
      if (!list || list.tag !== 'ol') { flushList(); list = { tag: 'ol', items: [] }; }
      list.items.push(m[1]);
      continue;
    }
    if (list && /^\s{2,}\S/.test(raw)) { list.items[list.items.length - 1] += ' ' + line.trim(); continue; }
    flushList();
    para.push(line.trim());
  }
  flush();
  return out.join('\n');
}

/** Plain text (meta descriptions, search): markup removed. */
export function plainMd(src) {
  return String(src || '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`>#]/g, '').replace(/\s+/g, ' ').trim();
}
