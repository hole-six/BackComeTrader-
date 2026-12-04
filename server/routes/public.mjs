// Public (no session) endpoints the app and site read: exchange catalogue, campaigns, blog posts, countries, geo,
// event types, exchange guides, market ticker, and uploaded files (/api/storage-file/*).
import { ok, fail } from '../lib/http.mjs';
import { exchangeShape } from '../lib/shapes.mjs';
import { iso, int, pageParams, pageInfo, likeClause } from '../lib/api.mjs';
import { publicBroker } from '../lib/broker-display.mjs';
import { createHash } from 'node:crypto';
import { DEFAULTS, GOLD_TG_RE } from '../lib/settings.mjs';

export const EVENT_TYPES = { checkin: 'Check-in', social: 'Social Media', referral: 'Referral', custom: 'Custom Event' };

const NOT_COUNTRIES = new Set(['EU', 'EZ', 'UN', 'QO', 'ZZ', 'XA', 'XB', 'AC', 'CP', 'DG', 'EA', 'IC', 'TA', 'CQ', 'XK']);
let COUNTRIES = null;
export function countries() {
  if (COUNTRIES) return COUNTRIES;
  const dn = new Intl.DisplayNames(['en'], { type: 'region' });
  const out = [];
  for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
    const code = String.fromCharCode(a, b);
    if (NOT_COUNTRIES.has(code)) continue;
    let name;
    try { name = dn.of(code); } catch { continue; }
    if (name && name !== code && !/Unknown/i.test(name)) out.push({ code, name });
  }
  COUNTRIES = out.sort((x, y) => x.name.localeCompare(y.name));
  return COUNTRIES;
}

export function campaignShape(c, ex) {
  return {
    id: c.id, exchange_id: c.exchange_id, exchange_name: ex?.name ?? null, exchange: ex ? exchangeShape(ex) : null,
    title: c.title, title_vi: c.title_vi, thumbnail: c.thumbnail, thumbnail_vi: c.thumbnail_vi, link_to_post: c.link_to_post,
    description: c.description, description_vi: c.description_vi, content: c.content, content_vi: c.content_vi, tag: c.tag,
    start_date: iso(c.start_date), end_date: iso(c.end_date), clicks: c.clicks, created_at: iso(c.created_at), updated_at: iso(c.updated_at),
  };
}

export function postShape(p, cat, { full = true } = {}) {
  return {
    id: p.id, title: p.title, slug: p.slug, excerpt: p.excerpt, ...(full ? { content: p.content } : {}),
    category_id: p.category_id, category: cat ? { id: cat.id, name: cat.name, slug: cat.slug } : null,
    is_published: Boolean(p.is_published), is_featured: Boolean(p.is_featured), author_name: p.author_name, thumbnail: p.thumbnail,
    views: p.views, published_at: iso(p.published_at), created_at: iso(p.created_at), updated_at: iso(p.updated_at),
  };
}

const TICKER = {
  spot: ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'DOGE', 'TON', 'ADA', 'LINK', 'TRX', 'SUI', 'AVAX', 'EUR'],
  futures: { XAU: 'XAUUSDT', XAG: 'XAGUSDT', WTI: 'CLUSDT', BRENT: 'BZUSDT', SPY: 'SPYUSDT', QQQ: 'QQQUSDT', XPT: 'XPTUSDT', NVDA: 'NVDAUSDT', TSLA: 'TSLAUSDT' },
  order: ['XAU', 'BTC', 'EUR', 'ETH', 'XAG', 'WTI', 'SOL', 'BRENT', 'BNB', 'SPY', 'XRP', 'QQQ', 'DOGE', 'XPT', 'TON', 'NVDA', 'ADA', 'TSLA', 'LINK', 'TRX', 'SUI', 'AVAX'],
};

