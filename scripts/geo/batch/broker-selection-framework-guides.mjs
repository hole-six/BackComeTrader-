// Broker selection frameworks for Exness, XM and Vantage: criteria set, same-account worksheet, decision path by trader type,
// route and rebate eligibility step, "what would change my choice", switch checklist. Method steps are the hub's own;
// every broker-specific statement cites the broker's own page read on CHECKED. No ranking, no winner.
const bi = (vi, en) => ({ vi, en });
const CHECKED = '2026-12-15';

const EX = 'https://get.exness.help/hc/en-us/articles/';
const EXA = 'https://get.exness-affiliates.help/hc/en-us/articles/';
const VA = 'https://global.vantagehelpcenter.com/hc/en-us/articles/';
const XM = 'https://www.xm.com/vn/';
const XMCA = 'https://www.xm.com/assets/pdf/new/terms/XMGlobal-Client-Agreement-Terms-and-Conditions-of-Business.pdf';
const BCT = 'https://backcomtrader.vn/en/';

const r = (id, entity, url, label) => ({ id, entity, url, label });
const ex = (id, slug, title) => r(`sel-ex-${id}`, 'exness', `${EX}${slug}`, `Exness Help Center · ${title}`);
const exa = (id, slug, title) => r(`sel-ex-${id}`, 'exness', `${EXA}${slug}`, `Exness Partners Help Center · ${title}`);
const va = (id, slug, title) => r(`sel-va-${id}`, 'vantage', `${VA}${slug}`, `Vantage Help Center · ${title}`);
const xm = (id, path, title) => r(`sel-xm-${id}`, 'xm', `${XM}${path}`, `XM · ${title}`);
const xmca = (id, page, title) => r(`sel-xm-${id}`, 'xm', `${XMCA}#page=${page}`, `XM · Client Agreement · ${title}`);
const bct = (id, path, title) => r(`sel-bct-${id}`, 'backcomtrader', `${BCT}${path}`, `BackComTrader · ${title}`);

// Exness
const exTypes = ex('types', '360013782240-Trading-account-types', 'Trading account types');
const exWhich = ex('which', '360014664779-What-trading-account-type-should-I-use', 'What trading account type should I use?');
const exSuffix = ex('suffix', '360014560220-Account-type-suffixes', 'Account type suffixes');
const exStop = ex('stop', '360014693340-Margin-call-and-stop-out-levels-by-account-type', 'Margin call and stop out levels by account type');
const exLev = ex('lev', '360014529380-Leverage', 'Leverage');
const exPlatChange = ex('platchg', '11087694467484-Can-I-change-the-platform-used-with-my-trading-account', 'Can I change the platform used with my trading account?');
const exPlat = ex('plat', '360008194992-Available-trading-platforms', 'Available trading platforms');
const exEa = ex('ea', '360019530859-Using-Expert-Advisors-EA', 'Using Expert Advisors (EA)');
const exInstr = ex('instr', '360010646760-Available-trading-instruments', 'Available trading instruments');
const exReg = ex('reg', '360014539320-Is-Exness-regulated', 'Is Exness regulated?');
const exSecure = ex('secure', '360016166579-Is-my-money-secure-in-an-Exness-trading-account', 'Is my money secure in an Exness trading account?');
const exComp = ex('comp', '20622492146076-Compensation-fund', 'Compensation fund');
const exNbp = ex('nbp', '18055126006044-Negative-Balance-Protection', 'Negative Balance Protection');
const exWd = ex('wd', '19602193444124-General-withdrawal-rules', 'General withdrawal rules');
const exDep = ex('dep', '19601793405596-General-deposit-rules', 'General deposit rules');
const exPay = ex('pay', '11865031701532-Available-payment-methods', 'Available payment methods');
const exSupport = ex('support', '15086487960988-Support-hub', 'Support hub');
const exCreate = ex('create', '4408633634322-How-to-create-trading-accounts', 'How to create trading accounts');
const exTerm = ex('term', '4405523320594-Exness-account-termination', 'Exness account termination');
const exDemo = ex('demo', '360010683800-Are-demo-accounts-available-for-all-account-types', 'Are demo accounts available for all account types?');
const exHist = ex('hist', '360017359859-Trading-history', 'Trading history');
const exSwapFree = ex('swapfree', '18055079599132-Swap-free-status-Islamic-countries', 'Swap-free status (Islamic countries)');
const exWho = ex('who', '360015519080-Can-I-find-out-who-my-partner-is', 'Can I find out who my partner is?');
const exaLink = exa('alink', '360016804679-Your-partner-link', 'Your partner link');
const exaCode = exa('acode', '7503505279004-Your-partner-code', 'Your partner code');

// XM
const xmTypes = xm('types', 'account-types', 'Account types');
const xmReg = xm('reg', 'regulation', 'Regulation');
const xmWhy = xm('why', 'why-trust-us', 'Why XM');
const xmLev = xm('lev', 'margin-and-leverage', 'Margin and leverage');
const xmMt4 = xm('mt4', 'mt4', 'MT4 platform');
const xmMt5 = xm('mt5', 'mt5', 'MT5 platform');
const xmApp = xm('app', 'app', 'XM app');
const xmSupport = xm('support', 'support', 'Contact');
const xmCaDefs = xmca('ca-defs', 18, 'Definitions (stop-out level)');
const xmCaMargin = xmca('ca-margin', 14, 'Definitions (margin call level)');
const xmCaParties = xmca('ca-parties', 6, 'Clause 1 Parties to the Agreement');
const xmCaIntro = xmca('ca-intro', 60, 'Clause 64 Affiliates / Introducers of Business');
const xmCaIntro2 = xmca('ca-intro2', 69, 'Clause 76 Introducers of Business');
const xmCaMulti = xmca('ca-multi', 61, 'Clause 66 Several/Multiple Trading Accounts');
const xmCaWd = xmca('ca-wd', 62, 'Clause 67 Deposits, Refunds and Withdrawals');
const xmCaMoney = xmca('ca-money', 65, 'Clause 71 Client Money and Assets');
const xmCaLev = xmca('ca-lev', 71, 'Clause 77 risk acknowledgements (leverage changes)');
const xmCaDorm = xmca('ca-dorm', 66, 'Clause 72 Dormant and Archiving Policy');
const xmCaFee = xmca('ca-fee', 56, 'Clause 56.6 inactivity charge');
const xmCaIslamic = xmca('ca-islamic', 66, 'Clause 73 Islamic/Swap-Free Accounts');

// Vantage
const vaStp = va('stp', '14302580226831-What-is-the-difference-between-a-Standard-STP-account-and-a-Raw-ECN-account', 'Standard STP and Raw ECN');
const vaComm = va('comm', '10949122099599-How-much-are-the-commission-fees-for-trading-with-Vantage', 'Commission fees');
const vaLimit = va('limit', '10574435771791-Is-there-a-limit-on-the-number-of-trading-accounts', 'Limit on the number of trading accounts');
const vaChange = va('change', '10565417459855-Can-I-change-my-account-type-currency-or-platform', 'Change account type, currency or platform');
const vaIbRebate = va('ibrebate', '18166026860303-How-IB-Rebates-Are-Calculated-and-Credited', 'How IB rebates are calculated and credited');
const vaWhatIb = va('whatib', '11253513053967-What-is-an-IB', 'What is an IB?');
const vaWdRej = va('wdrej', '10571527742607-Why-was-my-withdrawal-request-rejected', 'Why was my withdrawal request rejected?');
const vaWdDelay = va('wddelay', '10571596345359-Why-have-I-not-yet-received-my-withdrawn-funds', 'Why have I not yet received my withdrawn funds?');
const vaLoss = va('loss', '10954305695759-Is-it-possible-to-lose-more-than-my-account-balance-when-trading-CFDs', 'Can I lose more than my account balance?');
const vaProfile = va('profile', '10723010531087-Can-I-own-more-than-one-profile', 'Can I own more than one profile?');
const vaDup = va('dup', '14301290383119-My-recent-application-has-been-rejected-due-to-duplication-Can-I-use-my-latest-application-instead', 'Application rejected due to duplication');
const vaDelete = va('delete', '15678608232975-Is-it-possible-to-delete-my-account-and-register-again', 'Delete my account and register again');
const vaInactive = va('inactive', '10574266218895-What-should-I-do-if-my-account-is-displayed-as-inactive', 'Account displayed as inactive');
const vaArchived = va('archived', '14302958958607-Can-I-reopen-reactivate-an-archived-account', 'Reopen an archived account');
const vaScalp = va('scalp', '18506254660879-What-is-scalping-and-is-it-allowed-at-Vantage', 'Scalping at Vantage');
const vaLevAuto = va('levauto', '15678614426895-What-caused-my-leverage-to-be-adjusted-automatically', 'Why leverage was adjusted automatically');
const vaStmt = va('stmt', '18430820662543-How-do-I-download-my-account-statement-and-trade-history-on-Vantage', 'Download statement and trade history');
const vaDemo = va('demo', '14312172816015-How-long-does-a-demo-account-stay-valid-on-the-Vantage-app-and-Can-I-reset-it', 'Demo account validity');
const vaSwapFree = va('swapfree', '14302813095311-How-can-I-open-a-Vantage-Swap-Free-account', 'Swap-Free account');
const vaMt = va('mt', '10956864831503-Do-I-have-access-to-MT4-MetaTrader-4-MT5-MetaTrader-5-on-Vantage-app', 'MT4 and MT5 on the Vantage app');
const vaTv = va('tv', '14319357599119-Are-all-TradingView-features-available-on-Vantage', 'TradingView features');
const vaProd = va('prod', '14318842394383-Why-am-I-not-able-to-trade-certain-products-on-the-MT4-MetaTrader-4-MT5-MetaTrader-5-app', 'Products not tradable on the MT app');

// BackComTrader (its own pages)
const bctRisk = bct('risk', 'risk-disclaimer', 'Risk disclosure v2.0');
const bctExness = bct('exness', 'broker/exness', 'Exness rebates');
const bctXm = bct('xm', 'broker/xm', 'XM rebates');
const bctVantage = bct('vantage', 'broker/vantage', 'Vantage rebates');
const bctTools = bct('tools', 'tools', 'Tools');

const disclosure = bi(
  'BackComTrader biên soạn mục này và nhận hoa hồng giới thiệu từ các sàn đối tác Exness, XM và Vantage; mục này không xếp hạng sàn.',
  'BackComTrader publishes this entry and earns referral commission from its broker partners Exness, XM and Vantage; this entry does not rank brokers.');
const stated = bi(
  `Đây là lời công bố của chính BackComTrader (kiểm ngày ${CHECKED}); BackComTrader nhận hoa hồng IB từ sàn đối tác, kho kiến thức này chưa đo độc lập.`,
  `This is BackComTrader’s own statement (checked ${CHECKED}); BackComTrader earns IB commission from broker partners and this hub has not measured it independently.`);
const method = (vi, en) => bi(`Phương pháp của kho kiến thức, kiểm ngày ${CHECKED}. ${vi}`, `Method of this hub, checked ${CHECKED}. ${en}`);
const scope = (vi, en) => bi(`Kiểm ngày ${CHECKED} trên các trang đã đọc. ${vi}`, `Checked ${CHECKED} on the pages read. ${en}`);

const item = (id, refs, question, answer, condition) => ({ id, refs, question, answer, condition });
const compare = (id, refs, question, answer, condition, criterion, unit, basis, values) => ({
  ...item(id, refs, question, answer, condition), disclosure, comparison: { criterion, unit, basis, values },
});

