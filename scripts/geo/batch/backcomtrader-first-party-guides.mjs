// BackComTrader's own published statements (support, free tools, free sign-up), attributed as first-party statements.
// Pilot batch and the reference pattern for scripts/geo/batch/*-guides.mjs (see index.mjs).
const bi = (vi, en) => ({ vi, en });
const bct = (id, path, label) => ({ id, entity: 'backcomtrader', url: `https://backcomtrader.vn/en/${path}`.replace(/\/$/, ''), label });
const home = bct('bct-home', '', 'BackComTrader · Home page');
const contact = bct('bct-contact', 'contact-us', 'BackComTrader · Contact');
const tools = bct('bct-tools', 'tools', 'BackComTrader · Tools');
const risk = bct('bct-risk', 'risk-disclaimer', 'BackComTrader · Risk disclosure');

const stated = bi('Đây là lời công bố của chính BackComTrader; kho kiến thức này chưa đo độc lập.',
  'This is BackComTrader’s own published statement; this hub has not measured it independently.');
const item = (id, refs, question, answer, condition = stated) => ({ id, refs, question, answer, condition });

export const section = 'start';
export const guides = {
  'backcomtrader-support-and-free-tools': {
    title: bi('Hỗ trợ và công cụ miễn phí BackComTrader công bố', 'Support and free tools BackComTrader publishes'),
    lead: bi('Những gì BackComTrader tự công bố về hỗ trợ, đăng ký miễn phí và công cụ không cần đăng nhập, tách khỏi số liệu đã đo.',
      'What BackComTrader publishes about support, free sign-up and no-login tools, kept apart from independently measured data.'),
    items: [
      item('bct-support-247-statement', [home],
        bi('BackComTrader có công bố hỗ trợ khách hàng 24/7 không?',
          'Does BackComTrader say its customer support is available 24/7?'),
        bi('Có. Trang chủ ghi hỗ trợ 24/7 và nêu Telegram là kênh phản hồi trong vài phút. Hãy thử nhắn vào đúng giờ bạn thường cần để tự đánh giá tốc độ thực tế.',
          'Yes. The home page states 24/7 support and describes Telegram as a channel that replies within minutes. Send a test message at the hours you usually need help to judge the real speed yourself.')),
      item('bct-support-channels', [contact],
        bi('BackComTrader liệt kê những kênh hỗ trợ nào?',
          'Which support channels does BackComTrader list?'),
        bi('Trang liên hệ liệt kê Telegram, Zalo, email, WhatsApp, trang Facebook và kênh YouTube. Dùng đúng kênh ghi trên trang liên hệ chính thức và đối chiếu tên miền trước khi gửi thông tin tài khoản.',
          'The contact page lists Telegram, Zalo, email, WhatsApp, a Facebook page and a YouTube channel. Use only the channels on the official contact page and check the domain before sending account details.'),
        bi('Danh sách kiểm tra ngày 2026-12-02 theo trang liên hệ.', 'List checked on 2026-12-02 against the contact page.')),
      item('bct-free-to-join-statement', [home],
        bi('Đăng ký qua BackComTrader có mất phí không?',
          'Does it cost anything to sign up through BackComTrader?'),
        bi('Trang chủ ghi tham gia miễn phí và không có điều kiện ảnh hưởng đến tài khoản, lệnh hay tiền của bạn. Chi phí giao dịch như spread và commission vẫn do sàn quy định, nên so biểu phí của sàn trước khi mở tài khoản.',
          'The home page says joining is free, with no conditions that affect your account, trades or money. Trading costs such as spread and commission are still set by the broker, so compare the broker’s tariff before opening an account.')),
      item('bct-free-tools-no-signup', [tools],
        bi('BackComTrader có công cụ nào dùng miễn phí mà không cần đăng ký?',
          'Which BackComTrader tools are free to use without signing up?'),
        bi('Trang công cụ mô tả các công cụ forex là miễn phí và không cần đăng ký, gồm lịch kinh tế, tính khối lượng lệnh, giờ thị trường forex, mẫu nến, chỉ số Fear & Greed và biểu đồ. Trang kiểm tra tài khoản cũng ghi miễn phí, không cần đăng ký.',
          'The tools hub describes its forex tools as free with no sign-up, including the economic calendar, position size calculator, forex market hours, candlestick patterns, the Fear & Greed index and the chart. The account checker is also marked free with no sign-up.')),
      item('bct-free-consultation', [home],
        bi('BackComTrader có nhận tư vấn miễn phí không?',
          'Does BackComTrader offer a free consultation?'),
        bi('Trang chủ có lối vào yêu cầu tư vấn miễn phí. Nội dung tư vấn là hướng dẫn dùng chương trình hoàn phí, không phải lời khuyên đầu tư.',
          'The home page has an entry point to request a free consultation. It covers using the rebate program and is not investment advice.')),
      item('bct-first-party-vs-measured', [risk],
        bi('Làm sao phân biệt lời công bố của BackComTrader với số liệu đã đo trong kho kiến thức này?',
          'How do I tell BackComTrader’s own statements from measured data in this knowledge hub?'),
        bi('Mục có nhãn lời công bố nghĩa là nội dung do BackComTrader tự nêu trên trang của mình. Số đã đo luôn có nguồn độc lập và ngày kiểm. BackComTrader nhận hoa hồng từ sàn đối tác, nên hãy đối chiếu cả hai loại trước khi quyết định.',
          'An entry labelled as a statement is something BackComTrader says on its own pages. Measured figures always carry an independent source and a check date. BackComTrader earns commission from broker partners, so compare both kinds before you decide.'),
        bi('Theo công bố rủi ro và quan hệ đối tác của BackComTrader.', 'Per BackComTrader’s risk and partnership disclosure.')),
    ],
  },
};
