import { readFileSync } from 'node:fs';

const tables = JSON.parse(readFileSync(new URL('../../src/data/geo/published-broker-rate-tables.json', import.meta.url), 'utf8'));
const names = { exness: 'Exness', xm: 'XM', vantage: 'Vantage' };
const options = {
  exness: ['standard', 'pro'],
  xm: ['standard', 'ultra-low'],
  vantage: ['standard-stp', 'premium'],
};
const basis = {
  'live-snapshot': {
    vi: 'Bản ghi theo thời điểm của bảng cập nhật theo spread. Mức thực nhận có thể khác.',
    en: 'A dated observation of the spread-based table. The credited rate can differ.',
  },
  'published-fixed': {
    vi: 'Biểu cố định do BackComTrader công bố theo ngày hiệu lực. Dùng bảng mới nhất khi kiểm giao dịch.',
    en: 'The fixed tariff BackComTrader published for the effective date. Check the newest tariff when reconciling a trade.',
  },
  'spread-estimate': {
    vi: 'Giá trị ước tính theo spread và biểu công bố. Dùng số thực nhận để quyết toán.',
    en: 'An estimate based on spread and the published tariff. Use the actual credit for reconciliation.',
  },
};
const local = (lang, vi, en) => lang === 'vi' ? vi : en;
const source = (broker, table, account) => ({
  id: `public-market-${broker}`, url: table.source, label: `BackComTrader · ${names[broker]}`,
  entity: `${broker}-rate-${account}`,
});
const formatMoney = (lang, value) => new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-US', {
  maximumFractionDigits: 4,
}).format(value);
const amount = (value) => Number(value.replace(/[≈$]/g, ''));
const dateLabel = (timestamp) => timestamp.includes('T')
  ? `${timestamp.slice(0, 10)} ${timestamp.slice(11, 16)} UTC`
  : timestamp;

const comparisonAnchor = (broker, symbol) => `${broker}-${symbol.toLowerCase()}-break-even`;

function comparisonAnswer(lang, broker, symbols, table, quotes) {
  const [left, right] = options[broker];
  const [a, b] = [left, right].map((key) => amount(quotes[key]));
  const gap = Math.round(Math.abs(a - b) * 10_000) / 10_000;
  const higher = table.accounts[a >= b ? left : right];
  const unit = formatMoney(lang, gap);
  const symbolList = new Intl.ListFormat(lang).format(symbols);
  const scope = local(lang,
    `Chỉ so nếu pháp nhân, mã ${symbolList}, quy mô hợp đồng và khối lượng đã đóng tương đồng. ${basis[table.basis][lang]}`,
    `Compare only when the entity, ${symbolList} contract size and closed volume match. ${basis[table.basis][lang]}`);
  const groupedScope = local(lang,
    `Áp dụng riêng cho từng mã ${symbolList} khi hai tài khoản cùng pháp nhân, quy mô hợp đồng và khối lượng đã đóng. ${basis[table.basis][lang]}`,
    `Apply to each of ${symbolList} separately when the accounts match in entity, contract size and closed volume. ${basis[table.basis][lang]}`);
  const [symbol, ...aliases] = symbols;
  return {
    id: comparisonAnchor(broker, symbol),
    question: local(lang,
      `Với ${symbolList} trên ${names[broker]}, chênh phí gốc bao nhiêu thì triệt tiêu chênh hoàn giữa ${table.accounts[left]} và ${table.accounts[right]}?`,
      `For ${symbolList} on ${names[broker]}, what gross cost gap offsets the rebate difference between ${table.accounts[left]} and ${table.accounts[right]}?`),
    answer: gap
      ? local(lang,
        `Từ bảng ngày ${dateLabel(table.source_table_date)}, ${higher} có mức hoàn cao hơn ${unit} USD/lot. Nếu phí gốc của tài khoản đó cao hơn đúng ${unit} USD/lot, hai mức chi phí sau hoàn bằng nhau theo phép tính này.`,
        `In the ${dateLabel(table.source_table_date)} table, ${higher} shows a rebate ${unit} USD/lot higher. If its gross cost is higher by exactly that much, the two post-rebate costs are equal under this calculation.`)
      : local(lang,
        `Bảng ngày ${dateLabel(table.source_table_date)} cho cùng một mức hoàn. Với đầu vào này, chênh lệch phí gốc giữ nguyên sau khi trừ khoản hoàn.`,
        `The ${dateLabel(table.source_table_date)} table shows the same rebate for both. Under these inputs, the gross cost difference carries through after subtracting the rebate.`),
    condition: aliases.length ? groupedScope : scope,
    disclosure: local(lang, 'BackComTrader biên soạn bảng và nhận hoa hồng IB từ sàn.',
      'BackComTrader publishes the table and receives broker IB commission.'),
    refs: [left, right].map((key) => source(broker, table, key)),
    comparison: { criterion: 'published-rebate', unit: 'USD/lot', basis: table.basis, values: [a, b] },
    source_symbol: symbol,
    ...(aliases.length && { source_symbols: symbols, anchorAliases: aliases.map((name) => comparisonAnchor(broker, name)) }),
  };
}

