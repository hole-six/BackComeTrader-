// Summarize REA analyze-web-bundle evidence files: record id, endpoints, endpoint candidates, page-specific chunks.
// Usage: node devtools/rea-home-static-bsum.cjs <bundle.json>...
const fs = require('fs');
const common = new Set();
const rows = [];
for (const f of process.argv.slice(2)) {
  const e = JSON.parse(fs.readFileSync(f, 'utf8'));
  const r = e.records.find(x => x.operation === 'analyze_web_bundle');
  if (!r) { console.log(f, 'no analyze_web_bundle record'); continue; }
  const n = r.normalized_result;
  const chunks = n.observations.chunks.nodes.map(x => x.url).filter(u => /_next\/static/.test(u)).map(u => u.split('/').pop());
  const eps = (n.observations.endpoints || []).map(x => (x.method || '') + ' ' + (x.value || x.url || JSON.stringify(x).slice(0, 80)));
  const cands = n.inferences.filter(i => i.kind === 'endpoint_candidate').map(i => i.value);
  rows.push({ f: f.split('/').pop(), id: r.evidence_id, url: n.capture.target_url, scripts: n.capture.scripts_observed, chunks, eps, cands, routes: n.observations.routes.length });
}
const all = rows.map(r => new Set(r.chunks));
const inAll = [...all[0] || []].filter(c => all.every(s => s.has(c)));
console.log('chunks common to all pages:', inAll.join(' '));
for (const r of rows) console.log(JSON.stringify({ file: r.f, evidence_id: r.id, url: r.url, scripts: r.scripts, extraChunks: r.chunks.filter(c => !inAll.includes(c)), endpoints: r.eps, endpointCandidates: r.cands, routes: r.routes }));
