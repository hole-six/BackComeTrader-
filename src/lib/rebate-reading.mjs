import { BACKCOM_EXPLAINER, REBATE_GUIDE_SECTIONS, geoGuideUrl } from '../config/geo-hub.mjs';

const TOPICS = [
  ['change-ib-existing-account', 3, 'Kiểm tra tài khoản cũ trước khi đổi IB', 'Check an existing account before changing IB'],
  ['rebate-not-received', 0, 'Đối soát lệnh và kỳ trả khi chưa thấy tiền hoàn', 'Match a missing rebate to the trade and payout cycle'],
  ['xauusd-rebate-cost', 0, 'So chi phí XAUUSD theo cùng số ounce', 'Compare XAUUSD costs using the same number of ounces'],
  ['eurusd-rebate-cost', 0, 'Quy đổi spread EURUSD từ pip sang USD', 'Convert the EURUSD spread from pips to dollars'],
];

export function rebateReadingLinks(lang) {
  const en = lang === 'en';
  return [
    [BACKCOM_EXPLAINER[lang], en ? 'What a rebate covers and how it is calculated' : 'Backcom là gì và tính tiền hoàn thế nào?'],
    ...TOPICS.map(([guide, first, vi, english]) => [
      geoGuideUrl(lang, guide, REBATE_GUIDE_SECTIONS[guide][first]), en ? english : vi,
    ]),
    [geoGuideUrl(lang, 'methodology'), en ? 'How we compare rebates and verify sources' : 'Cách đối chiếu mức hoàn và nguồn'],
    [`/${lang}/risk-disclaimer`, en ? 'Trading risks and our affiliate relationship' : 'Rủi ro giao dịch và quan hệ đối tác'],
  ];
}

export function rebateReadingSection(lang) {
  const en = lang === 'en';
  const title = en ? 'Forex rebate guides by question' : 'Hướng dẫn hoàn phí Forex theo câu hỏi';
  const links = rebateReadingLinks(lang).map(([url, label]) => `<li><a href="${url}">${label}</a></li>`).join('');
  return `<section id="rebate-guides" aria-labelledby="rebate-guides-title">
    <h2 id="rebate-guides-title">${title}</h2><ul>${links}</ul>
  </section>`;
}
