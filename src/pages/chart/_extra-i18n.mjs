// Helper module (no pages): strings for the chart extras.
export default async () => [];
// Strings for the chart extras: custom-code editor, strategy overlays, context menu, MTF confluence card, snapshot,
// share links, CVD, macro band, settings additions. All wording is BackComTrader's own.
const GUIDE_VI = `<h3>Chỉ báo tự viết là gì?</h3><p>Bạn viết chỉ báo bằng JavaScript thuần, kèm bộ hàm giống Pine (<code>pine.*</code>, <code>ctx.ta.*</code>). Code chạy ngay trong trình duyệt, trong một worker tách biệt: không đọc được dữ liệu trang, không gọi mạng, không dùng bộ nhớ trình duyệt.</p>
<h3>Cấu trúc</h3><p><code>onInit(ctx)</code> (tùy chọn, chạy một lần) khai báo tham số <code>ctx.params.len = 14</code>. <code>onBar(bar, ctx)</code> chạy cho từng nến từ cũ đến mới và vẽ bằng <code>ctx.plot(tên, giá trị, màu, khung)</code>. Khung 0 là biểu đồ giá, 1, 2… là khung riêng.</p>
<h3>Chuyển từ Pine Script</h3><ol><li>Mở tab “Chuyển từ Pine”, dán mã Pine (lấy từ nút <code>{ }</code> trên TradingView; script bị khóa thì không lấy được).</li><li>Bấm “Copy prompt” rồi dán vào ChatGPT, Claude hoặc Gemini.</li><li>Copy khối code AI trả về, dán vào tab Code và bấm ▶ Chạy.</li><li>So với TradingView cùng mã và khung — vài chục nến đầu có thể lệch do giai đoạn làm nóng.</li></ol>
<h3>Bảng đổi nhanh</h3><table class="ch-cc-map"><tr><td>ta.ema(close, 20)</td><td>ctx.ta.ema(20)</td></tr><tr><td>plot(x)</td><td>ctx.plot("X", x)</td></tr><tr><td>hline(70)</td><td>ctx.plot("70", 70, "gray", 1, 2)</td></tr><tr><td>input.int(14)</td><td>ctx.params.len = 14 (trong onInit)</td></tr><tr><td>var x = 0</td><td>let x = 0; (ngoài các hàm)</td></tr><tr><td>close[1]</td><td>pine.at(pine.close, 1)</td></tr><tr><td>ta.linreg(series, n, 0)</td><td>xs.push(v); pine.linreg(xs, n, 0)</td></tr><tr><td>na / nz(x)</td><td>NaN / pine.nz(x)</td></tr><tr><td>fill(p1, p2)</td><td>ctx.fill_band("A", "B", "blue")</td></tr><tr><td>request.security(…, "D", …)</td><td>ctx.htf("1d", "ema", {period: 20})</td></tr><tr><td>label / line / box / table</td><td>pine.label / pine.line / pine.box / pine.table</td></tr><tr><td>plotshape / bgcolor / barcolor</td><td>pine.shape / pine.bgcolor / pine.barcolor</td></tr></table>
<h3>Giới hạn</h3><p>Tối đa 8 chỉ báo tự viết mỗi khung, mỗi lần chạy tối đa 8 giây, chương trình chạy lại khi có nến mới. Code lưu trên trình duyệt này (12 code gần nhất) — sang máy khác cần dán lại, nên giữ bản gốc.</p>`;
const GUIDE_EN = `<h3>What is a custom indicator?</h3><p>You write the indicator in plain JavaScript with a Pine-like helper set (<code>pine.*</code>, <code>ctx.ta.*</code>). It runs in your browser inside an isolated worker: it cannot read the page, call the network or use browser storage.</p>
<h3>Structure</h3><p><code>onInit(ctx)</code> (optional, runs once) declares inputs such as <code>ctx.params.len = 14</code>. <code>onBar(bar, ctx)</code> runs for every bar from oldest to newest and draws with <code>ctx.plot(name, value, color, pane)</code>. Pane 0 is the price chart; 1, 2… are separate panes.</p>
<h3>Converting a Pine Script</h3><ol><li>Open the “From Pine” tab and paste the Pine source (TradingView's <code>{ }</code> button; protected scripts cannot be copied).</li><li>Click “Copy prompt” and paste it into ChatGPT, Claude or Gemini.</li><li>Copy the code block it returns, paste it into the Code tab and press ▶ Run.</li><li>Compare with TradingView on the same symbol and timeframe — the first few dozen bars can differ while the indicator warms up.</li></ol>
<h3>Quick mapping</h3><table class="ch-cc-map"><tr><td>ta.ema(close, 20)</td><td>ctx.ta.ema(20)</td></tr><tr><td>plot(x)</td><td>ctx.plot("X", x)</td></tr><tr><td>hline(70)</td><td>ctx.plot("70", 70, "gray", 1, 2)</td></tr><tr><td>input.int(14)</td><td>ctx.params.len = 14 (in onInit)</td></tr><tr><td>var x = 0</td><td>let x = 0; (outside the functions)</td></tr><tr><td>close[1]</td><td>pine.at(pine.close, 1)</td></tr><tr><td>ta.linreg(series, n, 0)</td><td>xs.push(v); pine.linreg(xs, n, 0)</td></tr><tr><td>na / nz(x)</td><td>NaN / pine.nz(x)</td></tr><tr><td>fill(p1, p2)</td><td>ctx.fill_band("A", "B", "blue")</td></tr><tr><td>request.security(…, "D", …)</td><td>ctx.htf("1d", "ema", {period: 20})</td></tr><tr><td>label / line / box / table</td><td>pine.label / pine.line / pine.box / pine.table</td></tr><tr><td>plotshape / bgcolor / barcolor</td><td>pine.shape / pine.bgcolor / pine.barcolor</td></tr></table>
<h3>Limits</h3><p>Up to 8 custom indicators per chart, 8 seconds per run, and the program re-runs when a new bar opens. Code is kept in this browser (the 12 most recent) — on another device paste it again, so keep your original.</p>`;

