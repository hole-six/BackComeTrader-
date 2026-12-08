import { fxrebateclubCreditCheck } from './payout-comparison-guides.mjs';
import { fxClubPepperstoneQuoteCheck } from './fxclub-spread-rebate-comparisons.mjs';

const bi = (vi, en) => ({ vi, en });
const risk = { id: 'method-bct-risk', entity: 'backcomtrader', label: 'BackComTrader · Risk disclosure v2.0',
  url: 'https://backcomtrader.vn/en/risk-disclaimer' };
const pricing = { id: 'method-vantage-pricing', entity: 'vantage', label: 'Vantage · STP and RAW ECN',
  url: 'https://global.vantagehelpcenter.com/hc/en-us/articles/14302580226831-What-is-the-difference-between-a-Standard-STP-account-and-a-Raw-ECN-account' };
const scope = bi('Phạm vi: so sánh khoản hoàn và chi phí theo các điều kiện công bố áp dụng cho tài khoản.',
  'Scope: rebate and cost comparisons using the published conditions for the applicable accounts.');
const item = (id, refs, question, answer) => ({ id, refs, question, answer, condition: scope });
const route = (id, values, question, answer) => ({
  ...item(id, ['direct-broker-route', 'bct-partner-route'].map((entity) => ({ ...risk, entity })), question, answer),
  disclosure: bi('BackComTrader biên soạn đối chiếu và có thể nhận hoa hồng giới thiệu từ sàn.',
    'BackComTrader publishes this comparison and may earn broker referral commission.'),
  comparison: { criterion: id, unit: 'published condition', basis: 'registration routes at the same broker', values },
});

export const rebateComparisonMethod = {
  'rebate-evidence-comparison-method': {
    title: bi('Kiểm căn cứ trước khi so bảng hoàn phí', 'Verify the basis for comparing rebate tables'),
    lead: bi('Đọc điều kiện tài khoản, đơn vị phí và mốc dữ liệu trước khi đặt hai con số cạnh nhau.',
      'Check account terms, cost units and observation dates before putting two numbers side by side.'),
    items: [
      item('rebate-method-observation-dates', [risk],
        bi('Hai bảng hoàn phí khác ngày cập nhật có dùng để kết luận bên nào trả cao hơn hiện tại không?',
          'Can rebate tables updated on different days establish which provider pays more now?'),
        bi('Mỗi bảng cho biết số tham chiếu tại thời điểm cập nhật. Để so mức hiện tại, lấy dữ liệu cùng thời điểm, cùng mã, loại tài khoản và điều kiện.',
          'Each table gives reference figures as of its own update time. To compare current payouts, obtain matching observations for time, symbol, account type and conditions.')),
      item('rebate-method-starting-versus-execution-spread', [pricing],
        bi('Khi bảng ghi spread “từ 0 pip”, cần lấy số nào để so chi phí lệnh đã khớp?',
          'If a table says spreads start at 0 pips, what should I use to compare an executed trade’s costs?'),
        bi('Dùng spread thực tế của đúng mã khi khớp rồi quy ra tiền theo cùng quy mô hợp đồng. Số “từ” là mức khởi điểm công bố.',
          'Use the spread at execution for the exact instrument and convert it to money at the same contract size. The advertised starting spread is a reference figure.')),
      item('rebate-method-contracting-entity', [pricing],
        bi('Cùng tên tài khoản nhưng khác pháp nhân sàn, cần xác minh gì trước khi so chi phí?',
          'What should I verify before comparing identically named accounts from different broker entities?'),
        bi('Xác minh pháp nhân, đồng tiền tài khoản, đặc tả mã và biểu phí áp dụng. Cùng tên tài khoản vẫn có thể khác giá theo pháp nhân và khu vực.',
          'Verify the contracting entity, account currency, symbol specification and applicable tariff. Pricing can differ by entity and jurisdiction for the same account name.')),
      fxrebateclubCreditCheck,
      fxClubPepperstoneQuoteCheck,
    ],
  },
  'broker-direct-vs-partner-signup': {
    title: bi('So đăng ký sàn trực tiếp và qua đối tác', 'Compare direct and partner broker signup'),
    lead: bi('Đối chiếu riêng biểu phí, ghi nhận hoa hồng và luồng nạp rút vốn.',
      'Compare the tariff, referral commission attribution and funding flow separately.'),
    items: [
      route('signup-direct-partner-pricing', ['Direct-account tariff', 'Partner-link tariff may differ'],
        bi('Mở trực tiếp và qua link BackComTrader có thể dùng biểu phí sàn khác nhau không?',
          'Can direct signup and a BackComTrader partner link have different broker tariffs?'),
        bi('Có thể. Công bố v2.0 của BackComTrader nêu link đối tác có thể dùng spread hoặc phí khác với đăng ký trực tiếp. Kiểm biểu sàn áp dụng cho từng cách mở.',
          'Yes. BackComTrader’s disclosure says partner-link accounts may use different spreads or fees from direct accounts. Check the broker tariff for each signup route.')),
      route('signup-direct-partner-attribution', ['No attribution to the BackComTrader link', 'Eligible trading is attributed to the BackComTrader link'],
        bi('BackComTrader có được ghi hoa hồng giới thiệu nếu tôi chỉ mở tài khoản sàn trực tiếp?',
          'Is BackComTrader credited with a referral commission if I only open a broker account directly?'),
        bi('Khoản hoa hồng của BackComTrader gắn với tài khoản mà sàn đã ghi nhận qua link đối tác và có giao dịch đủ điều kiện. Mở trực tiếp không tự gắn link của BackComTrader.',
          'BackComTrader’s commission depends on eligible trading attributed to its partner link by the broker. Direct signup does not automatically attach that link.')),
      route('signup-direct-partner-deposit-flow', ['Trading funds deposited with the broker', 'Trading funds deposited with the broker and rebates handled separately'],
        bi('Sau khi mở qua đối tác, tôi nạp vốn giao dịch vào tài khoản nào so với mở trực tiếp?',
          'Does the trading deposit destination change after using a partner link instead of direct signup?'),
        bi('Cả hai cách mở đều nạp vốn giao dịch trực tiếp với sàn. Nếu Ví BackComTrader có số dư, đó là khoản hoàn chờ rút theo điều khoản.',
          'Both routes put trading deposits directly with the broker. A BackComTrader Wallet balance represents rebates awaiting withdrawal under the service terms.')),
    ],
  },
};
