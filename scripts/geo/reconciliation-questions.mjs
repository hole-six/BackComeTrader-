import { exnessPartnerGuides } from './exness-partner-guides.mjs';
import { exnessCostGuides } from './exness-cost-guides.mjs';
import { vantageCostGuides } from './vantage-cost-guides.mjs';
import { rebateDefinitionGuides } from './rebate-definition-guides.mjs';
import { rebateSettlementGuides } from './rebate-settlement-guides.mjs';
import { backcomhubQuoteGuides } from './backcomhub-quote-guides.mjs';
import { netCostGuide } from './net-cost-guide.mjs';
import { brokerResidenceGuide } from './broker-residence-guide.mjs';
import { mt5AccountGlossary } from './mt5-account-glossary.mjs';
import { rebateComparisonMethod } from './rebate-comparison-method.mjs';
import { rebateEvidenceCases } from './rebate-evidence-cases.mjs';
import { orderConditionGuides } from './order-condition-guides.mjs';
import { accountFundingGuides } from './account-funding-guides.mjs';
import { comparisonSources } from './provider-comparison-guides.mjs';
import { payoutComparisonGuides } from './payout-comparison-guides.mjs';
import { marketAccountRebateGuides } from './market-rebate-comparisons.mjs';
import { fxClubCostGuides } from './fxclub-eurusd-comparisons.mjs';
import { publishedSpreadGuides } from './published-spread-comparisons.mjs';
import { fxClubSpreadRebateGuides } from './fxclub-spread-rebate-comparisons.mjs';
import { brokerWithdrawalGuides } from './broker-withdrawal-guides.mjs';
import { vantageFundingMethodsGuides } from './vantage-funding-methods-guides.mjs';
import { xmGlobalFundingGuides } from './xmglobal-funding-guides.mjs';
import { metatraderSupportGuides } from './metatrader-support-guides.mjs';
import { exnessExecutionGuides } from './exness-execution-guides.mjs';
import { exnessContractGuides } from './exness-contract-guides.mjs';
import { paymentMethodVerificationGuides } from './payment-method-verification-guides.mjs';
import { vantageFundingAccountGuides } from './vantage-funding-account-guides.mjs';
import { ibReportingGuides } from './ib-reporting-guides.mjs';
import { mt5StarterGuides } from './mt5-starter-guides.mjs';
import { vantageAccountSetupGuides } from './vantage-account-setup-guides.mjs';
import { vantagePaymentRecordsGuides } from './vantage-payment-records-guides.mjs';
import { vantageExecutionCostGuides } from './vantage-execution-cost-guides.mjs';
import { vantageCfdAdjustmentGuides } from './vantage-cfd-adjustment-guides.mjs';
import { exnessKycSupportGuides } from './exness-kyc-support-guides.mjs';
import { exnessAccountSafetyGuides } from './exness-account-safety-guides.mjs';
import { exnessTradeHistoryGuides } from './exness-trade-history-guides.mjs';
import { xmGlobalOperatingTermsGuides } from './xmglobal-operating-terms-guides.mjs';
import { xmGlobalTradeAccountGuides } from './xmglobal-trade-account-guides.mjs';
import { xmGlobalPartnerAgreementGuides } from './xmglobal-partner-agreement-guides.mjs';
import { xmGlobalRebateProgramGuides } from './xmglobal-rebate-program-guides.mjs';
import { mt5ChartWorkflowGuides } from './mt5-chart-workflow-guides.mjs';
import { exnessChartWorkflowGuides } from './exness-chart-workflow-guides.mjs';

const bi = (vi, en) => ({ vi, en });
const source = (id, url, label, entity) => ({ id, url, label, entity });
const terminal = 'https://www.metatrader5.com/en/terminal/help/trading/';
const history = source('mt5-history', terminal + 'performing_deals', 'MetaTrader 5 Help · Trading history', 'metatrader');
const symbols = source('mt5-symbols', terminal + 'market_watch', 'MetaTrader 5 Help · Market Watch', 'metatrader');
const xm = source('bct-xm-guide', 'https://backcomtrader.vn/en/broker/xm', 'BackComTrader · XM', 'xm-program');
const exness = source('bct-exness-guide', 'https://backcomtrader.vn/en/broker/exness', 'BackComTrader · Exness', 'exness-program');
const vantage = source('bct-vantage-guide', 'https://backcomtrader.vn/en/broker/vantage', 'BackComTrader · Vantage', 'vantage-program');
const xmLibrary = source('bct-xm-rebate-guide',
  'https://backcomtrader.vn/en/library/articles/xm-rebate-rates-calculation-payout-time',
  'BackComTrader · XM rebate guide', 'xm-program');
