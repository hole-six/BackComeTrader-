// Static JSON store for the chart hub data jobs (Analysis, Training/Quant replay cache).
// Files land in HUB_DATA_DIR (default <dir of DB_PATH>/data, i.e. /var/lib/backcomtrader/data on the VPS) and nginx serves
// them at https://backcomtrader.vn/data/ (block `# BCT-DATA` in deploy/nginx-backcomtrader.vn.conf).
//
// Every write is atomic (temp file in the same directory, then rename) and validated first: a job that produced an
// empty or malformed payload throws and the last good file stays in place. The service runs with UMask=0077, so modes
// are set explicitly (dirs 0755, files 0644) for nginx to read them.
import { mkdir, writeFile, rename, readFile, chmod, unlink, stat, readdir } from 'node:fs/promises';
import { join, dirname, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';

const REL_RE = /^[A-Za-z0-9_-][A-Za-z0-9_.-]*(\/[A-Za-z0-9_-][A-Za-z0-9_.-]*)*$/;

/** Where the hub data lives for a given config (env HUB_DATA_DIR wins). */
export function dataDirs(config) {
  const env = config.env || {};
  const base = config.dbPath && config.dbPath !== ':memory:' ? dirname(config.dbPath) : join(tmpdir(), 'backcomtrader-hubdata-' + process.pid);
  return {
    data: env.HUB_DATA_DIR || join(base, 'data'),
    replay: env.HUB_REPLAY_DIR || join(base, 'replay'),
  };
}

export class DataStore {
  /** @param {{dir: string, log?: object}} o */
  constructor({ dir, log = console }) {
    this.dir = resolve(dir);
    this.log = log;
  }

  path(rel) {
    if (!REL_RE.test(rel) || rel.includes('..')) throw new Error('bad data path: ' + rel);
    const p = resolve(this.dir, rel);
    if (!p.startsWith(this.dir + sep)) throw new Error('bad data path: ' + rel);
    return p;
  }

  async ensureDir(abs) {
    await mkdir(abs, { recursive: true });
    // walk up to this.dir and open every level for nginx (mkdir honours the 0077 umask)
    for (let d = abs; d.length >= this.dir.length; d = dirname(d)) {
      try { await chmod(d, 0o755); } catch { /* not ours */ }
      if (d === this.dir) break;
    }
  }

  /**
   * Atomically write JSON. `validate(obj)` must return true (or throw) or the old file is kept.
   * @returns {Promise<{path: string, bytes: number}>}
   */
  async writeJson(rel, obj, { validate = null, minBytes = 2 } = {}) {
    if (validate) {
      let ok;
      try { ok = validate(obj); } catch (e) { throw new Error(`${rel}: invalid payload (${e.message}); kept the last good file`); }
      if (ok === false) throw new Error(`${rel}: invalid payload; kept the last good file`);
    }
    const body = JSON.stringify(obj);
    if (body.length < minBytes) throw new Error(`${rel}: payload too small; kept the last good file`);
    const abs = this.path(rel);
    await this.ensureDir(dirname(abs));
    const tmp = `${abs}.${process.pid}.${Date.now().toString(36)}.tmp`;
    try {
      await writeFile(tmp, body);
      await chmod(tmp, 0o644);
      await rename(tmp, abs);
    } catch (e) {
      try { await unlink(tmp); } catch { /* gone */ }
      throw e;
    }
    return { path: rel, bytes: body.length };
  }

  async readJson(rel, fallback = null) {
    try { return JSON.parse(await readFile(this.path(rel), 'utf8')); } catch { return fallback; }
  }

  async mtime(rel) {
    try { return (await stat(this.path(rel))).mtimeMs; } catch { return 0; }
  }

  async list(relDir) {
    try { return await readdir(this.path(relDir)); } catch { return []; }
  }

  async remove(rel) {
    try { await unlink(this.path(rel)); return true; } catch { return false; }
  }
}
