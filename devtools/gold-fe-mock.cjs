// Gold hub front-end: writes MOCK /data/gold/* files (data contract of server/integrations/hub-gold.mjs) into a build
// output dir for local checks only. Never commit the output. Usage: node devtools/gold-fe-mock.cjs .out-goldfe [--summary-null] [--fail-brand]
const fs = require('fs');
const path = require('path');
const out = path.resolve(process.argv[2] || '.out-goldfe');
const args = process.argv.slice(3);
const dir = path.join(out, 'data/gold');
fs.mkdirSync(path.join(dir, 'history'), { recursive: true });
const now = Math.floor(Date.now() / 1000);
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const r1k = (v) => Math.round(v / 100000) * 100000;

const usdvnd = 26450;
const brands = [
  { id: 'pnj', name: 'PNJ', site: 'https://www.pnj.com.vn', items: [
    ['pnj-sjc-hcm', 'Vàng miếng SJC 999.9', 'bar', '999.9', 'HCM', 133500000, 137500000, 500000, 500000],
    ['pnj-sjc-hn', 'Vàng miếng SJC 999.9', 'bar', '999.9', 'HN', 133500000, 137500000, 500000, 500000],
    ['pnj-ring-hcm', 'Nhẫn trơn PNJ 999.9', 'ring', '999.9', 'HCM', 129000000, 134000000, 0, -200000],
    ['pnj-ring-hn', 'Nhẫn trơn PNJ 999.9', 'ring', '999.9', 'HN', 129000000, 134000000, 0, -200000],
    ['pnj-24k', 'Vàng nữ trang 999.9', 'jewelry', '999.9', '', 128500000, 132500000, 300000, 300000],
    ['pnj-18k', 'Vàng nữ trang 750 (18K)', 'jewelry', '750', '', 92560000, 99460000, -150000, -150000],
  ] },
  { id: 'btmc', name: 'Bảo Tín Minh Châu', site: 'https://btmc.vn', items: [
    ['btmc-sjc', 'Vàng miếng SJC', 'bar', '999.9', 'HN', 133600000, 137500000, 600000, 500000],
    ['btmc-ring', 'Nhẫn tròn trơn Vàng Rồng Thăng Long', 'ring', '999.9', 'HN', 130200000, 133900000, 400000, 400000],
    ['btmc-raw', 'Vàng nguyên liệu 999.9', 'raw', '999.9', 'HN', 127000000, null, null, null],
  ] },
  { id: 'phuquy', name: 'Phú Quý', site: 'https://phuquygroup.vn', items: [
    ['pq-sjc', 'Vàng miếng SJC', 'bar', '999.9', 'HN', 133000000, 137500000, 1000000, 500000],
    ['pq-ring', 'Nhẫn tròn Phú Quý 999.9', 'ring', '999.9', 'HN', 129500000, 133500000, -300000, -300000],
    ['pq-coin', 'Đồng vàng Phú Quý 999.9', 'coin', '999.9', 'HN', 129500000, 133500000, -300000, -300000],
  ] },
  { id: 'mihong', name: 'Mi Hồng', site: 'https://www.mihong.vn', ok: !args.includes('--fail-brand'), items: args.includes('--fail-brand') ? [] : [
    ['mh-sjc', 'SJC', 'bar', '999.9', 'HCM', 134000000, 137000000, 500000, 500000],
    ['mh-999', 'Vàng 999', 'ring', '999', 'HCM', 128800000, 131500000, 200000, 200000],
  ] },
  { id: 'doji', name: 'DOJI', site: 'https://doji.vn', ok: false, error: 'HTTP 403', items: [] },
];
const latest = {
  v: 1, generated: new Date(now * 1000).toISOString(), updated: now - 120, unit: 'VND/luong', next: now + 180,
  hero: {
    sjc: { buy: 133500000, sell: 137500000, chgBuy: 500000, chgSell: 500000, src: 'pnj', srcName: 'PNJ', t: now - 600 },
    ring: { buy: 129000000, sell: 134000000, chgBuy: 0, chgSell: -200000, src: 'pnj', srcName: 'PNJ', t: now - 600 },
    world: { usd: 3699.74, bid: 3699.5, ask: 3700.0, t: now - 30, src: 'swissquote', prevClose: 3690.1, chg: 9.64, chgPct: 0.26, vnd: 117987000, vndChi: 11798700 },
    fx: { usdvnd, buy: 26180, transfer: 26210, t: now - 3600, src: 'vcb' },
    spread: { sjc: 19513000, sjcPct: 16.5, ring: 16013000, ringPct: 13.6 },
  },
  brands: brands.map((b) => ({ id: b.id, name: b.name, site: b.site, ok: b.ok !== false, stale: false, error: b.error || null, t: now - 600, fetched: now - 120,
    items: b.items.map(([id, product, kind, purity, region, buy, sell, chgBuy, chgSell]) => ({ id, brand: b.id, product, kind, purity, region, regionName: region, buy, sell, chgBuy, chgSell, t: now - 600, hist: /sjc-hcm|ring-hcm/.test(id) })) })),
  sources: [{ id: 'sjc', name: 'SJC', ok: false, error: 'HTTP 403', at: now - 120 }],
  summary: args.includes('--summary-null') ? null : {
    slot: 'am', day: new Date(now * 1000).toISOString().slice(0, 10), at: now - 7200,
    vi: 'Sáng nay vàng miếng SJC tăng 500.000 đồng/lượng ở cả hai chiều, lên 133,5 – 137,5 triệu đồng.\nNhẫn trơn 9999 đi ngang chiều mua, giảm 200.000 đồng chiều bán.\nVàng thế giới quanh 3.700 USD/oz; chênh lệch SJC với thế giới khoảng 19,5 triệu đồng/lượng.',
    en: 'SJC bars rose VND 500,000 per tael on both sides this morning to 133.5–137.5 million.\nPlain 9999 rings were flat on the buy side and down VND 200,000 on the sell side.\nSpot gold traded near $3,700/oz; the SJC premium is about VND 19.5 million per tael.',
  },
};
fs.writeFileSync(path.join(dir, 'latest.json'), JSON.stringify(latest));

