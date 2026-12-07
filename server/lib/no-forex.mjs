// Owner rule (2026-12-07): the word "forex" is not shown anywhere; the wording is "CFD" (docs/DECISIONS.md).
// Only words people read are changed. URLs, slugs, file names, identifiers, enum values and CSS classes keep their
// spelling, so links and code keep working. Used by scripts/brand/no-forex.mjs (final pass over the built site) and by
// the server for the messages it sends.

// a standalone word: not part of an identifier, path, slug, query string, e-mail or domain
const BEFORE = '(?<![A-Za-z0-9_\\-./#=?&$@\\\\])';
const AFTER = '(?![A-Za-z0-9_\\-=/@]|\\.[A-Za-z0-9]|:[A-Za-z0-9])';
const word = (src, flags = 'g') => new RegExp(BEFORE + src + AFTER, flags);
const FX = '(?:Forex|FOREX|forex)';

const PHRASES = [
  [new RegExp(`\\s*\\(\\s*${FX}\\s*\\)`, 'g'), ''],                              // "ngoại hối (Forex)" → "ngoại hối"
  [word(`${FX}, viết tắt của [Ff]oreign [Ee]xchange,?`), 'Ngoại hối (Foreign Exchange),'],
  [word(`${FX}, short for [Ff]oreign [Ee]xchange,?`), 'Foreign exchange,'],
  [word(`${FX} Factory`), 'FairEconomy'],                                        // the calendar feed's publisher
  [word(`${FX}(?:\\s*(?:&amp;|&|/|,)\\s*|\\s+(?:và|and)\\s+)CFD(s?)`), 'CFD$1'], // "Forex & CFD" → "CFD"
  [word(`CFD(s?)(?:\\s*(?:&amp;|&|/)\\s*|\\s+(?:và|and)\\s+)${FX}`), 'CFD$1'],
  [word(`CFD ${FX}`), 'CFD'],
  [word(`${FX} CFD(s?)`), 'CFD$1'],
  [word(`([Cc])ặp ${FX}`), '$1ặp tiền'],
  [word(`${FX} pair(s?)`), 'currency pair$1'],
  [word(`(vàng và|gold and) ${FX}`), (m, a) => (a === 'vàng và' ? 'vàng và tiền tệ' : 'gold and currency')],
];
const ONE = word(FX);
export const HAS_WORD = word(FX, '');

/** Replace the word in a piece of readable text. */
export function cleanText(s) {
  if (typeof s !== 'string' || !/forex/i.test(s)) return s;
  let out = s;
  for (const [re, to] of PHRASES) out = out.replace(re, to);
  return out.replace(ONE, 'CFD').replace(/\bCFD(?: CFD)+\b/g, 'CFD').replace(/\bCFD\s+(?:and|or|và|hay|&amp;|&)\s+CFD(s?)\b/g, 'CFD$1');
}

// JSON keys whose one-word values are codes the pages compare against, never labels
const CODE_KEY = /^(?:id|type|kind|broker_type|market|slug|key|value|code|group|cat|category_key|href|url|src)$/i;
export function cleanJson(v, key = '') {
  if (typeof v === 'string') {
    if (/^(?:https?:|\/)/.test(v)) return v;
    if (/^forex$/i.test(v) && (CODE_KEY.test(key) || v === 'forex')) return v;
    return /<[a-z][^>]*>/i.test(v) ? cleanHtml(v) : cleanText(v);
  }
  if (Array.isArray(v)) return v.map((x) => cleanJson(x, key));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cleanJson(x, k)]));
  return v;
}

const ATTR = /(\s(?:alt|title|aria-label|placeholder|content|data-l|label|summary)\s*=\s*)("([^"]*)"|'([^']*)')/gi;
const cleanTag = (tag) => tag.replace(ATTR, (m, head, q, d, s) => `${head}${q[0]}${cleanText(d ?? s ?? '')}${q[0]}`);

