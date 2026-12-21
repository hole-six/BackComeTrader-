// The two Bot EAs of Nam Anh Investor (owner 2026-12-21): "EA Super Profit" (EASP0826016666.ex5) and "EA One Click"
// (NamAnh_One_Click.ex5). They sit in the indicator library as partners-only items tagged "Bot EA": same signed download,
// versions, admin upload and audit as the indicators, and the same partner rule as the Bot EA page (a linked broker account or an
// IB registration approved by an admin, or a hand grant). Like the indicators, the binaries are NOT in git: copy them once to
// UPLOAD_DIR/indicators/seed/<name> on the VPS and routes/indicators.mjs registers them at start-up (size + SHA-256 must match).
// Admin edits are never overwritten: this text is only the starting content, the owner edits it in Admin → Chỉ báo.
//
// The Super Profit guide is the owner's document "Huong Dan Su Dung EA Supper Profit.docx" (version 3.62) turned into
// Markdown: same text, the six tables as lists (the library's Markdown has no tables), the picture placeholders dropped.
// One Click has no guide of its own yet: it shows the install steps only.

const RISK_VI = 'Giao dịch Forex và vàng có đòn bẩy rủi ro rất cao. Chiến lược Grid/DCA có thể tạo drawdown lớn và làm mất toàn bộ vốn. EA là công cụ hỗ trợ, không phải lời khuyên đầu tư và không cam kết lợi nhuận. Người dùng tự quyết định cài đặt và tự chịu trách nhiệm với kết quả giao dịch. Chỉ dùng số tiền bạn chấp nhận mất.';
const RISK_EN = 'Forex and gold trading is highly leveraged and risky. A Grid/DCA strategy can produce a large drawdown and wipe out your whole balance. The EA is a tool, not investment advice, and it does not promise any profit. You choose the settings and you are responsible for the trading results. Only use money you can afford to lose.';

const ACTIVATE_VI = 'Bot chỉ chạy trên **tài khoản MT5 đã được kích hoạt**. Gửi số tài khoản MT5 của bạn tại [trang Bot EA](/vi/app/bot-ea#kich-hoat), admin kích hoạt xong bạn sẽ nhận thông báo.';
const ACTIVATE_EN = 'The bot only runs on an **activated MT5 account**. Send your MT5 account number on the [Bot EA page](/app/bot-ea#kich-hoat); you are notified when an admin has activated it.';

const INSTALL_VI = [
  { title: 'Tải file bot', body: 'Bấm nút tải (.ex5) trên trang này. Đối chiếu mã **SHA-256** bên cạnh nút tải nếu muốn chắc file nguyên vẹn.', image: '' },
  { title: 'Chép file vào MT5', body: 'Mở MT5, chọn **File → Open Data Folder**, vào **MQL5 → Experts** và dán file `.ex5` vào đây. Quay lại MT5, nhấn **Ctrl + N** mở Navigator, chuột phải vào **Expert Advisors → Refresh** (hoặc tắt MT5 mở lại).', image: '' },
  { title: 'Cho phép bot kết nối kích hoạt', body: 'Chọn **Tools → Options → Expert Advisors**, tích **Allow algorithmic trading** và **Allow WebRequest for listed URL**, bấm dấu **+** và thêm từng dòng `https://script.google.com` và `https://googleusercontent.com`, rồi bấm OK.', image: '' },
  { title: 'Gắn bot lên biểu đồ', body: 'Mở biểu đồ cặp muốn chạy, kéo bot từ Navigator thả vào biểu đồ. Ở tab **Common** tích **Allow Algo Trading**, bấm OK và bật nút **Algo Trading** trên thanh công cụ (chuyển sang màu xanh).', image: '' },
  { title: 'Kiểm tra bot đã chạy', body: 'Tab **Experts** ở cửa sổ Toolbox không báo lỗi WebRequest hay lỗi kích hoạt. Chưa kích hoạt thì gửi số tài khoản MT5 tại trang Bot EA.', image: '' },
];
const INSTALL_EN = [
  { title: 'Download the bot file', body: 'Press the download button (.ex5) on this page. Compare the **SHA-256** next to the button if you want to be sure the file is intact.', image: '' },
  { title: 'Copy the file into MT5', body: 'In MT5 choose **File → Open Data Folder**, open **MQL5 → Experts** and paste the `.ex5` file. Back in MT5 press **Ctrl + N** to open Navigator, right-click **Expert Advisors → Refresh** (or restart MT5).', image: '' },
  { title: 'Let the bot reach the activation check', body: 'Choose **Tools → Options → Expert Advisors**, tick **Allow algorithmic trading** and **Allow WebRequest for listed URL**, press **+** and add `https://script.google.com` and `https://googleusercontent.com` one by one, then OK.', image: '' },
  { title: 'Attach the bot to a chart', body: 'Open the chart of the symbol you want to trade and drag the bot from Navigator onto it. On the **Common** tab tick **Allow Algo Trading**, press OK and turn on the **Algo Trading** toolbar button (it turns green).', image: '' },
  { title: 'Check that it runs', body: 'The **Experts** tab of the Toolbox shows no WebRequest or activation error. If it is not activated yet, send your MT5 account number on the Bot EA page.', image: '' },
];

