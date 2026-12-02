/* BackComTrader admin: which brokers / exchanges are offered. OWNER: admin-ui.
 * docs/DECISIONS.md "Supported brokers" (owner 2026-12-02, temporary): only Exness, XM and Vantage. The ONE switch is
 * src/config/brokers.mjs SUPPORTED; the admin page head sets window.BC_SUPPORTED from it (src/pages/admin/index.mjs) and
 * the live API repeats it in GET /api/admin/me -> features {supported, crypto, forex}. Never hard-code the list here.
 * Lists, filters, dashboards and forms show only these venues. Crypto-only screens (crypto payout batches, the crypto
 * UID-link queue with its Binance rate overrides, UID-transfer withdrawal networks) show a disabled-feature notice while
 * no crypto venue is offered. Pure module (no DOM at import), safe in Node: the build imports routes.js only. */
const G = typeof window !== 'undefined' ? window : globalThis;
const FALLBACK = ['exness', 'xm', 'vantage'];

// slug -> kind for every venue the site knows (same keys as src/config/brokers.mjs VENUES)
export const VENUE_KIND = {
  exness: 'forex', xm: 'forex', vantage: 'forex', hfm: 'forex', ecmarkets: 'forex', icmarkets: 'forex', vtmarkets: 'forex', ultima: 'forex', tickmill: 'forex', tmgm: 'forex',
  okx: 'crypto', bybit: 'crypto', bingx: 'crypto', binance: 'crypto', bitget: 'crypto', mexc: 'crypto', 'gate-io': 'crypto', kucoin: 'crypto', bitunix: 'crypto',
};
const ALIAS = {
  'vantage markets': 'vantage', 'hf markets': 'hfm', hfmarkets: 'hfm', hotforex: 'hfm', 'ec markets': 'ecmarkets', 'ic markets': 'icmarkets',
  'vt markets': 'vtmarkets', 'ultima markets': 'ultima', 'gate.io': 'gate-io', 'gate io': 'gate-io', gate: 'gate-io', binance_uid: 'binance', 'binance pay': 'binance',
};
const norm = (s) => String(s == null ? '' : s).trim().toLowerCase();

/** Offered venue slugs: features from the API when known, else the page's window.BC_SUPPORTED, else the default 3. */
export function supported() {
  const f = G.BC_FEATURES && Array.isArray(G.BC_FEATURES.supported) ? G.BC_FEATURES.supported : null;
  const s = f || (Array.isArray(G.BC_SUPPORTED) ? G.BC_SUPPORTED : FALLBACK);
  return s.map(norm);
}
/** slug for a slug / display name / alias ('Gate.io', 'HF Markets', 'Binance Pay'); null when it is not a known venue. */
export function venueOf(x) {
  const v = norm(x && typeof x === 'object' ? x.slug || x.name || x.exchange || x.broker : x);
  if (!v) return null;
  if (VENUE_KIND[v]) return v;
  if (ALIAS[v]) return ALIAS[v];
  const compact = v.replace(/[\s.]+/g, '');
  if (VENUE_KIND[compact]) return compact;
  return null;
}
/** true when the venue (slug, name or row) is offered. Unknown names are not venues: false. */
export const isSupportedVenue = (x) => { const s = venueOf(x); return !!s && supported().includes(s); };
/** keep supported venues; entries that are not venues at all ("Chưa chọn", "All") are kept. key = property to read. */
export function filterVenues(list, key) {
  if (!Array.isArray(list)) return list;
  return list.filter((it) => {
    const v = key && it && typeof it === 'object' ? it[key] : it;
    const s = venueOf(v);
    return s ? supported().includes(s) : true;
  });
}
/** at least one offered venue of this kind (the API's own answer wins: it knows SUPPORTED_VENUES). */
export function kindOn(kind) {
  if (G.BC_FEATURES && typeof G.BC_FEATURES[kind] === 'boolean') return G.BC_FEATURES[kind];
  return supported().some((s) => VENUE_KIND[s] === kind || (!VENUE_KIND[s] && kind === 'forex'));
}
export const cryptoOn = () => kindOn('crypto');
/** Offered venue names for copy ("Exness, XM, Vantage"). */
export const NAMES = { exness: 'Exness', xm: 'XM', vantage: 'Vantage', hfm: 'HFM', ecmarkets: 'EC Markets', icmarkets: 'IC Markets', vtmarkets: 'VT Markets', ultima: 'Ultima Markets', tickmill: 'Tickmill', tmgm: 'TMGM', okx: 'OKX', bybit: 'Bybit', bingx: 'BingX', binance: 'Binance', bitget: 'Bitget', mexc: 'MEXC', 'gate-io': 'Gate.io', kucoin: 'KuCoin', bitunix: 'Bitunix' };
export const supportedNames = () => supported().map((s) => NAMES[s] || s);
