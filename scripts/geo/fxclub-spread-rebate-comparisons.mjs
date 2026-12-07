import { readFileSync } from 'node:fs';

const { observed, options, pairs } = JSON.parse(readFileSync(
  new URL('../../src/data/geo/fxrebateclub-pair-examples.json', import.meta.url), 'utf8',
));
const bi = (vi, en) => ({ vi, en });
const optionKey = (id, symbol) => `${id}|${symbol}`;
const quotes = new Map(options.map((option) => [optionKey(option.account_id, option.symbol), option]));
const name = ({ broker, account }) => `${broker} ${account}`;
const show = (lang, value) => new Intl.NumberFormat(lang, { maximumFractionDigits: 6 }).format(value);
const list = (lang, values) => new Intl.ListFormat(lang).format(values);
const disclosure = bi('BackComTrader tổng hợp ví dụ và có thể nhận hoa hồng từ một số sàn đối tác.',
  'BackComTrader compiles these examples and may receive commission from some broker partners.');
const isUsdQuote = (symbol) => symbol.endsWith('USD');
const ref = ({ account_id, url, broker, account }) => ({
  id: `fxclub-pair-source-${account_id}`, entity: `fxclub-case-${account_id}`,
  url, label: `FXRebateClub · ${broker} ${account}`,
});

function spreadResidual(lang, option) {
  return `${show(lang, option.spread)} − ${show(lang, option.rebate)} = ${show(lang, option.remaining)}`;
}

function compare(pair, a, b) {
  const symbols = pair.symbols;
  const viName = list('vi', symbols);
  const enName = list('en', symbols);
  const condition = isUsdQuote(symbols[0])
    ? bi(`Ví dụ FXRebateClub đã đọc ngày ${observed}. Với cặp định giá USD và lot chuẩn 100.000 đơn vị, 1 pip bằng 10 USD. Phép tính dùng spread và khoản hoàn của ví dụ, trước commission và phí khác.`,
      `FXRebateClub examples read on ${observed}. For a USD-quoted pair with a 100,000-unit lot, one pip is USD 10. The calculation uses the example spread and rebate before commission and other fees.`)
    : bi(`Ví dụ FXRebateClub đã đọc ngày ${observed}, với khoản hoàn quy về pip cho một lot chuẩn. Kiểm giá trị pip theo đồng định giá nếu cần quy đổi sang tiền. Phép tính đứng trước commission và phí khác.`,
      `FXRebateClub examples read on ${observed}, with rebates expressed in pips per standard lot. Check the quote currency’s pip value for cash conversion. The calculation precedes commission and other fees.`);
  return {
    id: `fxclub-spread-rebate-${pair.left}-vs-${pair.right}-${symbols.map((symbol) => symbol.toLowerCase()).join('-')}`,
    refs: [ref(a), ref(b)],
    question: bi(`Trong ví dụ FXRebateClub cho ${viName}, spread còn lại trước commission của ${name(a)} và ${name(b)} là bao nhiêu?`,
      `What remains of the ${enName} spread before commission for ${name(a)} and ${name(b)} in the FXRebateClub examples?`),
    answer: bi(
      `Trừ khoản hoàn quy ra pip khỏi spread công bố của ${viName}. ${name(a)} còn ${spreadResidual('vi', a)} pip. ${name(b)} còn ${spreadResidual('vi', b)} pip.`,
      `Subtract the rebate in pips from the published spread for ${enName}. ${name(a)} has ${spreadResidual('en', a)} pips remaining. ${name(b)} has ${spreadResidual('en', b)} pips remaining.`),
    condition,
    disclosure,
    comparison: {
      criterion: 'published-spread-less-rebate-before-commission', unit: 'pips', symbols,
      basis: 'FXRebateClub standard-lot examples before commission',
      values: [a, b].map(({ spread, rebate, remaining }) => [spread, rebate, remaining]),
    },
  };
}

const byAccountAndQuote = new Map();
for (const pair of pairs) {
  const symbol = pair.symbols[0];
  const a = quotes.get(optionKey(pair.left, symbol));
  const b = quotes.get(optionKey(pair.right, symbol));
  const group = isUsdQuote(symbol) ? 'usd-quote' : 'cad-chf-jpy-quote';
  const key = `fxclub-spread-rebate-${pair.left}-${group}-comparisons`;
  if (!byAccountAndQuote.has(key)) {
    const products = group === 'usd-quote'
      ? bi('cặp định giá USD', 'USD-quoted pairs')
      : bi('cặp định giá CAD, CHF hoặc JPY', 'CAD-, CHF- or JPY-quoted pairs');
    byAccountAndQuote.set(key, {
      title: bi(`So spread sau bù hoàn của ${name(a)} trên ${products.vi}`,
        `Compare spread after rebate for ${name(a)} on ${products.en}`),
      lead: bi(`Đối chiếu spread và khoản hoàn theo ${products.vi} của ${name(a)} trong bảng ví dụ FXRebateClub. Phép tính đứng trước commission.`,
        `Compare the example spread and rebate for ${name(a)} on ${products.en} in the FXRebateClub tables. Calculations precede commission.`),
      items: [],
    });
  }
  byAccountAndQuote.get(key).items.push(compare(pair, a, b));
}

export const fxClubSpreadRebateGuides = Object.fromEntries(byAccountAndQuote);

const pepperstoneSource = {
  id: 'fxclub-pepperstone-eurusd-examples',
  entity: 'fxclub-case-pepperstone-standard',
  url: 'https://fxrebateclub.com/brokers/pepperstone',
  label: 'FXRebateClub · Pepperstone Standard',
};
export const fxClubPepperstoneQuoteCheck = {
  id: 'fxclub-pepperstone-eurusd-table-versus-panel',
  refs: [pepperstoneSource],
  question: bi('FXRebateClub ghi spread EURUSD Pepperstone Standard là 1,1 và 1,3 pip ở đâu?',
    'Where does FXRebateClub show 1.1 and 1.3 pips for Pepperstone Standard EURUSD?'),
  answer: bi('Mục Spreads & Rebates hiển thị ví dụ spread 1,1 pip và hoàn 0,40 pip. Bảng loại tài khoản ghi spread 1,30 pip, hoàn 4 USD, commission 0 USD và spread sau hoàn 0,90 pip. Giá trị 0,90 thuộc bộ đầu vào trong bảng loại tài khoản.',
    'The Spreads & Rebates panel shows a sample spread of 1.1 pips and a 0.40-pip rebate. The account-type table shows a 1.30-pip spread, USD 4 rebate, USD 0 commission and 0.90-pip effective spread. The 0.90 figure belongs to the inputs in the account-type table.'),
  condition: bi(`Đối chiếu hai phần cùng trang đã đọc ngày ${observed}. Giữ bộ đầu vào và kết quả trong đúng phần công bố.`,
    `Two sections of the same page were reviewed on ${observed}. Keep inputs and results from the corresponding section together.`),
};
