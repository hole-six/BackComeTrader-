// Economic calendar: deterministic classification of an event title (no AI). Used by server/integrations/hub-econ.mjs
// (fields cat / speech / info / freq / org / better) and by the page build (src/pages/tools/econcal.mjs: country names,
// regions, description texts from econ-info.mjs). Tables are ordered: the first matching rule wins. Tested in
// server/test/hub-econ.test.mjs.

// ---------------------------------------------------------------- countries
// code: flag key (/assets/img/tools/flags/<file>.svg), region: ap (Asia–Pacific) | eu (Europe) | am (Americas) |
// mea (Middle East–Africa) | w (world), ccy: currency, nq: extra Nasdaq "country" spellings (the English name always matches).
export const COUNTRIES = {
  // Asia–Pacific
  jp: { en: 'Japan', vi: 'Nhật Bản', region: 'ap', ccy: 'JPY' },
  cn: { en: 'China', vi: 'Trung Quốc', region: 'ap', ccy: 'CNY' },
  au: { en: 'Australia', vi: 'Úc', region: 'ap', ccy: 'AUD' },
  nz: { en: 'New Zealand', vi: 'New Zealand', region: 'ap', ccy: 'NZD' },
  in: { en: 'India', vi: 'Ấn Độ', region: 'ap', ccy: 'INR' },
  kr: { en: 'South Korea', vi: 'Hàn Quốc', region: 'ap', ccy: 'KRW', nq: ['Korea', 'Korea, Republic of'] },
  sg: { en: 'Singapore', vi: 'Singapore', region: 'ap', ccy: 'SGD' },
  hk: { en: 'Hong Kong', vi: 'Hồng Kông', region: 'ap', ccy: 'HKD' },
  vn: { en: 'Vietnam', vi: 'Việt Nam', region: 'ap', ccy: 'VND', nq: ['Viet Nam'] },
  id: { en: 'Indonesia', vi: 'Indonesia', region: 'ap', ccy: 'IDR' },
  my: { en: 'Malaysia', vi: 'Malaysia', region: 'ap', ccy: 'MYR' },
  th: { en: 'Thailand', vi: 'Thái Lan', region: 'ap', ccy: 'THB' },
  ph: { en: 'Philippines', vi: 'Philippines', region: 'ap', ccy: 'PHP' },
  tw: { en: 'Taiwan', vi: 'Đài Loan', region: 'ap', ccy: 'TWD' },
  // Europe
  eu: { en: 'Euro Area', vi: 'Khu vực đồng euro', region: 'eu', ccy: 'EUR', nq: ['Euro Zone', 'Eurozone', 'European Union'] },
  de: { en: 'Germany', vi: 'Đức', region: 'eu', ccy: 'EUR' },
  fr: { en: 'France', vi: 'Pháp', region: 'eu', ccy: 'EUR' },
  it: { en: 'Italy', vi: 'Ý', region: 'eu', ccy: 'EUR' },
  es: { en: 'Spain', vi: 'Tây Ban Nha', region: 'eu', ccy: 'EUR' },
  nl: { en: 'Netherlands', vi: 'Hà Lan', region: 'eu', ccy: 'EUR' },
  be: { en: 'Belgium', vi: 'Bỉ', region: 'eu', ccy: 'EUR' },
  at: { en: 'Austria', vi: 'Áo', region: 'eu', ccy: 'EUR' },
  ie: { en: 'Ireland', vi: 'Ireland', region: 'eu', ccy: 'EUR' },
  pt: { en: 'Portugal', vi: 'Bồ Đào Nha', region: 'eu', ccy: 'EUR' },
  gr: { en: 'Greece', vi: 'Hy Lạp', region: 'eu', ccy: 'EUR' },
  fi: { en: 'Finland', vi: 'Phần Lan', region: 'eu', ccy: 'EUR' },
  gb: { en: 'United Kingdom', vi: 'Anh', region: 'eu', ccy: 'GBP', nq: ['UK', 'Great Britain'] },
  ch: { en: 'Switzerland', vi: 'Thụy Sĩ', region: 'eu', ccy: 'CHF' },
  se: { en: 'Sweden', vi: 'Thụy Điển', region: 'eu', ccy: 'SEK' },
  no: { en: 'Norway', vi: 'Na Uy', region: 'eu', ccy: 'NOK' },
  dk: { en: 'Denmark', vi: 'Đan Mạch', region: 'eu', ccy: 'DKK' },
  pl: { en: 'Poland', vi: 'Ba Lan', region: 'eu', ccy: 'PLN' },
  cz: { en: 'Czech Republic', vi: 'Séc', region: 'eu', ccy: 'CZK', nq: ['Czechia'] },
  hu: { en: 'Hungary', vi: 'Hungary', region: 'eu', ccy: 'HUF' },
  ru: { en: 'Russia', vi: 'Nga', region: 'eu', ccy: 'RUB', nq: ['Russian Federation'] },
  tr: { en: 'Turkey', vi: 'Thổ Nhĩ Kỳ', region: 'eu', ccy: 'TRY', nq: ['Türkiye', 'Turkiye'] },
  // Americas
  us: { en: 'United States', vi: 'Mỹ', region: 'am', ccy: 'USD', nq: ['USA', 'US'] },
  ca: { en: 'Canada', vi: 'Canada', region: 'am', ccy: 'CAD' },
  mx: { en: 'Mexico', vi: 'Mexico', region: 'am', ccy: 'MXN' },
  br: { en: 'Brazil', vi: 'Brazil', region: 'am', ccy: 'BRL' },
  ar: { en: 'Argentina', vi: 'Argentina', region: 'am', ccy: 'ARS' },
  cl: { en: 'Chile', vi: 'Chile', region: 'am', ccy: 'CLP' },
  co: { en: 'Colombia', vi: 'Colombia', region: 'am', ccy: 'COP' },
  pe: { en: 'Peru', vi: 'Peru', region: 'am', ccy: 'PEN' },
  // Middle East – Africa
  za: { en: 'South Africa', vi: 'Nam Phi', region: 'mea', ccy: 'ZAR' },
  sa: { en: 'Saudi Arabia', vi: 'Ả Rập Xê Út', region: 'mea', ccy: 'SAR' },
  ae: { en: 'United Arab Emirates', vi: 'UAE', region: 'mea', ccy: 'AED', nq: ['UAE'] },
  il: { en: 'Israel', vi: 'Israel', region: 'mea', ccy: 'ILS' },
  eg: { en: 'Egypt', vi: 'Ai Cập', region: 'mea', ccy: 'EGP' },
  ng: { en: 'Nigeria', vi: 'Nigeria', region: 'mea', ccy: 'NGN' },
  qa: { en: 'Qatar', vi: 'Qatar', region: 'mea', ccy: 'QAR' },
  kw: { en: 'Kuwait', vi: 'Kuwait', region: 'mea', ccy: 'KWD' },
  // not a country: OPEC, G7/G20 meetings …
  world: { en: 'Global', vi: 'Toàn cầu', region: 'w', ccy: 'ALL' },
};
export const REGIONS = ['ap', 'eu', 'am', 'mea', 'w'];

