// App v2 documentation content for the 3 supported brokers (docs/DECISIONS.md "Supported brokers": Exness, XM, Vantage;
// "Exness partner codes": bc1000). Replaces the source's crypto-first articles (Quick Start, How Rebates Work,
// Connecting) and the folder blurbs; every other article is filtered block by block by docs.mjs (crypto-only blocks and
// list/step/FAQ items are dropped while no crypto venue is supported). Links use the source /dashboard/* paths, which
// docs.mjs maps to /app routes. Data module only: it renders no pages.
const EX_LINK = 'https://one.toexness.com/a/bc1000';

export const SECTIONS = {
  en: {
    start: {
      id: 'start', title: 'Quick Start',
      lead: 'BackComTrader pays you back part of the commission your broker already earns on your trades: your trading costs stay the same. Five steps take you from sign-up to your first withdrawal.',
      blocks: [
        { t: 'h', x: 'Five Steps' },
        { t: 'steps', start: 1, items: [
          { h: 'Create your account and verify your email', x: 'Sign up with email or Google, then enter the 6-digit code we send you. Withdrawals and security alerts need a verified email.' },
          { h: 'Open your broker account through BackComTrader', x: 'Pick Exness, XM or Vantage in [Connect a broker](/dashboard/exchanges/connect?type=forex). For a new account use **Open account** and the partner code shown there (Exness: **bc1000**, XM: **BACKCOMTRADER**, Vantage: **backcomtrader**). Already have an Exness account? Follow the change-partner steps on the same page.' },
          { h: 'Connect the account', x: 'Enter the email you use with the broker (XM: your MT4/MT5 account number and email). Exness and Vantage send a 6-digit code to confirm the account is yours; the connection then shows **Pending** until it is matched.' },
          { h: 'Trade as usual', x: 'Rebates are counted per lot on every trade. Follow them in [Broker Rebates](/dashboard/forex-exchanges) and on your dashboard.' },
          { h: 'Withdraw in USDT', x: 'Add a USDT wallet you own (TRC20 or BEP20) in [Withdrawal wallets](/dashboard/settings/wallets), then request a withdrawal on [Withdraw](/dashboard/withdraw).' },
        ] },
        { t: 'note', tone: 'info', x: 'Turn on two-factor authentication in **Settings → Security** to protect your balance.' },
        { t: 'p', x: 'Fees and minimum withdrawal for each network (live):' },
        { t: 'live', k: 'networks' },
      ],
    },
    rebates: {
      id: 'rebates', title: 'How Rebates Work',
      lead: 'You never pay extra. Your rebate is a share of the commission your broker pays BackComTrader for accounts opened through our partner link.',
      blocks: [
        { t: 'h', x: 'Where Rebates Come From' },
        { t: 'p', x: 'When you open an Exness, XM or Vantage account with BackComTrader’s partner link or code, the broker pays us a commission on every lot you trade. We share that commission back with you as a rebate. Your spreads and commissions with the broker do not change.' },
        { t: 'h', x: 'Which Accounts Earn Rebates' },
        { t: 'list', items: [
          'Accounts opened through BackComTrader’s partner link or code (Exness: **bc1000**, XM: **BACKCOMTRADER**, Vantage: **backcomtrader**).',
          'Existing Exness accounts moved to BackComTrader with an Exness change-partner request.',
          'Accounts you have connected in the app, so we can match your trading to you.',
        ] },
        { t: 'h', x: 'How Rebates Are Calculated' },
        { t: 'p', x: 'Rebates are counted per lot (1 standard lot = 100,000 units of the base currency). The rate depends on the broker and the account type; each broker guide lists its current rates.' },
        { t: 'live', k: 'rates' },
        { t: 'h', x: 'Where To Track Your Rebates' },
        { t: 'list', items: [
          '[Broker Rebates](/dashboard/forex-exchanges): every connected account with its lots and rebates.',
          '[Transaction History](/dashboard/transactions): every rebate, reward and withdrawal on your balance.',
          'Your dashboard: monthly rebates by broker, broker status and recent activity.',
        ] },
      ],
    },
    connect: {
      id: 'connect', title: 'Connecting A Broker',
      lead: 'Connecting links your Exness, XM or Vantage account to BackComTrader so its trading earns rebates. We never ask for your trading password.',
      blocks: [
        { t: 'note', tone: 'warn', x: 'Only accounts opened through BackComTrader’s partner link or code earn rebates. Brokers record the partner when the account is opened; an existing Exness account can be moved with a change-partner request.' },
        { t: 'h', x: 'Connect In Three Steps' },
        { t: 'steps', start: 1, items: [
          { h: 'Pick the broker', x: 'Open [Connect a broker](/dashboard/exchanges/connect?type=forex) and select Exness, XM or Vantage.' },
          { h: 'Open or move your account', x: `New account: **Open account** opens the broker’s sign-up page; enter the partner code if asked (Exness: **bc1000**, XM: **BACKCOMTRADER**, Vantage: **backcomtrader**). Existing Exness account: open Exness live chat, ask to **change partner** and paste ${EX_LINK} when the form asks for the partner link.` },
          { h: 'Confirm it is yours', x: 'Exness and Vantage: enter the email of your broker account and the 6-digit code we send. XM: enter your MT4/MT5 account number and email; it is approved on the spot when it matches.' },
        ] },
        { t: 'note', tone: 'info', x: 'Our XM and Vantage partner links are being updated. Until then the buttons open the brokers’ official sites; contact support if you need help linking an account.' },
        { t: 'h', x: 'After Connecting' },
        { t: 'p', x: 'The connection shows **Pending** while we match it with the broker, usually within minutes, then **Connected**. Rebates appear in [Broker Rebates](/dashboard/forex-exchanges).' },
        { t: 'live', k: 'guides' },
      ],
    },
  },
  vi: {
    start: {
      id: 'start', title: 'Bắt Đầu Nhanh',
      lead: 'BackComTrader hoàn lại cho bạn một phần hoa hồng mà sàn vốn đã nhận từ lệnh của bạn: chi phí giao dịch của bạn không đổi. Năm bước dưới đây đưa bạn từ lúc đăng ký đến lần rút tiền đầu tiên.',
      blocks: [
        { t: 'h', x: 'Năm Bước' },
        { t: 'steps', start: 1, items: [
          { h: 'Tạo tài khoản và xác minh email', x: 'Đăng ký bằng email hoặc Google, rồi nhập mã 6 số chúng tôi gửi. Rút tiền và cảnh báo bảo mật cần email đã xác minh.' },
          { h: 'Mở tài khoản sàn qua BackComTrader', x: 'Chọn Exness, XM hoặc Vantage ở [Kết nối sàn](/dashboard/exchanges/connect?type=forex). Tài khoản mới: dùng nút **Mở tài khoản** và mã đối tác hiển thị ở đó (Exness: **bc1000**, XM: **BACKCOMTRADER**, Vantage: **backcomtrader**). Đã có tài khoản Exness? Làm theo các bước đổi đối tác trên cùng trang.' },
          { h: 'Kết nối tài khoản', x: 'Nhập email bạn dùng với sàn (XM: số tài khoản MT4/MT5 và email). Exness và Vantage gửi mã 6 số để xác nhận tài khoản là của bạn; sau đó kết nối hiện **Đang chờ** cho tới khi được đối chiếu.' },
          { h: 'Giao dịch như bình thường', x: 'Hoàn phí được tính theo lot trên mọi lệnh. Theo dõi ở [Hoàn Phí Sàn](/dashboard/forex-exchanges) và trên bảng điều khiển.' },
          { h: 'Rút tiền bằng USDT', x: 'Thêm ví USDT của bạn (TRC20 hoặc BEP20) ở [Ví rút tiền](/dashboard/settings/wallets), rồi tạo lệnh rút ở [Rút Tiền](/dashboard/withdraw).' },
        ] },
        { t: 'note', tone: 'info', x: 'Bật xác thực hai lớp ở **Cài đặt → Bảo mật** để bảo vệ số dư.' },
        { t: 'p', x: 'Phí và mức rút tối thiểu của từng mạng (trực tiếp):' },
        { t: 'live', k: 'networks' },
      ],
    },
    rebates: {
      id: 'rebates', title: 'Hoàn Phí Hoạt Động Thế Nào',
      lead: 'Bạn không trả thêm gì. Khoản hoàn phí là phần chia lại từ hoa hồng mà sàn trả cho BackComTrader với các tài khoản mở qua link đối tác của chúng tôi.',
      blocks: [
        { t: 'h', x: 'Hoàn Phí Đến Từ Đâu' },
        { t: 'p', x: 'Khi bạn mở tài khoản Exness, XM hoặc Vantage bằng link hoặc mã đối tác của BackComTrader, sàn trả cho chúng tôi hoa hồng trên mỗi lot bạn giao dịch. Chúng tôi chia lại hoa hồng đó cho bạn dưới dạng hoàn phí. Spread và phí giao dịch của bạn với sàn không thay đổi.' },
        { t: 'h', x: 'Tài Khoản Nào Được Hoàn Phí' },
        { t: 'list', items: [
          'Tài khoản mở qua link hoặc mã đối tác của BackComTrader (Exness: **bc1000**, XM: **BACKCOMTRADER**, Vantage: **backcomtrader**).',
          'Tài khoản Exness có sẵn đã chuyển về BackComTrader bằng yêu cầu đổi đối tác với Exness.',
          'Tài khoản bạn đã kết nối trong ứng dụng để chúng tôi đối chiếu giao dịch.',
        ] },
        { t: 'h', x: 'Hoàn Phí Được Tính Thế Nào' },
        { t: 'p', x: 'Hoàn phí tính theo lot (1 lot tiêu chuẩn = 100.000 đơn vị đồng tiền cơ sở). Mức hoàn phụ thuộc vào sàn và loại tài khoản; hướng dẫn của từng sàn ghi mức hiện tại.' },
        { t: 'live', k: 'rates' },
        { t: 'h', x: 'Theo Dõi Hoàn Phí Ở Đâu' },
        { t: 'list', items: [
          '[Hoàn Phí Sàn](/dashboard/forex-exchanges): mọi tài khoản đã kết nối cùng số lot và hoàn phí.',
          '[Lịch Sử Giao Dịch](/dashboard/transactions): mọi khoản hoàn phí, thưởng và rút tiền trên số dư.',
          'Bảng điều khiển: hoàn phí theo tháng theo sàn, trạng thái sàn và hoạt động gần đây.',
        ] },
      ],
    },
    connect: {
      id: 'connect', title: 'Kết Nối Sàn',
      lead: 'Kết nối liên kết tài khoản Exness, XM hoặc Vantage của bạn với BackComTrader để giao dịch được hoàn phí. Chúng tôi không bao giờ hỏi mật khẩu giao dịch của bạn.',
      blocks: [
        { t: 'note', tone: 'warn', x: 'Chỉ tài khoản mở qua link hoặc mã đối tác của BackComTrader mới được hoàn phí. Sàn ghi nhận đối tác lúc mở tài khoản; tài khoản Exness có sẵn có thể chuyển về bằng yêu cầu đổi đối tác.' },
        { t: 'h', x: 'Kết Nối Trong Ba Bước' },
        { t: 'steps', start: 1, items: [
          { h: 'Chọn sàn', x: 'Mở [Kết nối sàn](/dashboard/exchanges/connect?type=forex) và chọn Exness, XM hoặc Vantage.' },
          { h: 'Mở hoặc chuyển tài khoản', x: `Tài khoản mới: **Mở tài khoản** mở trang đăng ký của sàn; nhập mã đối tác nếu được hỏi (Exness: **bc1000**, XM: **BACKCOMTRADER**, Vantage: **backcomtrader**). Tài khoản Exness có sẵn: mở live chat Exness, yêu cầu **Đổi đối tác** và dán ${EX_LINK} khi biểu mẫu hỏi link đối tác.` },
          { h: 'Xác nhận tài khoản của bạn', x: 'Exness và Vantage: nhập email tài khoản sàn và mã 6 số chúng tôi gửi. XM: nhập số tài khoản MT4/MT5 và email; được duyệt ngay khi khớp.' },
        ] },
        { t: 'note', tone: 'info', x: 'Link đối tác XM và Vantage của chúng tôi đang được cập nhật. Trong lúc chờ, các nút mở trang chính thức của sàn; liên hệ hỗ trợ nếu bạn cần giúp liên kết tài khoản.' },
        { t: 'h', x: 'Sau Khi Kết Nối' },
        { t: 'p', x: 'Kết nối hiện **Đang chờ** trong lúc chúng tôi đối chiếu với sàn, thường trong vài phút, rồi chuyển **Đã kết nối**. Hoàn phí hiển thị ở [Hoàn Phí Sàn](/dashboard/forex-exchanges).' },
        { t: 'live', k: 'guides' },
      ],
    },
  },
};

