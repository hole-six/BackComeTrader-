// G1: verify entity files: schema shape, rebate numbers present in captured backcom pages, sources captured locally
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..'); const ent = path.join(root, 'src/data/geo/entities'); const R = path.join(root, 'docs/research/G1-entity-facts');
const caps = []; (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : caps.push(fs.readFileSync(p, 'utf8').slice(0, 400)); } })(R);
const capturedUrls = new Set(caps.map(c => (c.match(/^URL: (\S+)/m) || [])[1]).filter(Boolean));
const slugs = ['exness','xm','vantage','hfm','ecmarkets','icmarkets','vtmarkets','ultima','tickmill','tmgm','okx','bybit','binance','bingx','bitget','mexc','gate-io','kucoin','bitunix'];
let problems = 0; const p = m => { problems++; console.log('PROBLEM', m); };
for (const s of slugs) {
  const e = JSON.parse(fs.readFileSync(path.join(ent, s + '.json'), 'utf8'));
  for (const k of ['slug','name','type','website','summary','fields','unknown','sources']) if (!(k in e)) p(`${s} missing ${k}`);
  for (const [k, v] of Object.entries(e.fields)) {
    if (!v.source || v.checked !== '2026-12-01' || !('value' in v)) p(`${s}.${k} missing value/source/checked`);
    if (e.unknown.includes(k)) p(`${s}.${k} both in fields and unknown`);
  }
  for (const u of e.sources) if (!capturedUrls.has(u) && !/register\.fca|cysec|fsaseychelles/.test(u)) p(`${s} source not captured locally: ${u}`);
  if (e.type === 'broker') {
    const txt = fs.readFileSync(path.join(R, 'bc', `backcom_io_vi_broker_${s}.txt`), 'utf8') + fs.readFileSync(path.join(R, 'bc', `backcom_io_en_broker_${s}.txt`), 'utf8');
    for (const r of e.fields.backcom_rebate.value) {
      const n = r.rebate; const forms = [n.toFixed(2), String(n), n.toFixed(4).replace(/0+$/, ''), n.toFixed(3)];
      if (!forms.some(f => txt.includes('$' + f) || txt.includes(f + ' points') || txt.includes('$' + f + '/'))) p(`${s} rebate ${r.account}/${r.product}=${n} not found in page text`);
    }
    if (!txt.includes(e.fields.backcom_referral_code.value)) p(`${s} code not in page`);
  } else {
    const txt = fs.readFileSync(path.join(R, 'bc', `backcom_io_en_exchange_${s.replace('-', '_')}.txt`), 'utf8');
    if (!txt.includes(e.fields.backcom_referral_code.value)) p(`${s} code not in page`);
    for (const r of e.fields.backcom_rebate.value) if (!txt.includes(`${r.rebate}%`)) p(`${s} share ${r.rebate}% not in page`);
  }
}
console.log('captured URLs:', capturedUrls.size, '| problems:', problems);
