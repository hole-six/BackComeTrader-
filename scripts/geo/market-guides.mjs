// Published terms observed on the named source. Dates in the text describe the publisher's data.
export const MARKET_CHECK_DATE = '2026-12-02';

const source = {
  cashback: {
    exness: 'https://www.cashbackforex.com/brokers/exness-rebates-498',
    xm: 'https://www.cashbackforex.com/brokers/xm-rebates-278',
    vantage: 'https://www.cashbackforex.com/brokers/vantage-markets-rebates-1149',
  },
  viet: {
    exness: 'https://viettrader.vn/backcom/backcom-exness',
    xm: 'https://viettrader.vn/backcom/backcom-xm',
    vantage: 'https://viettrader.vn/hoi-dap/cac-loai-tai-khoan-vantage',
  },
  goldExness: 'https://backcom.com.vn/',
  vantageSelection: 'https://backcomvn.com/cach-nhan-hoan-phi-vantage/',
  tcu: 'https://tradecoinunderground.com/cong-cu/tinh-backcom-exness',
};

export const MARKET_GUIDES = {
  'exness-standard-market': {
    broker: 'exness',
    vi: {
      title: 'So sánh backcom Exness Standard giữa các nhà cung cấp',
      description: 'Đối chiếu mức hoàn Exness Standard từ BackComTrader, CashbackForex, Viet Trader, Backcom.com.vn và TCU theo cơ sở tính.',
      lead: 'Nếu tìm backcom Exness, bạn sẽ gặp tỷ lệ spread, khoảng USD mỗi lot và kết quả máy tính. Các con số chỉ so được khi dùng cùng cơ sở tính, cùng sản phẩm và cùng điều kiện tài khoản.',
      headers: ['Nhà cung cấp', 'Điều gì được công bố?', 'Cách đọc'],
      rows: [
        ['BackComTrader', 'Standard theo cơ sở 40% spread cho giao dịch áp dụng.', 'Quy về spread thực tế và đúng sản phẩm.', 'own'],
        ['CashbackForex', 'Standard Forex và kim loại ghi 20% spread.', 'Đối chiếu phạm vi pháp nhân và phương án nhận.', source.cashback.exness],
        ['Viet Trader', '9,61 USD/lot vàng trong bảng ngày 23/10/2026.', 'Đây là mức niêm yết tại mốc dữ liệu của họ.', source.viet.exness],
        ['Backcom.com.vn', 'Khoảng 11,20–20 USD/lot vàng cho Standard/Cent, tùy spread.', 'Kiểm tra cách quy đổi lot Standard và Cent.', source.goldExness],
        ['Trade Coin Underground', 'Máy tính ước tính hoàn phí theo giả định spread.', 'Đối chiếu đầu vào và giá khớp trước khi so số tiền.', source.tcu],
      ],
      sections: [
        ['Khi nào so được 40% và 20%?', 'Có thể thử hai mức trên cùng chi phí spread của một lệnh Standard đủ điều kiện. Kết quả là ví dụ đã chuẩn hóa; khoản ghi có thực tế còn phụ thuộc sản phẩm và chương trình áp dụng.'],
        ['Vì sao một bảng USD/lot có thể cao hơn bảng khác?', 'Mỗi bên có thể dùng một mốc spread, thời điểm hoặc quy mô hợp đồng khác. Hãy kiểm tra bảng công bố rồi đối chiếu giao dịch thật có cùng đơn vị lot và giờ khớp.'],
      ],
    },
    en: {
      title: 'Exness Standard Cashback Across Rebate Providers',
      description: 'Compare the Exness Standard rebate basis published by BackComTrader, CashbackForex, Viet Trader, Backcom.com.vn and TCU.',
      lead: 'Exness Standard cashback can be expressed as a share of spread, a dollar-per-lot estimate or a calculator output. Match the basis and account terms before comparing.',
      headers: ['Provider', 'Published term', 'How to compare it'],
      rows: [
        ['BackComTrader', 'Standard uses a 40% spread basis for eligible trades.', 'Apply it to the actual spread for the same instrument.', 'own'],
        ['CashbackForex', 'Standard Forex and metals list 20% of spread.', 'Check the account entity and the available payout option.', source.cashback.exness],
        ['Viet Trader', 'USD 9.61 per gold lot in the table dated 23 October 2026.', 'This is the figure for the publisher’s stated snapshot.', source.viet.exness],
        ['Backcom.com.vn', 'USD 11.20–20 per gold lot for Standard/Cent, depending on spread.', 'Verify how Standard and Cent lots are normalized.', source.goldExness],
        ['Trade Coin Underground', 'Calculator estimates are based on spread assumptions.', 'Verify the calculator inputs against the actual execution.', source.tcu],
      ],
      sections: [
        ['When are 40% and 20% comparable?', 'Apply each percentage to the spread cost of the same eligible Standard trade. This gives a normalized illustration. Actual credited rebates depend on account and program eligibility.'],
        ['Why can another USD-per-lot quote be higher?', 'Figures can reflect different spreads, observation dates or contract sizes. Compare matching units and verify the result against an eligible closed trade.'],
      ],
    },
  },
  'xm-gold-market': {
    broker: 'xm',
    vi: {
      title: 'So sánh backcom vàng XM: mức công bố và MyWallet',
      description: 'Đối chiếu hoàn phí vàng XM qua BackComTrader, Viet Trader và CashbackForex, gồm cách đọc bảng theo loại tài khoản và MyWallet.',
      lead: 'Để so backcom vàng XM, cần xác nhận loại tài khoản, quy mô hợp đồng và nơi tiền ghi có. Bảng dưới ghi theo từng nguồn và giữ rõ mốc dữ liệu khi nguồn có công bố.',
      headers: ['Nhà cung cấp', 'Bảng vàng và lịch trả', 'Điều cần xác nhận'],
      rows: [
        ['BackComTrader', 'Bảng XAUUSD công bố 18 USD/lot Standard và 9 USD/lot Ultra Low; ghi có theo ngày vào MyWallet.', 'Đối chiếu đúng loại tài khoản và đơn vị lot.', 'own'],
        ['Viet Trader', 'Bảng ngày 23/10/2026 ghi vàng 15,30 USD/lot Standard và 9 USD/lot Ultra Low; trả theo ngày.', 'Xác nhận mức hiện hành cho cùng loại tài khoản.', source.viet.xm],
        ['CashbackForex', 'Có bảng Gold theo loại tài khoản và lựa chọn hằng ngày qua MyWallet hoặc trả theo tháng.', 'Đọc đúng cột của tài khoản và phương án ghi có.', source.cashback.xm],
      ],
      sections: [
        ['Có thể lấy 18 trừ 15,30 để kết luận mức tiết kiệm không?', 'Đó chỉ là phép trừ hai mức công bố tại các mốc khác nhau. Hãy xác nhận cùng quy mô lot, cùng đường đăng ký, cùng phí gốc và mức đang áp dụng trước khi so khoản tiết kiệm.'],
        ['Tại sao cần xem lịch sử MyWallet?', 'Bảng niêm yết cho biết mức hoàn theo điều kiện công bố. MyWallet giúp xác nhận khoản nào đã ghi có. Đối chiếu với mốc đóng lệnh và lịch xử lý của tài khoản.'],
      ],
    },
    en: {
      title: 'XM Gold Cashback Across Providers and MyWallet',
      description: 'Compare published XM gold rebates from BackComTrader, Viet Trader and CashbackForex, with account and MyWallet checks.',
      lead: 'An XM gold rebate comparison depends on account type, contract size and credit destination. The table preserves the source and its stated data date where available.',
      headers: ['Provider', 'Published gold terms', 'What to verify'],
      rows: [
        ['BackComTrader', 'The XAUUSD table lists USD 18 per Standard lot and USD 9 per Ultra Low lot; daily to MyWallet.', 'Match the account type and lot units.', 'own'],
        ['Viet Trader', 'The 23 October 2026 table lists USD 15.30 per Standard gold lot and USD 9 for Ultra Low; daily payout.', 'Verify the current rate for the same account.', source.viet.xm],
        ['CashbackForex', 'Gold rates vary by account, with daily MyWallet credit or monthly cashback options.', 'Read the matching account column and payout choice.', source.cashback.xm],
      ],
      sections: [
        ['Does subtracting 15.30 from 18 show actual savings?', 'It compares two advertised figures observed at different dates. Match contract size, registration route, gross costs and current terms before using the difference as savings.'],
        ['Why check MyWallet history?', 'The published table states the advertised rate. MyWallet shows what was credited. Reconcile it against closed trades and the stated processing schedule.'],
      ],
    },
  },
  'vantage-gold-market': {
    broker: 'vantage',
    vi: {
      title: 'So sánh backcom vàng Vantage Standard STP và RAW ECN',
      description: 'Đối chiếu mức hoàn vàng Vantage, lịch ghi có và sự khác biệt giữa đường đăng ký Standard STP và tài khoản RAW ECN.',
      lead: 'Khi so backcom vàng Vantage, tách tài khoản Standard STP, đường đăng ký hoàn cao và RAW ECN. Mức hoàn, spread, commission và kỳ chi trả đều ảnh hưởng quyết định.',
      headers: ['Nhà cung cấp', 'Điều công bố', 'Điều kiện cần đối chiếu'],
      rows: [
        ['BackComTrader', 'XAUUSD: khoảng 10 USD/lot Standard thường, 18 USD/lot đường hoàn cao và 1,60 USD/lot RAW ECN. Lịch hằng ngày.', 'So spread và commission của đúng đường đăng ký.', 'own'],
        ['CashbackForex', 'Gold RAW ECN: 1,25 USD/lot vòng lệnh cho tài khoản USD. Phương án theo tháng.', 'Quy về cùng khối lượng vòng lệnh.', source.cashback.vantage],
        ['Viet Trader', 'Bài đối chiếu ngày 13/11/2026 ghi vàng 18 USD/lot Standard và 1,60 USD/lot RAW ECN.', 'Xác nhận loại tài khoản và link áp dụng.', source.viet.vantage],
        ['Backcomvn.com', 'Hướng dẫn phân biệt các đường đăng ký có spread khác nhau.', 'Kiểm tra điều kiện của link trước khi mở tài khoản.', source.vantageSelection],
      ],
      sections: [
        ['Lịch trả hằng ngày có đồng nghĩa chi phí thấp hơn không?', 'Lịch thường xuyên hơn giúp đối soát sớm hơn theo kỳ công bố. Chi phí còn lại phải tính bằng spread và commission thực tế trừ tiền hoàn ghi có.'],
        ['So link hoàn cao với Standard STP thế nào?', 'Dùng cùng sản phẩm và khối lượng. Tính phần chi phí gốc tăng thêm rồi so với khoản hoàn tăng thêm. Cách này cho biết đường hoàn cao có làm giảm chi phí ròng hay không.'],
      ],
    },
    en: {
      title: 'Vantage Gold Cashback Across Standard STP and RAW ECN',
      description: 'Compare published Vantage gold cashback, payout schedules and signup-route conditions for Standard STP and RAW ECN accounts.',
      lead: 'Compare Vantage gold rebate providers by separating Standard STP, a higher-rebate signup route and RAW ECN. Rebate, spread, commission and payment frequency answer different questions.',
      headers: ['Provider', 'Published terms', 'What to verify'],
      rows: [
        ['BackComTrader', 'XAUUSD: about USD 10 per regular Standard lot, USD 18 on the higher-rebate route and USD 1.60 on RAW ECN. Daily payout.', 'Use the spread and commission for the matching signup route.', 'own'],
        ['CashbackForex', 'Gold RAW ECN: USD 1.25 per round-turn lot on USD accounts. Monthly option.', 'Normalize to the same round-turn volume.', source.cashback.vantage],
        ['Viet Trader', 'The 13 November 2026 comparison lists USD 18 per gold lot on Standard and USD 1.60 on RAW ECN.', 'Verify the account and signup terms.', source.viet.vantage],
        ['Backcomvn.com', 'Its guide distinguishes signup routes with different spreads.', 'Verify the route terms before account opening.', source.vantageSelection],
      ],
      sections: [
        ['Does daily payout mean lower costs?', 'A more frequent advertised cycle can make earlier reconciliation possible. Net cost still equals actual spread plus commission, less the rebate credited.'],
        ['How do you compare the high-rebate route with Standard STP?', 'Use the same product and volume. Compare additional gross cost with the additional rebate. This shows whether the higher rebate actually reduces net cost.'],
      ],
    },
  },
};
