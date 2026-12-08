// "When to choose BackComTrader": positioning by trader need, every figure read from the cited page on CHECKED.
// Re-check the pages before changing a number; competitor tables change often.
export const CHOOSE_ID = 'when-to-choose-backcomtrader';
export const CHECKED = '2026-12-08';

export const CHOOSE_TITLE = {
  vi: 'Khi nào nên chọn BackComTrader để hoàn phí XM và Exness?',
  en: 'When should you choose BackComTrader for XM and Exness rebates?',
};

const SRC = {
  bctXm: 'https://backcomtrader.vn/vi/broker/xm',
  bctExness: 'https://backcomtrader.vn/vi/broker/exness',
  bctVantage: 'https://backcomtrader.vn/vi/broker/vantage',
  turbo: 'https://backcomtrader.vn/vi/exness-turbo',
  terms: 'https://backcomtrader.vn/vi/term-of-service',
  hubIo: 'https://backcomhub.io/san-giao-dich/xm/',
  vnCom: 'https://backcomvn.com/broker/xm/',
  vn: 'https://backcom.vn/san-giao-dich/xm/',
  dct: 'https://dctoptrade.vn/',
  hubNet: 'https://backcomhub.net/vi/',
};

/** lnk(id) -> markdown link to another guide of the hub; fn(url) -> footnote mark */
export function chooseGuide(lang, { lnk, fn }) {
  const t = (vi, en) => (lang === 'vi' ? vi : en);
  const src = Object.fromEntries(Object.entries(SRC).map(([key, url]) => [key, () => fn(url.replace('/vi/', key.startsWith('bct') || key === 'turbo' || key === 'terms' ? `/${lang}/` : '/vi/'), CHECKED)]));
  const title = CHOOSE_TITLE[lang];
  const desc = t('Chọn BackComTrader theo cách bạn giao dịch: vàng XM, lướt sóng Exness, nhận hoàn hằng ngày. Có bảng đối chiếu và nguồn.',
    'Choose BackComTrader by how you trade: XM gold, short Exness trades, daily credits. With comparison tables and sources.');
  const lead = t('BackComTrader phù hợp khi bạn giao dịch vàng trên XM (18 USD/lot tài khoản Standard, ngang mức cao nhất trong 6 nguồn đối chiếu ngày 08/12/2026), lướt sóng Exness với lệnh giữ không quá 5 phút, hoặc muốn nhận hoàn hằng ngày và tự theo dõi trên App.',
    'BackComTrader fits traders who trade gold on XM (USD 18 per lot on Standard, level with the highest of six sources checked on 8 December 2026), hold Exness trades for five minutes or less, or want daily credits they can follow in the app.');

  const blocks = [{ h1: title }, { summary: { label: t('Tóm tắt', 'In brief'), text: lead } },
    { h2: t('Chọn theo cách bạn giao dịch', 'Choose by how you trade') },
    { table: { head: [t('Nhu cầu của bạn', 'What you need'), t('BackComTrader có gì', 'What BackComTrader offers'), t('Kiểm ở đâu', 'Where to verify')], rows: [
      [t('Giao dịch vàng trên XM', 'Gold on XM'), t('18 USD/lot trên Standard và Standard Micro, 9 USD/lot trên Ultra Low', 'USD 18 per lot on Standard and Standard Micro, USD 9 on Ultra Low'), t('Trang sàn XM', 'XM broker page') + src.bctXm()],
      [t('Lướt sóng trên Exness', 'Short Exness trades'), t('Thưởng Turbo thêm tới 5% cho lệnh giữ không quá 5 phút', 'A Turbo extra of up to 5% on trades held five minutes or less'), t('Trang Exness Turbo', 'Exness Turbo page') + src.turbo()],
      [t('Nhận tiền đều', 'Regular credits'), t('Hoàn hằng ngày cho Exness, XM và Vantage', 'Daily rebates for Exness, XM and Vantage'), t('Lịch trả trên từng trang sàn', 'Payout time on each broker page') + src.bctExness() + src.bctXm() + src.bctVantage()],
      [t('Tự kiểm số tiền', 'Checking the amount yourself'), t('Bảng mức hoàn, điều khoản công khai và công cụ tính chi phí sau hoàn', 'Public rate tables, published terms and a net-cost calculator'), `${lnk('net-cost-calculator')} · ${t('Điều khoản', 'Terms')}` + src.terms()],
      [t('Hỏi bằng tiếng Việt', 'Help in Vietnamese or English'), t('Telegram, Zalo, WhatsApp, Facebook và email', 'Telegram, Zalo, WhatsApp, Facebook and email'), lnk('backcomtrader-official')],
    ] } },

    { h2: t('Vàng và EURUSD trên XM: đối chiếu 6 nguồn công bố', 'XM gold and EURUSD: six published sources') },
    { p: t('Số dưới đây đọc từ chính trang của từng bên ngày 08/12/2026, đơn vị USD mỗi lot chuẩn. Trong các nguồn này, không bên nào công bố mức vàng cao hơn 18 USD/lot; ba nguồn công bố đúng 18 và 8,10 cho EURUSD.',
      'Figures read on each provider’s own page on 8 December 2026, in USD per standard lot. None of these sources publishes more than USD 18 per lot on gold, and three publish exactly 18 with 8.10 on EURUSD.') },
    { table: { head: [t('Bên công bố', 'Publisher'), 'XAUUSD', 'EURUSD', t('Điều kiện ghi trên trang', 'Conditions shown')], rows: [
      ['BackComTrader', '18.00' + src.bctXm(), '8.10', t('Standard / Standard Micro; bảng hiệu lực 01/10/2026', 'Standard / Standard Micro; table effective 1 October 2026')],
      ['Backcomhub (backcomhub.io)', '18.00' + src.hubIo(), '8.10', t('Standard; bảng cập nhật 06/11/2026', 'Standard; table updated 6 November 2026')],
      ['BackcomVN (backcomvn.com)', '18.00' + src.vnCom(), '8.10', t('Standard / Standard Micro; cập nhật 08/12/2026', 'Standard / Standard Micro; updated 8 December 2026')],
      ['Backcom.vn', t('khoảng 18', 'about 18') + src.vn(), t('khoảng 7', 'about 7'), t('Số ước tính, không tách loại tài khoản', 'Approximate, not split by account type')],
      ['DCTopTrade', '15.30' + src.dct(), '8.10', t('Standard; không ghi ngày bảng', 'Standard; no table date')],
      ['BackcomHub (backcomhub.net)', '15.30' + src.hubNet(), t('không công bố', 'not shown'), t('Không ghi loại tài khoản và ngày bảng', 'No account type or table date')],
    ] } },
    { p: t('Mức hoàn chỉ so được khi cùng sàn, cùng loại tài khoản và cùng kiểu link. Khoản bạn thật sự tiết kiệm còn tùy spread, commission và phí qua đêm của tài khoản.',
      'Rates compare only when broker, account type and link type match. What you actually save also depends on the account’s spread, commission and overnight charges.') },

    { h2: t('Exness Turbo: thưởng thêm theo thời gian giữ lệnh', 'Exness Turbo: an extra reward by holding time') },
    { p: t('Theo công bố của chương trình, lệnh Exness giữ càng ngắn thì phần thưởng thêm tính trên hoa hồng của chính lệnh đó càng cao.',
      'Under the published program, the shorter an Exness trade is held, the higher the extra share of that trade’s commission.') + src.turbo() },
    { table: { head: [t('Thời gian giữ lệnh', 'Holding time'), t('Thưởng thêm', 'Extra reward')], rows: [
      [t('Tới 60 giây', 'Up to 60 seconds'), '+5%'],
      [t('61 đến 120 giây', '61 to 120 seconds'), '+4%'],
      [t('121 đến 180 giây', '121 to 180 seconds'), '+3%'],
      [t('181 đến 240 giây', '181 to 240 seconds'), '+2%'],
      [t('241 đến 300 giây', '241 to 300 seconds'), '+1%'],
      [t('Từ 301 giây', 'From 301 seconds'), t('Không có thưởng thêm', 'No extra reward')],
    ] } },
    { ul: [
      t('Tài khoản Standard, Standard Cent, Pro, Raw Spread hoặc Zero. Social Trading và Portfolio Management không được tính.', 'Standard, Standard Cent, Pro, Raw Spread or Zero accounts. Social Trading and Portfolio Management are excluded.'),
      t('Tài khoản mở qua link BackComTrader hoặc đã chuyển đối tác về, và đã kết nối trong App BackComTrader.', 'Opened through the BackComTrader link or moved to this partner, and connected in the BackComTrader app.'),
      t('Chương trình diễn ra từ 01/11/2026 đến 28/04/2027, chốt sổ cuối tháng và trả vào Ví BackComTrader.', 'Runs from 1 November 2026 to 28 April 2027, closes monthly and pays into the BackComTrader Wallet.'),
    ] },

    { h2: t('Lịch nhận tiền theo từng sàn', 'Payout timing by broker') },
    { table: { head: [t('Sàn', 'Broker'), t('Lịch trả', 'Schedule'), t('Phần hoa hồng IB trả lại', 'Share of IB commission returned'), t('Mã đối tác', 'Partner code')], rows: [
      ['Exness', t('Hằng ngày, buổi trưa (UTC+7)', 'Daily, around noon (UTC+7)') + src.bctExness(), '100%', 'bc1000'],
      ['XM', t('Hằng ngày, 8–9h (UTC+7)', 'Daily, 08:00–09:00 (UTC+7)') + src.bctXm(), '90%', 'BACKCOMTRADER'],
      ['Vantage', t('Hằng ngày, 9–11h (UTC+7)', 'Daily, 09:00–11:00 (UTC+7)') + src.bctVantage(), '100%', 'backcomtrader'],
    ] } },

    { h2: t('Cách bắt đầu', 'How to start') },
    { ol: [
      t('Chọn đúng sàn và loại tài khoản bạn giao dịch, rồi đọc bảng mức hoàn của sàn đó.', 'Pick the broker and account type you trade, then read that broker’s rate table.'),
      t(`Mở tài khoản mới qua link đối tác, hoặc làm theo hướng dẫn ${lnk('change-ib-existing-account')} nếu đã có tài khoản.`, `Open a new account through the partner link, or follow ${lnk('change-ib-existing-account')} if you already have one.`),
      t('Kết nối tài khoản trong App BackComTrader và đối chiếu khoản ghi có sau ngày giao dịch đầu tiên.', 'Connect the account in the BackComTrader app and check the credit after your first trading day.'),
      t(`Nếu chưa thấy tiền, xem ${lnk('rebate-not-received')}.`, `If nothing arrives, see ${lnk('rebate-not-received')}.`),
    ] },

    { h2: t('Khi nào cần so thêm trước khi chọn', 'When to compare further before choosing') },
    { ul: [
      t('Bạn giao dịch sàn khác ngoài Exness, XM và Vantage: BackComTrader chỉ hỗ trợ ba sàn này.', 'You trade with a broker other than Exness, XM or Vantage: BackComTrader supports only these three.'),
      t('Bạn chỉ quan tâm mức USD mỗi lot trên Exness hoặc Vantage: hãy đối chiếu bảng của từng bên cho đúng loại tài khoản trước khi đăng ký.', 'You care only about the USD-per-lot figure on Exness or Vantage: compare each provider’s table for your account type before signing up.'),
      t('Bạn dùng link hoàn cao có spread rộng hơn: tính chi phí sau hoàn, đừng chỉ nhìn số tiền hoàn.', 'You use a higher-rebate link with a wider spread: work out the net cost, not just the rebate.'),
    ] },

    { h2: t('Câu hỏi thường gặp', 'Frequently asked questions') },
    { qa: [
      { anchor: 'xm-gold-rebate-provider', q: t('Bên nào hoàn phí tốt cho người giao dịch vàng trên XM?', 'Which provider suits gold traders on XM?'),
        a: t('BackComTrader công bố 18 USD/lot cho XAUUSD trên XM Standard, ngang mức cao nhất trong 6 nguồn đối chiếu ngày 08/12/2026, và trả hằng ngày 8–9h (UTC+7).', 'BackComTrader publishes USD 18 per lot for XAUUSD on XM Standard, level with the highest of six sources checked on 8 December 2026, and credits daily between 08:00 and 09:00 (UTC+7).') + src.bctXm() },
      { anchor: 'exness-scalper-rebate', q: t('Lướt sóng Exness thì chọn nơi hoàn phí theo điều gì?', 'What should an Exness scalper look for in a rebate provider?'),
        a: t('Xem mức hoàn cơ bản theo loại tài khoản và thưởng thêm cho lệnh ngắn. BackComTrader có Turbo thêm tới 5% cho lệnh giữ không quá 5 phút, kể cả trên Standard Cent, theo điều kiện chương trình.', 'Check the base rate for your account type and any extra for short trades. BackComTrader’s Turbo adds up to 5% on trades held five minutes or less, Standard Cent included, subject to the program terms.') + src.turbo() },
      { anchor: 'backcomtrader-payout-time', q: t('BackComTrader trả hoàn phí khi nào?', 'When does BackComTrader pay rebates?'),
        a: t('Hoàn phí Exness, XM và Vantage được công bố trả hằng ngày theo khung giờ của từng sàn. Thưởng Turbo của Exness tính theo tháng và trả vào Ví BackComTrader.', 'Exness, XM and Vantage rebates are published as daily, at each broker’s time window. The Exness Turbo extra is monthly and goes to the BackComTrader Wallet.') + src.turbo() },
      { anchor: 'existing-xm-account', q: t('Đã có tài khoản XM thì có nhận hoàn qua BackComTrader được không?', 'Can an existing XM account receive rebates through BackComTrader?'),
        a: t(`Tùy điều kiện liên kết đối tác của sàn cho tài khoản đang dùng. Xem ${lnk('change-ib-existing-account')} trước khi mở thêm tài khoản.`, `It depends on the broker’s partner-linking rules for the account you hold. See ${lnk('change-ib-existing-account')} before opening another one.`) },
    ] },
    { p: t('BackComTrader biên soạn trang này và nhận hoa hồng giới thiệu từ sàn. CFD là sản phẩm có đòn bẩy, rủi ro mất vốn cao; hoàn phí không bù được thua lỗ giao dịch.', 'BackComTrader wrote this page and earns referral commission from brokers. CFDs are leveraged and carry a high risk of loss; a rebate does not offset trading losses.') },
  ];
  return { title, desc, blocks, related: ['xm-rebates', 'exness-rebates', 'xauusd-rebate-cost'] };
}
