// T6-chart-app — BackComTrader trading chart: /vi/tools/chart and /en/tools/chart (?sym=XAUUSD&tf=1m, one-shot deep link)
// Shell HTML only; everything interactive lives in assets/js/pages/chart*.js on top of vendored lightweight-charts 5.2.
import { applySeo, softwareApplication } from '../../lib/seo.mjs';
import { EXTRA } from './_extra-i18n.mjs';
import { hubBar, hubHost } from './_hub.mjs';

const TOOL_VI = {
  cursor: 'Con trỏ', tline: 'Đường xu hướng', ray: 'Tia', extline: 'Đường kéo dài', hray: 'Tia ngang', hline: 'Đường ngang', vline: 'Đường dọc', crossline: 'Đường chữ thập',
  arrow: 'Mũi tên', infoline: 'Đường thông tin', channel: 'Kênh song song', linreg: 'Kênh hồi quy', avwap: 'VWAP neo', path: 'Đường dẫn', rect: 'Hình chữ nhật', ellipse: 'Hình elip',
  triangle: 'Tam giác', range: 'Vùng giá & thời gian', arrowup: 'Mũi tên lên', arrowdown: 'Mũi tên xuống', fib: 'Fibonacci thoái lui', fibext: 'Fibonacci mở rộng theo xu hướng',
  fibfan: 'Quạt Fibonacci', fibtime: 'Vùng thời gian Fibonacci', fibchannel: 'Kênh Fibonacci', pitchfork: 'Pitchfork (Andrews)', schiff: 'Pitchfork Schiff', modschiff: 'Pitchfork Schiff cải tiến',
  insidefork: 'Pitchfork trong', gannfan: 'Quạt Gann', gannbox: 'Hộp Gann', xabcd: 'Mô hình XABCD', abcd: 'Mô hình ABCD', hns: 'Vai – đầu – vai', elliott: 'Sóng Elliott (12345)',
  elliottabc: 'Sóng điều chỉnh (ABC)', text: 'Ghi chú', callout: 'Chú thích', pricelabel: 'Nhãn giá', brush: 'Bút vẽ tự do', vprofile: 'Hồ sơ khối lượng (vùng cố định)',
  long: 'Vị thế mua (Long)', short: 'Vị thế bán (Short)', measure: 'Thước đo', alert: 'Cảnh báo giá',
};
const TOOL_EN = {
  cursor: 'Cursor', tline: 'Trend line', ray: 'Ray', extline: 'Extended line', hray: 'Horizontal ray', hline: 'Horizontal line', vline: 'Vertical line', crossline: 'Cross line',
  arrow: 'Arrow', infoline: 'Info line', channel: 'Parallel channel', linreg: 'Regression channel', avwap: 'Anchored VWAP', path: 'Path', rect: 'Rectangle', ellipse: 'Ellipse',
  triangle: 'Triangle', range: 'Price & date range', arrowup: 'Arrow up', arrowdown: 'Arrow down', fib: 'Fib retracement', fibext: 'Trend-based fib extension',
  fibfan: 'Fib speed fan', fibtime: 'Fib time zones', fibchannel: 'Fib channel', pitchfork: 'Pitchfork (Andrews)', schiff: 'Schiff pitchfork', modschiff: 'Modified Schiff pitchfork',
  insidefork: 'Inside pitchfork', gannfan: 'Gann fan', gannbox: 'Gann box', xabcd: 'XABCD pattern', abcd: 'ABCD pattern', hns: 'Head and shoulders', elliott: 'Elliott impulse (12345)',
  elliottabc: 'Elliott correction (ABC)', text: 'Text note', callout: 'Callout', pricelabel: 'Price label', brush: 'Brush', vprofile: 'Fixed range volume profile',
  long: 'Long position', short: 'Short position', measure: 'Measure', alert: 'Price alert',
};
const pre = (o, p) => Object.fromEntries(Object.entries(o).map(([k, v]) => [p + k, v]));

