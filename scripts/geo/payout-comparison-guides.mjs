const bi = (vi, en) => ({ vi, en });
const hfr = { id: 'payout-hfr-help', entity: 'provider-highfxrebates', label: 'HighFxRebates · Withdrawal fees',
  url: 'https://highfxrebates.com/help-center/' };
const clubFaq = { id: 'payout-fxrc-faq', entity: 'provider-fxrebateclub', label: 'FXRebateClub · FAQ',
  url: 'https://fxrebateclub.com/about/faq' };
const clubVantage = { id: 'cost-fxrc-vantage', entity: 'provider-fxrebateclub', label: 'FXRebateClub · Vantage',
  url: 'https://fxrebateclub.com/brokers/vantage' };
const pip = { id: 'cost-vantage-pip-value', entity: 'vantage', label: 'Vantage · Pip value',
  url: 'https://global.vantagehelpcenter.com/hc/en-us/articles/18431882243215-How-do-I-calculate-pip-value-on-Vantage' };
const disclosure = bi('BackComTrader biên soạn trang này và có thể nhận hoa hồng giới thiệu từ các sàn đối tác.',
  'BackComTrader publishes this page and may receive referral commission from broker partners.');
const fundsScope = bi('Dùng cho số dư đã ghi có ở nhà cung cấp và có kênh rút tương ứng trong tài khoản. Xem phí hiện trên màn hình trước khi xác nhận.',
  'Applies to a credited provider balance with the matching withdrawal option on the account. Check the fee shown before confirmation.');
const costScope = bi('Ví dụ một lot chuẩn, tài khoản USD, giá trị 10 USD/pip khi cặp có đồng định giá USD và cỡ hợp đồng 100.000. Dùng đầu vào của đúng lệnh và cộng chi phí khác nếu có.',
  'One-standard-lot example in a USD account with USD 10 per pip for a USD-quoted pair and a 100,000-unit contract. Use the trade’s actual inputs and include other costs where applicable.');
const item = (id, refs, question, answer, condition) => ({ id, refs, question, answer, condition });
const comparison = (id, question, answer, unit, basis, values) => ({
  ...item(id, [hfr, clubFaq], question, answer, fundsScope), disclosure,
  comparison: { criterion: id, unit, basis, values },
});
const cost = (id, question, answer, condition = costScope) =>
  item(id, [clubVantage, pip], question, answer, condition);

