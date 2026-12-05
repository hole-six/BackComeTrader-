// Brand naming for the BackComTrader re-skin. OWNER: brand-wording (was reskin-core / T0).
// Decision (docs/DECISIONS.md, 2026-12-01): the brand is "BackComTrader" (logo concept A, Return Loop).
//
// Brand wording rule (docs/DECISIONS.md "Brand wording rule"): in Vietnamese and English trading copy "Backcom" is ALSO
// the generic word for a rebate (back commission): "Nhận Backcom 100%", "Backcom Exness", "Backcom (Back Commission) là…".
// So only references to the company / site / product become BackComTrader:
//   * "Backcom.io" (any case) and "Backcom.io's"                        -> BackComTrader / BackComTrader's
//   * product names: Backcom App / Bot / Score / Academy / Wallet / Team -> BackComTrader App / …
//   * "đội ngũ Backcom", "Ban Biên Tập Backcom", "tại Backcom", "Check Backcom" (tool), "Bò Backcom" (mascot) …
// Generic uses stay exactly as the source wrote them (GENERIC_AFTER / GENERIC_BEFORE below, plus the default for a bare
// "Backcom" with no brand context). Real third-party / channel names stay verbatim (KEEP_RE: Telegram
// "Backcom.io Trading Club", "Backcom Global", YouTube channel "Backcom Việt Nam", "YouTube Backcom.io" …). URLs, the domain, e-mail addresses, partner /
// referral codes and @handles are identifiers and are never touched. Tests: scripts/brand/test.mjs.
//
// API (stable, other modules may import it):
//   BRAND / default            the constants below
//   brandText(str)             rename brand mentions in plain text      (alias: rebrandText)
//   brandHtml(html)            rename in visible HTML text + human-readable attributes (alias: rebrand)
//   brandTitle(str)            brandText for a <title>; drops a duplicated " | BackComTrader" site suffix
//   brandDecision(str, i)      'keep' | 'generic' | 'brand' for the legacy token at index i (diagnostics/tests)
// src/layout/layout.mjs runs brandHtml over every rendered page and src/lib/seo.mjs runs brandTitle/brandText over the
// meta tags, so page modules normally need nothing. The function is idempotent: brandText(brandText(s)) === brandText(s).
export const BRAND = Object.freeze({
  name: 'BackComTrader',          // visible brand
  short: 'BackComTrader',         // app name (manifest short_name, application-name)
  legacyName: 'Backcom.io',       // previous visible name (schema.org alternateName, search continuity)
  legacyNames: Object.freeze(['Backcom.io']),
  domain: 'backcomtrader.vn',     // main domain since 2026-12-02 (backcom.io = legacy source site)
  url: 'https://backcomtrader.vn',
  origin: 'https://backcomtrader.vn',
  email: 'backcomtrader.vn@gmail.com',
  partnerEmail: 'backcomtrader.vn@gmail.com', // partner requests go to support
  // Partner / referral codes and handles stay exactly as registered with the brokers and networks.
  referralCode: 'bc1000', // Exness (owner, docs/DECISIONS.md "Exness partner codes"); IB recruitment code: doitacsan
  partnerCodes: Object.freeze({ default: 'backcom', alt: 'bc1000', exnessIb: 'doitacsan' }),
  telegram: 'SP_BackComTrader',
  whatsapp: 'backcomio',
  handles: Object.freeze({
    telegramSupport: 'https://t.me/SP_BackComTrader',
    telegramGlobal: 'https://t.me/backcomtrader16666',
    telegramClub: 'https://t.me/backcomtrader16666',
    telegramBot: null, // our bot's username lives on the server (TELEGRAM_BOT_USERNAME); /app reads bot_url from the API
  }),
  colors: Object.freeze({ gold: '#FFC72C', goldText: '#805B00', ink: '#121110', paper: '#F7F6F2', graphite: '#0B0B0C', tile: '#16161A' }),
  themeColor: Object.freeze({ dark: '#0B0B0C', light: '#F6F5F1' }),
});