const NQ_NAME = new Map();
for (const [code, c] of Object.entries(COUNTRIES)) {
  if (code === 'world') continue;
  for (const n of [c.en, ...(c.nq || [])]) NQ_NAME.set(n.toLowerCase(), code);
}
/** Nasdaq "country" → { code, ccy } or null when unknown. */
export function nasdaqCountry(name) {
  const code = NQ_NAME.get(String(name || '').trim().toLowerCase());
  return code ? { code, ccy: COUNTRIES[code].ccy } : null;
}

// ---------------------------------------------------------------- categories
export const CATS = ['employment', 'activity', 'inflation', 'credit', 'cb', 'confidence', 'balance', 'bonds', 'other'];

const SPEECH = /\b(?:speaks|speech|testifies|testimony|remarks)\b/i;
const CB_WORDS = /\b(?:fed|fomc|ecb|boe|mpc|boj|rba|rbnz|boc|snb|pboc|rbi|bcb|banxico|sarb|cbrt|riksbank|norges|buba|bundesbank|lagarde|powell|bailey|ueda|bullock|macklem|schlegel|central bank|monetary policy|governor|gov)\b/i;
const HOLIDAY = /\bholiday\b|\bbank holiday\b|\bmarkets? closed\b/i;

// first match wins; the bonds and central-bank rules sit before the others ("Fed's Balance Sheet" is not a "balance")
const CAT_RULES = [
  ['bonds', /\bauction\b|\b(?:bond|note|bill|gilt|bobl|bund|btp|oat|btf|letras|jgb|schatz)s?\b.*\b(?:yield|auction)\b|\byield\b/i],
  ['cb', /\b(?:interest rate decision|rate decision|policy rate|cash rate|bank rate|funds rate|refinancing rate|deposit facility|deposit rate|overnight rate|lending facility|loan prime rate|repo rate|reverse repo|cash reserve ratio|reserve requirement|selic|fomc|beige book|meeting minutes|minutes|meeting accounts|monetary policy|rate statement|policy statement|press conference|outlook report|financial stability|balance sheet|reserve balances|mpc|economic projections|policy assessment)\b/i],
  ['inflation', /\b(?:cpi|hicp|rpi|ppi|pce price|pce|inflation|deflator|price index|prices|ppi input|ppi output|gdp price|gdp chain price|implicit price|price indicator)\b/i],
  ['employment', /\b(?:employment|payrolls?|non-?farm|unemployment|jobless|claims|claimant|jobs?|job openings|job cuts|layoffs|labou?r|earnings|wages?|wage price|hiring|participation rate|caged|productivity|jobs\/applications)\b/i],
  ['credit', /\b(?:credit|lending|loans?|mortgage|money supply|m1|m2|m3|m4|monetary base|deposits|bank lending|consumer credit|borrowing)\b/i],
  ['confidence', /\b(?:confidence|sentiment|optimism|climate|zew|ifo|sentix|tankan|economy watchers|business conditions|barometer|expectations|outlook survey|business outlook|nfib|kof)\b/i],
  ['balance', /\b(?:trade balance|balance of trade|balance of payments|current account|budget|fiscal|deficit|surplus|exports?|imports?|terms of trade|tic|foreign direct investment|fdi|reserves?|debt|net exports|capital flows|exchange flows|treasury currency)\b/i],
  ['activity', /\b(?:gdp|gdpnow|pmi|production|output|retail|sales|orders|spending|consumption|housing|home|homes|building|construction|permits|approvals|consents|starts|inventor(?:y|ies)|stocks?|storage|capacity|manufacturing|services|industrial|profits|vehicle|redbook|leading|crude|oil|gas|capex|capital expenditure|activity|income|dairy|milk|hpi|house price|investment|tertiary|machinery|shipments|business index|durables?|registrations?|weekly statistical|index)\b/i],
];
/** Category key (CATS) for a title; holidays and unknown titles are "other". */
export function category(title) {
  const s = String(title || '');
  if (HOLIDAY.test(s)) return 'other';
  if (SPEECH.test(s)) return CB_WORDS.test(s) ? 'cb' : 'other';
  if (/\b(?:cftc|opec|election|referendum|summit|g7|g20|eu economic|eurogroup|ecofin)\b/i.test(s)) return 'other';
  for (const [k, re] of CAT_RULES) if (re.test(s)) return k;
  return 'other';
}
export const isSpeech = (title) => SPEECH.test(String(title || ''));
export const isHoliday = (title) => HOLIDAY.test(String(title || ''));

