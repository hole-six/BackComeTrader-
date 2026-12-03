// Market sessions for the relay (same rules as assets/js/pages/chart-core.js marketLive / tradingDay, which the browser uses).
//   fx / idx  forex, metals, CME futures, ICE: week Sun 17:00 → Fri 17:00 New York; the trading day rolls at 17:00 NY
//   usstock   09:30–16:00 New York, Mon–Fri
//   vn        09:00–11:30 and 13:00–15:00 ICT (08:45 for the derivatives open), Mon–Fri
// All New York times follow US daylight saving (2nd Sunday of March → 1st Sunday of November).

/** New York UTC offset in seconds at `sec`. */
export function nyOffsetSec(sec) {
  const y = new Date(sec * 1000).getUTCFullYear();
  const dow1 = (m) => new Date(Date.UTC(y, m, 1)).getUTCDay();
  const start = Date.UTC(y, 2, 1 + ((7 - dow1(2)) % 7) + 7, 7) / 1000;
  const end = Date.UTC(y, 10, 1 + ((7 - dow1(10)) % 7), 6) / 1000;
  return sec >= start && sec < end ? -14400 : -18000;
}

function parts(sec, off) { const d = new Date((sec + off) * 1000); return { dow: d.getUTCDay(), mins: d.getUTCHours() * 60 + d.getUTCMinutes() }; }

/** Is the market of `session` open at `sec` (UTC seconds)? */
export function marketLive(session, sec) {
  if (session === 'crypto') return true;
  if (session === 'vn') { const { dow, mins } = parts(sec, 25200); return dow >= 1 && dow <= 5 && ((mins >= 525 && mins < 690) || (mins >= 780 && mins < 900)); }
  const { dow, mins } = parts(sec, nyOffsetSec(sec));
  if (session === 'usstock') return dow >= 1 && dow <= 5 && mins >= 570 && mins < 960;
  if (dow === 6) return false;
  if (dow === 5 && mins >= 1020) return false;
  if (dow === 0 && mins < 1020) return false;
  return true;
}

/** Trading-date label (00:00 UTC of the date) of an FX timestamp: the day Tue 17:00 → Wed 17:00 New York is "Wed". */
export const fxDay = (t) => Math.floor((t + nyOffsetSec(t) + 25200) / 86400) * 86400;
