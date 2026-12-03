// Chart hub BĐS job (server/integrations/hub-bds.mjs) on RECORDED upstream payloads (server/test/fixtures/hub-bds/:
// Cho Tot Nhà listing pages trimmed to the numeric fields the job reads, and two Mogi district summaries, recorded from
// the VPS on 2026-12-03). The network is a fake that serves fixtures by URL; files go to an in-memory store. No network.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as bds from '../integrations/hub-bds.mjs';

const FIX = new URL('./fixtures/hub-bds/', import.meta.url);
const fx = (name) => readFileSync(new URL(name, FIX), 'utf8');
const NOW = Date.parse('2026-12-03T05:00:00Z');
const quiet = { warn() {}, info() {}, error() {}, log() {} };
const noSleep = async () => {};

function fakeNet() {
  const net = {
    calls: [],
    async text(url) {
      net.calls.push(url);
      const u = new URL(url);
      if (u.host === 'gateway.chotot.com') {
        const q = u.searchParams, name = `chotot-${q.get('region_v2')}-${q.get('cg')}-${q.get('st')}-${q.get('o')}.json`;
        try { return fx(name); } catch { return JSON.stringify({ ads: [], total: 0 }); }
      }
      if (u.host === 'mogi.vn') {
        try { return fx(`mogi-${u.searchParams.get('districtId')}.json`); } catch { return JSON.stringify({ Data: [], Status: true }); }
      }
      throw new Error('unexpected url ' + url);
    },
  };
  return net;
}

function memStore() {
  const files = new Map();
  return {
    dir: '/nonexistent/data', files,
    async writeJson(rel, obj, { validate } = {}) {
      if (validate && validate(obj) === false) throw new Error(rel + ': invalid payload');
      files.set(rel, JSON.stringify(obj)); return { path: rel };
    },
    async list(relDir) { return [...files.keys()].filter((k) => k.startsWith(relDir + '/')).map((k) => k.slice(relDir.length + 1)).filter((k) => !k.includes('/')); },
    async remove(rel) { return files.delete(rel); },
    json(rel) { return JSON.parse(files.get(rel)); },
  };
}

