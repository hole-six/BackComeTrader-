// Layout v3 "Gold Vault" for the broker area (docs/brand/LAYOUT-V3.md §12.2–12.4, docs/DECISIONS.md "Layout redesign v3").
// Helper module, not a page: build.mjs imports every .mjs under src/pages, so the default export returns no routes.
//
// The broker pages render backcom.io's captured markup (src/data/brokers.json). v3 changes their COMPOSITION at build time,
// on top of the verbatim body, without touching behaviour: every hook the client code and the parity suite rely on
// (.bk4-calc, .bkh-bar, .bkh-table, li.bkh-row, #bk2-cta, #bk2-mbar, [data-copy], [data-tab], [data-spy], [data-slider],
// section ids, .bct-tool table, data-track*) is moved as a whole element, never rewritten. Added markup is either real
// content (headings, help pane) or an instrument that repeats table facts and is marked data-md-skip for the Markdown twin.
//
//   hub     (/vi/broker, /en/broker)            centred display hero + 3-broker pricing triptych instrument, stats band,
//                                               numbered sections, comparison matrix panel, timeline, two-pane FAQ, split CTA
//   detail  (/{vi,en}/broker/{slug})             centred identity hero over a full-width rebate instrument (#bk2-cta laid out
//                                               horizontally), spec band, pill tabs, 8/4 rail page with numbered sections,
//                                               rate table that turns into cards on phones
//   compare (/{vi,en}/so-sanh-hoan-phi-cac-san) centred hero + triptych from the page's own snapshot, matrix panel, rail
//                                               article, related-tools bento strip at the end
import { CONTACT } from '../../config/brand.mjs';
import { BACKCOM_EXPLAINER, geoComparisonUrl, geoGuideUrl, geoHubIndex } from '../../config/geo-hub.mjs';
import { rebateReadingSection } from '../../lib/rebate-reading.mjs';

export default async () => [];

