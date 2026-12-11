// First-start seed: the exchange/broker catalogue and partner codes from server/db/seed/exchanges.json
// (built from the site's src/data/brokers.json). Runs only when the exchanges table is empty, so admin edits stick.
// Every venue gets a row (the rebate engine and money history need them), but only the offered ones
// (server/lib/supported.mjs: Exness, XM, Vantage) are status = 'active' and allow_connect = 1. Hidden venues are
// 'inactive', cannot be connected, and carry no partner link or code (those belonged to the old site's partner accounts).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tx } from './db.mjs';
import { createVenues } from './supported.mjs';
import { backfillDisplay } from './broker-display.mjs';

export const SEED_FILE = join(dirname(dirname(fileURLToPath(import.meta.url))), 'db', 'seed', 'exchanges.json');

export function seedExchanges(db, { now = Date.now, file = SEED_FILE, venues = createVenues() } = {}) {
  if (db.prepare('SELECT COUNT(*) AS n FROM exchanges').get().n > 0) return 0;
  let data;
  try { data = JSON.parse(readFileSync(file, 'utf8')); } catch { return 0; }
  const t = now();
  const insBroker = db.prepare('INSERT OR IGNORE INTO brokers (name, is_master) VALUES (?, 1)');
  const brokerId = db.prepare('SELECT id FROM brokers WHERE name = ?');
  const insEx = db.prepare(`INSERT INTO exchanges (slug, name, logo, status, broker_type, allow_connect, broker_id, order_id, description,
    tutorial_url, website, auto_rate, manual_rate, auto_link, ref_code, rebate_rules, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const insCode = db.prepare(`INSERT OR IGNORE INTO partner_codes (exchange_id, code, label, link, is_default, status, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?)`);
  let n = 0;
  tx(db, () => {
    for (const e of data.exchanges || []) {
      const on = venues.has(e.slug);
      insBroker.run(e.name);
      const bid = brokerId.get(e.name).id;
      const r = insEx.run(e.slug, e.name, e.logo, on ? 'active' : 'inactive', e.broker_type, on ? 1 : 0, bid, e.order_id || 0, e.name,
        e.tutorial_url, e.website, e.rate_pct || 0, e.rate_pct || 0, e.auto_link || null, e.ref_code || null, JSON.stringify(e.rules || {}), t, t);
      const id = Number(r.lastInsertRowid);
      for (const c of e.partner_codes || []) insCode.run(id, c.code, c.label || null, c.link || null, c.is_default ? 1 : 0, on ? 'active' : 'inactive', t, t);
      n++;
    }
  });
  return n;
}

/**
 * Every start: venues that server/lib/supported.mjs (or SUPPORTED_VENUES) does not list are made inactive and
 * unconnectable, whatever an admin or an older seed left. Supported venues are not touched (an admin may pause one).
 */
export function hideUnsupported(db, { now = Date.now, venues = createVenues() } = {}) {
  const off = `NOT (${venues.sql('slug')})`;
  const n = db.prepare(`UPDATE exchanges SET status = 'inactive', allow_connect = 0, updated_at = ? WHERE ${off} AND (status <> 'inactive' OR allow_connect <> 0)`).run(now()).changes;
  db.prepare(`UPDATE partner_codes SET status = 'inactive', is_default = 0, updated_at = ? WHERE status <> 'inactive' AND exchange_id IN (SELECT id FROM exchanges WHERE ${off})`).run(now());
  return Number(n);
}

/**
 * Every start: rows without display fields yet (migration 0004 added them empty) get them from the seed file's "display"
 * objects (built from src/data/brokers.json). Rows an admin has saved keep their values (lib/broker-display.mjs).
 */
export function seedDisplay(db, { now = Date.now, file = SEED_FILE } = {}) {
  let data;
  try { data = JSON.parse(readFileSync(file, 'utf8')); } catch { return 0; }
  return backfillDisplay(db, data, { now });
}

/**
 * Migrate the legacy XM / Vantage partner codes to the owner's codes (docs/PARTNER-CODES.md). Runs at every start
 * but only touches a row whose partner code is still one of the OLD values, so it applies once and never overwrites a
 * later admin edit. The old code / link join display_aliases so the static pages swap them live (broker-live.js); the new
 * code becomes the default partner_codes row and the old one stays as a non-default row (like an admin display save).
 */
export const VANTAGE_LINK_2026_12_04 = 'https://www.vantagemarkets.com/vi/?affid=MzIzNjAxODY=&invitecode=backcomtrader';
export const VANTAGE_LINK = 'https://www.vantagemarkets.com/vi/open-live-account/?affid=MzIzNjAxODY=&invitecode=backcomtrader'; // owner 2026-12-10: Vantage changed the signup page
export const OWNER_PARTNER_UPDATES = Object.freeze([
  Object.freeze({ slug: 'xm', oldCodes: ['BCGLOBAL'], code: 'BACKCOMTRADER', oldLinks: ['https://www.xm.com/', 'https://www.xm.com'], link: 'https://affs.click/oetd7',
    ib_code: null, ib_url: 'https://clicks.pipaffiliates.com/c?c=723646&l=vi&p=101' }),
  Object.freeze({ slug: 'vantage', oldCodes: ['supervip', 'standard'], code: 'backcomtrader',
    oldLinks: ['https://www.vantagemarkets.com/', 'https://www.vantagemarkets.com', 'https://www.vantagemarkets.com/vi/?affid=MzIzNjkzNjE=&invitecode=standard', VANTAGE_LINK_2026_12_04],
    link: VANTAGE_LINK, ib_code: 'backcomtrader', ib_url: VANTAGE_LINK }),
]);
/**
 * Owner 2026-12-10: Vantage's signup page moved to /vi/open-live-account/. Moves the old link to the new one wherever it is
 * still the stored value (client link, IB link, partner code rows); an admin's own edit is left alone. The old link
 * joins display_aliases so static pages swap it live. Runs at every start, changes rows only once.
 */
export function applyVantageLink(db, { now = Date.now } = {}) {
  const ex = db.prepare("SELECT id, auto_link, ib_url, display_aliases FROM exchanges WHERE slug = 'vantage'").get();
  if (!ex) return 0;
  const t = now();
  let n = 0;
  tx(db, () => {
    if (ex.auto_link === VANTAGE_LINK_2026_12_04 || ex.ib_url === VANTAGE_LINK_2026_12_04) {
      let a = {};
      try { a = JSON.parse(ex.display_aliases || '{}') || {}; } catch { a = {}; }
      for (const k of ['links', 'ib_links']) {
        a[k] = Array.isArray(a[k]) ? a[k].filter((x) => typeof x === 'string' && x) : [];
        if (!a[k].includes(VANTAGE_LINK_2026_12_04)) a[k].push(VANTAGE_LINK_2026_12_04);
      }
      db.prepare('UPDATE exchanges SET auto_link = CASE WHEN auto_link = ? THEN ? ELSE auto_link END, ib_url = CASE WHEN ib_url = ? THEN ? ELSE ib_url END, display_aliases = ?, updated_at = ? WHERE id = ?')
        .run(VANTAGE_LINK_2026_12_04, VANTAGE_LINK, VANTAGE_LINK_2026_12_04, VANTAGE_LINK, JSON.stringify(a), t, ex.id);
      n++;
    }
    n += db.prepare('UPDATE partner_codes SET link = ?, updated_at = ? WHERE exchange_id = ? AND link = ?').run(VANTAGE_LINK, t, ex.id, VANTAGE_LINK_2026_12_04).changes;
  });
  return n;
}

export function applyOwnerPartnerCodes(db, { now = Date.now, updates = OWNER_PARTNER_UPDATES } = {}) {
  let n = 0;
  tx(db, () => {
    for (const u of updates) {
      const ex = db.prepare('SELECT id, ref_code, auto_link, ib_code, ib_url, display_aliases FROM exchanges WHERE slug = ?').get(u.slug);
      if (!ex || !u.oldCodes.includes(ex.ref_code)) continue;
      const t = now();
      const link = u.link && (!ex.auto_link || u.oldLinks.includes(ex.auto_link)) ? u.link : ex.auto_link;
      const ibCode = ex.ib_code || u.ib_code; const ibUrl = ex.ib_url || u.ib_url;
      let a = {};
      try { a = JSON.parse(ex.display_aliases || '{}') || {}; } catch { a = {}; }
      const list = (k) => (Array.isArray(a[k]) ? a[k].filter((x) => typeof x === 'string' && x) : []);
      const add = (arr, v) => { if (v && !arr.includes(v)) arr.push(v); while (arr.length > 10) arr.shift(); return arr; };
      const codes = list('codes'); for (const c of [ex.ref_code, ...u.oldCodes]) add(codes, c);
      const links = list('links'); if (link !== ex.auto_link) add(links, ex.auto_link);
      const aliases = { codes, links, ib_codes: list('ib_codes'), ib_links: list('ib_links') };
      db.prepare('UPDATE exchanges SET ref_code = ?, auto_link = ?, ib_code = ?, ib_url = ?, display_aliases = ?, updated_at = ? WHERE id = ?')
        .run(u.code, link, ibCode, ibUrl, JSON.stringify(aliases), t, ex.id);
      db.prepare('UPDATE partner_codes SET is_default = 0, updated_at = ? WHERE exchange_id = ? AND is_default <> 0').run(t, ex.id);
      const row = db.prepare('SELECT id FROM partner_codes WHERE exchange_id = ? AND code = ?').get(ex.id, u.code);
      if (row) db.prepare(`UPDATE partner_codes SET is_default = 1, status = 'active', link = ?, updated_at = ? WHERE id = ?`).run(link || null, t, row.id);
      else db.prepare(`INSERT INTO partner_codes (exchange_id, code, label, link, is_default, status, created_at, updated_at) VALUES (?,?,?,?,1,'active',?,?)`)
        .run(ex.id, u.code, 'owner-2026-12-04', link || null, t, t);
      n++;
    }
  });
  return n;
}
