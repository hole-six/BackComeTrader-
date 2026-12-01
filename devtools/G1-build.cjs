// G1-entity-facts: build src/data/geo/entities/<slug>.json for brokers + exchanges.
// Every value below was read from a page opened on 2026-12-01; raw captures are in docs/research/G1-entity-facts/.
// Run: node devtools/G1-build.cjs   (from project root or devtools/)
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, '..', 'src', 'data', 'geo', 'entities');
const C = '2026-12-01';
const F = (value, source, note) => (note ? { value, source, checked: C, note } : { value, source, checked: C });

const bcVI = s => `https://backcom.io/vi/broker/${s}`;
const bcEN = s => `https://backcom.io/en/broker/${s}`;
const bcEX = s => `https://backcom.io/en/exchange/${s}`;
const BC_VI_EXCHANGE = 'https://backcom.io/vi/exchange';
const DECREE = 'https://luatvietnam.vn/tai-chinh/nghi-dinh-284-2026-nd-cp-xu-phat-vi-pham-hanh-chinh-ve-tai-san-ma-hoa-va-thi-truong-440680-d1.html';
const CYSEC = 'https://www.cysec.gov.cy/en-GB/entities/investment-firms/cypriot/';
const FSASC = 'https://fsaseychelles.sc/regulated-entities/capital-markets';
const fca = n => `https://register.fca.org.uk/s/search?q=${n}&type=Companies`;

// register_check helpers
const rcCy = (lic, date) => ({ register: CYSEC, result: `licence ${lic} found on the CySEC Cypriot investment firms list (licence date ${date})` });
const rcSc = entity => ({ register: FSASC, result: `${entity} listed under Securities Dealer; the list does not display licence numbers` });
const rcFca = (ref, name) => ({ register: fca(ref), result: `reference ${ref} returns "${name}" on the FCA register search; authorisation status not read` });
const NOT = { register: null, result: 'not checked on the regulator register' };

// rate table -> backcom_rebate items; null cells are skipped
function table(accounts, rows, extra = {}) {
  const out = [];
  for (const [product, ...vals] of rows) vals.forEach((v, i) => { if (v !== null) out.push({ account: accounts[i], product, rebate: v, unit: 'USD/lot', ...extra }); });
  return out;
}

function write(e) {
  const sources = new Set(e.sources || []);
  const walk = o => { if (o && typeof o === 'object') { if (typeof o.source === 'string') sources.add(o.source); if (o.register) sources.add(o.register); Object.values(o).forEach(walk); } };
  walk(e.fields);
  e.sources = [...sources];
  fs.writeFileSync(path.join(OUT, e.slug + '.json'), JSON.stringify(e, null, 2) + '\n');
  console.log('wrote', e.slug, Object.keys(e.fields).length, 'fields,', e.unknown.length, 'unknown');
}

// common broker backcom fields
function bcBroker(slug, o) {
  const f = {};
  f.backcom_referral_code = F(o.code, bcVI(slug), o.codeNote);
  if (o.ibShare != null) f.backcom_ib_share_pct = F(o.ibShare, bcVI(slug));
  f.backcom_rebate = F(o.rebates, bcVI(slug), o.rebateNote);
  f.backcom_rebate_basis = F(o.basis, bcEN(slug));
  f.backcom_rates_effective = F(o.effective, bcVI(slug));
  f.rebate_payout = F(o.payout, bcVI(slug));
  if (o.payoutTime) f.rebate_payout_time = F(o.payoutTime, bcEN(slug), o.payoutTimeNote);
  if (o.method) f.rebate_payout_method = F(o.method, bcEN(slug));
  if (o.minPayout != null) f.rebate_min_payout_usd = F(o.minPayout, bcEN(slug), o.minPayoutNote);
  if (o.currency) f.rebate_payment_currency = F(o.currency, bcEN(slug));
  f.rebate_exclusions = F(o.exclusions, bcEN(slug));
  if (o.traders) f.backcom_traders_joined = F(o.traders, bcEN(slug));
  return f;
}
const STD_EXCL = b => [
  'Trades placed before the account was linked to Backcom.io',
  `Trades that ${b} excludes from partner commission under its own terms`,
  'Account types or instruments without a rate in the Backcom.io rebate table'
];
const BC_UNKNOWN_IB = 'backcom_ib_share_pct';

// ---------------------------------------------------------------- brokers
const brokers = [];

// Exness
brokers.push({
  slug: 'exness', name: 'Exness', type: 'broker', aliases: ['Exness Group'], website: 'https://www.exness.com',
  summary: {
    vi: 'Exness là nhà môi giới CFD đa tài sản; website ghi thành lập năm 2008 và khách hàng quốc tế được phục vụ bởi các pháp nhân như Exness (SC) Ltd (FSA Seychelles, giấy phép SD025). Backcom.io hoàn 100% hoa hồng IB, trả hằng ngày vào tài khoản giao dịch.',
    en: 'Exness is a multi-asset CFD broker; its website states it was established in 2008, and international clients are served by entities such as Exness (SC) Ltd (Seychelles FSA licence SD025). Backcom.io passes on 100% of the IB commission, paid daily into the trading account.'
  },
  fields: {
    founded: F(2008, 'https://www.exness.com/trading/', 'Page text: "Established in 2008"'),
    regulators: F([
      { name: 'FSA', country: 'Seychelles', entity: 'Exness (SC) Ltd', license: 'SD025', register_check: rcSc('Exness (SC) Ltd') },
      { name: 'FSCA', country: 'South Africa', entity: 'Exness (SC) Ltd', license: null, note: 'Authorised as an Over-The-Counter Derivatives Provider (ODP); number not stated in the footer', register_check: NOT },
      { name: 'CBCS', country: 'Curaçao', entity: 'Exness B.V.', license: '0003LSI', register_check: NOT },
      { name: 'FSC', country: 'British Virgin Islands', entity: 'Exness (VG) Ltd', license: 'SIBA/L/20/1133', register_check: NOT },
      { name: 'FSC', country: 'Belize', entity: 'Exness (BZ) Ltd.', license: '9110312', register_check: NOT },
      { name: 'FSC', country: 'Mauritius', entity: 'Exness (MU) Ltd', license: 'GB20025294', register_check: NOT },
      { name: 'CySEC', country: 'Cyprus', entity: 'Exness (Cy) Ltd', license: '178/12', source: CYSEC, note: 'Not named in the exness.com footer; backcom.io states this entity does not serve retail clients', register_check: rcCy('178/12', '05/09/2012') },
      { name: 'FCA', country: 'United Kingdom', entity: 'Exness (UK) Ltd', license: '730729', source: fca(730729), note: 'Not named in the exness.com footer; backcom.io states this entity does not serve retail clients', register_check: rcFca(730729, 'Exness (UK) Ltd') }
    ], 'https://www.exness.com/about-us/', 'Footer entity list read via the r.jina.ai reader (exness.com shows only a sign-in prompt to the local network)'),
    restricted_regions: F('The entities above do not offer services to residents of certain jurisdictions including the USA, Canada, Iran, North Korea, Europe, the United Kingdom, Russia, Belarus and others.', 'https://www.exness.com/about-us/'),
    vietnam_access: F('Vietnam is not among the jurisdictions named in the exness.com restriction notice (the list ends with "and others").', 'https://www.exness.com/about-us/'),
    ...bcBroker('exness', {
      code: 'backcomio', ibShare: 100,
      rebates: table(['Standard', 'Pro', 'Raw Spread & Zero', 'Standard Cent'], [
        ['XAUUSD', 7.96, 3.47, 3.00, 0.0796], ['XAGUSD', 34.00, 15.00, 18.50, 0.34], ['USOIL', 5.60, 2.50, 2.37, 0.056], ['UKOIL', 6.80, 3.00, 12.51, 0.068],
        ['BTCUSD', 2.55, 1.12, 1.75, 0.0255], ['ETHUSD', 0.40, 0.17, 0.12, 0.004], ['EURUSD', 3.20, 1.49, 0.87, 0.032], ['GBPUSD', 3.99, 1.75, 1.12, 0.0399],
        ['AUDUSD', 3.60, 1.49, 1.12, 0.036], ['USDJPY', 2.64, 1.09, 0.75, 0.0264], ['USDCAD', 4.48, 1.92, 1.25, 0.0448], ['USDCHF', 6.17, 2.67, 2.00, 0.0617], ['NZDUSD', 5.60, 2.49, 1.75, 0.056]
      ], { basis: 'live snapshot' }),
      rebateNote: 'Live table refreshed every 15 minutes; snapshot "updated 02:10 UTC, 1 Dec 2026" (VI page: 09:10 UTC+7). VI and EN tables identical. Instruments outside the table still earn rebates at their own rate.',
      basis: 'Standard and Standard Cent: 40% of the average spread; Pro: 25%; Raw Spread and Zero: fixed amount per lot per instrument (Backcom.io is an Exness Brilliant-tier partner and passes on 100% of the IB commission)',
      effective: '2026-12-01', payout: 'daily', payoutTime: 'early morning UTC', payoutTimeNote: 'VI page: "Buổi trưa (UTC+7)"',
      method: 'trading account (Exness rebate system, payment type "Direct")', minPayout: 0, minPayoutNote: 'Backcom.io sets no minimum; Exness does not pay amounts below $0.01', currency: 'USD/USC',
      exclusions: [...STD_EXCL('Exness'), 'Demo accounts', 'Copy Trading accounts and investments', 'Amounts below $0.01', 'Clients registered under Exness Limited Jordan'],
      traders: '1,250+'
    })
  },
  unknown: ['headquarters', 'min_deposit_usd', 'max_leverage', 'platforms', 'account_types', 'deposit_methods', 'withdrawal_methods'],
  sources: [bcEN('exness'), 'https://www.exness.com/legal-documents/', 'https://www.exness.com/accounts/']
});

