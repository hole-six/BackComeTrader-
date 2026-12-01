// Download every image referenced by src/data/brokers.json into assets/img/brokers/<original path>, verifying content-type.
const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/brokers.json'), 'utf8'));
const extra = process.argv.slice(2);
const list = [...new Set([...data.assets, ...extra])];
const OUTDIR = path.join(ROOT, 'assets/img/brokers');
(async () => {
  let ok = 0, bad = [];
  const queue = list.slice();
  const worker = async () => {
    while (queue.length) {
      const u = queue.shift();
      const dest = path.join(OUTDIR, decodeURIComponent(u));
      if (fs.existsSync(dest) && fs.statSync(dest).size > 0) { ok++; continue; }
      try {
        const r = await fetch('https://backcom.io' + u, { headers: { 'user-agent': 'Mozilla/5.0' } });
        const ct = r.headers.get('content-type') || '';
        if (!r.ok || !/^image\//.test(ct)) { bad.push(`${r.status} ${ct} ${u}`); continue; }
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
        ok++;
      } catch (e) { bad.push('ERR ' + u + ' ' + e.message); }
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  console.log('ok', ok, 'bad', bad.length); bad.forEach((b) => console.log(b));
})();
