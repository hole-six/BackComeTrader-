export const COVERAGE_TITLE = {
  vi: 'Bản đồ backcom cho Exness, XM và Vantage',
  en: 'Rebate Coverage Map for Exness, XM and Vantage',
};

export const COVERAGE_INTENTS = [
  {
    id: 'broker-facts',
    label: { vi: 'Pháp nhân và dữ kiện sàn', en: 'Broker entity and facts' },
    check: { vi: 'Lấy tên pháp nhân từ hợp đồng mở tài khoản rồi tra ở cơ quan quản lý tương ứng. Dữ liệu về tập đoàn và dữ liệu áp dụng cho tài khoản của bạn có thể khác nhau.', en: 'Match the contracting entity in your account agreement to the regulator record. Group-level information and account-level terms can differ.' },
    target: (broker) => ['entities', broker],
  },
  {
    id: 'published-rates',
    label: { vi: 'Bảng hoàn theo tài khoản', en: 'Published rates by account' },
    check: { vi: 'Mở bảng theo đúng sàn. Kiểm tra mã sản phẩm, tên loại tài khoản, đơn vị tính và đường đăng ký trước khi dùng mức hoàn niêm yết.', en: 'Open the matching broker table. Check the instrument, account type, rebate unit and signup route before using an advertised rate.' },
    target: (broker) => ['main', broker],
  },
  {
    id: 'provider-comparison',
    label: { vi: 'Đối chiếu với CashbackForex', en: 'Compare against CashbackForex' },
    check: { vi: 'So hai bên trên cùng sàn và cùng tài khoản. Tách mức hoàn, nơi nhận và chu kỳ chi trả để thấy khác biệt ở từng tiêu chí.', en: 'Compare both providers on the same broker and account. Check rebate amount, destination and frequency as separate criteria.' },
    target: (broker) => ['guides', `${broker}-rebates`],
  },
  {
    id: 'market-comparison',
    label: { vi: 'Đối chiếu nhiều nhà cung cấp', en: 'Compare market providers' },
    check: { vi: 'Giữ nguyên cơ sở tính và mốc dữ liệu của từng nguồn. Khi bảng dùng điều kiện khác nhau, trình bày số công bố kèm giới hạn đối chiếu.', en: 'Preserve each publisher’s rate basis and snapshot date. When terms differ, report the figures alongside the comparability limits.' },
    target: (broker, marketGuide) => ['guides', marketGuide],
  },
  {
    id: 'gold-cost',
    label: { vi: 'Tính chi phí vàng XAUUSD', en: 'Calculate XAUUSD gold costs' },
    check: { vi: 'Quy về cùng số ounce và mã vàng. Tính chi phí spread, cộng commission cả vòng lệnh, rồi trừ tiền hoàn thực nhận.', en: 'Use the same gold symbol and number of ounces. Calculate spread cost, add round-turn commission and deduct the credited rebate.' },
    target: () => ['guides', 'xauusd-rebate-cost'],
  },
  {
    id: 'eurusd-cost',
    label: { vi: 'Tính chi phí EURUSD', en: 'Calculate EURUSD costs' },
    check: { vi: 'Đổi pip ra USD theo quy mô hợp đồng và khối lượng thực tế. So chi phí ròng trên cùng đơn vị, kể cả khi một bên báo mức hoàn theo spread.', en: 'Convert pips to USD using the contract size and actual volume. Compare net cost in the same units, including when a rate is spread-based.' },
    target: () => ['guides', 'eurusd-rebate-cost'],
  },
  {
    id: 'existing-account',
    label: { vi: 'Tài khoản cũ và đổi IB', en: 'Existing accounts and IB changes' },
    check: { vi: 'Xác nhận tài khoản được liên kết, ngày bắt đầu ghi nhận và cách nhận hoàn với đúng pháp nhân của sàn trước khi đổi IB.', en: 'Confirm the account to link, the tracking start date and the credit method with the relevant broker entity before changing IB.' },
    target: () => ['guides', 'change-ib-existing-account'],
  },
  {
    id: 'missing-credit',
    label: { vi: 'Chưa thấy tiền hoàn', en: 'Reconcile a missing credit' },
    check: { vi: 'Xem tài khoản đã liên kết, lệnh đóng đủ điều kiện và kỳ đã qua chưa. Sau đó đối chiếu lịch sử đúng ví hoặc tài khoản nhận.', en: 'Check the linked account, eligible closed trade and payout cycle. Then reconcile the correct wallet or trading account history.' },
    target: () => ['guides', 'rebate-not-received'],
  },
  {
    id: 'methodology',
    label: { vi: 'Phương pháp và nguồn', en: 'Method and sources' },
    check: { vi: 'Ưu tiên nguồn theo đúng chương trình, phân biệt ngày dữ liệu với ngày mở nguồn, và ghi rõ phần nào còn thiếu bằng chứng.', en: 'Prefer program-specific sources, distinguish the data date from the check date and identify any missing evidence.' },
    target: () => ['guides', 'methodology'],
  },
];
