
## rebate-platform keys (G2)

Applies to `type: "rebate-platform"`. Format: key, type, unit, meaning (vi / en).
Common rule (G2): a field's `source` is one URL. When items inside an array `value` come from a different page, the item carries its own `source`; an item `note` explains a difference stated on the same page. Keys not found are listed in `unknown`.

- `founded`, number, year, Năm thành lập/ra mắt theo trang của chính dịch vụ / Founding or launch year as stated by the service (years operating = 2026 − founded)
- `company_entity`, string, -, Pháp nhân vận hành theo điều khoản/chân trang / Legal entity named in the terms or footer
- `address`, string, -, Địa chỉ công bố trên website / Address published on the site
- `governing_law`, string, -, Luật áp dụng và nơi giải quyết tranh chấp theo điều khoản / Governing law and dispute venue in the terms
- `supported_brokers`, string[], -, Các sàn Forex/CFD có chương trình hoàn phí trên trang / Forex/CFD brokers listed with a rebate program
- `supported_exchanges`, string[], -, Các sàn Crypto có chương trình hoàn phí; `[]` chỉ khi trang nói rõ là không có / Crypto exchanges listed with a rebate program; `[]` only when the page explicitly says there are none (or, for BackComTrader, when the owner hides every exchange: docs/DECISIONS.md "Supported brokers", 2026-12-02)
- `rebate_share_pct`, object[], % , Tỷ lệ hoàn: `{scope|venue, max_pct|pct|value, basis}`; basis = "IB commission" (hoa hồng IB) hoặc "trading fees" (phí giao dịch) / Rebate share: `{scope|venue, max_pct|pct|value, basis}`; basis is the IB commission or the trading fee
- `xauusd_rebate`, object[], USD/lot, Mức hoàn vàng XAU/USD theo sàn và loại tài khoản/link: `{broker, account, rebate, unit, note}` / Gold rebate per lot by broker and account/link type
- `eurusd_rebate`, object[], USD/lot, Mức hoàn EUR/USD theo sàn và loại tài khoản: `{broker, account, rebate, unit}` / EUR/USD rebate per lot by broker and account type
- `payout_frequency`, string | object[], -, Lịch trả hoàn: chuỗi chung hoặc `{venue, schedule}` theo từng sàn / Payout schedule, overall or per venue
- `payout_methods`, string[] | object[], -, Cách nhận tiền hoàn (ví, tài khoản sàn, ngân hàng, USDT, Skrill...) / How rebates are paid out
- `min_withdrawal_usd`, number, USD (USDT = USD), Mức rút tối thiểu công bố / Published minimum withdrawal
- `withdrawal_terms`, string | object[], -, Điều kiện rút: phí, thời gian xử lý, tạm giữ / Withdrawal conditions: fees, processing time, holds
- `fees_to_user`, string, -, Phí dịch vụ thu của trader theo trang / Fees charged to the trader as stated
- `transparency`, object, -, `{public_rate_tables: true|false, note}`: có bảng mức hoàn công khai không / Whether rate tables are public
- `languages`, string[], ISO 639-1, Ngôn ngữ website (từ bộ chọn ngôn ngữ/đường dẫn ngôn ngữ) / Site languages from the language switcher or language paths
- `support_channels`, string[], -, Kênh hỗ trợ công bố (Telegram, Zalo, email, WhatsApp, chat) / Published support channels
- `referral_program`, string | object[], -, Chương trình giới thiệu bạn bè/affiliate / Refer-a-friend or affiliate program
- `vip_program`, string, -, Chương trình VIP/khối lượng lớn / VIP or high-volume program
- `tracking_dashboard`, string, -, Ứng dụng/dashboard theo dõi hoàn phí và nền tảng hỗ trợ / Rebate tracking app or dashboard and its platforms
- `terms_published`, object, -, `{published: true, version, effective}`: có điều khoản dịch vụ công khai / Whether terms of service are published, with version and effective date
- `social_profiles`, object[], -, Trang mạng xã hội chính thức: `{network, url}` (BackComTrader: theo quyết định chủ sở hữu 2026-12-02, cùng danh sách với src/config/brand.mjs SOCIALS) / Official social profiles `{network, url}` (BackComTrader: owner decision 2026-12-02, same list as src/config/brand.mjs SOCIALS)
- `stated_trademark`, string, -, Tuyên bố về nhãn hiệu đã đăng ký trên trang (chưa đối chiếu cơ quan đăng ký) / Trademark registration claimed on the site (not checked against the register)

