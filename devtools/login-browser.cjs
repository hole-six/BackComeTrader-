// Visible Chromium window with a persistent profile + CDP port, for the USER to sign in by hand
// (Turtle, Meta AI…). REA / Playwright can then attach to http://127.0.0.1:<port> and observe the logged-in app.
// Claude never types passwords; the session lives only in devtools/.login-profile (keep it private, never ship it).
// Usage: node devtools/login-browser.cjs [port=9350] [url ...]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const [port = '9350', ...urls] = process.argv.slice(2);
  // Google sign-in rejects browsers flagged as automated: drop the automation switch/flag and prefer real Chrome.
  const opts = {
    headless: false,
    viewport: null,
    ignoreDefaultArgs: ['--enable-automation'],
    args: [`--remote-debugging-port=${port}`, '--remote-debugging-address=127.0.0.1', '--start-maximized',
      '--disable-blink-features=AutomationControlled'],
  };
  const dir = path.join(__dirname, '.login-profile');
  let ctx;
  try { ctx = await chromium.launchPersistentContext(dir, { ...opts, channel: 'chrome' }); }
  catch { ctx = await chromium.launchPersistentContext(dir, opts); }
  const list = urls.length ? urls : ['https://app.turtletrading.vn/chart?sym=XAUUSD&tf=1m'];
  const first = ctx.pages()[0] || (await ctx.newPage());
  await first.goto(list[0]).catch(() => {});
  for (const u of list.slice(1)) { const p = await ctx.newPage(); await p.goto(u).catch(() => {}); }
  await first.bringToFront();
  console.log(`LOGIN BROWSER READY on CDP http://127.0.0.1:${port}`);
  ctx.on('close', () => process.exit(0));
})();
