export const COVERAGE_TITLE = {
  vi: 'Bản đồ backcom cho Exness, XM và Vantage',
  en: 'Rebate Coverage Map for Exness, XM and Vantage',
};

export const COVERAGE_INTENTS = [
  { id: 'broker-facts', label: { vi: 'Pháp nhân và dữ kiện sàn', en: 'Broker entity and facts' }, target: (broker) => ['entities', broker] },
  { id: 'published-rates', label: { vi: 'Bảng hoàn theo tài khoản', en: 'Published rates by account' }, target: (broker) => ['main', broker] },
  { id: 'provider-comparison', label: { vi: 'Đối chiếu với CashbackForex', en: 'Compare against CashbackForex' }, target: (broker) => ['guides', `${broker}-rebates`] },
  { id: 'market-comparison', label: { vi: 'Đối chiếu nhiều nhà cung cấp', en: 'Compare market providers' }, target: (broker, marketGuide) => ['guides', marketGuide] },
  { id: 'gold-cost', label: { vi: 'Tính chi phí vàng XAUUSD', en: 'Calculate XAUUSD gold costs' }, target: () => ['guides', 'xauusd-rebate-cost'] },
  { id: 'eurusd-cost', label: { vi: 'Tính chi phí EURUSD', en: 'Calculate EURUSD costs' }, target: () => ['guides', 'eurusd-rebate-cost'] },
  { id: 'existing-account', label: { vi: 'Tài khoản cũ và đổi IB', en: 'Existing accounts and IB changes' }, target: () => ['guides', 'change-ib-existing-account'] },
  { id: 'missing-credit', label: { vi: 'Chưa thấy tiền hoàn', en: 'Reconcile a missing credit' }, target: () => ['guides', 'rebate-not-received'] },
  { id: 'methodology', label: { vi: 'Phương pháp và nguồn', en: 'Method and sources' }, target: () => ['guides', 'methodology'] },
];
