import { readFileSync } from 'node:fs';

const local = (vi, en) => ({ vi, en });
const table = JSON.parse(readFileSync(new URL('../../src/data/geo/vantage-commission-currencies.json', import.meta.url), 'utf8'));
const fees = (entity) => ({ id: 'vantage-commission-table', url: table.source, label: 'Vantage · Commission table', entity });
const help = (id, article, label) => ({
  id, url: `https://global.vantagehelpcenter.com/hc/en-us/articles/${article}`, label, entity: 'vantage',
});
const swap = help('vantage-swap-help', '10948955462031-What-are-swap-fees', 'Vantage · Swap fees');
const admin = help('vantage-admin-help', '10574233255439-Why-Does-My-Swap-Free-Account-Have-an-Administration-Fee',
  'Vantage · Swap-Free administration fees');
const calculated = help('vantage-swap-formulas', '10949011029519-Why-was-a-swap-fee-charged-to-my-Vantage-trading-account',
  'Vantage · Swap calculation methods');
const scope = local('Phạm vi: mô tả trên Vantage Help Center cho hợp đồng đủ điều kiện.',
  'Scope: the Vantage Help Center description for eligible contracts.');
const commissionScope = local('Một lot chuẩn theo biểu đồng tiền tài khoản của VIG Group. Kiểm pháp nhân và biểu phí áp dụng cho tài khoản.',
  'One standard lot in the account-currency schedule published by VIG Group. Verify the contracting entity and applicable tariff.');
const disclosure = local('BackComTrader biên soạn so sánh với tư cách đối tác nhận hoa hồng từ Vantage.',
  'BackComTrader publishes this comparison and earns commission as a Vantage partner.');
const row = (id, ref, question, answer, condition = scope) => ({ id, refs: [ref], question, answer, condition });
const monetary = (lang, amount, code) => `${new Intl.NumberFormat(lang).format(amount)} ${code}`;

