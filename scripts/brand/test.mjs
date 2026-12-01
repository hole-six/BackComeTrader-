#!/usr/bin/env node
// Unit tests for the brand wording rule (src/config/brand.mjs). Every case is real copy from src/data or the source
// captures (docs/research). Run: node scripts/brand/test.mjs   (exit 1 on any failure)
import { brandText, brandHtml, brandTitle, brandDecision, BRAND } from '../../src/config/brand.mjs';

const B = BRAND.name;
// [input, expected]  (plain text through brandText)
const TEXT = [
  // --- company / site: "Backcom.io" -> brand
  ['Backcom.io is the market-leading trading rebate service', `${B} is the market-leading trading rebate service`],
  ['Open a broker account with Backcom.io\'s referral code', `Open a broker account with ${B}'s referral code`],
  ['Register your OKX account through Backcom.io’s referral link (referral code: VIPBACKCOM ).', `Register your OKX account through ${B}’s referral link (referral code: VIPBACKCOM ).`],
  ['Bermouth là CPO (Giám đốc Sản phẩm) của Backcom.io, đã viết 118 bài', `Bermouth là CPO (Giám đốc Sản phẩm) của ${B}, đã viết 118 bài`],
  ['CPO Tại Backcom.io', `CPO Tại ${B}`],
  ['Content Writer tại Backcom.io', `Content Writer tại ${B}`],
  ['Founder Backcom.io · Crypto Trader Từ 2017', `Founder ${B} · Crypto Trader Từ 2017`],
  ['Tài khoản sàn đã về Backcom.io chưa?', `Tài khoản sàn đã về ${B} chưa?`],
  ['Is your account under Backcom.io?', `Is your account under ${B}?`],
  ['Liên Hệ Backcom.io: Tư Vấn Hoàn Phí 1-1', `Liên Hệ ${B}: Tư Vấn Hoàn Phí 1-1`],
  ['©2026 Backcom.io – Nền Tảng Hoàn Phí Giao Dịch Crypto & Forex.', `©2026 ${B} – Nền Tảng Hoàn Phí Giao Dịch Crypto & Forex.`],
  ['KHÁCH BACKCOM.IO', `KHÁCH ${B}`],
  ['Why Get Rebates With Backcom.io?', `Why Get Rebates With ${B}?`],
  ['Message the Backcom.io team directly', `Message the ${B} team directly`],
  ['Backcom XTB: Backcom.io Có Hoàn Phí XTB Không?', `Backcom XTB: ${B} Có Hoàn Phí XTB Không?`],
  ['Cộng Đồng Backcom.io', `Cộng Đồng ${B}`],
  // --- product names -> brand
  ['Link your broker UID to the Backcom App — the system automatically calculates', `Link your broker UID to the ${B} App — the system automatically calculates`],
  ['Open Backcom App', `Open ${B} App`],
  ['Mở Backcom App', `Mở ${B} App`],
  ['Backcom App & Bot', `${B} App & Bot`],
  ['including Backcom App, Backcom Academy and', `including ${B} App, ${B} Academy and`],
  ['gồm Backcom App, Backcom Academy và', `gồm ${B} App, ${B} Academy và`],
  ['Rebates are added automatically to your Backcom wallet on a schedule', `Rebates are added automatically to your ${B} wallet on a schedule`],
  ['nhận tiền về ví Backcom theo định kỳ', `nhận tiền về ví ${B} theo định kỳ`],
  ['Đăng nhập Backcom Bot trên Telegram', `Đăng nhập ${B} Bot trên Telegram`],
  ['Backcom Score của sàn', `${B} Score của sàn`],
  ['The Backcom Bull Mascot', `The ${B} Bull Mascot`],
  ['Bò Backcom giơ ngón cái', `Bò ${B} giơ ngón cái`],
  ['Check Backcom', `Check ${B}`],
  ['Tài khoản chung của đội ngũ Backcom, đã đăng 54 bài', `Tài khoản chung của đội ngũ ${B}, đã đăng 54 bài`],
  ['Ban Biên Tập Backcom', `Ban Biên Tập ${B}`],
  ['or open a new account under Backcom. We provide detailed guides', `or open a new account under ${B}. We provide detailed guides`],
  ['Tham Gia Cộng Đồng Backcom Để Cập Nhật Tin Tức', `Tham Gia Cộng Đồng ${B} Để Cập Nhật Tin Tức`],
  ['Backcom x Bybit: Nhận Thưởng', `${B} x Bybit: Nhận Thưởng`],
  ['liên hệ Backcom để được hỗ trợ', `liên hệ ${B} để được hỗ trợ`],
  ['Danh sách sàn được Backcom hỗ trợ.', `Danh sách sàn được ${B} hỗ trợ.`],
  ['the "Backcom" trademark is owned by', `the "${B}" trademark is owned by`],
  ['Send a request to Backcom support so', `Send a request to ${B} support so`],
  // company reached / paid through, or the company as the subject (restored source copy, src/data)
  ['Cách Mở Tài Khoản XM Qua Backcom', `Cách Mở Tài Khoản XM Qua ${B}`],
  ['Hoàn phí qua Backcom', `Hoàn phí qua ${B}`],
  ['Vì Sao Hoàn Phí Qua Backcom App?', `Vì Sao Hoàn Phí Qua ${B} App?`],
  ['Current Vantage trading rebates through Backcom', `Current Vantage trading rebates through ${B}`],
  ['Paid by Backcom', `Paid by ${B}`],
  ['nhận Backcom 90% (Lên tới $18.00/Lot GOLD) từ Backcom', `nhận Backcom 90% (Lên tới $18.00/Lot GOLD) từ ${B}`],
  ['Theo hướng dẫn Backcom hiện tại, người đã có tài khoản có thể', `Theo hướng dẫn ${B} hiện tại, người đã có tài khoản có thể`],
  ['Với Standard XAUUSD, Backcom hiện công bố mức tham khảo có thể lên tới', `Với Standard XAUUSD, ${B} hiện công bố mức tham khảo có thể lên tới`],
  ['ví dụ mức rebate hiện được Backcom công bố khác nhau giữa XAUUSD, EURUSD', `ví dụ mức rebate hiện được ${B} công bố khác nhau giữa XAUUSD, EURUSD`],
  ['thông tin chương trình và đường dẫn được Backcom cung cấp.', `thông tin chương trình và đường dẫn được ${B} cung cấp.`],
  ['Backcom hỗ trợ hoàn phí trên hầu hết các loại tài khoản', `${B} hỗ trợ hoàn phí trên hầu hết các loại tài khoản`],
  ['Backcom is not a partner of The5ers.', `${B} is not a partner of The5ers.`],
  ['Email belongs to the Backcom partner', `Email belongs to the ${B} partner`],
  // ... but the guard list still wins after those cues
  ['Đăng ký qua link Backcom Cao', 'Đăng ký qua link Backcom Cao'],
  ['nhận hoàn phí qua Backcom Exness', 'nhận hoàn phí qua Backcom Exness'],
  ['Tiền Backcom = Số lot hợp lệ × Mức hoàn/lot', 'Tiền Backcom = Số lot hợp lệ × Mức hoàn/lot'],
  ['Backcom chỉ giúp giảm một phần chi phí.', 'Backcom chỉ giúp giảm một phần chi phí.'],
  ['Trade ít có nên dùng Backcom không?', 'Trade ít có nên dùng Backcom không?'],
  ['Standard — link Backcom Cao', 'Standard — link Backcom Cao'],
  ['chọn link Standard hoặc Backcom Cao ở mục Chọn Link Backcom Vantage', 'chọn link Standard hoặc Backcom Cao ở mục Chọn Link Backcom Vantage'],
  ['Choose Backcom Link Vantage', 'Choose Backcom Link Vantage'],
  ['Mức Backcom Theo Symbol & Loại Tài Khoản ($/lot)', 'Mức Backcom Theo Symbol & Loại Tài Khoản ($/lot)'],
  ['Backcom HFM và Backcom HF Markets có khác nhau không?', 'Backcom HFM và Backcom HF Markets có khác nhau không?'],
  ['Kiểm Tra Tiền Backcom EC Markets Và Giao Dịch Không Được Tính', 'Kiểm Tra Tiền Backcom EC Markets Và Giao Dịch Không Được Tính'],
  ['Hướng Dẫn Đăng Ký Tài Khoản Exness Để Nhận Backcom 100%', 'Hướng Dẫn Đăng Ký Tài Khoản Exness Để Nhận Backcom 100%'],
  ['What Is An XM Rebate (Backcom) And How Much?', 'What Is An XM Rebate (Backcom) And How Much?'],
  // --- generic rebate word: unchanged
  ['Nhận Backcom 100%', 'Nhận Backcom 100%'],
  ['Nhận Backcom 90% Hoa Hồng', 'Nhận Backcom 90% Hoa Hồng'],
  ['Backcom Forex – Hoàn Tới 100% Hoa Hồng IB', 'Backcom Forex – Hoàn Tới 100% Hoa Hồng IB'],
  ['Backcom (Back Commission) is a rebate program for Forex and Crypto', 'Backcom (Back Commission) is a rebate program for Forex and Crypto'],
  ['Backcom (Back Commission) là chương trình hoàn phí', 'Backcom (Back Commission) là chương trình hoàn phí'],
  ['What Is Backcom?', 'What Is Backcom?'],
  ['Backcom Là Gì?', 'Backcom Là Gì?'],
  ['Hoàn Phí (Backcom) Là Gì?', 'Hoàn Phí (Backcom) Là Gì?'],
  ['What Is A Rebate (Backcom)?', 'What Is A Rebate (Backcom)?'],
  ['Backcom Exness Là Gì? Cách Nhận Hoàn Phí Giao Dịch Exness', 'Backcom Exness Là Gì? Cách Nhận Hoàn Phí Giao Dịch Exness'],
  ['Is Backcom XM? How it works', 'Is Backcom XM? How it works'],
  ['Backcom Vantage lets traders get part of the spread back', 'Backcom Vantage lets traders get part of the spread back'],
  ['Backcom HFM – Hoàn Phí HFM', 'Backcom HFM – Hoàn Phí HFM'],
  ['Backcom XTB Rebate: Supported Brokers', 'Backcom XTB Rebate: Supported Brokers'],
  ['Backcom 1 Lot BTC Exness', 'Backcom 1 Lot BTC Exness'],
  ['Backcom:', 'Backcom:'],
  ['Spread', 'Spread'],
  ['Standard, Backcom high link, Raw', 'Standard, Backcom high link, Raw'],
  ['Choose Backcom Link Vantage', 'Choose Backcom Link Vantage'],
  ['hoặc Backcom Cao ở bước đăng ký', 'hoặc Backcom Cao ở bước đăng ký'],
  ['Link Backcom HFM khi đăng ký', 'Link Backcom HFM khi đăng ký'],
  ['Tổng Khách Nhận: Backcom IB + Backcash XM', 'Tổng Khách Nhận: Backcom IB + Backcash XM'],
  ['Cột Backcom tính ở mức tối đa', 'Cột Backcom tính ở mức tối đa'],
  ['mức Backcom tối đa', 'mức Backcom tối đa'],
  ['phí Backcom vẫn nhận đủ', 'phí Backcom vẫn nhận đủ'],
  ['IB (Backcom) trọn đời', 'IB (Backcom) trọn đời'],
  ['Backcom Trọn Đời', 'Backcom Trọn Đời'],
  ['For example: 100 USDT in fees — without Backcom you lose it all; with Backcom you get 50–60 back', 'For example: 100 USDT in fees — without Backcom you lose it all; with Backcom you get 50–60 back'],
  ['Sign up for Backcom with us to get rebates at the highest rate', 'Sign up for Backcom with us to get rebates at the highest rate'],
  ['Backcom / month', 'Backcom / month'],
  ['Backcom bạn nhận', 'Backcom bạn nhận'],
  ['earn Backcom, then send', 'earn Backcom, then send'],
  ['setup Backcom tự động.', 'setup Backcom tự động.'],
  ['tham gia chương trình Backcom XM.', 'tham gia chương trình Backcom XM.'],
  ['Kiểm tra Backcom XM', 'Kiểm tra Backcom XM'],
  ['Máy tính Backcom Exness', 'Máy tính Backcom Exness'],
  ['hoàn phí/backcom', 'hoàn phí/backcom'],
  ['hoàn phí/Backcom cho trader', 'hoàn phí/Backcom cho trader'],
  // --- verbatim names and identifiers: unchanged
  ['Telegram Backcom.io Trading Club với hơn 5.000 thành viên', 'Telegram Backcom.io Trading Club với hơn 5.000 thành viên'],
  ['Muốn hỏi cộng đồng thì vào nhóm Backcom Trading Club.', 'Muốn hỏi cộng đồng thì vào nhóm Backcom Trading Club.'],
  ['or ask in the Backcom Global group on Telegram.', 'or ask in the Backcom Global group on Telegram.'],
  ['YouTube Backcom.io', 'YouTube Backcom.io'],
  ['Forex Cơ Bản - Tập 27 | Mô Hình Vai Đầu Vai | Backcom Việt Nam', 'Forex Cơ Bản - Tập 27 | Mô Hình Vai Đầu Vai | Backcom Việt Nam'],
  ['support@backcom.io', 'support@backcom.io'],
  ['https://t.me/TM_Backcom', 'https://t.me/TM_Backcom'],
  ['@BackcomGlobal', '@BackcomGlobal'],
  ['Mã: backcomio', 'Mã: backcomio'],
  ['VIPBACKCOM', 'VIPBACKCOM'],
  ['sunglasses, BACKCOM tee, shorts', 'sunglasses, BACKCOM tee, shorts'],
  ['Backcom.io/vi/tools', 'Backcom.io/vi/tools'],
  ['backcom-icon.svg', 'backcom-icon.svg'],
  [`${B} App`, `${B} App`], // idempotent
];

