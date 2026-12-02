// In-memory fixed-window rate limiter. One process serves the API, so memory is enough; limits reset on restart.
export class RateLimiter {
  constructor({ now = Date.now } = {}) {
    this.now = now;
    this.buckets = new Map();
    this.timer = setInterval(() => this.sweep(), 60_000);
    this.timer.unref?.();
  }

  /** Count one hit. Returns {allowed, remaining, retryAfter (seconds)}. */
  hit(key, limit, windowMs) {
    const t = this.now();
    let b = this.buckets.get(key);
    if (!b || b.reset <= t) {
      b = { count: 0, reset: t + windowMs };
      this.buckets.set(key, b);
    }
    b.count++;
    const allowed = b.count <= limit;
    return { allowed, remaining: Math.max(0, limit - b.count), retryAfter: allowed ? 0 : Math.ceil((b.reset - t) / 1000) };
  }

  /** Peek without counting. */
  blocked(key, limit) {
    const b = this.buckets.get(key);
    if (!b || b.reset <= this.now()) return 0;
    return b.count >= limit ? Math.ceil((b.reset - this.now()) / 1000) : 0;
  }

  reset(key) {
    this.buckets.delete(key);
  }

  sweep() {
    const t = this.now();
    for (const [k, b] of this.buckets) if (b.reset <= t) this.buckets.delete(k);
  }

  close() {
    clearInterval(this.timer);
  }
}
