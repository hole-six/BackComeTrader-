// Exness $/lot sync (integrations/exness-rates.mjs): the partner reward per lot of our tier from GET /lot-commission is
// written into exchanges.account_types[].per_lot_usd. Mocked client, no network.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './helpers.mjs';
import { syncExnessRates, RATE_MAP } from '../integrations/exness-rates.mjs';
import { createExnessClient } from '../integrations/exness-partner.mjs';
import { accountTypes } from '../lib/broker-display.mjs';
import { Jobs } from '../jobs.mjs';

// the real answers of 2026-12-21 (tier Brilliant), see docs/research/exness-api/README.md
const ANSWERS = {
  'XAUUSD|Standard': { common: 4, 'common advanced': 5, bronze: 6.6, silver: 7, gold: 7.4, brilliant: 8 },
  'XAUUSD|Pro': { common: 2.38, bronze: 2.52, silver: 2.8, gold: 3.08, brilliant: 3.5 },
  'XAUUSDr|Raw Spread': { common: 1.5, bronze: 2.47, silver: 2.62, gold: 2.77, brilliant: 3 },
};
function fakeClient({ tier = 'Brilliant', answers = ANSWERS, failOn = [] } = {}) {
  const calls = [];
  return {
    calls,
    async partnerTier() { return { tier_id: 5, tier_name: tier, tier_key: tier.toLowerCase() }; },
    async lotCommission({ symbol, accountType }) {
      const k = `${symbol}|${accountType}`;
      calls.push(k);
      if (failOn.includes(k)) { const e = new Error('Exness API HTTP 404 NotFound'); e.status = 404; throw e; }
      return { symbol, account_type: accountType, multipliers: answers[k] || {} };
    },
  };
}
const types = (t) => Object.fromEntries(accountTypes(t.app.db.prepare("SELECT * FROM exchanges WHERE slug = 'exness'").get()).map((x) => [x.key, x.per_lot_usd]));