export const vantageCostGuides = {
  'vantage-commission-currency-comparison': {
    title: local('So sánh commission Vantage theo đồng tiền tài khoản', 'Compare Vantage commission by account currency'),
    lead: local('Tra phí một chiều và khép kín cho một lot trên RAW ECN và PRO ECN theo cùng đồng tiền tài khoản.',
      'Compare one-side and round-trip figures for one lot on RAW ECN and PRO ECN in the same account currency.'),
    items: Object.entries(table.currencies).map(([code, values]) => {
      const [raw, pro] = values;
      const amounts = (lang) => [raw, raw * 2, pro, pro * 2].map((amount) => monetary(lang, amount, code));
      const [viRaw, viRawTotal, viPro, viProTotal] = amounts('vi');
      const [enRaw, enRawTotal, enPro, enProTotal] = amounts('en');
      return {
        id: `vantage-commission-${code.toLowerCase()}`,
        refs: [fees('vantage-rate-raw-ecn'), fees('vantage-account-pro-ecn')],
        question: local(`Vantage tính commission RAW ECN và PRO ECN bao nhiêu khi tài khoản dùng ${code}?`,
          `How much commission does Vantage list for RAW ECN and PRO ECN accounts in ${code}?`),
        answer: local(`RAW ECN ${viRaw} mỗi chiều và ${viRawTotal} khép kín. PRO ECN ${viPro} mỗi chiều và ${viProTotal} khép kín.`,
          `RAW ECN lists ${enRaw} per side and ${enRawTotal} round trip. PRO ECN lists ${enPro} per side and ${enProTotal} round trip.`),
        condition: commissionScope, disclosure,
        comparison: { criterion: 'commission-by-currency', unit: `${code}/standard lot/side`, basis: code, values },
      };
    }),
  },
  'vantage-overnight-reference': {
    title: local('Đọc swap và phí qua đêm của Vantage', 'Read Vantage swap and overnight fees'),
    lead: local('Đối chiếu ngày rollover, hướng lệnh và đơn vị trước khi kiểm khoản ghi nợ hoặc ghi có.',
      'Match rollover days, position direction and units before reconciling an overnight debit or credit.'),
    items: [
      row('vantage-swap-settlement-time', swap,
        local('Swap Vantage tính lúc nửa đêm theo giờ máy chủ hay giờ tại Việt Nam?', 'Does Vantage settle swaps at midnight server time or local time?'),
        local('Vantage dùng 00:00 giờ máy chủ. Máy chủ dùng GMT+2 hoặc GMT+3 tùy giờ mùa hè. Quy đổi giờ máy chủ để khớp lịch sử.',
          'Vantage uses 00:00 server time, GMT+2 or GMT+3 depending on daylight saving. Convert server time before reconciling history.')),
      row('vantage-swap-three-day-product-split', swap,
        local('Vantage thường tính swap ba ngày cho vàng và dầu vào cùng ngày không?', 'Does Vantage generally apply three-day swaps to gold and oil on the same day?'),
        local('Thông thường vàng gộp vào thứ Tư và dầu gộp vào thứ Sáu. Kiểm lịch áp dụng cho đúng hợp đồng.',
          'Generally, gold uses the Wednesday rollover and oil uses Friday. Verify the schedule for the exact contract.')),
      row('vantage-swap-sign-on-statement', swap,
        local('Swap dương và swap âm trên lịch sử Vantage có ý nghĩa gì?', 'What do positive and negative swaps mean in Vantage history?'),
        local('Swap dương là khoản ghi có. Swap âm là khoản trừ. Dùng đúng cột Swap Long hoặc Swap Short theo hướng vị thế.',
          'A positive swap is a credit. A negative swap is a debit. Read Swap Long or Swap Short for the matching position direction.')),
      row('vantage-swap-hedged-positions', calculated,
        local('Khi giữ cả lệnh mua và bán cùng một mã ở Vantage, swap hai chiều có tự bù hết không?',
          'Do swaps cancel out automatically when both a buy and sell position are open in the same Vantage symbol?'),
        local('Hai hướng có thể dùng hai mức swap khác nhau. Đối soát khoản ghi nợ và ghi có của từng vị thế trước khi cộng.',
          'The two directions can use different swap rates. Reconcile the separate debit and credit before adding them together.')),
      row('vantage-swap-free-account-denomination', admin,
        local('Phí quản lý Swap-Free của Vantage được trừ bằng đồng nào?', 'In what currency does Vantage debit a Swap-Free administration fee?'),
        local('Phí trừ bằng đồng tiền tài khoản. Nếu biểu phí dùng đồng khác, Vantage quy đổi theo tỷ giá tại thời điểm áp dụng.',
          'Vantage debits the fee in the account currency. When the tariff is in another currency, it uses the prevailing conversion rate.')),
      row('vantage-swap-free-balance-history', admin,
        local('Tra phí quản lý qua đêm của Vantage trong lãi lỗ lệnh hay lịch sử tài khoản?',
          'Where does Vantage show the Swap-Free administration fee separately from trade P&L?'),
        local('Tra lịch sử tài khoản hoặc giao dịch. Phí được khấu trừ từ số dư và ghi riêng với lãi lỗ lệnh.',
          'Use account or trading history. The fee is debited from balance and recorded separately from the position’s P&L.')),
      row('vantage-swap-free-per-night-charge', admin,
        local('Sau khi đã bị tính phí quản lý Swap-Free, vị thế giữ thêm đêm có thể bị trừ tiếp không?',
          'Can a Vantage Swap-Free position incur another administration fee on a later night?'),
        local('Có. Vị thế có thể tiếp tục chịu phí ở từng đêm áp dụng. Biểu ngày lễ và cuối tuần có thể điều chỉnh.',
          'Yes. The position can incur the fee on further eligible nights. The schedule may adjust for weekends and holidays.')),
    ],
  },
};
