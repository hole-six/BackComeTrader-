// T4-tools data snapshot (build-time data for features whose source API is not CORS-enabled, plus SSR fallbacks).
//  - econcal: backcom.io /api/econcal has no Access-Control-Allow-Origin -> snapshot the same JSON the page loads
//             (source: SSR "initial" prop decoded from the RSC payload, or the live API when reachable).
//  - feargreed: api.alternative.me/fng IS CORS-enabled (ACAO: *) -> the browser calls it live; this snapshot is only
//             the server-rendered fallback, exactly like the source page (which renders the last fetch server-side).
// Usage: node T4-snapshot.cjs        (run from devtools/)
const fs = require('fs'), path = require('path');
const { grab } = require('./T4-grab.cjs');
const ROOT = path.join(__dirname, '..');
const RSC = path.join(ROOT, 'docs', 'research', 'T4-tools', 'rsc');
const OUT = path.join(ROOT, 'src', 'data', 'tools');

async function getJSON(url) {
  const r = await fetch(url, { headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0 (snapshot)' } });
  if (!r.ok) throw new Error(url + ' ' + r.status);
  return r.json();
}

(async () => {
  // ---- economic calendar ----
  for (const lang of ['vi', 'en']) {
    const txt = fs.readFileSync(path.join(RSC, `${lang}_tools_economic-calendar.txt`), 'utf8');
    const bounds = grab(txt, '"bounds":{');
    const label = (txt.match(/"updatedAtLabel":"([^"]*)"/) || [])[1] || '';
    let initial = grab(txt, '"initial":{');
    let source = 'rsc-initial';
    try { // refresh from the live public endpoint (server-side fetch: CORS does not apply). The route caps a
      // request at 31 days, so fetch the bounds in 31-day windows and merge them.
      const add = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
      const days = new Map();
      for (let f = bounds.min; f <= bounds.max; f = add(f, 31)) {
        const t = add(f, 30) > bounds.max ? bounds.max : add(f, 30);
        const live = await getJSON(`https://backcom.io/api/econcal?from=${f}&to=${t}&locale=${lang}`);
        for (const d of live.days || []) days.set(d.key, d);
      }
      const merged = [...days.values()].sort((a, b) => (a.key < b.key ? -1 : 1));
      if (merged.length >= initial.days.length) { initial = { from: bounds.min, to: bounds.max, days: merged }; source = 'api'; }
    } catch (e) { console.log('econcal live fetch failed, using RSC snapshot:', e.message); }
    const out = { snapshotAt: new Date().toISOString(), source, bounds, updatedAtLabel: label, data: initial };
    fs.writeFileSync(path.join(OUT, `econcal.${lang}.json`), JSON.stringify(out));
    console.log('econcal', lang, source, initial.days.length, 'days', bounds);
  }
  // ---- fear & greed ----
  const fng = await getJSON('https://api.alternative.me/fng/?limit=90');
  fs.writeFileSync(path.join(OUT, 'feargreed.json'), JSON.stringify({ snapshotAt: new Date().toISOString(), data: fng.data }));
  console.log('feargreed', fng.data.length, 'days, latest', fng.data[0]);
})();
