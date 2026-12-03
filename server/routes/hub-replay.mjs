// Chart hub Training / Quant history feed (public, GET only, no session, no secrets). Contract: src/api/hub.md
// "Training + Quant". Implementation: server/lib/hubdata/replay.mjs (on top of the /api/market relay).
//   GET /api/hub/replay/manifest                                → {v, tf, updated, symbols:{KEY:{first,last,fx,label,name,vi,group,src,dp}}}
//   GET /api/hub/replay/bars?sym=EURUSD&tf=5m&end=<sec>&limit=1000 → [[t,o,h,l,c,v], …] ascending, t < end (limit ≤ 5000)
// Demo Live polls `bars` with end = now (the forming bar is the last row). Per-IP limit 240/min like /api/market.
import { fail, sendJson } from '../lib/http.mjs';
import { UpstreamError } from '../lib/market/index.mjs';
import { normalizeBarsQuery, TFS } from '../lib/hubdata/replay.mjs';

const PER_MIN = 240;

export function registerHubReplayRoutes(route, app) {
  const limited = (ctx) => {
    const g = app.limiter.hit('rp:' + ctx.ip, PER_MIN, 60_000);
    if (g.allowed) return false;
    fail(ctx.res, 429, 'too_many_requests', null, { retry_after: g.retryAfter }, { 'Retry-After': String(g.retryAfter) });
    return true;
  };

  route('GET', '/api/hub/replay/manifest', async (ctx) => {
    if (limited(ctx)) return;
    try {
      const data = await app.hubdata.replay.manifest();
      sendJson(ctx.res, 200, { success: true, message: null, data }, { 'Cache-Control': 'public, max-age=300' });
    } catch (e) {
      app.log.warn?.('[replay] manifest', e.message);
      fail(ctx.res, 502, 'upstream_unavailable');
    }
  });

  route('GET', '/api/hub/replay/bars', async (ctx) => {
    if (limited(ctx)) return;
    const nowS = Math.floor(app.now() / 1000);
    const q = normalizeBarsQuery(ctx.url.searchParams, nowS);
    if (q.error) return fail(ctx.res, 400, q.error, null, q.error === 'bad_timeframe' ? { allowed: Object.keys(TFS) } : undefined);
    if (!app.hubdata.replay.syms.has(q.sym)) return fail(ctx.res, 404, 'unknown_symbol');
    try {
      const data = await app.hubdata.replay.bars(q.sym, q.tf, q.end, q.limit);
      const hist = q.end < nowS - TFS[q.tf];
      sendJson(ctx.res, 200, { success: true, message: null, data }, { 'Cache-Control': hist ? 'public, max-age=3600' : 'public, max-age=10' });
    } catch (e) {
      if (e.status === 404 || (e instanceof UpstreamError && e.status === 404)) return fail(ctx.res, 404, 'unknown_symbol');
      app.log.warn?.('[replay] bars', q.sym, q.tf, e.message);
      fail(ctx.res, 502, 'upstream_unavailable');
    }
  });
}
