// Hub data job "macro": analysis/macro.json for the chart hub Analysis macro pages (viewMacro in
// assets/js/pages/hub-analysis.js). Contract: src/api/hub.md "Analysis, News, Real estate". Schedule: daily.
//
// Shape: { updated, source, series: [{ id, name, vi, en, value, raw, unit, date, source, for: [slugs] }] }
//   value  pre-formatted string shown as-is by the page ("4.33%", "120.4", "$72.10")
//   for    macro page slugs: vn30 | us500 | crypto | gold | wti (the page shows a series on every page it lists)
// Source: FRED graph CSV (keyless) https://fred.stlouisfed.org/graph/fredgraph.csv?id=<ID>&cosd=<YYYY-MM-DD>, only a
// recent window (cosd) to keep each response small. Keep the default UA: a Chrome-like UA breaks HTTP/2 there from the VPS.
// A failing series is skipped; the job throws (old file kept) only when fewer than half of the series succeed.

export const FILE = 'analysis/macro.json';
const DAY = 86_400_000;
const SOURCE = 'FRED (St. Louis Fed)';

const pct = (v) => v.toFixed(2) + '%';
const usd = (v) => '$' + v.toFixed(2);
const idx = (d) => (v) => v.toFixed(d);

/**
 * Series list. yoy: value = % change vs the observation 12 months earlier (monthly series).
 * maxAgeDays: a series whose last observation is older than this is treated as failed (discontinued or stuck).
 */
export const SERIES = [
  { id: 'DFF', en: 'Fed funds rate (effective)', vi: 'Lãi suất Fed (hiệu dụng)', fmt: pct, unit: '%', for: ['us500', 'crypto', 'gold', 'vn30'], maxAgeDays: 20 },
  { id: 'CPIAUCSL', en: 'US CPI inflation (y/y)', vi: 'Lạm phát CPI Mỹ (so với cùng kỳ)', yoy: true, fmt: pct, unit: '%', for: ['us500', 'gold', 'crypto'], maxAgeDays: 120 },
  { id: 'UNRATE', en: 'US unemployment rate', vi: 'Tỷ lệ thất nghiệp Mỹ', fmt: pct, unit: '%', for: ['us500'], maxAgeDays: 120 },
  { id: 'A191RL1Q225SBEA', en: 'US real GDP growth (q/q, annualised)', vi: 'Tăng trưởng GDP thực Mỹ (quý, quy năm)', fmt: pct, unit: '%', for: ['us500'], maxAgeDays: 250 },
  { id: 'DGS2', en: 'US 2-year Treasury yield', vi: 'Lợi suất trái phiếu Mỹ 2 năm', fmt: pct, unit: '%', for: ['us500'], maxAgeDays: 20 },
  { id: 'DGS10', en: 'US 10-year Treasury yield', vi: 'Lợi suất trái phiếu Mỹ 10 năm', fmt: pct, unit: '%', for: ['us500', 'gold'], maxAgeDays: 20 },
  { id: 'T10Y2Y', en: '10y-2y Treasury spread', vi: 'Chênh lệch lợi suất 10 năm - 2 năm', fmt: pct, unit: '%', for: ['us500'], maxAgeDays: 20 },
  { id: 'DFII10', en: 'US 10-year real yield (TIPS)', vi: 'Lợi suất thực 10 năm (TIPS)', fmt: pct, unit: '%', for: ['gold'], maxAgeDays: 20 },
  { id: 'T10YIE', en: '10-year breakeven inflation', vi: 'Lạm phát kỳ vọng 10 năm', fmt: pct, unit: '%', for: ['gold'], maxAgeDays: 20 },
  { id: 'DTWEXBGS', en: 'US dollar index (broad, trade-weighted)', vi: 'Chỉ số đô la Mỹ (rộng, theo thương mại)', fmt: idx(1), unit: 'index', for: ['gold', 'crypto', 'vn30', 'wti'], maxAgeDays: 20 },
  { id: 'VIXCLS', en: 'VIX volatility index', vi: 'Chỉ số biến động VIX', fmt: idx(2), unit: 'index', for: ['us500', 'crypto'], maxAgeDays: 20 },
  { id: 'DCOILWTICO', en: 'WTI crude oil spot', vi: 'Giá dầu WTI giao ngay', fmt: usd, unit: 'USD/bbl', for: ['wti'], maxAgeDays: 20 },
  { id: 'DCOILBRENTEU', en: 'Brent crude oil spot', vi: 'Giá dầu Brent giao ngay', fmt: usd, unit: 'USD/bbl', for: ['wti'], maxAgeDays: 20 },
];