// XM
brokers.push({
  slug: 'xm', name: 'XM', type: 'broker', aliases: ['XM Group', 'XM Global', 'XM Global Limited'], website: 'https://www.xm.com',
  summary: {
    vi: 'XM là nhà môi giới forex và CFD; website xm.com do XM Global Limited vận hành, được FSC Belize cấp phép số 8557558, tiền nạp tối thiểu từ $5. Backcom.io hoàn 90% hoa hồng IB, trả hằng ngày vào ví XM My Wallet.',
    en: 'XM is a forex and CFD broker; xm.com is operated by XM Global Limited, licensed by the FSC of Belize under number 8557558, with deposits from $5. Backcom.io passes on 90% of the IB commission, paid daily into the XM My Wallet.'
  },
  fields: {
    regulators: F([
      { name: 'FSC', country: 'Belize', entity: 'XM Global Limited', license: '8557558', note: 'Under the Securities Industry Act 2021', register_check: NOT },
      { name: 'FSA', country: 'Seychelles', entity: 'XM (SC) Limited', license: null, source: FSASC, note: 'Found on the FSA Seychelles Securities Dealer list; not named in the xm.com footer', register_check: rcSc('XM (SC) Limited') },
      { name: 'CySEC', country: 'Cyprus', entity: 'Trading Point Of Financial Instruments Ltd', license: '120/10', source: CYSEC, note: 'Licence cited for XM on backcom.io; xm.com (global) footer names only XM Global Limited', register_check: rcCy('120/10', '05/08/2010') }
    ], 'https://www.xm.com/regulation'),
    min_deposit_usd: F(5, 'https://www.xm.com/account-types', 'Standard and Ultra Low: $5; Shares: $10,000'),
    max_leverage: F('1:1000', 'https://www.xm.com/stable-leverage', 'Page text: "up to 1000:1"'),
    platforms: F(['MT4', 'MT5'], 'https://www.xm.com/account-types', 'Footer platform links: MT4 Platform, MT5 Platform'),
    account_types: F([
      { name: 'Standard', min_deposit_usd: 5 },
      { name: 'Ultra Low', min_deposit_usd: 5 },
      { name: 'Shares', min_deposit_usd: 10000 }
    ], 'https://www.xm.com/account-types', 'All accounts offer negative balance protection, hedging and an Islamic option; spreads/commissions not shown on this page'),
    restricted_regions: F('We do not provide our service to citizens of the United States of America, Canada, Israel and the Islamic Republic of Iran (and other sanctioned countries).', 'https://www.xm.com/account-types'),
    vietnam_access: F('Vietnam is not among the countries named in the xm.com "Restricted Regions" notice.', 'https://www.xm.com/account-types'),
    ...bcBroker('xm', {
      code: 'BCGLOBAL', ibShare: 90,
      rebates: table(['Standard / Standard Micro', 'Ultra Low / Micro Ultra Low'], [
        ['XAUUSD', 18.00, 9.00], ['XAGUSD', 81.00, 27.00], ['EURUSD', 8.10, 3.15], ['GBPUSD', 9.10, 3.20], ['USDJPY', 8.10, 2.70],
        ['AUDUSD', 8.10, 4.50], ['USDCAD', 8.10, 4.50], ['NZDUSD', 9.00, 7.20], ['BTCUSD', 18.00, 7.11], ['ETHUSD', 1.31, 1.13]
      ], { basis: 'fixed' }),
      rebateNote: 'VI and EN tables identical. Shares accounts have no rate.',
      basis: 'Fixed USD per lot by symbol and account type; 90% of the IB commission ("the maximum XM allows")',
      effective: '2026-10-01', payout: 'daily', payoutTime: '01:00–02:00 UTC', payoutTimeNote: 'VI page: 8–9h (UTC+7)',
      method: 'XM My Wallet (XM automated system, payment type "Cash")', minPayout: 0, currency: 'USD',
      exclusions: [...STD_EXCL('XM'), 'Trades held 3 minutes or less (XM pays no IB commission on them)'],
      traders: '900+'
    })
  },
  unknown: ['founded', 'headquarters', 'deposit_methods', 'withdrawal_methods', 'account_types.spread_from_pips', 'account_types.commission'],
  sources: [bcEN('xm'), 'https://www.xm.com/', 'https://www.xm.com/about']
});

// Vantage
brokers.push({
  slug: 'vantage', name: 'Vantage', type: 'broker', aliases: ['Vantage Markets', 'Vantage Global Limited', 'Vantage FX'], website: 'https://www.vantagemarkets.com',
  summary: {
    vi: 'Vantage (Vantage Markets) là nhà môi giới CFD đa tài sản hoạt động từ năm 2009; tài khoản mở qua website quốc tế thuộc Vantage Global Limited (VFSC Vanuatu). Backcom.io hoàn 100% hoa hồng IB, trả hằng ngày vào tài khoản giao dịch.',
    en: 'Vantage (Vantage Markets) is a multi-asset CFD broker operating since 2009; accounts opened on the international website are held with Vantage Global Limited (Vanuatu VFSC). Backcom.io passes on 100% of the IB commission, paid daily into the trading account.'
  },
  fields: {
    founded: F(2009, 'https://www.vantagemarkets.com/about/', 'Page text: "Since 2009"'),
    regulators: F([
      { name: 'VFSC', country: 'Vanuatu', entity: 'Vantage Global Limited', license: null, note: 'Account-opening entity of the international site; backcom.io lists VFSC 700271', register_check: NOT },
      { name: 'FSC', country: 'Mauritius', entity: 'VIG Group', license: 'GB20026165', register_check: NOT },
      { name: 'FSCA', country: 'South Africa', entity: 'Vantage Markets (Pty) Ltd', license: '51268', register_check: NOT },
      { name: 'FCA', country: 'United Kingdom', entity: 'Vantage Global Prime LLP', license: '590299', source: fca(590299), note: 'Operates vantagemarkets.co.uk only; the international site states its entities are not FCA-licensed', register_check: rcFca(590299, 'Vantage Global Prime LLP') }
    ], 'https://www.vantagemarkets.com/regulations/'),
    min_deposit_usd: F(50, 'https://www.vantagemarkets.com/trading/accounts/', 'RAW ECN, Standard STP and Cent: $50; Pro ECN: $10,000'),
    platforms: F(['MT4', 'MT5', 'TradingView', 'Vantage App', 'Web trading'], 'https://www.vantagemarkets.com/'),
    account_types: F([
      { name: 'Standard STP', min_deposit_usd: 50, spread_from_pips: 1.0, commission_per_lot_side_usd: 0, note: 'Comparison table shows 1.1 pip; FAQ says from 1.0 pips' },
      { name: 'RAW ECN', min_deposit_usd: 50, spread_from_pips: 0.0, commission_per_lot_side_usd: 3.0, note: '$6.00 round turn' },
      { name: 'Pro ECN', min_deposit_usd: 10000, spread_from_pips: 0.0, commission_per_lot_side_usd: 1.5, note: 'Commission "From $1.50"' },
      { name: 'Cent', min_deposit_usd: 50, spread_from_pips: 0.0, commission: 'From $0 - $3.00' }
    ], 'https://www.vantagemarkets.com/trading/accounts/', 'Margin call 50%, stop out 20% for STP and ECN accounts'),
    restricted_regions: F('Vantage does not offer its services to residents of certain jurisdictions, including, but not limited to, India, Canada, China, Hong Kong, Singapore, the United States and any jurisdictions listed by the FATF or subject to international sanctions.', 'https://www.vantagemarkets.com/regulations/'),
    vietnam_access: F('vantagemarkets.com offers a Vietnamese-language version (https://www.vantagemarkets.com/vi/); Vietnam is not among the jurisdictions named in its regional restrictions.', 'https://www.vantagemarkets.com/'),
    ...bcBroker('vantage', {
      code: 'supervip', codeNote: 'Code shown for the High Rebate link; the page also offers a standard link',
      ibShare: 100,
      rebates: [
        { account: 'Standard — High Rebate link (spread 32–36)', product: 'XAUUSD', rebate: 18, unit: 'USD/lot', basis: 'spread-based estimate' },
        ...table(['Standard STP (standard link)', 'Premium Unlimited', 'RAW ECN'], [
          ['XAUUSD', 10.00, 3.23, 1.60], ['EURUSD', 6.12, 1.54, 1.60], ['GBPUSD', 6.12, 1.31, 1.60], ['USDJPY', 7.02, 1.02, 1.60], ['AUDUSD', 6.91, 1.50, 1.60],
          ['USDCAD', 6.07, 2.06, 1.60], ['USDCHF', 8.74, 2.65, 1.60], ['EURJPY', 7.17, 2.54, 1.60], ['BTCUSD', 7.66, 4.76, 7.66], ['ETHUSD', 1.35, 0.84, 1.35]
        ], { basis: 'spread-based estimate' })
      ],
      rebateNote: 'All cells marked ≈ (spread-based estimates) on the page. VI and EN tables identical. The High Rebate link figure comes from the page hero; the table has no column for it.',
      basis: 'Estimated from spread (cells marked ≈); 100% of the IB commission',
      effective: '2026-10-01', payout: 'daily', payoutTime: '02:00–04:00 UTC', payoutTimeNote: 'VI page: 9–11h (UTC+7)',
      method: 'trading account', minPayout: 0, currency: 'USD', exclusions: STD_EXCL('Vantage'), traders: '390+'
    })
  },
  unknown: ['headquarters', 'max_leverage', 'deposit_methods', 'withdrawal_methods', 'regulators.VFSC.license (not stated on vantagemarkets.com)'],
  sources: [bcEN('vantage')]
});