// ---------------------------------------------------------------- direction (which way is "better")
// -1: a lower actual than forecast is better (fewer jobless, lower inflation, smaller deficit); 1: higher is better;
// 0: no direction (speeches, auctions, inventories, positioning, rate decisions…)
const DIR_NONE = /speaks|speech|meeting|minutes|statement|press conference|election|holiday|auction|inventor|storage|stock\b|cftc|bulletin|testif|summit|report\b|outlook|interest rate|rate decision|policy rate|cash rate|bank rate|funds rate|refinancing|deposit facility|overnight rate|loan prime|repo rate|reserve ratio|beige book|balance sheet|reserve balances|projections|forex intervention|reserves/i;
const DIR_DOWN = [
  /unemployment|jobless|claims|claimant|job cuts|layoffs|redundanc/i,                           // labour slack
  /\b(?:cpi|hicp|rpi|ppi|pce price|inflation|deflator|gdp price|gdp chain price|implicit price|import prices?|shop prices?|prices paid)\b|\bism .*prices\b/i, // inflation
  /\bdeficit\b|unit labou?r costs|debt-to-gdp/i,
];
const DIR_UP_FIRST = /commodity prices|house price|hpi|gdt price|globaldairytrade|dairy|milk|terms of trade|wage|earnings|budget (?:balance|surplus)|trade balance|current account/i;
export function direction(title) {
  const s = String(title || '');
  if (DIR_NONE.test(s)) return 0;
  if (DIR_UP_FIRST.test(s)) return 1;
  return DIR_DOWN.some((re) => re.test(s)) ? -1 : 1;
}