export const EXTRA = {
  vi: {
    // indicator menu
    tabStrat: 'Chiến lược', ccEntry: 'Chỉ báo tự viết / Pine', ccEntryTip: 'Tự viết chỉ báo bằng JavaScript, hoặc chuyển từ Pine Script với AI bạn chọn',
    // Định giá (valuation) tab: index P/E + CAPE sub-panes
    tabVal: 'Định giá', valPct: 'phân vị 10N', valMonthly: 'số liệu tháng', valOther: 'Chỉ số khác', valPick: 'Mở một chỉ số có dữ liệu P/E',
    valNoFeed: 'Chưa có chuỗi P/E đủ tin cậy cho {name} nên chưa thể bật ở đây. Chọn một chỉ số bên dưới.', valPreparing: 'Dữ liệu P/E chỉ số đang được máy chủ chuẩn bị — mục này sẽ tự mở khi có dữ liệu.',
    valNA: 'P/E chỉ số không khả dụng trên khung này.', valForceD1Hint: 'P/E chỉ vẽ trên khung ngày trở lên — bật lên sẽ chuyển khung này sang D1.', valForcedD1: 'Đã chuyển sang D1 để hiện P/E',
    valTfOnly: 'chỉ hiện từ khung D1', valFailPe: 'Chưa tải được dữ liệu P/E', valFailCape: 'Chưa tải được dữ liệu CAPE',
    valNote: 'Đường đứt: trung bình 10 năm (TB10N); hai đường chấm: ±1 độ lệch chuẩn. Phân vị so mức hiện tại với các tháng trong 10 năm qua.', valSrc: 'Nguồn:',
    cvdName: 'CVD — delta khối lượng tích lũy từ giao dịch thật (Binance)', cvdNA: 'chỉ có cho crypto niêm yết trên Binance, kiểu nến theo thời gian', cvdSrc: 'giao dịch thật · Binance',
    st_macross: 'Giao cắt EMA', st_rsirev: 'RSI đảo chiều', st_breakout: 'Phá vỡ kênh Donchian',
    stD_macross: 'Mua khi EMA nhanh cắt lên EMA chậm, bán khi cắt xuống; dừng lỗ theo ATR, chốt lời theo tỷ lệ R.',
    stD_rsirev: 'Mua khi RSI vượt lên khỏi vùng quá bán, bán khi rơi khỏi vùng quá mua; dừng lỗ / chốt lời theo ATR.',
    stD_breakout: 'Mua khi giá đóng cửa vượt đỉnh N nến, bán khi thủng đáy N nến; dừng lỗ theo ATR.',
    stNote: 'Chiến lược mẫu do BackComTrader tự viết, tính ngay trên trình duyệt từ dữ liệu của biểu đồ. Chỉ để minh họa, không phải tín hiệu đầu tư. Mỗi khung có một ô chiến lược.',
    stOurs: 'BackComTrader', stOursLong: 'Chiến lược mẫu của BackComTrader, tính trên trình duyệt. Đổi tham số ở đây; tab Kiểu để đổi màu / ẩn lớp; Hiển thị để giới hạn khung thời gian.',
    stNonTime: 'Chiến lược không dùng được trên biểu đồ phi thời gian — đổi kiểu về Nến / Thanh / Đường.',
    stTitle: 'Chiến lược', stSignals: 'Tín hiệu trên biểu đồ', stSigLast: 'Chỉ N tín hiệu gần nhất', stSigActive: 'Chỉ vị thế đang mở', stSigAll: 'Toàn bộ lịch sử', stSigN: 'Số tín hiệu gần nhất',
    stApplyAll: 'Áp cho mọi biểu đồ', stAppliedN: 'Đã áp {label} cho {n} biểu đồ khác', stSkippedN: 'bỏ qua {k} biểu đồ phi thời gian',
    stp_fast: 'EMA nhanh', stp_slow: 'EMA chậm', stp_atrMult: 'Dừng lỗ (× ATR 14)', stp_rr: 'Chốt lời (× rủi ro)', stp_len: 'Độ dài', stp_ob: 'Quá mua', stp_os: 'Quá bán',
    lyLoading: 'đang tính…', lyHiddenTf: '— (ẩn ở khung này)', lyErr: 'lỗi: ', lyOther: 'Lớp khác', lyFill: 'Vùng tô', lyDraw: 'Hình vẽ (nhãn / đường / hộp / bảng / dấu / nền / màu nến)', lyMarkers: 'Dấu vào / ra lệnh',
    lyVisHint: 'Chỉ hiện theo khung thời gian. Ngoài phạm vi thì không vẽ và không tính.',
    // code editor
    ccTitle: 'Chỉ báo tự viết / Pine', ccTitleShort: 'Chỉ báo tự viết', ccTabCode: 'Code', ccTabPine: 'Chuyển từ Pine', ccTabHelp: 'Hướng dẫn', ccName: 'Tên', ccDefaultName: 'Chỉ báo tự viết',
    ccInsertTpl: 'Chèn mẫu…', ccRecent: 'Code gần đây', ccRecentN: 'Code gần đây ({n})', ccRecentNone: 'Code gần đây — chưa có', ccNew: 'Chỉ báo mới',
    ccSlotEdit: 'Đang sửa “{name}” trên {sym} — bấm Chạy để cập nhật.', ccSlotFull: 'Khung này đã có 8 chỉ báo tự viết — gỡ bớt một cái để thêm.', ccSlotNew: 'Thêm chỉ báo mới vào {sym} (đang có {k}/8).',
    ccRun: 'Chạy & áp lên biểu đồ', ccRemove: 'Gỡ khỏi biểu đồ', ccEdit: 'Sửa code', ccOpenEditor: 'Mở trình sửa code', ccUndo: 'Hoàn tác', ccUndone: 'Đã hoàn tác.', ccReplaced: 'Đã thay code.',
    ccDrafting: 'Đang soạn chỉ báo mới — bấm Chạy để thêm vào khung.', ccNotApplied: 'Chỉ báo này chưa được áp lên biểu đồ.', ccRemoved: 'Đã gỡ “{name}” khỏi khung (code vẫn còn trong ô và danh sách gần đây).',
    ccEmpty: 'Ô code đang trống — chèn một mẫu hoặc dán code.', ccNonTimeRun: 'Biểu đồ đang ở kiểu Renko / P&F / Kagi / Line Break — đổi về Nến rồi chạy lại.', ccNoBars: 'Biểu đồ chưa tải xong nến — thử lại sau vài giây.',
    ccRunning: 'Đang chạy…', ccNothing: 'Code chạy được nhưng không vẽ gì — thiếu ctx.plot(...) / pine.label… trong onBar, hoặc mọi giá trị đều NaN.',
    ccAdded: 'đã thêm vào', ccUpdated: 'đã cập nhật trên', ccFull: 'Khung này đã có 8 chỉ báo tự viết — gỡ bớt một cái rồi chạy lại.', ccErrPrefix: 'Lỗi:',
    ccSumLines: 'Vẽ {n} đường', ccSumPane: 'khung', ccSumDraws: 'hình vẽ', ccSumTrades: 'lệnh',
    ccMax: 'Tối đa 8 chỉ báo tự viết mỗi khung', ccNonTime: 'Chỉ báo tự viết không dùng được trên biểu đồ phi thời gian — đổi kiểu về Nến / Thanh / Đường', ccMissing: 'không còn code trên máy này',
    ccErrLoadSlow: 'bộ chạy code tải quá lâu — kiểm tra mạng rồi thử lại', ccErrLoad: 'không tải được bộ chạy code', ccErrWorker: 'trình duyệt không chạy được worker',
    ccErrTimeout: 'Code chạy quá 8 giây nên đã bị dừng — gần như chắc chắn có vòng lặp không có điểm dừng, hoặc tính quá nặng trên mỗi nến.',
    ccPineHelp: 'Dán Pine Script vào ô dưới, bấm “Copy prompt” rồi dán vào AI bạn dùng (ChatGPT, Claude, Gemini…). Dán khối code AI trả về vào tab Code và bấm ▶ Chạy.',
    ccCopyPrompt: 'Copy prompt cho AI', ccPineNote: 'BackComTrader không gửi mã của bạn đi đâu; bạn tự chọn AI để chuyển.', ccPineEmpty: 'Dán Pine Script vào ô trên trước.',
    ccPromptCopied: 'Đã copy prompt. Dán vào AI → copy khối code nó trả về → dán vào tab Code → ▶ Chạy.', ccPromptManual: 'Trình duyệt chặn copy tự động — chọn hết nội dung ô dưới (Ctrl/⌘+A) rồi copy:',
    ccPromptHead: 'Hãy chuyển Pine Script dưới đây thành chỉ báo JavaScript cho biểu đồ BackComTrader, theo đúng API mô tả bên dưới. Chỉ trả về MỘT khối ```js```, sau đó liệt kê ngắn những phần của Pine chưa chuyển được.',
    ccGuideHtml: GUIDE_VI,
    tpl1: 'EMA + dải ATR (trên giá)', tpl2: 'RSI + ngưỡng 70/30 (khung riêng)', tpl3: 'MACD histogram 2 màu (khung riêng)', tpl4: 'Chuỗi tự tính với pine.* (linreg, ema, momentum)', tpl5: 'Tín hiệu giao cắt EMA (dấu + nhãn)',
    // context menu
    ctxAlertAdd: 'Thêm cảnh báo @ {p}', ctxAlertDel: 'Xóa cảnh báo @ {p}', ctxAlertManage: 'Quản lý cảnh báo…', ctxAlertLock: 'Khóa kéo đường cảnh báo', ctxAlertUnlock: 'Cho phép kéo đường cảnh báo',
    ctxAutoScale: 'Tự co giãn thang giá', ctxHideAlerts: 'Ẩn đường cảnh báo (vẫn kêu)', ctxClearAll: 'Xóa hết chỉ báo / lớp phủ / chiến lược', ctxClearAllQ: 'Xóa mọi chỉ báo, lớp phủ và chiến lược của biểu đồ này?',
    ctxThemeSync: 'Đồng bộ giao diện cho mọi biểu đồ', ctxThemeSynced: 'Đã đồng bộ giao diện cho mọi biểu đồ', alertDeleted: 'Đã xóa cảnh báo',
    // snapshot + share
    downloadGrid: 'Tải PNG (toàn bộ bố cục)', copyGrid: 'Copy ảnh (toàn bộ bố cục)', downloadPane: 'Tải PNG (biểu đồ đang chọn)', copyImgPane: 'Copy ảnh (biểu đồ đang chọn)', shareLink: 'Copy link chia sẻ',
    copiedImg: 'Đã copy ảnh biểu đồ', copyFail: 'Copy lỗi: {m}', copyUnsupported: 'Trình duyệt không hỗ trợ copy ảnh — dùng Tải PNG',
    shareCopied: 'Đã copy link (mã, khung, kiểu nến, chỉ báo, hình vẽ)', shareCopiedNoDraw: 'Đã copy link — hình vẽ quá nhiều nên không kèm',
    // MTF card
    mtfLoading: 'đang tải…', mtfLive: 'live', mtfClosed: 'đóng cửa', mtfNoData: 'Không có dữ liệu đa khung cho {sym}.', mtfDown: 'Giảm', mtfUp: 'Tăng',
    mtfL1: 'Cả 3 khung tăng', mtfD1: '1H, 4H và 1D cùng xu hướng tăng.', mtfL2: 'Cả 3 khung giảm', mtfD2: '1H, 4H và 1D cùng xu hướng giảm.',
    mtfL3: 'Nghiêng về tăng', mtfD3: 'Ít nhất 2 khung tăng, không khung nào giảm.', mtfL4: 'Nghiêng về giảm', mtfD4: 'Ít nhất 2 khung giảm, không khung nào tăng.',
    mtfL5: 'Cả 3 khung đi ngang', mtfD5: '1H, 4H và 1D đều đi ngang.', mtfL6: 'Trái chiều', mtfD6: 'Có khung tăng và có khung giảm cùng lúc.', mtfL7: 'Chưa rõ xu hướng', mtfD7: 'Các khung chưa thống nhất trạng thái.',
    // macro band
    mActual: 'TT', mForecast: 'DB', mPrev: 'Trước', mMore: 'tin nữa',
    // settings
    volUpColor: 'Cột khối lượng tăng', volDownColor: 'Cột khối lượng giảm', macroBand: 'Sự kiện vĩ mô (ảnh hưởng cao)', sessionShade: 'Tô vùng thị trường Forex đóng cửa (cuối tuần)', showClock: 'Hiện đồng hồ',
    // divergence options
    mktClosed: 'Thị trường đóng cửa (T6 17:00 → CN 17:00 giờ New York)',
    ccImported: 'Code từ link', ccImportedToast: 'Đã thêm chỉ báo tự viết từ link', ccCopyLink: 'Copy link kèm code này', ccLinkCopied: 'Đã copy link — người mở link sẽ thấy chỉ báo này trên biểu đồ của họ.',
    o_regular: 'Thường (đảo chiều)', o_hidden: 'Ẩn (tiếp diễn)', o_both: 'Cả hai',
    // Onchain tab: daily BTC/ETH on-chain series (chart-onchain.js)
    tabOc: 'Onchain', ocIntro: 'BTC / ETH · số liệu theo ngày từ Coin Metrics (bản cộng đồng), cập nhật mỗi ngày — không phải thời gian thực. Mỗi chỉ số vẽ ở khung D1.',
    ocNA: 'chỉ có cho BTC và ETH', ocBtcOnly: 'chỉ có cho BTC', ocTfOnly: 'chỉ hiện ở khung D1', ocNoData: 'chưa có dữ liệu', ocOpen: 'Mở',
    ocForceD1Hint: 'Số liệu on-chain là số liệu ngày — bật lên sẽ chuyển khung này sang D1.', ocForcedD1: 'Đã chuyển sang D1 để hiện số liệu on-chain',
    ocFail: 'Chưa tải được dữ liệu {name}', ocPreparing: 'Dữ liệu on-chain đang được máy chủ chuẩn bị — thử lại sau ít phút.',
    // SMC / volume profile legend + options (DELTA #16, #19)
    smcZones: 'vùng', vpVis: 'Visible', vpSess: 'Phiên', o_visible: 'Vùng đang xem',
    // Quant strategy in the slot (DELTA #4)
    stQuantBtn: '📥 Từ Quant (gần nhất)', stQuantTip: 'Chiến lược gần nhất bạn bấm Apply to Chart bên Quant — mã nguồn chỉ nằm trên máy này', stQuantGone: 'Không còn mã chiến lược trên máy này — bấm Apply to Chart lại từ Quant',
    stQuantMissing: 'mất mã chiến lược trên máy này — bấm Apply to Chart lại từ Quant', stQuantApplied: 'Đã áp chiến lược từ Quant lên biểu đồ',
    stQuantNote: 'Chiến lược từ Quant, chạy ngay trên trình duyệt. Đổi số ở đây = thay giá trị ctx.params.x = <số> trong mã rồi chạy lại; để trống = về mặc định.',
    // indicator menu empty states (DELTA #17)
    indNotFound: 'Không tìm thấy indicator nào.', noActivePane: 'Chưa bật gì trên khung này.',
  },
  en: {
    tabStrat: 'Strategy', ccEntry: 'Custom indicator / Pine', ccEntryTip: 'Write your own indicator in JavaScript, or convert a Pine Script with the AI of your choice',
    tabVal: 'Valuation', valPct: '10Y pct', valMonthly: 'monthly data', valOther: 'Other indices', valPick: 'Open an index that has P/E data',
    valNoFeed: 'There is no reliable P/E series for {name} yet, so it cannot be turned on here. Pick an index below.', valPreparing: 'Index P/E data is being prepared by our server — this section opens by itself once it is there.',
    valNA: 'Index P/E is not available on this pane.', valForceD1Hint: 'P/E draws on daily and higher timeframes only — turning it on switches this pane to D1.', valForcedD1: 'Switched to D1 to show P/E',
    valTfOnly: 'daily and higher only', valFailPe: 'Could not load the P/E data', valFailCape: 'Could not load the CAPE data',
    valNote: 'Dashed line: 10-year average; dotted lines: ±1 standard deviation. The percentile ranks today against the months of the last 10 years.', valSrc: 'Source:',
    cvdName: 'CVD — cumulative volume delta from real trades (Binance)', cvdNA: 'crypto listed on Binance, time-based chart types only', cvdSrc: 'real trades · Binance',
    st_macross: 'EMA cross', st_rsirev: 'RSI reversal', st_breakout: 'Donchian breakout',
    stD_macross: 'Long when the fast EMA crosses above the slow EMA, short on the cross below; ATR stop, R-multiple target.',
    stD_rsirev: 'Long when RSI climbs out of oversold, short when it drops out of overbought; ATR stop and target.',
    stD_breakout: 'Long on a close above the N-bar high, short on a close below the N-bar low; ATR stop.',
    stNote: 'Sample strategies written by BackComTrader, computed in your browser from the chart\'s own data. For illustration only, not trading signals. One strategy slot per chart.',
    stOurs: 'BackComTrader', stOursLong: 'BackComTrader sample strategy, computed in your browser. Change its inputs here; Style changes colours / hides layers; Visibility limits it to timeframes.',
    stNonTime: 'Strategies are not available on non-time charts — switch the type back to Candles / Bars / Line.',
    stTitle: 'Strategy', stSignals: 'Signals on the chart', stSigLast: 'Only the last N signals', stSigActive: 'Only the open position', stSigAll: 'Full history', stSigN: 'Number of last signals',
    stApplyAll: 'Apply to every chart', stAppliedN: 'Applied {label} to {n} other charts', stSkippedN: 'skipped {k} non-time charts',
    stp_fast: 'Fast EMA', stp_slow: 'Slow EMA', stp_atrMult: 'Stop (× ATR 14)', stp_rr: 'Target (× risk)', stp_len: 'Length', stp_ob: 'Overbought', stp_os: 'Oversold',
    lyLoading: 'computing…', lyHiddenTf: '— (hidden on this timeframe)', lyErr: 'error: ', lyOther: 'Other layers', lyFill: 'Fill', lyDraw: 'Drawings (labels / lines / boxes / tables / shapes / background / bar colour)', lyMarkers: 'Entry / exit markers',
    lyVisHint: 'Show only on these timeframes. Outside the range it is neither drawn nor computed.',
    ccTitle: 'Custom indicator / Pine', ccTitleShort: 'Custom indicator', ccTabCode: 'Code', ccTabPine: 'From Pine', ccTabHelp: 'Guide', ccName: 'Name', ccDefaultName: 'Custom indicator',
    ccInsertTpl: 'Insert template…', ccRecent: 'Recent code', ccRecentN: 'Recent code ({n})', ccRecentNone: 'Recent code — none yet', ccNew: 'New indicator',
    ccSlotEdit: 'Editing “{name}” on {sym} — press Run to update.', ccSlotFull: 'This chart already has 8 custom indicators — remove one to add another.', ccSlotNew: 'Add a new indicator to {sym} ({k}/8 used).',
    ccRun: 'Run & apply', ccRemove: 'Remove from chart', ccEdit: 'Edit code', ccOpenEditor: 'Open the code editor', ccUndo: 'Undo', ccUndone: 'Undone.', ccReplaced: 'Code replaced.',
    ccDrafting: 'Drafting a new indicator — press Run to add it to this chart.', ccNotApplied: 'This indicator is not on the chart yet.', ccRemoved: 'Removed “{name}” from this chart (the code is still in the editor and the recent list).',
    ccEmpty: 'The code box is empty — insert a template or paste code.', ccNonTimeRun: 'The chart is in Renko / P&F / Kagi / Line Break — switch back to Candles and run again.', ccNoBars: 'The chart has not loaded its bars yet — try again in a few seconds.',
    ccRunning: 'Running…', ccNothing: 'The code runs but draws nothing — add ctx.plot(...) / pine.label… in onBar, or every value is NaN.',
    ccAdded: 'added to', ccUpdated: 'updated on', ccFull: 'This chart already has 8 custom indicators — remove one and run again.', ccErrPrefix: 'Error:',
    ccSumLines: 'Drew {n} lines', ccSumPane: 'pane', ccSumDraws: 'drawings', ccSumTrades: 'trades',
    ccMax: 'At most 8 custom indicators per chart', ccNonTime: 'Custom indicators are not available on non-time charts — switch the type back to Candles / Bars / Line', ccMissing: 'the code is no longer on this device',
    ccErrLoadSlow: 'the code engine took too long to load — check your connection and retry', ccErrLoad: 'could not load the code engine', ccErrWorker: 'this browser cannot run workers',
    ccErrTimeout: 'The code ran for more than 8 seconds and was stopped — almost certainly a loop without an exit, or too much work per bar.',
    ccPineHelp: 'Paste a Pine Script below, click “Copy prompt” and paste it into the AI you use (ChatGPT, Claude, Gemini…). Paste the code block it returns into the Code tab and press ▶ Run.',
    ccCopyPrompt: 'Copy prompt for an AI', ccPineNote: 'BackComTrader does not send your code anywhere; you choose the AI that converts it.', ccPineEmpty: 'Paste a Pine Script into the box first.',
    ccPromptCopied: 'Prompt copied. Paste it into the AI → copy the code block it returns → paste it into the Code tab → ▶ Run.', ccPromptManual: 'The browser blocked automatic copy — select everything in the box below (Ctrl/⌘+A) and copy:',
    ccPromptHead: 'Convert the Pine Script below into a JavaScript indicator for the BackComTrader chart, following exactly the API described below. Return ONLY one ```js``` block, then briefly list any parts of the Pine Script that could not be converted.',
    ccGuideHtml: GUIDE_EN,
    tpl1: 'EMA + ATR band (price pane)', tpl2: 'RSI + 70/30 levels (own pane)', tpl3: 'Two-colour MACD histogram (own pane)', tpl4: 'Own series with pine.* (linreg, ema, momentum)', tpl5: 'EMA cross signals (markers + label)',
    ctxAlertAdd: 'Add alert @ {p}', ctxAlertDel: 'Delete alert @ {p}', ctxAlertManage: 'Manage alerts…', ctxAlertLock: 'Lock alert-line dragging', ctxAlertUnlock: 'Allow alert-line dragging',
    ctxAutoScale: 'Auto-scale price', ctxHideAlerts: 'Hide alert lines (still notified)', ctxClearAll: 'Remove all indicators / overlays / strategy', ctxClearAllQ: 'Remove every indicator, overlay and strategy from this chart?',
    ctxThemeSync: 'Sync theme to every chart', ctxThemeSynced: 'Theme synced to every chart', alertDeleted: 'Alert deleted',
    downloadGrid: 'Download PNG (whole layout)', copyGrid: 'Copy image (whole layout)', downloadPane: 'Download PNG (selected chart)', copyImgPane: 'Copy image (selected chart)', shareLink: 'Copy share link',
    copiedImg: 'Chart image copied', copyFail: 'Copy failed: {m}', copyUnsupported: 'This browser cannot copy images — use Download PNG',
    shareCopied: 'Link copied (symbol, timeframe, chart type, indicators, drawings)', shareCopiedNoDraw: 'Link copied — too many drawings to include them',
    mtfLoading: 'loading…', mtfLive: 'live', mtfClosed: 'closed', mtfNoData: 'No multi-timeframe data for {sym}.', mtfDown: 'Down', mtfUp: 'Up',
    mtfL1: 'All three up', mtfD1: '1H, 4H and 1D are all trending up.', mtfL2: 'All three down', mtfD2: '1H, 4H and 1D are all trending down.',
    mtfL3: 'Leaning up', mtfD3: 'At least two timeframes up and none down.', mtfL4: 'Leaning down', mtfD4: 'At least two timeframes down and none up.',
    mtfL5: 'All three sideways', mtfD5: '1H, 4H and 1D are all sideways.', mtfL6: 'Mixed', mtfD6: 'Some timeframes are up while others are down.', mtfL7: 'No clear trend', mtfD7: 'The timeframes do not agree on a state yet.',
    mActual: 'Act', mForecast: 'Fcst', mPrev: 'Prev', mMore: 'more',
    volUpColor: 'Volume up bars', volDownColor: 'Volume down bars', macroBand: 'Macro events (high impact)', sessionShade: 'Shade closed forex sessions (weekend)', showClock: 'Show clock',
    mktClosed: 'Market closed (Fri 17:00 → Sun 17:00 New York)',
    ccImported: 'Code from link', ccImportedToast: 'Added the custom indicator from the link', ccCopyLink: 'Copy a link with this code', ccLinkCopied: 'Link copied — whoever opens it gets this indicator on their chart.',
    o_regular: 'Regular (reversal)', o_hidden: 'Hidden (continuation)', o_both: 'Both',
    tabOc: 'Onchain', ocIntro: 'BTC / ETH · daily data from Coin Metrics (community tier), refreshed once a day — not real time. Every series draws on D1.',
    ocNA: 'BTC and ETH only', ocBtcOnly: 'BTC only', ocTfOnly: 'D1 only', ocNoData: 'no data yet', ocOpen: 'Open',
    ocForceD1Hint: 'On-chain data is daily — turning one on switches this pane to D1.', ocForcedD1: 'Switched to D1 to show on-chain data',
    ocFail: 'Could not load the {name} data', ocPreparing: 'On-chain data is being prepared by our server — try again in a few minutes.',
    // SMC / volume profile legend + options (DELTA #16, #19)
    smcZones: 'zones', vpVis: 'Visible', vpSess: 'Sessions', o_visible: 'Visible range',
    // Quant strategy in the slot (DELTA #4)
    stQuantBtn: '📥 From Quant (latest)', stQuantTip: 'The last strategy you sent with Apply to Chart in Quant — its source stays on this device', stQuantGone: 'The strategy source is no longer on this device — press Apply to Chart in Quant again',
    stQuantMissing: 'strategy source missing on this device — press Apply to Chart in Quant again', stQuantApplied: 'Quant strategy applied to the chart',
    stQuantNote: 'Strategy from Quant, run in your browser. A number here replaces the ctx.params.x = <number> literal in the source and re-runs; leave it empty for the default.',
    // indicator menu empty states (DELTA #17)
    indNotFound: 'No indicator found.', noActivePane: 'Nothing is on this chart yet.',
  },
};
