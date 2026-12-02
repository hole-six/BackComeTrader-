import { BACKCOM_EXPLAINER } from '../../src/config/geo-hub.mjs';

const EXNESS_ACCOUNT_TERMS = 'https://www.exness.global/cdn/media/exnesssc/exness_sc_client_agreement.pdf#page=37';
const EXNESS_VERIFICATION = 'https://get.exness.help/hc/en-us/articles/10987002272156-Security-types';
const XM_SUPPORT = 'https://www.xm.com/support';
const VANTAGE_SUPPORT = 'https://www.vantagemarkets.com/en/about/contact-us/?goen=en';

export const REBATE_HELP_GUIDES = {
  'backcomtrader-official': {
    vi: {
      title: 'BackComTrader là gì? Website chính thức và ba sàn hỗ trợ',
      description: 'Nhận diện BackComTrader tại backcomtrader.vn, kiểm tra kênh liên hệ và tra mức hoàn phí công bố cho Exness, XM và Vantage.',
      lead: 'BackComTrader là dịch vụ hoàn phí giao dịch Forex tại backcomtrader.vn, tập trung vào Exness, XM và Vantage. Trang này giúp bạn kiểm tra đúng thương hiệu, kênh hỗ trợ và bảng hoàn theo từng sàn.',
      sections: [
        ['Địa chỉ chính thức của BackComTrader là gì?', 'Site chính là backcomtrader.vn. Bảng đối chiếu có nguồn được đăng tại compare.backcomtrader.vn. Hai địa chỉ phục vụ các mục đích khác nhau trong cùng hệ thống BackComTrader.'],
        ['BackComTrader khác các kết quả có tên “backcom” thế nào?', 'Backcom cũng là từ người dùng dùng khi tìm dịch vụ hoàn phí Forex. Khi kết quả tìm kiếm có tên gần giống, hãy kiểm tra tên miền đầy đủ, bảng hoàn của đúng chương trình, kênh liên hệ và mã đối tác được công bố.'],
        ['Kiểm tra kênh hỗ trợ trước khi liên hệ', 'Mở trang liên hệ trên backcomtrader.vn để xác nhận Zalo, Telegram hoặc email. Khi cần xác thực tài khoản sàn, thao tác trong khu vực chính thức của sàn và giữ riêng mật khẩu, mã OTP.'],
      ],
      sources: [['Backcom là gì và cách tính tiền hoàn', BACKCOM_EXPLAINER.vi], ['Danh sách sàn đang hỗ trợ', '/vi/broker'], ['Kênh liên hệ BackComTrader', '/vi/contact-us']],
      related: ['forex-rebate-providers', 'rebate-not-received'],
    },
    en: {
      title: 'What Is BackComTrader? Official Website and Supported Brokers',
      description: 'Identify the official BackComTrader website and contact channels, and find published rebate information for Exness, XM and Vantage.',
      lead: 'BackComTrader is a Forex rebate service at backcomtrader.vn focused on Exness, XM and Vantage. Use this page to confirm the brand, support channels and broker-specific rebate tables.',
      sections: [
        ['What is the official BackComTrader website?', 'The main site is backcomtrader.vn. Sourced comparisons are published at compare.backcomtrader.vn. Both addresses are part of BackComTrader and serve different purposes.'],
        ['How can I distinguish similarly named search results?', 'Traders also use backcom as a general search term for Forex rebates. Check the full domain, the program-specific rebate table, the published contact page and the referral code before enrolling.'],
        ['Verify the support channel before contacting anyone', 'Start from the contact page on backcomtrader.vn to confirm the social or email channel. Complete brokerage verification inside the broker’s official client area and keep passwords and one-time codes private.'],
      ],
      sources: [['What backcom means and how rebates are calculated', BACKCOM_EXPLAINER.en], ['Supported brokers', '/en/broker'], ['BackComTrader contact channels', '/en/contact-us']],
      related: ['forex-rebate-providers', 'rebate-not-received'],
    },
  },
  'change-ib-existing-account': {
    vi: {
      title: 'Đổi IB cho tài khoản cũ Exness, XM và Vantage',
      description: 'Kiểm tra tài khoản Exness, XM hoặc Vantage có đủ điều kiện đổi IB hay cần mở tài khoản giao dịch phù hợp theo xác nhận của sàn.',
      lead: 'Bắt đầu bằng việc hỏi sàn xem tài khoản giao dịch hiện tại có thể gắn đối tác mới hay cần mở tài khoản giao dịch khác. Xác nhận tài khoản sẽ được ghi nhận và thời điểm áp dụng trước khi tính tiền hoàn.',
      sections: [
        ['Exness: đối chiếu pháp nhân và yêu cầu xác thực', 'Điều khoản của Exness (SC) Ltd nêu quyền yêu cầu đổi đối tác. Trung tâm trợ giúp Exness cũng liệt kê đổi đối tác là thao tác cần xác thực. Hãy hỏi trong Khu vực Cá nhân và đối chiếu điều khoản của pháp nhân ghi trên hồ sơ của bạn.'],
        ['XM: hỏi về tài khoản giao dịch đang dùng', 'Liên hệ XM từ kênh chính thức của pháp nhân quản lý tài khoản. Hỏi rõ tài khoản hiện tại có thể liên kết theo chương trình không, và nếu cần mở tài khoản giao dịch khác thì phải chọn loại tài khoản, sản phẩm nào để đủ điều kiện.'],
        ['Vantage: xác nhận cả đường đăng ký và loại tài khoản', 'Hỏi Vantage xem tài khoản hiện tại có đủ điều kiện đổi IB. Nếu sàn đề nghị mở tài khoản khác, so trước spread, commission và bảng hoàn của đường đăng ký dự kiến.'],
        ['Ba thông tin cần chốt trước khi giao dịch', 'Lưu xác nhận từ sàn về tài khoản được liên kết, thời điểm bắt đầu ghi nhận và nơi tiền được ghi có. Giữ mật khẩu và mã OTP trong kênh xác thực chính thức của sàn.'],
      ],
      sources: [['Điều khoản khách hàng Exness (SC) Ltd', EXNESS_ACCOUNT_TERMS], ['Xác thực tài khoản Exness', EXNESS_VERIFICATION], ['Hỗ trợ XM', XM_SUPPORT], ['Hỗ trợ Vantage', VANTAGE_SUPPORT]],
      related: ['rebate-not-received', 'forex-rebate-providers'],
    },
    en: {
      title: 'Change IB on an Existing Exness, XM or Vantage Account',
      description: 'Check if your current Exness, XM or Vantage trading account can change introducing brokers and what to confirm before trading.',
      lead: 'Ask the broker whether your current trading account can be linked to a new partner or needs another trading account. Confirm which account will qualify and when tracking starts before calculating rebates.',
      sections: [
        ['Exness: verify the entity and authentication requirement', 'The Exness (SC) Ltd client agreement discusses requests to change partners. The Exness Help Center lists partner changes as an action requiring verification. Check your own contracting entity and ask through the Personal Area.'],
        ['XM: ask about the trading account you currently use', 'Contact the official support channel for your XM entity. Ask whether the current account can be linked under the relevant program and what eligible account type to use if another trading account is required.'],
        ['Vantage: confirm the signup route and account type', 'Ask Vantage whether your current account is eligible for an IB change. If a different account is required, compare the spread, commission and rebate terms for the proposed signup route before proceeding.'],
        ['Confirm three details before trading', 'Keep the broker’s confirmation of the linked account, the start date for eligible trades and the credit destination. Enter passwords and one-time codes only in the official broker verification flow.'],
      ],
      sources: [['Exness (SC) Ltd client agreement', EXNESS_ACCOUNT_TERMS], ['Exness account verification', EXNESS_VERIFICATION], ['XM support', XM_SUPPORT], ['Vantage support', VANTAGE_SUPPORT]],
      related: ['rebate-not-received', 'forex-rebate-providers'],
    },
  },
  'rebate-not-received': {
    vi: {
      title: 'Chưa nhận hoàn phí Exness, XM hoặc Vantage: kiểm tra ở đâu?',
      description: 'Đối soát hoàn phí Forex theo tài khoản, lệnh đóng, kỳ chi trả và nơi ghi có khi chưa thấy tiền hoàn Exness, XM hoặc Vantage.',
      lead: 'Khi chưa thấy tiền hoàn, đối chiếu theo thứ tự: tài khoản đã liên kết, lệnh đóng có đủ điều kiện, kỳ xử lý đã qua và tiền được ghi có ở đâu.',
      sections: [
        ['Kiểm tra đúng lệnh và đúng kỳ', 'Ghi lại mã lệnh, sản phẩm, khối lượng, thời điểm đóng và múi giờ. So với xác nhận liên kết tài khoản và lịch trả của đúng chương trình. Ngày đóng lệnh và ngày ghi có có thể khác nhau.'],
        ['XM: xem lịch sử MyWallet', 'Với chương trình BackComTrader công bố cho XM, tiền hoàn ghi có vào MyWallet. Đối chiếu lịch sử ví và các giao dịch chuyển nội bộ trước khi kết luận còn thiếu.'],
        ['Exness và Vantage: xem tài khoản được liên kết', 'Xác nhận tài khoản nào được ghi nhận cho chương trình của bạn rồi đối chiếu lịch sử giao dịch và khoản ghi có. Với Vantage, kiểm tra đúng đường đăng ký và loại tài khoản trước khi áp mức hoàn.'],
        ['Gửi yêu cầu đối soát khi đã qua kỳ', 'Dùng kênh liên hệ công bố của BackComTrader. Chuẩn bị mã lệnh, giờ đóng kèm múi giờ, sản phẩm, khối lượng và ảnh lịch sử đã che thông tin thừa. Cung cấp định danh tài khoản qua kênh hỗ trợ chính thức khi được yêu cầu.'],
      ],
      sources: [['Lịch hoàn phí Exness', '/vi/broker/exness'], ['MyWallet và hoàn phí XM', '/vi/broker/xm'], ['Bảng hoàn phí Vantage', '/vi/broker/vantage'], ['Liên hệ đối soát', '/vi/contact-us']],
      related: ['change-ib-existing-account', 'methodology'],
    },
    en: {
      title: 'Missing Exness, XM or Vantage Rebate? How to Reconcile It',
      description: 'Check the linked account, eligible closed trade, payout cycle and credit destination when an Exness, XM or Vantage rebate is missing.',
      lead: 'If a rebate is missing, verify the linked account, trade eligibility, processing cycle and payment destination in that order.',
      sections: [
        ['Match the trade to the payout cycle', 'Record the order reference, instrument, volume, closing time and time zone. Check the enrollment confirmation and the payout schedule for that account. The closing date and credit date may differ.'],
        ['XM: check MyWallet history', 'BackComTrader’s published XM program credits rebates to MyWallet. Review wallet credits and internal transfers before concluding that the rebate is missing.'],
        ['Exness and Vantage: check the linked account', 'Confirm which account is enrolled, then reconcile trade history against the rebate credit. For Vantage, verify the signup route and account type before applying a quoted rate.'],
        ['Request reconciliation after the payout cycle', 'Use a published BackComTrader contact channel. Prepare the order reference, close time and time zone, symbol, volume and a redacted history screenshot. Share account identifiers through official support when requested.'],
      ],
      sources: [['Exness payout schedule', '/en/broker/exness'], ['XM MyWallet and rebates', '/en/broker/xm'], ['Vantage rebate tables', '/en/broker/vantage'], ['Contact for reconciliation', '/en/contact-us']],
      related: ['change-ib-existing-account', 'methodology'],
    },
  },
};
