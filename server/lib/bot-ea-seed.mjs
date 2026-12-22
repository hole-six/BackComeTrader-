// The two Bot EAs of Nam Anh Investor (owner 2026-12-21): "EA Super Profit" (EASP0826016666.ex5) and "EA One Click"
// (NamAnh_One_Click.ex5). They sit in the indicator library as partners-only items tagged "Bot EA": same signed download,
// versions, admin upload and audit as the indicators, and the same partner rule as the Bot EA page (a linked broker account or an
// IB registration approved by an admin, or a hand grant). Like the indicators, the binaries are NOT in git: copy them once to
// UPLOAD_DIR/indicators/seed/<name> on the VPS and routes/indicators.mjs registers them at start-up (size + SHA-256 must match).
// Admin edits are never overwritten: this text is only the starting content, the owner edits it in Admin → Chỉ báo.
//
// Both guides are the owner's bilingual documents of 2026-12-22 ("Huong Dan EA Supper Profit Viet Anh.docx", version 3.62, and
// "EA_NamAnh_OneClick_VI_EN.docx", version 1.11) turned into Markdown, Vietnamese and English: same text, the tables as lists (the
// library's Markdown has no tables), the picture placeholders dropped. The install steps are part of each guide, so `steps` stays empty.

const RISK_VI = 'Giao dịch Forex và vàng có đòn bẩy rủi ro rất cao. Chiến lược Grid/DCA có thể tạo drawdown lớn và làm mất toàn bộ vốn. EA là công cụ hỗ trợ, không phải lời khuyên đầu tư và không cam kết lợi nhuận. Người dùng tự quyết định cài đặt và tự chịu trách nhiệm với kết quả giao dịch. Chỉ dùng số tiền bạn chấp nhận mất.';
const RISK_EN = 'Forex and gold trading is highly leveraged and risky. A Grid/DCA strategy can produce a large drawdown and wipe out your whole balance. The EA is a tool, not investment advice, and it does not promise any profit. You choose the settings and you are responsible for the trading results. Only use money you can afford to lose.';

const ACTIVATE_VI = 'Bot chỉ chạy trên **tài khoản MT5 đã được kích hoạt**. Gửi số tài khoản MT5 của bạn tại [trang Bot EA](/vi/app/bot-ea#kich-hoat), admin kích hoạt xong bạn sẽ nhận thông báo.';
const ACTIVATE_EN = 'The bot only runs on an **activated MT5 account**. Send your MT5 account number on the [Bot EA page](/app/bot-ea#kich-hoat); you are notified when an admin has activated it.';

const CONTACT_VI = `## {N}. Liên hệ hỗ trợ
- Website: [backcomtrader.vn](https://backcomtrader.vn)
- Zalo: 082-601-6666
- WhatsApp: [wa.me/84826016666](https://wa.me/84826016666)
- Support: [t.me/SP_BackComTrader](https://t.me/SP_BackComTrader)
- Cộng đồng BackComTrader: [t.me/backcomtrader_vn](https://t.me/backcomtrader_vn)`;
const CONTACT_EN = `## {N}. Support
- Website: [backcomtrader.vn](https://backcomtrader.vn)
- Zalo: 082-601-6666
- WhatsApp: [wa.me/84826016666](https://wa.me/84826016666)
- Support: [t.me/SP_BackComTrader](https://t.me/SP_BackComTrader)
- BackComTrader Community: [t.me/backcomtrader_vn](https://t.me/backcomtrader_vn)`;
const contact = (text, n) => text.replace('{N}', String(n));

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
Sửa thông số trên bảng điều khiển, **sau đó bấm ÁP DỤNG** thì thay đổi mới có hiệu lực.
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
Ngoài bảng điều khiển, bạn có thể ra lệnh cho EA bằng cách tự đặt một lệnh chờ **đúng loại, đúng lot 0.66, đúng giá** như dưới đây.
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
- Nhập số phút dừng **trước tin** và **sau tin**.
- Bấm **ÁP DỤNG**.
- Đến giờ tin HIGH: EA **chỉ xóa lệnh chờ**.
- Lệnh đã khớp **vẫn được giữ** và vẫn chịu biến động của tin.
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