// HFM
brokers.push({
  slug: 'hfm', name: 'HFM', type: 'broker', aliases: ['HF Markets', 'HotForex', 'HF Markets (SV) Ltd'], website: 'https://www.hfm.com',
  summary: {
    vi: 'HFM (HF Markets) là nhóm môi giới forex và CFD thành lập năm 2010; website quốc tế do HF Markets (SV) Ltd (St. Vincent & the Grenadines) vận hành, các công ty trong nhóm có giấy phép CySEC, FCA, FSCA, FSA Seychelles và CMA Kenya. Backcom.io hoàn 100% hoa hồng IB, trả hằng ngày.',
    en: 'HFM (HF Markets) is a forex and CFD group founded in 2010; the international site is operated by HF Markets (SV) Ltd (St. Vincent & the Grenadines), and group companies hold CySEC, FCA, FSCA, Seychelles FSA and Kenya CMA licences. Backcom.io passes on 100% of the IB commission, paid daily.'
  },
  fields: {
    founded: F(2010, 'https://www.hfm.com/int/en/about', 'Timeline: "2010 – HFM Group founded"'),
    regulators: F([
      { name: 'SVG registration (no licence)', country: 'St. Vincent & the Grenadines', entity: 'HF Markets (SV) Ltd', license: '22747 IBC 2015', note: 'Registration number as an International Business Company; operates the international site', register_check: NOT },
      { name: 'CySEC', country: 'Cyprus', entity: 'HF Markets (Europe) Ltd', license: '183/12', register_check: rcCy('183/12', '20/11/2012') },
      { name: 'FCA', country: 'United Kingdom', entity: 'HF Markets (UK) Ltd', license: '801701', register_check: rcFca(801701, 'HF Markets (UK) Limited') },
      { name: 'FSCA', country: 'South Africa', entity: 'HF Markets SA (PTY) Ltd', license: '46632', register_check: NOT },
      { name: 'FSA', country: 'Seychelles', entity: 'HF Markets (Seychelles) Ltd', license: 'SD015', register_check: rcSc('HF Markets (Seychelles) Ltd') },
      { name: 'CMA', country: 'Kenya', entity: 'HFM Investments Ltd', license: '155', register_check: NOT }
    ], 'https://www.hfm.com/int/en/about/regulatory-environment'),
    min_deposit_usd: F(0, 'https://www.hfm.com/int/en/trading-accounts', 'Cent, Zero and Premium: $0; Pro: $100; InfinityX: $500'),
    max_leverage: F('Unlimited', 'https://www.hfm.com/int/en/trading-accounts', 'InfinityX account: Unlimited; Cent, Zero, Pro, Premium: 1:2000. "Leverage may be adjusted."'),
    platforms: F(['MT4', 'MT5', 'HFM WebTrader', 'Mobile Trading', 'HFM Platform'], 'https://www.hfm.com/int/en/trading-accounts'),
    account_types: F([
      { name: 'InfinityX', min_deposit_usd: 500, spread_from_pips: 0.3, max_leverage: 'Unlimited', currencies: 'USD, EUR, NGN, JPY, THB, IDR, GHS' },
      { name: 'Cent', min_deposit_usd: 0, spread_from_pips: 1.4, max_leverage: '1:2000', currencies: 'USC' },
      { name: 'Zero', min_deposit_usd: 0, spread_from_pips: 0.0, max_leverage: '1:2000', currencies: 'USD, EUR', note: 'From 0 on forex; commission for forex pairs applies' },
      { name: 'Pro', min_deposit_usd: 100, spread_from_pips: 0.6, max_leverage: '1:2000', currencies: 'USD, EUR' },
      { name: 'Premium', min_deposit_usd: 0, spread_from_pips: 1.4, max_leverage: '1:2000', currencies: 'USD, EUR' }
    ], 'https://www.hfm.com/int/en/trading-accounts', 'Zero commission amount is not printed in the table text'),
    deposit_methods: F([
      { method: 'Bank transfer', min_usd: 100, time: '2 to 7 business days', fee: 'No fees for deposits over $100' },
      { method: 'Credit/debit cards', min_usd: 5, max_usd: 10000, time: 'Up to 10 minutes', fee: 'No fees' },
      { method: 'Alternative methods', min_usd: 10, max_usd: 10000, time: 'Instant to 10 minutes', fee: 'No fees', note: 'Two alternative methods listed with minimums $30 and $10; names shown only as logos' }
    ], 'https://www.hfm.com/int/en/funding/deposit-options'),
    vietnam_access: F('hfm.com offers a Vietnamese-language version (https://www.hfm.com/int/vn/).', 'https://www.hfm.com/int/en/'),
    ...bcBroker('hfm', {
      code: 'p9o7f2ai25', codeNote: 'Code shown for the Markup 1 link; one other link is offered', ibShare: 100,
      rebates: table(['Markup 1 link (SP43 spread)', 'Premium', 'Zero', 'Pro'], [
        ['XAUUSD', 18.00, 12.00, 5.60, 5.60], ['XAGUSD', null, 9.60, 5.60, 5.60], ['EURUSD', null, 7.20, 3.20, 3.20], ['GBPUSD', null, 7.20, 3.20, 3.20],
        ['USDJPY', null, 7.20, 3.20, 3.20], ['AUDUSD', null, 7.20, 3.20, 3.20], ['USDCAD', null, 7.20, 3.20, 3.20], ['BTCUSD', null, 16.00, 6.40, 6.40]
      ], { basis: 'fixed' }),
      rebateNote: 'VI and EN tables identical. "–" cells (no rate) omitted.',
      basis: 'Fixed USD per lot by symbol and account type/link; 100% of the IB commission',
      effective: '2026-10-01', payout: 'daily', payoutTime: 'morning', method: 'trading account', minPayout: 0, currency: 'USD',
      exclusions: STD_EXCL('HFM'), traders: '580+'
    })
  },
  unknown: ['headquarters', 'withdrawal_methods', 'account_types.commission (Zero)'],
  sources: [bcEN('hfm')]
});

