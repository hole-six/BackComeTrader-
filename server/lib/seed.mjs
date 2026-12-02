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