const GUIDE_SUPER_PROFIT = `> **Đọc trước khi dùng:** đây là EA lưới (Grid/DCA). Lỗ thả nổi có thể tăng rất nhanh khi giá chạy một chiều và bạn có thể mất toàn bộ vốn. EA không cam kết lợi nhuận. Luôn chạy tài khoản demo trước.

Phiên bản 3.62 · MetaTrader 5 · Nam Anh Investor

## 1. Cần chuẩn bị gì
- File **EASP0826016666.ex5** (nút tải ở đầu trang).
- Máy tính Windows hoặc VPS đã cài MetaTrader 5 (app MT5 trên điện thoại không chạy được EA).
- **Tài khoản MT5 đã được kích hoạt dùng EA.** Chưa kích hoạt thì gửi số tài khoản MT5 tại [trang Bot EA](/vi/app/bot-ea#kich-hoat) hoặc nhắn Zalo 082-601-6666.
- Internet ổn định. Nên dùng VPS để EA chạy 24/24.
- Một tài khoản demo để chạy thử.

## 2. Cài đặt
### Bước 1: Chép file EA vào MT5
- Mở MT5, chọn **File → Open Data Folder**.
- Vào thư mục **MQL5 → Experts**.
- Dán file **EASP0826016666.ex5** vào đây.
- Quay lại MT5, nhấn **Ctrl + N** để mở Navigator, chuột phải vào **Expert Advisors → Refresh** (hoặc tắt MT5 mở lại).

### Bước 2: Cho phép EA kết nối kích hoạt
- Chọn **Tools → Options → Expert Advisors**.
- Tích **Allow algorithmic trading**.
- Tích **Allow WebRequest for listed URL**.
- Bấm dấu **+** và thêm từng dòng: \`https://script.google.com\` và \`https://googleusercontent.com\`
- Bấm **OK**.

### Bước 3: Gắn EA lên biểu đồ
- Mở biểu đồ cặp muốn chạy (ví dụ XAUUSD).
- Kéo **EASP0826016666** từ Navigator thả vào biểu đồ.
- Ở tab **Common**, tích **Allow Algo Trading**, bấm OK.
- Bật nút **Algo Trading** trên thanh công cụ (chuyển sang màu xanh).

### Bước 4: Kiểm tra EA đã chạy
- Bảng điều khiển của EA hiện trên biểu đồ.
- Tab **Experts** ở cửa sổ Toolbox không báo lỗi WebRequest hay lỗi kích hoạt.
- Tab **Trade** xuất hiện lệnh Buy, Sell và các lệnh chờ.

> **Lưu ý:** EA vào lệnh ngay khi chạy. Hãy kiểm tra đúng tài khoản, đúng cặp và đúng lot trước khi bật Algo Trading.

## 3. EA hoạt động như thế nào
- **Mở chu kỳ:** EA mở 1 lệnh Buy và 1 lệnh Sell tại giá thị trường.
- **Rải lưới:** EA đặt các lệnh chờ cách nhau theo Khoảng cách lưới. Phía trên giá là Buy Stop và Sell Limit, phía dưới giá là Buy Limit và Sell Stop.
- **Khớp lệnh:** giá chạy tới đâu, lệnh chờ ở đó khớp và nhập vào cụm Buy hoặc cụm Sell.
- **Chốt lời theo cụm:** cụm nào đạt TP tiền hoặc TP giá trước thì EA đóng cụm đó.
- **Vá lưới:** sau khi chốt, EA giữ nguyên lệnh chờ cũ, đặt bù các lệnh chờ bị thiếu và không mở lại lệnh thị trường.
- **Đóng chéo:** khi drawdown tới mức đã cài, lợi nhuận của cụm thắng có thể được dùng để đóng lệnh lỗ xa nhất ở phía đối diện, giúp giảm tải tài khoản.

**Ví dụ với giá vàng 4.000 và khoảng cách lưới 5 giá** (mỗi mức giá có lệnh chờ phía Buy và phía Sell):
- **4.010** và **4.005**: Buy Stop (phía Buy), Sell Limit (phía Sell).
- **4.000** (giá hiện tại): mở Buy (phía Buy), mở Sell (phía Sell).
- **3.995** và **3.990**: Buy Limit (phía Buy), Sell Stop (phía Sell).

## 4. Cài đặt thông số
Sửa thông số trên bảng điều khiển, sau đó bấm **ÁP DỤNG** thì thay đổi mới có hiệu lực.
- **Lot cơ sở:** khối lượng nền, được nhân với chuỗi hệ số lot của EA. Người mới để 0.01. Tăng lot là tăng rủi ro.
- **Khoảng cách lưới:** khoảng cách giữa hai lệnh liền nhau, mặc định 5 giá. Nhỏ: nhiều lệnh, DD tăng nhanh. Lớn: ít lệnh, chốt chậm hơn.
- **TP tiền Buy / Sell:** đóng cụm khi tổng lãi của cụm đạt số tiền đã cài. Cài riêng cho từng phía.
- **TP giá Buy / Sell:** đóng cụm khi giá đi đủ khoảng đã cài so với giá trung bình của cụm. Chạy song song với TP tiền, cái nào đạt trước thì đóng trước.
- **DD đóng chéo:** mức drawdown bắt đầu cho phép lấy lãi cụm thắng để cắt lệnh lỗ xa nhất bên kia. Thấp: gỡ lệnh sớm. Cao: EA gồng lâu hơn mới gỡ.
- **Khóa tin:** số phút dừng rải lệnh trước và sau tin HIGH. Nên bật, nhất là với vàng.

## 5. Các nút trên bảng điều khiển
- **CẢ BUY + SELL:** giao dịch cả hai chiều. Chế độ thông thường.
- **CHỈ BUY:** chỉ giao dịch chiều mua. Dùng khi bạn nhận định giá tăng.
- **CHỈ SELL:** chỉ giao dịch chiều bán. Dùng khi bạn nhận định giá giảm.
- **XÓA PENDING BUY:** xóa lệnh chờ phía Buy. Dùng khi muốn ngừng rải thêm phía mua.
- **XÓA PENDING SELL:** xóa lệnh chờ phía Sell. Dùng khi muốn ngừng rải thêm phía bán.
- **ĐÓNG BUY:** đóng các lệnh Buy đang chạy. Dùng khi muốn thoát cụm mua, kể cả đang lỗ.
- **ĐÓNG SELL:** đóng các lệnh Sell đang chạy. Dùng khi muốn thoát cụm bán, kể cả đang lỗ.
- **ĐÓNG TẤT CẢ:** đóng mọi lệnh đang chạy và lệnh chờ của EA. Dùng khi khẩn cấp hoặc muốn dừng hẳn.
- **_** (thu nhỏ bảng): khi cần nhìn biểu đồ.
- **[ ]** (mở rộng bảng): khi cần chỉnh thông số.
- **X** (ẩn giao diện): khi không cần xem bảng.

> **Các nút ĐÓNG sẽ chốt luôn khoản lỗ đang thả nổi và không hoàn tác được.** Đọc kỹ tên nút trước khi bấm.

## 6. Điều khiển EA bằng lệnh chờ 0.66
Ngoài bảng điều khiển, bạn có thể ra lệnh cho EA bằng cách tự đặt một lệnh chờ đúng loại, đúng lot 0.66, đúng giá như dưới đây.
- **Sell Limit, lot 0.66, giá 666666:** tạm dừng EA, giữ nguyên mọi lệnh. Xóa lệnh này để EA chạy lại.
- **Buy Stop, lot 0.66, giá 16666:** chuyển sang chỉ Buy, xóa lệnh chờ Sell, giữ các lệnh Sell đã khớp.
- **Sell Stop, lot 0.66, giá 26666:** chuyển sang chỉ Sell, xóa lệnh chờ Buy, giữ các lệnh Buy đã khớp.

Cách đặt:
- Mở cửa sổ đặt lệnh (**F9**) trên đúng cặp EA đang chạy.
- Chọn **Pending Order**, chọn loại lệnh theo danh sách trên.
- Nhập **Volume 0.66** và giá theo danh sách.
- Bấm **Place** và kiểm tra lệnh đã nằm trong tab Trade.

## 7. Khóa tin
- Bật **KHÓA TIN** trên bảng điều khiển.
- Nhập số phút dừng trước tin và sau tin.
- Bấm **ÁP DỤNG**.
- Đến giờ tin HIGH: EA chỉ xóa lệnh chờ.
- Lệnh đã khớp vẫn được giữ và vẫn chịu biến động của tin.
- Hết thời gian khóa: EA tự rải lệnh lại.

## 8. Gợi ý vốn và lot
- **Vốn 200 USD, lot cơ sở 0.01:** rủi ro cao (thấp nhất trong 3 mức, vẫn có thể cháy tài khoản).
- **Vốn 200 USD, lot cơ sở 0.02:** rủi ro rất cao.
- **Vốn 200 USD, lot cơ sở 0.05:** cực kỳ cao, không khuyến khích.

## 9. Quy trình dùng hằng ngày
- Xem lịch tin trong ngày, kiểm tra Khóa tin đang bật.
- Kiểm tra MT5 có kết nối và nút Algo Trading màu xanh.
- Xem drawdown, số lệnh đang mở và mức ký quỹ (Margin Level).
- Nếu thị trường chạy mạnh một chiều: cân nhắc tạm dừng EA hoặc chuyển sang một chiều.
- Cuối tuần: cân nhắc giảm lệnh hoặc đóng bớt để tránh gap giá thứ Hai.

## 10. Lỗi thường gặp
- **Không thấy EA trong Navigator:** kiểm tra file nằm đúng MQL5/Experts, bấm Refresh hoặc mở lại MT5.
- **EA báo chưa kích hoạt:** gửi số tài khoản MT5 tại trang Bot EA (hoặc qua Zalo 082-601-6666) để kích hoạt.
- **Báo lỗi WebRequest:** kiểm tra đã tích Allow WebRequest và thêm đúng đường dẫn ở Bước 2.
- **EA không vào lệnh:** kiểm tra Algo Trading, thị trường có mở cửa không, có đang Khóa tin không, có lệnh Sell Limit 0.66 đang pause không.
- **Chỉ chạy một chiều:** kiểm tra nút CHỈ BUY / CHỈ SELL và các lệnh chờ 0.66.
- **Lệnh chờ tự biến mất:** có thể đang trong thời gian Khóa tin hoặc bạn đã chuyển chế độ một chiều.
- **Sửa thông số mà không đổi:** bạn chưa bấm ÁP DỤNG.
- **Tắt máy thì EA dừng:** chạy MT5 trên VPS.

## 11. Liên hệ hỗ trợ
- Website: [backcomtrader.vn](https://backcomtrader.vn)
- Zalo: 082-601-6666
- Support: [t.me/SP_BackComTrader](https://t.me/SP_BackComTrader)
- Cộng đồng BackComTrader: [t.me/backcomtrader_vn](https://t.me/backcomtrader_vn)`;