const I18N = {
  vi: {
    title: 'Biểu đồ giao dịch XAUUSD, Forex, Crypto trực tuyến | BackComTrader',
    description: 'Biểu đồ giá realtime miễn phí: vàng XAUUSD, Forex, chỉ số, crypto. 11 kiểu nến (Renko, P&F, Kagi, Line Break), hơn 60 chỉ báo, 45 công cụ vẽ, cảnh báo giá, bố cục nhiều biểu đồ.',
    h1: 'Biểu đồ giao dịch BackComTrader',
    about: 'Biểu đồ giá trực tuyến miễn phí cho vàng XAUUSD, Forex, chỉ số và crypto. Dữ liệu công khai: Hyperliquid (mọi hợp đồng vĩnh cửu, kể cả xyz cho vàng, bạc, dầu, Forex, chỉ số), Binance (crypto) và máy chủ BackComTrader cho cổ phiếu Việt Nam (HOSE, HNX, UPCOM), cổ phiếu Mỹ, hợp đồng tương lai CME, Forex và chuỗi vĩ mô. Có nến Nhật, Heikin Ashi, Renko, Point & Figure, Kagi, Line Break; chỉ báo xu hướng, dao động, kênh, biến động, khối lượng, cấu trúc giá (ZigZag, SMC, Pivot) và trạng thái thị trường; công cụ vẽ Fibonacci, Pitchfork, Gann, mô hình hài hòa; cảnh báo giá; tối đa 16 biểu đồ đồng bộ.',
    wlDefault: 'Danh sách 1', wlDefaultBase: 'Danh sách',
    symbol: 'Mã giao dịch', searchSymbol: 'Tìm mã… (XAUUSD, HPG, AAPL, BTC, vàng)', all: 'Tất cả', allSrc: 'Mọi nguồn', crypto: 'Crypto', forex: 'Forex', commodity: 'Hàng hóa', index: 'Chỉ số', stock: 'Cổ phiếu', macro: 'Vĩ mô', ratio: 'Tỷ lệ', srcMacro: 'Vĩ mô',
    timeframe: 'Khung thời gian', moreTf: 'Khung khác · ghim yêu thích', gMINUTES: 'Phút', gHOURS: 'Giờ', gDAYS: 'Ngày', gWEEKS: 'Tuần', gMONTHS: 'Tháng', addTf: 'Thêm:', add: 'Thêm',
    tfDisabled: 'Mã này không có khung {tf}', tfFallback: 'Mã này không có khung {tf} — đã chuyển khung', badTf: 'Khung thời gian không hợp lệ (vd 7h, 90m, 2d)',
    chartType: 'Kiểu biểu đồ', t_candles: 'Nến', t_ha: 'Heikin Ashi', t_hollow: 'Nến rỗng', t_bars: 'Thanh (OHLC)', t_line: 'Đường (giá đóng)', t_area: 'Vùng', t_baseline: 'Đường cơ sở',
    t_renko: 'Renko', t_pnf: 'Point & Figure', t_kagi: 'Kagi', t_linebreak: 'Line Break', ts_candles: 'Nến', ts_ha: 'HA', ts_hollow: 'Hollow', ts_bars: 'Bar', ts_line: 'Line', ts_area: 'Area', ts_baseline: 'Base', ts_renko: 'Renko', ts_pnf: 'P&F', ts_kagi: 'Kagi', ts_linebreak: 'LB',
    layout: 'Bố cục', sync: 'Đồng bộ trong bố cục', syncSym: 'Mã', syncInt: 'Khung thời gian', syncCross: 'Con trỏ chữ thập', syncTime: 'Thời gian (vùng xem)', syncDraw: 'Hình vẽ', mobilePanes: 'Số biểu đồ trên mobile', maximize: 'Phóng to / thu nhỏ biểu đồ này',
    indicators: 'Chỉ báo', searchInd: 'Tìm chỉ báo…', tabInd: 'Chỉ báo', tabStruct: 'Cấu trúc', tabRegime: 'Trạng thái', tabActive: 'Đang bật', noActive: 'Chưa bật chỉ báo nào.', hideAllInds: 'Ẩn tất cả chỉ báo', showAllInds: 'Hiện lại tất cả chỉ báo',
    cat_trend: 'Xu hướng & MA', cat_osc: 'Dao động', cat_band: 'Kênh & dải', cat_vol: 'Biến động', cat_volume: 'Khối lượng', cat_structure: 'Cấu trúc giá', cat_regime: 'Trạng thái / Regime',
    settings: 'Cài đặt', remove: 'Gỡ', hide: 'Ẩn', show: 'Hiện', inputs: 'Thông số', style: 'Kiểu', visibility: 'Hiển thị theo khung', noInputs: 'Chỉ báo này không có thông số.', bgOpacity: 'Độ đậm nền (%)', lastValue: 'Nhãn giá trị cuối trên trục',
    apply: 'Áp dụng', cancel: 'Hủy', reset: 'Mặc định', close: 'Đóng', ok: 'OK', save: 'Lưu', edit: 'Sửa', delete: 'Xóa', copy: 'Sao chép', clone: 'Nhân bản',
    o_close: 'Đóng cửa', o_open: 'Mở cửa', o_high: 'Cao nhất', o_low: 'Thấp nhất', o_session: 'Phiên (ngày)', o_week: 'Tuần', o_month: 'Tháng', o_nbars: 'N nến gần nhất', o_overlay: 'Trong biểu đồ giá', o_pane: 'Khung riêng',
    screenshot: 'Ảnh', download: 'Tải ảnh PNG', copyImg: 'Sao chép ảnh', openImg: 'Mở ảnh trong tab mới', copied: 'Đã sao chép', saved: 'Đã lưu', shotFail: 'Không chụp được ảnh biểu đồ.',
    rebate: 'Hoàn phí khi giao dịch', rebateLong: 'Nhận hoàn phí cho mỗi lệnh khi mở tài khoản sàn qua BackComTrader.', rebateCta: 'Xem sàn hoàn phí',
    theme: 'Giao diện sáng/tối', fullscreen: 'Toàn màn hình', watchlist: 'Danh sách theo dõi', addSymbol: 'Thêm mã', undoT: 'Hoàn tác', redoT: 'Làm lại', help: 'Phím tắt', nothingUndo: 'Không có gì để hoàn tác', nothingRedo: 'Không có gì để làm lại',
    uDraw: 'hình vẽ', uSym: 'đổi mã', uTf: 'đổi khung', uType: 'đổi kiểu biểu đồ', uLayout: 'đổi bố cục', uFav: 'khung yêu thích', uSync: 'đồng bộ', uWl: 'danh sách theo dõi', uAddInd: 'thêm chỉ báo', uRemoveInd: 'gỡ chỉ báo', uSettings: 'đổi cài đặt',
    draw: 'Vẽ', more: 'Khác', g_lines: 'Đường', g_shapes: 'Hình', g_fib: 'Fibonacci', g_fork: 'Pitchfork', g_gann: 'Gann', g_patterns: 'Mô hình', g_text: 'Chữ & nhãn', g_position: 'Vị thế',
    favBar: 'Thanh công cụ yêu thích', favPick: 'Chọn công cụ yêu thích', dragMove: 'Kéo để di chuyển', magnet: 'Nam châm — bám O/H/L/C (giữ Ctrl để đảo)', hideDraw: 'Ẩn/hiện hình vẽ', hideInds: 'Ẩn/hiện chỉ báo', hideAlerts: 'Ẩn/hiện đường cảnh báo', lockAlerts: 'Khóa đường cảnh báo', lockDraw: 'Khóa tất cả hình vẽ', clearDraw: 'Xóa tất cả hình vẽ',
    clearConfirm: 'Xóa tất cả hình vẽ của biểu đồ này?', bars: 'nến', lineStyle: 'Kiểu nét', editDraw: 'Sửa hình', lockOne: 'Khóa hình này', unlock: 'Mở khóa', lockedDraw: 'Hình đang khóa 🔒 — mở khóa trong Sửa… trước',
    pathHint: 'Đường dẫn: bấm/chạm để thêm điểm; bấm đúp hoặc Enter để kết thúc. Esc để hủy.', textPrompt: 'Nội dung ghi chú', editDrawing: 'Sửa hình vẽ', color: 'Màu', width: 'Độ dày', solid: 'Liền', dashed: 'Đứt', dotted: 'Chấm',
    fibLevels: 'Các mức Fibonacci', fibAdd: 'Thêm mức', fibShow: 'Hiện mức này', fibValue: 'Giá trị mức',
    variant: 'Biến thể', v_andrews: 'Andrews', v_schiff: 'Schiff', v_modschiff: 'Schiff cải tiến', v_inside: 'Trong', text: 'Chữ', fontSize: 'Cỡ chữ', extendRight: 'Kéo dài sang phải', extendLeft: 'Kéo dài sang trái', showInfo: 'Hiện thông tin (Δ giá, %, số nến)', fill: 'Tô nền', bringFront: 'Đưa lên trên',
    loading: 'Đang tải dữ liệu…', loadFail: 'Không tải được dữ liệu. Thử lại sau.', retry: 'Thử lại', noSymbol: 'Không có mã này',
    source: 'Nguồn dữ liệu', live: 'Realtime', delayed: 'Theo ngày', proxy: 'Giá thay thế', realtime: 'Về hiện tại', range24: 'Biên 24h', vol24: 'KL 24h',
    chartSettings: 'Cài đặt biểu đồ', themeTab: '🎨 Giao diện', candlesTab: '🕯️ Nến & màu', scaleTab: '📐 Thang & lưới', otherTab: '⚙️ Khác',
    presetSite: 'Theo giao diện trang', presetDark: 'Tối · Xanh/Đỏ', presetDarkMono: 'Tối · Đơn sắc', presetLight: 'Sáng · Xanh/Đỏ', presetLightMono: 'Sáng · Đơn sắc', saveTheme: 'Lưu giao diện hiện tại…', themeName: 'Tên giao diện', setDefault: 'Đặt làm mặc định', defaultSaved: 'Đã lưu làm mặc định cho biểu đồ mới',
    background: 'Màu nền', textColor: 'Màu chữ', upColor: 'Màu nến tăng', downColor: 'Màu nến giảm', border: 'Viền thân nến', borderUp: 'Viền nến tăng', borderDown: 'Viền nến giảm', wick: 'Râu nến', wickUp: 'Râu nến tăng', wickDown: 'Râu nến giảm',
    boxMode: 'Kích thước hộp (Renko, P&F, Kagi)', boxAtr: 'Tự động — ATR(14)', boxPct: '% giá', boxAbs: 'Giá trị cố định', boxValue: 'Giá trị hộp', pnfRev: 'Số hộp đảo chiều (P&F)', lbLines: 'Số đường (Line Break)',
    scale: 'Thang giá', scaleNormal: 'Thường', scaleLog: 'Logarit', scalePct: 'Phần trăm', scaleIdx: 'Chỉ số về 100', gridColor: 'Màu lưới', scaleBorder: 'Viền thang giá', gridV: 'Lưới dọc', gridH: 'Lưới ngang', invert: 'Đảo ngược thang giá',
    volumeBars: 'Cột khối lượng', indLegend: 'Chú giải chỉ báo', lastLine: 'Đường giá cuối', countdown: 'Đếm ngược nến', watermark: 'Watermark tên mã', wmOpacity: 'Độ mờ watermark', follow: 'Tự cuộn theo nến mới', closedOnly: 'Chỉ nến đã đóng',
    crosshair: 'Con trỏ chữ thập', crossNormal: 'Tự do', crossMagnet: 'Bám giá đóng', crossOhlc: 'Bám O/H/L/C', timezone: 'Múi giờ', tzLocal: 'Giờ máy', resetView: 'Đặt lại khung nhìn', applyAll: 'Áp cho mọi biểu đồ', appliedAll: 'Đã áp cho mọi biểu đồ',
    alerts: 'Cảnh báo giá', addAlert: 'Tạo cảnh báo', alertCond: 'Điều kiện', alertPrice: 'Mức giá', alertNote: 'Ghi chú', alertRepeat: 'Lặp lại mỗi lần chạm (không tắt sau khi kêu)', alertList: 'Cảnh báo đã tạo', noAlerts: 'Chưa có cảnh báo nào.', alertLog: 'Đã kích hoạt gần đây', alertTest: 'Thử âm thanh & thông báo',
    cond_cross: 'cắt qua', cond_up: 'vượt lên', cond_down: 'giảm xuống', alertFired: 'Cảnh báo giá', alertCreated: 'Đã tạo cảnh báo {sym} tại {p}', alertMoved: 'Đã dời cảnh báo tới', badAlert: 'Mã hoặc mức giá không hợp lệ', firedN: 'đã kêu {n} lần', pause: 'Tạm dừng', resume: 'Bật lại',
    notifDenied: 'Trình duyệt đang chặn thông báo; cảnh báo vẫn hiện trên trang và phát âm thanh.',
    wlManage: 'Quản lý danh sách theo dõi', rename: 'Đổi tên', deleteList: 'Xóa danh sách', deleteListQ: 'Xóa danh sách này?', newList: 'Tạo danh sách mới', bulkImport: 'Nhập nhiều mã (dán danh sách)', bulkHint: 'XAUUSD, EURUSD, BTC…', importBtn: 'Nhập', imported: 'Đã thêm {n} mã',
    fullName: 'Tên đầy đủ', groups: 'Nhóm', wlEmpty: 'Danh sách trống — bấm + để thêm mã.', clearFlag: 'Bỏ cờ', addSection: 'Thêm nhóm phía trên', renameSection: 'Đổi tên nhóm', removeSection: 'Xóa nhóm', sectionName: 'Tên nhóm',
    ratioMode: 'Tỷ lệ', ratioHint1: 'Chọn tài sản 1 (tử số)…', ratioHint2: 'Tử số: {a} — chọn tài sản 2 (mẫu số)…', notFound: 'Không tìm thấy',
    mtf: 'Đa khung', mtf_up: 'Tăng', mtf_down: 'Giảm', mtf_side: 'Đi ngang', mtf_neutral: 'Chưa đủ dữ liệu', mtfNote: 'EMA20/EMA50 trên dữ liệu của chính biểu đồ',
    shortcuts: 'Phím tắt bàn phím', mWl: 'Danh sách', mShot: 'Ảnh', mRebate: 'Hoàn phí', mAlerts: 'Cảnh báo', chart: 'Biểu đồ',
    attribution: 'Biểu đồ dùng TradingView Lightweight Charts™', disclaimer: 'Dữ liệu chỉ mang tính tham khảo, không phải lời khuyên đầu tư.',
    keys: [['Gõ chữ cái', 'Tìm mã giao dịch'], ['Gõ số (vd 5, 1h, 7h) + Enter', 'Đổi khung thời gian'], ['↑ ↓, Space / Shift+Space', 'Mã kế tiếp / trước trong danh sách'], ['← →', 'Khung yêu thích trước / sau'],
      ['/', 'Mở chỉ báo'], ['Alt+T / R / H / V', 'Xu hướng / Tia / Ngang / Dọc'], ['Alt+B / F / X', 'Hình chữ nhật / Fibonacci / Ghi chú'], ['Alt+M, Shift + kéo', 'Thước đo'], ['Alt+L / Alt+S', 'Vị thế Long / Short'],
      ['Alt+A', 'Cảnh báo giá'], ['Alt+I', 'Đảo ngược thang giá'], ['Shift+I / D / A', 'Ẩn/hiện chỉ báo / hình vẽ / cảnh báo'], ['Enter', 'Kết thúc đường dẫn nhiều điểm'], ['Esc', 'Hủy / bỏ chọn'],
      ['Delete, Backspace', 'Xóa hình đang chọn'], ['Ctrl+C / Ctrl+V', 'Sao chép / dán hình vẽ'], ['Ctrl+Z, Ctrl+Y', 'Hoàn tác / làm lại'], ['Ctrl (giữ)', 'Đảo nam châm khi vẽ'], ['Alt + bấm', 'Chọn lần lượt các hình chồng nhau'],
      ['+ −, Home', 'Phóng to/thu nhỏ, về hiện tại'], ['Shift+F', 'Toàn màn hình'], ['Alt+P', 'Chụp ảnh biểu đồ'], ['Alt+W', 'Ẩn/hiện danh sách theo dõi'], ['?', 'Bảng phím tắt']],
    ...pre(TOOL_VI, 'tool_'),
    ...EXTRA.vi,
  },
  en: {
    title: 'Live XAUUSD, Forex & Crypto Trading Chart | BackComTrader',
    description: 'Free real-time price chart: gold XAUUSD, forex, indices and crypto. 11 chart types (Renko, P&F, Kagi, Line Break), 60+ indicators, 45 drawing tools, price alerts and multi-chart layouts.',
    h1: 'BackComTrader trading chart',
    about: 'A free online price chart for gold XAUUSD, forex, indices and crypto. Public data: Hyperliquid (every perpetual, including xyz for gold, silver, oil, forex and indices), Binance (crypto) and the BackComTrader relay for Vietnam stocks (HOSE, HNX, UPCOM), US stocks, CME futures, forex and macro series. Candles, Heikin Ashi, Renko, Point & Figure, Kagi and Line Break; trend, oscillator, channel, volatility, volume, price-structure (ZigZag, SMC, pivots) and regime indicators; Fibonacci, pitchfork, Gann and harmonic drawing tools; price alerts; up to 16 synced charts.',
    wlDefault: 'Watchlist 1', wlDefaultBase: 'Watchlist',
    symbol: 'Symbol', searchSymbol: 'Search symbol… (XAUUSD, HPG, AAPL, BTC, gold)', all: 'All', allSrc: 'All sources', crypto: 'Crypto', forex: 'Forex', commodity: 'Commodities', index: 'Indices', stock: 'Stocks', macro: 'Macro', ratio: 'Ratio', srcMacro: 'Macro',
    timeframe: 'Timeframe', moreTf: 'More timeframes · pin favourites', gMINUTES: 'Minutes', gHOURS: 'Hours', gDAYS: 'Days', gWEEKS: 'Weeks', gMONTHS: 'Months', addTf: 'Add:', add: 'Add',
    tfDisabled: 'This symbol has no {tf} timeframe', tfFallback: 'No {tf} data for this symbol — switched timeframe', badTf: 'Invalid timeframe (e.g. 7h, 90m, 2d)',
    chartType: 'Chart type', t_candles: 'Candles', t_ha: 'Heikin Ashi', t_hollow: 'Hollow candles', t_bars: 'Bars (OHLC)', t_line: 'Line (close)', t_area: 'Area', t_baseline: 'Baseline',
    t_renko: 'Renko', t_pnf: 'Point & Figure', t_kagi: 'Kagi', t_linebreak: 'Line Break', ts_candles: 'Candles', ts_ha: 'HA', ts_hollow: 'Hollow', ts_bars: 'Bar', ts_line: 'Line', ts_area: 'Area', ts_baseline: 'Base', ts_renko: 'Renko', ts_pnf: 'P&F', ts_kagi: 'Kagi', ts_linebreak: 'LB',
    layout: 'Layout', sync: 'Sync in layout', syncSym: 'Symbol', syncInt: 'Interval', syncCross: 'Crosshair', syncTime: 'Time (visible range)', syncDraw: 'Drawings', mobilePanes: 'Charts on mobile', maximize: 'Maximize / restore this chart',
    indicators: 'Indicators', searchInd: 'Search indicators…', tabInd: 'Indicators', tabStruct: 'Structure', tabRegime: 'Regime', tabActive: 'Active', noActive: 'No indicators yet.', hideAllInds: 'Hide all indicators', showAllInds: 'Show all indicators',
    cat_trend: 'Trend & MA', cat_osc: 'Oscillators', cat_band: 'Bands & channels', cat_vol: 'Volatility', cat_volume: 'Volume', cat_structure: 'Price structure', cat_regime: 'Regime',
    settings: 'Settings', remove: 'Remove', hide: 'Hide', show: 'Show', inputs: 'Inputs', style: 'Style', visibility: 'Visibility', noInputs: 'This indicator has no inputs.', bgOpacity: 'Background opacity (%)', lastValue: 'Last value label on the axis',
    apply: 'Apply', cancel: 'Cancel', reset: 'Defaults', close: 'Close', ok: 'OK', save: 'Save', edit: 'Edit', delete: 'Delete', copy: 'Copy', clone: 'Clone',
    o_close: 'Close', o_open: 'Open', o_high: 'High', o_low: 'Low', o_session: 'Session (day)', o_week: 'Week', o_month: 'Month', o_nbars: 'Last N bars', o_overlay: 'Overlay on price', o_pane: 'Separate pane',
    screenshot: 'Snapshot', download: 'Download PNG', copyImg: 'Copy image', openImg: 'Open image in new tab', copied: 'Copied', saved: 'Saved', shotFail: 'Could not capture the chart.',
    rebate: 'Get rebates when you trade', rebateLong: 'Earn a rebate on every trade when you open your broker account through BackComTrader.', rebateCta: 'See rebate brokers',
    theme: 'Light/dark theme', fullscreen: 'Fullscreen', watchlist: 'Watchlist', addSymbol: 'Add symbol', undoT: 'Undo', redoT: 'Redo', help: 'Shortcuts', nothingUndo: 'Nothing to undo', nothingRedo: 'Nothing to redo',
    uDraw: 'drawing', uSym: 'symbol change', uTf: 'timeframe', uType: 'chart type', uLayout: 'layout', uFav: 'favourite timeframes', uSync: 'sync', uWl: 'watchlist', uAddInd: 'add indicator', uRemoveInd: 'remove indicator', uSettings: 'settings',
    draw: 'Draw', more: 'More', g_lines: 'Lines', g_shapes: 'Shapes', g_fib: 'Fibonacci', g_fork: 'Pitchforks', g_gann: 'Gann', g_patterns: 'Patterns', g_text: 'Text & labels', g_position: 'Positions',
    favBar: 'Favourite tools bar', favPick: 'Choose favourite tools', dragMove: 'Drag to move', magnet: 'Magnet — snap to O/H/L/C (hold Ctrl to invert)', hideDraw: 'Hide/show drawings', hideInds: 'Hide/show indicators', hideAlerts: 'Hide/show alert lines', lockAlerts: 'Lock alert lines', lockDraw: 'Lock all drawings', clearDraw: 'Remove all drawings',
    clearConfirm: 'Remove all drawings on this chart?', bars: 'bars', lineStyle: 'Line style', editDraw: 'Edit drawing', lockOne: 'Lock this drawing', unlock: 'Unlock', lockedDraw: 'Drawing is locked 🔒 — unlock it in Edit… first',
    pathHint: 'Path: click/tap to add points; double-click or Enter to finish. Esc cancels.', textPrompt: 'Note text', editDrawing: 'Edit drawing', color: 'Colour', width: 'Width', solid: 'Solid', dashed: 'Dashed', dotted: 'Dotted',
    fibLevels: 'Fibonacci levels', fibAdd: 'Add level', fibShow: 'Show this level', fibValue: 'Level value',
    variant: 'Variant', v_andrews: 'Andrews', v_schiff: 'Schiff', v_modschiff: 'Modified Schiff', v_inside: 'Inside', text: 'Text', fontSize: 'Font size', extendRight: 'Extend right', extendLeft: 'Extend left', showInfo: 'Show info (Δ price, %, bars)', fill: 'Fill', bringFront: 'Bring to front',
    loading: 'Loading data…', loadFail: 'Could not load data. Please try again.', retry: 'Retry', noSymbol: 'Unknown symbol',
    source: 'Data source', live: 'Real-time', delayed: 'Daily', proxy: 'Proxy price', realtime: 'Go to realtime', range24: '24h range', vol24: '24h volume',
    chartSettings: 'Chart settings', themeTab: '🎨 Theme', candlesTab: '🕯️ Candles & colours', scaleTab: '📐 Scale & grid', otherTab: '⚙️ Other',
    presetSite: 'Follow site theme', presetDark: 'Dark · Green/Red', presetDarkMono: 'Dark · Mono', presetLight: 'Light · Green/Red', presetLightMono: 'Light · Mono', saveTheme: 'Save current theme…', themeName: 'Theme name', setDefault: 'Set as default', defaultSaved: 'Saved as the default for new charts',
    background: 'Background', textColor: 'Text colour', upColor: 'Up candle colour', downColor: 'Down candle colour', border: 'Body border', borderUp: 'Up border', borderDown: 'Down border', wick: 'Wicks', wickUp: 'Up wick', wickDown: 'Down wick',
    boxMode: 'Box size (Renko, P&F, Kagi)', boxAtr: 'Auto — ATR(14)', boxPct: '% of price', boxAbs: 'Fixed value', boxValue: 'Box value', pnfRev: 'Reversal boxes (P&F)', lbLines: 'Lines (Line Break)',
    scale: 'Price scale', scaleNormal: 'Regular', scaleLog: 'Logarithmic', scalePct: 'Percent', scaleIdx: 'Indexed to 100', gridColor: 'Grid colour', scaleBorder: 'Scale border', gridV: 'Vertical grid', gridH: 'Horizontal grid', invert: 'Invert price scale',
    volumeBars: 'Volume bars', indLegend: 'Indicator legend', lastLine: 'Last price line', countdown: 'Bar countdown', watermark: 'Symbol watermark', wmOpacity: 'Watermark opacity', follow: 'Follow new bars', closedOnly: 'Closed bars only',
    crosshair: 'Crosshair', crossNormal: 'Free', crossMagnet: 'Snap to close', crossOhlc: 'Snap to O/H/L/C', timezone: 'Time zone', tzLocal: 'Device', resetView: 'Reset view', applyAll: 'Apply to all charts', appliedAll: 'Applied to all charts',
    alerts: 'Price alerts', addAlert: 'Create alert', alertCond: 'Condition', alertPrice: 'Price', alertNote: 'Note', alertRepeat: 'Repeat on every touch (stay armed)', alertList: 'Your alerts', noAlerts: 'No alerts yet.', alertLog: 'Recently triggered', alertTest: 'Test sound & notification',
    cond_cross: 'crossing', cond_up: 'crossing up', cond_down: 'crossing down', alertFired: 'Price alert', alertCreated: 'Alert created for {sym} at {p}', alertMoved: 'Alert moved to', badAlert: 'Invalid symbol or price', firedN: 'fired {n}×', pause: 'Pause', resume: 'Resume',
    notifDenied: 'Your browser blocks notifications; alerts still show on the page and play a sound.',
    wlManage: 'Manage watchlists', rename: 'Rename', deleteList: 'Delete list', deleteListQ: 'Delete this list?', newList: 'New list', bulkImport: 'Import many symbols (paste a list)', bulkHint: 'XAUUSD, EURUSD, BTC…', importBtn: 'Import', imported: 'Added {n} symbols',
    fullName: 'Full names', groups: 'Groups', wlEmpty: 'Empty list — press + to add symbols.', clearFlag: 'Clear flag', addSection: 'Add group above', renameSection: 'Rename group', removeSection: 'Remove group', sectionName: 'Group name',
    ratioMode: 'Ratio', ratioHint1: 'Pick asset 1 (numerator)…', ratioHint2: 'Numerator: {a} — pick asset 2 (denominator)…', notFound: 'No results',
    mtf: 'Multi-timeframe', mtf_up: 'Uptrend', mtf_down: 'Downtrend', mtf_side: 'Sideways', mtf_neutral: 'Not enough data', mtfNote: 'EMA20/EMA50 on the chart’s own data',
    shortcuts: 'Keyboard shortcuts', mWl: 'Watchlist', mShot: 'Snapshot', mRebate: 'Rebates', mAlerts: 'Alerts', chart: 'Chart',
    attribution: 'Charting by TradingView Lightweight Charts™', disclaimer: 'Data is for reference only and is not investment advice.',
    keys: [['Type letters', 'Search symbols'], ['Type a number (e.g. 5, 1h, 7h) + Enter', 'Change timeframe'], ['↑ ↓, Space / Shift+Space', 'Next / previous watchlist symbol'], ['← →', 'Previous / next favourite timeframe'],
      ['/', 'Open indicators'], ['Alt+T / R / H / V', 'Trend / Ray / Horizontal / Vertical'], ['Alt+B / F / X', 'Rectangle / Fibonacci / Text'], ['Alt+M, Shift + drag', 'Measure'], ['Alt+L / Alt+S', 'Long / Short position'],
      ['Alt+A', 'Price alerts'], ['Alt+I', 'Invert price scale'], ['Shift+I / D / A', 'Hide/show indicators / drawings / alerts'], ['Enter', 'Finish a multi-point path'], ['Esc', 'Cancel / deselect'],
      ['Delete, Backspace', 'Delete selected drawing'], ['Ctrl+C / Ctrl+V', 'Copy / paste drawing'], ['Ctrl+Z, Ctrl+Y', 'Undo / redo'], ['Ctrl (hold)', 'Invert magnet while drawing'], ['Alt + click', 'Cycle through overlapping drawings'],
      ['+ −, Home', 'Zoom, jump to realtime'], ['Shift+F', 'Fullscreen'], ['Alt+P', 'Chart snapshot'], ['Alt+W', 'Toggle watchlist'], ['?', 'Shortcut list']],
    ...pre(TOOL_EN, 'tool_'),
    ...EXTRA.en,
  },
};

