// G1: fetch pages through the r.jina.ai reader (used when the local network blocks the site). Saves markdown.
// Usage: node G1-jina.cjs <outDir> <url|@list> ...
const fs = require('fs'); const path = require('path');
(async () => {
  const [outDir, ...rest] = process.argv.slice(2);
  const urls = rest.flatMap(a => a.startsWith('@') ? fs.readFileSync(a.slice(1), 'utf8').split(/\r?\n/).filter(Boolean) : [a]);
  fs.mkdirSync(outDir, { recursive: true });
  let i = 0; const conc = Number(process.env.CONC || 3);
  async function worker() {
    while (i < urls.length) {
      const url = urls[i++];
      const name = 'J_' + url.replace(/^https?:\/\//, '').replace(/[^a-z0-9]+/gi, '_').slice(0, 150) + '.md';
      let txt = '', st = 0;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const headers = { 'X-Timeout': '40' };
          if (process.env.WAITSEL) headers['X-Wait-For-Selector'] = process.env.WAITSEL;
          if (process.env.ENGINE) headers['X-Engine'] = process.env.ENGINE;
          if (process.env.NOIMG) headers['X-Retain-Images'] = 'none';
          const r = await fetch('https://r.jina.ai/' + url, { headers, signal: AbortSignal.timeout(90000) });
          st = r.status; txt = await r.text();
          if (st === 429) { await new Promise(s => setTimeout(s, 15000)); continue; }
          break;
        } catch (e) { txt = 'ERROR ' + e.message; }
      }
      txt = txt.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\n{3,}/g, '\n\n');
      fs.writeFileSync(path.join(outDir, name), `URL: ${url}\nVIA: r.jina.ai\nSTATUS: ${st}\nFETCHED: ${new Date().toISOString()}\n\n${txt}`);
      console.log(st, txt.length, url, '->', name);
    }
  }
  await Promise.all(Array.from({ length: conc }, worker));
})();