// ---------------------------------------------------------------- what it measures (description key), frequency, publisher
// [key, rule]; texts live in server/lib/econ-info.mjs (VI + EN), keyed by the same names.
export const INFO_RULES = [
  ['holiday', HOLIDAY],
  ['speech', SPEECH],
  ['press_conf', /press conference/i],
  ['minutes', /minutes|meeting accounts/i],
  ['beige_book', /beige book/i],
  ['rate_statement', /rate statement|policy statement|fomc statement|monetary policy statement|monetary policy summary|policy assessment|outlook report|economic projections/i],
  ['rate_decision', /interest rate decision|rate decision|policy rate|cash rate|bank rate(?! votes)|funds rate|refinancing rate|deposit facility rate|overnight rate|loan prime rate|repo rate|selic|cash reserve ratio|reserve requirement/i],
  ['rate_votes', /rate votes/i],
  ['balance_sheet', /balance sheet|reserve balances/i],
  ['dairy', /dairy|milk auction|\bgdt\b/i],
  ['bill_auction', /\b(?:bill|btf|letras)\b.*auction|\d+-(?:month|week) .*auction/i],
  ['bond_auction', /\bauction\b/i],
  ['cftc', /cftc/i],
  ['opec', /opec/i],
  ['election', /election|referendum/i],
  ['core_pce', /core pce/i],
  ['pce', /pce price/i],
  ['core_cpi', /core cpi|cpi ex|hicp ex|trimmed mean cpi|median cpi|common cpi|national core cpi|tokyo core cpi/i],
  ['cpi', /\bcpi\b|\bhicp\b|\brpi\b|consumer price|shop price/i],
  ['ppi', /\bppi\b|producer price/i],
  ['import_prices', /import price|export price/i],
  ['inflation_exp', /inflation expectations|inflation gauge/i],
  ['commodity', /commodity prices/i],
  ['gdp_price', /gdp (?:price|chain price|deflator)|implicit price/i],
  ['gdpnow', /gdpnow/i],
  ['current_account', /current account|balance of payments/i],
  ['budget', /budget|fiscal|deficit|surplus|debt-to-gdp/i],
  ['capex', /capital spending|capital expenditure|capex|operating profits|business investment|private capital/i],
  ['gdp', /\bgdp\b/i],
  ['adp', /\badp\b/i],
  ['nfp', /non-?farm (?:employment change|payrolls)|nonfarm payrolls/i],
  ['cont_claims', /continuing (?:jobless )?claims/i],
  ['claims', /jobless claims|unemployment claims|initial claims/i],
  ['claimant', /claimant count/i],
  ['unemployment', /unemployment rate/i],
  ['jolts', /jolts|job openings/i],
  ['job_cuts', /job cuts|layoffs/i],
  ['earnings', /earnings|wage|labou?r cost/i],
  ['productivity', /productivity/i],
  ['employment_change', /employment change|employment|payrolls|caged|jobs\/applications/i],
  ['retail_sales', /retail sales|retail monitor|redbook/i],
  ['pmi_comp', /composite pmi|manufacturing & services pmi|construction pmi|ivey pmi|\baig (?:manufacturing|construction|services)/i],
  ['pmi_svc', /services pmi|non-manufacturing pmi|ism (?:services|non-manufacturing)(?! prices| employment| new orders| business)/i],
  ['pmi_mfg', /manufacturing pmi|ism manufacturing(?! prices| employment| new orders)/i],
  ['regional_survey', /empire state|philly fed|philadelphia fed|richmond|dallas fed|kansas city fed|kc fed|chicago pmi|texas services|ism .*(?:employment|new orders|prices|business activity)/i],
  ['industrial_prod', /industrial production|manufacturing production|manufacturing output|capacity utili[sz]ation|industrial output/i],
  ['durable', /durable|durables/i],
  ['factory_orders', /factory orders|machinery orders|construction orders|core machinery/i],
  ['housing', /housing starts|building permits|building approvals|building consents|house approvals|construction spending|construction output/i],
  ['home_sales', /home sales/i],
  ['hpi', /\bhpi\b|house price/i],
  ['trade_balance', /trade balance|balance of trade|exports|imports|terms of trade|trade index/i],
  ['vehicle_sales', /vehicle sales|car sales|car registrations?|new car|vehicle registrations?/i],
  ['consumer_conf', /consumer (?:confidence|sentiment|climate)|gfk|uom|westpac consumer/i],
  ['investor_conf', /zew|sentix|investor confidence/i],
  ['business_conf', /business (?:confidence|climate|conditions|sentiment)|ifo|tankan|economy watchers|nab business|kof|optimism/i],
  ['leading', /leading index|leading indicator|leading economic/i],
  ['crude', /crude oil|api weekly/i],
  ['natgas', /natural gas/i],
  ['money_supply', /money supply|monetary base|\bm[1-4]\b/i],
  ['credit', /consumer credit|private sector credit|mortgage|lending|new loans|bank loans/i],
  ['income_spending', /personal (?:income|spending)|household spending|consumer spending|household consumption/i],
  ['reserves', /reserves|reserve assets/i],
];
const INFO_FREQ = {
  claims: 'w', cont_claims: 'w', crude: 'w', natgas: 'w', cftc: 'w', bill_auction: 'w', gdp: 'q', gdp_price: 'q', current_account: 'q',
  productivity: 'q', balance_sheet: 'w', capex: 'q', rate_decision: 'mt', rate_statement: 'mt', minutes: 'mt', press_conf: 'mt', rate_votes: 'mt', beige_book: 'mt', gdpnow: 'x',
};
/** Description key (econ-info.mjs) or null. */
export function infoKey(title) {
  const s = String(title || '');
  for (const [k, re] of INFO_RULES) if (re.test(s)) return k;
  return null;
}
/** Frequency: w weekly | m monthly | q quarterly | mt per policy meeting | x several times a month | '' unknown. */
export function frequency(title, key = infoKey(title)) {
  const s = String(title || '');
  if (/\bw\/w\b|redbook/i.test(s)) return 'w';
  if (/\bq\/q\b|quarterly|\bq\/y\b/i.test(s) || /tankan/i.test(s)) return 'q';
  if (/\bm\/m\b|\b3m\/y\b/i.test(s)) return 'm';
  if (key && INFO_FREQ[key]) return INFO_FREQ[key];
  if (!key || ['speech', 'holiday', 'election', 'opec', 'bond_auction'].includes(key)) return '';
  return 'm';
}

