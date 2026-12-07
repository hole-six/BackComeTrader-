// First item of the indicator library (owner request 2026-12-05): the owner's own MT5 indicator, by Nam Anh Investor.
// The binary is NOT in git. It is copied once to UPLOAD_DIR/indicators/seed/<file> on the VPS; at start-up
// routes/indicators.mjs registers it (idempotent: only when the file is there, its SHA-256 matches and the item has no
// file yet). Admin edits are never overwritten: the text below is only the starting content; the owner edits it in
// Admin → Chỉ báo. Parameter names of the indicator are not documented here on purpose (the compiled file does not show
// them): the guide stays generic where the inputs are unknown.

export const SEED_DIR = 'indicators/seed';

const VI = {
  summary: 'Chỉ báo MT5 tự động vẽ các vùng cung (Supply) và cầu (Demand) trên vàng XAUUSD, gộp vùng của nhiều khung thời gian lên cùng một biểu đồ để bạn thấy ngay các vùng giá quan trọng.',
  features: [
    'Tự động vẽ vùng cung – cầu, không cần kẻ tay',
    'Đa khung thời gian: thấy vùng của khung lớn ngay trên khung nhỏ',
    'Tối ưu cho vàng XAUUSD',
    'Chạy trên MetaTrader 5 (Windows, Mac hoặc VPS có MT5)',
    'Miễn phí cho thành viên BackComTrader',
  ],
  about: `**Supply Demand XAUUSD** là chỉ báo cho MetaTrader 5 do **Nam Anh Investor** phát triển. Chỉ báo quét lịch sử giá và tự đánh dấu các **vùng cung** (nơi giá từng bị bán mạnh, thường nằm phía trên giá hiện tại) và **vùng cầu** (nơi giá từng được mua mạnh, thường nằm phía dưới), rồi hiển thị vùng của nhiều khung thời gian trên cùng một biểu đồ.

Bạn không phải tự kẻ vùng trên từng khung, tiết kiệm thời gian phân tích và có cái nhìn thống nhất giữa khung lớn và khung nhỏ.

> Chỉ báo là công cụ hỗ trợ phân tích, không phải tín hiệu mua bán tự động.`,
  steps: [
    { title: 'Tải file chỉ báo', body: 'Bấm **Tải miễn phí (.ex5)** trên trang này. Có thể đối chiếu mã **SHA-256** hiển thị bên cạnh nút tải để chắc chắn file nguyên vẹn.', image: '' },
    { title: 'Mở thư mục dữ liệu của MT5', body: 'Mở MetaTrader 5, vào menu **File → Open Data Folder** (Tệp → Mở thư mục dữ liệu).', image: '' },
    { title: 'Dán file vào MQL5 → Indicators', body: 'Trong thư mục vừa mở, vào **MQL5** rồi **Indicators**, dán (paste) file `.ex5` vào đây.', image: '' },
    { title: 'Làm mới Navigator', body: 'Quay lại MT5, mở cửa sổ **Navigator** (Ctrl+N), bấm chuột phải vào **Indicators** → **Refresh**, hoặc tắt và mở lại MT5. Chỉ báo sẽ xuất hiện trong danh sách.', image: '' },
    { title: 'Kéo chỉ báo lên biểu đồ', body: 'Mở biểu đồ **XAUUSD**, kéo chỉ báo từ Navigator thả vào biểu đồ (hoặc bấm đúp vào tên chỉ báo).', image: '' },
    { title: 'Xác nhận cài đặt', body: 'Cửa sổ thiết lập hiện ra: lần đầu cứ giữ mặc định và bấm **OK**. Vùng cung – cầu được vẽ sau vài giây. Muốn chỉnh lại, bấm chuột phải trên biểu đồ → **Indicators List**.', image: '' },
  ],
  guide: `## Khung thời gian khuyến nghị
- **D1**: bức tranh lớn, các vùng mạnh nhiều tuần.
- **H1 – H4**: vùng chính để lên kế hoạch giao dịch trong ngày và trong tuần.
- **M15 – M30**: theo dõi phản ứng của giá khi chạm vùng để tìm điểm vào.

Nên xem khung lớn trước rồi mới xuống khung nhỏ.

## Cách đọc vùng cung – cầu
- **Vùng cung (Supply)** thường nằm phía trên giá. Khi giá đi lên chạm vùng, áp lực bán có thể xuất hiện.
- **Vùng cầu (Demand)** thường nằm phía dưới giá. Khi giá giảm về vùng, lực mua có thể xuất hiện.
- Vùng của **khung lớn** thường quan trọng hơn vùng của khung nhỏ.
- Vùng **mới, chưa bị chạm** thường phản ứng rõ hơn vùng đã bị giá đi qua nhiều lần.
- Khi giá **phá vỡ dứt khoát** một vùng, vùng đó có thể đổi vai trò (cung thành cầu và ngược lại).

## Mẹo sử dụng
- Chờ **nến xác nhận** tại vùng (nến từ chối, mô hình đảo chiều) thay vì vào lệnh ngay khi giá vừa chạm.
- Đặt **cắt lỗ** ngoài mép vùng và tính khối lượng theo % rủi ro với [công cụ tính khối lượng lệnh](/vi/tools/position-size-calculator).
- Cẩn thận quanh giờ tin mạnh (CPI, NFP, FOMC): vàng có thể quét qua vùng rất nhanh.
- Ưu tiên mua ở vùng cầu khi xu hướng tăng, bán ở vùng cung khi xu hướng giảm.
- Luyện tập trên **tài khoản demo** trước khi dùng tiền thật.`,
  faq: [
    { q: 'Chỉ báo có chạy trên MT4 không?', a: 'Không. File `.ex5` chỉ chạy trên **MetaTrader 5**. MT4 dùng loại file khác (`.ex4`).' },
    { q: 'Dùng trên Mac hoặc VPS được không?', a: 'Được, miễn là máy đó chạy **MetaTrader 5**. Trên Mac, dùng bản MT5 cho macOS (cũng có **File → Open Data Folder**). Trên VPS Windows, cài giống như máy tính. Ứng dụng MT5 trên điện thoại **không** hỗ trợ chỉ báo tự cài.' },
    { q: 'Trình diệt virus chặn hoặc xoá file?', a: 'File `.ex5` là chỉ báo đã biên dịch của MT5, không phải chương trình chạy độc lập. Một số trình duyệt hoặc phần mềm diệt virus cảnh báo nhầm với file lạ: chọn **Giữ lại (Keep)** hoặc thêm thư mục MQL5 vào danh sách ngoại lệ. Đối chiếu mã SHA-256 trên trang để chắc đúng là file của BackComTrader.' },
    { q: 'Có cần bật nút Algo Trading không?', a: 'Không. **Algo Trading** chỉ cần cho EA (robot tự vào lệnh). Chỉ báo chỉ vẽ lên biểu đồ nên vẫn chạy khi nút này tắt.' },
    { q: 'Không thấy chỉ báo trong Navigator?', a: 'Kiểm tra file đã nằm trong **MQL5 → Indicators** của đúng bản MT5 bạn đang mở (mỗi bản MT5 có thư mục dữ liệu riêng), rồi bấm **Refresh** hoặc khởi động lại MT5.' },
    { q: 'Chỉ báo có tự vào lệnh không?', a: 'Không. Chỉ báo chỉ vẽ vùng giá để bạn tham khảo; mọi quyết định giao dịch do bạn tự thực hiện.' },
    { q: 'Cập nhật lên bản mới thế nào?', a: 'Tải bản mới trên trang này, chép đè file cũ trong **MQL5 → Indicators**, rồi Refresh Navigator. Biểu đồ đang gắn chỉ báo sẽ dùng bản mới sau khi gắn lại.' },
  ],
  disclaimer: '**Cảnh báo rủi ro.** Giao dịch CFD, vàng và tiền tệ có đòn bẩy, rủi ro mất một phần hoặc toàn bộ vốn. Chỉ báo chỉ là công cụ hỗ trợ phân tích, **không đảm bảo lợi nhuận** và không phải lời khuyên đầu tư. Kết quả trong quá khứ không bảo đảm kết quả tương lai. Hãy thử trên tài khoản demo và chỉ giao dịch số tiền bạn chấp nhận mất.',
};

