// First-start seed: the exchange/broker catalogue and partner codes from server/db/seed/exchanges.json
// (built from the site's src/data/brokers.json). Runs only when the exchanges table is empty, so admin edits stick.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tx } from './db.mjs';

export const SEED_FILE = join(dirname(dirname(fileURLToPath(import.meta.url))), 'db', 'seed', 'exchanges.json');

export function seedExchanges(db, { now = Date.now, file = SEED_FILE } = {}) {
  if (db.prepare('SELECT COUNT(*) AS n FROM exchanges').get().n > 0) return 0;
  let data;
  try { data = JSON.parse(readFileSync(file, 'utf8')); } catch { return 0; }
  const t = now();
  const insBroker = db.prepare('INSERT OR IGNORE INTO brokers (name, is_master) VALUES (?, 1)');
  const brokerId = db.prepare('SELECT id FROM brokers WHERE name = ?');
  const insEx = db.prepare(`INSERT INTO exchanges (slug, name, logo, status, broker_type, allow_connect, broker_id, order_id, description,
    tutorial_url, website, auto_rate, manual_rate, auto_link, ref_code, rebate_rules, created_at, updated_at)
    VALUES (?,?,?,'active',?,1,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const insCode = db.prepare(`INSERT OR IGNORE INTO partner_codes (exchange_id, code, label, link, is_default, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?)`);
  let n = 0;
  tx(db, () => {
    for (const e of data.exchanges || []) {
      insBroker.run(e.name);
      const bid = brokerId.get(e.name).id;
      const r = insEx.run(e.slug, e.name, e.logo, e.broker_type, bid, e.order_id || 0, e.name, e.tutorial_url, e.website,
        e.rate_pct || 0, e.rate_pct || 0, e.auto_link, e.ref_code, JSON.stringify(e.rules || {}), t, t);
      const id = Number(r.lastInsertRowid);
      for (const c of e.partner_codes || []) insCode.run(id, c.code, c.label || null, c.link || null, c.is_default ? 1 : 0, t, t);
      n++;
    }
  });
  return n;
}
