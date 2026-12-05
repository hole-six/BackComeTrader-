// The ONE switch for which brokers / exchanges BackComTrader offers (docs/DECISIONS.md "Supported brokers",
// owner 2026-12-02, temporary). Every offering surface (home, nav + mega menus, footer, broker hub, compare page,
// calculators, promos, tools, blog widgets, JSON-LD, sitemaps, llms, the AI hub's BackComTrader entity) reads it.
// To bring a venue back: add its slug to SUPPORTED, run `node scripts/make-routes.mjs` and a full build.
//
// API (pure, zero-dependency ESM; safe in page modules, build scripts and the browser via window.BC_SUPPORTED):
//   SUPPORTED                    ['exness','xm','vantage']
//   VENUES                       registry of every venue the site knows (slug -> { kind, name, aliases, go, domains })
//   isSupported(slug)            true when the venue is offered (accepts slugs, names, aliases: 'Exness', 'gate', 'HF Markets')
//   filterBrokers(list, key?)    keep only supported entries; entries are slugs, or objects with slug/id/key/broker/san/href/name
//   HIDDEN                       every known venue slug that is NOT supported
//   venueOf(x)                   slug for a slug/name/alias/href/partner link, or null
//   isHiddenPath(path)           true for site pages that are not built while their venue is hidden
//   isHiddenHref(href)           isHiddenPath + BackComTrader partner / referral links of hidden venues
//   stripHiddenLinks(html)       unwrap <a> elements whose href is hidden (the link text stays, the link goes)
//   hiddenRoutes(routes)         the subset of docs/routes.json entries that isHiddenPath drops
//   supportedScript()            inline <script> that sets window.BC_SUPPORTED for page JS
export const SUPPORTED = Object.freeze(['exness', 'xm', 'vantage']);

// kind: forex | crypto. aliases: lower-case names used in copy and alt text. go: go.backcom.io/<path> prefixes.
// domains: the venue's own domains (only referral-style links on them count as BackComTrader CTAs).
export const VENUES = Object.freeze({
  // color: brand colour for diagrams (home rebate calculator wires + donut segments); a venue without one is drawn in gold.
  exness: { kind: 'forex', name: 'Exness', aliases: ['exness'], go: ['exness'], domains: ['exness.com', 'one.exness-track.com', 'exness.link'], color: '#FFD21F' },
  xm: { kind: 'forex', name: 'XM', aliases: ['xm'], go: ['xm'], domains: ['xm.com', 'clicks.pipaffiliates.com'], color: '#F0383F' },
  vantage: { kind: 'forex', name: 'Vantage', aliases: ['vantage', 'vantage markets'], go: ['vantage'], domains: ['vantagemarkets.com', 'vantagefx.com'], color: '#3B82F6' },
  hfm: { kind: 'forex', name: 'HFM', aliases: ['hfm', 'hf markets', 'hfmarkets', 'hotforex'], go: ['hfm'], domains: ['hfm.com', 'hfmarkets.com', 'hotforex.com', 'hfviet.com', 'hfreg-vn.com', 'vn-hftrade.com'] },
  ecmarkets: { kind: 'forex', name: 'EC Markets', aliases: ['ec markets', 'ecmarkets'], go: ['ecmarkets'], domains: ['ecmarkets.com', 'ecmarkets.co', 'ecmarkets.sc'] },
  icmarkets: { kind: 'forex', name: 'IC Markets', aliases: ['ic markets', 'icmarkets'], go: ['icmarkets'], domains: ['icmarkets.com', 'ic.com'] },
  vtmarkets: { kind: 'forex', name: 'VT Markets', aliases: ['vt markets', 'vtmarkets'], go: ['vtmarkets'], domains: ['vtmarkets.com', 'vtm.pro'] },
  ultima: { kind: 'forex', name: 'Ultima Markets', aliases: ['ultima markets', 'ultima'], go: ['ultima'], domains: ['ultimamarkets.com', 'ultgo.com'] },
  tickmill: { kind: 'forex', name: 'Tickmill', aliases: ['tickmill'], go: ['tickmill'], domains: ['tickmill.com'] },
  tmgm: { kind: 'forex', name: 'TMGM', aliases: ['tmgm'], go: ['tmgm'], domains: ['tmgm.com'] },
  okx: { kind: 'crypto', name: 'OKX', aliases: ['okx'], go: ['okx'], domains: ['okx.com'] },
  bybit: { kind: 'crypto', name: 'Bybit', aliases: ['bybit'], go: ['bybit'], domains: ['bybit.com', 'partner.bybit.com'] },
  bingx: { kind: 'crypto', name: 'BingX', aliases: ['bingx'], go: ['bingx'], domains: ['bingx.com'] },
  binance: { kind: 'crypto', name: 'Binance', aliases: ['binance'], go: ['binance'], domains: ['binance.com', 'accounts.binance.com'] },
  bitget: { kind: 'crypto', name: 'Bitget', aliases: ['bitget'], go: ['bitget'], domains: ['bitget.com'] },
  mexc: { kind: 'crypto', name: 'MEXC', aliases: ['mexc'], go: ['mexc'], domains: ['mexc.com'] },
  'gate-io': { kind: 'crypto', name: 'Gate.io', aliases: ['gate.io', 'gate io', 'gate', 'gate-io'], go: ['gate'], domains: ['gate.io', 'gate.com'] },
  kucoin: { kind: 'crypto', name: 'KuCoin', aliases: ['kucoin'], go: ['kucoin'], domains: ['kucoin.com'] },
  bitunix: { kind: 'crypto', name: 'Bitunix', aliases: ['bitunix'], go: ['bitunix'], domains: ['bitunix.com'] },
});

