// Generate the home-static reconstruction spec: LEDGER.md, test-vectors.json, endpoints.json, REA ledger input + bundle.
// Usage: node devtools/rea-home-static-ledger.cjs   (reads/writes docs/research/rea/home-static/)
// Formulas below are ports of the minified backcom.io sources (module ids cited per obligation); vectors marked
// "observed" were read back from the live site by devtools/rea-home-static-drive.cjs flows.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const O = path.join(__dirname, '..', 'docs', 'research', 'rea', 'home-static');
const rd = f => JSON.parse(fs.readFileSync(path.join(O, f), 'utf8'));
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const findChunk = name => { const hit = []; const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name === name) hit.push(p); } }; walk(path.join(O, 'scripts')); walk(path.join(O, 'scripts-vi-home')); walk(path.join(O, 'scripts-vi-home-consult')); return hit[0]; };
const isoFile = prefix => { const d = path.join(O, 'scripts-vi-home', 'files', 'isolated'); return path.join(d, fs.readdirSync(d).find(f => f.startsWith(prefix))); };

// ---------- evidence ids ----------
const E = {
  bundleVi: 'ev_a5c1102911b51cb8635f122519a23e742c1992584adcfeeb22f75d22774e77fc',
  bundleEn: 'ev_53c78e6095f580176194892a4fea7d978baab86413ea6410a1dc7a0c23cc64ae',
  inspectVi: 'ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c',
  inspectConsult: 'ev_d470086935f2ef17d90c640da252086d1b14d800876bdeb6e243e60a7d8a14f5',
  inspectEn: 'ev_75eb7dc83c4cc56e6dbfec47900a3b5cac8a988839bdcb6e89665e111d760756',
  observe: 'ev_5185d4e37156f77550663d1f1f4528869bb3955d6c16acf0406c6ca5c99dcab6',
  har: 'ev_47fe52bcca568620333b0fd2cb0a4e62ade6479516be2ee38b222c2e262390c6',
  app: 'ev_5bfa3bd72e425a7d53da4f8e4bff77db25904c5f5e0ef623339a6fff612d67f0',
  compare: 'ev_193e7f2eed40032bbfaa0d29f9fa283eab6940606a7cff11c7f57413adbfc281',
  partner: 'ev_cc38bc480947e629ccdb578c601079ab729db661e905a4ee3d2a4318143e71a7',
  partnerI: 'ev_e3133590307d4192921641bdb5d4f550df543355ea72b9c11bac35889974fdde',
  signup: 'ev_a7a070530cd05c70ae14a646a74d6ec013d0cd9651a074cd4d4c0c053f14a0a8',
  signupI: 'ev_f0da410234f2df0f52809fe310f652e55ad70d318f2c0fe39e8fe015e199acc9',
  contact: 'ev_a5502204e5e9b168085527f9247e8bd478240dc5abd2007ea5cf52c07f56fd0c',
  about: 'ev_2ccd30778a1cdb5f441455193b60edfa84e5c3c9330a2dd10e8af0879caf3d07',
  brand: 'ev_e24598adc5ae6bbaa949cbb46e667fde8d38ce25fbca4c9b12f9efa8e8c13119',
  brandI: 'ev_724adbfb3a0b172801cc7fe6586f5d88d89d2b10bef91ea085617f69cba238b6',
  community: 'ev_9c176c65183f9a8a238f29d4a487d99cbf17a44f1fc62ae183cfffda788bc72f',
  communityI: 'ev_eabf1cc7a51580a0ee1050e3bdd0e484d668cbe68a45a320b81db0c7e5d223a4',
  forex: 'ev_74fc3cbebbf566906ba4201a72bdd8ff522db181f49b9a9f67c283b53b4361cd',
  forexI: 'ev_4ba8b26c4c0426e19324d27e936f8c32c3a9138b24a0beda626fe4b2d7049e5d',
  privacy: 'ev_07d4c926706ac710c4fe960e1271bb5771070d0131802e0925f61a4365ea104f',
  privacyI: 'ev_d1aa7e6ed26db6ddeea9b2dc82bf7426c892cfaf714235eed936b3df1eccd8b9',
  vip: 'ev_989f95fe14bd59804cacb00ab0376c717779ae5b1073db016caa44ddc7b8b4fd',
  vipI: 'ev_151f85398463b67c40a24683ea9b136eafa9b1dffa0918ae7f9e603e83a82688',
  referral: 'ev_39c4ffb4b45a92d8b520a9a0f06608549afa57c86198168bd9731e92d2da0360',
  copyTrading: 'ev_addaeacee82e8267247fe88689e6929fc37839291583b630b53f161d3b6b8ef1',
  mediaKit: 'ev_10be6859bcba841f96a23b4483fab233f02680a5ca1925ed1e326211211b30cc',
  lCalcRange: 'ev_cdc8c78b52bcac0855465101a492c8cbba4c710296702dd9a397bbb77fa90597',
  lCalcChip: 'ev_5c5515a440902990ffec82af272a25dbc218ec7be46234eaeeba8e9bb1863d81',
  lDisc: 'ev_44d5503f0e790d97f545a38b68e1721c03b8b8ebb3081e05a3655530c4f1cc96',
  lRisk: 'ev_040128259696e89441efacde07f7e39f6ef7658f5667a89ebdaf6ffcee28fcb6',
  lTurbo: 'ev_3a57283bd41d7bc379985eb8ed36d24d2a79519177f87f1cb4280ffa1a61d459',
  lTheme: 'ev_68696b424622597e121a679489d37bc30c9d5187f470a41aecb7a25fc8001e36',
  lCompare: 'ev_35350469904e753f85d1c63fd79bb0f4e3bfe014b7256f9d2d864ad2fcd443a1',
  lTab: 'ev_3ed87192002ef6cdc6910310cb12a2c27f1c7cdc797abe25a54d911b945150a3',
  lFaq: 'ev_d070bd94321f70159d0acad12765dbd51a98907ce24ba521f18c1a591faaa0b1',
  lFaqSum: 'ev_4602aa25972a43600839467641a62dce7383c22bbfbfb5be53eaa53a8f87b339',
  lNav: 'ev_6a25a978cc3f1b0a7d71a4e157798b101e62eb08960c68505748e7798ff7a3c3',
  lSupport: 'ev_522e94238ad720459abc23da6b360251c7290573c3359415f48fc7ddfe8d9d99',
  lBtt: 'ev_f4e0082aa410d53e6e194499b5ec0e0b3967955212b64e3c3482e8cf5461f71f',
  lCookie: 'ev_ea4604a0134aea33a8fed96812e1050e1ce257afa06fdfafb8780abb6909c6c0',
  lDoc: 'ev_31c88e4e3e90674dab670ad7b51a1fe4d2bd6f2f2fb617c2f07c4c2fb48aff46'
};

