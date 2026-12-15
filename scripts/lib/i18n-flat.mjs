// Shared helpers of the flat-dictionary i18n tools (scripts/i18n-export-promos.mjs, scripts/i18n-check-flat.mjs).
// A "flat dictionary" is { "<file>:<path.to.value>": "text" }. The path walks a JSON tree: object keys and array indexes joined with "."
// (so no key of the walked data may contain "." or ":"; the exporter throws on one).

/** last path segment that is not an array index ("items.2.q" -> "q") */
export const leafName = (segs) => { for (let i = segs.length - 1; i >= 0; i--) if (!/^\d+$/.test(segs[i])) return segs[i]; return ''; };

/** leaf names whose value is structure (ids, css, svg, urls, flags), never copy */
export const STRUCT_LEAVES = new Set([
  'href', 'appHref', 'brokerHref', 'src', 'srcSet', 'srcset', 'icon', 'luxIcon', 'noIcon', 'arrow', 'logo', 'img', 'crop', 'id', 'kind', 'cls', 'rangeCls',
  'raw', 'tone', 'type', 'fresh', 'have', 'medals', 'code', 'slug', 'og', 'robots', 'source', 'snapshotAt', 'published', 'fetched', 'locale',
]);
// brand-only strings that are pieces of a heading (h1.a "Lambo" + h1.b "EA")
const BRAND_ONLY = /^(Lambo|EA)$/;

/**
 * Is the string at this path text a translator has to produce?
 * No for structure (STRUCT_LEAVES), urls / paths / anchors, numbers and number-like values ("01", "$8.66", "+5% → +4%", "v1.1.0", "=" ),
 */
export function isTranslatable(segs, value) {
  if (typeof value !== 'string') return false;
  const s = value.trim();
  if (!s) return false;
  if (STRUCT_LEAVES.has(leafName(segs))) return false;
  if (/^(https?:)?\/\/\S+$/.test(s) || /^(\/|#|mailto:|tel:)\S*$/.test(s)) return false; // url, path, anchor
  if (!/\p{L}/u.test(s)) return false; // no letter at all: numbers, symbols, "=", "+5% → +4%"
  if (/^v?\d+(\.\d+)+$/.test(s)) return false; // version
  if (/^\d{4}-\d{2}-\d{2}(T[\d:.+Z-]+)?$/.test(s)) return false; // ISO date
  if (/^--[\w-]+:/.test(s)) return false; // css custom properties
  if (!/\s/.test(s) && /[A-Za-z]/.test(s) && /\d/.test(s) && /^[\w-]+$/.test(s) && !/^\d/.test(s) && s.length > 6) return false; // opaque id (YouTube id ...)
  if (BRAND_ONLY.test(s)) return false;
  return true;
}

/** Walk a JSON value, calling fn(segs, string) for every string leaf. Throws when an object key contains "." or ":". */
export function walkStrings(node, fn, segs = []) {
  if (typeof node === 'string') return fn(segs, node);
  if (Array.isArray(node)) node.forEach((x, i) => walkStrings(x, fn, [...segs, String(i)]));
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (/[.:]/.test(k) && !k.startsWith('/')) throw new Error(`key "${k}" at ${segs.join('.')} contains "." or ":"`);
      walkStrings(v, fn, [...segs, k]);
    }
  }
}

/** { "<prefix>:<path>": text } of every translatable leaf of `node` (path relative to node, appended to `segs`). */
export function collect(node, file, segs, out, filter = isTranslatable) {
  walkStrings(node, (p, v) => { if (filter(p, v)) out[`${file}:${p.join('.')}`] = v; }, segs);
  return out;
}

// ---- checker pieces (generic: promos-ui.json, promos-lucky-draw.html, nested tools JSON) ----
export const BRANDS = ['BackComTrader', 'BackCom', 'Backcom.io', 'Exness', 'XM', 'Vantage', 'MetaTrader', 'Telegram', 'WhatsApp', 'Zalo', 'Binance', 'OKX', 'Bybit', 'MT4', 'MT5', 'USDT', 'TRC20', 'BEP20', 'LamboEA', 'BACKCOMTRADER', 'bc1000'];
const TEXT_ATTR_RE = /\s(alt|title|aria-label|placeholder|data-title|data-yt-title)="[^"]*"/g;
/** HTML tags of a string with text attributes stripped and internal /<lang>/ links normalised to /en/ (the skeleton translators must keep) */
export const tags = (s, lang) => (s.match(/<\/?[a-zA-Z][^>]*>/g) || []).map((t) => t
  .replace(TEXT_ATTR_RE, '')
  .replace(new RegExp(`(href|src|action)="/${lang}(?=[/"?#])`, 'g'), '$1="/en')
  .replace(/\s+/g, ' ').trim());
export const placeholders = (s) => (s.match(/\{\{\s*[\w.]+\s*\}\}|\{[\w.]+\}|%[sd]/g) || []).map((x) => x.replace(/\s+/g, '')).sort();
export const words = (s) => s.replace(/<[^>]*>/g, ' ').split(/\s+/).filter((w) => /\p{L}/u.test(w)).length;
export const numbers = (s) => (s.replace(/<[^>]*>/g, ' ').replace(/&[#\w]+;/g, ' ').replace(/\{[^}]*\}/g, ' ').match(/\d+(?:[.,]\d+)*/g) || []);
// A brand must appear as its own Latin word: no ASCII letter/digit directly before or after it. Non-Latin letters next to it are fine
// (Korean particles "BackComTrader는", Hindi/Arabic prefixes, Japanese kana), they do not change the brand's spelling.
export const hasBrand = (text, b) => new RegExp(`(^|[^A-Za-z0-9])${b.replace(/[.]/g, '\\.')}([^A-Za-z0-9]|$)`).test(text);