// EC Markets
brokers.push({
  slug: 'ecmarkets', name: 'EC Markets', type: 'broker', aliases: ['ECMarkets', 'EC Markets Limited', 'EC Markets Group'], website: 'https://www.ecmarkets.sc',
  summary: {
    vi: 'EC Markets là nhóm môi giới forex và CFD; tài khoản mở qua Backcom.io đăng ký trên ecmarkets.sc của EC Markets Limited (FSA Seychelles, giấy phép SD009). Backcom.io hoàn 100% hoa hồng IB vào ví IB vài phút sau khi lệnh đóng.',
    en: 'EC Markets is a forex and CFD group; accounts opened through Backcom.io register on ecmarkets.sc, operated by EC Markets Limited (Seychelles FSA licence SD009). Backcom.io passes on 100% of the IB commission to the IB wallet within minutes of the order closing.'
  },
  fields: {
    regulators: F([
      { name: 'FSA', country: 'Seychelles', entity: 'EC Markets Limited', license: 'SD009', register_check: rcSc('EC Markets Limited') },
      { name: 'FSC', country: 'Mauritius', entity: 'EC Markets Limited', license: 'GB21200130', register_check: NOT },
      { name: 'FCA', country: 'United Kingdom', entity: 'EC Markets Group Ltd', license: '571881', register_check: rcFca(571881, 'EC MARKETS GROUP LTD') },
      { name: 'ASIC', country: 'Australia', entity: 'EC Markets Financial Limited', license: 'AFSL 414198', register_check: NOT },
      { name: 'FMA', country: 'New Zealand', entity: 'EC Markets Financial Limited', license: 'FSP197465', register_check: NOT },
      { name: 'FSCA', country: 'South Africa', entity: 'EC Markets Financial Limited', license: '51886', register_check: NOT }
    ], 'https://www.ecmarkets.sc/'),
    max_leverage: F('1:1000', 'https://www.ecmarkets.sc/', 'Page text: "Leverage up to 1000:1" (forex, STD and ECN)'),
    platforms: F(['MT4'], 'https://www.ecmarkets.sc/', 'Only MetaTrader 4 is mentioned on this page'),
    account_types: F([
      { name: 'STD', spread_from_pips: 1.0, max_leverage: '1:1000', note: 'Forex 1000:1' },
      { name: 'ECN', spread_from_pips: 0.0, max_leverage: '1:1000', note: 'Forex 1000:1' }
    ], 'https://www.ecmarkets.sc/'),
    restricted_regions: F('This website does not apply to residents in the UK, EU and USA, or those who use this information in violation of local laws and regulations.', 'https://www.ecmarkets.sc/'),
    ...bcBroker('ecmarkets', {
      code: '8M5BL', codeNote: 'Code shown for the STD-PXX (+2 pips) link; the page text also cites partner code U4J3H and offers two other links',
      ibShare: 100,
      rebates: table(['STD-PXX', 'STD-PX', 'STD', 'ECN-UV', 'Cent STD-PXX', 'Cent STD-PX', 'Cent STD'], [
        ['XAUUSD', 38, 28, 18, 2.5, 0.38, 0.28, 0.18], ['XAGUSD', 38, 28, 18, 2.5, 0.38, 0.28, 0.18], ['Forex (all pairs)', 28, 18, 8, 2.5, 0.28, 0.18, 0.08],
        ['Indices', 28, 18, 8, 2.5, 0.28, 0.18, 0.08], ['Oil', 28, 18, 8, 2.5, 0.28, 0.18, 0.08], ['Crypto (all)', 8, 8, 8, 2.5, 0.08, 0.08, 0.08]
      ], { basis: 'fixed' }),
      rebateNote: 'VI and EN tables identical. STD-PXX = Markup 2 link (+2 pips), STD = No Markup link.',
      basis: 'Fixed USD per lot by product group and account/link; 100% of the IB commission; markup links have wider spreads',
      effective: '2026-10-01', payout: 'within minutes of order close', method: 'IB wallet in the EC Markets client portal', minPayout: 0,
      exclusions: STD_EXCL('EC Markets'), traders: '190+'
    })
  },
  unknown: ['founded', 'headquarters', 'min_deposit_usd', 'account_types.commission', 'deposit_methods', 'withdrawal_methods', 'rebate_payment_currency', 'vietnam_access'],
  sources: [bcEN('ecmarkets'), 'https://www.ecmarkets.com/', 'https://www.ecmarkets.sc/en-US/trade/account/overview/']
});

// IC Markets
brokers.push({
  slug: 'icmarkets', name: 'IC Markets', type: 'broker', aliases: ['IC Markets Global', 'IC', 'Raw Trading Ltd'], website: 'https://www.icmarkets.com',
  summary: {
    vi: 'IC Markets (IC Markets Global, nay hiển thị là IC) là tên thương mại của Raw Trading Ltd, được FSA Seychelles cấp giấy phép SD018, có tài khoản Standard, Raw Spread, Raw Pro, Raw Pro+ và cTrader. Backcom.io trả hoàn phí theo bảng, mỗi tháng vào ví Backcom.io.',
    en: 'IC Markets (IC Markets Global, now shown as IC) is a trading name of Raw Trading Ltd, licensed by the Seychelles FSA under SD018, with Standard, Raw Spread, Raw Pro, Raw Pro+ and cTrader accounts. Backcom.io pays the table rebates monthly into the Backcom.io wallet.'
  },
  fields: {
    regulators: F([
      { name: 'FSA', country: 'Seychelles', entity: 'Raw Trading Ltd', license: 'SD018', register_check: rcSc('Raw Trading Ltd') },
      { name: 'CySEC', country: 'Cyprus', entity: 'IC Markets (EU) Ltd', license: '362/18', source: CYSEC, note: 'Not named on ic.com; licence cited for IC Markets on backcom.io', register_check: rcCy('362/18', '25/06/2018') }
    ], 'https://www.icmarkets.com/global/en/regulation', 'icmarkets.com/global/en redirects to ic.com/en'),
    min_deposit_usd: F(0, 'https://www.icmarkets.com/global/en/trading-accounts/overview', 'Standard, Raw Spread, cTrader: $0; Raw Pro: $5,000; Raw Pro+: $100,000'),
    max_leverage: F('1:5000', 'https://www.icmarkets.com/global/en/trading-accounts/overview', 'MetaTrader accounts 1:5000; cTrader 1:1000; "Our leverage is dynamic and may change at any time"'),
    platforms: F(['MT4', 'MT5', 'cTrader', 'TradingView'], 'https://www.icmarkets.com/global/en/trading-accounts/overview'),
    account_types: F([
      { name: 'Standard', platform: 'MetaTrader', min_deposit_usd: 0, spread_from_pips: 0.8, commission_per_lot_side_usd: 0, max_leverage: '1:5000' },
      { name: 'Raw Spread', platform: 'MetaTrader', min_deposit_usd: 0, spread_from_pips: 0.0, commission_per_lot_side_usd: 3.5, max_leverage: '1:5000' },
      { name: 'Raw Spread (cTrader)', platform: 'cTrader, TradingView', min_deposit_usd: 0, spread_from_pips: 0.0, commission: '$3.0 per USD 100k', max_leverage: '1:1000' },
      { name: 'Raw Pro', platform: 'MetaTrader', min_deposit_usd: 5000, spread_from_pips: 0.0, commission_per_lot_side_usd: 1.5, max_leverage: '1:5000' },
      { name: 'Raw Pro+', platform: 'MetaTrader', min_deposit_usd: 100000, spread_from_pips: 0.0, commission_per_lot_side_usd: 1.0, max_leverage: '1:5000' }
    ], 'https://www.icmarkets.com/global/en/trading-accounts/overview'),
    restricted_regions: F('Raw Trading Ltd does not provide services for residents of certain countries such as the United States of America, Canada, Iran and North Korea (Democratic People\'s Republic of Korea) or a country where such distribution or use would be contrary to local law or regulation.', 'https://www.icmarkets.com/global/en/regulation'),
    vietnam_access: F('ic.com offers a Tiếng Việt (Vietnamese) language option; Vietnam is not among the countries named in its restricted-countries notice.', 'https://www.icmarkets.com/global/en/trading-accounts/overview'),
    ...bcBroker('icmarkets', {
      code: '95095',
      rebates: [
        ...table(['Standard', 'Raw Spread', 'Raw Pro', 'Raw Pro +'], [
          ['XAUUSD', 4.00, 2.00, 0.85, 0.55], ['XAGUSD', 4.00, 2.00, 0.85, 0.55], ['Forex (all pairs)', null, 2.00, 0.85, 0.55], ['Forex majors', 4.00, null, null, null]
        ], { basis: 'fixed' }),
        { account: 'all', product: 'BTCUSD, ETHUSD', rebate: 1, unit: 'USD/contract', basis: 'fixed', source: bcEN('icmarkets') },
        { account: 'all', product: 'BCHUSD, LTCUSD, BNBUSD', rebate: 0.5, unit: 'USD/contract', basis: 'fixed', source: bcEN('icmarkets') }
      ],
      rebateNote: 'VI and EN tables identical; crypto per-contract rates from the EN FAQ. Indices and futures (WTI, BRENT, GC) are rebated per contract (rates not listed).',
      basis: 'Fixed USD per lot by product and account type, as shown in the rebate table (no IB-share percentage stated)',
      effective: '2026-10-01', payout: 'monthly', payoutTime: 'start of each month', method: 'Backcom.io wallet',
      exclusions: STD_EXCL('IC Markets'), traders: '150+'
    })
  },
  unknown: ['founded', 'headquarters', 'deposit_methods', 'withdrawal_methods', BC_UNKNOWN_IB, 'rebate_min_payout_usd'],
  sources: [bcEN('icmarkets'), 'https://www.icmarkets.com/global/en/', 'https://www.icmarkets.com/global/en/about']
});

