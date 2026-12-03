// BackComTrader /app — Trade quỹ (trading with prop-firm / fund capital): /app/trade-quy, /vi/app/trade-quy (same slug in
// both languages, like every app route). Bot EA group, sidebar child 3 (src/pages/app/_shell.mjs NAV_GROUPS).
// Honest framing (owner rule): BackComTrader is not a fund and names no firm or price; it guides, gives a rules checklist
// and risk management, and helps use its EA / indicators within a firm's rules. Request: POST /api/consult, source
// "trade-quy" (Admin → Đăng Ký Tư Vấn).
import { both } from './_shell.mjs';
import { hero, features, steps, checklist, faq, risk, leadForm, contactFields, servicePage, FORM_STRINGS } from './_services.mjs';

const S = {
  vi: {
    title: 'Trade quỹ',
    description: 'Giao dịch bằng vốn của quỹ (prop firm): vượt vòng đánh giá, giao dịch vốn quỹ và chia lợi nhuận. BackComTrader hướng dẫn quy tắc và quản trị rủi ro.',
    eyebrow: 'Bot EA · Trade quỹ',
    h1a: 'Giao dịch bằng', h1b: 'vốn của quỹ',
    lead: 'Vượt qua vòng đánh giá của một quỹ (prop firm), sau đó giao dịch tài khoản vốn do quỹ cấp và nhận phần lợi nhuận theo tỷ lệ chia của quỹ. BackComTrader đồng hành cùng bạn từ lúc chọn quỹ, luyện quy tắc tới khi thi đánh giá.',
    points: ['Hiểu rõ quy tắc trước khi trả phí đánh giá', 'Kế hoạch quản trị rủi ro theo giới hạn sụt giảm của quỹ', 'Dùng EA và chỉ báo của BackComTrader trong khuôn khổ quy tắc'],
    ctaForm: 'Đăng ký tư vấn', ctaTg: 'Hỏi nhanh qua Telegram', trackId: 'trade_quy',
    howTitle: 'Trade quỹ hoạt động thế nào?', howSub: 'Mô hình chung của phần lớn quỹ; chi tiết khác nhau theo từng quỹ, hãy luôn đọc điều khoản của quỹ bạn chọn.',
    how: [
      { img: 'bc-ic-license', t: '1. Vòng đánh giá', d: 'Bạn trả phí để thi trên một tài khoản đánh giá: đạt mục tiêu lợi nhuận mà không vượt giới hạn sụt giảm theo ngày và tổng.' },
      { img: 'bc-ic-trophy', t: '2. Tài khoản vốn quỹ', d: 'Đạt yêu cầu, bạn được cấp tài khoản giao dịch với vốn của quỹ và tiếp tục phải tuân thủ toàn bộ quy tắc.' },
      { img: 'bc-ic-percent', t: '3. Chia lợi nhuận', d: 'Lợi nhuận được chia theo tỷ lệ quỹ quy định và trả theo chu kỳ của quỹ. Vi phạm quy tắc có thể mất tài khoản.' },
    ],
    supTitle: 'BackComTrader hỗ trợ bạn', supSub: 'Chúng tôi không phải là quỹ và không cấp vốn; chúng tôi giúp bạn chuẩn bị để thi và giữ tài khoản.',
    sup: [
      { img: 'bc-ic-academy', t: 'Hướng dẫn chọn quỹ', d: 'Cách đọc điều khoản: mục tiêu, giới hạn sụt giảm, phí, chu kỳ chi trả, sản phẩm và nền tảng được phép.' },
      { img: 'bc-ic-transparency', t: 'Checklist quy tắc', d: 'Danh sách quy tắc cần kiểm tra trước và trong khi thi để không bị loại vì lỗi kỹ thuật.' },
      { img: 'bc-ic-risk', t: 'Quản trị rủi ro', d: 'Tính khối lượng theo % rủi ro mỗi lệnh, giới hạn lỗ trong ngày và nhật ký giao dịch.' },
      { img: 'bc-ic-ea-bot', t: 'EA & chỉ báo đúng luật', d: 'Dùng EA và chỉ báo của BackComTrader khi quỹ cho phép, với thông số phù hợp giới hạn của quỹ.' },
      { img: 'bc-ic-rebate', t: 'Hoàn phí khi áp dụng', d: 'Tài khoản tại sàn đối tác (Exness, XM, Vantage) bạn dùng để luyện tập vẫn nhận hoàn phí; tài khoản quỹ thường không thuộc diện này.' },
      { img: 'bc-ic-support', t: 'Đồng hành qua Telegram', d: 'Hỏi đáp trong quá trình luyện tập và thi đánh giá cùng đội ngũ BackComTrader.' },
    ],
    rulesTitle: 'Checklist quy tắc cần kiểm tra', rulesSub: 'Đọc kỹ từng mục trong điều khoản của quỹ trước khi trả phí.',
    rules: [
      { t: 'Giới hạn sụt giảm theo ngày', d: 'Tính theo số dư hay vốn (equity), mốc thời gian reset mỗi ngày.' },
      { t: 'Giới hạn sụt giảm tổng', d: 'Cố định theo vốn ban đầu hay dịch chuyển theo đỉnh tài khoản (trailing).' },
      { t: 'Mục tiêu lợi nhuận & số ngày giao dịch tối thiểu', d: 'Mục tiêu của từng giai đoạn và số ngày phải có lệnh.' },
      { t: 'Giao dịch khi có tin', d: 'Có cấm mở / đóng lệnh quanh tin kinh tế quan trọng hay không.' },
      { t: 'Giữ lệnh qua đêm, cuối tuần', d: 'Có được giữ lệnh qua phiên, qua cuối tuần trên loại tài khoản của bạn.' },
      { t: 'EA, copy trade, khối lượng tối đa', d: 'Quỹ có cho phép EA, sao chép lệnh, và giới hạn khối lượng mỗi lệnh hay không.' },
    ],
    rulesNote: 'Quy tắc thay đổi theo từng quỹ và từng thời điểm; điều khoản chính thức của quỹ luôn là căn cứ cuối cùng.',
    stepsTitle: 'Lộ trình cùng BackComTrader', stepsSub: 'Từ đăng ký tư vấn tới vòng đánh giá.',
    steps: [
      { t: 'Gửi đăng ký', d: 'Cho chúng tôi biết kinh nghiệm và quy mô tài khoản bạn quan tâm.' },
      { t: 'Trao đổi mục tiêu', d: 'Đánh giá cách giao dịch hiện tại và mức rủi ro phù hợp với bạn.' },
      { t: 'Chọn quỹ & quy mô tài khoản', d: 'Đối chiếu quy tắc của các quỹ với phong cách giao dịch của bạn; bạn tự quyết định quỹ.' },
      { t: 'Luyện tập theo quy tắc', d: 'Giao dịch thử trên tài khoản demo với đúng giới hạn của quỹ trước khi trả phí.' },
      { t: 'Thi vòng đánh giá', d: 'Theo dõi giới hạn mỗi ngày bằng checklist và nhật ký giao dịch.' },
    ],
    faqTitle: 'Câu hỏi thường gặp',
    faq: [
      ['Trade quỹ là gì?', 'Là giao dịch bằng vốn của một công ty quỹ (prop firm). Bạn chứng minh năng lực qua vòng đánh giá có phí; đạt yêu cầu, bạn giao dịch tài khoản do quỹ cấp và nhận phần lợi nhuận theo tỷ lệ chia của quỹ.'],
      ['BackComTrader có cấp vốn cho tôi không?', 'Không. BackComTrader không phải là quỹ, không cấp vốn và không thu phí đánh giá. Chúng tôi hướng dẫn, cung cấp checklist quy tắc, kế hoạch quản trị rủi ro và hỗ trợ dùng công cụ của BackComTrader.'],
      ['Tôi mới giao dịch, có nên thi quỹ ngay?', 'Không nên vội. Phí đánh giá thường không được hoàn lại nếu bạn trượt. Hãy luyện tập trên tài khoản demo với đúng quy tắc của quỹ tới khi giữ được kỷ luật ổn định.'],
      ['Có dùng EA khi thi quỹ được không?', 'Tùy quỹ. Nhiều quỹ giới hạn hoặc cấm một số loại EA, sao chép lệnh hay giao dịch tần suất cao. Kiểm tra điều khoản trước; chúng tôi giúp bạn cấu hình EA để không vượt giới hạn sụt giảm.'],
      ['Tôi có nhận hoàn phí trên tài khoản quỹ không?', 'Thường là không, vì tài khoản quỹ do quỹ cấp. Hoàn phí của BackComTrader áp dụng cho tài khoản bạn mở tại sàn đối tác (Exness, XM, Vantage) qua link của chúng tôi.'],
      ['Nếu tôi thua lỗ trên tài khoản quỹ thì sao?', 'Khi chạm giới hạn sụt giảm, tài khoản thường bị đóng và bạn mất phí đã trả. Mỗi quỹ có chính sách riêng về tài khoản mô phỏng hay tài khoản thực, cách chi trả và thi lại; hãy đọc kỹ điều khoản.'],
    ],
    formTitle: 'Đăng ký tư vấn trade quỹ', formSub: 'Để lại thông tin, chúng tôi liên hệ trao đổi lộ trình phù hợp với bạn.',
    fExp: 'Kinh nghiệm giao dịch', fSize: 'Quy mô tài khoản quan tâm', fNote: 'Ghi chú', fNotePh: 'Phong cách giao dịch, sản phẩm hay giao dịch, đã từng thi quỹ chưa…',
    exp: [['new', 'Mới bắt đầu (dưới 1 năm)'], ['1-3y', '1–3 năm'], ['3y+', 'Trên 3 năm'], ['tried', 'Đã từng thi quỹ']],
    size: [['lt10k', 'Dưới 10.000 USD'], ['10-25k', '10.000–25.000 USD'], ['50k', 'Khoảng 50.000 USD'], ['100k', 'Khoảng 100.000 USD'], ['gt100k', 'Trên 100.000 USD'], ['unsure', 'Chưa rõ, cần tư vấn']],
    risk: 'Cảnh báo rủi ro: giao dịch CFD có đòn bẩy và rủi ro mất vốn cao. Phần lớn người tham gia không vượt qua vòng đánh giá và phí đánh giá thường không được hoàn lại. BackComTrader không phải là quỹ, không cấp vốn, không đảm bảo bạn vượt qua vòng đánh giá hay có lợi nhuận. Nội dung này chỉ nhằm mục đích thông tin, không phải lời khuyên đầu tư.',
  },
  en: {
    title: 'Funded trading',
    description: 'Trade with a prop firm\'s capital: pass an evaluation, trade the firm\'s account and share the profit. BackComTrader helps with the rules and risk management.',
    eyebrow: 'Bot EA · Funded trading',
    h1a: 'Trade with', h1b: 'a firm\'s capital',
    lead: 'Pass a prop firm\'s evaluation, then trade an account funded by the firm and keep a share of the profit under the firm\'s split. BackComTrader supports you from choosing a firm and practising the rules to taking the evaluation.',
    points: ['Understand the rules before you pay for an evaluation', 'A risk plan built around the firm\'s drawdown limits', 'Use BackComTrader EAs and indicators within the rules'],
    ctaForm: 'Request a consultation', ctaTg: 'Ask us on Telegram', trackId: 'trade_quy',
    howTitle: 'How funded trading works', howSub: 'The common model at most firms; details differ by firm, so always read the terms of the firm you choose.',
    how: [
      { img: 'bc-ic-license', t: '1. Evaluation', d: 'You pay a fee to trade an evaluation account: reach the profit target without breaking the daily and overall drawdown limits.' },
      { img: 'bc-ic-trophy', t: '2. Funded account', d: 'Pass and you get a trading account with the firm\'s capital, where all the rules still apply.' },
      { img: 'bc-ic-percent', t: '3. Profit split', d: 'Profit is shared at the firm\'s split and paid on the firm\'s schedule. Breaking a rule can cost you the account.' },
    ],
    supTitle: 'How BackComTrader supports you', supSub: 'We are not a fund and provide no capital; we help you prepare for the evaluation and keep the account.',
    sup: [
      { img: 'bc-ic-academy', t: 'Choosing a firm', d: 'How to read the terms: targets, drawdown limits, fees, payout cycle, allowed instruments and platforms.' },
      { img: 'bc-ic-transparency', t: 'Rules checklist', d: 'A list of rules to check before and during the evaluation so you are not disqualified on a technicality.' },
      { img: 'bc-ic-risk', t: 'Risk management', d: 'Position size from a % risk per trade, a daily loss cap and a trading journal.' },
      { img: 'bc-ic-ea-bot', t: 'EAs & indicators within the rules', d: 'Use BackComTrader EAs and indicators where the firm allows them, with settings that respect its limits.' },
      { img: 'bc-ic-rebate', t: 'Rebates where they apply', d: 'Practice accounts at our partner brokers (Exness, XM, Vantage) still earn rebates; funded accounts usually do not.' },
      { img: 'bc-ic-support', t: 'Support on Telegram', d: 'Ask the BackComTrader team while you practise and during the evaluation.' },
    ],
    rulesTitle: 'Rules checklist', rulesSub: 'Read every item in the firm\'s terms before you pay.',
    rules: [
      { t: 'Daily drawdown limit', d: 'Measured on balance or equity, and when the day resets.' },
      { t: 'Overall drawdown limit', d: 'Fixed on the starting balance or trailing the account high.' },
      { t: 'Profit target & minimum trading days', d: 'The target of each phase and how many days must have trades.' },
      { t: 'News trading', d: 'Whether opening / closing trades around major economic releases is restricted.' },
      { t: 'Overnight & weekend holding', d: 'Whether positions may be held overnight or over the weekend on your account type.' },
      { t: 'EAs, copy trading, maximum size', d: 'Whether EAs and trade copying are allowed, and any per-trade size limit.' },
    ],
    rulesNote: 'Rules differ between firms and change over time; the firm\'s official terms always prevail.',
    stepsTitle: 'Your path with BackComTrader', stepsSub: 'From consultation to the evaluation.',
    steps: [
      { t: 'Send the form', d: 'Tell us your experience and the account size you are interested in.' },
      { t: 'Talk through your goals', d: 'We look at how you trade today and the level of risk that suits you.' },
      { t: 'Pick a firm & account size', d: 'Compare firms\' rules with your trading style; the choice of firm is yours.' },
      { t: 'Practise under the rules', d: 'Trade a demo account with the firm\'s exact limits before paying any fee.' },
      { t: 'Take the evaluation', d: 'Track the limits every day with the checklist and a trading journal.' },
    ],
    faqTitle: 'Frequently asked questions',
    faq: [
      ['What is funded trading?', 'Trading with a proprietary trading firm\'s capital. You prove yourself in a paid evaluation; if you pass, you trade an account provided by the firm and keep a share of the profit under its split.'],
      ['Does BackComTrader fund me?', 'No. BackComTrader is not a fund, provides no capital and charges no evaluation fee. We give guidance, a rules checklist, a risk plan and help with BackComTrader tools.'],
      ['I am new to trading. Should I take an evaluation now?', 'Do not rush. Evaluation fees are usually not refunded if you fail. Practise on a demo account under the firm\'s exact rules until your discipline is consistent.'],
      ['Can I use an EA during an evaluation?', 'It depends on the firm. Many restrict or ban some EAs, trade copying or high-frequency trading. Check the terms first; we help you set up the EA so it stays within the drawdown limits.'],
      ['Do I earn rebates on a funded account?', 'Usually not, because the firm provides the account. BackComTrader rebates apply to accounts you open at our partner brokers (Exness, XM, Vantage) through our link.'],
      ['What happens if I lose on a funded account?', 'If you hit a drawdown limit the account is usually closed and you lose the fee you paid. Each firm has its own policy on simulated or live accounts, payouts and retakes; read the terms carefully.'],
    ],
    formTitle: 'Funded trading consultation', formSub: 'Leave your details and we will talk you through a path that suits you.',
    fExp: 'Trading experience', fSize: 'Account size of interest', fNote: 'Note', fNotePh: 'Your trading style, instruments, whether you have taken an evaluation before…',
    exp: [['new', 'Beginner (under 1 year)'], ['1-3y', '1–3 years'], ['3y+', 'Over 3 years'], ['tried', 'Taken an evaluation before']],
    size: [['lt10k', 'Under USD 10,000'], ['10-25k', 'USD 10,000–25,000'], ['50k', 'Around USD 50,000'], ['100k', 'Around USD 100,000'], ['gt100k', 'Over USD 100,000'], ['unsure', 'Not sure, need advice']],
    risk: 'Risk warning: CFD trading is leveraged and carries a high risk of losing money. Most participants do not pass the evaluation and evaluation fees are usually not refunded. BackComTrader is not a fund, provides no capital and does not guarantee that you pass an evaluation or make a profit. This content is for information only and is not investment advice.',
  },
};