const EN = {
  summary: 'An MT5 indicator that automatically draws supply and demand zones on gold (XAUUSD) and brings zones from several timeframes onto one chart, so the key price areas are visible at a glance.',
  features: [
    'Draws supply and demand zones for you: no manual drawing',
    'Multi-timeframe: see higher-timeframe zones on a lower timeframe',
    'Tuned for gold (XAUUSD)',
    'Runs in MetaTrader 5 (Windows, Mac or a VPS with MT5)',
    'Free for BackComTrader members',
  ],
  about: `**Supply Demand XAUUSD** is a MetaTrader 5 indicator made by **Nam Anh Investor**. It scans price history and marks **supply zones** (areas where price was sold hard, usually above the current price) and **demand zones** (areas where price was bought hard, usually below), then shows zones from several timeframes on one chart.

No more drawing zones on every timeframe: analysis is faster and the higher and lower timeframes stay consistent.

> The indicator is an analysis aid, not an automatic buy or sell signal.`,
  steps: [
    { title: 'Download the file', body: 'Press **Free download (.ex5)** on this page. You can compare the **SHA-256** shown next to the button to make sure the file is intact.', image: '' },
    { title: 'Open the MT5 data folder', body: 'Open MetaTrader 5 and choose **File → Open Data Folder**.', image: '' },
    { title: 'Paste into MQL5 → Indicators', body: 'In that folder open **MQL5**, then **Indicators**, and paste the `.ex5` file there.', image: '' },
    { title: 'Refresh the Navigator', body: 'Back in MT5, open the **Navigator** (Ctrl+N), right-click **Indicators** → **Refresh**, or restart MT5. The indicator appears in the list.', image: '' },
    { title: 'Drag it onto a chart', body: 'Open an **XAUUSD** chart and drag the indicator from the Navigator onto it (or double-click its name).', image: '' },
    { title: 'Confirm the settings', body: 'The settings window opens: keep the defaults the first time and press **OK**. Zones are drawn within a few seconds. To change them later, right-click the chart → **Indicators List**.', image: '' },
  ],
  guide: `## Recommended timeframes
- **D1**: the big picture and multi-week zones.
- **H1 – H4**: the main zones for planning intraday and weekly trades.
- **M15 – M30**: watch how price reacts at a zone to time an entry.

Start on the higher timeframe, then move down.

## Reading the zones
- **Supply zones** usually sit above price. When price rises into one, selling pressure may appear.
- **Demand zones** usually sit below price. When price falls into one, buying may appear.
- **Higher-timeframe** zones usually matter more than lower-timeframe ones.
- **Fresh, untested** zones tend to react more clearly than zones price has crossed many times.
- When price **breaks cleanly** through a zone, the zone may flip roles (supply becomes demand and vice versa).

## Tips
- Wait for a **confirmation candle** at the zone (rejection candle, reversal pattern) rather than entering on the first touch.
- Put the **stop loss** beyond the zone edge and size the trade by % risk with the [position size calculator](/en/tools/position-size-calculator).
- Be careful around high-impact news (CPI, NFP, FOMC): gold can sweep through zones quickly.
- Prefer buying at demand in an uptrend and selling at supply in a downtrend.
- Practise on a **demo account** before trading real money.`,
  faq: [
    { q: 'Does it run in MT4?', a: 'No. The `.ex5` file only runs in **MetaTrader 5**. MT4 uses a different file type (`.ex4`).' },
    { q: 'Can I use it on a Mac or a VPS?', a: 'Yes, as long as that machine runs **MetaTrader 5**. On a Mac, use the macOS build of MT5 (it also has **File → Open Data Folder**). On a Windows VPS, install it as on a PC. The MT5 phone apps do **not** support custom indicators.' },
    { q: 'My antivirus blocked or removed the file', a: 'An `.ex5` file is a compiled MT5 indicator, not a standalone program. Some browsers or antivirus tools flag unknown files by mistake: choose **Keep**, or add the MQL5 folder to the exceptions. Compare the SHA-256 on this page to be sure it is the BackComTrader file.' },
    { q: 'Do I need to turn on Algo Trading?', a: 'No. **Algo Trading** is only needed for EAs (robots that place trades). An indicator only draws on the chart, so it works with that button off.' },
    { q: 'I cannot see it in the Navigator', a: 'Check that the file is in **MQL5 → Indicators** of the MT5 installation you have open (each one has its own data folder), then press **Refresh** or restart MT5.' },
    { q: 'Does it place trades?', a: 'No. It only draws price zones for reference; every trading decision is yours.' },
    { q: 'How do I update to a new version?', a: 'Download the new version here, overwrite the old file in **MQL5 → Indicators**, then refresh the Navigator. Charts use the new version once you attach it again.' },
  ],
  disclaimer: '**Risk warning.** CFD, gold and currency trading is leveraged and you can lose some or all of your capital. This indicator is an analysis aid only, **does not guarantee profit** and is not investment advice. Past results do not guarantee future results. Try it on a demo account and only trade money you can afford to lose.',
};


