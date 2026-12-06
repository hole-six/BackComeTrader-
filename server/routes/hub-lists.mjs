// Paged board queries for the chart hub (server/lib/hub-lists.mjs). Signal boards require resource entitlement.
//   GET /api/hub/list/:board            one page of rows + total + facet counts
//   GET /api/hub/list/:board/item/:sym  the full row of one symbol (the Signal asset page)
//   GET /api/hub/list/:board/names      [sym, name] for every row (the watchlist picker)
// 400 on unknown / malformed parameters (size is capped at 200), 404 for an unknown board / symbol or a board whose
// file the jobs have not written yet. Per-IP limit on top of the global /api limiter: 240 requests/min.
import { fail } from '../lib/http.mjs';
import { HubLists } from '../lib/hub-lists.mjs';
import { hubDataRoot } from '../integrations/hub-jobs.mjs';
import { requireUser } from '../lib/api.mjs';

const PER_MIN = 240;

export function registerHubListRoutes(route, app) {
  const lists = app.hubLists || (app.hubLists = new HubLists({ root: hubDataRoot(app.config), now: app.now, log: app.log }));
  if (app.config.jobs && app.config.dbPath !== ':memory:' && lists.root) { const t = setTimeout(() => lists.warm(), 3000); t.unref?.(); }

  const handle = (kind) => async (ctx) => {
    const privateBoard = ctx.params.board.startsWith('signal-');
    const cacheControl = privateBoard ? 'private, no-store' : 'public, max-age=60';
    if (privateBoard) {
      ctx.res.setHeader('Cache-Control', cacheControl);
      if (!app.botEa.resourceAccess(requireUser(ctx))) return fail(ctx.res, 403, 'resource_locked');
    }
    const g = app.limiter.hit('hublist:' + ctx.ip, PER_MIN, 60_000);
    if (!g.allowed) return fail(ctx.res, 429, 'too_many_requests', null, { retry_after: g.retryAfter }, { 'Retry-After': String(g.retryAfter) });
    const r = await lists.respond(ctx.params.board, kind, ctx.url.searchParams, ctx.params.sym);
    if (r.status !== 200) return fail(ctx.res, r.status, r.error, null, null, { 'Cache-Control': r.status === 400 ? 'no-store' : cacheControl });
    const head = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cacheControl, ETag: r.etag, Vary: 'Accept-Encoding' };
    if (ctx.req.headers['if-none-match'] === r.etag) { ctx.res.writeHead(304, head); return ctx.res.end(); }
    const gz = r.gz && /\bgzip\b/.test(ctx.req.headers['accept-encoding'] || '');
    const body = gz ? r.gz : r.body;
    ctx.res.writeHead(200, { ...head, 'Content-Length': Buffer.byteLength(body), ...(gz ? { 'Content-Encoding': 'gzip' } : {}) });
    ctx.res.end(ctx.req.method === 'HEAD' ? undefined : body);
  };
  route('GET', '/api/hub/list/:board', handle('list'));
  route('GET', '/api/hub/list/:board/names', handle('names'));
  route('GET', '/api/hub/list/:board/item/:sym', handle('item'));
}