describe('pure helpers', () => {
  test('geography: 34 provinces matching the client tile map, 705 unique districts', () => {
    const client = readFileSync(new URL('../../assets/js/pages/hub-bds.js', import.meta.url), 'utf8');
    const slugs = [...client.matchAll(/\['([a-z-]+)', '[^']+', '[^']+', \d+, \d+\]/g)].map((m) => m[1]);
    assert.equal(slugs.length, 34);
    assert.deepEqual([...bds.PROV.keys()].sort(), slugs.sort());
    assert.equal(bds.AREA.size, 705);
    assert.equal(new Set([...bds.AREA.values()].map((a) => a.slug)).size, 705);
    for (const p of bds.PROV.values()) assert.ok(p.areas.length > 0, p.slug);
    assert.equal(bds.AREA.get(13102).display, 'Quận 7');
    assert.match(bds.AREA.get(201101).display, /\(Bình Dương cũ\)$/);
    assert.equal(bds.AREA.get(201101).prov, 'tp-hcm');
  });

  test('yield, verdict, medians, quantiles', () => {
    assert.equal(bds.grossYield(15, 50, 'chung-cu'), 5.54);   // 15 × 12 ÷ (50 × 65)
    assert.equal(bds.grossYield(15, 50, 'dat'), null);
    assert.equal(bds.verdict(0.5), 'cheap'); assert.equal(bds.verdict(-0.5), 'rich'); assert.equal(bds.verdict(0.1), 'fair'); assert.equal(bds.verdict(null), null);
    assert.equal(bds.provinceMedian([3, 1, 2, NaN]), 2); assert.equal(bds.provinceMedian([1, 2, 3, 4]), 2.5); assert.equal(bds.provinceMedian([]), null);
    const s = bds.stats([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    assert.deepEqual([s.med, s.lo, s.hi, s.n], [6, 2, 10, 11]);
  });

  test('months in ICT', () => {
    assert.equal(bds.ymOf(Date.parse('2026-11-30T17:30:00Z')), '2026-12');   // 00:30 ICT on 1 Dec
    assert.equal(bds.ymAdd('2026-01', -2), '2025-11');
    assert.equal(bds.monthStartIct(NOW, -2), Date.parse('2026-09-30T17:00:00Z'));
  });

  test('obsOf keeps only plausible priced listings in a known district', () => {
    const base = { ad_id: 1, list_time: NOW, price: 3_000_000_000, size: 60, area_v2: 13102, category: 1010, type: 's' };
    assert.deepEqual(bds.obsOf(base, 's', 'chung-cu'), { id: 1, ym: '2026-12', deal: 's', cat: 'chung-cu', area: 13102, v: 50 });
    assert.equal(bds.obsOf({ ...base, is_price_not_valid: true }, 's', 'chung-cu'), null);
    assert.equal(bds.obsOf({ ...base, area_v2: 99999 }, 's', 'chung-cu'), null);
    assert.equal(bds.obsOf({ ...base, price: 0 }, 's', 'chung-cu'), null);
    assert.equal(bds.obsOf({ ...base, price: 1_000_000 }, 's', 'chung-cu'), null);         // 0.017 tr/m²: junk
    assert.equal(bds.obsOf({ ...base, type: 'u' }, 's', 'chung-cu'), null);
    assert.equal(bds.obsOf({ ...base, category: 1020 }, 's', 'chung-cu'), null);
    assert.equal(bds.obsOf({ ...base, type: 'u', price: 15_000_000 }, 'u', 'chung-cu').v, 0.25);
    assert.equal(bds.combos().length, 63 * 5);
  });
});

describe('crawl + build on recorded payloads', () => {
  test('first run backfills, writes every file in the client shapes, leaks no listing data', async () => {
    const net = fakeNet(), store = memStore();
    const out = await bds.run({ net, store, log: quiet, env: {}, now: () => NOW }, { dbPath: ':memory:', sleep: noSleep, gapMs: 0 });
    assert.equal(out.crawl.errors, 0);
    assert.equal(out.crawl.backfill_pending, 0);
    assert.ok(out.crawl.kept > 250, 'most recorded listings are kept: ' + out.crawl.kept);
    assert.ok(net.calls.some((u) => u.includes('o=50')), 'pages until a short page');
    assert.ok(out.mogi.values >= 6, 'mogi values stored');

    const sum = store.json('bds/summary.json');
    assert.equal(sum.provinces.length, 34);
    const hcm = sum.provinces.find((p) => p.slug === 'tp-hcm');
    assert.ok(hcm.has && hcm.n > 0 && hcm.price['chung-cu'] > 10 && hcm.cnt['chung-cu'] > 0, JSON.stringify(hcm));
    assert.equal(sum.provinces.find((p) => p.slug === 'cao-bang').has, false);

    const rows = store.json('bds/districts.json').rows;
    assert.ok(rows.length > 5);
    for (const r of rows) {
      assert.deepEqual(Object.keys(r), ['slug', 'district', 'province', 'province_slug', 'cat', 'cat_label', 'price', 'cagr', 'span', 'listings', 'yield', 'yield_z', 'verdict', 'updated']);
      assert.ok(r.price > 0 && r.listings >= bds.MIN_N);
      assert.ok(bds.CATS.includes(r.cat));
    }
    assert.ok(rows.some((r) => r.province_slug === 'da-nang' && r.cat === 'dat'), 'land rows from the Da Nang page');
    assert.ok(rows.some((r) => r.yield != null), 'some rows get a rental yield');

    const regions = store.json('bds/trend/regions.json').regions;
    assert.ok(regions.find((r) => r.slug === 'tp-hcm').n > 0);
    for (const r of regions) assert.ok(store.files.has(`bds/trend/${r.slug}.json`));
    const vn = store.json('bds/trend/vn.json');
    assert.ok(vn.series.length > 0 && vn.note && vn.as_of === '2026-12-03');
    for (const s of vn.series) for (const p of s.points) { assert.match(p[0], /^\d{4}-\d{2}-01$/); assert.equal(p.length, 5); }

    for (const p of bds.PROV.keys()) assert.ok(store.files.has(`bds/province/${p}.json`), p);
    const pv = store.json('bds/province/tp-hcm.json');
    assert.equal(pv.type, 'Thành phố trực thuộc trung ương');
    assert.ok(pv.districts.length > 0 && pv.sections.length >= 3 && pv.intro && pv.tags.some((t) => /Bình Dương/.test(t)));

    const q7 = store.json('bds/district/tp-ho-chi-minh-quan-7.json');
    assert.ok(q7.series.length > 0 && q7.sections.length >= 4 && q7.tags.includes('TP.HCM'));
    const alt = q7.series_alt.find((s) => s.cat === 'chung-cu');
    assert.deepEqual(alt.points.map((p) => p[0]), ['2026-11-01', '2026-12-01'], 'current month + previous month from the % change');
    assert.equal(q7.as_of_alt, '2026-12-03');

    // only aggregates: no listing id or exact asking price from the fixtures appears in any file
    const all = [...store.files.values()].join('\n');
    const ads = JSON.parse(fx('chotot-13000-1010-s-0.json')).ads;
    for (const a of ads.slice(0, 20)) { assert.ok(!all.includes(String(a.ad_id)), 'ad id leaked'); assert.ok(!all.includes(String(a.price)), 'raw price leaked'); }
  });

  test('a second run the same night rebuilds without crawling; the next night crawls incrementally', async () => {
    const net = fakeNet(), store = memStore();
    const { mkdtempSync, rmSync } = await import('node:fs'); const { tmpdir } = await import('node:os'); const { join } = await import('node:path');
    const dir = mkdtempSync(join(tmpdir(), 'bds-')); const dbPath = join(dir, 'bds.db');
    try {
      let t = NOW;
      const ctx = { net, store, log: quiet, env: {}, now: () => t };
      await bds.run(ctx, { dbPath, sleep: noSleep, gapMs: 0 });
      const n1 = net.calls.length;
      t = NOW + 2 * 3_600_000;
      const r2 = await bds.run(ctx, { dbPath, sleep: noSleep, gapMs: 0 });
      assert.equal(r2.crawl, null); assert.equal(net.calls.length, n1, 'no requests within 12 h');
      assert.ok(r2.rows > 0);
      t = NOW + 24 * 3_600_000;
      const r3 = await bds.run(ctx, { dbPath, sleep: noSleep, gapMs: 0 });
      assert.ok(r3.crawl.pages > 0 && r3.crawl.pages <= bds.combos().length + 10, 'incremental: about one page per query, got ' + r3.crawl.pages);
      assert.equal(r3.mogi.skipped, true, 'mogi is weekly');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test('BDS_CRAWL=off with no data fails loudly instead of writing empty files', async () => {
    const store = memStore();
    await assert.rejects(bds.run({ net: fakeNet(), store, log: quiet, env: { BDS_CRAWL: 'off' }, now: () => NOW }, { dbPath: ':memory:', sleep: noSleep, gapMs: 0 }), /no data yet/);
    assert.equal(store.files.size, 0);
  });
});

describe('history, growth and verdict', () => {
  test('monthly aggregates → cagr after 6 months, z-scored verdict, quarterly-ready points', async () => {
    const db = bds.openDb(':memory:');
    const ins = db.prepare('INSERT INTO obs (ad_id, ym, deal, cat, area, v) VALUES (?, ?, ?, ?, ?, ?)');
    const areas = [...bds.PROV.get('ha-noi').areas].slice(0, 6).map((a) => a.id);
    let id = 1;
    const months = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
    areas.forEach((area, k) => months.forEach((ym, i) => {
      for (let j = 0; j < 4; j++) {
        ins.run(id++, ym, 's', 'chung-cu', area, 50 * (1 + 0.01 * i * (k + 1)) + j);      // sale grows faster in later districts
        ins.run(id++, ym, 'u', 'chung-cu', area, 0.25 * (1 + 0.01 * i * 3) + j / 100);    // rent grows the same everywhere
      }
    }));
    const a = bds.aggregate(db, Date.parse('2026-12-10T00:00:00Z'));
    assert.equal(a.months, 8); assert.ok(a.pruned > 0, 'observations older than 2 months are pruned');
    assert.equal(db.prepare("SELECT COUNT(DISTINCT ym) AS n FROM agg WHERE src = 'ct'").get().n, 8, 'pruned months keep their aggregates');
    const m = bds.model(db);
    const rows = m.rows.filter((r) => r.cat === 'chung-cu');
    assert.equal(rows.length, 6);
    for (const r of rows) { assert.ok(r.cagr != null && r.span === 0.6); assert.ok(r.yield > 0); assert.ok(r.verdict); }
    const first = rows.find((r) => r.slug === bds.AREA.get(areas[0]).slug), last = rows.find((r) => r.slug === bds.AREA.get(areas[5]).slug);
    assert.equal(first.verdict, 'cheap'); assert.equal(last.verdict, 'rich');
    const store = memStore();
    await bds.build({ db, store, now: Date.parse('2026-12-10T00:00:00Z') });
    const d = store.json(`bds/district/${first.slug}.json`);
    assert.equal(d.series[0].points.length, 8);
    assert.ok(d.sections.find((s) => s.title === 'Biến động').body.includes('/năm'));
    db.close();
  });
});

describe('hub-jobs runtime adapter', () => {
  test('jobs() runs on the HubData ctx: atomic files on disk, private DB next to the data root', async () => {
    const { mkdtempSync, rmSync, existsSync, readFileSync: rd, statSync } = await import('node:fs');
    const { tmpdir } = await import('node:os'); const { join } = await import('node:path');
    const { DataStore } = await import('../lib/hub-runtime.mjs');
    const dir = mkdtempSync(join(tmpdir(), 'bds-rt-'));
    try {
      const [job] = bds.jobs();
      assert.equal(job.key, 'bds'); assert.equal(job.file, 'bds/summary.json'); assert.ok(job.timeoutMs >= 3 * 3_600_000);
      const net = fakeNet();
      const ctx = { key: 'bds', store: new DataStore(join(dir, 'data')), now: () => NOW, log: quiet, get: (url, o) => { assert.equal(o.as, 'text'); return net.text(url); } };
      // the job itself paces ≥ 1.1 s per request; run() with a no-op sleep keeps the test fast
      const r = await bds.run(bds.runtimeCtx(ctx), { sleep: noSleep, gapMs: 0 });
      assert.ok(r.rows > 0);
      assert.ok(existsSync(join(dir, 'bds.db')), 'SQLite file next to data/');
      const sum = JSON.parse(rd(join(dir, 'data/bds/summary.json'), 'utf8'));
      assert.equal(sum.provinces.length, 34);
      assert.ok(statSync(join(dir, 'data/bds/district/tp-ho-chi-minh-quan-7.json')).size > 200);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('first-crawl window', () => {
  test('months older than the one before the first crawl are not published (thin survivor samples)', () => {
    const db = bds.openDb(':memory:');
    const ins = db.prepare('INSERT INTO obs (ad_id, ym, deal, cat, area, v) VALUES (?, ?, ?, ?, ?, ?)');
    let id = 1;
    for (const ym of ['2026-10', '2026-11', '2026-12']) for (let j = 0; j < 4; j++) ins.run(id++, ym, 's', 'dat', 13102, 100 + j);
    bds.setState(db, 'first', '2026-12');
    bds.aggregate(db, NOW);
    const row = bds.model(db).byArea.get(13102);
    assert.deepEqual(row.sale.dat.map((p) => p.ym), ['2026-11', '2026-12']);
    db.close();
  });
});
