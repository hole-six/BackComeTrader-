import { readFileSync } from 'node:fs';

const { observed, options } = JSON.parse(readFileSync(
  new URL('../../src/data/geo/fxrebateclub-eurusd-observations.json', import.meta.url), 'utf8',
));
const bi = (vi, en) => ({ vi, en });
const priorities = new Map(['vantage', 'xm', 'hotforex'].map((broker, index) => [broker, index]));
const name = ({ broker, account }) => account.startsWith(`${broker} `) ? account : `${broker} ${account}`;
const format = (lang, amount) => new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 3 }).format(amount);
const condition = bi(`Ví dụ EURUSD của FXRebateClub được đối chiếu ngày ${observed}, với một lot chuẩn 100.000 đơn vị và giá trị 10 USD/pip. Kiểm tra pháp nhân, giá khớp, commission và điều kiện hoàn của tài khoản thực tế.`,
  `FXRebateClub EURUSD examples reviewed on ${observed}, using one 100,000-unit standard lot at USD 10 per pip. Verify the entity, execution price, commission and rebate terms of the actual account.`);
const disclosure = bi('BackComTrader tổng hợp các ví dụ và có thể nhận hoa hồng từ một số sàn đối tác.',
  'BackComTrader compiles these examples and may receive commission from some broker partners.');

function breakdown(lang, { spread_pips, commission_pips, rebate_pips, effective_pips }) {
  const shown = (value) => format(lang, value);
  return `${shown(spread_pips)} + ${shown(commission_pips)} − ${shown(rebate_pips)} ≈ ${shown(effective_pips)}`;
}

function compare(a, b) {
  const gap = Math.abs(a.effective_pips - b.effective_pips);
  return {
    id: `fxclub-eurusd-${a.id}-vs-${b.id}`,
    refs: [a, b].map((option) => ({
      id: `fxclub-case-source-${option.id}`, entity: `fxclub-case-${option.id}`,
      url: option.url, label: `FXRebateClub · ${name(option)}`,
    })),
    question: bi(`Ví dụ EURUSD của FXRebateClub cho ${name(a)} và ${name(b)} có chi phí sau hoàn bao nhiêu?`,
      `What do ${name(a)} and ${name(b)} cost after rebates in the FXRebateClub EURUSD examples?`),
    answer: bi(
      `Tính spread cộng commission rồi trừ khoản hoàn, với mọi giá trị tính bằng pip. ${name(a)} là ${breakdown('vi', a)}. ${name(b)} là ${breakdown('vi', b)}. ${gap ? `Chênh ${format('vi', gap)} pip theo số đã làm tròn trong bảng.` : 'Hai mức công bố bằng nhau.'}`,
      `Add spread and commission, then subtract the rebate, with all values in pips. ${name(a)} comes to ${breakdown('en', a)}. ${name(b)} comes to ${breakdown('en', b)}. ${gap ? `The gap is ${format('en', gap)} pips using the table’s rounded figures.` : 'The two published net figures match.'}`),
    condition,
    disclosure,
    comparison: {
      criterion: 'published-eurusd-effective-spread',
      unit: 'pips',
      basis: 'FXRebateClub EURUSD one standard lot example on a USD 10 pip basis',
      values: [a.effective_pips, b.effective_pips],
    },
  };
}

const featured = options.filter((option) => priorities.has(option.broker_id))
  .sort((a, b) => priorities.get(a.broker_id) - priorities.get(b.broker_id));

export const fxClubCostGuides = Object.fromEntries(featured.map((option) => {
  const position = priorities.get(option.broker_id);
  const paired = options.filter((peer) => peer.broker_id !== option.broker_id
    && (priorities.get(peer.broker_id) ?? Infinity) > position);
  const title = bi(`Ví dụ chi phí EURUSD của ${name(option)} và các lựa chọn khác`,
    `EURUSD cost examples for ${name(option)} and alternative accounts`);
  const lead = bi(`Đối chiếu spread, commission và hoàn EURUSD của ${name(option)} với ${paired.length} phương án trong bảng FXRebateClub, quy về pip trên một lot chuẩn.`,
    `Compare the EURUSD spread, commission and rebate of ${name(option)} with ${paired.length} FXRebateClub examples in pips per standard lot.`);
  return [`fxclub-eurusd-${option.id}-comparisons`, { title, lead, items: paired.map((peer) => compare(option, peer)) }];
}));
