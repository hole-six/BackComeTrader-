// Research launcher (turtle-apps): Chromium with a CDP port. For observation only, strips the
// "hub frame-guard" (top!==self -> redirect to app shell) from chart./blog. documents so the
// inner apps can be inspected standalone by REA. Usage: node devtools/rea-turtle-apps-browser.cjs <port> <url> [w] [h]
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [port = '9346', url = 'about:blank', w = '1440', h = '900'] = process.argv.slice(2);
  const os = require('os'), path = require('path');
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'rea-turtle-'));
  const ctx = await chromium.launchPersistentContext(prof, { args: [`--remote-debugging-port=${port}`, '--remote-debugging-address=127.0.0.1'], viewport: { width: +w, height: +h }, locale: 'vi-VN', serviceWorkers: 'block' });
  await ctx.route(/^https:\/\/(chart|blog|wiki)\.turtletrading\.vn\/.*/, async (route) => {
    const req = route.request();
    if (req.resourceType() !== 'document') return route.continue();
    try {
      const resp = await route.fetch();
      let body = await resp.text();
      body = body.replace(/if\(window\.top!==window\.self\)return;/g, 'return;').replace(/window\.top===window\.self&&!M&&!L/g, 'false');
      const headers = { ...resp.headers() };
      delete headers['content-security-policy']; delete headers['content-length']; delete headers['content-encoding'];
      await route.fulfill({ status: resp.status(), headers, body });
    } catch (e) { route.continue().catch(() => {}); }
  });
  const page = ctx.pages()[0] || await ctx.newPage();
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(6000);
  console.log(`CDP ready on http://127.0.0.1:${port} -> ${page.url()}`);
  // command file: write a URL (or "vp WxH") into <tmp>/rea-turtle-<port>.cmd to navigate from the owning process
  const cmdFile = path.join(os.tmpdir(), 'rea-turtle-' + port + '.cmd'); let last = '';
  try { fs.writeFileSync(cmdFile, ''); } catch (e) {}
  setInterval(async () => {
    let c = ''; try { c = fs.readFileSync(cmdFile, 'utf8').trim(); } catch (e) { return; }
    if (!c || c === last) return; last = c;
    const cmd = c.replace(/\s#\d+$/, '');
    if (cmd.startsWith('vp ')) { const [W, H] = cmd.slice(3).split('x').map(Number); await page.setViewportSize({ width: W, height: H }).catch(() => {}); console.log('vp', W, H); return; }
    await page.goto(cmd, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(e => console.log('goto err', e.message));
    console.log('nav', page.url());
  }, 500);
})();