// Official social profiles for footer links, contact pages and Organization sameAs.
export const SOCIALS = Object.freeze([
  Object.freeze({ key: 'facebook', label: 'Facebook', href: 'https://www.facebook.com/backcomtrader.vn', img: '/assets/img/brand/support/facebook.svg' }),
  Object.freeze({ key: 'youtube', label: 'YouTube', href: 'https://www.youtube.com/@backcomtradervn', img: '/assets/img/brand/support/youtube.svg' }),
  Object.freeze({ key: 'telegram', label: 'Telegram', href: BRAND.handles.telegramSupport, img: '/assets/img/brand/support/telegram.svg' }),
  Object.freeze({ key: 'tiktok', label: 'TikTok', href: 'https://www.tiktok.com/@backcomtrader.vn', img: '/assets/img/brand/support/tiktok.svg' }),
  Object.freeze({ key: 'x', label: 'X', href: 'https://x.com/backcomtradervn', img: '/assets/img/brand/support/x.svg' }),
]);
export const SOCIAL = Object.freeze(Object.fromEntries(SOCIALS.map((s) => [s.key, s.href])));
export const SAME_AS = Object.freeze(SOCIALS.map((s) => s.href));
// Owners (docs/DECISIONS.md "Owners", 2026-12-02): BackComTrader's co-founders. Roles only: no invented bios or photos.
// Read by the Organization JSON-LD founder (src/lib/seo.mjs) and the about page team cards.
export const FOUNDERS = Object.freeze([
  Object.freeze({ name: 'Nam Anh', authorSlug: 'jack', initials: 'NA', role: { vi: 'Đồng sáng lập & CEO', en: 'Co-founder & CEO' }, avatar: '/assets/img/home/brand/team/nam-anh.svg' }),
  Object.freeze({ name: 'Hà Vi', aboutAnchor: 'ha-vi', initials: 'HV', role: { vi: 'Đồng sáng lập', en: 'Co-founder' }, avatar: '/assets/img/home/brand/team/ha-vi.svg' }),
]);
// NO backcom.io anywhere (docs/DECISIONS.md, owner 2026-12-02). Broker signup links used to go through backcom.io's
// redirector (go.backcom.io/<broker>); they now go through our own /{lang}/go/<broker> pages (static fallback pages + real
// 302s in deploy/nginx-backcomtrader.vn.conf), which open these targets. Owner codes 2026-12-04 (docs/PARTNER-CODES.md):
//   Exness  client https://one.toexness.com/a/bc1000 (bc1000) · IB https://one.toexness.com/a/doitacsan (doitacsan)
//   Vantage one link for clients and IB: VANTAGE_LINK below, code backcomtrader
//   XM      client code BACKCOMTRADER · IB https://affs.click/fd5EX (DOITACSAN)
// TODO(owner): XM client link: waiting for owner. Until it arrives /{lang}/go/xm opens xm.com without a referral and the
// pages ask users to enter the code BACKCOMTRADER when they sign up. Change PARTNER_GO.xm.href here (and the nginx 302).
export const VANTAGE_LINK = 'https://www.vantagemarkets.com/vi/?affid=MzIzNjAxODY=&invitecode=backcomtrader';
export const PARTNER_GO = Object.freeze({
  exness: Object.freeze({ name: 'Exness', href: 'https://one.toexness.com/a/bc1000' }),
  xm: Object.freeze({ name: 'XM', href: 'https://www.xm.com/' }), // TODO(owner): XM client link: waiting for owner
  vantage: Object.freeze({ name: 'Vantage', href: VANTAGE_LINK }),
});
// Partner codes per broker: `code` = the client (rebate) code on copy chips, `ib` / `ibUrl` = IB partner recruitment.
export const PARTNER_CODES = Object.freeze({
  exness: Object.freeze({ code: 'bc1000', ib: 'doitacsan', ibUrl: 'https://one.toexness.com/a/doitacsan' }),
  xm: Object.freeze({ code: 'BACKCOMTRADER', ib: 'DOITACSAN', ibUrl: 'https://affs.click/fd5EX' }),
  vantage: Object.freeze({ code: 'backcomtrader', ib: 'backcomtrader', ibUrl: VANTAGE_LINK }),
});
// Forex VPS partner (owner 2026-12-03): HostingViet affiliate link, the primary CTA of the app's Thuê VPS page
// (src/pages/app/vps.mjs). Change it here only; it is not a broker, so it stays out of PARTNER_GO.
export const VPS_PARTNER = Object.freeze({
  name: 'HostingViet',
  href: 'https://hostingviet.vn/vps-forex-gia-re?htvclid=dWlkPTI0MDIxNzEwNTQ0ODE5JmFmZl9pZD0yNDA5MTAwNzA4NDE0ODY3&eid=vananh',
});
export const EA_NAME = 'Nam Anh EA';
// Owner 2026-12-03: hide the Nam Anh EA entry from the header menu, mobile drawer and footer. true = show again.
export const SHOW_EA = false;
export const CONTACT = Object.freeze({
  phone: '0826.016.666',
  telephone: '+84826016666',
  zalo: 'https://zalo.me/0826016666',
  telegram: BRAND.handles.telegramSupport,
  whatsapp: 'https://wa.me/qr/7RCHRXO2AWDYB1',
  facebook: SOCIAL.facebook,
  youtube: SOCIAL.youtube,
  tiktok: SOCIAL.tiktok,
});
export const renameEa = (value) => value.replace(/(?<![\w./@-])LamboEA(?![\w/-]|\.\w)/g, EA_NAME);
// old backcom.io handles -> replacement (null = no new account: hide the slot / unlink)
const OLD_SOCIAL_SRC = String.raw`https?:\/\/(?:www\.|m\.)?(?:facebook\.com\/(?:backcom\.?io|share\/1Bhr6mVALj)|youtube\.com\/@backcom(?:io|global|vn|vietnam)|tiktok\.com\/@?backcom(?:\.io|vn|io)|(?:x|twitter)\.com\/backcom_?io|instagram\.com\/backcom(?:\.io|io|vn)?)\/?(?![\w.-])`;
export const OLD_SOCIAL_RE = new RegExp(OLD_SOCIAL_SRC, 'gi');
const OLD_SOCIAL_ONE = new RegExp(`^${OLD_SOCIAL_SRC}`, 'i');
/** replacement for an old backcom.io social URL: our URL, null (no new account: hide/unlink), undefined (not an old handle). */
export function socialFor(href) {
  const h = String(href || '').trim();
  if (!OLD_SOCIAL_ONE.test(h)) return undefined;
  if (/facebook\.com/i.test(h)) return SOCIAL.facebook;
  if (/youtube\.com/i.test(h)) return SOCIAL.youtube;
  if (/tiktok\.com/i.test(h)) return SOCIAL.tiktok;
  if (/^https?:\/\/(?:www\.|m\.)?(?:x|twitter)\.com\//i.test(h)) return SOCIAL.x;
  return null;
}
/** Rewrite legacy social links to BackComTrader profiles and unlink the old Instagram account. */
export function socialsHtml(html) {
  if (!html || !/backcom/i.test(html)) return html;
  return String(html)
    .replace(/<a\b([^>]*?)\bhref="([^"]*)"([^>]*)>([\s\S]*?)<\/a>/gi, (all, pre, href, post, inner) => {
      const to = socialFor(href);
      if (to === undefined || /<a\b/i.test(inner)) return all;
      return to ? `<a${pre}href="${to}"${post}>${inner}</a>` : inner;
    })
    .replace(OLD_SOCIAL_RE, (u) => socialFor(u) || u);
}

