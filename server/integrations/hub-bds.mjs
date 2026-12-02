// Chart hub "Khác → BĐS / Real estate" tab — licensed dataset import, documented STUB (not wired into jobs.mjs or any
// route yet). OWNER: hub module analysis-news-bds. Contract: src/api/hub.md "Analysis, News, Real estate". Keys:
// docs/KEYS.md "Chart hub Analysis / News / Real-estate data".
//
// What works TODAY (assets/js/pages/hub-bds.js): our own tile map of the 34 provinces (2025 merger) with the Hoàng Sa
// and Trường Sa archipelagos labelled as Vietnamese territory, the national price legend, the district screener, trend
// chart, province and district views — all fed by static JSON. Without data they show grey tiles and an honest notice.
//
// What needs a LICENSED dataset (asking prices and rents per district × type, monthly). Scraping listing portals
// conflicts with their terms, so the import expects a licensed export (BDS_DATASET_URL + BDS_DATASET_TOKEN) or the
// Ministry of Construction / GSO quarterly bulletins (coarse, province level only). The job writes:
//   /data/bds/summary.json            { provinces: [{ slug, name, n, has, price: {dat, nha-rieng, chung-cu}, cnt: {...} }] }
//   /data/bds/districts.json          { rows: [{ slug, district, province, province_slug, cat, cat_label, price, cagr,
//                                                span, listings, yield, yield_z, verdict: cheap|fair|rich|null }] }
//   /data/bds/trend/regions.json      { regions: [{ slug, name, n }] }
//   /data/bds/trend/<vn|province>.json { note, as_of, series: [{ name, cat, points: [[YYYY-MM-DD, avg, min, max, n]] }] }
//   /data/bds/province/<slug>.json    { type, tags, intro, districts: [{ slug, name, price: {...} }], sections: [{ title, body }] }
//                                     (profile text is written by BackComTrader from GSO / provincial portals, never copied)
//   /data/bds/district/<slug>.json    { tags, sections: [{ title, body }] (our own text), as_of, as_of_alt,
//                                       series: [{ cat, points: [[YYYY-MM-DD, median, min, max, n]] }] (main source),
//                                       series_alt: [{ cat, points: [[YYYY-MM-DD, median]] }] (second source, drawn dashed) }

export const meta = {
  provider: 'hub-bds', name: 'Chart hub real-estate dataset import', kind: 'dataset', docs: 'src/api/hub.md',
  env: ['BDS_DATASET_PROVIDER', 'BDS_DATASET_URL', 'BDS_DATASET_TOKEN'],
};

export const OUT_DIR = '/data/bds';
export const CATS = ['dat', 'nha-rieng', 'chung-cu'];
export const TYPICAL_AREA_M2 = { 'chung-cu': 65, 'nha-rieng': 55 };

export class NotConfigured extends Error {
  constructor(what) { super(`${what}: the licensed real-estate dataset is not configured (see docs/KEYS.md "Chart hub Analysis / News / Real-estate data")`); this.code = 'not_configured'; this.status = 501; }
}

export function status(env = process.env) {
  const missing = meta.env.filter((k) => !String(env[k] || '').trim());
  return { ok: !missing.length, missing };
}

/** Gross rental yield % = rent/month × 12 ÷ (price per m² × typical area); land has no yield. Units: million VND. */
export function grossYield(rentPerMonth, pricePerM2, cat) {
  const a = TYPICAL_AREA_M2[cat]; if (!a || !(rentPerMonth > 0) || !(pricePerM2 > 0)) return null;
  return Math.round(rentPerMonth * 12 / (pricePerM2 * a) * 10000) / 100;
}

/** Relative-value verdict from the country-wide z-score of (rent growth − sale growth) for the same type. */
export function verdict(z) { if (z == null || !Number.isFinite(z)) return null; return z >= 0.5 ? 'cheap' : z <= -0.5 ? 'rich' : 'fair'; }

/** Province median of district medians, per type (what summary.json carries). */
export function provinceMedian(values) {
  const s = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b); if (!s.length) return null;
  const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export async function importDataset(env = process.env) {
  if (!status(env).ok) throw new NotConfigured('bds import');
  throw new NotConfigured('bds import (vendor parser not built yet)');
}