/** HTML (or SVG): text between tags, readable attributes and inline JSON; scripts through cleanJs; styles untouched. */
export function cleanHtml(html) {
  if (!/forex/i.test(html)) return html;
  const parts = html.split(/(<script\b[^>]*>[\s\S]*?<\/script\s*>|<style\b[^>]*>[\s\S]*?<\/style\s*>|<!--[\s\S]*?-->|<[^>"']*(?:(?:"[^"]*"|'[^']*')[^>"']*)*>)/i);
  return parts.map((p, i) => {
    if (i % 2 === 0) return cleanText(p);
    if (/^<!--/.test(p) || /^<style/i.test(p)) return p;
    const sc = /^(<script\b[^>]*>)([\s\S]*?)(<\/script\s*>)$/i.exec(p);
    if (!sc) return cleanTag(p);
    const [, open, body, close] = sc;
    if (/type\s*=\s*["']?application\/(?:ld\+)?json/i.test(open)) {
      try { return open + JSON.stringify(cleanJson(JSON.parse(body))).replace(/</g, '\\u003c') + close; } catch { return p; }
    }
    return open + cleanJs(body) + close;
  }).join('');
}

// inside a script string: keep class="…", data-*="…", id="…" values as they are
const KEEP_IN_STRING = /((?:class|id|name|value|for|data-[a-z-]+)\s*=\s*(?:\\?"[^"\\]*\\?"|\\?'[^'\\]*\\?'))/i;
// a quoted lowercase 'forex' inside a longer string is a value (a query, a selector, a payload), never wording
const KEEP_VALUE = /(\\?['"]forex\\?['"])/;
const cleanLiteral = (s) => {
  // 'forex' / 'forex.' / 'forex:' alone are enum values and key prefixes; queries are never wording
  if (/^forex[.:_]?$/.test(s) || !/forex/i.test(s) || /\b(?:SELECT|WHERE|UPDATE|INSERT INTO|DELETE FROM)\b/.test(s)) return s;
  return s.split(KEEP_IN_STRING).map((p, i) => (i % 2 ? p : p.split(KEEP_VALUE).map((q, j) => (j % 2 ? q : cleanText(q))).join(''))).join('');
};

/** JavaScript: only the contents of string and template literals change; code, comments and regexes stay. */
export function cleanJs(src) {
  if (!/forex/i.test(src)) return src;
  let out = '', i = 0, last = '';   // last: previous significant character, to tell a regex from a division
  const n = src.length, braces = [];
  const template = () => {
    // from just after ` or } up to the next ` or ${
    let j = i;
    while (j < n && src[j] !== '`' && !(src[j] === '$' && src[j + 1] === '{')) j += src[j] === '\\' ? 2 : 1;
    out += cleanLiteral(src.slice(i, j));
    if (src[j] === '`') { out += '`'; i = j + 1; last = '`'; } else { out += '${'; i = j + 2; braces.push('t'); last = '{'; }
  };
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { const j = src.indexOf('\n', i); const e = j < 0 ? n : j; out += src.slice(i, e); i = e; continue; }
    if (c === '/' && d === '*') { const j = src.indexOf('*/', i + 2); const e = j < 0 ? n : j + 2; out += src.slice(i, e); i = e; continue; }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
      out += c + cleanLiteral(src.slice(i + 1, j)) + (src[j] ?? ''); i = j + 1; last = c; continue;
    }
    if (c === '`') { out += '`'; i++; template(); continue; }
    if (c === '/' && (!last || /[(,=:[!&|?{};+\-*%<>~^]/.test(last) || /(?:\breturn|\btypeof|\bcase)\s*$/.test(out))) {
      let j = i + 1, inClass = false;
      while (j < n && src[j] !== '\n' && (inClass || src[j] !== '/')) { if (src[j] === '\\') j++; else if (src[j] === '[') inClass = true; else if (src[j] === ']') inClass = false; j++; }
      out += src.slice(i, j + 1); i = j + 1; last = '/'; continue;
    }
    if (c === '{') braces.push('{');
    if (c === '}' && braces.pop() === 't') { out += '}'; i++; template(); continue; }
    out += c; i++;
    if (!/\s/.test(c)) last = /[A-Za-z0-9_$)\]]/.test(c) ? 'a' : c;
  }
  return out;
}
