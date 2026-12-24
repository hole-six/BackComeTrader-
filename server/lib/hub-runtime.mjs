// Chart hub static data (/data/hub/*, /data/news/*): shared runtime for the server jobs that write public JSON files.
//
//   DataStore   atomic JSON writes under one root (tmp file + rename, world-readable 0644 / dirs 0755 because the service
//               runs with UMask=0077 and nginx serves the files), safe relative paths only, keeps the last good file.
//   httpGet     fetch with a timeout, retries with exponential backoff (+ jitter) and our User-Agent.
//   HubData     a tiny scheduler: one setTimeout chain per job (never overlapping), first run delayed by the age of the
//               job's output file (a restart does not re-run a weekly job), failure backoff 1 min → 2 → 4 … ≤ 1 h,
//               one log line per run. Long-running services (the trade/liquidation collector) get start/stop.
// Jobs: server/integrations/hub-market.mjs, hub-news.mjs, hub-collector.mjs. Started by Jobs.start() (server/jobs.mjs).
// Served by nginx at https://backcomtrader.vn/data/ (block "# BCT-DATA" in deploy/nginx-backcomtrader.vn.conf).
import { mkdir, writeFile, rename, readFile, chmod, stat, readdir, unlink } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { createRequire } from 'node:module';
import { realpathSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const UA = 'BackComTrader/1.0 (+https://backcomtrader.vn)';
export const DEFAULT_ROOT = '/var/lib/backcomtrader/data';
const REL_RE = /^[a-z0-9][a-z0-9_.:-]*(\/[a-z0-9][a-z0-9_.:-]*)*$/i;

export class HttpError extends Error {
  constructor(url, status, body = '') { super(`HTTP ${status} ${new URL(url).host}${body ? ': ' + String(body).slice(0, 120) : ''}`); this.status = status; }
}

const sleep = (ms) => new Promise((r) => { const t = setTimeout(r, ms); t.unref?.(); });

/**
 * GET/POST with timeout + retries. `as`: 'json' (default) | 'text'. Retries on network errors, 429 and 5xx (not other 4xx).
 * @returns {Promise<any>}
 */
export async function httpGet(url, { fetchImpl = globalThis.fetch, timeoutMs = 15_000, retries = 2, backoffMs = 1000, headers = {}, method, body, as = 'json', ua = UA } = {}) {
  let err;
  for (let i = 0; i <= retries; i++) {
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(new Error(`timeout ${timeoutMs} ms ${new URL(url).host}`)), timeoutMs);
    try {
      const r = await fetchImpl(url, { method: method || (body ? 'POST' : 'GET'), body, signal: ctl.signal, headers: { 'user-agent': ua, accept: as === 'json' ? 'application/json' : '*/*', ...(body ? { 'content-type': 'application/json' } : {}), ...headers } });
      if (!r.ok) {
        const txt = await r.text().catch(() => '');
        err = new HttpError(url, r.status, txt);
        if (r.status !== 429 && r.status < 500) throw err;
      } else {
        const out = as === 'text' ? await r.text() : as === 'buffer' ? Buffer.from(await r.arrayBuffer()) : await r.json();
        clearTimeout(tm);
        return out;
      }
    } catch (e) {
      err = e;
      if (e instanceof HttpError && e.status !== 429 && e.status < 500) { clearTimeout(tm); throw e; }
    } finally { clearTimeout(tm); }
    if (i < retries) await sleep(backoffMs * 2 ** i * (0.75 + Math.random() * 0.5));
  }
  throw err;
}

export class DataStore {
  constructor(root = DEFAULT_ROOT) { this.root = resolve(root); }

  path(rel) {
    if (!REL_RE.test(rel) || rel.split('/').some((p) => p === '..' || p === '.')) throw new Error(`bad data path: ${rel}`);
    const p = resolve(this.root, rel);
    if (!p.startsWith(this.root + sep)) throw new Error(`bad data path: ${rel}`);
    return p;
  }

