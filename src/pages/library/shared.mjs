// T7-reader-app shared helpers + i18n. build.mjs imports every .mjs under src/pages, so this module
// also exports a no-op default (returns no pages).
export default async function noPages() { return []; }
import { uiTree, tpl, uiStr } from '../../lib/ui-tree.mjs';
import { langView } from '../../lib/i18n.mjs';

const svg = (d, extra = '') => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;
export const ICON = {
  back: svg('<path d="m15 18-6-6 6-6"/>'),
  chevL: svg('<path d="m15 18-6-6 6-6"/>'),
  chevR: svg('<path d="m9 18 6-6-6-6"/>'),
  list: svg('<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  bookmark: svg('<path d="M6 3h12v18l-6-4.5L6 21z"/>'),
  type: svg('<path d="M3 19 8 5l5 14M4.8 14h6.4M15 19l3-8 3 8M15.9 16.6h4.2"/>'),
  focus: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  close: svg('<path d="M18 6 6 18M6 6l12 12"/>'),
  book: svg('<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 19.5V21.5M8 7h8M8 11h6"/>'),
  article: svg('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  star: svg('<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z"/>'),
  tag: svg('<path d="M20 13 13 20l-9-9V4h7z"/><circle cx="8.5" cy="8.5" r="1"/>'),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>'),
  highlight: svg('<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>'),
  note: svg('<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>'),
  copy: svg('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>'),
  trash: svg('<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>'),
  alignLeft: svg('<path d="M3 6h18M3 10h12M3 14h18M3 18h12"/>'),
  alignJustify: svg('<path d="M3 6h18M3 10h18M3 14h18M3 18h18"/>'),
  home: svg('<path d="m3 11 9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>'),
  mail: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
  globe: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
  archive: svg('<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11h14V8M10 12h4"/>'),
  bookOpen: svg('<path d="M2 5h6a4 4 0 0 1 4 4v11a3 3 0 0 0-3-3H2zM22 5h-6a4 4 0 0 0-4 4v11a3 3 0 0 1 3-3h7z"/>'),
  logo: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19V5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z"/><path d="M8 7h7M8 11h5"/><path d="m14 21 2-2 2 2"/></svg>',
};

// Number / date NUMBER formats are structure (vi-VN, dd.mm.yyyy for Vietnamese; every other language uses the English format).
// The wording ("giờ" / "h", month names, date order) is in the dictionary: T[lang].fmt.*.
export const fmtNum = (n, lang) => new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-US').format(n);
export function fmtDuration(min, lang) {
  min = Math.max(1, Math.round(min));
  const h = Math.floor(min / 60), m = min % 60;
  const f = T[lang].fmt;
  return h ? (m ? tpl(f.hourMin, { h, m }) : tpl(f.hour, { h })) : tpl(f.min, { m });
}
export function fmtDate(iso, lang) {
  const d = new Date(String(iso).slice(0, 10) + 'T00:00:00Z');
  if (isNaN(d)) return String(iso);
  if (lang === 'vi') return `${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.${d.getUTCFullYear()}`;
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
}
// lowercase + strip diacritics (đ → d) for client-side search
export const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
export const stripHtml = (h) => String(h || '')
  .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<\/(p|li|h[1-6]|blockquote|tr|div|figcaption)>/gi, '\n')
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<[^>]+>/g, '')
  .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e.toLowerCase()] ?? m))
  .replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();

// ---------- reading-hub helpers (behaviour of the reference hub, rebuilt) ----------
/** Month label used in the archive tree: VI "Th11", EN "Nov" (dictionary library.fmt.months.0-11). */
export const monthLabel = (m, lang) => T[lang].fmt.months[+m - 1];
/** Month + year ("Th11 2026" / "Nov 2026"), word order from library.fmt.monthYear. */
export const monthYear = (m, y, lang) => tpl(T[lang].fmt.monthYear, { m: monthLabel(m, lang), y });
/** Card date: VI "28 Th10 2026", EN "28 Oct 2026" (order from library.fmt.hubDate). */
export function hubDate(iso, lang) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  return tpl(T[lang].fmt.hubDate, { d: +m[3], m: monthLabel(m[2], lang), y: m[1] });
}
/** Card excerpt: plain text, first 180 characters, "…" when cut (reference rule). */
export function excerpt(text, max = 180) {
  const t = stripHtml(text).replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max) + '…' : t;
}
/**
 * Pager items for page `page` of `total` (reference rule): current page, next page, "…" when pages are skipped,
 * last page, then "next ›". No "previous" link and no first page after page 1.
 * Returns [{ type: 'cur'|'page'|'dots'|'next', n }].
 */
