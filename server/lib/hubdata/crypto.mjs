// Hub data job "crypto": analysis/crypto.json, a server cache of the crypto fundamentals screener rows that
// assets/js/pages/hub-analysis.js (buildCryptoFromPublic) otherwise computes in the browser. The page reads
// `(j.rows || j)`, so the file must hold exactly what the browser would compute: same sources, same grouping, same
// filters (gecko id, mcap > 10 M$, symbol, revenue present), top 250 by mcap, same units (M$) and formulas:
//   P/E        = market cap / 1-year revenue (only when revenue > 0)
//   real yield = 1-year holders revenue / market cap * 100
// moat stays null (no AI-written content). Contract: src/api/hub.md "Analysis, News, Real estate". Schedule: hourly.
//
// Shape: { updated, source, rows: [{ s, n, slug, gecko, cat, p, mc, rev, tvl, pe, ry, moat }] }
// Sources (keyless): DefiLlama lite/protocols2 (~7 MB) + overview/fees (dailyRevenue, dailyHoldersRevenue), CoinGecko
// simple/price. The big payloads are fetched one after the other and reduced to the few fields used before the next.

export const FILE = 'analysis/crypto.json';
const LL = 'https://api.llama.fi/';
export const URLS = {
  lite: LL + 'lite/protocols2?b=2',
  rev: LL + 'overview/fees?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true&dataType=dailyRevenue',
  hrev: LL + 'overview/fees?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true&dataType=dailyHoldersRevenue',
  price: (ids) => 'https://api.coingecko.com/api/v3/simple/price?vs_currencies=usd&ids=' + encodeURIComponent(ids.join(',')),
};

function num(v) { return v == null || v === '' || !isFinite(+v) ? null : +v; } // same as the browser core

/** Keep only the fields computeRows reads (order preserved), so the 7 MB payload can be dropped right away. */
export function slimLite(lite) {
  if (!lite || !Array.isArray(lite.protocols) || !lite.protocols.length) throw new Error('DefiLlama lite/protocols2: empty or malformed');
  return {
    parentProtocols: (lite.parentProtocols || []).map((p) => ({ id: p.id, name: p.name, symbol: p.symbol, gecko_id: p.gecko_id, mcap: p.mcap })),
    protocols: lite.protocols.map((p) => ({ parentProtocol: p.parentProtocol, defillamaId: p.defillamaId, tvl: p.tvl, category: p.category, name: p.name, symbol: p.symbol, geckoId: p.geckoId, mcap: p.mcap })),
  };
}
export function slimFees(j, what) {
  if (!j || !Array.isArray(j.protocols)) throw new Error(`DefiLlama overview/fees ${what}: malformed`);
  return { protocols: j.protocols.map((p) => ({ parentProtocol: p.parentProtocol, defillamaId: p.defillamaId, total1y: p.total1y, category: p.category })) };
}

