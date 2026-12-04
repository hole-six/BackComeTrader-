// Market symbol catalog for the chart relay (/api/market/*).
// Every symbol the relay serves is listed here; requests for anything else are refused (no free-form upstream URLs).
//
// Ids are "<SRC>:<TICKER>":  VN:HPG (HOSE/HNX/UPCOM + indices) · US:AAPL (US stocks/ETFs) · FUT:ES (CME group futures)
//                            FX:EURUSD (spot forex) · M:DXY (macro series and world indices)
//                            hidden (not in the client rows): FX:XAUUSD / FX:XAGUSD spot metals (OANDA, else a Swissquote live
//                            price; the chart's XAUUSD / XAGUSD use them) and OA:SPX500USD … OANDA CFDs (offered to the client
//                            through /api/market/sources only when the OANDA account has them)
// VN and US lists come from catalog.json (scripts/market/build-catalog.mjs); the rest is defined below.
// Each entry: { id, disp, name, exch, cat, src, up (upstream: 'vn' | 'yahoo'), us (upstream symbol), session, daily }.
import { readFileSync } from 'node:fs';
import { OANDA_CFDS } from './oanda.mjs';

export const SYM_RE = /^(VN|US|FUT|FX|M|OA):[A-Z0-9][A-Z0-9.]{0,14}$/;

// CME group front-month continuous contracts (Yahoo "<root>=F"). [root, name, exchange, category]
const FUTURES = [
  ['ES', 'E-mini S&P 500', 'CME', 'index'], ['NQ', 'E-mini Nasdaq-100', 'CME', 'index'], ['YM', 'E-mini Dow ($5)', 'CBOT', 'index'],
  ['RTY', 'E-mini Russell 2000', 'CME', 'index'], ['MES', 'Micro E-mini S&P 500', 'CME', 'index'], ['MNQ', 'Micro E-mini Nasdaq-100', 'CME', 'index'],
  ['NKD', 'Nikkei 225 (USD)', 'CME', 'index'],
  ['GC', 'Gold', 'COMEX', 'commodity'], ['SI', 'Silver', 'COMEX', 'commodity'], ['HG', 'Copper', 'COMEX', 'commodity'],
  ['PL', 'Platinum', 'NYMEX', 'commodity'], ['PA', 'Palladium', 'NYMEX', 'commodity'], ['MGC', 'Micro Gold', 'COMEX', 'commodity'],
  ['CL', 'Crude Oil WTI', 'NYMEX', 'commodity'], ['BZ', 'Brent Crude Oil', 'NYMEX', 'commodity'], ['NG', 'Natural Gas', 'NYMEX', 'commodity'],
  ['RB', 'RBOB Gasoline', 'NYMEX', 'commodity'], ['HO', 'Heating Oil', 'NYMEX', 'commodity'],
  ['ZC', 'Corn', 'CBOT', 'commodity'], ['ZS', 'Soybeans', 'CBOT', 'commodity'], ['ZW', 'Wheat', 'CBOT', 'commodity'],
  ['ZM', 'Soybean Meal', 'CBOT', 'commodity'], ['ZL', 'Soybean Oil', 'CBOT', 'commodity'], ['LE', 'Live Cattle', 'CME', 'commodity'],
  ['HE', 'Lean Hogs', 'CME', 'commodity'], ['KC', 'Coffee', 'ICE', 'commodity'], ['SB', 'Sugar No.11', 'ICE', 'commodity'],
  ['CC', 'Cocoa', 'ICE', 'commodity', 'd'], ['CT', 'Cotton', 'ICE', 'commodity'],
  ['ZB', 'US Treasury Bond', 'CBOT', 'macro'], ['ZN', '10-Year T-Note', 'CBOT', 'macro'], ['ZF', '5-Year T-Note', 'CBOT', 'macro'],
  ['ZT', '2-Year T-Note', 'CBOT', 'macro'],
  ['6E', 'Euro FX', 'CME', 'forex'], ['6J', 'Japanese Yen', 'CME', 'forex'], ['6B', 'British Pound', 'CME', 'forex'],
  ['6A', 'Australian Dollar', 'CME', 'forex'], ['6C', 'Canadian Dollar', 'CME', 'forex'], ['6S', 'Swiss Franc', 'CME', 'forex'],
  ['6N', 'New Zealand Dollar', 'CME', 'forex'],
  ['BTC', 'Bitcoin', 'CME', 'crypto'], ['ETH', 'Ether', 'CME', 'crypto'],
];