export function publishedRateGuides(lang) {
  return Object.entries(tables).flatMap(([broker, table]) => {
    const quoteItems = [];
    const comparisonGroups = new Map();
    for (const [symbol, quotes] of Object.entries(table.rates)) {
      for (const [key, quote] of Object.entries(quotes)) {
        const name = table.accounts[key];
        const unit = key === 'cent' ? 'USD/cent lot' : 'USD/lot';
        const value = formatMoney(lang, amount(quote));
        quoteItems.push({
          id: `${broker}-${symbol.toLowerCase()}-${key}-published-rebate`,
          question: local(lang, `Bảng hoàn phí ${names[broker]} ghi mức nào cho ${symbol} trên ${name}?`,
            `What rebate does the ${names[broker]} table publish for ${symbol} on ${name}?`),
          answer: local(lang, `Bảng ${names[broker]} ngày ${dateLabel(table.source_table_date)} ghi ${quote.startsWith('≈') ? 'khoảng ' : ''}${value} ${unit} cho ${symbol} trên ${name}.`,
            `The ${names[broker]} table dated ${dateLabel(table.source_table_date)} lists ${quote.startsWith('≈') ? 'about ' : ''}${value} ${unit} for ${symbol} on ${name}.`),
          condition: local(lang, `Dành cho khối lượng đã đóng đủ điều kiện theo chương trình. ${basis[table.basis][lang]}`,
            `For eligible closed volume under this program. ${basis[table.basis][lang]}`) +
            (broker === 'xm' ? local(lang, ' Kiểm quy mô lot của tài khoản Standard hoặc Micro trước khi dùng số.',
              ' Verify the lot size of your Standard or Micro account before applying the amount.') : ''),
          refs: [source(broker, table, key)],
          source_symbol: symbol,
          value: amount(quote), unit,
        });
      }
      const matchingRates = options[broker].map((option) => quotes[option]).join('/');
      if (!comparisonGroups.has(matchingRates)) comparisonGroups.set(matchingRates, { symbols: [], quotes });
      comparisonGroups.get(matchingRates).symbols.push(symbol);
    }
    return [
      {
        id: `${broker}-published-rate-reference`,
        title: local(lang, `Bảng tham chiếu hoàn phí ${names[broker]} theo mã và tài khoản`,
          `${names[broker]} rebate reference by symbol and account`),
        lead: local(lang, `Tra đúng mã và tài khoản trong bảng BackComTrader đã công bố cho ${names[broker]}. Giữ ngày của bảng khi đối chiếu một kỳ cũ.`,
          `Find the exact symbol and account in BackComTrader’s published ${names[broker]} table. Preserve the table date when reconciling an earlier period.`),
        items: quoteItems,
      },
      {
        id: `${broker}-rebate-cost-break-even`,
        title: local(lang, `Ngưỡng hòa vốn chi phí hoàn phí ${names[broker]} theo mã`,
          `${names[broker]} rebate break-even thresholds by instrument`),
        lead: local(lang, `Đọc chênh lệch hoàn phí như ngưỡng chênh chi phí gốc. Kiểm điều kiện áp dụng của hai loại tài khoản ${names[broker]} trước khi so.`,
          `Use the rebate gap as a gross cost threshold. Verify the conditions of both ${names[broker]} account types before comparing.`),
        items: [...comparisonGroups.values()].map(({ symbols, quotes }) => comparisonAnswer(lang, broker, symbols, table, quotes)),
      },
    ];
  });
}
