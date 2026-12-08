import { readFileSync } from 'node:fs';

const { index, hmr, vantage } = JSON.parse(readFileSync(
  new URL('../../src/data/geo/order-condition-specifications.json', import.meta.url), 'utf8',
));
const bi = (vi, en) => ({ vi, en });
const num = (lang, value) => new Intl.NumberFormat(lang, { maximumFractionDigits: 4 }).format(value);
const citations = {
  index: { id: 'exness-index-specifications', entity: 'exness', url: index.source, label: 'Exness · Indices' },
  hmr: { id: 'exness-higher-margin-requirements', entity: 'exness', url: hmr.source, label: 'Exness · Higher Margin Requirements' },
  vantage: { id: 'vantage-volume-controls', entity: 'vantage', url: vantage.source, label: 'Vantage · Minimum and maximum lot sizes' },
};
const item = (id, source, question, answer, condition) => ({ id, refs: [citations[source]], question, answer, condition });
const page = (title, lead, items) => ({ title, lead, items });
const indexScope = bi('Theo bảng CFD chỉ số ngày đối chiếu. Kiểm lại đúng mã và nền tảng trên tài khoản trước khi tính chi phí hoặc gửi lệnh.',
  'Based on the index CFD table at review. Confirm the exact symbol and platform on the trading account before calculating costs or submitting an order.');
const hmrScope = bi('Đây là lịch tham chiếu ký quỹ cao hơn (HMR) của Exness. Xác nhận cửa sổ thực tế của mã trong Exness Trade.',
  'This is the Exness higher margin requirements (HMR) reference schedule. Confirm the instrument’s current window in Exness Trade.');
const vantageScope = bi('Phạm vi là đặc tả mã trên tài khoản Vantage đang sử dụng.',
  'Applies to the symbol specification on the Vantage account in use.');
const slug = (symbols) => symbols.toLowerCase().replaceAll('_', '-').replaceAll(' ', '-');
const names = (symbols) => symbols.includes('|') ? bi(...symbols.split('|')) : bi(symbols.replaceAll(' ', ', '), symbols.replaceAll(' ', ', '));

const indexVolume = Object.entries(index.volume).map(([symbol, [contract, pip, min, mt4, mt5, night, nightMt5]]) => {
  const vi = (value) => num('vi', value);
  const en = (value) => num('en', value);
  const day = mt4 === mt5 ? bi(`${vi(mt4)} lot`, `${en(mt4)} lots`)
    : bi(`${vi(mt4)} lot trên MT4 và ${vi(mt5)} lot trên MT5`, `${en(mt4)} lots on MT4 and ${en(mt5)} on MT5`);
  const platform = nightMt5 ? ' (MT5)' : '';
  return item(`exness-index-volume-${slug(symbol)}`, 'index',
    bi(`Lệnh ${symbol} trên Exness có giới hạn lot và quy cách hợp đồng thế nào?`,
      `What are the Exness order limits and contract specifications for ${symbol}?`),
    bi(`Tối thiểu ${vi(min)} lot. Tối đa ban ngày ${day.vi}, ban đêm ${vi(night)} lot${platform}. Contract Size là ${vi(contract)} và Pip Size là ${vi(pip)}.`,
      `The minimum is ${en(min)} lots. The daytime maximum is ${day.en} and the nighttime maximum is ${en(night)} lots${platform}. Contract size is ${en(contract)} and pip size is ${en(pip)}.`),
    indexScope);
});

const indexCommission = Object.entries(index.commission).map(([symbols, [raw, zero]]) => {
  const group = names(symbols);
  return item(`exness-index-commission-${slug(symbols)}`, 'index',
    bi(`Exness tính commission Raw Spread và Zero cho ${group.vi} bao nhiêu mỗi chiều?`,
      `What is Exness’s Raw Spread and Zero commission per side for ${group.en}?`),
    bi(`Mỗi lot mỗi chiều, Raw Spread là ${num('vi', raw)} USD và Zero là ${num('vi', zero)} USD. Cộng cả hai chiều và spread để so tổng chi phí.`,
      `Per lot per side, Raw Spread is USD ${num('en', raw)} and Zero is USD ${num('en', zero)}. Include both sides and the spread when comparing total costs.`),
    indexScope);
});

