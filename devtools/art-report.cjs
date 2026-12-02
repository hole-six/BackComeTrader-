// Artwork pass summary: per-ledger counts and bytes (docs/brand/art/changed*.json), assets/img folder sizes now vs
// docs/brand/art/size-before.txt, and a 100-image sample list for the contact sheets (docs/brand/art/contact-*.png).
//   node art-report.cjs [--sheets]     --sheets also renders contact-1.png and contact-2.png via art-sheet.cjs
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const L = require('./art-lib.cjs');
const ART = path.join(L.ROOT, 'docs/brand/art');
const MB = (b) => (b / 1048576).toFixed(1) + ' MB';
const ledgers = fs.readdirSync(ART).filter((f) => /^changed.*\.json$/.test(f));
const byKind = {};
const all = {};
for (const f of ledgers) {
  const d = JSON.parse(fs.readFileSync(path.join(ART, f), 'utf8'));
  for (const [u, v] of Object.entries(d)) {
    all[u] = v;
    const k = (byKind[v.kind] = byKind[v.kind] || { n: 0, before: 0, after: 0 });
    k.n++; k.before += v.before; k.after += v.after;
  }
}
console.log('rewritten files by kind:');
for (const [k, v] of Object.entries(byKind)) console.log(' ', k.padEnd(14), String(v.n).padStart(5), MB(v.before).padStart(10), '->', MB(v.after).padStart(10));
const before = {};
for (const line of fs.readFileSync(path.join(ART, 'size-before.txt'), 'utf8').split(/\r?\n/)) { const m = line.match(/^(\d+)\s+(\S+)/); if (m) before[m[2]] = +m[1]; }
let tb = 0, ta = 0;
console.log('\nassets/img folders (before -> now):');
for (const [dir, b] of Object.entries(before)) {
  const a = L.walk(L.abs('/' + dir)).reduce((s, f) => s + fs.statSync(f).size, 0);
  tb += b; ta += a;
  console.log(' ', dir.padEnd(22), MB(b).padStart(10), '->', MB(a).padStart(10));
}
console.log('  total'.padEnd(24), MB(tb).padStart(10), '->', MB(ta).padStart(10));

// 100-image sample, spread over every kind that changed pixels (re-encodes are left out: they look the same)
const want = { cover: 30, wordmark: 37, ad: 4, promo: 6, 'tool-card': 4, guide: 10, lamboea: 6, 'app-shot': 2, avatar: 1 };
const pick = [];
for (const [k, n] of Object.entries(want)) {
  const list = Object.keys(all).filter((u) => all[u].kind === k && fs.existsSync(L.abs(u)));
  for (let i = 0; i < Math.min(n, list.length); i++) pick.push(list[Math.floor((i + 0.5) * list.length / Math.min(n, list.length))]);
}
fs.writeFileSync(path.join(ART, 'contact-sample.txt'), pick.join('\n'));
console.log('\nsample:', pick.length, 'images -> docs/brand/art/contact-sample.txt');
if (process.argv.includes('--sheets')) {
  const half = Math.ceil(pick.length / 2);
  [pick.slice(0, half), pick.slice(half)].forEach((part, i) => {
    const lst = path.join(ART, `.contact-${i + 1}.txt`);
    fs.writeFileSync(lst, part.join('\n'));
    execFileSync(process.execPath, [path.join(__dirname, 'art-sheet.cjs'), lst, `--out=${path.join(ART, `contact-${i + 1}.png`)}`, '--cols=5', '--w=300'], { stdio: 'inherit' });
    fs.unlinkSync(lst);
  });
}
