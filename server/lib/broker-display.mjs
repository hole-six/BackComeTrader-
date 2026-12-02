// Broker display fields (migration 0004; owner request 2026-12-02 "Admin must be able to edit these numbers and what is
// displayed"). One module for the three places that touch them:
//   * validation of an admin update   -> displayFields(body, existing) => { e, f }   (f = exchanges columns to write)
//   * the public site/app shape       -> publicBroker(row)                          (GET /api/public/brokers)
//   * the admin form shape            -> adminDisplay(row)
// Columns: name, logo, status, order_id, ref_code (partner code), auto_link (signup link) already existed; ib_share_pct,
// payout_cadence, payout_time(_en), ib_code, ib_url, account_types (JSON), highlight, display_aliases (JSON) are new.
import { json } from './api.mjs';

export const CADENCES = ['daily', 'weekly', 'monthly'];
export const MAX_ACCOUNT_TYPES = 12;
const CODE_RE = /^[A-Za-z0-9_.-]{2,64}$/;
const KEY_RE = /^[a-z0-9_-]{1,40}$/;
// http(s) links or the site's own paths (/vi/go/xm); never javascript:, data:, protocol-relative //host
const linkOk = (v) => /^https?:\/\/[^\s"'<>]+$/i.test(v) || /^\/(?!\/)[^\s"'<>]*$/.test(v);
const s = (v) => (v === null || v === undefined ? '' : String(v).trim());
const opt = (v) => { const x = s(v); return x === '' ? null : x; };
const keyOf = (name) => s(name).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'type';
const round4 = (n) => Math.round(n * 10000) / 10000;

/** account_types column -> array (never throws). */
export function accountTypes(row) {
  const v = json(row?.account_types, null);
  return Array.isArray(v) ? v : [];
}
/** display_aliases column -> {codes, links, ib_codes, ib_links} */
export function aliasesOf(row) {
  const v = json(row?.display_aliases, null) || {};
  const arr = (x) => (Array.isArray(x) ? x.filter((y) => typeof y === 'string' && y) : []);
  return { codes: arr(v.codes), links: arr(v.links), ib_codes: arr(v.ib_codes), ib_links: arr(v.ib_links) };
}
/** the default (headline) account type: the one flagged default, else the first. */
export const defaultType = (types) => types.find((t) => t.default) || types[0] || null;

/** validate the account-types repeater: [{key?, name, name_en?, per_lot_usd, note?, note_en?, default?}] */
function validTypes(v, e) {
  if (typeof v === 'string') v = json(v, null);
  if (!Array.isArray(v)) { e.account_types = ['invalid']; return null; }
  if (v.length > MAX_ACCOUNT_TYPES) { e.account_types = ['too_many']; return null; }
  const out = []; const keys = new Set();
  v.forEach((t, i) => {
    if (!t || typeof t !== 'object') { e[`account_types.${i}`] = ['invalid']; return; }
    const name = s(t.name);
    if (!name || name.length > 80) e[`account_types.${i}.name`] = ['required'];
    const nameEn = opt(t.name_en);
    if (nameEn && nameEn.length > 80) e[`account_types.${i}.name_en`] = ['invalid'];
    const per = typeof t.per_lot_usd === 'number' ? t.per_lot_usd : Number(s(t.per_lot_usd).replace(',', '.'));
    if (s(t.per_lot_usd) === '' || !Number.isFinite(per) || per < 0 || per > 1000) e[`account_types.${i}.per_lot_usd`] = ['invalid'];
    const note = opt(t.note); const noteEn = opt(t.note_en);
    if ((note && note.length > 160) || (noteEn && noteEn.length > 160)) e[`account_types.${i}.note`] = ['invalid'];
    let key = s(t.key).toLowerCase() || keyOf(name);
    if (!KEY_RE.test(key)) key = keyOf(name);
    let k = key; let n = 2;
    while (keys.has(k)) k = `${key.slice(0, 36)}_${n++}`;
    keys.add(k);
    out.push({ key: k, name, name_en: nameEn, per_lot_usd: Number.isFinite(per) ? round4(per) : 0, note: note || '', note_en: noteEn || '', default: t.default === true || t.default === 1 || t.default === 'true' });
  });
  // exactly one default (the headline $/lot): the first flagged one, else the first row
  const d = out.findIndex((t) => t.default);
  out.forEach((t, i) => { t.default = d < 0 ? i === 0 : i === d; });
  return out;
}

/**
 * Validate the display part of an admin update. Only keys present in `b` are touched. Accepted keys:
 * name, logo, active|status, sort|order_id, highlight, ib_share_pct, payout_cadence, payout_time, payout_time_en,
 * partner_code|ref_code, signup_url|auto_link, ib_code, ib_url, account_types.
 * Returns { e: errors, f: column -> value }.
 */
export function displayFields(b, existing) {
  const e = {}; const f = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(b, k);
  if (has('name')) { const v = s(b.name); if (!v || v.length > 100) e.name = ['required']; else f.name = v; }
  if (has('logo')) { const v = opt(b.logo); if (v && (v.length > 500 || !linkOk(v))) e.logo = ['invalid']; else f.logo = v; }
  if (has('active')) f.status = b.active === true || b.active === 1 || b.active === 'true' || b.active === '1' ? 'active' : 'inactive';
  else if (has('status')) { if (!['active', 'inactive'].includes(b.status)) e.status = ['invalid']; else f.status = b.status; }
  const sort = has('sort') ? b.sort : has('order_id') ? b.order_id : undefined;
  if (sort !== undefined && sort !== null && sort !== '') { const v = Number(sort); if (!Number.isInteger(v) || v < 0 || v > 100000) e.sort = ['invalid']; else f.order_id = v; }
  if (has('highlight')) f.highlight = b.highlight === true || b.highlight === 1 || b.highlight === 'true' || b.highlight === '1' ? 1 : 0;
  if (has('ib_share_pct')) {
    if (b.ib_share_pct === null || b.ib_share_pct === '') f.ib_share_pct = null;
    else { const v = Number(b.ib_share_pct); if (!Number.isFinite(v) || v < 0 || v > 100) e.ib_share_pct = ['invalid']; else f.ib_share_pct = round4(v); }
  }
  if (has('payout_cadence')) { const v = opt(b.payout_cadence); if (v && !CADENCES.includes(v)) e.payout_cadence = ['invalid']; else f.payout_cadence = v; }
  for (const k of ['payout_time', 'payout_time_en']) if (has(k)) { const v = opt(b[k]); if (v && v.length > 80) e[k] = ['invalid']; else f[k] = v; }
  const code = has('partner_code') ? b.partner_code : has('ref_code') ? b.ref_code : undefined;
  if (code !== undefined) { const v = opt(code); if (v && !CODE_RE.test(v)) e.partner_code = ['invalid']; else f.ref_code = v; }
  const link = has('signup_url') ? b.signup_url : has('auto_link') ? b.auto_link : undefined;
  if (link !== undefined) { const v = opt(link); if (v && (v.length > 500 || !linkOk(v))) e.signup_url = ['invalid']; else f.auto_link = v; }
  if (has('ib_code')) { const v = opt(b.ib_code); if (v && !CODE_RE.test(v)) e.ib_code = ['invalid']; else f.ib_code = v; }
  if (has('ib_url')) { const v = opt(b.ib_url); if (v && (v.length > 500 || !linkOk(v))) e.ib_url = ['invalid']; else f.ib_url = v; }
  if (has('account_types')) { const v = validTypes(b.account_types, e); if (v) f.account_types = JSON.stringify(v); }
  // what the static pages may still show: the previous code / links join the aliases (the site swaps them live)
  if (existing && ['ref_code', 'auto_link', 'ib_code', 'ib_url'].some((k) => k in f && f[k] !== existing[k])) {
    const a = aliasesOf(existing);
    const add = (list, v) => { if (v && !list.includes(v)) list.push(v); while (list.length > 10) list.shift(); };
    if ('ref_code' in f) add(a.codes, existing.ref_code);
    if ('auto_link' in f) add(a.links, existing.auto_link);
    if ('ib_code' in f) add(a.ib_codes, existing.ib_code);
    if ('ib_url' in f) add(a.ib_links, existing.ib_url);
    f.display_aliases = JSON.stringify(a);
  }
  return { e, f };
}

/** GET /api/public/brokers item (no internal ids, money rules or admin fields). */
export function publicBroker(row) {
  const types = accountTypes(row);
  const def = defaultType(types);
  const a = aliasesOf(row);
  const not = (cur) => (x) => x !== cur;
  return {
    slug: row.slug,
    name: row.name,
    kind: row.broker_type,
    logo: row.logo || null,
    sort: row.order_id,
    highlight: Boolean(row.highlight),
    ib_share_pct: row.ib_share_pct ?? null,
    payout_cadence: row.payout_cadence || null,
    payout_time: row.payout_time || null,
    payout_time_en: row.payout_time_en || null,
    partner_code: row.ref_code || null,
    signup_url: row.auto_link || null,
    ib_code: row.ib_code || null,
    ib_url: row.ib_url || null,
    per_lot_usd: def ? def.per_lot_usd : null,
    account_types: types.map((t) => ({ key: t.key, name: t.name, name_en: t.name_en || null, per_lot_usd: t.per_lot_usd, note: t.note || '', note_en: t.note_en || '', default: Boolean(t.default) })),
    // values the static pages were built with (or showed before an admin edit): the site replaces them with the live ones
    replaces: { codes: a.codes.filter(not(row.ref_code)), links: a.links.filter(not(row.auto_link)), ib_codes: a.ib_codes.filter(not(row.ib_code)), ib_links: a.ib_links.filter(not(row.ib_url)) },
    updated_at: row.updated_at ? new Date(Number(row.updated_at)).toISOString() : null,
  };
}

/** the admin form's view of the same fields (+ status, id). */
export function adminDisplay(row) {
  const p = publicBroker(row);
  return { id: row.id, ...p, active: row.status === 'active', status: row.status, allow_connect: Boolean(row.allow_connect), aliases: aliasesOf(row) };
}

/**
 * Fill the display fields of rows that have none yet (account_types IS NULL) from the seed's "display" objects. Runs at
 * every start: a fresh database and a migrated live one get the same values; a row an admin has saved is never touched.
 */
export function backfillDisplay(db, seed, { now = Date.now } = {}) {
  const rows = (seed && seed.exchanges) || [];
  const upd = db.prepare(`UPDATE exchanges SET ib_share_pct = ?, payout_cadence = ?, payout_time = ?, payout_time_en = ?, ib_code = ?, ib_url = ?,
    account_types = ?, highlight = ?, display_aliases = ?, updated_at = ? WHERE slug = ? AND account_types IS NULL`);
  let n = 0;
  for (const x of rows) {
    const d = x.display;
    if (!d) continue;
    const r = upd.run(d.ib_share_pct ?? null, d.payout_cadence ?? null, d.payout_time ?? null, d.payout_time_en ?? null, d.ib_code ?? null, d.ib_url ?? null,
      JSON.stringify(Array.isArray(d.account_types) ? d.account_types : []), d.highlight ? 1 : 0, JSON.stringify(d.aliases || {}), now(), x.slug);
    n += Number(r.changes);
  }
  return n;
}
