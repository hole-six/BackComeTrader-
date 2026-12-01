// G1: compare first rate table + hero numbers between EN and VI backcom broker pages
const fs = require('fs'); const dir = process.argv[2];
const tbl = f => { const L = fs.readFileSync(f, 'utf8').split(/\r?\n/); const i = L.findIndex(l => /\t/.test(l)); const rows = [];
  for (let j = i; j < L.length && j < i + 60; j++) { if (/(USD\/lot ·|\/lot ·)/.test(L[j])) { rows.push(L[j]); break; } if (L[j].trim()) rows.push(L[j].trim()); } return rows; };
for (const b of process.argv.slice(3)) {
  const en = tbl(`${dir}/backcom_io_en_broker_${b}.txt`), vi = tbl(`${dir}/backcom_io_vi_broker_${b}.txt`);
  const nums = r => r.join(' ').match(/\$[0-9.,]+|–/g) || [];
  const same = nums(en).join() === nums(vi).join();
  console.log(b, same ? 'SAME' : 'DIFF', '| EN head:', en[0], '| VI head:', vi[0], '| VI foot:', vi[vi.length - 1]);
  if (!same) { console.log('  EN', nums(en).join(' ')); console.log('  VI', nums(vi).join(' ')); }
}
