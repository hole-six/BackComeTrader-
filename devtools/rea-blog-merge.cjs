// Merge several REA Evidence bundles / single records into one bundle (deduped, sorted) for the obligation ledger.
// node devtools/rea-blog-merge.cjs <out.json> <in1.json> [in2.json ...]
const fs = require('fs');
const [out, ...ins] = process.argv.slice(2);
const b = { evidence_format: 2, artifacts: [], providers: [], environments: [], scenarios: [], captures: [], unknowns: [], records: [] };
const seen = { artifacts: new Set(), providers: new Set(), environments: new Set(), scenarios: new Set(), captures: new Set(), unknowns: new Set(), records: new Set() };
const keyOf = {
  artifacts: x => x.digest.sha256 + '|' + x.format + '|' + x.architecture,
  providers: x => x.id + '|' + x.version,
  environments: x => x.id,
  scenarios: x => x.evidence_id,
  captures: x => x.evidence_id,
  unknowns: x => x.unknown_id + '|' + x.revision,
  records: x => x.evidence_id,
};
const push = (sec, x) => { const k = keyOf[sec](x); if (!seen[sec].has(k)) { seen[sec].add(k); b[sec].push(x); } };
for (const f of ins) {
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (Array.isArray(j.records)) {
    for (const sec of Object.keys(seen)) for (const x of j[sec] || []) push(sec, x);
  } else if (j.evidence_id) {
    push('records', j);
    if (j.provider) push('providers', j.provider);
    if (j.environment && j.environment.id) push('environments', j.environment);
  } else throw new Error('unrecognised evidence file ' + f);
}
for (const sec of Object.keys(seen)) b[sec].sort((p, q) => { const a = keyOf[sec](p), c = keyOf[sec](q); return a < c ? -1 : a > c ? 1 : 0; });
fs.writeFileSync(out, JSON.stringify(b));
console.log('records', b.records.length, b.records.map(r => r.operation + ':' + r.evidence_id.slice(0, 14)).join(' '));
