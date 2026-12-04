// Gold price hub data (/vi/gia-vang, /en/gold-price): Vietnamese domestic gold prices + world gold, history and the twice-daily
// summary. Sources and terms: docs/DECISIONS.md "Gold price hub: sources". Page contract: the header of assets/js/pages/gold.js.
//
// Domestic sources (public pages / feeds the dealers publish for their own price boards; keyless, server-side only, verified
// from the VPS 2026-12-04; ≤ 1 request/s per host):
//   pnj     edge-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=00      JSON, thousand đồng per chỉ (the pnj.com.vn board)
//           edge-api.pnj.io/ecom-frontend/v1/get-gold-price-history?date=YYYYMMDD  every price change of one day, thousand
//           đồng per lượng, per region (all regions carry the same price): backfills up to 2 years, BACKFILL_PER_RUN days a run
//   btmc    btmc.vn/Home/BGiaVang                                           HTML fragment, thousand đồng per chỉ (Hà Nội)
//   phuquy  phuquygroup.vn/                                                 HTML table, đồng per chỉ (Hà Nội)
//   mihong  www.mihong.vn/gia-vang-trong-nuoc                               server-rendered HTML, đồng per chỉ (TP.HCM)
//   sjc     sjc.com.vn/GoldPrice/Services/PriceService.ashx                 behind a Cloudflare browser challenge from the VPS
//           (HTTP 403); tried at most every SJC_RETRY_MS, never worked around. SJC bar prices come from the dealers meanwhile.
//   doji    banggia.doji.vn serves its price board only encrypted: not used (no public plain feed).
// World: XAU/USD from OANDA pricing when the chart relay has OANDA configured, else Swissquote's public bid/ask
// (lib/market/swissquote.mjs), else Hyperliquid PAXG mid (a gold token, ~0.4% off spot; last resort). USD/VND: Vietcombank's
// public exchange-rate XML (sell rate; the feed asks for ≤ 1 request / 5 min: we ask every VCB_EVERY_MS).
// "Giá thế giới quy đổi" = XAU/USD × USD/VND (VCB sell) × 1.20565 (1 lượng = 37.5 g = 1.20565 troy oz).
// World history backfill (once): COMEX GC front-month daily closes + USD/VND daily from the market relay (Yahoo), then our
// own polls (ICT days).
//
// Cadence: every 5 min from 07:30 to 22:00 ICT, hourly otherwise. Every price change is kept in SQLite (GOLD_DB_PATH, default
// /var/lib/backcomtrader/gold.db next to data/): tick (every change), day (daily open/high/low/close of buy and sell), item
// (last good quote per product, served with stale:true when its source fails).
// Files (hub data root, served at https://backcomtrader.vn/data/):
//   gold/latest.json               { v, generated, updated, unit:'VND/luong', next, hero, brands, sources, summary }
//   gold/history/index.json        { v, generated, series: [{ id, brand, product, kind, region, from, to, n }] }
//   gold/history/<id>.json         { v, id, unit:'VND/luong', days: [[day, bo, bh, bl, bc, so, sh, sl, sc]] }
//   gold/history/world-xau.json    { v, id, unit:'USD/oz', days: [[day, o, h, l, c, usdvnd, vndPerLuong]] }
//   gold/summary.json              { slot, day, at, vi, en }   (job gold_summary, 08:30 + 15:30 ICT)
// Summary: deterministic VI/EN text (no AI) at 08:30 and 15:30 ICT, posted to the Telegram admin chats (app.notifier.admin)
// and, when TELEGRAM_GOLD_CHAT_ID is set, to the gold group through the same bot (server/gold-telegram-setup.mjs).
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseSwissquote, SQ_BASE } from '../lib/market/swissquote.mjs';

export const meta = {
  provider: 'hub-gold', name: 'Gold prices (PNJ, BTMC, Phú Quý, Mi Hồng, SJC + world XAU/USD, Vietcombank USD/VND)', kind: 'poll',
  docs: 'docs/DECISIONS.md', env: ['GOLD_DB_PATH', 'TELEGRAM_GOLD_CHAT_ID'],
};

export const LUONG_OZ = 1.20565;           // 1 lượng = 37.5 g = 1.20565 troy oz
export const URLS = {
  pnj: 'https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=00',
  pnjHist: 'https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price-history?date=',
  btmc: 'https://btmc.vn/Home/BGiaVang',
  phuquy: 'https://phuquygroup.vn/',
  mihong: 'https://www.mihong.vn/gia-vang-trong-nuoc',
  sjc: 'https://sjc.com.vn/GoldPrice/Services/PriceService.ashx',
  // public JSON feeds behind the gold widgets of Tuổi Trẻ (cnnd), VnExpress and Dân Trí (they republish SJC / DOJI / BTMH)
  cnnd: 'https://eth.cnnd.vn/api-gold.htm?m=get_current_price&query=company%3D&active=1',
  vne: 'https://gw.vnexpress.net/cr/?name=tygia_vangv202206',
  dantri: 'https://webapi.dantri.com.vn/gia-vang',
  btmh: 'https://baotinmanhhai.vn/bang-gia-vang',
  ngoctham: 'https://ngoctham.com/bang-gia-vang/',
  vcb: 'https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx',
  sq: SQ_BASE + 'XAU/USD',
  hl: 'https://api.hyperliquid.xyz/info',
};
export const BRANDS = {
  sjc: { name: 'SJC', site: 'https://sjc.com.vn' },
  pnj: { name: 'PNJ', site: 'https://www.pnj.com.vn' },
  btmc: { name: 'Bảo Tín Minh Châu', site: 'https://btmc.vn' },
  phuquy: { name: 'Phú Quý', site: 'https://phuquygroup.vn' },
  mihong: { name: 'Mi Hồng', site: 'https://www.mihong.vn' },
  doji: { name: 'DOJI', site: 'https://doji.vn' },
  btmh: { name: 'Bảo Tín Mạnh Hải', site: 'https://baotinmanhhai.vn' },
  ngoctham: { name: 'Ngọc Thẩm', site: 'https://ngoctham.com' },
};
/** Where a republished price comes from (shown next to the brand: "theo Tuổi Trẻ"). */
export const VIA = {
  direct: null,
  cnnd: { name: 'Tuổi Trẻ', site: 'https://tuoitre.vn/gia-vang-hom-nay.html' },
  vne: { name: 'VnExpress', site: 'https://vnexpress.net/chu-de/gia-vang-1403' },
  dantri: { name: 'Dân Trí', site: 'https://dantri.com.vn/gia-vang.htm' },
};
export const REGIONS = { HCM: 'TP.HCM', HN: 'Hà Nội', DN: 'Đà Nẵng', MT: 'Miền Tây', TN: 'Tây Nguyên', DNB: 'Đông Nam Bộ', MB: 'Miền Bắc', MTR: 'Miền Trung', '': 'Toàn quốc' };
export const CROSS_TOL = 0.01, CROSS_MAX_GAP_S = 2 * 3600;           // two sources of the same price differing by more than 1% are logged
const MIN = 60_000, H = 60 * MIN, DAY = 24 * H, ICT = 7 * H;
export const BUSY_MS = 5 * MIN, QUIET_MS = H, VCB_EVERY_MS = 30 * MIN, SJC_RETRY_MS = 6 * H;
export const BACKFILL_DAYS = 730, BACKFILL_PER_RUN = 10;
export const SLOTS = [{ id: 'am', h: 8, m: 30 }, { id: 'pm', h: 15, m: 30 }];
const SLOT_LATE_MS = 3 * H;                // a slot missed by more than this (server down) is not posted any more
const UA = 'BackComTrader/1.0 (+https://backcomtrader.vn)';
const MIN_LUONG = 5_000_000, MAX_LUONG = 1_000_000_000; // sanity range for a price in đồng per lượng