describe('Exness $/lot sync', () => {
  let t;
  before(async () => { t = await startApp(); });
  after(async () => { await t.close(); });

  test('the seed already carries the API numbers of tier Brilliant (2026-12-21)', () => {
    assert.deepEqual(types(t), { standard: 8, standard_plus: 13.5, pro: 3.5, raw: 3, standard_cent: 0.08 });
  });

  test('stale hand-typed numbers (the 2026-12-01 snapshot) are put right', async () => {
    const stale = accountTypes(t.app.db.prepare("SELECT * FROM exchanges WHERE slug = 'exness'").get()).map((x) => ({ ...x, per_lot_usd: { standard: 7.96, pro: 3.47, standard_cent: 0.0796 }[x.key] ?? x.per_lot_usd }));
    t.app.db.prepare("UPDATE exchanges SET account_types = ? WHERE slug = 'exness'").run(JSON.stringify(stale));
    assert.deepEqual(types(t), { standard: 7.96, standard_plus: 13.5, pro: 3.47, raw: 3, standard_cent: 0.0796 });
  });

  test('writes the tier rates; the cent lot is a hundredth; Standard Plus is left alone', async () => {
    const c = fakeClient();
    const r = await syncExnessRates(t.app, c);
    assert.equal(r.tier, 'Brilliant');
    assert.deepEqual(r.changed.map((x) => [x.key, x.from, x.to]), [['standard', 7.96, 8], ['pro', 3.47, 3.5], ['standard_cent', 0.0796, 0.08]]);
    assert.deepEqual(r.unchanged, ['raw']); // 3 = 3
    assert.deepEqual(types(t), { standard: 8, standard_plus: 13.5, pro: 3.5, raw: 3, standard_cent: 0.08 });
    assert.ok(!c.calls.some((k) => /Plus|Cent/.test(k)));
    const row = t.app.db.prepare("SELECT action, payload FROM audit_log WHERE action = 'exchange.rates_synced' ORDER BY id DESC").get();
    assert.ok(row, 'audit row written');
    assert.equal(JSON.parse(row.payload).tier, 'Brilliant');
  });

  test('a second run changes nothing and writes no second audit row', async () => {
    const before = t.app.db.prepare("SELECT COUNT(*) n FROM audit_log WHERE action = 'exchange.rates_synced'").get().n;
    const r = await syncExnessRates(t.app, fakeClient());
    assert.deepEqual(r.changed, []);
    assert.equal(t.app.db.prepare("SELECT COUNT(*) n FROM audit_log WHERE action = 'exchange.rates_synced'").get().n, before);
  });

  test('a tier with no rate in the answer is skipped, not set to zero', async () => {
    const r = await syncExnessRates(t.app, fakeClient({ tier: 'Platinum' }));
    assert.deepEqual(r.changed, []);
    assert.deepEqual(r.skipped.map((x) => x.reason), ['no_rate_for_tier', 'no_rate_for_tier', 'no_rate_for_tier']);
    assert.deepEqual(types(t), { standard: 8, standard_plus: 13.5, pro: 3.5, raw: 3, standard_cent: 0.08 });
  });

  test('an API error on one instrument leaves that number alone and the others still sync', async () => {
    t.app.db.prepare("UPDATE exchanges SET account_types = ? WHERE slug = 'exness'").run(JSON.stringify(accountTypes(t.app.db.prepare("SELECT * FROM exchanges WHERE slug = 'exness'").get()).map((x) => (x.key === 'pro' ? { ...x, per_lot_usd: 3.4 } : x))));
    const r = await syncExnessRates(t.app, fakeClient({ failOn: ['XAUUSD|Standard'] }));
    assert.deepEqual(r.skipped.map((x) => [x.key, x.reason]), [['standard', 'api_404']]);
    assert.deepEqual(r.changed.map((x) => x.key), ['pro']);
    assert.equal(types(t).standard, 8);
    assert.equal(types(t).standard_cent, 0.08); // no standard answer, so the cent lot is not derived
  });

  test('a change of more than 35% is reported to the admin and NOT applied', async () => {
    const said = [];
    t.app.notifier.admin = (m) => said.push(m);
    const wild = { ...ANSWERS, 'XAUUSD|Standard': { brilliant: 20 } };
    const r = await syncExnessRates(t.app, fakeClient({ answers: wild }));
    assert.deepEqual(r.flagged.map((x) => [x.key, x.from, x.to]), [['standard', 8, 20], ['standard_cent', 0.08, 0.2]]); // the cent lot follows the standard answer
    assert.equal(types(t).standard, 8);
    assert.equal(types(t).standard_cent, 0.08);
    assert.equal(said.length, 1);
    assert.match(said[0], /standard 8 -> 20/);
  });

  test('the job exists only when the API key is configured, every 6 hours', async () => {
    assert.equal('exness_rates' in new Jobs(t.app).defs, false);
    t.app.exness.client = { configured: true };
    const defs = new Jobs(t.app).defs;
    assert.ok(defs.exness_rates);
    assert.equal(defs.exness_rates.due(7 * 3_600_000, 1), true);
    assert.equal(defs.exness_rates.due(5 * 3_600_000, 1), false);
    assert.equal(defs.exness_rates.due(5 * 3_600_000, null), true); // never ran: due at once
  });
});

describe('Exness client: partnerTier + lotCommission', () => {
  test('signed GETs on the documented paths, query as sent, keys lower-cased', async () => {
    const { generateKeyPairSync } = await import('node:crypto');
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const seed = privateKey.export({ format: 'der', type: 'pkcs8' }).subarray(-32);
    const pub = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32);
    const seen = [];
    const fetchImpl = async (url) => {
      seen.push(String(url));
      const body = String(url).includes('partner-state') ? { tier_id: 5, tier_name: 'Brilliant' } : { symbol: 'XAUUSDr', account_type: 'Raw Spread', multipliers: { Brilliant: 3, bad: 'x' } };
      return { ok: true, status: 200, headers: new Map(), text: async () => JSON.stringify(body), json: async () => body };
    };
    const c = createExnessClient({ env: { EXNESS_PARTNER_API_KEY: 'exnsk-TESTKEYID0123456789abcdef', EXNESS_PARTNER_API_SECRET: Buffer.concat([seed, pub]).toString('hex'), EXNESS_PARTNER_API_BASE: 'https://partner-api.example.test' }, fetchImpl, log: { warn() {} } });
    assert.deepEqual(await c.partnerTier(), { tier_id: 5, tier_name: 'Brilliant', tier_key: 'brilliant' });
    const r = await c.lotCommission({ symbol: 'XAUUSDr', accountType: 'Raw Spread' });
    assert.deepEqual(r.multipliers, { brilliant: 3 });
    assert.ok(seen[0].endsWith('/v1/partnership/partner-tier/partner-state'));
    assert.ok(seen[1].endsWith('/v1/partnership/lot-commission?symbol=XAUUSDr&account_type=Raw%20Spread'));
  });

  test('the map covers the four synced account types', () => {
    assert.deepEqual(RATE_MAP.map((m) => m.key), ['standard', 'pro', 'raw', 'standard_cent']);
  });
});