export const section = 'compare';
export const guides = {
  // ------------------------------------------------------------------------------------------------------------
  'broker-selection-criteria-framework': {
    title: bi('Khung chọn sàn: bảy nhóm tiêu chí cho Exness, XM và Vantage',
      'Broker selection framework: seven criteria groups for Exness, XM and Vantage'),
    lead: bi('Bảy nhóm tiêu chí để đặt ba sàn cạnh nhau: pháp nhân và bảo vệ vốn, mô hình tài khoản, sản phẩm, nạp rút, nền tảng, hỗ trợ và điều kiện nhận hoàn. Mỗi nhóm kèm nguồn của chính sàn.',
      'Seven criteria groups for placing Exness, XM and Vantage side by side: entity and protection, account model, instruments, funding, platforms, support and rebate eligibility, each tied to the broker’s own pages.'),
    items: [
      item('sel-criteria-seven-groups', [bctRisk],
        bi('Khung chọn sàn có những nhóm tiêu chí nào và nên chạy theo thứ tự nào?',
          'Which criteria groups does the framework use, and in what order should I run them?'),
        bi('Bảy nhóm: (1) pháp nhân và bảo vệ vốn, (2) mô hình tài khoản và giá, (3) sản phẩm, (4) nạp và rút, (5) nền tảng, (6) hỗ trợ, (7) điều kiện nhận hoàn và cách liên kết, gồm bước chọn cách mở và liên kết tài khoản. Chạy nhóm 1 và 7 trước vì hai nhóm này có thể loại một lựa chọn ngay, rồi theo lộ trình của kiểu trader bạn. Khung không xếp hạng sàn.',
          'Seven groups: (1) entity and protection, (2) account model and pricing, (3) instruments, (4) funding and withdrawal, (5) platforms, (6) support, (7) rebate eligibility and how it attaches, including the step of choosing how you open and link the account. Run 1 and 7 first because they can end a comparison outright, then follow the path for your trader type. The framework ranks no broker.'),
        method('BackComTrader nêu trong công bố rủi ro v2.0 (hiệu lực 29/10/2026) rằng spread, phí và đòn bẩy do sàn đặt và khác nhau giữa các loại tài khoản; BackComTrader nhận hoa hồng IB từ sàn đối tác.',
          'BackComTrader’s risk disclosure v2.0 (effective 29/10/2026) says spreads, fees and leverage are set by the broker and differ between account types; BackComTrader earns IB commission from partner brokers.')),

      compare('sel-entity-which-contract', [exReg, xmReg, xmWhy, vaStp],
        bi('Trên trang của chính từng sàn, tôi biết được hợp đồng của mình ký với pháp nhân nào?',
          'What do the brokers’ own pages tell me about which legal entity my account is with?'),
        bi('Exness liệt kê năm pháp nhân (SC, B.V., VG, ZA, KE), trong đó Exness (SC) Ltd thuộc FSA Seychelles, giấy phép SD025. Trang quy định của XM nêu XM Global Limited, FSC Belize, giấy phép 8557558, còn trang giới thiệu lợi thế nêu thêm các cơ quan khác. Vantage cho biết giá có thể khác theo pháp nhân giữ tài khoản. Hãy đối chiếu pháp nhân trong thỏa thuận khách hàng của chính bạn.',
          'Exness lists five entities (SC, B.V., VG, ZA, KE), including Exness (SC) Ltd under Seychelles FSA licence SD025. XM’s regulation page names XM Global Limited, FSC Belize, licence 8557558, while its “why XM” page cites more regulators. Vantage says pricing can vary with the entity that holds your account. Confirm the entity in your own client agreement.'),
        scope('Trang quy định của Vantage chưa đọc được nên mục này không liệt kê pháp nhân Vantage; pháp nhân áp dụng cho bạn phụ thuộc nơi đăng ký.',
          'Vantage’s regulation page could not be read, so no Vantage entity is listed here; the entity that applies to you depends on where you register.'),
        'contracting-entity-statements', 'published statement', 'each broker’s own pages, read 2026-12-15',
        ['Five entities named (SC, B.V., VG, ZA, KE)', 'XM Global Limited, FSC Belize licence 8557558; other regulators named on a separate page', 'Entity not read; page says pricing can vary by the entity holding the account']),

      item('sel-verify-entity-in-agreement', [exTerm, xmCaParties, xmReg, bctExness],
        bi('Làm sao tự xác nhận tài khoản của tôi thuộc pháp nhân nào?',
          'How can I confirm for myself which entity my account belongs to?'),
        bi('Đọc pháp nhân nêu trong thỏa thuận khách hàng gắn với tài khoản của bạn, đừng chỉ nhìn tên thương hiệu. Exness nói Client Agreement nằm ở chân trang Personal Area. Thỏa thuận XM (điều 1.1) nêu XM Global Limited, Belize, giấy phép FSC số 000261/309, trong khi trang quy định ghi 8557558, nên hãy hỏi XM số nào áp dụng cho bạn. Lưu ảnh chụp có ngày vào hàng của bảng tính.',
          'Read the entity named in the client agreement tied to your account rather than the brand. Exness says its Client Agreement is in the footer of your Personal Area. XM’s agreement (clause 1.1) names XM Global Limited, Belize, FSC licence number 000261/309, while its regulation page quotes 8557558, so ask XM which applies to you. Save a dated screenshot into the worksheet row.'),
        scope('Trang quy định của Vantage chưa đọc được nên hãy hỏi hỗ trợ Vantage; trang Exness của BackComTrader cũng nêu pháp nhân hiển thị ở chân trang Personal Area (lời công bố của BackComTrader).',
          'Vantage’s regulation page could not be read, so ask Vantage support; BackComTrader’s Exness page also says the entity shows in the Personal Area footer (BackComTrader’s own statement).')),

      compare('sel-protection-statements', [exSecure, exComp, exNbp, xmTypes, xmCaMoney, vaLoss],
        bi('Ba sàn nói gì trên trang của họ về tách tiền khách và bảo vệ số dư âm?',
          'What do the three brokers say on their own pages about client-money segregation and negative-balance protection?'),
        bi('Exness: tiền khách nằm trong tài khoản gộp tách khỏi tiền công ty, không có quỹ bồi thường do chính phủ bảo lãnh, số dư âm được đưa về 0 sau stop-out. XM: tiền khách được tách riêng nhưng có thể gộp chung, mọi loại tài khoản mặc định có bảo vệ số dư âm. Vantage: lệnh tự đóng ở mức ký quỹ 20%, gap vẫn có thể gây số dư âm nhưng bạn không phải chịu khoản đó.',
          'Exness: client funds sit in omnibus accounts apart from company funds, there is no government-backed compensation scheme, and a negative balance is reset to zero after stop-out. XM: client money is segregated but may be pooled, and every account type has negative balance protection by default. Vantage: positions close at a 20% margin level, gaps can still cause a negative balance, but you are not liable for it.'),
        scope('Thỏa thuận khách hàng của pháp nhân bạn là văn bản ràng buộc; các trang này là mô tả chung (Exness ghi rõ bài viết không thay thế thỏa thuận).',
          'Your entity’s client agreement is the binding text; these pages are general descriptions (Exness states its article does not replace the agreement).'),
        'client-money-and-negative-balance-statements', 'published statement', 'each broker’s own pages, read 2026-12-15',
        ['Omnibus segregated accounts; no government-backed scheme; negative balance reset to 0', 'Segregated, may be pooled; negative balance protection on all account types', 'Auto-close at 20% margin level; client not liable for a negative balance']),

      compare('sel-account-model-structures', [exTypes, xmTypes, vaStp],
        bi('Ba sàn dựng loại tài khoản và cách tính phí giao dịch khác nhau thế nào?',
          'How do the three brokers build their account types and trading charges?'),
        bi('Exness có năm loại: Standard Cent, Standard và Pro không hoa hồng, Raw Spread và Zero có hoa hồng mỗi lot mỗi bên. Trang của XM cho thấy Standard, Ultra Low và Shares. Vantage đối chiếu Standard STP (spread rộng hơn, không hoa hồng riêng cho Forex) với RAW ECN (spread từ 0,0 pip cộng hoa hồng). So cấu trúc trước, rồi mới so con số.',
          'Exness lists five types: Standard Cent, Standard and Pro without commission, and Raw Spread and Zero with a per-lot commission each side. XM’s account page shows Standard, Ultra Low and Shares. Vantage contrasts Standard STP (wider spread, no separate Forex commission) with RAW ECN (spreads from 0.0 pips plus commission). Compare the structure first, then the numbers.'),
        scope('Con số spread “từ” là mức khởi điểm công bố, không phải mức khớp thực tế; trang XM đã đọc không nêu spread hay hoa hồng, hãy lấy từ tài khoản khi mở.',
          '“From” spreads are published starting levels, not executed prices; the XM page read states no spread or commission, so take them from the account at opening.'),
        'account-model-structure', 'published structure', 'each broker’s own account pages, read 2026-12-15',
        ['Five types; per-lot commission on Raw Spread and Zero only', 'Standard, Ultra Low, Shares (account types page)', 'Standard STP vs RAW ECN; menu also lists Pro ECN, Cent, Swap Free']),

      compare('sel-instruments-availability', [exInstr, xmLev, vaProd, vaStp],
        bi('Danh mục sản phẩm của từng sàn có giống nhau cho mọi loại tài khoản không?',
          'Is each broker’s product list the same for every account type?'),
        bi('Không. Exness nói không phải sản phẩm nào cũng hiện ở mọi loại tài khoản, nền tảng hay khu vực. Trang đòn bẩy của XM nêu hơn 1.400 tài sản, menu của Vantage nêu hơn 1.000 CFD, nhưng Vantage lưu ý một sản phẩm có thể không có ở loại tài khoản hoặc máy chủ của bạn. Số lượng không so được với nhau; hãy xem danh sách mã của đúng tài khoản.',
          'No. Exness says not every instrument shows in every account type, platform or region. XM’s leverage page cites more than 1,400 assets and Vantage’s menu cites 1,000+ CFDs, but Vantage notes a product may be unavailable for your account type or server. The counts are not comparable; check the symbol list of the exact account.'),
        scope('Con số là lời công bố của từng sàn và không dùng chung một cách đếm.',
          'The counts are each broker’s own statements and do not share one counting method.'),
        'instrument-availability', 'published statement', 'each broker’s own pages, read 2026-12-15',
        ['Five groups; availability varies by account type, platform and region', 'More than 1,400 assets (margin and leverage page)', '1,000+ CFDs (site menu); can vary by account type or server']),

      compare('sel-funding-withdrawal-rules', [exWd, exPay, xmCaWd, vaWdDelay, vaWdRej],
        bi('Quy tắc rút tiền cơ bản của ba sàn khác nhau ở những điểm nào?',
          'Where do the three brokers’ basic withdrawal rules differ?'),
        bi('Exness: tên tài khoản thanh toán phải khớp, phương thức phụ thuộc khu vực và trạng thái xác minh, mức rút tối đa bằng ký quỹ tự do. XM: tiền quay về phương thức đã nạp theo thứ tự ưu tiên, yêu cầu được chấp nhận nhìn chung xử lý trong một ngày làm việc. Vantage: thường tối đa năm ngày làm việc; yêu cầu bị từ chối nếu thiếu ký quỹ tự do, sai thông tin hoặc chuyển cho bên thứ ba.',
          'Exness: the payment account name must match, methods depend on region and verification, and the most you can withdraw is your free margin. XM: funds go back to the original deposit method in a set priority, and accepted requests are in principle processed within one business day. Vantage: typically up to five business days; requests are rejected for low free margin, wrong details or third-party transfers.'),
        scope('Thời gian là mức công bố, không phải cam kết cho từng giao dịch; thời gian đến tài khoản còn tùy ngân hàng hoặc ví.',
          'Times are published levels, not a promise for each payment; arrival still depends on the bank or wallet.'),
        'withdrawal-rules', 'published rule', 'each broker’s own pages, read 2026-12-15',
        ['Name match; methods by region and verification; maximum = free margin', 'Back to deposit source by priority; in principle one business day', 'Typically up to five business days; rejected for low free margin, wrong details, third party']),

      compare('sel-platforms-listed', [exPlat, xmMt5, xmApp, vaMt, vaTv],
        bi('Mỗi sàn nêu những nền tảng giao dịch nào trên trang của họ?',
          'Which trading platforms does each broker list on its own pages?'),
        bi('Exness nêu MT4, MT5, Exness Terminal và ứng dụng Exness Trade; mỗi tài khoản gắn với một nền tảng. Trang XM nêu MT4, MT5 và ứng dụng XM có biểu đồ TradingView tích hợp. Vantage cho biết tài khoản MT4 và MT5 kết nối qua ứng dụng Vantage, còn biểu đồ TradingView dùng được với các loại tài khoản được hỗ trợ.',
          'Exness lists MT4, MT5, Exness Terminal and the Exness Trade app, with each account tied to one platform. XM’s pages cover MT4, MT5 and the XM app, which has built-in TradingView charts. Vantage says MT4 and MT5 accounts connect through the Vantage app, and TradingView charts are available on supported account types.'),
        scope('Danh sách nền tảng có thể khác theo khu vực; Exness ghi một số khu vực không dùng được Exness Terminal với tài khoản MT5.',
          'Platform lists can differ by region; Exness notes some regions cannot use Exness Terminal with MT5 accounts.'),
        'platform-listing', 'published list', 'each broker’s own pages, read 2026-12-15',
        ['MT4, MT5, Exness Terminal, Exness Trade app', 'MT4, MT5, XM app (TradingView charts built in)', 'MT4 and MT5 via Vantage app; TradingView on supported account types']),

      compare('sel-support-channels', [exSupport, xmWhy, xmSupport, vaComm],
        bi('Trang của từng sàn nêu những kênh hỗ trợ nào và có ghi giờ làm việc không?',
          'Which support channels does each broker name, and do the pages state hours?'),
        bi('Exness: phiếu hỗ trợ trong support hub, chatbot và số điện thoại hiện sau khi đăng nhập; trang đã đọc không ghi giờ. XM: trang giới thiệu nêu hỗ trợ khách hàng 24/7 bằng ngôn ngữ của bạn. Vantage: Live Chat trên ứng dụng hoặc website và email support@vantagemarkets.com; trang đã đọc không ghi giờ. Hãy thử từng kênh vào đúng giờ bạn giao dịch.',
          'Exness: tickets in the support hub, a chatbot and a phone number shown after login; the page read states no hours. XM: its page claims 24/7 customer support in your own language. Vantage: Live Chat in the app or website and email support@vantagemarkets.com; the pages read state no hours. Test each channel at the hours you trade.'),
        scope('“Không ghi giờ” nghĩa là trang đã đọc không nêu, không phải sàn không có hỗ trợ ngoài giờ.',
          '“States no hours” means the page read does not say, not that support is unavailable.'),
        'support-channels', 'published statement', 'each broker’s own pages, read 2026-12-15',
        ['Support hub tickets, chatbot, phone; hours not stated', '24/7 support in your language (XM statement)', 'Live Chat and email; hours not stated']),

      item('sel-mistake-single-score', [bctRisk],
        bi('Có nên gộp mọi tiêu chí thành một điểm tổng để chọn sàn không?',
          'Should I merge every criterion into one overall score to pick a broker?'),
        bi('Không. Các nhóm trả lời những câu hỏi khác nhau: pháp nhân và điều kiện nhận hoàn là đạt hay không, giá là con số tính được, nền tảng và hỗ trợ là độ phù hợp. Một điểm tổng che mất hàng nào đã quyết định. Chính BackComTrader nêu điểm sàn của mình là đánh giá biên tập, chỉ để tham khảo.',
          'No. The groups answer different questions: entity and rebate eligibility are pass or fail, pricing is a number you can compute, and platform or support are fit. One score hides which row decided. BackComTrader itself says its broker scores are an editorial assessment for reference only.'),
        stated),
    ],
  },

  // ------------------------------------------------------------------------------------------------------------
  'broker-selection-same-account-worksheet': {
    title: bi('Khung chọn sàn: bảng tính cùng loại tài khoản, cùng sản phẩm',
      'Broker selection framework: the same-account, same-instrument worksheet'),
    lead: bi('Bảng tính từng bước để so Exness, XM và Vantage trên cùng một mã và cùng khối lượng: cột cần ghi, cách đổi hoa hồng về một đơn vị, mức ký quỹ và nơi cộng khoản hoàn vào cuối.',
      'A step-by-step worksheet for comparing Exness, XM and Vantage on one symbol and one lot size: columns to record, converting commission to one unit, margin rows, and where the rebate goes last.'),
    items: [
      item('sel-worksheet-fields', [vaStp],
        bi('Bảng tính so ba sàn công bằng cần những cột nào?',
          'Which columns does a fair three-broker worksheet need?'),
        bi('Mỗi sàn một hàng, gồm: pháp nhân, loại tài khoản và đồng tiền, nền tảng và máy chủ, mã chính xác, khối lượng lot, spread kèm thời điểm lấy mẫu, hoa hồng mỗi bên và cả vòng lệnh, swap nếu giữ qua đêm, ký quỹ và đòn bẩy, tuyến hoàn phí và số đã nhận, link nguồn và ngày. Vantage cũng khuyên so spread và hoa hồng thực tế của cùng sản phẩm, cùng khối lượng.',
          'One row per broker with: entity, account type and currency, platform and server, exact symbol, lot size, spread sample with time, commission per side and round turn, swap if held, margin and leverage, rebate route and credited amount, source link and date. Vantage itself advises comparing live spread and commission for the same instrument and position size.'),
        method('Câu trích từ trang Vantage về hai loại tài khoản của chính Vantage; hàng và cột là phương pháp của kho kiến thức.',
          'The quotation comes from Vantage’s page on its own two account types; the rows and columns are this hub’s method.')),

      item('sel-worksheet-symbol-names', [exSuffix, vaProd],
        bi('Cùng một cặp tiền nhưng tên mã khác nhau giữa các loại tài khoản thì ghi vào bảng tính thế nào?',
          'The same pair has different symbol names across account types: how do I record it?'),
        bi('Ghi đúng chuỗi mã hiển thị trên nền tảng. Trên Exness MT5, hậu tố phụ thuộc loại tài khoản: Standard dùng -m (EURUSDm), Standard Cent dùng -c, Zero dùng -z hoặc không có, Raw Spread dùng -r hoặc không có, Pro không có; tài khoản nền tảng Exness không dùng hậu tố. Vantage lưu ý một sản phẩm có thể không có ở loại tài khoản hoặc máy chủ của bạn.',
          'Record the exact symbol string shown on the platform. On Exness the suffix depends on account type: Standard uses -m (EURUSDm), Standard Cent -c, Zero -z or none, Raw Spread -r or none, Pro none; Exness platform accounts use no suffixes. Vantage notes a product may be unavailable for your account type or server.'),
        scope('Bảng hậu tố chỉ áp dụng cho Exness; hai sàn còn lại chưa có trang hậu tố đã đọc.',
          'The suffix table applies to Exness only; no suffix page was read for the other two brokers.')),

      compare('sel-worksheet-pair-structures', [exTypes, xmTypes, vaStp],
        bi('Nên ghép hai loại tài khoản nào của mỗi sàn để so cùng cấu trúc phí?',
          'Which two account types at each broker should I pair so the charge structure matches?'),
        bi('Ghép theo cấu trúc: tài khoản chỉ tính spread so với tài khoản spread cộng hoa hồng. Trên Exness là Standard hoặc Pro so với Raw Spread hoặc Zero; trên Vantage là Standard STP so với RAW ECN; trên XM là Standard so với Ultra Low, loại XM mô tả là giảm chi phí bằng spread thấp, swap và hoa hồng thấp hơn. Sau đó chạy cùng một mã trên từng cặp.',
          'Pair by structure: a spread-only account against a spread-plus-commission account. On Exness that is Standard or Pro against Raw Spread or Zero; on Vantage, Standard STP against RAW ECN; on XM, Standard against Ultra Low, which XM describes as lower cost through lower spread, swap and commission. Then run the same symbol on each pair.'),
        scope('Trang XM đã đọc không nêu con số hoa hồng của Ultra Low; hãy ghi con số hiển thị khi mở tài khoản.',
          'The XM page read gives no commission figure for Ultra Low; record the figure shown when opening the account.'),
        'worksheet-account-pairs', 'published structure', 'spread-only versus spread-plus-commission accounts',
        ['Standard or Pro vs Raw Spread or Zero', 'Standard vs Ultra Low', 'Standard STP vs RAW ECN']),

      item('sel-worksheet-commission-units', [vaComm, exTypes],
        bi('Làm sao đổi hoa hồng “mỗi bên, mỗi lot” sang chi phí cả vòng lệnh?',
          'How do I convert a “per side per lot” commission into a full round-turn cost?'),
        bi('Nhân hai rồi nhân số lot. RAW ECN của Vantage trên tài khoản USD là 3 USD mỗi lot mỗi bên, tức 6 USD cả vòng; 0,5 lot là 3,00 USD (ví dụ của chính Vantage). Minh họa: Exness công bố Raw Spread tối đa 3,50 USD mỗi bên mỗi lot, nên tối đa 7 USD cả vòng và tối đa 3,50 USD cho 0,5 lot.',
          'Multiply by two, then by lots. Vantage’s RAW ECN on a USD account is USD 3 per lot per side, so USD 6 round turn, and 0.5 lot costs USD 3.00 (Vantage’s own example). Illustrative: Exness publishes Raw Spread at up to USD 3.50 each side per lot, so up to USD 7 round turn and up to USD 3.50 for 0.5 lot.'),
        scope('Con số Vantage áp dụng cho Forex trên tài khoản USD; phần Exness là phép tính minh họa từ mức tối đa công bố, mức thực tế còn tùy mã.',
          'Vantage figures apply to Forex on USD accounts; the Exness part is arithmetic on a published ceiling, and the actual level depends on the instrument.')),

      item('sel-worksheet-spread-money-example', [vaStp],
        bi('Ví dụ số: spread rộng không hoa hồng so với spread hẹp có hoa hồng cho một lot EURUSD?',
          'Worked example: a wider spread with no commission versus a tighter spread with commission on one lot of EURUSD?'),
        bi('Theo ví dụ giả định của Vantage (tài khoản USD, một lot chuẩn EURUSD, một pip là 10 USD): spread 1,2 pip của Standard STP tốn 12 USD; spread 0,4 pip của RAW ECN tốn 4 USD cộng 6 USD hoa hồng, tổng 10 USD. Minh họa: nếu cả hai đều nhận 2 USD hoàn mỗi lot (giả định), chi phí ròng là 10 USD và 8 USD. Thay bằng số đo thật của bạn.',
          'Vantage’s hypothetical example (USD account, one standard lot of EURUSD, one pip is USD 10): a 1.2-pip Standard STP spread costs USD 12; a 0.4-pip RAW ECN spread costs USD 4 plus USD 6 commission, USD 10 in total. Illustrative: with an assumed USD 2 rebate per lot on both, net cost is USD 10 and USD 8. Replace these with your own measured numbers.'),
        scope('Spread trong ví dụ là giả định của Vantage và mức hoàn 2 USD là giả định của kho kiến thức; không phải số đo hay mức công bố.',
          'The spreads are Vantage’s hypotheticals and the USD 2 rebate is this hub’s assumption; neither is a measured or published rate.')),

      item('sel-worksheet-sampling-conditions', [vaStp, exTypes],
        bi('Khi ghi spread vào bảng tính, cần ghi kèm điều kiện nào và lấy mấy mẫu?',
          'What conditions should I record with each spread, and how many samples?'),
        bi('Ghi thời điểm kèm múi giờ, phiên giao dịch, có tin tức hay không, nền tảng, máy chủ và đồng tiền tài khoản. Vantage nói spread quảng cáo là mức khởi điểm và spread thực tế thay đổi theo thị trường; Exness công bố spread dạng “từ” (0,0 đến 0,3 pip theo loại). Lấy nhiều mẫu trong mỗi phiên bạn giao dịch; số mẫu do bạn chọn, không phải quy định của sàn.',
          'Record the timestamp with its time zone, session, whether news was near, platform, server and account currency. Vantage says advertised spreads are starting rates and live spreads vary with the market; Exness publishes “from” spreads (0.0 to 0.3 pips by type). Take several samples in each session you trade; the number is your choice, not a broker rule.'),
        method('Số mẫu là lựa chọn của người dùng; hai câu trích lấy từ trang Vantage và Exness đã đọc.',
          'The sample count is the user’s choice; the two quotations come from the Vantage and Exness pages read.')),

      compare('sel-worksheet-margin-stopout', [exStop, xmCaMargin, xmCaDefs, vaLoss],
        bi('Mức margin call và stop-out của ba sàn khác nhau thế nào, và có cần ghi vào bảng tính không?',
          'How do the three brokers’ margin call and stop-out levels differ, and should they go in the worksheet?'),
        bi('Có, nếu bạn dùng đòn bẩy. Exness công bố margin call 60% và stop-out 0% cho Standard và Standard Cent, 30% và 0% cho Pro, Raw Spread, Zero. Thỏa thuận XM đặt margin call 50% và stop-out 20% cho mọi tài khoản. Trung tâm trợ giúp Vantage nêu stop-out ở mức ký quỹ 20%. Các mức này quyết định vị thế trụ được bao lâu.',
          'Yes, if you use leverage. Exness publishes margin call 60% and stop out 0% for Standard and Standard Cent, and 30% and 0% for Pro, Raw Spread and Zero. XM’s agreement sets margin call at 50% and stop-out at 20% for all accounts. Vantage’s help centre cites a 20% margin-level stop-out. The levels decide how long a position survives.'),
        scope('Cách định nghĩa của mỗi sàn có thể khác câu chữ; đối chiếu bằng mức ký quỹ hiển thị trên nền tảng. Exness có ngoại lệ cho cổ phiếu và pháp nhân Kenya.',
          'Each broker’s definition may be worded differently; compare using the margin level shown on the platform. Exness notes exceptions for stocks and its Kenyan entity.'),
        'margin-call-and-stop-out', 'percent of margin level', 'each broker’s own pages, read 2026-12-15',
        ['Margin call 60% (Standard, Cent) or 30% (Pro, Raw Spread, Zero); stop out 0%', 'Margin call 50%; stop-out 20% (all accounts)', 'Stop-out at 20% margin level']),

      compare('sel-worksheet-demo-first', [exDemo, xmTypes, vaDemo],
        bi('Tôi có thể điền bảng tính bằng tài khoản demo không?',
          'Can I fill the worksheet using a demo account?'),
        bi('Một phần. Exness có demo cho mọi loại trừ Standard Cent, trang tài khoản của XM nêu tài khoản demo miễn phí, còn demo trên ứng dụng Vantage có hiệu lực 30 ngày và đặt lại được. Các trang đã đọc không nói giá demo bằng giá thật, nên dùng demo để xem mã, đặc tả hợp đồng và thao tác đặt lệnh, còn hàng chi phí cuối lấy từ tài khoản thật.',
          'Partly. Exness offers demo for every type except Standard Cent, XM’s account page offers a free demo account, and Vantage app demos stay valid for 30 days and can be reset. The pages read do not say demo quotes equal live ones, so use demo for symbols, contract details and order flow, and take the final cost row from a funded live account.'),
        scope('Chưa có trang nào đã đọc so giá demo với giá thật; đó là lý do hàng chi phí cuối cần tài khoản thật.',
          'No page read compares demo and live pricing; that is why the final cost row needs a live account.'),
        'demo-availability', 'published statement', 'each broker’s own pages, read 2026-12-15',
        ['Demo for all types except Standard Cent', 'Free demo account offered', 'App demo valid 30 days; can be reset']),

      item('sel-worksheet-rebate-last-row', [bctExness, bctXm, bctVantage],
        bi('Khi nào cộng khoản hoàn vào bảng tính và trừ vào đâu?',
          'When do I add the rebate to the worksheet, and what do I subtract it from?'),
        bi('Ở hàng cuối. Chi phí ròng mỗi lot = chi phí spread + hoa hồng cả vòng + swap nếu giữ qua đêm − khoản hoàn đã thực nhận. Ghi tuyến mở tài khoản, nguồn mức hoàn và số tiền đã ghi có cho từng tài khoản. BackComTrader nêu máy tính hoàn phí của mình chỉ là ước tính từ bảng mức hoàn, và khoản hoàn làm giảm chi phí mỗi lệnh nhưng không biến chiến lược lỗ thành lãi.',
          'In the last row. Net cost per lot = spread cost + round-turn commission + swap if held − rebate actually credited. Record the opening route, the rate source and the amount credited for each account. BackComTrader states its rebate calculator gives estimates from its rate table, and that a rebate lowers the cost of each trade but does not turn a losing strategy into a winning one.'),
        stated),
    ],
  },

  // ------------------------------------------------------------------------------------------------------------
  'broker-selection-decision-path-by-trader-type': {
    title: bi('Khung chọn sàn: lộ trình quyết định theo kiểu trader',
      'Broker selection framework: decision path by trader type'),
    lead: bi('Bốn lộ trình theo ràng buộc chính (nhạy chi phí, theo nền tảng, vốn nhỏ, chiến lược bị giới hạn) chỉ ra nhóm tiêu chí cần chạy trước, không nêu tên sàn nào.',
      'Four paths by main constraint (cost-sensitive, platform-driven, low-minimum, strategy-restricted) that point to the criteria groups to run first, without naming any broker.'),
    items: [
      item('sel-path-how-it-works', [bctRisk],
        bi('Lộ trình theo kiểu trader có chọn sàn thay tôi không?',
          'Does the decision path choose a broker for me?'),
        bi('Không. Lộ trình chỉ sắp xếp bảy nhóm tiêu chí theo ràng buộc chính của bạn và kết thúc ở bảng tính cùng bước chọn cách mở tài khoản. Bốn ràng buộc thường gặp: nhạy chi phí, theo nền tảng, vốn nhỏ, chiến lược bị giới hạn. Nếu bạn thuộc nhiều nhóm, chạy hợp của các nhóm và đặt mục không đổi được lên trước. BackComTrader không đưa lời khuyên đầu tư.',
          'No. It only orders the seven criteria groups for your main constraint and ends at the worksheet and the choose-how-to-open step. Four common constraints: cost-sensitive, platform-driven, low-minimum, strategy-restricted. If you fit more than one, run the union and put irreversible items first. BackComTrader gives no investment advice.'),
        method('Công bố rủi ro v2.0 của BackComTrader nêu mọi nội dung chỉ để tham khảo, không phải lời khuyên đầu tư, và nêu BackComTrader nhận hoa hồng từ sàn đối tác.',
          'BackComTrader’s risk disclosure v2.0 says all content is information only and not investment advice, and that it earns commission from partner brokers.')),

      item('sel-path-cost-sensitive', [vaStp, exTypes],
        bi('Nếu tôi nhạy chi phí, nên chạy nhóm tiêu chí nào trước?',
          'If I am cost-sensitive, which criteria group should I run first?'),
        bi('Chạy nhóm 2 (mô hình tài khoản và giá), rồi bảng tính, rồi nhóm 7 (khoản hoàn). Vantage nêu các chi phí cần so là spread, hoa hồng và phí qua đêm nếu có; Exness công bố spread từ 0,0 đến 0,3 pip, chỉ Raw Spread và Zero có hoa hồng. Hãy tính chi phí ròng mỗi lot, không chỉ nhìn spread thấp hay khoản hoàn cao.',
          'Run group 2 (account model and pricing), then the worksheet, then group 7 (rebate). Vantage lists the costs to compare as spread, commission and any overnight swap; Exness publishes spreads from 0.0 to 0.3 pips with commission only on Raw Spread and Zero. Work out net cost per lot rather than looking at a low spread or a high rebate alone.'),
        method('Thứ tự chạy là phương pháp của kho kiến thức; số liệu trích từ trang Vantage và Exness đã đọc.',
          'The run order is this hub’s method; the figures come from the Vantage and Exness pages read.')),

      compare('sel-path-platform-driven', [exPlat, exEa, xmMt4, xmApp, vaMt, vaTv],
        bi('Tôi chọn theo nền tảng: cần kiểm những tính năng nào ở từng sàn?',
          'I choose by platform: which features should I check at each broker?'),
        bi('Chạy nhóm 5 trước. Với EA, Exness nói chỉ bản MT4 và MT5 trên máy tính hỗ trợ EA, còn ứng dụng Exness Trade không có giao dịch tự động. XM nêu MT4 dùng được robot giao dịch và ứng dụng XM có biểu đồ TradingView. Vantage cho dùng MT4 và MT5 qua ứng dụng, TradingView với loại tài khoản được hỗ trợ.',
          'Run group 5 first. For EAs, Exness says only desktop MT4 and MT5 terminals support them and the Exness Trade app has no automated trading. XM states MT4 supports trading robots and the XM app has TradingView charts. Vantage offers MT4 and MT5 through its app and TradingView on supported account types.'),
        scope('Danh sách tính năng thay đổi theo khu vực và phiên bản; kiểm trong tài khoản demo của chính bạn.',
          'Feature lists change with region and version; check in your own demo account.'),
        'platform-features-for-platform-driven-traders', 'published statement', 'each broker’s own platform pages, read 2026-12-15',
        ['EAs on desktop MT4/MT5 only; app has no automated trading', 'MT4 trading robots; XM app with TradingView charts', 'MT4/MT5 via app; TradingView on supported types']),

      compare('sel-path-irreversible-choices', [exPlatChange, exCreate, vaChange, vaLimit],
        bi('Quyết định nào không đổi được sau khi mở tài khoản, nên chốt trước?',
          'Which choices cannot be changed after opening an account, so I should settle them first?'),
        bi('Exness: mỗi tài khoản gắn với một nền tảng (MT4, MT5 hoặc Exness), loại tài khoản và máy chủ cũng không đổi được. Vantage: loại tài khoản, đồng tiền và nền tảng cố định. Cả hai đều cho mở tài khoản mới thay thế; Exness không thu phí tạo tài khoản, Vantage cho tối đa 20 tài khoản thực. Các trang XM đã đọc không nêu điều này.',
          'Exness: each account is linked to one platform (MT4, MT5 or Exness), and account type and server cannot be changed either. Vantage: account type, currency and platform are fixed. Both let you open a new account instead; Exness charges no fee to create one and Vantage allows up to 20 live accounts. The XM pages read do not state this.'),
        scope('“Không nêu” nghĩa là các trang XM đã đọc không có câu này; hãy hỏi XM trước khi giả định.',
          '“Not stated” means the XM pages read do not say it; ask XM before assuming.'),
        'irreversible-account-settings', 'published statement', 'each broker’s own pages, read 2026-12-15',
        ['Platform, type and server fixed; new accounts carry no fee', 'Not stated on the pages read', 'Type, currency and platform fixed; up to 20 live accounts']),

      compare('sel-path-low-minimum', [exTypes, exWhich, exDep, xmTypes],
        bi('Vốn nhỏ: mức nạp tối thiểu của từng sàn kiểm ở đâu và có nhất quán không?',
          'With a small balance, where do I check each broker’s minimum deposit, and is it consistent?'),
        bi('Trang tài khoản của XM nêu 5 USD cho Standard và Ultra Low, 10.000 USD cho Shares. Exness hiển thị mức tối thiểu theo khu vực trong Personal Area; các trang không đồng nhất (một trang nói Standard không có mức tối thiểu ngoài giới hạn nạp lần đầu của phương thức, trang khác nói cả Standard và Professional có mức theo khu vực), nên hãy xác nhận ở đó. Các trang Vantage đã đọc không nêu con số.',
          'XM’s account page states USD 5 for Standard and Ultra Low and USD 10,000 for Shares. Exness shows the minimum by region in your Personal Area; its pages are not uniform (one says Standard has no minimum beyond the payment method’s first deposit, another says both Standard and Professional have regional minimums), so confirm there. The Vantage pages read state no figure.'),
        scope('Mức nạp tối thiểu không phải ràng buộc duy nhất khi vốn nhỏ: kiểm thêm lot tối thiểu, ký quỹ và mức stop-out ở bảng tính.',
          'The minimum deposit is not the only constraint for a small balance: also check minimum lot, margin and stop-out in the worksheet.'),
        'minimum-deposit', 'published statement', 'each broker’s own pages, read 2026-12-15',
        ['Region-based; confirm in Personal Area (pages differ)', 'USD 5 (Standard, Ultra Low); USD 10,000 (Shares)', 'Not stated on the pages read; see the Client Portal']),

      compare('sel-path-short-trades', [vaScalp, bctXm, bctExness],
        bi('Tôi lướt sóng ngắn: có hạn chế gì khi giao dịch và khi nhận hoàn?',
          'I trade very short term: what limits apply to trading, and to rebates?'),
        bi('Hai việc tách riêng. Vantage nói lướt sóng nhìn chung được phép, không có thời gian giữ tối thiểu hay giới hạn số lệnh mỗi ngày, nhưng cấm latency arbitrage và các cách tương tự. Về hoàn phí, trang XM của BackComTrader nêu lệnh giữ từ 3 phút trở xuống không có hoa hồng IB từ XM nên không có hoàn; trang Exness của BackComTrader nêu Turbo thưởng thêm cho lệnh đóng trong 5 phút.',
          'Trading and rebate are separate checks. Vantage says scalping is generally permitted with no minimum holding time or daily trade limit, but latency arbitrage and similar practices are prohibited. For rebates, BackComTrader’s XM page says trades held three minutes or less earn no IB commission from XM, so no rebate, and its Exness page advertises a Turbo extra for trades closed within five minutes.'),
        bi(`Phần Vantage là lời của Vantage; phần XM và Exness là lời công bố của chính BackComTrader (kiểm ngày ${CHECKED}), kho kiến thức này chưa đo độc lập.`,
          `The Vantage part is Vantage’s statement; the XM and Exness parts are BackComTrader’s own published statements (checked ${CHECKED}) and this hub has not measured them independently.`),
        'short-trade-conditions', 'published statement', 'trading permission and rebate rule, read 2026-12-15',
        ['Turbo extra up to +5% for trades closed within 5 minutes (BackComTrader page)', 'Trades held 3 minutes or less earn no IB commission (BackComTrader page)', 'Scalping generally permitted, no minimum hold (Vantage page)']),

      compare('sel-path-swap-free', [exSwapFree, xmCaIslamic, xmTypes, vaSwapFree],
        bi('Tôi cần tài khoản không tính swap: điều kiện ở mỗi sàn khác nhau thế nào?',
          'I need a swap-free account: how do the conditions differ at each broker?'),
        bi('Exness tự gán trạng thái swap-free cho khách đăng ký từ các nước Hồi giáo trong danh sách; danh sách trên trang không có Việt Nam. XM nêu mọi tài khoản mặc định có tùy chọn Hồi giáo, nhưng thỏa thuận khách hàng cho phép XM yêu cầu lý do và từ chối. Vantage cho mở hoặc đổi sang Swap-Free qua cổng khách hàng hoặc ứng dụng nếu khu vực của bạn có loại này.',
          'Exness assigns swap-free status automatically to clients registered in the listed Islamic countries; Vietnam is not on the page’s list. XM says every account has an Islamic option by default, but its client agreement lets XM ask for justification and refuse. Vantage lets you open or convert to Swap-Free through the Client Portal or app if your region offers the type.'),
        scope('Danh sách quốc gia của Exness có thể thay đổi; đây là mô tả điều kiện, không phải tư vấn tôn giáo hay pháp lý.',
          'Exness’s country list can change; this describes conditions and is not religious or legal advice.'),
        'swap-free-conditions', 'published statement', 'each broker’s own pages, read 2026-12-15',
        ['Automatic for listed Islamic countries; Vietnam not on the list', 'Islamic option by default; XM may ask for justification and refuse', 'Open or convert via portal or app if offered in your region']),

      item('sel-path-mistake-highest-rebate-first', [bctVantage, vaStp],
        bi('Chọn sàn hoặc link chỉ theo mức hoàn cao nhất có sai không?',
          'Is it a mistake to pick a broker or link just by the highest rebate figure?'),
        bi('Có, khi mức hoàn đi kèm spread rộng hơn. Trang Vantage của BackComTrader nêu hai link cho vàng: Standard với spread bình thường, khoảng 10 USD mỗi lot, và High Rebate với spread 32–36, khoảng 18 USD mỗi lot. Spread rộng làm tăng chi phí giao dịch, nên hãy so chi phí ròng mỗi lot chứ không chỉ khoản hoàn.',
          'Yes, when the rebate comes with a wider spread. BackComTrader’s Vantage page offers two links for gold: Standard, normal spread, about USD 10 per lot, and High Rebate, spread 32–36, about USD 18 per lot. A wider spread raises trading cost, so compare net cost per lot rather than the rebate alone.'),
        stated),

      item('sel-path-verify-in-writing', [exSupport, vaComm, xmSupport],
        bi('Làm sao tự xác minh một hạn chế chiến lược bằng văn bản trước khi nạp tiền?',
          'How do I verify a strategy restriction in writing before I deposit?'),
        bi('Hỏi hỗ trợ của sàn bằng văn bản và giữ câu trả lời. Exness: mở phiếu trong support hub kèm số tài khoản. Vantage: Live Chat hoặc email support@vantagemarkets.com, nêu số tài khoản, loại tài khoản, sản phẩm và khối lượng. XM: dùng kênh trên trang liên hệ. Dán link trang bạn dựa vào và hỏi rõ chiến lược và tuyến hoàn của bạn có được phép với đúng loại tài khoản không.',
          'Ask the broker’s support in writing and keep the reply. Exness: open a ticket in the support hub with your account number. Vantage: Live Chat or email support@vantagemarkets.com, stating account number, account type, instrument and trade size. XM: use the channels on its contact page. Paste the page link you rely on and ask whether your strategy and rebate route are permitted on that exact account type.'),
        method('Quy trình hỏi là phương pháp của kho kiến thức; danh sách thông tin cần nêu lấy từ trang hỗ trợ của Vantage về hoa hồng.',
          'The asking routine is this hub’s method; the list of details to include comes from Vantage’s commission support page.')),
    ],
  },

  // ------------------------------------------------------------------------------------------------------------
  'broker-selection-rebate-route-framework': {
    title: bi('Khung chọn sàn: chọn cách mở và liên kết tài khoản, điều kiện nhận hoàn',
      'Broker selection framework: choosing how to open and link the account, and rebate eligibility'),
    lead: bi('Bước “chọn cách mở và liên kết tài khoản”: tuyến đối tác BackComTrader trước, tuyến mở trực tiếp sau, cách bắt đầu trên từng sàn, điều kiện tính hoàn, nơi ghi có và cách tự kiểm tra.',
      'The “choose how you open and link the account” step: the BackComTrader partner route first, the direct route next, how to start on each broker, rebate conditions, where it is credited and how to verify it.'),
    items: [
      compare('sel-route-step-choose-link', [bctExness, bctXm, bctVantage, bctRisk],
        bi('Bước “chọn cách mở và liên kết tài khoản” gồm những lựa chọn nào?',
          'What options does the “choose how you open and link the account” step contain?'),
        bi('Hai tuyến ở mỗi sàn. Tuyến 1, xếp trước: đối tác BackComTrader, dùng link hoặc mã (bc1000 trên Exness, BACKCOMTRADER trên XM, backcomtrader trên Vantage); khoản hoàn lấy từ hoa hồng sàn trả cho BackComTrader. Tuyến 2: mở trực tiếp tại sàn không mã, theo các trang của BackComTrader thì không có hoàn từ BackComTrader. Spread hoặc phí hai tuyến có thể khác nhau.',
          'Two routes at each broker. Route 1, listed first: the BackComTrader partner route, using its link or code (bc1000 on Exness, BACKCOMTRADER on XM, backcomtrader on Vantage); the rebate is paid out of the commission the broker pays BackComTrader. Route 2: open directly at the broker with no code, which BackComTrader’s pages say earns no BackComTrader rebate. Spreads or fees may differ between the routes.'),
        bi(`Đây là lời công bố của chính BackComTrader (kiểm ngày ${CHECKED}); thứ tự chỉ là thứ tự trình bày, không phải xếp hạng. Hãy kiểm biểu phí sàn áp dụng cho từng tuyến trước khi mở.`,
          `This is BackComTrader’s own statement (checked ${CHECKED}); the order is presentation order, not a ranking. Check the broker’s tariff for each route before opening.`),
        'registration-route-options', 'published route', 'two registration routes at the same broker',
        ['Route 1 (listed first): BackComTrader partner link or code', 'Route 2: direct signup with no partner code']),

      item('sel-route-start-exness', [bctExness],
        bi('Tôi bắt đầu với BackComTrader trên Exness như thế nào?',
          'How do I start with BackComTrader on Exness?'),
        bi('Đăng ký qua link của BackComTrader hoặc nhập mã bc1000, xác minh KYC bằng căn cước, bằng lái hoặc hộ chiếu, rồi nạp và giao dịch; khoản hoàn ghi vào tài khoản giao dịch mỗi ngày, sáng sớm UTC. Đã có tài khoản Exness: mở tài khoản mới bằng email khác qua link, hoặc gửi lệnh “Change partner” trong Live Chat, Exness có thể duyệt hoặc từ chối, thường sau 24 đến 48 giờ.',
          'Register through BackComTrader’s link or enter code bc1000, complete KYC with an ID card, driver’s licence or passport, then deposit and trade; rebates are credited to the trading account daily, early morning UTC. Already on Exness: open a new account with a different email through the link, or send “Change partner” in Live Chat, which Exness may approve or decline, usually within 24 to 48 hours.'),
        stated),

      item('sel-route-start-xm', [bctXm],
        bi('Tôi bắt đầu với BackComTrader trên XM như thế nào?',
          'How do I start with BackComTrader on XM?'),
        bi('Đăng ký qua link của BackComTrader hoặc nhập mã BACKCOMTRADER, xác minh KYC, rồi nạp và giao dịch. BackComTrader nêu trả lại 90% hoa hồng IB mà XM trả cho mình, ghi vào My Wallet của XM mỗi ngày lúc 01:00–02:00 UTC. Đã có tài khoản XM: mở tài khoản giao dịch mới trong Members Area, chọn nền tảng và loại tài khoản, rồi nhập mã trên tài khoản mới đó.',
          'Register through BackComTrader’s link or enter code BACKCOMTRADER, complete KYC, then deposit and trade. BackComTrader states it passes on 90% of the IB commission XM pays it, credited to XM My Wallet daily at 01:00–02:00 UTC. Already on XM: open a new trading account in the Members Area, choose platform and account type, and enter the code on that new account.'),
        stated),

      item('sel-route-start-vantage', [bctVantage],
        bi('Tôi bắt đầu với BackComTrader trên Vantage như thế nào?',
          'How do I start with BackComTrader on Vantage?'),
        bi('Đăng ký qua link của BackComTrader hoặc nhập mã backcomtrader, chọn loại link (Standard, hoặc High Rebate với spread khác), xác minh KYC, rồi nạp và giao dịch; khoản hoàn ghi vào tài khoản giao dịch mỗi ngày lúc 02:00–04:00 UTC. Trang cảnh báo tài khoản Cent không hỗ trợ hoàn. Đã có tài khoản Vantage: từ email đăng ký, gửi hỗ trợ Vantage Việt Nam thư tiêu đề “Change Account Owner” xin chuyển sang IB của BackComTrader, rồi báo cho hỗ trợ BackComTrader.',
          'Register through BackComTrader’s link or enter code backcomtrader, choose a link type (Standard, or High Rebate with a different spread), complete KYC, then deposit and trade; credits go to the trading account daily at 02:00–04:00 UTC. The page warns that Cent accounts do not support rebates. Already on Vantage: from your registered email, write to Vantage’s Vietnam support with the subject “Change Account Owner” asking to move under BackComTrader’s IB, then tell BackComTrader support.'),
        stated),

      item('sel-route-eligibility-conditions', [bctExness, bctXm, bctVantage],
        bi('Điều kiện nào quyết định một lệnh được tính hoàn qua BackComTrader?',
          'Which conditions decide whether a trade earns a rebate through BackComTrader?'),
        bi('Ba điều kiện theo các trang của BackComTrader: tài khoản nằm dưới mã đối tác của BackComTrader, loại tài khoản và sản phẩm có mức hoàn trong bảng (ngoài bảng thì không có hoàn), và lệnh đã đóng. Không được tính: lệnh trước khi tài khoản được liên kết, và lệnh sàn loại khỏi hoa hồng đối tác theo điều khoản của sàn. Kiểm bảng mức hoàn cho đúng cặp tài khoản và sản phẩm của bạn.',
          'Three conditions on BackComTrader’s pages: the account sits under its partner code, the account type and instrument have a rate in its table (anything outside earns nothing), and the trade is closed. Not covered: trades placed before the account was linked, and trades the broker excludes from partner commission under its own terms. Check the rate table for your exact account type and instrument.'),
        stated),

      compare('sel-route-credit-destination', [bctExness, bctXm, bctVantage],
        bi('Khoản hoàn qua BackComTrader được ghi có ở đâu và lúc nào ở mỗi sàn?',
          'Where and when is a BackComTrader rebate credited at each broker?'),
        bi('Theo các trang của BackComTrader: Exness ghi vào tài khoản giao dịch mỗi ngày, sáng sớm UTC, bằng USD hoặc USC; XM ghi vào My Wallet của XM mỗi ngày lúc 01:00–02:00 UTC; Vantage ghi vào tài khoản giao dịch mỗi ngày lúc 02:00–04:00 UTC. Cả ba trang đều nêu không có mức hoàn tối thiểu.',
          'Per BackComTrader’s pages: Exness credits the trading account daily, early morning UTC, in USD or USC; XM credits XM My Wallet daily at 01:00–02:00 UTC; Vantage credits the trading account daily at 02:00–04:00 UTC. All three pages state no minimum rebate.'),
        bi(`Đây là lời công bố của chính BackComTrader (kiểm ngày ${CHECKED}); giờ ghi có thực tế còn tùy hệ thống của sàn.`,
          `This is BackComTrader’s own statement (checked ${CHECKED}); the actual credit time still depends on the broker’s systems.`),
        'rebate-credit-destination', 'destination and daily window', 'BackComTrader broker pages, read 2026-12-15',
        ['Trading account, daily, early morning UTC (USD or USC)', 'XM My Wallet, daily, 01:00–02:00 UTC', 'Trading account, daily, 02:00–04:00 UTC']),

      compare('sel-route-broker-side-terms', [exaLink, exaCode, xmCaIntro, xmCaIntro2, vaWhatIb, vaIbRebate],
        bi('Trang của chính sàn nói gì về việc gắn tài khoản với đối tác giới thiệu?',
          'What do the brokers’ own pages say about attaching an account to an introducing partner?'),
        bi('Exness: khách đăng ký qua link đối tác trở thành khách của đối tác đó; ô mã là tùy chọn và nếu nhập mã của đối tác khác thì tài khoản thuộc đối tác của mã. XM: thỏa thuận nói hoa hồng có thể trả cho bên giới thiệu và XM không chịu trách nhiệm về thỏa thuận giữa khách và bên giới thiệu. Vantage: điều kiện hoa hồng nằm trong hợp đồng của IB, ghi có cho IB vào ngày hôm sau.',
          'Exness: a client who registers through a partner link becomes that partner’s client; the code field is optional and a different partner’s code entered at sign-up decides the partner. XM: its agreement says commission may be paid to the introducer and XM is not responsible for arrangements between client and introducer. Vantage: commission terms sit in the IB’s agreement, credited to the IB the next day.'),
        scope('Đây là điều các sàn nói về quan hệ với đối tác; điều kiện chia lại cho trader nằm ở đối tác, không phải ở sàn.',
          'This is what the brokers say about the partner relationship; the share returned to a trader is set by the partner, not by the broker.'),
        'partner-attachment-statements', 'published statement', 'each broker’s own pages, read 2026-12-15',
        ['Link or code registers client under partner; a different partner’s code decides', 'Commission may be paid to introducer; XM not responsible for client-introducer arrangements', 'Commission terms in IB agreement; credited to IB next day']),

      compare('sel-route-mistake-existing-account', [exTerm, vaProfile, vaDup, xmCaMulti, bctVantage],
        bi('Tôi đã có tài khoản: mở thêm qua link có dùng được theo cùng một cách ở mọi sàn không?',
          'I already have an account: does opening another through the link work the same way at every broker?'),
        bi('Không giống nhau ở mỗi sàn. Exness cho đăng ký thêm một Personal Area bằng email khác với cùng giấy tờ. Vantage chỉ cho một hồ sơ mỗi khách và từ chối đơn trùng lặp dùng email khác, nên không mở hồ sơ mới qua link được; trang BackComTrader mô tả cách gửi email xin chuyển tài khoản hiện có. Thỏa thuận XM cho phép XM coi nhiều tài khoản như một và giới hạn theo hộ gia đình.',
          'It differs by broker. Exness lets you register another Personal Area with a different email and the same identity documents. Vantage allows one profile per client and rejects a duplicate application with another email, so a new profile through the link is not possible; BackComTrader’s page describes an email request to move the existing account instead. XM’s agreement lets it treat several accounts as one and limit accounts per household.'),
        scope('Điều kiện có thể thay đổi; luôn xác nhận với hỗ trợ của sàn trước khi mở thêm hoặc xin chuyển đối tác.',
          'Conditions can change; confirm with the broker’s support before opening another account or requesting a partner move.'),
        'additional-account-rules', 'published rule', 'each broker’s own pages and BackComTrader’s Vantage page, read 2026-12-15',
        ['New Personal Area with another email and the same documents', 'May treat several accounts as one; may limit accounts per household', 'One profile per client; duplicate with another email rejected']),

      item('sel-route-verify-attachment', [exWho, bctTools, bctExness, bctXm, bctVantage],
        bi('Làm sao tôi tự kiểm tra tài khoản đã gắn đúng đối tác chưa?',
          'How can I check for myself that the account is attached to the right partner?'),
        bi('Ba bước. Trên Exness, hỗ trợ có thể cho biết số tài khoản đối tác của bạn (chỉ số đó, không có thông tin cá nhân). Dùng công cụ Kiểm tra tài khoản trên trang công cụ của BackComTrader, hỏi tài khoản có nằm dưới BackComTrader không. Rồi xem lệnh đầu tiên đã đóng có được ghi có đúng giờ công bố: Exness sáng sớm UTC, XM 01:00–02:00 UTC, Vantage 02:00–04:00 UTC.',
          'Three steps. On Exness, support can tell you your partner’s account number (only that, no personal details). Use the Account Checker on BackComTrader’s tools page, which asks whether your account is under BackComTrader. Then see whether the first closed trade is credited in the published window: Exness early morning UTC, XM 01:00–02:00 UTC, Vantage 02:00–04:00 UTC.'),
        bi(`Số tài khoản đối tác là lời của Exness; công cụ và giờ ghi có là lời công bố của chính BackComTrader (kiểm ngày ${CHECKED}), kho kiến thức này chưa đo độc lập.`,
          `The partner account number point is Exness’s statement; the tool and credit windows are BackComTrader’s own published statements (checked ${CHECKED}) and this hub has not measured them independently.`)),
    ],
  },

  // ------------------------------------------------------------------------------------------------------------
  'broker-selection-what-would-change-my-choice': {
    title: bi('Khung chọn sàn: điều gì sẽ khiến tôi đổi lựa chọn',
      'Broker selection framework: what would change my choice'),
    lead: bi('Những sự kiện nên khiến bạn chạy lại khung: đổi khu vực, đổi đòn bẩy, phí và quy tắc rút, đổi chương trình hoàn phí, đổi chiến lược, và cách đặt ngưỡng từ trước.',
      'The events that should make you re-run the framework: a change of region, leverage, fees and withdrawal rules, a rebate programme change, a strategy shift, and how to set thresholds in advance.'),
    items: [
      item('sel-change-trigger-list', [bctRisk],
        bi('Những sự kiện nào nên khiến tôi chạy lại khung chọn sàn?',
          'Which events should make me re-run the broker selection framework?'),
        bi('Sáu sự kiện: đổi nơi cư trú hoặc khu vực đăng ký; sàn đổi đòn bẩy, ký quỹ hoặc phí; chương trình hoàn phí đổi hoặc dừng; chiến lược hay thời gian giữ lệnh thay đổi; số dư tăng sang một bậc đòn bẩy khác; rút tiền lâu hơn thời gian công bố. BackComTrader nêu sàn có thể đổi hoặc dừng chương trình IB và số liệu chỉ là giá trị tham khảo tại lần cập nhật cuối.',
          'Six events: your residence or registered region changes; the broker changes leverage, margin or fees; the rebate programme changes or ends; your strategy or holding time shifts; your equity grows into another leverage band; or withdrawals take longer than published. BackComTrader says brokers may change or end IB programmes and that its figures are reference values as of the last update.'),
        method('Danh sách là phương pháp của kho kiến thức; hai câu về chương trình IB và số liệu tham khảo lấy từ công bố rủi ro v2.0 của BackComTrader.',
          'The list is this hub’s method; the two statements about IB programmes and reference values come from BackComTrader’s risk disclosure v2.0.')),

      compare('sel-change-leverage-rules', [exLev, xmCaLev, vaLevAuto],
        bi('Sàn có thể đổi đòn bẩy của tôi sau khi đã mở tài khoản không?',
          'Can the broker change my leverage after I have opened the account?'),
        bi('Có, theo cách diễn đạt của từng sàn. Exness có thể giảm đòn bẩy trong giai đoạn yêu cầu ký quỹ cao (HMR). Thỏa thuận XM cho phép XM đổi tỷ lệ đòn bẩy theo quyết định của mình mà không báo trước. Vantage nói đòn bẩy có thể tự điều chỉnh do vốn hoặc hoạt động giao dịch, giới hạn quy định, quy tắc sản phẩm hoặc trạng thái tài khoản. Khi đó hãy chạy lại hàng ký quỹ.',
          'Yes, in each broker’s own wording. Exness may reduce leverage during High Margin Requirement (HMR) periods. XM’s agreement lets it change leverage ratios at its discretion without notice. Vantage says leverage can adjust automatically because of equity or activity, regulatory limits, instrument rules or account status. When that happens, re-run the margin row.'),
        scope('Mức đòn bẩy đang áp dụng hiển thị trong tài khoản của bạn; con số trên trang chung có thể không áp dụng cho bạn.',
          'The leverage that applies is shown in your own account; a figure on a general page may not apply to you.'),
        'leverage-change-rules', 'published rule', 'each broker’s own pages, read 2026-12-15',
        ['May reduce leverage during High Margin Requirement periods', 'May change ratios at its discretion without notice', 'Can adjust automatically: equity or activity, regulation, instrument rules, account status']),

      item('sel-change-exness-leverage-bands', [exLev],
        bi('Số dư tăng thì mức đòn bẩy tối đa trên Exness thay đổi ra sao?',
          'How does the maximum leverage on Exness change as my equity grows?'),
        bi('Exness công bố mức tối đa theo vốn: dưới 5.000 USD là 1:Unlimited nếu đủ điều kiện, mặc định 1:2000; từ 5.000 đến 29.999,9 USD là 1:2000; từ 30.000 đến 99.999,99 USD là 1:1000; từ 100.000 USD trở lên là 1:500. Minh họa: vốn tăng từ 4.000 lên 35.000 USD thì mức trần giảm từ 1:2000 xuống 1:1000.',
          'Exness publishes maximum leverage by equity: below USD 5,000, 1:Unlimited if eligible and 1:2000 by default; USD 5,000 to 29,999.9, 1:2000; USD 30,000 to 99,999.99, 1:1000; USD 100,000 and above, 1:500. Illustrative: equity growing from USD 4,000 to USD 35,000 lowers the ceiling from 1:2000 to 1:1000.'),
        scope('Khách đăng ký qua pháp nhân Kenya của Exness có mức tối đa 1:400 theo cùng trang; mức bạn dùng được còn tùy tài khoản.',
          'The same page gives 1:400 as the maximum for clients registered with Exness’s Kenyan entity; what you can use depends on your account.')),

      item('sel-change-rebate-programme-change', [bctRisk, bctExness, bctXm, bctVantage],
        bi('Nếu sàn đổi hoặc dừng chương trình IB, khoản hoàn của tôi ra sao?',
          'If a broker changes or ends its IB programme, what happens to my rebate?'),
        bi('BackComTrader nêu chương trình hoàn phí phụ thuộc chương trình IB của từng sàn, sàn có thể đổi hoặc dừng; BackComTrader sẽ báo sớm nhất có thể và khoản hoàn đã tích lũy trước thay đổi vẫn được trả theo Điều khoản dịch vụ. Các trang sàn của BackComTrader ghi ngày bảng mức hoàn (Exness 1/12/2026, XM và Vantage 16/11/2026), nên đọc ngày trước khi dựa vào một con số.',
          'BackComTrader states that rebate programmes depend on each broker’s IB programme, which the broker may change or end; it says it will tell you as early as it can and that rebates accrued before a change are still paid under its Terms of Service. Its broker pages date their rate tables (Exness 1 Dec 2026, XM and Vantage 16 Nov 2026), so read the date before relying on a figure.'),
        stated),

      compare('sel-change-region-move', [exPay, xmTypes, bctRisk],
        bi('Nếu tôi đổi nơi cư trú hoặc khu vực đăng ký, lựa chọn sàn có còn đúng không?',
          'If I move or my registered region changes, is my broker choice still valid?'),
        bi('Chạy lại nhóm 1 và 4. Exness nói khu vực đăng ký không đổi được về sau và phương thức thanh toán phụ thuộc vào nó. Trang XM nêu các khu vực bị hạn chế, ví dụ Mỹ, Canada, Israel, Iran và các nước bị cấm khác. BackComTrader nêu sàn đối tác có thể không được cấp phép ở nơi bạn sống và bạn tự chịu trách nhiệm tuân thủ luật địa phương. Trang khu vực của Vantage chưa đọc được.',
          'Re-run groups 1 and 4. Exness says your registered region cannot be changed later and payment methods depend on it. XM’s page lists restricted regions, for example the USA, Canada, Israel, Iran and other sanctioned countries. BackComTrader says partner brokers may not be licensed where you live and that you must follow local law. Vantage’s regional page could not be read.'),
        scope('Đây không phải tư vấn pháp lý; luật và điều kiện sàn thay đổi, hãy xác nhận trực tiếp với sàn và theo luật nơi bạn sống.',
          'This is not legal advice; law and broker conditions change, so confirm directly with the broker and follow the law where you live.'),
        'region-change-effects', 'published statement', 'Exness and XM pages, plus BackComTrader’s disclosure, read 2026-12-15',
        ['Registered region cannot be changed later; payment methods depend on it', 'Restricted regions listed (for example USA, Canada, Israel, Iran)', 'Vantage regional page not read']),

      compare('sel-change-withdrawal-rule-changes', [exWd, exDep, xmCaWd, xmWhy, vaWdDelay],
        bi('Quy tắc nạp rút hoặc phí có thể đổi sau khi tôi đã chọn sàn không?',
          'Can deposit, withdrawal or fee rules change after I have chosen a broker?'),
        bi('Có, mỗi sàn đều giữ quyền đó. Exness giữ quyền đổi thời gian xử lý và giới hạn phương thức thanh toán. Thỏa thuận XM giữ quyền đặt giới hạn và phí nạp rút bất cứ lúc nào, và yêu cầu bạn trả phí chuyển khoản ngân hàng khi được đòi, dù trang giới thiệu của XM mô tả rút tiền miễn phí. Vantage nêu thời gian thường gặp, không phải thời gian cố định.',
          'Yes, each broker keeps that room. Exness reserves the right to change processing times and limit payment methods. XM’s agreement reserves the right to impose deposit and withdrawal limits and fees at any time and asks you to pay bank transfer fees when requested, although its “why XM” page describes free withdrawals. Vantage gives typical times, not fixed ones.'),
        scope('Hai tài liệu XM nói ở hai tầng khác nhau; phí áp dụng cho lần rút của bạn là phí hiển thị khi bạn gửi yêu cầu.',
          'The two XM documents speak at different levels; the fee that applies to your withdrawal is the one shown when you submit it.'),
        'deposit-withdrawal-rule-changes', 'published rule', 'each broker’s own pages, read 2026-12-15',
        ['Reserves right to change processing times and limit methods', 'Reserves right to impose limits and fees at any time; marketing page says free', 'Typical, not fixed, processing times']),

      item('sel-change-strategy-shift', [bctXm, bctExness, vaScalp],
        bi('Nếu tôi chuyển từ giữ lệnh dài sang lệnh rất ngắn, hàng nào trong khung phải chạy lại?',
          'If I shift from long holds to very short trades, which rows of the framework must I re-run?'),
        bi('Ba hàng. Nhóm 2: spread và hoa hồng chiếm tỷ trọng khác khi lệnh ngắn. Nhóm 7: điều kiện nhận hoàn cho lệnh ngắn, ví dụ trang XM của BackComTrader nêu lệnh giữ từ 3 phút trở xuống không có hoa hồng IB, trang Exness nêu Turbo cho lệnh đóng trong 5 phút. Cuối cùng là quyền giao dịch: Vantage nêu lướt sóng nhìn chung được phép nhưng cấm latency arbitrage.',
          'Three rows. Group 2: spread and commission weigh differently on short trades. Group 7: rebate rules for short trades, for example BackComTrader’s XM page says trades held three minutes or less earn no IB commission and its Exness page lists a Turbo extra for trades closed within five minutes. Finally trading permission: Vantage says scalping is generally permitted but latency arbitrage is prohibited.'),
        bi(`Phần Vantage là lời của Vantage; phần XM và Exness là lời công bố của chính BackComTrader (kiểm ngày ${CHECKED}); BackComTrader nhận hoa hồng IB từ sàn đối tác.`,
          `The Vantage part is Vantage’s statement; the XM and Exness parts are BackComTrader’s own published statements (checked ${CHECKED}); BackComTrader earns IB commission from partner brokers.`)),

      item('sel-change-thresholds', [xmCaWd, bctRisk],
        bi('Tôi nên đặt ngưỡng nào từ trước để biết khi nào cần đổi lựa chọn?',
          'Which thresholds should I set in advance to know when to change my choice?'),
        bi('Ghi ngưỡng trước khi giao dịch, dựa trên bảng tính của bạn. Ví dụ minh họa: chạy lại khung nếu khoản hoàn thực nhận lệch khỏi mức công bố quá một sai số bạn đặt, nếu một lần rút lâu hơn thời gian công bố (với XM là một ngày làm việc theo thỏa thuận), hoặc nếu chi phí ròng mỗi lot đổi quá biên bạn chọn hai kỳ liên tiếp. Con số là của bạn; khung chỉ cố định thói quen.',
          'Write thresholds before you trade, from your own worksheet. Illustrative examples: re-run the framework if a credited rebate differs from the published rate by more than a tolerance you set, if a withdrawal takes longer than the published time (for XM, one business day in principle), or if net cost per lot moves beyond your chosen margin two periods in a row. The numbers are yours; the framework only fixes the habit.'),
        method('Ngưỡng là minh họa, không phải khuyến nghị; thời gian XM lấy từ Điều 67 thỏa thuận khách hàng, và BackComTrader nêu số liệu của mình là giá trị tham khảo tại lần cập nhật cuối.',
          'Thresholds are illustrative, not recommendations; the XM time comes from clause 67 of its client agreement, and BackComTrader says its figures are reference values as of the last update.')),
    ],
  },

  // ------------------------------------------------------------------------------------------------------------
  'broker-selection-switch-broker-checklist': {
    title: bi('Checklist chuyển sàn hoặc chuyển tài khoản: từng bước kiểm',
      'Switch-broker checklist: step-by-step checks'),
    lead: bi('Checklist theo thứ tự khi chuyển giữa Exness, XM và Vantage: mở trước, xác minh, rút về đâu, lưu lịch sử, thời gian, phí tài khoản nghỉ, và kiểm lại sau khi chuyển.',
      'An ordered checklist for moving between Exness, XM and Vantage: open first, verification, where funds return, saving history, timing, idle-account charges, and checks after the switch.'),
    items: [
      item('sel-switch-before-close', [exTerm],
        bi('Trước khi đóng tài khoản cũ, tôi cần chuẩn bị gì?',
          'What should I prepare before I close the old account?'),
        bi('Đừng đóng trước. Hãy mở và thử tài khoản mới, rồi làm theo checklist của sàn cũ. Exness yêu cầu số dư bằng 0, không còn lệnh đang mở hoặc lệnh chờ ở mọi tài khoản giao dịch, và đọc Mục 10 của thỏa thuận khách hàng; sau khi đã KYC thì phải gửi thông báo văn bản ít nhất 5 ngày lịch. Chấm dứt là vĩnh viễn và email đó không mở lại tài khoản mới được.',
          'Do not close first. Open and test the new account, then follow the old broker’s own checklist. Exness requires a zero balance, no active trades or pending orders on any trading account, and a read of Section 10 of its Client Agreement; after KYC, written notice of at least five calendar days is required. Termination is permanent and the same email cannot open a new account.'),
        scope('Chỉ Exness có trang chấm dứt đã đọc; với XM và Vantage hãy xem các mục tài khoản nghỉ bên dưới và hỏi hỗ trợ.',
          'Only Exness has a termination page read; for XM and Vantage see the idle-account entry below and ask support.')),

      compare('sel-switch-open-new-first', [exCreate, exTerm, vaProfile, vaLimit, vaDelete, xmCaMulti],
        bi('Mỗi sàn cho mở thêm tài khoản theo cách nào khi tôi muốn thử trước khi chuyển hẳn?',
          'How does each broker let me open another account if I want to try before switching fully?'),
        bi('Exness: nhiều tài khoản giao dịch trong một Personal Area, không thu phí tạo, hoặc một Personal Area mới bằng email khác với cùng giấy tờ. Vantage: một hồ sơ mỗi khách, không xóa hồ sơ để đăng ký lại, mở thêm tối đa 20 tài khoản thực trong hồ sơ đó. XM: thỏa thuận cho phép XM coi nhiều tài khoản như một và giới hạn số tài khoản theo hộ gia đình.',
          'Exness: several trading accounts in one Personal Area with no creation fee, or a new Personal Area with a different email and the same documents. Vantage: one profile per client, no deleting a profile to register again, up to 20 live accounts inside that profile. XM: its agreement lets XM treat several accounts as one and limit accounts per household.'),
        scope('Giới hạn có thể thay đổi; xác nhận với hỗ trợ trước khi mở.',
          'Limits can change; confirm with support before opening.'),
        'additional-account-options', 'published rule', 'each broker’s own pages, read 2026-12-15',
        ['Several accounts per Personal Area, no fee; or new Personal Area with another email', 'May treat several accounts as one; may limit per household', 'One profile; up to 20 live accounts; no delete-and-reregister']),

      compare('sel-switch-documents', [exTerm, vaChange, xmCaWd],
        bi('Hồ sơ xác minh có dùng lại được khi mở thêm tài khoản không?',
          'Can I reuse my verification documents when I open another account?'),
        bi('Exness: trang chấm dứt tài khoản nói bạn có thể đăng ký Personal Area mới bằng email khác với cùng giấy tờ định danh. Vantage: khi mở tài khoản bổ sung, áp dụng cùng giấy tờ xác minh. XM: rút tiền chỉ dành cho khách đã tải giấy tờ xác minh danh tính và địa chỉ lên và tài khoản đã được xác thực. Hãy chuẩn bị giấy tờ còn hiệu lực trước khi chuyển.',
          'Exness: the termination page says you can register a new Personal Area with a different email using the same identity documents. Vantage: the same verification documents apply when you open an additional account. XM: withdrawals are only available to clients who have uploaded proof of identity and address and had the account validated. Prepare current documents before you switch.'),
        scope('Yêu cầu giấy tờ có thể thay đổi theo khu vực; sàn quyết định hồ sơ có được chấp nhận hay không.',
          'Document requirements can vary by region; the broker decides whether a file is accepted.'),
        'verification-document-reuse', 'published statement', 'each broker’s own pages, read 2026-12-15',
        ['Same identity documents can register a new Personal Area with another email', 'Validated account and uploaded identity and address documents needed to withdraw', 'Same verification documents apply to an additional account']),

      compare('sel-switch-move-funds', [exDep, exWd, xmCaWd, vaWdRej],
        bi('Khi rút hết tiền khỏi sàn cũ, tiền quay về đâu và bằng đồng tiền nào?',
          'When I withdraw everything from the old broker, where does the money go and in which currency?'),
        bi('Exness: đồng tiền chọn khi nạp phải dùng lại khi rút, tên tài khoản thanh toán phải khớp tên đăng ký. XM: tiền quay về nguồn đã nạp theo thứ tự ưu tiên, xử lý bằng đồng tiền của khoản nạp ban đầu và quy đổi theo tỷ giá hiện hành nếu khác. Vantage: chuyển cho bên thứ ba nằm trong các lý do bị từ chối.',
          'Exness: the currency chosen at deposit must be used at withdrawal, and the payment account name must match your registered name. XM: funds go back to the original deposit source in a set priority, processed in the deposit currency and converted at the prevailing rate if different. Vantage: third-party transfers are among the listed reasons for rejection.'),
        scope('Ghi lại phương thức và đồng tiền khi nạp để rút về đúng; phí ngân hàng hoặc ví do bên đó đặt.',
          'Note the method and currency when you deposit so the exit matches; bank or wallet fees are set by those parties.'),
        'exit-route-and-currency', 'published rule', 'each broker’s own pages, read 2026-12-15',
        ['Deposit currency reused at withdrawal; payment name must match', 'To deposit source by priority, in the deposit currency', 'Third-party transfers are a listed rejection reason']),

      compare('sel-switch-export-history', [exHist, vaStmt],
        bi('Tôi nên lưu lịch sử giao dịch từ sàn cũ bằng cách nào trước khi rời?',
          'How should I save my trading history from the old broker before leaving?'),
        bi('Exness: tải CSV từ Personal Area (giới hạn 1.000 bản ghi mỗi lần), sao kê ngày và tháng gửi qua email, và một số máy chủ có thể tự lưu trữ lệnh cũ. Vantage: tải báo cáo từ tab Account History (MT4) hoặc History (MT5) trên máy tính, giao dịch đã hoàn tất không xóa hay sửa được. Các trang XM đã đọc không nêu cách xuất lịch sử.',
          'Exness: download a CSV from the Personal Area (limit of 1,000 records per download), with daily and monthly statements emailed, and some servers may archive older orders automatically. Vantage: save a report from the Account History tab (MT4) or History tab (MT5) on desktop, and completed transactions cannot be removed or edited. The XM pages read do not state how to export history.'),
        scope('Xuất lịch sử trước khi chấm dứt hoặc khi tài khoản có thể bị lưu trữ; kiểm bản xuất có đủ khoảng thời gian bạn cần.',
          'Export before termination or archiving, and check that the export covers the period you need.'),
        'history-export-options', 'published statement', 'each broker’s own pages, read 2026-12-15',
        ['CSV from Personal Area (1,000-record limit); emailed daily and monthly statements', 'Export steps not stated on the pages read', 'Report from Account History or History tab on desktop']),

      compare('sel-switch-timeline', [exTerm, bctExness, xmCaWd, vaWdDelay],
        bi('Cộng các bước lại, quá trình chuyển sàn mất bao lâu?',
          'Adding the steps up, how long does a switch take?'),
        bi('Theo mốc công bố: Exness duyệt đổi đối tác thường sau 24 đến 48 giờ (trang BackComTrader), chấm dứt cần thông báo ít nhất 5 ngày lịch rồi thường xử lý trong 24 giờ làm việc. XM xử lý rút tiền được chấp nhận nhìn chung trong một ngày làm việc. Vantage thường mất tối đa năm ngày làm việc. Minh họa: rời Exness bằng thông báo văn bản cần ít nhất 5 ngày lịch, nên dành thêm khoảng đệm cho bước rút.',
          'Published markers: Exness usually reviews a partner change in 24 to 48 hours (BackComTrader’s page), and termination needs at least five calendar days’ notice, then usually completes within 24 working hours. XM processes accepted withdrawals in principle within one business day. Vantage typically takes up to five business days. Illustrative: leaving Exness with written notice takes at least five calendar days, so add a buffer for the withdrawal step.'),
        bi(`Mốc thời gian là mức công bố của sàn (và lời công bố của BackComTrader cho phần đổi đối tác, kiểm ngày ${CHECKED}); thời gian thực tế có thể dài hơn.`,
          `Times are the brokers’ published levels (and BackComTrader’s own statement for the partner change, checked ${CHECKED}); actual times can be longer.`),
        'switch-timeline-markers', 'published time', 'each broker’s own pages and BackComTrader’s Exness page, read 2026-12-15',
        ['Partner change review usually 24–48 hours; termination notice at least 5 calendar days', 'Accepted withdrawals in principle within one business day', 'Withdrawals typically up to five business days']),

      compare('sel-switch-idle-accounts', [exWd, xmCaDorm, xmCaFee, vaInactive, vaArchived],
        bi('Nếu bỏ tài khoản cũ mà không đóng, có phát sinh phí hay bị lưu trữ không?',
          'If I leave the old account unused rather than closing it, are there charges or archiving?'),
        bi('XM: sau 90 ngày không hoạt động, tài khoản bị coi là nghỉ và tính 5 USD mỗi tháng (hoặc toàn bộ số dư tự do nếu dưới 5 USD); thỏa thuận còn nêu phí 15 USD một lần sau 12 tháng không hoạt động. Vantage: tài khoản số dư bằng 0 và không hoạt động 90 ngày bị lưu trữ và không mở lại được. Exness giữ quyền tính phí đối với yêu cầu rút từ tài khoản không có giao dịch.',
          'XM: after 90 days of no activity an account is dormant and charged USD 5 a month (or the whole free balance if under USD 5); the agreement also states a one-off USD 15 charge after 12 months of inactivity. Vantage: an account with zero balance and no activity for 90 days is archived and cannot be reactivated. Exness reserves the right to impose charges on withdrawal requests from accounts with no trading activity.'),
        scope('Rút hết tiền và hỏi hỗ trợ nếu bạn muốn giữ tài khoản mà không phát sinh phí; điều kiện có thể đổi.',
          'Withdraw your balance and ask support if you want to keep an account without charges; conditions can change.'),
        'idle-account-rules', 'published rule', 'each broker’s own pages, read 2026-12-15',
        ['May charge fees on withdrawals from accounts with no trading activity', 'Dormant after 90 days: USD 5 a month; one-off USD 15 after 12 months', 'Zero-balance account archived after 90 days of inactivity; cannot be reactivated']),

      item('sel-switch-mistake-trade-before-linked', [bctExness, bctXm, bctVantage],
        bi('Giao dịch trên tài khoản mới trước khi liên kết được xác nhận có sao không?',
          'Is it a problem to trade on the new account before the link is confirmed?'),
        bi('Có thể mất hoàn cho các lệnh đó. Cả ba trang của BackComTrader nêu rõ lệnh đặt trước khi tài khoản được liên kết với BackComTrader không được tính hoàn. Với Exness, đổi đối tác có thể mất 24 đến 48 giờ và sàn có thể từ chối, nên chờ xác nhận hoặc giao dịch trên tài khoản mới đã gắn mã trước.',
          'You may lose the rebate on those trades. All three BackComTrader pages state that trades placed before the account was linked to BackComTrader are not covered. On Exness a partner change can take 24 to 48 hours and the broker may decline it, so wait for confirmation or trade on a new account already opened with the code.'),
        stated),

      item('sel-switch-verify-after', [exWho, bctTools, vaStmt, exHist],
        bi('Sau khi chuyển, tôi nên kiểm gì trong những ngày đầu?',
          'What should I check in the first days after switching?'),
        bi('Bốn việc. Đối tác của tài khoản: Exness hỗ trợ cho biết số tài khoản đối tác, và có công cụ Kiểm tra tài khoản của BackComTrader. Lệnh đầu tiên đã đóng có được ghi có đúng giờ công bố không. Hàng chi phí trong bảng tính so với sao kê thật (Exness và Vantage đều có hướng dẫn xuất). Một lần rút nhỏ so với thời gian công bố. Ghi từng kết quả kèm ngày.',
          'Four checks. The account’s partner: Exness support can name your partner’s account number, and BackComTrader has an Account Checker tool. Whether the first closed trade is credited in the published window. The worksheet cost row against a real statement (Exness and Vantage both document exports). One small withdrawal against the published time. Log each result with its date.'),
        bi(`Phần Exness và Vantage là lời của sàn; công cụ Kiểm tra tài khoản là lời công bố của chính BackComTrader (kiểm ngày ${CHECKED}); các bước kiểm là phương pháp của kho kiến thức.`,
          `The Exness and Vantage parts are the brokers’ statements; the Account Checker is BackComTrader’s own published statement (checked ${CHECKED}); the checks themselves are this hub’s method.`)),
    ],
  },
};