// ---------------------------------------------------------------- small helpers
export const ictDay = (ms) => new Date(ms + ICT).toISOString().slice(0, 10);
const ictMinutes = (ms) => { const d = new Date(ms + ICT); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
/** Unix seconds of an ICT wall-clock time. */
const ictUnix = (y, mo, d, h = 0, mi = 0, s = 0) => Math.floor((Date.UTC(y, mo - 1, d, h, mi, s) - ICT) / 1000);

/** "04/12/2026 09:01:57", "04/12/2026 08:36", "10:07 04/12/2026" (ICT) -> unix s, or null. */
export function vnTime(str) {
  const s = String(str || '');
  let m = /(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(s);   // 2026-12-04 10:32:53.0 / 2026-12-04T09:18:00 (ICT)
  if (m) return ictUnix(+m[1], +m[2], +m[3], +m[4], +m[5], +(m[6] || 0));
  m = /(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i.exec(s);
  if (m) { let h = +m[4]; if (m[7]) h = (h % 12) + (/pm/i.test(m[7]) ? 12 : 0); return ictUnix(+m[3], +m[2], +m[1], h, +m[5], +(m[6] || 0)); }
  m = /(\d{1,2}):(\d{2})(?::(\d{2}))?\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  if (m) return ictUnix(+m[6], +m[5], +m[4], +m[1], +m[2], +(m[3] || 0));
  m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  return m ? ictUnix(+m[3], +m[2], +m[1]) : null;
}

/** First number in a cell: "13,500,000 ▲ 50,000" -> 13500000, "133.700" (dot thousands) -> 133700, "Liên hệ" -> null. */
export function num(v, { dotThousands = false } = {}) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const m = /\d[\d.,]*/.exec(String(v ?? ''));
  if (!m) return null;
  let t = m[0].replace(/[.,]$/, '');
  if (dotThousands) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  else t = t.replace(/,/g, '.');
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const decode = (s) => String(s).replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
  if (e[0] === '#') { const c = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(c) ? String.fromCodePoint(c) : m; }
  return ENT[e.toLowerCase()] ?? m;
});
const text = (html) => decode(String(html).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

/** Every <tr> of an HTML string as an array of its <td>/<th> texts. */
export function tableRows(html) {
  const rows = [];
  for (const tr of String(html).split(/<tr\b/i).slice(1)) {
    const body = tr.split(/<\/tr>/i)[0];
    const cells = [];
    const re = /<t[dh]\b[^>]*>([\s\S]*?)(?=<t[dh]\b|<\/t[dh]>|$)/gi;
    let m; while ((m = re.exec(body))) cells.push(text(m[1]));
    rows.push(cells);
  }
  return rows;
}

export function slugify(s) {
  return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '') || 'item';
}

/** kind + stable slug of a product name; null for products we do not list (silver, 0.1-chỉ coins). */
export function classify(name, purity = '') {
  const n = String(name).toLowerCase();
  if (/bạc|silver|ngân gia bảo/.test(n) || /đồng xu|xu vrtl|0\.1\b|tiểu kim cát/.test(n)) return null;
  const slug = slugify(purity && !String(name).includes(purity) ? `${name} ${purity}` : name);
  if (/nhẫn/.test(n)) return { kind: 'ring', slug };
  if (/miếng sjc|^sjc$|^vàng sjc( 1l|$)|^sjc 1l/.test(n)) return { kind: 'bar', slug: 'sjc' };
  if (/sjc/.test(n) && /\d\s*(chỉ|c\b|phân)/.test(n)) return { kind: 'bar', slug };
  if (/nguyên liệu|hệ thống|phi sjc|mua ngoài/.test(n)) return { kind: 'raw', slug };
  if (/trang sức|nữ trang|\b\d{1,2}k\b|\(\d{1,2}(\.\d)?k\)|^\d{2,3}$/.test(n)) return { kind: 'jewelry', slug };
  return { kind: 'bar', slug };
}

const plausible = (v) => (v != null && v >= MIN_LUONG && v <= MAX_LUONG ? Math.round(v) : null);
function mkItem(brand, region, name, purity, buy, sell, t, over = {}) {
  const c = over.slug ? { kind: over.kind, slug: over.slug } : classify(name, purity);
  if (!c) return null;
  const b = plausible(buy), s = plausible(sell);
  if (b == null && s == null) return null;
  return { id: `${brand}-${c.slug}-${region.toLowerCase() || 'vn'}`, brand, product: name, kind: c.kind, purity: purity || null, region, regionName: REGIONS[region] ?? region, buy: b, sell: s, t };
}

// ---------------------------------------------------------------- parsers (all return { t, items: [Item] })
// PNJ codes: our slug for the two series the page charts by default; the rest are slugged from the product name.
const PNJ_SLUG = { SJC: { slug: 'sjc', kind: 'bar' }, N24K: { slug: 'ring', kind: 'ring' }, KB: { slug: 'kim-bao', kind: 'bar' }, TL: { slug: 'phuc-loc-tai', kind: 'bar' }, PNJ: { slug: 'phuong-hoang', kind: 'bar' } };
const PNJ_SKIP = new Set(['RAW_9900']);
// names in the history feed that differ from the current feed's tensp
const PNJ_HIST_ALIAS = { SJC: 'SJC', PNJ: 'PNJ', '99.99': 'RAW_9999', '99': 'RAW_9900' };

function pnjPurity(name) { const m = /(\d{2,4}(?:\.\d{1,2})?)\s*(?:\((\d+(?:\.\d)?K)\))?\s*$/i.exec(name); return m ? (m[2] || m[1]) : null; }

export function parsePnj(j) {
  const t = vnTime(j?.updateDate);
  const items = [];
  for (const r of Array.isArray(j?.data) ? j.data : []) {
    if (!r || PNJ_SKIP.has(r.masp)) continue;
    const k = 10_000; // thousand đồng per chỉ -> đồng per lượng
    const it = mkItem('pnj', 'HCM', String(r.tensp || r.masp).trim(), pnjPurity(String(r.tensp || '')), num(r.giamua) != null ? num(r.giamua) * k : null, num(r.giaban) != null ? num(r.giaban) * k : null, t, PNJ_SLUG[r.masp] || {});
    if (it) { it.code = r.masp; items.push(it); }
  }
  return { t, items };
}

/**
 * One day of PNJ history -> { <item id>: [[t, buy, sell]…] } (thousand đồng per lượng in the feed). `known` maps the
 * product name (current feed tensp) and the history alias codes to item ids (from parsePnj / the item table).
 */
export function parsePnjHistory(j, known) {
  const out = {};
  for (const loc of Array.isArray(j?.locations) ? j.locations : []) {
    const name = String(loc?.name || '');
    const keep = name === 'TPHCM' || /nữ trang|nguyên liệu/i.test(name);
    if (!keep) continue;
    for (const g of loc.gold_type || []) {
      const id = known[PNJ_HIST_ALIAS[g.name] ? 'code:' + PNJ_HIST_ALIAS[g.name] : 'name:' + g.name];
      if (!id) continue;
      for (const d of g.data || []) {
        const t = vnTime(d.updated_at);
        const b = num(d.gia_mua, { dotThousands: true }), s = num(d.gia_ban, { dotThousands: true });
        if (!t) continue;
        const buy = plausible(b != null ? b * 1000 : null), sell = plausible(s != null ? s * 1000 : null);
        if (buy == null && sell == null) continue;
        (out[id] ||= []).push([t, buy, sell]);
      }
    }
  }
  for (const k of Object.keys(out)) out[k].sort((a, b) => a[0] - b[0]);
  return out;
}

export function parseBtmc(html) {
  const s = String(html);
  const t = vnTime((/Cập nhật lúc\s*([^<]+)/i.exec(text(s)) || [])[1]);
  const items = [];
  for (const cells of tableRows(s)) {
    const cs = cells.filter(Boolean);
    const pi = cs.findIndex((c) => /^\d{2,3}(\.\d)?\s*\(\d+k\)$/i.test(c));
    if (pi < 1) continue;
    const name = cs[pi - 1], purity = cs[pi].replace(/\s*\(.*$/, '');
    const k = 10_000; // thousand đồng per chỉ
    const b = num(cs[pi + 1]), sl = num(cs[pi + 2]);
    const it = mkItem('btmc', 'HN', titleCase(name), purity, b != null ? b * k : null, sl != null ? sl * k : null, t);
    if (it) items.push(it);
  }
  return { t, items };
}

export function parsePhuQuy(html) {
  const s = String(html);
  const t = vnTime((/cập nhật lần cuối lúc\s*([^<]+)/i.exec(s) || [])[1]);
  const perChi = /VNĐ\/Chỉ/i.test(s);
  const items = [];
  for (const cells of tableRows(s)) {
    if (cells.length < 2 || !cells[0] || /loại vàng/i.test(cells[0])) continue;
    const k = perChi ? 10 : 1;
    const b = num(cells[1]), sl = num(cells[2]);
    const it = mkItem('phuquy', 'HN', cells[0], pnjPurity(cells[0]), b != null ? b * k : null, sl != null ? sl * k : null, t);
    if (it) items.push(it);
  }
  return { t, items };
}

const MIHONG_NAMES = { SJC: ['Vàng miếng SJC', '999.9'], 999: ['Vàng 999 (24K)', '999'], 985: ['Vàng 985', '985'], 980: ['Vàng 980', '980'], 950: ['Vàng 950', '950'], 750: ['Vàng 750 (18K)', '18K'], 680: ['Vàng 680 (16K)', '16K'], 610: ['Vàng 610 (14.6K)', '14.6K'], 580: ['Vàng 580 (14K)', '14K'], 410: ['Vàng 410 (10K)', '10K'] };
export function parseMiHong(html) {
  const items = []; let tMax = null;
  for (const cells of tableRows(html)) {
    if (cells.length < 4 || !/VND\/chỉ/i.test(cells[1] || '')) continue;
    const code = cells[0].trim();
    const [name, purity] = MIHONG_NAMES[code] || [`Vàng ${code}`, code];
    const t = vnTime(cells[1]);
    if (t && (!tMax || t > tMax)) tMax = t;
    const b = num(cells[2]), sl = num(cells[3]);
    const over = code === '999' ? { slug: '999', kind: 'jewelry' } : code === 'SJC' ? {} : { slug: slugify(code), kind: 'jewelry' };
    const it = mkItem('mihong', 'HCM', name, purity, b != null ? b * 10 : null, sl != null ? sl * 10 : null, t, over);
    if (it) items.push(it);
  }
  return { t: tMax, items };
}

/** SJC PriceService JSON ({success, latestDate, data:[{TypeName, BranchName, BuyValue, SellValue}]}, đồng per lượng). */
const SJC_BRANCH = { 'hồ chí minh': 'HCM', 'hà nội': 'HN', 'đà nẵng': 'DN', 'miền tây': 'MT' };
export function parseSjc(j) {
  const t = vnTime(j?.latestDate);
  const items = [];
  for (const r of Array.isArray(j?.data) ? j.data : []) {
    const region = SJC_BRANCH[String(r.BranchName || '').toLowerCase().trim()];
    if (region === undefined) continue;
    const name = String(r.TypeName || '').trim();
    const over = /^vàng sjc 1l/i.test(name) ? { slug: 'sjc', kind: 'bar' } : /nhẫn/i.test(name) ? { slug: slugify(name), kind: 'ring' } : {};
    const it = mkItem('sjc', region, name, null, num(r.BuyValue), num(r.SellValue), t, over);
    if (it) items.push(it);
  }
  return { t, items };
}

// ---------------------------------------------------------------- republished feeds (news sites' gold widgets)
const ZONE = { 'hồ chí minh': 'HCM', 'hà nội': 'HN', 'miền bắc': 'MB', 'miền trung': 'MTR', 'miền tây': 'MT', 'đà nẵng': 'DN', 'tây nguyên': 'TN', 'đông nam bộ': 'DNB', 'toàn quốc': '' };
const brandKey = (company) => ({ SJC: 'sjc', DOJI: 'doji', PNJ: 'pnj', BTMC: 'btmc', BTMH: 'btmh', 'PHÚ QUÝ': 'phuquy', 'MI HỒNG': 'mihong' }[String(company || '').toUpperCase().trim()] || null);

/**
 * Tuổi Trẻ gold widget JSON (eth.cnnd.vn api-gold): {data: [{company, name: "<product>/<zone>", zone, buy, sell (đồng per
 * lượng), date (ICT)}]} -> { <brand>: { t, items } } for every company it carries (SJC, DOJI, PNJ, BTMC, BTMH).
 */
export function parseCnnd(j) {
  const out = {};
  for (const r of Array.isArray(j?.data) ? j.data : []) {
    const b = brandKey(r.company);
    if (!b || r.active === 0) continue;
    const region = ZONE[String(r.zone || '').toLowerCase().trim()];
    if (region === undefined) continue;
    const zone = String(r.zone || '').trim();
    const name = String(r.name || '').replace(zone && String(r.name || '').endsWith('/' + zone) ? '/' + zone : /$^/, '').trim();
    const t = vnTime(r.date);
    const o = (out[b] ||= { t: null, items: [] });
    const it = mkItem(b, region, b === 'btmc' || b === 'doji' ? titleCase(name) : name, null, num(r.buy), num(r.sell), t);
    if (it && !o.items.some((x) => x.id === it.id)) { o.items.push(it); if (t && (!o.t || t > o.t)) o.t = t; }
  }
  return out;
}

/** VnExpress gold widget JSON: SJC company prices (sjc_1l_10l, sjc_5c, sjc_2c_1c_5_phan, nu_trang_*), thousand đồng per lượng, daily. */
const VNE_SJC = { sjc_1l_10l: 'Vàng SJC 1L, 10L, 1KG', sjc_5c: 'Vàng SJC 5 chỉ', sjc_2c_1c_5_phan: 'Vàng SJC 0.5 chỉ, 1 chỉ, 2 chỉ', 'nu_trang_99.99percent': 'Nữ trang 99,99%', nu_trang_99percent: 'Nữ trang 99%' };
export function parseVne(j) {
  const g = j?.data?.data?.gold?.new || {};
  const items = []; let t = null;
  for (const [k, name] of Object.entries(VNE_SJC)) {
    const r = g[k]; if (!r) continue;
    const ti = vnTime(r.date_label);
    if (ti && (!t || ti > t)) t = ti;
    const it = mkItem('sjc', 'HCM', name, null, num(r.buy) != null ? num(r.buy) * 1000 : null, num(r.sell) != null ? num(r.sell) * 1000 : null, ti);
    if (it) items.push(it);
  }
  return { t, items, daily: true };
}

/** VnExpress's 30-day chart of the same SJC series -> { <item id>: [[day, buy, sell]] } (days before `today` only). */
export function vneHistory(j, today) {
  const ch = j?.data?.data?.chart || {}, out = {};
  for (const [k, name] of Object.entries(VNE_SJC)) {
    const c = classify(name); if (!c) continue;
    const id = `sjc-${c.slug}-hcm`;
    for (const r of Array.isArray(ch[k]) ? ch[k] : []) {
      const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(r?.date_label || '')); if (!m) continue;
      const day = `${m[3]}-${m[2]}-${m[1]}`;
      const b = plausible(num(r.buy) * 1000), s = plausible(num(r.sell) * 1000);
      if (day < today && (b != null || s != null)) (out[id] ||= []).push([day, b, s]);
    }
  }
  return out;
}

/** Dân Trí gold JSON: [{source: 'sjc'|'doji'|…, last: {prices: [{type, buyPrice, sellPrice}], sourceUpdatedAt (UTC)}}] -> one source. */
export function parseDantri(j, source) {
  const s = (Array.isArray(j) ? j : []).find((x) => x?.source === source);
  if (!s?.last) return { t: null, items: [] };
  const t = Math.floor(Date.parse(s.last.sourceUpdatedAt || s.last.updatedAt) / 1000) || null;
  const items = [];
  for (const p of s.last.prices || []) {
    const it = mkItem(source, '', titleCase(String(p.type || '').trim()), null, num(p.buyPrice), num(p.sellPrice) || null, t);
    if (it && !items.some((x) => x.id === it.id)) items.push(it);
  }
  return { t, items };
}

/** Bảo Tín Mạnh Hải /bang-gia-vang: role="row" grid, thousand đồng per chỉ ("13.350"), silver rows skipped. */
export function parseBtmh(html) {
  const s = String(html);
  const t = vnTime((/Cập nhật lúc\s*([\d-]+ [\d:.]+)/.exec(text(s)) || [])[1]);
  const items = [];
  for (const row of s.split(/role="row"/).slice(1)) {
    const spans = [...row.split(/role="row"/)[0].matchAll(/<span\b[^>]*>([^<]*)<\/span>/g)].map((m) => decode(m[1]).trim());
    if (spans.length < 3 || !/[a-zà-ỹ]/i.test(spans[0]) || !/^\d{2,3}(\.\d{1,2})?$/.test(spans[1] || '')) continue;
    const k = 10_000; // thousand đồng per chỉ
    const b = num(spans[2]), sl = /^\d{1,3}(\.\d{3})*$/.test(spans[3] || '') ? num(spans[3]) : null;
    const it = mkItem('btmh', 'HN', spans[0], null, b != null ? b * k : null, sl != null ? sl * k : null, t);
    if (it && !items.some((x) => x.id === it.id)) { it.purity = spans[1]; items.push(it); }
  }
  return { t, items };
}

/** Ngọc Thẩm /bang-gia-vang: table in đồng per chỉ, "Cập nhật ngày 04/12/2026 10:32 AM" (TP.HCM). */
export function parseNgocTham(html) {
  const s = String(html);
  const t = vnTime(text((/Cập nhật ngày[\s\S]{0,80}?<\/p>/i.exec(s) || [''])[0]));
  const perChi = /VND\/Chỉ/i.test(s);
  const items = [];
  for (const cells of tableRows(s)) {
    if (cells.length < 3 || /loại vàng/i.test(cells[0])) continue;
    const k = perChi ? 10 : 1, b = num(cells[1]), sl = num(cells[2]);
    const it = mkItem('ngoctham', 'HCM', cells[0], null, b != null ? b * k : null, sl != null ? sl * k : null, t);
    if (it) items.push(it);
  }
  return { t, items };
}

/** Vietcombank exchange-rate XML -> { buy, transfer, sell, t } for USD. */
export function parseVcb(xml) {
  const s = String(xml);
  const m = /<Exrate\s+CurrencyCode="USD"([^>]*)\/?>/i.exec(s);
  if (!m) return null;
  const a = (k) => num((new RegExp(`${k}="([^"]*)"`, 'i').exec(m[1]) || [])[1]);
  const dm = /<DateTime>\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})\s*(AM|PM)?/i.exec(s);
  let t = null;
  if (dm) { let h = +dm[4] % 12; if ((dm[7] || '').toUpperCase() === 'PM') h += 12; else if (!dm[7]) h = +dm[4]; t = ictUnix(+dm[3], +dm[1], +dm[2], h, +dm[5], +dm[6]); }
  const sell = a('Sell');
  return sell > 10_000 && sell < 100_000 ? { buy: a('Buy'), transfer: a('Transfer'), sell, t } : null;
}

