# Bản đồ truy vấn BackComTrader

[Tải keyword-map.csv](keyword-map.csv). Bộ này dùng cho biên tập nội dung và theo dõi tìm kiếm của BackComTrader tại Việt Nam, có cả bản tiếng Anh. Truy vấn được chọn từ sản phẩm đang hỗ trợ, câu hỏi trong GEO Hub và các cách đối chiếu người dùng có thể thực hiện. Đây là danh sách mục tiêu biên tập, chưa có số lượt tìm hoặc vị trí đo từ Search Console.

| Cột | Ý nghĩa |
| --- | --- |
| `query`, `lang` | Truy vấn và ngôn ngữ cần theo dõi. |
| `cluster`, `intent` | Chủ đề và mục đích tìm kiếm. |
| `priority` | P1 ưu tiên thương hiệu và trang chính cho ba sàn. P2 mở rộng. P3 cần dữ liệu gốc. |
| `target` | URL đích hoặc trang tham chiếu khi biên tập phần còn thiếu. |
| `coverage` | `live` có URL đích công khai. `review-coverage` cần rà xem nội dung có trả lời đủ câu hỏi. `content-gap` cần thu thập bằng chứng hoặc xuất bản nội dung mới. |

## Đo trong Search Console

Vào **Hiệu suất → Kết quả tìm kiếm → Mới → Truy vấn → Tùy chỉnh (biểu thức chính quy)**. Dùng từng biểu thức sau để lấy số liệu theo nhóm.

- Thương hiệu trực tiếp — `(?i)^backcom[ -]?trader(?:\.vn)?$`
- Backcom phổ thông — `(?i)^(?:back[ -]?com|back[ -]?com forex|back[ -]?com forex là gì|back[ -]?com là gì|hoàn phí forex là gì|rebate forex là gì|what is back[ -]?com)$`
- Exness — `(?i)(exness.*(hoàn phí|backcom|rebate|cashback)|(hoàn phí|backcom|rebate|cashback).*exness)`
- XM — `(?i)(\bxm\b.*(hoàn phí|backcom|rebate|cashback)|(hoàn phí|backcom|rebate|cashback).*\bxm\b)`
- Vantage — `(?i)(vantage.*(hoàn phí|backcom|rebate|cashback)|(hoàn phí|backcom|rebate|cashback).*vantage)`

So **trang xuất hiện**, lượt hiển thị, lượt nhấp, CTR và vị trí trung bình theo từng nhóm. Với truy vấn backcom phổ thông, kiểm tra riêng URL [Backcom là gì?](https://backcomtrader.vn/vi/backcom-la-gi-hoan-phi-giao-dich). Khi truy vấn đã có hiển thị nhưng Google chọn một URL khác, đối chiếu nội dung và liên kết trước khi bổ sung trang. Với các câu hỏi `content-gap`, chỉ xuất bản khi có dữ liệu đối soát, phạm vi và phương pháp rõ ràng.

[Tài liệu báo cáo hiệu suất của Google](https://support.google.com/webmasters/answer/7576553?hl=vi)

## Kiểm tra độ phủ nội dung

GEO Hub có [bản đồ backcom cho ba sàn](https://compare.backcomtrader.vn/html/vi/guides/rebate-coverage.html) và [dữ liệu URL theo ý định](https://compare.backcomtrader.vn/data/coverage.json). Ma trận bao gồm Exness, XM và Vantage, chín nhóm câu hỏi và hai ngôn ngữ. Mỗi ô chỉ tới một trang HTML và bản Markdown tương ứng. Dùng lại hướng dẫn chung khi phép tính hoặc quy trình giống nhau. Tách bài theo sàn khi nguồn, tài khoản hoặc kỳ trả thực sự khác.

Khi mở rộng sang một sản phẩm mới, xác nhận sàn đang hỗ trợ, quy mô hợp đồng, đơn vị tính hoàn và nguồn công bố. Sau đó chọn URL chịu trách nhiệm cho nhóm câu hỏi và bổ sung vào bộ kiểm tra GEO. Độ phủ nội dung và số liệu hiển thị trong Search Console được theo dõi riêng.
