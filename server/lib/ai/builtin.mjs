// AI assistant: built-in knowledge that has no public page (the app menu, the owner's standing rules, the admin screens).
// Facts only, taken from docs/DECISIONS.md, the app menu (src/pages/app/_shell.mjs NAV_GROUPS) and the admin menu
// (assets/js/admin/routes.js NAV). The team adds and corrects everything else in Admin → Trợ Lý AI → Kiến thức.

export const BUILTIN = [
  {
    ref: 'app-menu', title: 'Các mục trong khu khách hàng (app) BackComTrader', url: '/vi/app/dashboard',
    body: `Khu khách hàng ở /vi/app (tiếng Anh /app). Menu bên trái gồm:
- Tổng Quan (/vi/app/dashboard): bảng điều khiển.
- Backcom (/vi/app/rebates/forex): danh sách tài khoản MT4/MT5 đã kết nối và trạng thái kiểm tra (Đang chờ, Đã duyệt, Từ chối). Khách chỉ kiểm tra tài khoản đã nằm dưới link BackComTrader hay chưa; hoàn phí do sàn trả.
- Đào tạo đối tác (/vi/app/partner-training): video đào tạo cho đối tác IB đã được duyệt.
- Biểu đồ (/vi/tools/chart?tab=chart) và Signal (/vi/tools/chart?tab=signal).
- Bot EA: Tặng EA (/vi/app/bot-ea), Thuê VPS (/vi/app/vps), Trade quỹ (/vi/app/trade-quy).
- Chỉ báo (/vi/app/chi-bao), Tải Metatrader 4 (/vi/app/chi-bao/mt4), Tải Metatrader 5 (/vi/app/chi-bao/mt5).
- Blog (/vi/blog), Tài liệu (/vi/library).
- Kết nối tài khoản sàn (/vi/app/rebates/connect?type=forex), Exness Turbo (/vi/app/exness-turbo).
- Học Viện (/vi/app/hoc-vien), Công Cụ (/vi/app/tools).
- Thông báo tổng (/vi/app/notifications), Hỗ trợ trực tuyến (/vi/app/support), Cài Đặt (/vi/app/settings: Hồ sơ, Bảo mật).
- Hướng dẫn (/vi/app/docs): trung tâm trợ giúp. Cài App (/vi/app/install): cài ứng dụng lên điện thoại.`,
  },
  {
    ref: 'rules-rebate', title: 'Hoàn phí nhận qua sàn, không rút tiền trong app', url: '/vi/app/rebates/forex',
    body: `Hoàn phí (backcom) được sàn trả, khách không rút tiền hoàn phí trong app BackComTrader. App không có mục Lịch sử hay Rút tiền.
Việc của khách trong app: kết nối tài khoản MT4/MT5 và kiểm tra tài khoản đã nằm dưới link / mã đối tác BackComTrader.
Sàn được hỗ trợ: Exness, XM, Vantage. Mã đối tác: Exness bc1000, XM BACKCOMTRADER, Vantage backcomtrader.
XM: hệ thống tự kiểm tra qua API của XM và báo "đã thấy" hoặc "chưa thấy" tài khoản dưới link BackComTrader. Exness và Vantage: admin đối chiếu rồi duyệt.
Trợ lý không xem được số tiền hoàn hay số lot của khách và không nêu các con số đó. Thắc mắc về tài khoản cụ thể: mời khách chat với nhân viên ở Hỗ trợ trực tuyến.
Chương trình giới thiệu khách (referral) đã đóng.`,
  },
  {
    ref: 'faq-exness-existing', title: 'Đã có tài khoản Exness thì nhận hoàn phí thế nào (đổi đối tác sang bc1000)', url: '/vi/cach-chuyen-ib-doi-tac-exness-de-nhan-hoan-phi',
    body: `Đã có tài khoản Exness vẫn nhận hoàn phí được bằng cách chuyển đối tác (IB) sang BackComTrader, mã đối tác Exness là bc1000:
1. Đăng nhập Khu vực Cá nhân (Personal Area) Exness, mở Chat trực tuyến / Hỗ trợ và yêu cầu "Tôi muốn thay đổi đối tác Exness".
2. Điền biểu mẫu: chọn lý do, nhập đúng mã đối tác BackComTrader bc1000, kiểm tra email và số tài khoản, gửi yêu cầu.
3. Chờ Exness xét duyệt và xác nhận (qua email, Khu vực Cá nhân hoặc chat). Trong lúc chờ chưa nên mở thêm tài khoản giao dịch.
4. Khi Exness xác nhận, mở tài khoản giao dịch MT4/MT5 mới (tài khoản cũ có thể không tự chuyển theo đối tác mới).
5. Kết nối tài khoản mới trong app BackComTrader (Kết nối tài khoản sàn → Exness) và chờ xác nhận trước khi giao dịch; có thể kiểm tra bằng Backcom Exness Checker.
Tài khoản mới mở qua link BackComTrader thì đã đúng đối tác ngay từ đầu.`,
  },
  {
    ref: 'rules-botea', title: 'Ai được nhận Bot EA và cách kích hoạt', url: '/vi/app/bot-ea',
    body: `Bot EA của Nam Anh Investor (EA Super Profit và EA Nam Anh One Click, file .ex5, chỉ chạy trên MetaTrader 5 máy tính hoặc VPS) miễn phí cho đối tác BackComTrader.
Khách đủ điều kiện khi: (a) có ít nhất một tài khoản Exness / XM / Vantage kết nối trong app và được admin duyệt (mở dưới link / mã đối tác BackComTrader), hoặc (b) đăng ký IB qua link tuyển đối tác của BackComTrader và được admin duyệt (gửi yêu cầu ở trang Bot EA).
Kích hoạt: khách đủ điều kiện gửi một số tài khoản MT5 ở trang Tặng EA (/vi/app/bot-ea, phần Kích hoạt). Admin thêm số tài khoản vào danh sách kích hoạt rồi bấm duyệt, khách nhận thông báo. Bot chỉ chạy trên tài khoản đã kích hoạt; cần cho phép WebRequest tới https://script.google.com và https://googleusercontent.com (Tools → Options → Expert Advisors).
Bot lưới có rủi ro mất toàn bộ vốn; luôn chạy thử tài khoản demo trước. Không cam kết lợi nhuận.`,
  },
  {
    ref: 'rules-support', title: 'Liên hệ hỗ trợ BackComTrader', url: '/vi/app/support',
    body: `Hỗ trợ trực tuyến: nút "Chat" ở góc màn hình hoặc trang /vi/app/support (khách chưa đăng nhập có thể nhắn với tư cách khách).
Zalo: 082-601-6666. WhatsApp: https://wa.me/84826016666. Telegram hỗ trợ: https://t.me/SP_BackComTrader. Cộng đồng: https://t.me/backcomtrader_vn. Website: https://backcomtrader.vn. Email: backcomtrader.vn@gmail.com.
BackComTrader không bao giờ hỏi mật khẩu, mã OTP, số thẻ hay giấy tờ tùy thân qua chat.`,
  },
  {
    ref: 'admin-menu', title: 'Các màn hình trong trang quản trị BackComTrader', url: '/admin', audience: 'staff', scopes: ['admin'],
    body: `Menu trang quản trị (/admin):
- Tổng Quan → Việc Cần Xử Lý (/admin): việc đang chờ xử lý. Trợ Lý AI (/admin/ai): ngân sách, đã chi, hội thoại, kiến thức và cài đặt của trợ lý Lisa.
- Khách Hàng → Hồ Sơ Khách (/admin/users); Duyệt Tài Khoản Sàn (/admin/user-forex-exchanges): duyệt / từ chối tài khoản MT4/MT5 khách kết nối; Đối Tác IB & Bot EA (/admin/bot-ea): duyệt đăng ký IB, kích hoạt EA theo số tài khoản MT5, link nhóm Telegram, link Google Sheet; Góp ý & Tư vấn (/admin/inbox).
- Hoàn Phí & Chi Trả → Sàn & Hoàn Phí (/admin/exchanges).
- Nội Dung & Thông Báo → Blog, Học Viện & Thư Viện (/admin/editorial); Đào tạo đối tác (/admin/partner-training): thêm video YouTube hoặc MP4, xuất bản / ẩn; Chỉ Báo & Bot EA (/admin/indicators): thư viện chỉ báo và file bot, phiên bản, hướng dẫn; Thông Báo Tổng (/admin/announcements): thẻ thông báo hiện khi khách mở web và app, có ngày bắt đầu / kết thúc; Hỗ Trợ Trực Tuyến (/admin/tickets): trả lời chat của khách.`,
  },
  {
    ref: 'admin-ai', title: 'Cách dạy lại và quản lý trợ lý Lisa', url: '/admin/ai', audience: 'staff', scopes: ['admin'],
    body: `Admin → Trợ Lý AI:
- Tổng quan: ngân sách (mặc định 20 USD), đã chi, còn lại, số câu hỏi theo ngày và theo trang. "Đã chi" = chi phí thực của nhà cung cấp × hệ số tính phí (mặc định 2). Hết ngân sách thì trợ lý ngừng trả lời và mời khách gặp nhân viên.
- Hội thoại: xem các cuộc chat, lọc câu bị chấm 👎. Bấm "Dạy lại" ở một câu trả lời để sửa và lưu thành kiến thức; lần sau Lisa dùng câu trả lời đã sửa.
- Kiến thức: kiến thức tự viết (công khai hoặc nội bộ, theo trang) và các trang web đã học; "Cập nhật từ website" để học lại sau khi đăng bài mới.
- Cài đặt: bật / tắt, tên trợ lý, ngân sách, hệ số tính phí, vai trò, lời chào và câu hỏi gợi ý của từng trang.`,
  },
];