const sizeCases = [['US30', 'US30_x10'], ['USTEC', 'USTEC_x100'], ['US500', 'US500_x100']].map(([base, amplified]) => {
  const original = index.volume[base];
  const variant = index.volume[amplified];
  const baseSize = original[0] * original[2];
  const variantSize = variant[0] * variant[2];
  const ratio = Math.round(100 * variantSize / baseSize) / 100;
  function math(lang, symbol, values, result) {
    return `${symbol} ${num(lang, values[2])} × ${num(lang, values[0])} = ${num(lang, result)}`;
  }
  return item(`case-exness-minimum-contract-${slug(base)}`, 'index',
    bi(`Lệnh nhỏ nhất của ${amplified} có quy mô bao nhiêu so với lệnh nhỏ nhất ${base}?`,
      `How does the smallest ${amplified} order size compare with the smallest ${base} order?`),
    bi(`Nhân lot tối thiểu với Contract Size. ${math('vi', base, original, baseSize)} và ${math('vi', amplified, variant, variantSize)}. Tỷ lệ khoảng ${num('vi', ratio)} lần theo đơn vị hợp đồng.`,
      `Multiply the minimum lot by its contract size. ${math('en', base, original, baseSize)} and ${math('en', amplified, variant, variantSize)}. The ratio is about ${num('en', ratio)} times in contract units.`),
    bi('Ví dụ quy đổi theo bảng Exness. Định giá tiền và ký quỹ cần các đầu vào tương ứng của từng mã.',
      'Worked conversion from the Exness table. Monetary valuation and margin require the applicable inputs for each symbol.'));
});

function marginWindows(period) {
  const daily = period === 'daily';
  const vi = daily ? 'nghỉ giao dịch hằng ngày' : 'nghỉ giao dịch cuối tuần';
  const en = daily ? 'daily market break' : 'weekend market break';
  return Object.entries(hmr[period]).map(([symbols, [before, after, lastSession]]) => {
    const group = names(symbols);
    const groupKey = symbols.includes('|') ? slug(group.en) : slug(symbols);
    return item(`exness-hmr-${period}-${groupKey}`, 'hmr',
      bi(`Cửa sổ HMR của ${group.vi} quanh kỳ ${vi} trên Exness kéo dài bao lâu?`,
        `What is the Exness HMR window for ${group.en} around the ${en}?`),
      bi(`Vào kỳ ${vi}, HMR của ${group.vi} bắt đầu ${before} phút trước giờ nghỉ và kết thúc ${after} phút sau khi mở cửa lại.` +
          (lastSession ? ` Ở phiên cuối, mốc bắt đầu là khoảng ${lastSession} phút trước giờ nghỉ.` : ''),
        `Around the ${en}, HMR for ${group.en} begins ${before} minutes before the break and ends ${after} minutes after reopening.` +
          (lastSession ? ` For the last session, the window begins about ${lastSession} minutes before the break.` : '')),
      hmrScope);
  });
}

const marginLeverage = Object.entries(hmr.leverage).map(([symbols, [daily, weekend]]) => {
  const group = names(symbols);
  return item(`exness-hmr-leverage-${slug(symbols)}`, 'hmr',
    bi(`Trần đòn bẩy HMR cho ${group.vi} thay đổi thế nào giữa kỳ nghỉ hằng ngày và cuối tuần?`,
      `How do the daily and weekend HMR leverage caps differ for ${group.en}?`),
    bi(`Exness công bố 1:${daily} quanh kỳ nghỉ hằng ngày và 1:${weekend} quanh kỳ nghỉ cuối tuần. Nếu đòn bẩy tài khoản thấp hơn, sàn dùng mức của tài khoản.`,
      `Exness lists 1:${daily} around daily breaks and 1:${weekend} around weekend breaks. A lower account leverage takes precedence.`),
    hmrScope);
});

