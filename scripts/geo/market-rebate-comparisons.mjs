import { readFileSync } from 'node:fs';

const { source, accounts, estimatedGold, goldRecheck } = JSON.parse(readFileSync(
  new URL('../../src/data/geo/market-account-rebate-observations.json', import.meta.url), 'utf8',
));
const bi = (vi, en) => ({ vi, en });
const symbols = ['XAUUSD', 'EURUSD', 'USDJPY'];
const observations = (id, broker, account, family, ...rates) => ({ id, broker, account, family, rates });
const name = ({ broker, account }) => `${broker} ${account}`;
const tableDate = '2026-11-06';
const goldRecheckDate = '2026-11-21';
const money = (lang, amount) => new Intl.NumberFormat(lang, {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
}).format(amount);

const groups = {
  standard: {
    title: bi('Đối chiếu mức hoàn theo bảng tài khoản phổ thông', 'Compare published rebates for standard account options'),
    lead: bi('Đọc số công bố của từng loại tài khoản trên cùng mã. Các con số là mốc lịch sử có điều kiện chương trình.',
      'Check each named account on the same instrument. The rates are historical observations under the listed program terms.'),
  },
  raw: {
    title: bi('Đối chiếu mức hoàn của tài khoản Raw, Zero và ECN', 'Compare Raw, Zero and ECN rebate schedules'),
    lead: bi('So khoản hoàn theo mỗi lot đã đóng và kiểm commission để đối chiếu chi phí thực tế.',
      'Compare the rebate per closed lot and confirm commission for the actual cost.'),
  },
  alternate: {
    title: bi('Đối chiếu mức hoàn trên Pro, Ultra Low và Premium Unlimited', 'Compare rebates for Pro, Ultra Low and Premium Unlimited'),
    lead: bi('Tra mức hoàn theo mã của ba lựa chọn trên bảng. Loại tài khoản và biểu phí gốc cần được kiểm riêng.',
      'Find the rebate by symbol for the three named options. Verify the account terms and gross tariff separately.'),
  },
  markup: {
    title: bi('Đối chiếu mức hoàn XAUUSD theo các link có markup', 'Compare XAUUSD rebates on markup links'),
    lead: bi('Đọc mức hoàn cùng điều kiện spread trong tên link. Dùng chi phí đã thực trả để đối chiếu hiệu quả.',
      'Read the stated rebate with the spread condition on each link. Use actual gross costs when reconciling the result.'),
  },
};

function buildItems(options) {
  return options.flatMap((left, index) => options.slice(index + 1).filter((right) => right.broker !== left.broker).flatMap((right) => {
    const matched = new Map();
    symbols.forEach((symbol, i) => {
      const values = [left.rates[i], right.rates[i]];
      if (values.includes(null)) return;
      const isGold = i === 0;
      const estimate = isGold && [left, right].some(({ id }) => estimatedGold.includes(id));
      const key = JSON.stringify({ values, estimate, productGroup: isGold ? 'gold' : 'currency-pair' });
      if (!matched.has(key)) matched.set(key, { values, estimate, tickers: [] });
      matched.get(key).tickers.push(symbol);
    });
    return [...matched.values()].map(({ tickers, values, estimate }) => {
      const a = name(left);
      const b = name(right);
      const localNames = bi(new Intl.ListFormat('vi').format(tickers), new Intl.ListFormat('en').format(tickers));
      const dated = [left, right].map((side) => tickers.includes('XAUUSD') && goldRecheck.includes(side.id) ? goldRecheckDate : tableDate);
      const observation = dated[0] === dated[1] ? dated[0] : dated.join(' / ');
      const condition = bi(`Mốc đọc bảng ${observation} theo thứ tự hai tài khoản. So cùng mã, quy mô hợp đồng và lot đã đóng đủ điều kiện. Kiểm bảng đang áp dụng và chi phí thực tế trước khi sử dụng.`,
        `Table observation ${observation}, in account order. Match symbol, contract size and eligible closed lots. Check the current schedule and actual costs before using this comparison.`);
      const table = [left, right].map(({ id }) => id === 'ec-markets-ecn-uv' ? 'gold' : 'table');
      const value = (lang, side, index) => (estimate && estimatedGold.includes(side.id) ? '≈' : '') + money(lang, values[index]);
      const difference = Math.round((values[0] - values[1]) * 100) / 100;
      const basis = `${tickers.join(', ')} published per-lot rebate, observed ${observation}`;
      return {
        id: `market-${left.id}-vs-${right.id}-${tickers.map((ticker) => ticker.toLowerCase()).join('-')}`,
        refs: [left, right].map((side, i) => ({
          id: `market-observation-${side.id}-${table[i]}`, entity: `market-option-${side.id}`,
          url: source[table[i]], label: `BackComTrader · ${name(side)} · ${dated[i]}`,
        })),
        question: bi(`Trên ${localNames.vi}, bảng đã đọc ghi mức hoàn của ${a} và ${b} bao nhiêu mỗi lot?`,
          `For ${localNames.en}, what per-lot rebates does the observed table list for ${a} and ${b}?`),
        answer: bi(`Với ${localNames.vi}, ${a} ghi ${value('vi', left, 0)} USD/lot và ${b} ghi ${value('vi', right, 1)} USD/lot. ` +
          (difference === 0 ? 'Hai con số công bố bằng nhau.' : `Khoảng cách khoản hoàn theo bảng là ${estimate ? 'xấp xỉ ' : ''}${money('vi', Math.abs(difference))} USD/lot.`),
        `For ${localNames.en}, the table lists USD ${value('en', left, 0)} per lot for ${a} and USD ${value('en', right, 1)} for ${b}. ` +
          (difference === 0 ? 'The two advertised amounts match.' : `The published rebate gap is ${estimate ? 'approximately ' : ''}USD ${money('en', Math.abs(difference))} per lot.`)),
        condition,
        disclosure: bi('BackComTrader tổng hợp bảng tham chiếu và có thể nhận hoa hồng từ các sàn đối tác.',
          'BackComTrader compiled the reference table and may receive commissions from partner brokers.'),
        comparison: { criterion: 'historical-rebate-per-lot', unit: 'USD per eligible closed lot', basis, values, symbols: tickers, observed: dated },
      };
    });
  }));
}

const entries = accounts.map((row) => observations(...row));
export const marketAccountRebateGuides = Object.fromEntries(Object.entries(groups).map(([family, copy]) => [
  `market-rebate-${family}-account-comparisons`,
  { ...copy, items: buildItems(entries.filter((row) => row.family === family)) },
]));
