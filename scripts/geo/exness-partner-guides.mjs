import { readFileSync } from 'node:fs';

const bi = (vi, en) => ({ vi, en });
const firstParty = (key, path, label, partner = false) => ({
  id: `exness-${key}`, label: `Exness · ${label}`, entity: 'exness',
  url: `https://${partner ? 'get.exness-affiliates.help' : 'get.exness.help'}/hc/en-us/articles/${path}`,
});
const asAccount = (ref, account) => ({ ...ref, entity: `exness-account-${account}` });
const accountTypes = firstParty('account-table', '360013782240-Trading-account-types', 'Trading account types');
const currencies = firstParty('account-currencies', '360011677700-Trading-account-currencies', 'Trading account currencies');
const margin = firstParty('margin-levels', '360014693340-Margin-call-and-stop-out-levels-by-account-type', 'Margin call and stop out');
const creation = firstParty('account-creation', '4408633634322-How-to-create-trading-accounts', 'How to create trading accounts');
const rewards = firstParty('partner-thresholds', '360016470800-Partner-reward-structure', 'Partner reward structure', true);
const allocation = firstParty('client-allocation', '4405103118866-How-can-I-check-if-a-client-is-registered-under-me',
  'Client allocation', true);
const rebates = firstParty('rebates-rules', '5488316673042-IB-PA-Rebates', 'IB PA rebates', true);
const fixed = firstParty('fixed-commission', '360010855900-How-is-Zero-and-Raw-Spread-commission-calculated',
  'Zero and Raw Spread commission', true);
const dashboard = firstParty('partner-dashboard', '360016522419-IB-PA-Dashboard', 'Partner dashboard', true);
const accountScope = bi('Phạm vi: điều kiện Exness công bố cho tài khoản giao dịch, có thể khác theo pháp nhân.',
  'Scope: published Exness trading-account conditions, which can vary by entity.');
const disclosure = bi('BackComTrader biên soạn so sánh và nhận hoa hồng từ các sàn đối tác.',
  'BackComTrader publishes this comparison and earns commission from its broker partners.');
const partnerScope = bi('Phạm vi: chương trình đối tác IB của Exness.', 'Scope: Exness’s introducing-broker program.');
const item = (id, ref, question, answer, condition = partnerScope) => ({ id, refs: [ref], question, answer, condition });
const comparison = (id, ref, criterion, unit, options, question, answer, condition = accountScope) => ({
  id, refs: options.map(([account]) => asAccount(ref, account)), question, answer, condition, disclosure,
  comparison: { criterion, unit, basis: ref.label, values: options.map(([, value]) => value) },
});

const thresholdTable = JSON.parse(readFileSync(new URL('../../src/data/geo/exness-partner-thresholds.json', import.meta.url), 'utf8'));
if (thresholdTable.source !== rewards.url) throw new Error('The Exness partner threshold source changed');
const regionNames = {
  general: bi('nhóm ngoài Trung Quốc, Thái Lan, Mỹ Latinh và châu Phi hạ Sahara', 'markets outside China, Thailand, LATAM and sub-Saharan Africa'),
  china: bi('Trung Quốc', 'China'),
  thailand: bi('Thái Lan', 'Thailand'),
  latam: bi('Mỹ Latinh', 'Latin America'),
  ssa: bi('châu Phi hạ Sahara', 'sub-Saharan Africa'),
};
const levelNames = { advanced: 'Advanced Partner', bronze: 'Bronze', silver: 'Silver', gold: 'Gold', brilliant: 'Brilliant' };