export const FOLDERS = {
  en: { start: 'Get to know BackComTrader and earn your first rebate.', rebates: 'How rebates work and how to connect Exness, XM or Vantage.', exchanges: 'Step by step for Exness, XM and Vantage: sign up, change partner, connect.', help: 'Frequently asked questions and how to reach the BackComTrader team.' },
  vi: { start: 'Làm quen BackComTrader và nhận khoản hoàn phí đầu tiên.', rebates: 'Hoàn phí tính thế nào và cách kết nối Exness, XM hoặc Vantage.', exchanges: 'Từng bước cho Exness, XM và Vantage: đăng ký, đổi đối tác, kết nối.', help: 'Câu hỏi thường gặp và cách liên hệ đội ngũ BackComTrader.' },
};

/** crypto-only copy: blocks / list items / steps / FAQ items matching this are dropped while crypto is hidden. */
export const CRYPTO_RE = /crypto|\bokx\b|bybit|binance|bitget|bingx|mexc|kucoin|gate\.io|bitunix|\bUID\b|exchange uid|spot|futures|sàn crypto|\bhfm\b|hotforex|ic markets|ec ?markets|vt ?markets|ultima|tickmill|tmgm/i; // + hidden forex brokers

// The in-app "Telegram" article for OUR bot (server/lib/telegram-bot.mjs). It replaces the captured article, which
// describes the old site's bot, Mini App login, check-in and price predictions (docs/research/rea/telegram-bot/LEDGER.md).
// The bot's @username is set on the server (TELEGRAM_BOT_USERNAME), so the article sends users to Settings → Telegram,
// whose button opens the right bot.
export const TELEGRAM_DOC = {
  en: {
    id: 'telegram', title: 'Telegram',
    lead: 'Link Telegram to get rebate, withdrawal and account updates from the BackComTrader bot, and check your balance with one command.',
    blocks: [
      { t: 'p', x: 'Open [Telegram settings](/dashboard/settings/telegram) (Settings → Telegram).' },
      { t: 'note', tone: 'warn', x: '**Only open the bot from the button in Settings → Telegram.** BackComTrader never messages you first, never asks for your password, e-mail OTP, 2FA or recovery codes, and never charges a fee to "unlock" rebates. The bot never moves money.' },
      { t: 'h', x: 'Link Your Account' },
      { t: 'steps', start: 1, items: [
        { h: 'Tap "Link Telegram"', x: 'In [Settings → Telegram](/dashboard/settings/telegram), tap **Link Telegram**. A one-time link code is created; it works once, for 10 minutes.' },
        { h: 'Open the bot and tap Start', x: 'Tap **Open Telegram**. The BackComTrader bot opens with the code attached; tap **Start**. The bot confirms with your masked e-mail.' },
        { h: 'Done', x: 'The Settings page switches to **Connected** by itself. Choose which notifications you want with the switches.' },
      ] },
      { t: 'h', x: 'Commands' },
      { t: 'list', items: [
        '**/balance**: available, withdrawing and withdrawn amounts (USDT).',
        '**/rebates**: rebates of the last 7 and 30 days for Exness, XM and Vantage.',
        '**/accounts**: your broker accounts and their review status.',
        '**/withdraw**: your latest withdrawal requests and their status.',
        '**/ref**: your referral code, link and rewards.',
        '**/support**: Zalo, e-mail and Telegram contacts.',
        '**/lang**: Vietnamese or English. **/unlink**: unlink Telegram. **/help**: all commands.',
      ] },
      { t: 'h', x: 'Notifications' },
      { t: 'list', items: [
        'Rebate credited to your wallet.',
        'Withdrawal received, approved, completed or rejected.',
        'Broker account or withdrawal wallet approved or rejected.',
        'Replies to your support tickets and reward redemption updates.',
        'News and announcements from BackComTrader (you can switch these off).',
      ] },
      { t: 'note', tone: 'info', x: 'E-mail stays the main channel for security codes. Withdrawals are made only in the app and confirmed with an e-mail OTP.' },
      { t: 'h', x: 'Unlink' },
      { t: 'p', x: 'Tap **Unlink** in [Settings → Telegram](/dashboard/settings/telegram) and enter your password, or send **/unlink** to the bot. You can link again at any time with a new code.' },
      { t: 'faq', items: [
        { q: 'The bot says the code is invalid or expired.', a: 'Each code works once, for 10 minutes, and a new code cancels the old one. Go back to Settings → Telegram and tap **Link Telegram** again.' },
        { q: 'I stopped getting messages.', a: 'If you blocked the bot, open it and tap **Start** (or send /start). Also check the notification switches in Settings → Telegram.' },
        { q: 'Can I link one Telegram to two accounts?', a: 'No. One Telegram account links to one BackComTrader account; linking it to another account moves it.' },
      ] },
    ],
  },
  vi: {
    id: 'telegram', title: 'Telegram',
    lead: 'Liên kết Telegram để nhận thông báo hoàn phí, rút tiền và tài khoản từ bot BackComTrader, và xem số dư chỉ bằng một lệnh.',
    blocks: [
      { t: 'p', x: 'Mở trang [Cài đặt Telegram](/dashboard/settings/telegram) (Cài Đặt → Telegram).' },
      { t: 'note', tone: 'warn', x: '**Chỉ mở bot từ nút trong Cài Đặt → Telegram.** BackComTrader không bao giờ nhắn riêng trước, không hỏi mật khẩu, mã OTP email, mã 2FA hay mã khôi phục, và không đòi phí để "mở khoá" hoàn phí. Bot không bao giờ chuyển tiền.' },
      { t: 'h', x: 'Liên Kết Tài Khoản' },
      { t: 'steps', start: 1, items: [
        { h: 'Bấm "Liên kết Telegram"', x: 'Trong [Cài Đặt → Telegram](/dashboard/settings/telegram), bấm **Liên kết Telegram**. Hệ thống tạo một mã liên kết dùng một lần trong 10 phút.' },
        { h: 'Mở bot và bấm Start', x: 'Bấm **Mở Telegram**. Bot BackComTrader mở sẵn mã; bấm **Start**. Bot xác nhận kèm email đã che bớt của bạn.' },
        { h: 'Xong', x: 'Trang Cài Đặt tự chuyển sang **Đã kết nối**. Chọn loại thông báo muốn nhận bằng các công tắc.' },
      ] },
      { t: 'h', x: 'Các Lệnh' },
      { t: 'list', items: [
        '**/balance**: số dư có thể rút, đang rút và đã rút (USDT).',
        '**/rebates**: hoàn phí 7 và 30 ngày gần nhất theo Exness, XM, Vantage.',
        '**/accounts**: tài khoản sàn và trạng thái duyệt.',
        '**/withdraw**: các lệnh rút gần nhất và trạng thái.',
        '**/ref**: mã giới thiệu, link và thưởng.',
        '**/support**: liên hệ Zalo, email, Telegram.',
        '**/lang**: tiếng Việt hoặc tiếng Anh. **/unlink**: hủy liên kết. **/help**: mọi lệnh.',
      ] },
      { t: 'h', x: 'Thông Báo' },
      { t: 'list', items: [
        'Hoàn phí được cộng vào ví.',
        'Yêu cầu rút tiền đã nhận, được duyệt, hoàn tất hoặc bị từ chối.',
        'Tài khoản sàn hoặc ví rút tiền được duyệt hay bị từ chối.',
        'Phản hồi ticket hỗ trợ và cập nhật đổi thưởng.',
        'Tin tức và thông báo chung từ BackComTrader (có thể tắt).',
      ] },
      { t: 'note', tone: 'info', x: 'Email vẫn là kênh chính cho mã bảo mật. Rút tiền chỉ thực hiện trong App và xác nhận bằng mã OTP qua email.' },
      { t: 'h', x: 'Hủy Liên Kết' },
      { t: 'p', x: 'Bấm **Hủy liên kết** trong [Cài Đặt → Telegram](/dashboard/settings/telegram) và nhập mật khẩu, hoặc gửi **/unlink** cho bot. Bạn có thể liên kết lại bất cứ lúc nào bằng mã mới.' },
      { t: 'faq', items: [
        { q: 'Bot báo mã không hợp lệ hoặc đã hết hạn.', a: 'Mỗi mã dùng một lần trong 10 phút, mã mới huỷ mã cũ. Quay lại Cài Đặt → Telegram và bấm **Liên kết Telegram** lần nữa.' },
        { q: 'Tôi không nhận được tin nữa.', a: 'Nếu bạn đã chặn bot, mở bot và bấm **Start** (hoặc gửi /start). Kiểm tra thêm các công tắc thông báo trong Cài Đặt → Telegram.' },
        { q: 'Một Telegram liên kết hai tài khoản được không?', a: 'Không. Một tài khoản Telegram chỉ liên kết với một tài khoản BackComTrader; liên kết sang tài khoản khác sẽ chuyển liên kết.' },
      ] },
    ],
  },
};

export default async () => [];
