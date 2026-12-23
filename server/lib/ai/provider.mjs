// AI assistant: the model provider (Deploy, OpenAI-compatible; docs.deploy.com/deepseek-v4-1-flash-1214).
// The key is read from DEPLOY_API_KEY and never leaves this module: not logged, not returned, scrubbed from errors.

export const DEFAULT_MODEL = 'deepseek-ai/deepseek-v4.1-flash-1214';
export const API_BASE = 'https://api-cdn.deploy.com/api/v1';
// USD per million tokens (docs.deploy.com/models-and-pricing, 2026-12-23). Unknown models use the dearest known price.
export const PRICES = Object.freeze({
  'deepseek-ai/deepseek-v4.1-flash-1214': { input: 0.10, output: 0.35, cached: 0.003 },
  'deepseek-ai/deepseek-v4.1-flash-1017': { input: 0.10, output: 0.35, cached: 0.003 },
  'zai-org/glm-5.3-flash': { input: 0.05, output: 0.17, cached: 0.01 },
});
const FALLBACK = { input: 0.10, output: 0.35, cached: 0.01 };

/** Token counts of an OpenAI-style usage object: { input (not cached), cached, output (incl. reasoning) }. */
export function tokensOf(usage = {}) {
  const prompt = Number(usage.prompt_tokens) || 0;
  const cached = Math.min(prompt, Number(usage.prompt_tokens_details?.cached_tokens ?? usage.prompt_cache_hit_tokens) || 0);
  return { input: prompt - cached, cached, output: Number(usage.completion_tokens) || 0 };
}

/** Real provider cost in USD. */
export function costUsd(model, usage) {
  const p = PRICES[model] || FALLBACK;
  const t = tokensOf(usage);
  return (t.input * p.input + t.cached * p.cached + t.output * p.output) / 1e6;
}

export class ProviderError extends Error {
  constructor(status, code, message) { super(message || code); this.status = status; this.code = code; }
}

export class Provider {
  constructor({ key = '', model = DEFAULT_MODEL, base = API_BASE, fetchImpl = globalThis.fetch, timeoutMs = 45_000 } = {}) {
    Object.defineProperty(this, 'key', { value: String(key || '').trim(), enumerable: false });
    this.model = model;
    this.base = base;
    this.fetch = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  get ready() { return Boolean(this.key); }

  scrub(text) { const t = String(text ?? ''); return this.key ? t.split(this.key).join('<key>') : t; }

  /** One chat completion. Returns { content, usage, tokens, cost, model, ms, finish }. Throws ProviderError. */
  async chat({ messages, maxTokens = 900, temperature = 0.3, reasoning = 'none', model = this.model }) {
    if (!this.ready) throw new ProviderError(503, 'no_key');
    const started = Date.now();
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), this.timeoutMs);
    let res;
    try {
      res = await this.fetch(`${this.base}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.key}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ model, messages, max_completion_tokens: maxTokens, temperature, reasoning_effort: reasoning, stream: false }),
        signal: ctl.signal,
      });
    } catch (e) {
      throw new ProviderError(504, e?.name === 'AbortError' ? 'timeout' : 'network', this.scrub(e?.message));
    } finally { clearTimeout(timer); }
    let data = null;
    try { data = await res.json(); } catch { /* not JSON */ }
    if (!res.ok) {
      const code = res.status === 401 ? 'bad_key' : res.status === 405 ? 'no_balance' : res.status === 429 ? 'rate_limited' : 'provider_error';
      throw new ProviderError(res.status, code, this.scrub(data?.message || data?.error?.message || `HTTP ${res.status}`).slice(0, 300));
    }
    const choice = data?.choices?.[0];
    const content = String(choice?.message?.content ?? '').trim();
    const usage = data?.usage || {};
    return { content, usage, tokens: tokensOf(usage), cost: costUsd(model, usage), model, ms: Date.now() - started, finish: choice?.finish_reason || '' };
  }
}
