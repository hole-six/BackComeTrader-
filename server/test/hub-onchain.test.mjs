// On-chain overlay data job (server/integrations/hub-onchain.mjs) on RECORDED Coin Metrics Community payloads
// (fixtures/hub-onchain/cm-<asset>.json: the last 760 days of the real 2026-12-03 responses, status fields dropped).
// The network is a fake that serves fixtures by URL; files go to a DataStore on a temp dir. Nothing leaves the machine.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DataStore, HttpError } from '../lib/hub-runtime.mjs';
import { run, derive, parseCm, cmUrl, jobs, METRICS, DIR } from '../integrations/hub-onchain.mjs';

const FIX = new URL('./fixtures/hub-onchain/', import.meta.url);
const fx = (a) => JSON.parse(readFileSync(new URL(`cm-${a}.json`, FIX), 'utf8'));
const NOW = Date.parse('2026-12-03T06:00:00Z');
const quiet = { info() {}, warn() {}, error() {} };
const dirs = [];
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

function ctxFor({ fail = () => false, now = NOW } = {}) {
  const d = mkdtempSync(join(tmpdir(), 'bct-onchain-')); dirs.push(d);
  const store = new DataStore(d), calls = [];
  return {
    dir: d, store, calls, now: () => now, log: quiet,
    async get(url) {
      calls.push(url);
      const u = new URL(url), a = u.searchParams.get('assets');
      assert.equal(u.host, 'community-api.coinmetrics.io');
      if (fail(a)) throw new HttpError(url, 503);
      return fx(a);
    },
    write: (rel, obj) => store.write(rel, obj),
    read: (rel, def) => store.read(rel, def),
  };
}

describe('hub-onchain derived series', () => {
  // synthetic daily rows: day i, MVRV and market cap known, constant supply
  const mk = (n, f) => Array.from({ length: n }, (_, i) => ({ d: new Date(Date.UTC(2020, 0, 1) + i * 86400000).toISOString().slice(0, 10), day: 18262 + i, price: null, mcap: 1000 + i, mvrv: 1 + (i % 10) / 10, sply: 10, aa: 5, fin: 3, fout: 1, res: 100, iss: 50, hr: 2e6, ...(f ? f(i) : {}) }));

  test('NUPL = 1 − 1/MVRV, realized price = (mcap / MVRV) / supply, no look-ahead', () => {
    const S = derive(mk(400), 'btc');
    const [d, v] = S.nupl[3]; assert.equal(d, '2020-01-04'); assert.equal(v, +(1 - 1 / 1.3).toPrecision(5));
    assert.equal(S.rprice[3][1], +((1003 / 1.3) / 10).toPrecision(6));
    // values for a day never change when later days are appended
    const S2 = derive(mk(420), 'btc');
    assert.deepEqual(S2.mvrvp.slice(0, S.mvrvp.length), S.mvrvp);
    assert.deepEqual(S2.mvrvz.slice(0, S.mvrvz.length), S.mvrvz);
  });

  test('MVRV percentile: from the 365th valid day, mid-rank over all days so far', () => {
    const S = derive(mk(400), 'btc');
    assert.equal(S.mvrvp.length, 400 - 364);
    assert.equal(S.mvrvp[0][0], mk(400)[364].d);
    // day 364: mvrv 1.4 (364 % 10 = 4); among days 0..364: below = 37*4 = 148, equal = 37 → (148 + 18.5) / 365
    assert.equal(S.mvrvp[0][1], +(100 * (148 + 0.5 * 37) / 365).toFixed(2));
    for (const [, p] of S.mvrvp) assert.ok(p > 0 && p < 100);
  });

  test('MVRV Z-score uses the market-cap std-dev up to that day', () => {
    const rows = mk(366); const S = derive(rows, 'btc');
    const caps = rows.slice(0, 365).map((r) => r.mcap), m = caps.reduce((a, b) => a + b) / 365;
    const sd = Math.sqrt(caps.reduce((a, c) => a + (c - m) ** 2, 0) / 364);
    const r = rows[364]; assert.equal(S.mvrvz[0][1], +((r.mcap - r.mcap / r.mvrv) / sd).toPrecision(5));
  });

  test('net flow, flow pressure 7D/30D (gap resets the window), reserve, Puell, BTC-only metrics', () => {
    const rows = mk(400, (i) => (i === 200 ? { fin: null } : {}));
    const S = derive(rows, 'btc');
    assert.equal(S.nf[0][1], 2);
    const at = (d) => S.nfp.find((x) => x[0] === d);
    // 7 days × 2 coins net / 100 coins on the exchange the day before = 14 %
    assert.deepEqual(at(rows[10].d), [rows[10].d, 14, null]);
    assert.deepEqual(at(rows[40].d), [rows[40].d, 14, 60]);
    assert.equal(at(rows[200].d), undefined); // the missing day breaks both windows
    assert.deepEqual(at(rows[207].d), [rows[207].d, 14, null]);
    assert.equal(S.puell[0][1], 1); assert.equal(S.puell[0][0], rows[364].d);
    assert.equal(S.hr[0][1], 2);
    const E = derive(rows, 'eth');
    assert.equal(E.hr, undefined); assert.equal(E.puell, undefined); assert.ok(E.mvrv.length);
  });

  test('parseCm: sorted, de-duplicated, malformed → throws', () => {
    const rows = parseCm([{ data: [{ time: '2026-01-02T00:00:00.000000000Z', CapMVRVCur: '2' }, { time: '2026-01-01T00:00:00Z', CapMVRVCur: '1.5' }, { time: '2026-01-02T00:00:00Z', CapMVRVCur: '2.1' }] }], 'btc');
    assert.deepEqual(rows.map((r) => [r.d, r.mvrv]), [['2026-01-01', 1.5], ['2026-01-02', 2.1]]);
    assert.throws(() => parseCm([{ error: { type: 'forbidden', message: 'nope' } }], 'btc'), /malformed.*nope/);
    assert.match(cmUrl('btc'), /assets=btc&metrics=.*CapMVRVCur.*HashRate.*frequency=1d/);
    assert.doesNotMatch(cmUrl('eth'), /HashRate/);
  });
});