const SUPER_PROFIT_VI = {
  summary: 'Bot EA lưới (Grid/DCA) cho MetaTrader 5 của Nam Anh Investor: tự mở lệnh Buy và Sell, rải lệnh chờ theo khoảng cách lưới, chốt lời theo từng cụm và có bảng điều khiển ngay trên biểu đồ.',
  features: [
    'Rải lưới lệnh chờ hai phía, chốt lời theo cụm (TP tiền và TP giá)',
    'Đóng chéo: dùng lãi của cụm thắng để giảm lệnh lỗ xa nhất',
    'Khóa tin: tự dừng rải lệnh quanh giờ tin mạnh',
    'Bảng điều khiển trên biểu đồ: chọn chiều Buy / Sell, xóa lệnh chờ, đóng lệnh',
    'Chỉ chạy trên tài khoản MT5 đã được kích hoạt',
    'Miễn phí cho đối tác BackComTrader',
  ],
  about: `**EA Super Profit** là Bot EA cho **MetaTrader 5** do **Nam Anh Investor** phát triển, chạy theo chiến lược lưới (Grid/DCA): mở một lệnh Buy và một lệnh Sell, rải lệnh chờ hai phía giá và đóng từng cụm lệnh khi đạt mức chốt lời đã cài.

${ACTIVATE_VI}

> Đây là EA lưới: lỗ thả nổi có thể tăng rất nhanh khi giá chạy một chiều. Hãy đọc kỹ hướng dẫn bên dưới và chạy thử trên tài khoản demo trước.`,
  steps: [],
  guide: GUIDE_SUPER_PROFIT,
  faq: [
    { q: 'Bot chạy trên MT4 hoặc điện thoại được không?', a: 'Không. File `.ex5` chỉ chạy trên **MetaTrader 5** cài trên máy tính Windows hoặc VPS. App MT5 trên điện thoại không chạy được EA.' },
    { q: 'Vì sao bot báo chưa kích hoạt?', a: 'Bot chỉ chạy trên tài khoản MT5 đã được admin thêm vào danh sách kích hoạt. Gửi số tài khoản MT5 tại [trang Bot EA](/vi/app/bot-ea#kich-hoat), khi xong bạn nhận thông báo. Kiểm tra thêm bạn đã cho phép WebRequest đến `https://script.google.com` và `https://googleusercontent.com` (Bước 2 trong hướng dẫn).' },
    { q: 'Cần bật gì để bot hoạt động?', a: 'Tích **Allow algorithmic trading** trong Tools → Options → Expert Advisors và bật nút **Algo Trading** trên thanh công cụ (màu xanh).' },
  ],
  disclaimer: RISK_VI,
};
const SUPER_PROFIT_EN = {
  summary: 'Grid/DCA Bot EA for MetaTrader 5 by Nam Anh Investor: it opens a Buy and a Sell, lays pending orders at a grid distance, takes profit per cluster and has a control panel on the chart.',
  features: [
    'Two-sided grid of pending orders, take profit per cluster (money TP and price TP)',
    'Cross-close: uses the winning cluster’s profit to reduce the farthest losing orders',
    'News lock: stops laying orders around high-impact news',
    'On-chart control panel: Buy / Sell side, delete pending orders, close orders',
    'Runs only on an activated MT5 account',
    'Free for BackComTrader partners',
  ],
  about: `**EA Super Profit** is a Bot EA for **MetaTrader 5** by **Nam Anh Investor** that follows a grid (Grid/DCA) strategy: it opens one Buy and one Sell, lays pending orders on both sides of the price and closes each cluster of orders once the take-profit you set is reached.

${ACTIVATE_EN}

> This is a grid EA: the floating loss can grow very fast when price runs one way. Read the guide below carefully and try it on a demo account first. The full guide is in Vietnamese.`,
  steps: [], // the install steps are part of the guide
  guide: '', // falls back to the Vietnamese guide (the owner's document is Vietnamese only)
  faq: [
    { q: 'Does it run on MT4 or on a phone?', a: 'No. The `.ex5` file only runs on **MetaTrader 5** installed on a Windows PC or VPS. The MT5 phone app cannot run an EA.' },
    { q: 'Why does the bot say it is not activated?', a: 'The bot only runs on an MT5 account that an admin added to the activation list. Send your MT5 account number on the [Bot EA page](/app/bot-ea#kich-hoat) and you are notified when it is done. Also check that WebRequest is allowed for `https://script.google.com` and `https://googleusercontent.com`.' },
  ],
  disclaimer: RISK_EN,
};