export function pagerItems(page, total) {
  const out = [];
  if (total <= 1) return out;
  out.push({ type: 'cur', n: page });
  if (page + 1 <= total) out.push({ type: 'page', n: page + 1 });
  if (page + 2 < total) out.push({ type: 'dots' });
  if (total > page + 1) out.push({ type: 'page', n: total });
  if (page < total) out.push({ type: 'next', n: page + 1 });
  return out;
}

// ---------- UI text ----------
// Every wording lives in src/data/<code>/ui-misc-library.json (prefix "library."): vi and en are complete, any other language code
// overlays its own file and gets English for every key it lacks (uiTree) - an unknown code never throws.
// Function-valued entries of the old tables are templates there ("Topic: {l}"), filled by the wrappers below.
// Kept in code on purpose: the language-switch endonyms (EN / VI) and the labels of the Vietnamese editorial summary (VI_SUMMARY:
// shown only on the Vietnamese pages, next to the Vietnamese texts they introduce).
const GUT = (b) => `https://www.gutenberg.org/ebooks/${b.source.ebook}`;
export const LIB_DICT = 'ui-misc-library.json';
/** one string of the library dictionary ('' when unknown): libStr(lang, 'other'), libStr(lang, 'cat.memoir'). */
export const libStr = (lang, key, vars) => uiStr(lang, 'library.' + key, vars, LIB_DICT);
const SWITCH = { vi: { langSw: 'EN', langTitle: 'English' }, other: { langSw: 'VI', langTitle: 'Tiếng Việt' } };
const VI_SUMMARY = {
  viBadge: 'Tóm tắt của BackComTrader', viIntroH: 'Giới thiệu của BackComTrader (tiếng Việt)', viChapterH: 'Chương này nói về',
  viNote: 'Phần giới thiệu và tóm tắt tiếng Việt do BackComTrader biên soạn để hỗ trợ người đọc, không phải bản dịch của nguyên tác. Văn bản gốc tiếng Anh nằm ngay bên dưới.',
};
function buildT(lang) {
  const d = uiTree(lang, 'library', LIB_DICT); const h = d.hub; const r = d.reader;
  return {
    ...d,
    hub: {
      ...h, ...VI_SUMMARY, ...(lang === 'vi' ? SWITCH.vi : SWITCH.other),
      pageN: (n) => tpl(h.pageN, { n }), tagH: (l) => tpl(h.tagH, { l }), archH: (x) => tpl(h.archH, { x }), archTitle: (x) => tpl(h.archTitle, { x }),
      listDesc: (h1, n) => tpl(h.listDesc, { h1, n, name: h.name }),
    },
    chaptersN: (n) => tpl(d.chaptersN, { n }), wordsN: (n) => tpl(d.wordsN, { n }),
    coverOf: (t) => tpl(d.coverOf, { t }),
    gutenbergAttr: (b) => tpl(d.gutenbergAttr, { url: GUT(b), ebook: b.source.ebook, title: b.title, author: b.author, year: b.year }),
    bookTitle: (b) => tpl(d.bookTitle, { title: b.title, author: b.author, year: b.year }),
    reader: {
      ...r,
      chapterOf: (n, total) => tpl(r.chapterOf, { n, total }),
      attribBook: (b) => tpl(r.attribBook, { url: GUT(b), ebook: b.source.ebook, licHref: `/${lang}/library/${b.slug}#lic-t` }),
      attribPost: (p) => tpl(r.attribPost, { url: p.url, title: p.title }),
    },
  };
}
/** T[lang] for any language code (memoised); read it with tr(T, lang) or T[lang]. */
export const T = langView(buildT, 'library');