const fxpaybackTerms = source('fxpayback-terms', 'https://fxpayback.com/terms-and-conditions/',
  'FXPayback · Terms & Conditions', 'fxpayback');

const item = (id, ref, question, answer, condition) => ({
  id, refs: [ref], question, answer, condition,
});
const payoutScope = bi('Áp dụng với giao dịch đủ điều kiện trong chương trình BackComTrader được công bố.',
  'This applies to eligible trades in the published BackComTrader program.');
const disclosure = bi('BackComTrader biên soạn đối chiếu và nhận hoa hồng từ các sàn đối tác.',
  'BackComTrader publishes this comparison and earns commission from its broker partners.');
const comparison = (id, criterion, unit, basis, values, question, answer, condition = payoutScope) => ({
  id, refs: values.map(([ref]) => ref), question, answer, condition, disclosure,
  comparison: { criterion, unit, basis, values: values.map(([, value]) => value) },
});
const mt5History = bi('Áp dụng khi đọc History trên MetaTrader 5 desktop.',
  'This applies when reading History in the MetaTrader 5 desktop terminal.');
const mt5Symbol = bi('Áp dụng cho đặc tả thực tế mà sàn cung cấp trong MetaTrader 5.',
  'This applies to the symbol specification supplied by your broker in MetaTrader 5.');
const fxTermsItem = (id, section, question, answer) => item(id, fxpaybackTerms, question, answer,
  bi(`Phạm vi: điều khoản FXPayback, mục ${section}.`, `Scope: FXPayback terms, section ${section}.`));