// Second item (owner 2026-12-05): COMBO Scalping H1 by Nam Anh Investor. Version 1.01 read from the file header.
const STEPS_VI = (file) => [
  { title: 'Tải file chỉ báo', body: `Bấm **Tải miễn phí (.ex5)** trên trang này để tải file \`${file}\`. Đối chiếu mã **SHA-256** bên cạnh nút tải nếu muốn chắc chắn file nguyên vẹn.`, image: '' },
  { title: 'Mở thư mục dữ liệu của MT5', body: 'Mở MetaTrader 5, vào menu **File → Open Data Folder** (Tệp → Mở thư mục dữ liệu).', image: '' },
  { title: 'Dán file vào MQL5 → Indicators', body: 'Trong thư mục vừa mở, vào **MQL5** rồi **Indicators**, dán (paste) file `.ex5` vào đây.', image: '' },
  { title: 'Làm mới Navigator', body: 'Quay lại MT5, mở **Navigator** (Ctrl+N), bấm chuột phải vào **Indicators** → **Refresh**, hoặc tắt và mở lại MT5.', image: '' },
  { title: 'Gắn lên biểu đồ XAUUSD H1', body: 'Mở biểu đồ **XAUUSD**, chọn khung **H1**, rồi kéo chỉ báo từ Navigator thả vào biểu đồ (hoặc bấm đúp vào tên chỉ báo).', image: '' },
  { title: 'Xác nhận cài đặt', body: 'Lần đầu cứ giữ thiết lập mặc định và bấm **OK**. Muốn chỉnh lại, bấm chuột phải trên biểu đồ → **Indicators List**.', image: '' },
];
const STEPS_EN = (file) => [
  { title: 'Download the file', body: `Press **Free download (.ex5)** on this page to get \`${file}\`. Compare the **SHA-256** next to the button if you want to be sure the file is intact.`, image: '' },
  { title: 'Open the MT5 data folder', body: 'Open MetaTrader 5 and choose **File → Open Data Folder**.', image: '' },
  { title: 'Paste into MQL5 → Indicators', body: 'In that folder open **MQL5**, then **Indicators**, and paste the `.ex5` file there.', image: '' },
  { title: 'Refresh the Navigator', body: 'Back in MT5, open the **Navigator** (Ctrl+N), right-click **Indicators** → **Refresh**, or restart MT5.', image: '' },
  { title: 'Attach it to XAUUSD H1', body: 'Open an **XAUUSD** chart, switch to **H1**, then drag the indicator from the Navigator onto the chart (or double-click its name).', image: '' },
  { title: 'Confirm the settings', body: 'Keep the defaults the first time and press **OK**. To change them later, right-click the chart → **Indicators List**.', image: '' },
];
const COMMON_FAQ_VI = VI.faq.filter((f) => !/tự vào lệnh|Cập nhật/.test(f.q));
const COMMON_FAQ_EN = EN.faq.filter((f) => !/place trades|update/.test(f.q));