export const payoutComparisonGuides = {
  'highfxrebates-vs-fxrebateclub-withdrawals': {
    title: bi('So phí rút HighFxRebates và FXRebateClub', 'Compare HighFxRebates and FXRebateClub withdrawals'),
    lead: bi('Kiểm nơi đang giữ số dư, phí riêng của dịch vụ và phí theo kênh thanh toán.',
      'Check where the balance sits, the provider charge and the payment-channel fee.'),
    items: [
      comparison('hfr-fxrc-usdt-withdrawal-fees',
        bi('Rút USDT từ số dư HighFxRebates và FXRebateClub, hai bên ghi phí theo mạng thế nào?',
          'How do HighFxRebates and FXRebateClub document USDT withdrawal fees by network?'),
        bi('HighFxRebates ghi phí của HFR bằng 0 và phí thanh toán tùy mạng. FXRebateClub ghi phí của mình bằng 0, với phí dịch vụ thanh toán 5 USD cho ERC20 và 1 USD cho TRC20 theo FAQ. Chi phí cuối cùng phụ thuộc kênh có sẵn và phí lúc xác nhận.',
          'HighFxRebates lists a zero HFR fee plus a network-dependent payment fee. FXRebateClub lists no provider fee and quotes a payment-service charge of USD 5 for ERC20 and USD 1 for TRC20 in its FAQ. The total depends on the available rail and charge at confirmation.'),
        'USD and fee source', 'USDT withdrawal of provider balance', ['zero provider fee plus network fee', 'zero provider fee; ERC20 USD 5; TRC20 USD 1']),
      comparison('hfr-fxrc-bitcoin-withdrawal-disclosure',
        bi('Nếu cần rút rebate bằng Bitcoin, hai bảng HighFxRebates và FXRebateClub công bố gì?',
          'What do the HighFxRebates and FXRebateClub withdrawal publications show for Bitcoin?'),
        bi('HighFxRebates có dòng Bitcoin với phí dịch vụ 4% và phí thanh toán theo mạng Bitcoin. FAQ của FXRebateClub liệt kê Neteller, Skrill và USDT như kênh thay thế. Cần xác nhận Bitcoin với FXRebateClub nếu muốn dùng kênh đó.',
          'HighFxRebates lists Bitcoin with a 4% provider fee plus a Bitcoin network charge. The FXRebateClub FAQ names Neteller, Skrill and USDT as alternatives. Confirm availability with FXRebateClub if you need Bitcoin.'),
        'published channel and fee', 'Bitcoin withdrawal from provider balance', ['Bitcoin, 4% HFR fee plus network charge', 'Bitcoin entry absent from the FAQ payment list']),
      comparison('hfr-fxrc-payment-service-wallets',
        bi('FXRebateClub và HighFxRebates công bố gì về phí Neteller hoặc Skrill khi rút hoàn phí?',
          'What do FXRebateClub and HighFxRebates disclose for Neteller or Skrill withdrawal charges?'),
        bi('FXRebateClub ghi mức phí dịch vụ thanh toán 1,45% cho mỗi kênh Neteller và Skrill trong FAQ. Bảng phí HFR đã đọc có Bitcoin và USDT. Hỏi HFR nếu cần xác nhận kênh ví thanh toán khác.',
          'The FXRebateClub FAQ lists a 1.45% payment-service charge for Neteller and for Skrill. The HFR table reviewed has Bitcoin and USDT entries. Ask HFR to confirm other payment wallets if needed.'),
        'published wallet charge', 'Neteller and Skrill payout methods', ['no Neteller or Skrill row in the reviewed HFR table', 'Neteller and Skrill 1.45% each']),
      comparison('hfr-fxrc-provider-payout-minimum-disclosure',
        bi('Có thể xác định cùng một mức rút tối thiểu từ bảng hỗ trợ HighFxRebates và FXRebateClub không?',
          'Do the HighFxRebates and FXRebateClub help pages establish a common withdrawal minimum?'),
        bi('FXRebateClub ghi mức tối thiểu 10 USD và cộng số dư nhỏ hơn sang kỳ sau. Bảng phí HFR được đối chiếu đưa thông tin kênh và phí. Kiểm mức tối thiểu hiện trên tài khoản HFR cho kênh định dùng.',
          'FXRebateClub publishes a USD 10 minimum and rolls smaller balances into the next cycle. The HFR fee table reviewed gives payment methods and charges. Check the displayed HFR minimum for the method you intend to use.'),
        'published minimum disclosure', 'withdrawal from provider balance', ['fee table does not state a minimum', 'USD 10; smaller amounts carried forward']),
    ],
  },
  'vantage-fxrebateclub-net-cost-cases': {
    title: bi('So chi phí Vantage Standard STP và Raw ECN theo bảng FXRebateClub',
      'Vantage Standard STP and Raw ECN costs using FXRebateClub examples'),
    lead: bi('Tính lại ví dụ trong bảng FXRebateClub theo cùng một lot. Dùng spread quy ra tiền, cộng commission rồi trừ hoàn.',
      'Recalculate the FXRebateClub examples on the same lot basis. Convert spread to money, add commission and subtract the rebate.'),
    items: [
      cost('case-fxrc-vantage-eurusd-net',
        bi('Tính lại ví dụ EURUSD của FXRebateClub thì Vantage Standard STP và Raw ECN ra bao nhiêu sau hoàn?',
          'What are the Vantage Standard STP and Raw ECN net costs in FXRebateClub’s EURUSD example?'),
        bi('Standard STP là 13,00 − 6,80 = 6,20 USD. Raw ECN là 2,00 + 6,00 − 1,70 = 6,30 USD. Đây là 0,62 và 0,63 pip tại 10 USD/pip. Chênh 0,10 USD trong ví dụ này.',
          'Standard STP is USD 13.00 − 6.80 = 6.20. Raw ECN is USD 2.00 + 6.00 − 1.70 = 6.30. That corresponds to 0.62 and 0.63 pips at USD 10 per pip. The example difference is USD 0.10.')),
      cost('case-fxrc-vantage-eurusd-commission-threshold',
        bi('Theo ví dụ EURUSD của FXRebateClub, commission Raw ECN bao nhiêu thì hai loại tài khoản hòa vốn sau hoàn?',
          'At what Raw ECN commission does the FXRebateClub Vantage EURUSD example break even with the other inputs held fixed?'),
        bi('Ngưỡng là 5,90 USD. Lấy 6,20 USD chi phí Standard sau hoàn, trừ 2,00 USD tiền spread Raw, rồi cộng 1,70 USD tiền hoàn Raw. Tại ngưỡng đó hai chi phí bằng nhau.',
          'The threshold is USD 5.90. Start with the USD 6.20 Standard net cost, subtract USD 2.00 Raw spread cost and add USD 1.70 Raw rebate. At that commission the net costs match.')),
      cost('case-fxrc-vantage-gbp-aud-sample',
        bi('Nếu áp commission Raw 6 USD cho ví dụ GBPUSD hoặc AUDUSD của FXRebateClub, hai mức chi phí sau hoàn là bao nhiêu?',
          'At an assumed USD 6 Raw commission, what do the FXRebateClub GBPUSD and AUDUSD examples cost after rebates?'),
        bi('Cả hai cặp có spread mẫu 1,50 pip ở Standard và 0,30 pip ở Raw. Với giả định commission Raw 6,00 USD và Standard 0 USD, Standard ra 8,20 USD và Raw ra 7,30 USD theo các mức hoàn trong bảng.',
          'Both pairs show sample spreads of 1.50 pips for Standard and 0.30 pips for Raw. With assumed Raw commission of USD 6.00 and zero for Standard, Standard costs USD 8.20 and Raw USD 7.30 using the table rebates.')),
      cost('case-fxrc-vantage-nzd-sample',
        bi('Spread mẫu NZDUSD 1,80 và 0,70 pip cho ra chi phí sau hoàn nào nếu giữ giả định commission Raw 6 USD?',
          'What do the sample NZDUSD spreads of 1.80 and 0.70 pips cost after rebates at an assumed Raw commission of USD 6?'),
        bi('Standard STP ra 18,00 − 6,80 = 11,20 USD. Raw ECN ra 7,00 + 6,00 − 1,70 = 11,30 USD. Ví dụ giữ commission Standard bằng 0 và Raw bằng 6,00 USD.',
          'Standard STP is USD 18.00 − 6.80 = 11.20. Raw ECN is USD 7.00 + 6.00 − 1.70 = 11.30. The example assumes zero commission for Standard and USD 6.00 for Raw.')),
      cost('case-fxrc-vantage-jpy-pip-conversion',
        bi('Đọc cột 0,68 pip của FXRebateClub cho USDJPY thì một lot chuẩn tương đương bao nhiêu JPY trước khi quy đổi?',
          'What does the FXRebateClub USDJPY example of 0.68 pips represent in JPY for one standard lot before conversion?'),
        bi('Nếu một lot là 100.000 đơn vị và Pip Size là 0,01, một pip là 1.000 JPY. Mức 0,68 pip tương đương 680 JPY. Quy đổi sang đồng tiền tài khoản theo tỷ giá áp dụng.',
          'With 100,000 units per lot and a pip size of 0.01, one pip equals JPY 1,000. A rebate of 0.68 pips equals JPY 680. Convert to the account currency at the applicable rate.'),
        bi('Ví dụ USDJPY một lot chuẩn dựa trên quy tắc pip thông thường của cặp JPY. Kiểm lại đặc tả của đúng mã.',
          'Worked USDJPY example for one standard lot using the usual JPY-pair pip size. Verify the exact symbol specification.')),
    ],
  },
};

export const fxrebateclubCreditCheck = item('fxrc-vantage-specific-versus-general-credit', [clubVantage, clubFaq],
  bi('Đối soát hoàn phí Vantage trên FXRebateClub nên kiểm mốc ngày 5–15 hay ngày 25?',
    'Should I check days 5–15 or day 25 when reconciling Vantage rebates at FXRebateClub?'),
  bi('Trang Vantage ghi Balance từ ngày 5 đến 15 của tháng sau. FAQ chung nói số dư hồ sơ được ghi có chậm nhất ngày 25 của tháng sau. Xác nhận mốc áp dụng cho tài khoản Vantage cụ thể khi hai trang dẫn tới kỳ đối soát khác nhau.',
    'The Vantage page lists Balance credit between days 5 and 15 of the following month. The general FAQ says profile credit by day 25 of the following month. Confirm the schedule for the specific Vantage account if the pages imply different reconciliation dates.'),
  bi('Hai tài liệu của FXRebateClub có phạm vi khác nhau. Đối chiếu cùng tháng giao dịch và đúng nơi ghi có.',
    'The two FXRebateClub documents cover different scopes. Match the trading month and the credit destination.'));
