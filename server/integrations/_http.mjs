// Shared HTTP helper for partner-API adapters: timeout, JSON parsing, one error type.
export class IntegrationError extends Error {
  constructor(provider, code, message, extra = {}) {
    super(`${provider}: ${message || code}`);
    this.provider = provider;
    this.code = code;
    this.extra = extra;
  }
}

export async function getJson(provider, fetchImpl, url, { headers = {}, method = 'GET', body, timeoutMs = 15000 } = {}) {
  let r;
  try {
    r = await fetchImpl(url, { method, headers, body, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    throw new IntegrationError(provider, 'network', e.message);
  }
  const text = await r.text();
  let j;
  try { j = JSON.parse(text); } catch { throw new IntegrationError(provider, 'bad_response', `HTTP ${r.status} non-JSON`, { status: r.status }); }
  if (!r.ok) throw new IntegrationError(provider, 'http_' + r.status, j?.msg || j?.message || j?.retMsg || j?.label || `HTTP ${r.status}`, { status: r.status, body: j });
  return j;
}

/** YYYY-MM-DD period -> [startMs, endMs] in UTC (end = last ms of the `to` day). */
export function periodMs(from, to) {
  return [Date.parse(from + 'T00:00:00Z'), Date.parse(to + 'T00:00:00Z') + 86_400_000 - 1];
}
