import { fxClubCostGuides } from './fxclub-eurusd-comparisons.mjs';
import { publishedSpreadGuides } from './published-spread-comparisons.mjs';
import { fxClubSpreadRebateGuides } from './fxclub-spread-rebate-comparisons.mjs';

const bi = (vi, en) => ({ vi, en });

export const sections = [
  { id: 'start', name: bi('Bắt đầu', 'Start here'), summary: bi(
    'Hiểu nguồn tiền hoàn, điều kiện giao dịch và cách đọc số liệu trước khi chọn dịch vụ.',
    'Understand where rebates come from, which trades qualify and how to interpret published rates.'),
    guides: ['rebate-basics', 'rebate-coverage', 'backcomtrader-official', 'exness-rebate-records',
      'getting-started-with-rebate-terms', 'exness-rebate-eligibility-checks', 'backcom-rebate-definition',
      'mt5-demo-account-first-steps', 'mt5-position-accounting-basics', 'mt5-strategy-tester-first-checks',
      'xmglobal-introducer-trade-eligibility', 'xmglobal-auto-rebate-enrollment',
      'mt5-chart-symbol-and-history', 'mt5-chart-templates-and-profiles', 'mt5-price-alerts',
      'exness-terminal-chart-workspace', 'exness-terminal-custom-indicator-checks'] },
  { id: 'compare', name: bi('So sánh', 'Comparisons'), summary: bi(
    'Đặt các nhà cung cấp cạnh nhau theo cùng sàn, loại tài khoản, lịch trả và nơi ghi có.',
    'Compare providers using the same broker, account type, payout cycle and credit destination.'),
    guides: ['forex-rebate-providers', 'exness-rebates', 'xm-rebates', 'vantage-rebates', 'compare-rebate-credit',
      'exness-account-comparison', 'vantage-commission-currency-comparison', 'exness-extra-reward-comparison',
      'backcom-vs-backcomhub-exness-pro-quotes', 'rebate-evidence-comparison-method', 'broker-direct-vs-partner-signup',
      'rebate-provider-directory-comparison', 'highfxrebates-vs-fxrebateclub-vantage', 'highfxrebates-vantage-schedule-checks',
      'highfxrebates-vs-fxrebateclub-withdrawals', 'market-rebate-standard-account-comparisons',
      'market-rebate-raw-account-comparisons', 'market-rebate-alternate-account-comparisons',
      'market-rebate-markup-account-comparisons', ...Object.keys(fxClubCostGuides), ...Object.keys(publishedSpreadGuides),
      ...Object.keys(fxClubSpreadRebateGuides)] },
  { id: 'accounts', name: bi('Tài khoản & IB', 'Accounts & IB'), summary: bi(
    'Xác định tài khoản đủ điều kiện và cách xác nhận liên kết hoặc đổi đối tác.',
    'Check which account qualifies and how to verify enrollment or an introducing-broker change.'),
    guides: ['change-ib-existing-account', 'rebate-eligibility-terms', 'exness-account-units', 'xm-new-account-reconciliation',
      'exness-existing-account-checks', 'broker-residence-verification', 'vantage-existing-account-controls',
      'exness-platform-account-controls', 'exness-metatrader-login-checks', 'mt5-journal-troubleshooting',
      'vantage-demo-expiry-and-archived-accounts', 'vantage-trading-password-and-investor-access',
      'vantage-account-leverage-and-margin-checks', 'vantage-rejected-order-diagnostics',
      'exness-verification-status-and-next-steps', 'exness-document-upload-and-rejection',
      'exness-confirmation-methods-and-access', 'exness-security-change-and-withdrawal-hold',
      'exness-account-compromise-response', 'xmglobal-dormant-account-version-checks', 'xmglobal-order-acceptance-and-rejection',
      'mt5-push-notification-checks', 'exness-chart-layout-between-devices', 'exness-terminal-price-alert-delivery'] },
  { id: 'costs', name: bi('Chi phí sau hoàn', 'Net trading costs'), summary: bi(
    'Quy đổi spread và commission về cùng đơn vị trước khi trừ khoản hoàn đã nhận.',
    'Normalize spread and commission before subtracting the rebate actually credited.'),
    guides: ['xauusd-rebate-cost', 'eurusd-rebate-cost', 'exness-cost-inputs',
      'exness-rebate-cost-break-even', 'xm-rebate-cost-break-even', 'vantage-rebate-cost-break-even',
      'exness-overnight-admin-currency-pairs', 'exness-overnight-admin-commodities', 'exness-overnight-admin-indices',
      'exness-overnight-admin-stocks', 'exness-commission-by-commodity', 'exness-overnight-cost-cases',
      'vantage-overnight-reference', 'exness-index-volume-and-contracts', 'exness-index-commission-reference',
      'exness-index-contract-cases', 'exness-hmr-break-reference', 'vantage-volume-controls', 'vantage-fxrebateclub-net-cost-cases',
      'net-cost-calculator', 'exness-spread-and-pip-checks', 'exness-order-execution-slippage',
      'exness-stop-level-order-checks', 'exness-forex-contract-lot-checks', 'exness-crypto-contract-cost-checks',
      'exness-metal-energy-contract-examples', 'exness-dynamic-margin-rollout-checks', 'exness-stock-cfd-margin-checks',
      'vantage-margin-formula-by-instrument', 'vantage-ecn-commission-by-product', 'vantage-stop-out-and-locked-positions',
      'vantage-futures-cfd-cash-rollover', 'vantage-dividend-adjustment-checks', 'xmglobal-swap-free-cost-checks',
      'xmglobal-margin-requirements-and-events', 'xmglobal-margin-call-and-stopout-checks'] },
  { id: 'payments', name: bi('Đối soát', 'Payout checks'), summary: bi(
    'Tìm đúng lệnh, kỳ xử lý và nơi ghi có khi số tiền thực nhận khác dự kiến.',
    'Find the right trade, processing cycle and destination when the credited amount differs.'),
    guides: ['rebate-not-received', 'rebate-wallet-terms', 'rebate-complaints-terms', 'mt5-rebate-reconciliation',
      'fxpayback-rebate-reconciliation', 'fxpayback-rebate-disputes', 'exness-turbo-rebate-reconciliation',
      'rebate-payment-calendar-comparison', 'rebate-ledger-checks', 'exness-payment-history-and-transfers',
      'vantage-funding-transfer-conditions', 'exness-withdrawal-eligibility', 'exness-missing-payment-checks',
      'vantage-withdrawal-troubleshooting', 'vantage-card-payment-checks', 'vantage-deposit-reconciliation',
      'vantage-vwallet-payment-checks', 'xmglobal-deposit-verification', 'xmglobal-withdrawal-conditions',
      'xmglobal-missing-funds-claims', 'exness-prepaid-and-saved-payments', 'exness-payment-verification-checks',
      'vantage-crypto-deposit-network-checks', 'vantage-funding-balance-allocation', 'vantage-funding-convert-checks',
      'vantage-funding-withdrawal-checks', 'exness-ib-report-reconciliation', 'exness-ib-commission-crediting',
      'vantage-ib-rebate-report-and-withdrawal', 'vantage-funding-and-position-history',
      'vantage-statement-email-and-export', 'vantage-missing-deposit-trace', 'exness-support-ticket-tracking',
      'exness-order-history-export-and-review', 'exness-archived-order-reconciliation',
      'xmglobal-price-error-and-trade-adjustments', 'xmglobal-trade-confirmation-and-objection',
      'xmglobal-introducer-wallet-reconciliation', 'xmglobal-auto-rebate-credits', 'xmglobal-campaign-mywallet-transfers'] },
  { id: 'reference', name: bi('Dữ liệu & nguồn', 'Data & sources'), summary: bi(
    'Tra hồ sơ sàn, nguồn công bố, phương pháp kiểm tra và tài liệu dạng văn bản.',
    'Look up broker profiles, published sources, the comparison method and plain-text references.'),
    guides: ['methodology', 'mt5-contract-specifications',
      'exness-published-rate-reference', 'xm-published-rate-reference', 'vantage-published-rate-reference',
      'exness-ib-reward-qualification', 'backcomhub-exness-quoted-rebates', 'mt5-account-glossary',
      'rebate-evidence-worked-cases', 'mt5-trading-report-checks', 'vantage-chart-server-time-and-sessions',
      'exness-platform-log-collection', 'exness-official-support-and-otp', 'exness-performance-chart-interpretation',
      'xmglobal-order-execution-basics', 'xmglobal-execution-venue-and-price-checks',
      'xmglobal-introducer-commission-records', 'xmglobal-campaign-rebate-terms'] },
];

