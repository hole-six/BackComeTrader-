#!/usr/bin/env node
// Regenerates server/lib/market/catalog.json: the VN and US stock lists the chart symbol search uses.
//
//   node scripts/market/build-catalog.mjs            # fetch both lists and rewrite the JSON
//
// Sources (public, keyless; fetched once here, the JSON is committed and served by /api/market/symbols):
//   VN  https://api-finfo.vndirect.com.vn/v4/stocks  (listed STOCK / ETF / fund certificates on HOSE, HNX, UPCOM)
//   US  https://api.nasdaq.com/api/screener/stocks   (all NYSE/Nasdaq/AMEX listings; we keep market cap >= US$1 B)
//       https://api.nasdaq.com/api/screener/etf      (names for a curated list of widely traded ETFs)
// CME futures, forex pairs, VN indices and macro series are defined in code (server/lib/market/catalog.mjs).
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'server', 'lib', 'market', 'catalog.json');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const US_MIN_CAP = 1e9;
const ETFS = ['SPY', 'IVV', 'VOO', 'QQQ', 'QQQM', 'DIA', 'IWM', 'VTI', 'RSP', 'VUG', 'VTV', 'SCHD', 'VEA', 'VWO', 'EFA', 'EEM',
  'GLD', 'IAU', 'SLV', 'USO', 'UNG', 'DBC', 'TLT', 'IEF', 'SHY', 'BND', 'AGG', 'LQD', 'HYG', 'TIP', 'XLF', 'XLK', 'XLE', 'XLV', 'XLI',
  'XLY', 'XLP', 'XLU', 'XLB', 'XLRE', 'XLC', 'SMH', 'SOXX', 'XBI', 'IBB', 'KRE', 'XHB', 'ITB', 'XOP', 'OIH', 'GDX', 'GDXJ', 'URA', 'TAN',
  'ICLN', 'ARKK', 'KWEB', 'FXI', 'MCHI', 'EWJ', 'EWZ', 'EWY', 'EWT', 'INDA', 'VNM', 'IBIT', 'FBTC', 'ETHA', 'BITO', 'TQQQ', 'SQQQ',
  'SPXL', 'SPXS', 'SOXL', 'SOXS', 'UVXY', 'VXX', 'JEPI', 'JEPQ', 'TSLL', 'NVDL'];

async function json(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}

const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
// "Công ty Cổ phần Tập đoàn Hòa Phát" -> "Tập đoàn Hòa Phát"
function vnName(s) {
  return clean(s).replace(/^(tổng\s+)?(công ty|cty)\s+(cổ phần|cp)\s+/i, (m, t) => (t ? 'Tổng ' : ''))
    .replace(/^ctcp\s+/i, '').replace(/^ngân hàng thương mại cổ phần\s+/i, 'Ngân hàng ').replace(/^./, (c) => c.toUpperCase());
}
// "Hewlett Packard Enterprise Company Common Stock" -> "Hewlett Packard Enterprise Company"
function usName(s) {
  return clean(s)
    .replace(/\s*\(?(each|representing)\b.*$/i, '')
    .replace(/\s+(American Depositary Shares?|ADS|ADR|Sponsored ADR|Common Stock|Common Shares|Ordinary Shares|Class [A-C] Ordinary Shares|Subordinate Voting Shares|Units?|Shares of Beneficial Interest|New|Registered Shares)\b.*$/i, '')
    .replace(/[,\s]+$/, '');
}

const vnRaw = (await json('https://api-finfo.vndirect.com.vn/v4/stocks?q=status:listed&size=9999&fields=code,type,floor,companyName,shortName')).data;
const vn = vnRaw
  .filter((x) => ['STOCK', 'ETF', 'IFC'].includes(x.type) && ['HOSE', 'HNX', 'UPCOM'].includes(x.floor) && /^[A-Z0-9]{3,10}$/.test(x.code))
  .map((x) => [x.code, vnName(x.companyName || x.shortName) || x.code, x.floor, x.type === 'STOCK' ? 's' : 'e'])
  .sort((a, b) => a[0].localeCompare(b[0]));

const usRows = (await json('https://api.nasdaq.com/api/screener/stocks?tableonly=true&download=true')).data.rows;
const us = usRows
  .filter((r) => +r.marketCap >= US_MIN_CAP)
  .map((r) => [r.symbol.replace('/', '.').trim(), usName(r.name) || r.symbol, +r.marketCap])
  .filter((r) => /^[A-Z]{1,5}(\.[A-Z])?$/.test(r[0]))
  .sort((a, b) => b[2] - a[2])
  .map(([s, n]) => [s, n, 's']);
const etfRows = (await json('https://api.nasdaq.com/api/screener/etf?tableonly=true&download=true')).data.data.rows;
const etfName = Object.fromEntries(etfRows.map((r) => [r.symbol, clean(r.companyName)]));
const have = new Set(us.map((r) => r[0]));
for (const s of ETFS) if (!have.has(s) && etfName[s]) us.push([s, etfName[s], 'e']);

const out = { v: 1, generated: new Date().toISOString().slice(0, 10), sources: { vn: 'api-finfo.vndirect.com.vn', us: 'api.nasdaq.com screener (market cap >= 1B) + curated ETFs' }, vn, us };
writeFileSync(OUT, JSON.stringify(out) + '\n');
console.log(`catalog: ${vn.length} VN, ${us.length} US -> ${OUT}`);