const CCY = { EUR: 'Euro', USD: 'US Dollar', JPY: 'Japanese Yen', GBP: 'British Pound', AUD: 'Australian Dollar', CAD: 'Canadian Dollar',
  CHF: 'Swiss Franc', NZD: 'New Zealand Dollar', SGD: 'Singapore Dollar', HKD: 'Hong Kong Dollar', CNH: 'Chinese Yuan (offshore)',
  VND: 'Vietnamese Dong', THB: 'Thai Baht', MXN: 'Mexican Peso', ZAR: 'South African Rand', TRY: 'Turkish Lira', SEK: 'Swedish Krona',
  NOK: 'Norwegian Krone', KRW: 'South Korean Won', INR: 'Indian Rupee', IDR: 'Indonesian Rupiah', PLN: 'Polish Zloty' };
const FX_PAIRS = ['EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'USDCAD', 'USDCHF', 'NZDUSD', 'EURJPY', 'GBPJPY', 'EURGBP', 'EURCHF', 'EURAUD',
  'EURCAD', 'EURNZD', 'GBPAUD', 'GBPCAD', 'GBPCHF', 'GBPNZD', 'AUDJPY', 'AUDCAD', 'AUDCHF', 'AUDNZD', 'CADJPY', 'CADCHF', 'CHFJPY',
  'NZDJPY', 'NZDCAD', 'NZDCHF', 'USDSGD', 'USDHKD', 'USDCNH', 'USDVND', 'USDTHB', 'USDMXN', 'USDZAR', 'USDTRY', 'USDSEK', 'USDNOK',
  'USDKRW', 'USDINR', 'USDIDR', 'USDPLN'];

// Macro series and world indices (Yahoo symbols). [id, name, yahoo, category, session]
const MACRO = [
  ['DXY', 'US Dollar Index', 'DX-Y.NYB', 'macro', 'fx'], ['VIX', 'CBOE Volatility Index', '^VIX', 'macro', 'fx'],
  ['US10Y', 'US 10-Year Treasury Yield', '^TNX', 'macro', 'fx'], ['US30Y', 'US 30-Year Treasury Yield', '^TYX', 'macro', 'fx'],
  ['US05Y', 'US 5-Year Treasury Yield', '^FVX', 'macro', 'fx'], ['US13W', 'US 13-Week T-Bill Yield', '^IRX', 'macro', 'fx'],
  ['SPX', 'S&P 500 Index', '^GSPC', 'index', 'usstock'], ['NDX', 'Nasdaq-100 Index', '^NDX', 'index', 'usstock'],
  ['IXIC', 'Nasdaq Composite', '^IXIC', 'index', 'usstock'], ['DJI', 'Dow Jones Industrial Average', '^DJI', 'index', 'usstock'],
  ['RUT', 'Russell 2000 Index', '^RUT', 'index', 'usstock'], ['SOX', 'PHLX Semiconductor Index', '^SOX', 'index', 'usstock'],
  ['N225', 'Nikkei 225', '^N225', 'index', 'idx'], ['HSI', 'Hang Seng Index', '^HSI', 'index', 'idx'],
  ['SSEC', 'Shanghai Composite', '000001.SS', 'index', 'idx'], ['KOSPI', 'KOSPI Composite', '^KS11', 'index', 'idx'],
  ['TWII', 'Taiwan Weighted Index', '^TWII', 'index', 'idx'], ['STI', 'Straits Times Index', '^STI', 'index', 'idx'],
  ['NIFTY', 'Nifty 50', '^NSEI', 'index', 'idx'], ['ASX200', 'S&P/ASX 200', '^AXJO', 'index', 'idx'],
  ['DAX', 'DAX 40', '^GDAXI', 'index', 'idx'], ['FTSE', 'FTSE 100', '^FTSE', 'index', 'idx'], ['CAC40', 'CAC 40', '^FCHI', 'index', 'idx'],
  ['STOXX50', 'Euro Stoxx 50', '^STOXX50E', 'index', 'idx'],
];