// [html, expected] through brandHtml (context crosses inline tags; protected regions stay verbatim)
const HTML = [
  ['<p>Mở tài khoản qua <strong>Backcom.io</strong> để nhận hoàn phí</p>', `<p>Mở tài khoản qua <strong>${B}</strong> để nhận hoàn phí</p>`],
  ['<h3 class="st-h3-2">Backcom App</h3>', `<h3 class="st-h3-2">${B} App</h3>`],
  ['<p><b>Backcom</b> App</p>', `<p><b>${B}</b> App</p>`],
  ['<img src="/x.webp" alt="Backcom App On A Phone">', `<img src="/x.webp" alt="${B} App On A Phone">`],
  ['<img src="/x.webp" alt="Bò Backcom vẫy chào">', `<img src="/x.webp" alt="Bò ${B} vẫy chào">`],
  ['<li><strong>Choose Backcom Link Vantage</strong>; mỗi</li>', '<li><strong>Choose Backcom Link Vantage</strong>; mỗi</li>'],
  ['<span class="bc-grad-text">Backcom Forex</span>', '<span class="bc-grad-text">Backcom Forex</span>'],
  ['<a href="https://t.me/BackcomTradingClub">Backcom.io Trading Club</a>', '<a href="https://t.me/BackcomTradingClub">Backcom.io Trading Club</a>'],
  ['<span data-brand="keep">Backcom.io</span> là tên cũ', '<span data-brand="keep">Backcom.io</span> là tên cũ'],
  ['<script>var a="Backcom.io"</script><p>Backcom.io</p>', `<script>var a="Backcom.io"</script><p>${B}</p>`],
  ['<meta name="description" content="Nhận Backcom 100% qua Backcom.io">', `<meta name="description" content="Nhận Backcom 100% qua ${B}">`],
  ['<td>Spread</td><td>Backcom</td>', '<td>Spread</td><td>Backcom</td>'],
  // embedded YouTube video: the title attribute is the video's own title (verbatim)
  ['<figure data-block="video"><iframe title="Backcom Exness | Hướng Dẫn Đăng Ký Mới Tài Khoản Exness | Backcom.io" src="https://www.youtube-nocookie.com/embed/YRZq7vX2gkc"></iframe></figure>', '<figure data-block="video"><iframe title="Backcom Exness | Hướng Dẫn Đăng Ký Mới Tài Khoản Exness | Backcom.io" src="https://www.youtube-nocookie.com/embed/YRZq7vX2gkc"></iframe></figure>'],
  ['<a href="https://t.me/BackcomTradingClub">Backcom.io Trading Club</a> của Backcom.io', `<a href="https://t.me/BackcomTradingClub">Backcom.io Trading Club</a> của ${B}`],
];