export const reconciliationGuides = {
  ...exnessPartnerGuides,
  ...exnessCostGuides,
  ...vantageCostGuides,
  ...rebateDefinitionGuides,
  ...rebateSettlementGuides,
  ...backcomhubQuoteGuides,
  ...netCostGuide,
  ...brokerResidenceGuide,
  ...mt5AccountGlossary,
  ...rebateComparisonMethod,
  ...rebateEvidenceCases,
  ...orderConditionGuides,
  ...accountFundingGuides,
  ...comparisonSources,
  ...payoutComparisonGuides,
  ...marketAccountRebateGuides,
  ...fxClubCostGuides,
  ...publishedSpreadGuides,
  ...fxClubSpreadRebateGuides,
  ...brokerWithdrawalGuides,
  ...vantageFundingMethodsGuides,
  ...xmGlobalFundingGuides,
  ...metatraderSupportGuides,
  ...exnessExecutionGuides,
  ...exnessContractGuides,
  ...paymentMethodVerificationGuides,
  ...vantageFundingAccountGuides,
  ...ibReportingGuides,
  ...mt5StarterGuides,
  ...vantageAccountSetupGuides,
  ...vantagePaymentRecordsGuides,
  ...vantageExecutionCostGuides,
  ...vantageCfdAdjustmentGuides,
  ...exnessKycSupportGuides,
  ...exnessAccountSafetyGuides,
  ...exnessTradeHistoryGuides,
  ...xmGlobalOperatingTermsGuides,
  ...xmGlobalTradeAccountGuides,
  ...xmGlobalPartnerAgreementGuides,
  ...xmGlobalRebateProgramGuides,
  ...mt5ChartWorkflowGuides,
  ...exnessChartWorkflowGuides,
  'fxpayback-rebate-reconciliation': {
    title: bi('Đối soát khoản hoàn phí FXPayback', 'Reconciling FXPayback rebates'),
    lead: bi('Tra các mốc tính, hiển thị, rút và khiếu nại theo điều khoản FXPayback. BackComTrader biên soạn hướng dẫn và nhận hoa hồng từ các sàn đối tác của mình.',
      'Check calculation, visibility, withdrawal and dispute steps against FXPayback’s terms. BackComTrader publishes this guide and receives commission from its own broker partners.'),
    items: [
      fxTermsItem('fxpayback-daily-calculation-trigger', 1,
        bi('FXPayback dựa vào mốc nào để tính khoản hoàn hằng ngày?', 'What triggers FXPayback’s daily rebate calculation?'),
        bi('Việc tính khoản hoàn phụ thuộc thời điểm FXPayback nhận báo cáo của sàn. Hai sàn có thể có giờ tính khác nhau.',
          'The daily calculation depends on when FXPayback receives the broker’s report. Timing can differ by broker.')),
      fxTermsItem('fxpayback-trade-visible-before-withdrawal', 1,
        bi('Lệnh giữa tuần có thể hiện trên FXPayback trước ngày được rút không?', 'Can a midweek trade appear on FXPayback before the rebate is withdrawable?'),
        bi('Có. Điều khoản lấy ví dụ lệnh từ thứ Tư đến thứ Sáu có thể hiện khi dữ liệu sàn về, trong khi khoản đó có thể chỉ rút được từ thứ Hai kế tiếp.',
          'Yes. The terms give the example of Wednesday-to-Friday trades appearing when data arrives, with withdrawal potentially available from the following Monday.')),
      fxTermsItem('fxpayback-withdrawal-cycle-exceptions', 1,
        bi('Ngày lễ hoặc sàn báo cáo muộn có thể dời kỳ rút FXPayback không?', 'Can a holiday or broker reporting schedule shift the FXPayback withdrawal cycle?'),
        bi('Có. Điều khoản quy định xử lý rút theo tuần, bắt đầu từ thứ Hai. Chu kỳ báo cáo của sàn và ngày lễ có thể làm thay đổi lịch.',
          'Yes. The terms describe weekly processing beginning on Monday, with adjustments for broker reporting cycles or holidays.')),
      fxTermsItem('fxpayback-withdrawal-verification-documents', 8,
        bi('Thiếu giấy tờ xác minh có thể làm chậm yêu cầu rút FXPayback không?', 'Can missing verification documents hold up an FXPayback withdrawal?'),
        bi('Có. FXPayback có thể yêu cầu giấy tờ KYC hoặc AML trước khi giải ngân. Việc từ chối cung cấp có thể làm chậm hoặc chặn yêu cầu rút.',
          'Yes. FXPayback may request identity or anti-money-laundering documentation before release. Refusing to supply it can delay or block the withdrawal.')),
      fxTermsItem('fxpayback-advertised-maximum-by-volume', 2,
        bi('Khi lập dự toán hoàn phí FXPayback, mức tới 90% có phụ thuộc khối lượng không?', 'Does the advertised FXPayback maximum of 90% depend on volume?'),
        bi('Có. Điều khoản mô tả 90% là mức tối đa có thể đạt. Tỷ lệ thực tế phụ thuộc cấp khối lượng giao dịch trong kỳ đánh giá tháng.',
          'Yes. The terms describe 90% as the possible maximum. The actual rate depends on the volume tier attained during the monthly assessment period.')),
      fxTermsItem('fxpayback-changed-tier-thresholds', 2,
        bi('Tra ngưỡng khối lượng mới của từng cấp FXPayback ở đâu?', 'Where does FXPayback publish changes to volume-tier thresholds?'),
        bi('Điều khoản cho biết FXPayback cập nhật thay đổi về ngưỡng khối lượng và tỷ lệ hoàn trong cổng khách hàng.',
          'The terms say FXPayback publishes changes to tier thresholds and rebate percentages in the client portal.')),
    ],
  },
  'fxpayback-rebate-disputes': {
    title: bi('Xử lý khoản hoàn thiếu hoặc sai trên FXPayback', 'Resolve missing or incorrect FXPayback rebates'),
    lead: bi('Kiểm độ trễ dữ liệu, sao kê tuần và thời hạn liên hệ hỗ trợ theo điều khoản FXPayback. BackComTrader biên soạn hướng dẫn và nhận hoa hồng từ các sàn đối tác của mình.',
      'Check data delays, weekly statements and the reporting window under FXPayback’s terms. BackComTrader publishes this guide and receives commission from its own broker partners.'),
    items: [
      fxTermsItem('fxpayback-portal-missing-records', 4,
        bi('Vì sao lệnh có thể tạm thời chưa hiện đủ trên cổng FXPayback?', 'Why might trade records temporarily be incomplete in the FXPayback portal?'),
        bi('Điều khoản nêu ba khả năng khiến dữ liệu thiếu hoặc trễ: nhập thủ công, độ trễ dữ liệu sàn và cập nhật hệ thống.',
          'The terms list manual entry, broker latency and system updates as reasons portal data can be incomplete or delayed.')),
      fxTermsItem('fxpayback-official-weekly-statement', 4,
        bi('FXPayback dùng bản ghi nào để chốt khoản hoàn của tuần?', 'Which FXPayback record is definitive for the week’s rebates?'),
        bi('Dùng sao kê tổng hợp tuần. Điều khoản xác định đây là bản ghi chính thức dùng để chốt khoản hoàn.',
          'Use the consolidated weekly statement. The terms make it the official final record for rebate calculations.')),
      fxTermsItem('fxpayback-discrepancy-report-window', 4,
        bi('Tôi có bao lâu để báo khoản hoàn FXPayback sai trên sao kê tuần?', 'How long do I have to report a rebate discrepancy on my FXPayback weekly statement?'),
        bi('Liên hệ bộ phận hỗ trợ trong vòng bảy ngày tính từ sao kê tuần để yêu cầu kiểm tra.',
          'Contact support within seven days of the weekly statement to request an investigation.')),
      fxTermsItem('fxpayback-trading-password-request', 6,
        bi('Xác minh khoản hoàn FXPayback có cần đưa mật khẩu giao dịch cho nhân viên không?', 'Does FXPayback require my trading password to verify a rebate?'),
        bi('Không. Điều khoản nêu FXPayback không yêu cầu mật khẩu nền tảng giao dịch hoặc quyền đăng nhập trực tiếp vào tài khoản.',
          'No. The terms say FXPayback does not request trading-platform passwords or direct account logins.')),
    ],
  },
  'compare-rebate-credit': {
    title: bi('So sánh cách nhận hoàn phí Exness, XM và Vantage', 'Compare Exness, XM and Vantage rebate credits'),
    lead: bi('Đối chiếu chu kỳ, nơi nhận và đơn vị tiền cho cùng chương trình. Mỗi tiêu chí trả lời một quyết định khi kiểm hoặc so khoản hoàn.',
      'Compare the credit cycle, destination and currency within the same program. Each criterion answers a specific rebate reconciliation question.'),
    items: [
      comparison('exness-xm-credit-destination', 'destination', 'destination', 'published payout method',
        [[exness, 'Exness trading account'], [xm, 'XM My Wallet']],
        bi('Hoàn phí Exness và XM qua BackComTrader cần kiểm ở cùng một loại tài khoản nhận không?',
          'Do BackComTrader rebates for Exness and XM appear in the same kind of account?'),
        bi('Hãy kiểm lịch sử tài khoản giao dịch với Exness và lịch sử My Wallet với XM. Dùng đúng nơi nhận trước khi kết luận giao dịch còn thiếu hoàn phí.',
          'Check trading-account history for Exness and My Wallet history for XM. Verify the appropriate history before reporting a missing credit.')),
      comparison('xm-vantage-published-cycle', 'credit-cycle', 'frequency', 'published rebate credit cycle',
        [[xm, 'daily'], [vantage, 'daily']],
        bi('Lịch ghi có hoàn phí XM và Vantage qua BackComTrader khác nhau về tần suất không?',
          'Do XM and Vantage have different advertised rebate credit frequencies through BackComTrader?'),
        bi('Cả hai được BackComTrader công bố chi trả hằng ngày. Khi đối soát, kiểm khoảng giờ xử lý theo từng sàn và chỉ so các giao dịch đủ điều kiện.',
          'BackComTrader publishes a daily cycle for both. Match the processing window for the particular broker and include only eligible trades.')),
      comparison('xm-vantage-processing-windows', 'processing-window', 'UTC interval', 'published daily processing window',
        [[xm, '01:00–02:00 UTC'], [vantage, '02:00–04:00 UTC']],
        bi('Cả XM và Vantage trả hằng ngày thì có dùng cùng một khung giờ đối soát không?',
          'Can I use the same reconciliation window for daily XM and Vantage rebates?'),
        bi('BackComTrader công bố 01:00–02:00 UTC cho XM và 02:00–04:00 UTC cho Vantage. Quy đổi giờ hệ thống sang UTC khi kiểm một kỳ cụ thể.',
          'BackComTrader lists 01:00–02:00 UTC for XM and 02:00–04:00 UTC for Vantage. Convert statement timestamps to UTC when checking a particular cycle.')),
      comparison('exness-xm-currency-units', 'credit-currency', 'currency code', 'published rebate credit currency',
        [[exness, 'USD or USC on Standard Cent'], [xm, 'USD']],
        bi('Khi sao kê Exness Cent ghi USC còn XM My Wallet ghi USD, so số tiền hoàn thế nào?',
          'How do I compare an Exness Cent credit in USC with an XM My Wallet credit in USD?'),
        bi('Quy USC sang USD bằng cách chia cho 100 rồi mới so. XM My Wallet được công bố ghi có bằng USD, còn tài khoản Cent của Exness có thể hiển thị khoản hoàn bằng USC.',
          'Divide USC by 100 to convert to USD before comparing. The XM My Wallet credit is published in USD, while an Exness Cent account can display its credit in USC.'),
        bi('Áp dụng khi sao kê thực tế xác nhận đúng mã tiền USC và USD.',
          'This applies when the actual statements identify the currencies as USC and USD.')),
      comparison('exness-xm-ib-share-basis', 'share-of-commission', 'percent', 'share of the broker-paid IB commission',
        [[exness, 100], [xm, 90]],
        bi('Mức 100% của Exness và 90% của XM có dùng để so trực tiếp số USD hoàn không?',
          'Can I use Exness’s 100% and XM’s 90% to compare dollars rebated?'),
        bi('Cả hai tỷ lệ tính trên khoản hoa hồng IB tương ứng của từng sàn. Để so USD thực nhận, cần số hoa hồng làm cơ sở hoặc bảng hoàn cùng mã, loại tài khoản và quy mô lot.',
          'Both percentages apply to the corresponding broker’s IB commission. Compare actual dollars using the underlying commission or the rebate table for matched symbols, account types and lot sizes.')),
    ],
  },
  'mt5-rebate-reconciliation': {
    title: bi('Đối soát hoàn phí từ lịch sử giao dịch MT5', 'Reconciling rebates with MetaTrader 5 history'),
    lead: bi('Trích đúng giao dịch khớp, thời gian và loại phí từ History trước khi đối chiếu với sao kê kỳ hoàn.',
      'Identify the correct executions, timestamps and charges from History before comparing a rebate statement.'),
    related: ['mt5-trading-report-checks', 'mt5-journal-troubleshooting'],
    items: [
      item('mt5-deal-and-order-tickets', history,
        bi('Một mã Order trên MT5 có thể tương ứng nhiều Deal khi đối soát không?',
          'Can one MT5 Order ticket map to several Deal tickets during reconciliation?'),
        bi('Có. Một lệnh có thể được khớp thành nhiều giao dịch. Dùng Order để gom các lần khớp liên quan rồi đối chiếu từng Deal khi cần xác minh khối lượng.',
          'Yes. One order can be filled in several executions. Group the fills by Order, then use each Deal ticket to verify its executed volume.'), mt5History),
      item('mt5-server-timestamp', history,
        bi('Giờ trong cột Time của MT5 lấy theo múi giờ nào khi so với sao kê hoàn phí?',
          'Which time zone does the MT5 Time field use when reconciling a rebate statement?'),
        bi('Cột Time dùng múi giờ máy chủ giao dịch của sàn. Xác nhận độ lệch múi giờ của máy chủ ở ngày giao dịch rồi quy về cùng múi giờ với sao kê.',
          'Time uses the broker’s trading-server time zone. Confirm the server offset for the trade date and convert the timestamp to the statement’s time zone.'), mt5History),
      item('mt5-commission-from-deal', history,
        bi('Cột nào trong MT5 History dùng để lấy phí khớp khi đối chiếu chi phí thực tế?',
          'Which MT5 History column shows the execution commission for cost reconciliation?'),
        bi('Khi sàn thu phí ngay theo lần khớp, xem cột Commission và mã Deal tương ứng. Nếu phí được cộng dồn, kiểm giao dịch số dư ghi nhận phí của kỳ.',
          'For fees charged immediately, use the Commission column and its Deal ticket. If the broker accrues commission, check the balance entry for that period.'), mt5History),
      item('mt5-partial-close-settlement', history,
        bi('Đóng một phần vị thế MT5 thì lấy khối lượng nào khi kiểm kỳ hoàn?',
          'Which volume should I reconcile after partially closing an MT5 position?'),
        bi('Bắt đầu từ phần khối lượng đã khớp để đóng vị thế. Đối chiếu riêng phần đã đóng với quy tắc ghi nhận của chương trình và giữ phần còn mở để kiểm sau.',
          'Start with the executed volume that closed part of the position. Check that portion against the program’s credit rules and keep the open remainder separate.'), mt5History),
      item('xm-estimate-vs-wallet', xm,
        bi('App BackComTrader đã hiện ước tính hoàn phí XM nhưng My Wallet chưa có tiền thì đối chiếu ở đâu?',
          'What should I check if BackComTrader shows an estimated XM rebate and My Wallet has no credit?'),
        bi('Kiểm lịch sử My Wallet của XM để xác nhận tiền đã ghi có. Dùng ước tính trong BackComTrader App để tìm tài khoản và ngày giao dịch cần đối chiếu.',
          'Use XM My Wallet history to confirm the actual credit. Use the BackComTrader App estimate to identify the account and trade date to reconcile.'), payoutScope),
      item('xm-eligibility-linked-mt-id', xmLibrary,
        bi('XM đã nhận liên kết trong App nhưng không thấy hoàn phí thì cần đối chiếu mã tài khoản nào?',
          'Which account number should I match if an XM link is recorded but no rebate appears?'),
        bi('Khớp MT ID của giao dịch đã đóng với MT ID liên kết trên BackComTrader. Sau đó kiểm giao dịch có nằm sau thời điểm kích hoạt và có được XM xác nhận đủ điều kiện không.',
          'Match the MT ID on the closed trade to the MT ID linked to BackComTrader. Then check whether the trade followed activation and whether XM confirmed eligibility.'), payoutScope),
    ],
  },
  'mt5-contract-specifications': {
    title: bi('Tra quy mô hợp đồng, tick và tiền tệ trong MT5', 'Look up contract size, ticks and currencies in MetaTrader 5'),
    lead: bi('Dùng cửa sổ Specification của đúng mã để chuẩn hóa khối lượng, bước giá và tiền tệ khi đối chiếu chi phí.',
      'Use the symbol’s Specification window to normalize volume, price increments and currencies when comparing costs.'),
    related: ['exness-spread-and-pip-checks', 'mt5-trading-report-checks'],
    items: [
      item('mt5-open-symbol-specification', symbols,
        bi('Mở đặc tả của một mã trong MT5 desktop ở đâu?', 'Where do I open a symbol specification in MT5 desktop?'),
        bi('Mở Market Watch, bấm chuột phải vào đúng mã rồi chọn Specification. Nếu có nhiều mã gần giống nhau, giữ nguyên cả hậu tố khi tra.',
          'Open Market Watch, right-click the exact symbol and select Specification. Keep the full symbol suffix when similar names appear.'), mt5Symbol),
      item('mt5-contract-size-meaning', symbols,
        bi('So hai mức hoàn theo lot cần đọc thông số nào để biết mỗi lot chứa bao nhiêu đơn vị?',
          'Which MT5 field shows how many underlying units a lot represents?'),
        bi('Xem Contract size. Quy khối lượng lot về cùng số đơn vị theo đặc tả từng mã trước khi đối chiếu mức hoàn.',
          'Use Contract size. Convert each lot volume into the same number of underlying units before comparing rebate rates.'), mt5Symbol),
      item('mt5-tick-size-versus-value', symbols,
        bi('Tick size và Tick value trong MT5 khác nhau thế nào khi quy đổi biến động giá?',
          'How do Tick size and Tick value differ in the MT5 symbol specification?'),
        bi('Tick size là bước giá nhỏ nhất. Tick value là giá trị tiền của một bước biến động giá. Dùng đúng hai trường khi đổi từ chênh lệch giá sang tiền.',
          'Tick size is the minimum price increment. Tick value is the monetary value of one price increment. Use both fields when converting a price movement to money.'), mt5Symbol),
      item('mt5-profit-currency-meaning', symbols,
        bi('Trường Profit currency trong MT5 giúp xác định điều gì trước khi so chi phí bằng USD?',
          'What does Profit currency tell me before comparing a trading cost in USD?'),
        bi('Trường này cho biết đồng tiền dùng để tính lãi lỗ của mã. Nếu phép tính theo đặc tả cho ra đơn vị khác USD, xác định tỷ giá áp dụng trước khi so.',
          'It identifies the currency used to calculate profit or loss on the symbol. If your specification-based calculation uses another currency, determine the applicable conversion before comparing dollars.'), mt5Symbol),
      item('mt5-volume-step', symbols,
        bi('Tra bước tăng khối lượng lot hợp lệ của một mã trên MT5 ở đâu?',
          'Where do I find the valid lot-volume increment for a symbol in MT5?'),
        bi('Xem Volume step trong Specification. Đọc thêm khối lượng tối thiểu và tối đa nếu đang đối chiếu tính hợp lệ của một khối lượng cụ thể.',
          'Check Volume step in Specification. Read the minimum and maximum volumes as well when checking whether a particular trade size is valid.'), mt5Symbol),
      item('mt5-margin-currency', symbols,
        bi('Trường nào cho biết MT5 tính ký quỹ của mã theo đồng tiền nào?',
          'Which MT5 field identifies the currency used to calculate margin for a symbol?'),
        bi('Xem Margin currency trong Specification. Dùng mã tiền này khi đối chiếu số ký quỹ theo đặc tả với số đã quy đổi trên tài khoản.',
          'Check Margin currency in Specification. Use that currency code when reconciling the specification-based margin with the amount converted into account currency.'), mt5Symbol),
    ],
  },
  'xm-new-account-reconciliation': {
    title: bi('Kiểm liên kết và khoản hoàn đầu tiên trên tài khoản XM mới', 'Verify enrollment and first rebate on an additional XM account'),
    lead: bi('Đối chiếu từng số tài khoản trước khi tìm giao dịch đủ điều kiện và khoản tiền ghi có vào My Wallet.',
      'Match the account number before looking for eligible trades and the corresponding My Wallet credit.'),
    items: [
      item('xm-additional-profile-route', xm,
        bi('Đã có hồ sơ XM thì cần mở hồ sơ mới hay tạo thêm tài khoản giao dịch để nhận hoàn?',
          'Do I need a new XM profile or an additional trading account to enroll?'),
        bi('Hướng dẫn BackComTrader nêu mở tài khoản giao dịch bổ sung trong hồ sơ XM đang có. Sau khi tạo, xác nhận số tài khoản mới đã liên kết với chương trình.',
          'BackComTrader’s guide describes opening an additional trading account within the existing XM profile. Confirm that the new account number has been enrolled.'), payoutScope),
      item('xm-old-trades-after-opening-new', xm,
        bi('Mở tài khoản XM mới để nhận hoàn thì các lệnh trên tài khoản cũ có được tính theo không?',
          'Does opening an additional XM account make trades on the old account eligible?'),
        bi('Chương trình được xác nhận cho từng tài khoản giao dịch. Việc tạo tài khoản bổ sung không làm lệnh trên tài khoản cũ tự được tính hoàn theo liên kết mới.',
          'Enrollment applies to a specific trading account. Creating an additional account does not attach its new rebate link to trades placed on the old account.'), payoutScope),
      item('xm-new-account-login-details', xm,
        bi('Sau khi tạo tài khoản giao dịch XM bổ sung, có dùng lại số tài khoản và máy chủ cũ trên MT5 được không?',
          'Can I reuse the old XM account number and server after creating an additional account?'),
        bi('Dùng số và máy chủ ghi cho tài khoản mới. Kiểm tài khoản đang đăng nhập trên MT5 trước khi đối chiếu một giao dịch với hồ sơ nhận hoàn.',
          'Use the account number and server assigned to the new account. Check which account is signed in on MT5 before reconciling a trade against enrollment.'), payoutScope),
      item('xm-wallet-transfer-after-rebate', xm,
        bi('Hoàn phí đã vào XM My Wallet thì xem số tiền trên tài khoản giao dịch bằng cách nào?',
          'How can I move a rebate from XM My Wallet to an XM trading account?'),
        bi('Dùng chức năng chuyển nội bộ từ My Wallet sang tài khoản XM được chọn. Kiểm riêng dòng ghi có hoàn phí và dòng chuyển nội bộ để tránh đối soát hai lần cùng một khoản.',
          'Use the internal transfer from My Wallet to the selected XM trading account. Keep the rebate credit and internal transfer entries separate to avoid counting the same money twice.'), payoutScope),
    ],
  },
};
