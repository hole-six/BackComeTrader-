const locale = (vi, en) => ({ vi, en });
const ref = (id, url, label, entity) => ({ id, url, label, entity });
const pricing = ref('calc-vantage-execution-cost',
  'https://global.vantagehelpcenter.com/hc/en-us/articles/14302580226831-What-is-the-difference-between-a-Standard-STP-account-and-a-Raw-ECN-account',
  'Vantage · Trading cost example', 'vantage');
const financing = ref('calc-vantage-swap-sign',
  'https://global.vantagehelpcenter.com/hc/en-us/articles/10948955462031-What-are-swap-fees',
  'Vantage · Swap fees', 'vantage');
const terms = ref('calc-bct-closed-statement', 'https://backcomtrader.vn/en/term-of-service',
  'BackComTrader · Service terms v2.0', 'backcomtrader');
const condition = locale('Dùng cùng một mã, khối lượng và đồng tiền cho mọi khoản trong công cụ.',
  'Use the same instrument, volume and currency for every input to the calculator.');
const item = (id, refs, question, answer) => ({ id, refs, question, answer, condition });

export const netCostGuide = {
  'net-cost-calculator': {
    title: locale('Công cụ tính chi phí giao dịch sau hoàn', 'Net trading cost calculator'),
    lead: locale('Nhập khối lượng, spread, phí và khoản hoàn theo cùng đồng tiền để xem chi phí của lệnh đã đóng.',
      'Enter volume, spread, charges and the rebate in one currency to calculate the closed trade’s costs.'),
    items: [
      item('net-cost-spread-pips-input', [pricing],
        locale('Nhập giá trị pip cho một lot hay cho cả lệnh trong công cụ?', 'Should I enter pip value for one lot or for the whole trade?'),
        locale('Nhập giá trị một pip cho một lot. Công cụ tính chi phí spread bằng pip spread nhân giá trị pip rồi nhân khối lượng lot.',
          'Enter the value of one pip for one lot. The calculator multiplies the spread in pips by that pip value and the trade’s lot volume.')),
      item('net-cost-commission-per-side-input', [pricing],
        locale('Nếu biểu commission ghi 3 mỗi lot mỗi chiều, nhập 3 hay 6?', 'If commission is 3 per lot per side, do I enter 3 or 6?'),
        locale('Nhập 3 vào ô commission mỗi lot mỗi chiều. Với lệnh khép kín một lot, công cụ nhân hai chiều thành 6 cùng đơn vị tiền.',
          'Enter 3 in the per-lot, per-side field. For a closed one-lot trade, the calculator counts two sides for a total of 6 in the same currency.')),
      item('net-cost-signed-swap-input', [financing],
        locale('Tôi nhập swap bị trừ trên sao kê với dấu nào?', 'What sign should I use for a swap debit from the statement?'),
        locale('Nhập swap bị trừ với dấu âm và swap ghi có với dấu dương. Công cụ trừ giá trị có dấu, nên swap âm làm chi phí tăng.',
          'Enter a swap debit as negative and a swap credit as positive. The calculator subtracts the signed value, so a negative swap increases cost.')),
      item('net-cost-actual-rebate-input', [terms],
        locale('Công cụ dùng khoản hoàn dự kiến hay khoản đã chốt để đối soát?', 'Should I use the estimated or settled rebate to reconcile a trade?'),
        locale('Dùng khoản đã chốt và ghi có cho đúng lệnh. Khi khoản hoàn còn dự kiến, nhập 0 để xem chi phí trước khoản hoàn.',
          'Use the settled amount credited to the trade. If the rebate is still an estimate, enter zero to see the cost before that credit.')),
      item('net-cost-negative-result-meaning', [pricing, financing, terms],
        locale('Chi phí ròng âm trong công cụ nói lên điều gì?', 'What does a negative net cost mean in the calculator?'),
        locale('Khoản hoàn và swap ghi có đang lớn hơn các phí đã nhập. Kết quả chỉ thuộc phần chi phí. Lãi lỗ do giá thay đổi cần được đối chiếu riêng.',
          'The entered rebates and swap credits exceed the entered charges. This result covers costs. Reconcile price-movement P&L separately.')),
    ],
  },
};

export function renderNetCostCalculator(lang, escape) {
  const fields = [
    ['lots', locale('Khối lượng (lot)', 'Trade size (lots)'), 1, '0.000001'],
    ['spread', locale('Spread (pip)', 'Spread (pips)'), 0.4, 0],
    ['pip', locale('Giá trị pip (tiền/lot)', 'Pip value (currency/lot)'), 10, '0.000001'],
    ['commission', locale('Commission (tiền/lot/chiều)', 'Commission (currency/lot/side)'), 3, 0],
    ['swap', locale('Swap cả lệnh (+ ghi có, − ghi nợ)', 'Trade swap (+ credit, − debit)'), 0, null],
    ['rebate', locale('Khoản hoàn đã ghi có', 'Rebate credited'), 0, 0],
  ];
  const total = [
    ['spread', locale('Chi phí spread', 'Spread cost')],
    ['commission', locale('Commission hai chiều', 'Round-trip commission')],
    ['gross', locale('Chi phí trước hoàn', 'Cost before rebate')],
    ['net', locale('Chi phí sau hoàn', 'Net cost')],
  ];
  const heading = locale('Nhập số liệu của lệnh', 'Enter the trade details');
  const calculate = locale('Tính chi phí', 'Calculate cost');
  const error = locale('Kiểm tra lại các giá trị đã nhập.', 'Check the amounts entered.');
  return `<form class="net-cost" data-net-cost data-invalid="${escape(error[lang])}">
<h2 id="net-cost-inputs">${escape(heading[lang])}</h2>
<div class="net-cost-fields">${fields.map(([name, label, initial, minimum]) => `<label>${escape(label[lang])}
  <input name="${name}" type="number" inputmode="decimal" step="any" value="${initial}"${minimum === null ? '' : ` min="${minimum}"`} required></label>`).join('')}</div>
<button type="submit" disabled>${escape(calculate[lang])}</button>
<p data-error role="status" hidden></p>
<dl aria-live="polite">${total.map(([name, label]) => `<div><dt>${escape(label[lang])}</dt><dd><output data-cost="${name}">—</output></dd></div>`).join('')}</dl>
</form>`;
}
