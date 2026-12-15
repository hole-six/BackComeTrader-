// XM platforms, apps, research and education tools: what xm.com publishes (Help Center, platform pages, research pages),
// plus how platform choice interacts with rebate tracking by account number. Every cited page was read on 2026-12-15.
// Rebate-tracking statements are BackComTrader's own pages; everything about platforms and tools is XM's own wording.
const bi = (vi, en) => ({ vi, en });
const x = (id, path, label) => ({ id, entity: 'xm', url: `https://www.xm.com/${path}`, label: `XM · ${label}` });
const faq = (cat, slug, label) => x(`xm-hc-${slug.replace(/^faq-/, '').slice(0, 56)}`, `help-center/${cat}/${slug}`, `Help Center: ${label}`);
const bct = (id, url, label) => ({ id, entity: 'backcomtrader', url, label: `BackComTrader · ${label}` });

// ---- platform and product pages
const mt5Page = x('xm-mt5-page', 'mt5', 'MT5 platform page');
const mt4Page = x('xm-mt4-page', 'mt4', 'MT4 platform page');
const appPage = x('xm-app-page', 'app', 'XM App page');
const accountTypes = x('xm-account-types-page', 'account-types', 'Account types page');
const researchPortal = x('xm-research-portal', 'research-portal', 'Research portal');
const calendarPage = x('xm-economic-calendar', 'economic-calendar', 'Economic calendar page');
const educationRooms = x('xm-education-rooms', 'education-rooms', 'Live Education page');
const calculators = x('xm-all-in-one-calculator', 'forex-calculators/all-in-one', 'All-in-One calculator');

// ---- Help Center answers (category slug / article slug)
const tp = (slug, label) => faq('trading-platforms', slug, label);
const tw = (slug, label) => faq('trading-walkthroughs', slug, label);
const cm = (slug, label) => faq('creation-management', slug, label);
const re = (slug, label) => faq('research-education', slug, label);
const ti = (slug, label) => faq('technical-issues-and-errors', slug, label);

const mt5WithMt4Id = tp('faq-can-i-access-the-mt5-platform-using-my-mt4-id', 'MT5 with an MT4 ID');
const mt5Access = tp('how-can-i-gain-access-to-the-mt5-platform', 'Access to MT5');
const mt4Access = tp('how-can-i-gain-access-to-the-mt4-platform', 'Access to MT4');
const stocksOnMt4 = tp('faq-can-i-trade-stocks-cfds-with-my-mt4-account', 'Stock CFDs on an MT4 account');
const instrumentsMt5 = tp('faq-which-instruments-can-i-trade-on-mt5', 'Instruments on MT5');
const instrumentsMt4 = tp('what-instruments-can-i-trade-on-mt4', 'Instruments on MT4');
const microSymbols = tp('why-cant-i-place-an-order-on-my-trading-terminal-from-my-micro-lot-account', 'Micro lot account symbols');
const eaSupport = tp('faq-do-your-platforms-support-expert-advisors-or-trading-robots', 'Expert Advisors and robots');
const macPlatforms = tp('faq-do-you-offer-trading-platforms-for-mac', 'Platforms for Mac');
const timeZoneFixed = tp('faq-can-i-change-the-time-zone-on-my-trading-terminal', 'Changing the terminal time zone');
const timeZoneShown = tp('faq-what-time-zone-is-displayed-on-the-platform', 'Time zone displayed on the platform');
const platformSlow = tp('faq-what-can-i-do-if-the-platform-is-running-slow', 'Platform running slow');
const newOrderGreyed = tp('faq-what-can-i-do-if-the-new-order-button-is-greyed-out', 'New Order button greyed out');
const offlinePositions = tp('faq-will-my-open-positions-and-orders-be-closed-if-i-go-offline', 'Positions and orders when offline');
const appAccess = tp('how-can-i-gain-access-to-the-xm-app', 'Access to the XM App');
const appOpensAccounts = tp('can-i-use-the-xm-app-to-open-an-mt4-or-mt5-account', 'Opening MT4 or MT5 accounts in the XM App');
const appExistingId = tp('can-i-use-my-existing-mt4-or-mt5-account-id-with-the-xm-app', 'Existing MT ID in the XM App');
const appVerification = tp('how-do-i-get-my-mt4-or-mt5-account-verified', 'Verifying an MT4 or MT5 account');
const appInstruments = tp('what-instruments-can-i-trade-on-the-xm-app', 'Instruments on the XM App');
const appAlongsideMt = tp('can-i-use-the-xm-app-alongside-the-mt4-or-mt5-platform', 'XM App alongside MT4 or MT5');
const appFunding = tp('can-i-use-the-xm-app-to-make-a-deposit', 'Funding through the XM App');
const serverNameMt4 = tp('how-can-i-find-my-server-name-on-mt4-pc-mac', 'Server name on MT4 (PC and Mac)');
const turboPlatform = tp('on-what-platforms-can-i-trade-turbo-stocks', 'Platforms for Turbo Stocks');
const turboAccount = tp('which-account-types-is-this-product-available-under', 'Account types for Turbo Stocks');
const turboLeverage = tp('what-is-the-maximum-leverage-for-turbo-stocks', 'Turbo Stocks maximum leverage');
const turboFees = tp('what-are-the-applicable-fees-for-turbo-stocks', 'Turbo Stocks fees');
const turboClose = tp('when-will-my-position-close-and-at-what-price-for-turbo-stocks', 'Turbo Stocks position closing');
const turboDividends = tp('will-i-be-eligible-to-receive-dividends', 'Turbo Stocks dividends');

const androidLogin = tw('faq-how-do-i-log-in-to-the-android-apps', 'Logging in to the MT4 and MT5 Android apps');
const iosLogin = tw('faq-how-do-i-log-in-to-the-ios-apps', 'Logging in to the MT4 and MT5 iOS apps');
const terminalLogin = tw('faq-how-do-i-log-in-to-my-trading-terminal-with-my-account', 'Logging in to the terminal with an XM account');
const symbolSuffix = tw('faq-how-do-i-find-the-instruments-related-to-my-account-type-on-my-trading-terminal', 'Instruments for your account type');
const noConnection = tw('faq-what-can-i-do-if-i-am-getting-a-no-connection-error', 'No Connection error');
const notEnoughMoney = tw('faq-what-can-i-do-if-i-am-getting-a-not-enough-money-error', 'Not Enough Money error');
const commonError = tw('faq-what-can-i-do-if-i-am-getting-a-common-error-message', 'Common Error message');
const addEa = tw('faq-how-do-i-add-an-expert-advisor-to-my-terminal', 'Adding an Expert Advisor');
const backtestEa = tw('can-i-backtest-my-expert-advisor-ea', 'Backtesting an Expert Advisor');
const tradingReport = tw('faq-how-do-i-generate-a-report-on-my-trading-history', 'Trading history report');
const serverNameWalk = tw('faq-where-can-i-find-the-name-of-my-server-on-mt4', 'Server name on MT4');
const oneClick = tw('faq-what-is-one-click-trading-and-how-do-i-enable-it', 'One-click trading');
const appPriceAlert = tw('can-i-add-a-price-alert-on-the-xm-app', 'Price alerts in the XM App');
const appCloseTrade = tw('how-do-i-close-a-trade-on-the-xm-app', 'Closing a trade in the XM App');

const cantLogin = ti('what-can-i-do-if-im-unable-to-log-in-to-mt4-or-mt5', 'Unable to log in to MT4 or MT5');
const welcomeEmail = ti('faq-what-do-i-do-if-i-do-not-receive-a-welcome-email', 'No welcome email');
const eaNotWorking = ti('faq-what-do-i-do-if-my-expert-advisor-is-not-working', 'Expert Advisor not working');
const weeklyDowntime = ti('are-there-any-planned-weekly-downtimes-on-xm-s-website-or-mobile-app', 'Planned weekly downtimes');