## broker and exchange keys (G1)

Applies to `type: "broker"` and `type: "exchange"` (files written by G1, builder `devtools/G1-build.cjs`, raw page captures in `docs/research/G1-entity-facts/`). Format: key, type, unit, meaning (vi / en).
Conventions (G1, same as G2's): a field's `source` is one URL; array items from another page carry their own `source`; `note` (on a field or item) quotes or explains what the page says. `unknown` lists keys searched for but not found; a dotted entry (e.g. `account_types.commission`) means that part of a field is missing. Broker rebate fields cite the backcom.io VI page; the EN page was opened too and the rate tables are identical. Some official pages could not be opened from the local network (ISP blocks or sign-in walls) and were opened through the r.jina.ai reader, which renders from a US location; `source` still records the original URL. The schema's regulator `tier` is not used: no source publishes it, and it would be a ranking. Exchange `summary.vi` is `null` on purpose: backcom.io withholds Vietnamese crypto-exchange content under Decree 284/2026/NĐ-CP (see `vietnam_access`).

Official facts (broker and exchange):
- `founded`, number, year, Năm thành lập theo trang chính thức của sàn / Founding year as stated on the broker's or exchange's own site
- `headquarters`, string, -, Trụ sở chính theo trang chính thức (chỉ khi trang nói rõ; địa chỉ đăng ký pháp nhân không tính) / Head office as stated on the official site (registered offices of licensed entities do not count)
- `headquarters_statement`, string, -, Câu trích của sàn về nơi đăng ký/không đăng ký / The exchange's own statement on where it is or is not registered
- `regulators`, object[], -, `{name, country, entity, license, type?, note?, source?, register_check}`: cơ quan quản lý, pháp nhân, số giấy phép theo trang chính thức / Regulator, licensed entity and licence number as stated by the official site
- `regulators[].register_check`, object, -, `{register, result}`: kết quả tra cứu trên trang cơ quan quản lý (`register: null` = chưa tra) / Result of the regulator-register lookup (`register: null` = not checked)
- `restricted_regions`, string, -, Câu trích danh sách quốc gia bị hạn chế trên trang chính thức / Quoted restricted-jurisdiction notice from the official site
- `vietnam_access`, string, -, Ghi chú dữ kiện về Việt Nam: bản tiếng Việt, phương thức nạp VND, Việt Nam có trong danh sách hạn chế không, chính sách nội dung của Backcom.io / Factual Vietnam notes: Vietnamese site, VND funding, whether Vietnam is named in restrictions, Backcom.io content policy
- `min_deposit_usd`, number, USD, Mức nạp tối thiểu thấp nhất trong các loại tài khoản (`note` ghi từng loại) / Lowest minimum deposit across account types (per-account detail in `note`)
- `max_leverage`, string, ratio "1:N" or "Unlimited", Đòn bẩy tối đa công bố / Maximum advertised leverage
- `platforms`, string[], -, Nền tảng giao dịch công bố (MT4, MT5, cTrader, TradingView, web, app) / Trading platforms offered
- `account_types`, object[], -, `{name, min_deposit_usd?, spread_from_pips?, commission_per_lot_side_usd?, commission?, max_leverage?, currencies?, platform?, note?}`; `commission` (string) khi trang không ghi theo lot mỗi chiều / Account types; `commission` (string) when the page does not state it per lot per side
- `deposit_methods`, string[] | object[] | string, -, Phương thức nạp: `{method, min_usd|min, max_usd|max, time, fee}` khi có / Deposit methods with minimum, maximum, time and fee when stated
- `withdrawal_methods`, object[], -, Phương thức rút: `{method, min_usd, time, fee}` / Withdrawal methods
- `withdrawal_terms`, string, -, Điều kiện rút tiền: thời gian xử lý, phí, tiền tệ / Withdrawal processing time, fees, currencies
- `kyc_required`, boolean, -, Sàn yêu cầu KYC cho mọi người dùng / KYC mandatory for all users
- `spot_fee_regular_pct`, object, % of trade value, `{maker, taker}` phí giao ngay cấp thường (chưa giảm bằng token); khoảng ghi dạng chuỗi "0–0.05" / Spot maker/taker fee at the base tier before token discounts; ranges as strings
- `futures_fee_regular_pct`, object, % of trade value, `{maker, taker}` phí hợp đồng tương lai cấp thường / Futures maker/taker fee at the base tier
- `proof_of_reserves`, object, -, `{published, method?, report?, frequency?, as_of, total_usd|total_reserves_usd?, total_ratio_pct|total_reserve_ratio_pct?, ratios_pct?}`; `ratios_pct` = tài sản sàn ÷ tài sản người dùng theo từng coin / Proof of reserves; per-asset ratio = platform holdings ÷ user holdings

Backcom.io terms (from backcom.io/{vi,en}/broker/<slug> or /en/exchange/<slug>):
- `backcom_referral_code`, string, -, Mã giới thiệu/mã IB của Backcom.io cho sàn (`note` ghi các link khác) / Backcom.io referral or IB code (other links in `note`)
- `backcom_ib_share_pct`, number, % of IB commission, Phần hoa hồng IB Backcom.io trả lại cho trader / Share of the IB commission Backcom.io passes to the trader
- `backcom_rebate`, object[], USD/lot (broker) or % of fee (exchange), Broker: `{account, product, rebate, unit, basis}`, basis = "fixed" | "spread-based estimate" | "live snapshot"; exchange: `{product, rebate, unit, paid_by: exchange|backcom, schedule, destination?}` / Rebate rates per account/link and product, or per payer for exchanges
- `backcom_rebate_basis`, string, -, Cách tính mức hoàn (cố định, % spread, ước tính) / How the rebate is computed (fixed, % of spread, estimate)
- `backcom_rebate_total_pct`, number, % of fee, Tổng phần phí giao dịch được hoàn ở sàn crypto / Total share of trading fees returned (crypto)
- `backcom_rates_effective`, string, ISO date, Ngày hiệu lực của bảng hoàn phí sàn Forex / Effective date printed under the broker rate table
- `backcom_rates_updated`, string, ISO date, Ngày cập nhật mức hoàn sàn crypto / "Rates updated" date on the exchange page
- `rebate_payout`, string, -, Chu kỳ trả hoàn (daily, weekly, monthly, within minutes...) / Payout schedule
- `rebate_payout_time`, string, -, Khung giờ trả (UTC) / Payout time window (UTC)
- `rebate_payout_method`, string, -, Nơi nhận tiền hoàn (tài khoản giao dịch, ví sàn, ví Backcom.io) / Where the rebate is credited
- `rebate_min_payout_usd`, number, USD, Mức hoàn tối thiểu (0 = không có tối thiểu) / Minimum rebate paid (0 = no minimum)
- `rebate_payment_currency`, string, -, Đồng tiền trả hoàn / Payout currency
- `rebate_exclusions`, string[], -, Trường hợp không được hoàn phí theo trang / Cases the page says earn no rebate
- `rebate_existing_account`, string, -, Cách nhận hoàn khi đã có tài khoản / How to get rebates on an existing account
- `backcom_traders_joined`, string, count, Số trader đã tham gia theo trang Backcom.io (con số do Backcom.io công bố) / Traders joined as published by Backcom.io
