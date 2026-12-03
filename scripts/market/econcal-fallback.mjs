// Refresh the small build-time fallback of the economic calendar (src/data/tools/econcal-fallback.json).
// The page reads the live file /data/econ/calendar.json (server/integrations/hub-econ.mjs); this fallback only feeds the
// server-rendered list (SEO, no-JS) and the page when /data is unreachable. Keeps medium/high-impact events and holidays
// of the current week. Usage: node scripts/market/econcal-fallback.mjs [https://backcomtrader.vn]
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const origin = process.argv[2] || 'https://backcomtrader.vn';
const out = fileURLToPath(new URL('../../src/data/tools/econcal-fallback.json', import.meta.url));
const r = await fetch(`${origin}/data/econ/calendar.json`, { headers: { accept: 'application/json' } });
if (!r.ok) throw new Error(`HTTP ${r.status}`);
const cal = await r.json();
const now = Date.now(), d = new Date(now), mon = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
const keep = ['id', 'time', 'allDay', 'tentative', 'currency', 'country', 'impact', 'title', 'title_vi', 'actual', 'forecast', 'previous', 'revised', 'unit', 'better', 'category', 'speech', 'info', 'freq', 'org', 'sk', 'src'];
const events = cal.events
  .filter((e) => e.impact !== 'low' && Date.parse(e.time) >= mon - 864e5 && Date.parse(e.time) < mon + 7 * 864e5)
  .map((e) => Object.fromEntries(keep.filter((k) => e[k] !== undefined && e[k] !== '' && e[k] !== null).map((k) => [k, e[k]])));
writeFileSync(out, JSON.stringify({ v: 1, generated: cal.generated, note: 'build-time fallback; live data: /data/econ/calendar.json', events }, null, 0) + '\n');
console.log(`wrote ${events.length} events (generated ${cal.generated}) -> ${out}`);