export const orderConditionGuides = {
  'exness-index-volume-and-contracts': page(
    bi('Quy cách hợp đồng chỉ số Exness', 'Exness index contract specifications'),
    bi('Tra khối lượng tối thiểu, giới hạn ban ngày và ban đêm, cỡ hợp đồng và pip của mã chỉ số đang dùng.',
      'Look up minimum volume, daytime and nighttime limits, contract size and pip size for the exact index symbol.'),
    [...indexVolume,
      item('exness-index-standard-mt4-vnd', 'index',
        bi('Tài khoản Exness Standard MT4 dùng VND có nằm trong danh sách cho giao dịch chỉ số không?',
          'Is VND among the Exness Standard MT4 account currencies listed for indices?'),
        bi(`Có. Exness liệt kê ${index.standardMt4Currencies.length} đồng tiền cho Standard MT4, gồm ${index.standardMt4Currencies.join(', ')}. Kiểm danh sách mã của tài khoản để biết chỉ số cụ thể đang có.`,
          `Yes. Exness lists ${index.standardMt4Currencies.length} currencies for Standard MT4, including ${index.standardMt4Currencies.join(', ')}. Check the account’s symbol list for a particular index.`),
        indexScope),
    ]),
  'exness-index-commission-reference': page(
    bi('Commission và điều chỉnh cổ tức CFD chỉ số Exness', 'Exness index CFD commission and dividend adjustments'),
    bi('Đối chiếu commission theo lot, theo chiều và thời điểm sàn xử lý điều chỉnh cổ tức.',
      'Check per-side commission per lot and when the broker processes dividend adjustments.'),
    [...indexCommission,
      item('exness-index-dividend-utc', 'index',
        bi('Exness áp dụng điều chỉnh cổ tức CFD chỉ số lúc mấy giờ UTC?',
          'At what UTC time does Exness apply index CFD dividend adjustments?'),
        bi(`Sàn công bố mốc ${index.dividends[0]} UTC vào mùa đông và ${index.dividends[1]} UTC vào mùa hè, từ Chủ nhật đến thứ Năm.`,
          `Exness lists ${index.dividends[0]} UTC in winter and ${index.dividends[1]} UTC in summer, from Sunday through Thursday.`),
        bi('Dùng giờ UTC để đối chiếu bút toán điều chỉnh của vị thế đủ điều kiện.',
          'Use the UTC timestamp to reconcile the adjustment for an eligible position.')),
    ]),
  'exness-index-contract-cases': page(
    bi('Ví dụ quy đổi lot của chỉ số Exness có hệ số x10 hoặc x100', 'Exness index lot conversions for x10 and x100 symbols'),
    bi('So lệnh nhỏ nhất của hai mã trên cùng chỉ số bằng lot tối thiểu nhân cỡ hợp đồng của từng mã.',
      'Compare the smallest orders for two symbols on the same index using each minimum lot and contract size.'),
    sizeCases),
  'exness-hmr-break-reference': page(
    bi('Lịch ký quỹ cao hơn Exness quanh kỳ nghỉ', 'Exness higher-margin windows around market breaks'),
    bi('Tra cửa sổ HMR theo nhóm mã và kiểm thời điểm mở lại trước khi dự tính ký quỹ.',
      'Check HMR windows by instrument and confirm the reopening time before estimating required margin.'),
    [...marginWindows('daily'), ...marginWindows('weekend'), ...marginLeverage,
      item('exness-hmr-news-window', 'hmr',
        bi('Lệnh mới gần giờ tin kinh tế quan trọng chịu HMR Exness trong khoảng nào?',
          'What Exness HMR window can affect new orders around high-impact news?'),
        bi('Với phần lớn mã, lệnh mở từ 15 phút trước đến 90 giây sau tin tác động mạnh có thể chịu ký quỹ cao hơn.',
          'For most instruments, orders opened between 15 minutes before and 90 seconds after high-impact news can be subject to higher margin.'),
        hmrScope),
      item('exness-hmr-after-window', 'hmr',
        bi('Exness tính lại ký quỹ theo dữ liệu nào sau khi hết HMR?',
          'Which inputs does Exness use to recalculate margin after HMR ends?'),
        bi('Sau khi cửa sổ HMR kết thúc, sàn tự tính lại theo vốn chủ sở hữu (Equity) và đòn bẩy của tài khoản.',
          'When the HMR window ends, the broker automatically recalculates margin using account equity and leverage.'),
        hmrScope),
      item('exness-hmr-platform-indicator', 'hmr',
        bi('Xem chỉ báo thời gian HMR trên Exness ở đâu?',
          'Where can I see Exness’s HMR timing indicator?'),
        bi('Mở nhóm chỉ báo biểu đồ của Exness Terminal hoặc Exness Trade để xem thông tin thời gian HMR của mã.',
          'Open the chart indicators in Exness Terminal or Exness Trade to see the symbol’s HMR timing.'),
        hmrScope),
    ]),
  'vantage-volume-controls': page(
    bi('Kiểm tra giới hạn khối lượng lệnh Vantage', 'Check Vantage order volume limits'),
    bi('Đọc đặc tả khối lượng của đúng mã trong MT4 hoặc MT5 rồi kiểm tra bước lot và ký quỹ.',
      'Read the exact symbol’s MT4 or MT5 volume specification, then check the lot increment and available margin.'),
    [
      item('vantage-volume-specification-fields', 'vantage',
        bi('Tìm lot tối thiểu, lot tối đa và bước lot Vantage ở đâu trong MT4 hoặc MT5?',
          'Where can I find Vantage’s minimum, maximum and step volume in MT4 or MT5?'),
        bi('Mở Market Watch, bấm chuột phải vào đúng mã rồi chọn Specification. Đọc Minimum volume, Maximum volume và Volume step.',
          'In Market Watch, right-click the symbol and select Specification. Check Minimum volume, Maximum volume and Volume step.'),
        vantageScope),
      item('vantage-volume-valid-range-invalid-increment', 'vantage',
        bi('Lệnh 0,015 lot Vantage có hợp lệ khi lot tối thiểu và bước lot đều là 0,01 không?',
          'Is a 0.015-lot Vantage order valid with a minimum and step of 0.01 lots?'),
        bi('0,015 lot vượt mức tối thiểu nhưng sai bước 0,01. Các mức đầu tiên theo bước này là 0,01 và 0,02 lot, nếu vẫn trong giới hạn của mã.',
          'It exceeds the minimum but fails the 0.01 lot increment. The first two sizes on that grid are 0.01 and 0.02 lots, provided they remain within the symbol’s range.'),
        bi('Ví dụ tính bước lot từ đặc tả giả định, áp dụng khi hai trường cùng bằng 0,01 lot.',
          'Worked lot-step example for a hypothetical specification where both fields are 0.01 lots.')),
      item('vantage-volume-maximum-single-order', 'vantage',
        bi('Maximum volume trong đặc tả Vantage áp dụng cho một lệnh hay tổng vị thế?',
          'Does Vantage’s Maximum volume refer to one order or total exposure?'),
        bi('Trong đặc tả Vantage, Maximum volume thường là giới hạn mỗi lệnh. Muốn đánh giá tổng vị thế, kiểm thêm giới hạn áp dụng của tài khoản và ký quỹ khả dụng.',
          'In Vantage’s specification, Maximum volume generally caps each order. To assess total exposure, also check the account’s applicable limits and free margin.'),
        vantageScope),
      item('vantage-volume-free-margin-rejection', 'vantage',
        bi('Vantage có thể từ chối vì thiếu ký quỹ dù khối lượng đúng bước và trong giới hạn không?',
          'Can Vantage reject an order for insufficient margin even when its lot size is valid?'),
        bi('Có. Free Margin cần đủ cho lệnh mới. Số ký quỹ cần phụ thuộc mã, Contract Size, giá, đòn bẩy và điều kiện ký quỹ tại thời điểm đặt.',
          'Yes. Free Margin must cover the new order. Required margin depends on the symbol, contract size, price, leverage and applicable margin conditions.'),
        vantageScope),
      item('case-vantage-base-currency-quantity', 'vantage',
        bi('Nếu Contract Size là 100.000 đơn vị đồng cơ sở, 0,25 lot Vantage đại diện bao nhiêu đơn vị?',
          'At a contract size of 100,000 base units, how many units does 0.25 Vantage lots represent?'),
        bi('0,25 × 100.000 = 25.000 đơn vị đồng cơ sở. Lấy đúng Contract Size của mã từ Specification trước khi quy đổi.',
          'Multiply 0.25 by 100,000 to get 25,000 base currency units. Use the symbol’s actual Contract Size from Specification for real conversions.'),
        bi('Ví dụ dùng quy cách của một cặp tiền tệ. Các nhóm sản phẩm có thể có cỡ hợp đồng khác.',
          'This example uses a currency pair specification. Other product groups can have different contract sizes.')),
      item('vantage-volume-order-support-evidence', 'vantage',
        bi('Cần chuẩn bị dữ liệu gì khi nhờ Vantage kiểm lỗi khối lượng lệnh?',
          'What details should I send Vantage support for an order volume error?'),
        bi('Ghi số tài khoản giao dịch, mã, khối lượng đã thử và thông báo lỗi hiện trên nền tảng.',
          'Record the trading account number, symbol, attempted volume and the error shown in the platform.'),
        vantageScope),
    ]),
};
