// Optional AI narrative for the macro outlook (layer 2). OFF unless ANTHROPIC_API_KEY is set (server/ai-setup.mjs writes
// it to /etc/backcomtrader/api.env). Per asset and run: at most ONE Messages API call that rewrites only the headline and
// the summary paragraph from the structured facts of layer 1 (engine.mjs) plus recent headlines from our own news feed.
// The evidence bullets, invalidation levels, sectors and change log always stay the deterministic ones.
// Guards: monthly budget (OUTLOOK_AI_BUDGET_USD, default 10 USD, checked against the worst case before each call and
// tracked from the API's usage numbers), output validation (shape, length, language, verdict word, no link, and no number
// that is not in the facts). Any failure → the deterministic text stays (by: 'rules').
// Env: ANTHROPIC_API_KEY (secret), OUTLOOK_AI_MODEL (default claude-sonnet-5-5), OUTLOOK_AI_BUDGET_USD, OUTLOOK_AI=off.
export const DEFAULT_MODEL = 'claude-sonnet-5-5';
export const DEFAULT_BUDGET_USD = 10;
export const MAX_TOKENS = 4000;
// USD per million tokens [input, output]; unknown models are priced at the most expensive tier (the budget errs safe)
export const PRICES = {
  'claude-haiku-5-5': [0.1, 0.5], 'claude-sonnet-5-5': [2, 10], 'claude-sonnet-5': [2, 10], 'claude-opus-5-5': [4, 20],
  'claude-opus-5': [5, 25], 'claude-opus-4-8': [5, 25],
};
const FALLBACK_PRICE = [10, 50];
export const AI_LABEL = { vi: 'Tóm tắt do AI viết từ dữ liệu', en: 'Summary written by AI from the data' };

export function aiConfig(env = {}) {
  const key = String(env.ANTHROPIC_API_KEY || '').trim();
  const budget = Number(env.OUTLOOK_AI_BUDGET_USD);
  return {
    enabled: !!key && String(env.OUTLOOK_AI || '').toLowerCase() !== 'off',
    key, model: String(env.OUTLOOK_AI_MODEL || '').trim() || DEFAULT_MODEL,
    budget: Number.isFinite(budget) && budget >= 0 ? budget : DEFAULT_BUDGET_USD,
  };
}

export function costUsd(model, usage) {
  const [pi, po] = PRICES[model] || FALLBACK_PRICE;
  const inTok = (usage?.input_tokens || 0) + (usage?.cache_creation_input_tokens || 0) * 1.25 + (usage?.cache_read_input_tokens || 0) * 0.1;
  return (inTok * pi + (usage?.output_tokens || 0) * po) / 1e6;
}
/** Worst case for one call: the whole prompt (≈ 1 token per 3 chars) + MAX_TOKENS of output. */
export const worstCaseUsd = (model, promptChars) => costUsd(model, { input_tokens: Math.ceil(promptChars / 3), output_tokens: MAX_TOKENS });

// ------------------------------------------------------------------------------------------------ prompt
export const SYSTEM = [
  'You write the short macro outlook text for BackComTrader, a Vietnamese trading-tools site.',
  'You receive the structured result of a rule-based model (verdict, probabilities, factor facts with numbers, dates and sources) and a few recent news headlines from our own feed.',
  'Write ONLY from these facts. Do not add any number, date, price level, event or claim that is not in the facts; do not compute new numbers; do not round in a way that changes meaning.',
  'Headlines are context only: never present a headline as confirmed fact beyond what it says, and do not quote URLs.',
  'State the verdict exactly as given (Vietnamese label and English label) and the horizon. Neutral, factual tone, no hype, no advice to buy or sell, no first person.',
  'Return JSON with: headline_vi (≤ 110 characters), summary_vi (2–4 sentences, ≤ 600 characters), headline_en (≤ 110 characters), summary_en (2–4 sentences, ≤ 600 characters).',
  'Vietnamese must be natural Vietnamese with full diacritics and Vietnamese number format (1.234,5); English uses 1,234.5.',
].join('\n');

export const SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['headline_vi', 'summary_vi', 'headline_en', 'summary_en'],
  properties: { headline_vi: { type: 'string' }, summary_vi: { type: 'string' }, headline_en: { type: 'string' }, summary_en: { type: 'string' } },
};

/** The facts the model may use (no URLs in the number check; URLs are passed only as references). */
export function factsFor(card, news = []) {
  return {
    asset: card.long, horizon: card.horizon, updated_ict: card.updated,
    verdict: { vi: card.verdict.vi, en: card.verdict.en }, market_state: card.state.vi,
    main_scenario_probability_pct: card.prob, confidence_pct: card.confidence, composite_score: card.score,
    main_scenario: card.scenario,
    factors: card.factors.map((f) => ({ fact_vi: f.vi, fact_en: f.en, contribution: f.pts, source: f.src, as_of: f.at })),
    invalidation: card.wrong_if, sectors: card.sectors.map((s) => ({ sector: s.sector, effect: s.effect, why: s.why })),
    change_vs_previous: card.changes, rule_based_headline: card.headline, rule_based_summary: card.summary,
    news: news.map((n) => ({ title: n.title, source: n.source, time_utc: n.ts ? new Date(n.ts * 1000).toISOString().slice(0, 16) : null, url: n.url })),
  };
}

