// Refresh the build-time Fear & Greed snapshot (src/data/tools/feargreed.json) that the tool pages render before the
// browser loads /data/sentiment/fear-greed.json. Same code path as the server job (server/integrations/hub-sentiment.mjs):
// CoinMarketCap's Keyless Public API (latest + historical), no key.
//
//   node devtools/fear-greed-snapshot.mjs              live (pro-api.coinmarketcap.com/public-api)
//   node devtools/fear-greed-snapshot.mjs --fixtures   from server/test/fixtures/sentiment (offline)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openDb, storeDaily, storeTick, buildFile, parseCmcLatest, parseCmcHistorical, CMC_KEYLESS } from '../server/integrations/hub-sentiment.mjs';

const ROOT = new URL('../', import.meta.url);
const offline = process.argv.includes('--fixtures');
const fx = (f) => JSON.parse(readFileSync(new URL(`server/test/fixtures/sentiment/${f}`, ROOT), 'utf8'));
const get = async (path) => { const r = await fetch(CMC_KEYLESS + path, { headers: { accept: 'application/json', 'user-agent': 'BackComTrader/1.0 (+https://backcomtrader.vn)' } }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); };

const latest = offline ? fx('cmc-latest.json') : await get('/v3/fear-and-greed/latest');
const hist = offline ? fx('cmc-historical.json') : await get('/v3/fear-and-greed/historical?limit=500');
const at = offline ? Date.parse(readFileSync(new URL('server/test/fixtures/sentiment/captured-at.txt', ROOT), 'utf8').trim()) : Date.now();
const db = openDb(':memory:');
storeDaily(db, 'cmc', parseCmcHistorical(hist));
storeTick(db, 'cmc', parseCmcLatest(latest), at);
const file = buildFile(db, 'cmc', at, 'keyless');
const out = fileURLToPath(new URL('src/data/tools/feargreed.json', ROOT));
writeFileSync(out, JSON.stringify(file) + '\n');
console.log(`${out}: now ${file.now.v} (${file.now.k}) @ ${new Date(file.now.t).toISOString()}, ${file.history.length} days`);
