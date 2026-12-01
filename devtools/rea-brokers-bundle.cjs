// REA brokers area: merge evidence files (bundles or single records) into one canonical Evidence bundle.
// Usage: node devtools/rea-brokers-bundle.cjs <out.json> <file...>
const fs = require('fs');
const [out, ...files] = process.argv.slice(2);
const m = { evidence_format: 2, artifacts: [], providers: [], environments: [], scenarios: [], captures: [], unknowns: [], records: [] };
const add = (k, arr) => { for (const v of arr || []) m[k].push(v); };
for (const f of files) {
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (j.records) { for (const k of Object.keys(m)) if (Array.isArray(j[k])) add(k, j[k]); }
  else if (j.evidence_id && j.operation) {
    m.records.push(j);
    if (j.provider) m.providers.push({ id: j.provider.id, name: j.provider.name, version: j.provider.version });
    if (j.environment) m.environments.push(j.environment);
  } else console.error('skip (not evidence):', f);
}
const key = { providers: (x) => x.id, records: (x) => x.evidence_id, artifacts: (x) => x.digest && x.digest.sha256, environments: (x) => x.id };
for (const k of Object.keys(m)) {
  if (!Array.isArray(m[k])) continue;
  const f = key[k] || ((x) => JSON.stringify(x));
  const seen = new Map();
  for (const v of m[k]) { const id = String(f(v)); if (!seen.has(id)) seen.set(id, v); }
  m[k] = [...seen.values()].sort((a, b) => (String(f(a)) < String(f(b)) ? -1 : String(f(a)) > String(f(b)) ? 1 : 0));
}
fs.writeFileSync(out, JSON.stringify(m));
console.log('records', m.records.length, m.records.map((r) => r.operation).reduce((a, o) => ((a[o] = (a[o] || 0) + 1), a), {}));
