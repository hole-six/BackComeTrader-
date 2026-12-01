// Print per-step accessibility diffs (added/removed lines vs previous step) of a scenario evidence bundle.
// Usage: node devtools/rea-promos-diff.cjs <bundle.json> [ignoreRegex]
const fs = require('fs');
const [file, ign] = process.argv.slice(2);
const b = JSON.parse(fs.readFileSync(file, 'utf8'));
const rec = b.records.find(r => r.operation === 'capture_browser_scenario');
const ig = ign ? new RegExp(ign) : /timer:|giây|seconds|\bsecs?\b/;
let prev = [];
console.log('evidence_id', rec.evidence_id);
for (const s of rec.normalized_result.steps) {
  const cur = (s.artifacts?.accessibility?.value?.text || '').split('\n').map(l => l.trim());
  const ps = new Set(prev), cs = new Set(cur);
  const add = cur.filter(l => !ps.has(l) && !ig.test(l)), rem = prev.filter(l => !cs.has(l) && !ig.test(l));
  console.log(`--- ${s.step_index} ${s.step_id} ${s.status} url=${s.after_url?.url || ''} ${s.error ? s.error.slice(0, 150) : ''}`);
  if (s.step_index > 0) { for (const l of add.slice(0, 25)) console.log('  +', l.slice(0, 200)); for (const l of rem.slice(0, 12)) console.log('  -', l.slice(0, 200)); }
  if (cur.length > 1) prev = cur;
}