// VT Markets
brokers.push({
  slug: 'vtmarkets', name: 'VT Markets', type: 'broker', aliases: ['VTMarkets', 'VT Markets Limited'], website: 'https://www.vtmarkets.com',
  summary: {
    vi: 'VT Markets là thương hiệu môi giới CFD gồm nhiều pháp nhân, trong đó VT Markets Limited được FSC Mauritius cấp phép GB23202269 và VT Markets (Pty) Ltd là FSP 50865 của FSCA Nam Phi. Backcom.io hoàn 100% hoa hồng IB, trả hằng ngày.',
    en: 'VT Markets is a CFD brand made up of several entities, including VT Markets Limited (Mauritius FSC licence GB23202269) and VT Markets (Pty) Ltd (South Africa FSCA FSP 50865). Backcom.io passes on 100% of the IB commission, paid daily.'
  },
  fields: {
    regulators: F([
      { name: 'FSC', country: 'Mauritius', entity: 'VT Markets Limited', license: 'GB23202269', register_check: NOT },
      { name: 'FSCA', country: 'South Africa', entity: 'VT Markets (Pty) Ltd', license: 'FSP 50865', note: 'Intermediary only; product supplier is VT Markets Limited', register_check: NOT },
      { name: 'CMA (UAE)', country: 'United Arab Emirates', entity: 'VT Markets (Pty) Ltd – Dubai Branch', license: '20200000299', note: 'Category 5: introduction and promotion only', register_check: NOT }
    ], 'https://www.vtmarkets.com/en/about-us/', 'Footer "Regulatory Information"; the page body returned 404 to the reader'),
    restricted_regions: F('VT Markets does not offer its services to residents of certain jurisdictions, including, but not limited to, the United States, Singapore, India, Hong Kong, Russia, and any jurisdictions listed by the FATF or subject to international sanctions.', 'https://www.vtmarkets.com/en/about-us/'),
    vietnam_access: F('Vietnam is not among the jurisdictions named in the vtmarkets.com restriction notice.', 'https://www.vtmarkets.com/en/about-us/'),
    ...bcBroker('vtmarkets', {
      code: '0kpZyuRX', codeNote: 'Code shown for the EXP link; two other links (MVP, STP) are offered', ibShare: 100,
      rebates: table(['EXP link', 'MVP link', 'STP link'], [
        ['XAUUSD', 12.80, 10.80, 8.80], ['XAGUSD', 64.00, 54.00, 44.00], ['EURUSD', 9.30, 7.20, 2.30], ['GBPUSD', 10.00, 8.00, 6.00], ['USDJPY', 10.30, 8.50, 10.50],
        ['EURGBP', 10.60, 8.30, 5.60], ['BTCUSD', 6.40, 6.40, 6.40], ['ETHUSD', 12.00, 12.00, 12.00], ['ADAUSD', 25.60, 25.60, 25.60], ['DOGEUSD', 6.00, 6.00, 6.00], ['Oil', 12.80, 10.80, 8.80]
      ], { basis: 'fixed' }),
      rebateNote: 'VI and EN tables identical.',
      basis: 'Fixed USD per lot by symbol and link; 100% of the IB commission',
      effective: '2026-10-01', payout: 'daily', exclusions: STD_EXCL('VT Markets'), traders: '290+'
    })
  },
  unknown: ['founded', 'headquarters', 'min_deposit_usd', 'max_leverage', 'platforms', 'account_types', 'deposit_methods', 'withdrawal_methods', 'rebate_payout_method', 'rebate_min_payout_usd'],
  sources: [bcEN('vtmarkets'), 'https://www.vtmarkets.com/', 'https://www.vtmarkets.com/en-ca/en/account-types/']
});

// Ultima Markets
brokers.push({
  slug: 'ultima', name: 'Ultima Markets', type: 'broker', aliases: ['Ultima', 'Ultima Markets (Mauritius) Ltd'], website: 'https://www.ultimamarkets.com',
  summary: {
    vi: 'Ultima Markets là nhà môi giới CFD thành lập năm 2016; website quốc tế thuộc Ultima Markets (Mauritius) Ltd (FSC Mauritius, giấy phép GB 23201593), nạp tối thiểu $50 và đòn bẩy tối đa 1:2000. Backcom.io hoàn 100% hoa hồng IB, trả hằng ngày.',
    en: 'Ultima Markets is a CFD broker established in 2016; the international site belongs to Ultima Markets (Mauritius) Ltd (Mauritius FSC licence GB 23201593), with a $50 minimum deposit and leverage up to 1:2000. Backcom.io passes on 100% of the IB commission, paid daily.'
  },
  fields: {
    founded: F(2016, 'https://www.ultimamarkets.com/about-us/', 'Page text: "Established since 2016"'),
    regulators: F([
      { name: 'FSC', country: 'Mauritius', entity: 'Ultima Markets (Mauritius) Ltd', license: 'GB 23201593', register_check: NOT },
      { name: 'FSCA', country: 'South Africa', entity: 'Ultima Markets (Pty) Ltd', license: 'FSP 52497', note: 'Intermediary only', register_check: NOT }
    ], 'https://www.ultimamarkets.com/about-us/', 'Ultima Markets UK Ltd (FCA) runs a separate UK site and "expects to begin onboarding UK clients ... in 2026"; the CySEC list shows "Huaprime EU Ltd (ex Ultima Markets Cyprus Limited)"'),
    min_deposit_usd: F(50, 'https://www.ultimamarkets.com/account-types/', 'Ultimate account needs a cumulative $1,000 deposit to activate'),
    max_leverage: F('1:2000', 'https://www.ultimamarkets.com/account-types/'),
    platforms: F(['MT4', 'MT5', 'WebTrader', 'Mobile apps'], 'https://www.ultimamarkets.com/account-types/', 'MT4 only on Standard and ECN accounts; other accounts MT5'),
    account_types: F([
      { name: 'Standard', min_deposit_usd: 50, spread_from_pips: 1.0, commission_per_lot_side_usd: 0, max_leverage: '1:2000' },
      { name: 'ECN', min_deposit_usd: 50, spread_from_pips: 0.0, commission: '5 USD', max_leverage: '1:2000', note: 'Per-side or round-turn not stated in the comparison row' },
      { name: 'Standard Cent', min_deposit_usd: 50, spread_from_pips: 1.0, commission: '0 USC', max_leverage: '1:2000' },
      { name: 'ECN Cent', min_deposit_usd: 50, spread_from_pips: 0.0, commission: '5 USC', max_leverage: '1:2000' },
      { name: 'Ultimate', min_deposit_usd: 50, spread_from_pips: 0.8, commission_per_lot_side_usd: 0, max_leverage: '1:2000', note: 'MT5 only; swap-free; 0% stop-out' }
    ], 'https://www.ultimamarkets.com/account-types/'),
    deposit_methods: F([
      { method: 'International bank transfer / wire', min: '50 units of account currency', time: '2-5 working days', fee: 'Intermediary bank fee & transfer fee' },
      { method: 'BTC', min: '50 units of account currency', time: '1 hour', fee: 'Free' },
      { method: 'USDT', min: '50 units of account currency', time: '1 hour', fee: 'Free' },
      { method: 'Local bank transfer VND/USD', min_usd: 50, max: '300,000,000 VND', time: '1 hour', fee: 'Free' },
      { method: 'Local bank transfer THB/USD, MYR/USD, IDR/USD, RMB', note: 'Listed with their own minimums' }
    ], 'https://www.ultimamarkets.com/deposits-withdrawals/', 'The about page also mentions credit card and UnionPay'),
    withdrawal_methods: F([
      { method: 'BTC', min_usd: 40, time: '0-2 working days', fee: 'Free' },
      { method: 'USDT', min_usd: 40, time: '0-2 working days', fee: 'Free' },
      { method: 'International bank transfer / wire', fee: 'First monthly wire withdrawal free; $20 for each subsequent one' }
    ], 'https://www.ultimamarkets.com/deposits-withdrawals/'),
    vietnam_access: F('ultimamarkets.com lists a VND/USD local deposit method (min 50 USD, max 300,000,000 VND, 1 hour) and offers a Vietnamese site (https://www.ultimamarkets.com/vn/).', 'https://www.ultimamarkets.com/deposits-withdrawals/'),
    ...bcBroker('ultima', {
      code: 'BX0KiiF3', codeNote: 'Code shown for the Markup 2 link; Markup 1 and No Markup links are also offered', ibShare: 100,
      rebates: table(['Markup 2 link (spread +2 pips)', 'Markup 1 link', 'No Markup link'], [['XAUUSD', 22.40, 14.40, 6.40], ['Forex (all pairs)', 22.40, 14.40, 6.40]], { basis: 'fixed' }),
      rebateNote: 'VI and EN tables identical.',
      basis: 'Fixed USD per lot by link; 100% of the IB commission; markup links add spread',
      effective: '2026-10-01', payout: 'daily', exclusions: STD_EXCL('Ultima'), traders: '100+'
    })
  },
  unknown: ['headquarters', 'rebate_payout_method', 'rebate_min_payout_usd'],
  sources: [bcEN('ultima'), 'https://www.ultimamarkets.com/']
});