const P = (d) => `<path d="${d}"/>`;
const C = (x, y, r = 1.8) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
const ICONS = {
  search: C(11, 11, 6.5) + P('m16 16 4.5 4.5'), chev: P('m7 10 5 5 5-5'), 'chev-r': P('m10 7 5 5-5 5'),
  candles: P('M7 4v3M7 17v3M17 4v5M17 15v5') + '<rect x="4.5" y="7" width="5" height="10" rx="1"/><rect x="14.5" y="9" width="5" height="6" rx="1"/>',
  hollow: P('M7 4v3M7 17v3M17 4v5M17 15v5') + '<rect x="4.5" y="7" width="5" height="10" rx="1"/><rect x="14.5" y="9" width="5" height="6" rx="1" stroke-dasharray="2 2"/>',
  bars: P('M7 4v16M4 8h3M7 15h3M17 6v14M14 9h3M17 17h3'), line: P('m3 17 5-6 4 3 4-7 5 5'), area: P('m3 17 5-6 4 3 4-7 5 5V20H3z'),
  ha: P('M7 3v3M7 18v3M17 3v6M17 15v6') + '<rect x="4.5" y="6" width="5" height="12" rx="2.5"/><rect x="14.5" y="9" width="5" height="6" rx="2.5"/>', baseline: P('M3 12h18M3 16l5-8 4 6 4-4 5 3'),
  't-renko': '<rect x="3" y="15" width="5" height="5" rx=".6"/><rect x="8" y="10" width="5" height="5" rx=".6"/><rect x="13" y="5" width="5" height="5" rx=".6"/>' + P('M19 9h2'),
  't-pnf': P('M4 5l4 4M8 5 4 9M4 11l4 4M8 11l-4 4') + C(16, 9, 2.5) + C(16, 16, 2.5), 't-kagi': P('M3 18h3V8h4v6h4V4h3v9h4'), 't-lb': '<rect x="3" y="12" width="4.5" height="8"/><rect x="9.5" y="6" width="4.5" height="10"/><rect x="16" y="9" width="4.5" height="6"/>',
  ind: P('M4 19V5M4 19h16M8 15l3-4 3 2 5-6'), 'ind-off': P('M4 19V5M4 19h16M8 15l3-4 3 2 5-6M3 3l18 18'),
  camera: '<rect x="3" y="6.5" width="18" height="13" rx="2.5"/>' + C(12, 13, 3.5) + P('M8.5 6.5 10 4h4l1.5 2.5'),
  gift: '<rect x="3.5" y="8" width="17" height="4" rx="1"/><rect x="5" y="12" width="14" height="8" rx="1"/>' + P('M12 8v12M12 8S10.5 3.5 8 4.5 9 8 12 8Zm0 0s1.5-4.5 4-3.5S15 8 12 8Z'),
  sun: C(12, 12, 4) + P('M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4'), moon: P('M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z'),
  gear: C(12, 12, 3) + P('M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.5A7.6 7.6 0 0 0 7 6.5l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.6 7.6 0 0 0 2.6-1.5l2.4 1 2-3.4z'),
  expand: P('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'), compress: P('M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5'), list: P('M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01'),
  menu: P('M4 7h16M4 12h16M4 17h16'), layout: '<rect x="3" y="4" width="18" height="16" rx="2"/>' + P('M12 4v16M3 12h9'), layers: P('m12 4 9 5-9 5-9-5zM3 14l9 5 9-5'),
  cursor: P('M5 3.5 18.5 10l-6 1.8L9.7 18z'), magnet: P('M6 4v7a6 6 0 0 0 12 0V4h-4v7a2 2 0 0 1-4 0V4zM6 8h4M14 8h4'),
  eye: P('M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z') + C(12, 12, 3), lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/>' + P('M8 10.5V8a4 4 0 0 1 8 0v2.5'),
  trash: P('M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5'), undo: P('M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3'), redo: P('m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3'),
  plus: P('M12 5v14M5 12h14'), x: P('M6 6l12 12M18 6 6 18'), star: P('m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z'),
  pen: P('M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4'), copy: '<rect x="8" y="8" width="12" height="12" rx="2"/>' + P('M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8'),
  download: P('M12 4v11M7 10.5l5 5 5-5M4.5 20h15'), external: P('M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5'),
  keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2"/>' + P('M6 10h.01M9 10h.01M12 10h.01M15 10h.01M18 10h.01M7 14h10'), info: C(12, 12, 9) + P('M12 11v5.5M12 7.5h.01'),
  drag: P('M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01'), pencil: P('M4 20l1-5L16 4l4 4L9 19zM14 6l4 4'),
  bell: P('M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0'), 'bell-off': P('M6 16V11a6 6 0 0 1 9.5-4.9M18 11v5l1.5 2H9M10 20.5a2 2 0 0 0 4 0M3 3l18 18'),
  'lock-bell': P('M5 15v-4a5 5 0 0 1 9-3M5 15l-1.5 2h8M8 20a2 2 0 0 0 3 0') + '<rect x="13" y="13" width="8" height="7" rx="1.5"/>' + P('M15 13v-1.5a2 2 0 0 1 4 0V13'),
  // drawing tools
  't-cursor': P('M5 3.5 18.5 10l-6 1.8L9.7 18z'), 't-tline': C(5, 19) + C(19, 5) + P('m6.3 17.7 11.4-11.4'), 't-ray': C(5, 19) + P('M6.3 17.7 21 3'),
  't-extline': C(9, 15) + C(15, 9) + P('M3 21 21 3'), 't-hray': C(5, 12) + P('M6.8 12H21'), 't-hline': P('M3 12h18') + C(12, 12), 't-vline': P('M12 3v18') + C(12, 12),
  't-crossline': P('M3 12h18M12 3v18') + C(12, 12), 't-arrow': P('M4 20 19 5M12 5h7v7'), 't-infoline': C(5, 19) + C(15, 9) + P('m6.3 17.7 7.4-7.4') + '<rect x="15" y="3" width="6" height="5" rx="1"/>',
  't-channel': P('M3 14 16 4M8 20 21 10') + P('M5.5 17 18.5 7'), 't-linreg': P('M3 15 21 7') + P('M3 19l18-8M3 11l18-8'), 't-avwap': C(4, 18) + P('M5.5 17c3-1 4-6 7-6s4 3 8 1'),
  't-path': P('m3 18 5-9 5 5 7-9') + P('M16 5h4v4'), 't-rect': '<rect x="4" y="6" width="16" height="12" rx="1"/>', 't-ellipse': '<ellipse cx="12" cy="12" rx="9" ry="6"/>',
  't-triangle': P('M12 4 21 19H3z'), 't-range': '<rect x="4" y="5" width="16" height="14" rx="1" stroke-dasharray="3 2"/>' + P('M12 8v8M10 10l2-2 2 2M8 12h8'),
  't-arrowup': P('M12 4 19 12h-4v8H9v-8H5z'), 't-arrowdown': P('M12 20 5 12h4V4h6v8h4z'),
  't-fib': P('M3 5h18M3 9.5h18M3 13.5h18M3 19h18') + P('m5 19 14-14'), 't-fibext': P('m3 18 5-10 5 6') + P('M13 4h8M13 9h8M13 14h8'),
  't-fibfan': P('M4 20 20 4M4 20l16-6M4 20l16-11M4 20 13 4'), 't-fibtime': P('M4 4v16M7 4v16M10 4v16M15 4v16M21 4v16'), 't-fibchannel': P('M3 16 15 4M6 20 18 8M9 22l12-12'),
  't-pitchfork': C(4, 18) + P('M5.3 16.7 12 10M12 10l9-2M12 10l9 4M12 10h9M9 6l6 10'), 't-schiff': C(4, 14) + P('M5.5 13 12 10M12 10l9-2M12 10l9 4M12 10h9M9 6l6 10'),
  't-modschiff': C(7, 12) + P('M8.5 11.5 12 10M12 10l9-2M12 10l9 4M12 10h9M9 6l6 10'), 't-insidefork': C(4, 18) + P('M5.3 16.7 12 10M12 10l9-1M12 10l9 3M9 6l6 10'),
  't-gannfan': P('M4 20 20 4M4 20 20 12M4 20 12 4M4 20h16M4 20V4'), 't-gannbox': '<rect x="4" y="4" width="16" height="16"/>' + P('M4 20 20 4M4 4l16 16M12 4v16M4 12h16'),
  't-xabcd': P('m3 17 4-11 4 7 4-9 6 14') + C(3, 17, 1.2) + C(21, 18, 1.2), 't-abcd': P('m3 18 6-12 5 7 7-9'), 't-hns': P('m2 17 3-6 3 4 4-10 4 10 3-4 3 6M5 15h14'),
  't-elliott': P('m2 19 4-7 3 3 5-10 3 5 5-6'), 't-elliottabc': P('m3 6 6 10 5-6 7 9'),
  't-text': P('M5 6V4.5h14V6M12 4.5v15M9 19.5h6'), 't-callout': P('M4 5h16v10h-9l-5 4v-4H4z'), 't-pricelabel': P('M3 12 8 6h13v12H8z') + C(8.5, 12, 1),
  't-brush': P('M3 17c3-4 5 2 8-2s3-8 6-8 2 4 4 4'), 't-vprofile': P('M3 4v16M3 6h8M3 9h13M3 12h17M3 15h10M3 18h5'),
  't-long': P('M4 4v16M4 13h16M4 9h16') + '<path d="M4 4h16v5H4z" fill="currentColor" fill-opacity=".25" stroke="none"/>', 't-short': P('M4 4v16M4 11h16M4 15h16') + '<path d="M4 15h16v5H4z" fill="currentColor" fill-opacity=".25" stroke="none"/>',
  't-measure': P('m3.5 16.5 13-13 4 4-13 13z') + P('M7.5 12.5l1.5 1.5M10 10l2 2M12.5 7.5l1.5 1.5'),
};
const sprite = `<svg class="ch-sprite" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${Object.entries(ICONS)
  .map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${v}</symbol>`).join('')}</svg>`;
const ic = (k) => `<svg class="ic" aria-hidden="true"><use href="#i-${k}"/></svg>`;
const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function body(lang) {
  const t = I18N[lang];
  const broker = `/${lang}/broker`;
  return `${sprite}