// ---------- source artifacts (sha256 of exported verified copies) ----------
const A = {};
for (const c of ['3uav081ov7jhd', '2mxgsw9uqsdo_', '1_awaa7i1ulfb', '34ns1_wdcmu68', '219lbt_71_hsb', '28d3_k9c0ga0o', '2beq1v7fjgu9m', '155clhd_tln8j', '25c0khjavbmnl', '0m8nmpi5wemqo', '2b7oy7lru9kcs', '20ksgfo551tv7', '2y_o1077b6orw']) {
  const f = findChunk(c + '.js'); if (f) A[c] = { sha: sha(f), file: path.relative(O, f).replace(/\\/g, '/') };
}
for (const [k, p] of Object.entries({ consentDefault: 'source-1-', discModal: 'source-5-', gaLite: 'source-15-', riskBar: 'source-16-', metaPixel: 'source-17-', turboBar: 'source-18-' })) { const f = isoFile(p); A[k] = { sha: sha(f), file: path.relative(O, f).replace(/\\/g, '/') }; }

// ---------- exact ports used to compute vectors ----------
const fmtUsd = (v, loc) => '$' + v.toLocaleString(loc === 'vi' ? 'vi-VN' : loc === 'ko' ? 'ko-KR' : 'en-US', { maximumFractionDigits: 0 });
const fmtCompact = (v, loc) => '$' + new Intl.NumberFormat(loc === 'ko' ? 'ko-KR' : loc === 'vi' ? 'vi-VN' : 'en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(v);
const volume = M => { const g = 1e4 * Math.pow(2e3, M / 100); const f = Math.pow(10, Math.floor(Math.log10(g)) - 1); return Math.round(g / f) * f; };
const pay = O => Math.max(0.5, Math.min(1.6, 1.6 - 0.32 * Math.log10(1 + O))).toFixed(2) + 's';
const tier = W => [90, 130, 175, 230][W < 0.1 ? 0 : W < 0.3 ? 1 : W < 0.6 ? 2 : 3];
const DEFAULT_M = Math.round(Math.log(100) / Math.log(2e3) * 100);
const calc = { vi: JSON.parse(fs.readFileSync(path.join(O, 'data', 'calc-vi.json'), 'utf8')), en: JSON.parse(fs.readFileSync(path.join(O, 'data', 'calc-en.json'), 'utf8')) };
const ctaWith = { vi: (a, b) => `Nhận ~${a}/tháng với ${b}`, en: (a, b) => `Get ~${a}/month with ${b}` };
function forexVec(loc, brokerName, N, observed) {
  const b = calc[loc].brokers.find(x => x.name === brokerName && x.market === 'forex');
  const O = N * b.perLot;
  return { feature: 'home.rebateCalc.forex', locale: loc, observed: !!observed, inputs: { broker: brokerName, lots: N }, expected: { monthText: fmtUsd(O, loc), yearText: fmtUsd(12 * O, loc), rawMonth: +O.toFixed(6), badge: `$${b.perLot}/lot`, label: `${calc[loc].labelForex} → ${N} ${calc[loc].suffixForex}`, estimate: (loc === 'vi' ? `Ước tính theo mức hoàn $${b.perLot}/lot. Số thực tế tùy cặp tiền và loại tài khoản.` : `Estimate at $${b.perLot}/lot. Actual amount depends on symbol and account type.`), ctaText: ctaWith[loc](fmtUsd(O, loc), b.name), ctaHref: b.url, dataTrackLots: String(N), rangeFill: `${(N - 1) / 499 * 100}%`, payDuration: pay(O), lineTier: tier((N - 1) / 499) } };
}
function cryptoVec(loc, brokerName, M, observed) {
  const b = calc[loc].brokers.find(x => x.name === brokerName && x.market === 'crypto');
  const L = volume(M), O = L * calc[loc].feeCrypto * (b.rebate / 100);
  return { feature: 'home.rebateCalc.crypto', locale: loc, observed: !!observed, inputs: { broker: brokerName, sliderM: M }, expected: { volume: L, volumeText: fmtCompact(L, loc), ariaValuetext: fmtCompact(L, loc), monthText: fmtUsd(O, loc), yearText: fmtUsd(12 * O, loc), rawMonth: +O.toFixed(6), badge: `${b.rebate}% of fees`, estimate: `Estimate: ${(100 * calc[loc].feeCrypto).toLocaleString('en-US', { maximumFractionDigits: 3 })}% trading fee × ${b.rebate}% rebate. Actual fees vary by exchange and order type.`, ctaText: O > 0 ? ctaWith[loc](fmtUsd(O, loc), b.name) : '(ui.calcCta)', ctaHref: b.url, dataTrackLots: `vol:${Math.round(L)}`, rangeFill: `${M}%`, payDuration: pay(O), lineTier: tier(M / 100) } };
}
function compareVec(loc, idx, observed) {
  const tiers = [10, 50, 200], v = tiers[idx], perLot = calc[loc].brokers.find(b => b.market === 'forex' && b.perLot).perLot;
  const nf = new Intl.NumberFormat(loc === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: 0 }), w = x => `$${nf.format(x)}`, N = v * perLot;
  const T = loc === 'vi' ? { scale: ['Trader cá nhân', 'Trader tích cực', 'Trader chuyên nghiệp'], per: '/tháng', year: x => `≈ ${x} mỗi năm`, miss: x => `Bỏ lỡ ≈ ${x} mỗi tháng`, est: 'Ước tính · Exness $7.96/lot' } : { scale: ['Casual trader', 'Active trader', 'Pro trader'], per: '/mo', year: x => `≈ ${x} per year`, miss: x => `Missing out on ≈ ${x} a month`, est: 'Estimate · Exness $7.96/lot' };
  return { feature: 'home.compareRows', locale: loc, observed: !!observed, inputs: { tierIndex: idx, lots: v }, expected: { caption: `${T.scale[idx]} · ${v} lot${T.per}`, backcomMonth: `${w(N)}${T.per}`, backcomYear: T.year(w(12 * N)), kolMonth: '$0', kolMiss: T.miss(w(N)), estimate: T.est, ariaChecked: tiers.map((_, i) => String(i === idx)) } };
}
// ConsultForm client validation (port of module 19052)
const LINK = /(https?:\/\/|www\.|<|>)/i, EMAIL = /^[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[A-Za-z]{2,}$/;
function consultValidate(g) {
  const a = {}; let s = g.name.trim(); s ? (s.length > 80 || LINK.test(s)) && (a.name = 'name') : a.name = 'required';
  const c = g.email.trim(); c ? (c.length > 191 || !EMAIL.test(c)) && (a.email = 'email') : a.email = 'required';
  const u = g.phone.trim(), m = u.replace(/\D/g, ''); u ? (!/^\+?[0-9 ().-]+$/.test(u) || m.length < 6 || m.length > 15 || u.length > 32) && (a.phone = 'phone') : a.phone = 'required';
  const h = g.telegram.trim().replace(/^(https?:\/\/)?(t\.me|telegram\.me)\//i, ''); h && (h.length > 64 || LINK.test(h)) && (a.telegram = 'telegram');
  return a;
}
const ERR = { vi: { required: 'Vui lòng điền ô này.', name: 'Tên dài 1–80 ký tự, không chứa đường link.', email: 'Email chưa đúng định dạng.', phone: 'Số điện thoại cần 6–15 chữ số.', telegram: 'Telegram chưa đúng (tối đa 64 ký tự, không chứa đường link).' }, en: { required: 'Please fill in this field.', name: 'Use 1–80 characters, without links.', email: 'Please enter a valid email address.', phone: 'Phone numbers need 6–15 digits.', telegram: 'Please enter a valid Telegram username (up to 64 characters, no links).' } };
const SIGNUP_PATH_RE = /^\/(?:(?:vi|en|ko)\/(?:dang-ky-hoan-phi|rebate-signup)|[a-z]{2}\/rebate-signup)\/?$/;
function countUpParse(value, locale = 'en') {
  const o = /^([^\d]*)([\d.,]+)(.*)$/.exec(value); if (!o) return null;
  const [, t, r, n] = o, [a, l] = locale === 'vi' ? ['.', ','] : [',', '.'];
  const h = Number(r.split(a).join('').replace(l, '.')), u = (r.split(l)[1] ?? '').length;
  const fmt = c => `${t}${r.includes(a) ? c.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US', { minimumFractionDigits: u, maximumFractionDigits: u }) : c.toFixed(u).replace('.', l)}${n}`;
  return { prefix: t, number: h, suffix: n, decimals: u, atHalfTime: fmt(h * (1 - Math.pow(0.5, 3))), final: fmt(h) };
}
function consentValid(o, now) { return !!o && o.rev === 2 && typeof o.ts === 'number' && !(now - o.ts > 31536e6) && !(o.ts > now + 6e4); }
function inferTrack(href, origin = 'https://backcom.io') {
  let t; try { t = new URL(href, origin); } catch { return null; }
  const isEx = u => (u.protocol === 'https:' || u.protocol === 'http:') && (/(^|\.)(toexness\.com|exnessonelink\.com)$/i.test(u.hostname) || (/(^|\.)exness\.[a-z]+$/i.test(u.hostname) && /^\/a\/[^/]+/i.test(u.pathname)));
  if (isEx(t)) return { name: 'broker_signup', params: { broker: 'exness', link_url: t.href } };
  if (/(^|\.)(go\.backcom\.io|ic\.com|ultgo\.com)$/i.test(t.hostname) || t.searchParams.has('camp')) return { name: 'broker_signup', params: { broker: t.hostname === 'go.backcom.io' ? t.pathname.replace(/^\/+|\/+$/g, '') : t.hostname.replace(/^www\./, ''), link_url: t.href } };
  if (t.hostname === 'app.backcom.io') return { name: 'app_open', params: { link_url: t.href } };
  const same = t.hostname === new URL(origin).hostname || t.hostname === 'localhost' || t.hostname === '127.0.0.1';
  if (same && /-checker\/?$/.test(t.pathname)) return { name: 'checker_open', params: { checker: t.pathname.split('/').filter(Boolean).pop() ?? '' } };
  if (same && /\/(dang-ky-hoan-phi|rebate-signup|register-rebate|contact|lien-he)\/?$/.test(t.pathname)) return { name: 'consult_open', params: { link_url: t.pathname } };
  return null;
}
function carouselSlideWidth(clientWidth, bp, st) {
  const num = k => { const l = st[k]; const r = typeof l === 'object' ? Number(l?.size) : Number(l); return Number.isFinite(r) && r > 0 ? r : undefined; };
  const e = bp, a = num('slides_to_show' + e) ?? num('slides_to_show') ?? 1, s = num('image_spacing_custom' + e) ?? num('image_spacing_custom') ?? 0, i = st.offset_sides && st.offset_sides !== 'none' ? num('offset_width' + e) ?? num('offset_width') ?? 0 : 0;
  return { slides: a, gap: s, offset: i, width: (clientWidth - s * (a - 1) - i) / a };
}
const forexCarousel = { offset_sides: 'right', image_spacing_custom: { unit: 'px', size: 30 }, slides_to_show: '3', offset_width_mobile: { unit: 'px', size: 50 }, image_spacing_custom_mobile: { unit: 'px', size: 20 }, slides_to_show_tablet: '2', slides_to_show_mobile: '1', autoplay: 'yes', autoplay_speed: 5000, pause_on_hover: 'yes', pause_on_interaction: 'yes', offset_width: { unit: 'px', size: 80 }, offset_width_tablet: { unit: 'px', size: '' }, image_spacing_custom_tablet: { unit: 'px', size: '' } };
const ldtbFormat = (secs, L = { d: '' }) => { const pad = n => (n < 10 ? '0' : '') + n; const d = Math.floor(secs / 86400), h = Math.floor(secs % 86400 / 3600), m = Math.floor(secs % 3600 / 60), s = secs % 60; return (d > 0 ? d + L.d : '') + pad(h) + ':' + pad(m) + ':' + pad(s); };

module.exports = { E, A, fmtUsd, fmtCompact, volume, pay, tier, DEFAULT_M, calc, forexVec, cryptoVec, compareVec, consultValidate, ERR, SIGNUP_PATH_RE, countUpParse, consentValid, inferTrack, carouselSlideWidth, forexCarousel, ldtbFormat, O, rd };
if (require.main === module) require('./rea-home-static-ledger-write.cjs');