const COMBO_VI = {
  summary: 'Một chỉ báo MT5 giúp bạn đọc nhanh xu hướng, vùng kháng cự và hỗ trợ của vàng XAUUSD ngay trên biểu đồ, thiết kế cho phong cách lướt sóng (scalping) khung H1.',
  features: [
    'Xác định xu hướng, kháng cự và hỗ trợ bằng 1 chỉ báo',
    'Thiết kế cho lướt sóng vàng XAUUSD khung H1',
    'Gọn biểu đồ: không cần chồng nhiều chỉ báo',
    'Chạy trên MetaTrader 5 (Windows, Mac hoặc VPS có MT5)',
    'Miễn phí cho thành viên BackComTrader',
  ],
  about: `**COMBO Scalping H1** là chỉ báo cho MetaTrader 5 do **Nam Anh Investor** phát triển, gộp những thông tin trader vàng cần nhất vào một chỉ báo: **xu hướng hiện tại**, các mức **kháng cự** phía trên và **hỗ trợ** phía dưới giá.

Thay vì phải gắn nhiều chỉ báo khác nhau, bạn có một bức tranh gọn gàng trên khung **H1** để lên kế hoạch lướt sóng XAUUSD: đi theo xu hướng, canh vào lệnh gần hỗ trợ hoặc kháng cự và đặt cắt lỗ hợp lý.

> Chỉ báo là công cụ hỗ trợ phân tích, không phải tín hiệu mua bán tự động. Xem video hướng dẫn phía trên để biết cách tác giả sử dụng.`,
  steps: STEPS_VI('COMBO_ScalpingH1_NamAnhInvestor.ex5'),
  guide: `## Khung thời gian khuyến nghị
- **H1**: khung chính của chỉ báo, dùng để xác định xu hướng và các mức kháng cự, hỗ trợ.
- **H4 – D1**: xem thêm bức tranh lớn trước khi giao dịch.
- **M15**: có thể dùng để canh điểm vào chi tiết hơn khi giá chạm mức quan trọng của H1.

## Cách đọc chỉ báo
- **Xu hướng**: ưu tiên giao dịch cùng chiều xu hướng chỉ báo đang thể hiện; hạn chế bắt đỉnh, bắt đáy ngược xu hướng.
- **Kháng cự** (phía trên giá): nơi giá dễ chững lại hoặc quay đầu khi đi lên.
- **Hỗ trợ** (phía dưới giá): nơi giá dễ được đỡ khi giảm xuống.
- Khi giá **phá vỡ dứt khoát** một mức, mức đó có thể đổi vai trò (kháng cự thành hỗ trợ và ngược lại).

## Mẹo lướt sóng an toàn
- Chờ **nến xác nhận** tại mức hỗ trợ hoặc kháng cự rồi mới vào lệnh.
- Luôn đặt **cắt lỗ** và tính khối lượng theo % rủi ro với [công cụ tính khối lượng lệnh](/vi/tools/position-size-calculator).
- Tránh vào lệnh sát giờ tin mạnh (CPI, NFP, FOMC) vì vàng biến động rất nhanh.
- Lướt sóng cần kỷ luật: đặt giới hạn số lệnh và mức lỗ tối đa mỗi ngày.
- Luyện tập trên **tài khoản demo** trước khi dùng tiền thật.`,
  faq: [
    ...COMMON_FAQ_VI,
    { q: 'Có dùng được cho cặp tiền khác ngoài vàng không?', a: 'Chỉ báo được thiết kế và giới thiệu cho **XAUUSD khung H1**. Bạn vẫn có thể gắn lên mã khác để tham khảo, nhưng hãy kiểm tra kỹ trên tài khoản demo trước.' },
    { q: 'Chỉ báo có tự vào lệnh không?', a: 'Không. Chỉ báo chỉ hiển thị xu hướng và các mức giá để bạn tham khảo; mọi quyết định giao dịch do bạn tự thực hiện.' },
  ],
  disclaimer: VI.disclaimer,
};
const COMBO_EN = {
  summary: 'One MT5 indicator that shows gold\'s (XAUUSD) trend, resistance and support right on the chart, built for H1 scalping.',
  features: [
    'Trend, resistance and support from a single indicator',
    'Built for scalping gold (XAUUSD) on H1',
    'A clean chart: no stack of indicators needed',
    'Runs in MetaTrader 5 (Windows, Mac or a VPS with MT5)',
    'Free for BackComTrader members',
  ],
  about: `**COMBO Scalping H1** is a MetaTrader 5 indicator made by **Nam Anh Investor**. It brings what a gold trader needs most into one indicator: the **current trend**, **resistance** levels above price and **support** below.

Instead of attaching several indicators, you get one clean picture on **H1** to plan XAUUSD scalps: follow the trend, time entries near support or resistance and place a sensible stop.

> The indicator is an analysis aid, not an automatic buy or sell signal. Watch the video guide above to see how the author uses it.`,
  steps: STEPS_EN('COMBO_ScalpingH1_NamAnhInvestor.ex5'),
  guide: `## Recommended timeframes
- **H1**: the indicator's main timeframe for the trend and the resistance and support levels.
- **H4 – D1**: check the bigger picture before trading.
- **M15**: optional, to fine-tune entries when price reaches a key H1 level.

## Reading the indicator
- **Trend**: prefer trades in the direction the indicator shows; avoid picking tops and bottoms against it.
- **Resistance** (above price): where a rise tends to stall or turn.
- **Support** (below price): where a fall tends to find buyers.
- When price **breaks cleanly** through a level, the level may flip roles (resistance becomes support and vice versa).

## Safer scalping tips
- Wait for a **confirmation candle** at support or resistance before entering.
- Always use a **stop loss** and size the trade by % risk with the [position size calculator](/en/tools/position-size-calculator).
- Avoid entries right before high-impact news (CPI, NFP, FOMC): gold moves very fast.
- Scalping needs discipline: cap the number of trades and the maximum daily loss.
- Practise on a **demo account** before trading real money.`,
  faq: [
    ...COMMON_FAQ_EN,
    { q: 'Can I use it on pairs other than gold?', a: 'It is designed and presented for **XAUUSD on H1**. You can attach it to other symbols for reference, but test carefully on a demo account first.' },
    { q: 'Does it place trades?', a: 'No. It only shows the trend and price levels for reference; every trading decision is yours.' },
  ],
  disclaimer: EN.disclaimer,
};

