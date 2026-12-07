import { readFileSync } from 'node:fs';

const bi = (vi, en) => ({ vi, en });
const dataset = (name) => JSON.parse(readFileSync(new URL(`../../src/data/geo/${name}.json`, import.meta.url), 'utf8'));
const overnight = dataset('exness-overnight-fee-tiers');
const fee = { id: 'exness-overnight-admin', entity: 'exness', url: overnight.source, label: 'Exness · Overnight administration fees' };
const commission = dataset('exness-commodity-commission');
const costs = { id: 'exness-commodity-commission', entity: 'exness', url: commission.source, label: 'Exness · Commodity specifications' };
const number = (lang, value) => new Intl.NumberFormat(lang, { maximumFractionDigits: 4 }).format(value);
const join = (lang, values) => new Intl.ListFormat(lang, { type: 'conjunction' }).format(values);
const feeScope = bi(`Áp dụng nếu tài khoản thuộc diện phí quản lý lệnh giữ qua mốc ngày của Exness. Bảng cập nhật ${overnight.published}.`,
  `Applies when Exness’s overnight administration fee applies to the account. Table updated ${overnight.published}.`);
const commissionScope = bi(`Mức cho một chiều giao dịch và một lot của đúng mã CFD, theo đặc tả cập nhật ${commission.published}.`,
  `Rates cover one side and one lot of the exact CFD symbol, based on specifications updated ${commission.published}.`);
const disclosure = bi('BackComTrader biên soạn so sánh và nhận hoa hồng từ các sàn đối tác.',
  'BackComTrader publishes this comparison and earns commission from its broker partners.');
const item = (id, refs, question, answer, condition = feeScope) => ({ id, refs, question, answer, condition });
const market = {
  'currency-pairs': bi('nhóm tiền tệ', 'the currency-pair table'),
  commodities: bi('hàng hóa', 'commodities'),
  indices: bi('chỉ số', 'indices'),
  stocks: bi('CFD cổ phiếu', 'stock CFDs'),
};
const feeGuideLead = {
  'currency-pairs': bi('Đối chiếu phụ phí qua đêm của EURUSD, USDJPY và các mã cùng biểu trước khi tính chi phí giữ lệnh.',
    'Look up administration fees for EURUSD, USDJPY and their tariff groups before calculating holding costs.'),
  commodities: bi('Tra đúng biểu phí qua đêm của vàng, bạc, dầu và khí. Mã khác đồng định giá có thể thuộc mức phí khác.',
    'Find the overnight fee for gold, silver, oil and gas. Symbols quoted in different currencies can have different rates.'),
  indices: bi('Kiểm phí qua đêm cho từng mã chỉ số. Các mã có hệ số x10 hoặc x100 có mức riêng.',
    'Match overnight fees to the exact index symbol, including separately priced x10 and x100 contracts.'),
  stocks: bi('Tìm mã CFD cổ phiếu như AAPL, AMZN và NVDA trong các nhóm phí quản lý qua đêm.',
    'Find stock CFD symbols such as AAPL, AMZN and NVDA in the overnight administration fee bands.'),
};
const feeTables = Object.fromEntries(Object.entries(overnight.groups).map(([group, tariffs]) => [
  `exness-overnight-admin-${group}`, {
    title: bi(`Phí quản lý qua đêm Exness cho ${market[group].vi}`, `Exness overnight administration fees for ${market[group].en}`),
    lead: feeGuideLead[group],
    items: Object.entries(tariffs).map(([rate, symbols]) => {
      const examples = symbols.slice(0, 3);
      return item(`exness-admin-${group}-${rate}`, [fee],
        bi(`Phí quản lý qua đêm Exness cho ${join('vi', examples)} là bao nhiêu?`,
          `What overnight administration rate does Exness list for ${join('en', examples)}?`),
        bi(`Mức công bố là ${rate} USD mỗi lot. Các mã ${market[group].vi} cùng mức: ${symbols.join(', ')}.`,
          `Exness lists USD ${rate} per lot. Symbols at this rate in ${market[group].en}: ${symbols.join(', ')}.`));
    }),
  },
]));

function compareCommission() {
  const groups = new Map();
  for (const [symbol, amounts] of Object.entries(commission.symbols)) {
    const key = amounts.join('/');
    if (!groups.has(key)) groups.set(key, { amounts, symbols: [] });
    groups.get(key).symbols.push(symbol);
  }
  const accounts = ['raw-spread', 'zero'].map((account) => ({ ...costs, entity: `exness-account-${account}` }));
  return [...groups.values()].map(({ amounts, symbols }) => {
    const [raw, zero] = amounts;
    return {
      ...item(`exness-side-commission-${symbols.map((symbol) => symbol.toLowerCase()).join('-')}`, accounts,
        bi(`Commission Exness Raw Spread và Zero cho ${join('vi', symbols)} là bao nhiêu mỗi chiều?`,
          `What is the Exness Raw Spread versus Zero commission per side for ${join('en', symbols)}?`),
        bi(`Raw Spread ${number('vi', raw)} USD và Zero ${number('vi', zero)} USD mỗi lot mỗi chiều. So chi phí toàn lệnh thì cộng cả hai chiều và spread.`,
          `Raw Spread lists USD ${number('en', raw)} and Zero USD ${number('en', zero)} per lot per side. Include both sides and the spread when comparing full-trade costs.`),
        commissionScope),
      disclosure,
      comparison: { criterion: 'commission-per-lot-per-side', unit: commission.unit, basis: symbols.join(', '), values: amounts },
    };
  });
}

