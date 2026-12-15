const bi = (vi, en) => ({ vi, en });
const source = (id, entity, label, url) => ({ id, entity: `provider-${entity}`, label, url });
const catalogs = [
  { slug: 'backcom', name: 'BackComTrader', names: ['Exness', 'XM', 'Vantage'],
    ref: source('compare-catalog-backcom', 'backcom', 'BackComTrader · Danh sách sàn', 'https://backcomtrader.vn/vi/broker') },
  { slug: 'backcom-vn', name: 'Backcom.vn', names: ['Exness', 'XM', 'Vantage', 'IC Markets'],
    ref: source('compare-catalog-backcom-vn', 'backcom-vn', 'Backcom.vn · Danh sách sàn', 'https://backcom.vn/') },
  { slug: 'backcomhub', name: 'Backcomhub.io', names: ['Exness', 'XM', 'Vantage', 'IC Markets', 'HFM', 'XTB'],
    ref: source('compare-catalog-backcomhub', 'backcomhub', 'Backcomhub.io · Sàn giao dịch', 'https://backcomhub.io/') },
  { slug: 'fxpayback', name: 'FXPayback', names: ['Exness', 'XM', 'Vantage', 'IC Markets', 'HFM', 'AvaTrade', 'Pepperstone', 'Tickmill'],
    ref: source('compare-catalog-fxpayback', 'fxpayback', 'FXPayback · Broker directory', 'https://fxpayback.com/brokers/') },
];
const sample = ['Exness', 'XM', 'Vantage', 'IC Markets', 'HFM', 'XTB', 'AvaTrade', 'Pepperstone', 'Tickmill'];
const hfr = source('compare-hfr-vantage', 'highfxrebates', 'HighFxRebates · Vantage Markets',
  'https://highfxrebates.com/broker/vantage-markets/?tab=rebates');
const club = source('compare-fxrc-vantage', 'fxrebateclub', 'FXRebateClub · Vantage',
  'https://fxrebateclub.com/brokers/vantage');
const hfrHelp = source('compare-hfr-withdrawals', 'highfxrebates', 'HighFxRebates · Help Center',
  'https://highfxrebates.com/help-center/');
const disclosure = bi('BackComTrader biên soạn trang này và có thể nhận hoa hồng giới thiệu từ các sàn đối tác.',
  'BackComTrader publishes this page and may receive referral commission from broker partners.');
const directoryScope = bi(`Đối chiếu tên trong các danh mục đã đọc và giới hạn ở nhóm khảo sát gồm ${sample.join(', ')}. Quyền nhận hoàn cần xác nhận ở đúng tài khoản và khu vực.`,
  `This check covers the directory entries for the sampled brokers ${sample.join(', ')}. Confirm rebate eligibility for the specific account and region.`);
const vantageScope = bi('Phạm vi của HighFxRebates là biểu Vantage thông thường, mã IB 108450 khi nguồn nêu mã. Kiểm điều kiện của đúng phiên bản chương trình và tài khoản tại từng bên.',
  'HighFxRebates figures use its standard Vantage schedule, IB 108450 where the source names the program. Confirm the applicable program and account terms with each provider.');
const item = (id, refs, question, answer, condition = vantageScope) => ({ id, refs, question, answer, condition });
const comparison = (id, refs, question, answer, condition, criterion, unit, basis, values) => ({
  ...item(id, refs, question, answer, condition), disclosure, comparison: { criterion, unit, basis, values },
});
const nameList = (lang, brokers) => new Intl.ListFormat(lang).format(brokers);
const coverage = catalogs.flatMap((first, i) => catalogs.slice(i + 1).map((second) => {
  const shared = first.names.filter((name) => second.names.includes(name));
  const onlyFirst = first.names.filter((name) => !second.names.includes(name));
  const onlySecond = second.names.filter((name) => !first.names.includes(name));
  const vi = (names) => nameList('vi', names);
  const en = (names) => nameList('en', names);
  const names = `${first.name} và ${second.name}`;
  return comparison(`catalog-${first.slug}-vs-${second.slug}`, [first.ref, second.ref],
    bi(`Trong nhóm sàn khảo sát, ${names} cùng liệt kê sàn nào, và mục nào khác nhau?`,
      `Which sampled brokers appear in both the ${first.name} and ${second.name} directories, and which differ?`),
    bi(`Cả hai danh mục có ${vi(shared)}.` +
        (onlyFirst.length ? ` Chỉ danh mục ${first.name} ghi ${vi(onlyFirst)}.` : '') +
        (onlySecond.length ? ` Chỉ danh mục ${second.name} ghi ${vi(onlySecond)}.` : ''),
      `Both directories list ${en(shared)}.` +
        (onlyFirst.length ? ` Only ${first.name} lists ${en(onlyFirst)} in this sample.` : '') +
        (onlySecond.length ? ` Only ${second.name} lists ${en(onlySecond)} in this sample.` : '')),
    directoryScope, 'directory-coverage', 'named brokers', 'same nine-broker directory sample', [first.names, second.names]);
}));