<div class="hub-shell" id="hub-shell">
<main class="ch-app" id="main" data-lang="${lang}" data-broker="${broker}" data-brand="BackComTrader">
  <h1 class="ch-sr">${esc(t.h1)}</h1>
  <p class="ch-sr" id="ch-about">${esc(t.about)}</p>
  <div class="ch-top" role="toolbar" aria-label="${esc(t.chart)}" data-md-skip>
    <button type="button" class="ch-sym" id="ch-sym" title="${esc(t.symbol)}"><span class="ch-live-dot" id="ch-live-dot"></span><b id="ch-sym-name">XAUUSD</b>${ic('search')}</button>
    <div class="ch-tfs" id="ch-tfs" role="group" aria-label="${esc(t.timeframe)}"></div>
    <div class="ch-dd" id="ch-dd-tf"><button type="button" class="ch-btn ch-tf-more" data-dd="tf" title="${esc(t.moreTf)}"><span id="ch-tf-cur"></span>${ic('chev')}</button></div>
    <span class="ch-vsep"></span>
    <button type="button" class="ch-btn" data-dd="layout" title="${esc(t.layout)}"><span id="ch-layout-ic"></span><span class="ch-lbl">${esc(t.layout)}</span>${ic('chev')}</button>
    <button type="button" class="ch-btn" id="ch-ind-btn" title="${esc(t.indicators)} (/)">${ic('ind')}<span class="ch-lbl">${esc(t.indicators)}</span></button>
    <button type="button" class="ch-btn" data-dd="type" title="${esc(t.chartType)}"><span id="ch-type-ic">${ic('candles')}</span><span class="ch-lbl" id="ch-type-lbl">${esc(t.t_candles)}</span>${ic('chev')}</button>
    <button type="button" class="ch-btn ch-hide-m" data-dd="draw" title="${esc(t.draw)}">${ic('pencil')}<span class="ch-lbl">${esc(t.draw)}</span>${ic('chev')}</button>
    <button type="button" class="ch-btn" id="ch-alert-btn" title="${esc(t.alerts)} (Alt+A)">${ic('bell')}<span class="ch-lbl">${esc(t.alerts)}</span><span class="ch-badge" id="ch-alert-n" hidden></span></button>
    <button type="button" class="ch-btn ch-hide-m" data-dd="shot" title="${esc(t.screenshot)} (Alt+P)">${ic('camera')}<span class="ch-lbl">${esc(t.screenshot)}</span></button>
    <span class="ch-grow"></span>
    <a class="ch-rebate" href="${broker}">${ic('gift')}<span>${esc(t.rebate)}</span></a>
    <button type="button" class="ch-icon ch-hide-m" id="ch-undo" title="${esc(t.undoT)} (Ctrl+Z)" aria-label="${esc(t.undoT)}">${ic('undo')}</button>
    <button type="button" class="ch-icon ch-hide-m" id="ch-redo" title="${esc(t.redoT)} (Ctrl+Y)" aria-label="${esc(t.redoT)}">${ic('redo')}</button>
    <button type="button" class="ch-icon ch-hide-m" id="ch-help-btn" title="${esc(t.help)} (?)" aria-label="${esc(t.help)}">${ic('keyboard')}</button>
    <button type="button" class="ch-icon" id="ch-theme" title="${esc(t.theme)}" aria-label="${esc(t.theme)}">${ic('sun')}</button>
    <button type="button" class="ch-icon" id="ch-settings-btn" title="${esc(t.chartSettings)}" aria-label="${esc(t.chartSettings)}">${ic('gear')}</button>
    <button type="button" class="ch-icon ch-hide-m" id="ch-full" title="${esc(t.fullscreen)} (Shift+F)" aria-label="${esc(t.fullscreen)}">${ic('expand')}</button>
    <button type="button" class="ch-icon ch-hide-m" id="ch-wl-toggle" title="${esc(t.watchlist)} (Alt+W)" aria-label="${esc(t.watchlist)}" aria-pressed="true">${ic('list')}</button>
  </div>
  <div class="ch-wl-chips" id="ch-wl-chips" data-md-skip></div>
  <div class="ch-body" data-md-skip>
    <nav class="ch-tools" id="ch-tools" aria-label="${esc(t.draw)}"></nav>
    <section class="ch-stage" id="ch-stage">
      <div class="ch-grid" id="ch-grid"></div>
      <div class="ch-favbar" id="ch-favbar" hidden></div>
      <button type="button" class="ch-mtf-fab" id="ch-mtf-fab">MTF</button>
    </section>
    <div class="ch-rhandle" id="ch-rhandle" role="separator" aria-orientation="vertical" aria-label="${esc(t.watchlist)}"></div>
    <aside class="ch-side" id="ch-side" aria-label="${esc(t.watchlist)}">
      <div class="ch-side-head">
        <select class="ch-wl-pick" id="ch-wl-pick" aria-label="${esc(t.watchlist)}"></select>
        <button type="button" class="ch-icon ch-icon-sm" id="ch-wl-add" title="${esc(t.addSymbol)}" aria-label="${esc(t.addSymbol)}">${ic('plus')}</button>
        <button type="button" class="ch-icon ch-icon-sm" id="ch-wl-manage" title="${esc(t.wlManage)}" aria-label="${esc(t.wlManage)}">${ic('menu')}</button>
        <button type="button" class="ch-icon ch-icon-sm ch-show-m" id="ch-wl-close" aria-label="${esc(t.close)}">${ic('x')}</button>
      </div>
      <div class="ch-wl-flags" id="ch-wl-flags" hidden></div>
      <div class="ch-wl-cols"><span>${esc(t.symbol)}</span><span>Last</span><span>%</span></div>
      <ul class="ch-wl" id="ch-wl"></ul>
      <section class="ch-mtf" id="ch-mtf" aria-label="${esc(t.mtf)}" data-k="neutral">
        <div class="ch-mtf-head"><span class="ch-mtf-dot" aria-hidden="true"></span><b>MTF — <span class="ch-mtf-sym"></span></b><span class="ch-mtf-status"></span><button type="button" class="ch-mtf-toggle" id="ch-mtf-toggle" aria-pressed="true">MTF</button></div>
        <div class="ch-mtf-body">
          <div class="ch-mtf-card is-neutral"><b class="ch-mtf-label">—</b><small class="ch-mtf-detail"></small></div>
          <svg class="ch-mtf-gauge" viewBox="0 0 200 130" aria-hidden="true"><path class="ch-mtf-arc" d="M20 100 A80 80 0 0 1 35.28 52.98" style="stroke:var(--color-gauge-1)"/><path class="ch-mtf-arc" d="M35.28 52.98 A80 80 0 0 1 75.28 23.92" style="stroke:var(--color-gauge-2)"/><path class="ch-mtf-arc" d="M75.28 23.92 A80 80 0 0 1 124.72 23.92" style="stroke:var(--color-gauge-3)"/><path class="ch-mtf-arc" d="M124.72 23.92 A80 80 0 0 1 164.72 52.98" style="stroke:var(--color-gauge-4)"/><path class="ch-mtf-arc" d="M164.72 52.98 A80 80 0 0 1 180 100" style="stroke:var(--color-gauge-5)"/>
            <text x="20" y="122">${esc(t.mtfDown)}</text><text x="180" y="122" text-anchor="end">${esc(t.mtfUp)}</text>
            <polygon class="ch-mtf-needle" points="96,100 100,28 104,100" transform="rotate(0 100 100)"/><circle class="ch-mtf-pivot" cx="100" cy="100" r="7"/></svg>
          <div class="ch-mtf-rows"></div><small class="ch-mtf-note">${esc(t.mtfNote)}</small>
        </div>
      </section>
      <div class="ch-info" id="ch-info"></div>
      <a class="ch-rebate-card" href="${broker}">
        <span class="ch-rebate-ic">${ic('gift')}</span>
        <span><b>${esc(t.rebate)}</b><small>${esc(t.rebateLong)}</small><em>${esc(t.rebateCta)} →</em></span>
      </a>
    </aside>
  </div>
  <footer class="ch-status" data-md-skip>
    <span class="ch-src" id="ch-src"></span>
    <span class="ch-grow"></span>
    <span class="ch-disc ch-hide-m">${esc(t.disclaimer)}</span>
    <a class="ch-attr" href="https://www.tradingview.com/" target="_blank" rel="noopener">${esc(t.attribution)}</a>
    <button type="button" class="ch-clock" id="ch-clock" title="${esc(t.timezone)}"></button>
  </footer>
  <nav class="ch-mnav" aria-label="${esc(t.chart)}" data-md-skip>
    <button type="button" data-m="wl">${ic('list')}<span>${esc(t.mWl)}</span></button>
    <button type="button" data-m="ind">${ic('ind')}<span>${esc(t.indicators)}</span></button>
    <button type="button" data-m="draw">${ic('pencil')}<span>${esc(t.draw)}</span></button>
    <button type="button" data-m="alerts">${ic('bell')}<span>${esc(t.mAlerts)}</span></button>
    <a href="${broker}" class="ch-mnav-cta" title="${esc(t.rebate)}">${ic('gift')}<span>${esc(t.mRebate)}</span></a>
  </nav>
  <div class="ch-menu ch-menu-tf" id="ch-menu-tf" hidden data-md-skip></div>
  <div class="ch-menu" id="ch-menu-type" hidden data-md-skip></div>
  <div class="ch-menu ch-menu-layout" id="ch-menu-layout" hidden data-md-skip></div>
  <div class="ch-menu ch-menu-draw" id="ch-menu-draw" hidden data-md-skip></div>
  <div class="ch-menu" id="ch-menu-shot" hidden data-md-skip>
    <button type="button" class="ch-mi" data-shot="download:grid">${ic('download')}${esc(t.downloadGrid)}</button>
    <button type="button" class="ch-mi" data-shot="copy:grid">${ic('copy')}${esc(t.copyGrid)}</button>
    <button type="button" class="ch-mi" data-shot="download:pane">${ic('download')}${esc(t.downloadPane)}</button>
    <button type="button" class="ch-mi" data-shot="copy:pane">${ic('copy')}${esc(t.copyImgPane)}</button>
    <button type="button" class="ch-mi" data-shot="open:pane">${ic('external')}${esc(t.openImg)}</button>
    <div class="ch-msep"></div>
    <button type="button" class="ch-mi" data-shot="share">${ic('external')}${esc(t.shareLink)}</button>
  </div>
  <div class="ch-menu ch-fly" id="ch-fly" hidden data-md-skip></div>
  <div class="ch-menu ch-ctx" id="ch-ctx" hidden data-md-skip></div>
  <div class="ch-scrim" id="ch-scrim" hidden></div>
  <div class="ch-modal" id="ch-dlg" role="dialog" aria-modal="true" hidden data-md-skip><div class="ch-dlg-box" id="ch-dlg-box"></div></div>
  <div class="ch-tfq" id="ch-tfq" hidden></div>
  <div class="ch-toast" id="ch-toast" role="status" hidden></div>
  <noscript><p class="ch-nojs">JavaScript is required for the chart.</p></noscript>
