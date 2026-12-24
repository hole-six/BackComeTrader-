// Chart hub notifications + settings sync: Web Push crypto (RFC 8291 vector, VAPID), the /api/hub/push/*, /api/chart/alerts
// and /api/hub/sync routes, the alert engine rules (price, indicator, signal, liquidations, calendar, repeat/ack) and the
// sync merge (last writer wins, versions, restore). A local mock push service decrypts what the server sends.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createECDH, randomBytes, verify, createPublicKey } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startApp, linkFrom, ORIGIN } from './helpers.mjs';
import { encrypt, decrypt, vapidAuth, generateVapidKeys, normalizeSubscription } from '../lib/webpush.mjs';
import { priceHit } from '../lib/hub-alerts.mjs';
import { indicatorCross, ema, rsi, resolveKey, aggregate } from '../lib/hub-feeds.mjs';
import { normalizePrefs } from '../integrations/hub-push.mjs';
import { normalizeValue, allowedKey } from '../integrations/hub-sync.mjs';

const PW = 'Secret123';
const b64u = (b) => Buffer.from(b).toString('base64url');

// ------------------------------------------------------------------------------------------ crypto
describe('webpush crypto', () => {
  test('RFC 8291 Appendix A test vector (aes128gcm)', () => {
    const body = encrypt(Buffer.from('When I grow up, I want to be a watermelon'), {
      p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg',
    }, { salt: 'DGv6ra1nlYgDCS1FRnbzlw', asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' });
    assert.equal(b64u(body), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
    const pt = decrypt(body, { uaPrivate: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94', auth: 'BTBZMqHH6r4Tts7J_aSIgg' });
    assert.equal(pt.toString(), 'When I grow up, I want to be a watermelon');
  });

  test('random round trip and a tampered body fails', () => {
    const ua = createECDH('prime256v1'); ua.generateKeys();
    const auth = b64u(randomBytes(16));
    const keys = { p256dh: b64u(ua.getPublicKey(null, 'uncompressed')), auth };
    const body = encrypt({ title: 'Xin chào ✓' }, keys);
    assert.deepEqual(JSON.parse(decrypt(body, { uaPrivate: b64u(ua.getPrivateKey()), auth })), { title: 'Xin chào ✓' });
    body[body.length - 3] ^= 1;
    assert.throws(() => decrypt(body, { uaPrivate: b64u(ua.getPrivateKey()), auth }));
  });

  test('VAPID header: ES256 JWT for the endpoint origin, verifiable with the public key', () => {
    const v = { ...generateVapidKeys(), subject: 'https://backcomtrader.vn' };
    const h = vapidAuth('https://fcm.googleapis.com/fcm/send/abc', v, Date.UTC(2026, 0, 1));
    const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(h);
    assert.ok(m);
    assert.equal(m[4], v.publicKey);
    const claims = JSON.parse(Buffer.from(m[2], 'base64url'));
    assert.equal(claims.aud, 'https://fcm.googleapis.com');
    assert.equal(claims.sub, 'https://backcomtrader.vn');
    assert.equal(claims.exp, Date.UTC(2026, 0, 1) / 1000 + 12 * 3600);
    const pub = Buffer.from(v.publicKey, 'base64url');
    const key = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33)) } });
    assert.ok(verify('sha256', Buffer.from(`${m[1]}.${m[2]}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(m[3], 'base64url')));
  });

  test('subscription validation', () => {
    const ua = createECDH('prime256v1'); ua.generateKeys();
    const keys = { p256dh: b64u(ua.getPublicKey(null, 'uncompressed')), auth: b64u(randomBytes(16)) };
    assert.ok(normalizeSubscription({ endpoint: 'https://fcm.googleapis.com/x', keys }));
    assert.ok(normalizeSubscription({ endpoint: 'https://web.push.apple.com/x', keys }));
    assert.equal(normalizeSubscription({ endpoint: 'http://evil.example/x', keys }), null);
    assert.equal(normalizeSubscription({ endpoint: 'https://internal.example/x', keys }), null); // not a push service
    assert.equal(normalizeSubscription({ endpoint: 'http://127.0.0.1:4700/api/x', keys }), null);
    assert.ok(normalizeSubscription({ endpoint: 'http://127.0.0.1:9/x', keys }, { allowLoopback: true }));
    assert.equal(normalizeSubscription({ endpoint: 'https://x.y/z', keys: { ...keys, auth: 'short' } }), null);
  });
});

// ------------------------------------------------------------------------------------------ pure rules
describe('engine rules (pure)', () => {
  test('hub price rule: state semantics (fires when already beyond the level)', () => {
    assert.equal(priceHit({ src: 'hub', cond: 'above', level: 100 }, { last: 105, hi: 106, lo: 104 }), true);
    assert.equal(priceHit({ src: 'hub', cond: 'above', level: 110 }, { last: 105, hi: 106, lo: 104 }), false);
    assert.equal(priceHit({ src: 'hub', cond: 'below', level: 104.5 }, { last: 105, hi: 106, lo: 104 }), true);
  });
  test('chart rule: edges between the previous price and the 1m range', () => {
    const r = (cond) => ({ src: 'chart', cond, level: 100 });
    assert.equal(priceHit(r('up'), { prev: 99, last: 99.5, hi: 100.2, lo: 99 }), true); // wick through
    assert.equal(priceHit(r('up'), { prev: 101, last: 102, hi: 102, lo: 101 }), false); // already above
    assert.equal(priceHit(r('down'), { prev: 101, last: 99, hi: 101, lo: 99 }), true);
    assert.equal(priceHit(r('cross'), { prev: 99, last: 101, hi: 101, lo: 99 }), true);
    assert.equal(priceHit(r('cross'), { prev: null, last: 101, hi: 101, lo: 99 }), false);
  });
  test('indicator crosses on closed candles', () => {
    const mk = (cl) => cl.map((c, i) => ({ t: i * 3600, o: c, h: c + 0.5, l: c - 0.5, c, v: 1 }));
    const down = Array.from({ length: 60 }, (_, i) => 200 - i); // steady fall then a jump up
    const bars = mk([...down, 200]);
    assert.deepEqual(indicatorCross('price_ema', { len: 10 }, bars)?.dir, 'up');
    assert.equal(indicatorCross('price_ema', { len: 10 }, mk(down)), null);
    const r = rsi(bars.map((b) => b.c), 14);
    assert.ok(r[59] < 30 && r[60] > 30);
    assert.equal(indicatorCross('rsi_level', { len: 14, level: 30 }, bars)?.dir, 'up');
    assert.equal(indicatorCross('macd_signal', {}, bars)?.dir, 'up');
    const e = ema([1, 2, 3, 4, 5], 3); assert.equal(e[2], 2); assert.equal(e[4], 4);
    assert.deepEqual(aggregate([{ t: 0, o: 1, h: 2, l: 0, c: 1, v: 1 }, { t: 3600, o: 1, h: 3, l: 1, c: 2, v: 1 }], 7200), [{ t: 0, o: 1, h: 3, l: 0, c: 2, v: 2 }]);
  });
  test('alert keys: chart ids map to their feeds; ratios are not alertable', () => {
    assert.deepEqual(resolveKey('BTCUSDT'), { src: 'bn', ref: 'BTCUSDT' });
    assert.deepEqual(resolveKey('XAUUSD'), { src: 'hl', ref: 'xyz:GOLD' });
    assert.deepEqual(resolveKey('HL:HYPE'), { src: 'hl', ref: 'HYPE' });
    assert.deepEqual(resolveKey('VN:HPG'), { src: 'mkt', ref: 'VN:HPG' });
    assert.deepEqual(resolveKey('AUDUSD'), { src: 'mkt', ref: 'FX:AUDUSD' });
    assert.equal(resolveKey('R:XAUUSD,XAGUSD'), null);
    assert.equal(resolveKey('NOPE'), null);
  });
  test('prefs normalisation (H-2 shape)', () => {
    const n = normalizePrefs({ prefs: { mtf: 1, repeat: 5, signal: ['BTCUSDT'], liq: { BTC: 1000000, ETH: 3 }, calendar: [], gex: null }, price_alerts: [{ coin: 'BTCUSDT', level: 1, dir: 'above' }, { coin: 'X', level: 0, dir: 'above' }] });
    assert.ok(n.ok);
    assert.deepEqual(n.value.prefs, { mtf: true, repeat: 2, signal: ['BTCUSDT'], liq: { BTC: 1000000 }, calendar: null, gex: null });
    assert.equal(n.value.price_alerts.length, 1);
    assert.equal(normalizePrefs({ prefs: { bogus: 1 } }).ok, false);
  });
  test('sync allow-list', () => {
    assert.ok(allowedKey('bc_chart_v1') && allowedKey('bc-chart:draw:BTCUSDT') && allowedKey('bc-chart:draw:VN:HPG'));
    assert.ok(!allowedKey('bc_chart_alerts_v1') && !allowedKey('bc_hub_notif_device') && !allowedKey('bc_chart_codedraft_v1'));
    assert.equal(normalizeValue('bc_chart_v1', { v: '{bad' }).error, 'json');
    assert.equal(normalizeValue('bc-theme', { v: 'pink' }).error, 'value');
  });
});

// ------------------------------------------------------------------------------------------ HTTP + engine
function mockPushService() {
  const got = [];
  const srv = createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    got.push({ path: req.url, headers: req.headers, body: Buffer.concat(chunks) });
    res.writeHead(req.url.includes('/gone') ? 410 : 201); res.end();
  });
  return { got, srv, listen: () => new Promise((r) => srv.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${srv.address().port}`))), close: () => new Promise((r) => srv.close(r)) };
}
function uaKeys() {
  const ua = createECDH('prime256v1'); ua.generateKeys();
  const auth = b64u(randomBytes(16));
  return { keys: { p256dh: b64u(ua.getPublicKey(null, 'uncompressed')), auth }, priv: b64u(ua.getPrivateKey()), auth };
}

describe('hub push + sync over HTTP', () => {
  let t, c, c2, mock, base, dataDir, user;
  const device = 'dev_test_0001';
  const sub = uaKeys();
  const feeds = { px: {}, bars: {}, async price(key) { const p = this.px[key]; if (!p) throw new Error('no price'); return p; }, async bars(key, tf) { const b = this.bars[`${key}|${tf}`]; if (!b) throw new Error('no bars'); return b; } };

  before(async () => {
    t = await startApp({ env: { JOBS: 'false', HUB_PUSH_ALLOW_LOOPBACK: '1' } });
    mock = mockPushService(); base = await mock.listen();
    dataDir = mkdtempSync(join(tmpdir(), 'bct-hub-'));
    t.app.hubAlerts.feeds = feeds;
    t.app.hubAlerts.dataDir = dataDir;
    t.app.hubAlerts.econcalLoader = async () => (!calOn ? null : { data: { days: [{ rows: [{ iso: new Date(t.clock.t + 50 * 60_000).toISOString(), cur: 'USD', imp: 'high', name: 'Non-Farm Payrolls', forecast: '150K', previous: '120K' }, { iso: new Date(t.clock.t + 40 * 60_000).toISOString(), cur: 'JPY', imp: 'high', name: 'BoJ' }] }] } });
    for (const email of ['push@example.com', 'other@example.com']) {
      await t.client().post('/api/auth/register', { name: 'p', email, password: PW });
      await t.client().get(linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=').replace(ORIGIN, ''));
    }
    c = t.client(); assert.equal((await c.post('/api/auth/login', { email: 'push@example.com', password: PW })).status, 200);
    c2 = t.client(); assert.equal((await c2.post('/api/auth/login', { email: 'other@example.com', password: PW })).status, 200);
    user = t.app.users.byEmail('push@example.com');
  });
  after(async () => { await mock.close(); await t.close(); rmSync(dataDir, { recursive: true, force: true }); });

  const pushes = (type) => mock.got.filter((g) => g.path.startsWith('/push/ok')).map((g) => JSON.parse(decrypt(g.body, { uaPrivate: sub.priv, auth: sub.auth }))).filter((p) => !type || p.type === type);
  let calOn = false;

  test('VAPID key is generated once, public, stable', async () => {
    const a = await t.client().get('/api/hub/push/vapid');
    assert.equal(a.status, 200);
    assert.equal(Buffer.from(a.body.publicKey, 'base64url').length, 65);
    const b = await t.client().get('/api/chart/push/vapid');
    assert.equal(b.body.publicKey, a.body.publicKey);
  });

  test('subscribe needs a session; prefs + rules are stored; unknown symbols are refused', async () => {
    assert.equal((await t.client().post('/api/hub/push/subscribe', { device })).status, 401);
    const bad = await c.post('/api/hub/push/subscribe', { device, prefs: {}, price_alerts: [{ coin: 'NOPE', level: 1, dir: 'above' }] });
    assert.equal(bad.status, 422);
    const r = await c.post('/api/hub/push/subscribe', {
      device, lang: 'vi', subscription: { endpoint: `${base}/push/ok/1`, keys: sub.keys },
      prefs: { mtf: false, repeat: 1, signal: ['BTCUSDT'], liq: { BTC: 1000000 }, calendar: ['USD'], gex: null },
      price_alerts: [{ coin: 'BTCUSDT', level: 90000, dir: 'above', note: 'chốt lời', rule_key: 'pa1' }],
      indicator_alerts: [{ coin: 'ETHUSDT', tf: '1h', kind: 'price_ema', dir: 'up', params: { len: 10 } }],
    });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.device, device);
    const p = await c.get('/api/hub/push/prefs');
    assert.equal(p.body.data.price_alerts[0].coin, 'BTCUSDT');
    assert.equal(p.body.data.indicator_alerts[0].params.len, 10);
    assert.deepEqual(p.body.data.prefs.calendar, ['USD']);
    assert.equal(p.body.data.devices.length, 1);
    // the other account sees nothing of it
    assert.equal((await c2.get('/api/hub/push/prefs')).body.data.price_alerts.length, 0);
  });

  test('price alert fires once (tab closed = server side), push decrypts, repeat then ack', async () => {
    feeds.px.BTCUSDT = { last: 95000, hi: 95100, lo: 94900, t: 0 };
    feeds.bars['ETHUSDT|1h'] = null;
    await t.app.hubAlerts.tick();
    const p = pushes('price');
    assert.equal(p.length, 1);
    assert.match(p[0].title, /BTCUSDT vượt lên 90,000/);
    assert.equal(p[0].url, '/vi/tools/chart?sym=BTCUSDT');
    assert.equal(p[0].rep, 0);
    const hdr = mock.got[0].headers;
    assert.equal(hdr['content-encoding'], 'aes128gcm');
    assert.match(hdr.authorization, /^vapid t=.+, k=/);
    // consumed: no second fire, gone from the hub list
    await t.app.hubAlerts.tick();
    assert.equal(pushes('price').length, 1);
    assert.equal((await c.get('/api/hub/push/prefs')).body.data.price_alerts.length, 0);
    // repeat 1 after ~1 min unless acknowledged
    t.advance(61_000);
    await t.app.hubAlerts.tick();
    const r = pushes('price');
    assert.equal(r.length, 2);
    assert.equal(r[1].rep, 1);
    assert.match(r[1].tag, /#r1$/);
    assert.equal((await t.client().post('/api/hub/push/ack', { id: r[1].id })).status, 204);
    t.advance(200_000);
    await t.app.hubAlerts.tick();
    assert.equal(pushes('price').length, 2);
    const h = await c.get('/api/hub/push/history?limit=5&lang=en');
    assert.match(h.body.items[0].title, /BTCUSDT rose above 90,000/);
    assert.equal(h.body.items[0].acked, true);
  });

  test('chart alerts: PUT/GET, edge semantics with the client price, stale tab cannot re-arm, server lines', async () => {
    const put = await c.req('PUT', '/api/chart/alerts', { json: { rules: [
      { id: 'abc123', sym: 'SOLUSDT', price: 200, cond: 'up', note: 'n', repeat: false, active: true, last: 190 },
      { id: 'rep456', sym: 'SOLUSDT', price: 180, cond: 'cross', repeat: true, active: true, last: 190 },
    ] } });
    assert.equal(put.status, 200, JSON.stringify(put.body));
    assert.equal(put.body.data.rules.length, 2);
    assert.equal((await c.req('PUT', '/api/chart/alerts', { json: { rules: [{ sym: 'R:A,B', price: 1 }] } })).status, 422);
    const before = pushes().length;
    feeds.px.SOLUSDT = { last: 195, hi: 196, lo: 189, t: 0 };
    await t.app.hubAlerts.tick();
    assert.equal(pushes().length, before); // no edge yet
    feeds.px.SOLUSDT = { last: 201, hi: 201, lo: 195, t: 0 };
    await t.app.hubAlerts.tick();
    let p = pushes().slice(before);
    assert.equal(p.length, 1);
    assert.equal(p[0].tag, 'bc-alert-abc123'); // same tag as the tab's own notification: no duplicate on screen
    const g = await c.get('/api/chart/alerts');
    const one = g.body.data.rules.find((r) => r.id === 'abc123');
    assert.equal(one.active, false); assert.equal(one.fired, 1);
    // a stale tab still holding active:true, fired:0 does not re-arm it
    await c.req('PUT', '/api/chart/alerts', { json: { rules: [{ id: 'abc123', sym: 'SOLUSDT', price: 200, cond: 'up', active: true, fired: 0 }, { id: 'rep456', sym: 'SOLUSDT', price: 180, cond: 'cross', repeat: true, active: true }] } });
    assert.equal((await c.get('/api/chart/alerts')).body.data.rules.find((r) => r.id === 'abc123').active, false);
    // repeat rule: every cross, at most once a minute
    feeds.px.SOLUSDT = { last: 179, hi: 201, lo: 179, t: 0 };
    await t.app.hubAlerts.tick();
    feeds.px.SOLUSDT = { last: 181, hi: 181, lo: 179, t: 0 };
    await t.app.hubAlerts.tick();
    p = pushes().slice(before);
    assert.equal(p.length, 2);
    t.advance(61_000);
    feeds.px.SOLUSDT = { last: 178, hi: 181, lo: 178, t: 0 };
    await t.app.hubAlerts.tick();
    assert.equal(pushes().slice(before).filter((x) => x.tag === 'bc-alert-rep456' && !x.rep).length, 2);
    // the hub modal's price rules come back as server lines for the chart, and the chart can move them
    await c.post('/api/hub/push/subscribe', { device, prefs: { repeat: 0 }, price_alerts: [{ coin: 'XAUUSD', level: 5000, dir: 'above', rule_key: 'g1' }] });
    const lines = (await c.get('/api/chart/alerts')).body.data.hub;
    assert.equal(lines.length, 1); assert.equal(lines[0].key, 'XAUUSD');
    assert.equal((await c.post('/api/chart/alerts/rule', { id: lines[0].id, level: 4000, dir: 'below' })).status, 200);
    assert.equal((await c.get('/api/chart/alerts')).body.data.hub[0].price, 4000);
    assert.equal((await c2.post('/api/chart/alerts/rule', { id: lines[0].id, del: true })).status, 404);
  });

  test('indicator alert: first look remembers the bar, the next closed cross fires', async () => {
    // the chart test above replaced the hub choices: set them again (full replace, like the modal's Save)
    await c.post('/api/hub/push/subscribe', { device, prefs: { repeat: 0, signal: ['BTCUSDT'], liq: { BTC: 1000000 }, calendar: ['USD'] }, indicator_alerts: [{ coin: 'ETHUSDT', tf: '1h', kind: 'price_ema', dir: 'up', params: { len: 10 } }] });
    const H = 3600; const nowS = Math.floor(t.clock.t / 1000); const last = Math.floor(nowS / H) * H - H;
    const mk = (closes, end) => closes.map((c, i) => ({ t: end - (closes.length - 1 - i) * H, o: c, h: c + 1, l: c - 1, c, v: 1 }));
    const fall = Array.from({ length: 80 }, (_, i) => 300 - i);
    feeds.bars['ETHUSDT|1h'] = mk(fall, last);
    const n0 = pushes('indicator').length;
    await t.app.hubAlerts.tick();
    assert.equal(pushes('indicator').length, n0);
    t.advance(H * 1000);
    feeds.bars['ETHUSDT|1h'] = mk([...fall, 300], last + H);
    await t.app.hubAlerts.tick();
    const p = pushes('indicator').slice(n0);
    assert.equal(p.length, 1);
    assert.match(p[0].title, /ETHUSDT 1h · Giá cắt lên EMA10/);
  });

  test('signal flip, liquidation threshold and calendar (~1 h before, currency filter)', async () => {
    const H = 3600;
    const nowS = Math.floor(t.clock.t / 1000);
    const end = Math.floor(nowS / H) * H - H;
    const flat = Array.from({ length: 120 }, (_, i) => 100 + Math.sin(i / 3));
    const mk = (cl, e, s = H) => cl.map((c, i) => ({ t: e - (cl.length - 1 - i) * s, o: c, h: c + 0.3, l: c - 0.3, c, v: 1 }));
    feeds.bars['BTCUSDT|1h'] = mk(flat, end);
    feeds.bars['BTCUSDT|1d'] = mk(flat.slice(0, 60), Math.floor(nowS / 86400) * 86400, 86400);
    const n0 = pushes('signal').length;
    await t.app.hubAlerts.signalPass(); // first look stores the state
    feeds.bars['BTCUSDT|1h'] = mk([...flat, 130], end + H);
    t.advance(H * 1000);
    await t.app.hubAlerts.signalPass();
    const s = pushes('signal').slice(n0);
    assert.equal(s.length, 1);
    assert.match(s[0].title, /Tín hiệu MUA BTCUSDT/);

    // liquidations from the collector's files: first look = cursor, then only rows above the user's threshold
    const day = new Date(t.clock.t).toISOString().slice(0, 10);
    mkdirSync(join(dataDir, 'hub/liq/BTC'), { recursive: true });
    const f = join(dataDir, `hub/liq/BTC/${day}.json`);
    writeFileSync(f, JSON.stringify({ rows: [{ ts: t.clock.t - 5000, venue: 'binance', side: 'long', px: 95000, usd: 5_000_000 }] }));
    const n1 = pushes('liq').length;
    await t.app.hubAlerts.flowPass();
    assert.equal(pushes('liq').length, n1);
    writeFileSync(f, JSON.stringify({ rows: [{ ts: t.clock.t - 5000, venue: 'binance', side: 'long', px: 95000, usd: 5_000_000 }, { ts: t.clock.t + 1000, venue: 'bybit', side: 'short', px: 96000, usd: 2_500_000 }, { ts: t.clock.t + 2000, venue: 'okx', side: 'long', px: 96000, usd: 200_000 }] }));
    await t.app.hubAlerts.flowPass();
    const l = pushes('liq').slice(n1);
    assert.equal(l.length, 1);
    assert.match(l[0].title, /BTC: SHORT bị thanh lý \$2\.5M/);

    calOn = true; t.app.hubAlerts.cal.at = 0;
    const n2 = pushes('calendar').length;
    await t.app.hubAlerts.calendarPass();
    const cal = pushes('calendar').slice(n2);
    assert.equal(cal.length, 1); // the JPY event is filtered out
    assert.match(cal[0].title, /USD · Non-Farm Payrolls/);
    await t.app.hubAlerts.calendarPass();
    assert.equal(pushes('calendar').length, n2 + 1); // once per event
  });

  test('GEX: flip crossing and the big strikes, at the price of the market, each strike once per 12 h', async () => {
    await c.post('/api/hub/push/subscribe', { device, prefs: { repeat: 0, gex: null } });
    const dir = join(dataDir, 'hub/gex/gld'); mkdirSync(dir, { recursive: true });
    const put = (spot, extra = {}) => writeFileSync(join(dir, 'today.json'), JSON.stringify({ spot, gamma_flip: 330, flow_divisor: 10, chain_v: 3, ts: t.clock.t, levels: [{ strike: 340, gex: 9e7 }, { strike: 336, gex: 2e7 }, { strike: 325, gex: -8e7 }], ...extra }));
    const n = () => pushes('gex').length, n0 = n(), pass = async (spot, extra) => { t.advance(120_000); put(spot, extra); await t.app.hubAlerts.gexPass(); };
    await pass(335); assert.equal(n(), n0); // first look
    await pass(338); assert.equal(n(), n0); // 336 is not the biggest strike
    await pass(340.5); assert.equal(n(), n0 + 1); assert.match(pushes('gex').at(-1).title, /GLD \(XAUUSD\): giá chạm mức kháng cự lớn 3[,.]?400/);
    await pass(339); await pass(341); assert.equal(n(), n0 + 1); // cooldown
    await pass(329); assert.equal(n(), n0 + 2); assert.match(pushes('gex').at(-1).title, /xuống dưới gamma flip 3[,.]?300/);
    await pass(324); assert.equal(n(), n0 + 3); assert.match(pushes('gex').at(-1).title, /mức hỗ trợ lớn 3[,.]?250/);
    await pass(335, { chain_v: 4 }); assert.equal(n(), n0 + 3); // a new chain version is not a crossing
    await pass(320, { chain_v: 4, ts: t.clock.t - 3_600_000 }); assert.equal(n(), n0 + 3); // stale file
  });

  test('410 from the push service deletes the subscription; unsubscribe clears the choices', async () => {
    const k2 = uaKeys();
    await c.post('/api/hub/push/subscribe', { device: 'dev_gone_01', subscription: { endpoint: `${base}/push/gone/1`, keys: k2.keys } });
    assert.equal((await c.get('/api/hub/push/prefs')).body.data.devices.length, 2);
    await c.post('/api/hub/push/test', { device: 'dev_gone_01' });
    assert.equal((await c.get('/api/hub/push/prefs')).body.data.devices.length, 1);
    assert.equal((await c.post('/api/hub/push/unsubscribe', { device })).status, 204);
    const p = (await c.get('/api/hub/push/prefs')).body.data;
    assert.equal(p.devices.length, 0); assert.equal(p.prefs, null); assert.equal(p.price_alerts.length, 0);
  });

  test('settings sync: per-key last writer wins, no-op rewrites, versions (20) and restore', async () => {
    const A = 'devAAAA', B = 'devBBBB';
    const t0 = t.clock.t;
    assert.equal((await t.client().get('/api/hub/sync')).status, 401);
    const put = (cl, keys, dev) => cl.req('PUT', '/api/hub/sync', { json: { dev, keys } });
    let r = await put(c, { 'bc-theme': { v: 'light', at: t0 - 5000 }, bc_chart_v1: { v: '{"tpl":"1"}', at: t0 - 5000 }, 'bc-chart:draw:BTCUSDT': { v: '[1]', at: t0 - 5000 } }, A);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.data.rev, 3);
    // device B wrote the theme later; device A's older write of the chart state loses to B's newer one
    r = await put(c, { 'bc-theme': { v: 'dark', at: t0 - 1000 } }, B);
    assert.deepEqual(r.body.data.applied, ['bc-theme']);
    r = await put(c, { 'bc-theme': { v: 'light', at: t0 - 3000 } }, A);
    assert.deepEqual(r.body.data.conflicts, ['bc-theme']);
    // same value again: no new revision
    const rev = (await c.get('/api/hub/sync')).body.data.rev;
    await put(c, { 'bc-theme': { v: 'dark', at: t0 } }, B);
    assert.equal((await c.get('/api/hub/sync')).body.data.rev, rev);
    // pull since a revision only returns newer keys; a tombstone deletes
    await put(c, { 'bc-chart:draw:BTCUSDT': { del: true, at: t0 } }, B);
    const g = await c.get(`/api/hub/sync?since=${rev}`);
    assert.deepEqual(Object.keys(g.body.data.keys), ['bc-chart:draw:BTCUSDT']);
    assert.equal(g.body.data.keys['bc-chart:draw:BTCUSDT'].del, true);
    // refused keys and values
    assert.equal((await put(c, { bc_chart_alerts_v1: { v: '[]', at: t0 } }, A)).status, 422);
    assert.equal((await put(c, { bc_chart_v1: { v: '{oops', at: t0 } }, A)).status, 422);
    // 25 writes keep the last 20 versions; restore brings an old value back and keeps the current one as a version
    for (let i = 0; i < 25; i++) { t.advance(1000); await put(c, { bc_chart_v1: { v: JSON.stringify({ tpl: '1', n: i }), at: t.clock.t } }, A); }
    const v = (await c.get('/api/hub/sync/versions?k=bc_chart_v1')).body.data;
    assert.equal(v.versions.length, 20);
    const old = v.versions[v.versions.length - 1];
    const rs = await c.post('/api/hub/sync/restore', { k: 'bc_chart_v1', id: old.id });
    assert.equal(rs.status, 200);
    const now = (await c.get('/api/hub/sync')).body.data.keys.bc_chart_v1;
    assert.equal(JSON.parse(now.v).n, 4);
    assert.equal(now.dev, 'restore');
    // another account cannot restore or read it
    assert.equal((await c2.post('/api/hub/sync/restore', { k: 'bc_chart_v1', id: old.id })).status, 404);
    assert.deepEqual((await c2.get('/api/hub/sync')).body.data.keys, {});
  });
});
