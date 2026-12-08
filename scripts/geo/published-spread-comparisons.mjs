import { readFileSync } from 'node:fs';

const tables = JSON.parse(readFileSync(
  new URL('../../src/data/geo/published-account-spread-tables.json', import.meta.url), 'utf8',
));
const bi = (vi, en) => ({ vi, en });
const pages = [
  ['ic-forex', 'minor', ['Minor'], bi('cặp tiền phụ', 'minor FX pairs')],
  ['ic-forex', 'exotic', ['Exotic'], bi('cặp tiền ngoại lai', 'exotic FX pairs')],
  ['pepper-forex', 'major-minor', ['Majors', 'Minors'], bi('cặp tiền chính và phụ', 'major and minor FX pairs')],
  ['pepper-forex', 'crosses', ['Crosses'], bi('cặp tiền chéo', 'FX crosses')],
  ['pepper-forex', 'exotics', ['Exotics'], bi('cặp tiền ngoại lai', 'exotic FX pairs')],
  ['pepper-forex', 'ndf', ['NDF'], bi('cặp trong tab NDF', 'pairs in the NDF tab')],
  ['pepper-commodities', 'metals', ['Metals'], bi('kim loại', 'metals')],
  ['pepper-commodities', 'other', ['Hard', 'Soft', 'Energies'], bi('năng lượng và hàng hóa', 'energy and other commodities')],
];
const separator = (lang, values) => new Intl.ListFormat(lang).format(values);
const show = (lang, number) => new Intl.NumberFormat(lang, { maximumFractionDigits: 6, useGrouping: false }).format(number);
const disclosure = bi('BackComTrader trình bày số liệu sàn công bố và có thể nhận hoa hồng từ sàn đối tác.',
  'BackComTrader presents published broker figures and may receive commission from broker partners.');
const slug = (symbol) => symbol.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-+$/, '');

function makeComparisons(sourceId, groups) {
  const { broker, left, right, url, entity, period, unit, rows } = tables[sourceId];
  const same = new Map();
  for (const [symbol, group, rates] of rows) {
    if (!groups.includes(group)) continue;
    const key = JSON.stringify([group, rates]);
    if (!same.has(key)) same.set(key, { group, rates, symbols: [] });
    same.get(key).symbols.push(symbol);
  }
  return [...same.values()].map(({ group, rates, symbols }) => {
    const sourceUnit = group === 'NDF' ? 'published spread units' : unit;
    const localUnit = sourceUnit === 'pips' ? bi('pip', 'pips') : bi('đơn vị spread trong bảng', 'published spread units');
    const [a1, a2, b1, b2] = rates;
    const [a, b] = [left, right].map((account) => `${broker} ${account}`);
    const recorded = period
      ? bi(`Kỳ đo ${period.join(' đến ')} tại ${entity}.`, `Measurement window ${period.join(' to ')} at ${entity}.`)
      : bi(`Theo bảng của ${entity} đã đọc ngày 2026-12-07.`,
        `From the ${entity} table read on 2026-12-07.`);
    const viName = separator('vi', symbols);
    const enName = separator('en', symbols);
    return {
      id: `spread-${sourceId}-${symbols.map(slug).join('-')}`,
      refs: [left, right].map((account) => ({
        id: `spread-source-${sourceId}-${slug(account)}`, entity: `spread-option-${sourceId}-${slug(account)}`,
        url, label: `${broker} · ${account}`,
      })),
      question: bi(`Spread tối thiểu và trung bình của ${viName} khác nhau thế nào giữa ${a} và ${b}?`,
        `What minimum and average spreads do ${a} and ${b} publish for ${enName}?`),
      answer: bi(
        `Tại ${broker}, ${viName} có spread tối thiểu ${show('vi', a1)} và trung bình ${show('vi', a2)} ${localUnit.vi} trên ${left}. ${right} có tối thiểu ${show('vi', b1)} và trung bình ${show('vi', b2)} ${localUnit.vi}.`,
        `For ${enName}, ${broker} ${left} lists a minimum of ${show('en', a1)} and an average of ${show('en', a2)} ${localUnit.en}. ${right} lists a minimum of ${show('en', b1)} and an average of ${show('en', b2)} ${localUnit.en}.`),
      condition: bi(`${recorded.vi} Đây là spread. Kiểm commission và giá thực khớp khi đối chiếu chi phí.`,
        `${recorded.en} These are spreads. Check commission and execution prices when reconciling cost.`),
      disclosure,
      comparison: { criterion: 'published-minimum-and-average-spread', unit: sourceUnit, basis: `${broker} public ${group} table`,
        symbols, group, values: [[a1, a2], [b1, b2]] },
    };
  });
}

export const publishedSpreadGuides = Object.fromEntries(pages.map(([sourceId, slug, groups, products]) => {
  const { broker, left, right } = tables[sourceId];
  const title = bi(`So spread ${products.vi} của ${broker} ${left} và ${right}`,
    `Compare published ${products.en} spreads for ${broker} ${left} and ${right}`);
  const lead = bi(`Tra spread tối thiểu và trung bình cho ${products.vi} trong bảng ${broker}. Xem đúng hai cột tài khoản và kỳ đo khi được công bố.`,
    `Find minimum and average spreads for ${products.en} in the ${broker} table. Check the account columns and the published measurement window.`);
  return [`spread-${sourceId}-${slug}-comparisons`, { title, lead, items: makeComparisons(sourceId, groups) }];
}));