export const featured = ['rebate-basics', 'forex-rebate-providers', 'change-ib-existing-account',
  'rebate-not-received', 'xauusd-rebate-cost', 'methodology'];

export const guideGroup = new Map(sections.flatMap((section) => section.guides.map((guide) => [guide, section.id])));

export const basics = {
  vi: {
    title: 'Hoàn phí CFD là gì và tính cho giao dịch nào?',
    lead: 'Hoàn phí CFD là khoản chia lại từ hoa hồng của đối tác giới thiệu cho giao dịch đủ điều kiện. Để biết tài khoản có nhận hoàn hay không, kiểm tra chương trình đã liên kết, sản phẩm, loại tài khoản và thời điểm giao dịch.',
    headings: ['Tiền hoàn lấy từ đâu?', 'Cách đọc tỷ lệ hoàn', 'Tôi cần xác nhận điều gì trước khi sử dụng?'],
    answers: [
      'Đối tác giới thiệu có thể được sàn trả hoa hồng khi phát sinh giao dịch đủ điều kiện. Một phần khoản hoa hồng đó được chia lại theo quy tắc của chương trình và có thể được ghi có tại sàn hoặc qua kênh do chương trình công bố.',
      'Tỷ lệ phần trăm hoa hồng IB mô tả phần được chia lại từ hoa hồng đối tác. USD/lot mô tả mức theo khối lượng đã chuẩn hóa. Muốn đối chiếu hai mức, đọc đúng mẫu tài khoản, mã, quy mô lot và điều kiện chi trả.',
      'Xác nhận tài khoản liên kết, mã sản phẩm đủ điều kiện, thời điểm bắt đầu tính và nơi ghi có. Chi phí sau hoàn còn phụ thuộc spread, commission và phí áp dụng cho chính tài khoản.',
    ],
    sources: ['Điều khoản dịch vụ BackComTrader', 'Phương pháp đối chiếu và đọc chi phí', 'Cảnh báo rủi ro và công bố quan hệ đối tác'],
  },
  en: {
    title: 'What are CFD rebates and which trades qualify?',
    lead: 'A CFD rebate is a share of introducing-broker commission returned on eligible trades. To check eligibility, confirm the enrolled program, instrument, account type and trade date.',
    headings: ['Where does the rebate come from?', 'How do I read a published rebate rate?', 'What should I verify before using a rebate program?'],
    answers: [
      'A broker may pay its introducing partner a commission for eligible trading activity. The rebate program determines the share returned and whether it is credited at the broker or through another published channel.',
      'A percentage of IB commission describes the partner share returned. USD per lot describes a quantity-based rate. Compare matching account types, symbols, contract sizes and payout terms.',
      'Verify the enrolled account, eligible instrument, tracking start date and credit destination. The actual trading cost still includes spread, commission and other applicable charges.',
    ],
    sources: ['BackComTrader service terms', 'Comparison method and net cost', 'Risk and affiliate disclosure'],
  },
};
