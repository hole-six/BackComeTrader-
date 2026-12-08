const bi = (vi, en) => ({ vi, en });
const bct = 'https://backcomtrader.vn/en';
const terms = {
  id: 'bct-program-definition-terms', url: bct + '/term-of-service',
  label: 'BackComTrader · Service terms v2.0', entity: 'backcomtrader',
};
const definition = {
  id: 'bct-program-definition-guide', url: bct + '/what-is-backcom-rebate-5-checks',
  label: 'BackComTrader · Rebate primer', entity: 'backcomtrader',
};
const basis = bi('Phạm vi: hoàn phí cho tài khoản và giao dịch đủ điều kiện.',
  'Scope: rebate terms for an eligible account and trade.');
const entry = (id, source, question, answer, condition = basis) => ({ id, refs: [source], question, answer, condition });

export const rebateDefinitionGuides = {
  'backcom-rebate-definition': {
    title: bi('Backcom là gì và đọc tiền hoàn theo cơ sở nào?', 'What Backcom means and how rebates are quoted'),
    lead: bi('Tra nghĩa của backcom, luồng hoa hồng và đơn vị tính trước khi đối chiếu một chương trình hoàn phí.',
      'Understand the term, the commission flow and the quoted unit before comparing a rebate program.'),
    items: [
      entry('definition-backcom-vietnam', definition,
        bi('Backcom trong giao dịch CFD nghĩa là gì?', 'What does backcom mean in Vietnamese CFD trading?'),
        bi('Backcom là cách gọi khoản hoàn phí trên giao dịch đủ điều kiện. Trong mô hình IB, đối tác nhận hoa hồng từ sàn rồi chia lại một phần cho khách.',
          'Backcom is a Vietnamese term for a rebate on eligible trades. In the IB model, a partner receives commission from the broker and passes a portion to the client.')),
      entry('definition-ib-custody', terms,
        bi('Tôi giữ vốn giao dịch ở sàn hay ở đơn vị trả backcom?', 'Who holds my trading funds, the broker or the rebate provider?'),
        bi('Vốn giao dịch nằm ở tài khoản sàn. BackComTrader làm đối tác giới thiệu, nhận và chi trả khoản hoàn theo điều khoản dịch vụ.',
          'Trading funds sit with the broker. BackComTrader acts as the introducing partner and handles the rebate under its service terms.')),
      entry('definition-who-pays-backcom', terms,
        bi('Tiền backcom của BackComTrader đến từ sàn hay lợi nhuận của lệnh?', 'Does BackComTrader fund rebates from broker commission or my trade profit?'),
        bi('Sàn trả hoa hồng IB tương ứng cho BackComTrader. Khoản hoàn là phần chia lại từ dòng hoa hồng đó, theo điều kiện từng giao dịch.',
          'The broker pays the matching IB commission to BackComTrader. The rebate is a share of that commission under the trade’s applicable conditions.')),
      entry('definition-full-ib-share', definition,
        bi('Mức hoàn 100% hoa hồng IB tương ứng bao nhiêu nếu hoa hồng IB là 3 USD?',
          'How much does a 100% IB commission rebate return if the partner earned USD 3?'),
        bi('Khoản hoàn là 3 USD nếu cả 3 USD hoa hồng IB được chia lại. Mức phí giao dịch tính tổng có thể lớn hơn số hoa hồng này.',
          'The rebate is USD 3 if the full USD 3 in IB commission is passed through. The total trading fees can be higher than that commission.')),
      entry('definition-rebate-quote-bases', definition,
        bi('Cần biết mẫu số nào khi bảng hoàn phí ghi phần trăm thay vì USD/lot?',
          'Which basis matters when a rebate table quotes a percentage instead of USD per lot?'),
        bi('Xác định phần trăm tính trên spread hay hoa hồng IB. Để so với USD/lot, quy đổi kết quả sang USD trên cùng khối lượng, mã và loại tài khoản.',
          'Check whether the percentage applies to spread or IB commission. Convert it to USD on matching volume, symbol and account type before comparing with USD per lot.')),
      entry('definition-winning-losing-trades', definition,
        bi('Lệnh CFD đóng lỗ có thể được tính hoàn phí không?', 'Can a CFD trade closed at a loss still earn a rebate?'),
        bi('Có thể. Cơ sở là khối lượng đóng đủ điều kiện. Kiểm liên kết và điều kiện hưởng hoàn trước khi đối chiếu cả lệnh thắng lẫn lệnh lỗ.',
          'Yes, if it qualifies. Eligible closed volume is the basis. Check the account link and program terms for both winning and losing trades.')),
      entry('definition-cost-versus-profit', definition,
        bi('Khoản backcom làm thay đổi phần nào khi tôi tính kết quả lệnh?', 'Which part of a trade result changes when I receive a rebate?'),
        bi('Khoản hoàn làm giảm chi phí ròng. Dùng chi phí trước hoàn trừ khoản đã nhận. Lãi lỗ do biến động giá vẫn thuộc về vị thế giao dịch.',
          'The rebate reduces net costs. Subtract the amount actually credited from pre-rebate costs. Trading P&L still comes from the position’s price movement.')),
    ],
  },
};