## 11. Cảnh báo rủi ro
${RISK_VI}

${contact(CONTACT_VI, 12)}`;

const GUIDE_SUPER_PROFIT_EN = `> **Read before use:** this is a grid (Grid/DCA) EA. Floating losses can grow very quickly when price moves in one direction, and you may lose all of your capital. The EA does not guarantee any profit. Always test it on a demo account first.

Version 3.62 · MetaTrader 5 · Nam Anh Investor

## 1. What you need
- The file **EASP0826016666.ex5** (download button at the top of the page).
- A Windows computer or VPS with MetaTrader 5 installed (the MT5 mobile app cannot run EAs).
- **An MT5 account that has been activated for this EA.** If yours is not activated, send your MT5 account number on the [Bot EA page](/app/bot-ea#kich-hoat) or message us on Zalo: 082-601-6666.
- A stable internet connection. A VPS is recommended so that the EA can run 24/24.
- A demo account for testing.

## 2. Installation
### Step 1: Copy the EA file into MT5
- Open MT5 and select **File → Open Data Folder**.
- Go to the **MQL5 → Experts** folder.
- Paste the file **EASP0826016666.ex5** into this folder.
- Return to MT5, press **Ctrl + N** to open the Navigator, then right-click **Expert Advisors → Refresh** (or close and reopen MT5).

### Step 2: Allow the EA to connect for activation
- Select **Tools → Options → Expert Advisors**.
- Tick **Allow algorithmic trading**.
- Tick **Allow WebRequest for listed URL**.
- Click the **+** button and add these lines one at a time: \`https://script.google.com\` and \`https://googleusercontent.com\`
- Click **OK**.

### Step 3: Attach the EA to a chart
- Open the chart of the symbol you want to trade (for example, XAUUSD).
- Drag **EASP0826016666** from the Navigator and drop it onto the chart.
- In the **Common** tab, tick **Allow Algo Trading**, then click OK.
- Turn on the **Algo Trading** button on the toolbar (it turns green).

### Step 4: Check that the EA is running
- The EA control panel appears on the chart.
- The **Experts** tab in the Toolbox window shows no WebRequest or activation errors.
- The **Trade** tab shows Buy and Sell positions and the pending orders.

> **Note:** the EA opens trades as soon as it starts. Check that you have the correct account, symbol and lot size before turning on Algo Trading.

## 3. How the EA works
- **Starting a cycle:** the EA opens one Buy and one Sell at the market price.
- **Building the grid:** the EA places pending orders spaced by the Grid Distance. Above the price are Buy Stops and Sell Limits; below the price are Buy Limits and Sell Stops.
- **Order execution:** whenever price reaches a pending order, that order is filled and joins the Buy basket or the Sell basket.
- **Basket take profit:** when a basket reaches its money TP or its price TP, whichever comes first, the EA closes that basket.
- **Grid repair:** after taking profit, the EA keeps the existing pending orders, replaces any missing ones and does not open new market orders.
- **Cross closing:** when drawdown reaches the set level, profit from the winning basket may be used to close the farthest losing order on the opposite side, reducing the load on the account.

**Example with gold at 4,000 and a grid distance of 5 price units** (each price level has a Buy-side and a Sell-side pending order):
- **4,010** and **4,005**: Buy Stop (Buy side), Sell Limit (Sell side).
- **4,000** (current price): open Buy (Buy side), open Sell (Sell side).
- **3,995** and **3,990**: Buy Limit (Buy side), Sell Stop (Sell side).

## 4. Parameter settings
Edit the parameters on the control panel, **then click ÁP DỤNG (APPLY)**. Changes take effect only after you click it.
- **Base lot:** the base volume, which is multiplied by the EA's lot multiplier sequence. Beginners should keep 0.01. A larger lot means higher risk.
- **Grid distance:** the distance between two adjacent orders. The default is 5 price units. Small: more orders, and drawdown grows quickly. Large: fewer orders, and profit is taken more slowly.
- **Money TP Buy / Sell:** closes a basket when its total profit reaches the set amount. Set separately for each side.
- **Price TP Buy / Sell:** closes a basket when price has moved the set distance from the basket's average price. Works alongside the money TP; whichever is reached first closes the basket.
- **Cross-close DD:** the drawdown level at which profit from the winning basket may be used to cut the farthest losing order on the other side. Low: losing orders are cleared early. High: the EA holds losses longer before clearing them.
- **News lock:** the number of minutes during which no grid orders are placed before and after HIGH-impact news. Recommended to keep on, especially for gold.

## 5. Control panel buttons
- **CẢ BUY + SELL (BOTH BUY + SELL):** trades in both directions. Normal mode.
- **CHỈ BUY (BUY ONLY):** trades only on the buy side. Use it when you expect the price to rise.
- **CHỈ SELL (SELL ONLY):** trades only on the sell side. Use it when you expect the price to fall.
- **XÓA PENDING BUY (DELETE BUY PENDINGS):** deletes the buy-side pending orders. Use it to stop adding orders on the buy side.
- **XÓA PENDING SELL (DELETE SELL PENDINGS):** deletes the sell-side pending orders. Use it to stop adding orders on the sell side.
- **ĐÓNG BUY (CLOSE BUY):** closes all open Buy positions. Use it to exit the buy basket, even at a loss.
- **ĐÓNG SELL (CLOSE SELL):** closes all open Sell positions. Use it to exit the sell basket, even at a loss.
- **ĐÓNG TẤT CẢ (CLOSE ALL):** closes all open positions and deletes all of the EA's pending orders. Use it in an emergency, or when you want to stop completely.
- **_** (minimize the panel): when you need to see the chart.
- **[ ]** (expand the panel): when you need to adjust parameters.
- **X** (hide the interface): when you do not need to see the panel.

> **The ĐÓNG (CLOSE) buttons immediately realize any floating loss, and this cannot be undone.** Read the button name carefully before you click.

## 6. Controlling the EA with 0.66 pending orders
Besides using the control panel, you can give the EA commands by manually placing a pending order with **exactly the order type, the 0.66 lot size and the price** shown below.
- **Sell Limit, lot 0.66, price 666666:** pauses the EA and keeps all orders unchanged. Delete this order to resume the EA.
- **Buy Stop, lot 0.66, price 16666:** switches to Buy only: deletes the Sell pending orders and keeps the filled Sell positions.
- **Sell Stop, lot 0.66, price 26666:** switches to Sell only: deletes the Buy pending orders and keeps the filled Buy positions.

How to place it:
- Open the order window (**F9**) on the same symbol the EA is running on.
- Select **Pending Order**, then choose the order type from the list above.
- Enter Volume **0.66** and the price from the list.
- Click **Place** and check that the order appears in the Trade tab.

## 7. News lock
- Turn on **KHÓA TIN (NEWS LOCK)** on the control panel.
- Enter the number of minutes to pause **before the news** and **after the news**.
- Click **ÁP DỤNG (APPLY)**.
- At the time of HIGH-impact news, the EA **deletes pending orders only**.
- Filled positions **remain open** and are still exposed to news volatility.
- When the lock period ends, the EA places the grid orders again automatically.

## 8. Suggested capital and lot size
- **Capital 200 USD, base lot 0.01:** high risk (the lowest of the three, but the account can still be wiped out).
- **Capital 200 USD, base lot 0.02:** very high risk.
- **Capital 200 USD, base lot 0.05:** extremely high, not recommended.

## 9. Daily routine
- Check the day's news calendar and make sure the News Lock is on.
- Check that MT5 is connected and the Algo Trading button is green.
- Check the drawdown, the number of open positions and the margin level.
- If the market is moving strongly in one direction, consider pausing the EA or switching to one-direction mode.
- At the weekend, consider reducing or partly closing positions to limit the risk of a Monday price gap.

## 10. Common problems
- **The EA does not appear in the Navigator:** check that the file is in MQL5/Experts, then click Refresh or reopen MT5.
- **The EA says it is not activated:** send your MT5 account number on the Bot EA page (or via Zalo 082-601-6666) to activate it.
- **A WebRequest error appears:** check that Allow WebRequest is ticked and that the correct URLs from Step 2 have been added.
- **The EA does not open trades:** check that Algo Trading is on, the market is open, the News Lock is not active and no 0.66 Sell Limit is pausing the EA.
- **The EA trades in only one direction:** check the CHỈ BUY (BUY ONLY) / CHỈ SELL (SELL ONLY) buttons and any 0.66 pending orders.
- **Pending orders disappear on their own:** the News Lock may be active, or you may have switched to one-direction mode.
- **Parameter changes do not take effect:** you have not clicked ÁP DỤNG (APPLY).
- **The EA stops when the computer is turned off:** run MT5 on a VPS.

## 11. Risk warning
${RISK_EN}

${contact(CONTACT_EN, 12)}`;

const GUIDE_ONE_CLICK = `> **Bán tự động nghĩa là:** bạn tự phân tích và tự quyết định vào lệnh. EA không tự tìm điểm vào, chỉ thực hiện khi bạn bấm nút.

Phiên bản 1.11 · MetaTrader 5 · BackComTrader

## 1. EA này làm gì?
Nam Anh One Click là bảng nút bấm gắn trên biểu đồ, giúp bạn:
- Vào lệnh **Buy / Sell** chỉ với 1 cú bấm, theo khối lượng bạn chọn.
- Đặt **cắt lỗ (SL) cho nhiều lệnh cùng lúc**, không phải sửa từng lệnh.
- Xem **tổng số lot đang mở** để kiểm soát khối lượng.

## 2. Cần chuẩn bị
- Máy tính Windows (hoặc Mac) đã cài **MetaTrader 5**. EA không chạy trên app MT5 điện thoại.
- Tài khoản MT5 đã đăng nhập. Người mới nên dùng **tài khoản demo** trước.
- File **NamAnh One Click.ex5** (nút tải ở đầu trang).

## 3. Cài đặt (khoảng 3 phút)
1. Mở MetaTrader 5, chọn **File → Open Data Folder** (Tệp → Mở thư mục dữ liệu).
2. Vào thư mục **MQL5 → Experts**.
3. Chép file .ex5 vào thư mục **Experts** đó.
4. Quay lại MT5, nhấn **Ctrl + N** để mở bảng Navigator. Chuột phải vào **Expert Advisors → Refresh**. Chưa thấy EA thì tắt MT5 rồi mở lại.
5. Vào **Tools → Options → Expert Advisors**, tích **Allow algorithmic trading**, bấm **OK**.
6. Bấm nút **Algo Trading** trên thanh công cụ để chuyển sang **màu xanh**.
7. Mở biểu đồ mã muốn giao dịch (ví dụ XAUUSD). Kéo EA từ Navigator thả vào biểu đồ.
8. Ở cửa sổ hiện ra, vào tab **Common**, tích **Allow Algo Trading**, bấm **OK**.
9. Bảng nút hiện trên biểu đồ là cài xong.

## 4. Làm quen với bảng điều khiển
Bảng có 6 phần, theo thứ tự từ trái sang phải: ① Total Lot, ② Sell, ③ Lot, ④ Buy, ⑤ Giá SL, ⑥ Set SL. Màu sắc và vị trí nút có thể khác đôi chút trên máy của bạn.
- **① Total Lot:** tổng lot các lệnh đang mở của mã trên biểu đồ (Buy + Sell). Chỉ để xem. Ví dụ Buy 0.02 và Sell 0.01 thì hiện 0.03.
- **② Sell:** mở lệnh bán tại giá thị trường (Bid). Bấm 1 lần = 1 lệnh. **Vào ngay, không hỏi lại.**
- **③ Lot:** khối lượng cho lệnh tiếp theo. Bấm vào ô, gõ số (ví dụ 0.01), nhấn Enter.
- **④ Buy:** mở lệnh mua tại giá thị trường (Ask). Bấm 1 lần = 1 lệnh. **Vào ngay, không hỏi lại.**
- **⑤ Giá SL:** mức giá muốn cắt lỗ. Nhập **giá**, không nhập số pip hay số tiền. Ví dụ 3590.
- **⑥ Set SL:** đặt SL theo giá ở ô ⑤ cho các lệnh đang mở của mã trên biểu đồ. Nhập giá xong mới bấm.

## 5. Cách sử dụng từng bước
Các mức giá dưới đây chỉ là số ví dụ để dễ hiểu.

### Tình huống 1: Mua (Buy) có cắt lỗ
1. Giá vàng đang 3600, bạn nhận định giá tăng.
2. Gõ 0.01 vào ô Lot, bấm **Buy**.
3. Gõ 3590 vào ô Giá SL (**thấp hơn** giá hiện tại), bấm **Set SL**.
4. Kiểm tra cột **S/L** trong tab **Trade** (Ctrl + T): thấy 3590 là đã đặt thành công.

### Tình huống 2: Bán (Sell) có cắt lỗ
1. Giá vàng đang 3600, bạn nhận định giá giảm.
2. Gõ 0.01 vào ô Lot, bấm **Sell**.
3. Gõ 3610 vào ô Giá SL (**cao hơn** giá hiện tại), bấm **Set SL**.
4. Kiểm tra cột **S/L** trong tab Trade.

### Tình huống 3: Đang có nhiều lệnh, muốn dời SL một lượt
1. Bạn có 5 lệnh Buy, giá đã lên 3620.
2. Gõ 3605 vào ô Giá SL, bấm **Set SL**.
3. Cả 5 lệnh nhận cùng mức SL 3605, SL cũ được thay bằng giá mới.

### Tình huống 4: Đang có cả Buy và Sell
Một mức giá thường chỉ hợp lệ cho một phía. Nhập giá dưới thị trường thì chỉ lệnh Buy nhận SL, nhập giá trên thị trường thì chỉ lệnh Sell nhận SL. Sau khi bấm luôn xem lại cột S/L của từng lệnh.

## 6. Quy tắc nhớ nhanh
> **BUY → SL nằm DƯỚI giá hiện tại.**
> **SELL → SL nằm TRÊN giá hiện tại.**
> **Mở thêm lệnh mới → bấm Set SL lại** (lệnh mở sau không tự có SL).

## 7. EA không làm những việc này
- Không tự phân tích, không tự vào lệnh.
- Không tự đặt SL khi bạn chưa bấm Set SL.
- Đóng lệnh và đặt chốt lời (TP): bạn thao tác trong tab **Trade** của MT5.
- Gỡ EA hoặc tắt bảng **không đóng các lệnh đang mở**.

## 8. Lỗi thường gặp
- **Không thấy EA trong Navigator:** kiểm tra file đã nằm đúng MQL5 → Experts chưa, Refresh hoặc mở lại MT5.
- **Không thấy bảng nút:** kéo EA vào biểu đồ lại, phóng to cửa sổ biểu đồ.
- **Bấm Buy/Sell không vào lệnh:** bật Algo Trading (xanh); tích Allow Algo Trading ở tab Common; kiểm tra không đăng nhập bằng mật khẩu chỉ xem (investor).
- **Báo Not enough money:** không đủ ký quỹ, giảm lot hoặc kiểm tra số dư.
- **Báo Invalid volume:** lot sai mức sàn cho phép, nhập lại, ví dụ 0.01.
- **Báo Market closed:** thị trường đang đóng cửa (cuối tuần, giờ nghỉ).
- **Set SL không ăn / Invalid stops:** SL sai phía hoặc quá sát giá. Buy đặt dưới, Sell đặt trên, nới xa giá hơn.
- **Sell xong lệnh Buy biến mất:** tài khoản loại Netting tự bù trừ hai chiều. Muốn giữ cả Buy và Sell thì dùng tài khoản Hedging.
- **Vẫn chưa xử lý được:** xem tab **Experts** và **Journal**, chụp màn hình gửi Support.

## 9. Lưu ý an toàn
- Tập trên **demo** cho quen tay trước khi dùng tài khoản thật.
- **Nhìn lại ô Lot trước mỗi lần bấm.** Gõ nhầm 0.1 thành 1.0 là khối lượng gấp 10 lần.
- Đặt SL ngay sau khi vào lệnh. Không bấm liên tục khi mạng chậm, hãy xem tab Trade trước.
- Khi tin mạnh hoặc giá nhảy gap, lệnh và SL có thể khớp lệch giá.
- Đây là công cụ hỗ trợ thao tác, không phải tín hiệu hay lời khuyên đầu tư và không cam kết lợi nhuận. Giao dịch Forex/CFD có đòn bẩy rủi ro cao, bạn có thể mất toàn bộ vốn và tự chịu trách nhiệm với lệnh của mình.

${contact(CONTACT_VI.replace('## {N}. Liên hệ hỗ trợ', '## {N}. Hỗ trợ'), 10)}`;

const GUIDE_ONE_CLICK_EN = `> **Semi-automated means:** you do your own analysis and make your own trading decisions. The EA does not look for entries; it only acts when you click a button.

Version 1.11 · MetaTrader 5 · BackComTrader

## 1. What does this EA do?
Nam Anh One Click is a button panel attached to your chart. It helps you:
- Open a **Buy** or **Sell** order with a single click, using the lot size you choose.
- Set a **stop loss (SL) for multiple orders at once**, without editing them one by one.
- See the **total open lots** so you can control your position size.

## 2. What you need
- A Windows (or Mac) computer with **MetaTrader 5** installed. The EA does not run on the MT5 mobile app.
- A logged-in MT5 account. Beginners should start with a **demo account**.
- The **NamAnh One Click.ex5** file (download button at the top of the page).

## 3. Installation (about 3 minutes)
1. Open MetaTrader 5 and select **File → Open Data Folder**.
2. Go to the **MQL5 → Experts** folder.
3. Copy the .ex5 file into that **Experts** folder.
4. Return to MT5 and press **Ctrl + N** to open the Navigator. Right-click **Expert Advisors → Refresh**. If the EA does not appear, close MT5 and open it again.
5. Go to **Tools → Options → Expert Advisors**, tick **Allow algorithmic trading**, and click **OK**.
6. Click the **Algo Trading** button on the toolbar so that it turns **green**.
7. Open the chart of the symbol you want to trade (for example, XAUUSD). Drag the EA from the Navigator and drop it onto the chart.
8. In the window that appears, open the **Common** tab, tick **Allow Algo Trading**, and click **OK**.
9. When the button panel appears on the chart, the installation is complete.

## 4. Getting to know the control panel
The panel has 6 parts, from left to right: ① Total Lot, ② Sell, ③ Lot, ④ Buy, ⑤ SL price, ⑥ Set SL. The colors and button positions may look slightly different on your screen.
- **① Total Lot:** total lots of open positions for the chart symbol (Buy + Sell). View only. For example, Buy 0.02 and Sell 0.01 will show 0.03.
- **② Sell:** opens a sell order at the market price (Bid). One click = one order. **It executes immediately, with no confirmation.**
- **③ Lot:** lot size for the next order. Click the field, type a number (for example, 0.01), and press Enter.
- **④ Buy:** opens a buy order at the market price (Ask). One click = one order. **It executes immediately, with no confirmation.**
- **⑤ SL price:** the price at which you want to cut your loss. Enter a **price**, not a number of pips or an amount of money. For example, 3590.
- **⑥ Set SL:** sets the SL at the price in field ⑤ for the open positions of the chart symbol. Click only after you have entered the price.

## 5. Step-by-step instructions
The prices below are examples only, to make the steps easy to follow.

### Scenario 1: Buy with a stop loss
1. Gold is at 3600 and you expect the price to rise.
2. Type 0.01 in the Lot field and click **Buy**.
3. Type 3590 in the SL price field (**below** the current price) and click **Set SL**.
4. Check the **S/L** column in the **Trade** tab (Ctrl + T). If it shows 3590, the stop loss has been set.

### Scenario 2: Sell with a stop loss
1. Gold is at 3600 and you expect the price to fall.
2. Type 0.01 in the Lot field and click **Sell**.
3. Type 3610 in the SL price field (**above** the current price) and click **Set SL**.
4. Check the **S/L** column in the Trade tab.

### Scenario 3: Moving the SL of several orders at once
1. You have 5 Buy orders, and the price has risen to 3620.
2. Type 3605 in the SL price field and click **Set SL**.
3. All 5 orders receive the same SL of 3605, and the old SL is replaced by the new price.

### Scenario 4: Holding both Buy and Sell orders
A single price is usually valid for only one side. If you enter a price below the market, only the Buy orders receive the SL; if you enter a price above the market, only the Sell orders receive it. After clicking, always check the S/L column of each order.

## 6. Quick rules to remember
> **BUY → SL goes BELOW the current price.**
> **SELL → SL goes ABOVE the current price.**
> **After opening a new order, click Set SL again** (new orders do not get an SL automatically).

## 7. What this EA does not do
- It does not analyze the market or open orders on its own.
- It does not set an SL until you click Set SL.
- Closing orders and setting take profit (TP) are done in the **Trade** tab of MT5.
- Removing the EA or closing the panel **does not close your open positions**.

## 8. Common problems
- **The EA does not appear in the Navigator:** check that the file is in MQL5 → Experts, then click Refresh or restart MT5.
- **The button panel does not appear:** drag the EA onto the chart again and enlarge the chart window.
- **Clicking Buy/Sell does not open an order:** turn on Algo Trading (green); tick Allow Algo Trading on the Common tab; make sure you are not logged in with the read-only (investor) password.
- **"Not enough money" message:** insufficient margin. Reduce the lot size or check your balance.
- **"Invalid volume" message:** the lot size is not allowed by your broker. Enter it again, for example 0.01.
- **"Market closed" message:** the market is closed (weekend or daily break).
- **Set SL does not work / "Invalid stops":** the SL is on the wrong side or too close to the price. Place it below for Buy and above for Sell, and move it farther from the price.
- **A Buy order disappears after you open a Sell:** netting accounts automatically offset opposite positions. To hold both Buy and Sell orders, use a Hedging account.
- **Still not solved:** check the **Experts** and **Journal** tabs, take a screenshot, and send it to Support.

## 9. Safety notes
- Practice on a **demo** account until you are comfortable before using a real account.
- **Check the Lot field before every click.** Typing 1.0 instead of 0.1 makes the position 10 times larger.
- Set your SL right after opening an order. If your connection is slow, do not click repeatedly; check the Trade tab first.
- During major news or price gaps, orders and stop losses may be filled at a different price.
- This is an order execution tool. It is not a trading signal or investment advice, and it does not guarantee any profit. Leveraged Forex/CFD trading carries a high level of risk; you may lose all your capital, and you are responsible for your own trades.

${contact(CONTACT_EN, 10)}`;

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

> This is a grid EA: the floating loss can grow very fast when price runs one way. Read the guide below carefully and try it on a demo account first.`,
  steps: [], // the install steps are part of the guide
  guide: GUIDE_SUPER_PROFIT_EN,
  faq: [
    { q: 'Does it run on MT4 or on a phone?', a: 'No. The `.ex5` file only runs on **MetaTrader 5** installed on a Windows PC or VPS. The MT5 phone app cannot run an EA.' },
    { q: 'Why does the bot say it is not activated?', a: 'The bot only runs on an MT5 account that an admin added to the activation list. Send your MT5 account number on the [Bot EA page](/app/bot-ea#kich-hoat) and you are notified when it is done. Also check that WebRequest is allowed for `https://script.google.com` and `https://googleusercontent.com`.' },
  ],
  disclaimer: RISK_EN,
};