const ONE_CLICK_VI = {
  summary: 'Bot EA Nam Anh One Click cho MetaTrader 5 của Nam Anh Investor, miễn phí cho đối tác BackComTrader. Chỉ chạy trên tài khoản MT5 đã được kích hoạt.',
  features: [
    'Bot EA cho MetaTrader 5 của Nam Anh Investor',
    'Chỉ chạy trên tài khoản MT5 đã được kích hoạt',
    'Miễn phí cho đối tác BackComTrader',
  ],
  about: `**EA Nam Anh One Click** là Bot EA cho **MetaTrader 5** do **Nam Anh Investor** phát triển.

${ACTIVATE_VI}

> Hướng dẫn sử dụng riêng của bot này đang được cập nhật. Cách cài đặt ở phần bên dưới. Hãy chạy thử trên tài khoản demo trước khi dùng tiền thật.`,
  steps: INSTALL_VI,
  guide: '',
  faq: [
    { q: 'Bot chạy trên MT4 hoặc điện thoại được không?', a: 'Không. File `.ex5` chỉ chạy trên **MetaTrader 5** cài trên máy tính Windows hoặc VPS. App MT5 trên điện thoại không chạy được EA.' },
    { q: 'Vì sao bot báo chưa kích hoạt?', a: 'Bot chỉ chạy trên tài khoản MT5 đã được admin thêm vào danh sách kích hoạt. Gửi số tài khoản MT5 tại [trang Bot EA](/vi/app/bot-ea#kich-hoat), khi xong bạn nhận thông báo. Kiểm tra thêm bạn đã cho phép WebRequest đến `https://script.google.com` và `https://googleusercontent.com`.' },
  ],
  disclaimer: 'Giao dịch Forex và vàng có đòn bẩy rủi ro rất cao và bạn có thể mất toàn bộ vốn. EA là công cụ hỗ trợ, không phải lời khuyên đầu tư và không cam kết lợi nhuận. Người dùng tự quyết định cài đặt và tự chịu trách nhiệm với kết quả giao dịch. Chỉ dùng số tiền bạn chấp nhận mất.',
};
const ONE_CLICK_EN = {
  summary: 'Nam Anh One Click, a Bot EA for MetaTrader 5 by Nam Anh Investor, free for BackComTrader partners. It only runs on an activated MT5 account.',
  features: [
    'Bot EA for MetaTrader 5 by Nam Anh Investor',
    'Runs only on an activated MT5 account',
    'Free for BackComTrader partners',
  ],
  about: `**EA Nam Anh One Click** is a Bot EA for **MetaTrader 5** by **Nam Anh Investor**.

${ACTIVATE_EN}

> A dedicated user guide for this bot is being prepared. The install steps are below. Try it on a demo account before using real money.`,
  steps: INSTALL_EN,
  guide: '',
  faq: [
    { q: 'Does it run on MT4 or on a phone?', a: 'No. The `.ex5` file only runs on **MetaTrader 5** installed on a Windows PC or VPS. The MT5 phone app cannot run an EA.' },
    { q: 'Why does the bot say it is not activated?', a: 'The bot only runs on an MT5 account that an admin added to the activation list. Send your MT5 account number on the [Bot EA page](/app/bot-ea#kich-hoat) and you are notified when it is done. Also check that WebRequest is allowed for `https://script.google.com` and `https://googleusercontent.com`.' },
  ],
  disclaimer: RISK_EN,
};

