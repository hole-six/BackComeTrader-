// /api/post-rating: reference handler for the future backend (docs/DECISIONS.md "Dynamic site"; contract in src/api/blog.md).
// Pure function over an injectable store, so a Node (Hono/Express) route can call it as is:
//   app.all('/api/post-rating', async (c) => { const r = handlePostRating({ method: c.req.method, query: c.req.query(), body: await c.req.json().catch(() => null) }, store); return c.json(r.json, r.status, r.headers); })
// Behaviour reproduced from backcom.io (LEDGER blog.api.post-rating-cors, blog.rating.fetch, blog.rating.vote):
//   GET ?path=/vi/{slug} -> 200 {success:true, data:{count, sum}}; bad path -> 400 {success:false, message:"badPath", data:null}
//   POST {path, stars 0..5 (0 = clear), voter} -> 200 {success:true, data:{count, sum}} (one vote per voter and path)
//   OPTIONS -> 204 allow: GET, HEAD, OPTIONS, POST. Every response: content-type application/json, cache-control no-store.
// The live votes are ADDED to the score/count the page already carries (legacy kk-star data), never replace it.

export const VOTER_RE = /^[A-Za-z0-9_-]{16,64}$/;
const HEADERS = { 'content-type': 'application/json', 'cache-control': 'no-store' };

/** A root-relative post path: starts with "/", is not "/", has no query string. */
export const isPostPath = (p) => typeof p === 'string' && p.length > 1 && p.length <= 512 && p.startsWith('/') && !p.includes('?') && !p.includes('#');

/** In-memory store (path -> Map(voter -> stars)). A DB-backed store only needs the same three methods. */
export function memoryStore() {
  const votes = new Map();
  return {
    totals(path) { const m = votes.get(path); let count = 0, sum = 0; if (m) for (const v of m.values()) { count++; sum += v; } return { count, sum }; },
    set(path, voter, stars) { if (!votes.has(path)) votes.set(path, new Map()); votes.get(path).set(voter, stars); },
    clear(path, voter) { const m = votes.get(path); if (m) m.delete(voter); },
  };
}

const bad = (message, status = 400) => ({ status, headers: HEADERS, json: { success: false, message, data: null } });

export function handlePostRating(req, store) {
  const method = String(req.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') return { status: 204, headers: { ...HEADERS, allow: 'GET, HEAD, OPTIONS, POST' }, json: null };
  if (method === 'GET' || method === 'HEAD') {
    const path = req.query && req.query.path;
    if (!isPostPath(path)) return bad('badPath');
    return { status: 200, headers: HEADERS, json: method === 'HEAD' ? null : { success: true, data: store.totals(path) } };
  }
  if (method === 'POST') {
    const b = req.body && typeof req.body === 'object' ? req.body : null;
    if (!b || !isPostPath(b.path)) return bad('badPath');
    const stars = Number(b.stars);
    if (!Number.isInteger(stars) || stars < 0 || stars > 5) return bad('badStars');
    if (typeof b.voter !== 'string' || !VOTER_RE.test(b.voter)) return bad('badVoter');
    if (stars === 0) store.clear(b.path, b.voter); else store.set(b.path, b.voter, stars);
    return { status: 200, headers: HEADERS, json: { success: true, data: store.totals(b.path) } };
  }
  return { status: 405, headers: { ...HEADERS, allow: 'GET, HEAD, OPTIONS, POST' }, json: { success: false, message: 'methodNotAllowed', data: null } };
}
