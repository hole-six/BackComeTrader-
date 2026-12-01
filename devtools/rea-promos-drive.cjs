// Drive the already-running REA browser on CDP 9343 (promos research). Does NOT launch or close the browser.
// Usage: node devtools/rea-promos-drive.cjs <cmd> [arg]
//   goto <url> | reload | eval <js-expression-or-@file> | wait <ms>
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [cmd, arg, delay] = process.argv.slice(2);
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9343');
  const ctx = browser.contexts()[0];
  const page = ctx.pages()[0];
  if (delay) await new Promise(r => setTimeout(r, +delay));
  if (cmd === 'goto') await page.goto(arg, { waitUntil: 'networkidle', timeout: 60000 }).catch(e => console.error(e.message));
  else if (cmd === 'reload') await page.reload({ waitUntil: 'networkidle', timeout: 60000 }).catch(e => console.error(e.message));
  else if (cmd === 'eval') {
    const src = arg.startsWith('@') ? fs.readFileSync(arg.slice(1), 'utf8') : arg;
    const out = await page.evaluate(`(async()=>{${src}})()`);
    console.log(typeof out === 'string' ? out : JSON.stringify(out, null, 1));
  }
  console.log('url=', page.url());
  // detach without closing the shared browser
  process.exit(0);
})();