const ONE_CLICK_VI = {
  summary: 'Bot EA bán tự động Nam Anh One Click cho MetaTrader 5: bảng nút bấm trên biểu đồ để vào lệnh Buy / Sell bằng 1 cú bấm và đặt cắt lỗ cho nhiều lệnh cùng lúc. Miễn phí cho đối tác BackComTrader.',
  features: [
    'Vào lệnh Buy / Sell chỉ với 1 cú bấm, theo lot bạn chọn',
    'Đặt cắt lỗ (SL) cho nhiều lệnh cùng lúc',
    'Xem tổng số lot đang mở ngay trên biểu đồ',
    'Bán tự động: bạn tự quyết định vào lệnh, EA chỉ thực hiện khi bạn bấm nút',
    'Miễn phí cho đối tác BackComTrader',
  ],
  about: `**EA Nam Anh One Click** là Bot EA cho **MetaTrader 5** do **Nam Anh Investor** phát triển.

${ACTIVATE_VI}

> Đây là công cụ bán tự động: EA không tự tìm điểm vào, chỉ thực hiện khi bạn bấm nút. Hãy đọc hướng dẫn bên dưới và chạy thử trên tài khoản demo trước khi dùng tiền thật.`,
  steps: [], // the install steps are part of the guide
  guide: GUIDE_ONE_CLICK,
  faq: [
    { q: 'Bot chạy trên MT4 hoặc điện thoại được không?', a: 'Không. File `.ex5` chỉ chạy trên **MetaTrader 5** cài trên máy tính Windows hoặc VPS. App MT5 trên điện thoại không chạy được EA.' },
    { q: 'Vì sao bot báo chưa kích hoạt?', a: 'Bot chỉ chạy trên tài khoản MT5 đã được admin thêm vào danh sách kích hoạt. Gửi số tài khoản MT5 tại [trang Bot EA](/vi/app/bot-ea#kich-hoat), khi xong bạn nhận thông báo. Kiểm tra thêm bạn đã cho phép WebRequest đến `https://script.google.com` và `https://googleusercontent.com`.' },
  ],
  disclaimer: 'Giao dịch Forex và vàng có đòn bẩy rủi ro rất cao và bạn có thể mất toàn bộ vốn. EA là công cụ hỗ trợ, không phải lời khuyên đầu tư và không cam kết lợi nhuận. Người dùng tự quyết định cài đặt và tự chịu trách nhiệm với kết quả giao dịch. Chỉ dùng số tiền bạn chấp nhận mất.',
};
const ONE_CLICK_EN = {
  summary: 'Nam Anh One Click, a semi-automated Bot EA for MetaTrader 5: a button panel on the chart to open Buy / Sell with one click and set a stop loss for several orders at once. Free for BackComTrader partners.',
  features: [
    'Open Buy / Sell with a single click, using the lot size you choose',
    'Set a stop loss (SL) for several orders at once',
    'See the total open lots right on the chart',
    'Semi-automated: you decide each entry, the EA only acts when you click',
    'Free for BackComTrader partners',
  ],
  about: `**EA Nam Anh One Click** is a Bot EA for **MetaTrader 5** by **Nam Anh Investor**.

${ACTIVATE_EN}

> This is a semi-automated tool: the EA does not look for entries and only acts when you click a button. Read the guide below and try it on a demo account before using real money.`,
  steps: [], // the install steps are part of the guide
  guide: GUIDE_ONE_CLICK_EN,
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