// ------------------------------------------------------------------------------------------------ validation
const NUM_TOKEN = /(?<![\p{L}\d])\d[\d.,]*/gu;
/** Numeric readings of one token under both formats ("1.234,5" vi / "1,234.5" en; "1.3" may be 1.3 or 13). */
export function readings(tok) {
  const t = String(tok).replace(/[.,]+$/, '');
  const out = new Set();
  const a = Number(t.replace(/\./g, '').replace(',', '.')), b = Number(t.replace(/,/g, ''));
  for (const v of [a, b]) if (Number.isFinite(v)) out.add(Math.abs(v));
  return [...out];
}
/** Every number in the facts, with its roundings to 0, 1 and 2 decimals (so "1.659,55" also allows "1.660"). */
export function allowedNumbers(facts) {
  const text = JSON.stringify(facts, (k, v) => (k === 'url' ? undefined : v));
  const set = new Set();
  for (const m of text.matchAll(NUM_TOKEN)) for (const v of readings(m[0])) { set.add(+v.toFixed(6)); for (const d of [0, 1, 2]) set.add(+v.toFixed(d)); }
  return set;
}
/** Numbers in `text` that are not in the facts. */
export function strayNumbers(text, allowed) {
  const bad = [];
  for (const m of String(text).matchAll(NUM_TOKEN)) if (!readings(m[0]).some((v) => allowed.has(+v.toFixed(6)))) bad.push(m[0]);
  return bad;
}
const VI_MARKS = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;
/** Check one model answer against the facts. Returns { ok, errors[] }. */
export function validate(out, facts, card) {
  const errors = [];
  if (!out || typeof out !== 'object') return { ok: false, errors: ['not an object'] };
  for (const k of SCHEMA.required) if (typeof out[k] !== 'string' || !out[k].trim()) errors.push(`${k} missing`);
  if (errors.length) return { ok: false, errors };
  const len = (k, lo, hi) => { const n = out[k].trim().length; if (n < lo || n > hi) errors.push(`${k} length ${n} not in ${lo}–${hi}`); };
  len('headline_vi', 15, 140); len('headline_en', 15, 140); len('summary_vi', 120, 900); len('summary_en', 120, 900);
  for (const k of SCHEMA.required) if (/https?:|www\./i.test(out[k])) errors.push(`${k} contains a link`);
  if (!VI_MARKS.test(out.summary_vi) || !VI_MARKS.test(out.headline_vi)) errors.push('Vietnamese text without diacritics');
  if (VI_MARKS.test(out.summary_en)) errors.push('English summary contains Vietnamese');
  if (!out.summary_vi.toLowerCase().includes(card.verdict.vi.toLowerCase())) errors.push(`summary_vi does not state the verdict "${card.verdict.vi}"`);
  if (!out.summary_en.toLowerCase().includes(card.verdict.en.toLowerCase())) errors.push(`summary_en does not state the verdict "${card.verdict.en}"`);
  const allowed = allowedNumbers(facts);
  for (const k of SCHEMA.required) { const bad = strayNumbers(out[k], allowed); if (bad.length) errors.push(`${k} has numbers not in the facts: ${bad.slice(0, 5).join(', ')}`); }
  return { ok: !errors.length, errors };
}

// ------------------------------------------------------------------------------------------------ call
/** Lazily build the official SDK client (never logs the key). */
export async function makeClient(cfg, fetchImpl) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  return new Anthropic({ apiKey: cfg.key, maxRetries: 1, timeout: 90_000, ...(fetchImpl ? { fetch: fetchImpl } : {}) });
}

/**
 * One narrative for one asset card. budget: { spent(): usd this month, add(usd, ok) }.
 * Returns { ok: true, headline, summary, model, cost } or { ok: false, reason, cost }. Never throws.
 */
export async function narrate({ client, cfg, card, news = [], budget, log = console }) {
  const facts = factsFor(card, news);
  const prompt = 'Facts (JSON):\n' + JSON.stringify(facts);
  const worst = worstCaseUsd(cfg.model, SYSTEM.length + prompt.length);
  if (budget && budget.spent() + worst > cfg.budget) return { ok: false, reason: `monthly budget ${cfg.budget} USD reached (spent ${budget.spent().toFixed(2)})`, cost: 0 };
  let res;
  try {
    res = await client.beta.messages.create({
      model: cfg.model, max_tokens: MAX_TOKENS,
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', // a declined request is re-run on Anthropic's fallback model
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: 'user', content: prompt }],
    });
  } catch (e) {
    const msg = `${e?.constructor?.name || 'Error'} ${e?.status || ''} ${String(e?.message || e).slice(0, 160)}`.trim();
    budget?.add(0, false);
    log.warn?.(`[outlook] AI ${card.asset}: request failed: ${msg}`);
    return { ok: false, reason: 'request failed: ' + msg, cost: 0 };
  }
  const cost = costUsd(res?.model || cfg.model, res?.usage);
  if (res?.stop_reason === 'refusal') { budget?.add(cost, false); return { ok: false, reason: `refusal (${res.stop_details?.category || 'no category'})`, cost }; }
  if (res?.stop_reason === 'max_tokens') { budget?.add(cost, false); return { ok: false, reason: 'max_tokens', cost }; }
  const text = (res?.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  let out;
  try { out = JSON.parse(text); } catch { budget?.add(cost, false); return { ok: false, reason: 'answer is not JSON', cost }; }
  const v = validate(out, facts, card);
  budget?.add(cost, v.ok);
  if (!v.ok) { log.warn?.(`[outlook] AI ${card.asset}: rejected (${v.errors.join('; ')})`.slice(0, 400)); return { ok: false, reason: 'validation: ' + v.errors.join('; '), cost }; }
  return {
    ok: true, cost, model: res?.model || cfg.model,
    headline: { vi: out.headline_vi.trim(), en: out.headline_en.trim() },
    summary: { vi: out.summary_vi.trim(), en: out.summary_en.trim() },
  };
}
