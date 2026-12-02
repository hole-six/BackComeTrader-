// Admin catalogue and content: exchanges/brokers (+ partner codes, rebate rules), events (+ statistics), reward
// inventory (+ statistics), reward histories (redemption delivery), campaigns (+ statistics), app blog posts and categories.
import { ok, fail, HttpError } from '../lib/http.mjs';
import { readMultipart } from '../lib/multipart.mjs';
import { toCents, num } from '../lib/money.mjs';
import { parseRules } from '../lib/rebates.mjs';
import {
  requireAdmin, body, assertValid, str, optStr, bool, int, numOr, idParam, pageParams, pageInfo, iso, likeClause, toMs, slugify, SLUG_RE, json, dateStr, DAY,
} from '../lib/api.mjs';
import { exchangeShape } from '../lib/shapes.mjs';
import { displayFields, adminDisplay } from '../lib/broker-display.mjs';
import { campaignShape, postShape, EVENT_TYPES } from './public.mjs';

const CAMPAIGN_TAGS = ['On going', 'Ended', 'Coming soon', 'Exclusive', 'Backcom'];
const url = (v) => !v || /^(https?:\/\/|\/)/i.test(String(v));

/**
 * Read a JSON body, or a multipart form (the source admin posts multipart with optional image files): file fields are
 * stored as uploads and replaced by their URL.
 */
async function formBody(app, ctx, me, fileFields = ['thumbnail', 'thumbnail_vi', 'logo']) {
  if (!String(ctx.req.headers['content-type'] || '').startsWith('multipart/')) return body(ctx, 256 * 1024);
  const { fields, files } = await readMultipart(ctx.req, 6 * 1024 * 1024);
  const out = { ...fields };
  for (const f of files) {
    if (!fileFields.includes(f.field)) continue;
    out[f.field] = app.storage.save(f.data, { kinds: ['image'], maxBytes: 2 * 1024 * 1024, folder: 'cms', ownerId: me.id }).url;
  }
  for (const [k, v] of Object.entries(out)) if (v === 'true' || v === 'false') out[k] = v === 'true';
  return out;
}