export const INDICATOR_SEEDS = [{
  slug: 'supply-demand-xauusd',
  name: 'Supply Demand XAUUSD: Chỉ Báo Tự Vẽ Vùng Cung Cầu Đa Khung',
  name_en: 'Supply Demand XAUUSD: Multi-Timeframe Supply & Demand Zones',
  short_name: 'Supper Supply Demand – Nam Anh Investor',
  author: 'Nam Anh Investor',
  platform: 'MT5',
  symbol: 'XAUUSD',
  tags: ['XAUUSD', 'Supply & Demand', 'Multi-timeframe'],
  youtube_id: 'elxqRZanh4I', // checked with YouTube oEmbed 2026-12-05: "elxqRZanh4l" (lower-case L) does not exist
  featured: true,
  sort_order: 0,
  visibility: 'all',
  content_vi: VI,
  content_en: EN,
  file: {
    name: 'Supper_Supplydemand_Nam_Anh_Investor.ex5',
    version: '3.42',
    sha256: 'ffee8019f4340859e6b8127e41a7e0000caef276319cf86077ef6a741c350883',
    size: 25924,
    notes: 'Bản nâng cấp',
    notes_en: 'Upgraded build',
  },
}, {
  slug: 'combo-scalping-h1-xauusd',
  name: 'Cách Xác Định Xu Hướng, Kháng Cự, Hỗ Trợ Bằng 1 Chỉ Báo | Giao Dịch Vàng',
  name_en: 'Find Trend, Resistance and Support with One Indicator | Gold Trading',
  short_name: 'COMBO Scalping H1',
  author: 'Nam Anh Investor',
  platform: 'MT5',
  symbol: 'XAUUSD',
  tags: ['XAUUSD', 'COMBO Scalping H1', 'Trend · S/R'],
  youtube_id: 'KNOyneeaOdc', // https://youtu.be/KNOyneeaOdc (tracking ?si= dropped), checked with YouTube oEmbed 2026-12-05
  featured: false,
  sort_order: 1,
  visibility: 'all',
  content_vi: COMBO_VI,
  content_en: COMBO_EN,
  file: {
    name: 'COMBO_ScalpingH1_NamAnhInvestor.ex5',
    version: '1.01',
    sha256: 'f69c5c96191332073730fb557bdcac3bc91937fb96e786bc1a75e6af6e4a5926',
    size: 52062,
    notes: 'Bản phát hành đầu tiên trên BackComTrader',
    notes_en: 'First release on BackComTrader',
  },
}];