  async ensureDir(dir) {
    // mkdir each missing level and open it to nginx (UMask=0077 would make it 0700)
    const parts = []; let d = dir;
    while (d.length > this.root.length) { parts.unshift(d); d = dirname(d); }
    for (const p of [this.root, ...parts]) {
      try { await mkdir(p); await chmod(p, 0o755); } catch (e) { if (e.code !== 'EEXIST') throw e; }
    }
  }

  seq = 0;
  /** Atomic write: <file>.<pid>.<n>.tmp then rename (readers never see a partial file). */
  async write(rel, obj) {
    const p = this.path(rel);
    await this.ensureDir(dirname(p));
    const tmp = `${p}.${process.pid}.${++this.seq}.tmp`; // own name per write: two jobs may write the same file at once
    const body = typeof obj === 'string' ? obj : JSON.stringify(obj);
    await writeFile(tmp, body);
    await chmod(tmp, 0o644);
    await rename(tmp, p);
    return body.length;
  }

  async read(rel, fallback = null) {
    try { return JSON.parse(await readFile(this.path(rel), 'utf8')); } catch { return fallback; }
  }

  async mtime(rel) { try { return (await stat(this.path(rel))).mtimeMs; } catch { return 0; } }

  async list(relDir) { try { return (await readdir(this.path(relDir))).filter((n) => !n.endsWith('.tmp')); } catch { return []; } }

  async remove(rel) { try { await unlink(this.path(rel)); return true; } catch { return false; } }

  /** Delete files named YYYY-MM-DD.json in relDir older than `days`. */
  async prune(relDir, days, nowMs = Date.now()) {
    const cut = new Date(nowMs - days * 86_400_000).toISOString().slice(0, 10);
    let n = 0;
    for (const f of await this.list(relDir)) { const m = /^(\d{4}-\d{2}-\d{2})\.json$/.exec(f); if (m && m[1] < cut && await this.remove(`${relDir}/${f}`)) n++; }
    return n;
  }
}

/**
 * Scheduler for the hub data jobs.
 * job: { key, everyMs, file?: rel path whose mtime delays the first run, alignMs?/offsetMs?: run on clock boundaries,
 *        timeoutMs?, run: async (ctx) => summary string|object }
 * service: { key, start(ctx), stop(), status?() }
 */
export class HubData {
  constructor({ root = DEFAULT_ROOT, fetchImpl = globalThis.fetch, now = Date.now, log = console, jobs = [], services = [], staggerMs = 4000, extra = {} } = {}) {
    this.extra = extra; // shared helpers handed to every job ctx (e.g. market: the /api/market relay)
    this.store = new DataStore(root);
    this.fetchImpl = fetchImpl; this.now = now; this.log = log; this.staggerMs = staggerMs;
    this.jobs = new Map(jobs.map((j) => [j.key, { ...j, timer: null, running: false, fails: 0, last: null }]));
    this.services = services;
    this.stopped = true;
  }

  ctx(key) {
    const self = this;
    return {
      key, store: this.store, now: this.now, log: this.log,
      get: (url, opt = {}) => httpGet(url, { fetchImpl: self.fetchImpl, ...opt }),
      fetch: (url, opt) => self.fetchImpl(url, opt),
      ...self.extra,
      write: (rel, obj) => self.store.write(rel, obj),
      read: (rel, d) => self.store.read(rel, d),
    };
  }

  async start() {
    if (!this.stopped) return;
    this.stopped = false;
    let i = 0;
    for (const j of this.jobs.values()) {
      let delay = 2000 + this.staggerMs * i++;
      if (j.file) { const m = await this.store.mtime(j.file); if (m && m + j.everyMs > this.now()) delay = j.alignMs ? this.aligned(j) : Math.max(delay, m + j.everyMs - this.now()); }
      this.schedule(j, delay);
    }
    for (const s of this.services) {
      try { s.start(this.ctx(s.key)); this.log.info?.(`[hub-data] ${s.key} started`); } catch (e) { this.log.error?.(`[hub-data] ${s.key} start failed: ${e.message}`); }
    }
  }

