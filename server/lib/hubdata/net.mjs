// Outbound HTTP for the hub data jobs: timeout, bounded retries with backoff on 5xx / 429 / network errors, a small
// per-host gap so a job never bursts a public API, and a size cap. Only fixed upstream URLs built by the jobs are
// requested (no user input reaches them).
export const DEFAULT_UA = 'BackComTrader/1.0 (+https://backcomtrader.vn)';

export class FetchError extends Error {
  constructor(msg, status = 0) { super(msg); this.status = status; }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class Net {
  /**
   * @param {object} o
   * @param {Function} [o.fetchImpl]   fetch (tests inject a fake)
   * @param {number}   [o.gapMs]       minimum gap between two requests to the same host
   * @param {Function} [o.sleepImpl]   sleep (tests pass a no-op)
   */
  constructor({ fetchImpl = globalThis.fetch, gapMs = 250, sleepImpl = sleep, ua = DEFAULT_UA } = {}) {
    this.fetchImpl = fetchImpl;
    this.gapMs = gapMs;
    this.sleep = sleepImpl;
    this.ua = ua;
    this.lastAt = new Map();
    this.stats = { requests: 0, retries: 0, failures: 0 };
  }

  async pace(host) {
    const wait = (this.lastAt.get(host) || 0) + this.gapMs - Date.now();
    if (wait > 0) await this.sleep(wait);
    this.lastAt.set(host, Date.now());
  }

  /**
   * GET a URL and return the body as text.
   * @param {string} url
   * @param {{timeoutMs?: number, retries?: number, headers?: object, maxBytes?: number, backoffMs?: number}} [o]
   */
  async text(url, { timeoutMs = 20000, retries = 2, headers = {}, maxBytes = 64 * 1024 * 1024, backoffMs = 2000 } = {}) {
    const host = new URL(url).host;
    let err;
    for (let i = 0; i <= retries; i++) {
      if (i) { this.stats.retries++; await this.sleep(backoffMs * i); }
      await this.pace(host);
      this.stats.requests++;
      try {
        const r = await this.fetchImpl(url, { headers: { 'User-Agent': this.ua, Accept: '*/*', ...headers }, signal: AbortSignal.timeout(timeoutMs) });
        const body = await r.text();
        if (body.length > maxBytes) throw new FetchError(`${host}: response over ${maxBytes} bytes`, 413);
        if (r.ok) return body;
        err = new FetchError(`${host} HTTP ${r.status}`, r.status);
        if (r.status < 500 && r.status !== 429) break; // 4xx: no retry
      } catch (e) {
        err = e instanceof FetchError ? e : new FetchError(`${host} ${e.name === 'TimeoutError' ? 'timeout' : e.message}`);
        if (err.status && err.status < 500 && err.status !== 429) break;
      }
    }
    this.stats.failures++;
    throw err;
  }

  async json(url, opts) {
    const t = await this.text(url, opts);
    try { return JSON.parse(t); } catch { throw new FetchError(`${new URL(url).host}: not JSON`); }
  }
}