describe('hub-onchain job on recorded Coin Metrics data', () => {
  test('writes every metric file per asset + index.json; values match the recorded inputs', async () => {
    const ctx = ctxFor();
    const info = await run(ctx);
    assert.match(info, /^files=21$/ /* 11 BTC + 9 ETH + index */);
    assert.deepEqual(readdirSync(join(ctx.dir, DIR, 'btc')).sort(), Object.keys(METRICS).map((k) => k + '.json').sort());
    assert.deepEqual(readdirSync(join(ctx.dir, DIR, 'eth')).sort(), Object.keys(METRICS).filter((k) => METRICS[k].assets.includes('eth')).map((k) => k + '.json').sort());
    const idx = await ctx.store.read(`${DIR}/index.json`);
    assert.equal(idx.source, 'Coin Metrics Community');
    assert.equal(idx.assets.btc.last, '2026-12-02');
    assert.equal(idx.assets.btc.metrics.mvrv.value, 1.1158);
    assert.equal(idx.assets.btc.metrics.nupl.value, +(1 - 1 / 1.115794101).toPrecision(5));
    assert.ok(Math.abs(idx.assets.btc.metrics.rprice.value - 52799.4) < 1);
    assert.equal(idx.assets.btc.metrics.hr.value, 1053);
    assert.equal(idx.assets.eth.metrics.hr, undefined);
    const nupl = await ctx.store.read(`${DIR}/btc/nupl.json`);
    assert.deepEqual(nupl.cols, ['d', 'v']); assert.equal(nupl.unit, 'ratio'); assert.equal(nupl.rows.length, 760);
    const nfp = await ctx.store.read(`${DIR}/eth/nfp.json`);
    assert.deepEqual(nfp.cols, ['d', 'p7', 'p30']);
    const last = nfp.rows[nfp.rows.length - 1]; assert.equal(last.length, 3); assert.ok(Number.isFinite(last[1]) && Number.isFinite(last[2]));
    // the recorded window is 760 days: percentile / Z / Puell start after the 365-day warm-up
    const p = await ctx.store.read(`${DIR}/btc/mvrvp.json`); assert.equal(p.rows.length, 760 - 364);
    assert.equal(ctx.calls.length, 2);
  });

  test('one asset failing keeps its previous index entry and files; all failing throws', async () => {
    const ctx = ctxFor();
    await run(ctx);
    const before = await ctx.store.read(`${DIR}/eth/mvrv.json`);
    let ethDown = true;
    const ctx2 = { ...ctx, get: async (url) => { if (ethDown && /assets=eth/.test(url)) throw new HttpError(url, 503); return fx(new URL(url).searchParams.get('assets')); } };
    const info = await run(ctx2);
    assert.match(info, /skipped=eth/);
    const idx = await ctx.store.read(`${DIR}/index.json`);
    assert.equal(idx.assets.eth.metrics.mvrv.value, 0.8311);
    assert.deepEqual(await ctx.store.read(`${DIR}/eth/mvrv.json`), before);
    ethDown = false;
    const ctx3 = { ...ctx, get: async (url) => { throw new HttpError(url, 503); } };
    await assert.rejects(run(ctx3), /no asset produced data/);
    assert.ok(await ctx.store.read(`${DIR}/index.json`));
  });

  test('a stale upstream (last day > 10 days old) does not overwrite the files', async () => {
    const ctx = ctxFor({ now: Date.parse('2027-01-20T00:00:00Z') });
    await assert.rejects(run(ctx), /no asset produced data/);
    assert.equal(await ctx.store.read(`${DIR}/index.json`), null);
  });

  test('registered with the hub data scheduler: every 6 h, delayed by the age of index.json', async () => {
    const [j] = jobs();
    assert.equal(j.key, 'onchain'); assert.equal(j.everyMs, 6 * 3_600_000); assert.equal(j.file, 'hub/onchain/index.json');
    const src = readFileSync(new URL('../integrations/hub-jobs.mjs', import.meta.url), 'utf8');
    assert.match(src, /\['\.\/hub-onchain\.mjs', 'jobs'\]/);
  });
});