export function registerAdminContentRoutes(route, app) {
  const { db, audit } = app;
  const P = (s) => db.prepare(s);
  // every exchange / partner-code write is audited here, and also refreshes GET /api/public/brokers (routes/public.mjs)
  const log = (ctx, actor, action, targetType, targetId, payload) => {
    if (targetType === 'exchange' || targetType === 'partner_code') app.publicBrokers?.bust();
    return audit.log(actor, action, { targetType, targetId, payload, ip: ctx.ip });
  };
  const t = () => app.now();

  // ============================================================================================== exchanges / brokers
  // Supported brokers (server/lib/supported.mjs): admin lists show only the offered venues unless ?include_hidden=1;
  // a hidden venue keeps its row and history but cannot be switched back on from the admin (409 venue_hidden).
  const venues = app.venues;
  const showHidden = (q) => ['1', 'true'].includes(String(q.get('include_hidden') || ''));
  const hiddenErr = () => new HttpError(409, 'venue_hidden', { errors: { status: ['venue_hidden'] } });
  const exAdmin = (e) => ({ ...exchangeShape(e, { admin: true }), rules: parseRules(e), supported: venues.has(e), hidden: !venues.has(e),
    partner_codes: P('SELECT * FROM partner_codes WHERE exchange_id = ? ORDER BY is_default DESC, id').all(e.id).map(pcShape),
    connections: P(`SELECT COUNT(*) AS n FROM user_exchanges WHERE exchange_id = ? AND status = 'approved'`).get(e.id).n + P(`SELECT COUNT(*) AS n FROM user_forex_exchanges WHERE exchange_id = ? AND status = 'approved'`).get(e.id).n,
    display: adminDisplay(e) });
  const pcShape = (c) => ({ id: c.id, exchange_id: c.exchange_id, code: c.code, label: c.label, link: c.link, tier: c.tier, is_default: Boolean(c.is_default), status: c.status, created_at: iso(c.created_at) });

  route('GET', '/api/admin/brokers', (ctx) => { requireAdmin(app, ctx, 'exchanges.read'); ok(ctx.res, P('SELECT * FROM brokers ORDER BY name').all().map((b) => ({ ...b, is_master: Boolean(b.is_master) }))); });
  route('GET', '/api/admin/exchanges/filter', (ctx) => {
    requireAdmin(app, ctx, 'exchanges.read');
    const all = showHidden(ctx.url.searchParams);
    ok(ctx.res, P(`SELECT id, name, slug, logo, broker_type, status FROM exchanges ${all ? '' : `WHERE ${venues.sql('slug')}`} ORDER BY order_id, name`).all());
  });
  route('GET', '/api/admin/exchanges', (ctx) => {
    requireAdmin(app, ctx, 'exchanges.read');
    const q = ctx.url.searchParams;
    const where = showHidden(q) ? [] : [venues.sql('slug')];
    const args = [];
    if (['active', 'inactive'].includes(q.get('status'))) { where.push('status = ?'); args.push(q.get('status')); }
    if (['crypto', 'forex'].includes(q.get('broker_type'))) { where.push('broker_type = ?'); args.push(q.get('broker_type')); }
    if (int(q.get('broker_id'))) { where.push('broker_id = ?'); args.push(int(q.get('broker_id'))); }
    const s = str(q.get('search'));
    if (s) { const l = likeClause(['name', 'slug', 'ref_code'], s); where.push(l.sql); args.push(...l.args); }
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const sortBy = q.get('sort_by') === 'name' ? 'name' : q.get('sort_by') === 'created_at' ? 'created_at' : 'order_id';
    const dir = q.get('sort_direction') === 'desc' ? 'DESC' : 'ASC';
    const rows = P(`SELECT * FROM exchanges ${w} ORDER BY ${sortBy} ${dir}, id`).all(...args);
    if (q.get('paginate') === 'false') return ok(ctx.res, rows.map(exAdmin));
    const { page, perPage, offset } = pageParams(q, { perPage: 20 });
    ok(ctx.res, { exchanges: rows.slice(offset, offset + perPage).map(exAdmin), pagination: pageInfo(rows.length, page, perPage) });
  });
  const getEx = (ctx) => {
    const e = P('SELECT * FROM exchanges WHERE id = ? OR slug = ?').get(Number(ctx.params.id) || -1, ctx.params.id);
    if (!e) throw new HttpError(404, 'not_found');
    return e;
  };
  route('GET', '/api/admin/exchanges/:id', (ctx) => { requireAdmin(app, ctx, 'exchanges.read'); ok(ctx.res, exAdmin(getEx(ctx))); });

  const DISPLAY_ONLY = ['ib_share_pct', 'payout_cadence', 'payout_time', 'payout_time_en', 'ib_code', 'ib_url', 'account_types', 'highlight', 'partner_code', 'signup_url'];
  const EX_NUM = ['auto_rate', 'auto_profit', 'manual_rate', 'manual_profit', 'spot_maker_fee', 'spot_taker_fee', 'future_maker_fee', 'future_taker_fee', 'rating', 'volume_24h', 'active_trader', 'order_id'];
  const EX_TXT = { description: 5000, detail: 5000, tutorial_url: 500, uuid_guide_url: 500, website: 500, auto_link: 500, manual_link: 500, ref_code: 100, logo: 500 };
  function exFields(b, existing) {
    const e = {};
    const f = {};
    if (!existing || 'name' in b) { const v = str(b.name); if (!v || v.length > 100) e.name = ['required']; else f.name = v; }
    if (!existing || 'slug' in b || 'name' in b) { const v = str(b.slug) || slugify(f.name || existing?.name); if (!SLUG_RE.test(v)) e.slug = ['invalid']; else f.slug = v; }
    if ('status' in b) { if (!['active', 'inactive'].includes(b.status)) e.status = ['invalid']; else f.status = b.status; }
    if (!existing || 'broker_type' in b) { if (!['crypto', 'forex'].includes(b.broker_type)) e.broker_type = ['invalid']; else f.broker_type = b.broker_type; }
    if ('allow_connect' in b) f.allow_connect = bool(b.allow_connect) ? 1 : 0;
    if ('broker_id' in b) f.broker_id = int(b.broker_id);
    // An empty number field (null / '') leaves the column unchanged: forms send null for blank inputs.
    for (const k of EX_NUM) if (k in b && b[k] !== null && b[k] !== '') { const v = numOr(b[k], NaN); if (!Number.isFinite(v) || v < 0 || (k.endsWith('_fee') && v > 100) || (k === 'rating' && v > 5)) e[k] = ['invalid']; else f[k] = v; }
    for (const [k, max] of Object.entries(EX_TXT)) if (k in b) { const v = optStr(b[k]); if (v && (v.length > max || (/(url|link|logo|website)/.test(k) && !url(v)))) e[k] = ['invalid']; else f[k] = v; }
    if ('connection_fields' in b) { const v = typeof b.connection_fields === 'string' ? json(b.connection_fields, null) : b.connection_fields; if (v !== null && !Array.isArray(v)) e.connection_fields = ['invalid']; else f.connection_fields = v ? JSON.stringify(v) : null; }
    if ('api_config' in b) { const v = typeof b.api_config === 'string' ? json(b.api_config, null) : b.api_config; f.api_config = v ? JSON.stringify(v) : null; }
    if ('rebate_rules' in b) {
      const r = typeof b.rebate_rules === 'string' ? json(b.rebate_rules, null) : b.rebate_rules;
      if (!r || typeof r !== 'object') e.rebate_rules = ['invalid'];
      else {
        for (const k of ['total_pct', 'exchange_pct', 'backcom_pct', 'commission_pct', 'ib_share_pct', 'per_lot_usd']) if (r[k] != null && !(Number(r[k]) >= 0 && Number(r[k]) <= (k === 'per_lot_usd' ? 1000 : 100))) e[`rebate_rules.${k}`] = ['invalid'];
        if (r.commission_pct != null && Number(r.commission_pct) === 0) e['rebate_rules.commission_pct'] = ['invalid'];
        if (r.mode && !['approve', 'auto', 'import'].includes(r.mode)) e['rebate_rules.mode'] = ['invalid'];
        f.rebate_rules = JSON.stringify(r);
      }
    }
    for (const k of ['api_key', 'api_secret', 'api_passphrase']) if (b[k]) e[k] = ['store_in_env'];
    return { e, f };
  }
  route('POST', '/api/admin/exchanges', async (ctx) => {
    const me = requireAdmin(app, ctx, 'exchanges.write');
    const b = await formBody(app, ctx, me);
    const { e, f } = exFields(b, null);
    if (!e.slug && P('SELECT 1 FROM exchanges WHERE slug = ?').get(f.slug)) e.slug = ['taken'];
    assertValid(e);
    if (!venues.has(f.slug)) { f.status = 'inactive'; f.allow_connect = 0; } // a draft until the venue is supported
    const keys = Object.keys(f);
    const id = Number(P(`INSERT INTO exchanges (${keys.join(', ')}, created_at, updated_at) VALUES (${keys.map(() => '?').join(', ')}, ?, ?)`).run(...keys.map((k) => f[k]), t(), t()).lastInsertRowid);
    log(ctx, me, 'exchange.create', 'exchange', id, f);
    ok(ctx.res, exAdmin(P('SELECT * FROM exchanges WHERE id = ?').get(id)), 'created', 201);
  });
  const updateEx = async (ctx) => {
    const me = requireAdmin(app, ctx, 'exchanges.write');
    const ex = getEx(ctx);
    const b = await formBody(app, ctx, me);
    const { e, f } = exFields(b, ex);
    // display fields (lib/broker-display.mjs) may ride along with a catalogue update
    const dsp = displayFields(Object.fromEntries(DISPLAY_ONLY.filter((k) => k in b).map((k) => [k, b[k]])), ex);
    Object.assign(e, dsp.e); Object.assign(f, dsp.f);
    if (f.slug && f.slug !== ex.slug && P('SELECT 1 FROM exchanges WHERE slug = ? AND id <> ?').get(f.slug, ex.id)) e.slug = ['taken'];
    assertValid(e);
    if (!venues.has(f.slug || ex.slug)) {
      if (f.status === 'active' || f.allow_connect === 1) throw hiddenErr();
      f.status = 'inactive'; f.allow_connect = 0;
    }
    const keys = Object.keys(f);
    if (keys.length) P(`UPDATE exchanges SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`).run(...keys.map((k) => f[k]), t(), ex.id);
    if ('ref_code' in dsp.f || 'auto_link' in dsp.f) syncPartnerFromDisplay(ex.id);
    log(ctx, me, 'exchange.update', 'exchange', ex.id, Object.fromEntries(keys.map((k) => [k, [ex[k] ?? null, f[k]]])));
    ok(ctx.res, exAdmin(P('SELECT * FROM exchanges WHERE id = ?').get(ex.id)), 'updated');
  };
  route('PUT', '/api/admin/exchanges/:id', updateEx);

  // ---- display fields (owner: "Admin must be able to edit these numbers and what is displayed"): the homepage Rebate
  // Terminal, the broker pages, the footer chips and the /app connect flow read them from GET /api/public/brokers.
  // Same permission as the catalogue (exchanges.read / exchanges.write); every save is one audited 'exchange.display'
  // row with [before, after] per changed column, and the public endpoint answers the new values on the next request.
  route('GET', '/api/admin/exchanges/:id/display', (ctx) => { requireAdmin(app, ctx, 'exchanges.read'); ok(ctx.res, adminDisplay(getEx(ctx))); });
  route('PUT', '/api/admin/exchanges/:id/display', async (ctx) => {
    const me = requireAdmin(app, ctx, 'exchanges.write');
    const ex = getEx(ctx);
    const b = await body(ctx, 64 * 1024);
    const { e, f } = displayFields(b, ex);
    assertValid(e);
    if (f.status === 'active' && !venues.has(ex)) throw hiddenErr();
    const keys = Object.keys(f).filter((k) => k === 'display_aliases' || String(ex[k] ?? '') !== String(f[k] ?? ''));
    if (!keys.length) return ok(ctx.res, adminDisplay(ex), 'unchanged');
    P(`UPDATE exchanges SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`).run(...keys.map((k) => f[k]), t(), ex.id);
    if (keys.includes('ref_code') || keys.includes('auto_link')) syncPartnerFromDisplay(ex.id);
    log(ctx, me, 'exchange.display', 'exchange', ex.id, Object.fromEntries(keys.filter((k) => k !== 'display_aliases').map((k) => [k, [ex[k] ?? null, f[k]]])));
    ok(ctx.res, adminDisplay(P('SELECT * FROM exchanges WHERE id = ?').get(ex.id)), 'updated');
  });
  route('PATCH', '/api/admin/exchanges/:id/status', async (ctx) => {
    const me = requireAdmin(app, ctx, 'exchanges.write');
    const ex = getEx(ctx);
    const b = await body(ctx);
    if (!['active', 'inactive'].includes(b.status)) throw new HttpError(422, 'validation_failed', { errors: { status: ['invalid'] } });
    if (b.status === 'active' && !venues.has(ex)) throw hiddenErr();
    P('UPDATE exchanges SET status = ?, updated_at = ? WHERE id = ?').run(b.status, t(), ex.id);
    log(ctx, me, 'exchange.status', 'exchange', ex.id, { status: b.status });
    ok(ctx.res, exAdmin(P('SELECT * FROM exchanges WHERE id = ?').get(ex.id)));
  });
  route('DELETE', '/api/admin/exchanges/:id', (ctx) => {
    const me = requireAdmin(app, ctx, 'exchanges.write');
    const ex = getEx(ctx);
    const used = P(`SELECT 1 FROM user_exchanges WHERE exchange_id = ? UNION SELECT 1 FROM user_forex_exchanges WHERE exchange_id = ? UNION SELECT 1 FROM transactions WHERE exchange_id = ? UNION SELECT 1 FROM affiliate_data WHERE exchange_id = ? LIMIT 1`).get(ex.id, ex.id, ex.id, ex.id);
    if (used) {
      P(`UPDATE exchanges SET status = 'inactive', updated_at = ? WHERE id = ?`).run(t(), ex.id);
      log(ctx, me, 'exchange.deactivate', 'exchange', ex.id, null);
      return ok(ctx.res, null, 'deactivated');
    }
    P('DELETE FROM exchanges WHERE id = ?').run(ex.id);
    log(ctx, me, 'exchange.delete', 'exchange', ex.id, { name: ex.name });
    ok(ctx.res, null, 'deleted');
  });

  // partner codes (signup links / referral codes per exchange)
  route('GET', '/api/admin/exchanges/:id/partner-codes', (ctx) => { requireAdmin(app, ctx, 'exchanges.read'); ok(ctx.res, P('SELECT * FROM partner_codes WHERE exchange_id = ? ORDER BY is_default DESC, id').all(getEx(ctx).id).map(pcShape)); });
  const pcFields = (b) => {
    const e = {};
    const f = {};
    if ('code' in b) { const v = str(b.code); if (!/^[A-Za-z0-9_.-]{2,64}$/.test(v)) e.code = ['invalid']; else f.code = v; }
    if ('link' in b) { const v = optStr(b.link); if (v && (!/^https?:\/\//i.test(v) || v.length > 500)) e.link = ['invalid']; else f.link = v; }
    if ('label' in b) f.label = optStr(b.label)?.slice(0, 100) ?? null;
    if ('tier' in b) f.tier = optStr(b.tier)?.slice(0, 60) ?? null;
    if ('status' in b) { if (!['active', 'inactive'].includes(b.status)) e.status = ['invalid']; else f.status = b.status; }
    if ('is_default' in b) f.is_default = bool(b.is_default) ? 1 : 0;
    return { e, f };
  };
  const syncDefault = (exId) => {
    const d = P('SELECT * FROM partner_codes WHERE exchange_id = ? AND is_default = 1 ORDER BY id LIMIT 1').get(exId);
    if (d) P('UPDATE exchanges SET ref_code = ?, auto_link = COALESCE(?, auto_link), updated_at = ? WHERE id = ?').run(d.code, d.link, t(), exId);
  };
  // the partner code / signup link edited on the display form becomes the exchange's default partner_codes row (the
  // previous default stays active as a non-default row, so its links keep resolving)
  const syncPartnerFromDisplay = (exId) => {
    const ex = P('SELECT id, ref_code, auto_link FROM exchanges WHERE id = ?').get(exId);
    if (!ex || !ex.ref_code) return;
    const row = P('SELECT * FROM partner_codes WHERE exchange_id = ? AND code = ?').get(exId, ex.ref_code);
    P('UPDATE partner_codes SET is_default = 0 WHERE exchange_id = ?').run(exId);
    if (row) P(`UPDATE partner_codes SET is_default = 1, status = 'active', link = ?, updated_at = ? WHERE id = ?`).run(ex.auto_link || null, t(), row.id);
    else P(`INSERT INTO partner_codes (exchange_id, code, label, link, is_default, status, created_at, updated_at) VALUES (?,?,?,?,1,'active',?,?)`).run(exId, ex.ref_code, 'admin', ex.auto_link || null, t(), t());
  };
  route('POST', '/api/admin/exchanges/:id/partner-codes', async (ctx) => {
    const me = requireAdmin(app, ctx, 'exchanges.write');
    const ex = getEx(ctx);
    const b = await body(ctx);
    const { e, f } = pcFields(b);
    if (!f.code) e.code ||= ['required'];
    assertValid(e);
    if (f.is_default) P('UPDATE partner_codes SET is_default = 0 WHERE exchange_id = ?').run(ex.id);
    const id = Number(P('INSERT INTO partner_codes (exchange_id, code, label, link, tier, is_default, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(ex.id, f.code, f.label ?? null, f.link ?? null, f.tier ?? null, f.is_default ?? 0, f.status || 'active', t(), t()).lastInsertRowid);
    syncDefault(ex.id);
    log(ctx, me, 'partner_code.create', 'exchange', ex.id, f);
    ok(ctx.res, pcShape(P('SELECT * FROM partner_codes WHERE id = ?').get(id)), 'created', 201);
  });
  route('PUT', '/api/admin/partner-codes/:id', async (ctx) => {
    const me = requireAdmin(app, ctx, 'exchanges.write');
    const pc = P('SELECT * FROM partner_codes WHERE id = ?').get(idParam(ctx));
    if (!pc) return fail(ctx.res, 404, 'not_found');
    const { e, f } = pcFields(await body(ctx));
    assertValid(e);
    if (f.is_default) P('UPDATE partner_codes SET is_default = 0 WHERE exchange_id = ?').run(pc.exchange_id);
    const keys = Object.keys(f);
    if (keys.length) P(`UPDATE partner_codes SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`).run(...keys.map((k) => f[k]), t(), pc.id);
    syncDefault(pc.exchange_id);
    log(ctx, me, 'partner_code.update', 'partner_code', pc.id, f);
    ok(ctx.res, pcShape(P('SELECT * FROM partner_codes WHERE id = ?').get(pc.id)));
  });
  route('DELETE', '/api/admin/partner-codes/:id', (ctx) => {
    const me = requireAdmin(app, ctx, 'exchanges.write');
    const pc = P('SELECT * FROM partner_codes WHERE id = ?').get(idParam(ctx));
    if (!pc) return fail(ctx.res, 404, 'not_found');
    P('DELETE FROM partner_codes WHERE id = ?').run(pc.id);
    log(ctx, me, 'partner_code.delete', 'partner_code', pc.id, { code: pc.code });
    ok(ctx.res, null, 'deleted');
  });

  // ============================================================================================== events
  const evShape = (e) => ({ id: e.id, slug: e.slug, title: e.title, en_title: e.en_title, type: e.type, reward_point: e.reward_point, status: e.status, thumbnail: e.thumbnail,
    description: e.description, en_description: e.en_description, details: e.details, en_details: e.en_details, start_date: iso(e.start_date), end_date: iso(e.end_date),
    social_link: e.social_link, is_check: Boolean(e.is_check), config: json(e.config, {}), condition: json(e.condition, []), phase: app.rewards.phase(e),
    claims: P('SELECT COUNT(*) AS n FROM event_claims WHERE event_id = ?').get(e.id).n, created_at: iso(e.created_at), updated_at: iso(e.updated_at) });
  const evFields = (b, existing) => {
    const e = {};
    const f = {};
    if (!existing || 'title' in b) { const v = str(b.title); if (!v || v.length > 255) e.title = ['required']; else f.title = v; }
    if (!existing || 'slug' in b) { const v = str(b.slug) || slugify(f.title || existing?.title).replace(/[^a-z0-9_-]/g, ''); if (!/^[a-z0-9_-]+$/.test(v)) e.slug = ['invalid']; else f.slug = v; }
    if (!existing || 'type' in b) { if (!(b.type in EVENT_TYPES)) e.type = ['invalid']; else f.type = b.type; }
    if ('reward_point' in b) { const v = int(b.reward_point, -1); if (v < 0) e.reward_point = ['invalid']; else f.reward_point = v; }
    if ('status' in b) { if (!['active', 'inactive'].includes(b.status)) e.status = ['invalid']; else f.status = b.status; }
    for (const k of ['en_title', 'description', 'en_description', 'details', 'en_details']) if (k in b) f[k] = optStr(b[k])?.slice(0, 20_000) ?? null;
    if ('thumbnail' in b) { const v = optStr(b.thumbnail); if (v && (v.length > 500 || !url(v))) e.thumbnail = ['invalid']; else f.thumbnail = v; }
    if ('social_link' in b) { const v = optStr(b.social_link); if (v && !/^https?:\/\//i.test(v)) e.social_link = ['invalid']; else f.social_link = v; }
    if ('is_check' in b) f.is_check = bool(b.is_check) ? 1 : 0;
    if ('start_date' in b) f.start_date = toMs(b.start_date);
    if ('end_date' in b) f.end_date = toMs(b.end_date);
    const sd = f.start_date ?? existing?.start_date, ed = f.end_date ?? existing?.end_date;
    if (sd && ed && ed < sd) e.end_date = ['after_start'];
    for (const k of ['config', 'condition']) if (k in b) { const v = typeof b[k] === 'string' ? json(b[k], undefined) : b[k]; if (v === undefined) e[k] = ['invalid']; else f[k] = v == null ? null : JSON.stringify(v); }
    return { e, f };
  };
  const getEvent = (ctx) => {
    const e = P('SELECT * FROM events WHERE id = ? OR slug = ?').get(Number(ctx.params.id) || -1, ctx.params.id);
    if (!e) throw new HttpError(404, 'not_found');
    return e;
  };
  route('GET', '/api/admin/events/statistics', (ctx) => {
    requireAdmin(app, ctx, 'events.write');
    const c = P(`SELECT COUNT(*) AS total, SUM(status = 'active') AS active, SUM(status = 'inactive') AS inactive FROM events`).get();
    ok(ctx.res, { total_events: c.total, active_events: c.active || 0, inactive_events: c.inactive || 0,
      total_rewards_distributed: P('SELECT COALESCE(SUM(points),0) AS n FROM event_claims').get().n, total_claims: P('SELECT COUNT(*) AS n FROM event_claims').get().n,
      events_by_type: P('SELECT type, COUNT(*) AS count FROM events GROUP BY type').all(),
      top_events: P('SELECT e.id, e.title, COUNT(c.id) AS claims, COALESCE(SUM(c.points),0) AS points FROM events e LEFT JOIN event_claims c ON c.event_id = e.id GROUP BY e.id ORDER BY claims DESC LIMIT 10').all() });
  });
  route('POST', '/api/admin/events/bulk-update-status', async (ctx) => {
    const me = requireAdmin(app, ctx, 'events.write');
    const b = await body(ctx);
    if (!['active', 'inactive'].includes(b.status) || !Array.isArray(b.event_ids)) throw new HttpError(422, 'validation_failed', { errors: { status: ['invalid'] } });
    let n = 0;
    for (const id of b.event_ids.slice(0, 500)) n += P('UPDATE events SET status = ?, updated_at = ? WHERE id = ?').run(b.status, t(), Number(id)).changes;
    log(ctx, me, 'event.bulk_status', 'event', null, { ids: b.event_ids.slice(0, 500), status: b.status });
    ok(ctx.res, { updated: n });
  });
  route('GET', '/api/admin/events', (ctx) => {
    requireAdmin(app, ctx, 'events.write');
    const q = ctx.url.searchParams;
    const where = [];
    const args = [];
    if (['active', 'inactive'].includes(q.get('status'))) { where.push('status = ?'); args.push(q.get('status')); }
    if (q.get('type') in EVENT_TYPES) { where.push('type = ?'); args.push(q.get('type')); }
    const sd = dateStr(q.get('start_date_from'));
    if (sd) { where.push('start_date >= ?'); args.push(Date.parse(sd + 'T00:00:00Z')); }
    const s = str(q.get('search'));
    if (s) { const l = likeClause(['title', 'en_title', 'slug'], s); where.push(l.sql); args.push(...l.args); }
    const { page, perPage, offset } = pageParams(q, { perPage: 15 });
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = P(`SELECT COUNT(*) AS n FROM events ${w}`).get(...args).n;
    const rows = P(`SELECT * FROM events ${w} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...args, perPage, offset);
    ok(ctx.res, { events: rows.map(evShape), pagination: pageInfo(total, page, perPage, rows.length) });
  });
  route('GET', '/api/admin/events/:id', (ctx) => { requireAdmin(app, ctx, 'events.write'); ok(ctx.res, evShape(getEvent(ctx))); });
  route('POST', '/api/admin/events', async (ctx) => {
    const me = requireAdmin(app, ctx, 'events.write');
    const b = await formBody(app, ctx, me);
    const { e, f } = evFields(b, null);
    if (!e.slug && P('SELECT 1 FROM events WHERE slug = ?').get(f.slug)) e.slug = ['taken'];
    assertValid(e);
    const keys = Object.keys(f);
    const id = Number(P(`INSERT INTO events (${keys.join(', ')}, created_at, updated_at) VALUES (${keys.map(() => '?').join(', ')}, ?, ?)`).run(...keys.map((k) => f[k]), t(), t()).lastInsertRowid);
    log(ctx, me, 'event.create', 'event', id, { title: f.title, reward_point: f.reward_point });
    ok(ctx.res, evShape(P('SELECT * FROM events WHERE id = ?').get(id)), 'created', 201);
  });
  route('PUT', '/api/admin/events/:id', async (ctx) => {
    const me = requireAdmin(app, ctx, 'events.write');
    const ev = getEvent(ctx);
    const b = await formBody(app, ctx, me);
    const { e, f } = evFields(b, ev);
    if (f.slug && f.slug !== ev.slug && P('SELECT 1 FROM events WHERE slug = ? AND id <> ?').get(f.slug, ev.id)) e.slug = ['taken'];
    assertValid(e);
    const keys = Object.keys(f);
    if (keys.length) P(`UPDATE events SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`).run(...keys.map((k) => f[k]), t(), ev.id);
    log(ctx, me, 'event.update', 'event', ev.id, Object.keys(f));
    ok(ctx.res, evShape(P('SELECT * FROM events WHERE id = ?').get(ev.id)), 'updated');
  });
  route('DELETE', '/api/admin/events/:id', (ctx) => {
    const me = requireAdmin(app, ctx, 'events.write');
    const ev = getEvent(ctx);
    if (P('SELECT 1 FROM event_claims WHERE event_id = ? LIMIT 1').get(ev.id)) {
      P(`UPDATE events SET status = 'inactive', updated_at = ? WHERE id = ?`).run(t(), ev.id);
      log(ctx, me, 'event.deactivate', 'event', ev.id, null);
      return ok(ctx.res, null, 'deactivated');
    }
    P('DELETE FROM events WHERE id = ?').run(ev.id);
    log(ctx, me, 'event.delete', 'event', ev.id, { title: ev.title });
    ok(ctx.res, null, 'deleted');
  });

  // ============================================================================================== reward inventory
  const itemAdmin = (it) => ({ ...app.rewards.itemShape(it), cash_amount: it.cash_amount_cents == null ? null : num(it.cash_amount_cents) });
  const itemFields = (b, existing) => {
    const e = {};
    const f = {};
    if (!existing || 'name' in b) { const v = str(b.name); if (!v || v.length > 255) e.name = ['required']; else f.name = v; }
    if (!existing || 'slug' in b) { const v = str(b.slug) || slugify(f.name || existing?.name); if (!SLUG_RE.test(v)) e.slug = ['invalid']; else f.slug = v; }
    if (!existing || 'type' in b) { if (!['swag', 'cash'].includes(b.type)) e.type = ['invalid']; else f.type = b.type; }
    if ('status' in b) { if (!['active', 'inactive'].includes(b.status)) e.status = ['invalid']; else f.status = b.status; }
    if (!existing || 'point' in b) { const v = int(b.point, 0); if (v < 1) e.point = ['min']; else f.point = v; }
    if ('unit' in b) { if (!['pcs', 'set', 'cash'].includes(b.unit)) e.unit = ['invalid']; else f.unit = b.unit; }
    if ('stock' in b) { const v = int(b.stock, -1); if (v < 0) e.stock = ['invalid']; else f.stock = v; }
    if ('limit_per_user' in b) { const v = int(b.limit_per_user, -1); if (v < 0) e.limit_per_user = ['invalid']; else f.limit_per_user = v; }
    if ('cash_amount' in b) { const c = b.cash_amount === null || b.cash_amount === '' ? null : toCents(b.cash_amount); f.cash_amount_cents = c; }
    const type = f.type || existing?.type;
    const cash = 'cash_amount_cents' in f ? f.cash_amount_cents : existing?.cash_amount_cents;
    if (type === 'cash' && !(cash > 0)) e.cash_amount = ['required'];
    if ('available_countries' in b) { const v = Array.isArray(b.available_countries) ? b.available_countries : json(b.available_countries, []); f.available_countries = Array.isArray(v) && v.length ? JSON.stringify(v.map((x) => String(x).toUpperCase().slice(0, 2))) : null; }
    for (const k of ['en_name', 'description', 'en_description']) if (k in b) f[k] = optStr(b[k])?.slice(0, 5000) ?? null;
    if ('thumbnail' in b) { const v = optStr(b.thumbnail); if (v && (v.length > 500 || !url(v))) e.thumbnail = ['invalid']; else f.thumbnail = v; }
    return { e, f };
  };
  const getItem = (ctx) => {
    const it = P('SELECT * FROM reward_items WHERE id = ? OR slug = ?').get(Number(ctx.params.id) || -1, ctx.params.id);
    if (!it) throw new HttpError(404, 'not_found');
    return it;
  };
  route('GET', '/api/admin/reward-inventory/statistics', (ctx) => {
    requireAdmin(app, ctx, 'rewards.read');
    const c = P(`SELECT COUNT(*) AS total, SUM(status = 'active') AS active, SUM(status = 'inactive') AS inactive, SUM(stock = 0) AS oos, COALESCE(SUM(stock * point),0) AS value FROM reward_items`).get();
    ok(ctx.res, { total_items: c.total, active_items: c.active || 0, inactive_items: c.inactive || 0, out_of_stock_items: c.oos || 0, total_stock_value: c.value,
      items_by_type: P('SELECT type, COUNT(*) AS count FROM reward_items GROUP BY type').all(),
      redemptions: P('SELECT status, COUNT(*) AS count, COALESCE(SUM(points),0) AS points FROM reward_histories GROUP BY status').all() });
  });
  const bulk = (field, perm) => async (ctx) => {
    const me = requireAdmin(app, ctx, perm);
    const b = await body(ctx);
    const ids = Array.isArray(b.item_ids) ? b.item_ids.map(Number).filter(Number.isInteger).slice(0, 500) : [];
    let n = 0;
    if (field === 'status') {
      if (!['active', 'inactive'].includes(b.status)) throw new HttpError(422, 'validation_failed', { errors: { status: ['invalid'] } });
      for (const id of ids) n += P('UPDATE reward_items SET status = ?, updated_at = ? WHERE id = ?').run(b.status, t(), id).changes;
    } else {
      const stock = int(b.stock, -1);
      if (stock < 0) throw new HttpError(422, 'validation_failed', { errors: { stock: ['invalid'] } });
      for (const id of ids) n += P('UPDATE reward_items SET stock = ?, updated_at = ? WHERE id = ?').run(stock, t(), id).changes;
    }
    log(ctx, me, `reward_item.bulk_${field}`, 'reward_item', null, { ids, value: b[field] });
    ok(ctx.res, { updated: n });
  };
  route('POST', '/api/admin/reward-inventory/bulk-update-status', bulk('status', 'rewards.write'));
  route('POST', '/api/admin/reward-inventory/bulk-update-stock', bulk('stock', 'rewards.write'));
  route('GET', '/api/admin/reward-inventory', (ctx) => {
    requireAdmin(app, ctx, 'rewards.read');
    const q = ctx.url.searchParams;
    const where = [];
    const args = [];
    if (['swag', 'cash'].includes(q.get('type'))) { where.push('type = ?'); args.push(q.get('type')); }
    if (['active', 'inactive'].includes(q.get('status'))) { where.push('status = ?'); args.push(q.get('status')); }
    if (int(q.get('min_points')) != null) { where.push('point >= ?'); args.push(int(q.get('min_points'))); }
    if (int(q.get('max_points')) != null) { where.push('point <= ?'); args.push(int(q.get('max_points'))); }
    if (q.get('in_stock') === 'true') where.push('stock > 0');
    if (q.get('in_stock') === 'false') where.push('stock = 0');
    const s = str(q.get('search'));
    if (s) { const l = likeClause(['name', 'en_name', 'slug'], s); where.push(l.sql); args.push(...l.args); }
    const { page, perPage, offset } = pageParams(q, { perPage: 15 });
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = P(`SELECT COUNT(*) AS n FROM reward_items ${w}`).get(...args).n;
    const rows = P(`SELECT * FROM reward_items ${w} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...args, perPage, offset);
    ok(ctx.res, { reward_inventories: rows.map(itemAdmin), pagination: pageInfo(total, page, perPage, rows.length) });
  });
  route('GET', '/api/admin/reward-inventory/:id', (ctx) => { requireAdmin(app, ctx, 'rewards.read'); ok(ctx.res, itemAdmin(getItem(ctx))); });
  route('POST', '/api/admin/reward-inventory', async (ctx) => {
    const me = requireAdmin(app, ctx, 'rewards.write');
    const b = await formBody(app, ctx, me);
    const { e, f } = itemFields(b, null);
    if (!e.slug && P('SELECT 1 FROM reward_items WHERE slug = ?').get(f.slug)) e.slug = ['taken'];
    assertValid(e);
    const keys = Object.keys(f);
    const id = Number(P(`INSERT INTO reward_items (${keys.join(', ')}, created_at, updated_at) VALUES (${keys.map(() => '?').join(', ')}, ?, ?)`).run(...keys.map((k) => f[k]), t(), t()).lastInsertRowid);
    log(ctx, me, 'reward_item.create', 'reward_item', id, f);
    ok(ctx.res, itemAdmin(P('SELECT * FROM reward_items WHERE id = ?').get(id)), 'created', 201);
  });
  route('PUT', '/api/admin/reward-inventory/:id', async (ctx) => {
    const me = requireAdmin(app, ctx, 'rewards.write');
    const it = getItem(ctx);
    const b = await formBody(app, ctx, me);
    const { e, f } = itemFields(b, it);
    if (f.slug && f.slug !== it.slug && P('SELECT 1 FROM reward_items WHERE slug = ? AND id <> ?').get(f.slug, it.id)) e.slug = ['taken'];
    assertValid(e);
    const keys = Object.keys(f);
    if (keys.length) P(`UPDATE reward_items SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`).run(...keys.map((k) => f[k]), t(), it.id);
    log(ctx, me, 'reward_item.update', 'reward_item', it.id, f);
    ok(ctx.res, itemAdmin(P('SELECT * FROM reward_items WHERE id = ?').get(it.id)), 'updated');
  });
  route('DELETE', '/api/admin/reward-inventory/:id', (ctx) => {
    const me = requireAdmin(app, ctx, 'rewards.write');
    const it = getItem(ctx);
    if (P('SELECT 1 FROM reward_histories WHERE reward_item_id = ? LIMIT 1').get(it.id)) {
      P(`UPDATE reward_items SET status = 'inactive', updated_at = ? WHERE id = ?`).run(t(), it.id);
      log(ctx, me, 'reward_item.deactivate', 'reward_item', it.id, null);
      return ok(ctx.res, null, 'deactivated');
    }
    P('DELETE FROM reward_items WHERE id = ?').run(it.id);
    log(ctx, me, 'reward_item.delete', 'reward_item', it.id, { name: it.name });
    ok(ctx.res, null, 'deleted');
  });

  // ============================================================================================== reward histories (redemptions)
  const histShape = (h) => ({ id: h.id, user_id: h.user_id, user: { id: h.user_id, name: h.u_name, email: h.u_email }, item: { id: h.reward_item_id, name: h.i_name, slug: h.i_slug },
    type: h.type, points: h.points, quantity: h.quantity, status: h.status, note: h.note, recipient_info: json(h.recipient_info), transaction_id: h.transaction_id,
    created_at: iso(h.created_at), updated_at: iso(h.updated_at) });
  const HQ = `SELECT h.*, u.name AS u_name, u.email AS u_email, i.name AS i_name, i.slug AS i_slug FROM reward_histories h JOIN users u ON u.id = h.user_id JOIN reward_items i ON i.id = h.reward_item_id`;
  route('GET', '/api/admin/reward-histories', (ctx) => {
    requireAdmin(app, ctx, 'rewards.read');
    const q = ctx.url.searchParams;
    const where = [];
    const args = [];
    if (['swag', 'cash'].includes(q.get('type'))) { where.push('h.type = ?'); args.push(q.get('type')); }
    if (['Pending', 'Delivery', 'Complete'].includes(q.get('status'))) { where.push('h.status = ?'); args.push(q.get('status')); }
    if (int(q.get('user_id'))) { where.push('h.user_id = ?'); args.push(int(q.get('user_id'))); }
    const s = str(q.get('search'));
    if (s) { const l = likeClause(['h.note', 'u.email', 'i.name'], s); where.push(l.sql); args.push(...l.args); }
    const { page, perPage, offset } = pageParams(q, { perPage: 15 });
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = P(`SELECT COUNT(*) AS n FROM reward_histories h JOIN users u ON u.id = h.user_id JOIN reward_items i ON i.id = h.reward_item_id ${w}`).get(...args).n;
    const rows = P(`${HQ} ${w} ORDER BY h.id DESC LIMIT ? OFFSET ?`).all(...args, perPage, offset);
    ok(ctx.res, { data: rows.map(histShape), reward_histories: rows.map(histShape), pagination: pageInfo(total, page, perPage, rows.length) });
  });
  route('PATCH', '/api/admin/reward-histories/:id', async (ctx) => {
    const me = requireAdmin(app, ctx, 'rewards.write');
    const id = idParam(ctx);
    const h = P(`${HQ} WHERE h.id = ?`).get(id);
    if (!h) return fail(ctx.res, 404, 'not_found');
    const b = await body(ctx);
    if ('status' in b && !['Pending', 'Delivery', 'Complete'].includes(b.status)) throw new HttpError(422, 'validation_failed', { errors: { status: ['invalid'] } });
    if ('note' in b && b.note != null && str(b.note).length > 1000) throw new HttpError(422, 'validation_failed', { errors: { note: ['max'] } });
    P('UPDATE reward_histories SET status = COALESCE(?, status), note = CASE WHEN ? THEN ? ELSE note END, updated_at = ? WHERE id = ?').run(b.status ?? null, 'note' in b ? 1 : 0, optStr(b.note), t(), id);
    log(ctx, me, 'reward_history.update', 'reward_history', id, { from: h.status, to: b.status, note: b.note });
    if (b.status && b.status !== h.status) {
      const u = app.users.byId(h.user_id);
      if (u) app.notifier.user(u, 'reward', `${h.i_name}: ${b.status}${b.note ? ' · ' + str(b.note) : ''}`, { link: '/app/rewards' });
    }
    ok(ctx.res, histShape(P(`${HQ} WHERE h.id = ?`).get(id)), 'updated');
  });

  // ============================================================================================== campaigns
  const cmpFields = (b, existing) => {
    const e = {};
    const f = {};
    if (!existing || 'exchange_id' in b) { const id = int(b.exchange_id); const x = id ? P('SELECT slug FROM exchanges WHERE id = ?').get(id) : null; if (!x) e.exchange_id = ['invalid']; else if (!venues.has(x)) e.exchange_id = ['venue_hidden']; else f.exchange_id = id; }
    if (!existing || 'title' in b) { const v = str(b.title); if (!v || v.length > 255) e.title = ['required']; else f.title = v; }
    if ('title_vi' in b) { const v = optStr(b.title_vi); if (v && v.length > 255) e.title_vi = ['max']; else f.title_vi = v; }
    if (!existing || 'link_to_post' in b) { const v = str(b.link_to_post); if (!v || v.length > 500 || !url(v)) e.link_to_post = ['required']; else f.link_to_post = v; }
    for (const [k, max] of [['description', 5000], ['description_vi', 5000], ['content', 50000], ['content_vi', 50000]]) if (k in b) { const v = optStr(b[k]); if (v && v.length > max) e[k] = ['max']; else f[k] = v; }
    if (!existing || 'tag' in b) { if (!CAMPAIGN_TAGS.includes(b.tag)) e.tag = ['invalid']; else f.tag = b.tag; }
    for (const k of ['thumbnail', 'thumbnail_vi']) if (k in b) { const v = optStr(b[k]); if (v && !url(v)) e[k] = ['invalid']; else f[k] = v; }
    if ('start_date' in b) f.start_date = toMs(b.start_date);
    if ('end_date' in b) f.end_date = toMs(b.end_date);
    const sd = f.start_date ?? existing?.start_date, ed = f.end_date ?? existing?.end_date;
    if (sd && ed && ed < sd) e.end_date = ['after_start'];
    return { e, f };
  };
  const exById = (id) => (id ? P('SELECT * FROM exchanges WHERE id = ?').get(id) : null);
  const getCmp = (ctx) => {
    const c = P('SELECT * FROM campaigns WHERE id = ?').get(idParam(ctx));
    if (!c) throw new HttpError(404, 'not_found');
    return c;
  };
  route('GET', '/api/admin/campaigns/statistics', (ctx) => {
    requireAdmin(app, ctx, 'campaigns.write');
    const now = t();
    ok(ctx.res, { total: P('SELECT COUNT(*) AS n FROM campaigns').get().n,
      running: P('SELECT COUNT(*) AS n FROM campaigns WHERE (start_date IS NULL OR start_date <= ?) AND (end_date IS NULL OR end_date >= ?)').get(now, now).n,
      by_tag: P('SELECT tag, COUNT(*) AS count FROM campaigns GROUP BY tag').all(),
      by_exchange: P('SELECT e.name AS exchange, COUNT(*) AS count, COALESCE(SUM(c.clicks),0) AS clicks FROM campaigns c LEFT JOIN exchanges e ON e.id = c.exchange_id GROUP BY c.exchange_id ORDER BY count DESC').all(),
      total_clicks: P('SELECT COALESCE(SUM(clicks),0) AS n FROM campaigns').get().n });
  });
  route('GET', '/api/admin/campaigns', (ctx) => {
    requireAdmin(app, ctx, 'campaigns.write');
    const q = ctx.url.searchParams;
    const where = [];
    const args = [];
    if (int(q.get('exchange_id'))) { where.push('exchange_id = ?'); args.push(int(q.get('exchange_id'))); }
    if (CAMPAIGN_TAGS.includes(q.get('tag'))) { where.push('tag = ?'); args.push(q.get('tag')); }
    for (const [k, col, op] of [['start_date_from', 'start_date', '>='], ['start_date_to', 'start_date', '<'], ['end_date_from', 'end_date', '>='], ['end_date_to', 'end_date', '<']]) {
      const d = dateStr(q.get(k));
      if (d) { where.push(`${col} ${op} ?`); args.push(Date.parse(d + 'T00:00:00Z') + (op === '<' ? DAY : 0)); }
    }
    const s = str(q.get('search'));
    if (s) { const l = likeClause(['title', 'title_vi'], s); where.push(l.sql); args.push(...l.args); }
    const { page, perPage, offset } = pageParams(q, { perPage: 15 });
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = P(`SELECT COUNT(*) AS n FROM campaigns ${w}`).get(...args).n;
    const rows = P(`SELECT * FROM campaigns ${w} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...args, perPage, offset);
    ok(ctx.res, { campaigns: rows.map((c) => campaignShape(c, exById(c.exchange_id))), pagination: pageInfo(total, page, perPage, rows.length) });
  });
  route('GET', '/api/admin/campaigns/:id', (ctx) => { requireAdmin(app, ctx, 'campaigns.write'); const c = getCmp(ctx); ok(ctx.res, campaignShape(c, exById(c.exchange_id))); });
  route('POST', '/api/admin/campaigns', async (ctx) => {
    const me = requireAdmin(app, ctx, 'campaigns.write');
    const b = await formBody(app, ctx, me);
    const { e, f } = cmpFields(b, null);
    assertValid(e);
    const keys = Object.keys(f);
    const id = Number(P(`INSERT INTO campaigns (${keys.join(', ')}, created_at, updated_at) VALUES (${keys.map(() => '?').join(', ')}, ?, ?)`).run(...keys.map((k) => f[k]), t(), t()).lastInsertRowid);
    log(ctx, me, 'campaign.create', 'campaign', id, { title: f.title });
    const c = P('SELECT * FROM campaigns WHERE id = ?').get(id);
    ok(ctx.res, campaignShape(c, exById(c.exchange_id)), 'created', 201);
  });
  route('PUT', '/api/admin/campaigns/:id', async (ctx) => {
    const me = requireAdmin(app, ctx, 'campaigns.write');
    const c0 = getCmp(ctx);
    const b = await formBody(app, ctx, me);
    const { e, f } = cmpFields(b, c0);
    assertValid(e);
    const keys = Object.keys(f);
    if (keys.length) P(`UPDATE campaigns SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`).run(...keys.map((k) => f[k]), t(), c0.id);
    log(ctx, me, 'campaign.update', 'campaign', c0.id, keys);
    const c = P('SELECT * FROM campaigns WHERE id = ?').get(c0.id);
    ok(ctx.res, campaignShape(c, exById(c.exchange_id)), 'updated');
  });
  route('DELETE', '/api/admin/campaigns/:id', (ctx) => {
    const me = requireAdmin(app, ctx, 'campaigns.write');
    const c = getCmp(ctx);
    P('DELETE FROM campaigns WHERE id = ?').run(c.id);
    log(ctx, me, 'campaign.delete', 'campaign', c.id, { title: c.title });
    ok(ctx.res, null, 'deleted');
  });

  // ============================================================================================== blog posts + categories
  const catShape = (c) => ({ id: c.id, name: c.name, slug: c.slug, description: c.description, is_active: Boolean(c.is_active), order: c.order,
    posts_count: P('SELECT COUNT(*) AS n FROM posts WHERE category_id = ?').get(c.id).n, created_at: iso(c.created_at), updated_at: iso(c.updated_at) });
  const catFields = (b, existing) => {
    const e = {};
    const f = {};
    if (!existing || 'name' in b) { const v = str(b.name); if (!v || v.length > 255) e.name = ['required']; else f.name = v; }
    if (!existing || 'slug' in b) { const v = str(b.slug) || slugify(f.name || existing?.name); if (!SLUG_RE.test(v)) e.slug = ['invalid']; else f.slug = v; }
    if ('description' in b) f.description = optStr(b.description)?.slice(0, 2000) ?? null;
    if ('is_active' in b) f.is_active = bool(b.is_active) ? 1 : 0;
    if ('order' in b) f.order = int(b.order, 0);
    return { e, f };
  };
  route('GET', '/api/admin/categories', (ctx) => {
    requireAdmin(app, ctx, 'posts.write');
    const s = str(ctx.url.searchParams.get('search'));
    const l = s ? likeClause(['name', 'slug'], s) : null;
    const rows = P(`SELECT * FROM post_categories ${l ? 'WHERE ' + l.sql : ''} ORDER BY "order", name`).all(...(l ? l.args : []));
    if (ctx.url.searchParams.get('paginate') === 'false') return ok(ctx.res, rows.map(catShape));
    const { page, perPage, offset } = pageParams(ctx.url.searchParams, { perPage: 20 });
    ok(ctx.res, { categories: rows.slice(offset, offset + perPage).map(catShape), pagination: pageInfo(rows.length, page, perPage) });
  });
  const getCat = (ctx) => { const c = P('SELECT * FROM post_categories WHERE id = ?').get(idParam(ctx)); if (!c) throw new HttpError(404, 'not_found'); return c; };
  route('GET', '/api/admin/categories/:id', (ctx) => { requireAdmin(app, ctx, 'posts.write'); ok(ctx.res, catShape(getCat(ctx))); });
  const qcols = (keys) => keys.map((k) => (k === 'order' ? '"order"' : k));
  route('POST', '/api/admin/categories', async (ctx) => {
    const me = requireAdmin(app, ctx, 'posts.write');
    const { e, f } = catFields(await formBody(app, ctx, me), null);
    if (!e.slug && P('SELECT 1 FROM post_categories WHERE slug = ?').get(f.slug)) e.slug = ['taken'];
    assertValid(e);
    const keys = Object.keys(f);
    const id = Number(P(`INSERT INTO post_categories (${qcols(keys).join(', ')}, created_at, updated_at) VALUES (${keys.map(() => '?').join(', ')}, ?, ?)`).run(...keys.map((k) => f[k]), t(), t()).lastInsertRowid);
    log(ctx, me, 'category.create', 'post_category', id, f);
    ok(ctx.res, catShape(P('SELECT * FROM post_categories WHERE id = ?').get(id)), 'created', 201);
  });
  route('PUT', '/api/admin/categories/:id', async (ctx) => {
    const me = requireAdmin(app, ctx, 'posts.write');
    const c = getCat(ctx);
    const { e, f } = catFields(await formBody(app, ctx, me), c);
    if (f.slug && f.slug !== c.slug && P('SELECT 1 FROM post_categories WHERE slug = ? AND id <> ?').get(f.slug, c.id)) e.slug = ['taken'];
    assertValid(e);
    const keys = Object.keys(f);
    if (keys.length) P(`UPDATE post_categories SET ${qcols(keys).map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`).run(...keys.map((k) => f[k]), t(), c.id);
    log(ctx, me, 'category.update', 'post_category', c.id, f);
    ok(ctx.res, catShape(P('SELECT * FROM post_categories WHERE id = ?').get(c.id)), 'updated');
  });
  route('DELETE', '/api/admin/categories/:id', (ctx) => {
    const me = requireAdmin(app, ctx, 'posts.write');
    const c = getCat(ctx);
    P('DELETE FROM post_categories WHERE id = ?').run(c.id);
    log(ctx, me, 'category.delete', 'post_category', c.id, { name: c.name });
    ok(ctx.res, null, 'deleted');
  });

  const postFields = (me, b, existing) => {
    const e = {};
    const f = {};
    if (!existing || 'title' in b) { const v = str(b.title); if (!v || v.length > 255) e.title = ['required']; else f.title = v; }
    if (!existing || 'slug' in b) { const v = str(b.slug) || slugify(f.title || existing?.title); if (!SLUG_RE.test(v)) e.slug = ['invalid']; else f.slug = v; }
    if ('excerpt' in b) { const v = optStr(b.excerpt); if (v && v.length > 500) e.excerpt = ['max']; else f.excerpt = v; }
    if (!existing || 'content' in b) { const v = typeof b.content === 'string' ? b.content : ''; if (!v.replace(/<[^>]*>/g, '').trim() || v.length > 500_000) e.content = ['required']; else f.content = v; }
    if (!existing || 'category_id' in b) { const id = int(b.category_id); if (!id || !P('SELECT 1 FROM post_categories WHERE id = ?').get(id)) e.category_id = ['invalid']; else f.category_id = id; }
    if ('author_name' in b) f.author_name = optStr(b.author_name)?.slice(0, 255) ?? null;
    if ('thumbnail' in b) { const v = optStr(b.thumbnail); if (v && !url(v)) e.thumbnail = ['invalid']; else f.thumbnail = v; }
    if ('is_featured' in b) f.is_featured = bool(b.is_featured) ? 1 : 0;
    if ('is_published' in b) {
      const pub = bool(b.is_published) ? 1 : 0;
      if (pub !== (existing?.is_published ?? 0) && !app.roles.can(me, 'posts.publish')) e.is_published = ['editor_cannot_publish'];
      else { f.is_published = pub; if (pub && !existing?.published_at) f.published_at = t(); }
    }
    return { e, f };
  };
  const catOf = (id) => (id ? P('SELECT * FROM post_categories WHERE id = ?').get(id) : null);
  route('GET', '/api/admin/posts', (ctx) => {
    requireAdmin(app, ctx, 'posts.write');
    const q = ctx.url.searchParams;
    const where = [];
    const args = [];
    if (int(q.get('category_id'))) { where.push('category_id = ?'); args.push(int(q.get('category_id'))); }
    if (q.get('is_published') === 'true' || q.get('is_published') === '1') where.push('is_published = 1');
    if (q.get('is_published') === 'false' || q.get('is_published') === '0') where.push('is_published = 0');
    const s = str(q.get('search'));
    if (s) { const l = likeClause(['title', 'slug', 'excerpt'], s); where.push(l.sql); args.push(...l.args); }
    const { page, perPage, offset } = pageParams(q, { perPage: 15 });
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = P(`SELECT COUNT(*) AS n FROM posts ${w}`).get(...args).n;
    const rows = P(`SELECT * FROM posts ${w} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...args, perPage, offset);
    ok(ctx.res, { posts: rows.map((p) => postShape(p, catOf(p.category_id), { full: false })), pagination: pageInfo(total, page, perPage, rows.length) });
  });
  const getPost = (ctx) => { const p = P('SELECT * FROM posts WHERE id = ?').get(idParam(ctx)); if (!p) throw new HttpError(404, 'not_found'); return p; };
  route('GET', '/api/admin/posts/:id', (ctx) => { requireAdmin(app, ctx, 'posts.write'); const p = getPost(ctx); ok(ctx.res, postShape(p, catOf(p.category_id))); });
  route('POST', '/api/admin/posts', async (ctx) => {
    const me = requireAdmin(app, ctx, 'posts.write');
    const { e, f } = postFields(me, await formBody(app, ctx, me), null);
    if (!e.slug && P('SELECT 1 FROM posts WHERE slug = ?').get(f.slug)) e.slug = ['taken'];
    assertValid(e);
    f.created_by = me.id;
    const keys = Object.keys(f);
    const id = Number(P(`INSERT INTO posts (${keys.join(', ')}, created_at, updated_at) VALUES (${keys.map(() => '?').join(', ')}, ?, ?)`).run(...keys.map((k) => f[k]), t(), t()).lastInsertRowid);
    log(ctx, me, 'post.create', 'post', id, { title: f.title, published: Boolean(f.is_published) });
    const p = P('SELECT * FROM posts WHERE id = ?').get(id);
    ok(ctx.res, postShape(p, catOf(p.category_id)), 'created', 201);
  });
  route('PUT', '/api/admin/posts/:id', async (ctx) => {
    const me = requireAdmin(app, ctx, 'posts.write');
    const p0 = getPost(ctx);
    if (p0.is_published && !app.roles.can(me, 'posts.publish')) throw new HttpError(403, 'editor_cannot_edit_published');
    const { e, f } = postFields(me, await formBody(app, ctx, me), p0);
    if (f.slug && f.slug !== p0.slug && P('SELECT 1 FROM posts WHERE slug = ? AND id <> ?').get(f.slug, p0.id)) e.slug = ['taken'];
    assertValid(e);
    const keys = Object.keys(f);
    if (keys.length) P(`UPDATE posts SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`).run(...keys.map((k) => f[k]), t(), p0.id);
    log(ctx, me, 'post.update', 'post', p0.id, keys);
    const p = P('SELECT * FROM posts WHERE id = ?').get(p0.id);
    ok(ctx.res, postShape(p, catOf(p.category_id)), 'updated');
  });
  route('DELETE', '/api/admin/posts/:id', (ctx) => {
    const me = requireAdmin(app, ctx, 'posts.write');
    const p = getPost(ctx);
    if (p.is_published && !app.roles.can(me, 'posts.publish')) throw new HttpError(403, 'editor_cannot_edit_published');
    P('DELETE FROM posts WHERE id = ?').run(p.id);
    log(ctx, me, 'post.delete', 'post', p.id, { title: p.title });
    ok(ctx.res, null, 'deleted');
  });
}