export const fredUrl = (id, cosd) => `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(id)}&cosd=${cosd}`;

/** FRED graph CSV -> [{date, v}] ascending; "." (missing) and non-numeric cells are skipped. Throws when malformed. */
export function parseFredCsv(text, id) {
  const lines = String(text || '').split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) throw new Error(`${id}: empty CSV`);
  const head = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
  if (!/^(observation_date|DATE)$/i.test(head[0]) || head.length < 2) throw new Error(`${id}: unexpected CSV header ${lines[0].slice(0, 80)}`);
  const out = [];
  for (let i = 1; i < lines.length; i++) {
    const [d, raw] = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || raw === '.' || raw === '' || raw == null) continue;
    const v = Number(raw);
    if (Number.isFinite(v)) out.push({ date: d, v });
  }
  out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return out;
}

/**
 * Latest value of one series definition from its observations. For `yoy` it is the latest month whose month a year
 * earlier also has a value (e.g. CPI for Oct 2025 was never published, so Oct 2026 y/y falls back to Sep 2026).
 * Returns null when not computable.
 */
export function latest(def, obs) {
  if (!obs.length) return null;
  const last = obs[obs.length - 1];
  if (!def.yoy) return { date: last.date, v: last.v };
  const byMonth = new Map(obs.map((o) => [o.date.slice(0, 7), o.v]));
  for (let i = obs.length - 1; i >= 0 && i >= obs.length - 6; i--) {
    const o = obs[i], base = byMonth.get(`${Number(o.date.slice(0, 4)) - 1}${o.date.slice(4, 7)}`);
    if (base > 0) return { date: o.date, v: (o.v / base - 1) * 100 };
  }
  return null;
}

/** @param {{store, net, now: Function, log?: object}} ctx */
export async function build(ctx) {
  const now = ctx.now ? ctx.now() : Date.now(), log = ctx.log || console;
  const cosd = new Date(now - 3 * 365 * DAY).toISOString().slice(0, 10);
  const series = [], errors = {};
  for (const def of SERIES) {
    try {
      const obs = parseFredCsv(await ctx.net.text(fredUrl(def.id, cosd), { timeoutMs: 20000 }), def.id);
      const l = latest(def, obs);
      if (!l) throw new Error('no usable observation');
      const age = (now - Date.parse(l.date + 'T00:00:00Z')) / DAY;
      if (!(age < def.maxAgeDays)) throw new Error(`last observation ${l.date} is too old`);
      series.push({ id: def.id, name: def.en, vi: def.vi, en: def.en, value: def.fmt(l.v), raw: Math.round(l.v * 1e4) / 1e4, unit: def.unit, date: l.date, source: SOURCE, for: def.for.slice() });
    } catch (e) {
      errors[def.id] = String(e.message || e);
      log.warn?.(`[hubdata] macro ${def.id}: ${errors[def.id]}`);
    }
  }
  if (series.length < Math.ceil(SERIES.length / 2)) throw new Error(`macro: only ${series.length} of ${SERIES.length} FRED series succeeded (${Object.entries(errors).map(([k, v]) => `${k}: ${v}`).join('; ')})`);
  await ctx.store.writeJson(FILE, { updated: new Date(now).toISOString(), source: SOURCE, series }, {
    validate: (o) => o.series.length > 0 && o.series.every((s) => s.name && typeof s.value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.date) && Array.isArray(s.for)),
  });
  return { series: series.length, of: SERIES.length, errors, last: Object.fromEntries(series.map((s) => [s.id, `${s.value} @ ${s.date}`])) };
}
