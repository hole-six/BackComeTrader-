// Supported brokers filter for article HTML (docs/DECISIONS.md "Supported brokers", owner 2026-12-02; switch:
// src/config/brokers.mjs SUPPORTED). Articles stay as general information, but every widget or CTA in them that offers
// BackComTrader rebates for a hidden broker / exchange goes. Used by the blog article pages and the library readers
// (src/pages/library), on the post JSON at render time, so the ~1,300 post files stay verbatim and the filter is
// reversible: put a venue back in SUPPORTED and its widgets and links come back.
//   * <aside data-block="top-brokers">: cards of hidden venues dropped (by link and by name), at most 3 kept, empty -> gone
//   * <aside data-block="broker-cta"> and <div data-block="checker"> of a hidden venue: removed
//   * <p data-block="button">, a <p>/<li> that is only a hidden sign-up link: removed
//   * a hidden sign-up link whose text is the bare URL: removed with its "Register at:" label
//   * a hidden sign-up link whose text sells the BackComTrader link ("BackComTrader's Bybit sign-up link", "programme
//     link", "link hoàn phí"): neutral text (the venue's name), no link
//   * any other link to a hidden broker / exchange page or partner link: unwrapped (text kept)
//   * prose sign-up CTAs for a hidden venue through BackComTrader (partner code, "via BackComTrader", App UID linking): the sentence goes
import { uiTree, tpl } from '../../lib/ui-tree.mjs';
import { isHiddenHref as isHiddenCore, isSupported, venueOf, VENUES, SUPPORTED } from '../../config/brokers.mjs';

export default async () => [];