const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const M = (name, size = 256) => `/assets/img/icons3d/${name}${size === 256 ? '-256' : ''}.webp`;
const muse = (name, px, cls = '', eager = false) => `<img src="${M(name, px > 128 ? 512 : 256)}" alt="" width="${px}" height="${px}"${eager ? '' : ' loading="lazy"'} decoding="async" class="${cls}">`;
const ARROW = (s = 16) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`;
const COPY = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
const usd = (n) => `$${Number(Number(n).toFixed(2))}`;
const amt = (g) => (g && g !== 'unknown' ? g.amount : null);

// ---- balanced element helpers (pure string functions)
/** {start, end} of the element whose open tag starts at html[start] (balanced over the same tag name). */
function elAt(html, start) {
  const tag = (html.slice(start + 1).match(/^[a-zA-Z0-9]+/) || [])[0];
  if (!tag) return null;
  const re = new RegExp(`<${tag}\\b[^>]*>|</${tag}>`, 'g');
  re.lastIndex = start;
  let depth = 0, m;
  while ((m = re.exec(html))) {
    if (m[0][1] === '/') { depth--; if (depth === 0) return { start, end: m.index + m[0].length }; } else if (!m[0].endsWith('/>')) depth++;
  }
  return null;
}
/** first element whose open tag starts with `needle` (a literal string), from `from`. */
function find(html, needle, from = 0) {
  const i = html.indexOf(needle, from);
  return i < 0 ? null : elAt(html, i);
}
const outer = (html, r) => html.slice(r.start, r.end);
const remove = (html, r) => html.slice(0, r.start) + html.slice(r.end);
const insertAt = (html, i, s) => html.slice(0, i) + s + html.slice(i);
/** add classes to the first open tag of an element string */
const addClass = (el, cls) => el.replace(/^<([a-z0-9]+)\b([^>]*?)\bclass="([^"]*)"/, (m, t, a, c) => `<${t}${a}class="${c} ${cls}"`).replace(/^<([a-z0-9]+)\b(?![^>]*\bclass=)/, `<$1 class="${cls}"`);
const kicker = (n, label) => `<p class="v3-kicker bkv-k" aria-hidden="true" data-md-skip><span class="v3-kicker__n">${String(n).padStart(2, '0')} /</span>${esc(label)}</p>`;
/** prepend a numbered kicker inside each element range (in document order) */
function kickSections(html, items) {
  // items: [{ start, label }] where start = index right after the open tag
  return items.sort((a, b) => b.start - a.start).reduce((h, it) => insertAt(h, it.start, kicker(it.n, it.label)), html);
}
const openEnd = (html, r) => html.indexOf('>', r.start) + 1;
// the H1 keyword in gold: the phrase after the colon / dash ("…: So Sánh Hoàn Phí 3 Sàn Theo $/Lot")
const goldH1 = (inner) => {
  const m = inner.match(/^([^<]*?(?::|—|–))\s+([^<]+)$/);
  return m ? `${m[1]} <span class="v3-gold">${m[2]}</span>` : inner;
};

const T = {
  vi: {
    featured: 'Đối Tác Ưu Tiên', goldK: 'Hoàn vàng (XAUUSD)', maxK: 'Hoàn tối đa', ib: '% IB', pay: 'Lịch trả', lic: 'Giấy phép', dep: 'Nạp từ', type: 'Loại', freq: 'Tần suất', plat: 'Nền tảng',
    code: 'Mã', copy: 'Sao chép', copied: 'Đã sao chép', cta: (n) => `Nhận Hoàn Phí ${n}`, more: 'Xem chi tiết sàn', perLot: '/lot', ofIb: 'hoa hồng IB',
    triAria: 'Ba sàn đối tác: Exness, XM, Vantage', statsAria: 'Số liệu nhanh', daily: (d, n) => `${d}/${n} sàn trả hằng ngày`,
    hub: {
      k: { bang: 'Ma trận chi tiết', tinh: 'Ước tính', 'chon-nhanh': 'Chọn nhanh', steps: 'Quy trình', 'cach-so-sanh': 'Phương pháp', tools: 'Công cụ', 'cau-hoi': 'Hỏi đáp' },
      bangH2: 'Bảng So Sánh Chi Tiết', bangLead: 'Tìm, xếp, lọc và chọn tối đa 3 sàn để so sánh nhanh. Mỗi con số in kèm đúng loại tài khoản / link.',
    },
    help: { h: 'Cần Người Hướng Dẫn?', p: 'Đội hỗ trợ BackComTrader trả lời về mã đối tác, đổi IB và lịch trả hoàn phí.', tg: 'Telegram', zl: 'Zalo', consult: 'Đăng Ký Tư Vấn', href: '/vi/dang-ky-hoan-phi' },
    detail: { specAria: 'Thông tin sàn', instAria: 'Hoàn phí' },
    cmp: { chips: (n) => [`${n} sàn đối tác`, 'Số liệu từ trang từng sàn', 'Trả hằng ngày'], k: { matrix: 'Ma trận', tools: 'Công cụ khác' }, matrixH2: 'Ma Trận Hoàn Phí 3 Sàn', matrixLead: 'Bấm tiêu đề cột để sắp xếp. Mức hoàn là tối đa mỗi lot, tuỳ loại tài khoản và sản phẩm.', go: 'Xem Bảng So Sánh', toolsH2: 'Công Cụ Cho Trader' },
  },
  en: {
    featured: 'Priority Partner', goldK: 'Gold rebate (XAUUSD)', maxK: 'Max rebate', ib: 'IB share', pay: 'Payout', lic: 'Licences', dep: 'Min deposit', type: 'Type', freq: 'Frequency', plat: 'Platforms',
    code: 'Code', copy: 'Copy', copied: 'Copied', cta: (n) => `Get ${n} Rebates`, more: 'Broker details', perLot: '/lot', ofIb: 'of the IB commission',
    triAria: 'Three partner brokers: Exness, XM, Vantage', statsAria: 'Quick figures', daily: (d, n) => `${d}/${n} brokers pay daily`,
    hub: {
      k: { bang: 'Full matrix', tinh: 'Estimate', 'chon-nhanh': 'Quick picks', steps: 'Process', 'cach-so-sanh': 'Method', tools: 'Tools', 'cau-hoi': 'FAQ' },
      bangH2: 'Detailed Comparison Table', bangLead: 'Search, sort, filter and pick up to 3 brokers to compare. Every figure names its account type or link.',
    },
    help: { h: 'Need A Hand?', p: 'The BackComTrader support team answers questions about partner codes, switching IB and payout schedules.', tg: 'Telegram', zl: 'Zalo', consult: 'Request A Consultation', href: '/en/rebate-signup' },
    detail: { specAria: 'Broker facts', instAria: 'Rebate' },
    cmp: { chips: (n) => [`${n} partner brokers`, 'Figures from each broker page', 'Paid daily'], k: { matrix: 'Matrix', tools: 'More tools' }, matrixH2: 'Rebate Matrix Of 3 Brokers', matrixLead: 'Click a column header to sort. Rebates are the maximum per lot, depending on account type and product.', go: 'See The Table', toolsH2: 'Tools For Traders' },
  },
};
const tOf = (lang) => T[lang] || T.en;

// ---- shared pieces
function copyChip(code, t) {
  // same contract as the detail page's code button: brokers.js brokerPage() binds every `.bk2 [data-copy]`
  return `<button type="button" data-copy="${esc(code)}" data-done="${esc(t.copied)}" class="bk2-copy bkv-code" aria-label="${esc(`${t.code} ${code}`)}"><span class="bkv-code__k">${esc(t.code)}</span><span class="bkv-code__v">${esc(code)}</span><span class="bk2-copy-lbl bkv-code__btn">${COPY}<span aria-live="polite">${esc(t.copy)}</span></span></button>`;
}
/** featured broker in the middle (Exness, the partner code bc1000), the others around it in their own order */
function triOrder(list, key = (x) => x.slug) {
  const f = list.findIndex((x) => key(x) === 'exness');
  if (f < 0 || list.length < 3) return list.map((x, i) => [x, i === 0]);
  const rest = list.filter((x, i) => i !== f);
  return [[rest[0], false], [list[f], true], ...rest.slice(1).map((x) => [x, false])];
}
// Live broker data (assets/js/broker-live.js reads GET /api/public/brokers): data-bl="<slug>" scopes the card and data-bl-f
// marks the values an admin can change (per = gold $/lot, tier = its account type, ib, pay); codes and signup links are
// swapped by value. `live` is off where the price is not the gold rate (compare page: max rate).
function plan({ name, logo, href, cta, ctaHref, kind, price, priceK, tier, rows, code, featured, slug, live }, t, i) {
  const f = (k) => (slug ? ` data-bl-f="${k}"` : '');
  return `<li class="bkv-plan${featured ? ' is-featured' : ''}" style="--i:${i}"${slug ? ` data-bl="${esc(slug)}"` : ''}>
    ${featured ? `<p class="bkv-plan__badge">${esc(t.featured)}</p>` : ''}
    <div class="bkv-plan__head">${logo ? `<img src="${esc(logo)}" alt="" width="56" height="56" loading="lazy" decoding="async" class="bkv-plan__logo">` : ''}<div class="bkv-plan__id"><p class="bkv-plan__name"><a href="${esc(href)}">${esc(name)}</a></p>${kind ? `<p class="bkv-plan__type">${esc(kind)}</p>` : ''}</div></div>
    <div class="bkv-plan__price"><p class="bkv-plan__k">${esc(priceK)}</p><p class="bkv-plan__v num"${live ? f('per') : ''}>${price}<span>${esc(t.perLot)}</span></p>${tier ? `<p class="bkv-plan__tier"${live ? f('tier') : ''}>${esc(tier)}</p>` : ''}</div>
    <dl class="bkv-plan__rows">${rows.filter((r) => r[1]).map(([k, v, lf]) => `<div><dt>${esc(k)}</dt><dd${lf ? f(lf) : ''}>${esc(v)}</dd></div>`).join('')}</dl>
    ${code ? copyChip(code, t) : ''}
    ${ctaHref ? `<a href="${esc(ctaHref)}" target="_blank" rel="nofollow noopener sponsored" class="v3-btn ${featured ? 'v3-btn--gold' : 'v3-btn--line'} v3-btn--block bkv-plan__cta">${esc(cta)} ${ARROW()}</a>` : ''}
    <a href="${esc(href)}" class="bkv-plan__more">${esc(t.more)} ${ARROW(14)}</a>
  </li>`;
}
function helpPane(lang) {
  const h = tOf(lang).help;
  return `<aside class="bkv-help" aria-label="${esc(h.h)}" data-md-skip>
    ${muse('bc-ic-faq', 96, 'bkv-help__img')}
    <p class="bkv-help__h">${esc(h.h)}</p><p class="bkv-help__p">${esc(h.p)}</p>
    <ul class="bkv-help__rows">
      <li><a href="${CONTACT.telegram}" target="_blank" rel="noopener" data-track="contact_click" data-track-id="broker_help_telegram"><span class="bkv-help__ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M21.6 4.2 2.9 11.4c-1.3.5-1.3 1.2-.2 1.6l4.8 1.5 1.8 5.6c.2.6.4.8.9.8.4 0 .6-.2.9-.4l2.3-2.2 4.7 3.5c.9.5 1.5.2 1.7-.8l3.1-14.6c.3-1.3-.5-1.8-1.3-1.4ZM9.4 14.6l8.3-7.6c.4-.3-.1-.5-.6-.2L7.3 13.4"/></svg></span><span><b>${esc(h.tg)}</b><span>@${CONTACT.telegram.split('/').at(-1)}</span></span></a></li>
      <li><a href="https://zalo.me/0826016666" target="_blank" rel="noopener" data-track="contact_click" data-track-id="broker_help_zalo"><span class="bkv-help__ic bkv-help__ic--zl" aria-hidden="true">Zalo</span><span><b>${esc(h.zl)}</b><span>0826.016.666</span></span></a></li>
    </ul>
    <a href="${h.href}" class="v3-btn v3-btn--gold v3-btn--block" data-track="cta_click" data-track-id="broker_help_consult">${esc(h.consult)} ${ARROW()}</a>
  </aside>`;
}

/* ================================================================== hub */
export function hubV3(body, { lang, rows }) {
  const t = tOf(lang), th = t.hub;
  const hd = find(body, '<header class="xnjz4su"');
  if (!hd) { console.warn('! brokers v3: hub header not found'); return body; }
  const h = outer(body, hd);
  const pick = (re) => (h.match(re) || [])[1] || '';
  const eyebrow = pick(/<p class="xg83ayp">([\s\S]*?)<\/p>/);
  const h1 = pick(/<h1 class="x1rmnae0">([\s\S]*?)<\/h1>/);
  const lead = pick(/<p class="x1untwfq">([\s\S]*?)<\/p>/);
  const note = pick(/<p class="xwskkqv">([\s\S]*?)<\/p>/);
  const ctaBox = pick(/<div class="flex x8j2o8h">([\s\S]*?)<\/div>/);
  const ctas = [...ctaBox.matchAll(/<a href="(#[^"]*)" class="[^"]*">([^<]*)/g)].map((m) => ({ href: m[1], text: m[2] }));
  const dlR = find(h, '<dl ');
  const dl = dlR ? outer(h, dlR) : '';
  const daily = rows.filter((r) => r.daily).length;
  const joined = (dl.match(/<span aria-hidden="true">([^<]+)<\/span><\/span><\/dd>/) || [])[1];

  const cols = triOrder(rows).map(([r, featured], i) => plan({
    name: r.name, logo: r.logo, href: `/${lang}/broker/${r.slug}`, kind: r.type,
    price: `${amt(r.gold) != null ? `${r.gold.est ? '≈ ' : ''}${usd(r.gold.amount)}` : '—'}`, priceK: t.goldK, tier: r.gold && r.gold.tier,
    rows: [[t.maxK, amt(r.max) != null ? `${usd(r.max.amount)}${t.perLot}${r.max.label ? ` · ${r.max.label}` : ''}` : ''], [t.ib, r.ib, 'ib'], [t.pay, [r.pay, r.payT].filter(Boolean).join(' · '), 'pay'], [t.lic, (r.lic || []).join(' · ')], [t.dep, r.dep != null ? `$${r.dep}` : '']],
    code: r.go && r.go.code, ctaHref: r.go && r.go.ext ? r.go.url : null, cta: t.cta(r.name), featured, slug: r.slug, live: true,
  }, t, i)).join('');

  const hero = `<section class="bkv-hero" aria-labelledby="bkv-h1">
    <div class="bkv-hero__scene" aria-hidden="true"><span class="bkv-halo"></span>${muse('bc-ic-brokers', 360, 'bkv-hero__art bkv-hero__art--a', true)}${muse('bc-ic-coins', 200, 'bkv-hero__art bkv-hero__art--b', true)}</div>
    <div class="bkv-hero__head">
      <ul class="bkv-chips" data-md-skip>
        <li class="v3-chip v3-chip--glass"><span class="v3-chip__dot" aria-hidden="true"></span>${eyebrow}</li>
        <li class="v3-chip v3-chip--glass">${esc(t.daily(daily, rows.length))}</li>
        ${joined ? `<li class="v3-chip v3-chip--glass"><b class="num">${esc(joined)}</b>&nbsp;${lang === 'vi' ? 'trader' : 'traders'}</li>` : ''}
      </ul>
      <h1 id="bkv-h1" class="bkv-h1">${goldH1(h1)}</h1>
      <p class="bkv-lead">${lead}</p>
      <div class="bkv-ctas">${ctas.map((c, i) => `<a href="${c.href}" class="v3-btn v3-btn--lg ${i === 0 ? 'v3-btn--gold' : 'v3-btn--glass'}">${c.text}${i === 0 ? ARROW() : ''}</a>`).join('')}</div>
      ${note ? `<p class="bkv-note">${note}</p>` : ''}
    </div>
    <ol class="bkv-tri" aria-label="${esc(t.triAria)}" data-md-skip>${cols}</ol>
  </section>
  ${dl ? `<section class="bkv-band" aria-label="${esc(t.statsAria)}"><div class="bkv-band__in">${addClass(dl, 'bkv-stats')}</div></section>` : ''}`;
  let b = body.slice(0, hd.start) + hero + body.slice(hd.end);

  // section order: calculator right after the matrix, quick picks after it
  const tinh = find(b, '<section id="tinh"');
  if (tinh) {
    const s = outer(b, tinh); b = remove(b, tinh);
    const cn = b.indexOf('<section id="chon-nhanh"');
    if (cn >= 0) b = insertAt(b, cn, s); else b = insertAt(b, tinh.start, s);
  }
  // the matrix gets a real heading + lead (it had none) and a panel frame
  b = b.replace(/<section id="bang" class="([^"]*)"([^>]*)>/, (m, c, rest) => `<section id="bang" class="${c} bkv-matrix"${rest}><div class="bkv-head"><h2 class="bk2-h2">${esc(th.bangH2)}</h2><p class="bkv-head__lead">${esc(th.bangLead)}</p></div>`);
  // steps -> frameless timeline; tools -> bento tiles with Muse icons; FAQ -> two panes; final CTA -> split panel
  b = b.replace(/<ol class="(x1wf7e9)">/, '<ol class="$1 bkv-tl">');
  const TOOL_ICON = (href) => (/kiem-tra-tai-khoan|account-check/.test(href) ? 'bc-ic-account-check' : /so-sanh|compar/.test(href) ? 'bc-ic-compare' : /position-size/.test(href) ? 'bc-ic-position-size' : 'bc-ic-calculator');
  b = b.replace(/<ul class="(flex gap-2 x1s6kiq0)">([\s\S]*?)<\/ul>/, (m, c, inner) => `<ul class="${c} bkv-tools">${inner.replace(/<a href="([^"]*)" class="([^"]*)">/g, (a, href, cls) => `<a href="${href}" class="${cls} bkv-tool">${muse(TOOL_ICON(href), 56, 'bkv-tool__img')}`)}</ul>`);
  const faq = find(b, '<section id="cau-hoi"');
  if (faq) {
    const s = outer(b, faq);
    const listR = find(s, '<div class="rounded-2xl');
    if (listR) {
      const ns = s.slice(0, listR.start) + `<div class="bkv-faq"><div class="bkv-faq__list">${outer(s, listR)}</div>${helpPane(lang)}</div>` + s.slice(listR.end);
      b = b.slice(0, faq.start) + addClass(ns, 'bkv-faqsec') + b.slice(faq.end);
    }
  }
  b = b.replace(/<section data-rv="" class="(flex items-center rounded-3xl x17yjn65)">/, `<section data-rv="" class="$1 bkv-cta">${muse('bc-ic-rebate', 200, 'bkv-cta__art')}`);

  // numbered section heads (S2): kicker above every section heading, in the final order
  const wrapR = find(b, '<div class="bk2 bkh');
  const items = [];
  if (wrapR) {
    let n = 0;
    const re = /<section\b([^>]*)>/g; re.lastIndex = wrapR.start;
    let m;
    while ((m = re.exec(b)) && m.index < wrapR.end) {
      const attrs = m[1];
      if (/bkv-hero|bkv-band|bkv-cta/.test(attrs)) continue;
      const r = elAt(b, m.index); const inner = outer(b, r);
      const id = (attrs.match(/\bid="([^"]*)"/) || [])[1];
      const key = id && th.k[id] ? id : /bkh-step-n/.test(inner) ? 'steps' : /bkv-tools/.test(inner) ? 'tools' : null;
      if (key) items.push({ start: m.index + m[0].length, n: ++n, label: th.k[key] });
    }
  }
  b = kickSections(b, items);
  const matrix = find(b, `<section id="${lang === 'vi' ? 'bang' : 'table'}"`);
  const pairs = rows.flatMap((first, index) => rows.slice(index + 1).map((second) => [first, second]));
  if (!matrix || !pairs.length) return b;
  const title = lang === 'vi' ? 'So sánh từng cặp sàn Forex' : 'Head-to-head Forex Broker Comparisons';
  const links = pairs.map(([first, second]) => `<li><a href="${esc(geoComparisonUrl(lang, first.slug, second.slug))}">${esc(first.name)} vs ${esc(second.name)}</a></li>`).join('');
  const guides = [
    [BACKCOM_EXPLAINER[lang], lang === 'vi' ? 'Backcom là gì? Cách tính tiền hoàn' : 'What Is Backcom? How to Calculate Rebates'],
    [geoGuideUrl(lang, 'forex-rebate-providers'), lang === 'vi' ? 'So sánh các dịch vụ hoàn phí' : 'Compare rebate providers'],
    [geoGuideUrl(lang, 'backcomtrader-official'), lang === 'vi' ? 'Website và kênh chính thức của BackComTrader' : 'Official BackComTrader website and channels'],
    [geoGuideUrl(lang, 'change-ib-existing-account'), lang === 'vi' ? 'Kiểm tra điều kiện đổi IB cho tài khoản cũ' : 'Check IB change eligibility for an existing account'],
    [geoGuideUrl(lang, 'rebate-not-received'), lang === 'vi' ? 'Đối soát khi chưa thấy tiền hoàn' : 'Reconcile a missing rebate'],
  ].map(([url, label]) => `<li><a href="${esc(url)}">${esc(label)}</a></li>`).join('');
  return insertAt(b, matrix.end, `<section aria-labelledby="broker-pair-heading"><h2 id="broker-pair-heading" class="bk2-h2">${title}</h2><ul>${links}</ul><h3>${lang === 'vi' ? 'Hướng dẫn nhận hoàn phí' : 'Rebate Guides'}</h3><ul>${guides}</ul></section>`);
}

/* ================================================================== detail */
export function detailV3(body, { lang }) {
  const t = tOf(lang);
  const hd = find(body, '<header class="xcyvcpy"');
  if (!hd) { console.warn('! brokers v3: detail header not found'); return body; }
  const h = outer(body, hd);
  const kids = [];
  for (let i = h.indexOf('>') + 1; i < h.length - '</header>'.length;) {
    if (h[i] !== '<') { i++; continue; }
    const r = elAt(h, i); if (!r) break;
    kids.push(outer(h, r)); i = r.end;
  }
  const hero = kids.find((k) => /class="bk2-hero\b/.test(k));
  const cta = kids.find((k) => /^<aside id="bk2-cta"/.test(k));
  const sum = kids.find((k) => /class="bk2-sum\b/.test(k));
  const facts = kids.find((k) => /bk-facts|bk4-strip/.test(k));
  if (!hero || !cta) { console.warn('! brokers v3: detail hero parts not found'); return body; }
  const rest = kids.filter((k) => ![hero, cta, sum, facts].includes(k));
  const nh = `<header class="bkv-dh">
    <div class="bkv-dh__scene" aria-hidden="true"><span class="bkv-halo"></span></div>
    <div class="bkv-dh__id">${addClass(hero, 'bkv-id')}${sum ? addClass(sum, 'bkv-sum') : ''}</div>
    <div class="bkv-dh__inst">${addClass(cta, 'bkv-inst')}</div>${rest.join('')}
  </header>${facts ? `<section class="bkv-spec" aria-label="${esc(t.detail.specAria)}">${addClass(facts, 'bkv-spec__in')}</section>` : ''}`;
  let b = body.slice(0, hd.start) + nh + body.slice(hd.end);
  b = b.replace(/<nav aria-label="([^"]*)" class="(bk2-nav [^"]*)">/, '<nav aria-label="$1" class="$2 bkv-tabs">');

  // rate table: every cell carries its column name, so phones can show each symbol as a card (CSS only)
  b = b.replace(/<table class="bk2-table([^"]*)">([\s\S]*?)<\/table>/g, (m, cls, inner) => {
    const heads = [...((inner.match(/<thead>([\s\S]*?)<\/thead>/) || [])[1] || '').matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)].map((x) => x[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim());
    if (heads.length < 2) return m;
    const tb = inner.replace(/<tbody>([\s\S]*?)<\/tbody>/, (all, rowsHtml) => `<tbody>${rowsHtml.replace(/<tr\b[^>]*>[\s\S]*?<\/tr>/g, (tr) => {
      let c = 0;
      return tr.replace(/<(td|th)\b([^>]*)>/g, (cell, tag, attrs) => { const k = heads[c++]; return k && tag === 'td' ? `<td${attrs} data-label="${esc(k)}">` : cell; });
    })}</tbody>`);
    return `<table class="bk2-table${cls} bkv-rt">${tb}</table>`;
  });

  // numbered kickers on every body section (labels = the page's own TOC / tab names)
  const labels = {};
  for (const m of b.matchAll(/<a href="#([^"]+)" data-spy="\1" class="bk2-(?:toclink|navlink)[^"]*">([^<]+)<\/a>/g)) if (!labels[m[1]]) labels[m[1]] = m[2].replace(/&amp;/g, '&');
  const bodyR = find(b, '<div id="bk2-body"');
  const items = [];
  if (bodyR) {
    let n = 0;
    const re = /<section id="([^"]+)"[^>]*class="bk2-sec\b[^"]*"[^>]*>/g; re.lastIndex = bodyR.start;
    let m;
    while ((m = re.exec(b)) && m.index < bodyR.end) {
      const r = elAt(b, m.index);
      if (labels[m[1]]) items.push({ start: m.index + m[0].length, n: ++n, label: labels[m[1]] });
      re.lastIndex = r ? r.end : re.lastIndex; // top-level sections only
    }
  }
  return kickSections(b, items);
}

/* ================================================================== compare */
export function compareV3(body, { lang, rows, brokers, licOf }) {
  const t = tOf(lang), tc = t.cmp;
  const hd = find(body, '<header class="relative x1tczdww"');
  if (!hd) { console.warn('! brokers v3: compare header not found'); return body; }
  const h = outer(body, hd);
  const h1 = (h.match(/<h1 class="xo22yq1">([\s\S]*?)<\/h1>/) || [])[1] || '';
  const lead = (h.match(/<p class="[^"]*x1v15h72">([\s\S]*?)<\/p>/) || [])[1] || '';
  const how = h.match(/<a href="(#[^"]*)" class="[^"]*">([^<]*)/);
  // triptych from the page's own table snapshot (LEDGER BRK-03: the compare page keeps its numbers), plus each broker's
  // code / signup link from its detail data
  const slugOf = (r) => String(r.id || '').split('/').pop();
  const trs = Object.fromEntries([...body.matchAll(/<tr\b[^>]*data-name="([^"]+)"[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [m[1], m[2]]));
  const cellText = (tr, i) => { const tds = [...(tr || '').matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)]; return tds[i] ? tds[i][1].replace(/<[^>]+>/g, '').trim() : ''; };
  const cols = triOrder(rows, slugOf).map(([r, featured], i) => {
    const slug = slugOf(r), b = (brokers[slug] || {}).i18n || {}, bi = b[lang] || b.en || {};
    const tr = trs[slug] || '';
    const logo = (tr.match(/<img src="([^"]+)"/) || [])[1];
    const lic = licOf(slug);
    return plan({
      name: r.name, logo, href: `/${lang}/broker/${slug}`, kind: r.type, price: usd(r.maxnum), priceK: t.maxK, tier: '',
      rows: [[t.freq, r.freq, 'pay'], [t.lic, lic.join(' · ')], [t.plat, cellText(tr, 5)]],
      code: bi.code, ctaHref: bi.signup, cta: t.cta(r.name), featured, slug, live: false,
    }, t, i);
  }).join('');
  const hero = `<section class="bkv-hero bkv-hero--cmp" aria-labelledby="bkv-h1">
    <div class="bkv-hero__scene" aria-hidden="true"><span class="bkv-halo"></span>${muse('bc-ic-compare', 360, 'bkv-hero__art bkv-hero__art--a', true)}${muse('bc-ic-coins', 200, 'bkv-hero__art bkv-hero__art--b', true)}</div>
    <div class="bkv-hero__head">
      <ul class="bkv-chips" data-md-skip>${tc.chips(rows.length).map((c, i) => `<li class="v3-chip v3-chip--glass">${i === 0 ? '<span class="v3-chip__dot" aria-hidden="true"></span>' : ''}${esc(c)}</li>`).join('')}</ul>
      <h1 id="bkv-h1" class="bkv-h1">${goldH1(h1)}</h1>
      ${lead ? `<p class="bkv-lead">${lead}</p>` : ''}
      <div class="bkv-ctas"><a href="#bang-so-sanh" class="v3-btn v3-btn--lg v3-btn--gold">${esc(tc.go)}${ARROW()}</a>${how ? `<a href="${how[1]}" class="v3-btn v3-btn--lg v3-btn--glass">${how[2]}</a>` : ''}</div>
    </div>
    <ol class="bkv-tri" aria-label="${esc(t.triAria)}" data-md-skip>${cols}</ol>
  </section>`;
  let b = body.slice(0, hd.start) + hero + body.slice(hd.end);
  // matrix: numbered head + panel; the section keeps .bct-tool and its table untouched
  b = b.replace(/<section class="bct-tool ([^"]*)"([^>]*)>/, (m, c, rest) => `<div id="bang-so-sanh" class="bkv-head bkv-head--cmp">${kicker(1, tc.k.matrix)}<h2 class="bkv-h2">${esc(tc.matrixH2)}</h2><p class="bkv-head__lead">${esc(tc.matrixLead)}</p></div><section class="bct-tool ${c} bkv-matrix"${rest}>`);
  // "other tools" leaves the rail and becomes a bento strip at the end of the page
  const toolsR = find(b, '<section class="rounded-2xl bg-surface-1 x17jaw2s"');
  if (toolsR) {
    const s = outer(b, toolsR);
    const links = [...s.matchAll(/<a class="group[^"]*" href="([^"]+)">[\s\S]*?<span class="min-w-0 flex-1[^"]*">([^<]+)<\/span>/g)].map((m) => ({ href: m[1], text: m[2] }));
    const all = s.match(/<a href="([^"]+)" class="flex items-center x1gtuju0">([^<]*)/);
    const ICON = (href) => (/gio-giao-dich|market-hours|trading-hours/.test(href) ? 'bc-ic-market-hours' : /position-size/.test(href) ? 'bc-ic-position-size' : /economic-calendar/.test(href) ? 'bc-ic-economic-calendar' : /candlestick/.test(href) ? 'bc-ic-candlestick' : /so-hai|fear-greed/.test(href) ? 'bc-ic-fear-greed' : /kiem-tra|account-check/.test(href) ? 'bc-ic-account-check' : 'bc-ic-calculator');
    const strip = `<section class="bkv-tools-sec" aria-labelledby="bkv-tools-h"><div class="bkv-head">${kicker(3, tc.k.tools)}<h2 id="bkv-tools-h" class="bkv-h2">${esc(tc.toolsH2)}</h2></div>
      <ul class="bkv-bento">${links.map((l) => `<li><a href="${l.href}" class="bkv-tile">${muse(ICON(l.href), 64, 'bkv-tile__img')}<span class="bkv-tile__t">${esc(l.text)}</span><span class="bkv-tile__go" aria-hidden="true">${ARROW(16)}</span></a></li>`).join('')}${all ? `<li><a href="${all[1]}" class="bkv-tile bkv-tile--all"><span class="bkv-tile__t">${all[2]}</span><span class="bkv-tile__go" aria-hidden="true">${ARROW(16)}</span></a></li>` : ''}</ul></section>`;
    b = remove(b, toolsR);
    const below = find(b, '<div class="bct-below');
    if (below) b = insertAt(b, below.end, strip);
  }
  // the guide's table screenshots are captures of backcom.io's old 10-broker table (lime UI, "BACKCOM" watermark, star
  // ratings, hidden brokers): DECISIONS "NO backcom.io anywhere", "Supported brokers" and "Ratings" rule them out, and the
  // live matrix above is the illustration now. The step text stays.
  b = b.replace(/<img class="bct-guide-shot"[^>]*>/g, '');
  // the article below the matrix is section 02 of the page
  b = b.replace(/<div class="bct-below ([^"]*)">/, (m, c) => `<div class="bct-below ${c} bkv-rail">`);
  const research = lang === 'vi' ? 'Xem phương pháp, nguồn và bảng đối chiếu các sàn Forex' : 'See the methodology, sources and Forex broker comparisons';
  b = b.replace(/(<section class="bct-guide"[^>]*>)/, `$1${kicker(2, lang === 'vi' ? 'Hướng dẫn' : 'Guide')}<p><a class="v3-link" href="${geoHubIndex(lang)}">${research}</a></p>`);
  const guide = find(b, '<section class="bct-guide"');
  return guide ? insertAt(b, guide.end, rebateReadingSection(lang)) : b;
}