const SLUGS = Object.keys(VENUES);
export const HIDDEN = Object.freeze(SLUGS.filter((s) => !SUPPORTED.includes(s)));
/** true when at least one venue of this kind is supported (the crypto hub exists only then). */
export const kindSupported = (kind) => SUPPORTED.some((s) => (VENUES[s] || {}).kind === kind);

const norm = (s) => String(s == null ? '' : s).trim().toLowerCase();
const ALIAS = new Map();
for (const s of SLUGS) { ALIAS.set(s, s); for (const a of VENUES[s].aliases) ALIAS.set(a, s); }

// go.backcom.io/<path>: longest matching prefix wins ('hfmmarkup' -> hfm, 'ultima2pips' -> ultima, 'gate' -> gate-io)
const GO_PREFIXES = SLUGS.flatMap((s) => VENUES[s].go.map((p) => [p, s])).sort((a, b) => b[0].length - a[0].length);
function venueOfGo(path) {
  const p = norm(path).replace(/^\/+/, '').split(/[/?#]/)[0];
  for (const [pre, s] of GO_PREFIXES) if (p === pre || p.startsWith(pre)) return s;
  return null;
}
const REFERRAL_RE = /[?&](ref|refid|refcode|ref_code|invite|invitecode|vipcode|sharecode|camp|channelid|rebindcode|affid|aff|partner|ib|clickid)=|\/(join|invite|register|share|r\/af|ul|acquisition|referral|b)\//i;
// partner short-link hosts: every link on them is a partner link
const PARTNER_HOSTS = /^(?:www\.)?(?:vtm\.pro|ultgo\.com)$/i;
function venueOfDomain(host) {
  const h = norm(host).replace(/^www\./, '');
  for (const s of SLUGS) for (const d of VENUES[s].domains) if (h === d || h.endsWith(`.${d}`)) return s;
  return null;
}

/** slug for a slug / name / alias / site path / partner link; null when it is not a known venue. */
export function venueOf(x) {
  const v = norm(x);
  if (!v) return null;
  if (ALIAS.has(v)) return ALIAS.get(v);
  const site = v.match(/^(?:https?:\/\/(?:www\.)?(?:backcom\.io|backcomtrader\.vn))?\/(?:vi|en)\/(?:broker|exchange)\/([\w-]+)/);
  if (site) return ALIAS.get(site[1]) || null;
  const go = v.match(/^(?:https?:)?\/\/go\.backcom\.io\/([^?#]+)/);
  if (go) return venueOfGo(go[1]);
  return null;
}

/** true when the venue is offered by BackComTrader. Unknown slugs are not venues and count as unsupported. */
export function isSupported(slug) {
  const s = venueOf(slug);
  return !!s && SUPPORTED.includes(s);
}

/** keep only supported entries. list items: slug strings or objects; key = the property holding the slug/name/href. */
export function filterBrokers(list, key) {
  if (!Array.isArray(list)) return list;
  const KEYS = key ? [key] : ['slug', 'id', 'key', 'broker', 'san', 'exchange', 'href', 'url', 'name', 'label', 'title'];
  return list.filter((it) => {
    if (it == null) return false;
    if (typeof it !== 'object') return isSupported(it);
    for (const k of KEYS) { if (it[k] != null && venueOf(it[k])) return isSupported(it[k]); }
    return true; // not a venue entry (e.g. "all brokers" link): kept
  });
}

// Pages that only exist for hidden venues. path -> venue (or a kind: every venue of that kind must be hidden).
const VENUE_PAGES = { 'okx-bot': 'okx', 'exness-turbo': 'exness', 'xm-lucky-draw': 'xm' };
const KIND_PAGES = { 'ma-gioi-thieu-backcom-crypto': 'crypto', crypto: 'crypto' };

/** true for site pages that are not built while their venue is hidden (accepts /vi/x, /vi/x/, /vi/x.md, absolute URLs). */
export function isHiddenPath(path) {
  let p = String(path || '');
  p = p.replace(/^https?:\/\/(?:www\.)?(?:backcomtrader\.vn|backcom\.io|trade\.wavestore\.id\.vn)/, '');
  if (!p.startsWith('/')) return false;
  p = p.split(/[?#]/)[0].replace(/\/index\.html$/, '').replace(/\.md$/, '').replace(/\/+$/, '');
  let m = p.match(/^\/(?:vi|en)\/broker\/([\w-]+)$/);
  if (m) return !!venueOf(m[1]) ? !isSupported(m[1]) : false;
  m = p.match(/^\/(?:vi|en)\/exchange(?:\/([\w-]+))?$/);
  if (m) return m[1] ? !isSupported(m[1]) : !kindSupported('crypto');
  m = p.match(/^\/en\/backcom-([\w-]+)$/); // 301 aliases of /en/exchange/<slug> on the source
  if (m && venueOf(m[1]) && VENUES[venueOf(m[1])].kind === 'crypto') return !isSupported(m[1]);
  m = p.match(/^\/(?:vi|en)\/([\w-]+)$/);
  if (m && VENUE_PAGES[m[1]]) return !isSupported(VENUE_PAGES[m[1]]);
  if (m && KIND_PAGES[m[1]]) return !kindSupported(KIND_PAGES[m[1]]);
  return false;
}

/** isHiddenPath + BackComTrader partner / referral links (go.backcom.io/<venue>, referral links on venue domains). */
export function isHiddenHref(href) {
  const h = String(href || '').replace(/&amp;/g, '&');
  if (isHiddenPath(h)) return true;
  const go = h.match(/^(?:https?:)?\/\/go\.backcom\.io\/([^"'\s]*)/i);
  if (go) { const s = venueOfGo(go[1]); return !!s && !SUPPORTED.includes(s); }
  const ext = h.match(/^https?:\/\/([^/?#]+)(.*)$/i);
  if (ext && (REFERRAL_RE.test(ext[2] || '') || PARTNER_HOSTS.test(ext[1]))) { const s = venueOfDomain(ext[1]); return !!s && !SUPPORTED.includes(s); }
  return false;
}

/** unwrap every <a> whose href is hidden: the visible text stays, the link goes. Idempotent. */
export function stripHiddenLinks(html) {
  if (!html || html.indexOf('<a') < 0) return html;
  return String(html).replace(/<a\b([^>]*?)\bhref=(["'])([^"']*)\2([^>]*)>([\s\S]*?)<\/a>/gi, (all, pre, q, href, post, inner) =>
    (isHiddenHref(href) && !/<a\b/i.test(inner) ? inner : all));
}

/** docs/routes.json entries that are not built while their venue is hidden. */
export const hiddenRoutes = (routes) => routes.filter((r) => isHiddenPath(r.path));

/** inline script for page JS: window.BC_SUPPORTED = ['exness','xm','vantage'] (read it before filtering client lists). */
export const supportedScript = () => `<script>window.BC_SUPPORTED=${JSON.stringify(SUPPORTED)};</script>`;

export default { SUPPORTED, VENUES, HIDDEN, isSupported, filterBrokers, venueOf, isHiddenPath, isHiddenHref, stripHiddenLinks, hiddenRoutes, supportedScript, kindSupported };
