// Drive the page in the area's own CDP browser (port 9341) through a scripted flow, reading DOM state after each
// step and recording network as a HAR 1.2 file (for REA compare-static-and-observed-endpoints).
// Usage: node devtools/rea-home-static-drive.cjs <flow.json> <out-prefix>
// flow.json: { "viewport": {"width":1440,"height":900}, "clearStorage": true, "steps": [
//   { "id": "s1", "do": "goto"|"click"|"press"|"fill"|"hover"|"wait"|"eval"|"scroll"|"reload", "url"?, "sel"?, "key"?, "value"?, "ms"?, "js"?,
//     "read": { "name": "js expression returning JSON-able" } } ] }
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [flowFile, outPrefix] = process.argv.slice(2);
  const flow = flowFile.endsWith('.cjs') ? require(require('path').resolve(flowFile)) : JSON.parse(fs.readFileSync(flowFile, 'utf8'));
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9341');
  const ctx = browser.contexts()[0];
  const page = ctx.pages()[0];
  if (flow.viewport) await page.setViewportSize(flow.viewport);
  const entries = [], pending = new Map(), log = [];
  const t0 = Date.now();
  page.on('request', r => pending.set(r, { started: Date.now(), r }));
  page.on('requestfinished', async r => {
    const p = pending.get(r); pending.delete(r);
    let resp = null; try { resp = await r.response(); } catch {}
    let body = null, mime = resp ? (resp.headers()['content-type'] || '') : '';
    if (resp && /json|text\/x-component|text\/plain/.test(mime) && r.resourceType() !== 'document') { try { body = (await resp.text()).slice(0, 200000); } catch {} }
    entries.push({
      startedDateTime: new Date(p ? p.started : Date.now()).toISOString(), time: p ? Date.now() - p.started : 0,
      request: { method: r.method(), url: r.url(), httpVersion: 'HTTP/1.1', cookies: [], headers: Object.entries(r.headers()).filter(([k]) => /content-type|accept|rsc|next-|origin/i.test(k)).map(([name, value]) => ({ name, value })), queryString: [], headersSize: -1, bodySize: (r.postData() || '').length, ...(r.postData() ? { postData: { mimeType: r.headers()['content-type'] || '', text: r.postData() } } : {}) },
      response: { status: resp ? resp.status() : 0, statusText: resp ? resp.statusText() : '', httpVersion: 'HTTP/1.1', cookies: [], headers: resp ? Object.entries(resp.headers()).filter(([k]) => /content-type|access-control|cache-control|location/i.test(k)).map(([name, value]) => ({ name, value })) : [], content: { size: body ? body.length : 0, mimeType: mime, ...(body ? { text: body } : {}) }, redirectURL: '', headersSize: -1, bodySize: -1 },
      cache: {}, timings: { send: 0, wait: p ? Date.now() - p.started : 0, receive: 0 }, _resourceType: r.resourceType()
    });
  });
  page.on('requestfailed', r => { pending.delete(r); entries.push({ startedDateTime: new Date().toISOString(), time: 0, request: { method: r.method(), url: r.url(), httpVersion: 'HTTP/1.1', cookies: [], headers: [], queryString: [], headersSize: -1, bodySize: 0 }, response: { status: 0, statusText: 'failed:' + (r.failure() || {}).errorText, httpVersion: 'HTTP/1.1', cookies: [], headers: [], content: { size: 0, mimeType: '' }, redirectURL: '', headersSize: -1, bodySize: -1 }, cache: {}, timings: { send: 0, wait: 0, receive: 0 }, _resourceType: r.resourceType() }); });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') log.push({ t: Date.now() - t0, console: m.type(), text: m.text().slice(0, 300) }); });
  page.on('pageerror', e => log.push({ t: Date.now() - t0, pageerror: String(e).slice(0, 300) }));
  if (flow.clearStorage) { try { await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); } catch {} }
  for (const s of flow.steps) {
    const rec = { id: s.id, do: s.do, t: Date.now() - t0 };
    try {
      if (s.do === 'goto') await page.goto(s.url, { waitUntil: s.waitUntil || 'networkidle', timeout: 60000 });
      else if (s.do === 'reload') await page.reload({ waitUntil: 'networkidle' });
      else if (s.do === 'click') await page.locator(s.sel).first().click({ timeout: s.timeout || 10000, force: !!s.force });
      else if (s.do === 'hover') await page.locator(s.sel).first().hover({ timeout: 10000 });
      else if (s.do === 'press') await page.locator(s.sel).first().press(s.key, { timeout: 10000 });
      else if (s.do === 'fill') await page.locator(s.sel).first().fill(s.value, { timeout: 10000 });
      else if (s.do === 'select') await page.locator(s.sel).first().selectOption(s.value, { timeout: 10000 });
      else if (s.do === 'check') await page.locator(s.sel).first().check({ timeout: 10000, force: true });
      else if (s.do === 'scroll') await page.evaluate(y => window.scrollTo(0, y), s.value);
      else if (s.do === 'viewport') await page.setViewportSize(s.value);
      else if (s.do === 'eval') rec.eval = await page.evaluate(s.js);
      if (s.ms) await page.waitForTimeout(s.ms);
    } catch (e) { rec.error = String(e.message || e).split('\n')[0]; }
    if (s.read) { rec.read = {}; for (const [k, js] of Object.entries(s.read)) { try { rec.read[k] = await page.evaluate(js); } catch (e) { rec.read[k] = 'ERR ' + String(e.message).split('\n')[0]; } } }
    log.push(rec);
    console.log(JSON.stringify(rec).slice(0, 600));
  }
  await page.waitForTimeout(800);
  const har = { log: { version: '1.2', creator: { name: 'rea-home-static-drive', version: '1' }, pages: [], entries } };
  fs.writeFileSync(outPrefix + '.har', JSON.stringify(har, null, 1));
  fs.writeFileSync(outPrefix + '.steps.json', JSON.stringify(log, null, 1));
  console.log('HAR entries', entries.length);
  process.exit(0);
})();
