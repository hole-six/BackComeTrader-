// Drive the existing CDP page through scripted steps (no new browser). Usage:
// node devtools/rea-tools-drive.cjs <port> <steps.json> [outResults.json]
// steps: [{goto:url}|{fill:[sel,val]}|{click:sel}|{select:[sel,val]}|{wait:ms}|{read:{name:jsExpr}}|{press:[sel,key]}]
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const [port, stepsFile, outFile] = process.argv.slice(2);
  const steps = JSON.parse(fs.readFileSync(stepsFile, 'utf8'));
  const b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); const page = b.contexts()[0].pages()[0];
  const net = []; page.on('response', async r => { const u = r.url(); if (/\/api\//.test(u)) { let body = null; try { body = (await r.text()).slice(0, 4000); } catch {} net.push({ method: r.request().method(), url: u, status: r.status(), reqBody: r.request().postData(), headers: r.headers(), body }); } });
  const results = [];
  for (const s of steps) {
    try {
      if (s.goto) await page.goto(s.goto, { waitUntil: 'networkidle', timeout: 60000 });
      if (s.fill) await page.fill(s.fill[0], s.fill[1], { timeout: 5000 });
      if (s.click) await page.locator(s.click).first().evaluate(e => e.click());
      if (s.select) await page.selectOption(s.select[0], s.select[1]);
      if (s.press) await page.press(s.press[0], s.press[1]);
      if (s.wait) await page.waitForTimeout(s.wait);
      if (s.read) { await page.evaluate(fs.readFileSync(__dirname + '/rea-tools-readers.js', 'utf8')); const o = {}; for (const [k, v] of Object.entries(s.read)) o[k] = await page.evaluate(v); results.push({ step: s.label || null, ...o }); }
    } catch (e) { results.push({ step: s.label || null, error: e.message.slice(0, 300) }); }
  }
  const out = { results, net };
  if (outFile) fs.writeFileSync(outFile, JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1).slice(0, 20000));
  process.exit(0);
})();
