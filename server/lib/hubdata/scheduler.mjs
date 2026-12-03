// Tiny in-process scheduler for the hub data jobs (separate from server/jobs.mjs, whose one-minute tick and job_runs
// table do not suit 15 s / 90 s jobs). One timer ticks every 5 s; a job runs when `due(now, last)` says so, never twice
// at once, with a hard timeout. Failures are logged and retried at the job's own `retryMs` (default: next due time);
// the last good file always stays in place (DataStore.writeJson).
export class Scheduler {
  /**
   * @param {object} o
   * @param {Array<{key: string, due: Function, run: Function, timeoutMs?: number, retryMs?: number}>} o.jobs
   * @param {object} o.ctx    passed to every run(ctx)
   * @param {Function} [o.now]
   */
  constructor({ jobs, ctx, now = Date.now, log = console, tickMs = 5000 }) {
    this.jobs = jobs;
    this.ctx = ctx;
    this.now = now;
    this.log = log;
    this.tickMs = tickMs;
    this.state = new Map(jobs.map((j) => [j.key, { lastStart: 0, lastOk: 0, lastErr: null, lastErrAt: 0, runs: 0, fails: 0, info: null, running: false }]));
    this.timer = null;
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), this.tickMs);
    this.timer.unref?.();
  }

  stop() { clearInterval(this.timer); this.timer = null; }

  tick() {
    const t = this.now();
    // memory-heavy jobs (big upstream payloads) never overlap: at most one `heavy` job runs at a time
    let heavyBusy = this.jobs.some((j) => j.heavy && this.state.get(j.key).running);
    for (const j of this.jobs) {
      const s = this.state.get(j.key);
      if (s.running) continue;
      if (j.heavy && heavyBusy) continue;
      // after a failure wait retryMs before trying again (default 10 min), unless the job is due anyway later
      if (s.lastErrAt > s.lastOk && t - s.lastErrAt < (j.retryMs ?? 600_000)) continue;
      if (j.due(t, s.lastOk, s.lastStart)) { if (j.heavy) heavyBusy = true; this.run(j.key).catch(() => {}); }
    }
  }

  async run(key) {
    const j = this.jobs.find((x) => x.key === key);
    if (!j) throw new Error('unknown hub data job ' + key);
    const s = this.state.get(key);
    if (s.running) return { running: true };
    s.running = true; s.lastStart = this.now(); s.runs++;
    let timer;
    try {
      const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timeout')), j.timeoutMs || 10 * 60_000); });
      const info = await Promise.race([j.run(this.ctx), timeout]);
      s.lastOk = this.now(); s.info = info ?? null; s.lastErr = null;
      return { ok: true, info };
    } catch (e) {
      s.fails++; s.lastErr = String(e.message || e).slice(0, 500); s.lastErrAt = this.now();
      this.log.warn?.(`[hubdata] ${key} failed: ${s.lastErr}`);
      return { ok: false, error: s.lastErr };
    } finally {
      clearTimeout(timer);
      s.running = false;
    }
  }

  status() {
    return Object.fromEntries([...this.state].map(([k, s]) => [k, { last_ok: s.lastOk ? new Date(s.lastOk).toISOString() : null, last_error: s.lastErr, runs: s.runs, fails: s.fails, running: s.running, info: s.info }]));
  }
}

// ---- schedule helpers (all times UTC ms) ----
const ICT = 7 * 3_600_000;
/** Every `ms`, first run right away. */
export const every = (ms) => (t, lastOk, lastStart) => !lastStart || t - lastStart >= ms;
/** Once a day after hh:mm Asia/Ho_Chi_Minh (and right away when the file has never been built in this process). */
export const dailyAfterIct = (hh, mm = 0) => (t, lastOk) => {
  const d = new Date(t + ICT);
  const today = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hh, mm) - ICT;
  const target = t >= today ? today : today - 86_400_000;
  return !lastOk || lastOk < target;
};
/** Inside the VN session: Mon–Fri 09:00–15:05 ICT. */
export function vnHours(t) {
  const d = new Date(t + ICT);
  const dow = d.getUTCDay(), m = d.getUTCHours() * 60 + d.getUTCMinutes();
  return dow >= 1 && dow <= 5 && m >= 540 && m <= 905;
}