function qualificationQuestions() {
  const grouped = new Map();
  for (const [region, levels] of Object.entries(thresholdTable.groups)) {
    for (const [tier, [volume, clients]] of Object.entries(levels)) {
      const key = `${tier}/${volume}/${clients}`;
      if (!grouped.has(key)) grouped.set(key, { tier, volume, clients, regions: [] });
      grouped.get(key).regions.push(region);
    }
  }
  return [...grouped.values()].map(({ tier, volume, clients, regions }) => {
    const name = levelNames[tier];
    const scope = (lang) => regions.map((region) => regionNames[region][lang]).join(' · ');
    const amount = (lang) => new Intl.NumberFormat(lang).format(volume);
    return item(`exness-ib-${tier}--${regions.join('--')}`, rewards,
      bi(`Điều kiện khối lượng và khách hoạt động để đạt hạng Exness ${name} tại ${scope('vi')} là gì?`,
        `What volume and active-client thresholds apply to Exness ${name} in ${scope('en')}?`),
      bi(`Để đạt hạng ${name} tại ${scope('vi')}, bảng Exness quy định tối thiểu ${amount('vi')} triệu USD khối lượng giao dịch trong ba tháng và ít nhất ${clients} khách hoạt động.`,
        `For ${name} in ${scope('en')}, Exness lists a minimum of USD ${amount('en')} million in three-month trading volume and at least ${clients} active ${clients === 1 ? 'client' : 'clients'}.`),
      bi(`Phạm vi: xét hạng đối tác Exness tại ${scope('vi')}, bảng cập nhật ${thresholdTable.published}.`,
        `Scope: Exness partner qualification in ${scope('en')}, table updated ${thresholdTable.published}.`));
  });
}