export const exnessCostGuides = {
  ...feeTables,
  'exness-commission-by-commodity': {
    title: bi('So sánh commission hàng hóa Exness theo mã', 'Compare Exness commodity commission by symbol'),
    lead: bi('Đối chiếu cùng mã, cùng một lot và cùng một chiều trên Raw Spread và Zero. Mức này dùng làm một đầu vào của phép tính chi phí.',
      'Compare Raw Spread and Zero using the same symbol, one lot and one side. The quote is one input to the total cost calculation.'),
    items: compareCommission(),
  },
  'exness-overnight-cost-cases': {
    title: bi('Ví dụ tính chi phí trên Exness', 'Worked Exness cost examples'),
    lead: bi('Dùng các tình huống giả định bằng số để kiểm cách nhân biểu phí với khối lượng và đọc kết quả đối soát.',
      'Use worked examples to check fee arithmetic against the volume and the account statement.'),
    items: [
      item('case-exness-fractional-admin-fee', [fee],
        bi('Nếu phí quản lý là 75 USD/lot thì lệnh 0,5 lot giữ qua mốc tính phí tốn bao nhiêu?',
          'At USD 75 per lot, what is the overnight administration fee on 0.5 lot?'),
        bi('Phí giả định là 37,50 USD. Phép tính là 0,5 × 75 và không làm tròn khối lượng lên 1 lot.',
          'The example fee is USD 37.50. Multiply 0.5 by 75 and keep the fractional lot.')),
      item('case-exness-admin-three-positions', [fee],
        bi('Ba vị thế cùng mức phí 75 USD/lot có khối lượng 0,2, 0,6 và 0,3 lot thì tổng phí là bao nhiêu?',
          'What is the total fee for three positions of 0.2, 0.6 and 0.3 lots at USD 75 per lot?'),
        bi('Tổng là 1,1 lot. Nếu cả ba cùng thuộc một tài khoản và đủ điều kiện tính phí, 1,1 × 75 = 82,50 USD.',
          'The total volume is 1.1 lots. If all positions are on one account and subject to the fee, 1.1 × 75 gives USD 82.50.')),
      item('case-exness-admin-fee-balance-limit', [fee],
        bi('Nếu phí quản lý tính ra 37,50 USD mà tài khoản còn 20 USD, Exness có thể trừ bao nhiêu?',
          'How much can Exness debit if the calculated administration fee is USD 37.50 and the balance is USD 20?'),
        bi('Trong ví dụ, tối đa 20 USD do Exness giới hạn phí ở số dư khả dụng. Kiểm bút toán số dư để biết khoản thực trừ.',
          'The example debit is capped at USD 20 because Exness limits the charge to the available balance. Check the balance entry for the amount actually debited.')),
      item('case-exness-xauusd-roundtrip', [costs],
        bi('Mở và đóng đủ 1 lot XAUUSD Raw Spread trên Exness thì commission hai chiều là bao nhiêu?',
          'What is the round-trip commission on one Exness Raw Spread lot of XAUUSD?'),
        bi('Theo mức công bố 3,50 USD mỗi chiều, hai chiều là 7 USD. Cộng spread và các phí áp dụng để ra tổng chi phí.',
          'At the listed USD 3.50 per side, the round-trip commission is USD 7. Add spread and any applicable charges for the total cost.'), commissionScope),
      item('case-exness-usoil-two-cost-bases', [costs, fee],
        bi('Nếu 1 lot USOIL Zero vừa phát sinh commission mở đóng vừa chịu phí qua đêm, hai khoản cộng bao nhiêu?',
          'What is the sum of commission and an applicable overnight administration charge for one Exness Zero lot of USOIL?'),
        bi('Theo hai mức công bố, commission là 2 × 6,25 = 12,50 USD. Với một lần phí qua đêm 200 USD, tổng hai khoản là 212,50 USD.',
          'The listed commission is 2 × USD 6.25 = USD 12.50. With one applicable USD 200 overnight fee, the two charges total USD 212.50.'),
        bi('Ví dụ dùng một lot khép kín, một lần phí qua đêm và chỉ gồm hai khoản đã nêu.',
          'Worked example for one round-trip lot and one overnight debit, covering the two named charges.')),
      item('case-exness-indices-admin-amplification', [fee],
        bi('Giữ cùng 0,2 lot US500 và US500_x100 qua mốc ngày thì phí quản lý mỗi mã chênh bao nhiêu?',
          'What is the overnight administration fee difference between 0.2 lot of US500 and US500_x100?'),
        bi('Mức công bố lần lượt là 1 và 100 USD mỗi lot. Với 0,2 lot, hai khoản là 0,20 và 20 USD, chênh 19,80 USD.',
          'Exness lists USD 1 and USD 100 per lot respectively. At 0.2 lot the fees are USD 0.20 and USD 20, a difference of USD 19.80.'),
        bi('Ví dụ cùng số lot và một lần tính phí cho mỗi mã. Hai mã có quy mô hợp đồng khác nhau.',
          'The example uses equal lot counts and one fee debit per symbol. The instruments have different contract sizes.')),
    ],
  },
};