// partner short-link domains seen in posts that src/config/brokers.mjs VENUES does not list (any link on them is a
// BackComTrader partner link): vtm.pro = VT Markets, ultgo.com = Ultima Markets
const SHORT = { 'vtm.pro': 'vtmarkets', 'ultgo.com': 'ultima' };
const shortVenue = (href) => { const m = String(href || '').match(/^https?:\/\/(?:www\.)?([^/?#]+)/i); return m ? SHORT[m[1].toLowerCase()] : undefined; };
export const isHiddenHref = (href) => isHiddenCore(href) || (!!shortVenue(href) && !isSupported(shortVenue(href)));

const decA = (s) => String(s || '').replace(/&amp;/g, '&');
const text = (h) => decA(String(h || '').replace(/<[^>]+>/g, ' ')).replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const hiddenName = (n) => { const v = venueOf(String(n || '').trim()); return !!v && !isSupported(v); };
const nameOfHref = (href) => {
  const h = decA(href);
  const go = h.match(/go\.backcom\.io\/([\w-]+)/i);
  const slug = venueOf(h) || (go && venueOf(`https://go.backcom.io/${go[1]}`)) || shortVenue(h);
  return slug ? VENUES[slug].name : '';
};
const isUrlText = (t) => /^(?:https?:\/\/|www\.|go\.backcom\.io)\S*$/i.test(t);
// link texts that sell the BackComTrader partner link rather than name a page
const SELLS = /back\s*com|programme link|program link|rebate link|rebates link|cashback link|sign[- ]?up link|registration link|referral link|link hoàn phí|link đăng ký|link giới thiệu|đăng ký qua|mở tài khoản|open (?:an? |your )?[\w\s]*account|create your|register|sign up|đăng ký/i;

const ANCHOR = /<a\b([^>]*?)\bhref="([^"]*)"([^>]*)>([\s\S]*?)<\/a>/gi;

function topBrokers(all, inner) {
  const lis = [...inner.matchAll(/<li>[\s\S]*?<\/li>/g)].map((m) => m[0]);
  if (!lis.length) return all;
  const keep = lis.filter((li) => {
    const href = (li.match(/href="([^"]*)"/) || [])[1] || '';
    const name = text((li.match(/<strong>([\s\S]*?)<\/strong>/) || [])[1] || (li.match(/alt="([^"]*)"/) || [])[1] || '');
    if (isHiddenHref(href) || hiddenName(name)) return false;
    // a card for a venue that is not in the registry at all (no BackComTrader offer to show): dropped too
    return !!venueOf(name) || !!nameOfHref(href);
  }).slice(0, SUPPORTED.length);
  if (!keep.length) return '';
  return all.replace(/<ul>[\s\S]*<\/ul>/, `<ul>${keep.join('')}</ul>`);
}

/** article HTML with every BackComTrader offer for a hidden venue removed or neutralised (idempotent). */
export function supportedPostHtml(html, lang = 'vi') {
  let out = String(html || '');
  if (!out) return out;
  out = out.replace(/<aside data-block="top-brokers"[^>]*>([\s\S]*?)<\/aside>/g, (all, inner) => topBrokers(all, inner));
  out = out.replace(/<aside data-block="broker-cta"([^>]*)>[\s\S]*?<\/aside>\s*/g, (all, a) => {
    const b = decA((a.match(/data-broker="([^"]*)"/) || [])[1] || '');
    const href = (all.match(/href="([^"]*)"/) || [])[1] || '';
    return hiddenName(b) || isHiddenHref(href) ? '' : all;
  });
  out = out.replace(/<div data-block="checker"([^>]*)>[\s\S]*?<\/p>\s*<\/div>\s*/g, (all, a) => (hiddenName((a.match(/data-broker="([^"]*)"/) || [])[1]) ? '' : all));
  out = out.replace(/<p data-block="button">([\s\S]*?)<\/p>\s*/g, (all, inner) => ([...inner.matchAll(ANCHOR)].some((m) => isHiddenHref(m[2])) ? '' : all));
  // a paragraph / list item that is nothing but a hidden sign-up link (plus punctuation or an arrow)
  out = out.replace(/<(p|li)>\s*(?:<(?:strong|b|em)>\s*)?<a\b[^>]*\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>(?:\s*<\/(?:strong|b|em)>)?\s*[.:!→»›]*\s*<\/\1>\s*/g,
    (all, tag, href) => (isHiddenHref(href) ? '' : all));
  // bare-URL link text: drop it with its label ("<br>Register at: <a>https://go.backcom.io/hfm</a>")
  out = out.replace(/(?:<br\s*\/?>\s*)?(?:(?:Register at|Sign up at|Link|Đăng ký tại|Đăng ký|Link đăng ký)\s*:\s*)?<a\b[^>]*\bhref="([^"]*)"[^>]*>([^<]*)<\/a>/gi,
    (all, href, t) => (isHiddenHref(href) && isUrlText(text(t)) ? '' : all));
  // remaining hidden links: neutral text when the link text sells the BackComTrader link, otherwise just unwrap
  out = out.replace(ANCHOR, (all, pre, href, post, inner) => {
    if (!isHiddenHref(href) || /<a\b/i.test(inner)) return all;
    const t = text(inner);
    const name = nameOfHref(href);
    // EN "the official OKX website" (eats a preceding "the "), VI "trang web chính thức của OKX"
    if (name && SELLS.test(t)) return `\u0000${tpl(uiTree(lang, 'blog.i').officialSite, { n: name })}`;
    return inner;
  });
  return stripCtaProse(out.replace(/\bthe\s+\u0000the /gi, 'the ').replace(/\u0000/g, ''));
}


// ---- prose CTAs: a sentence that tells the reader to sign up / get rebates for a hidden venue THROUGH BackComTrader
// ("To receive Bybit rebates, register with referral code VIPBACKCOM … link your Bybit UID in the BackComTrader App",
// "HFM users set 30513100 under Set Partner & Campaign ID") is removed; the rest of the paragraph stays. A sentence is a
// CTA when it carries a partner code only a hidden venue uses, or names a hidden venue AND carries a BackComTrader offer
// marker ("qua / through / via BackComTrader", "BackComTrader App", "partner / referral code", "mã đối tác / giới thiệu").
// Codes shared with a supported venue (Gate.io uses XM's BCGLOBAL) are not used as markers on their own.
const escRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, (c) => `\\${c}`);
let hiddenRe = null;
function hiddenNameRe() {
  if (hiddenRe) return hiddenRe;
  const hidden = Object.keys(VENUES).filter((v) => !isSupported(v));
  // bare generic words are names only when capitalised ("Gate", "Ultima"); the rest match case-insensitively
  const names = [...new Set(hidden.flatMap((v) => [VENUES[v].name, ...VENUES[v].aliases]))].filter((n) => n.length > 2 && !/^(gate|ultima)$/i.test(n));
  const cs = hidden.filter((v) => v === 'gate-io' || v === 'ultima').map((v) => (v === 'gate-io' ? 'Gate' : 'Ultima'));
  hiddenRe = { ci: names.length ? new RegExp(`\\b(?:${names.map(escRe).join('|')})\\b`, 'i') : null, cs: cs.length ? new RegExp(`\\b(?:${cs.join('|')})\\b`) : null };
  return hiddenRe;
}
const namesHidden = (t) => { const r = hiddenNameRe(); return (!!r.ci && r.ci.test(t)) || (!!r.cs && r.cs.test(t)); };
// partner codes of hidden venues (src/data/brokers.json, 2026-12-01 snapshot) plus HFM's partner ID shown in guides
const CODES = { hfm: ['p9o7f2ai25', '30513100'], ecmarkets: ['8M5BL'], icmarkets: ['camp=95095'], vtmarkets: ['0kpZyuRX'], ultima: ['BX0KiiF3'],
  tickmill: ['IB91051307_MT'], tmgm: ['IB1750391361F'], okx: ['VIPBACKCOM'], bybit: ['VIPBACKCOM'], kucoin: ['VIPBACKCOM'], bitunix: ['vipbackcom'],
  bingx: ['DEQWVR0B'], binance: ['BCVIP'], bitget: ['backcom50'], mexc: ['mexc-backcomio'] };
const CODE_RES = Object.entries(CODES).flatMap(([v, cs]) => cs.map((c) => [v, new RegExp(`(?<![\\w-])${escRe(c)}(?![\\w-])`, 'i')]));
const hiddenCode = (t) => CODE_RES.some(([v, re]) => !isSupported(v) && re.test(t));
const MARKER = /\b(?:qua|through|via)\s+(?:the\s+)?BackComTrader\b|BackComTrader(?:'s|’s)?\s+(?:App|app|partner|referral|sign[- ]?up|registration|link)|\b(?:partner|referral|invite|invitation)\s+(?:code|ID|link)\b|\bmã\s+(?:đối tác|giới thiệu|mời)|\blink\s+(?:đối tác|giới thiệu|hoàn phí)\s+(?:của\s+)?BackComTrader/i;
// a partner code that only a hidden venue uses is a CTA by itself ("mã đối tác 30513100" after an HFM heading)
const isProseCta = (t) => hiddenCode(t) || (namesHidden(t) && MARKER.test(t));
const INLINE = 'a|strong|b|em|i|u|span|code|mark|sup|sub|small';
const OPEN_RE = new RegExp(`<(?:${INLINE})\\b[^>]*>`, 'gi');
const CLOSE_RE = new RegExp(`<\\/(?:${INLINE})>`, 'gi');
const balanced = (seg) => (seg.match(OPEN_RE) || []).length === (seg.match(CLOSE_RE) || []).length;
function dropCtaSentences(inner) {
  if (!isProseCta(text(inner))) return inner;
  const raw = inner.split(/(?<=[.!?])(\s+)(?=\S)/);
  const segs = [];
  for (let k = 0; k < raw.length; k += 2) {
    const piece = raw[k] + (raw[k + 1] || '');
    if (segs.length && !balanced(segs[segs.length - 1])) segs[segs.length - 1] += piece; else segs.push(piece);
  }
  return segs.filter((seg) => !isProseCta(text(seg))).join('').trim();
}
const BLOCK_RE = /<(p|li|td|dd|figcaption)\b([^>]*)>((?:(?!<\/?(?:p|li|ul|ol|td|tr|table|div|dd|dl|figcaption|aside|section|blockquote)\b)[\s\S])*?)<\/\1>/gi;
/** removes BackComTrader sign-up / rebate sentences for hidden venues from p / li / td / dd / figcaption blocks. */
export function stripCtaProse(html) {
  const out = String(html || '');
  if (!out || !(namesHidden(text(out)) || hiddenCode(out))) return out;
  if (!/<(p|li|td|dd|figcaption)\b/i.test(out)) return dropCtaSentences(out);
  return out.replace(BLOCK_RE, (all, tag, attrs, inner) => {
    const next = dropCtaSentences(inner);
    if (next === inner) return all;
    return text(next) ? `<${tag}${attrs}>${next}</${tag}>` : (tag.toLowerCase() === 'td' ? `<${tag}${attrs}></${tag}>` : '');
  });
}

/** the post object with filtered html and FAQ answers (for modules that render post.html directly). */
export function supportedPost(p) {
  if (!p) return p;
  // meta copy too ("Cách đăng ký mới với mã 30513100."): the CTA sentence goes, the rest stays (never emptied)
  const meta = (v) => (typeof v === 'string' && v ? stripCtaProse(v) || v : v);
  return { ...p, html: supportedPostHtml(p.html, p.lang), description: meta(p.description), excerpt: meta(p.excerpt), faq: Array.isArray(p.faq) ? p.faq.map((f) => ({ ...f, a: supportedPostHtml(f.a, p.lang) })) : p.faq };
}