// history: 730 days random walk
const N = 730;
const days = [];
for (let i = N - 1; i >= 0; i--) days.push(new Date(Date.now() - i * 86400000).toISOString().slice(0, 10));
function walk(start, vol) { let v = start; return days.map(() => (v = v * (1 + (rnd() - 0.48) * vol))); }
const w = walk(2650, 0.012);
const scale = 3699.74 / w[w.length - 1];
const world = w.map((x) => x * scale);
const fx = days.map((_, i) => 25300 + i * 1.6);
function dom(id, prem, spread) {
  return days.map((d, i) => {
    const base = world[i] * fx[i] * 1.20565 * (1 + prem + Math.sin(i / 40) * 0.02);
    const sell = r1k(base), buy = r1k(base - spread);
    const j = () => r1k((rnd() - 0.5) * 600000);
    return [d, buy + j(), buy + 300000, buy - 300000, buy, sell + j(), sell + 300000, sell - 300000, sell];
  });
}
const series = [
  { id: 'pnj-sjc-hcm', brand: 'pnj', product: 'Vàng miếng SJC 999.9', kind: 'bar', region: 'HCM', d: dom('pnj-sjc-hcm', 0.15, 4000000) },
  { id: 'pnj-ring-hcm', brand: 'pnj', product: 'Nhẫn trơn PNJ 999.9', kind: 'ring', region: 'HCM', d: dom('pnj-ring-hcm', 0.12, 5000000) },
  { id: 'btmc-ring', brand: 'btmc', product: 'Nhẫn tròn trơn Vàng Rồng Thăng Long', kind: 'ring', region: 'HN', d: dom('btmc-ring', 0.125, 3700000).slice(400) },
];
for (const s of series) fs.writeFileSync(path.join(dir, 'history', s.id + '.json'), JSON.stringify({ v: 1, id: s.id, unit: 'VND/luong', days: s.d }));
const wd = days.map((d, i) => { const c = +world[i].toFixed(2); return [d, +(c * 0.998).toFixed(2), +(c * 1.006).toFixed(2), +(c * 0.993).toFixed(2), c, i % 50 === 0 ? null : Math.round(fx[i]), i % 3 === 0 ? null : Math.round(c * fx[i] * 1.20565)]; });
fs.writeFileSync(path.join(dir, 'history', 'world-xau.json'), JSON.stringify({ v: 1, id: 'world-xau', unit: 'USD/oz', days: wd }));
fs.writeFileSync(path.join(dir, 'history', 'index.json'), JSON.stringify({ v: 1, generated: latest.generated, series: [
  ...series.map((s) => ({ id: s.id, brand: s.brand, product: s.product, kind: s.kind, region: s.region, from: s.d[0][0], to: s.d[s.d.length - 1][0], n: s.d.length })),
  { id: 'world-xau', brand: 'world', product: 'XAU/USD', kind: 'world', region: '', from: days[0], to: days[N - 1], n: N },
] }));
console.log('mock gold data written to', dir);
