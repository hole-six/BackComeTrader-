// Research driver (turtle-apps): drives the CDP browser through a named flow while REA observe-web-session
// records network. Harmless interactions only (no sign-ups, no messages).
// Usage: node devtools/rea-turtle-apps-drive.cjs <port> <flow> <outJson>
const { chromium } = require('playwright');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const [port, flow, out] = process.argv.slice(2);
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const page = browser.contexts()[0].pages()[0];
  const log = []; const step = async (id, fn) => { const t0 = Date.now(); let r = null, err = null; try { r = await fn(); } catch (e) { err = e.message.split('\n')[0]; } log.push({ id, ms: Date.now() - t0, url: page.url(), result: r, err }); };
  const ls = () => page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k).slice(0, 4000); } return o; });
  if (flow === 'chart') {
    await step('boot-state', async () => ({ title: await page.title(), url: page.url(), favTf: await page.$$eval('#p2-tf button', b => b.map(x => x.textContent + (x.classList.contains('active') ? '*' : ''))), sym: await page.textContent('#p2-symlabel').catch(() => null) }));
    await step('tf-1h', async () => { await page.click("#p2-tf button[data-tf='1h']"); await sleep(3000); return page.$$eval('#p2-tf button.active', b => b.map(x => x.textContent)); });
    await step('open-search', async () => { await page.click('#p2-symbtn'); await sleep(600); return page.$$eval('#sym-search-dropdown .symres-row', r => r.length); });
    await step('type-eth', async () => { await page.fill('#sym-search-input', 'ETH'); await sleep(700); return page.$$eval('#sym-search-dropdown .symres-row', r => r.slice(0, 8).map(x => x.textContent.replace(/\s+/g, ' ').trim())); });
    await step('cat-forex+gold', async () => { await page.fill('#sym-search-input', 'XAU'); await page.click("#sym-search-cats .sym-cat[data-cat='forex']"); await sleep(500); return page.$$eval('#sym-search-dropdown .symres-row', r => r.slice(0, 8).map(x => x.textContent.replace(/\s+/g, ' ').trim())); });
    await step('nonsense-query', async () => { await page.click("#sym-search-cats .sym-cat[data-cat='all']"); await page.fill('#sym-search-input', 'zzqqxx'); await sleep(500); return page.$$eval('#sym-search-dropdown .symres-row', r => r.map(x => x.textContent.trim())); });
    await step('pick-eth', async () => { await page.fill('#sym-search-input', 'ETH'); await sleep(500); await page.click("#sym-search-dropdown .symres-row[data-sym='ETH']"); await sleep(4000); return { sym: await page.textContent('#p2-symlabel').catch(() => null), modalOpen: await page.$eval('#sym-search-modal', m => m.classList.contains('show')) }; });
    await step('hud-hover', async () => { const box = await page.$('#p2-grid'); const bb = await box.boundingBox(); await page.mouse.move(bb.x + bb.width * 0.6, bb.y + bb.height * 0.5); await sleep(400); return page.$$eval('.h-ohlc', e => e.map(x => x.textContent)); });
    await step('open-ind-menu', async () => { await page.click('#p2-ind > button.dd-btn'); await sleep(700); return page.$$eval('#ind-menu .ind-tab, #ind-menu [data-itab], #ind-menu .ind-tabs button', b => b.map(x => x.textContent.trim())).catch(() => null); });
    await step('add-rsi', async () => { await page.click("#ind-menu [data-add='rsi']"); await sleep(2500); return page.$$eval('.p2-leg, .ind-leg, .leg-row', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()).slice(0, 10)); });
    await step('add-ema', async () => { await page.click('#p2-ind > button.dd-btn'); await sleep(500); await page.click("#ind-menu [data-add='ema']"); await sleep(2000); return page.$$eval('.p2-leg, .ind-leg, .leg-row', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()).slice(0, 10)); });
    await step('key-right', async () => { await page.mouse.click(700, 400); await page.keyboard.press('Escape'); await page.keyboard.press('ArrowRight'); await sleep(2500); return page.$$eval('#p2-tf button.active, .tf-more-summary', b => b.map(x => x.textContent.trim())); });
    await step('key-down', async () => { await page.keyboard.press('ArrowDown'); await sleep(3000); return page.textContent('#p2-symlabel').catch(() => null); });
    await step('layout-2v', async () => { await page.click('#p2-layout > button.dd-btn'); await sleep(500); const ids = await page.$$eval('#p2-layout-menu [data-tpl]', b => b.map(x => x.dataset.tpl)); await page.click("#p2-layout-menu [data-tpl='2v']").catch(() => {}); await sleep(3500); return { ids, panes: await page.$$eval('#p2-grid .p2-pane, #p2-grid .pane', p => p.length) }; });
    await step('bstyle-menu', async () => { await page.click('#p2-bstyle > button.dd-btn'); await sleep(500); const r = await page.$$eval('#p2-bstyle-menu [data-bs], #p2-bstyle-menu button', b => b.map(x => (x.dataset.bs || '') + ':' + x.textContent.trim())); await page.keyboard.press('Escape'); return r; });
    await step('layout-1', async () => { await page.click('#p2-layout > button.dd-btn'); await sleep(400); await page.click("#p2-layout-menu [data-tpl='1']").catch(() => {}); await sleep(2500); return true; });
    await step('localStorage', ls);
    await step('url-final', async () => page.url());
  } else if (flow === 'chart2') {
    const net = [], ws = [];
    page.on('request', r => { if (!/cdn-cgi|analytics|telemetry|cloudflareinsights/.test(r.url())) net.push({ t: Date.now(), m: r.method(), type: r.resourceType(), url: r.url().slice(0, 300), body: (r.postData() || '').slice(0, 300) }); });
    page.on('response', r => { const n = net.find(x => x.url === r.url().slice(0, 300) && x.status == null); if (n) { n.status = r.status(); n.acao = r.headers()['access-control-allow-origin'] || null; n.ctype = r.headers()['content-type'] || null; } });
    page.on('websocket', w => { const o = { url: w.url(), sent: [], recv: [] }; ws.push(o); w.on('framesent', f => { if (o.sent.length < 8) o.sent.push(String(f.payload).slice(0, 400)); }); w.on('framereceived', f => { if (o.recv.length < 6) o.recv.push(String(f.payload).slice(0, 500)); }); });
    await step('reload', async () => { require('fs').writeFileSync(require('path').join(require('os').tmpdir(), 'rea-turtle-' + port + '.cmd'), process.env.NAV_URL + ' #' + Date.now()); await sleep(10000); return page.url(); });
    await step('ind-search-rsi', async () => { await page.click('#p2-ind > button.dd-btn'); await sleep(500); await page.fill('#ind-search', 'rsi'); await sleep(500); return page.$$eval('#ind-menu [data-add]', b => b.filter(x => x.offsetParent).map(x => x.dataset.add)); });
    await step('add-rsi', async () => { await page.click("#ind-menu [data-add='rsi']"); await sleep(2500); return page.evaluate(() => [...document.querySelectorAll('[class*=leg]')].filter(e => e.offsetParent).map(e => e.className + ' :: ' + e.textContent.replace(/\s+/g, ' ').trim()).slice(0, 12)); });
    await step('add-bb', async () => { await page.click('#p2-ind > button.dd-btn'); await sleep(400); await page.fill('#ind-search', 'bollinger'); await sleep(400); await page.click("#ind-menu [data-add='bb']"); await sleep(2000); return page.evaluate(() => [...document.querySelectorAll('[class*=leg]')].filter(e => e.offsetParent).map(e => e.textContent.replace(/\s+/g, ' ').trim()).slice(0, 12)); });
    await step('ind-active-tab', async () => { await page.click('#p2-ind > button.dd-btn'); await sleep(400); await page.click("#ind-menu [data-indtab='active']"); await sleep(400); const r = await page.$eval("#ind-menu [data-indpane='active']", e => e.textContent.replace(/\s+/g, ' ').trim().slice(0, 600)); await page.keyboard.press('Escape'); return r; });
    await step('layout-2v', async () => { await page.click('#p2-layout > button.dd-btn'); await sleep(400); const titles = await page.$$eval('#p2-layout-menu .p2-popicon', b => b.map(x => x.title)); const sync = await page.$eval('#p2-layout-menu', e => e.textContent.replace(/\s+/g, ' ').trim().slice(-300)); await page.click("#p2-layout-menu .p2-popicon[title='2v']"); await sleep(4000); return { titles, sync, panes: await page.$$eval('#p2-grid .p2-dot', p => p.length) }; });
    await step('layout-1', async () => { await page.click('#p2-layout > button.dd-btn'); await sleep(400); await page.click("#p2-layout-menu .p2-popicon[title='1']"); await sleep(2500); return page.$$eval('#p2-grid .p2-dot', p => p.length); });
    await step('settings-open', async () => { await page.click('.p2-gear'); await sleep(800); const r = await page.$eval('#p2-modal', e => e.textContent.replace(/\s+/g, ' ').trim().slice(0, 1500)); return r; });
    await step('settings-close', async () => { await page.keyboard.press('Escape'); await sleep(400); return page.$eval('#p2-modal', e => e.style.display); });
    await step('draw-tline', async () => { await page.click("#left-tools [data-tool='tline']").catch(async () => { await page.click('#p2-draw > button.dd-btn'); await page.click("#draw-menu [data-tool='tline']"); }); await sleep(300); const bb = await (await page.$('#p2-grid')).boundingBox(); await page.mouse.click(bb.x + bb.width * 0.3, bb.y + bb.height * 0.6); await sleep(300); await page.mouse.click(bb.x + bb.width * 0.6, bb.y + bb.height * 0.4); await sleep(800); return page.evaluate(() => Object.keys(localStorage)); });
    await step('tz-clock', async () => page.$$eval('.p2-clock', e => e.map(x => x.textContent)));
    await step('localStorage', ls);
    await step('net', async () => net);
    await step('ws', async () => ws);
  } else if (flow === 'blog') {
    const net = []; page.on('request', r => { if (!/cdn-cgi|analytics|telemetry|cloudflareinsights/.test(r.url())) net.push({ m: r.method(), type: r.resourceType(), url: r.url().slice(0, 200) }); });
    const nav = async (u) => { fs.writeFileSync(require('path').join(require('os').tmpdir(), 'rea-turtle-' + port + '.cmd'), u + ' #' + Date.now()); await sleep(5000); };
    const info = () => page.evaluate(() => ({ url: location.href, title: document.title, theme: document.documentElement.dataset.theme, h1: (document.querySelector('h1,h2') || {}).textContent, cards: document.querySelectorAll('.card').length, pager: [...document.querySelectorAll('.pager a, nav.pager a, .pagination a, a[href*="/page/"]')].map(a => a.textContent.trim() + '>' + a.getAttribute('href')).slice(0, 12), navLinks: [...document.querySelectorAll('header.site nav a')].map(a => a.textContent.trim() + '>' + a.getAttribute('href') + (a.getAttribute('aria-current') ? '[cur]' : '')), widgets: [...document.querySelectorAll('.widget h4')].map(h => h.textContent.trim()), ls: Object.keys(localStorage) }));
    await step('home', info);
    await step('search-empty', async () => { await page.fill('#q', ''); await sleep(200); return page.$eval('#sres', e => e.innerHTML); });
    await step('search-toan', async () => { await page.fill('#q', 'toán'); await sleep(300); return page.$$eval('#sres a', a => a.map(x => x.textContent + '>' + x.getAttribute('href'))); });
    await step('search-upper', async () => { await page.fill('#q', 'TOÁN'); await sleep(300); return page.$$eval('#sres a', a => a.length); });
    await step('search-nodiacritic', async () => { await page.fill('#q', 'toan hoc'); await sleep(300); return page.$eval('#sres', e => e.textContent.trim()); });
    await step('search-common', async () => { await page.fill('#q', 'a'); await sleep(300); return page.$$eval('#sres a', a => a.length); });
    await step('page2', async () => { await nav('https://blog.turtletrading.vn/page/2?hubtheme=dark'); return info(); });
    await step('tag', async () => { await nav('https://blog.turtletrading.vn/tag/triet-hoc-dao?hubtheme=dark'); return info(); });
    await step('archive', async () => { await nav('https://blog.turtletrading.vn/archive/2025?hubtheme=dark'); return info(); });
    await step('post', async () => { await nav('https://blog.turtletrading.vn/2026/10/toan-hoc-cua-trader?hubtheme=dark'); const i = await info(); i.postMeta = await page.evaluate(() => ({ meta: (document.querySelector('.meta') || {}).textContent, labels: [...document.querySelectorAll('.labels a')].map(a => a.textContent + '>' + a.getAttribute('href')), related: [...document.querySelectorAll('.related a')].map(a => a.getAttribute('href')).slice(0, 8), foot: [...document.querySelectorAll('.post-foot a')].map(a => a.textContent.trim() + '>' + a.getAttribute('href')), imgs: document.querySelectorAll('.post img').length, toc: document.querySelectorAll('.toc, nav.toc').length, progress: document.querySelectorAll('[class*=progress]').length, fontCtl: document.querySelectorAll('[class*=font], [aria-label*=font i]').length })); return i; });
    await step('light', async () => { await nav('https://blog.turtletrading.vn/?hubtheme=light'); return info(); });
    await step('no-param-after-light', async () => { await nav('https://blog.turtletrading.vn/'); return info(); });
    await step('en', async () => { await nav('https://blog.turtletrading.vn/en/?hubtheme=dark'); return info(); });
    await step('contact', async () => { await nav('https://blog.turtletrading.vn/contact?hubtheme=dark'); return page.evaluate(() => ({ forms: [...document.querySelectorAll('form')].map(f => (f.getAttribute('action') || '') + ' ' + f.method + ' ' + [...f.elements].map(e => e.name || e.type).join(',')), text: document.body.innerText.slice(0, 400) })); });
    await step('localStorage', ls);
    await step('net', async () => net);
  } else if (flow === 'mobile') {
    await page.setViewportSize({ width: 390, height: 844 }); await sleep(3000);
    await step('mobile-layout', async () => page.evaluate(() => { const vis = s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return { w: Math.round(r.width), h: Math.round(r.height), display: cs.display, vis: cs.visibility }; }; return { watchlist: vis('#watchlist'), leftTools: vis('#left-tools'), mtf: vis('#mtf-pane'), mtfFab: vis('#mtf-fab'), grid: vis('#p2-grid'), toolbar: vis('.toolbar, header, .top'), scrollW: document.documentElement.scrollWidth }; }));
    await page.screenshot({ path: out.replace(/\.json$/, '.png') });
    await page.setViewportSize({ width: 1440, height: 900 }); await sleep(1500);
  } else if (flow === 'eval') {
    const src = fs.readFileSync(out.replace(/\.json$/, '.js'), 'utf8');
    await step('eval', async () => page.evaluate(`(async()=>{${src}})()`));
  }
  fs.writeFileSync(out, JSON.stringify(log, null, 1));
  console.log('done', out, log.map(l => l.id + (l.err ? ' ERR ' + l.err : '')).join(' | '));
  process.exit(0);
})();