// VN indices: [id, name, upstream symbol]
const VN_INDICES = [['VNINDEX', 'VN-Index', 'VNINDEX'], ['VN30', 'VN30 Index', 'VN30'], ['VN100', 'VN100 Index', 'VN100'],
  ['HNXINDEX', 'HNX-Index', 'HNX'], ['HNX30', 'HNX30 Index', 'HNX30'], ['UPCOMINDEX', 'UPCoM-Index', 'UPCOM']];

// VN index futures (HNX derivatives; VNDirect's generic front / next month codes, TradingView HNX:VN30F1!): [id, name, upstream]
const VN_DERIV = [['VN30F1M', 'VN30 Index Futures (front month)', 'VN30F1M'], ['VN30F2M', 'VN30 Index Futures (next month)', 'VN30F2M']];

const SRC_OF = { VN: 'VN', US: 'US', FUT: 'CME', FX: 'FX', M: 'MACRO', OA: 'OANDA' };
// spot metals: [id, name] (no Yahoo symbol: OANDA candles + stream, else only the Swissquote live price)
const SPOT_METALS = [['XAUUSD', 'Gold / US Dollar'], ['XAGUSD', 'Silver / US Dollar']];

export function buildCatalog(data = JSON.parse(readFileSync(new URL('./catalog.json', import.meta.url), 'utf8'))) {
  const list = [];
  const add = (pfx, disp, name, exch, cat, up, us, session, daily = false, hidden = false) => list.push({ id: `${pfx}:${disp}`, disp, name, exch, cat, src: SRC_OF[pfx], up, us, session, daily, hidden });
  for (const [id, name, us] of VN_INDICES) add('VN', id, name, 'VN', 'index', 'vn', us, 'vn');
  for (const [id, name, us] of VN_DERIV) add('VN', id, name, 'HNX', 'index', 'vn', us, 'vn');
  for (const [code, name, exch, t] of data.vn || []) add('VN', code, name, exch, 'stock', 'vn', code, 'vn');
  for (const [sym, name, t] of data.us || []) add('US', sym, name, t === 'e' ? 'ETF' : 'US', 'stock', 'yahoo', sym.replace('.', '-'), 'usstock');
  for (const [root, name, exch, cat, f] of FUTURES) add('FUT', root, name + ' Futures', exch, cat, 'yahoo', root + '=F', 'fx', f === 'd');
  for (const p of FX_PAIRS) add('FX', p, `${CCY[p.slice(0, 3)]} / ${CCY[p.slice(3)]}`, 'FX', 'forex', 'yahoo', p + '=X', 'fx');
  for (const [id, name, y, cat, session] of MACRO) add('M', id, name, cat === 'macro' ? 'MACRO' : 'INDEX', cat, 'yahoo', y, session);
  for (const [id, name] of SPOT_METALS) add('FX', id, name, 'FX', 'commodity', 'sq', null, 'fx', false, true);
  for (const [id, , name, cat] of OANDA_CFDS) add('OA', id.slice(3), name, 'OANDA', cat, 'oanda', null, 'fx', false, true);
  const byId = new Map();
  for (const s of list) if (SYM_RE.test(s.id) && !byId.has(s.id)) byId.set(s.id, s);
  const items = [...byId.values()];
  // compact rows for the client: [id, name, exchange, category(, extra)] where extra is 'd' (daily bars only) or the
  // market-hours session of a macro row ('fx' | 'usstock' | 'idx'); other sessions follow the prefix (VN, US, FUT/FX).
  const rows = items.filter((s) => !s.hidden).map((s) => (s.daily ? [s.id, s.name, s.exch, s.cat, 'd'] : s.src === 'MACRO' ? [s.id, s.name, s.exch, s.cat, s.session] : [s.id, s.name, s.exch, s.cat]));
  return { byId, items, rows, generated: data.generated || null };
}
