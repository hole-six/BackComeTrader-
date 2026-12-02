// SQLite (node:sqlite) open helper. One file, WAL mode, versioned migrations from server/db/migrations/NNNN_name.sql.
// PRAGMA user_version holds the number of the last applied migration; each file runs once, inside a transaction.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MIGRATIONS_DIR = join(dirname(dirname(fileURLToPath(import.meta.url))), 'db', 'migrations');

/** [{version, name, sql}] sorted by version. File names must start with a 4-digit number: 0002_core.sql. */
export function loadMigrations(dir = MIGRATIONS_DIR) {
  const out = [];
  for (const f of readdirSync(dir)) {
    const m = /^(\d{4})_[\w-]+\.sql$/.exec(f);
    if (!m) continue;
    out.push({ version: Number(m[1]), name: f, sql: readFileSync(join(dir, f), 'utf8') });
  }
  out.sort((a, b) => a.version - b.version);
  out.forEach((m, i) => { if (m.version !== i + 1) throw new Error(`migration numbering gap at ${m.name} (expected ${i + 1})`); });
  return out;
}

export function migrate(db, migrations = loadMigrations()) {
  const { user_version: version } = db.prepare('PRAGMA user_version').get();
  const applied = [];
  for (const m of migrations) {
    if (m.version <= version) continue;
    db.exec('BEGIN');
    try {
      db.exec(m.sql);
      db.exec(`PRAGMA user_version = ${m.version}`);
      db.exec('COMMIT');
      applied.push(m.name);
    } catch (e) {
      db.exec('ROLLBACK');
      e.message = `migration ${m.name} failed: ${e.message}`;
      throw e;
    }
  }
  return applied;
}

export function openDb(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  if (path !== ':memory:') db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
  migrate(db);
  return db;
}

/**
 * Run fn inside one write transaction (BEGIN IMMEDIATE). Nested calls join the outer transaction through a SAVEPOINT,
 * so a service can call another service without breaking atomicity. Throws roll everything back.
 */
export function tx(db, fn) {
  if (db.__txDepth) {
    const sp = `sp${++db.__spSeq}`;
    db.exec(`SAVEPOINT ${sp}`);
    db.__txDepth++;
    try {
      const r = fn();
      db.exec(`RELEASE ${sp}`);
      return r;
    } catch (e) {
      db.exec(`ROLLBACK TO ${sp}`);
      db.exec(`RELEASE ${sp}`);
      throw e;
    } finally {
      db.__txDepth--;
    }
  }
  db.__spSeq ||= 0;
  db.exec('BEGIN IMMEDIATE');
  db.__txDepth = 1;
  try {
    const r = fn();
    if (r && typeof r.then === 'function') throw new Error('tx(): callback must be synchronous');
    db.exec('COMMIT');
    return r;
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch { /* already rolled back */ }
    throw e;
  } finally {
    db.__txDepth = 0;
  }
}