  stop() {
    this.stopped = true;
    for (const j of this.jobs.values()) { clearTimeout(j.timer); j.timer = null; }
    for (const s of this.services) { try { s.stop(); } catch { /* noop */ } }
  }

  schedule(j, ms) {
    if (this.stopped) return;
    clearTimeout(j.timer);
    j.timer = setTimeout(() => this.runJob(j.key).finally(() => {
      // job.nextMs(): optional dynamic interval (econ calendar: 1 min around a high-impact release, else everyMs)
      const every = typeof j.nextMs === 'function' ? Math.max(1000, Number(j.nextMs()) || j.everyMs) : j.everyMs;
      const next = j.fails ? Math.min(every, 60_000 * 2 ** (j.fails - 1), 3_600_000) : every;
      this.schedule(j, !j.fails && j.alignMs ? this.aligned(j) : Math.max(1000, next - (this.now() - j.startedAt)));
    }), Math.max(0, ms));
    j.timer.unref?.();
  }

  /** ms until the next alignMs boundary + offsetMs (e.g. 15-min candle closes + 20 s). */
  aligned(j) { const t = this.now(), o = j.offsetMs || 0; return Math.max(1000, Math.ceil((t - o + 1) / j.alignMs) * j.alignMs + o - t); }

  /** Run one job now (also used by tests). Never throws; returns {ok, ms, info|error}. */
  async runJob(key) {
    const j = this.jobs.get(key);
    if (!j || j.running) return { ok: false, error: 'busy' };
    j.running = true; j.startedAt = this.now();
    const t0 = Date.now();
    let res;
    try {
      const info = await Promise.race([j.run(this.ctx(key)), sleep(j.timeoutMs || 120_000).then(() => { throw new Error(`job timeout ${j.timeoutMs || 120_000} ms`); })]);
      j.fails = 0;
      res = { ok: true, ms: Date.now() - t0, info };
      this.log.info?.(`[hub-data] ${key} ok ${res.ms}ms ${typeof info === 'string' ? info : JSON.stringify(info ?? '')}`.slice(0, 400));
    } catch (e) {
      j.fails++;
      res = { ok: false, ms: Date.now() - t0, error: e.message };
      this.log.warn?.(`[hub-data] ${key} FAIL #${j.fails} ${res.ms}ms ${e.message}`.slice(0, 400));
    } finally { j.running = false; }
    j.last = { at: this.now(), ...res };
    return res;
  }

  status() {
    return {
      root: this.store.root,
      jobs: [...this.jobs.values()].map((j) => ({ key: j.key, everyMs: j.everyMs, fails: j.fails, last: j.last })),
      services: this.services.map((s) => ({ key: s.key, ...(s.status ? s.status() : {}) })),
    };
  }
}


// ---------- shared browser cores (UMD files that also export module.exports in Node) ----------
// The page's own engines (hub-signal.js = BCHubSigCore, hub-news.js = BCHubNewsCore) are loaded from, in order:
// HUB_CORES_DIR, the repo (dev + tests: ../../assets/js/pages) and the live static release on the VPS. The release path
// moves on every site deploy, so the module is re-required when its real path changes: the server always computes
// exactly what the published page computes.

const requireCjs = createRequire(import.meta.url);
const CORE_DIRS = () => [process.env.HUB_CORES_DIR, fileURLToPath(new URL('../../assets/js/pages/', import.meta.url)), '/var/www/backcomtrader/current/assets/js/pages/'].filter(Boolean);
const coreCache = new Map();
export function loadCore(file) {
  for (const dir of CORE_DIRS()) {
    const p = resolve(dir, file);
    if (!existsSync(p)) continue;
    const real = realpathSync(p);
    const hit = coreCache.get(file);
    if (hit && hit.real === real) return hit.mod;
    if (hit) { for (const k of Object.keys(requireCjs.cache)) if (k.startsWith(dirname(hit.real))) delete requireCjs.cache[k]; }
    const mod = requireCjs(real);
    coreCache.set(file, { real, mod });
    return mod;
  }
  throw new Error(`core ${file} not found (set HUB_CORES_DIR)`);
}