export function registerPublicRoutes(route, app) {
  const { db } = app;
  // Only offered venues (server/lib/supported.mjs: Exness, XM, Vantage) that are also active ever leave this API.
  const OFFERED = `status = 'active' AND ${app.venues.sql('slug')}`;
  const exById = (id) => db.prepare('SELECT * FROM exchanges WHERE id = ?').get(id);

  const listExchanges = (ctx, extra = '') => {
    const q = ctx.url.searchParams;
    const where = [OFFERED];
    const args = [];
    if (q.get('broker_type') === 'crypto' || q.get('broker_type') === 'forex') { where.push('broker_type = ?'); args.push(q.get('broker_type')); }
    if (extra) where.push(extra);
    const rows = db.prepare(`SELECT * FROM exchanges WHERE ${where.join(' AND ')} ORDER BY order_id, name`).all(...args);
    if (q.get('paginate') === 'false' || !q.get('page')) return ok(ctx.res, rows.map((e) => exchangeShape(e)));
    const { page, perPage, offset } = pageParams(q, { perPage: 20 });
    ok(ctx.res, { data: rows.slice(offset, offset + perPage).map((e) => exchangeShape(e)), pagination: pageInfo(rows.length, page, perPage) });
  };
  route('GET', '/api/exchanges', (ctx) => listExchanges(ctx));
  route('GET', '/api/exchanges/available', (ctx) => listExchanges(ctx, 'allow_connect = 1'));
  route('GET', '/api/exchanges/count', (ctx) => ok(ctx.res, db.prepare(`SELECT COUNT(*) AS total, SUM(broker_type = 'crypto') AS crypto, SUM(broker_type = 'forex') AS forex
    FROM exchanges WHERE ${OFFERED}`).get()));
  route('GET', '/api/exchanges/:id', (ctx) => {
    const k = ctx.params.id;
    const e = db.prepare(`SELECT * FROM exchanges WHERE (id = ? OR slug = ?) AND ${OFFERED}`).get(Number(k) || -1, k);
    if (!e) return fail(ctx.res, 404, 'not_found');
    ok(ctx.res, exchangeShape(e));
  });

  // ---------------------------------------------------------------------------------------------- broker display data
  // GET /api/public/brokers: what the site and the app show per broker ($/lot per account type, IB %, payout, partner code
  // + signup link, IB recruitment code + link). Active, offered brokers only, in admin sort order. The body is built once
  // and cached in memory until an admin edit busts it (app.publicBrokers.bust(), called by every exchange write) or 30 s
  // pass (a direct database edit). Browsers may keep it 60 s and revalidate with the weak ETag (304 when unchanged).
  const pb = { body: null, etag: null, at: 0 };
  app.publicBrokers = {
    bust() { pb.body = null; },
    build() {
      const rows = db.prepare(`SELECT * FROM exchanges WHERE ${OFFERED} ORDER BY order_id, name`).all();
      const data = { brokers: rows.map(publicBroker), updated_at: iso(rows.reduce((m, r) => Math.max(m, Number(r.updated_at) || 0), 0)) };
      const body = JSON.stringify({ success: true, message: null, data });
      return { body, etag: `W/"${createHash('sha256').update(body).digest('base64url').slice(0, 27)}"` };
    },
  };
  route('GET', '/api/public/brokers', (ctx) => {
    const t = Date.now();
    if (!pb.body || t - pb.at > 30_000) Object.assign(pb, app.publicBrokers.build(), { at: t });
    const headers = { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300', ETag: pb.etag, Vary: 'Accept-Encoding' };
    const inm = String(ctx.req.headers['if-none-match'] || '');
    if (inm && inm.split(',').map((x) => x.trim().replace(/^W\//, '')).includes(pb.etag.replace(/^W\//, ''))) {
      ctx.res.writeHead(304, headers);
      return ctx.res.end();
    }
    ctx.res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(pb.body), ...headers });
    ctx.res.end(ctx.req.method === 'HEAD' ? undefined : pb.body);
  });

  route('GET', '/api/public/exchange-guides', (ctx) => {
    const rows = db.prepare(`SELECT * FROM exchanges WHERE ${OFFERED} ORDER BY order_id`).all();
    ok(ctx.res, rows.map((e) => ({ slug: e.slug, name: e.name, kind: e.broker_type, logo: e.logo, tutorial_url: e.tutorial_url, uuid_guide_url: e.uuid_guide_url, ref_code: e.ref_code, signup: e.auto_link })));
  });

  route('GET', '/api/campaigns', (ctx) => {
    const ex = int(ctx.url.searchParams.get('exchange_id'));
    const rows = ex ? db.prepare('SELECT * FROM campaigns WHERE exchange_id = ? ORDER BY created_at DESC LIMIT 100').all(ex)
      : db.prepare('SELECT * FROM campaigns ORDER BY created_at DESC LIMIT 100').all();
    // campaigns of a hidden venue are not offered either (BackComTrader's own campaigns have no exchange)
    const out = [];
    for (const c of rows) {
      const e = c.exchange_id ? exById(c.exchange_id) : null;
      if (c.exchange_id && !app.venues.offered(e)) continue;
      out.push(campaignShape(c, e));
    }
    ok(ctx.res, { campaigns: out });
  });

  route('GET', '/api/countries', (ctx) => ok(ctx.res, countries()));
  route('GET', '/api/geo/country', (ctx) => {
    const h = String(ctx.req.headers['cf-ipcountry'] || ctx.req.headers['x-country-code'] || '').toUpperCase();
    ok(ctx.res, { country: /^[A-Z]{2}$/.test(h) && h !== 'XX' ? h : 'VN' });
  });
  route('GET', '/api/config/event-types', (ctx) => ok(ctx.res, EVENT_TYPES));
  // GET /api/public/gold-config: the gold page's Telegram group button (admin setting "gold", effective within 30 s)
  route('GET', '/api/public/gold-config', (ctx) => {
    const g = app.settings?.get('gold') || {};
    const url = GOLD_TG_RE.test(String(g.telegram_url || '')) ? g.telegram_url : DEFAULTS.gold.telegram_url;
    ctx.res.setHeader('Cache-Control', 'public, max-age=60');
    ok(ctx.res, { telegram_url: url });
  });

  // ---------------------------------------------------------------------------------------------- blog (app posts)
  const cat = (id) => (id ? db.prepare('SELECT * FROM post_categories WHERE id = ?').get(id) : null);
  const published = `is_published = 1`;
  const listPosts = (ctx, where = '', args = []) => {
    const { page, perPage, offset } = pageParams(ctx.url.searchParams, { perPage: 12, max: 50 });
    const w = `WHERE ${published}${where ? ' AND ' + where : ''}`;
    const total = db.prepare(`SELECT COUNT(*) AS n FROM posts ${w}`).get(...args).n;
    const rows = db.prepare(`SELECT * FROM posts ${w} ORDER BY COALESCE(published_at, created_at) DESC LIMIT ? OFFSET ?`).all(...args, perPage, offset);
    ok(ctx.res, { posts: rows.map((p) => postShape(p, cat(p.category_id), { full: false })), pagination: pageInfo(total, page, perPage, rows.length) });
  };
  route('GET', '/api/posts', (ctx) => listPosts(ctx));
  route('GET', '/api/posts/featured', (ctx) => {
    const n = Math.min(20, int(ctx.url.searchParams.get('limit'), 5) || 5);
    ok(ctx.res, db.prepare(`SELECT * FROM posts WHERE ${published} ORDER BY is_featured DESC, COALESCE(published_at, created_at) DESC LIMIT ?`).all(n).map((p) => postShape(p, cat(p.category_id), { full: false })));
  });
  route('GET', '/api/posts/search', (ctx) => {
    const q = String(ctx.url.searchParams.get('q') || '').trim().slice(0, 100);
    if (!q) return ok(ctx.res, { posts: [], pagination: pageInfo(0, 1, 12) });
    const l = likeClause(['title', 'excerpt'], q);
    listPosts(ctx, l.sql, l.args);
  });
  route('GET', '/api/posts/category/:slug', (ctx) => {
    const c = db.prepare('SELECT * FROM post_categories WHERE slug = ? AND is_active = 1').get(ctx.params.slug);
    if (!c) return fail(ctx.res, 404, 'not_found');
    listPosts(ctx, 'category_id = ?', [c.id]);
  });
  route('GET', '/api/posts/:slug/related', (ctx) => {
    const p = db.prepare(`SELECT * FROM posts WHERE slug = ? AND ${published}`).get(ctx.params.slug);
    if (!p) return fail(ctx.res, 404, 'not_found');
    const n = Math.min(12, int(ctx.url.searchParams.get('limit'), 4) || 4);
    ok(ctx.res, db.prepare(`SELECT * FROM posts WHERE ${published} AND id <> ? ORDER BY (category_id IS ?) DESC, COALESCE(published_at, created_at) DESC LIMIT ?`)
      .all(p.id, p.category_id, n).map((x) => postShape(x, cat(x.category_id), { full: false })));
  });
  route('GET', '/api/posts/:slug', (ctx) => {
    const p = db.prepare(`SELECT * FROM posts WHERE slug = ? AND ${published}`).get(ctx.params.slug);
    if (!p) return fail(ctx.res, 404, 'not_found');
    db.prepare('UPDATE posts SET views = views + 1 WHERE id = ?').run(p.id);
    ok(ctx.res, postShape(p, cat(p.category_id)));
  });
  route('GET', '/api/post-categories', (ctx) => ok(ctx.res, db.prepare('SELECT id, name, slug, description, "order" FROM post_categories WHERE is_active = 1 ORDER BY "order", name').all()));

  // ---------------------------------------------------------------------------------------------- market ticker
  let tickerCache = null;
  route('GET', '/api/market/ticker', async (ctx) => {
    const t = app.now();
    if (tickerCache && t - tickerCache.at < 30_000) return ok(ctx.res, tickerCache.data, 'Success');
    try {
      const spotSyms = JSON.stringify(TICKER.spot.map((k) => (k === 'EUR' ? 'EURUSDT' : k + 'USDT')));
      const [spot, fut] = await Promise.all([
        app.fetchImpl(`https://data-api.binance.vision/api/v3/ticker/24hr?symbols=${encodeURIComponent(spotSyms)}`, { signal: AbortSignal.timeout(6000) }).then((r) => r.json()),
        app.fetchImpl('https://fapi.binance.com/fapi/v1/ticker/24hr', { signal: AbortSignal.timeout(6000) }).then((r) => r.json()),
      ]);
      const map = new Map();
      for (const s of Array.isArray(spot) ? spot : []) map.set(s.symbol, s);
      for (const s of Array.isArray(fut) ? fut : []) if (!map.has(s.symbol)) map.set(s.symbol, s);
      const quotes = TICKER.order.map((key) => {
        const sym = TICKER.futures[key] || (key === 'EUR' ? 'EURUSDT' : key + 'USDT');
        const s = map.get(sym);
        return s ? { key, price: Number(s.lastPrice), changePct: Number(s.priceChangePercent) } : null;
      }).filter(Boolean);
      if (!quotes.length) throw new Error('empty');
      tickerCache = { at: t, data: { quotes, updatedAt: iso(t), stale: false } };
      ok(ctx.res, tickerCache.data, 'Success');
    } catch {
      if (tickerCache) return ok(ctx.res, { ...tickerCache.data, stale: true }, 'Success');
      fail(ctx.res, 503, 'ticker_unavailable');
    }
  });

  // ---------------------------------------------------------------------------------------------- uploaded files
  route('GET', '/api/storage-file/*path', (ctx) => {
    const rel = String(ctx.params.path || '');
    if (rel.includes('..') || rel.startsWith('/')) return fail(ctx.res, 400, 'bad_path');
    const meta = app.storage.meta(rel);
    if (!meta) return fail(ctx.res, 404, 'not_found');
    if (meta.visibility !== 'public') {
      const u = ctx.user();
      if (!u || (u.id !== meta.owner_id && !app.roles.can(u, 'transactions.read'))) return fail(ctx.res, 404, 'not_found');
    }
    const data = app.storage.read(rel);
    if (!data) return fail(ctx.res, 404, 'not_found');
    ctx.res.setHeader('Cache-Control', meta.visibility === 'public' ? 'public, max-age=31536000, immutable' : 'private, no-store');
    ctx.res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    ctx.res.writeHead(200, { 'Content-Type': meta.mime, 'Content-Length': data.length, 'Cross-Origin-Resource-Policy': 'same-origin' });
    ctx.res.end(ctx.req.method === 'HEAD' ? undefined : data);
  });
}
