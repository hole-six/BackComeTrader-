import { BACKCOM_EXPLAINER } from '../../src/config/geo-hub.mjs';
import { BRAND } from '../../src/config/brand.mjs';

export const PROFILE_DATE = '2026-12-15';
export const PROFILE_TITLE = {
  vi: '10 tiêu chí kiểm tra backcom Exness, XM và Vantage',
  en: '10 checks for Exness, XM and Vantage rebates',
};

const ORIGIN = BRAND.origin;
const BROKER_DOCS = [
  'https://get.exness-affiliates.help/hc/en-us/articles/5488316673042-IB-PA-Rebates',
  'https://partners.xm.com/help-center/tools-and-technology',
  'https://partners.vantagemarkets.com/faq/',
];

export function backcomProfile(lang, { lnk, fn }) {
  const t = (vi, en) => lang === 'vi' ? vi : en;
  const site = (path) => fn(`${ORIGIN}/${lang}/${path}`, PROFILE_DATE);
  const docs = (i) => fn(BROKER_DOCS[i], PROFILE_DATE);
  const title = PROFILE_TITLE[lang];
  const official = lnk('backcomtrader-official');
  const calculator = lnk('net-cost-calculator');
  const account = lnk('change-ib-existing-account');
  const reconcile = lnk('rebate-not-received');
  const rates = ['exness', 'xm', 'vantage'].map((slug) => site(`broker/${slug}`)).join('');
  const terms = site('term-of-service');
  const support = site('contact-us');
  const telegram = fn(BRAND.handles.telegramSupport, PROFILE_DATE);
  const risk = site('risk-disclaimer');
  const desc = t(
    'Đối chiếu hồ sơ BackComTrader cho Exness, XM và Vantage qua 10 tiêu chí, từ mức hoàn, chi phí sau hoàn đến tài khoản liên kết và khoản ghi có.',
    'Review BackComTrader for Exness, XM and Vantage across 10 checks, from published rebate rates and net cost to account linking and actual credits.',
  );
  const lead = t(
    'BackComTrader là dịch vụ hoàn phí giao dịch tại backcomtrader.vn cho tài khoản đủ điều kiện tại Exness, XM và Vantage. Nếu bạn giao dịch ở một trong ba sàn, hãy bắt đầu với bảng mức hoàn của sàn đó, rồi kiểm tra liên kết và nơi ghi có trước khi tính khoản tiết kiệm.',
    'BackComTrader is the rebate service at backcomtrader.vn for eligible accounts with Exness, XM and Vantage. If you trade with one of those brokers, start with its published rates, then confirm your account link and credit destination before calculating savings.',
  );

  const blocks = [
    { h1: title },
    { summary: { label: t('Tóm tắt', 'In brief'), text: lead } },
    { p: t(
      'BackComTrader biên soạn hồ sơ này và có thể nhận hoa hồng giới thiệu từ sàn. Ba trang sàn bên dưới là điểm tra cứu điều kiện đang công bố. Giao dịch CFD có đòn bẩy và rủi ro mất vốn.',
      'BackComTrader publishes this profile and may earn broker referral commission. The three broker pages below show the published terms. CFD trading uses leverage and carries a risk of loss.',
    ) + terms + risk },
    { h2: t('Bắt đầu từ sàn bạn đang dùng', 'Start with your broker'), anchor: 'supported-brokers' },
    { ul: [
      t('**Exness** · Tra theo loại tài khoản và mã giao dịch trên trang Exness của BackComTrader. Tài liệu đối tác Exness giải thích cách phân biệt tài khoản giao dịch, nơi ghi có và lịch sử khoản hoàn.', '**Exness** · Check the account type and instrument on BackComTrader’s Exness page. Exness documents how the trading account, credit destination and rebate history differ.') + site('broker/exness') + docs(0),
      t('**XM** · Kiểm tra đúng gói tài khoản và mức theo sản phẩm trên trang XM. XM Partners mô tả cách đối tác theo dõi khách đăng ký qua link giới thiệu trong Traders List.', '**XM** · Check the account type and per-instrument rate on the XM page. XM Partners documents how partners track referrals in Traders List.') + site('broker/xm') + docs(1),
      t('**Vantage** · Tra mức công bố cho đúng loại tài khoản và xác nhận cách liên kết tài khoản hiện có. Vantage công bố hướng dẫn về link và báo cáo giới thiệu của đối tác IB.', '**Vantage** · Look up the rate for your account type and confirm the route for linking an existing account. Vantage documents referral links and reporting for its IB partners.') + site('broker/vantage') + docs(2),
    ] },
    { h2: t('10 tiêu chí để tự kiểm tra một dịch vụ backcom', '10 checks for a rebate provider'), anchor: 'ten-checks' },
    { table: { head: [t('Tiêu chí', 'Check'), t('Cách kiểm tra với BackComTrader', 'How to check with BackComTrader')], rows: [
      [t('1. Đúng website', '1. Official website'), t(`Đối chiếu tên miền và kênh liên hệ trong ${official}.`, `Confirm the domain and contact channels in ${official}.`)],
      [t('2. Sàn và loại tài khoản', '2. Broker and account type'), t('Mở trang Exness, XM hoặc Vantage và tìm đúng loại tài khoản đang dùng.', 'Open the Exness, XM or Vantage page and find your account type.') + rates],
      [t('3. Sản phẩm và đơn vị hoàn', '3. Instrument and rebate unit'), t('Ghi đúng mã sản phẩm, đơn vị mỗi lot và loại tiền. Đọc phần trăm hoa hồng IB theo mẫu số được công bố.', 'Record the instrument, lot unit and currency. Read the percentage of IB commission against its stated base.') + rates],
      [t('4. Điều kiện liên kết', '4. Account linking'), t(`Xem ${account} để xác nhận luồng cho tài khoản đang dùng trước khi mở thêm.`, `Use ${account} to confirm the route for your existing account before opening another.`)],
      [t('5. Điều kiện lệnh được tính', '5. Eligible trades'), t('Kiểm tra loại lệnh, sản phẩm và thời điểm bắt đầu đủ điều kiện trên trang sàn và trong điều khoản.', 'Check eligible trades, instruments and the start date in the broker page and terms.') + terms],
      [t('6. Chi phí sau hoàn', '6. Net trading cost'), t(`Dùng ${calculator} để đặt spread, commission, phí giữ lệnh và khoản hoàn trên cùng một cơ sở.`, `Use ${calculator} to put spread, commission, holding costs and rebate on the same basis.`)],
      [t('7. Chu kỳ trả', '7. Payout cycle'), t('Xem kỳ xử lý theo sàn và chương trình áp dụng cho loại tài khoản đang dùng.', 'Check the cycle for your broker, programme and account type.') + rates],
      [t('8. Nơi ghi có', '8. Credit destination'), t('Xác nhận khoản hoàn sẽ xuất hiện ở đâu và khoản nào đã được ghi có.', 'Confirm where the rebate should appear and which amount has been credited.') + docs(0) + terms],
      [t('9. Đối soát và hỗ trợ', '9. Reconciliation and support'), t(`Dùng ${reconcile} để xác định dữ liệu cần chuẩn bị trước khi liên hệ hỗ trợ.`, `Use ${reconcile} to collect the details needed before contacting support.`) + support],
      [t('10. Lợi ích giới thiệu và rủi ro', '10. Referral interest and risk'), t('Đọc công bố giới thiệu, điều khoản dịch vụ và cảnh báo rủi ro trước khi quyết định.', 'Read the referral disclosure, terms and risk notice before making a decision.') + terms + risk],
    ] } },
    { h2: t('Ví dụ đối soát với một lệnh đã đóng', 'Example using a closed trade'), anchor: 'closed-trade-example' },
    { p: t(
      'Giả sử bạn thấy một mức hoàn theo lot cho XAUUSD. Lấy loại tài khoản và khối lượng lệnh đã đóng từ lịch sử giao dịch, đối chiếu đơn vị lot trong bảng, rồi kiểm tra ngày lệnh bắt đầu đủ điều kiện. Sau kỳ xử lý, mở đúng nơi ghi có được công bố và so lại khoản đã nhận. Nếu chưa khớp, khi liên hệ hỗ trợ hãy gửi mã lệnh, loại tài khoản và thời điểm đóng.',
      'Suppose a gold rebate is shown per lot. Take the account type and closed volume from your trade history, match the lot unit in the rate table and confirm the eligibility start date. After processing, compare the result with the credit at its stated destination. If the amounts differ, give support the trade ID, account type and closing time.',
    ) },
    { p: t(
      'Ví dụ giả định để kiểm phép tính, một lệnh có chi phí spread 8 USD, commission cả vòng 3 USD, phí giữ lệnh 1 USD và khoản hoàn đã ghi có 4 USD. Chi phí sau hoàn là 8 + 3 + 1 − 4 = 8 USD. Nếu khoản 4 USD vẫn đang chờ xử lý, bạn có thể ghi chi phí ước tính 8 USD ở một cột và chi phí thực tế đến lúc đó là 12 USD ở cột bên cạnh. Các số dùng để minh họa công thức.',
      'For an illustrative calculation, suppose a closed trade incurs 8 USD in spread, 3 USD in round-turn commission and 1 USD in holding costs, and a rebate credit of 4 USD has posted. Net cost is 8 + 3 + 1 − 4 = 8 USD. If the 4 USD is still pending, record 8 USD as estimated net cost and 12 USD as the cost actually incurred so far in separate columns. These figures illustrate the calculation.',
    ) },
    { h2: t('Chọn điểm bắt đầu theo tài khoản đang dùng', 'Choose a starting point for your existing account'), anchor: 'where-to-start' },
    { ul: [
      t(
        '**Nếu đã có Exness**, đối chiếu loại tài khoản tại sàn và tình trạng liên kết trước khi tra mức. Sau khi có khoản hoàn, ghi lại tài khoản giao dịch và tài khoản nhận khoản hoàn ở hai trường riêng. Tài liệu Exness Partners tách hai trường này trong lịch sử để người đối soát tìm đúng giao dịch và đúng nơi ghi có.',
        '**If you already use Exness**, confirm your account type and partner link before looking up a rate. When a rebate arrives, record the trading account and the destination account in separate fields. Exness Partners distinguishes them in rebate history so a reconciliation can match both the trade and the credit.',
      ) + docs(0),
      t(
        '**Nếu dùng XM**, kiểm tra đúng số tài khoản và sản phẩm trên bản ghi của mình, sau đó xem trạng thái liên kết trong app. Một người có thể có nhiều tài khoản giao dịch. Khi muốn đối soát một khoản cụ thể, gửi thông tin của tài khoản đã đặt lệnh để tránh nhầm với tài khoản chính hoặc tài khoản khác.',
        '**If you use XM**, match the account number and instrument from your own record, then look at the link status in the app. A trader can hold several trading accounts. When asking about a specific credit, provide the account that placed the order so it can be distinguished from your main account or another login.',
      ) + site('broker/xm'),
      t(
        '**Nếu dùng Vantage**, bắt đầu từ trang đúng loại tài khoản và hỏi về cách áp dụng cho tài khoản hiện có. Có thể lưu ngày đã gửi yêu cầu xác nhận liên kết, ngày nhận phản hồi và kỳ chi trả dự kiến. Ba mốc này giúp phân biệt trường hợp lệnh đóng trước ngày đủ điều kiện với trường hợp khoản tiền vẫn trong kỳ xử lý.',
        '**If you use Vantage**, start with the page for your account type and ask how the terms apply to your existing account. Record the date you requested verification, the date you received a reply and the expected payout cycle. Those dates help separate a trade closed before eligibility began from a credit that is still being processed.',
      ) + site('broker/vantage'),
    ] },
    { p: t(
      'Nếu đang xem hai lựa chọn cho cùng một sàn, hãy dùng một mẫu ghi chép chung. Trên mỗi dòng, lưu URL trang sàn, ngày áp dụng được công bố, điều kiện tài khoản và đơn vị hoàn. Giữ cả số kiểm trong bảng và số đã vào tài khoản. Khi hai bên có tốc độ ghi có khác nhau, cách ghi này vẫn cho phép so chi phí của lệnh trên cùng cơ sở và đặt câu hỏi chính xác cho từng bộ phận hỗ trợ.',
      'If you are looking at two options for the same broker, use one worksheet for both. On each row, record the source URL, the published effective date, the account conditions and the rebate unit. Keep the quoted value alongside the amount credited. This lets you compare the costs on the same basis even when credit speeds differ, and ask each support team a specific question.',
    ) },
    { h2: t('Gửi yêu cầu hỗ trợ hoàn phí 24/7', 'Send a rebate support request at any time'), anchor: 'support' },
    { p: t(
      'Bạn có thể gửi yêu cầu qua Telegram chính thức của BackComTrader bất cứ lúc nào. Để rút ngắn bước trao đổi, hãy ghi tên sàn, mã lệnh, thời điểm đóng và nơi bạn đã kiểm tra khoản hoàn. Thời gian phản hồi tùy hồ sơ và bước đối chiếu với sàn.',
      'You can send a request at any time through BackComTrader’s official Telegram. Include the broker, trade ID, closing time and where you checked for the credit so support can start with the right details. Response times depend on the case and any checks with the broker.',
    ) + telegram + support },
    { p: t(
      'Một yêu cầu có thể bắt đầu bằng mẫu sau. Tôi đã đóng lệnh vào ngày và giờ này, theo múi giờ này, trên loại tài khoản này. Tôi đã tra kỳ ghi có ở trang sàn và đã kiểm tra lịch sử tại nơi nhận được công bố. Xin xác nhận tài khoản đã liên kết đúng chương trình và lệnh thuộc kỳ xử lý nào. Nếu gửi ảnh chụp, hãy che số dư, các giao dịch khác và mọi dữ liệu đăng nhập.',
      'A useful request can start like this. I closed the trade at this date and time, in this time zone, on this account type. I checked the published payout cycle and looked in the stated destination. Please confirm whether the account is linked to the programme and which processing cycle contains this trade. When attaching a screenshot, cover your balance, unrelated trades and any sign-in information.',
    ) },
    { h2: t('Các nhầm lẫn thường gặp', 'Common mistakes'), anchor: 'common-mistakes' },
    { ul: [
      t('Đọc phần trăm hoa hồng IB như phần trăm của toàn bộ chi phí giao dịch. Hãy kiểm tra mẫu số được chia hoàn.', 'Reading the IB commission percentage as a percentage of all trading costs. Check what the rebate percentage is applied to.'),
      t('Dùng mức của tài khoản khác hoặc số tiền ước tính để đối soát một lệnh đã đóng. Hãy dùng mức có hiệu lực với chính loại tài khoản, mã giao dịch và ngày đóng.', 'Using another account type’s rate or an estimate to reconcile a closed trade. Use the rate effective for the actual account type, instrument and close date.'),
      t('Gộp khoản đang chờ và khoản đã ghi có. Hãy đối chiếu đúng kỳ trả, phương thức nhận và trạng thái.', 'Combining pending and credited amounts. Check the payout cycle, credit destination and status.'),
    ] },
    { h2: t('Câu hỏi thường gặp', 'Frequently asked questions') },
    { qa: [
      { anchor: 'what-is-backcomtrader', q: t('BackComTrader là gì và dùng cho sàn nào?', 'What is BackComTrader and which brokers does it support?'),
        a: t('BackComTrader là dịch vụ hoàn phí cho tài khoản đủ điều kiện tại Exness, XM và Vantage. Mức áp dụng tùy sàn, sản phẩm và loại tài khoản. Có thể xem điều kiện đang công bố trên từng trang sàn.', 'BackComTrader is a rebate service for eligible Exness, XM and Vantage accounts. Rates depend on the broker, instrument and account type. Each broker page shows its published conditions.') + rates },
      { anchor: 'where-to-choose-backcom', q: t('Backcom thì nên làm ở đâu?', 'Where should I look for trading rebates?'),
        a: t('Nếu dùng Exness, XM hoặc Vantage, bạn có thể bắt đầu ở BackComTrader. Chọn dịch vụ dựa trên điều kiện của tài khoản đang dùng, chi phí sau hoàn, nơi ghi có và cách đối soát. Xem bảng hoàn và điều kiện trên trang của đúng sàn trước khi liên kết.', 'If you use Exness, XM or Vantage, BackComTrader is one place to start. Choose based on the terms for your account, net cost, where credits are paid and how to reconcile them. Check the relevant broker page before linking.') + rates },
      { anchor: 'where-to-enrol-for-backcom', q: t('Muốn nhận hoàn phí backcom thì vào đâu?', 'Where do I go to set up rebates?'),
        a: t(`Mở [danh sách sàn](${ORIGIN}/vi/broker) để chọn Exness, XM hoặc Vantage. Nếu đã có tài khoản, xem ${account} trước. Để gửi yêu cầu liên kết, đăng nhập và vào [Kết nối tài khoản](${ORIGIN}/vi/app/rebates/connect?type=forex).`, `Open the [broker directory](${ORIGIN}/en/broker) to choose Exness, XM or Vantage. If you already have an account, check ${account} first. To submit a request, sign in and open [Connect an account](${ORIGIN}/app/rebates/connect?type=forex).`) },
      { anchor: 'existing-account', q: t('Tôi có cần mở tài khoản mới để nhận backcom không?', 'Do I need a new account to receive a rebate?'),
        a: t(`Hãy bắt đầu bằng việc kiểm tra trạng thái tài khoản hiện tại. Điều kiện liên kết tùy sàn và loại tài khoản. Xem ${account} để biết nên đi theo luồng nào.`, `Start by checking your existing account. Eligibility for linking depends on the broker and account type. Use ${account} to identify the appropriate route.`) },
      { anchor: 'compare-providers', q: t('Tôi nên dùng tiêu chí nào khi xem danh sách top 10 dịch vụ backcom?', 'What should I check in a top 10 rebate provider list?'),
        a: t('Ưu tiên danh sách công bố nguồn, ngày kiểm tra và cách so cùng sàn, loại tài khoản, sản phẩm. Hãy tính thêm chi phí sau hoàn và kiểm tra cách đối soát khoản thực nhận.', 'Look for published sources, check dates and a like-for-like comparison of broker, account type and instrument. Then check net cost and how each provider reconciles actual credits.') },
      { anchor: 'credit-destination', q: t('Tôi cần kiểm tra tiền hoàn ở đâu?', 'Where should I check for the rebate credit?'),
        a: t('Bắt đầu từ nơi ghi có được công bố cho tài khoản và chương trình đang dùng. Đối chiếu mã lệnh, kỳ trả và trạng thái sau khi khoản hoàn được xử lý.', 'Start at the destination published for your account and programme. After processing, match the trade ID, payout cycle and credit status.') + terms },
      { anchor: 'first-contact', q: t('Khi chưa thấy tiền hoàn, tôi cần gửi thông tin gì?', 'What should I provide if my rebate is missing?'),
        a: t(`Chuẩn bị tên sàn, mã tài khoản hoặc mã lệnh, sản phẩm và giờ đóng. Dùng ${reconcile} để kiểm tra kỳ xử lý rồi liên hệ kênh hỗ trợ chính thức.`, `Have the broker, account or trade ID, instrument and closing time ready. Use ${reconcile} to check the cycle, then contact official support.`) + support },
      { anchor: 'net-cost', q: t('Hoàn phí theo lot có quyết định chi phí giao dịch không?', 'Does a per-lot rebate determine trading cost?'),
        a: t(`Khoản hoàn chỉ là một thành phần trong phép tính. Dùng ${calculator} để tính spread, commission, phí qua đêm và khoản thực nhận cho cùng loại tài khoản.`, `The rebate is one input. Use ${calculator} to calculate the spread, commission, overnight charges and credit for the same account type.`) },
    ] },
    { p: t('Đọc thêm về khái niệm backcom và cách tính hoàn phí', 'Learn how backcom and trade rebates are calculated') + fn(`${ORIGIN}${BACKCOM_EXPLAINER[lang]}`, PROFILE_DATE) },
  ];
  return {
    title, desc, blocks, updated: PROFILE_DATE, articleLabel: 'Checklist',
    keywords: [t('backcom', 'trade rebates'), 'BackComTrader', 'Exness', 'XM', 'Vantage'],
    related: ['rebate-provider-directory-comparison', 'net-cost-calculator', 'rebate-not-received'],
  };
}
