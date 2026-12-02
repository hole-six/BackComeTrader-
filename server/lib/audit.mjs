// Append-only admin audit log with a SHA-256 hash chain: hash = sha256(prev_hash | canonical row). Editing or deleting a
// row is blocked by triggers; rewriting the file offline breaks the chain, which verify() detects.
import { sha256 } from './crypto.mjs';

const GENESIS = '0'.repeat(64);

export class Audit {
  constructor({ db, now = Date.now }) {
    this.db = db;
    this.now = now;
    this.q = {
      last: db.prepare('SELECT hash FROM audit_log ORDER BY id DESC LIMIT 1'),
      ins: db.prepare(`INSERT INTO audit_log (actor_id, actor_email, action, target_type, target_id, payload, ip, created_at, prev_hash, hash)
                       VALUES (?,?,?,?,?,?,?,?,?,?)`),
      all: db.prepare('SELECT * FROM audit_log ORDER BY id'),
    };
  }

  static canonical(r) {
    return JSON.stringify([r.actor_id ?? null, r.actor_email ?? null, r.action, r.target_type ?? null, r.target_id ?? null,
      r.payload ?? null, r.ip ?? null, r.created_at]);
  }

  /** Write one row. actor: a user row (or null for system jobs). Payload is JSON-encoded; secrets must not be passed. */
  log(actor, action, { targetType = null, targetId = null, payload = null, ip = null } = {}) {
    const row = {
      actor_id: actor?.id ?? null,
      actor_email: actor?.email ?? (actor ? null : 'system'),
      action,
      target_type: targetType,
      target_id: targetId == null ? null : String(targetId),
      payload: payload == null ? null : JSON.stringify(payload),
      ip,
      created_at: this.now(),
    };
    const prev = this.q.last.get()?.hash || GENESIS;
    const hash = sha256(prev + '|' + Audit.canonical(row));
    this.q.ins.run(row.actor_id, row.actor_email, row.action, row.target_type, row.target_id, row.payload, row.ip, row.created_at, prev, hash);
    return hash;
  }

  /** Re-walk the chain. Returns {ok, rows, brokenAt}. */
  verify() {
    let prev = GENESIS;
    let n = 0;
    for (const r of this.q.all.iterate()) {
      n++;
      if (r.prev_hash !== prev || sha256(prev + '|' + Audit.canonical(r)) !== r.hash) return { ok: false, rows: n, brokenAt: r.id };
      prev = r.hash;
    }
    return { ok: true, rows: n, brokenAt: null };
  }
}