// Tickmill
brokers.push({
  slug: 'tickmill', name: 'Tickmill', type: 'broker', aliases: ['Tickmill Ltd', 'Tickmill Group'], website: 'https://www.tickmill.com',
  summary: {
    vi: 'Tickmill là nhóm môi giới forex và CFD có pháp nhân tại Anh (FCA), Síp (CySEC), Nam Phi (FSCA) và Seychelles (FSA SD008); tài khoản Classic và Raw nạp tối thiểu $100. Backcom.io trả hoàn phí cố định theo lot vào thứ Hai hằng tuần.',
    en: 'Tickmill is a forex and CFD group with entities in the UK (FCA), Cyprus (CySEC), South Africa (FSCA) and Seychelles (FSA SD008); Classic and Raw accounts need a $100 minimum deposit. Backcom.io pays fixed per-lot rebates every Monday.'
  },
  fields: {
    regulators: F([
      { name: 'FSA', country: 'Seychelles', entity: 'Tickmill Ltd', license: 'SD008', register_check: rcSc('Tickmill Ltd') },
      { name: 'FCA', country: 'United Kingdom', entity: 'Tickmill UK Ltd', license: '717270', register_check: rcFca(717270, 'TICKMILL UK LTD') },
      { name: 'CySEC', country: 'Cyprus', entity: 'Tickmill Europe Ltd', license: '278/15', register_check: rcCy('278/15', '05/08/2015') },
      { name: 'FSCA', country: 'South Africa', entity: 'Tickmill South Africa (Pty) Ltd', license: 'FSP 49464', register_check: NOT },
      { name: 'DFSA', country: 'United Arab Emirates', entity: 'Tickmill UK Ltd (representative office)', license: 'F007663', register_check: NOT }
    ], 'https://www.tickmill.com/about/licences-and-regulation'),
    min_deposit_usd: F(100, 'https://www.tickmill.com/trading/accounts-overview', 'Classic and Raw: $100; Futures accounts: $1,000; may vary by base currency'),
    platforms: F(['MT4', 'MT5', 'TradingView', 'Tickmill Trader'], 'https://www.tickmill.com/trading/accounts-overview'),
    account_types: F([
      { name: 'Classic', min_deposit_usd: 100, spread_from_pips: 1.6, commission_per_lot_side_usd: 0 },
      { name: 'Raw', min_deposit_usd: 100, spread_from_pips: 0.0, commission_per_lot_side_usd: 3 },
      { name: 'Raw (TradingView)', spread_from_pips: 0.0, commission_per_lot_side_usd: 3.5 },
      { name: 'Futures', min_deposit_usd: 1000 }
    ], 'https://www.tickmill.com/trading/accounts-overview'),
    deposit_methods: F(['Bank wire', 'Credit/debit card', 'Crypto payments', 'Skrill', 'Neteller', 'UnionPay'], 'https://www.tickmill.com/conditions/deposit-and-withdrawal', 'Minimum 100 USD for all account types; bank fees covered for single wire deposits from USD 5,000 (up to USD 100 reimbursed)'),
    withdrawal_terms: F('Most withdrawals process within 1 working day; bank wire 1-3 working days; Tickmill charges zero withdrawal fees; payments processed in EUR, GBP, ZAR and USD only; card withdrawals return to the card up to the card deposit total', 'https://www.tickmill.com/conditions/deposit-and-withdrawal'),
    restricted_regions: F('The services of Tickmill and the information on this site are not directed at or intended for access by persons in Singapore, the United States, Iran, India or any other jurisdiction where the offering of such products or services would be unlawful.', 'https://www.tickmill.com/about/licences-and-regulation'),
    vietnam_access: F('tickmill.com offers a Tiếng Việt version (https://www.tickmill.com/vi); Vietnam is not among the jurisdictions named in its restriction notice.', 'https://www.tickmill.com/'),
    ...bcBroker('tickmill', {
      code: 'IB91051307_MT',
      rebates: table(['Classic', 'Raw'], [['XAUUSD', 16.00, 2.00], ['Forex (all pairs)', null, 2.00]], { basis: 'fixed' }),
      rebateNote: 'VI and EN tables identical. Classic forex rate shown as "To be updated". TradingView Raw accounts are not in the table yet.',
      basis: 'Fixed USD per closed lot, forex and gold only (no IB-share percentage stated)',
      effective: '2026-11-24', payout: 'weekly (every Monday)', method: 'Tickmill trading account',
      exclusions: [...STD_EXCL('Tickmill'), 'Silver, other metals, oil and other commodities', 'Indices', 'Share and ETF CFDs', 'Crypto CFDs']
    })
  },
  unknown: ['founded', 'headquarters', 'max_leverage', BC_UNKNOWN_IB, 'rebate_min_payout_usd', 'backcom_traders_joined'],
  sources: [bcEN('tickmill'), 'https://www.tickmill.com/about/why-tickmill']
});

// TMGM
brokers.push({
  slug: 'tmgm', name: 'TMGM', type: 'broker', aliases: ['Trademax', 'Trademax Global Limited', 'TradeMax Global Markets'], website: 'https://www.tmgm.com',
  summary: {
    vi: 'TMGM là thương hiệu môi giới forex và CFD của nhóm Trademax, hoạt động từ năm 2013, có pháp nhân được ASIC, VFSC, FSC Mauritius và FSA Seychelles cấp phép; tài khoản Edge và Classic nạp từ $100, đòn bẩy tới 1:1000. Backcom.io trả hoàn phí cố định theo lot hằng ngày.',
    en: 'TMGM is the forex and CFD brand of the Trademax group, established in 2013, with entities licensed by ASIC, VFSC, the Mauritius FSC and the Seychelles FSA; Edge and Classic accounts start from $100 with leverage up to 1:1000. Backcom.io pays fixed per-lot rebates daily.'
  },
  fields: {
    founded: F(2013, 'https://www.tmgm.com/en/trading/account-types', 'Page text: "Established Since 2013"'),
    regulators: F([
      { name: 'ASIC', country: 'Australia', entity: 'Trademax Australia Limited', license: 'AFSL 436416', register_check: NOT },
      { name: 'VFSC', country: 'Vanuatu', entity: 'Trademax Global Limited', license: '40356', note: 'Stated as registration number', register_check: NOT },
      { name: 'FSC', country: 'Mauritius', entity: 'Trademax Global Markets (International) Pty Ltd', license: 'GB22201012', register_check: NOT },
      { name: 'FSA', country: 'Seychelles', entity: 'Trademax Global Markets (SE) Limited', license: 'SD224', register_check: rcSc('Trademax Global Markets (SE) Limited') }
    ], 'https://www.tmgm.com/en'),
    min_deposit_usd: F(100, 'https://www.tmgm.com/en/trading/account-types', 'Page text: "Min Deposit From $100"'),
    max_leverage: F('1:1000', 'https://www.tmgm.com/en/trading/account-types'),
    platforms: F(['MT4', 'MT5'], 'https://www.tmgm.com/en/trading/account-types'),
    account_types: F([
      { name: 'EDGE', spread_from_pips: 0.0, max_leverage: '1:1000' },
      { name: 'CLASSIC', spread_from_pips: 1.0, commission_per_lot_side_usd: 0, max_leverage: '1:1000' }
    ], 'https://www.tmgm.com/en/trading/account-types', 'Edge commission not stated on this page'),
    deposit_methods: F('Methods shown as logos; listed minimums $50–$1,000 per method, fees $0, processing instant to 0-3 hours; minimum deposit USD/AUD/NZD/CAD 100, EUR/GBP €100', 'https://www.tmgm.com/en/trading/deposit-and-withdrawal'),
    restricted_regions: F('We are unable to offer accounts to visitors located in the United States.', 'https://www.tmgm.com/en/trading/account-types'),
    ...bcBroker('tmgm', {
      code: 'IB1750391361F', codeNote: 'Standard link code; Classic IB1750391361G, Edge IB1750391361K, Pro IB1750391361I',
      rebates: [
        ...table(['Standard', 'Pro', 'Classic', 'Edge'], [
          ['XAUUSD', 18.40, 8.00, 3.20, 1.60], ['XAGUSD', 18.40, 8.00, 3.20, 1.60], ['Forex (all pairs)', 12.00, 1.60, 3.20, 1.60],
          ['Indices', 1.20, 1.20, 1.20, 1.20], ['Oil', 1.20, 1.20, 1.20, 1.20], ['Crypto CFDs', 1.20, 1.20, 1.20, 1.20]
        ], { basis: 'fixed' }),
        { account: 'all', product: 'US shares (1 lot = 1 share)', rebate: 0.016, unit: 'USD/lot', basis: 'fixed', source: bcEN('tmgm') },
        { account: 'all', product: 'Hong Kong shares (1 lot = 100 shares)', rebate: 1.6, unit: 'points/lot (converted at HKDUSD)', basis: 'fixed', source: bcEN('tmgm') }
      ],
      rebateNote: 'VI and EN tables identical; share rates from the EN guide table. Standard and Pro open only through their IB codes and have wider spreads than Classic. Cent account not in the table.',
      basis: 'Fixed USD per closed lot by account type and product group (no IB-share percentage stated)',
      effective: '2026-11-27', payout: 'daily', payoutTime: 'same day', method: 'TMGM trading account (paid by TMGM)', minPayout: 0,
      exclusions: [...STD_EXCL('TMGM'), 'Cent account']
    })
  },
  unknown: ['headquarters', 'withdrawal_methods', 'account_types.min_deposit_usd (per account)', BC_UNKNOWN_IB, 'rebate_payment_currency', 'backcom_traders_joined', 'vietnam_access'],
  sources: [bcEN('tmgm'), 'https://www.tmgm.com/en/about/regulatory-supervision']
});

