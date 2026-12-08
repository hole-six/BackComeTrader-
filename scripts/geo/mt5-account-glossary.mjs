const bi = (vi, en) => ({ vi, en });
const ref = (id, article, label) => ({
  id, entity: 'metatrader', url: `https://www.metatrader5.com/en/terminal/help/trading/${article}`, label,
});
const trade = ref('glossary-mt5-trade-fields', 'performing_deals', 'MetaTrader 5 · Trade fields');
const report = ref('glossary-mt5-trading-report', 'report', 'MetaTrader 5 · Trading report');
const scope = bi('Phạm vi: các trường của tài khoản đang hiển thị trong MetaTrader 5.',
  'Scope: fields for the account currently displayed in MetaTrader 5.');
const item = (id, refs, question, answer) => ({ id, refs, question, answer, condition: scope });

export const mt5AccountGlossary = {
  'mt5-account-glossary': {
    title: bi('Thuật ngữ số dư và ký quỹ trên MetaTrader 5', 'MetaTrader 5 balance and margin glossary'),
    lead: bi('Đọc đúng trường trên thẻ Trade và báo cáo trước khi giải thích số dư tài khoản.',
      'Read the Trade tab and report fields before reconciling the account balance.'),
    items: [
      item('mt5-balance-vs-equity', [trade],
        bi('Vì sao Balance và Equity của MT5 khác nhau khi còn vị thế mở?', 'Why can Balance and Equity differ while positions are open in MT5?'),
        bi('Balance bỏ qua kết quả của vị thế đang mở. Equity tính lãi lỗ đang chạy cùng các điều chỉnh như tín dụng, commission và khoản bị khóa.',
          'Balance excludes the result of open positions. Equity includes floating P&L and adjustments such as credit, commission and blocked amounts.')),
      item('mt5-free-margin-calculation', [trade],
        bi('Free Margin trên MT5 tính từ Equity và Margin thế nào?', 'How does MT5 calculate Free Margin from Equity and Margin?'),
        bi('Free Margin bằng Equity trừ Margin theo cách tính của sàn. Kiểm cách sàn xử lý lãi lỗ đang chạy trước khi tự đối soát.',
          'Free Margin is Equity minus Margin under the broker’s calculation. Check its treatment of floating P&L when reconciling it.')),
      item('mt5-margin-level-calculation', [trade],
        bi('Margin Level trong MT5 dùng mẫu số nào?', 'What is the denominator of MT5 Margin Level?'),
        bi('Margin Level bằng Equity chia Margin đang dùng, nhân 100 để ra phần trăm. Công thức cần mức Margin lớn hơn 0.',
          'Margin Level is Equity divided by used Margin, multiplied by 100. The calculation requires a nonzero Margin.')),
      item('mt5-blocked-profit-field', [trade],
        bi('Blocked trên MT5 có thể là lãi đã ghi nhận nhưng tạm chưa dùng được không?',
          'Can MT5 Blocked show realized profit that temporarily cannot be used?'),
        bi('Có. Trong một số điều kiện của sàn, lãi chốt trong ngày có thể bị khóa và tạm chưa được tính vào Free Margin.',
          'Yes. Under some broker settings, realized intraday profit can be blocked and temporarily excluded from Free Margin.')),
      item('mt5-deposit-load-vs-margin-level', [trade, report],
        bi('Deposit Load và Margin Level trên MT5 khác nhau ở mẫu số nào?',
          'How do the denominators of MT5 Deposit Load and Margin Level differ?'),
        bi('Deposit Load dùng Margin chia Equity rồi nhân 100. Margin Level dùng Equity chia Margin rồi nhân 100. Kiểm tên chỉ số trước khi đối chiếu.',
          'Deposit Load uses Margin divided by Equity, times 100. Margin Level divides Equity by Margin, times 100. Check the metric name before comparing.')),
    ],
  },
};