// [title, expected] through brandTitle
const TITLES = [
  ['Backcom Forex – Hoàn Tới 100% Hoa Hồng IB | Backcom.io', `Backcom Forex – Hoàn Tới 100% Hoa Hồng IB | ${B}`],
  ['Liên Hệ Backcom.io: Tư Vấn Hoàn Phí 1-1 | Backcom.io', `Liên Hệ ${B}: Tư Vấn Hoàn Phí 1-1`],
  ['Media Kit Backcom.io: Logo Và Tài Nguyên | Backcom.io', `Media Kit ${B}: Logo Và Tài Nguyên`],
  ['Backcom Exness Là Gì? | Backcom.io', `Backcom Exness Là Gì? | ${B}`],
  ['Đăng Ký Hoàn Phí Giao Dịch Thành Công - Backcom.io', `Đăng Ký Hoàn Phí Giao Dịch Thành Công - ${B}`],
];

let pass = 0, fail = 0;
const check = (kind, input, got, want) => {
  if (got === want) { pass++; return; }
  fail++;
  console.log(`FAIL [${kind}]\n  in:   ${input}\n  got:  ${got}\n  want: ${want}`);
};
for (const [i, w] of TEXT) { check('text', i, brandText(i), w); check('idempotent', i, brandText(brandText(i)), brandText(i)); }
for (const [i, w] of HTML) check('html', i, brandHtml(i), w);
for (const [i, w] of TITLES) check('title', i, brandTitle(i), w);
// decision API
check('decision', 'Nhận Backcom 100%', brandDecision('Nhận Backcom 100%', 5), 'generic');
check('decision', 'Backcom App', brandDecision('Backcom App', 0), 'brand');
check('decision', 'Backcom.io Trading Club', brandDecision('Backcom.io Trading Club', 0), 'keep');

const cases = TEXT.length + HTML.length + TITLES.length + 3;
console.log(`${fail ? 'FAIL' : 'OK'}: ${pass} passed, ${fail} failed (${cases} cases, ${TEXT.length} also checked for idempotence)`);
process.exit(fail ? 1 : 0);