export const { name, short, legacyName, domain } = BRAND;
export default BRAND;

// ---------------------------------------------------------------------------------------------------------------
// scrubLegacy(text, lang): "NO backcom.io anywhere" (docs/DECISIONS.md, owner 2026-12-02). Final pass over every shipped
// text file (scripts/brand/scrub-dist.mjs runs it on dist/ after the build, the GEO post-build and the AI hub mount), so
// no page, app screen, Markdown twin, feed or hub page names backcom.io or links to it:
//   support@ / any @backcom.io address -> BRAND.email; old social URLs -> ours; go.backcom.io/<broker> -> /{lang}/go/<broker>
//   (PARTNER_GO); app.backcom.io/... -> /{lang}/app/...; (www.)backcom.io/... -> backcomtrader.vn/...; "Backcom.io" (the
//   name) -> BackComTrader; any other "backcom.io" text -> backcomtrader.vn. The generic word "Backcom" is untouched.
// Asset file names that contain "backcom.io" are not renamed here (none are shipped).
const LEGACY_DOMAIN = /backcom\.io/i;
// stops at HTML-escaped quotes too (&quot; &#34; &#39;), so URLs inside JSON data attributes are not over-matched
const URL_TAIL = String.raw`(?:(?!&quot;|&#34;|&#39;|&apos;)[^"'\s<>)\\])*`;
const APP_SUB = { register: 'register', login: 'login', dashboard: 'dashboard', 'dashboard/referral': 'referral', 'dashboard/academy': 'academy' };
export function scrubLegacy(s, lang = 'vi') {
  if (s == null || !LEGACY_DOMAIN.test(s)) return s;
  const L = lang === 'en' ? 'en' : 'vi';
  const appBase = (l) => (l === 'vi' ? '/vi/app' : '/app');
  return String(s)
    .replace(/[\w.+-]+(@|%40)backcom\.io\b/gi, (m, at) => BRAND.email.replace('@', at))
    .replace(OLD_SOCIAL_RE, (u) => socialFor(u) || BRAND.url)
    .replace(new RegExp(String.raw`https?:\/\/go\.backcom\.io\/?([\w-]*)${URL_TAIL}`, 'gi'), (m, slug) => {
      const k = Object.keys(PARTNER_GO).find((v) => slug.toLowerCase().startsWith(v));
      if (k === 'exness') return PARTNER_GO.exness.href;
      return k ? `${BRAND.url}/${L}/go/${k}` : `${BRAND.url}/${L}/broker`;
    })
    .replace(new RegExp(String.raw`(?:https?:)?\/\/app\.backcom\.io(\/(?:vi|en)(?=[\/"'\s<>)\\?#]|$))?(\/${URL_TAIL})?`, 'gi'), (m, ls, p = '') => {
      const l = ls ? ls.slice(1) : L;
      const path = p.replace(/^\/+|\/+$/g, '');
      if (!path || path.startsWith('#') || path.startsWith('?')) return BRAND.url + appBase(l) + (path.startsWith('#') ? '' : path ? '/' + path : '');
      const key = path.split(/[?#]/)[0];
      return BRAND.url + appBase(l) + '/' + (APP_SUB[key] || path);
    })
    .replace(new RegExp(String.raw`https?:\/\/(?:[\w-]+\.)*backcom\.io(?![\w-])`, 'gi'), BRAND.url)
    .replace(/(?<![\w-])app\.backcom\.io(?![\w-])/gi, `${BRAND.domain}${appBase(L)}`)
    .replace(/(?<![\w-])(?:www\.)?backcom\.io(?=['’]s\b)/gi, BRAND.name)
    .replace(/(?<![\w/-])(?:Backcom\.io|BackCom\.io|BACKCOM\.IO|BackCom\.IO)(?![\w-])/g, BRAND.name)
    .replace(/(?<![\w-])(?:www\.)?backcom\.io(?![\w-])/gi, BRAND.domain);
}

// ---------------------------------------------------------------------------------------------------------------
// Legacy token: "Backcom.io" / "BackCom.io" / "BACKCOM.IO" / "Backcom" / "BackCom" as a word.
// Not matched: lower-case domain/code forms (backcom.io, backcom, backcomio), e-mails, URLs and
// paths (…/Backcom…, Backcom.io/vi), handles and compound names (TM_Backcom, BackcomGlobal, @Backcom…), file names
// (backcom-icon.svg), all-caps BACKCOM (a print on the mascot's tee, promo stamps) and BackComTrader itself.
export const LEGACY_RE = /(?<![\w@./:#-])(?:Backcom\.io|BackCom\.io|BACKCOM\.IO|Back[cC]om)(?![\w@/-]|\.\w)/g;
const HAS_LEGACY = /Back[cC]om|BACKCOM\.IO|LamboEA/;

// Verbatim third-party / channel names (real accounts): never renamed.
const KEEP_RE = /Back[cC]om(?:\.io)?\s+(?:Trading\s+Club|Global)\b|Back[cC]om\s+Việt\s+Nam|(?:YouTube|TikTok|Facebook|Telegram|Zalo|Twitter)\s+Back[cC]om\.io\b/g;

// Generic-term guard list: a bare "Backcom" in these contexts is the rebate word, even if a brand cue is near.
// Followed by: a broker / exchange / market name, a rate, a tier word, the "(Back Commission)" gloss, a label colon.
const VENUES = 'Exness|XM|Vantage|HFM|HF\\s*Markets|XTB|EC\\s*Markets|ECMarkets|VT\\s*Markets|VTMarkets|Ultima|Tickmill|TMGM|IC\\s*Markets|FBS|FxPro|Pepperstone|Doo|Forex|FX|Crypto|Binance|OKX|Bybit|Bitget|BingX|Gate|MEXC|Bitunix|HTX|KuCoin|Coin|vàng|Gold';
const GENERIC_AFTER = new RegExp(`^(?:\\s+(?:${VENUES})(?![\\w])|\\s*\\(Back\\s*Commission\\)|\\s*[:：]|\\s+(?:\\d|\\$|tối đa|thực nhận|trọn đời|Trọn Đời|cao|Cao|high|là|Là|IB\\b|Link\\b|link\\b|rate|bạn nhận|\\/\\s*(?:tháng|month)))`, 'u');
// Preceded by: "Nhận", "hoàn phí/", "link", "phí (", "Is" (question about the term) …
const GENERIC_BEFORE = /(?:\b(?:nhận|Nhận|NHẬN|earn|earns|earning|get|Get|for|without|with|Is|is|What Is|a|an)\s+|(?:phí|Phí|hoàn|Hoàn|IB|Rebate|rebate|link|Link|Ký|ký|Cột|mức|dụng|dùng)\s*[(/]?\s*|[/(]\s*)$/u;

// Brand cues for a bare "Backcom": product names after it, company nouns before it.
const BRAND_AFTER = /^(?:[’']s\b|\s+(?:App|Apps|Bot|Score|Academy|Team|Editorial|Wallet|wallet|Bull|bull|Mascot|mascot|Support|support|IO|Official|partner|Partner)(?![\w])|\s+[x×]\s)/u;
// the company as the subject of a statement: "Backcom hiện công bố mức…", "Backcom is not a partner of The5ers"
const BRAND_VERB = /^\s+(?:hiện\s+)?(?:công bố|cung cấp|hỗ trợ|niêm yết|hiện có|is\s+(?:not\s+)?an?\s+(?:partner|independent|IB|affiliate|introducing)|pays|earns|publishes|states|shares\s+back)(?![\p{L}])/u;
// "qua/through/via/by/từ Backcom" (signing up or being paid through the company), "theo hướng dẫn Backcom" …
const BRAND_BEFORE = /(?:qua|Qua|QUA|through|Through|via|Via|by|By|từ|Từ|theo hướng dẫn|Theo hướng dẫn|theo dữ liệu|Theo dữ liệu|đội ngũ|Đội ngũ|Đội Ngũ|ĐỘI NGŨ|Ban Biên Tập|Ban biên tập|ban biên tập|Check|Bò|ví|Ví|tại|Tại|TẠI|Cộng Đồng|Cộng đồng|cộng đồng|liên hệ|Liên hệ|Liên Hệ|nhắn tin cho|nhắn|Nhắn|hỏi|Hỏi|contact|Contact|message|Message|Founder|under|supported by|hỗ trợ bởi)\s+$/u;
const BRAND_PAIRS = [
  [/được\s+$/u, /^\s+(?:hỗ trợ|công bố|cung cấp|niêm yết)/u], // "sàn được Backcom hỗ trợ", "mức được Backcom công bố"
  [/the\s+["“]$/u, /^["”]\s+trademark/u], // legal: the "Backcom" trademark
  [/thương hiệu\s+["“]?$/u, /./u],        // legal VI: thương hiệu "Backcom"
];

/** 'keep' | 'generic' | 'brand' for the legacy token `tok` at index i of s (before/after: extra context outside s). */
export function brandDecision(s, i, tok, ctxBefore = '', ctxAfter = '') {
  const str = String(s);
  if (tok == null) { LEGACY_RE.lastIndex = i; const m = LEGACY_RE.exec(str); tok = m && m.index === i ? m[0] : ''; LEGACY_RE.lastIndex = 0; }
  const before = ctxBefore + str.slice(Math.max(0, i - 60), i);
  const after = str.slice(i + tok.length, i + tok.length + 60) + ctxAfter;
  // 1. verbatim channel / community names
  const win = before.slice(-40) + tok + after.slice(0, 40);
  const off = before.slice(-40).length;
  KEEP_RE.lastIndex = 0;
  for (let m; (m = KEEP_RE.exec(win));) if (m.index <= off && m.index + m[0].length >= off + tok.length) return 'keep';
  const io = /\.io$/i.test(tok);
  if (!io) {
    // 2. generic-term guard list wins over brand cues
    if (GENERIC_AFTER.test(after) || GENERIC_BEFORE.test(before)) {
      // a product name right after still makes it the brand ("nhận Backcom App" is not a thing; "Backcom App" is)
      if (!(BRAND_AFTER.test(after) && !/^\s*[:：(]/.test(after))) return 'generic';
    }
    // 4. brand cues
    if (BRAND_AFTER.test(after) || BRAND_BEFORE.test(before) || BRAND_VERB.test(after)) return 'brand';
    for (const [b, a] of BRAND_PAIRS) if (b.test(before) && a.test(after)) return 'brand';
    // 5. default: the generic word
    return 'generic';
  }
  // 3. "Backcom.io" is always the company/site
  return 'brand';
}

/** Rename brand mentions in plain text. ctx = { before, after }: visible text around s (brandHtml passes it). */
export function brandText(s, ctx) {
  if (s == null) return s;
  const str = renameEa(String(s));
  if (!HAS_LEGACY.test(str)) return str;
  const b = ctx?.before || '', a = ctx?.after || '';
  return str.replace(LEGACY_RE, (tok, i) => (brandDecision(str, i, tok, b, a) === 'brand' ? BRAND.name : tok));
}

/** brandText for a page title; "X BackComTrader … | BackComTrader" keeps one brand mention (drops the site suffix). */
export function brandTitle(s) {
  if (s == null) return s;
  let t = brandText(s);
  const n = t.split(BRAND.name).length - 1;
  if (n >= 2) t = t.replace(new RegExp(`\\s*[|–—-]\\s*${BRAND.name}\\s*$`), '');
  return t;
}

// brandHtml(html): apply brandText to the visible text of an HTML fragment/document and to human-readable attributes
// (alt, title, aria-label, placeholder, data-tip, data-label-*; content of description/og/twitter/app-name metas).
// Leaves <iframe> attributes alone (an embedded YouTube title is the video's own title).
// Skips <script>, <style>, <svg>, <code>, <pre>, <kbd>, <samp>, <textarea>, partner-code chips (.bc-cf-val) and any
// element marked data-brand="keep" or translate="no" (use those on legal quotes and verbatim third-party text).
// Text nodes are judged with the neighbouring visible text, so "<b>Backcom</b> App" is still the product.
const SKIP_TAGS = new Set(['script', 'style', 'code', 'pre', 'kbd', 'samp', 'textarea', 'svg']);
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const BLOCK = /^(?:p|div|li|ul|ol|h[1-6]|td|th|tr|table|section|article|header|footer|nav|main|aside|figure|figcaption|dt|dd|dl|blockquote|br|option|button|label|title|head|body|html)$/;
const ATTR_RE = /(\s(?:alt|title|aria-label|placeholder|data-tip|data-label-open|data-label-close)=")([^"]*)(")/g;
const META_CONTENT_RE = /^<meta\b(?=[^>]*\b(?:name|property)="(?:description|og:title|og:description|og:site_name|og:image:alt|twitter:title|twitter:description|twitter:image:alt|application-name|apple-mobile-web-app-title)")[^>]*>/i;
const decodeLite = (t) => t.replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;|&rsquo;/g, '’');

// visible text following position p (inline tags only; stops at a block boundary), for the "after" context
function peekAfter(html, p) {
  let out = '';
  let j = p;
  while (j < html.length && out.length < 60) {
    const lt = html.indexOf('<', j);
    const e = lt < 0 ? html.length : lt;
    out += html.slice(j, e);
    if (lt < 0) break;
    const m = /^<\/?([a-zA-Z][\w:-]*)/.exec(html.slice(lt, lt + 40));
    if (!m || BLOCK.test(m[1].toLowerCase()) || SKIP_TAGS.has(m[1].toLowerCase())) break;
    const gt = html.indexOf('>', lt);
    if (gt < 0) break;
    j = gt + 1;
  }
  return decodeLite(out);
}

export function brandHtml(html) {
  if (!html) return html;
  // Contact details from the legacy site are retained in imported static copy.
  // Normalize them at render time so every public page uses the active support channels.
  html = String(html)
    .replaceAll('support@backcom.io', BRAND.email)
    .replaceAll('support%40backcom.io', BRAND.email.replace('@', '%40'))
    .replaceAll('https://zalo.me/0358360365', CONTACT.zalo)
    .replaceAll('0358.360.365', CONTACT.phone)
    .replaceAll('0358360365', CONTACT.telephone.replace('+84', '0'));
  html = socialsHtml(html);
  if (!HAS_LEGACY.test(html)) return html;
  let out = '';
  let i = 0;
  let prev = ''; // visible inline text emitted since the last block boundary (the "before" context)
  const skip = []; // stack of open elements inside a protected region
  const n = html.length;
  while (i < n) {
    const lt = html.indexOf('<', i);
    const end = lt < 0 ? n : lt;
    if (end > i) {
      const txt = html.slice(i, end);
      out += skip.length ? txt : brandText(txt, { before: prev.slice(-60), after: peekAfter(html, end) });
      prev += decodeLite(txt);
      if (prev.length > 200) prev = prev.slice(-120);
    }
    if (lt < 0) break;
    if (html.startsWith('<!--', lt)) { const c = html.indexOf('-->', lt + 4); const e = c < 0 ? n : c + 3; out += html.slice(lt, e); i = e; continue; }
    const gt = findTagEnd(html, lt);
    let tag = html.slice(lt, gt);
    const m = /^<\/?([a-zA-Z][\w:-]*)/.exec(tag);
    if (!m) { out += tag; i = gt; continue; }
    const tname = m[1].toLowerCase();
    if (BLOCK.test(tname)) prev = '';
    if (tag[1] === '/') {
      const k = skip.lastIndexOf(tname);
      if (k >= 0) skip.length = k;
      out += tag; i = gt; continue;
    }
    const selfClose = /\/>$/.test(tag) || VOID.has(tname);
    const keep = SKIP_TAGS.has(tname) || /\sdata-brand="keep"|\stranslate="no"|\sclass="[^"]*\bbc-cf-val\b/.test(tag);
    if (!skip.length && !keep) {
      if (tname === 'iframe') { /* embedded video: its title is the YouTube video's own title, kept verbatim */ }
      else if (tname === 'meta') { if (META_CONTENT_RE.test(tag)) tag = tag.replace(/(\scontent=")([^"]*)(")/, (_, a, v, b) => a + brandText(v) + b); }
      else tag = tag.replace(ATTR_RE, (_, a, v, b) => a + brandText(v) + b);
    }
    out += tag; i = gt;
    if (tname === 'script' || tname === 'style' || tname === 'textarea') {
      const close = html.toLowerCase().indexOf(`</${tname}`, i); // raw-text element: copy verbatim
      const e = close < 0 ? n : close;
      out += html.slice(i, e); i = e; continue;
    }
    if (!selfClose && (keep || skip.length)) skip.push(tname);
  }
  return out;
}

function findTagEnd(html, lt) {
  let q = null;
  for (let j = lt + 1; j < html.length; j++) {
    const ch = html[j];
    if (q) { if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'") { q = ch; continue; }
    if (ch === '>') return j + 1;
  }
  return html.length;
}

// aliases kept for modules written against the first draft of this file
export const rebrand = brandHtml;
export const rebrandText = brandText;

// Owner's own tutorial videos per broker for the home quick guide: { exness: { fresh: { id: '<youtube id>', title: '…' }, have: {…} }, xm: …, vantage: … }.
// Empty = no video button (backcom.io's old videos were removed 2026-12-05).
export const OWNER_VIDEOS = Object.freeze({});