function titleCase(s) {
  return String(s).toLowerCase().replace(/(^|[\s(])(\p{L})/gu, (m, p, c) => p + c.toUpperCase())
    .replace(/\b(Sjc|Vrtl|Tt|Avpl|Pnj|Btmc|Btmh|Doji)\b/gi, (w) => w.toUpperCase());
}

// ---------------------------------------------------------------- storage
export function dbPath(ctx) {
  const env = ctx.env || {};
  if (env.GOLD_DB_PATH) return env.GOLD_DB_PATH;
  return join(dirname(ctx.store.root), 'gold.db');
}
export function openDb(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout = 15000; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;
    CREATE TABLE IF NOT EXISTS item (id TEXT PRIMARY KEY, brand TEXT NOT NULL, product TEXT NOT NULL, kind TEXT NOT NULL, purity TEXT,
      region TEXT NOT NULL, code TEXT, buy INTEGER, sell INTEGER, t INTEGER, seen INTEGER NOT NULL, ord INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS tick (item TEXT NOT NULL, t INTEGER NOT NULL, buy INTEGER, sell INTEGER, PRIMARY KEY (item, t)) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS day (item TEXT NOT NULL, day TEXT NOT NULL, bo INTEGER, bh INTEGER, bl INTEGER, bc INTEGER,
      so INTEGER, sh INTEGER, sl INTEGER, sc INTEGER, PRIMARY KEY (item, day)) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS world_day (day TEXT PRIMARY KEY, o REAL, h REAL, l REAL, c REAL, usdvnd REAL, src TEXT);
    CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT);`);
  return db;
}
export const kvGet = (db, k, d = null) => { const r = db.prepare('SELECT v FROM kv WHERE k = ?').get(k); if (!r) return d; try { return JSON.parse(r.v); } catch { return d; } };
export const kvSet = (db, k, v) => db.prepare('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').run(k, JSON.stringify(v));

const hi = (a, b) => (a == null ? b : b == null ? a : Math.max(a, b));
const lo = (a, b) => (a == null ? b : b == null ? a : Math.min(a, b));

/** Store one quote: item row, a tick when the price changed, the day's OHLC (day = ICT date of nowMs). */
export function storeQuote(db, it, nowMs, ord = 0) {
  const nowS = Math.floor(nowMs / 1000);
  db.prepare(`INSERT INTO item (id, brand, product, kind, purity, region, code, buy, sell, t, seen, ord) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET product = excluded.product, kind = excluded.kind, purity = excluded.purity, code = excluded.code,
      buy = excluded.buy, sell = excluded.sell, t = excluded.t, seen = excluded.seen, ord = excluded.ord`)
    .run(it.id, it.brand, it.product, it.kind, it.purity, it.region, it.code || null, it.buy, it.sell, it.t || nowS, nowS, ord);
  const last = db.prepare('SELECT buy, sell FROM tick WHERE item = ? ORDER BY t DESC LIMIT 1').get(it.id);
  if (!last || last.buy !== it.buy || last.sell !== it.sell) db.prepare('INSERT OR IGNORE INTO tick (item, t, buy, sell) VALUES (?,?,?,?)').run(it.id, Math.max(it.t || nowS, 0), it.buy, it.sell);
  const day = ictDay(nowMs);
  const d = db.prepare('SELECT * FROM day WHERE item = ? AND day = ?').get(it.id, day);
  if (!d) db.prepare('INSERT INTO day (item, day, bo, bh, bl, bc, so, sh, sl, sc) VALUES (?,?,?,?,?,?,?,?,?,?)').run(it.id, day, it.buy, it.buy, it.buy, it.buy, it.sell, it.sell, it.sell, it.sell);
  else {
    const n = { bh: hi(d.bh, it.buy), bl: lo(d.bl, it.buy), bc: it.buy ?? d.bc, sh: hi(d.sh, it.sell), sl: lo(d.sl, it.sell), sc: it.sell ?? d.sc, bo: d.bo ?? it.buy, so: d.so ?? it.sell };
    if (n.bh === d.bh && n.bl === d.bl && n.bc === d.bc && n.sh === d.sh && n.sl === d.sl && n.sc === d.sc && n.bo === d.bo && n.so === d.so) return false;
    db.prepare('UPDATE day SET bo=?, bh=?, bl=?, bc=?, so=?, sh=?, sl=?, sc=? WHERE item = ? AND day = ?').run(n.bo, n.bh, n.bl, n.bc, n.so, n.sh, n.sl, n.sc, it.id, day);
  }
  return true;
}

/** Store a backfilled day from its ticks ([[t, buy, sell]] ascending). Never touches today or a day we already hold. */
export function storeHistoryDay(db, id, day, ticks) {
  if (!ticks.length || db.prepare('SELECT 1 FROM day WHERE item = ? AND day = ?').get(id, day)) return false;
  const ins = db.prepare('INSERT OR IGNORE INTO tick (item, t, buy, sell) VALUES (?,?,?,?)');
  let bo = null, bh = null, bl = null, bc = null, so = null, sh = null, sl = null, sc = null;
  for (const [t, b, s] of ticks) {
    ins.run(id, t, b, s);
    if (b != null) { bo ??= b; bh = hi(bh, b); bl = lo(bl, b); bc = b; }
    if (s != null) { so ??= s; sh = hi(sh, s); sl = lo(sl, s); sc = s; }
  }
  db.prepare('INSERT INTO day (item, day, bo, bh, bl, bc, so, sh, sl, sc) VALUES (?,?,?,?,?,?,?,?,?,?)').run(id, day, bo, bh, bl, bc, so, sh, sl, sc);
  return true;
}

/** Previous-day close (before `day`) of an item: { buy, sell } or null. */
export function prevClose(db, id, day) {
  const r = db.prepare('SELECT bc, sc FROM day WHERE item = ? AND day < ? ORDER BY day DESC LIMIT 1').get(id, day);
  return r ? { buy: r.bc, sell: r.sc } : null;
}

export function storeWorld(db, day, price, usdvnd, src) {
  const d = db.prepare('SELECT * FROM world_day WHERE day = ?').get(day);
  if (!d) db.prepare('INSERT INTO world_day (day, o, h, l, c, usdvnd, src) VALUES (?,?,?,?,?,?,?)').run(day, price, price, price, price, usdvnd, src);
  else db.prepare('UPDATE world_day SET h = ?, l = ?, c = ?, usdvnd = COALESCE(?, usdvnd), src = ? WHERE day = ?').run(Math.max(d.h, price), Math.min(d.l, price), price, usdvnd, src, day);
}

// ---------------------------------------------------------------- fetching
/** Per-host pacing: at most one request per second to each host. */
function pacer(gapMs = 1100, now = Date.now) {
  const last = new Map();
  return async (url) => {
    const h = new URL(url).host, wait = (last.get(h) || 0) + gapMs - now();
    if (wait > 0) await new Promise((r) => { const t = setTimeout(r, wait); t.unref?.(); });
    last.set(h, now());
  };
}

async function getText(ctx, rt, url, opt = {}) {
  await rt.pace(url);
  return ctx.get(url, { as: 'text', retries: 1, timeoutMs: 15_000, ua: UA, ...opt });
}
async function getJson(ctx, rt, url, opt = {}) {
  await rt.pace(url);
  return ctx.get(url, { retries: 1, timeoutMs: 15_000, ua: UA, ...opt });
}

/** A shared feed fetched at most once per run (the news widgets carry several brands). */
function feed(ctx, rt, key) {
  rt.feeds ||= {};
  return (rt.feeds[key] ||= getJson(ctx, rt, URLS[key]));
}
const FRESH_S = 36 * 3600;  // a republished price older than this is not used (Dân Trí's feed lags a day at times)
function fresh(ctx, r) {
  if (!r.items.length) throw new Error('no prices parsed');
  if (r.t && ctx.now() / 1000 - r.t > FRESH_S) throw new Error(`stale (${new Date(r.t * 1000).toISOString().slice(0, 16)}Z)`);
  return r;
}
/** Per brand: providers tried in order; the first that answers wins. via = null (the dealer's own board) or a VIA key. */
export const SOURCES = {
  sjc: [
    { via: 'direct', gate: 'sjc_next', fn: async (ctx, rt) => {
      await rt.pace(URLS.sjc);
      const body = await ctx.get(URLS.sjc, { method: 'POST', body: 'method=GetCurrentGoldPricesByBranch&BranchId=1', headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8' }, retries: 0, timeoutMs: 15_000, ua: UA });
      return parseSjc(body);
    } },
    { via: 'cnnd', fn: async (ctx, rt) => fresh(ctx, parseCnnd(await feed(ctx, rt, 'cnnd')).sjc || { t: null, items: [] }) },
    { via: 'vne', fn: async (ctx, rt) => fresh(ctx, parseVne(await feed(ctx, rt, 'vne'))) },
  ],
  doji: [
    { via: 'cnnd', fn: async (ctx, rt) => fresh(ctx, parseCnnd(await feed(ctx, rt, 'cnnd')).doji || { t: null, items: [] }) },
    { via: 'dantri', fn: async (ctx, rt) => fresh(ctx, parseDantri(await feed(ctx, rt, 'dantri'), 'doji')) },
  ],
  pnj: [{ via: 'direct', fn: async (ctx, rt) => parsePnj(await getJson(ctx, rt, URLS.pnj)) }],
  btmc: [{ via: 'direct', fn: async (ctx, rt) => parseBtmc(await getText(ctx, rt, URLS.btmc)) }],
  btmh: [
    { via: 'direct', fn: async (ctx, rt) => parseBtmh(await getText(ctx, rt, URLS.btmh)) },
    { via: 'cnnd', fn: async (ctx, rt) => fresh(ctx, parseCnnd(await feed(ctx, rt, 'cnnd')).btmh || { t: null, items: [] }) },
  ],
  phuquy: [{ via: 'direct', fn: async (ctx, rt) => parsePhuQuy(await getText(ctx, rt, URLS.phuquy)) }],
  mihong: [{ via: 'direct', fn: async (ctx, rt) => parseMiHong(await getText(ctx, rt, URLS.mihong)) }],
  ngoctham: [{ via: 'direct', fn: async (ctx, rt) => parseNgocTham(await getText(ctx, rt, URLS.ngoctham)) }],
};
export const BRAND_ORDER = ['sjc', 'doji', 'pnj', 'btmc', 'btmh', 'phuquy', 'mihong', 'ngoctham'];

/** Fetch one brand through its providers. Returns { r, via, errors }. */
async function fetchBrand(ctx, rt, db, b, nowMs) {
  const errors = [];
  for (const p of SOURCES[b]) {
    if (p.gate && kvGet(db, p.gate, 0) > nowMs) { errors.push(`${p.via}: blocked (Cloudflare challenge), next try later`); continue; }
    try {
      const r = await p.fn(ctx, rt);
      if (!r.items.length) throw new Error('no prices parsed');
      if (p.gate) kvSet(db, p.gate, 0);
      return { r, via: p.via, errors };
    } catch (e) {
      errors.push(`${p.via}: ${String(e.message || e).slice(0, 120)}`);
      if (p.gate) kvSet(db, p.gate, nowMs + SJC_RETRY_MS);
    }
  }
  return { r: null, via: null, errors };
}

/**
 * Cross-checks of the same price from two sources (dealer board vs a newspaper's copy, or two newspapers): the sell price of
 * each item id present in both. Returns [{ id, a, b, av, bv, diffPct }] for pairs that differ by more than CROSS_TOL.
 */
export function crossCheck(pairs) {
  const out = [];
  for (const { a, b, itemsA, itemsB, tA, tB } of pairs) {
    if (tA && tB && Math.abs(tA - tB) > CROSS_MAX_GAP_S) continue; // copies taken hours apart may differ legitimately
    const key = (x) => x.id.replace(/-[a-z]+$/, ''); // regions differ between copies ("Toàn quốc" vs the dealer's city)
    const byId = new Map((itemsB || []).map((x) => [key(x), x]));
    for (const x of itemsA || []) {
      const y = byId.get(key(x));
      if (!y || !x.sell || !y.sell) continue;
      const d = Math.abs(x.sell - y.sell) / Math.min(x.sell, y.sell);
      if (d > CROSS_TOL) out.push({ id: x.id, a, b, av: x.sell, bv: y.sell, diffPct: +(d * 100).toFixed(2) });
    }
  }
  return out;
}

async function worldPrice(ctx, rt) {
  const errs = [];
  const o = ctx.market?.oanda;
  if (o && o.ready) {
    try {
      const [p] = await o.pricing(['XAU_USD']);
      const bid = +p?.bid, ask = +p?.ask, mid = +p?.mid || (bid + ask) / 2;
      if (mid > 0) return { usd: +mid.toFixed(3), bid: bid || null, ask: ask || null, t: p.t ? Math.floor(+p.t > 1e12 ? p.t / 1000 : p.t) : Math.floor(ctx.now() / 1000), src: 'oanda' };
    } catch (e) { errs.push('oanda ' + e.message); }
  }
  try {
    const q = parseSwissquote(await getJson(ctx, rt, URLS.sq));
    if (q) return { usd: q.mid, bid: q.bid, ask: q.ask, t: q.t, src: 'swissquote' };
    errs.push('swissquote: no price');
  } catch (e) { errs.push('swissquote ' + e.message); }
  try {
    await rt.pace(URLS.hl);
    const j = await ctx.get(URLS.hl, { method: 'POST', body: JSON.stringify({ type: 'allMids' }), retries: 0, timeoutMs: 10_000 });
    const p = num(j?.PAXG);
    if (p > 0) return { usd: p, bid: null, ask: null, t: Math.floor(ctx.now() / 1000), src: 'hyperliquid-paxg' };
    errs.push('hyperliquid: no PAXG');
  } catch (e) { errs.push('hyperliquid ' + e.message); }
  throw new Error(errs.join('; '));
}

// ---------------------------------------------------------------- refresh
export function nextDelay(nowMs) {
  const m = ictMinutes(nowMs);
  if (m >= 7 * 60 + 30 && m < 22 * 60) return BUSY_MS;
  const toOpen = ((7 * 60 + 30 - m + 1440) % 1440) * MIN - (nowMs % MIN);
  return Math.max(MIN, Math.min(QUIET_MS, toOpen));
}

function itemsFromDb(db, brand) {
  return db.prepare('SELECT * FROM item WHERE brand = ? ORDER BY ord, id').all(brand).map((r) => ({ id: r.id, brand: r.brand, product: r.product, kind: r.kind, purity: r.purity, region: r.region, regionName: REGIONS[r.region] ?? r.region, buy: r.buy, sell: r.sell, t: r.t, code: r.code }));
}

/** PNJ history backfill: up to BACKFILL_PER_RUN older days per run, newest first, until BACKFILL_DAYS are held. */
export async function backfillPnj(ctx, rt, db, nowMs, dirty) {
  const today = ictDay(nowMs), stop = addDays(today, -BACKFILL_DAYS);
  const known = {};
  for (const r of db.prepare("SELECT id, product, code FROM item WHERE brand = 'pnj'").all()) { known['name:' + r.product] = r.id; if (r.code) known['code:' + r.code] = r.id; }
  if (!Object.keys(known).length) return 0;
  let cur = kvGet(db, 'pnj_bf_next', addDays(today, -1)), n = 0;
  while (n < BACKFILL_PER_RUN && cur >= stop) {
    const j = await getJson(ctx, rt, URLS.pnjHist + cur.replace(/-/g, ''));
    const byItem = parsePnjHistory(j, known);
    for (const [id, ticks] of Object.entries(byItem)) {
      const own = ticks.filter((x) => ictDay(x[0] * 1000) === cur);
      if (storeHistoryDay(db, id, cur, own)) dirty.add(id);
    }
    cur = addDays(cur, -1); n++;
    kvSet(db, 'pnj_bf_next', cur);
  }
  return n;
}

/** World history backfill (once): COMEX GC daily + USD/VND daily from the market relay; never overwrites our own days. */
export async function backfillWorld(ctx, db) {
  if (!ctx.market || kvGet(db, 'world_bf_done')) return 0;
  const gc = await ctx.market.bars('FUT:GC', '1d', { limit: 800 });
  let fx = [];
  try { fx = (await ctx.market.bars('FX:USDVND', '1d', { limit: 800 })).bars || []; } catch { /* converted values stay null */ }
  const fxBy = new Map(fx.map((b) => [new Date(b.t * 1000).toISOString().slice(0, 10), b.c]));
  const ins = db.prepare('INSERT OR IGNORE INTO world_day (day, o, h, l, c, usdvnd, src) VALUES (?,?,?,?,?,?,?)');
  let n = 0;
  for (const b of gc.bars || []) {
    const day = new Date(b.t * 1000).toISOString().slice(0, 10);
    if (!(b.c > 0)) continue;
    if (ins.run(day, b.o, b.h, b.l, b.c, fxBy.get(day) ?? null, 'comex-gc').changes) n++;
  }
  if ((gc.bars || []).length) kvSet(db, 'world_bf_done', ctx.now());
  return n;
}

const HERO_PICK = {
  sjc: [['sjc', 'sjc-sjc-hcm'], ['doji', 'doji-sjc-vn'], ['pnj', 'pnj-sjc-hcm'], ['btmc', 'btmc-sjc-hn'], ['phuquy', 'phuquy-sjc-hn'], ['mihong', 'mihong-sjc-hcm']],
  ring: [['pnj', 'pnj-ring-hcm']],       // else the first ring of BRAND_ORDER
};

function withChange(db, it, today) {
  const p = prevClose(db, it.id, today);
  return { ...it, chgBuy: p && it.buy != null && p.buy != null ? it.buy - p.buy : null, chgSell: p && it.sell != null && p.sell != null ? it.sell - p.sell : null };
}

/** Everything the page shows, from the database + this run's source states. */
export function buildLatest(db, { nowMs, states, world, fx, summary, checks = null }) {
  const today = ictDay(nowMs);
  const brands = [];
  const all = new Map();
  for (const b of BRAND_ORDER) {
    const st = states[b] || { ok: false, error: 'not fetched' };
    const items = itemsFromDb(db, b).map((it) => withChange(db, it, today));
    for (const it of items) { it.hist = true; delete it.code; all.set(it.id, it); }
    if (!items.length && !st.ok) continue;
    const via = VIA[st.via] || null;
    brands.push({ id: b, name: BRANDS[b].name, site: BRANDS[b].site, via: via ? via.name : null, viaUrl: via ? via.site : null, ok: !!st.ok, stale: !st.ok, error: st.ok ? null : st.error || null, t: items.reduce((m, x) => Math.max(m, x.t || 0), 0) || null, fetched: st.at || null, items });
  }
  const pick = (list) => {
    for (const [b, id] of list) { const it = all.get(id); if (it && it.sell != null) return { buy: it.buy, sell: it.sell, chgBuy: it.chgBuy, chgSell: it.chgSell, src: b, srcName: srcName(b), via: viaOf(b), id, t: it.t }; }
    return null;
  };
  const srcName = (b) => BRANDS[b].name, viaOf = (b) => VIA[states[b]?.via]?.name || null;
  const sjc = pick(HERO_PICK.sjc);
  const ring = pick(HERO_PICK.ring) || (() => { for (const it of all.values()) if (it.kind === 'ring' && it.sell != null) return { buy: it.buy, sell: it.sell, chgBuy: it.chgBuy, chgSell: it.chgSell, src: it.brand, srcName: srcName(it.brand), via: viaOf(it.brand), id: it.id, t: it.t }; return null; })();
  let w = null;
  if (world) {
    const prev = db.prepare('SELECT c FROM world_day WHERE day < ? ORDER BY day DESC LIMIT 1').get(today);
    const vnd = fx?.sell ? Math.round(world.usd * fx.sell * LUONG_OZ) : null;
    w = { ...world, prevClose: prev?.c ?? null, chg: prev ? +(world.usd - prev.c).toFixed(2) : null, chgPct: prev ? +((world.usd - prev.c) / prev.c * 100).toFixed(2) : null, vnd, vndChi: vnd ? Math.round(vnd / 10) : null };
  }
  const sp = (x) => (x && w?.vnd ? { abs: x.sell - w.vnd, pct: +((x.sell - w.vnd) / w.vnd * 100).toFixed(2) } : null);
  const s1 = sp(sjc), s2 = sp(ring);
  const spread = s1 || s2 ? { sjc: s1?.abs ?? null, sjcPct: s1?.pct ?? null, ring: s2?.abs ?? null, ringPct: s2?.pct ?? null } : null;
  const sources = [...BRAND_ORDER.map((b) => ({ id: b, name: BRANDS[b].name, via: VIA[states[b]?.via]?.name || null, ok: !!states[b]?.ok, error: states[b]?.ok ? null : states[b]?.error || null, note: states[b]?.note || null, at: states[b]?.at || null })),
    { id: 'vcb', name: 'Vietcombank', ok: !!fx, error: fx ? null : states.vcb?.error || 'no rate', at: fx?.fetched || null },
    { id: 'world', name: world ? ({ oanda: 'OANDA', swissquote: 'Swissquote', 'hyperliquid-paxg': 'Hyperliquid (PAXG)' }[world.src] || world.src) : 'XAU/USD', ok: !!world, error: world ? null : states.world?.error || null, at: world?.t || null }];
  return {
    v: 1, generated: new Date(nowMs).toISOString(), updated: Math.floor(nowMs / 1000), unit: 'VND/luong', next: Math.floor((nowMs + nextDelay(nowMs)) / 1000),
    hero: { sjc, ring, world: w, fx: fx ? { usdvnd: fx.sell, buy: fx.buy, transfer: fx.transfer, t: fx.t, src: 'vcb' } : null, spread },
    brands, sources, checks, summary: summary || null,
  };
}

export function historyFile(db, id) {
  const days = db.prepare('SELECT * FROM day WHERE item = ? ORDER BY day').all(id).map((d) => [d.day, d.bo, d.bh, d.bl, d.bc, d.so, d.sh, d.sl, d.sc]);
  return { v: 1, id, unit: 'VND/luong', days };
}
export function worldFile(db) {
  const rows = db.prepare('SELECT * FROM world_day ORDER BY day').all();
  const firstOwn = rows.find((r) => r.src !== 'comex-gc');
  return {
    v: 1, id: 'world-xau', unit: 'USD/oz', note: 'COMEX GC front-month daily closes (via the market relay) before ' + (firstOwn ? firstOwn.day : 'our own polls') + ', then XAU/USD spot polls (ICT days)',
    days: rows.map((r) => [r.day, r.o, r.h, r.l, r.c, r.usdvnd ?? null, r.usdvnd ? Math.round(r.c * r.usdvnd * LUONG_OZ) : null]),
  };
}
export function historyIndex(db, nowMs) {
  const series = db.prepare(`SELECT i.id, i.brand, i.product, i.kind, i.region, MIN(d.day) AS f, MAX(d.day) AS l, COUNT(d.day) AS n
    FROM item i JOIN day d ON d.item = i.id GROUP BY i.id ORDER BY i.brand, i.ord, i.id`).all()
    .map((r) => ({ id: r.id, brand: r.brand, product: r.product, kind: r.kind, region: r.region, from: r.f, to: r.l, n: r.n }));
  const w = db.prepare('SELECT MIN(day) AS f, MAX(day) AS l, COUNT(*) AS n FROM world_day').get();
  if (w.n) series.push({ id: 'world-xau', brand: 'world', product: 'XAU/USD', kind: 'world', region: '', from: w.f, to: w.l, n: w.n });
  return { v: 1, generated: new Date(nowMs).toISOString(), series };
}

/** One poll. rt: { db, pace, states } kept between runs. */
export async function refresh(ctx, rt) {
  const nowMs = ctx.now();
  rt.db ||= openDb(rt.dbPath || dbPath(ctx));
  rt.pace ||= pacer(rt.paceMs ?? 1100);
  const db = rt.db, dirty = new Set(), states = rt.states ||= {};
  const at = Math.floor(nowMs / 1000);
  let okBrands = 0;
  rt.feeds = {};
  const got = {};
  for (const b of BRAND_ORDER) {
    const { r, via, errors } = await fetchBrand(ctx, rt, db, b, nowMs);
    if (r) {
      // a brand that switched provider keeps only the products this provider lists (others would freeze as stale rows)
      const prevVia = kvGet(db, 'via:' + b, null);
      if (prevVia && prevVia !== via) db.prepare('DELETE FROM item WHERE brand = ? AND id NOT IN (' + r.items.map(() => '?').join(',') + ')').run(b, ...r.items.map((x) => x.id));
      kvSet(db, 'via:' + b, via);
      r.items.forEach((it, i) => { if (storeQuote(db, it, nowMs, i)) dirty.add(it.id); });
      states[b] = { ok: true, at, n: r.items.length, via, note: errors.length ? errors.join('; ').slice(0, 200) : null };
      got[b] = r.items;
      okBrands++;
    } else states[b] = { ok: false, error: errors.join('; ').slice(0, 240) || 'no provider', at, via: kvGet(db, 'via:' + b, null) };
  }
  // cross-checks: the same prices from a second source
  const opt = async (key, parse) => { try { return parse(await feed(ctx, rt, key)); } catch { return null; } };
  const cn = await opt('cnnd', parseCnnd), vn = await opt('vne', parseVne), dt = await opt('dantri', (j) => parseDantri(j, 'doji'));
  const ok36 = (x) => x && x.items.length && (!x.t || nowMs / 1000 - x.t <= FRESH_S);
  const pairs = [];
  if (ok36(cn?.sjc) && ok36(vn)) pairs.push({ a: 'SJC·Tuổi Trẻ', b: 'SJC·VnExpress', itemsA: cn.sjc.items, itemsB: vn.items }); // VnExpress is daily: no time gap check
  if (ok36(cn?.doji) && ok36(dt)) pairs.push({ a: 'DOJI·Tuổi Trẻ', b: 'DOJI·Dân Trí', itemsA: cn.doji.items, itemsB: dt.items, tA: cn.doji.t, tB: dt.t });
  for (const b of ['pnj', 'btmc', 'btmh']) if (got[b] && states[b].via === 'direct' && ok36(cn?.[b])) pairs.push({ a: BRANDS[b].name, b: BRANDS[b].name + '·Tuổi Trẻ', itemsA: got[b], itemsB: cn[b].items, tA: Math.max(...got[b].map((x) => x.t || 0)) || null, tB: cn[b].t });
  // SJC company history: VnExpress's 30-day chart fills days we do not hold yet (one price per day)
  try {
    const held = new Set(db.prepare("SELECT id FROM item WHERE brand = 'sjc'").all().map((x) => x.id));
    for (const [id, days] of Object.entries(vneHistory(await feed(ctx, rt, 'vne'), ictDay(nowMs)))) {
      if (!held.has(id)) continue;
      for (const [day, b, s] of days) if (storeHistoryDay(db, id, day, [[Date.parse(day + 'T05:00:00Z') / 1000, b, s]])) dirty.add(id);
    }
  } catch { /* VnExpress down: history waits for the next run */ }
  const checks = crossCheck(pairs);
  for (const c of checks) ctx.log.warn?.(`[hub-data] gold cross-check: ${c.id} sell ${c.a}=${c.av} vs ${c.b}=${c.bv} (${c.diffPct}% apart)`);
  rt.checks = { at, pairs: pairs.length, mismatches: checks };
  // USD/VND (Vietcombank asks for ≤ 1 request / 5 min)
  let fx = kvGet(db, 'vcb', null);
  if (!fx || nowMs - (fx.fetchedMs || 0) >= VCB_EVERY_MS) {
    try { const v = parseVcb(await getText(ctx, rt, URLS.vcb)); if (!v) throw new Error('USD rate not found'); fx = { ...v, fetchedMs: nowMs, fetched: at }; kvSet(db, 'vcb', fx); states.vcb = { ok: true, at }; } catch (e) { states.vcb = { ok: false, error: e.message, at }; }
  }
  let world = null;
  try { world = await worldPrice(ctx, rt); storeWorld(db, ictDay(nowMs), world.usd, fx?.sell ?? null, world.src); states.world = { ok: true, at }; } catch (e) { states.world = { ok: false, error: e.message.slice(0, 200), at }; }
  let bf = 0, wbf = 0;
  try { bf = await backfillPnj(ctx, rt, db, nowMs, dirty); } catch (e) { ctx.log.warn?.(`[hub-data] gold pnj backfill: ${e.message}`); }
  try { wbf = await backfillWorld(ctx, db); } catch (e) { ctx.log.warn?.(`[hub-data] gold world backfill: ${e.message}`); }
  if (!okBrands && !world) throw new Error(`all sources failed: ${BRAND_ORDER.map((b) => `${b} ${states[b]?.error || '-'}`).join('; ')}`);
  // outputs
  const first = !rt.wrote;
  const ids = first ? db.prepare('SELECT DISTINCT item FROM day').all().map((r) => r.item) : [...dirty];
  for (const id of ids) await ctx.write(`gold/history/${id}.json`, historyFile(db, id));
  await ctx.write('gold/history/world-xau.json', worldFile(db));
  await ctx.write('gold/history/index.json', historyIndex(db, nowMs));
  const latest = buildLatest(db, { nowMs, states, world, fx, summary: kvGet(db, 'summary', null), checks: rt.checks });
  await ctx.write('gold/latest.json', latest);
  rt.wrote = true; rt.latest = latest;
  const fail = BRAND_ORDER.filter((b) => !states[b]?.ok);
  const vias = BRAND_ORDER.filter((b) => states[b]?.ok && states[b].via !== 'direct').map((b) => `${b}<${states[b].via}`);
  return `brands=${okBrands}/${BRAND_ORDER.length}${fail.length ? ' failed=[' + fail.join(',') + ']' : ''}${vias.length ? ' via=[' + vias.join(',') + ']' : ''} checks=${rt.checks.pairs}${rt.checks.mismatches.length ? ' MISMATCH=' + rt.checks.mismatches.length : ''} world=${world ? world.src + ' ' + world.usd : 'FAIL'} usdvnd=${fx?.sell ?? '-'} files=${ids.length + 3} backfill=${bf}d${wbf ? ' world+' + wbf : ''}`;
}

// ---------------------------------------------------------------- daily summary (no AI)
const vnM = (v) => (v == null ? '–' : (v / 1e6).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 2 }));
const enM = (v) => (v == null ? '–' : (v / 1e6).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 2 }));
const chgVi = (c) => (c == null ? '' : c === 0 ? ' (không đổi so với hôm qua)' : ` (${c > 0 ? 'tăng' : 'giảm'} ${vnM(Math.abs(c))} triệu so với hôm qua)`);
const chgEn = (c) => (c == null ? '' : c === 0 ? ' (unchanged vs yesterday)' : ` (${c > 0 ? 'up' : 'down'} ${enM(Math.abs(c))}M vs yesterday)`);

/** Deterministic VI + EN summary text of a latest.json. */
export function summaryText(latest, slot, nowMs) {
  const h = latest?.hero || {};
  const d = new Date(nowMs + ICT);
  const dd = `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
  const hm = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  const vi = [`Giá vàng ${slot === 'am' ? 'sáng' : 'chiều'} ${dd} (${hm})`];
  const en = [`Gold prices, ${slot === 'am' ? 'morning' : 'afternoon'} ${dd} (${hm} ICT)`];
  if (h.sjc) {
    vi.push(`• Vàng miếng SJC (${h.sjc.srcName}${h.sjc.via ? ', theo ' + h.sjc.via : ''}): mua ${vnM(h.sjc.buy)} – bán ${vnM(h.sjc.sell)} triệu đồng/lượng${chgVi(h.sjc.chgSell)}`);
    en.push(`• SJC gold bar (${h.sjc.srcName}${h.sjc.via ? ', via ' + h.sjc.via : ''}): buy ${enM(h.sjc.buy)} – sell ${enM(h.sjc.sell)} million VND/tael${chgEn(h.sjc.chgSell)}`);
  }
  if (h.ring) {
    vi.push(`• Nhẫn trơn 9999 (${h.ring.srcName}${h.ring.via ? ', theo ' + h.ring.via : ''}): mua ${vnM(h.ring.buy)} – bán ${vnM(h.ring.sell)} triệu đồng/lượng${chgVi(h.ring.chgSell)}`);
    en.push(`• Plain 9999 ring (${h.ring.srcName}${h.ring.via ? ', via ' + h.ring.via : ''}): buy ${enM(h.ring.buy)} – sell ${enM(h.ring.sell)} million VND/tael${chgEn(h.ring.chgSell)}`);
  }
  if (h.world) {
    const pct = h.world.chgPct == null ? '' : ` (${h.world.chgPct > 0 ? '+' : ''}${String(h.world.chgPct).replace('.', ',')}%)`;
    const pctEn = h.world.chgPct == null ? '' : ` (${h.world.chgPct > 0 ? '+' : ''}${h.world.chgPct}%)`;
    const usd = h.world.usd.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
    vi.push(`• Thế giới: ${usd} USD/ounce${pct}${h.world.vnd ? `, quy đổi ≈ ${vnM(h.world.vnd)} triệu đồng/lượng` : ''}${h.fx ? ` (USD/VND Vietcombank ${h.fx.usdvnd.toLocaleString('vi-VN')})` : ''}`);
    en.push(`• World: ${h.world.usd.toLocaleString('en-US', { maximumFractionDigits: 1 })} USD/oz${pctEn}${h.world.vnd ? `, ≈ ${enM(h.world.vnd)} million VND/tael converted` : ''}${h.fx ? ` (USD/VND Vietcombank ${h.fx.usdvnd.toLocaleString('en-US')})` : ''}`);
  }
  if (h.spread?.sjc != null) {
    vi.push(`• Chênh lệch SJC so với thế giới: ${vnM(h.spread.sjc)} triệu đồng/lượng (${String(h.spread.sjcPct).replace('.', ',')}%)`);
    en.push(`• SJC premium over world: ${enM(h.spread.sjc)} million VND/tael (${h.spread.sjcPct}%)`);
  }
  vi.push('Giá tham khảo, có thể khác tại cửa hàng. Chi tiết: https://backcomtrader.vn/vi/gia-vang');
  en.push('Reference prices; in-store prices may differ. Details: https://backcomtrader.vn/en/gold-price');
  return { vi: vi.join('\n'), en: en.join('\n') };
}

/** The slot due at nowMs ({ id, day, atMs }) or null (not yet, or missed by more than SLOT_LATE_MS). */
export function dueSlot(nowMs) {
  const day = ictDay(nowMs);
  const [y, mo, d] = day.split('-').map(Number);
  let due = null;
  for (const s of SLOTS) {
    const atMs = Date.UTC(y, mo - 1, d, s.h, s.m) - ICT;
    if (nowMs >= atMs && nowMs < atMs + SLOT_LATE_MS) due = { id: s.id, day, atMs };
  }
  return due;
}

export async function runSummary(ctx, rt) {
  const nowMs = ctx.now();
  rt.db ||= openDb(rt.dbPath || dbPath(ctx));
  const slot = dueSlot(nowMs);
  if (!slot) return 'no slot due';
  const key = `sum:${slot.day}-${slot.id}`;
  if (kvGet(rt.db, key)) return `${slot.day} ${slot.id} already done`;
  const latest = await ctx.read('gold/latest.json', null);
  if (!latest?.hero?.sjc && !latest?.hero?.world) throw new Error('no gold prices yet');
  if (latest.updated && nowMs / 1000 - latest.updated > 2 * 3600) throw new Error('gold prices older than 2 h');
  const txt = summaryText(latest, slot.id, nowMs);
  const summary = { slot: slot.id, day: slot.day, at: Math.floor(nowMs / 1000), ...txt };
  kvSet(rt.db, 'summary', summary);
  kvSet(rt.db, key, summary.at);
  await ctx.write('gold/summary.json', summary);
  await ctx.write('gold/latest.json', { ...latest, summary });
  let sent = [];
  try { if (ctx.notifier?.admin) { ctx.notifier.admin(txt.vi); sent.push('admin'); } } catch (e) { ctx.log.warn?.(`[hub-data] gold summary admin: ${e.message}`); }
  const chat = String(ctx.env?.TELEGRAM_GOLD_CHAT_ID || '').trim();
  if (chat && ctx.telegram?.configured) {
    try { await ctx.telegram.send(txt.vi, chat); sent.push('gold-group'); } catch (e) { ctx.log.warn?.(`[hub-data] gold summary group: ${e.message}`); }
  }
  return `${slot.day} ${slot.id} written, sent=[${sent.join(',')}]`;
}

export function jobs({ paceMs = 1100 } = {}) {
  const rt = { now: Date.now, paceMs };
  return [
    {
      key: 'gold_prices', everyMs: BUSY_MS, file: 'gold/latest.json', timeoutMs: 110_000,
      nextMs: () => nextDelay(rt.now()),
      run: (ctx) => { rt.now = ctx.now; return refresh(ctx, rt); },
    },
    { key: 'gold_summary', everyMs: 5 * MIN, alignMs: 5 * MIN, offsetMs: 45_000, timeoutMs: 60_000, run: (ctx) => runSummary(ctx, rt) },
  ];
}