const sameServer = cm('faq-can-all-my-accounts-be-on-the-same-trading-server', 'All accounts on one trading server');
const resetPassword = cm('faq-how-do-i-reset-my-password', 'Profile password and trading account password');
const accountTypeList = cm('faq-what-account-types-do-you-offer', 'Account types offered');
const additionalVerified = cm('faq-if-i-already-have-a-verified-account-do-i-need-to-resubmit-my-documents-to-open-an-additional-one', 'Additional accounts and verification');
const archivedVerify = cm('if-i-verified-my-profile-in-the-past-and-my-trading-accounts-were-archived-do-i-have-to-verify-my-profile-again', 'Archived accounts and verification');
const xmProfile = cm('what-is-an-xm-profile', 'What is an XM Profile');
const firstAccounts = cm('are-there-any-trading-accounts-created-when-i-register-what-is-the-password', 'Accounts created at registration');
const findAccountServer = cm('where-can-i-find-my-account-number-and-trading-server', 'Finding the account number and trading server');
const findLeverage = cm('where-can-i-find-my-account-leverage', 'Finding the account leverage');
const changeLeverage = cm('can-i-change-my-leverage', 'Changing the leverage');
const changeCurrency = cm('can-i-change-the-base-currency-of-my-account', 'Changing the base currency');
const changeType = cm('can-i-change-my-account-type', 'Changing the account type');
const demoTopUp = cm('how-do-i-top-up-the-virtual-funds-in-my-demo-account', 'Topping up the demo balance');
const openAccount = cm('how-do-i-open-a-trading-account', 'Opening a trading account');
const microDemo = cm('faq-can-i-open-a-micro-demo-account', 'Micro Demo accounts');
const mfaSingle = cm('can-i-use-two-mfa-methods-at-the-same-time', 'Using two MFA methods');
const mfaSetup = cm('how-do-i-set-up-multi-factor-authentication', 'Setting up multi-factor authentication');
const mfaNoCode = cm('what-should-i-do-if-i-don-t-receive-the-email-mfa-code', 'Email MFA code not received');
const startTrading = cm('how-do-i-start-trading', 'Starting to trade');
const verifyProfile = cm('how-do-i-verify-my-profile', 'Verifying the profile');

const seminars = re('faq-how-do-i-register-seminars', 'Registering for seminars');
const webinars = re('faq-how-do-i-register-webinars', 'Registering for webinars');
const joinWebinar = re('faq-how-do-i-join-webinar', 'Joining a webinar');
const webinarNotes = re('faq-yes-webinar-notes', 'Webinar notes');
const vps = re('faq-do-you-offer-vps', 'VPS');
const vpsMultiple = re('faq-can-i-connect-multiple-trading-accounts-to-the-same-vps', 'Several accounts on one VPS');
const vpsUpgrade = re('faq-how-do-i-upgrade-my-vps', 'Upgrading a VPS');
const calcMargin = re('faq-how-do-i-calculate-margin', 'Calculating margin');
const tradeIdeas = re('do-you-offer-trade-ideas', 'Trade ideas');
const community = re('do-you-have-a-community', 'XM Community');
const stockScreener = re('do-you-offer-a-stock-screener', 'Stock screener');
const liveEducation = re('do-you-offer-live-education', 'Live Education');
const companyInfo = re('where-can-i-find-information-on-publicly-traded-companies', 'Information on listed companies');
const corporateActions = re('where-can-i-find-information-on-upcoming-corporate-actions', 'Upcoming corporate actions');
const newsAnalysis = re('do-you-offer-market-news-and-analysis', 'Market news and analysis');

const bctXm = bct('bct-xm-guide', 'https://backcomtrader.vn/en/broker/xm', 'XM');
const bctXmArticle = bct('bct-xm-rebate-guide', 'https://backcomtrader.vn/en/library/articles/xm-rebate-rates-calculation-payout-time', 'XM rebate guide');

// ---- conditions
const hcScope = bi('Theo Trung tâm trợ giúp trên xm.com (website của XM Global Limited), bản tiếng Anh. Kiểm ngày 2026-12-15.',
  'Per the Help Center on xm.com (the XM Global Limited site), English version. Checked 2026-12-15.');
const pageScope = bi('Theo trang xm.com được dẫn, bản tiếng Anh, đọc ngày 2026-12-15. Trang có thể đổi nội dung.',
  'Per the cited xm.com page, English version, read 2026-12-15. Page content can change.');
const bctScope = bi('Đây là lời công bố của chính BackComTrader (đọc ngày 2026-12-15), kho kiến thức này chưa đo độc lập. Phần về XM theo xm.com cùng ngày.',
  'This is BackComTrader’s own statement (read 2026-12-15) and this hub has not measured it independently. The XM part is per xm.com on the same date.');
const item = (id, refs, question, answer, condition = hcScope) => ({ id, refs, question, answer, condition });

