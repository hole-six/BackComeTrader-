// Read a capture_browser_scenario evidence bundle: per-step accessibility lines matching a regex, network list, storage.
// Usage: node devtools/rea-promos-read.cjs <bundle.json> [regex] [--net] [--storage] [--keys]
const fs = require('fs');
const [file, rx, ...flags] = process.argv.slice(2);
const b = JSON.parse(fs.readFileSync(file, 'utf8'));
const rec = b.records.find(r => r.operation === 'capture_browser_scenario') || b.records[0];
const n = rec.normalized_result;
console.log('evidence_id', rec.evidence_id);
if (flags.includes('--keys')) { console.log(Object.keys(n)); for (const k of Object.keys(n)) console.log(k, JSON.stringify(n[k]).slice(0, 300)); }
const re = rx ? new RegExp(rx) : null;
for (const s of n.steps || []) {
  const acc = s.artifacts?.accessibility?.value?.text || '';
  const lines = re ? acc.split('\n').filter(l => re.test(l)) : [];
  console.log(`--- step ${s.step_index} ${s.step_id} ${s.status} ${s.error ? s.error.slice(0, 120) : ''}`);
  for (const l of lines.slice(0, 40)) console.log('   ', l.trim());
}
if (flags.includes('--net')) {
  const ev = n.events?.items || [];
  const arr = Array.isArray(ev) ? ev : (ev.records || []);
  const reqs = arr.filter(e => e.kind === 'response' || (e.kind === 'request' && e.failure));
  const seen = new Set();
  for (const e of reqs) {
    const u = e.request?.url?.url || e.url?.url || e.request?.url || e.url || JSON.stringify(e).slice(0, 200);
    const key = (e.request?.method || e.method || '') + ' ' + (typeof u === 'string' ? u : JSON.stringify(u));
    const st = e.response?.status ?? e.status ?? '';
    const line = key + ' ' + st + ' ' + (e.resource_type || e.request?.resource_type || '');
    if (!seen.has(line)) { seen.add(line); console.log('NET', line.slice(0, 220)); }
  }
}
if (flags.includes('--storage')) console.log(JSON.stringify(n.final_state?.storage || n.at_end?.storage || n.end?.storage || n.storage || null, null, 1).slice(0, 3000));
