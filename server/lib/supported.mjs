// Which brokers / exchanges BackComTrader offers (docs/DECISIONS.md "Supported brokers", owner 2026-12-02, temporary).
// The API is deployed on its own (deploy/deploy-api.sh ships server/ only), so this file mirrors the site's ONE switch,
// src/config/brokers.mjs -> SUPPORTED. server/test/supported.test.mjs fails when the two lists drift apart.
//
// A venue is offered to users only when its slug is in the list AND its exchanges row is status = 'active'. Hidden
// venues keep their rows (status 'inactive', allow_connect 0) and their money history, but the user API never lists
// them, new links and rebate imports for them answer 409 venue_hidden, and crypto-only jobs are not scheduled while no
// crypto venue is offered.
//
// Override without a code change: SUPPORTED_VENUES=exness,xm,vantage,okx in /etc/backcomtrader/api.env ("all" = every
// known venue). The site list in src/config/brokers.mjs must follow, or the public pages and the API disagree.
export const SUPPORTED = Object.freeze(['exness', 'xm', 'vantage']);

// Every venue the catalogue knows (slug -> kind), same keys as src/config/brokers.mjs VENUES.
export const VENUE_KIND = Object.freeze({
  exness: 'forex', xm: 'forex', vantage: 'forex', hfm: 'forex', ecmarkets: 'forex', icmarkets: 'forex', vtmarkets: 'forex',
  ultima: 'forex', tickmill: 'forex', tmgm: 'forex',
  okx: 'crypto', bybit: 'crypto', bingx: 'crypto', binance: 'crypto', bitget: 'crypto', mexc: 'crypto', 'gate-io': 'crypto',
  kucoin: 'crypto', bitunix: 'crypto',
});

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,40}$/;

/** SUPPORTED_VENUES value -> slug list (empty / unset = SUPPORTED, "all" = every known venue). */
export function parseSupported(value) {
  const v = String(value ?? '').trim().toLowerCase();
  if (!v) return [...SUPPORTED];
  if (v === 'all') return Object.keys(VENUE_KIND);
  const out = [...new Set(v.split(/[,\s;]+/).filter((s) => SLUG_RE.test(s)))];
  return out.length ? out : [...SUPPORTED];
}

/**
 * The venue gate used by every route, job and service.
 *   has(slugOrRow)       slug is offered by BackComTrader (rows: their .slug)
 *   offered(row)         has(row) and the row is active
 *   kindSupported(kind)  at least one offered venue of that kind ('crypto' -> crypto screens, jobs, UID networks)
 *   sql(col)             SQL condition "col IN ('exness','xm','vantage')" (slugs are validated, so inlining is safe)
 */
export function createVenues(list = SUPPORTED) {
  const slugs = Object.freeze([...new Set(list)].filter((s) => SLUG_RE.test(s)));
  const set = new Set(slugs);
  const slugOf = (x) => String((x && typeof x === 'object' ? x.slug : x) ?? '').trim().toLowerCase();
  const kindOf = (s) => VENUE_KIND[s] || null;
  return {
    list: slugs,
    has: (x) => set.has(slugOf(x)),
    offered: (row) => Boolean(row) && row.status === 'active' && set.has(slugOf(row)),
    kindSupported: (kind) => slugs.some((s) => kindOf(s) === kind),
    kinds: () => [...new Set(slugs.map(kindOf).filter(Boolean))],
    sql: (col = 'slug') => (slugs.length ? `${col} IN (${slugs.map((s) => `'${s}'`).join(',')})` : '0'),
  };
}