// ---------------------------------------------------------------- exchanges
const VN_EX = F('Backcom.io does not publish Vietnamese-language crypto-exchange content, citing Decree 284/2026/NĐ-CP on administrative penalties for crypto assets and crypto-asset markets (effective 1 Sep 2026); the English page is "for users outside Vietnam".', BC_VI_EXCHANGE, `Decree text: ${DECREE}`);
const EXCH_NOTE_VI = null; // summary.vi intentionally null for exchanges (see FIELDS.md)
const EXISTING = 'An account opened earlier is usually tied to another referrer; in most cases a new account through the Backcom.io link with a different email is needed';

function bcExchange(slug, o) {
  const f = {};
  f.backcom_referral_code = F(o.code, bcEX(slug));
  f.backcom_rebate_total_pct = F(o.total, bcEX(slug), o.totalNote);
  f.backcom_rebate = F(o.parts.map(p => ({ product: 'spot + futures', rebate: p[0], unit: '% of fee', paid_by: p[1], schedule: p[2], ...(p[3] ? { destination: p[3] } : {}) })), bcEX(slug));
  f.backcom_rates_updated = F(o.updated, bcEX(slug));
  f.rebate_payout = F(o.parts.map(p => `${p[0]}% ${p[1] === 'exchange' ? 'from the exchange' : 'from Backcom.io'}: ${p[2]}`).join('; '), bcEX(slug));
  f.rebate_min_payout_usd = F(0, bcEX(slug), 'Page text: "Minimum rebate: No minimum · Automatic — no minimum volume, no time limit"');
  f.rebate_existing_account = F(o.existing || EXISTING, o.existing ? bcEX(slug) : 'https://backcom.io/en/exchange');
  if (o.traders) f.backcom_traders_joined = F(o.traders, bcEX(slug));
  f.vietnam_access = VN_EX;
  return f;
}
const exchanges = [];

exchanges.push({
  slug: 'okx', name: 'OKX', type: 'exchange', aliases: ['OKEx', 'OKX.com'], website: 'https://www.okx.com',
  summary: { vi: EXCH_NOTE_VI, en: 'OKX is a crypto exchange offering spot, margin, expiry, options and perpetual futures trading; it publishes monthly Proof of Reserves (49th report: $33.87B across 21 assets). Through Backcom.io, 50% of trading fees come back: 20% from OKX hourly and 30% from Backcom.io every Monday.' },
  fields: {
    spot_fee_regular_pct: F({ maker: 0.08, taker: 0.10 }, 'https://www.okx.com/fees', 'Regular user tier; "OKX fees may vary depending on your region"'),
    proof_of_reserves: F({ published: true, report: '49th', total_usd: '33.87B across 21 assets', as_of: '2026-11-01 00:00 UTC+8', ratios_pct: { BTC: 108, ETH: 101, USDT: 106 } }, 'https://www.okx.com/proof-of-reserves'),
    ...bcExchange('okx', {
      code: 'VIPBACKCOM', total: 50, updated: '2026-10-23', traders: '1,210+',
      parts: [[20, 'exchange', 'hourly', 'OKX Funding account, ~1–2h after each closed order'], [30, 'backcom', 'every Monday', 'Backcom App wallet, after reconciliation with OKX affiliate data']],
      existing: 'Existing accounts can connect through Backcom.io\'s OKX "Reconnect Users" link; OKX approvals usually come through around 15:00 UTC'
    })
  },
  unknown: ['founded', 'headquarters', 'regulators', 'futures_fee_regular_pct', 'platforms', 'deposit_methods'],
  sources: [bcEX('okx'), 'https://www.okx.com/about', 'https://www.okx.com/help/okx-licenses']
});

exchanges.push({
  slug: 'bybit', name: 'Bybit', type: 'exchange', aliases: ['Bybit.com'], website: 'https://www.bybit.com',
  summary: { vi: EXCH_NOTE_VI, en: 'Bybit is a crypto exchange offering spot, futures and options; it publishes a Proof of Reserves stating a 1:1 reserve on user assets (audit snapshot 2026-11-24). Through Backcom.io, 50% of trading fees come back, paid by Backcom.io every Monday.' },
  fields: {
    spot_fee_regular_pct: F({ maker: 0.10, taker: 0.10 }, 'https://www.bybit.com/en/fee/spot', 'Regular user; 0.075% / 0.075% after MNT discount'),
    futures_fee_regular_pct: F({ maker: 0.02, taker: 0.055 }, 'https://www.bybit.com/en/announcement-info/fee-rate/', 'Standard crypto perpetuals/futures, regular user; 0.018% / 0.0495% after MNT discount'),
    proof_of_reserves: F({ published: true, method: '"Send to Self" wallet-ownership proof; 1:1 reserve on all user assets stated', as_of: '2026-11-24 11:00 UTC', btc_balance: 65154, scope: 'Spot, Futures, Options, Unified Margin trading accounts' }, 'https://www.bybit.com/app/user/proof-of-reserve'),
    ...bcExchange('bybit', { code: 'VIPBACKCOM', total: 50, updated: '2026-10-23', traders: '1,000+', parts: [[50, 'backcom', 'every Monday']] })
  },
  unknown: ['founded', 'headquarters', 'regulators', 'platforms', 'deposit_methods'],
  sources: [bcEX('bybit'), 'https://www.bybit.com/en/about/', 'https://www.bybit.com/en/help-center/article/Bybit-Licenses']
});

exchanges.push({
  slug: 'binance', name: 'Binance', type: 'exchange', aliases: ['Binance.com'], website: 'https://www.binance.com',
  summary: { vi: EXCH_NOTE_VI, en: 'Binance is a crypto exchange launched in July 2017; it publishes zk-SNARK-based Proof of Reserves with per-asset ratios. Through Backcom.io, up to 30% of trading fees come back, paid by Backcom.io every Monday.' },
  fields: {
    founded: F(2017, 'https://www.binance.com/en/about', 'Page text: "He launched Binance in July 2017"'),
    spot_fee_regular_pct: F({ maker: 0.10, taker: 0.10 }, 'https://www.binance.com/en/fee/schedule', 'Regular user; 0.075% / 0.075% with the BNB 25% discount'),
    proof_of_reserves: F({ published: true, method: 'zk-SNARKs, Merkle root published', as_of: '12/11/26 00:00:00 UTC (as printed)', ratios_pct: { BTC: 100.05, ETH: 100.02, USDT: 104.34 } }, 'https://www.binance.com/en/proof-of-reserves'),
    ...bcExchange('binance', { code: 'BCVIP', total: 30, totalNote: 'Shown as "up to 30%"', updated: '2026-11-16', traders: '1,480+', parts: [[30, 'backcom', 'every Monday']] })
  },
  unknown: ['headquarters', 'regulators', 'futures_fee_regular_pct', 'platforms', 'deposit_methods'],
  sources: [bcEX('binance'), 'https://www.binance.com/en/legal/licenses']
});

exchanges.push({
  slug: 'bingx', name: 'BingX', type: 'exchange', aliases: ['BingX.com'], website: 'https://bingx.com',
  summary: { vi: EXCH_NOTE_VI, en: 'BingX is a trading platform founded in 2018 offering spot, futures, copy trading and TradFi products; it publishes a monthly Merkle-tree Proof of Reserves. Through Backcom.io, 50% of trading fees come back, credited daily by BingX.' },
  fields: {
    founded: F(2018, 'https://bingx.com/en/about/', 'Page text: "Founded in 2018"'),
    spot_fee_regular_pct: F({ maker: 0.10, taker: 0.10 }, 'https://bingx.com/en/support/costs/', 'VIP 0 row of the Spot fee table'),
    proof_of_reserves: F({ published: true, method: 'Monthly Merkle tree (BTC, ETH, USDT verifiable); Mazars and Hacken audit reports linked', ratios_pct: null }, 'https://bingx.com/en/balance-reserve', 'Reserve ratios did not render in the captured page'),
    ...bcExchange('bingx', { code: 'DEQWVR0B', total: 50, updated: '2026-10-23', traders: '490+', parts: [[50, 'exchange', 'daily']] })
  },
  unknown: ['headquarters', 'regulators', 'futures_fee_regular_pct', 'platforms', 'deposit_methods', 'proof_of_reserves.ratios_pct'],
  sources: [bcEX('bingx')]
});

