// Chart symbol universe check (docs/OWNER-REQUESTS.md, "wider symbol universe"): the search finds Hyperliquid perps,
// VN stocks (HOSE/HNX/UPCOM), US stocks, CME futures, forex and macro rows, and charts load bars through /api/market.
// Usage (from devtools/): node verify-chart-market.cjs [--base=http://127.0.0.1:4391] [--shot=file.png] [--fake-user]
// --fake-user answers /api/auth/me with a dummy user in the test browser (local builds only: the chart is sign-in gated).
// The live chart is sign-in only: point --base at a local build of src/pages/chart whose /api/market/* is proxied to the
// live API (any static server + proxy), or at the live site with a signed-in profile.
const { chromium } = require('playwright');

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').slice(k.length + 3) || d;
const BASE = arg('base', 'http://127.0.0.1:4391');
const SHOT = arg('shot', '');
const results = [];
const rec = (name, ok, info = '') => { results.push({ name, ok: !!ok, info }); console.log(`${ok ? '✓' : '✗'} ${name}${info ? ' — ' + info : ''}`); };

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); } catch (e) { /* noop */ } }); // skip the disclaimer dialog
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  if (process.argv.includes('--fake-user')) await p.route('**/api/auth/me', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, message: null, data: { user: { id: 1, name: 'Test', email: 'test@example.com' } } }) }));
  await p.goto(`${BASE}/vi/tools/chart`, { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => window.BCChart && window.BCChartData, null, { timeout: 30000 });
  await p.evaluate(() => BCChartData.loadUniverse());
  const counts = await p.evaluate(() => { const c = {}; BCChartData.SYMBOLS.forEach((s) => { c[s.src] = (c[s.src] || 0) + 1; }); return c; });
  rec('universe holds HL, Binance, VN, US, CME, FX and macro symbols', ['HL', 'BN', 'VN', 'US', 'CME', 'FX', 'MACRO'].every((k) => counts[k] > 0), JSON.stringify(counts));

  // search "hp" through the real modal
  await p.evaluate(() => BCChart.openSearch('')); await p.waitForSelector('#ch-sq'); await p.fill('#ch-sq', 'hp'); await p.waitForTimeout(400);
  const rows = await p.evaluate(() => [...document.querySelectorAll('#ch-slist .ch-sitem')].map((li) => [li.querySelector('.ch-src-tag').textContent, li.querySelector('b').textContent, li.querySelector('.ch-sname').textContent]));
  console.log('  "hp":', rows.slice(0, 40).map((r) => r[0] + ' ' + r[1]).join(', '));
  const have = (tag, t) => rows.some((r) => r[0] === tag && r[1] === t);
  rec('"hp" finds HPOS (HL), HPG + HHP (HOSE), PHP (UPCOM), HPE + HPQ + MCHP + DOC (US)',
    have('HL', 'HPOS') && have('HOSE', 'HPG') && have('HOSE', 'HHP') && have('UPCOM', 'PHP') && have('US', 'HPE') && have('US', 'HPQ') && have('US', 'MCHP') && have('US', 'DOC'));
  const pos = (t) => rows.findIndex((r) => r[1] === t);
  rec('ranking: ticker prefix (HPG, HPE) before ticker contains (PHP, MCHP) before name match (DOC)', pos('HPG') < pos('PHP') && pos('HPE') < pos('MCHP') && pos('MCHP') < pos('DOC'), `HPG ${pos('HPG')} PHP ${pos('PHP')} MCHP ${pos('MCHP')} DOC ${pos('DOC')}`);
  const hpg = rows.find((r) => r[1] === 'HPG');
  rec('VN rows carry the company name', hpg && /Hòa Phát/.test(hpg[2]), hpg && hpg[2]);
  const chips = await p.evaluate(() => [[...document.querySelectorAll('#ch-scat .ch-chip')].map((e) => e.textContent), [...document.querySelectorAll('#ch-ssrc [data-src]')].map((e) => e.textContent)]);
  rec('category chips include Vĩ mô; source chips HL · Binance · FX · VN · US · CME · Vĩ mô', chips[0].includes('Vĩ mô') && ['HL', 'Binance', 'FX', 'VN', 'US', 'CME'].every((x) => chips[1].includes(x)), chips.map((c) => c.join('|')).join(' / '));
  await p.click('#ch-ssrc [data-src="VN"]'); await p.waitForTimeout(300);
  rec('VN source chip keeps only HOSE/HNX/UPCOM/VN rows', await p.evaluate(() => [...document.querySelectorAll('#ch-slist .ch-src-tag')].every((e) => /^(HOSE|HNX|UPCOM|VN)$/.test(e.textContent))));
  if (SHOT) { await p.click('#ch-ssrc [data-src="all"]'); await p.waitForTimeout(300); await p.screenshot({ path: SHOT }); }
  await p.keyboard.press('Escape');

  // bars per market
  for (const [sym, tf] of [['VN:HPG', '1h'], ['US:AAPL', '1d'], ['FUT:GC', '15m'], ['FX:EURUSD', '1h'], ['HL:HPOS', '1d'], ['VN:VNINDEX', '5m'], ['M:DXY', '1d'], ['XAUUSD', '1h']]) {
    await p.evaluate(([s, t]) => { BCChart.setSymbol(s); BCChart.setTf(t); }, [sym, tf]);
    let ok = false, info = '';
    try {
      await p.waitForFunction((s) => BCChart.layout.sym === s && BCChart.pane.loadedSym === s && BCChart.bars.length > 5 && BCChart.pane.el.querySelector('.ch-state').hidden, sym, { timeout: 30000 });
      const r = await p.evaluate(() => ({ n: BCChart.bars.length, last: BCChart.bars[BCChart.bars.length - 1], tf: BCChart.layout.tf, legend: document.querySelector('.ch-lsym').textContent, src: document.querySelector('.ch-lsrc').textContent }));
      ok = true; info = `${r.n} bars @${r.tf}, last ${new Date(r.last.time * 1000).toISOString().slice(0, 16)} close ${r.last.close} · legend ${r.legend} · ${r.src}`;
    } catch (e) { info = await p.evaluate(() => (BCChart.pane.el.querySelector('.ch-state') || {}).textContent || '').catch(() => e.message); }
    rec(`${sym} loads bars`, ok, info);
  }
  await b.close();
  const bad = results.filter((r) => !r.ok).length;
  console.log(`${results.length - bad}/${results.length} passed`);
  process.exitCode = bad ? 1 : 0;
})();