export const exnessPartnerGuides = {
  'exness-account-comparison': {
    title: bi('So sánh điều kiện các loại tài khoản Exness', 'Compare Exness account conditions'),
    lead: bi('Đối chiếu từng tiêu chí công bố trước khi lấy số liệu để tính chi phí sau hoàn.',
      'Check each published account condition before using it to calculate net costs after rebates.'),
    items: [
      comparison('exness-account-initial-deposit-basis', accountTypes, 'initial-deposit-basis', 'published condition',
        [['standard', 'No account-level minimum'], ['pro', 'Region-based minimum']],
        bi('Yêu cầu nạp lần đầu theo loại tài khoản Exness Standard và Pro khác nhau thế nào?',
          'How do account-level first-deposit requirements differ for Exness Standard and Pro?'),
        bi('Bảng Exness ghi Standard không có mức tối thiểu riêng theo loại tài khoản. Pro có mức tối thiểu phụ thuộc khu vực. Kiểm ngưỡng của phương thức nạp trước khi giao dịch.',
          'Exness lists no account-level minimum for Standard and a region-based minimum for Pro. Check the payment method’s threshold before depositing.')),
      comparison('exness-account-minimum-spread', accountTypes, 'advertised-minimum-spread', 'pips',
        [['standard', 0.2], ['pro', 0.1]],
        bi('Exness Standard và Pro niêm yết spread tối thiểu từ bao nhiêu pip?',
          'What starting spreads does Exness publish for Standard and Pro?'),
        bi('Standard từ 0,2 pip và Pro từ 0,1 pip theo bảng tài khoản. Dùng spread của đúng mã và thời điểm giao dịch để tính chi phí.',
          'The account table lists Standard from 0.2 pips and Pro from 0.1 pips. Use the spread for the exact symbol and trade time to calculate cost.')),
      comparison('exness-account-charge-model', accountTypes, 'trading-commission-disclosure', 'published condition',
        [['pro', 'No trading commission'], ['raw-spread', 'Up to USD 3.50 per lot per side']],
        bi('So chi phí Exness Pro với Raw Spread cần thêm khoản commission nào?',
          'Which trading commission belongs in an Exness Pro versus Raw Spread cost comparison?'),
        bi('Pro không có commission giao dịch theo bảng Exness. Raw Spread ghi commission tới 3,50 USD mỗi lot mỗi chiều. Tra đơn giá của đúng mã cho phép tính.',
          'Exness lists no trading commission for Pro. Raw Spread lists up to USD 3.50 per lot per side. Use the exact instrument’s rate in the calculation.')),
      comparison('exness-account-margin-call', margin, 'margin-call-threshold', 'percent',
        [['standard', 60], ['zero', 30]],
        bi('Ngưỡng cảnh báo ký quỹ của Exness Standard và Zero là bao nhiêu?',
          'What are the Exness Standard and Zero margin-call thresholds?'),
        bi('Bảng Exness ghi margin call của Standard là 60% và Zero là 30%. Đây là ngưỡng cảnh báo ký quỹ trong bảng tài khoản.',
          'Exness lists a 60% margin-call threshold for Standard and 30% for Zero. These are the margin-call entries in its account table.')),
      comparison('exness-account-demo-availability', creation, 'demo-availability', 'published condition',
        [['standard-cent', 'No demo'], ['standard', 'Demo available']],
        bi('Có thể mở demo để so Exness Standard Cent với Standard không?',
          'Can I open demo accounts for both Exness Standard Cent and Standard?'),
        bi('Exness hỗ trợ demo cho Standard. Standard Cent là loại tài khoản duy nhất không có demo trong hướng dẫn mở tài khoản.',
          'Exness offers a Standard demo. Standard Cent is the sole account type excluded from demos in its account-opening guide.')),
      comparison('exness-account-vnd-balance-code', currencies, 'vietnamese-dong-account-code', 'currency code',
        [['standard-cent', 'VNC'], ['standard', 'VND']],
        bi('Exness Standard Cent và Standard hiển thị mã tiền Việt nào khi đối chiếu số dư?',
          'Which Vietnamese-dong codes appear for Exness Standard Cent and Standard balances?'),
        bi('Bảng tiền tệ liệt kê VNC cho Standard Cent và VND cho Standard. Dùng đúng mã của tài khoản trước khi quy đổi số dư hoặc khoản hoàn.',
          'Exness lists VNC for Standard Cent and VND for Standard. Check the account currency code before converting a balance or rebate.')),
    ],
  },
  'exness-rebate-eligibility-checks': {
    title: bi('Kiểm điều kiện nhận hoàn trên Exness', 'Check rebate eligibility on Exness'),
    lead: bi('Xác nhận tài khoản liên kết, giao dịch đã đóng và quy tắc hoàn áp dụng trước khi tính số tiền.',
      'Verify the linked account, closed trades and applicable rebate rules before calculating an amount.'),
    items: [
      item('exness-ib-no-real-account', allocation,
        bi('Khách đã đăng ký qua IB Exness nhưng chưa mở tài khoản thật có phát sinh hoa hồng chưa?',
          'Can Exness pay an IB reward if the referred client has not opened a real account?'),
        bi('Khách cần mở tài khoản thật trước. Hoa hồng gắn với giao dịch đủ điều kiện trên tài khoản được liên kết.',
          'The client must open a real account first. The partner reward relates to qualifying trading on a linked account.')),
      item('exness-ib-check-existing-link', allocation,
        bi('IB Exness tra số tài khoản nào vẫn được tính hoa hồng sau khi khách đổi đối tác ở đâu?',
          'Where can an Exness IB check which accounts still qualify after a client changes partner?'),
        bi('Mở Client allocation check trong khu vực đối tác. Nếu còn tài khoản liên kết với IB cũ đủ điều kiện, Exness hiển thị các tài khoản đó.',
          'Open Client allocation check in the Partner Personal Area. Exness shows any eligible accounts still linked to the previous partner.')),
      item('exness-ib-partial-close-volume', fixed,
        bi('Nếu lệnh Exness Zero hoặc Raw Spread đóng một phần, khối lượng nào được tính hoa hồng IB?',
          'What volume counts for Exness IB commission after a partial close on Zero or Raw Spread?'),
        bi('Chỉ phần đã đóng được tính ở thời điểm đó. Khối lượng còn lại được tính khi đóng phần đó.',
          'Only the closed volume counts at that point. The remaining volume counts when it is closed.')),
      item('exness-rebates-baseline-and-rule-priority', rebates,
        bi('Khi có hai điều kiện hoàn phí Exness cùng áp dụng, IB kiểm thứ tự xử lý ở đâu?',
          'What should an Exness IB check if two rebate-group rules both apply?'),
        bi('Mở Settings của nhóm hoàn và kiểm thứ tự các quy tắc. Exness cho phép đổi thứ tự ưu tiên và xử lý quy tắc ưu tiên cao hơn trước.',
          'Inspect the rule order in the rebate group’s Settings. Exness lets partners reorder the rules and processes the higher-priority rule first.')),
      item('exness-rebates-rule-volume-bounds', rebates,
        bi('Nhóm hoàn phí Exness có thể đặt cả mức khối lượng tối thiểu và tối đa không?',
          'Can an Exness rebate-group rule specify both minimum and maximum volume?'),
        bi('Có. Điều kiện Volume nhận ngưỡng dưới và ngưỡng trên, với đơn vị USD hoặc lot. Kiểm đơn vị cùng khoảng ngưỡng của quy tắc đang áp dụng.',
          'Yes. The Volume condition takes lower and upper bounds in USD or lots. Check the unit and the range in the applicable rule.')),
      item('exness-rebates-unconfirmed-auto-group', rebates,
        bi('Vì sao nhóm hoàn phí Exness chuyển sang Manual sau khi thêm khách?',
          'Why can an Exness rebate group switch to Manual after adding a client?'),
        bi('Khi thêm khách vào nhóm tự động, IB cần xác minh thay đổi. Exness nói nhóm chuyển sang Manual nếu bước này chưa được xác minh.',
          'The IB needs to verify a client addition to an automatic group. Exness says the group switches to Manual if the addition is unverified.')),
    ],
  },
  'exness-ib-reward-qualification': {
    title: bi('Ngưỡng xét hạng đối tác Exness theo thị trường', 'Exness partner qualification thresholds by market'),
    lead: bi('Tra điều kiện doanh số giao dịch ba tháng và số khách hoạt động trong bảng dành cho đối tác. Khoản hoàn khách nhận do chương trình hoàn áp dụng quy định.',
      'Find the three-month trading-volume and active-client requirements for partners. Client rebates follow the terms of the applicable rebate program.'),
    items: [
      ...qualificationQuestions(),
      item('exness-ib-volume-reporting-date', rewards,
        bi('Doanh số xét hạng Exness được ghi theo ngày giao dịch hay ngày thanh toán hoa hồng?',
          'Does Exness record partner qualification volume on the trade date or payment date?'),
        bi('Exness ghi doanh số theo ngày thanh toán hoa hồng. Tài liệu nêu chế độ tức thời ghi cùng ngày và chế độ ngày ghi vào ngày sau.',
          'Exness records volume on the reward payment date. The source describes same-day recording for instant rewards and next-day recording in daily mode.')),
      item('exness-ib-level-upgrade-date', dashboard,
        bi('Sau khi đủ điều kiện nâng hạng đối tác Exness, khi nào dashboard đổi hạng?',
          'When does the Exness dashboard update after a partner qualifies for the next level?'),
        bi('Hướng dẫn ghi hạng được cập nhật vào ngày kế tiếp sau khi đủ điều kiện.',
          'The help article says the status updates on the following day once you qualify.')),
      item('exness-ib-level-downgrade-date', dashboard,
        bi('Nếu không giữ đủ điều kiện ba tháng, khi nào Exness hạ hạng đối tác?',
          'When does Exness downgrade a partner who falls below the three-month requirements?'),
        bi('Hướng dẫn nêu hạng bị hạ vào ngày đầu tháng kế tiếp nếu không đủ điều kiện của ba tháng gần nhất.',
          'The help article says the downgrade takes effect on the first day of the following month when the last three months fall below the requirements.')),
    ],
  },
};