exchanges.push({
  slug: 'bitget', name: 'Bitget', type: 'exchange', aliases: ['Bitget.com'], website: 'https://www.bitget.com',
  summary: { vi: EXCH_NOTE_VI, en: 'Bitget is a crypto exchange that lists regulatory registrations and licences in Australia, the UK, Switzerland, South Africa, Argentina, Mexico, El Salvador, Mauritius and Georgia, and publishes a monthly Proof of Reserves (total ratio 124%). Through Backcom.io, 50% of trading fees come back: 20% from Bitget daily and 30% from Backcom.io every Monday.' },
  fields: {
    regulators: F([
      { name: 'AUSTRAC', country: 'Australia', license: null, type: 'Digital currency exchange provider registration' },
      { name: 'FCA (s21 approval by an authorised person)', country: 'United Kingdom', license: null, type: 'Platform approved by an Authorized Person for the purposes of Section 21 FSMA 2000' },
      { name: 'FINMA-recognised SRO', country: 'Switzerland', license: null, type: 'AML SRO member' },
      { name: 'FSCA', country: 'South Africa', license: null, type: 'CASP licence and ODP licence' },
      { name: 'CNV', country: 'Argentina', license: null, type: 'Virtual asset service provider' },
      { name: 'SAT', country: 'Mexico', license: null, type: 'Vulnerable Activity registration' },
      { name: 'BCR / CNAD', country: 'El Salvador', license: null, type: 'Bitcoin Service Provider (BSP) and Digital Asset Service Provider (DASP)' },
      { name: 'FSC', country: 'Mauritius', license: null, type: 'Investment Dealer (full service dealer, excluding underwriting)' },
      { name: 'Tbilisi Free Industrial Zone', country: 'Georgia', license: null, type: 'Digital asset exchange, wallet and custody service provider' }
    ].map(r => ({ ...r, register_check: NOT })), 'https://www.bitget.com/promotion/regulatory-license', 'Licence numbers and entity names are not shown on the page'),
    spot_fee_regular_pct: F({ maker: 0.10, taker: 0.10 }, 'https://www.bitget.com/fee', 'Base tier; 0.08% / 0.08% with the BGB 20% discount'),
    proof_of_reserves: F({ published: true, frequency: 'monthly', as_of: '2026-11-12 23:00:00 UTC+8', total_ratio_pct: 124, ratios_pct: { BTC: 127, USDT: 114, ETH: 103 } }, 'https://www.bitget.com/proof-of-reserves'),
    kyc_required: F(true, 'https://www.bitget.com/promotion/regulatory-license', 'Page text: "Bitget mandates KYC for all users"'),
    ...bcExchange('bitget', { code: 'backcom50', total: 50, updated: '2026-11-21', traders: '740+', parts: [[20, 'exchange', 'daily'], [30, 'backcom', 'every Monday']] })
  },
  unknown: ['founded', 'headquarters', 'futures_fee_regular_pct', 'platforms', 'deposit_methods'],
  sources: [bcEX('bitget'), 'https://www.bitget.com/about', 'https://www.bitget.com/about/licenses']
});

exchanges.push({
  slug: 'mexc', name: 'MEXC', type: 'exchange', aliases: ['MEXC Global', 'MEXC.com'], website: 'https://www.mexc.com',
  summary: { vi: EXCH_NOTE_VI, en: 'MEXC is a crypto exchange operating since 2018; its fee page shows spot maker fees of 0.0000% and taker fees of 0.0000%–0.0500%. Through Backcom.io, 50% of trading fees come back: 20% from MEXC daily and 30% from Backcom.io every Monday.' },
  fields: {
    founded: F(2018, 'https://www.mexc.com/about', 'Page text: "Since 2018"'),
    spot_fee_regular_pct: F({ maker: 0, taker: '0–0.05' }, 'https://www.mexc.com/fee', 'Shown as ranges: maker 0.0000%, taker 0.0000%~0.0500%; "may vary with platform events or user region"'),
    futures_fee_regular_pct: F({ maker: '0–0.04', taker: '0–0.10' }, 'https://www.mexc.com/fee', 'Shown as ranges: maker 0.000%~0.040%, taker 0.000%~0.100%'),
    ...bcExchange('mexc', { code: 'mexc-backcomio', total: 50, updated: '2026-11-21', traders: '580+', parts: [[20, 'exchange', 'daily'], [30, 'backcom', 'every Monday']] })
  },
  unknown: ['headquarters', 'regulators', 'proof_of_reserves', 'platforms', 'deposit_methods'],
  sources: [bcEX('mexc'), 'https://www.mexc.com/proof-of-reserves']
});

exchanges.push({
  slug: 'gate-io', name: 'Gate.io', type: 'exchange', aliases: ['Gate', 'Gate.com', 'Gate.io'], website: 'https://www.gate.com',
  summary: { vi: EXCH_NOTE_VI, en: 'Gate (Gate.io) is a crypto exchange founded in 2013; its Malta entity Gate Technology Ltd holds an MFSA payment institution licence, and it publishes a zk-SNARK Proof of Reserves (total reserve rate 118%). Through Backcom.io, 60% of trading fees come back: 20% from Gate daily and 40% from Backcom.io every Monday.' },
  fields: {
    founded: F(2013, 'https://www.gate.com/about-us', 'Page text: "Founded in 2013"'),
    regulators: F([
      { name: 'MFSA', country: 'Malta', entity: 'Gate Technology Ltd', license: null, type: 'Payment Institution (PI) licence under PSD2', register_check: NOT },
      { name: 'Multiple', country: 'Dubai, Malta, the EU, Australia, Italy, The Bahamas', entity: 'Gate Group', license: null, type: '"multiple regulatory licenses and registrations"; details not on this page', register_check: NOT }
    ], 'https://www.gate.com/about-us'),
    headquarters_statement: F('For the avoidance of doubt, Gate is not registered in the Cayman Islands and does not maintain any address in the Cayman Islands.', 'https://www.gate.com/about-us'),
    spot_fee_regular_pct: F({ maker: 0.10, taker: 0.10 }, 'https://www.gate.com/fee', 'VIP0; 0.09% / 0.09% with GT'),
    proof_of_reserves: F({ published: true, method: 'zk-SNARK proof, Merkle tree, audited by third parties', total_reserves_usd: 8688838336, total_reserve_ratio_pct: 118 }, 'https://www.gate.com/proof-of-reserves'),
    ...bcExchange('gate-io', { code: 'BCGLOBAL', total: 60, updated: '2026-11-21', traders: '430+', parts: [[20, 'exchange', 'daily'], [40, 'backcom', 'every Monday']] })
  },
  unknown: ['headquarters', 'futures_fee_regular_pct', 'platforms', 'deposit_methods'],
  sources: [bcEX('gate-io'), 'https://www.gate.com/legal/licenses']
});

exchanges.push({
  slug: 'kucoin', name: 'KuCoin', type: 'exchange', aliases: ['Kucoin', 'KuCoin.com'], website: 'https://www.kucoin.com',
  summary: { vi: EXCH_NOTE_VI, en: 'KuCoin is a crypto exchange that publishes a Merkle-tree Proof of Reserves (snapshot 31 Oct 2026: BTC 112%, ETH 115%, USDT 110%, USDC 127%). Through Backcom.io, 60% of trading fees come back, credited daily by KuCoin.' },
  fields: {
    proof_of_reserves: F({ published: true, method: 'Merkle tree', as_of: '2026-10-31 23:59:59 UTC+8', ratios_pct: { BTC: 112, ETH: 115, USDT: 110, USDC: 127 } }, 'https://www.kucoin.com/proof-of-reserves'),
    ...bcExchange('kucoin', { code: 'VIPBACKCOM', total: 60, updated: '2026-10-23', traders: '370+', parts: [[60, 'exchange', 'daily']] })
  },
  unknown: ['founded', 'headquarters', 'regulators', 'spot_fee_regular_pct', 'futures_fee_regular_pct', 'platforms', 'deposit_methods'],
  sources: [bcEX('kucoin'), 'https://www.kucoin.com/about-us', 'https://www.kucoin.com/vip/privilege', 'https://www.kucoin.com/legal/licenses']
});

exchanges.push({
  slug: 'bitunix', name: 'Bitunix', type: 'exchange', aliases: ['Bitunix.com'], website: 'https://www.bitunix.com',
  summary: { vi: EXCH_NOTE_VI, en: 'Bitunix is a crypto spot and derivatives exchange established in 2021; it publishes a Merkle-tree Proof of Reserves (audit 3 Nov 2026: BTC 161%, ETH 105%, USDT 106%). Through Backcom.io, 60% of trading fees come back, credited instantly by Bitunix.' },
  fields: {
    founded: F(2021, 'https://www.bitunix.com/about-us', 'Page text: "Bitunix was established in 2021"'),
    proof_of_reserves: F({ published: true, method: 'Merkle tree, Merkle root published each audit', as_of: '2026-11-03 05:42:40 UTC', ratios_pct: { BTC: 161, ETH: 105, USDT: 106 } }, 'https://www.bitunix.com/proof-of-reserve'),
    ...bcExchange('bitunix', { code: 'vipbackcom', total: 60, updated: '2026-11-21', parts: [[60, 'exchange', 'instant']] })
  },
  unknown: ['headquarters', 'regulators', 'spot_fee_regular_pct', 'futures_fee_regular_pct', 'platforms', 'deposit_methods', 'backcom_traders_joined'],
  sources: [bcEX('bitunix'), 'https://www.bitunix.com/fee-schedule']
});

fs.mkdirSync(OUT, { recursive: true });
[...brokers, ...exchanges].forEach(write);