export const section = 'reference';
export const guides = {
  'xm-platform-and-account-id-reference': {
    title: bi('Bảng tra nền tảng MT4, MT5 và số tài khoản tại XM', 'XM MT4, MT5 and account ID reference'),
    lead: bi('Tra nhanh tài khoản XM nào chạy trên nền tảng nào, mã nào hiện trên MT4 hay MT5 và điều gì không đổi được sau khi mở. Nguồn là Trung tâm trợ giúp xm.com.',
      'Which XM account runs on which platform, which instruments appear on MT4 or MT5, and what cannot be changed after opening. Source: the xm.com Help Center, read 2026-12-15.'),
    related: ['xm-install-login-and-server-checklist', 'xm-platform-choice-and-rebate-tracking', 'xm-new-account-reconciliation'],
    items: [
      item('xm-mt5-with-mt4-account-id', [mt5WithMt4Id, mt5Access, mt4Access],
        bi('Tôi đăng nhập MT5 của XM bằng số tài khoản MT4 đang dùng được không?',
          'Can I log in to XM’s MT5 with my existing MT4 account ID?'),
        bi('Không. XM nêu không thể vào MT5 bằng số tài khoản MT4; muốn giao dịch trên MT5 cần có tài khoản MT5. Chiều ngược lại cũng vậy: tài khoản MT5 không dùng để giao dịch trên MT4. Muốn dùng nền tảng còn lại, hãy mở thêm một tài khoản riêng.',
          'No. XM states you cannot access MT5 with an MT4 account ID, and that trading on MT5 needs an MT5 account. The reverse holds too: an MT5 account cannot trade on MT4. To use the other platform, open a separate account.')),
      item('xm-stock-cfds-need-mt5-account', [stocksOnMt4, instrumentsMt4],
        bi('Tài khoản MT4 của XM có giao dịch được CFD cổ phiếu không?',
          'Can an XM MT4 account trade stock CFDs?'),
        bi('Không. XM nêu CFD cổ phiếu chỉ có trên MT5, và cổ phiếu riêng lẻ cũng chỉ có trên MT5. Khách đã có tài khoản MT4 có thể mở thêm một tài khoản MT5 qua Members Area.',
          'No. XM says stock CFDs are only available on MT5, and individual stocks are MT5-only too. A client with an MT4 account can open an additional MT5 account through the Members Area.')),
      item('xm-mt4-or-mt5-instrument-groups', [instrumentsMt5, instrumentsMt4],
        bi('Chọn MT4 hay MT5 tại XM thì nhóm sản phẩm khác nhau thế nào?',
          'MT4 or MT5 at XM: which instrument groups differ?'),
        bi('Trợ giúp XM liệt kê cho MT5: crypto CFD, CFD cổ phiếu, cổ phiếu, CFD chỉ số, forex, kim loại quý, năng lượng và hàng hóa. Với MT4 liệt kê chỉ số, forex, kim loại quý và năng lượng, kèm ghi chú cổ phiếu chỉ có trên MT5. Danh sách MT4 không nêu crypto hay hàng hóa; hãy mở Market Watch để xem danh sách thật.',
          'The XM Help Center lists for MT5: crypto CFDs, stock CFDs, stocks, stock index CFDs, forex, precious metals, energies and commodities. For MT4 it lists indices, forex, precious metals and energies and notes individual stocks are MT5-only. The MT4 answer names neither crypto nor commodities; open Market Watch to see the real list.')),
      item('xm-mt4-mt5-indicator-counts', [mt5Page, mt4Page],
        bi('Trang XM có nêu số chỉ báo khác nhau cho MT4 và MT5 không?',
          'Does XM state different indicator counts for MT4 and MT5?'),
        bi('Có. Trang MT5 nêu hơn 58 chỉ báo và 44 đối tượng phân tích, trang MT4 nêu hơn 50 chỉ báo và công cụ vẽ biểu đồ. Cả hai trang đều nêu giao dịch một chạm và dùng được EA. Con số là mô tả trên trang, không phải đặc tả hợp đồng.',
          'Yes. The MT5 page says over 58 indicators and 44 analytical objects; the MT4 page says over 50 indicators and charting tools. Both pages list one-click trading and Expert Advisors. The figures are page descriptions, not contract specifications.'),
        pageScope),
      item('xm-account-type-and-currency-cannot-change', [changeType, changeCurrency, changeLeverage],
        bi('Tôi đổi được loại tài khoản hoặc đồng tiền cơ sở của tài khoản XM đã mở không?',
          'Can I change the account type or base currency of an opened XM account?'),
        bi('Không. XM nêu không đổi được loại tài khoản hay đồng tiền cơ sở; thay vào đó hãy mở thêm tài khoản thuộc loại hoặc đồng tiền mong muốn. Riêng đòn bẩy thì đổi được và XM nêu thay đổi áp dụng ngay trong phần quản lý tài khoản.',
          'No. XM states the account type and the base currency cannot be changed; open an additional account of the type or currency you want instead. Leverage is different: it can be changed, and XM says the change applies instantly in account management.')),
      item('xm-symbol-suffix-by-account-type', [symbolSuffix, microSymbols],
        bi('Làm sao biết mã trên terminal XM thuộc loại tài khoản nào?',
          'How can I tell which XM account type a terminal symbol belongs to?'),
        bi('XM gắn hậu tố theo loại tài khoản: Standard không có hậu tố (EURUSD), Micro thêm micro (EURUSDmicro), Ultra Low Standard thêm # (EURUSD#), Ultra Low Micro thêm m# (EURUSDm#). Mã bị xám là mã chưa bật giao dịch; nếu không thấy mã, mở Symbols trong Market Watch rồi chọn Show.',
          'XM adds a suffix by account type: Standard has none (EURUSD), Micro adds micro (EURUSDmicro), Ultra Low Standard adds # (EURUSD#), and Ultra Low Micro adds m# (EURUSDm#). Greyed-out symbols are not enabled for trading; if a symbol is missing, open Symbols in Market Watch and choose Show.')),
      item('xm-all-accounts-same-server', [sameServer, findAccountServer],
        bi('Mọi tài khoản XM của tôi có nằm trên cùng một máy chủ giao dịch không?',
          'Are all my XM accounts on the same trading server?'),
        bi('Không. XM trả lời không phải mọi tài khoản đều ở cùng một máy chủ, nên hãy đối chiếu máy chủ của từng tài khoản thay vì dùng chung một tên. Xem máy chủ trong Members Area: bấm số dư, chọn tài khoản, Manage, rồi Account Information.',
          'No. XM answers that not all accounts can be on the same trading server, so check the server of each account instead of reusing one name. See it in the Members Area: click the balance, select the account, choose Manage, then Account Information.')),
      item('xm-profile-password-versus-trading-password', [resetPassword],
        bi('Mật khẩu hồ sơ XM khác mật khẩu tài khoản giao dịch ở điểm nào khi đăng nhập MT5?',
          'How does the XM profile password differ from the trading account password when I log in to MT5?'),
        bi('Mật khẩu hồ sơ đi cùng email để vào tài khoản XM trên web hoặc app. Mật khẩu tài khoản giao dịch đặt khi mở tài khoản, đi cùng số tài khoản để vào MT5, kể cả WebTrader. Đổi mật khẩu giao dịch trong Manage, mục Change Trading Account Password.',
          'The profile password goes with your email to sign in to your XM account on the web or app. The trading account password is set when the account is opened and goes with the account number to log in to MT5, WebTrader included. Change it under Manage, Change Trading Account Password.'),
        bi('Trang trợ giúp này viết cho MT5. Kiểm ngày 2026-12-15.', 'This Help Center answer is written for MT5. Checked 2026-12-15.')),
      item('xm-turbo-stocks-platform-and-account', [turboPlatform, turboAccount, turboLeverage, turboFees, turboClose, turboDividends],
        bi('Turbo Stocks của XM chạy trên nền tảng và loại tài khoản nào, chi phí ra sao?',
          'Which platform and account type does XM list for Turbo Stocks, and what does it cost?'),
        bi('Chỉ MT5 và chỉ tài khoản Standard. Đòn bẩy tối đa 200:1, phí duy nhất là spread, không swap và không commission. Vị thế mở được đóng tự động cuối phiên nên không nhận cổ tức.',
          'MT5 only, and the Standard account only. Maximum leverage is 200:1, the only fee is the spread, with no swaps or commissions. Open positions are closed automatically at the end of the session, so no dividends are received.')),
    ],
  },

  'xm-install-login-and-server-checklist': {
    title: bi('Checklist cài đặt, đăng nhập và tìm máy chủ XM', 'XM install, login and server-selection checklist'),
    lead: bi('Các bước XM công bố để tải MT4 và MT5, tìm tên máy chủ, đăng nhập trên máy tính và điện thoại, cùng việc cần kiểm khi báo No Connection hoặc nút New Order bị mờ.',
      'The steps XM publishes to download MT4 and MT5, find the server name and log in on desktop and phone, plus what to check when No Connection appears or New Order is greyed out.'),
    related: ['xm-platform-and-account-id-reference', 'xm-app-and-webtrader-reference', 'mt5-journal-troubleshooting'],
    items: [
      item('xm-where-to-download-mt5-and-mt4', [mt5Page, mt4Page, macPlatforms],
        bi('Tôi tải MT5 và MT4 của XM ở đâu, có bản cho Mac và WebTrader không?',
          'Where do I download XM’s MT5 and MT4, and are there Mac and WebTrader versions?'),
        bi('Trang MT5 liệt kê app cho máy tính bảng và điện thoại, bản PC, bản Mac và MT5 WebTrader mở trong tab mới. Trang MT4 liệt kê nút App Store và Google Play, không có tab WebTrader. Trợ giúp XM nêu cả MT4 và MT5 đều có bản tải cho Mac.',
          'The MT5 page lists a tablet and mobile app, a PC build, a Mac build and MT5 WebTrader that opens in a new tab. The MT4 page lists App Store and Google Play buttons and has no WebTrader tab. The Help Center says both MT4 and MT5 are downloadable for Mac.'),
        bi('Theo hai trang nền tảng và Trung tâm trợ giúp xm.com, bản tiếng Anh, đọc ngày 2026-12-15; danh sách nút có thể đổi.',
          'Per the two platform pages and the xm.com Help Center, English version, read 2026-12-15; the button list can change.')),
      item('xm-find-account-number-and-server-in-members-area', [findAccountServer, serverNameMt4],
        bi('Tôi xem số tài khoản và máy chủ giao dịch XM ở đâu?',
          'Where do I find my XM account number and trading server?'),
        bi('Đăng nhập, bấm số dư ở đầu màn hình để mở danh sách tài khoản, chọn tài khoản, bấm Manage rồi chọn Account Information; mục này hiện cả máy chủ giao dịch. XM cũng nêu tên máy chủ có trong email chào mừng và trong My Accounts.',
          'Log in, click your balance at the top of the screen to open the accounts list, select the account, click Manage, then choose Account Information; it shows the trading server too. XM also says the server name is in your welcome email and in My Accounts.')),
      item('xm-mt4-server-scan-steps', [serverNameMt4, serverNameWalk],
        bi('Không thấy tên máy chủ XM trong MT4 bản máy tính thì quét lại như thế nào?',
          'How do I rescan when the XM server name is missing in desktop MT4?'),
        bi('Chọn File, Open an account, rồi Trading servers; kéo xuống dấu + ở Add new broker, gõ XM và bấm Scan. Quét xong bấm Cancel, sau đó vào File, Login to Trading Account để xem tên máy chủ đã xuất hiện chưa.',
          'Choose File, Open an account, then Trading servers; scroll to the + at Add new broker, type XM and click Scan. When the scan finishes click Cancel, then go to File, Login to Trading Account to see whether your server now appears.')),
      item('xm-terminal-login-sequence', [terminalLogin],
        bi('Trình tự đăng nhập terminal MT4 hoặc MT5 bằng tài khoản XM trên máy tính gồm những bước nào?',
          'What is the sequence to log in to the MT4 or MT5 terminal with an XM account on a computer?'),
        bi('Đăng nhập hồ sơ bằng email và mật khẩu, bấm Verify Profile và hoàn tất các bước xác minh, mở biểu tượng XM MT4 hoặc MT5, chọn đúng máy chủ rồi Next, chọn Existing trade account, nhập số MT và mật khẩu rồi bấm Finish.',
          'Sign in to your profile with email and password, click Verify Profile and finish the verification steps, open the XM MT4 or MT5 icon, select the matching server and click Next, choose Existing trade account, enter your MT ID and password and click Finish.')),
      item('xm-mobile-mt-app-login', [androidLogin, iosLogin],
        bi('Đăng nhập app MT4 hoặc MT5 của XM trên điện thoại thì chọn gì?',
          'What do I choose to log in to XM’s MT4 or MT5 mobile app?'),
        bi('Mở app XM MT4 hoặc MT5, chọn Login To An Existing Account, gõ XM vào ô tìm kiếm, chọn máy chủ tương ứng, nhập số MT và mật khẩu rồi bấm Sign In. Trợ giúp XM có hướng dẫn riêng cho Android và iOS.',
          'Open the XM MT4 or MT5 app, choose Login To An Existing Account, type XM in the search field, select the matching server, enter your MT ID and password and click Sign In. The Help Center has separate walkthroughs for Android and iOS.')),
      item('xm-cannot-log-in-checks', [cantLogin, welcomeEmail],
        bi('Không đăng nhập được MT4 hoặc MT5 của XM thì kiểm tra gì trước?',
          'What do I check first when I cannot log in to XM’s MT4 or MT5?'),
        bi('Đối chiếu số MT, mật khẩu và máy chủ với thông tin nhận sau khi đăng ký, kiểm tra kết nối mạng, khởi động lại hoặc cài lại terminal hay app. Nếu vẫn lỗi, XM đề nghị gửi email tới support@xm.com. Chưa thấy email chào mừng thì xem thư rác.',
          'Check that the MT ID, password and server match those you received after registering, check your internet connection, and restart or reinstall the terminal or app. If it still fails XM asks you to email support@xm.com. If the welcome email is missing, check spam first.')),
      item('xm-no-connection-error-checks', [noConnection],
        bi('XM MT4 hoặc MT5 báo No Connection thì nguyên nhân XM nêu là gì?',
          'What causes does XM list when MT4 or MT5 shows No Connection?'),
        bi('XM nêu ba nhóm nguyên nhân: kết nối internet, tường lửa và phần mềm diệt virus. Thử vào trang web khác, bấm Rescan Servers, xem ping tới máy chủ, và thêm terminal vào danh sách ngoại lệ của tường lửa và diệt virus.',
          'XM lists three groups of causes: internet connection, the computer’s firewall and antivirus software. Check that other websites load, click Rescan Servers, look at the ping to the servers, and add the terminal to the exemption list of both the firewall and the antivirus.')),
      item('xm-new-order-greyed-out-checks', [newOrderGreyed, microSymbols],
        bi('Nút New Order bị mờ trên terminal XM thì phải kiểm tra điều gì?',
          'What do I check when the New Order button is greyed out on an XM terminal?'),
        bi('XM nêu ba việc: tài khoản đã xác minh, đủ tiền để giao dịch và đang mở lệnh trên đúng mã. Với tài khoản micro, chọn mã có đuôi micro vì mã xám chưa bật giao dịch. Vẫn mờ thì liên hệ Live Chat hoặc support@xm.com.',
          'XM lists three checks: the account is verified, there are enough funds, and you are opening trades on the right instruments. On a micro account choose symbols with the micro extension, since greyed symbols are not enabled. If it stays greyed, contact Live Chat or support@xm.com.')),
    ],
  },

  'xm-app-and-webtrader-reference': {
    title: bi('Bảng tra XM App và WebTrader', 'XM App and WebTrader reference'),
    lead: bi('XM App làm được gì so với MT4 và MT5, tài khoản nào dùng được trong app, WebTrader có ở nền tảng nào và khi nào app hoặc phần cần đăng nhập bị bảo trì.',
      'What the XM App does compared with MT4 and MT5, which accounts work in it, which platform has a WebTrader and when the app or login-only areas go offline for maintenance.'),
    related: ['xm-install-login-and-server-checklist', 'xm-research-and-education-tools-reference', 'rebate-wallet-terms'],
    items: [
      item('xm-app-download-and-first-steps', [appAccess, appPage],
        bi('Tôi tải XM App ở đâu và có dùng thử bằng tài khoản demo được không?',
          'Where do I get the XM App, and can I try it with a demo account?'),
        bi('Tải từ Apple App Store hoặc Google Play bằng cách tìm XM.COM. Sau đó làm theo quy trình mở tài khoản, nạp tiền rồi giao dịch; bạn cũng có thể mở tài khoản demo để luyện tập. Trang app ghi bản dành cho iOS và Android.',
          'Download it from the Apple App Store or Google Play by searching XM.COM. Then follow the account opening procedure, make a deposit and trade; you can also open a demo account for practice. The app page says it is for iOS and Android.')),
      item('xm-app-opens-mt4-and-mt5-accounts', [appOpensAccounts],
        bi('Có mở được tài khoản MT4 hoặc MT5 ngay trong XM App không?',
          'Can I open an MT4 or MT5 account inside the XM App?'),
        bi('Có. XM App hỗ trợ cả tài khoản MT4 và MT5: người mới mở được một trong hai loại, khách cũ mở thêm tài khoản. XM nêu tài khoản mở qua app cũng dùng được trên nền tảng MT4 và MT5.',
          'Yes. The XM App supports both MT4 and MT5 accounts: new users can open either type and existing clients can open additional accounts. XM says any account opened through the app can also be used on the MT4 and MT5 platforms.')),
      item('xm-app-existing-mt-login-and-verification', [appExistingId, appVerification],
        bi('Tôi dùng số MT4 hoặc MT5 đang có để đăng nhập XM App được không, có phải xác minh lại không?',
          'Can I log in to the XM App with my existing MT4 or MT5 ID, and do I verify again?'),
        bi('Có. XM nêu bạn đăng nhập bằng tài khoản MT4 hoặc MT5 hiện có để giao dịch, nạp rút và quản lý tài khoản. Khách đã có tài khoản xác minh mở thêm tài khoản qua app không phải nộp lại giấy tờ; khách mới xác minh trong app bằng giấy tờ tùy thân và nơi cư trú.',
          'Yes. XM says you can log in with an existing MT4 or MT5 account to trade, fund and manage accounts. A client with a verified account opens additional ones in the app without resubmitting documents; a new client verifies in the app with proof of identity and residence.')),
      item('xm-app-and-mt-show-the-same-trades', [appAlongsideMt],
        bi('Lệnh đặt trong XM App có hiện trên MT4 hoặc MT5 của cùng tài khoản không?',
          'Do trades placed in the XM App appear on MT4 or MT5 for the same account?'),
        bi('Có. XM nêu miễn là bạn có tài khoản MT4 hoặc MT5, bạn dùng được XM App hoặc nền tảng MT; giao dịch thực hiện qua app sẽ phản ánh trên nền tảng MT4 hoặc MT5 và ngược lại.',
          'Yes. XM says that as long as you hold an MT4 or MT5 account you can use either the XM App or the MT platform, and trading done through the app is reflected on the MT4 or MT5 platform and vice versa.')),
      item('xm-app-instruments-and-tools', [appInstruments, appPage],
        bi('XM App có những nhóm sản phẩm và công cụ phân tích nào?',
          'Which instrument groups and analysis tools does the XM App have?'),
        bi('Trợ giúp XM nêu app giao dịch mọi sản phẩm của XM: crypto CFD, CFD cổ phiếu, CFD chỉ số, forex, CFD kim loại quý và năng lượng. Trang app liệt kê biểu đồ TradingView tích hợp, watchlist, Market Insights, cảnh báo cá nhân hóa và XM AI.',
          'The Help Center says the app trades all XM instruments: crypto CFDs, stock CFDs, index CFDs, forex, precious-metal and energy CFDs. The app page lists integrated TradingView charts, watchlists, Market Insights, personalised alerts and XM AI.')),
      item('xm-app-funding-scope', [appFunding, appPage],
        bi('XM App có dùng để nạp, rút và chuyển tiền giữa các tài khoản được không?',
          'Can I deposit, withdraw and move funds between accounts in the XM App?'),
        bi('Có. Trợ giúp XM nêu bạn nạp, rút và chuyển tiền giữa các tài khoản giao dịch qua XM App; trang app ghi Manage Funds là nạp và rút. Cách đối soát số dư MyWallet nằm trong nhóm hướng dẫn Đối soát của hub này.',
          'Yes. The Help Center says you can deposit, withdraw and transfer between your trading accounts through the XM App, and the app page lists Manage Funds as funding and withdrawal. MyWallet balance checks are covered in this hub’s Payout checks guides.')),
      item('xm-app-price-alert-and-closing-trades', [appPriceAlert, appCloseTrade],
        bi('Trong XM App đặt cảnh báo giá và đóng nhiều lệnh cùng lúc ở đâu?',
          'Where do I set a price alert and close several trades at once in the XM App?'),
        bi('Cảnh báo giá: chọn mã, bấm biểu tượng cảnh báo ở đầu biểu đồ, chọn hướng Buy hoặc Sell rồi đặt mức giá. Đóng lệnh: mục Trades, Open Positions cho đóng tất cả, chỉ lệnh lời hoặc chỉ lệnh lỗ, hay đóng riêng từng lệnh toàn phần hoặc một phần.',
          'Price alert: select the instrument, click the alert icon at the top of the chart, choose Buy or Sell and set the price. Closing: Trades, then Open Positions lets you close everything, only profitable or only losing positions, or single trades in full or in part.')),
      item('xm-webtrader-mt5-versus-mt4', [mt5Page, mt4Page, resetPassword],
        bi('XM có WebTrader cho MT5 và MT4 không, đăng nhập bằng gì?',
          'Does XM list a WebTrader for MT5 and MT4, and what do I log in with?'),
        bi('Trang MT5 liệt kê MT5 WebTrader, mở trong tab mới; trang MT4 không liệt kê WebTrader. Trợ giúp XM nêu số tài khoản cùng mật khẩu tài khoản giao dịch dùng để vào MT5, kể cả WebTrader, khác với mật khẩu hồ sơ.',
          'The MT5 page lists MT5 WebTrader, which opens in a new tab; the MT4 page does not list a WebTrader. The Help Center says the account ID with the trading account password logs in to MT5, WebTrader included, and differs from the profile password.'),
        bi('Theo hai trang nền tảng và Trung tâm trợ giúp xm.com, bản tiếng Anh, đọc ngày 2026-12-15.',
          'Per the two platform pages and the xm.com Help Center, English version, read 2026-12-15.')),
      item('xm-weekly-maintenance-windows', [weeklyDowntime],
        bi('Khi nào XM App và các phần website cần đăng nhập bảo trì hằng tuần?',
          'When do the XM App and login-only website areas go down for weekly maintenance?'),
        bi('XM nêu app và mọi phần website cần đăng nhập không dùng được thứ Bảy từ 10:05 đến 10:35 và Chủ nhật từ 6:20 đến 6:45 theo GMT+2, có áp dụng giờ mùa hè. Có thể còn bảo trì khác ngoài khung này và sẽ được báo trước.',
          'XM says the app and any login-only part of the website are unavailable every Saturday from 10:05 to 10:35 and every Sunday from 6:20 to 6:45 GMT+2, with daylight saving applying. Other downtime may occur and is announced in advance.')),
    ],
  },

  'xm-research-and-education-tools-reference': {
    title: bi('Bảng tra công cụ nghiên cứu và đào tạo của XM', 'XM research and education tools reference'),
    lead: bi('Công cụ nghiên cứu, lịch kinh tế, Live Education, webinar, VPS và máy tính giao dịch mà XM liệt kê, cùng điều kiện truy cập: cần tài khoản hay không, nằm ở đâu.',
      'The research tools, economic calendar, Live Education, webinars, VPS and calculators XM lists, with the access conditions: whether an account is needed and where each one sits.'),
    related: ['xm-app-and-webtrader-reference', 'xm-members-area-and-profile-reference', 'xm-published-rate-reference'],
    items: [
      item('xm-research-portal-tools-and-access', [researchPortal],
        bi('Cổng nghiên cứu của XM liệt kê những công cụ nào và khi nào dùng được?',
          'Which tools does XM’s research portal list, and when are they available?'),
        bi('Trang liệt kê tin Reuters 24/7, phân tích thị trường hằng ngày, podcast XM, XM TV, công cụ Trading Central, lịch kinh tế và máy tính giao dịch. Trang ghi bạn truy cập các công cụ này ngay khi mở tài khoản XM.',
          'The page lists Reuters news 24/7, daily market analysis, the XM Podcast, XM TV, Trading Central tools, the economic calendar and trading calculators. It says you can access them as soon as you open an XM account.'),
        pageScope),
      item('xm-economic-calendar-signed-out', [calendarPage, researchPortal],
        bi('Tôi có cần tài khoản XM để mở lịch kinh tế của XM không?',
          'Do I need an XM account to open XM’s economic calendar?'),
        bi('Cổng nghiên cứu xếp lịch kinh tế vào nhóm công cụ dùng khi mở tài khoản. Tuy vậy ngày 2026-12-15 trang lịch kinh tế vẫn mở được trong trình duyệt chưa đăng nhập, với một khung nhúng và chỉ có liên kết Login và Get Started ở đầu trang.',
          'The research portal groups the economic calendar with the tools available when you open an account. Even so, on 2026-12-15 the calendar page opened in a signed-out browser with an embedded frame and only Login and Get Started links in the header.'),
        bi('Đây là quan sát của người đọc trang ngày 2026-12-15, không phải cam kết của XM; quyền truy cập có thể đổi.',
          'This is an observation of the page on 2026-12-15, not a promise by XM; access can change.')),
      item('xm-live-education-account-and-shows', [educationRooms, liveEducation, community],
        bi('Live Education của XM có cần mở tài khoản không và có những chương trình nào?',
          'Does XM Live Education need an account, and which shows does it list?'),
        bi('Trang ghi hãy tạo tài khoản để xem loạt chương trình miễn phí, như Daily Market Outlook, Forex Power Hour, US Market Open Hour, Indicators Masterclass và Let’s Talk Fundamentals. Trợ giúp XM cho biết Live Education thuộc XM Community, có buổi trực tiếp hằng ngày với chuyên gia.',
          'The page says to create an account for the free shows, such as Daily Market Outlook, Forex Power Hour, US Market Open Hour, Indicators Masterclass and Let’s Talk Fundamentals. The Help Center says Live Education is part of XM Community, with daily live sessions led by experts.'),
        pageScope),
      item('xm-webinar-and-seminar-registration', [webinars, seminars, joinWebinar, webinarNotes],
        bi('Đăng ký webinar hoặc seminar của XM có mất phí không, và có nhận ghi chú buổi học không?',
          'Is registering for XM webinars or seminars free, and do I get notes afterwards?'),
        bi('Đăng ký miễn phí: xem lịch các buổi sắp tới rồi làm theo các bước. Sau khi đăng ký webinar bạn nhận email xác nhận kèm liên kết vào buổi học. Ghi chú thường gửi qua email khoảng một giờ sau buổi, chỉ cho người đã tham dự, và không phải webinar nào cũng có.',
          'Registration is free: check the schedule for upcoming sessions and follow the steps. After registering for a webinar you get a confirmation email with the link to join. Notes are usually emailed about an hour after the session, only to people who attended, and not every webinar has them.')),
      item('xm-vps-free-conditions-and-fee', [vps, vpsMultiple, vpsUpgrade],
        bi('XM cho dùng VPS miễn phí với điều kiện nào và nếu không đủ thì phí bao nhiêu?',
          'What conditions give free VPS at XM, and what is the fee otherwise?'),
        bi('VPS cho MT4 và MT5 miễn phí khi số dư tối thiểu 500 USD hoặc tương đương và giao dịch ít nhất 2 lot chuẩn hoặc 200 lot micro mỗi tháng. Không đủ thì phí 25 USD mỗi tháng, trừ vào tài khoản giao dịch ngày đầu tháng. Một máy VPS phục vụ mọi tài khoản của bạn.',
          'VPS for MT4 and MT5 is free with a minimum balance of 500 USD or equivalent and at least 2 Standard round lots or 200 Micro round lots traded per month. Otherwise it costs 25 USD a month, deducted from the trading account on the first day of the month. One VPS machine serves all your accounts.')),
      item('xm-news-and-analysis-location', [newsAnalysis, researchPortal],
        bi('Tin tức và phân tích thị trường của XM nằm ở đâu sau khi đăng nhập?',
          'Where do I find XM’s market news and analysis after signing in?'),
        bi('XM nêu bạn có cập nhật thị trường hằng ngày và phân tích kỹ thuật từ đội ngũ nội bộ cùng nhà cung cấp tin đáng tin cậy. Đăng nhập, chọn More trong menu rồi mục Tools; với tin theo từng mã, mở tab News & Analysis phía trên biểu đồ.',
          'XM says you get daily market updates and technical analysis from its in-house team and globally trusted news providers. Sign in, choose More in the menu and then Tools; for news on one instrument, open the News & Analysis tab above the chart.')),
      item('xm-screener-signals-and-corporate-events', [stockScreener, tradeIdeas, corporateActions, companyInfo],
        bi('Bộ lọc cổ phiếu, ý tưởng giao dịch và sự kiện doanh nghiệp của XM nằm ở đâu?',
          'Where are XM’s stock screener, trade ideas and corporate events?'),
        bi('Tất cả cần đăng nhập. Bộ lọc cổ phiếu: More, Tools, trang Trading Central. Sự kiện doanh nghiệp: More, Tools, trang Corporate Events. Ý tưởng giao dịch: nút Signal dưới biểu đồ. Thông tin công ty niêm yết: tab Insights phía trên biểu đồ cổ phiếu.',
          'All need a login. Stock screener: More, Tools, the Trading Central page. Corporate actions: More, Tools, the Corporate Events page. Trade ideas: the Signal button below a chart. Listed-company details: the Insights tab above the stock chart.')),
      item('xm-calculator-inputs-and-margin-example', [calculators, calcMargin],
        bi('Máy tính của XM cần nhập gì, và công thức tính ký quỹ bằng tay ra sao?',
          'What does XM’s calculator ask for, and how is margin calculated by hand?'),
        bi('All-in-One Calculator hỏi đồng tiền cơ sở, cặp tiền, đòn bẩy, loại tài khoản và số lot, rồi trả swap, giá trị pip và ký quỹ. Công thức tay: lot nhân cỡ hợp đồng chia đòn bẩy. Ví dụ XM nêu: 1 lot EURUSD, đòn bẩy 500:1, cỡ hợp đồng 100.000 cho ký quỹ 200 EUR.',
          'The All-in-One Calculator asks for base currency, pair, leverage, account type and lots, then returns swaps, pip value and required margin. By hand: lots times contract size divided by leverage. XM’s own example: 1 lot of EURUSD at 500:1 with a 100,000 contract size gives 200 EUR margin.'),
        bi('Ví dụ lấy từ chính trang trợ giúp của XM (tài khoản Standard, cỡ hợp đồng forex 100.000; Micro là 1.000). Kiểm ngày 2026-12-15.',
          'The example is XM’s own (Standard account, forex contract size 100,000; Micro is 1,000). Checked 2026-12-15.')),
      item('xm-research-content-is-general-information', [researchPortal, educationRooms],
        bi('Nội dung nghiên cứu và Live Education của XM có phải lời khuyên đầu tư không?',
          'Is XM’s research and Live Education content investment advice?'),
        bi('Không. XM nêu nội dung chỉ là thông tin chung cho mục đích giáo dục, không phải tư vấn đầu tư hay lời mời giao dịch, và có thể được coi là thông tin tiếp thị vì không soạn theo quy định bảo đảm tính độc lập của nghiên cứu. Hãy dùng như tư liệu tham khảo.',
          'No. XM states the content is general information for educational purposes, not investment advice or an offer to trade, and may count as marketing communication because it is not prepared under rules meant to promote research independence. Treat it as reference material.'),
        pageScope),
    ],
  },

  'xm-members-area-and-profile-reference': {
    title: bi('Bảng tra hồ sơ XM và các thao tác trong Members Area', 'XM profile and Members Area operations reference'),
    lead: bi('Hồ sơ XM gom tài khoản thế nào, tài khoản đầu tiên tạo ra sao, mở thêm tài khoản có phải xác minh lại không, và các thao tác đổi đòn bẩy hay nạp lại tiền demo. Nguồn: xm.com.',
      'How the XM profile groups accounts, how the first accounts are created, whether extra accounts need re-verification, and the steps for leverage changes and demo top-ups. Source: xm.com.'),
    related: ['xm-platform-and-account-id-reference', 'xm-install-login-and-server-checklist', 'rebate-wallet-terms'],
    items: [
      item('xm-profile-groups-all-accounts', [xmProfile],
        bi('Hồ sơ XM là gì và gom những tài khoản nào?',
          'What is an XM Profile and which accounts does it group?'),
        bi('Hồ sơ XM gom mọi tài khoản giao dịch dưới một email, nên bạn không cần nhớ nhiều số tài khoản và mật khẩu để vào. Đăng nhập hồ sơ bằng email và mật khẩu là thấy toàn bộ tài khoản ở một nơi.',
          'An XM Profile collects all your trading accounts under a single email address, so you do not have to remember several account numbers and passwords to sign in. Log in with email and password and all accounts are in one place.')),
      item('xm-first-accounts-created-at-registration', [firstAccounts, resetPassword],
        bi('Sau khi đăng ký XM có sẵn tài khoản giao dịch không, và đăng nhập bằng mật khẩu nào?',
          'After registering with XM, are trading accounts created automatically, and which password logs in?'),
        bi('Có. XM nêu tài khoản Real và Demo đầu tiên được mở tự động ngay sau khi đăng ký, và trang đó ghi dùng mật khẩu hồ sơ để đăng nhập. Một trang khác nêu mật khẩu tài khoản giao dịch được đặt riêng, nên hãy kiểm lại trong Manage của Members Area.',
          'Yes. XM says your first Real and Demo accounts are created automatically right after registration, and that page says to log in with the profile password. Another page describes a separate trading account password, so confirm under Manage in the Members Area.'),
        bi('Hai trang trợ giúp của XM mô tả mật khẩu hơi khác nhau; hãy xác nhận với tài khoản của bạn. Kiểm ngày 2026-12-15.',
          'Two XM Help Center pages describe the password slightly differently; confirm with your own account. Checked 2026-12-15.')),
      item('xm-open-additional-account', [openAccount, additionalVerified],
        bi('Mở thêm một tài khoản XM bằng cách nào và có phải nộp lại giấy tờ không?',
          'How do I open an additional XM account, and must I resubmit documents?'),
        bi('Chọn loại tài khoản mong muốn, Demo hoặc Real, rồi điền mẫu đăng ký tương ứng. Không cần nộp lại giấy tờ, miễn là bạn dùng cùng thông tin cá nhân như tài khoản đầu tiên, vì tài khoản bổ sung được xác minh tự động.',
          'Choose the account type you prefer, Demo or Real, and complete the relevant registration form. No documents need resubmitting as long as you use the same personal details as your first account, because additional accounts are verified automatically.')),
      item('xm-archived-accounts-no-reverification', [archivedVerify],
        bi('Tài khoản XM của tôi từng bị lưu trữ thì có phải xác minh hồ sơ lại không?',
          'If my XM trading accounts were archived, do I have to verify my profile again?'),
        bi('Không. XM nêu nếu bạn đã xác minh hồ sơ trước đây và các tài khoản giao dịch bị lưu trữ, bạn không phải qua lại quy trình xác minh.',
          'No. XM says that if you verified your profile in the past and your trading accounts were archived, you do not have to go through verification again.'),
        hcScope),
      item('xm-real-and-demo-account-types-listed', [accountTypeList, microDemo, accountTypes],
        bi('XM cung cấp những loại tài khoản Real và Demo nào, nạp tối thiểu bao nhiêu?',
          'Which Real and Demo account types does XM offer, and what are the minimum deposits?'),
        bi('Real: Standard, Micro, Ultra Low Standard, Ultra Low Micro và Shares. Demo: Standard và Ultra Low Standard, XM nêu hiện không có Micro Demo. Trang loại tài khoản ghi nạp tối thiểu 5 USD cho Standard và Ultra Low, 10.000 USD cho Shares; mọi tài khoản có bảo vệ số dư âm, hedging và tùy chọn Islamic.',
          'Real: Standard, Micro, Ultra Low Standard, Ultra Low Micro and Shares. Demo: Standard and Ultra Low Standard, and XM says it does not currently offer Micro Demo. The account types page lists minimum deposits of $5 for Standard and Ultra Low and $10,000 for Shares; all accounts include negative balance protection, hedging and an Islamic option.'),
        pageScope),
      item('xm-change-leverage-steps', [changeLeverage, findLeverage],
        bi('Tôi xem và đổi đòn bẩy tài khoản XM ở đâu, có hiệu lực khi nào?',
          'Where do I view and change my XM account leverage, and when does it apply?'),
        bi('Đăng nhập, bấm số dư để mở danh sách tài khoản, chọn tài khoản rồi bấm Manage. Xem mức hiện tại ở Account Information; đổi ở Change Leverage, chọn mức mong muốn và lưu. XM nêu thay đổi được áp dụng ngay lập tức.',
          'Log in, click the balance to open the accounts list, select the account and click Manage. See the current level under Account Information; change it under Change Leverage, choose the level and save. XM says the change applies instantly.')),
      item('xm-mfa-single-method-and-missing-code', [mfaSingle, mfaSetup, mfaNoCode],
        bi('Tôi dùng hai phương thức xác thực đa yếu tố cùng lúc trên XM được không, và không nhận mã email thì làm gì?',
          'Can I use two multi-factor methods at once on XM, and what if the email code does not arrive?'),
        bi('Không, chỉ một phương thức tại một thời điểm: bật ứng dụng xác thực thì không dùng email MFA và ngược lại. Bật MFA ở biểu tượng hồ sơ, Settings, Security. Không nhận mã email thì xem thư rác, bảo đảm hộp thư chưa đầy, đợi một phút rồi chọn Resend Link.',
          'No, only one method at a time: enabling an authenticator app means you cannot use email MFA, and vice versa. Turn MFA on via the profile icon, Settings, Security. If the email code does not arrive, check junk mail, make sure the mailbox is not full, wait a minute and choose Resend Link.')),
      item('xm-start-trading-and-profile-verification-steps', [startTrading, verifyProfile],
        bi('Bắt đầu giao dịch với XM cần làm những bước nào, và xác minh hồ sơ gồm gì?',
          'What steps does XM list to start trading, and what does profile verification involve?'),
        bi('XM nêu ba bước: tạo hồ sơ XM, xác minh hồ sơ, nạp tiền. Khi xác minh, bấm Complete, xác thực số điện thoại rồi hoàn tất các bước Profile, Investor Profile và Document Verification. Theo dõi trạng thái ở đầu trang hoặc tab Upload Documents trong mục Profile.',
          'XM lists three steps: create your XM Profile, verify it and make a deposit. To verify, click Complete, verify your phone number, then finish the Profile, Investor Profile and Document Verification steps. Track status in the header or the Upload Documents tab under Profile.')),
      item('xm-demo-balance-top-up', [demoTopUp],
        bi('Nạp lại tiền ảo cho tài khoản demo XM bằng cách nào?',
          'How do I top up the virtual funds in an XM demo account?'),
        bi('Đăng nhập, bấm số dư để mở danh sách tài khoản, chọn tài khoản demo, bấm Set Balance, nhập số dư mong muốn và lưu thay đổi.',
          'Log in, click your balance to open the accounts list, select the demo account, click Set Balance, enter the balance you want and save the change.')),
    ],
  },

  'xm-platform-choice-and-rebate-tracking': {
    title: bi('Khung chọn nền tảng XM khi hoàn phí được theo dõi theo số tài khoản', 'Framework: XM platform choice and rebate tracking by account number'),
    lead: bi('Chọn MT4, MT5, WebTrader hay XM App có đổi tài khoản được tính hoàn phí không? Khung này tách phần XM công bố về nền tảng khỏi phần BackComTrader nêu về liên kết theo MT ID.',
      'Does picking MT4, MT5, WebTrader or the XM App change which account earns a rebate? This framework separates what XM publishes about platforms from what BackComTrader states about MT ID linking.'),
    related: ['xm-platform-and-account-id-reference', 'xm-new-account-reconciliation', 'mt5-trading-report-checks'],
    items: [
      item('xm-rebate-follows-linked-mt-id', [bctXmArticle, appAlongsideMt],
        bi('Hoàn phí XM qua BackComTrader theo dõi theo số tài khoản MT hay theo nền tảng tôi bấm lệnh?',
          'Is an XM rebate through BackComTrader tracked by MT account number or by the platform I click orders on?'),
        bi('Bài hướng dẫn của BackComTrader gắn hoàn phí với tài khoản đã liên kết: cần nhập đúng MT ID trong BackComTrader App, và giao dịch trên tài khoản khác là một lý do không có hoàn phí. XM nêu lệnh qua XM App phản ánh trên MT4 hoặc MT5 và ngược lại.',
          'BackComTrader’s guide ties the rebate to the linked account: you enter the right MT ID in the BackComTrader App, and trading on a different account is one reason no rebate is paid. XM says orders placed in the XM App are reflected on MT4 or MT5 and vice versa.'),
        bctScope),
      item('xm-no-platform-specific-rebate-rule-stated', [bctXm, bctXmArticle],
        bi('BackComTrader có nêu mức hoàn phí XM khác nhau cho MT4, MT5, WebTrader hay XM App không?',
          'Does BackComTrader state different XM rebate levels for MT4, MT5, WebTrader or the XM App?'),
        bi('Không thấy. Trang XM của BackComTrader nêu XM hỗ trợ MT4, MT5, WebTrader và XM App nhưng không nói nền tảng nào đủ điều kiện hay mức khác nhau; bài hướng dẫn chỉ nói bạn vẫn giao dịch trên MT4 hoặc MT5. Mức hoàn được niêm yết theo loại tài khoản.',
          'Not found. BackComTrader’s XM page says XM supports MT4, MT5, WebTrader and the XM App but does not say which platform qualifies or that levels differ; the guide only says you still trade on MT4 or MT5. Rates are listed by account type.'),
        bi('Đây là lời công bố của chính BackComTrader về những gì trang không nêu, đọc ngày 2026-12-15; không phải xác nhận của XM.',
          'This describes what BackComTrader’s own pages do not state, read 2026-12-15; it is not confirmation from XM.')),
      item('xm-extra-mt5-account-needs-its-own-link-check', [bctXm, bctXmArticle, stocksOnMt4],
        bi('Mở thêm tài khoản MT5 để giao dịch CFD cổ phiếu thì khoản hoàn có tự áp dụng không?',
          'If I open an extra MT5 account for stock CFDs, does the rebate apply automatically?'),
        bi('Chưa chắc. XM nêu CFD cổ phiếu chỉ có trên MT5 và khách MT4 mở thêm tài khoản MT5. BackComTrader nêu tài khoản bổ sung có số và máy chủ riêng, lệnh ở tài khoản cũ không được hoàn, và khách cũ nhập mã đối tác khi mở. Hãy xác nhận số MT5 mới đã liên kết trước khi giao dịch.',
          'Not necessarily. XM says stock CFDs are MT5-only and MT4 clients open an additional MT5 account. BackComTrader says the additional account has its own number and server, trades on the old account are not rebated, and existing clients enter the partner code when opening. Confirm the new MT5 number is linked before trading.'),
        bi('Theo BackComTrader và XM, đọc ngày 2026-12-15. Trang BackComTrader được đọc không nêu CFD cổ phiếu có được hoàn hay không, nên đó là điểm cần hỏi riêng.',
          'Per BackComTrader and XM, read 2026-12-15. The BackComTrader page read does not say whether stock CFDs earn a rebate, so ask about that separately.')),
      item('xm-app-opened-account-link-gap', [appOpensAccounts, bctXm],
        bi('Tài khoản bổ sung mở qua XM App có được liên kết hoàn phí giống tài khoản mở trên web không?',
          'Is an additional account opened in the XM App linked for rebates the same way as one opened on the web?'),
        bi('Hai nguồn không nói. XM nêu tài khoản mở qua app dùng được trên MT4 và MT5; BackComTrader mô tả mở tài khoản bổ sung trong Account Overview và nhập mã đối tác. Vì không nguồn nào nói về đường mở qua app, hãy kiểm số MT mới trong BackComTrader App trước khi giao dịch.',
          'Neither source says. XM states accounts opened in the app work on MT4 and MT5; BackComTrader describes opening an additional account in Account Overview and entering the partner code. Since neither addresses the in-app route, check the new MT number in the BackComTrader App before trading.'),
        bi('Câu trả lời nêu điều hai trang không nói, đọc ngày 2026-12-15; nếu một bên cập nhật thì kết luận có thể đổi.',
          'The answer states what the two pages do not say, read 2026-12-15; the conclusion can change if either side updates.')),
      item('xm-symbol-suffix-matches-rebate-table-account-type', [symbolSuffix, bctXm],
        bi('Đuôi mã trên terminal XM có giúp tôi biết lệnh thuộc loại tài khoản nào trong bảng hoàn phí không?',
          'Does the symbol suffix on an XM terminal tell me which rebate-table account type a trade belongs to?'),
        bi('Có, như một bước kiểm tra. XM gắn hậu tố theo loại tài khoản: không đuôi, micro, # và m#. BackComTrader niêm yết mức cho Standard hoặc Standard Micro và Ultra Low hoặc Micro Ultra Low, còn tài khoản Shares không có mức. So đuôi mã với loại trong bảng.',
          'Yes, as a check. XM adds a suffix by account type: none, micro, # and m#. BackComTrader lists rates for Standard or Standard Micro and Ultra Low or Micro Ultra Low, while Shares accounts have no rate. Match the suffix to the account type in the table.'),
        bctScope),
      item('xm-server-time-versus-utc-payout-window', [timeZoneFixed, bctXmArticle],
        bi('Giờ máy chủ XM GMT+2 hoặc GMT+3 lệch thế nào so với khung 01:00–02:00 UTC trả hoàn phí?',
          'How does XM server time (GMT+2 or GMT+3) line up with the 01:00–02:00 UTC rebate payout window?'),
        bi('XM nêu máy chủ luôn đặt GMT+2 mùa đông và GMT+3 mùa hè. BackComTrader nêu hoàn phí trả hằng ngày 01:00–02:00 UTC cho lệnh đóng ngày hôm trước. Minh họa: lệnh đóng 23:30 giờ máy chủ mùa đông là 21:30 UTC cùng ngày. BackComTrader không nêu múi giờ của ngày hôm trước, nên kiểm kỳ trả đầu tiên.',
          'XM says its servers are always GMT+2 in winter and GMT+3 in summer. BackComTrader says rebates are paid daily at 01:00–02:00 UTC for trades closed the previous day. Illustrative: a trade closed at 23:30 server time in winter is 21:30 UTC the same day. BackComTrader does not name the time zone of the previous day, so check the first payout.'),
        bi('Phép đổi giờ là minh họa số học của hub này. Theo BackComTrader và XM, đọc ngày 2026-12-15.',
          'The time conversion is this hub’s arithmetic illustration. Per BackComTrader and XM, read 2026-12-15.')),
      item('xm-history-report-for-rebate-check', [tradingReport, bctXmArticle],
        bi('Xuất lịch sử giao dịch XM để so với số liệu BackComTrader bằng cách nào?',
          'How do I export my XM trading history to compare with BackComTrader’s figures?'),
        bi('Trên MT4 mở cửa sổ Terminal, trên MT5 mở Toolbox; bấm chuột phải Account History, chọn Custom Period để đặt khoảng thời gian, rồi chuột phải chọn Save Report. BackComTrader khuyên so số liệu trong App với lịch sử MT4 hoặc MT5.',
          'On MT4 open the Terminal window, on MT5 the Toolbox; right-click Account History, choose Custom Period to set the range, then right-click and choose Save Report. BackComTrader advises comparing its App figures with your MT4 or MT5 trading history.'),
        bctScope),
      item('xm-short-ea-trades-and-rebates', [bctXm, eaSupport],
        bi('Lệnh EA trên XM đóng trong 3 phút có được hoàn phí qua BackComTrader không?',
          'Does an XM EA trade closed within 3 minutes earn a BackComTrader rebate?'),
        bi('Không. Trang XM của BackComTrader nêu lệnh giữ 3 phút hoặc ít hơn không phát sinh hoa hồng IB từ XM nên không có hoàn phí. XM cho phép EA trên cả MT4 và MT5, vì vậy hãy xem thời gian giữ lệnh của chiến lược trước khi tính hoàn phí.',
          'No. BackComTrader’s XM page says trades held 3 minutes or less earn no IB commission from XM, so they get no rebate. XM allows Expert Advisors on both MT4 and MT5, so look at your strategy’s holding time before counting on a rebate.'),
        bctScope),
    ],
  },

  'xm-terminal-operations-reference': {
    title: bi('Bảng tra thao tác trên terminal MT4 và MT5 của XM', 'XM MT4 and MT5 terminal operations reference'),
    lead: bi('Lệnh còn lại khi mất mạng, cách cài và kiểm EA, múi giờ máy chủ, giao dịch một chạm và các lỗi thường gặp: những gì Trung tâm trợ giúp XM nêu cho terminal MT4 và MT5.',
      'What happens to orders offline, how to install and check an EA, server time zone, one-click trading and common errors, as the XM Help Center describes them for the MT4 and MT5 terminals.'),
    related: ['xm-install-login-and-server-checklist', 'mt5-journal-troubleshooting', 'xmglobal-order-execution-basics'],
    items: [
      item('xm-positions-stay-open-when-offline', [offlinePositions],
        bi('Tắt máy hoặc mất mạng thì lệnh đang mở trên XM có bị đóng không?',
          'If I go offline, are my open XM positions closed?'),
        bi('Không. XM nêu không đóng vị thế mở hay lệnh chờ khi bạn offline; chúng ở lại nền tảng và hiện ra lần đăng nhập sau. Ngoại lệ: trailing stop và EA ngừng hoạt động khi bạn offline hoặc đăng xuất khỏi MT4 hoặc MT5.',
          'No. XM says it does not close open positions or pending orders when you go offline; they stay on the platform and appear at your next login. Exceptions: trailing stops and Expert Advisors become inactive when you go offline or log out of MT4 or MT5.')),
      item('xm-ea-support-and-install-steps', [eaSupport, addEa],
        bi('XM có cho dùng EA không, và cài EA vào terminal bằng cách nào?',
          'Does XM allow Expert Advisors, and how do I install one in the terminal?'),
        bi('Có, cả MT4 và MT5 cho giao dịch bằng EA. Cài: File, Open Data Folder, mở thư mục Experts trong MQL4 hoặc MQL5, chép tệp .mq4 hoặc .ex4 vào đó rồi khởi động lại terminal. XM khuyên tải EA từ trang MQL5 hoặc qua cửa sổ Market.',
          'Yes, both MT4 and MT5 allow trading with EAs. Install: File, Open Data Folder, open the Experts folder inside MQL4 or MQL5, place the .mq4 or .ex4 file there and restart the terminal. XM recommends downloading EAs from the MQL5 site or through the Market window.')),
      item('xm-ea-not-placing-trades-checks', [eaNotWorking],
        bi('EA đã cài nhưng không vào lệnh trên XM thì kiểm tra gì?',
          'My EA is installed but places no trades at XM: what do I check?'),
        bi('Vào Tools, Options, tab Experts và bật Allow Real Trading; kiểm nút Expert Advisor trên thanh công cụ đã bật, mặt cười ở góc phải biểu đồ cho thấy EA cài đúng. Vẫn không vào lệnh thì xem lỗi ở tab Experts của terminal rồi gửi email support@xm.com.',
          'Go to Tools, Options, the Experts tab and enable Allow Real Trading; check the Expert Advisor button on the toolbar is on, since a smiley face at the top right of the chart means the EA is installed correctly. If it still does not trade, look for errors in the terminal’s Experts tab and email support@xm.com.')),
      item('xm-ea-backtest-strategy-tester', [backtestEa],
        bi('Tôi backtest EA trên MT4 hoặc MT5 của XM được không?',
          'Can I backtest an EA on XM’s MT4 or MT5?'),
        bi('Có. XM nêu cả MT4 và MT5 cho backtest: vào View, chọn Strategy Tester, chọn EA trong danh sách, đặt tiêu chí rồi bấm Start. Sau đó bạn phân tích kết quả hiệu suất của EA.',
          'Yes. XM says you can backtest an Expert Advisor on both MT4 and MT5: go to View, select Strategy Tester, choose the EA from your list, set the criteria and click Start. You can then analyse the results of the EA’s performance.')),
      item('xm-server-time-zone-fixed', [timeZoneFixed, timeZoneShown],
        bi('Tôi đổi được múi giờ hiển thị trên terminal XM không?',
          'Can I change the time zone shown on an XM terminal?'),
        bi('Không. XM nêu không đổi được múi giờ trên MT4 hoặc MT5; máy chủ luôn đặt GMT+2 vào mùa đông và GMT+3 vào mùa hè, nhằm tránh nến nhỏ ngày Chủ nhật. XM cũng nêu nền tảng hiển thị giờ châu Âu vì máy chủ đặt tại châu Âu.',
          'No. XM says you cannot change the time zone on MT4 or MT5; servers are always GMT+2 in winter and GMT+3 in summer, which avoids small Sunday candles. XM also says the platform shows European time because the servers are hosted in Europe.')),
      item('xm-one-click-trading-enable', [oneClick],
        bi('Bật giao dịch một chạm trên terminal XM bằng cách nào, có đóng lệnh một chạm không?',
          'How do I enable one-click trading on an XM terminal, and does it also close in one click?'),
        bi('Bấm chuột phải vào biểu đồ rồi chọn One Click Trading, hoặc nhấn Alt+T trên Windows. Việc mở vị thế chỉ cần một cú bấm, còn đóng vị thế vẫn phải làm thủ công theo XM.',
          'Right-click any chart and select One Click Trading, or press Alt+T on Windows. Opening a position then takes a single click, while XM says closing positions still has to be done manually.')),
      item('xm-not-enough-money-error-check', [notEnoughMoney],
        bi('Báo Not Enough Money trên XM thì kiểm tra điều gì?',
          'What do I check when XM shows a Not Enough Money error?'),
        bi('Kiểm tra vốn chủ sở hữu trong tài khoản có đủ cho lệnh định đặt không. XM gợi ý dùng máy tính ký quỹ để biết con số chính xác cần có trước khi gửi lệnh.',
          'Check that the account equity covers the trade you want to place. XM suggests using its margin calculator to find the exact amount needed before sending the order.')),
      item('xm-common-error-and-slow-platform-fixes', [commonError, platformSlow],
        bi('Báo Common Error hoặc terminal chạy chậm thì XM đề xuất xử lý thế nào?',
          'What does XM suggest for a Common Error message or a slow terminal?'),
        bi('Common Error: thử đăng nhập lại sau, rồi khởi động lại terminal, kiểm tra mạng, khởi động lại router. Terminal chậm: cài lại nền tảng, kiểm tra kết nối và đừng mở quá nhiều cửa sổ. Vẫn lỗi thì liên hệ Live Chat hoặc support@xm.com.',
          'Common Error: log in again later, then restart the terminal, check the internet connection and restart the router. Slow terminal: reinstall the platform, check the connection and avoid too many open windows. If it persists, contact Live Chat or support@xm.com.')),
    ],
  },
};
