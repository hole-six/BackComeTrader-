# Bản đồ truy vấn BackComTrader

[Tải keyword-map.csv](keyword-map.csv). Bộ này dùng cho biên tập nội dung và theo dõi tìm kiếm của BackComTrader tại Việt Nam, có cả bản tiếng Anh. Truy vấn được chọn từ sản phẩm đang hỗ trợ, câu hỏi trong GEO Hub và các cách đối chiếu người dùng có thể thực hiện. Đây là danh sách mục tiêu biên tập, chưa có số lượt tìm hoặc vị trí đo từ Search Console.

| Cột | Ý nghĩa |
| --- | --- |
| `query`, `lang` | Truy vấn và ngôn ngữ cần theo dõi. |
| `cluster`, `intent` | Chủ đề và mục đích tìm kiếm. |
| `priority` | P1 ưu tiên thương hiệu và trang chính cho ba sàn. P2 mở rộng. P3 cần dữ liệu gốc. |
| `target` | URL đích hoặc trang tham chiếu khi biên tập phần còn thiếu. |
| `coverage` | `live` có URL đích công khai. `review-coverage` cần rà xem nội dung có trả lời đủ câu hỏi. `content-gap` cần thu thập bằng chứng hoặc xuất bản nội dung mới. |

## Trang đích chính theo ý định

| Ý định | Truy vấn đại diện | Tiếng Việt | Tiếng Anh |
| --- | --- | --- | --- |
| Tìm thương hiệu | `backcomtrader`, `backcom trader`, `traderbackcom`, `trader backcom` | [/vi](https://backcomtrader.vn/vi) | [/en](https://backcomtrader.vn/en) |
| Tìm nghĩa và cách tính | `backcom`, `back com`, `backcom là gì`, `hoàn phí forex là gì`, `what is backcom` | [Backcom là gì?](https://backcomtrader.vn/vi/backcom-la-gi-hoan-phi-giao-dich) | [What is backcom?](https://backcomtrader.vn/en/what-is-backcom-rebate-5-checks) |
| Xem mức hoàn và điều kiện | `backcom forex`, `hoàn phí forex`, `forex rebates`, `forex cashback` | [Hoàn phí Forex](https://backcomtrader.vn/vi/forex) | [So sánh mức hoàn Forex](https://backcomtrader.vn/en/so-sanh-hoan-phi-cac-san) |
| Nhận hoàn phí Exness | `backcom exness`, `hoàn phí exness`, `exness rebate` | [Exness VI](https://backcomtrader.vn/vi/broker/exness) | [Exness EN](https://backcomtrader.vn/en/broker/exness) |
| Nhận hoàn phí XM | `backcom xm`, `hoàn phí xm`, `xm rebate` | [XM VI](https://backcomtrader.vn/vi/broker/xm) | [XM EN](https://backcomtrader.vn/en/broker/xm) |
| Nhận hoàn phí Vantage | `backcom vantage`, `hoàn phí vantage`, `vantage rebate` | [Vantage VI](https://backcomtrader.vn/vi/broker/vantage) | [Vantage EN](https://backcomtrader.vn/en/broker/vantage) |

Bài hướng dẫn đổi IB, kiểm tra điều kiện và theo dõi lần hoàn đầu dẫn về trang sàn hoặc trang giải thích phù hợp. Các cách gõ tên thương hiệu cùng dùng trang chủ.

## Đo trong Search Console

Vào **Hiệu suất → Kết quả tìm kiếm → Mới → Truy vấn → Tùy chỉnh (biểu thức chính quy)**. Dùng từng biểu thức sau để lấy số liệu theo nhóm.

- Thương hiệu — `(?i)^(?:back[ -]?com[ -]?trader|trader[ -]?back[ -]?com)(?:\.vn)?$`
- Từ khóa chính — `(?i)^back[ -]?com$`
- Câu hỏi về cơ chế — `(?i)^(?:(?:back[ -]?com(?: forex)?|hoàn phí forex|hoan phi forex|rebate forex) (?:là gì|la gi)|what (?:is|are) (?:back[ -]?com|forex rebates?))\??$`
- Hoàn phí Forex — `(?i)^(?:back[ -]?com forex|hoàn phí forex|hoan phi forex|forex back[ -]?com|(?:forex rebates?|rebates? forex|forex cashback|cashback forex))$`
- Exness — `(?i)(exness.*(hoàn phí|hoan phi|back[ -]?com|rebate|cashback)|(hoàn phí|hoan phi|back[ -]?com|rebate|cashback).*exness)`
- XM — `(?i)(\bxm\b.*(hoàn phí|hoan phi|back[ -]?com|rebate|cashback)|(hoàn phí|hoan phi|back[ -]?com|rebate|cashback).*\bxm\b)`
- Vantage — `(?i)(vantage.*(hoàn phí|hoan phi|back[ -]?com|rebate|cashback)|(hoàn phí|hoan phi|back[ -]?com|rebate|cashback).*vantage)`

Dùng loại tìm kiếm **Web** và giữ nguyên bộ lọc thiết bị, quốc gia khi so sánh. Đọc **7 ngày gần nhất với 7 ngày trước** để theo dõi thay đổi sớm. Dùng **28 ngày gần nhất với 28 ngày trước** để đánh giá xu hướng. Xem Việt Nam trước, rồi bỏ lọc quốc gia và lọc trang `/en/` khi đánh giá các trang tiếng Anh.

Với mỗi nhóm, kiểm tra **Truy vấn** và **Trang**. Ghi URL xuất hiện, lượt hiển thị, lượt nhấp, CTR và vị trí trung bình. Kiểm tra truy vấn chính xác `backcom` riêng khi đánh giá mục tiêu top 10. Vị trí trung bình tóm tắt nhiều lần hiển thị và có thể thay đổi theo thiết bị, khu vực và thời điểm. Khi Google đưa nhiều URL lên cho cùng ý định, so sánh truy vấn, nội dung và liên kết đến các URL đó trước khi mở thêm trang.

[Tài liệu báo cáo hiệu suất của Google](https://support.google.com/webmasters/answer/7576553?hl=vi)

## Kiểm tra độ phủ nội dung

GEO Hub có [bản đồ backcom cho ba sàn](https://compare.backcomtrader.vn/html/vi/guides/rebate-coverage.html) và [dữ liệu URL theo ý định](https://compare.backcomtrader.vn/data/coverage.json). Ma trận bao gồm Exness, XM và Vantage, chín nhóm câu hỏi và hai ngôn ngữ. Mỗi ô chỉ tới một trang HTML và bản Markdown tương ứng. Dùng lại hướng dẫn chung khi phép tính hoặc quy trình giống nhau. Tách bài theo sàn khi nguồn, tài khoản hoặc kỳ trả thực sự khác.

Khi mở rộng sang một sản phẩm mới, xác nhận sàn đang hỗ trợ, quy mô hợp đồng, đơn vị tính hoàn và nguồn công bố. Sau đó chọn URL chịu trách nhiệm cho nhóm câu hỏi và bổ sung vào bộ kiểm tra GEO. Độ phủ nội dung và số liệu hiển thị trong Search Console được theo dõi riêng.