/** Port of buildCryptoFromPublic's first stage (hub-analysis.js), statement for statement. Prices are filled later. */
export function computeRows(lite, revRes, hrevRes) {
  const groups = {};
  function g(key) { return groups[key] = groups[key] || { tvl: 0, cats: {}, revCats: {}, rev: null, hrev: null }; }
  (lite.parentProtocols || []).forEach(function (p) { const x = g(p.id); x.name = p.name; x.sym = p.symbol; x.gecko = p.gecko_id; x.mcap = p.mcap; x.slug = String(p.id).replace('parent#', ''); });
  (lite.protocols || []).forEach(function (p) {
    const key = p.parentProtocol || 'id:' + p.defillamaId, x = g(key);
    x.tvl += p.tvl || 0; if (p.category) x.cats[p.category] = (x.cats[p.category] || 0) + (p.tvl || 1);
    if (!p.parentProtocol) { x.name = p.name; x.sym = p.symbol; x.gecko = p.geckoId; x.mcap = p.mcap; x.slug = String(p.name).toLowerCase().replace(/[^a-z0-9]+/g, '-'); }
  });
  function addRev(list, f) { (list || []).forEach(function (p) { const key = p.parentProtocol || 'id:' + p.defillamaId; if (!groups[key]) return; const v = num(p.total1y); if (v == null) return; groups[key][f] = (groups[key][f] || 0) + v; if (f === 'rev' && p.category) groups[key].revCats[p.category] = (groups[key].revCats[p.category] || 0) + Math.max(v, 1); }); }
  addRev(revRes.protocols, 'rev'); addRev(hrevRes.protocols, 'hrev');
  let rows = Object.keys(groups).map(function (k) { return groups[k]; }).filter(function (x) { return x.gecko && x.mcap > 1e7 && x.sym && x.sym !== '-' && x.rev != null; });
  rows.sort(function (a, b) { return b.mcap - a.mcap; }); rows = rows.slice(0, 250);
  return rows.map(function (x) {
    const cw = Object.keys(x.revCats).length ? x.revCats : x.cats, cat = Object.keys(cw).sort(function (a, b) { return cw[b] - cw[a]; })[0] || '';
    const mc = x.mcap / 1e6, rev = x.rev != null ? x.rev / 1e6 : null;
    return { s: String(x.sym).toUpperCase(), n: x.name, slug: x.slug, gecko: x.gecko, cat: cat, p: null, mc: mc, rev: rev, tvl: x.tvl ? x.tvl / 1e6 : null,
      pe: rev > 0 ? mc / rev : null, ry: x.hrev != null && x.mcap ? x.hrev / x.mcap * 100 : null, moat: null };
  });
}

/** CoinGecko price chunks (125 ids each, as in the browser). A failed chunk leaves p null for its rows. */
export async function fillPrices(ctx, rows) {
  const ids = rows.map((r) => r.gecko), px = {};
  let ok = 0, chunks = 0;
  for (let i = 0; i < ids.length; i += 125) {
    chunks++;
    try {
      const part = await ctx.net.json(URLS.price(ids.slice(i, i + 125)), { timeoutMs: 20000 });
      if (part && typeof part === 'object' && !Array.isArray(part)) { Object.assign(px, part); ok++; }
    } catch (e) { (ctx.log || console).warn?.(`[hubdata] crypto CoinGecko chunk ${chunks}: ${e.message}`); }
  }
  rows.forEach((r) => { if (px[r.gecko]) r.p = px[r.gecko].usd; });
  return { ok, chunks };
}

/** @param {{store, net, now: Function, log?: object}} ctx */
export async function build(ctx) {
  const now = ctx.now ? ctx.now() : Date.now(), log = ctx.log || console;
  const lite = slimLite(await ctx.net.json(URLS.lite, { timeoutMs: 90000 }));
  const rev = slimFees(await ctx.net.json(URLS.rev, { timeoutMs: 60000 }), 'dailyRevenue');
  if (!rev.protocols.length) throw new Error('DefiLlama overview/fees dailyRevenue: empty');
  // the browser treats a failed holders-revenue call as an empty list (real yield null everywhere); do the same
  let hrev;
  try { hrev = slimFees(await ctx.net.json(URLS.hrev, { timeoutMs: 60000 }), 'dailyHoldersRevenue'); } catch (e) { log.warn?.(`[hubdata] crypto holders revenue: ${e.message}`); hrev = { protocols: [] }; }
  const rows = computeRows(lite, rev, hrev);
  if (rows.length < 20) throw new Error(`crypto: only ${rows.length} rows after filtering`);
  const px = await fillPrices(ctx, rows);
  // a cache without any price would look worse than the live browser computation: keep the previous file instead
  if (!px.ok) throw new Error('crypto: CoinGecko simple/price failed for every chunk');
  const priced = rows.filter((r) => r.p != null).length;
  await ctx.store.writeJson(FILE, { updated: new Date(now).toISOString(), source: 'DefiLlama, CoinGecko', rows }, {
    validate: (o) => o.rows.length >= 20 && o.rows.every((r) => r.s && Number.isFinite(r.mc) && r.moat === null),
  });
  return { rows: rows.length, priced, withPe: rows.filter((r) => r.pe != null).length, withRy: rows.filter((r) => r.ry != null).length, holdersRevenue: hrev.protocols.length > 0 };
}