// publisher: brand in the title first, then a US table, then the country's statistics office / central bank
const BRAND = [
  [/\bism\b(?! .*chicago)/i, 'ISM'], [/chicago pmi/i, 'ISM-Chicago'], [/\bhcob\b/i, 'HCOB / S&P Global'], [/ratingdog/i, 'RatingDog / S&P Global'],
  [/caixin/i, 'Caixin / S&P Global'], [/au jibun/i, 'au Jibun Bank / S&P Global'], [/judo bank/i, 'Judo Bank / S&P Global'], [/\bhsbc\b/i, 'HSBC / S&P Global'],
  [/procure\.ch/i, 'procure.ch'], [/s&p global/i, 'S&P Global'], [/s&p\/cs/i, 'S&P Dow Jones Indices'], [/\bzew\b/i, 'ZEW'], [/\bifo\b/i, 'Ifo Institute'],
  [/\bgfk\b/i, 'GfK'], [/sentix/i, 'Sentix'], [/\bnab\b/i, 'NAB'], [/westpac/i, 'Westpac'], [/\banz\b/i, 'ANZ'], [/\bbrc\b/i, 'BRC'],
  [/nationwide/i, 'Nationwide'], [/halifax/i, 'Halifax'], [/rightmove/i, 'Rightmove'], [/\bkof\b/i, 'KOF'], [/tankan/i, 'Bank of Japan'],
  [/\bcb (?:consumer|leading)/i, 'Conference Board'], [/\buom\b/i, 'University of Michigan'], [/redbook/i, 'Redbook Research'],
  [/challenger/i, 'Challenger, Gray & Christmas'], [/\badp\b/i, 'ADP'], [/\bapi weekly/i, 'API'], [/\bcftc\b/i, 'CFTC'], [/\bopec\b/i, 'OPEC'],
  [/gdt|globaldairytrade/i, 'Global Dairy Trade'], [/empire state/i, 'New York Fed'], [/philly fed|philadelphia fed/i, 'Philadelphia Fed'],
  [/richmond/i, 'Richmond Fed'], [/dallas fed|texas services/i, 'Dallas Fed'], [/atlanta fed|gdpnow/i, 'Atlanta Fed'], [/kansas city fed|kc fed/i, 'Kansas City Fed'],
  [/ibd\/tipp|rcm\/tipp/i, 'TIPP'], [/ivey/i, 'Ivey Business School'], [/\baig\b/i, 'Ai Group'], [/omdia/i, 'Omdia'], [/economy watchers/i, 'Cabinet Office (Japan)'], [/beige book/i, 'Federal Reserve'], [/\bjolts\b/i, 'BLS'],
];
const US_ORG = {
  cpi: 'BLS', core_cpi: 'BLS', ppi: 'BLS', import_prices: 'BLS', nfp: 'BLS', unemployment: 'BLS', earnings: 'BLS', productivity: 'BLS', employment_change: 'BLS',
  claims: 'U.S. Department of Labor', cont_claims: 'U.S. Department of Labor', gdp: 'BEA', gdp_price: 'BEA', pce: 'BEA', core_pce: 'BEA',
  income_spending: 'BEA', trade_balance: 'BEA / Census Bureau', current_account: 'BEA', retail_sales: 'Census Bureau', durable: 'Census Bureau',
  factory_orders: 'Census Bureau', housing: 'Census Bureau', industrial_prod: 'Federal Reserve', budget: 'U.S. Treasury', bond_auction: 'U.S. Treasury',
  bill_auction: 'U.S. Treasury', crude: 'EIA', natgas: 'EIA', credit: 'Federal Reserve', money_supply: 'Federal Reserve', inflation_exp: 'University of Michigan',
};
const STATS = {
  eu: 'Eurostat', de: 'Destatis', fr: 'INSEE', it: 'ISTAT', es: 'INE', nl: 'CBS', be: 'Statbel', at: 'Statistik Austria', ie: 'CSO', pt: 'INE Portugal',
  gr: 'ELSTAT', fi: 'Statistics Finland', gb: 'ONS', ch: 'FSO', se: 'Statistics Sweden', no: 'Statistics Norway', dk: 'Statistics Denmark', pl: 'GUS',
  cz: 'CZSO', hu: 'KSH', ru: 'Rosstat', tr: 'TurkStat', jp: 'Statistics Bureau of Japan', cn: 'NBS', au: 'ABS', nz: 'Stats NZ', in: 'MOSPI',
  kr: 'Statistics Korea', sg: 'SingStat', hk: 'C&SD', vn: 'GSO', id: 'BPS', my: 'DOSM', th: 'NSO Thailand', ph: 'PSA', tw: 'DGBAS', ca: 'Statistics Canada',
  mx: 'INEGI', br: 'IBGE', ar: 'INDEC', cl: 'INE Chile', co: 'DANE', pe: 'INEI', za: 'Stats SA', sa: 'GASTAT', ae: 'FCSC', il: 'CBS Israel', eg: 'CAPMAS',
  ng: 'NBS Nigeria',
};
const CBANK = {
  us: 'Federal Reserve', eu: 'ECB', de: 'Bundesbank', fr: 'Banque de France', it: "Banca d'Italia", es: 'Banco de España', gb: 'Bank of England',
  jp: 'Bank of Japan', cn: "People's Bank of China", au: 'RBA', nz: 'RBNZ', ca: 'Bank of Canada', ch: 'SNB', in: 'RBI', kr: 'Bank of Korea',
  br: 'Banco Central do Brasil', mx: 'Banxico', za: 'SARB', ru: 'Bank of Russia', tr: 'CBRT', se: 'Riksbank', no: 'Norges Bank', dk: 'Danmarks Nationalbank',
  pl: 'NBP', cz: 'CNB', hu: 'MNB', sg: 'MAS', hk: 'HKMA', id: 'Bank Indonesia', my: 'Bank Negara Malaysia', th: 'Bank of Thailand', ph: 'BSP',
  tw: 'CBC Taiwan', vn: 'SBV', cl: 'Banco Central de Chile', co: 'Banco de la República', pe: 'BCRP', ar: 'BCRA', sa: 'SAMA', il: 'Bank of Israel',
};
/** Publisher of the figure ('' when we do not know it). */
export function publisher(title, country, cat = category(title), key = infoKey(title)) {
  const s = String(title || '');
  for (const [re, org] of BRAND) if (re.test(s)) return org;
  if (['holiday', 'speech', 'election', 'opec'].includes(key) || cat === 'other') return '';
  if (cat === 'cb' || cat === 'credit' || key === 'reserves' || key === 'balance_sheet') return (country === 'us' && US_ORG[key]) || CBANK[country] || '';
  if (key && key.startsWith('pmi_')) {   // PMI names without a brand: the official one in China, else the S&P Global family
    if (country === 'cn') return STATS.cn;
    if (country === 'ch') return 'procure.ch';
    return COUNTRIES[country]?.ccy === 'EUR' ? 'HCOB / S&P Global' : 'S&P Global';
  }
  if (country === 'us') return US_ORG[key] || '';
  if (cat === 'bonds') return '';
  return STATS[country] || '';
}

/** All derived fields for one event title (+ its country). */
export function classify(title, country) {
  const cat = category(title), key = infoKey(title);
  return { cat, speech: isSpeech(title), info: key, freq: frequency(title, key), org: publisher(title, country, cat, key), dir: direction(title) };
}
