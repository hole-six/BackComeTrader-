// Editorial comparisons of advertised terms. Each numerical claim states its account, product or basis.
export const BROKER_GUIDES = {
  exness: {
    vi: {
      title: 'Hoàn phí Exness Standard: BackComTrader và CashbackForex',
      description: 'So sánh tỷ lệ hoàn trên spread tài khoản Exness Standard, các lựa chọn ghi có và cách tính chi phí sau hoàn theo lịch sử lệnh.',
      takeaway: 'Với Exness Standard, BackComTrader công bố 40% spread trên nhóm sản phẩm áp dụng, còn CashbackForex niêm yết 20% spread cho Forex và kim loại. Cần kiểm tra cùng sản phẩm, pháp nhân và điều kiện ghi nhận.',
      rows: [
        ['Cơ sở tính được công bố', '40% spread cho Standard ở dòng áp dụng', '20% spread cho Forex và kim loại trên Standard'],
        ['Lịch trả công bố', 'Hằng ngày', 'Ghi có hằng ngày vào tài khoản sàn hoặc nhận theo tháng, tùy phương án'],
      ],
      questions: [
        ['40% spread khác gì 100% hoa hồng IB?', 'Hai tỷ lệ lấy mẫu số khác nhau. Một bên tính trên spread và một bên tính trên tiền hoa hồng sàn trả đối tác. Khi so sánh, quy về số tiền thực nhận trên cùng khối lượng.'],
        ['Nếu chi phí spread là 20 USD thì chênh lệch bao nhiêu?', 'Ví dụ giả định trên cùng lệnh đủ điều kiện: 40% hoàn 8 USD, còn 20% hoàn 4 USD. Phần chi phí spread còn lại lần lượt là 12 và 16 USD. Hãy cộng phí khác nếu tài khoản phát sinh.'],
        ['Có thể áp dụng kết quả cho Raw Spread hoặc Zero không?', 'Kiểm tra mức hoàn của đúng loại tài khoản. Raw Spread và Zero có bảng tính riêng theo sản phẩm và có thể kèm commission.'],
      ],
    },
    en: {
      title: 'Exness Standard Rebates: BackComTrader vs CashbackForex',
      description: 'Compare advertised Exness Standard spread rebate percentages, payout options and an example of how to calculate spread cost after rebates.',
      takeaway: 'For eligible Exness Standard trades, BackComTrader lists a 40% spread basis while CashbackForex lists 20% of spread for Forex and metals. Match the instrument, entity and rebate eligibility before comparing.',
      rows: [
        ['Published rebate basis', '40% of spread on eligible Standard trades', '20% of spread on Standard Forex and metals'],
        ['Published schedule', 'Daily', 'Daily credit to the broker account or monthly cashback, depending on the option'],
      ],
      questions: [
        ['How does 40% of spread differ from 100% of IB commission?', 'The percentages use different bases. One uses spread and the other uses the commission paid to the introducing broker. Compare actual credited amounts for the same trade volume.'],
        ['What happens if spread cost is USD 20?', 'In an illustration using the same eligible trade, 40% returns USD 8 and 20% returns USD 4. The remaining spread costs are USD 12 and USD 16. Add any other applicable fees.'],
        ['Do these figures apply to Raw Spread or Zero accounts?', 'Check the terms of the specific account. Raw Spread and Zero have separate instrument rates and can incur commission.'],
      ],
    },
  },
  xm: {
    vi: {
      title: 'Hoàn phí XM: So sánh BackComTrader và CashbackForex',
      description: 'Đối chiếu hoàn phí XM qua BackComTrader và CashbackForex, cách xác nhận khoản ghi có vào MyWallet và đơn vị lot cần kiểm tra.',
      takeaway: 'Cả BackComTrader và CashbackForex đều công bố lựa chọn nhận hoàn XM hằng ngày qua MyWallet. Khác biệt cần kiểm tra là pháp nhân, loại tài khoản, quy mô lot và mức hoàn áp dụng cho sản phẩm.',
      rows: [
        ['Nơi nhận theo phương án hằng ngày', 'XM MyWallet', 'XM MyWallet'],
        ['Thông tin mức hoàn', 'Có bảng theo sản phẩm và loại tài khoản', 'Có bảng theo nhóm sản phẩm và loại tài khoản'],
        ['Lịch trả công bố', 'Hằng ngày', 'Hằng ngày qua MyWallet hoặc theo tháng, tùy phương án'],
      ],
      questions: [
        ['Xem hoàn phí XM ở đâu?', 'Mở lịch sử MyWallet, đối chiếu ngày ghi có với lệnh đóng đủ điều kiện và kiểm tra số tiền ghi nhận trước khi chuyển sang tài khoản giao dịch.'],
        ['So mức hoàn XAUUSD theo lot Standard và Micro thế nào?', 'Xác nhận quy mô hợp đồng và đơn vị lot ở mỗi bảng, sau đó quy hai mức hoàn về cùng số đơn vị giao dịch. Kiểm tra điều kiện của đúng tài khoản và pháp nhân.'],
        ['Nếu hai nơi đều hoàn hằng ngày thì chọn theo tiêu chí nào?', 'So số tiền thực nhận trên cùng loại tài khoản, điều kiện gắn mã đối tác và cách đối soát lịch sử ghi có. Kiểm tra lệnh đủ điều kiện trước khi tính chi phí sau hoàn.'],
      ],
    },
    en: {
      title: 'XM Rebates: BackComTrader vs CashbackForex',
      description: 'Compare XM rebates from BackComTrader and CashbackForex, where daily MyWallet credits appear and how to match lot sizes across accounts.',
      takeaway: 'BackComTrader and CashbackForex both advertise a daily XM MyWallet option. Check the contracting entity, account type, lot size and instrument-specific rebate before comparing.',
      rows: [
        ['Destination for the daily option', 'XM MyWallet', 'XM MyWallet'],
        ['Published rates', 'Rates by instrument and account type', 'Rates by asset group and account type'],
        ['Published schedule', 'Daily', 'Daily to MyWallet or monthly, depending on the option'],
      ],
      questions: [
        ['Where do I verify an XM rebate?', 'Open MyWallet history, match the credit date to eligible closed trades and verify the credit before transferring it to a trading account.'],
        ['How do I compare XAUUSD cashback on Standard and Micro accounts?', 'Confirm the contract size and lot definition used in each table. Convert both amounts to the same traded quantity and check the account and entity terms.'],
        ['What should I compare if both providers offer daily rebates?', 'Compare credited amounts for a matching account, referral eligibility and the payment records available for reconciliation. Verify that the trade qualifies before calculating net cost.'],
      ],
    },
  },
  vantage: {
    vi: {
      title: 'Hoàn phí Vantage: So sánh BackComTrader và CashbackForex',
      description: 'Đối chiếu lịch hoàn Vantage hằng ngày và theo tháng, mức hoàn XAUUSD RAW ECN và cách tính điểm hòa vốn giữa hai đường đăng ký.',
      takeaway: 'BackComTrader công bố lịch hoàn Vantage hằng ngày, còn CashbackForex niêm yết phương án theo tháng. Với XAUUSD RAW ECN, hai bảng đang công bố khác nhau khoảng 0,35 USD/lot, trước khi tính chênh lệch chi phí gốc.',
      rows: [
        ['Lịch trả hoàn Vantage', 'Hằng ngày', 'Hằng tháng'],
        ['XAUUSD / Gold RAW ECN', 'Khoảng 1,60 USD/lot', '1,25 USD/lot vòng lệnh với tài khoản USD'],
        ['XAUUSD Standard theo đường đăng ký', 'Khoảng 18 USD/lot qua link hoàn cao và 10 USD/lot qua Standard STP thường', null],
      ],
      questions: [
        ['Vantage nhận hoàn nhanh hơn qua bên nào?', 'Xét chu kỳ niêm yết, BackComTrader ghi hằng ngày và CashbackForex ghi hằng tháng. Ngày tiền về thực tế phụ thuộc lệnh đủ điều kiện và thời điểm xử lý.'],
        ['Link hoàn cao có luôn giảm chi phí hơn không?', 'Bảng BackComTrader hiển thị khoảng 18 USD/lot vàng với link hoàn cao và 10 USD/lot với Standard STP thường. Chênh lệch mức hoàn khoảng 8 USD/lot. Nếu phí gốc của link hoàn cao tăng hơn 8 USD/lot ở cùng khối lượng, lợi thế hoàn phí bị vượt qua.'],
        ['RAW ECN chênh 0,35 USD/lot có nghĩa gì?', 'Đó là chênh lệch hai mức công bố. Quy về cùng hợp đồng, pháp nhân, tiền tệ, khối lượng và tổng phí trước hoàn mới xác định được số tiền tiết kiệm thực tế.'],
      ],
    },
    en: {
      title: 'Vantage Rebates: BackComTrader vs CashbackForex',
      description: 'Compare daily and monthly Vantage rebates, published XAUUSD RAW ECN rates and a break-even example for two account signup routes.',
      takeaway: 'BackComTrader publishes daily Vantage rebates and CashbackForex lists monthly cashback. Published XAUUSD RAW ECN figures differ by about USD 0.35 per lot before adjusting for differences in gross costs.',
      rows: [
        ['Vantage payout schedule', 'Daily', 'Monthly'],
        ['XAUUSD / Gold RAW ECN', 'About USD 1.60 per lot', 'USD 1.25 per round-turn lot on USD accounts'],
        ['XAUUSD Standard signup routes', 'About USD 18 per lot on the high-rebate route and USD 10 on regular Standard STP', null],
      ],
      questions: [
        ['Which has the more frequent Vantage payout schedule?', 'BackComTrader lists daily rebates and CashbackForex lists monthly cashback. Actual credit timing depends on trade eligibility and processing.'],
        ['Does the high-rebate signup route always cost less?', 'BackComTrader lists about USD 18 per gold lot on its high-rebate route and USD 10 on regular Standard STP. The quoted rebate difference is about USD 8 per lot. If the high-rebate route adds more than USD 8 in gross costs for the same volume, the additional rebate is outweighed.'],
        ['What does a USD 0.35 RAW ECN difference mean?', 'It is the difference between two advertised rebate figures. Match contract size, broker entity, currency, volume and gross trading costs before estimating actual savings.'],
      ],
    },
  },
};
