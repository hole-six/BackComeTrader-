// Money helpers: every amount is an integer number of cents (USDT, 2 decimals). Never use floats for balances.

/**
 * Parse a user/admin/report amount into integer cents. Accepts numbers and strings like "12.5", "1,234.56", "$7.96",
 * "1 234,50" (comma decimal when it is the only separator). Rounds half away from zero at the third decimal.
 * Returns null for anything that is not a finite number.
 */
export function toCents(v) {
  if (typeof v === 'bigint') return Number(v) * 100;
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return null;
    return roundHalfAway(v * 100);
  }
  let s = String(v ?? '').trim().replace(/[\s$€£₫]|USDT?|USD/gi, '');
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (s.startsWith('-')) { neg = !neg; s = s.slice(1); } else if (s.startsWith('+')) s = s.slice(1);
  const comma = s.lastIndexOf(',');
  const dot = s.lastIndexOf('.');
  if (comma >= 0 && dot >= 0) {
    // the later separator is the decimal one
    s = comma > dot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (comma >= 0) {
    const decimals = s.length - comma - 1;
    s = (s.split(',').length === 2 && decimals !== 3) ? s.replace(',', '.') : s.replace(/,/g, '');
  }
  if (!/^\d*\.?\d*(e[+-]?\d+)?$/i.test(s) || s === '.' || s === '') return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  // decimal-string path avoids binary float drift for up to 2 decimals
  const m = /^(\d*)(?:\.(\d*))?$/.exec(s);
  let cents;
  if (m) {
    const whole = m[1] || '0';
    const frac = (m[2] || '').padEnd(3, '0');
    cents = Number(whole) * 100 + Number(frac.slice(0, 2)) + (Number(frac[2]) >= 5 ? 1 : 0);
  } else {
    cents = roundHalfAway(n * 100);
  }
  return neg ? -cents : cents;
}

export function roundHalfAway(x) {
  return x < 0 ? -Math.round(-x - 1e-9) : Math.round(x + 1e-9);
}

/** 1234 -> "12.34"; -5 -> "-0.05". */
export function fmt(cents) {
  const c = Math.trunc(Number(cents) || 0);
  const neg = c < 0;
  const a = Math.abs(c);
  return `${neg ? '-' : ''}${Math.floor(a / 100)}.${String(a % 100).padStart(2, '0')}`;
}

/** cents -> JS number of dollars, for aggregate stats where the source sends numbers. */
export const num = (cents) => Math.round(Number(cents) || 0) / 100;

/** Multiply cents by a percentage (e.g. 30 for 30 %) with half-away rounding, staying in integers where possible. */
export function pct(cents, percent) {
  return roundHalfAway((Number(cents) * Number(percent)) / 100);
}

/** cents * numerator / denominator, rounded half away from zero. */
export function ratio(cents, numerator, denominator) {
  if (!denominator) return 0;
  return roundHalfAway((Number(cents) * Number(numerator)) / Number(denominator));
}

/** Validate a positive amount in cents with an upper bound (default 10 million USDT). */
export function isPositiveCents(c, max = 1_000_000_000) {
  return Number.isSafeInteger(c) && c > 0 && c <= max;
}