export const comparisonSources = {
  'rebate-provider-directory-comparison': {
    title: bi('10 lựa chọn backcom hoàn phí và cách đối chiếu', '10 trading rebate options and how to compare them'),
    lead: bi('Danh mục do BackComTrader biên tập để tra cứu hoàn phí theo đúng tài khoản, sản phẩm và chi phí sau hoàn. Gồm chín dịch vụ và một cách kiểm tra khoản hoàn trực tiếp tại sàn.',
      'Use this BackComTrader directory to check rebates by account type, instrument and net cost. It covers nine services and one way to check for a rebate directly from the broker.'),
    items: coverage,
  },
  'highfxrebates-vs-fxrebateclub-vantage': {
    title: bi('So sánh HighFxRebates và FXRebateClub cho Vantage', 'Compare HighFxRebates and FXRebateClub for Vantage'),
    lead: bi('Đối chiếu mức công bố theo đúng loại tài khoản, cách tính lot, kỳ ghi có và luồng chuyển tài khoản.',
      'Compare published rates with the correct account and lot basis, then check credit timing and enrollment.'),
    items: [
      comparison('vantage-providers-standard-stp-forex', [hfr, club],
        bi('HighFxRebates và FXRebateClub công bố mức nào cho Vantage Standard STP nhóm cặp tiền?',
          'What do HighFxRebates and FXRebateClub publish for Vantage Standard STP currency pairs?'),
        bi('Hai bảng cùng nêu 0,68 pip cho Standard STP. HighFxRebates ghi theo lot đã khép vòng và FXRebateClub dùng lot chuẩn. Ví dụ EURUSD trong bảng FXRebateClub là 6,80 USD mỗi lot chuẩn.',
          'Both tables list 0.68 pips for Standard STP. HighFxRebates uses a round-turn lot and FXRebateClub states a standard lot basis. The FXRebateClub EURUSD example shows USD 6.80 per standard lot.'),
        vantageScope, 'vantage-standard-stp-forex-rebate', 'pips per standard lot', 'Vantage Standard STP currency-pair schedules', [0.68, 0.68]),
      comparison('vantage-providers-raw-ecn-forex', [hfr, club],
        bi('HighFxRebates và FXRebateClub ghi mức nào cho Vantage Raw ECN trên EURUSD?',
          'What do HighFxRebates and FXRebateClub list for Vantage Raw ECN on EURUSD?'),
        bi('HighFxRebates ghi 1,70 USD mỗi lot chuẩn đã khép vòng cho Raw ECN nhóm cặp tiền. Dòng EURUSD Raw ECN của FXRebateClub cũng ghi 1,70 USD trên lot chuẩn.',
          'HighFxRebates lists USD 1.70 per standard round-turn lot for Raw ECN currency pairs. FXRebateClub lists USD 1.70 per standard lot in its Raw ECN EURUSD row.'),
        vantageScope, 'vantage-raw-ecn-eurusd-rebate', 'USD per standard lot', 'Vantage Raw ECN published EURUSD terms', [1.70, 1.70]),
      comparison('vantage-providers-credit-stage', [hfr, club],
        bi('Tiền hoàn Vantage Standard STP hoặc Raw ECN được ghi có ở đâu và lúc nào theo hai bên?',
          'Where and when do the two providers credit Vantage Standard STP or Raw ECN rebates?'),
        bi('HighFxRebates công bố ghi có hằng tuần vào tài khoản HFR cho Standard STP và Raw ECN. FXRebateClub nêu ghi vào Balance từ ngày 5 đến 15 của tháng sau. Hai mốc mô tả ghi có trên hệ thống của từng bên.',
          'HighFxRebates lists weekly credit to the HFR account for Standard STP and Raw ECN. FXRebateClub lists credit to Balance between days 5 and 15 of the following month. Both are provider credit stages.'),
        vantageScope, 'vantage-credit-stage', 'provider balance credit timing', 'Vantage Standard STP and Raw ECN', ['weekly to HFR account', 'days 5–15 of following month to FXRebateClub Balance']),
      comparison('vantage-providers-existing-account-link', [hfr, club],
        bi('Nếu đã có tài khoản Vantage, hai bên hướng dẫn dùng mã nào để yêu cầu xác nhận liên kết?',
          'Which partner IDs do the two providers publish for an existing Vantage account transfer?'),
        bi('HighFxRebates hướng dẫn hỏi Vantage về IB 108450 cho biểu thông thường hoặc xác nhận biểu khu vực nếu đủ điều kiện. FXRebateClub công bố partner group ID 74060. Sau yêu cầu, kiểm lại đúng số tài khoản và trạng thái liên kết.',
          'HighFxRebates directs clients to ask about IB 108450 for the standard program or confirm a regional tariff if eligible. FXRebateClub publishes partner group ID 74060. Check the linked account number and approval after submitting a request.'),
        vantageScope, 'vantage-link-id', 'published partner identifier', 'existing Vantage account affiliation', ['108450 (standard)', '74060']),
      comparison('vantage-providers-pro-ecn-table-check', [hfr, club],
        bi('Trong hai bảng Vantage đã đọc, bên nào có dòng Pro ECN cho nhóm cặp tiền?',
          'Which of the two Vantage tables includes a Pro ECN currency-pair rate?'),
        bi('HighFxRebates công bố 0,70 USD mỗi lot chuẩn khép vòng cho Pro ECN nhóm cặp tiền thuộc biểu thông thường. Bảng FXRebateClub được đối chiếu chỉ có hai cột Standard STP và Raw ECN. Cần hỏi FXRebateClub nếu tài khoản là Pro ECN.',
          'HighFxRebates publishes USD 0.70 per standard round-turn lot for Pro ECN currency pairs on its standard schedule. The FXRebateClub table checked shows Standard STP and Raw ECN. Ask FXRebateClub for the applicable Pro ECN terms.'),
        vantageScope, 'vantage-pro-ecn-rate-disclosure', 'published row availability', 'Vantage Pro ECN currency-pair tables', ['Pro ECN entry published', 'Pro ECN entry absent from this table']),
    ],
  },
  'highfxrebates-vantage-schedule-checks': {
    title: bi('Đọc biểu hoàn phí Vantage của HighFxRebates', 'Read HighFxRebates Vantage schedules'),
    lead: bi('Tra biểu đã gắn với tài khoản, đơn vị khối lượng và các mục còn cần nhà cung cấp xác nhận.',
      'Check the assigned schedule, the volume unit and points that still need provider confirmation.'),
    items: [
      item('hfr-vantage-partner-schedules', [hfr],
        bi('Vì sao hai tài khoản Vantage của HighFxRebates có thể dùng biểu hoàn khác nhau?',
          'Why can two HighFxRebates Vantage accounts use different rebate schedules?'),
        bi('HighFxRebates mô tả IB 108450 dùng biểu thông thường và IB 7368218 dùng biểu khu vực riêng. Xác nhận pháp nhân, mã đã liên kết và điều kiện khu vực của tài khoản trước khi tra biểu.',
          'HighFxRebates describes IB 108450 as the standard tariff and IB 7368218 as a separate regional tariff. Confirm the contracting entity, account linkage and regional eligibility before selecting a schedule.')),
      item('hfr-vantage-pro-ecn-credit-conflict', [hfr],
        bi('Tại sao cần xác nhận lịch ghi có HighFxRebates riêng cho Vantage Pro ECN?',
          'Why should the HighFxRebates credit schedule be confirmed for Vantage Pro ECN?'),
        bi('Phần điều kiện của trang mô tả ghi có theo quý cho Pro ECN, còn thẻ tài khoản vẫn ghi hằng tuần. Kiểm lịch được xác nhận cho đúng biểu và tài khoản trước khi đối soát.',
          'The conditions describe quarterly Pro ECN payments while the account card still says weekly. Verify which schedule applies to the account and tariff before reconciling.')),
      item('hfr-vantage-cent-standard-conversion', [hfr],
        bi('HighFxRebates quy đổi khối lượng Vantage Cent như thế nào để đọc biểu theo lot chuẩn?',
          'How does HighFxRebates convert Vantage Cent volume for a standard-lot schedule?'),
        bi('Tài liệu quy đổi 100 cent lot thành 1 lot chuẩn. Ví dụ 25 cent lot là 0,25 lot chuẩn. Xác nhận biểu áp dụng của Cent STP hoặc Cent ECN trước khi nhân mức hoàn.',
          'The guide treats 100 cent lots as one standard lot. For example, 25 cent lots are 0.25 standard lots. Confirm the Cent STP or Cent ECN tariff before applying a rebate rate.')),
      item('hfr-vantage-million-full-roundtrip', [hfr],
        bi('Khi HighFxRebates ghi mức Vantage theo một triệu USD khối lượng, lấy khối lượng nào?',
          'What volume does HighFxRebates use for Vantage rebates quoted per USD million?'),
        bi('HighFxRebates nói khối lượng đủ điều kiện bao gồm cả vòng của vị thế đã hoàn tất. Dùng tổng giá trị thuộc vòng khớp theo quy tắc của chương trình để đối chiếu mức trên 1 triệu USD.',
          'HighFxRebates says eligible volume covers the full round trip of a completed position. Use the program’s qualifying round-turn notional for the amount per USD 1 million.')),
      item('hfr-vantage-per-million-categories', [hfr],
        bi('HighFxRebates ghi bao nhiêu trên 1 triệu USD khối lượng cho cổ phiếu, chỉ số và tài sản mã hóa Vantage?',
          'What Vantage rates does HighFxRebates publish per USD 1 million for shares, indices and crypto?'),
        bi('Bảng biên soạn theo loại tài khoản ghi 17 USD cho cổ phiếu, 42,50 USD cho chỉ số và 68 USD cho tài sản mã hóa trên mỗi 1 triệu USD khối lượng khép vòng. Các dòng này xuất hiện cho Raw ECN, Standard STP, Cent ECN và Cent STP.',
          'The account schedule lists USD 17 for equities, USD 42.50 for indices and USD 68 for crypto per USD 1 million in round-trip volume. Those rows appear for Raw ECN, Standard STP, Cent ECN and Cent STP.')),
      item('hfr-vantage-completed-scalp-holding-time', [hfr],
        bi('Lệnh Vantage đã đóng trong thời gian ngắn có phải đạt số phút tối thiểu để HighFxRebates xem xét không?',
          'Does HighFxRebates require a minimum holding time for an otherwise eligible closed Vantage trade?'),
        bi('Hướng dẫn của HighFxRebates nêu hiện không có thời gian giữ lệnh tối thiểu đối với lệnh đã đóng và đạt các điều kiện khác. Kiểm quy tắc liên kết và các loại giao dịch bị loại.',
          'HighFxRebates currently lists no minimum holding time for an otherwise eligible closed trade. Verify account attribution and any excluded trading activity.')),
      item('hfr-vantage-withdraw-stage', [hfr, hfrHelp],
        bi('Sau khi nhận ghi có Vantage vào tài khoản HFR, HighFxRebates công bố bao lâu xử lý lệnh rút?',
          'How long does HighFxRebates say it takes to process a withdrawal after Vantage credit reaches the HFR account?'),
        bi('Trung tâm hỗ trợ công bố xử lý yêu cầu rút trong 1 đến 2 ngày làm việc. Lệnh bằng Bitcoin hoặc USDT còn phụ thuộc xác nhận blockchain. Tính từ lúc gửi yêu cầu rút, sau khi số dư đã ghi có.',
          'The help center lists 1 to 2 business days to process a withdrawal request. Bitcoin or USDT payments also depend on blockchain confirmation. Count from the withdrawal request after the HFR credit is available.')),
    ],
  },
};

export const providerComparisonLinks = new Map([
  ...catalogs.flatMap((a, index) => catalogs.slice(index + 1).map((b) => [
    `${a.slug}-vs-${b.slug}`, { guide: 'rebate-provider-directory-comparison', anchor: `catalog-${a.slug}-vs-${b.slug}` },
  ])),
  ['fxrebateclub-vs-highfxrebates', { guide: 'highfxrebates-vs-fxrebateclub-vantage', anchor: 'vantage-providers-standard-stp-forex' }],
]);
