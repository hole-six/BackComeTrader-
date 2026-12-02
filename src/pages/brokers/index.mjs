// T2-brokers-exchanges: forex broker + crypto exchange hubs, detail pages, rebate comparison.
// Everything renders from src/data/brokers.json (built by devtools/T2-extract.cjs from backcom.io). Each page keeps its
// own data snapshot verbatim (the compare page's numbers differ from the hub/detail pages on the source; LEDGER BRK-03).
// SEO: docs/seo/INTEGRATION.md §3 T2. The live JSON-LD (self-scored Review + Rating 4.8/5) is no longer emitted; every page
// gets one @graph from src/lib/seo.mjs with a factual rebate offer / comparison built from the same data the page shows.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applySeo, stripTags, itemList, comparisonTable, rebateOffer, howTo, faqPage, article } from '../../lib/seo.mjs';

const IMG = '/assets/img/brokers';
const localize = (s) => s
  .replace(/@@IMG(\/[^"'\s,)]+)/g, (m, p) => IMG + p)
  .replace(/https:\/\/backcom\.io(\/(?:wp-content|media|anh|flags|symbols)\/[^"'\s,)\\]+)/g, (m, p) => IMG + p)
  .replace(/(["'(])\/(anh|flags|symbols)\//g, `$1${IMG}/$2/`)
  .replace(/(["'(])\/brand\/team\//g, `$1${IMG}/brand/team/`);
const jsonScript = (id, v) => `<script type="application/json" id="${id}">${JSON.stringify(v).replace(/</g, '\\u003c')}</script>`;

// ---- markup helpers (pure string functions, server-ready)
// Markdown-twin markers: interactive widgets inside <main> are skipped by src/lib/geo.mjs (SPEC §5).
const SKIP = /\b(bk4-calc|bkh-bar|bkh-cmpbar|bk2-rvform|peek-rating|bk2-copy|bkh-pick)\b(?![-\w])/;
function markSkip(html) {
  return html.replace(/<(div|section|form|nav|ul|p|span|button|aside)\b([^>]*?)>/g, (tag, name, attrs) => {
    if (/data-md-skip/.test(attrs)) return tag;
    const cls = (attrs.match(/\bclass="([^"]*)"/) || [])[1] || '';
    const id = (attrs.match(/\bid="([^"]*)"/) || [])[1] || '';
    if (SKIP.test(cls) || /\bdata-copy=/.test(attrs) || id === 'bk2-mbar' || /^bk2g[12]$/.test(id) || (name === 'div' && /\bbk2-tabs\b/.test(cls))) return `<${name}${attrs} data-md-skip>`;
    return tag;
  }).replace(/<label\b([^>]*\bfor="bk2g[12]"[^>]*)>/g, '<label$1 data-md-skip>');
}
// SPEC §4: affiliate / partner signup links carry rel="sponsored nofollow" (a few in-article source links lack "sponsored").
const sponsor = (html) => html.replace(/<a\b[^>]*href="https:\/\/(?:go\.backcom\.io|one\.toexness\.com)\/[^"]*"[^>]*>/g, (a) =>
  /\brel="[^"]*\bsponsored\b/.test(a) ? a : /\brel="/.test(a) ? a.replace(/\brel="([^"]*)"/, (m, r) => `rel="${r} sponsored"`) : a.replace(/>$/, ' rel="nofollow noopener sponsored">'));
// visible FAQ = every <details> Q&A rendered in <main> (only questions that are on the page go into faqPage)
function visibleFaq(html) {
  const out = [];
  for (const m of html.matchAll(/<details\b[^>]*>\s*<summary\b[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)) {
    const q = stripTags(m[1].replace(/<span[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/span>/g, '').replace(/<svg[\s\S]*?<\/svg>/g, ''));
    const a = m[2].replace(/<svg[\s\S]*?<\/svg>/g, '').trim();
    if (q && stripTags(a)) out.push({ q, a });
  }
  return out;
}
const ldNodes = (p) => (p.head.ld || []).flatMap((t) => { try { const j = JSON.parse(t); return j['@graph'] || [j]; } catch { return []; } });
const day = (iso) => (iso ? String(iso).slice(0, 10) : undefined);

/* ---- no self-scored ratings (docs/DECISIONS.md "Ratings"): the captured pages carry backcom.io's own star scores
   (hero "★ 4.8 /5", sub-score bars, "Điểm BackComTrader" card, hub score badges and score sort, compare-table rating
   column). Every one is replaced at build time with a fact from the same data (brokers.json hub rows, the page's own
   fact strip, src/data/geo/entities/*.json), keeping the slot's markup and visual weight. Real visitor input stays:
   approved community reviews, the review form and the peek-rating votes, labelled as reader votes. ---- */
const R = {
  vi: {
    perLot: '/lot', maxSuffix: '/lot tối đa', maxTitle: (a, l) => `Mức hoàn cao nhất: ${a}/lot${l ? ` · ${l}` : ''}`,
    licUnit: (n) => 'giấy phép', licTitle: (c) => `Giấy phép: ${c}`, sinceTitle: (y) => `Hoạt động từ ${y}`, since: 'Hoạt động từ',
    gold: 'Hoàn vàng', ib: '% IB', pay: 'Lịch trả', code: 'Mã', max: 'Hoàn tối đa', dep: 'Nạp tối thiểu', lic: 'Giấy phép',
    ofIb: 'của hoa hồng IB', useCode: 'nhập khi đăng ký', factsAria: 'Thông tin hoàn phí', founded: 'Thành lập', hq: 'Trụ sở',
    src: 'Nguồn: mức hoàn từ BackComTrader App; giấy phép theo cơ quan quản lý.',
    licGeo: (h, d) => `Giấy phép: theo ${h}${d ? ` (kiểm tra ${d})` : ''}.`,
    team: 'Cộng đồng', noReviews: 'Chưa có đánh giá cộng đồng được duyệt.', votes: 'lượt bình chọn của độc giả', noVotes: 'Chưa có bình chọn của độc giả',
    reviewsH2: 'Đánh Giá Của Người Dùng', reviewsToc: 'Đánh giá người dùng',
  },
  en: {
    perLot: '/lot', maxSuffix: '/lot max', maxTitle: (a, l) => `Highest rebate: ${a}/lot${l ? ` · ${l}` : ''}`,
    licUnit: (n) => (n === 1 ? 'licence' : 'licences'), licTitle: (c) => `Licences: ${c}`, sinceTitle: (y) => `Operating since ${y}`, since: 'Since',
    gold: 'Gold rebate', ib: 'IB share', pay: 'Payout', code: 'Code', max: 'Highest rebate', dep: 'Min deposit', lic: 'Licences',
    ofIb: 'of the IB commission', useCode: 'enter it when you sign up', factsAria: 'Rebate facts', founded: 'Founded', hq: 'Headquarters',
    src: 'Source: rebate rates from the BackComTrader App; licences per the regulators.',
    licGeo: (h, d) => `Licences: per ${h}${d ? ` (checked ${d})` : ''}.`,
    team: 'Community', noReviews: 'No approved community reviews yet.', votes: 'reader votes', noVotes: 'No reader votes yet',
    reviewsH2: 'Reader Reviews', reviewsToc: 'Reader reviews',
    total: 'Total rebate', paidBy: (n) => `Paid by ${n}`, opSince: 'Operating since', company: 'Company', market: 'Market', joined: 'Traders joined', updated: 'Rates updated',
  },
};
const escH = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const usd = (n) => `$${Number(n.toFixed(2))}`;
const ddmmyyyy = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
const ICON = {
  shield: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 5 6v5.5c0 4.4 2.9 7.9 7 9.5 4.1-1.6 7-5.1 7-9.5V6l-7-3Z"/><path d="m9 12 2 2 4-4"/></svg>',
  updown: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4v16M3.5 7.5 7 4l3.5 3.5M17 20V4M13.5 16.5 17 20l3.5-3.5"/></svg>',
  updown18: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4v16M3.5 7.5 7 4l3.5 3.5M17 20V4M13.5 16.5 17 20l3.5-3.5"/></svg>',
  cal18: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
};
const geoCache = new Map();
function geo(root, slug) {
  if (!geoCache.has(slug)) { let e = null; try { e = JSON.parse(readFileSync(join(root, 'src/data/geo/entities', `${slug}.json`), 'utf8')); } catch { /* no entity */ } geoCache.set(slug, e); }
  return geoCache.get(slug);
}
// licence codes as the pages show them: the hub row list (it matches each detail page's "holds N licences: …" line; the
// detail licence table misses a few), else the licence table, else the regulator names of the sourced geo entity
// (src/data/geo/entities/<slug>.json fields.regulators: source URL + check date); no data anywhere -> [] (never guessed)
let ROOT = process.cwd(); // set by the page module from ctx.root
const licOf = (data, slug, lang) => {
  const b = data.brokers[slug]; if (!b) return [];
  const h = (b.hub || {})[lang] || (b.hub || {}).en || (b.hub || {}).vi || {};
  if (h.lic && h.lic.length) return h.lic.slice();
  const i = b.i18n[lang] || b.i18n.en || b.i18n.vi;
  const own = ((i && i.licenses) || []).map((l) => l.code);
  if (own.length) return own;
  const f = ((geo(ROOT, slug) || {}).fields || {}).regulators || {};
  if (!Array.isArray(f.value)) return [];
  const out = [...new Set(f.value.map((r) => String(r.name || '').replace(/\s*\(.*\)$/, '')).filter(Boolean))];
  out.src = f.source; out.checked = f.checked; // shown next to the licences wherever they come from the geo entity
  return out;
};
// the hero fact strip on detail pages: <dt class="x1r9ruky">Thành lập</dt><dd class="x4t83ya">2008</dd>
const stripFacts = (body) => Object.fromEntries([...body.matchAll(/<dt class="x1r9ruky">([^<]*)<\/dt><dd class="x4t83ya">([^<]*)<\/dd>/g)].map((m) => [m[1], m[2]]));
const pickFact = (f, keys) => { for (const k of keys) if (f[k] != null && f[k] !== '') return f[k]; return undefined; };
// same balanced-tag walk for <li>: returns [{start,end}] of the top-level <li> children inside html[from..to)
function topLis(html, from, to) {
  const out = []; const re = /<li\b|<\/li>/g; re.lastIndex = from; let depth = 0, start = -1, m;
  while ((m = re.exec(html)) && m.index < to) {
    if (m[0] === '</li>') { depth--; if (depth === 0) out.push({ start, end: m.index + 5 }); }
    else { if (depth === 0) start = m.index; depth++; }
  }
  return out;
}
const must = (url, what, before, after) => { if (before === after) console.warn(`! brokers ratings: "${what}" not found on ${url}`); return after; };

function deRateDetail(data, url, p, root) {
  const lang = p.lang, t = R[lang] || R.en, kind = p.kind, slug = url.split('/').pop();
  const b = data.brokers[slug], i = b.i18n[lang] || b.i18n.en, hub = (b.hub || {})[lang] || (b.hub || {}).en || {};
  const calc = ((p.islands || {}).RebateCalc || [])[0];
  let body = p.body;
  const facts = stripFacts(body);
  const lic = licOf(data, slug, lang);
  const max = hub.max && hub.max !== 'unknown' ? hub.max : null;
  const rateSec = (body.match(/<section id="(hoan-phi|rebates)"/) || [])[1];

  // 1. hero: "★★★★★ 4.8 /5" link -> headline rebate (forex: highest $/lot; crypto: total % of fees)
  const heroChip = () => {
    if (kind === 'forex' && max) return `<a href="#${rateSec || 'tong-quan'}" class="items-center xkapxcj bk-fact-chip" title="${escH(t.maxTitle(usd(max.amount), max.label))}">${ICON.updown}<b class="x1hxnil9">${usd(max.amount)}</b><span class="x8xjgdm">${escH(t.maxSuffix)}</span></a>`;
    if (kind === 'crypto' && calc) return `<a href="#${rateSec || 'overview'}" class="items-center xkapxcj bk-fact-chip" title="${escH(`${t.total}: ${calc.total}%`)}">${ICON.updown}<b class="x1hxnil9">${calc.upTo ? 'up to ' : ''}${calc.total}%</b><span class="x8xjgdm">of fees back</span></a>`;
    if (lic.length) return `<a href="#tong-quan" class="items-center xkapxcj bk-fact-chip" title="${escH(t.licTitle(lic.join(', ')))}">${ICON.shield}<b class="x1hxnil9">${lic.length}</b><span class="x8xjgdm">${escH(t.licUnit(lic.length))}</span></a>`;
    return '';
  };
  body = (body.replace(/<a href="#[^"]*" class="items-center xkapxcj"[^>]*>[\s\S]*?<\/a>/, heroChip));

  // 2. hero sub-score bars -> the same grid of facts (label + bold value + one caption line in the bar slot)
  const factLi = (label, value, sub) => `<li class="min-w-0 xvj6zo6"><span class="flex gap-2 xp811t4"><span class="x1q21lqy">${escH(label)}</span><b class="x1hxnil9">${escH(value)}</b></span><span class="bk-fact-sub">${sub ? escH(sub) : '&nbsp;'}</span></li>`;
  body = body.replace(/<ul aria-label="(?:Điểm (?:BackComTrader|Backcom\.io|Backcom)|(?:BackComTrader|Backcom\.io|Backcom) Score)" class="(x15v5yp6)">([\s\S]*?)<\/ul>/, (all, cls, inner) => {
    const n = (inner.match(/<li\b/g) || []).length || 4;
    const rows = [];
    if (kind === 'forex') {
      const g = hub.gold && hub.gold !== 'unknown' ? hub.gold : null;
      if (g) rows.push(factLi(t.gold, `${g.est ? '≈' : ''}${usd(g.amount)}${t.perLot}`, g.tier));
      if (hub.ib) rows.push(factLi(t.ib, hub.ib, /%$/.test(hub.ib) ? t.ofIb : ''));
      if (hub.pay) rows.push(factLi(t.pay, hub.pay, hub.payT));
      if (i.code) rows.push(factLi(t.code, i.code, t.useCode));
      if (max) rows.push(factLi(t.max, `${usd(max.amount)}${t.perLot}`, max.label));
      if (hub.dep != null) rows.push(factLi(t.dep, `$${hub.dep}`, ''));
    } else if (calc) {
      for (const s of calc.split) { const [who, cad] = s.label.split(' · '); rows.push(factLi(who.replace(/^from\s+/i, ''),`${s.percent}%`, cad)); }
      if (i.code) rows.push(factLi(t.code, i.code, t.useCode));
      rows.push(factLi(t.total, `${calc.upTo ? 'up to ' : ''}${calc.total}%`, ''));
    }
    return `<ul aria-label="${escH(t.factsAria)}" class="${cls} bk-facts">${rows.slice(0, n).join('')}</ul>`;
  });

  // 3. overview "Điểm BackComTrader 4.8/5" card -> trust facts card (forex: licences; crypto: operating since)
  const src = (((body.match(/<h3 class="x85xfe">(?:Nguồn dữ liệu|Data sources?)<\/h3><p class="xq3tilf">([^<]*)<\/p>/) || [])[1]) || t.src)
    + (kind === 'forex' && lic.src ? ` ${t.licGeo(lic.src.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), ddmmyyyy(lic.checked))}` : '');
  const row = (label, value) => (value == null || value === '' ? '' : `<li class="x5xb0u8"><span class="flex x13oclf7"><span class="x1oo3la3">${escH(label)}</span><span class="x1hxnil9">${escH(value)}</span></span></li>`);
  body = (body.replace(/<div class="rounded-2xl bg-surface-1 x1a7i7ke"><p class="x1vbqmss">(?:Điểm (?:BackComTrader|Backcom\.io|Backcom)|(?:BackComTrader|Backcom\.io|Backcom) Score)<\/p>[\s\S]*?<p class="xeee3gs">[\s\S]*?<\/p><\/div>/, () => {
    let kicker, big, unit, sub, rows;
    const founded = pickFact(facts, ['Thành lập', 'Founded']), hq = pickFact(facts, ['Trụ sở', 'HQ', 'Headquarters']), dep = pickFact(facts, ['Nạp tối thiểu', 'Min. deposit', 'Min deposit']);
    if (kind === 'forex') {
      if (lic.length) { kicker = t.lic; big = String(lic.length); unit = t.licUnit(lic.length); sub = lic.join(' · '); }
      else if (max) { kicker = t.max; big = usd(max.amount); unit = t.perLot; sub = max.label; }
      else { kicker = t.founded; big = founded || '—'; unit = ''; sub = hq || ''; }
      rows = [row(t.founded, kicker === t.founded ? null : founded), row(t.hq, kicker === t.founded ? null : hq), row(t.dep, dep), row(t.max, kicker === t.max || !max ? null : `${usd(max.amount)}${t.perLot}`), row(t.pay, kicker === t.max ? hub.pay : null)];
    } else {
      const spec = (k) => ((i.specs || []).find((s) => s.k === k) || {}).v;
      kicker = t.opSince; big = String(hub.since || founded || '—'); unit = ''; sub = hub.hq || hq || '';
      rows = [row(t.company, spec('Company')), row(t.market, spec('Market')), row(t.joined, hub.joined ? `${hub.joined.toLocaleString('en-US')}+` : null), row(t.updated, hub.updatedAt ? ddmmyyyy(hub.updatedAt) : null)];
    }
    rows = rows.filter(Boolean);
    return `<div class="rounded-2xl bg-surface-1 x1a7i7ke bk-trust"><p class="x1vbqmss">${escH(kicker)}</p><p class="flex items-end x1yp1vj1"><span class="x193epr">${escH(big)}</span>${unit ? `<span class="xfrai4h">${escH(unit)}</span>` : ''}</p>${sub ? `<p class="x16g4h0b bk-trust-sub">${escH(sub)}</p>` : ''}${rows.length ? `<ul class="xrc8pob">${rows.join('')}</ul>` : ''}<p class="xeee3gs">${escH(src)}</p></div>`;
  }));

  // 4. reviews: drop the editorial score row, keep the community (approved reviews) row and the reader votes
  body = body.replace(/<dl class="x14fkk4e">([\s\S]*?)<\/dl>/, (all, inner) => {
    const rowsDl = [...inner.matchAll(/<div class="flex x13oclf7"><dt class="x7jlfwr">([^<]*)<\/dt><dd class="xe421gh">([^<]*)<\/dd><\/div>/g)];
    const comm = rowsDl.find((m) => /^(Cộng đồng|Community)$/.test(m[1]));
    return `<dl class="x14fkk4e">${comm ? comm[0] : ''}</dl>`;
  });
  body = body.replace(/(<p class="x16rb4sh">)(?:Chưa có đánh giá cộng đồng — đang hiển thị điểm của (?:BackComTrader|Backcom\.io|Backcom) Team|No community reviews yet — showing the (?:BackComTrader|Backcom\.io|Backcom) Team score)(<\/p>)/, `$1${escH(t.noReviews)}$2`);
  body = body.replace(/(<span class="x1prcki6" aria-live="polite">)(?:<b class="x1cav9fn">([\d.]+)<\/b>\/5 · (\d+) (?:lượt|votes)|Chưa có đánh giá|No ratings yet)(<\/span>)/, (m, a, s, c, z) => `${a}${s ? `<b class="x1cav9fn">${s}</b>/5 · ${c} ${escH(t.votes)}` : escH(t.noVotes)}${z}`);
  body = body.replace(/Đánh Giá &amp; Chấm Điểm/g, escH(t.reviewsH2)).replace(/Đánh giá &amp; chấm điểm/g, escH(t.reviewsToc)).replace(/Ratings &amp; Reviews/g, escH(t.reviewsH2));
  // 5. partner disclosure: there are no scores left to sell
  body = body.replace(/ Điểm đánh giá không bán\./g, '').replace(/ Scores aren[’']t for sale\./g, '');
  return body;
}

// ---- hubs (/{vi,en}/broker, /en/exchange)
const HUBT = {
  vi: { sortMax: 'Hoàn tối đa', partnerLine: 'Đang xếp: đối tác ưu tiên trước, rồi theo hoàn tối đa', foot: 'Ô ≈ là ước tính theo spread · Tài khoản cent tính bằng mức tài khoản gốc ÷ 100.', type: 'Loại sàn',
    pickKicker: 'Hoàn tối đa cao nhất', pickWhy: (a, l) => `Vì sao: $${a}/lot${l ? ` · ${l}` : ''} — mức cao nhất trên mọi mã trong bảng hoàn phí (gồm cả link markup).`, view: (n) => `Xem ${n}`,
    dtOld: 'Điểm (?:BackComTrader|Backcom\.io|Backcom)', dt: 'Hoàn tối đa', dd: 'Mức hoàn cao nhất mỗi lot trên mọi mã trong bảng hoàn phí của sàn (thường là kim loại hoặc link markup) — cùng số ở trang từng sàn.',
    orderOld: /Mặc định: đối tác ưu tiên của (?:BackComTrader|Backcom\.io|Backcom) trước \(có nhãn ở dòng của sàn\), sau đó theo Điểm (?:BackComTrader|Backcom\.io|Backcom), cao xuống thấp\. Bạn có thể xếp lại theo điểm, hoàn vàng, mức nạp hoặc tên sàn\./,
    order: 'Mặc định: đối tác ưu tiên của BackComTrader trước (có nhãn ở dòng của sàn), sau đó theo hoàn tối đa, cao xuống thấp. Bạn có thể xếp lại theo hoàn tối đa, hoàn vàng, mức nạp hoặc tên sàn.' },
  en: { sortMax: 'Highest max rebate', partnerLine: 'Sorted by: priority partners first, then highest max rebate', foot: '≈ cells are estimates based on spread · Cent accounts = the base account rate ÷ 100.', type: 'Broker type',
    pickKicker: 'Highest max rebate', pickWhy: (a, l) => `Why: $${a} per lot${l ? ` · ${l}` : ''} — the highest on any symbol in the rebate tables (markup links included).`, view: (n) => `View ${n}`,
    dtOld: '(?:BackComTrader|Backcom\.io|Backcom) Score', dt: 'Max rebate', dd: 'The highest per-lot rebate on any symbol in the broker’s rebate table (usually metals or a markup link) — the same number as each broker page.',
    orderOld: /By default, (?:BackComTrader|Backcom\.io|Backcom) priority partners come first \(labelled on their row\), then the rest by (?:BackComTrader|Backcom\.io|Backcom) Score, highest first\.[^<]*/,
    order: 'By default, BackComTrader priority partners come first (labelled on their row), then the rest by max rebate, highest first. You can re-sort by max rebate, gold rebate, deposit or name.',
    cx: { sorts: { total: 'Highest rebate', fast: 'Fastest payout', joined: 'Most traders', az: 'A–Z' }, foot: 'Total = share of the trading fees you pay · Grey = paid by the exchange, gold = paid by BackComTrader.', since: 'Since',
      pickKicker: 'Operating longest', pickWhy: (y, hq) => `Why: operating since ${y}${hq ? ` (${hq})` : ''}, the earliest launch year in the table.`,
      dt: 'Since', dd: 'The year each exchange started operating, as listed on its page.', orderOld: /(?:BackComTrader|Backcom\.io|Backcom) Score by default, highest first; you can re-sort by rebate, payout speed or name\./,
      order: 'Highest total rebate by default; you can re-sort by payout speed, traders joined or name.' } },
};
const fxMax = (r) => (r.max && r.max !== 'unknown' ? r.max.amount : -1);
const fxGold = (r) => (r.gold && r.gold !== 'unknown' ? r.gold.amount : -1);
const byNameEn = (a, b) => a.name.localeCompare(b.name, 'en');
// identical to the default comparators in assets/js/pages/brokers.js (fxHub 'partner', cxHub 'total')
const FX_DEFAULT = (a, b) => Number(b.partner) - Number(a.partner) || fxMax(b) - fxMax(a) || fxGold(b) - fxGold(a) || byNameEn(a, b);
const CX_DEFAULT = (a, b) => b.total - a.total || (b.joined || 0) - (a.joined || 0) || byNameEn(a, b);
function chipGroup(html, label, keys, names, pressedKey, attr) {
  return html.replace(new RegExp(`(<div role="group" aria-label="${label}" class="bkh-chips[^"]*">)(<span[^>]*>[^<]*<\\/span>)((?:<button\\b[^>]*>[^<]*<\\/button>)+)(<\\/div>)`), (all, open, lab, btns, close) => {
    const cls = (btns.match(/class="([^"]*)"/) || [])[1] || 'bk4-chip-btn';
    return open + lab + keys.map((k) => `<button type="button" aria-pressed="${k === pressedKey}" class="${cls}"${attr ? ` ${attr}="${k}"` : ''}>${escH(names[k])}</button>`).join('') + close;
  });
}
function reorderLists(html, rows, cmp, slugOf) {
  // every <ul class="bkh-list ..."> gets its top-level <li> rows re-sorted by cmp (rows looked up by slug); rows hold nested
  // <ul>/<li>, so the list end is found with a balanced walk
  let out = '', pos = 0;
  const openRe = /<ul class="bkh-list[^"]*"[^>]*>/g;
  let m;
  while ((m = openRe.exec(html))) {
    const from = m.index + m[0].length, tok = /<ul\b|<\/ul>/g;
    tok.lastIndex = from; let depth = 1, t2, to = -1;
    while ((t2 = tok.exec(html))) { depth += t2[0] === '</ul>' ? -1 : 1; if (depth === 0) { to = t2.index; break; } }
    if (to < 0) break;
    const lis = topLis(html, from, to).map((x) => html.slice(x.start, x.end));
    const keyed = lis.map((h) => ({ h, r: rows.find((r) => r.slug === slugOf(h)) }));
    out += html.slice(pos, from);
    out += lis.length && keyed.every((k) => k.r) ? keyed.sort((a, b) => cmp(a.r, b.r)).map((k) => k.h).join('') : html.slice(from, to);
    pos = to; openRe.lastIndex = to;
  }
  return out + html.slice(pos);
}
function deRateHub(data, url, p) {
  const lang = p.lang, isFx = /\/broker$/.test(url), ht = HUBT[lang] || HUBT.en;
  let body = p.body;
  const isl = p.islands;
  if (isFx) {
    const P = isl.FxTable[0];
    const oldPartner = P.t.partnerLine, oldFoot = P.t.foot;
    P.t.sorts = { partner: P.t.sorts.partner, max: ht.sortMax, gold: P.t.sorts.gold, dep: P.t.sorts.dep, az: P.t.sorts.az };
    P.t.partnerLine = ht.partnerLine; P.t.foot = ht.foot; P.t.cols.type = ht.type; P.t.typeLabel = ht.type;
    delete P.t.cols.score; delete P.t.scoreLabel;
    for (const r of P.rows) { delete r.score; delete r.cats; }
    // licences: a row without licence data gets the regulator names of its sourced geo entity (same licOf as the compare
    // table and the detail trust card, so the three pages agree); SSR cell uses the source's filled-cell markup
    for (const r of P.rows) if (!(r.lic && r.lic.length)) { const l = licOf(data, r.slug, lang); if (l.length) r.lic = l.slice(); }
    body = body.replace(/(data-a="lic"><span class="bkh-lbl">[^<]*<\/span>)<p class="x1sdh8kt">[^<]*<\/p>/g, (m, head, off, all) => {
      const before = all.slice(Math.max(0, off - 6000), off), hrefs = [...before.matchAll(/href="\/\w+\/broker\/([\w-]+)"/g)];
      const r = hrefs.length && P.rows.find((x) => x.slug === hrefs[hrefs.length - 1][1]);
      if (!r || !(r.lic && r.lic.length)) return m;
      return `${head}<p class="x1qfk0q0" title="${escH(r.lic.join(' · '))}">${r.lic.map((l) => `<span${/^(FCA|ASIC)$/.test(l) ? ' class="xlq2bbw"' : ''}>${escH(l)}</span>`).join(' · ')}</p>`;
    });
    // SSR: badges -> broker type, chips, footer lines, row order
    body = must(url, 'score badges', body, body.replace(/<span class="bkh-score ([^"]*)" title="[^"]*"><span class="x1eakdl5">[^<]*<\/span><svg[\s\S]*?<\/svg>[\d.]+<\/span>/g, (m, cls, off, all) => {
      const slug = (all.slice(Math.max(0, off - 400), off).match(/href="\/\w+\/broker\/([\w-]+)"[^>]*>[^<]*<\/a>$/) || [])[1];
      const r = P.rows.find((x) => x.slug === slug);
      return r && r.type ? `<span class="bkh-fact ${cls}" title="${escH(`${ht.type}: ${r.type}`)}">${escH(r.type)}</span>` : '';
    }));
    body = chipGroup(body, lang === 'vi' ? 'Xếp theo' : 'Sort', ['partner', 'max', 'gold', 'dep', 'az'], P.t.sorts, 'partner');
    body = body.split(`${oldPartner} · `).join(`${ht.partnerLine} · `).split(oldFoot).join(ht.foot);
    body = reorderLists(body, P.rows, FX_DEFAULT, (h) => (h.match(/href="\/\w+\/broker\/([\w-]+)"/) || [])[1]);
    // pick card "highest score" -> highest max rebate (any symbol, markup links included)
    const top = P.rows.filter((r) => fxMax(r) > 0).sort((a, b) => fxMax(b) - fxMax(a) || byNameEn(a, b))[0];
    body = must(url, 'score pick', body, body.replace(/(<div class="bkh-pick[^"]*"><div class="flex items-center x1bpln9w"><span aria-hidden="true" class="x1g7mhf5">)<svg(?:(?!<\/svg>)[\s\S])*<\/svg>(<\/span><p class="x1vbqmss">)(?:Điểm (?:BackComTrader|Backcom\.io|Backcom) cao nhất|Highest (?:BackComTrader|Backcom\.io|Backcom) Score)(<\/p><\/div>)<p class="(x1jl2ik7)"><span><a href="[^"]*" class="(xqfstgj)">[^<]*<\/a><\/span><\/p><p class="(x1wwz9qa)">[^<]*<\/p><a href="[^"]*" class="([^"]*)">[^<]*(<svg[\s\S]*?<\/svg>)<\/a>/, (m, a, b2, c, pc, ac, wc, lc, arrow) => {
      const href = `/${lang}/broker/${top.slug}`;
      return `${a}${ICON.updown18}${b2}${escH(ht.pickKicker)}${c}<p class="${pc}"><span><a href="${href}" class="${ac}">${escH(top.name)} · $${top.max.amount}/lot</a></span></p><p class="${wc}">${escH(ht.pickWhy(top.max.amount, top.max.label))}</p><a href="${href}" class="${lc}">${escH(ht.view(top.name))}${arrow}</a>`;
    }));
    // "how we compare" definitions
    body = body.replace(new RegExp(`<dt class="x10ukstl">${ht.dtOld}</dt><dd class="x19gs5q2">[^<]*</dd>`), `<dt class="x10ukstl">${escH(ht.dt)}</dt><dd class="x19gs5q2">${escH(ht.dd)}</dd>`);
    body = must(url, 'order definition', body, body.replace(ht.orderOld, escH(ht.order)));
  } else {
    const P = isl.CxTable[0], ct = ht.cx;
    const oldFoot = P.t.foot;
    P.t.sorts = ct.sorts; P.t.foot = ct.foot; P.t.cols.since = ct.since;
    delete P.t.cols.score; delete P.t.scoreLabel; delete P.t.noScore;
    for (const r of P.rows) { delete r.score; delete r.cats; }
    body = must(url, 'score badges', body, body.replace(/<span class="bkh-score ([^"]*)" title="[^"]*"><span class="x1eakdl5">[^<]*<\/span><svg[\s\S]*?<\/svg>[\d.]+<\/span><\/div><p class="([^"]*)">([^<]*)<\/p>/g, (m, cls, pcls, sub, off, all) => {
      const slug = (all.slice(Math.max(0, off - 400), off).match(/href="\/en\/exchange\/([\w-]+)"[^>]*>[^<]*<\/a>$/) || [])[1];
      const r = P.rows.find((x) => x.slug === slug) || {};
      return `${r.since ? `<span class="bkh-fact ${cls}" title="${escH(`Operating since ${r.since}`)}">${escH(`${ct.since} ${r.since}`)}</span>` : ''}</div><p class="${pcls}">${escH(r.hq || '')}</p>`;
    }));
    body = chipGroup(body, 'Sort', ['total', 'fast', 'joined', 'az'], ct.sorts, 'total');
    body = body.replace(/<p>Sorted by: (?:BackComTrader|Backcom\.io|Backcom) Score<\/p>/, `<p>Sorted by: ${escH(ct.sorts.total)}</p>`).split(oldFoot).join(ct.foot);
    body = reorderLists(body, P.rows, CX_DEFAULT, (h) => (h.match(/href="\/en\/exchange\/([\w-]+)"/) || [])[1]);
    const oldest = P.rows.filter((r) => r.since).sort((a, b) => a.since - b.since || byNameEn(a, b))[0];
    body = must(url, 'score pick', body, body.replace(/(<div class="bkh-pick[^"]*"><div class="flex items-center x1bpln9w"><span aria-hidden="true" class="x1g7mhf5">)<svg(?:(?!<\/svg>)[\s\S])*<\/svg>(<\/span><p class="x1vbqmss">)Highest (?:BackComTrader|Backcom\.io|Backcom) Score(<\/p><\/div>)<p class="(x1jl2ik7)">[\s\S]*?<\/p><p class="(x1wwz9qa)">[^<]*<\/p><button type="button" class="([^"]*)">[^<]*(<svg[\s\S]*?<\/svg>)<\/button>/, (m, a, b2, c, pc, wc, bc, arrow) => {
      // the "Compare The 3" button picked the top-3 scores; the fact card links to the one exchange instead
      const href = `/en/exchange/${oldest.slug}`;
      return `${a}${ICON.cal18}${b2}${escH(ct.pickKicker)}${c}<p class="${pc}"><span><a href="${href}" class="xqfstgj">${escH(oldest.name)} · ${oldest.since}</a></span></p><p class="${wc}">${escH(ct.pickWhy(oldest.since, oldest.hq))}</p><a href="${href}" class="${bc}">${escH(`View ${oldest.name}`)}${arrow}</a>`;
    }));
    isl.PickCompare = (isl.PickCompare || []).slice(0, 1); // the second entry belonged to the removed score pick
    body = body.replace(/<dt class="x10ukstl">(?:BackComTrader|Backcom\.io|Backcom) Score<\/dt><dd class="x19gs5q2">[^<]*<\/dd>/, `<dt class="x10ukstl">${escH(ct.dt)}</dt><dd class="x19gs5q2">${escH(ct.dd)}</dd>`);
    body = must(url, 'order definition', body, body.replace(ct.orderOld, escH(ct.order)));
  }
  return body;
}

// ---- rebate comparison page: rating column -> licences (count, names), sortable numerically
const CMPT = {
  vi: { col: 'Giấy phép', hint: 'Sắp theo Giấy phép', sr: (n) => ` ${n} giấy phép`, none: 'Chưa có dữ liệu giấy phép',
    copy: [
      ['Xem Loại Sàn Và Điểm Đánh Giá', 'Xem Loại Sàn Và Giấy Phép'],
      [/Cột <strong>Đánh giá<\/strong> là điểm trên thang 5 do BackComTrader chấm về uy tín, phí, nền tảng và hỗ trợ; điểm này không liên quan tới mức hoàn\./, 'Cột <strong>Giấy phép</strong> đếm số giấy phép sàn đang có (kèm tên cơ quan quản lý, theo trang của từng sàn); số giấy phép không liên quan tới mức hoàn.'],
      [/<strong>Đánh giá<\/strong> — điểm tổng hợp về uy tín, phí, nền tảng, hỗ trợ\./, '<strong>Giấy phép</strong> — số giấy phép và tên cơ quan quản lý của sàn, cùng dữ liệu ở trang từng sàn.'],
      [/<strong>Loại<\/strong>, <strong>Đánh giá<\/strong>, <strong>Hoàn tối đa<\/strong>/, '<strong>Loại</strong>, <strong>Giấy phép</strong>, <strong>Hoàn tối đa</strong>'],
    ] },
  en: { col: 'Licences', hint: 'Sort by Licences', sr: (n) => ` ${n} ${n === 1 ? 'licence' : 'licences'}`, none: 'No licence data',
    copy: [
      ['Check Broker Type And Rating', 'Check Broker Type And Licences'],
      [/<strong>Rating<\/strong> is BackComTrader’s own score out of five for regulation, costs, platforms and support; it has nothing to do with the size of the rebate\./, '<strong>Licences</strong> counts the licences each broker holds, with the regulators named (from each broker page); it has nothing to do with the size of the rebate.'],
      [/<b>Rating<\/b> — BackComTrader's own composite score out of five for regulation, costs, platforms and support\. It is an editorial judgement, not a measurement, and it has nothing to do with the size of the rebate\./, '<b>Licences</b> — how many licences the broker holds and from which regulators, the same data as each broker page. It has nothing to do with the size of the rebate.'],
      [/<b>Type<\/b>, <b>Rating<\/b>, <b>Max rebate<\/b>/, '<b>Type</b>, <b>Licences</b>, <b>Max rebate</b>'],
    ] },
};
function deRateCompare(data, url, p) {
  const lang = p.lang, ct = CMPT[lang] || CMPT.en;
  let body = p.body;
  const P = (p.islands.SortTable || []).find((x) => x.rows);
  const slugOfRow = (r) => String(r.id || '').split('/').pop();
  const colIdx = P.columns.findIndex((c) => c.key === 'score');
  const oldLabel = P.columns[colIdx].label;
  P.columns[colIdx] = { ...P.columns[colIdx], key: 'lic', label: ct.col, hint: ct.hint };
  for (const r of P.rows) { const l = licOf(data, slugOfRow(r), lang); delete r.score; r.lic = l.length; r.licNames = l; }
  // header
  body = must(url, 'rating header', body, body.replace(new RegExp(`(<button type="button" title=")[^"]*${oldLabel}("[^>]*><span>)${oldLabel}(</span>)`), `$1${ct.hint}$2${ct.col}$3`));
  // rows: data-score -> data-lic, star cell -> licences cell
  body = body.replace(/<tr class="([^"]*)" data-name="([^"]*)" data-type="([^"]*)" data-score="[^"]*" data-max="([^"]*)">([\s\S]*?)<\/tr>/g, (all, cls, name, type, maxv, inner) => {
    const slug = (inner.match(/href="\/\w+\/broker\/([\w-]+)"/) || [])[1];
    const l = licOf(data, slug, lang);
    const cell = l.length
      ? `<span class="bk-lic-names" aria-hidden="true" title="${escH(l.join(', '))}">${escH(l.join(' · '))}</span><span class="x1mww7le">${l.length}</span><span class="x1eakdl5">${escH(ct.sr(l.length))}: ${escH(l.join(', '))}</span>`
      : `<span class="x1mww7le" aria-hidden="true">—</span><span class="x1eakdl5"> ${escH(ct.none)}</span>`;
    inner = inner.replace(/<td class="(x1neboy)"><span class="x8pmfa1" aria-hidden="true">[\s\S]*?<\/td>/, `<td class="$1">${cell}</td>`);
    return `<tr class="${cls}" data-name="${name}" data-type="${type}" data-lic="${l.length}" data-max="${maxv}">${inner}</tr>`;
  });
  // upgrade pass (docs/brand/UPGRADE-GUIDE.md "Tables"): mark the factual best value per column, i.e. the highest max
  // rebate and the most licences (all ties; nothing is marked when every row has the same value). Visual only (.bk-best).
  const rowRe = /<tr class="[^"]*" data-name="[^"]*" data-type="[^"]*" data-lic="(\d+)" data-max="([^"]*)">[\s\S]*?<\/tr>/g;
  const vals = [...body.matchAll(rowRe)].map((m) => ({ lic: Number(m[1]), max: Number(m[2]) || 0 }));
  const top = (k) => { const v = vals.map((x) => x[k]); const b = Math.max(...v); return b > 0 && v.some((x) => x !== b) ? b : null; };
  const bestLic = top('lic'), bestMax = top('max');
  body = body.replace(rowRe, (all, lic, maxv) => {
    let r = all;
    if (bestMax !== null && Number(maxv) === bestMax) r = r.replace(/<b class="(xyrigb7)"/, '<b class="$1 bk-best"');
    if (bestLic !== null && Number(lic) === bestLic) r = r.replace(/<span class="(x1mww7le)">/, '<span class="$1 bk-best">');
    return r;
  });
  for (const [a, b] of ct.copy) body = must(url, String(a).slice(0, 40), body, body.replace(a, b));
  // the two guide screenshots that only illustrate the rating column are dropped (the others are table views)
  body = must(url, 'rating screenshots', body, body.replace(/<img class="bct-guide-shot" src="@@IMG\/anh\/cong-cu\/(?:so-sanh-hoan-phi-cot-loai-va-danh-gia|forex-rebate-comparison-type-and-rating-columns)-1280\.webp"[^>]*>/, ''));
  body = body.replace(/<figure class="bct-figure"><img src="@@IMG\/anh\/cong-cu\/(?:so-sanh-hoan-phi-bang-sap-theo-danh-gia|forex-rebate-comparison-sorted-by-rating)-1280\.webp"[\s\S]*?<\/figure>/, '');
  return body;
}

const HUB = {
  forex: { vi: { name: 'Sàn Forex', url: '/vi/broker' }, en: { name: 'Forex Brokers', url: '/en/broker' } },
  crypto: { en: { name: 'Crypto Exchanges', url: '/en/exchange' } },
};
// A broker whose official site is not in the captured data (no Website spec, no live Review.itemReviewed.url) is described as
// a schema.org Brand (name + logo only) instead of an Organization with a guessed url (SPEC §0.3: never guess).
const asBrand = (nodes, website) => (website ? nodes : nodes.map((n, k) => (k === 0 ? { '@type': 'Brand', '@id': n['@id'], name: n.name, logo: n.logo } : n)));
const COMPARE_CRUMB = { vi: 'So sánh hoàn phí', en: 'Rebate comparison' };

// ---- per page type: { pageType, breadcrumbs, schema }
function detailSeo(data, url, p, root) {
  const lang = p.lang, kind = p.kind, slug = url.split('/').pop();
  const b = data.brokers[slug], i = b.i18n[lang], hub = (b.hub || {})[lang] || {};
  const checked = day(data.generated);
  const nodes = ldNodes(p);
  const reviewed = (nodes.find((n) => n['@type'] === 'Review') || {}).itemReviewed || {};
  const site = (i.specs || []).find((s) => /^(website|trang web)$/i.test(s.k));
  // official site: brokers.json `website` {url, source, checked} (copied from the sourced geo entity in
  // src/data/geo/entities), then the geo entity itself, then the captured Website spec / live JSON-LD url; with a site the
  // broker is an Organization, never a Brand
  const website = (b.website && b.website.url) || (geo(root, slug) || {}).website || reviewed.url || (site ?`https://${site.v.replace(/^https?:\/\//, '')}` : undefined);
  const calc = ((p.islands || {}).RebateCalc || [])[0];
  let rates = [], payout;
  if (kind === 'forex' && calc) {
    for (const row of calc.rows) for (const t of calc.tiers) if (typeof row.cells[t.key] === 'number') rates.push({ name: `${row.symbol} ${t.label}`, value: row.cells[t.key], unit: 'USD/lot' });
    payout = [hub.pay, hub.payT].filter(Boolean).join(' · ') || undefined;
  } else if (calc) {
    rates = [{ name: calc.upTo ? 'Total fee rebate (up to)' : 'Total fee rebate', value: calc.total, unit: '%' },
      ...calc.split.map((s) => ({ name: `${s.percent}% ${s.label}`, value: s.percent, unit: '%' }))];
    payout = calc.split.map((s) => s.label.replace(/^from\s+/i, '')).join('; ');
  }
  const steps = (i.steps || []).filter((s) => s.items && s.items.length);
  const guide = nodes.find((n) => n['@type'] === 'Article');
  const schema = [
    asBrand(rebateOffer({ lang, url, broker: { name: i.name, website, logo: i.logo, type: kind === 'crypto' ? 'exchange' : 'broker' }, code: i.code, payout, rates, checked, source: url, description: p.head.description }), website),
    steps[0] && howTo({ url, name: steps[0].title, steps: steps[0].items.map((t) => ({ text: t })) }),
    steps[1] && howTo({ url, name: steps[1].title, steps: steps[1].items.map((t) => ({ text: t })), id: 'howto-link' }),
    faqPage(visibleFaq(p.body), { url }),
    guide && article({ type: 'Article', url, lang, headline: guide.headline, author: { slug: 'jack', name: 'Jack Lambo', jobTitle: 'Founder' }, datePublished: guide.datePublished, dateModified: guide.dateModified, image: (guide.image || []).map(localize) }),
  ];
  const h = HUB[kind][lang];
  return { pageType: 'ItemPage', breadcrumbs: [h, { name: i.name, url }], schema, modified: day(hub.updatedAt || (guide && guide.dateModified)) };
}
function hubSeo(data, url, p) {
  const lang = p.lang, isFx = /\/broker$/.test(url);
  const isl = p.islands || {};
  const rows = isFx ? isl.FxTable[0].rows : isl.CxTable[0].rows;
  const link = (r) => `/${lang}/${isFx ? 'broker' : 'exchange'}/${r.slug}`;
  const updated = rows.map((r) => r.updatedAt).filter(Boolean).sort().pop();
  const vi = lang === 'vi';
  const columns = isFx
    ? [{ key: 'gold', label: 'XAUUSD', unit: 'USD/lot' }, { key: 'max', label: vi ? 'Hoàn tối đa' : 'Max rebate', unit: 'USD/lot' }, { key: 'ib', label: vi ? 'Tỷ lệ hoa hồng IB' : 'IB commission share' }, { key: 'payout', label: vi ? 'Lịch trả' : 'Payout' }, { key: 'lic', label: vi ? 'Giấy phép' : 'Licences' }, { key: 'dep', label: vi ? 'Nạp tối thiểu' : 'Min deposit', unit: 'USD' }]
    : [{ key: 'total', label: 'Total fee rebate', unit: '%' }, { key: 'ex', label: 'Paid by the exchange', unit: '%' }, { key: 'bc', label: 'Paid by BackComTrader', unit: '%' }];
  const amt = (g) => (g && typeof g === 'object' ? g.amount : undefined);
  const crow = (r) => ({ name: r.name, url: link(r), values: isFx
    ? { gold: amt(r.gold), max: amt(r.max), ib: r.ib, payout: [r.pay, r.payT].filter(Boolean).join(' · ') || undefined, lic: (r.lic || []).join(', ') || undefined, dep: r.dep ?? undefined }
    : { total: r.total, ex: r.ex ? r.ex.pct : undefined, bc: r.bc ? r.bc.pct : undefined } });
  const name = stripTags((p.body.match(/<h1[\s\S]*?<\/h1>/) || [p.head.title])[0]);
  const crumb = isFx ? HUB.forex[lang] : HUB.crypto.en;
  return {
    pageType: 'CollectionPage', breadcrumbs: [crumb], modified: day(updated),
    schema: [itemList(rows.map((r) => ({ name: r.name, url: link(r) })), { url, name }), comparisonTable({ url, lang, name, columns, rows: rows.map(crow), sources: rows.map(link), dateModified: day(updated) }), faqPage(visibleFaq(p.body), { url })],
  };
}
function compareSeo(data, url, p) {
  const lang = p.lang, vi = lang === 'vi';
  const rows = [];
  // rows of the page's own table snapshot (data-* attributes in any order); the licences column replaced the old rating
  for (const m of p.body.matchAll(/<tr\b([^>]*\bdata-name="[^"]+"[^>]*)>([\s\S]*?)<\/tr>/g)) {
    const at = (k) => (m[1].match(new RegExp(`\\bdata-${k}="([^"]*)"`)) || [])[1];
    const tds = [...m[2].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map((x) => stripTags(x[1]));
    const slug = (m[2].match(/href="\/\w+\/broker\/([\w-]+)"/) || [])[1] || at('name');
    const lic = licOf(data, slug, lang);
    rows.push({ name: tds[0], url: `/${lang}/broker/${slug}`, values: { type: at('type') || undefined, lic: lic.length ? lic.join(', ') : undefined, max: Number(at('max')) || undefined, freq: tds[4] || undefined, platform: tds[5] || undefined } });
  }
  const name = stripTags((p.body.match(/<h1[\s\S]*?<\/h1>/) || [p.head.title])[0]);
  const columns = [{ key: 'type', label: vi ? 'Loại' : 'Type' }, { key: 'lic', label: vi ? 'Giấy phép' : 'Licences' }, { key: 'max', label: vi ? 'Hoàn tối đa' : 'Max rebate', unit: 'USD/lot' }, { key: 'freq', label: vi ? 'Tần suất trả' : 'Payout frequency' }, { key: 'platform', label: vi ? 'Nền tảng' : 'Platforms' }];
  return {
    pageType: 'WebPage', breadcrumbs: [{ name: COMPARE_CRUMB[lang], url }],
    schema: [comparisonTable({ url, lang, name, columns, rows, sources: rows.map((r) => r.url), dateModified: day(data.generated), sortedBy: 'max' }), faqPage(visibleFaq(p.body), { url })],
  };
}

export default async function brokers(ctx) {
  ROOT = ctx.root;
  const data =JSON.parse(readFileSync(join(ctx.root, 'src/data/brokers.json'), 'utf8'));
  const out = [];
  for (const [url, p] of Object.entries(data.pages)) {
    const lang = p.lang;
    if (p.kind === 'forex' || p.kind === 'crypto') p.body = deRateDetail(data, url, p, ctx.root);
    else if (/so-sanh-hoan-phi-cac-san$/.test(url)) p.body = deRateCompare(data, url, p);
    else if (/\/(broker|exchange)$/.test(url) && p.islands && (p.islands.FxTable || p.islands.CxTable)) p.body = deRateHub(data, url, p);
    // safety net: no self-score left outside real visitor input (peek-rating votes, review form, approved reviews)
    const rest = p.body.replace(/<div role="radiogroup"[^>]*class="peek-rating"[\s\S]*?<span class="x1prcki6"/g, '').replace(/<form class="bk2-rvform[\s\S]*?<\/form>/g, '').replace(/<ul class="x10feb99">[\s\S]*?<\/ul>/g, '');
    const left = rest.match(/★|>\/5<|Điểm (?:BackComTrader|Backcom\.io|Backcom)|(?:BackComTrader|Backcom\.io|Backcom) Score|data-score=|bk4-bar/);
    if (left) console.warn(`! brokers ratings: leftover "${left[0]}" on ${url}`);
    // hreflang: vi / en only, and never towards /vi/exchange/* (301 on the source) or the noindex /vi/exchange page
    const alternates = {};
    for (const [k, v] of Object.entries(p.head.alternates || {})) if ((k === 'vi' || k === 'en') && !/^\/vi\/exchange/.test(v)) alternates[k] = v;
    alternates[lang] = url;
    const islands = Object.keys(p.islands || {}).length ? jsonScript('t2-islands', JSON.parse(localize(JSON.stringify(p.islands)))) : '';
    const body = `<main id="main" tabindex="-1" class="t2-page t2-${p.kind} ${p.mainClass}" data-kind="${p.kind}" data-lang="${lang}">${markSkip(sponsor(localize(p.body)))}</main>\n${islands}`;
    const html = ctx.renderPage({
      lang, url, title: p.head.title, description: p.head.description, body, alternates,
      css: ['/assets/css/pages/brokers.css', '/assets/css/pages/brokers-upgrade.css'], js: ['/assets/js/pages/brokers.js'],
      bodyClass: `page-broker page-${p.kind}`, chrome: 'full',
    });
    const noindex = url === '/vi/exchange'; // BRK-02: 200 + noindex,follow on the source
    const seo = noindex ? { pageType: 'WebPage', schema: [] }
      : p.kind === 'forex' || p.kind === 'crypto' ? detailSeo(data, url, p, ctx.root)
      : /so-sanh-hoan-phi-cac-san$/.test(url) ? compareSeo(data, url, p)
      : hubSeo(data, url, p);
    out.push({
      url,
      html: applySeo(html, {
        lang, url, title: p.head.title, description: p.head.description, alternates, type: 'website',
        modified: seo.modified, pageType: seo.pageType, breadcrumbs: seo.breadcrumbs, schema: seo.schema, replaceJsonLd: true,
        ...(noindex ? { robots: 'noindex, follow', markdownTwin: false } : {}),
      }),
    });
  }
  // Vietnamese exchange detail URLs 301 to English on backcom.io; reproduce statically (noindex redirect stub with a
  // self canonical, the same pattern as the blog redirect stubs: a cross-language canonical on a /vi URL is an SEO error).
  for (const slug of Object.keys(data.brokers).filter((s) => data.brokers[s].kind === 'crypto')) {
    const to = `/en/exchange/${slug}`;
    out.push({ url: `/vi/exchange/${slug}`, html: `<!doctype html><html lang="vi-VN"><head><meta charset="utf-8"><title>${data.brokers[slug].i18n.en.name}</title><meta name="description" content="${data.brokers[slug].i18n.en.name}: nội dung sàn crypto chỉ có bằng tiếng Anh, chuyển tới ${to}."><meta name="robots" content="noindex, follow"><link rel="canonical" href="https://backcom.io/vi/exchange/${slug}"><meta http-equiv="refresh" content="0;url=${to}"><script>location.replace(${JSON.stringify(to)})</script></head><body><a href="${to}">${to}</a></body></html>` });
  }
  return out;
}
