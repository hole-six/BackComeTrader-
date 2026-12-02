// Public market-data relay for the chart (no session, GET only, no secrets):
//   GET /api/market/symbols                       catalog rows [id, name, exchange, category(, extra)]
//   GET /api/market/bars?sym=VN:HPG&tf=5m&limit=1000[&to=<unix s>]   -> {sym, tf, bars:[{t,o,h,l,c,v}], note?}
//   GET /api/market/quotes?syms=VN:HPG,US:AAPL    -> {<id>: {last, prev, chgPct, t}}
// Symbols must match SYM_RE and be in the catalog, so no request parameter reaches an upstream URL unchecked.
// Per-IP limit on top of the global /api limiter: 240 requests/min (a 16-pane layout polling every 20 s uses ~50).
import { ok, fail, sendJson } from '../lib/http.mjs';
import { Market, SYM_RE, TFS, UpstreamError } from '../lib/market/index.mjs';

const PER_MIN = 240;

export function registerMarketRoutes(route, app) {
  const market = app.market || (app.market = new Market({ db: app.db, fetchImpl: app.fetchImpl, now: app.now, log: app.log }));
  const sweeper = setInterval(() => market.sweep(), 10 * 60_000);
  sweeper.unref?.();

  const limited = (ctx) => {
    const g = app.limiter.hit('mkt:' + ctx.ip, PER_MIN, 60_000);
    if (g.allowed) return false;
    fail(ctx.res, 429, 'too_many_requests', null, { retry_after: g.retryAfter }, { 'Retry-After': String(g.retryAfter) });
    return true;
  };
  const upstreamFail = (ctx, e) => {
    if (e instanceof UpstreamError && e.status === 404) return fail(ctx.res, 404, 'unknown_symbol');
    app.log.warn?.('[market]', e.message);
    return fail(ctx.res, 502, 'upstream_unavailable');
  };

  route('GET', '/api/market/symbols', (ctx) => {
    if (limited(ctx)) return;
    sendJson(ctx.res, 200, { success: true, message: null, data: market.catalog() }, { 'Cache-Control': 'public, max-age=86400' });
  });

  route('GET', '/api/market/bars', async (ctx) => {
    if (limited(ctx)) return;
    const q = ctx.url.searchParams;
    const sym = String(q.get('sym') || '');
    const tf = String(q.get('tf') || '');
    if (!SYM_RE.test(sym)) return fail(ctx.res, 400, 'bad_symbol');
    if (!market.symbol(sym)) return fail(ctx.res, 404, 'unknown_symbol');
    if (!Object.hasOwn(TFS, tf)) return fail(ctx.res, 400, 'bad_timeframe', null, { allowed: Object.keys(TFS) });
    const limit = q.has('limit') ? Number(q.get('limit')) : 500;
    if (!Number.isInteger(limit) || limit < 1 || limit > 5000) return fail(ctx.res, 400, 'bad_limit');
    let to = null;
    if (q.has('to') && q.get('to') !== '') {
      to = Number(q.get('to'));
      const nowS = app.now() / 1000;
      if (!Number.isInteger(to) || to < 946684800 || to > nowS + 2 * 86400) return fail(ctx.res, 400, 'bad_to');
    }
    try {
      const data = await market.bars(sym, tf, { limit, to });
      const hist = to && to < app.now() / 1000 - TFS[tf];
      sendJson(ctx.res, 200, { success: true, message: null, data }, { 'Cache-Control': hist ? 'public, max-age=3600' : 'public, max-age=10' });
    } catch (e) { upstreamFail(ctx, e); }
  });

  route('GET', '/api/market/quotes', async (ctx) => {
    if (limited(ctx)) return;
    const ids = [...new Set(String(ctx.url.searchParams.get('syms') || '').split(',').map((s) => s.trim()).filter(Boolean))];
    if (!ids.length || ids.length > 40) return fail(ctx.res, 400, 'bad_symbols');
    if (ids.some((s) => !SYM_RE.test(s))) return fail(ctx.res, 400, 'bad_symbol');
    const known = ids.filter((s) => market.symbol(s));
    try {
      const data = await market.quotes(known);
      if (known.length && !Object.keys(data).length) return fail(ctx.res, 502, 'upstream_unavailable');
      ok(ctx.res, data);
    } catch (e) { upstreamFail(ctx, e); }
  });
}
