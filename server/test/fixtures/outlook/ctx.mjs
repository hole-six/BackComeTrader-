// Fake hub data ctx over the recorded inputs (test/fixtures/outlook/inputs.json, recorded from our public endpoints).
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { DataStore } from '../../../lib/hubdata/store.mjs';
import { BINANCE_BTC } from '../../../lib/hubdata/outlook.mjs';

export const REC = JSON.parse(readFileSync(new URL('./inputs.json', import.meta.url), 'utf8'));
const toBar = (a) => ({ t: a[0], o: a[1], h: a[2], l: a[3], c: a[4], v: a[5] });

/** ctx with a temp data root seeded with the recorded files. opts: { now, drop: [market ids], env, aiClient, files: {rel: obj|null} } */
export function fakeCtx(opts = {}) {
  const root = mkdtempSync(join(tmpdir(), 'outlook-')), dir = join(root, 'data');
  const files = { ...REC.files, ...(opts.files || {}) };
  for (const [rel, obj] of Object.entries(files)) { if (obj == null) continue; const p = join(dir, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, JSON.stringify(obj)); }
  let now = opts.now || REC.now;
  const drop = new Set(opts.drop || []);
  const ctx = {
    store: new DataStore({ dir, log: { warn() {} } }),
    market: { bars: async (id) => { if (drop.has(id) || !REC.bars[id]) throw new Error('no bars ' + id); return { bars: REC.bars[id].map(toBar) }; } },
    net: { json: async (url) => { if (url !== BINANCE_BTC || drop.has('BTC')) throw new Error('offline ' + url); return REC.bars.BINANCE_BTC; } },
    env: { OUTLOOK_DB_PATH: join(root, 'outlook.db'), ...(opts.env || {}) },
    now: () => now, setNow: (t) => { now = t; },
    log: { info() {}, warn() {}, error() {} },
    aiClient: opts.aiClient,
    root, dir,
  };
  return ctx;
}