export const BOT_EA_SEEDS = [{
  slug: 'bot-ea-super-profit',
  name: 'EA Super Profit: Bot EA Lưới Grid/DCA Cho MetaTrader 5',
  name_en: 'EA Super Profit: Grid/DCA Bot EA for MetaTrader 5',
  short_name: 'EA Super Profit',
  author: 'Nam Anh Investor',
  platform: 'MT5',
  symbol: '',
  tags: ['Bot EA', 'Grid/DCA', 'MT5'],
  youtube_id: '', // the owner's video comes later: add it in Admin → Chỉ báo
  featured: false,
  sort_order: 2,
  visibility: 'partners',
  content_vi: SUPER_PROFIT_VI,
  content_en: SUPER_PROFIT_EN,
  file: {
    name: 'EASP0826016666.ex5',
    version: '3.62', // from the owner's guide ("Phiên bản 3.62")
    sha256: '09d84909bb82a0c0ebe2e088cc020810025b87e404dbc55864dcade3f5cdb151',
    size: 135126,
    notes: 'Bản đưa lên web ngày 21/12/2026',
    notes_en: 'First release on the web, 2026-12-21',
  },
}, {
  slug: 'bot-ea-one-click',
  name: 'EA Nam Anh One Click: Bot EA Cho MetaTrader 5',
  name_en: 'EA Nam Anh One Click: Bot EA for MetaTrader 5',
  short_name: 'EA One Click',
  author: 'Nam Anh Investor',
  platform: 'MT5',
  symbol: '',
  tags: ['Bot EA', 'MT5'],
  youtube_id: '',
  featured: false,
  sort_order: 3,
  visibility: 'partners',
  content_vi: ONE_CLICK_VI,
  content_en: ONE_CLICK_EN,
  file: {
    name: 'NamAnh_One_Click.ex5',
    version: '1.0', // the file carries no readable version: the owner can correct it in Admin → Chỉ báo
    sha256: '4c27d08df0927cab47160529080966a6857e06253ea16d6fe51ef1404cc56534',
    size: 71090,
    notes: 'Bản đưa lên web ngày 21/12/2026',
    notes_en: 'First release on the web, 2026-12-21',
  },
}];