function body(lang) {
  const s = S[lang];
  const fields = [
    ...contactFields(lang),
    { name: 'experience', label: s.fExp, type: 'select', required: true, note: s.fExp, options: s.exp },
    { name: 'size', label: s.fSize, type: 'select', note: s.fSize, options: s.size },
    { name: 'note', label: s.fNote, type: 'textarea', note: s.fNote, placeholder: s.fNotePh, wide: true },
  ];
  return [
    hero(s),
    features('sv-how-h', s.howTitle, s.howSub, s.how, 'is-three'),
    risk(s.risk, true),
    features('sv-sup-h', s.supTitle, s.supSub, s.sup, 'is-offer'),
    checklist('sv-rules-h', s.rulesTitle, s.rulesSub, s.rules, s.rulesNote),
    steps('sv-steps-h', s.stepsTitle, s.stepsSub, s.steps),
    faq('sv-faq-h', s.faqTitle, s.faq),
    leadForm({ ...FORM_STRINGS[lang], formTitle: s.formTitle, formSub: s.formSub }, 'trade-quy', fields),
  ].join('\n');
}

export default async (ctx) => both((lang) => servicePage(ctx, lang, {
  path: '/trade-quy', title: S[lang].title, description: S[lang].description, body: body(lang), strings: FORM_STRINGS[lang],
}));
