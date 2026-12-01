// REA brokers area: summarise a capture_browser_scenario evidence bundle (steps, outcome, a11y text hints, network).
// Usage: node devtools/rea-brokers-scnsum.cjs <evidence.json> [grepRegex]
const fs = require('fs');
const [f, g] = process.argv.slice(2);
const j = JSON.parse(fs.readFileSync(f, 'utf8'));
const r = j.records.find((x) => x.operation === 'capture_browser_scenario');
const n = r.normalized_result;
const re = g ? new RegExp(g) : null;
const out = { evidence_id: r.evidence_id, steps: [], network: [] };
for (const s of n.steps || []) {
  const a11y = s.artifacts?.accessibility?.value?.text || '';
  const hits = re ? a11y.split('\n').filter((l) => re.test(l)).map((l) => l.trim()).slice(0, 12) : [];
  out.steps.push({ i: s.step_index, id: s.step_id, action: s.action, outcome: s.outcome?.status || s.status || s.outcome, ms: s.elapsed_ms, url: s.after_url?.url, hits });
}
const items = (n.events && n.events.items) || [];
const reqs = items.filter((e) => e.kind === 'request');
const resp = new Map(items.filter((e) => e.kind === 'response').map((e) => [e.transaction_id, e.status]));
out.networkCount = reqs.length;
const keys = new Map();
for (const e of reqs) {
  const u = e.url && e.url.url;
  if (!u) continue;
  const k = `step${e.step_index} ${e.method} ${e.resource_type} ${u.split("?")[0]} -> ${resp.get(e.transaction_id) ?? 'n/a'}`;
  keys.set(k, (keys.get(k) || 0) + 1);
}
out.network = [...keys].filter(([k]) => !/(image|font|stylesheet|media) /.test(k)).map(([k, c]) => `${c}x ${k}`);
console.log(JSON.stringify(out, null, 1));
if (!reqs.length) console.log('event keys:', Object.keys(n));
