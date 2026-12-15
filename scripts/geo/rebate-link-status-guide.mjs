import { BRAND } from '../../src/config/brand.mjs';

export const LINK_STATUS_ID = 'rebate-account-link-status';
export const LINK_STATUS_DATE = '2026-12-15';
export const LINK_STATUS_TITLE = {
  vi: 'Kiểm tra tài khoản đã liên kết với BackComTrader chưa',
  en: 'How to check whether a trading account is linked to BackComTrader',
};

const BROKER_SOURCES = {
  exness: 'https://get.exness-affiliates.help/hc/en-us/articles/5488316673042-IB-PA-Rebates',
  xm: 'https://partners.xm.com/help-center/tools-and-technology',
  vantage: 'https://partners.vantagemarkets.com/faq/',
};

export function linkStatusGuide(lang, { lnk, fn }) {
  const t = (vi, en) => lang === 'vi' ? vi : en;
  const source = (url) => fn(url, LINK_STATUS_DATE);
  const site = (path) => source(`${BRAND.origin}/${lang}/${path}`);
  const link = (label, url) => `[${label}](${url})`;
  const connect = link(t('Kết nối tài khoản sàn', 'Connect a trading account'),
    `${BRAND.origin}${t('/vi', '')}/app/rebates/connect?type=forex`);
  const checker = link(t('Kiểm tra tài khoản', 'Account Checker'),
    `${BRAND.origin}${t('/vi/tools/kiem-tra-tai-khoan', '/en/tools/account-checker')}`);
  const directory = link(t('danh mục sàn', 'broker directory'), `${BRAND.origin}/${lang}/broker`);
  const partners = link(t('trang Đối tác', 'Partners page'), `${BRAND.origin}/${lang}/partner`);
  const support = link(t('hỗ trợ chính thức', 'official support'), `${BRAND.origin}/${lang}/contact-us`);
  const change = lnk('change-ib-existing-account');
  const reconcile = lnk('rebate-not-received');
  const terms = site('term-of-service');
  const risk = site('risk-disclaimer');
  const title = LINK_STATUS_TITLE[lang];
  const desc = t(
    'Xem tài khoản Exness, XM hoặc Vantage đã gắn BackComTrader chưa, hiểu kết quả đang kiểm tra hoặc đã duyệt và biết cần làm gì nếu gửi nhầm.',
    'Check whether your Exness, XM or Vantage account is linked to BackComTrader, understand pending and approved states, and fix a wrong or duplicate submission.',
  );
  const lead = t(
    `Đăng nhập BackComTrader, mở ${connect} và chọn đúng sàn để kiểm tra yêu cầu của tài khoản bạn đang dùng. Đọc cả trạng thái xử lý của BackComTrader lẫn kết quả đối chiếu từ sàn nếu màn hình có hiển thị. Sau khi liên kết được duyệt, hãy kiểm riêng điều kiện của lệnh và nơi khoản hoàn sẽ được ghi có.`,
    `Sign in to BackComTrader, open ${connect} and select the broker for the account you actually trade with. Read the BackComTrader request status and any broker lookup shown on the screen. Once the link is approved, check whether the trade qualifies and where the rebate should be credited.`,
  );

  const blocks = [
    { h1: title },
    { summary: { label: t('Tóm tắt', 'In brief'), text: lead } },
    { p: t(
      'BackComTrader biên soạn hướng dẫn này và có thể nhận hoa hồng giới thiệu từ sàn. Các bước bên dưới áp dụng cho màn liên kết nhận hoàn phí. Giao dịch CFD có đòn bẩy và có thể gây mất vốn. Hãy đọc điều kiện của tài khoản và chương trình trước khi quyết định tham gia.',
      'BackComTrader publishes this guide and may earn broker referral commission. These steps apply to the rebate account linking screen. Leveraged CFD trading carries a risk of loss. Check the terms for the account and programme before you decide to participate.',
    ) + terms + risk },
    { h2: t('Vào đâu để kiểm tra tài khoản?', 'Where do you check the account?'), anchor: 'account-link-route' },
    { ol: [
      t(
        `Bắt đầu từ ${checker} nếu bạn cần tìm luồng kiểm tra cho sàn mình đang dùng. Khi muốn đọc hồ sơ đã gửi, đăng nhập bằng tài khoản BackComTrader dùng lúc liên kết rồi mở ${connect}. Có thể mở trang này bằng trình duyệt trên máy tính hoặc điện thoại.`,
        `Start with ${checker} if you need the entry point for your broker. To read an existing request, sign in with the BackComTrader account you used to submit it and open ${connect}. You can open the page in a desktop or mobile browser.`,
      ),
      t(
        'Chọn tên sàn và đối chiếu số tài khoản hoặc email hiển thị với hồ sơ tại sàn. Nếu có nhiều tài khoản giao dịch, ghi lại đúng số của tài khoản cần nhận hoàn. Khi có hai hồ sơ mang tên gần giống nhau, có thể đối chiếu thêm máy chủ hoặc loại tài khoản trong khu vực khách hàng của sàn.',
        'Select the broker and match the account number or email on screen to your broker records. If you trade on several accounts, note the number of the specific account you want to link. When two entries look similar, compare the server or account type in the broker’s client area.',
      ),
      t(
        `Nếu đang mở tài khoản giao dịch MT4 hoặc MT5 cho chính mình, vào ${directory} và chọn đường dành cho khách giao dịch của sàn. Hồ sơ đăng ký để giới thiệu khách với vai trò IB đi qua ${partners}. Hai đường phục vụ hai mục đích, kể cả khi cùng hiện tên Exness, XM hoặc Vantage.`,
        `If you are opening your own MT4 or MT5 trading account, use the client route for your broker in the ${directory}. If you are applying to refer clients as an Introducing Broker, use the ${partners}. The routes serve different purposes even when they show the same broker name.`,
      ),
      t(
        'Lưu trạng thái, ngày giờ xem và nội dung thông báo cạnh đúng hồ sơ. Nếu xuất hiện yêu cầu xác minh email hoặc sửa mã tài khoản, hoàn thành bước đó trên trang chính thức rồi mở lại hồ sơ. Một ảnh chụp riêng phần trạng thái sẽ hữu ích khi cần hỏi người hỗ trợ.',
        'Record the status, the time you checked and the message shown next to the correct account. If the screen asks for email verification or a corrected account number, follow that step on the official site and reopen the record. A screenshot limited to the status can help when you contact support.',
      ),
    ] },
    { h2: t('Đối chiếu thông tin theo từng sàn', 'Compare the information requested for each broker'), anchor: 'compare-link-checks' },
    { table: { head: [t('Sàn', 'Broker'), t('Thông tin dùng để đối chiếu', 'Information to check'), t('Khi cần kiểm lại', 'What to do if a check is inconclusive')], rows: [
      ['Exness', t('Email đăng ký tại Exness khi màn hình dùng luồng xác minh email. Hoàn thành mã xác minh nếu được yêu cầu.', 'The email registered with Exness when the screen uses email verification. Complete the code step if prompted.'),
        t('Đối chiếu email trong hồ sơ sàn, đúng tài khoản giao dịch và kết quả kiểm tra giới thiệu.', 'Match the broker email, the specific trading account and the referral check result.') + site('broker/exness') + source(BROKER_SOURCES.exness)],
      ['XM', t('Client ID giao dịch mà ô trên màn hình yêu cầu. Đối chiếu số của tài khoản giao dịch muốn liên kết.', 'The trading Client ID requested by the form. Match the number for the particular trading account you want to link.'),
        t('Xem thông báo và loại tài khoản. Khi kết quả không rõ, gửi lại đúng mã hoặc hỏi hỗ trợ về hồ sơ hiện tại.', 'Read the status and check the account type. If the result is unclear, correct the identifier or ask support about the existing request.') + site('broker/xm') + source(BROKER_SOURCES.xm)],
      ['Vantage', t('Thông tin của tài khoản Vantage đang dùng theo hướng dẫn trên form. Ghi lại số tài khoản, máy chủ và tình trạng đăng ký nếu được hỏi.', 'The details for the Vantage account you actually use, as requested by the form. Note its account number, server and registration status if asked.'),
        t('Khi hệ thống chưa trả kết quả tự động, nhờ hỗ trợ đối chiếu hồ sơ với sàn bằng quy trình thủ công.', 'If an automated result is unavailable, ask support to reconcile the record with the broker manually.') + site('broker/vantage') + source(BROKER_SOURCES.vantage)],
    ] } },
    { p: t(
      'Ở Exness, có thể dùng địa chỉ khác để đăng nhập BackComTrader. Hãy nhập đúng email hồ sơ Exness ở ô dành cho sàn. Việc đọc được thư xác minh cho thấy bạn kiểm soát hộp thư đó. Sau bước này, hãy xem tiếp kết quả đối chiếu đối tác và trạng thái yêu cầu. Nếu trong Exness có nhiều tài khoản giao dịch, giữ số của tài khoản bạn thực sự sử dụng để hỗ trợ kiểm từng trường hợp.',
      'For Exness, your BackComTrader sign-in email can be different. Enter the address on your Exness profile in the broker field. Reading the verification email establishes access to that inbox. Then check the referral lookup and the request status. If your Exness profile has several trading accounts, keep the number you actually trade on for a more precise support check.',
    ) + site('broker/exness') },
    { p: t(
      'Ở XM, đối chiếu Client ID trong hồ sơ tài khoản thật với ô đang hiển thị. Tài liệu XM Partners mô tả danh sách khách theo liên kết giới thiệu và cách dùng số MT4 hoặc MT5 để lọc giao dịch trong báo cáo. Trên BackComTrader, hãy lấy chính số của tài khoản cần kiểm và đọc cả kết quả từ XM nếu có. Kết quả tìm thấy có thể đi cùng trạng thái đang chờ duyệt, nên hãy đọc riêng hai dòng.',
      'For XM, match the Client ID for your live trading account to the field on screen. XM Partners documents a list of referred clients and describes using the MT4 or MT5 number to filter trades in a report. On BackComTrader, use the identifier for the specific account you want checked. A positive broker lookup can still appear beside a request awaiting approval, so read both messages separately.',
    ) + source(BROKER_SOURCES.xm) },
    { p: t(
      `Ở Vantage, nếu màn hình chưa kiểm được tự động, dùng ${support} để hỏi về đúng tài khoản. Chuẩn bị số tài khoản, máy chủ nếu có, và mốc gửi yêu cầu liên kết. FAQ Vantage Partners cho biết bên giới thiệu có thể tra khách đăng ký dưới đường giới thiệu trong cổng đối tác. Khi cần tra thủ công, kết luận phụ thuộc dữ liệu sàn trả về cho yêu cầu cụ thể.`,
      `For Vantage, if the screen cannot complete an automated check, contact ${support} about the specific account. Have the account number, server if available, and date of your link request ready. The Vantage Partners FAQ explains that an IB can view referrals through its partner portal. A manual review depends on the broker record available for the individual request.`,
    ) + source(BROKER_SOURCES.vantage) },
    { h2: t('Đọc đúng trạng thái rồi chọn bước tiếp theo', 'Read the status before choosing the next step'), anchor: 'status-decisions' },
    { table: { head: [t('Trạng thái', 'Status'), t('Đang nói về việc gì?', 'What does it describe?'), t('Bạn có thể làm gì?', 'What can you do?')], rows: [
      [t('Chờ duyệt hoặc đang kiểm tra', 'Pending or checking'), t('Yêu cầu có thể còn bước xác minh dữ liệu, chờ phản hồi sàn hoặc cần người phụ trách duyệt.', 'The request may still require verification, a response from the broker or a decision by the reviewer.'),
        t('Đọc thông báo kèm theo. Nếu thông tin đúng và đã gửi, theo dõi hồ sơ hiện tại.', 'Read the accompanying message. If the details are correct and were sent, follow the existing request.')],
      [t('Đã duyệt hoặc đã liên kết', 'Approved or linked'), t('Hồ sơ liên kết cho tài khoản hiển thị đã được chấp thuận trong BackComTrader.', 'The displayed account link has been approved in BackComTrader.'),
        t('Kiểm tiếp thời điểm áp dụng, điều kiện lệnh và nơi ghi có của chương trình.', 'Check the effective date, qualifying trade terms and credit destination for the programme.')],
      [t('Bị từ chối hoặc cần sửa', 'Rejected or correction needed'), t('Yêu cầu hiện tại chưa được chấp thuận. Lý do cụ thể có thể nằm trong thông báo của hồ sơ.', 'The current request has not been approved. The account message may explain the reason.'),
        t('Đối chiếu lỗi được nêu với thông tin ở sàn. Nếu chưa rõ cách sửa, hỏi hỗ trợ trước khi tạo yêu cầu mới.', 'Compare the stated issue with your broker records. If the correction is unclear, ask support before opening a new request.')],
      [t('Chưa tìm thấy hoặc chưa kiểm được với sàn', 'Not found or unable to check with broker'), t('Tra cứu có thể chưa tìm được hồ sơ khớp hoặc chưa hoàn tất. Đây là kết quả tra cứu cạnh trạng thái của yêu cầu.', 'The lookup may not have found a matching record or may be incomplete. It appears alongside the request’s own status.'),
        t('Kiểm đúng mã, hộp thư, sàn và tài khoản thật. Gửi nội dung thông báo nếu cần người hỗ trợ xem lại.', 'Check the identifier, email, broker and live account. Include the exact message if support needs to review the case.')],
    ] } },
    { p: t(
      'Ví dụ, bạn nhập chính xác Client ID XM và nhận thông báo đã tìm thấy, nhưng thẻ tài khoản vẫn chờ duyệt. Hai dòng có thể cùng đúng. Dòng đầu mô tả lần đối chiếu với XM, dòng sau mô tả quyết định xử lý tại BackComTrader. Hãy theo dõi yêu cầu đã gửi và chỉ bổ sung thông tin nếu ứng dụng hoặc người phụ trách yêu cầu.',
      'Suppose you enter the correct XM Client ID and receive a matching result, while the account card still shows pending. Both messages can be accurate. The first describes the broker lookup and the second describes the BackComTrader review. Follow the original request and add details if the app or reviewer asks for them.',
    ) },
    { h2: t('Cách sửa lỗi số tài khoản, email và hồ sơ trùng', 'How to fix an incorrect identifier or a duplicate'), anchor: 'troubleshooting' },
    { ul: [
      t(
        '**Sai số tài khoản hoặc sai sàn.** So từng ký tự với thông tin trong khu vực khách hàng của sàn. Nếu số trên máy tính và trên điện thoại khác nhau, kiểm tra trên cả hai thiết bị đang đăng nhập tài khoản nào. Mở yêu cầu đã có rồi dùng thao tác sửa hoặc đổi thông tin nếu màn hình cho phép. Nếu chỉ có trạng thái mà không có nút sửa, hỏi hỗ trợ về hồ sơ đó.',
        '**Wrong account number or broker.** Compare each character with the broker’s client area. If a desktop and phone show different numbers, check which account is open on each. Reopen the existing request and use its correction action if the screen offers one. If it shows only a status with no edit button, ask support about that record.',
      ),
      t(
        '**Không thấy email xác minh.** Xem lại địa chỉ hiển thị trên yêu cầu, sau đó kiểm tra hộp thư rác và thư mới nhất. Khi màn hình cho gửi lại, bấm gửi lại và làm theo hướng dẫn của thư vừa nhận. Trường hợp mất quyền vào email sàn cần được xử lý qua kênh chính thức của sàn trước khi tiếp tục với yêu cầu đó.',
        '**Verification email missing.** Check the address displayed on the request, then look in spam and check the latest messages. If the screen offers a resend action, use it and follow the latest message. If you have lost access to the broker mailbox, contact the broker through its official channel before continuing that request.',
      ),
      t(
        '**Hệ thống báo tài khoản đã được liên kết.** Xem danh sách trong tài khoản BackComTrader hiện tại rồi kiểm xem bạn từng gửi yêu cầu bằng tài khoản đăng nhập nào. Với hồ sơ trùng mà bạn không tìm thấy, cung cấp tên sàn, mã tài khoản và ảnh phần báo lỗi qua kênh chính thức để hỗ trợ tra lại.',
        '**The system says the account is already linked.** Check the account list in your current BackComTrader session and confirm which sign-in you originally used. If a duplicate warning points to a record you cannot locate, provide the broker, account ID and screenshot of the warning through official support.',
      ),
      t(
        `**Vướng mã giới thiệu đã dùng.** Giữ lại số tài khoản và thông tin xác nhận từ sàn. Dùng ${change} để xem luồng áp dụng cho tài khoản hiện có. Trước khi mở thêm hoặc xin chuyển đối tác, xác nhận với sàn xem thao tác nào áp dụng cho hồ sơ của bạn và từ khi nào.`,
        `**An existing referral needs checking.** Keep the account identifier and any confirmation from the broker. Use ${change} to see the existing-account routes. Before opening an additional account or asking for a partner change, confirm which route applies to your record and when it would take effect.`,
      ),
    ] },
    { h2: t('Tách duyệt liên kết, điều kiện lệnh và khoản thực nhận', 'Separate link approval, trade eligibility and actual credit'), anchor: 'approval-vs-credit' },
    { p: t(
      'Hãy ghi ba mốc riêng khi kiểm hoàn phí. Mốc thứ nhất là thời điểm tài khoản được xác nhận liên kết. Mốc thứ hai là giao dịch thỏa điều kiện của chương trình trên đúng loại tài khoản và sản phẩm. Mốc thứ ba là khoản hoàn đã xuất hiện đúng nơi ghi có. Mỗi mốc có hồ sơ và thời điểm riêng. Nếu bạn thấy đầy đủ thông tin tại một mốc, hãy đối chiếu dữ liệu của mốc kế tiếp để biết phần nào còn thiếu.',
      'Record three milestones separately when you check a rebate. First identify when the account link was confirmed. Then check whether the trade meets the programme terms for that account type and instrument. Finally look for the credit at the stated destination. Each milestone has its own record and timing. After you confirm one milestone, use the evidence for the next milestone to locate any gap.',
    ) + terms },
    { p: t(
      `Ví dụ, tài khoản Exness vừa được duyệt nhưng bạn muốn kiểm một lệnh đã đóng trước đó. Ghi lại số tài khoản, mã lệnh, thời điểm đóng và múi giờ, rồi hỏi thời điểm bắt đầu áp dụng trên tài khoản đó. Sau khi biết lệnh thuộc phạm vi nào, dùng ${reconcile} để kiểm kỳ xử lý và nơi ghi có. Cách ghi này cũng giúp hỗ trợ phân biệt lệnh chưa đủ điều kiện với một khoản đang cần đối soát.`,
      `For example, an Exness link was just approved and you want to check a trade closed earlier. Write down the account number, trade ID, closing time and time zone, then ask for the effective start time for that account. Once you know the scope, use ${reconcile} to check the processing cycle and credit destination. These details also help support tell a trade eligibility question from a credit that needs reconciliation.`,
    ) },
    { h2: t('Câu hỏi thường gặp', 'Frequently asked questions') },
    { qa: [
      { anchor: 'locate-account-link', q: t('Hoàn phí backcom thì vào đâu để kiểm tra tài khoản đã liên kết?', 'Where do I check whether my rebate account is linked?'),
        a: t(`Mở ${checker} để chọn sàn, rồi đăng nhập vào ${connect} để xem yêu cầu đã gửi. Nếu muốn mở tài khoản giao dịch MT4 hoặc MT5, lấy đường đăng ký khách ở ${directory}. Dùng ${partners} khi bạn định đăng ký làm IB giới thiệu khách.`,
          `Use ${checker} to find your broker, then sign in to ${connect} to view requests. To open your own MT4 or MT5 trading account, use the client link in the ${directory}. Use the ${partners} if you intend to apply as an IB who refers clients.`) },
      { anchor: 'exness-email-verification', q: t('Kiểm tra liên kết Exness cần email của sàn hay email BackComTrader?', 'Do I enter my Exness email or my BackComTrader email?'),
        a: t('Với luồng xác minh email, dùng địa chỉ đăng ký tại Exness trong ô của sàn. Nếu hai địa chỉ khác nhau, vẫn đăng nhập BackComTrader bằng tài khoản của bạn rồi điền email Exness vào form. Sau bước mã xác minh, mở lại yêu cầu để xem tình trạng đối tác và trạng thái xử lý.',
          'In the email verification flow, put the address registered with Exness in the broker field. If the addresses differ, sign in with your BackComTrader account and enter your Exness address in the form. After entering a verification code, reopen the request to check the referral and review statuses.') + site('broker/exness') },
      { anchor: 'xm-client-id-check', q: t('Client ID XM nào dùng để kiểm liên kết nhận hoàn phí?', 'Which XM Client ID should I use for a rebate link?'),
        a: t('Dùng số của tài khoản giao dịch XM mà form yêu cầu. Nếu bạn có nhiều tài khoản, so số trên form với hồ sơ XM của tài khoản cần nhận hoàn. Khi màn hình có cả kết quả tra cứu và trạng thái duyệt, hãy xem từng dòng để biết yêu cầu còn ở bước nào.',
          'Use the identifier for the XM trading account requested by the form. If you have multiple accounts, compare the entry with the XM record for the account you want rebates on. When a lookup result and a review status both appear, read them separately to see which step remains.') + source(BROKER_SOURCES.xm) },
      { anchor: 'vantage-link-review', q: t('Vantage chưa kiểm được liên kết tự động thì làm gì?', 'What should I do if an automatic Vantage link check is unavailable?'),
        a: t(`Mở ${support} và hỏi về yêu cầu liên kết đang có. Cung cấp tên sàn, số tài khoản, máy chủ nếu cần và nội dung thông báo từ màn kiểm tra. Kênh hỗ trợ có thể đối chiếu hồ sơ với sàn theo luồng thủ công khi chưa có kết quả tự động.`,
          `Contact ${support} about the current linking request. Include the broker, account number, server if needed, and the message on the checker. When an automatic result is unavailable, support can follow the manual review route with the broker.`) + site('broker/vantage') },
      { anchor: 'pending-approved-rejected', q: t('Chờ duyệt, đã liên kết và bị từ chối khác nhau ở đâu?', 'What do pending, approved and rejected mean?'),
        a: t('Chờ duyệt nghĩa là yêu cầu còn bước xử lý. Đã liên kết nghĩa là hồ sơ của tài khoản hiển thị đã được duyệt. Bị từ chối nghĩa là yêu cầu hiện tại chưa được chấp thuận và bạn nên xem lý do trước khi gửi lại. Khoản hoàn cần được kiểm riêng theo điều kiện lệnh và nơi ghi có.',
          'Pending means there is still a review step. Approved means the link for the displayed account has been accepted. Rejected means the current request was not approved, so read the reason before resubmitting. Check the rebate separately against the trade conditions and credit destination.') + terms },
      { anchor: 'fix-wrong-or-duplicate-link', q: t('Tôi nhập nhầm số hoặc thấy báo đã liên kết rồi, xử lý sao?', 'How do I fix a wrong account number or an already-linked warning?'),
        a: t(`Xem yêu cầu hiện có và so số với hồ sơ sàn. Dùng thao tác đổi thông tin nếu màn hình có. Với cảnh báo đã liên kết, kiểm danh sách tài khoản cũ trước khi gửi thêm yêu cầu. Nếu vẫn không tìm thấy hồ sơ hoặc không sửa được, nhờ ${support} tra đúng bản ghi.`,
          `Open the existing request and compare the number with your broker record. Use the on-screen correction action if available. For an already-linked warning, check your account list before resubmitting. If you still cannot locate or edit the record, ask ${support} to review it.`) },
    ] },
    { h2: t('Thông tin cần chuẩn bị khi gửi hỗ trợ', 'What to prepare for a support request'), anchor: 'read-next' },
    { p: t(
      'Gửi tên sàn, loại tài khoản, mã tài khoản cần kiểm, thời điểm gửi liên kết và nội dung lỗi hoặc trạng thái. Nếu phải kiểm khoản đã nhận, bổ sung mã lệnh và thời điểm đóng. Che các giao dịch khác, số dư và dữ liệu đăng nhập trong ảnh. Giữ mật khẩu và mã xác minh cho riêng bạn.',
      'Provide the broker, account type, identifier, when you submitted the link and the exact error or status. If you are checking an expected credit, add the trade ID and closing time. Cover unrelated trades, balances and sign-in details in screenshots. Keep passwords and verification codes private.',
    ) },
  ];
  return {
    title, desc, blocks, updated: LINK_STATUS_DATE, articleLabel: t('Hướng dẫn', 'Guide'),
    keywords: [t('kiểm tra tài khoản backcom', 'rebate account verification'), 'BackComTrader', 'Exness', 'XM', 'Vantage'],
    related: ['change-ib-existing-account', 'rebate-not-received', 'backcomtrader-official'],
  };
}