</main>
${hubHost(lang)}
</div>
${hubBar(lang)}
<script type="application/json" id="ch-i18n">${JSON.stringify(t).replace(/</g, '\\u003c')}</script>`;
}

export default async function (ctx) {
  const alternates = { vi: '/vi/tools/chart', en: '/en/tools/chart' };
  return ctx.langs.map((lang) => {
    const url = alternates[lang]; const t = I18N[lang];
    const html = ctx.renderPage({
      lang, url, title: t.title, description: t.description,
      body: body(lang), css: ['/assets/css/pages/chart.css', '/assets/css/pages/chart-hub.css'],
      // chart-core + chart-data + chart-boot run first: chart-boot starts the bars request of the panes on screen while the
      // rest downloads / runs (docs/research/chart-perf/RESULT.md)
      js: ['/assets/js/pages/chart-core.js', '/assets/js/pages/chart-data.js', '/assets/js/pages/chart-boot.js', '/assets/vendor/lightweight-charts/lightweight-charts.standalone.production.js', '/assets/js/pages/chart-hub.js',
        '/assets/js/pages/chart-indicators.js', '/assets/js/pages/chart-pine.js', '/assets/js/pages/chart-drawings.js', '/assets/js/pages/chart-valuation.js', '/assets/js/pages/chart-onchain.js', '/assets/js/pages/chart-layers.js', '/assets/js/pages/chart-pane.js', '/assets/js/pages/chart.js'],
      bodyClass: 'page-chart', chrome: 'app', alternates,
      head: '<link rel="preconnect" href="https://api.hyperliquid.xyz" crossorigin><link rel="preconnect" href="https://api.binance.com" crossorigin><link rel="dns-prefetch" href="//stream.binance.com">',
    });
    // phones: draw under the notch / home indicator (viewport-fit=cover) — the chart CSS pads with env(safe-area-inset-*)
    const htmlFit = html.replace('content="width=device-width, initial-scale=1"', 'content="width=device-width, initial-scale=1, viewport-fit=cover"');
    return {
      url,
      html: applySeo(htmlFit, {
        lang, url, title: t.title, description: t.description, alternates, pageType: 'WebPage',
        breadcrumbs: [{ name: lang === 'vi' ? 'Công cụ' : 'Tools', url: `/${lang}/tools` }, { name: t.h1, url }],
        schema: [softwareApplication({ url, lang, name: t.h1, description: t.description, features: [
          'Candles, Heikin Ashi, hollow, bars, line, area, baseline, Renko, Point & Figure, Kagi, Line Break',
          'SMA, EMA, WMA, HMA, VWMA, VWAP, Bollinger, Keltner, Donchian, Ichimoku, Supertrend, Parabolic SAR, RSI, MACD, Stochastic, ATR, ADX, CCI, MFI, OBV',
          'ZigZag, Smart Money Concepts, pivots, fractals, volume profile, 12 market-regime overlays',
          'Trend lines, channels, Fibonacci retracement/extension/fan/time/channel, pitchforks, Gann fan and box, harmonic patterns, Elliott waves, position tools',
          'Price alerts with browser notifications', 'Multi-chart layouts up to 16 panes with symbol, interval, crosshair and time sync', 'Multiple watchlists',
          'Custom JavaScript indicators with Pine-like helpers, run in a sandboxed worker', 'Sample strategy overlays (EMA cross, RSI reversal, Donchian breakout) with entry/exit markers and stop/target lines',
          'Divergence detection on RSI, MACD, Stochastic, OBV and MFI', 'Multi-timeframe confluence card', 'Trade-based CVD for crypto', 'High-impact economic events on the price pane',
          'XAUUSD, forex, indices, commodities, crypto'] })],
      }),
    };
  });
}
