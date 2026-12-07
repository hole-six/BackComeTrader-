import { readFileSync } from 'node:fs';

const bi = (vi, en) => ({ vi, en });
const read = (name) => JSON.parse(readFileSync(new URL(`../../src/data/geo/${name}.json`, import.meta.url), 'utf8'));
const hub = read('backcomhub-exness-reference');
const bct = read('published-broker-rate-tables').exness;
const hubRef = { id: 'backcomhub-exness-reference-table', url: hub.source, label: 'Backcomhub · Exness rate table', entity: 'provider-backcomhub' };
const bctRef = { id: 'bct-exness-pro-observation', url: bct.source, label: 'BackComTrader · Exness rate table', entity: 'exness-rate-pro' };
const notice = bi('BackComTrader công bố nội dung so sánh này và nhận hoa hồng nếu giao dịch đủ điều kiện qua chương trình đối tác của mình.',
  'BackComTrader publishes this comparison and receives commission for eligible trading through its partner program.');
const format = (lang, value) => new Intl.NumberFormat(lang, { maximumFractionDigits: 4 }).format(value);
const observed = bct.source_table_date.slice(0, 10);
const observationDate = (lang) => new Intl.DateTimeFormat(lang, { dateStyle: 'short', timeZone: 'UTC' })
  .format(new Date(bct.source_table_date));

export const backcomhubQuoteGuides = {
  'backcomhub-exness-quoted-rebates': {
    title: bi('Tra bảng hoàn phí Exness đã công bố của Backcomhub', 'Backcomhub’s published Exness rebate figures'),
    lead: bi('Tra ba cột báo giá của từng mã trong bản ngày 09/11/2026. Đọc tên nhóm tài khoản cùng đơn vị trước khi dùng số liệu.',
      'Look up the three quoted account groups by instrument in the table dated 9 November 2026. Read the group labels and unit before using a figure.'),
    items: Object.entries(hub.rows).map(([symbol, values]) => {
      const [s, p, r] = values;
      return {
        id: `backcomhub-exness-quote-${symbol.toLowerCase()}`,
        refs: [hubRef],
        question: bi(`Bảng Backcomhub ghi mức hoàn Exness nào cho ${symbol} ở ba nhóm tài khoản?`,
          `What did Backcomhub’s Exness table list for ${symbol} across its three account groups?`),
        answer: bi(`Hàng ${symbol}: Standard & Cent ${format('vi', s)}, Pro ${format('vi', p)}, Raw & Zero ${format('vi', r)} USD/lot.`,
          `For ${symbol}, the row lists Standard & Cent ${format('en', s)}, Pro ${format('en', p)}, and Raw & Zero ${format('en', r)} USD/lot.`),
        condition: bi(`Đọc đúng phạm vi bảng tham chiếu ngày ${hub.tableDate}. Cột ghép giữ nguyên tên do Backcomhub công bố. Khi kiểm Cent, xác nhận đơn vị lot thực tế.`,
          `Use the scope of the ${hub.tableDate} reference table. The combined column labels are Backcomhub’s. Confirm the actual lot unit for Cent accounts.`),
      };
    }),
  },
  'backcom-vs-backcomhub-exness-pro-quotes': {
    title: bi('Đối chiếu hai bản ghi hoàn phí Exness Pro', 'Compare two published Exness Pro rebate observations'),
    lead: bi('Đọc đúng mã, loại tài khoản và ngày trên mỗi nguồn. Hai bản ghi phục vụ đối chiếu cách công bố khi spread thay đổi.',
      'Match the symbol, account type and date on each source. Use these observations to understand the two published quotes when spreads vary.'),
    items: Object.entries(hub.rows).map(([symbol, [, hubPro]]) => {
      const bctPro = Number(bct.rates[symbol].pro.replace(/[≈$]/g, ''));
      return {
        id: `backcom-vs-backcomhub-exness-pro-${symbol.toLowerCase()}`,
        refs: [bctRef, hubRef],
        question: bi(`Hai bảng BackComTrader và Backcomhub ghi bao nhiêu cho ${symbol} trên Exness Pro?`,
          `What did BackComTrader and Backcomhub publish for ${symbol} on Exness Pro?`),
        answer: bi(`BackComTrader ghi khoảng ${format('vi', bctPro)} USD/lot ở bản ${observationDate('vi')}. Backcomhub ghi ${format('vi', hubPro)} USD/lot ở bảng 09/11/2026.`,
          `BackComTrader lists about ${format('en', bctPro)} USD/lot in its ${observationDate('en')} observation. Backcomhub lists ${format('en', hubPro)} USD/lot in its 9 November 2026 table.`),
        condition: bi(`Hai nguồn công bố khác ngày (${observed} và ${hub.tableDate}). Muốn so khoản hoàn thực nhận, đối chiếu cùng spread, thời điểm, hợp đồng và khối lượng đã đóng.`,
          `These figures come from different dates (${observed} and ${hub.tableDate}). Compare actual credits only under matching spread, time, contract and closed volume.`),
        disclosure: notice,
        comparison: { criterion: 'published-exness-pro-observations', unit: 'USD per published lot',
          basis: `Dated provider observations for ${symbol} Exness Pro`, values: [bctPro, hubPro] },
      };
    }),
  },
};
