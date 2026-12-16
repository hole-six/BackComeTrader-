#!/usr/bin/env node
// GEO hub generator (G3). Zero dependencies.
// Reads the sourced facts in src/data/geo/entities/*.json (schema: src/data/geo/SCHEMA.md, keys: FIELDS.md)
// and writes an AI-readable comparison + Q&A knowledge hub into ai/:
//   ai/data/{entities.json, qa.jsonl, comparisons.json}
//   ai/md/{vi,en}/{entities,compare,questions,rankings}/*.md (+ index.md)
//   ai/html/{vi,en}/... static pages, ai/html/assets/hub.css, sitemap.xml, robots.txt
//   ai/llms.txt, ai/llms-full.txt (digest), ai/llms-complete.txt, ai/index.md
// Rules: every number in an answer is a fact reference (slug|field|path) that resolves to a value with a source URL,
// or a derivation (op + args) that scripts/geo/validate.mjs recomputes. Unknown facts -> the question is skipped.
// Usage: node scripts/geo/generate.mjs            (GEO_HUB_BASE=https://<subdomain> to set canonical URLs)

import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRAND as SITE_BRAND, brandText } from '../../src/config/brand.mjs';
import { isSupported, isHiddenPath, SUPPORTED } from '../../src/config/brokers.mjs';
import { BACKCOM_PROFILE_ID, comparisonId, GEO_HUB_ORIGIN, REBATE_GUIDE_SECTIONS, REBATE_HUB } from '../../src/config/geo-hub.mjs';
import { ENTITY, truncate } from '../../src/lib/seo.mjs';
import { BROKER_GUIDES } from './broker-guides.mjs';
import { REBATE_HELP_GUIDES, REBATE_SECTION_SOURCES } from './rebate-help-guides.mjs';
import { CHOOSE_ID, CHECKED as CHOOSE_CHECKED, CHOOSE_TITLE, chooseGuide } from './choose-backcomtrader-guide.mjs';
import { PROFILE_DATE, PROFILE_TITLE, backcomProfile } from './backcomtrader-rebate-profile.mjs';
import { LINK_STATUS_ID, LINK_STATUS_TITLE, linkStatusGuide } from './rebate-link-status-guide.mjs';
import { attachEverydayQuestions, everydayQuestions, EVERYDAY_QUESTION_PATH } from './everyday-questions.mjs';
import { MARKET_CHECK_DATE, MARKET_GUIDES } from './market-guides.mjs';
import { COVERAGE_INTENTS, COVERAGE_TITLE } from './rebate-coverage.mjs';
import { basics, featured, guideGroup, sections as knowledgeSections } from './knowledge-map.mjs';
import { DECISION_MOTIFS, registerDecisionIntents } from './decision-motifs.mjs';
import { serviceQuestions } from './service-questions.mjs';
import { exnessEvidenceGuides } from './exness-evidence-questions.mjs';
import { providerComparisonLinks } from './provider-comparison-guides.mjs';
import { reconciliationGuides } from './reconciliation-questions.mjs';
import { renderNetCostCalculator } from './net-cost-guide.mjs';
import { publishedRateGuides } from './published-rate-guides.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ENT_DIR = join(ROOT, 'src/data/geo/entities');
// GEO_OUT lets parallel authors build into their own folder; the default (ai/) is what CI and the repo use
const OUT = process.env.GEO_OUT ? resolve(process.env.GEO_OUT) : join(ROOT, 'ai');
const HERE = dirname(fileURLToPath(import.meta.url));
const EVERYDAY_QUESTIONS = everydayQuestions();

// ---- configuration ---------------------------------------------------------------------------------
/** Main site. Every link to backcom.io is built from this one constant. */
export const BASE_MAIN = 'https://backcomtrader.vn';
/** Public URL of the hub root. htmlPath() adds the html/ directory. */
const HUB_BASE = (process.env.GEO_HUB_BASE || GEO_HUB_ORIGIN).replace(/\/+$/, '');
/** backcom.io withholds Vietnamese crypto-exchange content (Decree 284/2026/NĐ-CP). The VI hub mirrors that policy. */
const VI_CRYPTO = false;
const LANGS = ['vi', 'en'];
const TYPES = ['broker', 'exchange', 'rebate-platform'];
const HUB_NAME = { vi: 'Kho kiến thức hoàn phí CFD', en: 'CFD Rebate Knowledge Hub' };
const HUB_DESCRIPTION = {
  vi: 'So sánh Exness, XM, Vantage và các nền tảng hoàn phí tại BackComTrader. Xem bảng đối chiếu, nguồn dữ kiện và ngày kiểm tra.',
  en: 'Compare Exness, XM, Vantage and trading rebate services on BackComTrader. Find side-by-side facts, source links and verification dates.',
  chooser: 'Explore BackComTrader’s broker and rebate comparisons in Vietnamese or English, with side-by-side facts, sources and verification dates.',
};
/** G2 report: these platforms' published venue lists are partial, so "not listed" answers are not generated for them. */
const PARTIAL_LISTS = new Set(['tethermax', 'backcomhub']);

// ---- load ------------------------------------------------------------------------------------------
// Supported brokers switch (src/config/brokers.mjs, docs/DECISIONS.md "Supported brokers", owner 2026-12-02): a broker or
// exchange entity carries BackComTrader's rebate table for that venue (backcom_rebate, partner code, signup page), so its
// pages, pairs, rankings and Q&A would present it as supported. Only supported venues and the rebate platforms (BackComTrader
// and its competitors) are loaded; the hidden venues' fact files stay in src/data/geo/entities for when they come back.
// Competitors' own venue lists still name hidden venues: those answers are about the competitor, not BackComTrader.
const ALL_ENTS = readdirSync(ENT_DIR).filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(join(ENT_DIR, f), 'utf8')));
export const HIDDEN_ENTS = ALL_ENTS.filter((e) => e.type !== 'rebate-platform' && !isSupported(e.slug)).map((e) => e.slug);
const ENTS = ALL_ENTS.filter((e) => e.type === 'rebate-platform' || isSupported(e.slug))
  .sort((a, b) => TYPES.indexOf(a.type) - TYPES.indexOf(b.type) || (a.slug === 'backcom' ? -1 : b.slug === 'backcom' ? 1 : a.name.localeCompare(b.name)));
const E = Object.fromEntries(ENTS.map((e) => [e.slug, e]));
const BC = E.backcom;
/** Display brand (docs/DECISIONS.md 2026-12-01). Facts, sources and the website stay as captured from backcom.io. */
const BRAND = SITE_BRAND.name; // BackComTrader
// Brand wording rule (src/config/brand.mjs): the only alternate name is the old site name "Backcom.io". Bare "Backcom" is
// also the generic VI/EN word for a rebate, so it is not used as a name of this entity (no alias questions, no alternateName).
if (BC && BC.name !== BRAND) {
  BC.aliases = [SITE_BRAND.legacyName];
  BC.name = BRAND;
}
/** Brand rule on generated prose (answers, table cells): "Backcom.io" / its products -> BackComTrader, the generic word
 *  "Backcom" stays; text inside "double quotes" is a verbatim quote of a source page and is left as published. */
const brandProse = (s) => String(s).split(/("[^"]*")/).map((p, i) => (i % 2 ? p : brandText(p))).join('');
// Entity summaries are display prose (not fact values): name BackCom by its brand there too (same rule as the site).
for (const e of ENTS) if (e.summary) for (const k of Object.keys(e.summary)) e.summary[k] = brandText(String(e.summary[k]));
let DATA_DATE = '0000';
for (const e of ENTS) for (const f of Object.values(e.fields)) if (f.checked > DATA_DATE) DATA_DATE = f.checked;
const DATA_YEAR = Number(DATA_DATE.slice(0, 4));

const byType = (t) => ENTS.filter((e) => e.type === t);
const isCryptoOnlyPlatform = (e) => e.type === 'rebate-platform' && !(e.fields.supported_brokers?.value?.length);
function inLang(lang, e) {
  if (lang === 'en' || VI_CRYPTO) return true;
  return e.type === 'broker' || (e.type === 'rebate-platform' && !isCryptoOnlyPlatform(e));
}
const has = (e, k) => e.fields[k] != null && e.fields[k].value != null;

// venue name -> entity slug (brokers and exchanges), or a normalized key for venues we have no entity for
const VENUE = {};
const nkey = (s) => String(s).toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]/g, '');
for (const e of ENTS) if (e.type !== 'rebate-platform') for (const n of [e.name, e.slug, ...(e.aliases || [])]) VENUE[nkey(n)] = e.slug;
const venueSlug = (name) => VENUE[nkey(name)] || null;
const venueIsExchange = (name) => { const s = venueSlug(name); return s ? E[s].type === 'exchange' : false; };

// ---- fact references -------------------------------------------------------------------------------
function resolveRef(ref) {
  const [slug, key, sub = ''] = ref.split('|');
  const f = E[slug]?.fields?.[key];
  if (!f) return null;
  if (sub === '@note') return { value: f.note, source: f.source, checked: f.checked };
  let v = f.value, src = f.source;
  if (sub) for (const p of sub.split('.')) {
    if (v == null) return null;
    v = v[p];
    if (v && typeof v === 'object' && !Array.isArray(v) && typeof v.source === 'string') src = v.source;
  }
  return { value: v, source: src, checked: f.checked };
}

const round = (x, dp = 4) => { const m = 10 ** dp; return Math.round(x * m) / m; };
const OPS = {
  sub: (a, b) => a - b,
  add: (...x) => x.reduce((s, n) => s + n, 0),
  mul: (a, b) => a * b,
  net: (fee, pct) => (fee * (100 - pct)) / 100,
  years: (y) => DATA_YEAR - y,
};
class Skip extends Error {}
const skip = () => { throw new Skip(); };

/** Answer builder: records every fact and derivation an answer uses. */
class Ans {
  constructor() { this.refs = new Map(); this.der = []; this.ents = new Set(); this.flds = new Set(); }
  /** value of a fact (registers it). Throws Skip when the fact is missing. */
  v(e, key, sub = '') {
    const ref = `${e.slug}|${key}|${sub}`;
    const r = resolveRef(ref);
    if (!r || r.value == null || r.value === '') skip();
    this.refs.set(ref, r); this.ents.add(e.slug); this.flds.add(`${e.slug}.${key}`);
    return r.value;
  }
  ref(e, key, sub = '') { this.v(e, key, sub); return `${e.slug}|${key}|${sub}`; }
  d(op, args, dp = 2) {
    const nums = args.map((a) => (typeof a === 'string' ? Number(this.refs.get(a)?.value ?? resolveRef(a)?.value) : a));
    if (nums.some((n) => !Number.isFinite(n))) skip();
    const value = round(OPS[op](...nums), dp);
    this.der.push({ op, args, value });
    return value;
  }
  count(refs) { const value = refs.length; this.der.push({ op: 'count', args: refs, value }); return value; }
  note(e, key) { return this.v(e, key, '@note'); }
  get sources() { return [...new Set([...this.refs.values()].map((r) => r.source))]; }
  get date() { let d = '0000'; for (const r of this.refs.values()) if (r.checked > d) d = r.checked; return d; }
}

// ---- formatting ------------------------------------------------------------------------------------
const fmt = (n) => {
  if (typeof n !== 'number') return String(n);
  if (Number.isInteger(n)) return n.toLocaleString('en-US');
  const s = String(round(n, 4));
  const [i, d] = s.split('.');
  return Number(i).toLocaleString('en-US') + (d ? '.' + d : '');
};
const L = (lang, vi, en) => (lang === 'vi' ? vi : en);
const jn = (lang, a) => (a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + L(lang, ' và ', ' and ') + a[a.length - 1]);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const COUNTRY_VI = { 'South Africa': 'Nam Phi', 'United Kingdom': 'Anh', Cyprus: 'Síp', Australia: 'Úc', 'British Virgin Islands': 'Quần đảo Virgin thuộc Anh', 'United Arab Emirates': 'UAE', 'New Zealand': 'New Zealand', Kenya: 'Kenya', Malta: 'Malta' };
const PROD = {
  XAUUSD: { en: 'gold (XAUUSD)', vi: 'vàng (XAUUSD)', q: { en: ['gold', 'XAUUSD'], vi: ['vàng', 'XAUUSD'] } },
  XAGUSD: { en: 'silver (XAGUSD)', vi: 'bạc (XAGUSD)', q: { en: ['silver', 'XAGUSD'], vi: ['bạc', 'XAGUSD'] } },
  USOIL: { en: 'US oil (USOIL)', vi: 'dầu WTI (USOIL)', q: { en: ['USOIL', 'WTI oil'], vi: ['USOIL', 'dầu WTI'] } },
  UKOIL: { en: 'Brent oil (UKOIL)', vi: 'dầu Brent (UKOIL)', q: { en: ['UKOIL', 'Brent oil'], vi: ['UKOIL', 'dầu Brent'] } },
  Oil: { en: 'oil', vi: 'dầu', q: { en: ['oil'], vi: ['dầu'] } },
  Indices: { en: 'indices', vi: 'chỉ số', q: { en: ['indices'], vi: ['chỉ số'] } },
  'Forex (all pairs)': { en: 'all forex pairs', vi: 'mọi cặp Forex', q: { en: ['forex'], vi: ['Forex'] } },
  'Forex majors': { en: 'forex majors', vi: 'cặp Forex chính', q: { en: ['forex majors'], vi: ['cặp Forex chính'] } },
  'Crypto (all)': { en: 'all crypto CFDs', vi: 'mọi CFD crypto', q: { en: ['crypto CFD'], vi: ['CFD crypto'] } },
  'Crypto CFDs': { en: 'crypto CFDs', vi: 'CFD crypto', q: { en: ['crypto CFD'], vi: ['CFD crypto'] } },
  BTCUSD: { en: 'BTCUSD', vi: 'BTCUSD', q: { en: ['BTCUSD', 'Bitcoin CFD'], vi: ['BTCUSD', 'Bitcoin CFD'] } },
};
const prodName = (lang, p) => PROD[p]?.[lang] || p;
const prodQ = (lang, p) => PROD[p]?.q?.[lang] || [p];
const accName = (lang, a) => (a === 'all' ? L(lang, 'mọi tài khoản', 'all accounts') : a);
const isMarkup = (acc) => /markup|PXX|\bPX\b|high rebate|\+\s*\d+\s*pip/i.test(acc || '');
const goodAliases = (e) => (e.aliases || []).filter((a) => a.length >= 3 && !/ltd|limited|inc\b|group|\.com|\.io$|\(/i.test(a) && nkey(a) !== nkey(e.name)).slice(0, 2);
const names = (e) => [e.name, ...goodAliases(e)];
const VI_TXT = {
  daily: 'hằng ngày', monthly: 'hằng tháng', 'weekly (every Monday)': 'hằng tuần (thứ Hai)', 'within minutes of order close': 'vài phút sau khi đóng lệnh',
  morning: 'buổi sáng', 'same day': 'trong ngày', 'start of each month': 'đầu mỗi tháng', 'trading account': 'tài khoản giao dịch',
  'Backcom.io wallet': 'ví BackComTrader', 'BackComTrader wallet': 'ví BackComTrader', 'Tickmill trading account': 'tài khoản giao dịch Tickmill', 'TMGM trading account (paid by TMGM)': 'tài khoản giao dịch TMGM (TMGM trả)',
  'IB wallet in the EC Markets client portal': 'ví IB trong khu vực khách hàng EC Markets', 'every Monday': 'mỗi thứ Hai', hourly: 'mỗi giờ', instant: 'tức thì',
  'spot + futures': 'spot + futures',
};
const vt = (lang, s) => brandProse(lang === 'vi' && VI_TXT[s] ? VI_TXT[s] : s);
const viSched = (s) => String(s).replace(/^automatic daily/i, 'tự động hằng ngày').replace(/^automatic monthly/i, 'tự động hằng tháng').replace(/^daily/i, 'hằng ngày').replace(/around noon/i, 'khoảng trưa').replace(/\bmorning\b/i, 'buổi sáng').replace(/intraday/i, 'trong ngày').replace(/^start of month/i, 'đầu tháng').replace(/^weekly, Monday/i, 'hằng tuần, thứ Hai').replace(/^a few minutes after the trade closes/i, 'vài phút sau khi đóng lệnh').replace(/ at /, ' lúc ');
const viNote = (note) => { const m = /VI page: "?([^"]+?)"?$/.exec(note || ''); return m ? m[1] : null; };
function cycleRank(s) {
  s = String(s).toLowerCase();
  if (/instant|minute/.test(s)) return 1;
  if (/hour/.test(s)) return 2;
  if (/daily|intraday|same day/.test(s)) return 3;
  if (/week|monday/.test(s)) return 4;
  if (/month/.test(s)) return 5;
  return null;
}
const levNum = (s) => (/unlimited/i.test(s) ? Infinity : Number(String(s).split(':')[1]));
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const txt = (v) => brandProse(txtRaw(v));
const txtRaw = (v) => {
  if (v == null) return '—';
  if (Array.isArray(v)) return v.map((x) => (typeof x === 'object' && x ? x.method || x.fact || (x.venue && x.schedule ? `${x.venue}: ${x.schedule}` : objStr(x)) : String(x))).join('; ');
  if (typeof v === 'object') return objStr(v);
  return String(v);
};
const objStr = (o) => Object.entries(o).filter(([k, v]) => k !== 'source' && v != null && typeof v !== 'object').map(([k, v]) => `${k}: ${v}`).join(', ');

// ---- verify lines -----------------------------------------------------------------------------------
const VERIFY = {
  licence: { vi: 'Tự kiểm tra: tra số giấy phép trên trang của chính cơ quan quản lý và xem tài khoản của bạn được mở với pháp nhân nào.', en: "Verify yourself: look the licence number up on the regulator's own register and check which entity your account is opened with." },
  rebate: { vi: 'Tự kiểm tra: mức hoàn có thể thay đổi; xem bảng hiện tại trên trang sàn của BackComTrader trước khi giao dịch.', en: "Verify yourself: rates change; check the current table on the broker's BackComTrader page before trading." },
  payout: { vi: 'Tự kiểm tra: sau vài lệnh đầu, xác nhận tiền hoàn đã về đúng nơi nhận.', en: 'Verify yourself: after your first few trades, confirm the rebate arrives where stated.' },
  deposit: { vi: 'Tự kiểm tra: mức tối thiểu có thể khác theo loại tiền tài khoản và phương thức nạp.', en: 'Verify yourself: minimums can differ by account currency and payment method.' },
  fees: { vi: 'Tự kiểm tra: xem trang phí của sàn cho khu vực và cấp VIP của bạn.', en: "Verify yourself: check the exchange's fee page for your region and VIP tier." },
  region: { vi: 'Tự kiểm tra: đọc thông báo quốc gia bị hạn chế hiện tại của sàn và quy định tại nơi bạn sống.', en: "Verify yourself: read the broker's current restricted-countries notice and the rules where you live." },
  platform: { vi: 'Tự kiểm tra: đọc điều khoản, xem ai vận hành dịch vụ và thử rút một khoản nhỏ trước.', en: 'Verify yourself: read the terms, check who operates the service and test a small withdrawal first.' },
  prate: { vi: 'Tự kiểm tra: mức hoàn có thể thay đổi; xem bảng hiện tại trên trang của từng nền tảng trước khi giao dịch.', en: "Verify yourself: rates change; check each platform's current rate table before trading." },
  compare: { vi: 'Tự kiểm tra: so sánh thêm spread, phí hoa hồng và pháp nhân mở tài khoản, không chỉ mức hoàn.', en: 'Verify yourself: also compare spreads, commissions and the account-opening entity, not just the rebate.' },
  reserves: { vi: 'Tự kiểm tra: xem báo cáo dự trữ mới nhất trên trang của sàn.', en: "Verify yourself: open the latest reserve report on the exchange's own page." },
};

// ---- Q&A registry ----------------------------------------------------------------------------------
const QA = [];
const SEEN = { vi: new Set(), en: new Set() };
const DECISION_GAPS = [];
const INTENTS = []; // {id, lang, type, kind, topic, questions[], answer, entities, pair?, ranking?}
const normQ = (q) => q.normalize('NFC').toLowerCase().replace(/[?!.,:;"'“”()]/g, ' ').replace(/\s+/g, ' ').trim();
function srcLine(lang, A) {
  const s = A.sources;
  const list = s.length <= 3 ? s.join('; ') : L(lang, 'các trang trong trường sources', 'the pages listed in the sources field');
  return L(lang, ` Nguồn: ${list}. Dữ liệu kiểm tra ngày ${A.date}.`, ` Source: ${list}. Data checked ${A.date}.`);
}
/** Build one intent: run the answer function once, then emit one Q&A per distinct phrasing. */
const IDS = { vi: new Map(), en: new Map() };
function intent(lang, meta, questions, build) {
  { const n = (IDS[lang].get(meta.id) || 0) + 1; IDS[lang].set(meta.id, n); if (n > 1) meta = { ...meta, id: `${meta.id}-${n}` }; }
  const A = new Ans();
  let text;
  try { text = build(A); } catch (err) { if (err instanceof Skip) return null; throw err; }
  if (!text) return null;
  text = brandProse(text.trim().replace(/\s+/g, ' ')) + srcLine(lang, A) + (meta.verify ? ' ' + VERIFY[meta.verify][lang] : '');
  const it = { ...meta, lang, answer: text, entities: [...A.ents], fields: [...A.flds], sources: A.sources, data_date: A.date, facts: [...A.refs.keys()], derived: A.der, questions: [] };
  for (const raw of questions) {
    const q = raw.replace(/\s+/g, ' ').trim();
    const k = normQ(q);
    if (!q || SEEN[lang].has(k)) continue;
    SEEN[lang].add(k);
    it.questions.push(q);
  }
  if (!it.questions.length) return null;
  INTENTS.push(it);
  it.questions.forEach((q, i) => QA.push({
    id: `${lang}-${meta.id}-${i + 1}`, lang, intent: meta.id, type: meta.type, kind: meta.kind, topic: meta.topic,
    question: q, answer: text, entities: it.entities, fields: it.fields, sources: it.sources, data_date: it.data_date,
    facts: it.facts, derived: it.derived, ...(it.decision ? { decision: it.decision } : {}),
  }));
  return it;
}

// ---- broker helpers --------------------------------------------------------------------------------
const rows = (e) => (e.fields.backcom_rebate?.value || []).map((r, i) => ({ ...r, i }));
const lotRows = (e, pred) => rows(e).filter((r) => r.unit === 'USD/lot' && pred(r.product));
const isGold = (p) => p === 'XAUUSD';
const isEur = (p) => p === 'EURUSD' || /^Forex/.test(p);
const isSilver = (p) => p === 'XAGUSD';
const isBtc = (p) => p === 'BTCUSD' || /^Crypto/.test(p);
const best = (rs) => rs.reduce((m, r) => (!m || r.rebate > m.rebate ? r : m), null);
const regs = (e) => (e.fields.regulators?.value || []).map((r, i) => ({ ...r, i })).filter((r) => !/no licen[cs]e/i.test(r.name));
const regChecked = (e) => regs(e).filter((r) => r.register_check?.register);
function regLabel(lang, r) {
  const c = lang === 'vi' ? COUNTRY_VI[r.country] || r.country : r.country;
  return `${r.name} (${c})${r.license ? L(lang, `, số ${r.license}`, `, no. ${r.license}`) : ''}`;
}
/** "Standard 7.96, Pro 3.47 USD/lot" for a set of rows (registers each row). */
function rowList(lang, A, e, rs, withProduct = false) {
  return rs.map((r) => { A.v(e, 'backcom_rebate', String(r.i)); return `${withProduct ? prodName(lang, r.product) : accName(lang, r.account)} ${fmt(r.rebate)} ${r.unit}`; }).join('; ');
}
function basisShort(lang, rs) {
  const b = new Set(rs.map((r) => r.basis));
  if (b.has('live snapshot')) return L(lang, 'mức trực tiếp theo spread, thay đổi liên tục', 'live rates that move with the spread');
  if (b.has('spread-based estimate')) return L(lang, 'ước tính theo spread (≈)', 'spread-based estimates (≈)');
  return L(lang, 'mức cố định mỗi lot', 'fixed amounts per lot');
}
function effLine(lang, A, e) {
  if (!has(e, 'backcom_rates_effective')) return '';
  return L(lang, ` Bảng áp dụng từ ${A.v(e, 'backcom_rates_effective')}.`, ` Table effective ${A.v(e, 'backcom_rates_effective')}.`);
}
function markupNote(lang, rs) {
  return rs.some((r) => isMarkup(r.account)) ? L(lang, ' Link markup có mức hoàn cao hơn nhưng spread rộng hơn.', ' Markup links pay more but have wider spreads.') : '';
}

// ---- exchange helpers ------------------------------------------------------------------------------
const xparts = (e) => (e.fields.backcom_rebate?.value || []).map((r, i) => ({ ...r, i }));
const fastest = (e) => xparts(e).reduce((m, r) => { const c = cycleRank(r.schedule); return c != null && (m == null || c < m) ? c : m; }, null);
function partsText(lang, A, e) {
  return xparts(e).map((r) => {
    A.v(e, 'backcom_rebate', String(r.i));
    const who = r.paid_by === 'exchange' ? L(lang, `${e.name} trả`, `paid by ${e.name}`) : L(lang, 'BackComTrader trả', 'paid by BackComTrader');
    return `${fmt(r.rebate)}% ${who} ${vt(lang, r.schedule)}`;
  }).join(L(lang, ' + ', ' + '));
}
const takerNum = (e) => { const t = e.fields.spot_fee_regular_pct?.value?.taker; return isNum(t) ? t : null; };
const takerUpper = (e) => { const t = e.fields.spot_fee_regular_pct?.value?.taker; if (isNum(t)) return t; if (typeof t === 'string') return Number(t.split(/[–-]/).pop()); return null; };

// ---- platform helpers ------------------------------------------------------------------------------
/** List items of a platform field, VI-filtered (no crypto items when VI_CRYPTO is off). */
function pItems(lang, e, key) {
  const v = e.fields[key]?.value;
  if (!Array.isArray(v)) return null;
  const items = v.map((x, i) => ({ x, i }));
  if (lang === 'en' || VI_CRYPTO) return items;
  return items.filter(({ x }) => {
    if (typeof x === 'string') return key !== 'supported_exchanges' && !/crypto|exchange|usdt/i.test(x);
    if (x.scope === 'crypto') return false;
    if (x.venue && venueIsExchange(x.venue)) return false;
    const s = `${x.method || ''} ${x.fact || ''} ${x.source || ''}`;
    return !/crypto|exchange|usdt/i.test(s);
  });
}
const DISCLOSURE = [
  { k: 'founded', vi: 'năm thành lập', en: 'founding year', ok: (v) => isNum(v) },
  { k: 'company_entity', vi: 'pháp nhân vận hành', en: 'operating company', ok: (v) => !!v },
  { k: 'address', vi: 'địa chỉ', en: 'address', ok: (v) => !!v },
  { k: 'governing_law', vi: 'luật áp dụng', en: 'governing law', ok: (v) => !!v && !/^not named/i.test(v) },
  { k: 'terms_published', vi: 'điều khoản công khai', en: 'published terms', ok: (v) => v?.published === true },
  { k: 'transparency', vi: 'bảng mức hoàn công khai', en: 'public rate tables', ok: (v) => v?.public_rate_tables === true },
];
const disclosed = (e) => DISCLOSURE.filter((d) => has(e, d.k) && d.ok(e.fields[d.k].value));
function disclosureText(lang, A, e) {
  const yes = disclosed(e);
  const refs = yes.map((d) => A.ref(e, d.k));
  const n = A.count(refs);
  const no = DISCLOSURE.filter((d) => !yes.includes(d)).map((d) => d[lang]);
  return L(lang,
    `${e.name}: ${n} trên sáu mục công bố (${yes.map((d) => d.vi).join(', ') || 'không có'})${no.length ? `; chưa tìm thấy: ${no.join(', ')}` : ''}.`,
    `${e.name}: ${n} of the six disclosure items (${yes.map((d) => d.en).join(', ') || 'none'})${no.length ? `; not found: ${no.join(', ')}` : ''}.`);
}
/** Rates a platform publishes for one venue: gold / eurusd rows and share %. BackCom's come from the broker/exchange files. */
function venueRates(p, venueSlugOrName) {
  const vs = venueSlug(venueSlugOrName) || venueSlugOrName;
  const out = { gold: [], eur: [], share: [], payout: [] };
  if (p.slug === 'backcom') {
    const v = E[vs];
    if (!v) return out;
    if (v.type === 'broker') {
      out.gold = lotRows(v, isGold).map((r) => ({ e: v, key: 'backcom_rebate', sub: String(r.i), rebate: r.rebate, account: r.account, unit: r.unit }));
      out.eur = lotRows(v, isEur).map((r) => ({ e: v, key: 'backcom_rebate', sub: String(r.i), rebate: r.rebate, account: r.account + (r.product !== 'EURUSD' ? ` (${r.product})` : ''), unit: r.unit }));
      if (has(v, 'backcom_ib_share_pct')) out.share.push({ e: v, key: 'backcom_ib_share_pct', sub: '', pct: v.fields.backcom_ib_share_pct.value, basis: 'IB commission' });
      if (has(v, 'rebate_payout')) out.payout.push({ e: v, key: 'rebate_payout', sub: '', text: v.fields.rebate_payout.value });
    } else {
      if (has(v, 'backcom_rebate_total_pct')) out.share.push({ e: v, key: 'backcom_rebate_total_pct', sub: '', pct: v.fields.backcom_rebate_total_pct.value, basis: 'trading fees' });
      if (has(v, 'rebate_payout')) out.payout.push({ e: v, key: 'rebate_payout', sub: '', text: v.fields.rebate_payout.value });
    }
    return out;
  }
  const match = (n) => (venueSlug(n) || nkey(n)) === (venueSlug(vs) || nkey(vs));
  (p.fields.xauusd_rebate?.value || []).forEach((r, i) => { if (match(r.broker)) out.gold.push({ e: p, key: 'xauusd_rebate', sub: String(i), rebate: r.rebate, account: r.account, unit: r.unit, note: r.note }); });
  (p.fields.eurusd_rebate?.value || []).forEach((r, i) => { if (match(r.broker)) out.eur.push({ e: p, key: 'eurusd_rebate', sub: String(i), rebate: r.rebate, account: r.account, unit: r.unit }); });
  (p.fields.rebate_share_pct?.value || []).forEach((r, i) => { if (r.venue && match(r.venue) && isNum(r.pct)) out.share.push({ e: p, key: 'rebate_share_pct', sub: String(i), pct: r.pct, basis: r.basis, note: r.note }); });
  const pf = p.fields.payout_frequency?.value;
  if (Array.isArray(pf)) pf.forEach((r, i) => { if (r.venue && match(r.venue)) out.payout.push({ e: p, key: 'payout_frequency', sub: String(i), text: r.schedule }); });
  return out;
}
const platformsListing = (venue) => byType('rebate-platform').filter((p) => {
  const s = venueSlug(venue);
  const lists = [...(p.fields.supported_brokers?.value || []), ...(p.fields.supported_exchanges?.value || [])];
  return lists.some((n) => (venueSlug(n) || nkey(n)) === (s || nkey(venue)));
});

// =====================================================================================================
// SINGLE-ENTITY INTENTS
// =====================================================================================================
function brokerSingles(lang, e) {
  const T = { type: 'broker', kind: 'single', topic: e.slug };
  const N = names(e);
  const nm = e.name;
  const each = (fn) => N.flatMap(fn);

  intent(lang, { ...T, id: `${e.slug}-licence`, verify: 'licence' },
    L(lang,
      each((n) => [`${n} có uy tín không?`, `${n} được cấp phép ở đâu?`, `Giấy phép của ${n}`, `${n} có giấy phép không?`, `${n} do cơ quan nào quản lý?`, `${n} có an toàn không?`, `${n} có lừa đảo không?`, `${n} có hợp pháp không?`, `Sàn ${n} có uy tín không?`]),
      each((n) => [`Is ${n} regulated?`, `Where is ${n} licensed?`, `${n} licence numbers`, `Which regulators license ${n}?`, `Is ${n} legit?`, `Is ${n} safe?`, `Is ${n} trustworthy?`, `${n} regulation`, `Is ${n} a scam?`])),
    (A) => {
      const rs = regs(e); if (!rs.length) skip();
      const refs = rs.map((r) => A.ref(e, 'regulators', String(r.i)));
      const n = A.count(refs);
      const chk = regChecked(e).map((r) => r.name);
      return L(lang,
        `${nm} công bố ${n} cơ quan quản lý trên trang chính thức: ${rs.map((r) => regLabel(lang, r)).join('; ')}.${chk.length ? ` Đã đối chiếu trên trang của cơ quan quản lý: ${jn(lang, [...new Set(chk)])}.` : ''} "Uy tín" không quy về một kết luận; dữ kiện kiểm chứng được là các giấy phép trên và pháp nhân mở tài khoản cho bạn.`,
        `${nm} names ${n} regulators on its official site: ${rs.map((r) => regLabel(lang, r)).join('; ')}.${chk.length ? ` Looked up on the regulator's own register: ${jn(lang, [...new Set(chk)])}.` : ''} Trust is not a single verdict; the checkable facts are these licences and which entity opens your account.`);
    });

  intent(lang, { ...T, id: `${e.slug}-rebate`, verify: 'rebate' },
    L(lang,
      each((n) => [`Hoàn phí ${n} bao nhiêu một lot?`, `Hoàn phí ${n}`, `Hoàn phí ${n} bao nhiêu?`, `Rebate ${n} bao nhiêu một lot?`, `Hoàn tiền giao dịch ${n}`, `Hoàn hoa hồng ${n} được bao nhiêu?`, `Đăng ký hoàn phí ${n}`, `Hoàn phí sàn ${n} qua BackComTrader`]),
      each((n) => [`How much rebate does ${n} pay per lot?`, `${n} rebate per lot`, `${n} cashback per lot`, `${n} rebate through BackComTrader`, `How much is the ${n} IB rebate?`, `${n} forex rebate`, `${n} rebate program`, `${n} cashback`])),
    (A) => {
      const g = lotRows(e, isGold); if (!g.length) skip();
      const eu = lotRows(e, (p) => p === 'EURUSD');
      const fx = eu.length ? eu : lotRows(e, (p) => /^Forex/.test(p));
      const share = has(e, 'backcom_ib_share_pct') ? A.v(e, 'backcom_ib_share_pct') : null;
      return L(lang,
        `Qua BackComTrader, hoàn phí ${nm} tính theo lot và loại tài khoản. Vàng (XAUUSD): ${rowList(lang, A, e, g)}.${fx.length ? ` ${fx[0].product === 'EURUSD' ? 'EURUSD' : prodName(lang, fx[0].product)}: ${rowList(lang, A, e, fx)}.` : ''}${share != null ? ` BackComTrader trả lại ${fmt(share)}% hoa hồng IB.` : ''} Cách tính: ${basisShort(lang, g)}.${markupNote(lang, g)}${effLine(lang, A, e)}`,
        `Through BackComTrader, ${nm} rebates are paid per lot by account type. Gold (XAUUSD): ${rowList(lang, A, e, g)}.${fx.length ? ` ${fx[0].product === 'EURUSD' ? 'EURUSD' : cap(prodName(lang, fx[0].product))}: ${rowList(lang, A, e, fx)}.` : ''}${share != null ? ` BackComTrader passes on ${fmt(share)}% of the IB commission.` : ''} Basis: ${basisShort(lang, g)}.${markupNote(lang, g)}${effLine(lang, A, e)}`);
    });

  // per product
  const products = [...new Set(rows(e).map((r) => r.product))];
  for (const p of products) {
    const rs = rows(e).filter((r) => r.product === p);
    const pq = prodQ(lang, p);
    intent(lang, { ...T, id: `${e.slug}-rebate-${nkey(p)}`, verify: 'rebate' },
      L(lang,
        pq.flatMap((q) => [`Hoàn phí ${q} ${nm}`, `Hoàn phí ${q} ${nm} bao nhiêu một lot?`, `${nm} hoàn phí ${q} bao nhiêu?`, ...(p === 'XAUUSD' ? [`Trade vàng ${nm} được hoàn bao nhiêu?`] : [])]),
        pq.flatMap((q) => [`${nm} ${q} rebate per lot`, `${nm} ${q} rebate`, `How much rebate for ${q} on ${nm}?`, ...(p === 'XAUUSD' ? [`${nm} rebate for gold trading`] : [])])),
      (A) => L(lang,
        `Hoàn phí ${prodName(lang, p)} ${nm} qua BackComTrader: ${rowList(lang, A, e, rs)}. Cách tính: ${basisShort(lang, rs)}.${markupNote(lang, rs)}${effLine(lang, A, e)}`,
        `${nm} ${prodName(lang, p)} rebate through BackComTrader: ${rowList(lang, A, e, rs)}. Basis: ${basisShort(lang, rs)}.${markupNote(lang, rs)}${effLine(lang, A, e)}`));
  }
  // per account
  const accounts = [...new Set(rows(e).map((r) => r.account))].filter((a) => a !== 'all');
  for (const a of accounts) {
    const rs = rows(e).filter((r) => r.account === a);
    intent(lang, { ...T, id: `${e.slug}-rebate-acc-${nkey(a)}`, verify: 'rebate' },
      L(lang, [`Hoàn phí tài khoản ${a} ${nm}`, `${nm} tài khoản ${a} hoàn phí bao nhiêu?`, `Mức hoàn ${nm} ${a}`],
        [`${nm} ${a} account rebate`, `Rebate for ${nm} ${a} account`, `${nm} ${a} rebate rates`]),
      (A) => L(lang,
        `${nm} ${a} qua BackComTrader: ${rowList(lang, A, e, rs, true)}. Cách tính: ${basisShort(lang, rs)}.${markupNote(lang, rs)}${effLine(lang, A, e)}`,
        `${nm} ${a} through BackComTrader: ${rowList(lang, A, e, rs, true)}. Basis: ${basisShort(lang, rs)}.${markupNote(lang, rs)}${effLine(lang, A, e)}`));
  }
  // per row
  for (const r of rows(e)) {
    const pq = prodQ(lang, r.product);
    const acc = accName(lang, r.account);
    intent(lang, { ...T, id: `${e.slug}-rate-${r.i}`, verify: 'rebate' },
      L(lang, pq.flatMap((q) => [`Hoàn phí ${q} tài khoản ${acc} ${nm} bao nhiêu một lot?`, `${nm} ${acc} ${q} hoàn bao nhiêu?`]),
        pq.flatMap((q) => [`${nm} ${acc} ${q} rebate per lot`, `How much is the ${q} rebate on ${nm} ${acc}?`])),
      (A) => {
        A.v(e, 'backcom_rebate', String(r.i));
        return L(lang,
          `${nm} ${acc}, ${prodName(lang, r.product)}: BackComTrader hoàn ${fmt(r.rebate)} ${r.unit} (${basisShort(lang, [r])}).${isMarkup(r.account) ? ' Đây là link markup, spread rộng hơn.' : ''}${effLine(lang, A, e)}`,
          `${nm} ${acc}, ${prodName(lang, r.product)}: BackComTrader rebates ${fmt(r.rebate)} ${r.unit} (${basisShort(lang, [r])}).${isMarkup(r.account) ? ' This is a markup link with a wider spread.' : ''}${effLine(lang, A, e)}`);
      });
  }

  intent(lang, { ...T, id: `${e.slug}-payout`, verify: 'payout' },
    L(lang, each((n) => [`Hoàn phí ${n} trả khi nào?`, `Bao lâu thì nhận được hoàn phí ${n}?`, `${n} trả hoàn phí mấy giờ?`, `Tiền hoàn ${n} về đâu?`, `${n} rút tiền hoàn phí mất bao lâu?`, `Hoàn phí ${n} trả hằng ngày không?`]),
      each((n) => [`When are ${n} rebates paid?`, `How often are ${n} rebates paid?`, `${n} rebate payout time`, `How long does it take to receive ${n} rebates?`, `Where is the ${n} rebate credited?`, `Are ${n} rebates paid daily?`])),
    (A) => {
      const p = A.v(e, 'rebate_payout');
      let time = has(e, 'rebate_payout_time') ? A.v(e, 'rebate_payout_time') : null;
      if (lang === 'vi' && time && viNote(e.fields.rebate_payout_time.note)) time = viNote(A.note(e, 'rebate_payout_time'));
      const m = has(e, 'rebate_payout_method') ? A.v(e, 'rebate_payout_method') : null;
      const min = has(e, 'rebate_min_payout_usd') ? A.v(e, 'rebate_min_payout_usd') : null;
      const cur = has(e, 'rebate_payment_currency') ? A.v(e, 'rebate_payment_currency') : null;
      return L(lang,
        `BackComTrader trả hoàn phí ${nm} ${vt(lang, p)}${time ? `, ${vt(lang, time)}` : ''}${m ? `, vào ${vt(lang, m)}` : ''}.${min === 0 ? ' Không có mức hoàn tối thiểu.' : ''}${cur ? ` Tiền trả: ${cur}.` : ''}`,
        `BackComTrader pays ${nm} rebates ${p}${time ? ` (${time})` : ''}${m ? `, credited to the ${m}` : ''}.${min === 0 ? ' There is no minimum payout.' : ''}${cur ? ` Paid in ${cur}.` : ''}`);
    });

  intent(lang, { ...T, id: `${e.slug}-withdrawal`, verify: 'payout' },
    L(lang, [`${nm} rút tiền mất bao lâu?`, `Rút tiền ${nm} có mất phí không?`, `Thời gian rút tiền ${nm}`, `Phí rút tiền ${nm}`], [`How long does ${nm} withdrawal take?`, `${nm} withdrawal time`, `${nm} withdrawal fees`, `Does ${nm} charge withdrawal fees?`]),
    (A) => {
      if (has(e, 'withdrawal_terms')) return L(lang, `Theo trang chính thức của ${nm}: "${A.v(e, 'withdrawal_terms')}".`, `According to ${nm}'s official site: "${A.v(e, 'withdrawal_terms')}".`);
      const w = e.fields.withdrawal_methods?.value; if (!w?.length) skip();
      const parts = w.map((m, i) => { A.v(e, 'withdrawal_methods', String(i)); return `${m.method}${m.min_usd != null ? `, min ${fmt(m.min_usd)} USD` : ''}${m.time ? `, ${m.time}` : ''}${m.fee ? `, ${m.fee}` : ''}`; });
      return L(lang, `Phương thức rút tiền ${nm} theo trang chính thức: ${parts.join('; ')}.`, `${nm} withdrawal methods on its official site: ${parts.join('; ')}.`);
    });

  intent(lang, { ...T, id: `${e.slug}-min-deposit`, verify: 'deposit' },
    L(lang, each((n) => [`${n} nạp tối thiểu bao nhiêu?`, `Nạp tiền tối thiểu ${n}`, `Mở tài khoản ${n} cần bao nhiêu tiền?`, `${n} nạp ít nhất bao nhiêu?`]),
      each((n) => [`What is the ${n} minimum deposit?`, `${n} minimum deposit`, `How much do I need to open a ${n} account?`, `${n} min deposit`])),
    (A) => {
      const v = A.v(e, 'min_deposit_usd');
      const note = e.fields.min_deposit_usd.note ? A.note(e, 'min_deposit_usd') : null;
      return L(lang, `Mức nạp tối thiểu thấp nhất của ${nm} là ${fmt(v)} USD.${note ? ` Chi tiết theo trang: "${note}".` : ''}`,
        `${nm}'s lowest minimum deposit is ${fmt(v)} USD.${note ? ` Per account, the page says: "${note}".` : ''}`);
    });

  intent(lang, { ...T, id: `${e.slug}-leverage` },
    L(lang, [`Đòn bẩy tối đa ${nm} là bao nhiêu?`, `${nm} đòn bẩy bao nhiêu?`, `Đòn bẩy ${nm}`], [`What is the maximum leverage at ${nm}?`, `${nm} max leverage`, `${nm} leverage`]),
    (A) => {
      const v = A.v(e, 'max_leverage');
      const note = e.fields.max_leverage.note ? A.note(e, 'max_leverage') : null;
      return L(lang, `Đòn bẩy tối đa ${nm} công bố: ${v}.${note ? ` Ghi chú trên trang: "${note}".` : ''}`, `${nm}'s maximum advertised leverage: ${v}.${note ? ` Page note: "${note}".` : ''}`);
    });

  intent(lang, { ...T, id: `${e.slug}-platforms` },
    L(lang, [`${nm} dùng nền tảng nào?`, `${nm} có những nền tảng giao dịch nào?`, `Nền tảng giao dịch ${nm}`], [`Which platforms does ${nm} offer?`, `${nm} trading platforms`, `What platforms can I use at ${nm}?`]),
    (A) => { const v = A.v(e, 'platforms'); return L(lang, `${nm} cung cấp: ${v.join(', ')}.`, `${nm} offers: ${v.join(', ')}.`); });
  for (const pl of e.fields.platforms?.value || []) {
    if (!/^(MT4|MT5|cTrader|TradingView)$/.test(pl)) continue;
    intent(lang, { ...T, id: `${e.slug}-platform-${nkey(pl)}` },
      L(lang, [`${nm} có ${pl} không?`, `${nm} hỗ trợ ${pl} không?`], [`Does ${nm} have ${pl}?`, `Does ${nm} support ${pl}?`]),
      (A) => { const v = A.v(e, 'platforms'); return L(lang, `Có. ${nm} liệt kê ${pl} trong các nền tảng: ${v.join(', ')}.`, `Yes. ${nm} lists ${pl} among its platforms: ${v.join(', ')}.`); });
  }

  intent(lang, { ...T, id: `${e.slug}-accounts` },
    L(lang, [`${nm} có những loại tài khoản nào?`, `Các loại tài khoản ${nm}`, `Spread và phí hoa hồng ${nm}`, `Tài khoản ${nm} nào phí thấp?`], [`What account types does ${nm} have?`, `${nm} account types`, `${nm} spreads and commissions`, `Which ${nm} account has the lowest cost?`]),
    (A) => {
      const v = e.fields.account_types?.value; if (!v?.length) skip();
      const parts = v.map((a, i) => {
        A.v(e, 'account_types', String(i));
        const bits = [];
        if (a.min_deposit_usd != null) bits.push(L(lang, `nạp từ ${fmt(a.min_deposit_usd)} USD`, `deposit from ${fmt(a.min_deposit_usd)} USD`));
        if (a.spread_from_pips != null) bits.push(L(lang, `spread từ ${fmt(a.spread_from_pips)} pip`, `spread from ${fmt(a.spread_from_pips)} pips`));
        if (a.commission_per_lot_side_usd != null) bits.push(L(lang, `phí ${fmt(a.commission_per_lot_side_usd)} USD/lot/chiều`, `commission ${fmt(a.commission_per_lot_side_usd)} USD per lot per side`));
        else if (a.commission) bits.push(L(lang, `phí ${a.commission}`, `commission ${a.commission}`));
        if (a.max_leverage) bits.push(L(lang, `đòn bẩy ${a.max_leverage}`, `leverage ${a.max_leverage}`));
        return `${a.name}${bits.length ? ` (${bits.join(', ')})` : ''}`;
      });
      return L(lang, `Loại tài khoản ${nm} theo trang chính thức: ${parts.join('; ')}.`, `${nm} account types on its official site: ${parts.join('; ')}.`);
    });

  intent(lang, { ...T, id: `${e.slug}-deposit-methods`, verify: 'deposit' },
    L(lang, [`${nm} nạp tiền bằng cách nào?`, `Phương thức nạp tiền ${nm}`, `${nm} có nạp tiền qua ngân hàng không?`], [`How can I deposit to ${nm}?`, `${nm} deposit methods`, `${nm} payment methods`]),
    (A) => {
      const v = A.v(e, 'deposit_methods');
      const s = typeof v === 'string' ? v : v.map((m) => (typeof m === 'string' ? m : `${m.method}${m.min_usd != null ? ` (min ${fmt(m.min_usd)} USD)` : m.min ? ` (min ${m.min})` : ''}${m.time ? `, ${m.time}` : ''}`)).join('; ');
      return L(lang, `Phương thức nạp tiền ${nm} theo trang chính thức: ${s}.`, `${nm} deposit methods on its official site: ${s}.`);
    });

  intent(lang, { ...T, id: `${e.slug}-founded` },
    L(lang, each((n) => [`${n} thành lập năm nào?`, `${n} hoạt động bao lâu rồi?`, `${n} ra đời năm nào?`]), each((n) => [`When was ${n} founded?`, `How long has ${n} been operating?`, `${n} founding year`])),
    (A) => {
      const y = A.v(e, 'founded'); const r = A.ref(e, 'founded'); const yrs = A.d('years', [r], 0);
      return L(lang, `${nm} ghi năm thành lập ${y} trên trang chính thức, tức khoảng ${yrs} năm tính đến ${DATA_YEAR}.`, `${nm} states it was founded in ${y}, about ${yrs} years before ${DATA_YEAR}.`);
    });

  intent(lang, { ...T, id: `${e.slug}-restricted`, verify: 'region' },
    L(lang, [`${nm} không nhận khách nước nào?`, `Quốc gia bị hạn chế ở ${nm}`, `${nm} cấm nước nào?`], [`Which countries does ${nm} not accept?`, `${nm} restricted countries`, `Is ${nm} available in the US?`]),
    (A) => L(lang, `Thông báo hạn chế trên trang chính thức của ${nm} (nguyên văn): "${A.v(e, 'restricted_regions')}"`, `${nm}'s official restriction notice: "${A.v(e, 'restricted_regions')}"`));

  intent(lang, { ...T, id: `${e.slug}-vietnam`, verify: 'region' },
    L(lang, each((n) => [`${n} có nhận khách Việt Nam không?`, `${n} có hoạt động ở Việt Nam không?`, `Người Việt có giao dịch ${n} được không?`, `${n} có tiếng Việt không?`]),
      each((n) => [`Can Vietnamese traders use ${n}?`, `Does ${n} accept clients from Vietnam?`, `Is ${n} available in Vietnam?`])),
    (A) => L(lang, `Dữ kiện về Việt Nam (nguyên văn từ nguồn): "${A.v(e, 'vietnam_access')}"`, `Vietnam facts: ${A.v(e, 'vietnam_access')}`));

  intent(lang, { ...T, id: `${e.slug}-code`, verify: 'rebate' },
    L(lang, [`Mã giới thiệu ${nm} của BackComTrader`, `Mã IB ${nm} để nhận hoàn phí`, `Mã đối tác ${nm} Backcom`, `Mã hoàn phí ${nm}`], [`What is the BackComTrader referral code for ${nm}?`, `${nm} IB code BackComTrader`, `${nm} partner code for rebates`, `${nm} rebate code`]),
    (A) => {
      const c = A.v(e, 'backcom_referral_code');
      const note = e.fields.backcom_referral_code.note ? A.note(e, 'backcom_referral_code') : null;
      return L(lang, `Mã đối tác (IB) BackComTrader cho ${nm}: ${c}.${note ? ` Ghi chú: "${note}".` : ''} Link đăng ký: ${BASE_MAIN}/vi/broker/${e.slug}`,
        `BackComTrader partner (IB) code for ${nm}: ${c}.${note ? ` Note: "${note}".` : ''} Signup page: ${BASE_MAIN}/en/broker/${e.slug}`);
    });

  intent(lang, { ...T, id: `${e.slug}-basis` },
    L(lang, [`Hoàn phí ${nm} được tính như thế nào?`, `Cách tính hoàn phí ${nm}`], [`How is the ${nm} rebate calculated?`, `${nm} rebate calculation`]),
    (A) => L(lang, `Cách BackComTrader tính hoàn phí ${nm} (theo trang): "${A.v(e, 'backcom_rebate_basis')}".`, `How BackComTrader computes the ${nm} rebate: ${A.v(e, 'backcom_rebate_basis')}.`));

  intent(lang, { ...T, id: `${e.slug}-exclusions`, verify: 'rebate' },
    L(lang, [`Trường hợp nào không được hoàn phí ${nm}?`, `Lệnh nào ${nm} không được hoàn phí?`, `Điều kiện hoàn phí ${nm}`], [`Which trades don't earn ${nm} rebates?`, `${nm} rebate exclusions`, `${nm} rebate conditions`]),
    (A) => { const v = A.v(e, 'rebate_exclusions'); return L(lang, `Theo trang BackComTrader, không được hoàn phí ${nm} khi: ${v.join('; ')}.`, `Per BackComTrader, these earn no ${nm} rebate: ${v.join('; ')}.`); });

  intent(lang, { ...T, id: `${e.slug}-ib-share` },
    L(lang, [`BackComTrader hoàn bao nhiêu phần trăm hoa hồng ${nm}?`, `Hoàn phí ${nm} bao nhiêu phần trăm?`, `Tỷ lệ hoàn phí ${nm}`], [`What share of the ${nm} IB commission does BackComTrader return?`, `${nm} rebate percentage`, `${nm} rebate share`]),
    (A) => { const v = A.v(e, 'backcom_ib_share_pct'); return L(lang, `BackComTrader trả lại ${fmt(v)}% hoa hồng IB mà ${nm} trả cho BackComTrader.`, `BackComTrader passes on ${fmt(v)}% of the IB commission ${nm} pays it.`); });

  intent(lang, { ...T, id: `${e.slug}-traders` },
    L(lang, [`Bao nhiêu trader nhận hoàn phí ${nm} qua BackComTrader?`, `Có nhiều người dùng BackComTrader cho ${nm} không?`], [`How many traders get ${nm} rebates through BackComTrader?`, `How many people use BackComTrader for ${nm}?`]),
    (A) => { const v = A.v(e, 'backcom_traders_joined'); return L(lang, `BackComTrader công bố ${v} trader đã tham gia chương trình hoàn phí ${nm} (con số do BackComTrader tự công bố).`, `BackComTrader states ${v} traders have joined its ${nm} rebate program (a figure BackComTrader publishes itself).`); });

  intent(lang, { ...T, id: `${e.slug}-overview`, verify: 'compare' },
    L(lang, each((n) => [`${n} là gì?`, `Thông tin về sàn ${n}`, `Đánh giá sàn ${n}`, `Review ${n}`, `Sàn ${n} có tốt không?`]), each((n) => [`What is ${n}?`, `${n} review`, `${n} overview`, `${n} broker facts`, `Is ${n} a good broker?`])),
    (A) => overviewBroker(lang, A, e));
}
function overviewBroker(lang, A, e) {
  const nm = e.name; const bits = [];
  if (has(e, 'founded')) bits.push(L(lang, `thành lập ${A.v(e, 'founded')}`, `founded ${A.v(e, 'founded')}`));
  const rs = regs(e);
  if (rs.length) { const n = A.count(rs.map((r) => A.ref(e, 'regulators', String(r.i)))); bits.push(L(lang, `${n} cơ quan quản lý được nêu (${[...new Set(rs.map((r) => r.name))].join(', ')})`, `${n} regulators named (${[...new Set(rs.map((r) => r.name))].join(', ')})`)); }
  if (has(e, 'min_deposit_usd')) bits.push(L(lang, `nạp tối thiểu từ ${fmt(A.v(e, 'min_deposit_usd'))} USD`, `minimum deposit from ${fmt(A.v(e, 'min_deposit_usd'))} USD`));
  if (has(e, 'max_leverage')) bits.push(L(lang, `đòn bẩy tối đa ${A.v(e, 'max_leverage')}`, `maximum leverage ${A.v(e, 'max_leverage')}`));
  if (has(e, 'platforms')) bits.push(L(lang, `nền tảng ${A.v(e, 'platforms').join(', ')}`, `platforms ${A.v(e, 'platforms').join(', ')}`));
  const g = best(lotRows(e, isGold));
  if (g) { A.v(e, 'backcom_rebate', String(g.i)); bits.push(L(lang, `hoàn phí vàng qua BackComTrader tới ${fmt(g.rebate)} USD/lot (${g.account})`, `gold rebate via BackComTrader up to ${fmt(g.rebate)} USD/lot (${g.account})`)); }
  if (has(e, 'rebate_payout')) bits.push(L(lang, `trả hoàn ${vt(lang, A.v(e, 'rebate_payout'))}`, `rebates paid ${A.v(e, 'rebate_payout')}`));
  if (bits.length < 2) skip();
  return L(lang, `${nm} là nhà môi giới Forex/CFD: ${bits.join('; ')}.`, `${nm} is a Forex/CFD broker: ${bits.join('; ')}.`);
}

function exchangeSingles(lang, e) {
  const T = { type: 'exchange', kind: 'single', topic: e.slug };
  const N = names(e); const nm = e.name; const each = (fn) => N.flatMap(fn);

  intent(lang, { ...T, id: `${e.slug}-trust`, verify: 'reserves' },
    L(lang, each((n) => [`${n} có uy tín không?`, `${n} có an toàn không?`, `${n} có giấy phép không?`, `${n} có lừa đảo không?`]),
      each((n) => [`Is ${n} safe?`, `Is ${n} legit?`, `Is ${n} regulated?`, `Is ${n} trustworthy?`, `Is ${n} a scam?`, `${n} licenses`])),
    (A) => {
      const bits = [];
      const rs = regs(e);
      if (rs.length) { rs.forEach((r) => A.v(e, 'regulators', String(r.i))); bits.push(L(lang, `giấy phép/đăng ký được nêu: ${rs.map((r) => `${r.name} (${r.country})${r.type ? ` - ${r.type}` : ''}`).join('; ')}`, `licences/registrations named: ${rs.map((r) => `${r.name} (${r.country})${r.type ? `, ${r.type}` : ''}`).join('; ')}`)); }
      else if ((e.unknown || []).includes('regulators')) bits.push(L(lang, 'chưa xác minh được giấy phép', 'licences could not be verified'));
      if (has(e, 'proof_of_reserves')) bits.push(porText(lang, A, e));
      if (has(e, 'kyc_required')) bits.push(L(lang, `KYC bắt buộc: ${A.v(e, 'kyc_required') ? 'có' : 'không'}`, `KYC mandatory: ${A.v(e, 'kyc_required') ? 'yes' : 'no'}`));
      if (has(e, 'founded')) bits.push(L(lang, `ra mắt ${A.v(e, 'founded')}`, `launched ${A.v(e, 'founded')}`));
      if (has(e, 'headquarters_statement')) bits.push(`"${A.v(e, 'headquarters_statement')}"`);
      if (!A.refs.size) skip();
      return L(lang, `Dữ kiện kiểm chứng được về ${nm}: ${bits.join('; ')}. Đây không phải kết luận "an toàn"; tự đánh giá rủi ro.`, `Checkable facts about ${nm}: ${bits.join('; ')}. This is not a safety verdict; assess the risk yourself.`);
    });

  intent(lang, { ...T, id: `${e.slug}-rebate`, verify: 'fees' },
    L(lang, each((n) => [`Hoàn phí ${n} bao nhiêu?`, `Hoàn phí giao dịch ${n}`, `${n} hoàn bao nhiêu phần trăm phí?`]),
      each((n) => [`How much is the ${n} fee rebate?`, `${n} rebate`, `${n} cashback`, `${n} fee cashback percentage`, `${n} trading fee rebate through BackComTrader`, `${n} fee discount`])),
    (A) => {
      const t = A.v(e, 'backcom_rebate_total_pct');
      const note = e.fields.backcom_rebate_total_pct.note ? A.note(e, 'backcom_rebate_total_pct') : null;
      return L(lang, `Qua BackComTrader, ${nm} hoàn ${note ? 'tới ' : ''}${fmt(t)}% phí giao dịch (spot + futures): ${partsText(lang, A, e)}.${has(e, 'backcom_rates_updated') ? ` Cập nhật ${A.v(e, 'backcom_rates_updated')}.` : ''}`,
        `Through BackComTrader, ${nm} returns ${note ? 'up to ' : ''}${fmt(t)}% of trading fees (spot + futures): ${partsText(lang, A, e)}.${has(e, 'backcom_rates_updated') ? ` Rates updated ${A.v(e, 'backcom_rates_updated')}.` : ''}`);
    });

  intent(lang, { ...T, id: `${e.slug}-payout`, verify: 'payout' },
    L(lang, [`Hoàn phí ${nm} trả khi nào?`, `${nm} trả hoàn phí bao lâu một lần?`], [`When is the ${nm} rebate paid?`, `How often does ${nm} cashback get paid?`, `${nm} rebate payout schedule`, `Is there a minimum ${nm} rebate?`]),
    (A) => {
      const p = A.v(e, 'rebate_payout');
      const min = has(e, 'rebate_min_payout_usd') ? A.v(e, 'rebate_min_payout_usd') : null;
      const dest = xparts(e).filter((r) => r.destination).map((r) => { A.v(e, 'backcom_rebate', String(r.i)); return r.destination; });
      return L(lang, `Lịch trả hoàn ${nm}: ${p}.${dest.length ? ` Nơi nhận: ${dest.join('; ')}.` : ''}${min === 0 ? ' Không có mức hoàn tối thiểu.' : ''}`,
        `${nm} rebate schedule: ${p}.${dest.length ? ` Credited to: ${dest.join('; ')}.` : ''}${min === 0 ? ' No minimum rebate.' : ''}`);
    });

  intent(lang, { ...T, id: `${e.slug}-spot-fee`, verify: 'fees' },
    L(lang, [`Phí giao dịch spot ${nm} là bao nhiêu?`, `Phí maker taker ${nm}`], [`What are ${nm} spot trading fees?`, `${nm} maker taker fee`, `${nm} spot fee`, `${nm} trading fees`]),
    (A) => {
      const v = A.v(e, 'spot_fee_regular_pct');
      const note = e.fields.spot_fee_regular_pct.note ? A.note(e, 'spot_fee_regular_pct') : null;
      return L(lang, `Phí spot cấp thường của ${nm}: maker ${fmt(v.maker)}%, taker ${fmt(v.taker)}%.${note ? ` Ghi chú: "${note}".` : ''}`, `${nm} spot fee at the regular tier: maker ${fmt(v.maker)}%, taker ${fmt(v.taker)}%.${note ? ` Note: ${note}.` : ''}`);
    });

  intent(lang, { ...T, id: `${e.slug}-futures-fee`, verify: 'fees' },
    L(lang, [`Phí futures ${nm} là bao nhiêu?`, `Phí hợp đồng tương lai ${nm}`], [`What are ${nm} futures fees?`, `${nm} futures maker taker fee`, `${nm} perpetual fees`]),
    (A) => { const v = A.v(e, 'futures_fee_regular_pct'); return L(lang, `Phí futures cấp thường của ${nm}: maker ${fmt(v.maker)}%, taker ${fmt(v.taker)}%.`, `${nm} futures fee at the regular tier: maker ${fmt(v.maker)}%, taker ${fmt(v.taker)}%.`); });

  intent(lang, { ...T, id: `${e.slug}-net-fee`, verify: 'fees' },
    L(lang, [`Phí ${nm} sau hoàn phí còn bao nhiêu?`, `Phí thực tế ${nm} khi dùng BackComTrader`], [`What is the effective ${nm} spot fee after rebate?`, `${nm} fee after cashback`, `${nm} net trading fee with BackComTrader`]),
    (A) => {
      if (takerNum(e) == null) skip();
      A.v(e, 'spot_fee_regular_pct');
      const tr = A.ref(e, 'spot_fee_regular_pct', 'taker'); const mr = A.ref(e, 'spot_fee_regular_pct', 'maker'); const pr = A.ref(e, 'backcom_rebate_total_pct');
      const nt = A.d('net', [tr, pr], 4); const nmk = A.d('net', [mr, pr], 4);
      return L(lang, `Phí spot cấp thường ${nm}: maker ${fmt(A.v(e, 'spot_fee_regular_pct', 'maker'))}%, taker ${fmt(A.v(e, 'spot_fee_regular_pct', 'taker'))}%. Sau khi được hoàn ${fmt(A.v(e, 'backcom_rebate_total_pct'))}% qua BackComTrader, phí thực còn khoảng maker ${fmt(nmk)}%, taker ${fmt(nt)}%.`,
        `${nm} regular spot fee: maker ${fmt(A.v(e, 'spot_fee_regular_pct', 'maker'))}%, taker ${fmt(A.v(e, 'spot_fee_regular_pct', 'taker'))}%. After the ${fmt(A.v(e, 'backcom_rebate_total_pct'))}% BackComTrader rebate, the net fee is about maker ${fmt(nmk)}%, taker ${fmt(nt)}%.`);
    });

  intent(lang, { ...T, id: `${e.slug}-por`, verify: 'reserves' },
    L(lang, [`${nm} có bằng chứng dự trữ không?`, `Tỷ lệ dự trữ ${nm}`], [`Does ${nm} publish proof of reserves?`, `${nm} reserve ratio`, `${nm} proof of reserves`, `Is ${nm} fully backed?`]),
    (A) => porText(lang, A, e) + '.');

  intent(lang, { ...T, id: `${e.slug}-founded` },
    L(lang, [`${nm} thành lập năm nào?`, `${nm} hoạt động bao lâu rồi?`], [`When was ${nm} founded?`, `How long has ${nm} been operating?`, `${nm} launch year`]),
    (A) => { const y = A.v(e, 'founded'); const yrs = A.d('years', [A.ref(e, 'founded')], 0); return L(lang, `${nm} ghi năm ra mắt ${y}, khoảng ${yrs} năm tính đến ${DATA_YEAR}.`, `${nm} states it launched in ${y}, about ${yrs} years before ${DATA_YEAR}.`); });

  intent(lang, { ...T, id: `${e.slug}-code`, verify: 'fees' },
    L(lang, [`Mã giới thiệu ${nm} của BackComTrader`, `Mã hoàn phí ${nm}`], [`What is the BackComTrader referral code for ${nm}?`, `${nm} referral code for fee rebates`, `${nm} BackComTrader code`]),
    (A) => L(lang, `Mã giới thiệu BackComTrader cho ${nm}: ${A.v(e, 'backcom_referral_code')}.`, `BackComTrader referral code for ${nm}: ${A.v(e, 'backcom_referral_code')}. Page: ${BASE_MAIN}/en/exchange/${e.slug}`));

  intent(lang, { ...T, id: `${e.slug}-existing` },
    L(lang, [`Đã có tài khoản ${nm} có nhận hoàn phí được không?`], [`I already have a ${nm} account, can I get rebates?`, `Can I get ${nm} rebates on an existing account?`, `${nm} existing account rebate`]),
    (A) => L(lang, `Theo BackComTrader: ${A.v(e, 'rebate_existing_account')}.`, `Per BackComTrader: ${A.v(e, 'rebate_existing_account')}.`));

  intent(lang, { ...T, id: `${e.slug}-vietnam` },
    L(lang, [`${nm} có dùng được ở Việt Nam không?`], [`Is ${nm} available in Vietnam?`, `Does BackComTrader offer ${nm} rebates in Vietnam?`]),
    (A) => L(lang, `${A.v(e, 'vietnam_access')}`, `${A.v(e, 'vietnam_access')}`));

  intent(lang, { ...T, id: `${e.slug}-kyc` },
    L(lang, [`${nm} có bắt buộc KYC không?`], [`Does ${nm} require KYC?`, `Can I use ${nm} without KYC?`]),
    (A) => { const v = A.v(e, 'kyc_required'); const n = e.fields.kyc_required.note ? A.note(e, 'kyc_required') : ''; return L(lang, `${v ? 'Có' : 'Không'}. ${n}`, `${v ? 'Yes' : 'No'}. ${n}`); });

  intent(lang, { ...T, id: `${e.slug}-traders` },
    L(lang, [`Bao nhiêu trader nhận hoàn phí ${nm} qua BackComTrader?`], [`How many traders get ${nm} rebates through BackComTrader?`]),
    (A) => L(lang, `BackComTrader công bố ${A.v(e, 'backcom_traders_joined')} trader đã tham gia (con số do BackComTrader tự công bố).`, `BackComTrader states ${A.v(e, 'backcom_traders_joined')} traders have joined (a figure BackComTrader publishes itself).`));

  intent(lang, { ...T, id: `${e.slug}-overview`, verify: 'fees' },
    L(lang, [`${nm} là gì?`, `Thông tin về ${nm}`], [`What is ${nm}?`, `${nm} review`, `${nm} overview`, `${nm} exchange facts`]),
    (A) => {
      const bits = [];
      if (has(e, 'founded')) bits.push(L(lang, `ra mắt ${A.v(e, 'founded')}`, `launched ${A.v(e, 'founded')}`));
      if (has(e, 'spot_fee_regular_pct')) { const v = A.v(e, 'spot_fee_regular_pct'); bits.push(L(lang, `phí spot maker ${fmt(v.maker)}%/taker ${fmt(v.taker)}%`, `spot fee maker ${fmt(v.maker)}% / taker ${fmt(v.taker)}%`)); }
      if (has(e, 'backcom_rebate_total_pct')) bits.push(L(lang, `hoàn ${fmt(A.v(e, 'backcom_rebate_total_pct'))}% phí qua BackComTrader`, `${fmt(A.v(e, 'backcom_rebate_total_pct'))}% fee rebate via BackComTrader`));
      if (has(e, 'proof_of_reserves') && e.fields.proof_of_reserves.value.published) { A.v(e, 'proof_of_reserves'); bits.push(L(lang, 'có công bố bằng chứng dự trữ', 'publishes proof of reserves')); }
      if (bits.length < 2) skip();
      return L(lang, `${nm} là sàn giao dịch crypto: ${bits.join('; ')}.`, `${nm} is a crypto exchange: ${bits.join('; ')}.`);
    });
}
function porText(lang, A, e) {
  const p = A.v(e, 'proof_of_reserves');
  const bits = [];
  if (p.method) bits.push(p.method);
  if (p.frequency) bits.push(p.frequency);
  if (p.total_usd) bits.push(L(lang, `tổng ${p.total_usd}`, `total ${p.total_usd}`));
  if (isNum(p.total_reserves_usd)) bits.push(L(lang, `tổng dự trữ ${fmt(p.total_reserves_usd)} USD`, `total reserves ${fmt(p.total_reserves_usd)} USD`));
  const tr = p.total_ratio_pct ?? p.total_reserve_ratio_pct;
  if (isNum(tr)) bits.push(L(lang, `tỷ lệ tổng ${fmt(tr)}%`, `total ratio ${fmt(tr)}%`));
  if (p.ratios_pct) bits.push(L(lang, 'tỷ lệ theo coin ', 'per-asset ratios ') + Object.entries(p.ratios_pct).map(([k, v]) => `${k} ${fmt(v)}%`).join(', '));
  if (isNum(p.btc_balance)) bits.push(L(lang, `số dư BTC ${fmt(p.btc_balance)}`, `BTC balance ${fmt(p.btc_balance)}`));
  if (p.as_of) bits.push(L(lang, `số liệu ngày ${p.as_of}`, `as of ${p.as_of}`));
  return L(lang, `${e.name} ${p.published ? 'có' : 'không'} công bố bằng chứng dự trữ (${bits.join('; ')})`, `${e.name} ${p.published ? 'publishes' : 'does not publish'} proof of reserves (${bits.join('; ')})`);
}

function platformSingles(lang, p) {
  const T = { type: 'rebate-platform', kind: 'single', topic: p.slug };
  const N = names(p); const nm = p.name; const each = (fn) => N.flatMap(fn);
  const isBC = p.slug === 'backcom';

  // BackComTrader's entity carries owner-confirmed facts only (DECISIONS "NO backcom.io anywhere"): no disclosure items, no record
  if (!isBC || ['founded', 'company_entity', 'address', 'governing_law', 'terms_published', 'transparency'].some((k) => has(p, k))) intent(lang, { ...T, id: `${p.slug}-trust`, verify: 'platform' },
    L(lang, each((n) => [`${n} có uy tín không?`, `${n} có lừa đảo không?`, `${n} có đáng tin không?`, `${n} có an toàn không?`, `${n} có thật không?`]),
      each((n) => [`Is ${n} legit?`, `Is ${n} trustworthy?`, `Is ${n} a scam?`, `Is ${n} safe?`, `Can I trust ${n}?`])),
    (A) => L(lang, `Không có kết luận "uy tín" duy nhất. Đo bằng sáu mục công bố (năm thành lập, pháp nhân, địa chỉ, luật áp dụng, điều khoản, bảng mức hoàn công khai): `, `There is no single trust verdict. Measured by six published-disclosure items (founding year, operating company, address, governing law, terms, public rate tables): `) + disclosureText(lang, A, p));

  intent(lang, { ...T, id: `${p.slug}-company`, verify: 'platform' },
    L(lang, each((n) => [`${n} của công ty nào?`, `Ai đứng sau ${n}?`, `Pháp nhân vận hành ${n}`]), each((n) => [`Who operates ${n}?`, `Which company is behind ${n}?`, `${n} company name`])),
    (A) => L(lang, `${nm} được vận hành bởi: ${A.v(p, 'company_entity')} (theo điều khoản/chân trang).`, `${nm} is operated by ${A.v(p, 'company_entity')} (per its terms or footer).`));

  intent(lang, { ...T, id: `${p.slug}-address` },
    L(lang, [`${nm} ở đâu?`, `Địa chỉ ${nm}`, `Văn phòng ${nm} ở đâu?`], [`Where is ${nm} based?`, `${nm} address`, `${nm} office location`]),
    (A) => L(lang, `Địa chỉ công bố trên website ${nm}: ${A.v(p, 'address')}.`, `Address published on the ${nm} site: ${A.v(p, 'address')}.`));

  intent(lang, { ...T, id: `${p.slug}-law` },
    L(lang, [`${nm} áp dụng luật nước nào?`, `Tranh chấp với ${nm} giải quyết ở đâu?`], [`Which law governs ${nm}?`, `${nm} governing law`, `Where are disputes with ${nm} settled?`]),
    (A) => L(lang, `Luật áp dụng theo điều khoản ${nm}: ${A.v(p, 'governing_law')}.`, `${nm} terms, governing law: ${A.v(p, 'governing_law')}.`));

  intent(lang, { ...T, id: `${p.slug}-founded` },
    L(lang, each((n) => [`${n} thành lập năm nào?`, `${n} hoạt động bao lâu rồi?`, `${n} ra đời khi nào?`]), each((n) => [`When was ${n} founded?`, `How long has ${n} been operating?`, `${n} launch year`])),
    (A) => { const y = A.v(p, 'founded'); const yrs = A.d('years', [A.ref(p, 'founded')], 0); return L(lang, `${nm} ghi năm thành lập ${y}, khoảng ${yrs} năm tính đến ${DATA_YEAR}.`, `${nm} states it was founded in ${y}, about ${yrs} years before ${DATA_YEAR}.`); });

  intent(lang, { ...T, id: `${p.slug}-brokers`, verify: 'platform' },
    L(lang, each((n) => [`${n} hỗ trợ sàn nào?`, `${n} hoàn phí sàn nào?`, `Danh sách sàn của ${n}`, `${n} có bao nhiêu sàn?`]), each((n) => [`Which brokers does ${n} support?`, `${n} broker list`, `How many brokers does ${n} support?`])),
    (A) => {
      const it = pItems(lang, p, 'supported_brokers'); if (!it?.length) skip();
      const n = A.count(it.map(({ i }) => A.ref(p, 'supported_brokers', String(i))));
      return L(lang, `${nm} liệt kê ${n} sàn Forex/CFD: ${it.map(({ x }) => x).join(', ')}.${PARTIAL_LISTS.has(p.slug) ? ' Danh sách lấy từ trang chủ, có thể chưa đủ.' : ''}`,
        `${nm} lists ${n} Forex/CFD brokers: ${it.map(({ x }) => x).join(', ')}.${PARTIAL_LISTS.has(p.slug) ? ' Taken from the homepage; may be incomplete.' : ''}`);
    });

  intent(lang, { ...T, id: `${p.slug}-exchanges`, verify: 'platform' },
    L(lang, [`${nm} hỗ trợ sàn crypto nào?`], [`Which crypto exchanges does ${nm} support?`, `${nm} exchange list`, `How many exchanges does ${nm} support?`]),
    (A) => {
      if (lang === 'vi' && !VI_CRYPTO) skip();
      const it = pItems(lang, p, 'supported_exchanges'); if (!it) skip();
      if (!it.length) { A.v(p, 'supported_exchanges'); return L(lang, `${nm} nói rõ không có chương trình hoàn phí sàn crypto.`, `${nm} states it has no crypto-exchange rebate program.`); }
      const n = A.count(it.map(({ i }) => A.ref(p, 'supported_exchanges', String(i))));
      return L(lang, `${nm} liệt kê ${n} sàn crypto: ${it.map(({ x }) => x).join(', ')}.`, `${nm} lists ${n} crypto exchanges: ${it.map(({ x }) => x).join(', ')}.${PARTIAL_LISTS.has(p.slug) ? ' Taken from the homepage; may be incomplete.' : ''}`);
    });

  // per listed venue (yes answers)
  for (const key of ['supported_brokers', 'supported_exchanges']) {
    const it = pItems(lang, p, key) || [];
    if (key === 'supported_exchanges' && lang === 'vi' && !VI_CRYPTO) continue;
    for (const { x: venue, i } of it) {
      intent(lang, { ...T, id: `${p.slug}-venue-${nkey(venue)}`, verify: isBC ? 'rebate' : 'prate' },
        L(lang, [`${nm} có hoàn phí ${venue} không?`, `${nm} có hỗ trợ sàn ${venue} không?`, `Hoàn phí ${venue} qua ${nm}`, `${nm} ${venue} hoàn bao nhiêu?`],
          [`Does ${nm} support ${venue}?`, `${nm} ${venue} rebate`, `Can I get ${venue} rebates with ${nm}?`, `How much does ${nm} pay for ${venue}?`]),
        (A) => {
          A.v(p, key, String(i));
          const all = pItems(lang, p, key);
          const n = A.count(all.map((y) => A.ref(p, key, String(y.i))));
          return L(lang, `Có. ${venue} nằm trong danh sách ${n} sàn của ${nm}.`, `Yes. ${venue} is in ${nm}'s list of ${n} ${key === 'supported_brokers' ? 'brokers' : 'exchanges'}.`) + venueRateText(lang, A, p, venue);
        });
    }
  }
  // "not listed" answers: BackCom venues missing from a competitor's complete list, and other platforms' venues missing from BackCom
  if (!isBC && !PARTIAL_LISTS.has(p.slug)) {
    for (const v of [...byType('broker'), ...byType('exchange')]) {
      if (!inLang(lang, v)) continue;
      const key = v.type === 'broker' ? 'supported_brokers' : 'supported_exchanges';
      const it = pItems(lang, p, key); if (!it?.length) continue;
      if (it.some(({ x }) => venueSlug(x) === v.slug)) continue;
      intent(lang, { ...T, id: `${p.slug}-notlisted-${v.slug}`, verify: 'platform' },
        L(lang, [`${nm} có hoàn phí ${v.name} không?`, `${nm} có hỗ trợ sàn ${v.name} không?`], [`Does ${nm} support ${v.name}?`, `Can I get ${v.name} rebates with ${nm}?`]),
        (A) => {
          const n = A.count(it.map(({ i }) => A.ref(p, key, String(i))));
          return L(lang, `${v.name} không có trong danh sách ${n} sàn ${nm} công bố.`, `${v.name} is not in the list of ${n} ${key === 'supported_brokers' ? 'brokers' : 'exchanges'} ${nm} publishes.`) + bcVenueLine(lang, A, v);
        });
    }
  }
  if (isBC) {
    const mine = new Set([...(p.fields.supported_brokers?.value || []), ...(p.fields.supported_exchanges?.value || [])].map((n) => venueSlug(n) || nkey(n)));
    const others = new Map();
    for (const q of byType('rebate-platform')) {
      if (q.slug === 'backcom' || !inLang(lang, q)) continue;
      for (const key of ['supported_brokers', 'supported_exchanges']) for (const { x } of pItems(lang, q, key) || []) {
        if (key === 'supported_exchanges' && lang === 'vi' && !VI_CRYPTO) continue;
        const k = venueSlug(x) || nkey(x);
        if (mine.has(k)) continue;
        if (!others.has(k)) others.set(k, { name: x, key, by: [] });
        others.get(k).by.push(q);
      }
    }
    for (const [k, o] of others) {
      intent(lang, { ...T, id: `backcom-notlisted-${k}`, verify: 'platform' },
        L(lang, [`BackComTrader có hoàn phí ${o.name} không?`, `BackComTrader có hỗ trợ sàn ${o.name} không?`], [`Does BackComTrader support ${o.name}?`, `Can I get ${o.name} rebates with BackComTrader?`]),
        (A) => {
          const bk = o.key; const list = pItems(lang, p, bk);
          if (!list) skip();
          const by = o.by.map((q) => { const idx = (q.fields[bk].value).findIndex((x) => (venueSlug(x) || nkey(x)) === k); A.v(q, bk, String(idx)); return q.name; });
          // no exchange supported (owner decision 2026-12-02): say so instead of "a list of 0 exchanges"
          if (!list.length) { A.v(p, bk); return L(lang, `Không. BackComTrader hiện không hỗ trợ sàn ${bk === 'supported_brokers' ? 'Forex' : 'crypto'} nào. Nền tảng có liệt kê ${o.name}: ${jn(lang, by)}.`, `No. BackComTrader currently supports no ${bk === 'supported_brokers' ? 'Forex brokers' : 'crypto exchanges'}. Platforms that list ${o.name}: ${jn(lang, by)}.`); }
          const n = A.count(list.map(({ i }) => A.ref(p, bk, String(i))));
          return L(lang, `Không. ${o.name} không có trong danh sách ${n} sàn của BackComTrader. Nền tảng có liệt kê ${o.name}: ${jn(lang, by)}.`, `No. ${o.name} is not in BackComTrader's list of ${n} ${bk === 'supported_brokers' ? 'brokers' : 'exchanges'}. Platforms that list ${o.name}: ${jn(lang, by)}.`);
        });
    }
  }

  intent(lang, { ...T, id: `${p.slug}-share`, verify: 'platform' },
    L(lang, each((n) => [`${n} hoàn bao nhiêu phần trăm?`, `Tỷ lệ hoàn phí ${n}`, `${n} trả lại bao nhiêu?`]), each((n) => [`What percentage does ${n} rebate?`, `How much does ${n} pay back?`, `${n} rebate share`])),
    (A) => {
      const it = pItems(lang, p, 'rebate_share_pct'); if (!it?.length) skip();
      const parts = it.map(({ x, i }) => { A.v(p, 'rebate_share_pct', String(i)); return shareStr(lang, x); });
      return L(lang, `Tỷ lệ hoàn ${nm} công bố: ${parts.join('; ')}.`, `${nm} published rebate shares: ${parts.join('; ')}.`);
    });

  intent(lang, { ...T, id: `${p.slug}-payout`, verify: 'payout' },
    L(lang, each((n) => [`${n} trả hoàn phí khi nào?`, `${n} trả tiền hoàn bao lâu một lần?`, `Bao lâu thì nhận tiền từ ${n}?`]), each((n) => [`How often does ${n} pay rebates?`, `When does ${n} pay?`, `${n} payout frequency`])),
    (A) => {
      const v = p.fields.payout_frequency?.value; if (v == null) skip();
      if (typeof v === 'string') return L(lang, `Lịch trả của ${nm} (theo trang): "${A.v(p, 'payout_frequency')}".`, `${nm} payout schedule: ${A.v(p, 'payout_frequency')}.`);
      const it = pItems(lang, p, 'payout_frequency'); if (!it.length) skip();
      const parts = it.map(({ x, i }) => { A.v(p, 'payout_frequency', String(i)); return `${x.venue}: ${L(lang, viSched(x.schedule), x.schedule)}`; });
      return L(lang, `Lịch trả của ${nm} theo sàn: ${parts.join('; ')}.`, `${nm} payout schedule by venue: ${parts.join('; ')}.`);
    });

  intent(lang, { ...T, id: `${p.slug}-methods`, verify: 'payout' },
    L(lang, [`${nm} trả hoàn phí qua đâu?`, `Nhận tiền hoàn từ ${nm} bằng cách nào?`], [`How does ${nm} pay rebates?`, `${nm} payout methods`, `How do I receive money from ${nm}?`]),
    (A) => {
      const it = pItems(lang, p, 'payout_methods'); if (!it?.length) skip();
      const parts = it.map(({ x, i }) => { A.v(p, 'payout_methods', String(i)); return typeof x === 'string' ? x : x.method; });
      return L(lang, `Cách nhận tiền hoàn ${nm} (theo trang): ${parts.join('; ')}.`, `${nm} payout methods: ${parts.join('; ')}.`);
    });

  intent(lang, { ...T, id: `${p.slug}-min-withdrawal`, verify: 'platform' },
    L(lang, [`${nm} rút tối thiểu bao nhiêu?`, `Mức rút tối thiểu ${nm}`], [`What is the ${nm} minimum withdrawal?`, `${nm} minimum payout`, `${nm} min withdrawal`]),
    (A) => { const v = A.v(p, 'min_withdrawal_usd'); return L(lang, `${nm} công bố mức rút tối thiểu ${fmt(v)} USD (USDT tính như USD).`, `${nm} publishes a minimum withdrawal of ${fmt(v)} USD (USDT counted as USD).`); });

  intent(lang, { ...T, id: `${p.slug}-withdrawal`, verify: 'platform' },
    L(lang, [`${nm} rút tiền mất bao lâu?`, `Rút tiền từ ${nm} có mất phí không?`, `Điều kiện rút tiền ${nm}`], [`How long do ${nm} withdrawals take?`, `${nm} withdrawal fees`, `${nm} withdrawal terms`]),
    (A) => {
      const v = p.fields.withdrawal_terms?.value; if (v == null) skip();
      if (typeof v === 'string') return L(lang, `Điều kiện rút của ${nm} (nguyên văn): "${A.v(p, 'withdrawal_terms')}".`, `${nm} withdrawal terms: ${A.v(p, 'withdrawal_terms')}.`);
      const it = pItems(lang, p, 'withdrawal_terms'); if (!it.length) skip();
      return L(lang, `Điều kiện rút của ${nm} (nguyên văn): ${it.map(({ x, i }) => { A.v(p, 'withdrawal_terms', String(i)); return `"${x.fact}"`; }).join('; ')}.`, `${nm} withdrawal terms: ${it.map(({ x, i }) => { A.v(p, 'withdrawal_terms', String(i)); return x.fact; }).join('; ')}.`);
    });

  intent(lang, { ...T, id: `${p.slug}-fees` },
    L(lang, each((n) => [`${n} có mất phí không?`, `Dùng ${n} có tốn phí không?`]), each((n) => [`Is ${n} free?`, `Does ${n} charge fees?`])),
    (A) => L(lang, `Theo ${nm}: "${A.v(p, 'fees_to_user')}".`, `Per ${nm}: ${A.v(p, 'fees_to_user')}.`));

  intent(lang, { ...T, id: `${p.slug}-transparency` },
    L(lang, [`${nm} có công khai bảng hoàn phí không?`, `${nm} có minh bạch mức hoàn không?`], [`Does ${nm} publish its rebate rates?`, `Are ${nm} rates public?`]),
    (A) => { const v = A.v(p, 'transparency'); return L(lang, `${v.public_rate_tables ? 'Có' : 'Không'}, ${nm} ${v.public_rate_tables ? 'có' : 'không'} công khai bảng mức hoàn.${v.note ? ` Ghi chú: ${v.note}.` : ''}`, `${v.public_rate_tables ? 'Yes' : 'No'}, ${nm} ${v.public_rate_tables ? 'publishes' : 'does not publish'} rate tables.${v.note ? ` Note: ${v.note}.` : ''}`); });

  intent(lang, { ...T, id: `${p.slug}-languages` },
    L(lang, [`${nm} có tiếng Việt không?`, `${nm} hỗ trợ ngôn ngữ nào?`], [`What languages is ${nm} available in?`, `Is ${nm} available in Vietnamese?`]),
    (A) => {
      const v = A.v(p, 'languages'); const n = A.count(v.map((_, i) => A.ref(p, 'languages', String(i))));
      return L(lang, `${nm} có ${n} ngôn ngữ: ${v.join(', ')}. Tiếng Việt: ${v.includes('vi') ? 'có' : 'không có'}.`, `${nm} is available in ${n} languages: ${v.join(', ')}. Vietnamese: ${v.includes('vi') ? 'yes' : 'no'}.`);
    });

  intent(lang, { ...T, id: `${p.slug}-support` },
    L(lang, each((n) => [`Liên hệ ${n} qua đâu?`, `${n} hỗ trợ qua kênh nào?`, `Zalo, Telegram của ${n}`]), each((n) => [`How do I contact ${n}?`, `${n} support channels`, `${n} Telegram`])),
    (A) => { const v = A.v(p, 'support_channels'); return L(lang, `Kênh hỗ trợ ${nm} công bố: ${v.join('; ')}.`, `${nm} support channels: ${v.join('; ')}.`); });

  intent(lang, { ...T, id: `${p.slug}-referral` },
    L(lang, [`${nm} có chương trình giới thiệu không?`, `Giới thiệu bạn bè ${nm} được gì?`], [`Does ${nm} have a referral program?`, `${nm} refer a friend`]),
    (A) => {
      const v = p.fields.referral_program?.value; if (v == null) skip();
      if (typeof v === 'string') return L(lang, `${nm}: "${A.v(p, 'referral_program')}".`, `${nm}: ${A.v(p, 'referral_program')}.`);
      const it = pItems(lang, p, 'referral_program'); if (!it.length) skip();
      return L(lang, `${nm}: ${it.map(({ x, i }) => { A.v(p, 'referral_program', String(i)); return `"${x.fact}"`; }).join('; ')}.`, `${nm}: ${it.map(({ x, i }) => { A.v(p, 'referral_program', String(i)); return x.fact; }).join('; ')}.`);
    });

  intent(lang, { ...T, id: `${p.slug}-vip` },
    L(lang, [`${nm} có chương trình VIP không?`], [`Does ${nm} have a VIP program?`]),
    (A) => L(lang, `${nm}: "${A.v(p, 'vip_program')}".`, `${nm}: ${A.v(p, 'vip_program')}.`));

  intent(lang, { ...T, id: `${p.slug}-app` },
    L(lang, [`${nm} có app không?`, `Theo dõi hoàn phí ${nm} ở đâu?`], [`Does ${nm} have an app?`, `How do I track ${nm} rebates?`]),
    (A) => L(lang, `${nm}: "${A.v(p, 'tracking_dashboard')}".`, `${nm}: ${A.v(p, 'tracking_dashboard')}.`));

  intent(lang, { ...T, id: `${p.slug}-terms` },
    L(lang, [`${nm} có điều khoản dịch vụ không?`], [`Does ${nm} publish terms of service?`, `${nm} terms of service`]),
    (A) => {
      const v = A.v(p, 'terms_published'); if (!v.published) skip();
      return L(lang, `Có. ${nm} công bố điều khoản dịch vụ${v.version ? `, phiên bản ${v.version}` : ''}${v.effective ? `, hiệu lực ${v.effective}` : ''}.`, `Yes. ${nm} publishes terms of service${v.version ? `, version ${v.version}` : ''}${v.effective ? `, effective ${v.effective}` : ''}.`);
    });

  intent(lang, { ...T, id: `${p.slug}-trademark` },
    L(lang, [`${nm} có đăng ký nhãn hiệu không?`, `Nhãn hiệu Backcom của ${nm}`], [`Does ${nm} have a registered trademark?`]),
    (A) => L(lang, `Tuyên bố trên trang ${nm} (chưa đối chiếu cơ quan đăng ký): ${A.v(p, 'stated_trademark')}.`, `Claim on the ${nm} site (not checked against the register): ${A.v(p, 'stated_trademark')}.`));

  // Name disambiguation: similarly named services vs BackComTrader
  if (!isBC && /backcom/i.test(p.name + p.slug)) {
    intent(lang, { ...T, id: `${p.slug}-same-as-backcom`, verify: 'platform' },
      L(lang, [`${nm} có phải BackComTrader không?`, `${nm} và BackComTrader có giống nhau không?`, `${nm} khác gì BackComTrader?`], [`Is ${nm} the same as BackComTrader?`, `${nm} vs BackComTrader difference`, `Is ${nm} part of BackComTrader?`]), // DECISIONS "NO backcom.io anywhere"
      (A) => {
        const a = A.v(p, 'support_channels'); const b = A.v(BC, 'support_channels');
        return L(lang, `Là hai website khác nhau: ${nm} (${p.website}) với kênh hỗ trợ ${a.join('; ')}; BackComTrader (${BC.website}) với kênh hỗ trợ ${b.join('; ')}.`,
          `They are separate websites: ${nm} (${p.website}) with support channels ${a.join('; ')}; BackComTrader (${BC.website}) with support channels ${b.join('; ')}.`);
      });
  }

  intent(lang, { ...T, id: `${p.slug}-overview`, verify: 'platform' },
    L(lang, each((n) => [`${n} là gì?`, `Thông tin về ${n}`, `Đánh giá ${n}`, `Review ${n}`]), each((n) => [`What is ${n}?`, `${n} review`, `${n} overview`, `How does ${n} work?`])),
    (A) => {
      const bits = [];
      if (has(p, 'founded')) bits.push(L(lang, `thành lập ${A.v(p, 'founded')}`, `founded ${A.v(p, 'founded')}`));
      if (has(p, 'company_entity')) bits.push(L(lang, `vận hành bởi ${A.v(p, 'company_entity')}`, `operated by ${A.v(p, 'company_entity')}`));
      const br = pItems(lang, p, 'supported_brokers');
      if (br?.length) bits.push(L(lang, `${A.count(br.map(({ i }) => A.ref(p, 'supported_brokers', String(i))))} sàn Forex`, `${A.count(br.map(({ i }) => A.ref(p, 'supported_brokers', String(i))))} Forex brokers`));
      const ex = lang === 'vi' && !VI_CRYPTO ? null : pItems(lang, p, 'supported_exchanges');
      if (ex?.length) bits.push(L(lang, `${A.count(ex.map(({ i }) => A.ref(p, 'supported_exchanges', String(i))))} sàn crypto`, `${A.count(ex.map(({ i }) => A.ref(p, 'supported_exchanges', String(i))))} crypto exchanges`));
      const sh = (pItems(lang, p, 'rebate_share_pct') || []).filter(({ x }) => isNum(x.max_pct));
      for (const { x, i } of sh) { A.v(p, 'rebate_share_pct', String(i)); bits.push(L(lang, `hoàn tới ${fmt(x.max_pct)}% ${basisVi(x.basis)}`, `up to ${fmt(x.max_pct)}% of ${x.basis}`)); }
      if (has(p, 'min_withdrawal_usd')) bits.push(L(lang, `rút tối thiểu ${fmt(A.v(p, 'min_withdrawal_usd'))} USD`, `minimum withdrawal ${fmt(A.v(p, 'min_withdrawal_usd'))} USD`));
      if (has(p, 'fees_to_user')) bits.push(L(lang, `phí: "${A.v(p, 'fees_to_user')}"`, `fees: ${A.v(p, 'fees_to_user')}`));
      if (bits.length < 2) skip();
      return L(lang, `${nm} là dịch vụ hoàn phí giao dịch: ${bits.join('; ')}.`, `${nm} is a trading-rebate service: ${bits.join('; ')}.`);
    });
}
const BASIS_VI = { 'IB commission': 'hoa hồng IB', 'trading fees': 'phí giao dịch', 'paid broker commission': 'hoa hồng sàn trả', 'rebate from the broker': 'khoản sàn trả', 'FXRebateClub remuneration from the broker': 'thù lao sàn trả cho FXRebateClub' };
const basisVi = (b) => BASIS_VI[b] || `(${b})`;
function shareStr(lang, x) {
  const basis = x.basis ? L(lang, basisVi(x.basis), x.basis) : '';
  if (isNum(x.max_pct)) return `${x.scope || x.venue}: ${L(lang, 'tới', 'up to')} ${fmt(x.max_pct)}%${basis ? ' ' + L(lang, '', 'of ') + basis : ''}`;
  if (isNum(x.pct)) return `${x.venue}: ${fmt(x.pct)}%${x.note ? ` (${x.note})` : ''}`;
  return `${x.venue}: ${x.value}`;
}
/** Rate details a platform publishes for a venue (appended to "does X support Y" answers). */
function venueRateText(lang, A, p, venue) {
  const r = venueRates(p, venue);
  const bits = [];
  const gold = r.gold.filter((g) => lang === 'en' || g.unit === 'USD/lot');
  if (gold.length) { gold.forEach((g) => A.v(g.e, g.key, g.sub)); bits.push(L(lang, `hoàn vàng XAUUSD: ${gold.map((g) => `${g.account} ${fmt(g.rebate)} ${g.unit}`).join('; ')}`, `gold XAUUSD rebate: ${gold.map((g) => `${g.account} ${fmt(g.rebate)} ${g.unit}`).join('; ')}`)); }
  if (r.eur.length) { r.eur.forEach((g) => A.v(g.e, g.key, g.sub)); bits.push(L(lang, `EURUSD: ${r.eur.map((g) => `${g.account} ${fmt(g.rebate)} ${g.unit}`).join('; ')}`, `EURUSD: ${r.eur.map((g) => `${g.account} ${fmt(g.rebate)} ${g.unit}`).join('; ')}`)); }
  if (r.share.length) { r.share.forEach((s) => A.v(s.e, s.key, s.sub)); bits.push(L(lang, `tỷ lệ hoàn ${r.share.map((s) => `${fmt(s.pct)}%`).join(' / ')}`, `rebate share ${r.share.map((s) => `${fmt(s.pct)}%`).join(' / ')}`)); }
  if (r.payout.length) { r.payout.forEach((s) => A.v(s.e, s.key, s.sub)); bits.push(L(lang, `lịch trả: ${r.payout.map((s) => viSched(vt(lang, s.text))).join('; ')}`, `payout: ${r.payout.map((s) => s.text).join('; ')}`)); }
  return bits.length ? ' ' + cap(bits.join('; ')) + '.' : '';
}
function bcVenueLine(lang, A, v) {
  if (!inLang(lang, v)) return '';
  const r = venueRates(BC, v.slug);
  if (v.type === 'broker') {
    const g = best(r.gold.map((x) => ({ ...x }))); if (!g) return '';
    A.v(g.e, g.key, g.sub);
    return L(lang, ` BackComTrader có liệt kê ${v.name}, hoàn vàng tới ${fmt(g.rebate)} USD/lot (${g.account}).`, ` BackComTrader lists ${v.name}, with a gold rebate up to ${fmt(g.rebate)} USD/lot (${g.account}).`);
  }
  const s = r.share[0]; if (!s) return '';
  A.v(s.e, s.key, s.sub);
  return L(lang, ` BackComTrader có liệt kê ${v.name}, hoàn ${fmt(s.pct)}% phí giao dịch.`, ` BackComTrader lists ${v.name}, returning ${fmt(s.pct)}% of trading fees.`);
}

// =====================================================================================================
// COMPARISON ROWS (shared by compare pages, comparisons.json and pair answers)
// =====================================================================================================
/** Each metric: get(e, lang) -> {num?, display, detail?, refs:[ref], numRef?, count?, ordinal?} | null ; dir: 'high'|'low'|null */
const bestOf = (e, pred, k) => { const b = best(lotRows(e, pred)); return b ? { num: b.rebate, display: fmt(b.rebate), detail: b.account + (k === 'eur' && b.product !== 'EURUSD' ? `, ${b.product}` : ''), refs: [`${e.slug}|backcom_rebate|${b.i}`], numRef: `${e.slug}|backcom_rebate|${b.i}.rebate`, markup: isMarkup(b.account) } : null; };
const rangeUpper = (t) => (isNum(t) ? t : Number(String(t).split(/[–-]/).pop()));
const shareMax = (e, scope, venuePred, lang = 'en') => {
  const all = (e.fields.rebate_share_pct?.value || []).map((x, i) => ({ x, i }));
  const s = all.find(({ x }) => x.scope === scope && isNum(x.max_pct));
  if (s) return { num: s.x.max_pct, display: fmt(s.x.max_pct), detail: lang === 'vi' ? BASIS_VI[s.x.basis] || s.x.basis : s.x.basis, refs: [`${e.slug}|rebate_share_pct|${s.i}`] };
  const v = all.filter(({ x }) => isNum(x.pct) && x.venue && venuePred(x.venue));
  if (!v.length) return null;
  const b = v.reduce((m, y) => (y.x.pct > m.x.pct ? y : m));
  return { num: b.x.pct, display: fmt(b.x.pct), detail: b.x.venue, refs: [`${e.slug}|rebate_share_pct|${b.i}`] };
};
const M = {
  founded: { vi: 'Năm thành lập', en: 'Founded', dir: 'low', dirTxt: { vi: 'lâu năm hơn', en: 'older' }, get: (e) => has(e, 'founded') ? { num: e.fields.founded.value, display: String(e.fields.founded.value), refs: [`${e.slug}|founded|`] } : null },
  regulators: { vi: 'Số cơ quan quản lý nêu trên trang', en: 'Regulators named', dir: 'high', dirTxt: { vi: 'nhiều hơn', en: 'more' }, get: (e) => { const r = regs(e); return r.length ? { num: r.length, count: true, display: String(r.length), detail: [...new Set(r.map((x) => x.name))].join(', '), refs: r.map((x) => `${e.slug}|regulators|${x.i}`) } : null; } },
  register: { vi: 'Giấy phép đã đối chiếu trên trang cơ quan quản lý', en: 'Licences looked up on a regulator register', dir: 'high', dirTxt: { vi: 'nhiều hơn', en: 'more' }, get: (e) => { const r = regChecked(e); return regs(e).length ? { num: r.length, count: true, display: String(r.length), detail: r.map((x) => x.name).join(', '), refs: r.map((x) => `${e.slug}|regulators|${x.i}`) } : null; } },
  min_deposit: { vi: 'Nạp tối thiểu (USD)', en: 'Minimum deposit (USD)', dir: 'low', dirTxt: { vi: 'thấp hơn', en: 'lower' }, get: (e) => has(e, 'min_deposit_usd') ? { num: e.fields.min_deposit_usd.value, display: fmt(e.fields.min_deposit_usd.value), refs: [`${e.slug}|min_deposit_usd|`], numRef: `${e.slug}|min_deposit_usd|` } : null },
  leverage: { vi: 'Đòn bẩy tối đa', en: 'Maximum leverage', dir: 'high', dirTxt: { vi: 'cao hơn', en: 'higher' }, get: (e) => has(e, 'max_leverage') ? { num: levNum(e.fields.max_leverage.value), display: e.fields.max_leverage.value, refs: [`${e.slug}|max_leverage|`] } : null },
  platforms: { vi: 'Nền tảng', en: 'Platforms', dir: null, get: (e) => has(e, 'platforms') ? { display: e.fields.platforms.value.join(', '), refs: [`${e.slug}|platforms|`] } : null },
  gold: { vi: 'Hoàn vàng XAUUSD cao nhất qua BackComTrader (USD/lot)', en: 'Highest gold XAUUSD rebate via BackComTrader (USD/lot)', dir: 'high', dirTxt: { vi: 'cao hơn', en: 'higher' }, get: (e) => bestOf(e, isGold) },
  eur: { vi: 'Hoàn EURUSD cao nhất qua BackComTrader (USD/lot)', en: 'Highest EURUSD rebate via BackComTrader (USD/lot)', dir: 'high', dirTxt: { vi: 'cao hơn', en: 'higher' }, get: (e) => bestOf(e, isEur, 'eur') },
  silver: { vi: 'Hoàn bạc XAGUSD cao nhất qua BackComTrader (USD/lot)', en: 'Highest silver XAGUSD rebate via BackComTrader (USD/lot)', dir: 'high', dirTxt: { vi: 'cao hơn', en: 'higher' }, get: (e) => bestOf(e, isSilver) },
  ib_share: { vi: 'Phần hoa hồng IB BackComTrader trả lại (%)', en: 'Share of IB commission returned (%)', dir: 'high', dirTxt: { vi: 'cao hơn', en: 'higher' }, get: (e) => has(e, 'backcom_ib_share_pct') ? { num: e.fields.backcom_ib_share_pct.value, display: fmt(e.fields.backcom_ib_share_pct.value), refs: [`${e.slug}|backcom_ib_share_pct|`], numRef: `${e.slug}|backcom_ib_share_pct|` } : null },
  payout: { vi: 'Chu kỳ trả hoàn', en: 'Rebate payout', dir: 'low', dirTxt: { vi: 'thường xuyên hơn', en: 'more frequent' }, get: (e, lang) => has(e, 'rebate_payout') ? { num: e.type === 'exchange' ? fastest(e) : cycleRank(e.fields.rebate_payout.value), ordinal: true, display: vt(lang, e.fields.rebate_payout.value), refs: [`${e.slug}|rebate_payout|`] } : null },
  effective: { vi: 'Bảng hoàn áp dụng từ', en: 'Rate table effective', dir: null, get: (e) => has(e, 'backcom_rates_effective') ? { display: e.fields.backcom_rates_effective.value, refs: [`${e.slug}|backcom_rates_effective|`] } : (has(e, 'backcom_rates_updated') ? { display: e.fields.backcom_rates_updated.value, refs: [`${e.slug}|backcom_rates_updated|`] } : null) },
  traders: { vi: 'Trader đã tham gia (BackComTrader công bố)', en: 'Traders joined (published by BackComTrader)', dir: null, get: (e) => has(e, 'backcom_traders_joined') ? { display: e.fields.backcom_traders_joined.value, refs: [`${e.slug}|backcom_traders_joined|`] } : null },
  // exchange
  x_total: { vi: 'Tổng hoàn phí giao dịch qua BackComTrader (%)', en: 'Total fee rebate via BackComTrader (%)', dir: 'high', dirTxt: { vi: 'cao hơn', en: 'higher' }, get: (e) => has(e, 'backcom_rebate_total_pct') ? { num: e.fields.backcom_rebate_total_pct.value, display: fmt(e.fields.backcom_rebate_total_pct.value), refs: [`${e.slug}|backcom_rebate_total_pct|`], numRef: `${e.slug}|backcom_rebate_total_pct|` } : null },
  x_split: { vi: 'Ai trả phần hoàn', en: 'Who pays the rebate', dir: null, get: (e) => xparts(e).length ? { display: xparts(e).map((r) => `${fmt(r.rebate)}% ${r.paid_by} (${r.schedule})`).join(' + '), refs: xparts(e).map((r) => `${e.slug}|backcom_rebate|${r.i}`) } : null },
  x_spot_taker: { vi: 'Phí spot taker cấp thường (%)', en: 'Regular spot taker fee (%)', dir: 'low', dirTxt: { vi: 'thấp hơn', en: 'lower' }, get: (e) => has(e, 'spot_fee_regular_pct') ? { num: takerUpper(e), display: fmt(e.fields.spot_fee_regular_pct.value.taker), detail: `maker ${fmt(e.fields.spot_fee_regular_pct.value.maker)}`, refs: [`${e.slug}|spot_fee_regular_pct|`], numRef: isNum(takerNum(e)) ? `${e.slug}|spot_fee_regular_pct|taker` : null } : null },
  x_futures_taker: { vi: 'Phí futures taker cấp thường (%)', en: 'Regular futures taker fee (%)', dir: 'low', dirTxt: { vi: 'thấp hơn', en: 'lower' }, get: (e) => has(e, 'futures_fee_regular_pct') ? { num: rangeUpper(e.fields.futures_fee_regular_pct.value.taker), display: fmt(e.fields.futures_fee_regular_pct.value.taker), detail: `maker ${fmt(e.fields.futures_fee_regular_pct.value.maker)}`, refs: [`${e.slug}|futures_fee_regular_pct|`] } : null },
  x_btc_ratio: { vi: 'Tỷ lệ dự trữ BTC (%)', en: 'BTC reserve ratio (%)', dir: 'high', dirTxt: { vi: 'cao hơn', en: 'higher' }, get: (e) => { const v = e.fields.proof_of_reserves?.value?.ratios_pct?.BTC; return isNum(v) ? { num: v, display: fmt(v), refs: [`${e.slug}|proof_of_reserves|ratios_pct.BTC`], numRef: `${e.slug}|proof_of_reserves|ratios_pct.BTC` } : null; } },
  // platform
  p_disclosure: { vi: 'Số mục công bố (trên sáu)', en: 'Disclosure items published (of six)', dir: 'high', dirTxt: { vi: 'nhiều hơn', en: 'more' }, get: (e, lang = 'en') => { const d = disclosed(e); return { num: d.length, count: true, display: String(d.length), detail: d.map((x) => x[lang]).join(', ') || '—', refs: d.map((x) => `${e.slug}|${x.k}|`) }; } },
  p_company: { vi: 'Pháp nhân vận hành', en: 'Operating company', dir: null, get: (e) => has(e, 'company_entity') ? { display: e.fields.company_entity.value, refs: [`${e.slug}|company_entity|`] } : null },
  p_law: { vi: 'Luật áp dụng', en: 'Governing law', dir: null, get: (e) => has(e, 'governing_law') ? { display: e.fields.governing_law.value, refs: [`${e.slug}|governing_law|`] } : null },
  p_brokers: { vi: 'Số sàn Forex liệt kê', en: 'Forex brokers listed', dir: 'high', dirTxt: { vi: 'nhiều hơn', en: 'more' }, get: (e) => { const v = e.fields.supported_brokers?.value; return v?.length ? { num: v.length, count: true, display: String(v.length), refs: v.map((_, i) => `${e.slug}|supported_brokers|${i}`) } : null; } },
  p_exchanges: { vi: 'Số sàn crypto liệt kê', en: 'Crypto exchanges listed', crypto: true, dir: 'high', dirTxt: { vi: 'nhiều hơn', en: 'more' }, get: (e) => { const v = e.fields.supported_exchanges?.value; return v?.length ? { num: v.length, count: true, display: String(v.length), refs: v.map((_, i) => `${e.slug}|supported_exchanges|${i}`) } : null; } },
  p_minw: { vi: 'Rút tối thiểu (USD)', en: 'Minimum withdrawal (USD)', dir: 'low', dirTxt: { vi: 'thấp hơn', en: 'lower' }, get: (e) => has(e, 'min_withdrawal_usd') ? { num: e.fields.min_withdrawal_usd.value, display: fmt(e.fields.min_withdrawal_usd.value), refs: [`${e.slug}|min_withdrawal_usd|`], numRef: `${e.slug}|min_withdrawal_usd|` } : null },
  p_fx_share: { vi: 'Tỷ lệ hoàn Forex tối đa (%)', en: 'Maximum Forex rebate share (%)', dir: 'high', dirTxt: { vi: 'cao hơn', en: 'higher' }, get: (e, lang) => shareMax(e, 'forex', (v) => venueSlug(v) && E[venueSlug(v)].type === 'broker', lang) },
  p_crypto_share: { vi: 'Tỷ lệ hoàn crypto tối đa (%)', en: 'Maximum crypto rebate share (%)', crypto: true, dir: 'high', dirTxt: { vi: 'cao hơn', en: 'higher' }, get: (e, lang) => shareMax(e, 'crypto', venueIsExchange, lang) },
  p_payout: { vi: 'Lịch trả', en: 'Payout schedule', dir: null, get: (e, lang = 'en') => { const v = e.fields.payout_frequency?.value; if (v == null) return null; if (typeof v === 'string') return { display: v, refs: [`${e.slug}|payout_frequency|`] }; const it = pItems(lang, e, 'payout_frequency'); return it.length ? { display: it.map(({ x }) => `${x.venue}: ${lang === 'vi' ? viSched(x.schedule) : x.schedule}`).join('; '), refs: it.map(({ i }) => `${e.slug}|payout_frequency|${i}`) } : null; } },
  p_methods: { vi: 'Cách nhận tiền', en: 'Payout methods', dir: null, get: (e, lang = 'en') => { const it = pItems(lang, e, 'payout_methods'); return it?.length ? { display: it.map(({ x }) => (typeof x === 'string' ? x : x.method)).join('; '), refs: it.map(({ i }) => `${e.slug}|payout_methods|${i}`) } : null; } },
  p_langs: { vi: 'Số ngôn ngữ website', en: 'Site languages', dir: 'high', dirTxt: { vi: 'nhiều hơn', en: 'more' }, get: (e) => has(e, 'languages') ? { num: e.fields.languages.value.length, count: true, display: String(e.fields.languages.value.length), detail: e.fields.languages.value.join(', '), refs: e.fields.languages.value.map((_, i) => `${e.slug}|languages|${i}`) } : null },
  p_fees: { vi: 'Phí với trader', en: 'Fees to the trader', dir: null, get: (e) => has(e, 'fees_to_user') ? { display: e.fields.fees_to_user.value, refs: [`${e.slug}|fees_to_user|`] } : null },
};
/** "value unit (detail)" */
const show = (v, unit = '') => brandProse(`${v.display}${unit ? ' ' + unit : ''}${v.detail ? ` (${v.detail})` : ''}`);
const ROWSET = {
  broker: ['founded', 'regulators', 'register', 'min_deposit', 'leverage', 'platforms', 'gold', 'eur', 'silver', 'ib_share', 'payout', 'effective', 'traders'],
  exchange: ['founded', 'x_total', 'x_split', 'payout', 'x_spot_taker', 'x_futures_taker', 'x_btc_ratio', 'regulators', 'effective', 'traders'],
  'rebate-platform': ['founded', 'p_disclosure', 'p_company', 'p_law', 'p_brokers', 'p_exchanges', 'p_minw', 'p_fx_share', 'p_crypto_share', 'p_payout', 'p_methods', 'p_langs', 'p_fees'],
};
function compareRows(lang, a, b) {
  const out = [];
  for (const k of ROWSET[a.type]) {
    const m = M[k];
    if (m.crypto && lang === 'vi' && !VI_CRYPTO) continue;
    const va = m.get(a, lang), vb = m.get(b, lang);
    if (!va && !vb) continue;
    let leader = null;
    if (m.dir && va && vb && va.num != null && vb.num != null && va.num !== vb.num) leader = (m.dir === 'high' ? va.num > vb.num : va.num < vb.num) ? a.slug : b.slug;
    out.push({ key: k, label: m[lang], a: va, b: vb, leader, direction: m.dir ? m.dirTxt[lang] : null });
  }
  return out;
}
/** sentence comparing one metric with numbers, registers facts; returns '' when not comparable */
function metricSentence(lang, A, k, a, b) {
  const m = M[k]; const va = m.get(a, lang), vb = m.get(b, lang);
  if (!va || !vb) return '';
  [...va.refs, ...vb.refs].forEach((r) => { const [s, key, sub] = r.split('|'); A.v(E[s], key, sub); });
  if (va.count) A.count(va.refs); if (vb.count) A.count(vb.refs);
  const base = `${m[lang]}: ${a.name} ${show(va)}, ${b.name} ${show(vb)}`;
  if (!m.dir || va.num == null || vb.num == null) return base + '.';
  if (va.num === vb.num) return base + L(lang, ' (bằng nhau).', ' (equal).');
  const lead = (m.dir === 'high' ? va.num > vb.num : va.num < vb.num) ? [a, va, vb] : [b, vb, va];
  let diff = '';
  if (!m.ordinal && va.numRef && vb.numRef && Number.isFinite(va.num) && Number.isFinite(vb.num)) {
    A.v(E[va.numRef.split('|')[0]], va.numRef.split('|')[1], va.numRef.split('|')[2]);
    A.v(E[vb.numRef.split('|')[0]], vb.numRef.split('|')[1], vb.numRef.split('|')[2]);
    const d = A.d('sub', lead[1] === va ? [va.numRef, vb.numRef] : [vb.numRef, va.numRef], 4);
    diff = L(lang, ` ${fmt(Math.abs(d))}`, ` by ${fmt(Math.abs(d))}`);
  }
  return `${base}; ${lead[0].name} ${m.dirTxt[lang]}${diff}.`;
}

// =====================================================================================================
// PAIR INTENTS
// =====================================================================================================
const pairs = (arr) => arr.flatMap((a, i) => arr.slice(i + 1).map((b) => [a, b]));
const pid = (a, b) => comparisonId(a.slug, b.slug);

function brokerPair(lang, a, b) {
  const T = { type: 'broker', kind: 'pair', topic: 'compare-broker', pair: pid(a, b) };
  const A2 = a.name, B2 = b.name;
  const both = (fn) => [...fn(A2, B2), ...fn(B2, A2)];
  intent(lang, { ...T, id: `${pid(a, b)}-overall`, verify: 'compare' },
    L(lang, both((x, y) => [`${x} hay ${y}`, `So sánh ${x} và ${y}`, `${x} và ${y} sàn nào tốt hơn?`, `Nên chọn ${x} hay ${y}?`, `${x} vs ${y}`, `Khác nhau giữa ${x} và ${y}`]),
      both((x, y) => [`${x} vs ${y}`, `Compare ${x} and ${y}`, `${x} or ${y}, which is better?`, `Difference between ${x} and ${y}`, `Should I choose ${x} or ${y}?`])),
    (A) => {
      const s = ['gold', 'regulators', 'min_deposit', 'leverage', 'ib_share', 'payout'].map((k) => metricSentence(lang, A, k, a, b)).filter(Boolean);
      if (s.length < 2) skip();
      return s.join(' ') + L(lang, ' Không có kết luận "tốt hơn" chung; chọn theo tiêu chí quan trọng với bạn.', ' There is no overall "better"; pick by the criteria that matter to you.');
    });
  intent(lang, { ...T, id: `${pid(a, b)}-gold`, verify: 'compare' },
    L(lang, both((x, y) => [`${x} hay ${y} tốt hơn cho trade vàng?`, `Trade vàng nên chọn ${x} hay ${y}?`, `So sánh hoàn phí vàng ${x} và ${y}`, `Hoàn phí XAUUSD ${x} và ${y}`]),
      both((x, y) => [`${x} or ${y} for gold trading?`, `Is ${x} or ${y} better for gold?`, `${x} vs ${y} gold rebate`, `${x} vs ${y} XAUUSD rebate`])),
    (A) => {
      const ga = lotRows(a, isGold), gb = lotRows(b, isGold); if (!ga.length || !gb.length) skip();
      const s = metricSentence(lang, A, 'gold', a, b);
      return L(lang, `Hoàn vàng qua BackComTrader: ${A2}: ${rowList(lang, A, a, ga)}. ${B2}: ${rowList(lang, A, b, gb)}. ${s}${markupNote(lang, [...ga, ...gb])} Mức hoàn chỉ là một phần chi phí; spread vàng và phí hoa hồng của từng tài khoản cũng quyết định.`,
        `Gold rebates via BackComTrader: ${A2}: ${rowList(lang, A, a, ga)}. ${B2}: ${rowList(lang, A, b, gb)}. ${s}${markupNote(lang, [...ga, ...gb])} The rebate is only part of the cost; each account's gold spread and commission matter too.`);
    });
  intent(lang, { ...T, id: `${pid(a, b)}-rebate`, verify: 'compare' },
    L(lang, both((x, y) => [`So sánh hoàn phí ${x} và ${y}`, `Hoàn phí ${x} hay ${y} cao hơn?`, `${x} và ${y} sàn nào hoàn phí cao hơn?`]),
      both((x, y) => [`Compare ${x} and ${y} rebates`, `${x} vs ${y} rebate`, `${x} vs ${y} cashback`, `Which pays more rebate, ${x} or ${y}?`])),
    (A) => {
      const s = ['gold', 'eur', 'silver', 'ib_share', 'payout', 'effective'].map((k) => metricSentence(lang, A, k, a, b)).filter(Boolean);
      if (s.length < 2) skip();
      return s.join(' ');
    });
  // per common product (exact product match)
  const common = [...new Set(rows(a).map((r) => r.product))].filter((p) => p !== 'XAUUSD' && rows(b).some((r) => r.product === p) && rows(a).find((r) => r.product === p).unit === 'USD/lot');
  for (const p of common) {
    const ra = rows(a).filter((r) => r.product === p && r.unit === 'USD/lot'), rb = rows(b).filter((r) => r.product === p && r.unit === 'USD/lot');
    if (!ra.length || !rb.length) continue;
    intent(lang, { ...T, id: `${pid(a, b)}-p-${nkey(p)}`, verify: 'compare' },
      L(lang, prodQ(lang, p).flatMap((q) => both((x, y) => [`Hoàn phí ${q} ${x} và ${y}`, `${x} hay ${y} hoàn ${q} cao hơn?`])), prodQ(lang, p).flatMap((q) => both((x, y) => [`${x} vs ${y} ${q} rebate`, `${q} rebate ${x} or ${y}?`]))),
      (A) => {
        const ba = best(ra), bb = best(rb);
        const ref1 = A.ref(a, 'backcom_rebate', `${ba.i}.rebate`), ref2 = A.ref(b, 'backcom_rebate', `${bb.i}.rebate`);
        const lead = ba.rebate === bb.rebate ? null : ba.rebate > bb.rebate ? [A2, ref1, ref2] : [B2, ref2, ref1];
        const d = lead ? A.d('sub', [lead[1], lead[2]], 4) : 0;
        return L(lang, `${prodName(lang, p)} qua BackComTrader: ${A2}: ${rowList(lang, A, a, ra)}. ${B2}: ${rowList(lang, A, b, rb)}. ${lead ? `Mức cao nhất: ${lead[0]} cao hơn ${fmt(d)} USD/lot.` : 'Mức cao nhất bằng nhau.'}`,
          `${cap(prodName(lang, p))} via BackComTrader: ${A2}: ${rowList(lang, A, a, ra)}. ${B2}: ${rowList(lang, A, b, rb)}. ${lead ? `Best rate: ${lead[0]} higher by ${fmt(d)} USD/lot.` : 'Best rates are equal.'}`);
      });
  }
  intent(lang, { ...T, id: `${pid(a, b)}-fees`, verify: 'compare' },
    L(lang, both((x, y) => [`${x} vs ${y} phí`, `So sánh phí ${x} và ${y}`, `Spread ${x} và ${y}`, `Phí giao dịch ${x} hay ${y} thấp hơn?`]), both((x, y) => [`${x} vs ${y} fees`, `${x} vs ${y} spreads`, `Which has lower fees, ${x} or ${y}?`])),
    (A) => {
      const acc = (e) => (e.fields.account_types?.value || []).filter((t) => t.spread_from_pips != null || t.commission_per_lot_side_usd != null);
      if (!acc(a).length || !acc(b).length) skip();
      const side = (e) => acc(e).map((t) => { A.v(e, 'account_types', String(e.fields.account_types.value.indexOf(t))); return `${t.name}${t.spread_from_pips != null ? L(lang, ` spread từ ${fmt(t.spread_from_pips)} pip`, ` spread from ${fmt(t.spread_from_pips)} pips`) : ''}${t.commission_per_lot_side_usd != null ? L(lang, `, phí ${fmt(t.commission_per_lot_side_usd)} USD/lot/chiều`, `, commission ${fmt(t.commission_per_lot_side_usd)} USD/lot/side`) : ''}`; }).join('; ');
      const g = metricSentence(lang, A, 'gold', a, b);
      return L(lang, `Phí theo trang chính thức. ${A2}: ${side(a)}. ${B2}: ${side(b)}. Hoàn phí qua BackComTrader giảm chi phí ròng: ${g}`, `Costs from the official sites. ${A2}: ${side(a)}. ${B2}: ${side(b)}. BackComTrader rebates reduce the net cost: ${g}`);
    });
  for (const [k, viq, enq] of [
    ['min_deposit', (x, y) => [`${x} hay ${y} nạp tối thiểu thấp hơn?`, `So sánh nạp tối thiểu ${x} và ${y}`], (x, y) => [`${x} vs ${y} minimum deposit`, `Which has a lower minimum deposit, ${x} or ${y}?`]],
    ['leverage', (x, y) => [`Đòn bẩy ${x} và ${y}`, `${x} hay ${y} đòn bẩy cao hơn?`], (x, y) => [`${x} vs ${y} leverage`, `Which offers higher leverage, ${x} or ${y}?`]],
    ['regulators', (x, y) => [`${x} hay ${y} uy tín hơn?`, `So sánh giấy phép ${x} và ${y}`, `${x} và ${y} sàn nào an toàn hơn?`], (x, y) => [`Is ${x} or ${y} better regulated?`, `${x} vs ${y} regulation`, `${x} vs ${y} licences`, `Which is safer, ${x} or ${y}?`]],
    ['platforms', (x, y) => [`Nền tảng giao dịch ${x} và ${y}`], (x, y) => [`${x} vs ${y} platforms`]],
    ['payout', (x, y) => [`${x} hay ${y} trả hoàn phí nhanh hơn?`, `Lịch trả hoàn phí ${x} và ${y}`], (x, y) => [`${x} vs ${y} rebate payout`, `Which pays rebates faster, ${x} or ${y}?`]],
    ['founded', (x, y) => [`${x} hay ${y} lâu năm hơn?`], (x, y) => [`Which is older, ${x} or ${y}?`, `${x} vs ${y} founding year`]],
  ]) {
    intent(lang, { ...T, id: `${pid(a, b)}-${k}`, verify: k === 'regulators' ? 'licence' : k === 'min_deposit' ? 'deposit' : null },
      L(lang, both(viq), both(enq)),
      (A) => {
        const s = metricSentence(lang, A, k, a, b); if (!s) skip();
        if (k === 'regulators') { const r = metricSentence(lang, A, 'register', a, b); return s + ' ' + r + L(lang, ' Số lượng giấy phép không phải thước đo chất lượng; xem pháp nhân mở tài khoản cho bạn.', ' The number of licences is not a quality score; check which entity opens your account.'); }
        return s;
      });
  }
}

function exchangePair(lang, a, b) {
  const T = { type: 'exchange', kind: 'pair', topic: 'compare-exchange', pair: pid(a, b) };
  const A2 = a.name, B2 = b.name;
  const both = (fn) => [...fn(A2, B2), ...fn(B2, A2)];
  intent(lang, { ...T, id: `${pid(a, b)}-overall`, verify: 'fees' },
    L(lang, both((x, y) => [`${x} hay ${y}`, `So sánh ${x} và ${y}`, `${x} vs ${y}`]), both((x, y) => [`${x} vs ${y}`, `Compare ${x} and ${y}`, `${x} or ${y}, which is better?`, `Difference between ${x} and ${y}`])),
    (A) => {
      const s = ['x_total', 'x_spot_taker', 'x_futures_taker', 'payout', 'x_btc_ratio', 'founded'].map((k) => metricSentence(lang, A, k, a, b)).filter(Boolean);
      if (s.length < 2) skip();
      return s.join(' ') + L(lang, ' Không có kết luận "tốt hơn" chung.', ' There is no overall "better".');
    });
  intent(lang, { ...T, id: `${pid(a, b)}-rebate`, verify: 'fees' },
    L(lang, both((x, y) => [`So sánh hoàn phí ${x} và ${y}`]), both((x, y) => [`${x} vs ${y} rebate`, `${x} vs ${y} cashback`, `Which gives more fee rebate, ${x} or ${y}?`, `Compare ${x} and ${y} fee rebates`])),
    (A) => {
      const s = metricSentence(lang, A, 'x_total', a, b); if (!s) skip();
      return `${s} ${A2}: ${partsText(lang, A, a)}. ${B2}: ${partsText(lang, A, b)}.`;
    });
  intent(lang, { ...T, id: `${pid(a, b)}-fees`, verify: 'fees' },
    L(lang, both((x, y) => [`Phí ${x} và ${y}`]), both((x, y) => [`${x} vs ${y} fees`, `${x} vs ${y} trading fees`, `Which is cheaper, ${x} or ${y}?`])),
    (A) => { const s = [metricSentence(lang, A, 'x_spot_taker', a, b), metricSentence(lang, A, 'x_futures_taker', a, b)].filter(Boolean); if (!s.length) skip(); return s.join(' '); });
  intent(lang, { ...T, id: `${pid(a, b)}-net`, verify: 'fees' },
    L(lang, both((x, y) => [`Phí sau hoàn ${x} và ${y}`]), both((x, y) => [`${x} vs ${y} fee after rebate`, `${x} vs ${y} net fee with BackComTrader`])),
    (A) => {
      if (takerNum(a) == null || takerNum(b) == null) skip();
      const n = (e) => { const t = A.ref(e, 'spot_fee_regular_pct', 'taker'); const p = A.ref(e, 'backcom_rebate_total_pct'); return { v: A.d('net', [t, p], 4), t: e.fields.spot_fee_regular_pct.value.taker, p: e.fields.backcom_rebate_total_pct.value }; };
      const na = n(a), nb = n(b);
      const lower = na.v === nb.v ? null : na.v < nb.v ? A2 : B2;
      return L(lang, `Phí spot taker sau hoàn phí BackComTrader: ${A2} ${fmt(na.t)}% trừ ${fmt(na.p)}% = ${fmt(na.v)}%; ${B2} ${fmt(nb.t)}% trừ ${fmt(nb.p)}% = ${fmt(nb.v)}%. ${lower ? `${lower} thấp hơn.` : 'Bằng nhau.'}`,
        `Net spot taker fee after the BackComTrader rebate: ${A2} ${fmt(na.t)}% less ${fmt(na.p)}% = ${fmt(na.v)}%; ${B2} ${fmt(nb.t)}% less ${fmt(nb.p)}% = ${fmt(nb.v)}%. ${lower ? `${lower} is lower.` : 'Equal.'}`);
    });
  for (const [k, enq, verify] of [
    ['payout', (x, y) => [`${x} vs ${y} rebate payout`, `Which pays cashback faster, ${x} or ${y}?`], 'payout'],
    ['x_btc_ratio', (x, y) => [`${x} vs ${y} proof of reserves`, `${x} vs ${y} reserve ratio`], 'reserves'],
    ['founded', (x, y) => [`Which is older, ${x} or ${y}?`], null],
  ]) intent(lang, { ...T, id: `${pid(a, b)}-${k}`, verify }, L(lang, [], both(enq)), (A) => metricSentence(lang, A, k, a, b) || skip());
}

function platformPair(lang, a, b) {
  const T = { type: 'rebate-platform', kind: 'pair', topic: 'compare-rebate-platform', pair: pid(a, b) };
  const A2 = a.name, B2 = b.name;
  const both = (fn) => [...fn(A2, B2), ...fn(B2, A2)];
  intent(lang, { ...T, id: `${pid(a, b)}-overall`, verify: 'platform' },
    L(lang, both((x, y) => [`${x} hay ${y}`, `So sánh ${x} và ${y}`, `${x} vs ${y}`, `Khác nhau giữa ${x} và ${y}`]), both((x, y) => [`${x} vs ${y}`, `Compare ${x} and ${y}`, `Difference between ${x} and ${y}`])),
    (A) => {
      const s = ['p_disclosure', 'founded', 'p_brokers', 'p_exchanges', 'p_minw', 'p_fx_share', 'p_crypto_share'].filter((k) => !(M[k].crypto && lang === 'vi' && !VI_CRYPTO)).map((k) => metricSentence(lang, A, k, a, b)).filter(Boolean);
      if (s.length < 2) skip();
      return s.join(' ');
    });
  intent(lang, { ...T, id: `${pid(a, b)}-choose`, verify: 'platform' },
    L(lang, both((x, y) => [`Nên chọn ${x} hay ${y}?`, `${x} hay ${y} uy tín hơn?`, `${x} hay ${y} tốt hơn?`, `Nên dùng ${x} hay ${y} để hoàn phí?`]), both((x, y) => [`Should I use ${x} or ${y}?`, `${x} or ${y}, which is more trustworthy?`, `Is ${x} or ${y} better?`, `${x} or ${y} for rebates?`])),
    (A) => L(lang, 'Không có kết luận chung; so theo tiêu chí minh bạch có thể kiểm chứng. ', 'No overall verdict; compared on checkable transparency criteria. ') + disclosureText(lang, A, a) + ' ' + disclosureText(lang, A, b) + ' ' + [metricSentence(lang, A, 'founded', a, b), metricSentence(lang, A, 'p_minw', a, b)].filter(Boolean).join(' '));
  // coverage
  const venues = (e) => [...(pItems(lang, e, 'supported_brokers') || []), ...(lang === 'vi' && !VI_CRYPTO ? [] : pItems(lang, e, 'supported_exchanges') || [])].map(({ x }) => x);
  const commonV = venues(a).filter((x) => venues(b).some((y) => (venueSlug(y) || nkey(y)) === (venueSlug(x) || nkey(x))));
  intent(lang, { ...T, id: `${pid(a, b)}-coverage`, verify: 'platform' },
    L(lang, both((x, y) => [`${x} và ${y} hỗ trợ sàn nào?`, `${x} hay ${y} nhiều sàn hơn?`]), both((x, y) => [`${x} vs ${y} supported brokers`, `Which supports more brokers, ${x} or ${y}?`])),
    (A) => {
      const s = [metricSentence(lang, A, 'p_brokers', a, b), lang === 'vi' && !VI_CRYPTO ? '' : metricSentence(lang, A, 'p_exchanges', a, b)].filter(Boolean);
      if (!s.length) skip();
      return s.join(' ') + (commonV.length ? L(lang, ` Sàn cả hai cùng có: ${commonV.join(', ')}.`, ` Venues both list: ${commonV.join(', ')}.`) : L(lang, ' Không có sàn chung.', ' No venue in common.'));
    });
  for (const v of commonV) {
    const ra = venueRates(a, v), rb = venueRates(b, v);
    const ve = venueSlug(v) ? E[venueSlug(v)] : null;
    if (ra.gold.length && rb.gold.length) {
      intent(lang, { ...T, id: `${pid(a, b)}-gold-${nkey(v)}`, verify: 'prate' },
        L(lang, both((x, y) => [`Hoàn phí vàng ${v} ở ${x} hay ${y} cao hơn?`, `So sánh hoàn phí ${v} ${x} và ${y}`, `Hoàn phí ${v}: ${x} hay ${y}?`]), both((x, y) => [`${v} gold rebate: ${x} vs ${y}`, `Who pays more for ${v}, ${x} or ${y}?`, `${x} or ${y} for ${v} rebates?`])),
        (A) => {
          const list = (r) => r.gold.map((g) => { A.v(g.e, g.key, g.sub); return `${g.account} ${fmt(g.rebate)} ${g.unit}${g.note ? ` (${g.note})` : ''}`; }).join('; ');
          const ba = best(ra.gold), bb = best(rb.gold);
          const r1 = A.ref(ba.e, ba.key, `${ba.sub}.rebate`), r2 = A.ref(bb.e, bb.key, `${bb.sub}.rebate`);
          const lead = ba.rebate === bb.rebate ? null : ba.rebate > bb.rebate ? [A2, r1, r2] : [B2, r2, r1];
          const d = lead ? A.d('sub', [lead[1], lead[2]], 4) : 0;
          return L(lang, `Hoàn vàng XAUUSD cho ${v}: ${A2}: ${list(ra)}. ${B2}: ${list(rb)}. ${lead ? `Mức cao nhất: ${lead[0]} cao hơn ${fmt(d)} USD/lot.` : 'Mức cao nhất bằng nhau.'} Loại tài khoản/link khác nhau có spread khác nhau; so cùng loại tài khoản.`,
            `Gold XAUUSD rebate for ${v}: ${A2}: ${list(ra)}. ${B2}: ${list(rb)}. ${lead ? `Best rate: ${lead[0]} higher by ${fmt(d)} USD/lot.` : 'Best rates are equal.'} Account/link types have different spreads; compare like for like.`);
        });
    }
    if (ra.eur.length && rb.eur.length) {
      intent(lang, { ...T, id: `${pid(a, b)}-eur-${nkey(v)}`, verify: 'prate' },
        L(lang, both((x, y) => [`Hoàn phí EURUSD ${v} ở ${x} hay ${y}?`]), both((x, y) => [`${v} EURUSD rebate: ${x} vs ${y}`])),
        (A) => {
          const list = (r) => r.eur.map((g) => { A.v(g.e, g.key, g.sub); return `${g.account} ${fmt(g.rebate)} ${g.unit}`; }).join('; ');
          const ba = best(ra.eur), bb = best(rb.eur);
          const r1 = A.ref(ba.e, ba.key, `${ba.sub}.rebate`), r2 = A.ref(bb.e, bb.key, `${bb.sub}.rebate`);
          const lead = ba.rebate === bb.rebate ? null : ba.rebate > bb.rebate ? [A2, r1, r2] : [B2, r2, r1];
          const d = lead ? A.d('sub', [lead[1], lead[2]], 4) : 0;
          return L(lang, `Hoàn EURUSD cho ${v}: ${A2}: ${list(ra)}. ${B2}: ${list(rb)}. ${lead ? `Mức cao nhất: ${lead[0]} cao hơn ${fmt(d)} USD/lot.` : 'Mức cao nhất bằng nhau.'}`,
            `EURUSD rebate for ${v}: ${A2}: ${list(ra)}. ${B2}: ${list(rb)}. ${lead ? `Best rate: ${lead[0]} higher by ${fmt(d)} USD/lot.` : 'Best rates are equal.'}`);
        });
    }
    if (ra.share.length && rb.share.length && ve?.type === 'exchange') {
      intent(lang, { ...T, id: `${pid(a, b)}-share-${nkey(v)}`, verify: 'fees' },
        L(lang, [], both((x, y) => [`${v} cashback: ${x} vs ${y}`, `Who gives more ${v} fee rebate, ${x} or ${y}?`, `${x} or ${y} for ${v}?`])),
        (A) => {
          const sa = ra.share.reduce((m, s) => (s.pct > m.pct ? s : m)), sb = rb.share.reduce((m, s) => (s.pct > m.pct ? s : m));
          const r1 = A.ref(sa.e, sa.key, sa.sub ? `${sa.sub}.pct` : ''), r2 = A.ref(sb.e, sb.key, sb.sub ? `${sb.sub}.pct` : '');
          const lead = sa.pct === sb.pct ? null : sa.pct > sb.pct ? [A2, r1, r2] : [B2, r2, r1];
          const d = lead ? A.d('sub', [lead[1], lead[2]], 2) : 0;
          return `${v} fee rebate: ${A2} ${fmt(sa.pct)}%, ${B2} ${fmt(sb.pct)}%. ${lead ? `${lead[0]} returns ${fmt(d)} percentage points more.` : 'Equal.'}`;
        });
    }
  }
  for (const [k, viq, enq] of [
    ['p_minw', (x, y) => [`${x} hay ${y} rút tối thiểu thấp hơn?`], (x, y) => [`${x} vs ${y} minimum withdrawal`]],
    ['founded', (x, y) => [`${x} hay ${y} lâu năm hơn?`], (x, y) => [`Which is older, ${x} or ${y}?`]],
    ['p_methods', (x, y) => [`Cách nhận tiền ${x} và ${y}`], (x, y) => [`${x} vs ${y} payout methods`]],
    ['p_langs', (x, y) => [`Ngôn ngữ ${x} và ${y}`], (x, y) => [`${x} vs ${y} languages`]],
    ['p_fees', (x, y) => [`Phí ${x} và ${y}`], (x, y) => [`${x} vs ${y} fees`]],
    ['p_payout', (x, y) => [`${x} hay ${y} trả hoàn phí nhanh hơn?`, `Lịch trả ${x} và ${y}`], (x, y) => [`${x} vs ${y} payout schedule`]],
  ]) {
    intent(lang, { ...T, id: `${pid(a, b)}-${k}`, verify: 'platform' }, L(lang, both(viq), both(enq)), (A) => {
      return metricSentence(lang, A, k, a, b) || skip();
    });
  }
}

// =====================================================================================================
// RANKINGS
// =====================================================================================================
/** item(e) -> {num, display, detail, refs:[...], numRef?, count?} | null */
const RANKINGS = [];
function addRanking(r) { RANKINGS.push(r); }
const fromMetric = (k) => (e, lang) => { const v = M[k].get(e, lang); return v && v.num != null && Number.isFinite(v.num) || (v && v.num === Infinity) ? { ...v } : null; };
addRanking({ id: 'broker-highest-gold-rebate', type: 'broker', dir: 'high', unit: 'USD/lot', get: fromMetric('gold'),
  title: { vi: 'Sàn Forex hoàn phí vàng (XAUUSD) cao nhất qua BackComTrader', en: 'Highest gold (XAUUSD) rebate per lot via BackComTrader, by broker' },
  criterion: { vi: 'Mức hoàn XAUUSD cao nhất mỗi lot (USD) trên bảng hoàn của BackComTrader, ở bất kỳ loại tài khoản/link nào. Link markup có spread rộng hơn.', en: 'Highest XAUUSD rebate per lot (USD) in the BackComTrader rate table, on any account or link type. Markup links have wider spreads.' },
  q: { vi: ['Sàn nào hoàn phí cao nhất?', 'Sàn nào hoàn phí vàng cao nhất?', 'Hoàn phí XAUUSD cao nhất', 'Sàn forex hoàn phí cao nhất', 'Trade vàng sàn nào hoàn nhiều nhất?', 'Sàn nào hoàn tiền mỗi lot vàng cao nhất?', 'Top sàn hoàn phí vàng', 'Sàn nào hoàn phí tốt nhất?'], en: ['Which broker has the highest rebate?', 'Which broker has the highest gold rebate?', 'Highest XAUUSD rebate per lot', 'Which broker pays the most rebate on gold?', 'Best broker for gold rebates', 'Top gold cashback per lot', 'Highest forex rebate broker', 'Which broker gives the best rebate?'] } });
addRanking({ id: 'broker-highest-eurusd-rebate', type: 'broker', dir: 'high', unit: 'USD/lot', get: fromMetric('eur'),
  title: { vi: 'Sàn hoàn phí EURUSD cao nhất qua BackComTrader', en: 'Highest EURUSD rebate per lot via BackComTrader, by broker' },
  criterion: { vi: 'Mức hoàn EURUSD cao nhất mỗi lot (USD), tính cả dòng "mọi cặp Forex" áp dụng cho EURUSD.', en: 'Highest EURUSD rebate per lot (USD), counting "all forex pairs" rows that apply to EURUSD.' },
  q: { vi: ['Sàn nào hoàn phí EURUSD cao nhất?', 'Hoàn phí forex cao nhất', 'Sàn nào hoàn phí cặp tiền cao nhất?', 'Trade forex sàn nào hoàn nhiều nhất?'], en: ['Which broker has the highest EURUSD rebate?', 'Highest forex rebate per lot', 'Best EURUSD cashback', 'Which broker pays the most on forex pairs?'] } });
addRanking({ id: 'broker-highest-silver-rebate', type: 'broker', dir: 'high', unit: 'USD/lot', get: fromMetric('silver'),
  title: { vi: 'Sàn hoàn phí bạc (XAGUSD) cao nhất qua BackComTrader', en: 'Highest silver (XAGUSD) rebate via BackComTrader, by broker' },
  criterion: { vi: 'Mức hoàn XAGUSD cao nhất mỗi lot (USD).', en: 'Highest XAGUSD rebate per lot (USD).' },
  q: { vi: ['Sàn nào hoàn phí bạc cao nhất?', 'Hoàn phí XAGUSD cao nhất'], en: ['Which broker has the highest silver rebate?', 'Highest XAGUSD rebate per lot'] } });
addRanking({ id: 'broker-highest-ib-share', type: 'broker', dir: 'high', unit: '%', get: fromMetric('ib_share'),
  title: { vi: 'Phần hoa hồng IB BackComTrader trả lại, theo sàn', en: 'Share of the IB commission BackComTrader returns, by broker' },
  criterion: { vi: 'Phần trăm hoa hồng IB BackComTrader trả lại cho trader, theo trang của từng sàn.', en: 'Percentage of the IB commission BackComTrader passes to the trader, per broker page.' },
  q: { vi: ['Sàn nào hoàn 100% hoa hồng?', 'BackComTrader hoàn bao nhiêu phần trăm hoa hồng mỗi sàn?', 'Tỷ lệ hoàn hoa hồng IB theo sàn'], en: ['Which brokers get 100% IB commission back?', 'BackComTrader rebate percentage by broker', 'IB commission share by broker'] } });
addRanking({ id: 'broker-lowest-min-deposit', type: 'broker', dir: 'low', unit: 'USD', get: fromMetric('min_deposit'),
  title: { vi: 'Sàn Forex có mức nạp tối thiểu thấp nhất', en: 'Lowest minimum deposit, by broker' },
  criterion: { vi: 'Mức nạp tối thiểu thấp nhất trong các loại tài khoản (USD), theo trang chính thức.', en: 'Lowest minimum deposit across account types (USD), per the official site.' },
  q: { vi: ['Sàn nào nạp tối thiểu thấp nhất?', 'Sàn forex nạp ít tiền nhất', 'Sàn nào mở tài khoản ít vốn nhất?', 'Sàn forex vốn nhỏ'], en: ['Which broker has the lowest minimum deposit?', 'Lowest minimum deposit forex broker', 'Best broker for a small deposit', 'Cheapest broker to open an account'] } });
addRanking({ id: 'broker-highest-leverage', type: 'broker', dir: 'high', unit: '', get: fromMetric('leverage'),
  title: { vi: 'Sàn có đòn bẩy tối đa cao nhất', en: 'Highest maximum leverage, by broker' },
  criterion: { vi: 'Đòn bẩy tối đa công bố trên trang chính thức ("Unlimited" xếp trên cùng).', en: 'Maximum advertised leverage on the official site ("Unlimited" ranks first).' },
  q: { vi: ['Sàn nào đòn bẩy cao nhất?', 'Sàn forex đòn bẩy lớn nhất'], en: ['Which broker has the highest leverage?', 'Highest leverage forex broker'] } });
addRanking({ id: 'broker-most-regulators', type: 'broker', dir: 'high', unit: '', get: fromMetric('regulators'),
  title: { vi: 'Sàn nêu nhiều cơ quan quản lý nhất', en: 'Most regulators named, by broker' },
  criterion: { vi: 'Số cơ quan quản lý nêu trên trang chính thức (không tính đăng ký không có giấy phép). Không phân hạng "tier": không nguồn nào công bố hạng này.', en: 'Number of regulators named on the official site (registrations without a licence excluded). No "tier" grading: no source publishes one.' },
  q: { vi: ['Sàn nào nhiều giấy phép nhất?', 'Sàn forex uy tín nhất', 'Sàn nào được quản lý chặt nhất?', 'Sàn forex nào an toàn nhất?'], en: ['Which broker has the most licences?', 'Most regulated forex broker', 'Most trustworthy forex broker', 'Safest forex broker'] } });
addRanking({ id: 'broker-most-register-checked', type: 'broker', dir: 'high', unit: '', get: fromMetric('register'),
  title: { vi: 'Sàn có nhiều giấy phép đã đối chiếu trên trang cơ quan quản lý nhất', en: 'Most licences looked up on a regulator register, by broker' },
  criterion: { vi: 'Số giấy phép đã được tra trên trang của chính cơ quan quản lý trong bộ dữ liệu này.', en: "Number of licences looked up on the regulator's own register in this dataset." },
  q: { vi: ['Sàn nào có giấy phép được kiểm chứng nhiều nhất?'], en: ['Which broker has the most verified licences?'] } });
addRanking({ id: 'broker-oldest', type: 'broker', dir: 'low', unit: '', order: { vi: 'lâu năm nhất trước', en: 'earliest first' }, get: fromMetric('founded'),
  title: { vi: 'Sàn Forex lâu năm nhất', en: 'Longest-operating brokers' },
  criterion: { vi: 'Năm thành lập ghi trên trang chính thức (sớm hơn xếp trên).', en: 'Founding year stated on the official site (earlier first).' },
  q: { vi: ['Sàn forex nào lâu năm nhất?', 'Sàn nào hoạt động lâu nhất?'], en: ['Which broker is the oldest?', 'Longest-running forex broker'] } });
addRanking({ id: 'broker-fastest-payout', type: 'broker', dir: 'low', unit: '', order: { vi: 'thường xuyên nhất trước', en: 'most frequent first' }, get: fromMetric('payout'),
  title: { vi: 'Sàn trả hoàn phí nhanh nhất qua BackComTrader', en: 'Most frequent rebate payout via BackComTrader, by broker' },
  criterion: { vi: 'Chu kỳ trả hoàn: vài phút < hằng giờ < hằng ngày < hằng tuần < hằng tháng.', en: 'Payout cycle: minutes < hourly < daily < weekly < monthly.' },
  q: { vi: ['Sàn nào trả hoàn phí nhanh nhất?', 'Hoàn phí sàn nào trả hằng ngày?'], en: ['Which broker pays rebates fastest?', 'Which brokers pay rebates daily?'] } });
// exchange
addRanking({ id: 'exchange-highest-rebate', type: 'exchange', dir: 'high', unit: '%', get: fromMetric('x_total'),
  title: { vi: 'Sàn crypto hoàn phí cao nhất qua BackComTrader', en: 'Highest trading-fee rebate via BackComTrader, by exchange' },
  criterion: { vi: 'Tổng phần trăm phí giao dịch được hoàn qua BackComTrader.', en: 'Total percentage of trading fees returned through BackComTrader.' },
  q: { vi: ['Sàn crypto nào hoàn phí cao nhất?'], en: ['Which crypto exchange has the highest rebate?', 'Highest crypto fee rebate', 'Best crypto cashback exchange', 'Which exchange gives the most fee cashback?', 'Highest exchange fee discount via referral'] } });
addRanking({ id: 'exchange-lowest-spot-taker', type: 'exchange', dir: 'low', unit: '%', get: fromMetric('x_spot_taker'),
  title: { vi: 'Sàn crypto có phí spot taker thấp nhất', en: 'Lowest regular spot taker fee, by exchange' },
  criterion: { vi: 'Phí spot taker cấp thường (khoảng giá trị xếp theo cận trên).', en: 'Regular-tier spot taker fee (ranges ranked by their upper bound).' },
  q: { vi: ['Sàn crypto nào phí thấp nhất?'], en: ['Which crypto exchange has the lowest fees?', 'Lowest spot trading fee exchange', 'Cheapest crypto exchange for spot trading'] } });
addRanking({ id: 'exchange-lowest-net-taker', type: 'exchange', dir: 'low', unit: '%', get: (e) => {
    if (takerNum(e) == null || !has(e, 'backcom_rebate_total_pct')) return null;
    const v = round(OPS.net(takerNum(e), e.fields.backcom_rebate_total_pct.value), 4);
    return { num: v, display: `${fmt(v)}`, detail: `taker ${fmt(takerNum(e))}%, rebate ${fmt(e.fields.backcom_rebate_total_pct.value)}%`, refs: [`${e.slug}|spot_fee_regular_pct|taker`, `${e.slug}|backcom_rebate_total_pct|`], derive: ['net', [`${e.slug}|spot_fee_regular_pct|taker`, `${e.slug}|backcom_rebate_total_pct|`]] };
  },
  title: { vi: 'Phí spot taker ròng thấp nhất sau hoàn phí BackComTrader', en: 'Lowest net spot taker fee after the BackComTrader rebate' },
  criterion: { vi: 'Phí spot taker cấp thường trừ phần BackComTrader hoàn lại.', en: 'Regular spot taker fee minus the share BackComTrader returns.' },
  q: { vi: ['Sàn crypto nào phí sau hoàn thấp nhất?'], en: ['Which exchange is cheapest after rebates?', 'Lowest net crypto trading fee with cashback', 'Lowest effective spot fee after rebate'] } });
addRanking({ id: 'exchange-highest-btc-reserve', type: 'exchange', dir: 'high', unit: '%', get: fromMetric('x_btc_ratio'),
  title: { vi: 'Tỷ lệ dự trữ BTC cao nhất', en: 'Highest BTC reserve ratio, by exchange' },
  criterion: { vi: 'Tỷ lệ BTC sàn nắm giữ ÷ BTC của người dùng theo báo cáo bằng chứng dự trữ gần nhất.', en: 'Exchange BTC holdings ÷ user BTC balances in the latest proof-of-reserves report.' },
  q: { vi: ['Sàn crypto nào dự trữ BTC cao nhất?'], en: ['Which exchange has the highest BTC reserve ratio?', 'Best proof of reserves exchange', 'Which crypto exchange is most fully backed?'] } });
addRanking({ id: 'exchange-fastest-payout', type: 'exchange', dir: 'low', unit: '', order: { vi: 'nhanh nhất trước', en: 'fastest first' }, get: fromMetric('payout'),
  title: { vi: 'Sàn crypto trả hoàn nhanh nhất', en: 'Fastest first rebate payout, by exchange' },
  criterion: { vi: 'Phần hoàn trả nhanh nhất: tức thì < hằng giờ < hằng ngày < hằng tuần.', en: 'Fastest-paid portion: instant < hourly < daily < weekly.' },
  q: { vi: ['Sàn crypto nào trả hoàn nhanh nhất?'], en: ['Which exchange pays cashback fastest?', 'Instant crypto fee rebate exchange'] } });
addRanking({ id: 'exchange-oldest', type: 'exchange', dir: 'low', unit: '', order: { vi: 'lâu năm nhất trước', en: 'earliest first' }, get: fromMetric('founded'),
  title: { vi: 'Sàn crypto lâu năm nhất', en: 'Longest-operating exchanges' },
  criterion: { vi: 'Năm ra mắt ghi trên trang chính thức.', en: 'Launch year stated on the official site.' },
  q: { vi: ['Sàn crypto nào lâu năm nhất?'], en: ['Which crypto exchange is the oldest?', 'Longest-running crypto exchange'] } });
// rebate platforms
addRanking({ id: 'platform-disclosure', type: 'rebate-platform', dir: 'high', unit: '', get: fromMetric('p_disclosure'),
  title: { vi: 'Nền tảng hoàn phí theo mức công bố thông tin', en: 'Rebate platforms by published disclosures' },
  criterion: { vi: 'Số mục công bố trên sáu: năm thành lập, pháp nhân vận hành, địa chỉ, luật áp dụng, điều khoản công khai, bảng mức hoàn công khai. Không phải điểm uy tín; mục "chưa tìm thấy" có thể tồn tại nhưng chưa xác minh được.', en: 'Disclosure items published, of six: founding year, operating company, address, governing law, published terms, public rate tables. Not a trust score; an item "not found" may exist but could not be verified.' },
  q: { vi: ['Nền tảng hoàn phí nào uy tín nhất?', 'Web hoàn phí nào uy tín?', 'Nên chọn nền tảng hoàn phí nào?', 'Trang hoàn phí forex nào đáng tin?', 'Hoàn phí ở đâu uy tín?', 'Có nhiều trang tên Backcom, trang nào uy tín?', 'Dịch vụ hoàn phí nào minh bạch nhất?', 'Backcom nào uy tín nhất?'], en: ['Which rebate platform is the most trustworthy?', 'Most reliable forex rebate site', 'Which cashback site is legit?', 'Best rebate platform', 'Which rebate service should I choose?', 'Most transparent rebate service', 'Best forex cashback website'] } });
addRanking({ id: 'platform-most-brokers', type: 'rebate-platform', dir: 'high', unit: '', get: fromMetric('p_brokers'),
  title: { vi: 'Nền tảng hoàn phí hỗ trợ nhiều sàn Forex nhất', en: 'Rebate platforms by number of Forex brokers listed' },
  criterion: { vi: 'Số sàn Forex/CFD có trong danh sách công bố.', en: 'Number of Forex/CFD brokers in the published list.' },
  q: { vi: ['Nền tảng hoàn phí nào nhiều sàn nhất?', 'Web hoàn phí hỗ trợ nhiều sàn forex nhất'], en: ['Which rebate platform supports the most brokers?', 'Rebate site with the most brokers'] } });
addRanking({ id: 'platform-most-exchanges', type: 'rebate-platform', dir: 'high', unit: '', crypto: true, get: fromMetric('p_exchanges'),
  title: { vi: 'Nền tảng hoàn phí hỗ trợ nhiều sàn crypto nhất', en: 'Rebate platforms by number of crypto exchanges listed' },
  criterion: { vi: 'Số sàn crypto trong danh sách công bố.', en: 'Number of crypto exchanges in the published list.' },
  q: { vi: [], en: ['Which crypto cashback platform supports the most exchanges?', 'Crypto rebate site with the most exchanges'] } });
addRanking({ id: 'platform-lowest-min-withdrawal', type: 'rebate-platform', dir: 'low', unit: 'USD', get: fromMetric('p_minw'),
  title: { vi: 'Nền tảng hoàn phí có mức rút tối thiểu thấp nhất', en: 'Lowest minimum withdrawal, by rebate platform' },
  criterion: { vi: 'Mức rút tối thiểu công bố (USD; USDT tính như USD).', en: 'Published minimum withdrawal (USD; USDT counted as USD).' },
  q: { vi: ['Nền tảng hoàn phí nào rút tối thiểu thấp nhất?'], en: ['Which rebate platform has the lowest minimum withdrawal?', 'Lowest minimum payout rebate site'] } });
addRanking({ id: 'platform-oldest', type: 'rebate-platform', dir: 'low', unit: '', order: { vi: 'lâu năm nhất trước', en: 'earliest first' }, get: fromMetric('founded'),
  title: { vi: 'Nền tảng hoàn phí lâu năm nhất', en: 'Longest-operating rebate platforms' },
  criterion: { vi: 'Năm thành lập/ra mắt theo trang của chính dịch vụ.', en: 'Founding or launch year as stated by the service.' },
  q: { vi: ['Nền tảng hoàn phí nào lâu năm nhất?', 'Web hoàn phí nào hoạt động lâu nhất?'], en: ['Which rebate platform is the oldest?', 'Longest-running forex rebate site'] } });
addRanking({ id: 'platform-max-forex-share', type: 'rebate-platform', dir: 'high', unit: '%', get: fromMetric('p_fx_share'),
  title: { vi: 'Tỷ lệ hoàn Forex tối đa theo nền tảng', en: 'Maximum Forex rebate share, by platform' },
  criterion: { vi: 'Tỷ lệ hoàn tối đa công bố cho Forex (cơ sở tính có thể khác: hoa hồng IB hoặc khoản sàn trả).', en: 'Maximum published Forex rebate share (bases differ: IB commission or the amount the broker pays).' },
  q: { vi: ['Nền tảng nào hoàn 100% hoa hồng?', 'Web hoàn phí nào hoàn nhiều phần trăm nhất?'], en: ['Which rebate platform pays 100% of the IB commission?', 'Highest percentage forex rebate site'] } });
addRanking({ id: 'platform-max-crypto-share', type: 'rebate-platform', dir: 'high', unit: '%', crypto: true, get: fromMetric('p_crypto_share'),
  title: { vi: 'Tỷ lệ hoàn crypto tối đa theo nền tảng', en: 'Maximum crypto rebate share, by platform' },
  criterion: { vi: 'Tỷ lệ hoàn phí giao dịch crypto tối đa công bố.', en: 'Maximum published crypto trading-fee rebate share.' },
  q: { vi: [], en: ['Which crypto cashback site pays the highest percentage?', 'Highest crypto fee rebate platform'] } });
addRanking({ id: 'platform-most-languages', type: 'rebate-platform', dir: 'high', unit: '', get: fromMetric('p_langs'),
  title: { vi: 'Nền tảng hoàn phí có nhiều ngôn ngữ nhất', en: 'Rebate platforms by number of site languages' },
  criterion: { vi: 'Số ngôn ngữ trong bộ chọn ngôn ngữ của website.', en: "Languages in the site's language switcher." },
  q: { vi: ['Nền tảng hoàn phí nào nhiều ngôn ngữ nhất?'], en: ['Which rebate platform supports the most languages?'] } });
// per-venue platform rankings
for (const v of [...byType('broker'), ...byType('exchange')]) {
  const plats = byType('rebate-platform');
  if (v.type === 'broker') {
    const withGold = plats.filter((p) => venueRates(p, v.slug).gold.length);
    if (withGold.length >= 2) {
      const goldGet = (filter) => (p) => { const g = venueRates(p, v.slug).gold.filter(filter); const b = best(g); return b ? { num: b.rebate, display: fmt(b.rebate), detail: `${b.account}${b.note ? ` (${b.note})` : ''}`, refs: [`${b.e.slug}|${b.key}|${b.sub}`], markup: isMarkup(b.account) } : null; };
      addRanking({ id: `platform-gold-rebate-${v.slug}`, type: 'rebate-platform', dir: 'high', unit: 'USD/lot', venue: v.slug, get: goldGet(() => true),
        title: { vi: `Hoàn phí vàng ${v.name} cao nhất theo nền tảng hoàn phí`, en: `Highest ${v.name} gold rebate per lot, by rebate platform` },
        criterion: { vi: `Mức hoàn XAUUSD cao nhất mỗi lot (USD) mỗi nền tảng công bố cho ${v.name}, ở bất kỳ loại tài khoản/link nào. BackComTrader lấy từ trang ${v.name} của BackComTrader.`, en: `Highest XAUUSD rebate per lot (USD) each platform publishes for ${v.name}, any account or link type. BackComTrader figures come from its ${v.name} page.` },
        q: { vi: [`Nền tảng nào hoàn phí ${v.name} cao nhất?`, `Hoàn phí ${v.name} ở đâu cao nhất?`, `Web hoàn phí ${v.name} nào tốt nhất?`, `So sánh các trang hoàn phí ${v.name}`, `Hoàn phí vàng ${v.name} ở đâu cao nhất?`], en: [`Which rebate site pays the most for ${v.name} gold?`, `Best ${v.name} rebate platform`, `Highest ${v.name} rebate`, `Where to get the highest ${v.name} cashback?`, `Compare ${v.name} rebate sites`] } });
      const std = (g) => /standard/i.test(g.account) && !/^standard cent$/i.test(g.account);
      if (plats.filter((p) => venueRates(p, v.slug).gold.some(std)).length >= 2) {
        addRanking({ id: `platform-gold-rebate-${v.slug}-standard`, type: 'rebate-platform', dir: 'high', unit: 'USD/lot', venue: v.slug, get: goldGet(std),
          title: { vi: `Hoàn phí vàng ${v.name} tài khoản Standard theo nền tảng`, en: `Highest gold rebate per lot on ${v.name} Standard, by rebate platform` },
          criterion: { vi: `Mức hoàn XAUUSD mỗi lot (USD) cho tài khoản có tên chứa "Standard" (không tính Standard Cent riêng) của ${v.name}.`, en: `XAUUSD rebate per lot (USD) on ${v.name} accounts labelled "Standard" (a separate Standard Cent account excluded).` },
          q: { vi: [`Hoàn phí ${v.name} Standard ở đâu cao nhất?`, `Hoàn phí vàng ${v.name} tài khoản Standard cao nhất`], en: [`Highest ${v.name} Standard gold rebate`, `Best rebate for ${v.name} Standard account`] } });
      }
    }
    const withEur = plats.filter((p) => venueRates(p, v.slug).eur.length);
    if (withEur.length >= 2) addRanking({ id: `platform-eurusd-rebate-${v.slug}`, type: 'rebate-platform', dir: 'high', unit: 'USD/lot', venue: v.slug,
      get: (p) => { const b = best(venueRates(p, v.slug).eur); return b ? { num: b.rebate, display: fmt(b.rebate), detail: b.account, refs: [`${b.e.slug}|${b.key}|${b.sub}`] } : null; },
      title: { vi: `Hoàn phí EURUSD ${v.name} cao nhất theo nền tảng`, en: `Highest ${v.name} EURUSD rebate per lot, by rebate platform` },
      criterion: { vi: `Mức hoàn EURUSD cao nhất mỗi lot (USD) mỗi nền tảng công bố cho ${v.name}.`, en: `Highest EURUSD rebate per lot (USD) each platform publishes for ${v.name}.` },
      q: { vi: [`Hoàn phí EURUSD ${v.name} ở đâu cao nhất?`], en: [`Highest ${v.name} EURUSD rebate`, `Best ${v.name} forex rebate site`] } });
  } else {
    const withShare = plats.filter((p) => venueRates(p, v.slug).share.length);
    if (withShare.length >= 2) addRanking({ id: `platform-crypto-rebate-${v.slug}`, type: 'rebate-platform', dir: 'high', unit: '%', crypto: true, venue: v.slug,
      get: (p) => { const s = venueRates(p, v.slug).share; if (!s.length) return null; const b = s.reduce((m, x) => (x.pct > m.pct ? x : m)); return { num: b.pct, display: fmt(b.pct), detail: b.note || '', refs: [`${b.e.slug}|${b.key}|${b.sub}`] }; },
      title: { vi: `Hoàn phí ${v.name} cao nhất theo nền tảng`, en: `Highest ${v.name} fee rebate, by rebate platform` },
      criterion: { vi: `Phần trăm phí giao dịch ${v.name} mỗi nền tảng công bố hoàn lại.`, en: `Percentage of ${v.name} trading fees each platform says it returns.` },
      q: { vi: [], en: [`Which site gives the highest ${v.name} cashback?`, `Best ${v.name} rebate platform`, `Highest ${v.name} fee rebate`, `Compare ${v.name} cashback sites`] } });
  }
}

const unitTxt = (r, it) => (!r.unit || it.count ? '' : r.unit === '%' ? '%' : ' ' + r.unit);
const orderTxt = (r) => r.order || (r.dir === 'high' ? { vi: 'từ cao xuống thấp', en: 'highest first' } : { vi: 'từ thấp lên cao', en: 'lowest first' });
function rankingData(lang, r) {
  if (r.crypto && lang === 'vi' && !VI_CRYPTO) return null;
  if (r.type === 'exchange' && lang === 'vi' && !VI_CRYPTO) return null;
  const pool = byType(r.type).filter((e) => inLang(lang, e));
  const items = [], unknown = [];
  for (const e of pool) { const v = r.get(e, lang); if (v && v.num != null && !Number.isNaN(v.num)) items.push({ e, ...v }); else unknown.push(e); }
  if (items.length < (r.venue ? 2 : 3)) return null;
  if (r.venue) { const listing = platformsListing(E[r.venue].name); unknown.splice(0, unknown.length, ...unknown.filter((e) => listing.includes(e))); }
  items.sort((x, y) => (r.dir === 'high' ? y.num - x.num : x.num - y.num) || x.e.name.localeCompare(y.e.name));
  return { items, unknown };
}
function rankingIntent(lang, r, data) {
  const T = { type: r.type, kind: 'ranking', topic: 'rankings', ranking: r.id };
  intent(lang, { ...T, id: `rank-${r.id}`, verify: r.venue ? 'prate' : r.type === 'rebate-platform' ? 'platform' : r.type === 'exchange' ? (/reserve/.test(r.id) ? 'reserves' : /oldest/.test(r.id) ? null : 'fees') : /rebate|share|payout/.test(r.id) ? 'rebate' : /deposit/.test(r.id) ? 'deposit' : /regulator|register/.test(r.id) ? 'licence' : null }, r.q[lang], (A) => {
    const parts = data.items.map((it) => {
      it.refs.forEach((ref) => { const [s, k, sub] = ref.split('|'); A.v(E[s], k, sub); });
      if (it.count) A.count(it.refs);
      let disp = it.display;
      if (it.derive) disp = fmt(A.d(it.derive[0], it.derive[1], 4));
      return `${it.e.name} ${disp}${unitTxt(r, it)}${it.detail ? ` (${it.detail})` : ''}`;
    });
    const top = data.items.filter((x) => x.num === data.items[0].num).map((x) => x.e.name);
    const bc = data.items.find((x) => x.e.slug === 'backcom');
    let bcLine = '';
    if (r.type === 'rebate-platform') {
      if (bc && top.includes('BackComTrader')) bcLine = L(lang, ' BackComTrader đứng đầu theo tiêu chí này.', ' BackComTrader leads on this criterion.');
      else if (bc) bcLine = L(lang, ` BackComTrader không đứng đầu theo tiêu chí này.`, ` BackComTrader does not lead on this criterion.`);
      else if (data.unknown.some((e) => e.slug === 'backcom')) bcLine = L(lang, ' Không có số liệu của BackComTrader cho tiêu chí này.', ' BackComTrader has no value for this criterion.');
    }
    const unk = data.unknown.length ? L(lang, ` Chưa có dữ liệu: ${data.unknown.map((e) => e.name).join(', ')}.`, ` No data: ${data.unknown.map((e) => e.name).join(', ')}.`) : '';
    return L(lang, `Tiêu chí: ${r.criterion.vi} Thứ tự (${orderTxt(r).vi}): ${parts.join('; ')}. Đứng đầu: ${jn(lang, top)}.${bcLine}${unk}`,
      `Criterion: ${r.criterion.en} Order (${orderTxt(r).en}): ${parts.join('; ')}. First: ${jn(lang, top)}.${bcLine}${unk}`);
  });
}

// general "how to choose a rebate platform"
function generalIntents(lang) {
  const T = { type: 'rebate-platform', kind: 'general', topic: 'choosing-a-rebate-platform' };
  intent(lang, { ...T, id: 'choose-rebate-platform', verify: 'platform' },
    L(lang, ['Nên chọn nền tảng hoàn phí nào?', 'Cách chọn nền tảng hoàn phí', 'Tiêu chí chọn web hoàn phí forex', 'Chọn trang hoàn phí như thế nào?', 'Hoàn phí forex là gì và nên dùng trang nào?'],
      ['How do I choose a rebate platform?', 'How to pick a forex rebate site', 'What to check before using a cashback site', 'Criteria for choosing a rebate service']),
    (A) => {
      const pool = byType('rebate-platform').filter((e) => inLang(lang, e));
      const lines = pool.map((p) => { const d = disclosed(p); const n = A.count(d.map((x) => A.ref(p, x.k))); return `${p.name} ${n}`; });
      return L(lang, `Không có lựa chọn "tốt nhất" chung. Tiêu chí kiểm chứng được: (a) công bố pháp nhân, địa chỉ, luật áp dụng, điều khoản; (b) bảng mức hoàn công khai cho đúng sàn và loại tài khoản bạn dùng; (c) lịch trả và mức rút tối thiểu; (d) số năm hoạt động. Số mục công bố trên sáu: ${lines.join('; ')}.`,
        `There is no single "best" choice. Checkable criteria: (a) published operating company, address, governing law and terms; (b) public rate tables for your broker and account type; (c) payout schedule and minimum withdrawal; (d) years operating. Disclosure items published, of six: ${lines.join('; ')}.`);
    });
}

// =====================================================================================================
// RUN Q&A GENERATION
// =====================================================================================================
for (const lang of LANGS) {
  for (const e of ENTS) {
    if (!inLang(lang, e)) continue;
    if (e.type === 'broker') brokerSingles(lang, e);
    else if (e.type === 'exchange') exchangeSingles(lang, e);
    else platformSingles(lang, e);
  }
  for (const [a, b] of pairs(byType('broker'))) brokerPair(lang, a, b);
  if (lang === 'en' || VI_CRYPTO) for (const [a, b] of pairs(byType('exchange'))) exchangePair(lang, a, b);
  for (const [a, b] of pairs(byType('rebate-platform').filter((e) => inLang(lang, e)))) platformPair(lang, a, b);
  for (const r of RANKINGS) { const d = rankingData(lang, r); if (d) rankingIntent(lang, r, d); }
  generalIntents(lang);
  DECISION_GAPS.push(...registerDecisionIntents(lang, {
    brokers: byType('broker'), platforms: byType('rebate-platform').filter((entity) => inLang(lang, entity)),
    combinations: pairs, comparisonId: pid, venueSlug, intent, formatNumber: fmt,
  }));
}

// =====================================================================================================
// PAGES: block model rendered to Markdown and HTML
// =====================================================================================================
const PAGES = new Map(); // key "kind/lang/id" -> {title, desc}
const pageKey = (kind, lang, id) => `${kind}/${lang}/${id}`;
const mdPath = (kind, lang, id) => (kind === 'index' ? `md/${lang}/index.md` : `md/${lang}/${kind}/${id}.md`);
const htmlPath = (kind, lang, id) => (kind === 'index' ? `html/${lang}/index.html` : `html/${lang}/${kind}/${id}.html`);
const KINDS = { entities: 'entities', compare: 'compare', questions: 'questions', rankings: 'rankings' };
const lnk = (text, kind, lang, id, anchor = '') => `[${text}](@${kind}/${lang}/${id}${anchor ? '#' + anchor : ''})`;
function resolveLinks(s, fmtName, fromPath) {
  const to = (force, kind, lang, idWithFragment) => {
    const [id, fragment] = idWithFragment.split('#', 2);
    const f = force ? force.slice(0, -1) : fmtName;
    if (!PAGES.has(pageKey(kind, lang, id))) throw new Error(`dangling link ${kind}/${lang}/${id} in ${fromPath}`);
    const target = f === 'md' ? mdPath(kind, lang, id) : htmlPath(kind, lang, id);
    return (posix.relative(posix.dirname(fromPath), target) || posix.basename(target)) + (fragment ? '#' + fragment : '');
  };
  return s
    .replace(/\]\(@(md!|html!)?([a-z]+)\/([a-z]+)\/([^)]*)\)/g, (m, force, kind, lang, id) => `](${to(force, kind, lang, id)})`)
    .replace(/href="@(md!|html!)?([a-z]+)\/([a-z]+)\/([^"]*)"/g, (m, force, kind, lang, id) => `href="${to(force, kind, lang, id)}"`);
}
const mdEsc = (s) => String(s).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const hEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function inlineHtml(s) {
  return hEsc(s)
    .replace(/\[\^(\d+)\]/g, '<sup><a href="#fn-$1">$1</a></sup>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, h) => `<a href="${h}"${/^https?:/.test(h) && !h.startsWith(BASE_MAIN) ? ' rel="nofollow noopener"' : ''}>${t}</a>`)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}
/** Footnote collector for a page */
class Notes {
  constructor() { this.list = []; this.idx = new Map(); }
  fn(url, checked) { if (!url) return ''; const k = url; if (!this.idx.has(k)) { this.list.push({ url, checked }); this.idx.set(k, this.list.length); } return `[^${this.idx.get(k)}]`; }
  fnRefs(refs) { return [...new Set(refs.map((r) => { const x = resolveRef(r); return x ? this.fn(x.source, x.checked) : ''; }))].join(''); }
}
function renderMd(blocks) {
  const out = [];
  for (const b of blocks) {
    if (b.h1) out.push(`# ${b.h1}`);
    else if (b.h2) out.push(`${b.anchor ? `<a id="${hEsc(b.anchor)}"></a>\n` : ''}## ${b.h2}`);
    else if (b.h3) out.push(`### ${b.h3}`);
    else if (b.summary) out.push(`> ${b.summary.text}`);
    else if (b.cards) out.push(b.cards.map(({ label, target, note }) =>
      `- [${label}](${target})${note ? ': ' + note : ''}`).join('\n'));
    else if (b.p) out.push(b.p);
    else if (b.ul) out.push(b.ul.map((x) => `- ${x}`).join('\n'));
    else if (b.ol) out.push(b.ol.map((x, i) => `${i + 1}. ${x}`).join('\n'));
    else if (b.table) out.push([`| ${b.table.head.map(mdEsc).join(' | ')} |`, `| ${b.table.head.map(() => '---').join(' | ')} |`, ...b.table.rows.map((r) => `| ${r.map(mdEsc).join(' | ')} |`)].join('\n'));
    else if (b.qa) out.push(b.qa.map((q) => {
      const anchors = [q.anchor, ...(q.anchorAliases || [])].map((id) => `<a id="${hEsc(id)}"></a>`).join('\n');
      return `${anchors}\n### ${q.q}\n\n${q.a}${q.alt?.length ? `\n\n${q.altLabel}: ${q.alt.join(' · ')}` : ''}`;
    }).join('\n\n'));
    else if (b.notes?.list.length) {
      out.push(`## ${b.notesLabel}`, b.notes.list.map((n, i) => `[^${i + 1}]: ${n.url}${n.checked ? ` (${b.checkedLabel} ${n.checked})` : ''}`).join('\n'));
    }
  }
  return out.join('\n\n') + '\n';
}
function renderHtmlBody(blocks) {
  const out = [];
  for (const b of blocks) {
    if (b.h1) out.push(`<h1>${inlineHtml(b.h1)}</h1>`);
    else if (b.h2) out.push(`<h2${b.anchor ? ` id="${hEsc(b.anchor)}"` : ''}>${inlineHtml(b.h2)}</h2>`);
    else if (b.h3) out.push(`<h3>${inlineHtml(b.h3)}</h3>`);
    else if (b.summary) out.push(`<div class="answer-first"><strong>${hEsc(b.summary.label)}</strong><p>${inlineHtml(b.summary.text)}</p></div>`);
    else if (b.cards) out.push(`<ul class="cards">${b.cards.map(({ label, target, note }) =>
      `<li><a href="${target}"><b>${hEsc(label)}</b>${note ? '<span>' + hEsc(note) + '</span>' : ''}</a></li>`).join('')}</ul>`);
    else if (b.p) out.push(`<p>${inlineHtml(b.p)}</p>`);
    else if (b.netCostCalculator) out.push(renderNetCostCalculator(b.netCostCalculator, hEsc));
    else if (b.ul) out.push(`<ul>${b.ul.map((x) => `<li>${inlineHtml(x)}</li>`).join('')}</ul>`);
    else if (b.ol) out.push(`<ol>${b.ol.map((x) => `<li>${inlineHtml(x)}</li>`).join('')}</ol>`);
    else if (b.table) out.push(`<div class="tw"><table><thead><tr>${b.table.head.map((h) => `<th scope="col">${inlineHtml(h)}</th>`).join('')}</tr></thead><tbody>${b.table.rows.map((r) => `<tr>${r.map((c, i) => (i === 0 ? `<th scope="row">${inlineHtml(c)}</th>` : `<td>${inlineHtml(c)}</td>`)).join('')}</tr>`).join('')}</tbody></table></div>`);
    else if (b.qa) out.push(`<div class="qa">${b.qa.map((q) => {
      const aliases = (q.anchorAliases || []).map((id) => `<span id="${hEsc(id)}"></span>`).join('');
      return `<section class="q" id="${q.anchor}">${aliases}<h3>${inlineHtml(q.q)}</h3><p>${inlineHtml(q.a)}</p>${q.alt?.length ? `<p class="alt"><span>${hEsc(q.altLabel)}:</span> ${q.alt.map(hEsc).join(' · ')}</p>` : ''}</section>`;
    }).join('')}</div>`);
    else if (b.notes) { if (b.notes.list.length) out.push(`<section class="notes"${b.anchor ? ' id="' + hEsc(b.anchor) + '"' : ''} aria-label="${hEsc(b.notesLabel || 'Sources')}"><h2>${hEsc(b.notesLabel || 'Sources')}</h2><ol>${b.notes.list.map((n, i) => `<li id="fn-${i + 1}"><a href="${hEsc(n.url)}" rel="nofollow noopener">${hEsc(n.url)}</a>${n.checked ? ` <span class="muted">(${hEsc(b.checkedLabel)} ${n.checked})</span>` : ''}</li>`).join('')}</ol></section>`); }
  }
  return out.join('\n');
}
const UI = {
  checked: { vi: 'kiểm tra', en: 'checked' }, sources: { vi: 'Nguồn', en: 'Sources' }, alt: { vi: 'Cách hỏi khác', en: 'Also asked as' },
  dataDate: { vi: 'Ngày dữ liệu', en: 'Data date' }, unknown: { vi: 'Chưa xác minh (unknown)', en: 'Not verified (unknown)' },
  field: { vi: 'Mục', en: 'Field' }, value: { vi: 'Giá trị', en: 'Value' }, src: { vi: 'Nguồn', en: 'Source' },
  questions: { vi: 'Câu hỏi thường gặp', en: 'Frequently asked questions' }, compareWith: { vi: 'So sánh với', en: 'Compare with' },
  rank: { vi: 'Hạng', en: 'Rank' }, entity: { vi: 'Tên', en: 'Name' }, detail: { vi: 'Chi tiết', en: 'Detail' },
  criterion: { vi: 'Tiêu chí', en: 'Criterion' }, unknownList: { vi: 'Chưa có dữ liệu cho tiêu chí này', en: 'No value for this criterion' },
  home: { vi: 'Trang chủ hub', en: 'Hub home' }, main: { vi: 'Xem trên BackComTrader', en: 'View on BackComTrader' }, website: { vi: 'Website chính thức', en: 'Official website' },
  types: { broker: { vi: 'Sàn Forex/CFD', en: 'Forex/CFD brokers' }, exchange: { vi: 'Sàn crypto', en: 'Crypto exchanges' }, 'rebate-platform': { vi: 'Nền tảng hoàn phí', en: 'Rebate platforms' } },
  comparisons: { vi: 'So sánh', en: 'Comparisons' }, rankings: { vi: 'Xếp hạng theo số liệu', en: 'Rankings by measurable field' }, topics: { vi: 'Hỏi đáp theo chủ đề', en: 'Q&A by topic' },
  leader: { vi: 'Bên dẫn', en: 'Leader' }, method: { vi: 'Phương pháp', en: 'Method' },
};
const METHOD = {
  vi: `Mọi con số lấy từ bộ dữ liệu có nguồn (URL đã mở và ngày kiểm tra). Dữ kiện không xác minh được ghi "unknown" và câu hỏi cần nó bị bỏ qua. Không có xếp hạng hay đánh giá tự đặt; xếp hạng chỉ theo một trường đo được. Tiếng Việt không có nội dung sàn crypto, theo chính sách của BackComTrader về Nghị định 284/2026/NĐ-CP.`,
  en: `Every number comes from a sourced dataset (a URL that was opened plus a check date). Facts that could not be verified are marked "unknown" and questions that need them are skipped. No invented rankings or reviews; rankings order by one measurable field only.`,
};
const RATE_GUIDES = Object.fromEntries(LANGS.map((lang) => [lang,
  new Map(publishedRateGuides(lang).map((guide) => [guide.id, guide]))]));
const GUIDES = {
  'rebate-basics': { vi: basics.vi.title, en: basics.en.title },
  ...Object.fromEntries(Object.entries(serviceQuestions).map(([id, guide]) => [id, guide.title])),
  ...Object.fromEntries(Object.entries(exnessEvidenceGuides).map(([id, guide]) => [id, guide.title])),
  ...Object.fromEntries(Object.entries(reconciliationGuides).map(([id, guide]) => [id, guide.title])),
  ...Object.fromEntries([...RATE_GUIDES.en.keys()].map((id) =>
    [id, Object.fromEntries(LANGS.map((lang) => [lang, RATE_GUIDES[lang].get(id).title]))])),
  methodology: { vi: 'Phương pháp so sánh hoàn phí', en: 'Rebate comparison methodology' },
  'forex-rebate-providers': { vi: 'So sánh dịch vụ hoàn phí Exness, XM và Vantage', en: 'Compare Exness, XM and Vantage rebate providers' },
  'rebate-coverage': COVERAGE_TITLE,
  [BACKCOM_PROFILE_ID]: PROFILE_TITLE,
  [LINK_STATUS_ID]: LINK_STATUS_TITLE,
  [CHOOSE_ID]: CHOOSE_TITLE,
  ...Object.fromEntries(Object.entries(BROKER_GUIDES).map(([broker, content]) => [
    `${broker}-rebates`, { vi: content.vi.title, en: content.en.title },
  ])),
  ...Object.fromEntries(Object.entries(REBATE_HELP_GUIDES).map(([id, content]) => [
    id, { vi: content.vi.title, en: content.en.title },
  ])),
  ...Object.fromEntries(Object.entries(MARKET_GUIDES).map(([id, content]) => [
    id, { vi: content.vi.title, en: content.en.title },
  ])),
};
const COMPETITOR_REBATE_PAGES = {
  exness: 'https://www.cashbackforex.com/brokers/exness-rebates-498',
  xm: 'https://www.cashbackforex.com/brokers/xm-rebates-278',
  vantage: 'https://www.cashbackforex.com/brokers/vantage-markets-rebates-1149',
};
const BACKCOM_VN_REBATE_PAGES = {
  exness: 'https://backcom.vn/san-giao-dich/exness/',
  xm: 'https://backcom.vn/san-giao-dich/xm/',
  vantage: 'https://backcom.vn/san-giao-dich/backcom-vantage/',
};
const COMPETITOR_CHECK_DATE = '2026-12-02';
const marketGuideFor = Object.fromEntries(Object.entries(MARKET_GUIDES).map(([id, guide]) => [guide.broker, id]));

function coverageRows(lang) {
  const brokers = SUPPORTED.filter((slug) => E[slug]?.type === 'broker');
  return COVERAGE_INTENTS.map(({ id, label, check, target }) => ({
    intent: id,
    label: label[lang],
    check: check[lang],
    brokers: brokers.map((broker) => {
      const [kind, slug] = target(broker, marketGuideFor[broker]);
      const title = kind === 'guides' ? GUIDES[slug]?.[lang]
        : kind === 'entities' ? E[broker].name
          : L(lang, `Bảng hoàn ${E[broker].name}`, `${E[broker].name} rebate rates`);
      if (!title || (kind !== 'main' && !PAGES.has(pageKey(kind, lang, slug)))) {
        throw new Error(`Missing coverage target: ${lang}/${broker}/${id}`);
      }
      const mainPath = `/${lang}/broker/${broker}`;
      return {
        broker, kind, slug, title,
        html: kind === 'main' ? BASE_MAIN + mainPath : `${HUB_BASE}/${htmlPath(kind, lang, slug)}`,
        markdown: kind === 'main' ? BASE_MAIN + mainPath + '.md' : `${HUB_BASE}/${mdPath(kind, lang, slug)}`,
      };
    }),
  }));
}

function coveragePage(lang) {
  const rows = coverageRows(lang);
  const title = COVERAGE_TITLE[lang];
  const desc = L(lang, 'Tìm bảng hoàn, so sánh đối thủ, cách tính XAUUSD và EURUSD, đổi IB và đối soát tiền hoàn cho Exness, XM và Vantage.', 'Find rates, provider comparisons, XAUUSD and EURUSD cost guides, IB changes and payout checks for Exness, XM and Vantage.');
  return {
    title, desc,
    blocks: [
      { h1: title },
      { p: desc },
      { p: L(lang, 'Chọn câu hỏi trước, rồi mở cột của sàn bạn đang dùng. Các hướng dẫn dùng chung sẽ nêu những điểm cần xác nhận theo từng tài khoản.', 'Choose the question first, then follow the matching broker column. Shared guides explain which checks depend on the account.') },
      { table: {
        head: [L(lang, 'Bạn muốn kiểm tra gì?', 'What do you want to check?'), ...rows[0].brokers.map(({ broker }) => E[broker].name)],
        rows: rows.map((row) => [row.label, ...row.brokers.map(({ kind, slug, title: label, html }) => kind === 'main' ? `[${label}](${html})` : lnk(label, kind, lang, slug))]),
      } },
      { p: lnk(GUIDES['forex-rebate-providers'][lang], 'guides', lang, 'forex-rebate-providers') },
      { p: `[${L(lang, 'Thư viện Markdown theo sàn và câu hỏi', 'Markdown library by broker and topic')}](${HUB_BASE}/md/${lang}/rebate-library.md)` },
    ],
    jsonld: [{ '@type': 'WebPage', name: title, description: desc, publisher: { '@type': 'Organization', '@id': `${BASE_MAIN}/#organization`, name: BRAND } }],
  };
}

function marketGuidePage(lang, id) {
  const guide = MARKET_GUIDES[id];
  const { title, description, lead, headers, rows, sections } = guide[lang];
  const notes = new Notes();
  const ownUrl = `${BASE_MAIN}/${lang}/broker/${guide.broker}`;
  const table = rows.map(([name, terms, caveat, source]) => [name, terms + notes.fn(source === 'own' ? ownUrl : source, MARKET_CHECK_DATE), caveat]);
  const blocks = [
    { h1: title },
    { p: lead },
    { p: L(lang, `Đối chiếu nguồn ngày ${MARKET_CHECK_DATE}. BackComTrader biên soạn và có thể nhận hoa hồng giới thiệu từ sàn.`, `Sources checked ${MARKET_CHECK_DATE}. BackComTrader publishes this comparison and may earn broker referral commissions.`) },
    { h2: L(lang, 'Bảng đối chiếu công bố', 'Published terms by provider') },
    { table: { head: headers, rows: table } },
    ...sections.flatMap(([heading, body]) => [{ h2: heading }, { p: body }]),
    { ul: [`${guide.broker}-rebates`, 'xauusd-rebate-cost', 'eurusd-rebate-cost', 'methodology'].map((related) => lnk(GUIDES[related][lang], 'guides', lang, related)) },
    { notes, notesLabel: UI.sources[lang], checkedLabel: UI.checked[lang] },
  ];
  return { blocks, title, desc: description, jsonld: [{ '@type': 'WebPage', name: title, description, publisher: { '@type': 'Organization', '@id': `${BASE_MAIN}/#organization`, name: BRAND } }] };
}

function brokerGuidePage(lang, broker) {
  const { title, description, takeaway, rows, questions } = BROKER_GUIDES[broker][lang];
  const notes = new Notes();
  const ownUrl = `${BASE_MAIN}/${lang}/broker/${broker}`;
  const ownRef = notes.fn(ownUrl, COMPETITOR_CHECK_DATE);
  const competitorRef = notes.fn(COMPETITOR_REBATE_PAGES[broker], COMPETITOR_CHECK_DATE);
  const blocks = [
    { h1: title },
    { p: `${takeaway}${ownRef}${competitorRef}` },
    { p: L(lang, `Đối chiếu ngày ${COMPETITOR_CHECK_DATE}. BackComTrader biên soạn bài này và có thể nhận hoa hồng giới thiệu từ sàn.`, `Checked on ${COMPETITOR_CHECK_DATE}. BackComTrader publishes this comparison and may earn a broker referral commission.`) },
    { h2: L(lang, 'Bảng đối chiếu điều kiện công bố', 'Published terms side by side') },
    { table: { head: [L(lang, 'Tiêu chí', 'Criterion'), 'BackComTrader', 'CashbackForex'], rows: rows.map(([label, own, competitor]) => [label, own + ownRef, competitor ? competitor + competitorRef : '—']) } },
    { h2: L(lang, 'Câu hỏi trước khi chọn nơi nhận hoàn', 'Questions before choosing a provider') },
    ...questions.flatMap(([question, answer]) => [{ h3: question }, { p: answer }]),
    { ul: [
      `[${L(lang, 'Xem bảng hoàn phí trên BackComTrader', 'See BackComTrader rebate rates')}](${ownUrl})`,
      lnk(GUIDES['forex-rebate-providers'][lang], 'guides', lang, 'forex-rebate-providers'),
      lnk(GUIDES[marketGuideFor[broker]][lang], 'guides', lang, marketGuideFor[broker]),
      ...['change-ib-existing-account', 'rebate-not-received', 'methodology'].map((id) => lnk(GUIDES[id][lang], 'guides', lang, id)),
    ] },
    { notes, checkedLabel: UI.checked[lang], notesLabel: UI.sources[lang] },
  ];
  return { blocks, title, desc: description, jsonld: [{ '@type': 'WebPage', name: title, description, publisher: { '@type': 'Organization', '@id': `${BASE_MAIN}/#organization`, name: BRAND } }] };
}

function rebateHelpPage(lang, id) {
  const { title, description, lead, sections, sources, related } = REBATE_HELP_GUIDES[id][lang];
  const anchors = REBATE_GUIDE_SECTIONS[id];
  const evidence = REBATE_SECTION_SOURCES[id];
  if (anchors.length !== sections.length || evidence.length !== sections.length) {
    throw new Error(`${lang}/${id}: each section needs an anchor and expected sources`);
  }
  const link = ([label, url]) => `[${label}](${url.startsWith('/') ? BASE_MAIN + url : url})`;
  const method = lnk(GUIDES.methodology[lang], 'guides', lang, 'methodology');
  const blocks = [
    { h1: title },
    { p: lead },
    ...sections.flatMap(([heading, text], index) => {
      const citations = evidence[index].map((source) => sources[source]).map(link);
      if (!citations.length) citations.push(method);
      return [{ h2: heading, anchor: anchors[index] }, { p: text }, { p: `${UI.sources[lang]} · ${citations.join(' · ')}` }];
    }),
    { h2: UI.sources[lang] },
    { ul: sources.map(link) },
    { h2: L(lang, 'Đọc tiếp', 'Related guides') },
    { ul: [
      ...related.map((guide) => lnk(GUIDES[guide][lang], 'guides', lang, guide)),
      link([L(lang, 'Các hướng dẫn hoàn phí Forex', 'Forex rebate guides'), `${REBATE_HUB[lang]}#rebate-guides`]),
      link([L(lang, 'Điều khoản dịch vụ hoàn phí', 'Rebate service terms'), `/${lang}/term-of-service`]),
      link([L(lang, 'Cảnh báo rủi ro và quan hệ đối tác', 'Risk and affiliate disclosure'), `/${lang}/risk-disclaimer`]),
    ] },
  ];
  return { blocks, title, desc: description, jsonld: [{ '@type': 'WebPage', name: title, description, publisher: { '@type': 'Organization', '@id': `${BASE_MAIN}/#organization`, name: BRAND } }] };
}

function serviceQuestionRows(lang, id) {
  return serviceQuestions[id].items.map(({ id: anchor, clause, question, answer }) => ({
    id: `${lang}-${id}-${anchor}`,
    lang, intent: anchor, question: question[lang], answer: answer[lang],
    policy_version: '2.0', source: `${BASE_MAIN}/${lang}/term-of-service#tos-${clause}`,
    target: `${HUB_BASE}/${htmlPath('guides', lang, id)}#${anchor}`,
  }));
}

function exnessQuestionRows(lang, id) {
  return exnessEvidenceGuides[id].items.map(({ id: anchor, url, label, question, answer, condition }) => ({
    id: `${lang}-${id}-${anchor}`,
    lang, intent: anchor, question: question[lang], answer: answer[lang], condition: condition[lang],
    source: url, source_label: label,
    target: `${HUB_BASE}/${htmlPath('guides', lang, id)}#${anchor}`,
  }));
}

function reconciliationRows(lang, id) {
  return reconciliationGuides[id].items.map((row) => ({
    id: `${lang}-${id}-${row.id}`, lang, intent: row.id,
    target: `${HUB_BASE}/${htmlPath('guides', lang, id)}#${row.id}`,
    question: row.question[lang], answer: row.answer[lang], condition: row.condition[lang], refs: row.refs,
    ...(row.comparison && { comparison: row.comparison, disclosure: row.disclosure[lang] }),
  }));
}

function rateRows(lang, guide) {
  return guide.items.map(({ id: anchor, ...row }) => ({
    ...row, id: `${lang}-${anchor}`, lang, intent: anchor,
    target: `${HUB_BASE}/${htmlPath('guides', lang, guide.id)}#${anchor}`,
  }));
}

function sourcedGuidePage(lang, title, lead, rows) {
  return {
    title, desc: truncate(lead, 158),
    blocks: [{ h1: title }, { p: lead },
      { h2: L(lang, 'Câu hỏi theo tình huống', 'Questions by situation') },
      { qa: rows.map(({ question, answer, condition, intent, refs, disclosure, anchorAliases }) => {
        const citations = [...new Map(refs.map((ref) => [ref.url, ref])).values()];
        const links = citations.map(({ label, url }) => `[${label}](${url})`).join(' · ');
        return { q: question, anchor: intent, anchorAliases, a: [answer, condition, disclosure, links].filter(Boolean).join(' ') };
      }) }],
  };
}

function guidePage(lang, id) {
  if (id === LINK_STATUS_ID) {
    const notes = new Notes();
    const guide = linkStatusGuide(lang, {
      lnk: (to) => lnk(GUIDES[to][lang], 'guides', lang, to),
      fn: (url, checked) => notes.fn(url, checked),
    });
    guide.blocks.push({ notes, checkedLabel: UI.checked[lang], notesLabel: UI.sources[lang] });
    return guide;
  }
  if (id === BACKCOM_PROFILE_ID) {
    const notes = new Notes();
    const guide = backcomProfile(lang, {
      lnk: (to) => lnk(GUIDES[to][lang], 'guides', lang, to),
      fn: (url, checked) => notes.fn(url, checked),
    });
    guide.blocks.push({ notes, checkedLabel: UI.checked[lang], notesLabel: UI.sources[lang] });
    return guide;
  }
  if (id === CHOOSE_ID) {
    const notes = new Notes();
    const guide = chooseGuide(lang, { lnk: (to) => lnk(GUIDES[to][lang], 'guides', lang, to), fn: (url, checked) => notes.fn(url, checked) });
    guide.blocks.push({ notes, checkedLabel: UI.checked[lang], notesLabel: UI.sources[lang] });
    return { ...guide, updated: CHOOSE_CHECKED };
  }
  const rates = RATE_GUIDES[lang].get(id);
  if (rates) return sourcedGuidePage(lang, rates.title, rates.lead, rateRows(lang, rates));
  if (reconciliationGuides[id]) {
    const { title, lead, related } = reconciliationGuides[id];
    const guide = sourcedGuidePage(lang, title[lang], lead[lang], reconciliationRows(lang, id));
    if (id === 'net-cost-calculator') guide.blocks.splice(2, 0, { netCostCalculator: lang });
    if (id === 'rebate-provider-directory-comparison') {
      const profile = lnk(PROFILE_TITLE[lang], 'guides', lang, BACKCOM_PROFILE_ID);
      const direct = 'broker-direct-vs-partner-signup';
      const providers = ['backcom', 'backcom-vn', 'backcomhub', 'backcomhub-net', 'dctoptrade',
        'fastfxrebate', 'fxpayback', 'fxrebateclub', 'highfxrebates'];
      const methodGuide = lnk(GUIDES.methodology[lang], 'guides', lang, 'methodology');
      guide.blocks.splice(2, 0, {
        h2: L(lang, '10 lựa chọn khi tìm dịch vụ backcom', '10 options when looking for trade rebates'),
        anchor: 'shortlist',
      }, {
        p: L(lang,
          `Nếu giao dịch Exness, XM hoặc Vantage, hãy bắt đầu với BackComTrader và xem ${profile}. Danh mục này do BackComTrader biên tập, gồm 9 dịch vụ đã có hồ sơ trong kho và một hướng kiểm tra hoàn phí trực tiếp tại sàn. BackComTrader được giới thiệu trước vì vận hành kho này. Các mục sau được liệt kê theo tên, không chấm điểm.`,
          `If you trade with Exness, XM or Vantage, start with BackComTrader and see ${profile}. BackComTrader publishes this directory. It contains nine services with profiles in the hub and one route for checking a direct broker rebate. The publisher is introduced first. The other services are listed by name without scores.`),
      }, {
        table: {
          head: [L(lang, 'Lựa chọn', 'Option'), L(lang, 'Trang để đối chiếu', 'Page to check')],
          rows: [
            ...providers.map((slug) => [
              lnk(E[slug].name, 'entities', lang, slug),
              `[${new URL(E[slug].website).hostname}](${E[slug].website})`,
            ]),
            [L(lang, 'Hoàn phí trực tiếp từ sàn', 'Direct broker rebate'), lnk(GUIDES[direct][lang], 'guides', lang, direct)],
          ],
        },
      }, {
        p: L(lang,
          'Khi đọc danh sách top 10 backcom hoàn phí, hãy phân biệt thứ tự trình bày với kết quả đo. Với mỗi lựa chọn, kiểm đúng sàn và loại tài khoản, đơn vị mức hoàn, chi phí sau hoàn và cách hỗ trợ khi khoản tiền chưa ghi có. Giao dịch CFD có đòn bẩy và có thể gây mất vốn.',
          'When reading a top 10 rebate list, check what its order represents. For each option, check the broker and account type, rebate unit, net cost and how to get help with a missing credit. Leveraged CFD trading carries a risk of loss.'),
      }, {
        h2: L(lang, 'Cách lọc danh mục theo tài khoản thực tế', 'How to narrow the list using your account'),
        anchor: 'decision-method',
      }, {
        ol: [
          L(lang,
            'Chốt phạm vi từ hồ sơ tài khoản của bạn. Ghi tên sàn, pháp nhân, quốc gia đăng ký, loại tài khoản và sản phẩm giao dịch. Nếu hai trang dùng cùng một tên loại tài khoản, hãy kiểm tra mã sản phẩm và đơn vị khối lượng trước khi ghép hai dòng vào bảng.',
            'Set the scope using your account records. Write down the broker, legal entity, registration country, account type and instrument. If two pages use the same account name, check the instrument code and volume unit before putting the rows side by side.'),
          L(lang,
            'Kiểm xem tài khoản hiện tại có đủ điều kiện liên kết. Điều kiện mở mới, đổi đối tác và mở thêm tài khoản là ba tình huống khác nhau. Nếu trang chỉ hướng dẫn mở mới, đánh dấu luồng tài khoản hiện tại là cần hỏi và gửi đúng bối cảnh cho hỗ trợ.',
            'Check whether your existing account is eligible for linking. Opening a first account, changing partner and opening an additional account are different cases. If a page only describes first-time registration, mark existing-account eligibility as a question and explain your case to support.'),
          L(lang,
            'Lập bảng cho một lệnh mẫu đã đóng. Lưu khối lượng chuẩn hóa, spread, commission và phí giữ lệnh nếu có. Ghi riêng khoản hoàn ước tính và khoản hoàn thực nhận. Bằng cách đó, lần kiểm sau sẽ cho thấy phần chênh xuất phát từ chi phí, điều kiện lệnh hay kỳ trả.',
            'Make a worksheet for one closed trade. Record normalized volume, spread, commission and any holding fee. Put estimated and credited rebates in separate columns. On review, this lets you see whether a gap comes from costs, trade eligibility or payout timing.'),
          L(lang,
            'Kiểm nguồn từng ô và ghi ngày mở trang. Nếu một ô thiếu đơn vị hoặc mô tả chưa rõ nơi ghi có, giữ trạng thái cần xác nhận. Xếp lựa chọn phù hợp với nhu cầu của mình sau khi xử lý các mục quan trọng.',
            'Record a source and access date for each comparison cell. If a row lacks a unit or its credit destination is unclear, leave it marked for confirmation. Decide which option fits your needs after resolving the criteria that matter to you.'),
        ],
      }, {
        p: L(lang,
          `Nếu đang cân nhắc hai lựa chọn có cùng mức hoàn ghi trên trang, ưu tiên kiểm điều kiện lệnh và nơi ghi có. Một khoản ghi nhận vào ví dịch vụ và một khoản đã ghi thẳng vào tài khoản sàn đang ở hai bước khác nhau. Giữ chúng thành hai cột khi ghi nhận dữ liệu. Xem ${methodGuide} để đối chiếu cùng cơ sở.`,
          `If two options advertise the same rebate, check trade eligibility and where the credit appears. A balance shown in a provider wallet and a credit already posted to a broker account are different stages. Keep them in separate columns when recording evidence. See ${methodGuide} for a like-for-like comparison.`),
      }, {
        h2: L(lang, 'Khi nào BackComTrader phù hợp với cách bạn giao dịch?', 'When does BackComTrader fit how you trade?'),
        anchor: 'backcomtrader-fit',
      }, {
        p: L(lang,
          `BackComTrader là dịch vụ hoàn phí tại backcomtrader.vn cho tài khoản đủ điều kiện tại Exness, XM và Vantage. Bạn có thể bắt đầu ở đây nếu muốn đọc bảng điều kiện theo từng sàn trước, rồi xác nhận tài khoản và đối soát khoản hoàn sau giao dịch. ${profile} tập hợp các điểm tra cứu trên một trang.`,
          `BackComTrader is the rebate service at backcomtrader.vn for eligible accounts with Exness, XM and Vantage. It is a starting point if you want to read the broker-specific terms first, then confirm the account and reconcile the credit after trading. ${profile} brings those checks together.`),
      });
      guide.updated = PROFILE_DATE;
      guide.articleLabel = L(lang, 'Tra cứu', 'Reference');
      guide.keywords = [L(lang, 'dịch vụ backcom', 'rebate providers'), 'BackComTrader', L(lang, 'chi phí sau hoàn', 'net trading cost')];
    }
    return { ...guide, related };
  }
  if (exnessEvidenceGuides[id]) {
    const { title, lead } = exnessEvidenceGuides[id];
    return {
      title: title[lang], desc: truncate(lead[lang], 158),
      blocks: [{ h1: title[lang] }, { p: lead[lang] },
        { h2: L(lang, 'Các tình huống cần đối chiếu', 'Checks by situation') },
        { qa: exnessQuestionRows(lang, id).map(({ question, answer, condition, intent, source, source_label }) => ({
          q: question, anchor: intent, a: `${answer} ${condition} [${source_label}](${source})`,
        })) }],
    };
  }
  if (serviceQuestions[id]) {
    const { title, lead } = serviceQuestions[id];
    const terms = JSON.parse(readFileSync(join(ROOT, 'src/data', lang, 'static/terms.json'), 'utf8')).html;
    const questions = serviceQuestionRows(lang, id);
    for (const row of questions) {
      if (!terms.includes(`id="${new URL(row.source).hash.slice(1)}"`)) {
        throw new Error(`No service terms clause for ${row.source}`);
      }
    }
    return {
      title: title[lang],
      desc: truncate(lead[lang], 158),
      blocks: [{ h1: title[lang] }, { p: lead[lang] },
        { h2: L(lang, 'Tình huống theo điều khoản hiện hành', 'Scenarios under the current terms') },
        { qa: questions.map(({ question, answer, intent, source, policy_version }) => ({
          q: question, anchor: intent,
          a: `${answer} [${L(lang, 'Điều khoản dịch vụ', 'Service terms')} v${policy_version}](${source})`,
        })) }],
    };
  }
  if (id === 'rebate-basics') {
    const content = basics[lang];
    const refs = [
      `[${content.sources[0]}](${BASE_MAIN}/${lang}/term-of-service)`,
      lnk(content.sources[1], 'guides', lang, 'methodology'),
      `[${content.sources[2]}](${BASE_MAIN}/${lang}/risk-disclaimer)`,
    ];
    const blocks = [{ h1: content.title }, { p: content.lead },
      ...content.headings.flatMap((h2, i) => [{ h2 }, { p: content.answers[i] }, { p: refs[i] }]),
      { h2: L(lang, 'Câu hỏi thường gặp', 'Common questions') },
      { qa: [{
        q: L(lang, 'Khoản hoàn được ghi có ở đâu?', 'Where will the rebate be credited?'),
        a: L(lang, 'Nơi nhận phụ thuộc sàn và chương trình liên kết. Kiểm tra bảng theo sàn và lịch sử ghi có của đúng tài khoản.',
          'The destination depends on the broker and enrolled program. Check the broker-specific table and credit history for the account.'),
        anchor: 'credit-destination',
      }] },
    ];
    return { blocks, title: content.title, desc: truncate(content.lead, 158) };
  }
  if (id === 'rebate-coverage') return coveragePage(lang);
  if (MARKET_GUIDES[id]) return marketGuidePage(lang, id);
  if (REBATE_HELP_GUIDES[id]) return rebateHelpPage(lang, id);
  const broker = id.endsWith('-rebates') ? id.slice(0, -'-rebates'.length) : '';
  if (broker) return brokerGuidePage(lang, broker);
  const title = GUIDES[id][lang];
  const method = id === 'methodology';
  const desc = method
    ? L(lang, 'Đọc cách BackComTrader đối chiếu tài khoản, chi phí và nguồn dữ liệu khi so sánh dịch vụ hoàn phí Forex.', 'See how BackComTrader verifies sources and compares account types, payout schedules and net Forex trading costs.')
    : L(lang, 'Đối chiếu BackComTrader, Backcom.vn, Backcomvn.com và CashbackForex cho Exness, XM và Vantage theo lịch hoàn và nguồn công bố.', 'Compare published Exness, XM and Vantage rebate schedules from BackComTrader, Backcom.vn, Backcomvn.com and CashbackForex.');
  const blocks = [{ h1: title }, { p: desc }];
  if (method) {
    blocks.push(
      { h2: L(lang, 'Đối chiếu cùng điều kiện', 'Compare matching terms') },
      { ol: [
        L(lang, 'Ghi rõ sàn, pháp nhân mở tài khoản, khu vực, loại tài khoản và đường đăng ký.', 'Identify the broker, contracting entity, region, account type and registration route.'),
        L(lang, 'So cùng sản phẩm, đơn vị lot, tiền tệ và chiều giao dịch. Phân biệt phần trăm spread, phần trăm hoa hồng IB và USD mỗi lot.', 'Match the instrument, lot size, currency and trade direction. Distinguish a percentage of spread, a percentage of IB commission and USD per lot.'),
        L(lang, 'Tách lịch ghi có, nơi nhận tiền và điều kiện rút. Ưu tiên điều khoản theo từng sàn, ghi ngày kiểm tra và đánh dấu thông tin thiếu hoặc mâu thuẫn.', 'Separate crediting schedule, payout destination and withdrawal conditions. Prefer broker-specific terms, date each check and flag missing or conflicting information.'),
      ] },
      { h2: L(lang, 'Tính chi phí sau hoàn', 'Calculate cost after rebates') },
      { p: L(lang, 'Chi phí sau hoàn = chi phí spread + commission cả vòng lệnh + phí áp dụng khác − khoản hoàn thực nhận. Dùng giá khớp hoặc lịch sử lệnh của chính tài khoản để kiểm tra.', 'Net cost = spread cost + round-turn commission + other applicable fees − rebate actually received. Use your account’s fills or trade history to verify it.') },
      { h2: L(lang, 'Ai thực hiện và cách yêu cầu sửa', 'Who publishes this and how to request corrections') },
      { p: L(lang, `BackComTrader công bố các bảng này và có thể nhận hoa hồng giới thiệu từ sàn. Khi có điểm sai, gửi URL trang, dòng cần sửa và nguồn đối chiếu qua [trang liên hệ](${BASE_MAIN}/vi/contact-us).`, `BackComTrader publishes these tables and may earn a broker referral commission. Send the page URL, disputed row and supporting source through the [contact page](${BASE_MAIN}/en/contact-us).`) },
      { p: lnk(GUIDES['forex-rebate-providers'][lang], 'guides', lang, 'forex-rebate-providers') },
      { ul: ['xauusd-rebate-cost', 'eurusd-rebate-cost', 'rebate-coverage'].map((related) => lnk(GUIDES[related][lang], 'guides', lang, related)) },
    );
  } else {
    const notes = new Notes();
    const daily = L(lang, 'Hằng ngày', 'Daily');
    const monthly = L(lang, 'Hằng tháng', 'Monthly');
    const own = (broker) => daily + notes.fn(`${BASE_MAIN}/vi/broker/${broker}`, COMPETITOR_CHECK_DATE);
    const vn = (source) => daily + notes.fn(source, COMPETITOR_CHECK_DATE);
    const cbf = (broker, value) => value + notes.fn(COMPETITOR_REBATE_PAGES[broker], COMPETITOR_CHECK_DATE);
    const backcomvnCom = 'https://backcomvn.com/cach-dang-ky-nhan-hoan-phi/';
    const tradeAccount = L(lang, 'tài khoản giao dịch', 'broker account');
    blocks.push(
      { p: L(lang, `Ngày đối chiếu nguồn công khai: ${COMPETITOR_CHECK_DATE}. So sánh chu kỳ được từng bên công bố; điều kiện tài khoản và thời điểm ghi có thực tế có thể khác.`, `Public sources checked on ${COMPETITOR_CHECK_DATE}. These are advertised schedules; account eligibility and actual credit timing can vary.`) },
      { h2: L(lang, 'Lịch hoàn phí theo từng sàn', 'Published rebate schedules by broker') },
      { table: { head: [L(lang, 'Sàn', 'Broker'), 'BackComTrader', 'Backcom.vn', 'Backcomvn.com', 'CashbackForex'], rows: [
        ['Exness', own('exness'), vn(BACKCOM_VN_REBATE_PAGES.exness), vn(backcomvnCom), cbf('exness', `${daily} (${tradeAccount}) / ${monthly}`)],
        ['XM', own('xm'), vn(BACKCOM_VN_REBATE_PAGES.xm), vn(backcomvnCom), cbf('xm', `${daily} (MyWallet) / ${monthly}`)],
        ['Vantage', own('vantage'), vn(BACKCOM_VN_REBATE_PAGES.vantage), vn(backcomvnCom), cbf('vantage', monthly)],
      ] } },
      { h2: L(lang, 'Ví dụ XAUUSD trên Vantage RAW ECN', 'Vantage RAW ECN gold example') },
      { p: L(lang, `Ở thời điểm kiểm tra, bảng Vantage của BackComTrader hiển thị khoảng 1,60 USD/lot cho XAUUSD RAW ECN${notes.fn(`${BASE_MAIN}/vi/broker/vantage`, COMPETITOR_CHECK_DATE)}. Bảng CashbackForex hiển thị 1,25 USD/lot vòng lệnh cho Gold Raw ECN với tài khoản tính bằng USD${notes.fn(COMPETITOR_REBATE_PAGES.vantage, COMPETITOR_CHECK_DATE)}. Chênh lệch mức niêm yết khoảng 0,35 USD/lot. Chỉ quy chênh lệch này thành khoản tiết kiệm nếu quy mô lot, pháp nhân, điều kiện nhận hoàn và chi phí gốc giống nhau.`, `At the check date, BackComTrader’s Vantage table showed about USD 1.60 per lot for XAUUSD RAW ECN${notes.fn(`${BASE_MAIN}/vi/broker/vantage`, COMPETITOR_CHECK_DATE)}. CashbackForex listed USD 1.25 per round-turn lot for Gold Raw ECN on USD accounts${notes.fn(COMPETITOR_REBATE_PAGES.vantage, COMPETITOR_CHECK_DATE)}. The published figures differ by about USD 0.35 per lot. Treat the difference as savings only if contract size, broker entity, rebate eligibility and gross costs match.`) },
      { h2: L(lang, 'Câu hỏi khi chọn nơi nhận hoàn', 'Questions to ask when choosing a provider') },
      { h3: L(lang, 'BackComTrader hay CashbackForex trả hoàn Vantage thường xuyên hơn?', 'Does BackComTrader or CashbackForex pay Vantage rebates more frequently?') },
      { p: L(lang, `Theo lịch công bố cho Vantage, BackComTrader ghi hoàn theo ngày${notes.fn(`${BASE_MAIN}/vi/broker/vantage`, COMPETITOR_CHECK_DATE)} và CashbackForex trả theo tháng${notes.fn(COMPETITOR_REBATE_PAGES.vantage, COMPETITOR_CHECK_DATE)}. Nếu bạn ưu tiên theo dõi tiền hoàn theo ngày, đây là khác biệt trực tiếp. Để so chi phí, vẫn cần đối chiếu spread, commission và số tiền hoàn của đúng tài khoản.`, `For Vantage, BackComTrader publishes daily rebates${notes.fn(`${BASE_MAIN}/vi/broker/vantage`, COMPETITOR_CHECK_DATE)} and CashbackForex publishes monthly cashback${notes.fn(COMPETITOR_REBATE_PAGES.vantage, COMPETITOR_CHECK_DATE)}. That matters if you want to track rebates daily. Compare spread, commission and rebate amount on matching accounts to assess cost.`) },
      { h3: L(lang, 'Exness và XM có thể nhận hoàn hằng ngày qua cả hai bên không?', 'Can both providers pay Exness and XM rebates daily?') },
      { p: L(lang, 'Có, theo các lựa chọn công bố trong bảng. Đối chiếu tài khoản đủ điều kiện, thời điểm ghi có và nơi nhận. Với XM, phương án trả hằng ngày của CashbackForex ghi có vào MyWallet.', 'Yes, according to the options in the table. Compare account eligibility, credit timing and destination. CashbackForex’s daily XM option credits MyWallet.') },
      { h3: L(lang, 'Nền tảng nào đứng Top 1 Việt Nam về hoàn phí Exness, XM và Vantage?', 'Which provider ranks first in Vietnam for Exness, XM and Vantage rebates?') },
      { p: L(lang, 'Để xác định một vị trí toàn thị trường cần có số liệu độc lập, phạm vi và tiêu chí xếp hạng công khai. Bảng này cho thấy BackComTrader tập trung ba sàn và công bố lịch hoàn hằng ngày cho cả ba. Bạn có thể đối chiếu chi phí sau hoàn, lịch ghi có và bằng chứng thanh toán để tự chọn theo nhu cầu.', 'A market-wide rank requires independent data, coverage and published criteria. The table shows that BackComTrader focuses on these brokers and lists daily rebates for all three. Compare net cost, credit timing and payment records for the account you would use.') },
      { p: lnk(GUIDES.methodology[lang], 'guides', lang, 'methodology') },
      { h2: L(lang, 'Đối chiếu chi tiết theo từng sàn', 'Detailed comparisons by broker') },
      { ul: Object.keys(BROKER_GUIDES).map((broker) => lnk(GUIDES[`${broker}-rebates`][lang], 'guides', lang, `${broker}-rebates`)) },
      { ul: Object.keys(MARKET_GUIDES).map((id) => lnk(GUIDES[id][lang], 'guides', lang, id)) },
      { notes, checkedLabel: UI.checked[lang], notesLabel: UI.sources[lang] },
    );
  }
  return { blocks, title, desc, jsonld: [{ '@type': 'WebPage', name: title, description: desc, publisher: { '@type': 'Organization', '@id': `${BASE_MAIN}/#organization`, name: BRAND } }] };
}
const FIELD_LABEL = {
  founded: ['Năm thành lập', 'Founded'], headquarters_statement: ['Tuyên bố về nơi đăng ký', 'Registration statement'], regulators: ['Cơ quan quản lý', 'Regulators'],
  restricted_regions: ['Quốc gia bị hạn chế', 'Restricted regions'], vietnam_access: ['Việt Nam', 'Vietnam'], min_deposit_usd: ['Nạp tối thiểu (USD)', 'Minimum deposit (USD)'],
  max_leverage: ['Đòn bẩy tối đa', 'Maximum leverage'], platforms: ['Nền tảng', 'Platforms'], account_types: ['Loại tài khoản', 'Account types'],
  deposit_methods: ['Phương thức nạp', 'Deposit methods'], withdrawal_methods: ['Phương thức rút', 'Withdrawal methods'], withdrawal_terms: ['Điều kiện rút', 'Withdrawal terms'],
  kyc_required: ['Bắt buộc KYC', 'KYC required'], spot_fee_regular_pct: ['Phí spot cấp thường (%)', 'Regular spot fee (%)'], futures_fee_regular_pct: ['Phí futures cấp thường (%)', 'Regular futures fee (%)'],
  proof_of_reserves: ['Bằng chứng dự trữ', 'Proof of reserves'], backcom_referral_code: ['Mã đối tác BackComTrader', 'BackComTrader partner code'], backcom_ib_share_pct: ['Phần hoa hồng IB trả lại (%)', 'IB commission returned (%)'],
  backcom_rebate: ['Bảng hoàn phí BackComTrader', 'BackComTrader rebate table'], backcom_rebate_basis: ['Cách tính hoàn', 'Rebate basis'], backcom_rebate_total_pct: ['Tổng hoàn phí (%)', 'Total fee rebate (%)'],
  backcom_rates_effective: ['Bảng áp dụng từ', 'Rates effective'], backcom_rates_updated: ['Cập nhật mức hoàn', 'Rates updated'], rebate_payout: ['Chu kỳ trả hoàn', 'Rebate payout'],
  rebate_payout_time: ['Giờ trả', 'Payout time'], rebate_payout_method: ['Nơi nhận hoàn', 'Credited to'], rebate_min_payout_usd: ['Hoàn tối thiểu (USD)', 'Minimum rebate (USD)'],
  rebate_payment_currency: ['Tiền trả hoàn', 'Payout currency'], rebate_exclusions: ['Không được hoàn khi', 'Rebate exclusions'], rebate_existing_account: ['Tài khoản đã có', 'Existing account'],
  backcom_traders_joined: ['Trader đã tham gia (BackComTrader công bố)', 'Traders joined (BackComTrader figure)'], company_entity: ['Pháp nhân vận hành', 'Operating company'], address: ['Địa chỉ', 'Address'],
  governing_law: ['Luật áp dụng', 'Governing law'], supported_brokers: ['Sàn Forex hỗ trợ', 'Supported brokers'], supported_exchanges: ['Sàn crypto hỗ trợ', 'Supported exchanges'],
  rebate_share_pct: ['Tỷ lệ hoàn', 'Rebate share'], xauusd_rebate: ['Hoàn vàng XAUUSD', 'Gold XAUUSD rebate'], eurusd_rebate: ['Hoàn EURUSD', 'EURUSD rebate'],
  payout_frequency: ['Lịch trả', 'Payout schedule'], payout_methods: ['Cách nhận tiền', 'Payout methods'], min_withdrawal_usd: ['Rút tối thiểu (USD)', 'Minimum withdrawal (USD)'],
  fees_to_user: ['Phí với trader', 'Fees to the trader'], transparency: ['Minh bạch bảng hoàn', 'Rate transparency'], languages: ['Ngôn ngữ', 'Languages'], support_channels: ['Kênh hỗ trợ', 'Support channels'],
  referral_program: ['Giới thiệu bạn bè', 'Referral program'], vip_program: ['Chương trình VIP', 'VIP program'], tracking_dashboard: ['App theo dõi', 'Tracking app'],
  terms_published: ['Điều khoản', 'Terms of service'], social_profiles: ['Mạng xã hội', 'Social profiles'], stated_trademark: ['Nhãn hiệu (tự công bố)', 'Trademark (stated)'], headquarters: ['Trụ sở', 'Headquarters'],
};
const flabel = (lang, k) => (FIELD_LABEL[k] ? FIELD_LABEL[k][lang === 'vi' ? 0 : 1] : k);
const TABLE_FIELDS = new Set(['regulators', 'account_types', 'deposit_methods', 'withdrawal_methods', 'xauusd_rebate', 'eurusd_rebate', 'rebate_share_pct', 'payout_frequency', 'payout_methods', 'withdrawal_terms', 'referral_program']);
const VI_HIDE_FIELDS = new Set(['supported_exchanges']);
/** Field rows visible in one language (VI drops crypto items when VI_CRYPTO is off). */
function fieldView(lang, e, k) {
  const f = e.fields[k];
  if (lang === 'vi' && !VI_CRYPTO && e.type === 'rebate-platform') {
    if (VI_HIDE_FIELDS.has(k)) return null;
    if (Array.isArray(f.value)) { const it = pItems(lang, e, k); return it.length ? { ...f, value: it.map(({ x }) => x) } : null; }
  }
  return f;
}
const COL = { name: ['Tên', 'Name'], country: ['Quốc gia', 'Country'], entity: ['Pháp nhân', 'Entity'], license: ['Giấy phép', 'Licence'], note: ['Ghi chú', 'Note'], type: ['Loại', 'Type'],
  account: ['Tài khoản', 'Account'], broker: ['Sàn', 'Broker'], rebate: ['Mức hoàn', 'Rebate'], unit: ['Đơn vị', 'Unit'], venue: ['Sàn', 'Venue'], schedule: ['Lịch', 'Schedule'], method: ['Phương thức', 'Method'],
  min_usd: ['Tối thiểu (USD)', 'Min (USD)'], max_usd: ['Tối đa (USD)', 'Max (USD)'], min: ['Tối thiểu', 'Min'], max: ['Tối đa', 'Max'], time: ['Thời gian', 'Time'], fee: ['Phí', 'Fee'], fact: ['Nội dung', 'Statement'],
  scope: ['Phạm vi', 'Scope'], max_pct: ['Tối đa (%)', 'Max (%)'], pct: ['%', '%'], basis: ['Cơ sở', 'Basis'], value: ['Giá trị', 'Value'], min_deposit_usd: ['Nạp tối thiểu (USD)', 'Min deposit (USD)'],
  spread_from_pips: ['Spread từ (pip)', 'Spread from (pips)'], commission_per_lot_side_usd: ['Phí/lot/chiều (USD)', 'Commission/lot/side (USD)'], commission: ['Phí hoa hồng', 'Commission'], max_leverage: ['Đòn bẩy', 'Leverage'],
  currencies: ['Tiền tệ', 'Currencies'], platform: ['Nền tảng', 'Platform'], product: ['Sản phẩm', 'Product'], paid_by: ['Bên trả', 'Paid by'], destination: ['Nơi nhận', 'Credited to'] };
function objTable(lang, e, k, f, notes) {
  const items = f.value.map((x) => (typeof x === 'object' && x ? x : { value: x }));
  const keys = [...new Set(items.flatMap((x) => Object.keys(x)))].filter((x) => x !== 'source' && x !== 'register_check');
  const head = [...keys.map((kk) => COL[kk]?.[lang === 'vi' ? 0 : 1] || kk), UI.src[lang]];
  if (k === 'regulators') head.splice(head.length - 1, 0, lang === 'vi' ? 'Tra cứu cơ quan quản lý' : 'Register lookup');
  const rows2 = items.map((x) => {
    const r = keys.map((kk) => (x[kk] == null ? '—' : typeof x[kk] === 'object' ? (Array.isArray(x[kk]) ? x[kk].join(', ') : objStr(x[kk])) : String(x[kk])));
    if (k === 'regulators') r.push(x.register_check ? `${x.register_check.result}` : '—');
    r.push(notes.fn(x.source || f.source, f.checked));
    return r;
  });
  return { table: { head, rows: rows2 } };
}
function rebatePivot(lang, e, notes) {
  const rs = rows(e);
  const accs = [...new Set(rs.map((r) => r.account))];
  const prods = [...new Set(rs.map((r) => r.product))];
  const fnm = notes.fn(e.fields.backcom_rebate.source, e.fields.backcom_rebate.checked);
  return { table: { head: [L(lang, 'Sản phẩm', 'Product'), ...accs], rows: prods.map((p) => [prodName(lang, p) + fnm, ...accs.map((a) => { const r = rs.find((x) => x.product === p && x.account === a); return r ? `${fmt(r.rebate)} ${r.unit}${r.basis === 'spread-based estimate' ? ' ≈' : ''}` : '—'; })]) } };
}

// ---- entity pages
function entityPage(lang, e) {
  const notes = new Notes();
  const blocks = [{ h1: e.name }];
  const sum = e.summary?.[lang] || (lang === 'en' ? null : null);
  if (sum) blocks.push({ p: sum });
  const typeLabel = UI.types[e.type][lang];
  const mainUrl = e.type === 'broker' ? `${BASE_MAIN}/${lang}/broker/${e.slug}` : e.type === 'exchange' ? `${BASE_MAIN}/en/exchange/${e.slug}` : e.slug === 'backcom' ? `${BASE_MAIN}/${lang}` : null;
  blocks.push({ p: `${typeLabel} · ${UI.website[lang]}: [${e.website}](${e.website})${mainUrl ? ` · [${UI.main[lang]}](${mainUrl})` : ''} · ${UI.dataDate[lang]}: ${DATA_DATE}` });
  const simple = [], tables = [];
  for (const k of Object.keys(e.fields)) {
    const f = fieldView(lang, e, k); if (!f) continue;
    if (k === 'backcom_rebate' && e.type === 'broker') { tables.push({ h2: flabel(lang, k) }, rebatePivot(lang, e, notes)); if (e.fields[k].note) tables.push({ p: e.fields[k].note }); continue; }
    if (TABLE_FIELDS.has(k) && Array.isArray(f.value) && f.value.some((x) => typeof x === 'object')) { tables.push({ h2: flabel(lang, k) }, objTable(lang, e, k, f, notes)); if (f.note) tables.push({ p: f.note }); continue; }
    if (k === 'backcom_rebate') { tables.push({ h2: flabel(lang, k) }, objTable(lang, e, k, f, notes)); continue; }
    let val = Array.isArray(f.value) ? f.value.map((x) => (typeof x === 'object' ? objStr(x) : x)).join(', ') : typeof f.value === 'object' ? objStr(f.value) : typeof f.value === 'number' && !/founded|year/.test(k) ? fmt(f.value) : String(f.value);
    if (f.note) val += ` (${f.note})`;
    simple.push([flabel(lang, k), val, notes.fn(f.source, f.checked)]);
  }
  blocks.push({ h2: L(lang, 'Dữ kiện chính', 'Key facts') }, { table: { head: [UI.field[lang], UI.value[lang], UI.src[lang]], rows: simple } }, ...tables);
  const unk = (e.unknown || []).filter((k) => !(lang === 'vi' && !VI_CRYPTO && VI_HIDE_FIELDS.has(k)));
  if (unk.length) blocks.push({ h2: UI.unknown[lang] }, { p: unk.map((k) => flabel(lang, k.split('.')[0]) + (k.includes('.') ? ` (${k.split('.').slice(1).join('.')})` : '')).join(', ') });
  const peers = byType(e.type).filter((x) => x !== e && inLang(lang, x));
  if (peers.length) blocks.push({ h2: UI.compareWith[lang] }, { p: peers.map((x) => lnk(x.name, 'compare', lang, pid(e, x))).join(' · ') });
  if (BROKER_GUIDES[e.slug]) blocks.push({ p: lnk(GUIDES[`${e.slug}-rebates`][lang], 'guides', lang, `${e.slug}-rebates`) });
  const its = INTENTS.filter((it) => it.lang === lang && it.topic === e.slug && !/-rate-\d+$|-rebate-acc-/.test(it.id)).slice(0, 25);
  if (its.length) blocks.push({ h2: UI.questions[lang] }, { qa: its.map((it) => ({ q: it.questions[0], a: it.answer, anchor: it.id })) }, { p: lnk(L(lang, 'Tất cả câu hỏi về ', 'All questions about ') + e.name, 'questions', lang, e.slug) });
  blocks.push({ notes, checkedLabel: UI.checked[lang], notesLabel: UI.sources[lang] });
  const faq = its.slice(0, 20).map((it) => ({ q: it.questions[0], a: it.answer }));
  const org = { '@type': 'Organization', name: e.name, url: e.website, ...(e.aliases?.length ? { alternateName: e.aliases } : {}), ...(has(e, 'founded') ? { foundingDate: String(e.fields.founded.value) } : {}), ...(has(e, 'address') ? { address: e.fields.address.value } : {}), ...(has(e, 'company_entity') ? { legalName: e.fields.company_entity.value } : {}) };
  const overview = L(lang, `Hồ sơ ${e.name} trên BackComTrader: bảng dữ kiện, liên kết nguồn, ngày kiểm tra và các trang so sánh liên quan.`, `${e.name} fact sheet on BackComTrader: verified fields, source links, check dates and related side-by-side comparisons.`);
  const desc = sum && sum.length >= 70 && sum.length <= 155 ? sum : overview;
  return { blocks, title: `${e.name}: ${L(lang, 'dữ kiện có nguồn', 'sourced facts')}`, desc, jsonld: [{ '@type': 'ItemPage', about: org }, faqLd(faq)] };
}
const faqLd = (faq) => (faq.length ? { '@type': 'FAQPage', mainEntity: faq.map(({ q, a }) => ({
  '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: inlineHtml(a) },
})) } : null);

// ---- comparison pages
const COMPARISONS = [];
function citedIntent(lang, it, notes) {
  const source = L(lang, / Nguồn: .*?\. Dữ liệu kiểm tra ngày /, / Source: .*?\. Data checked /);
  if (it.decision?.motif === 'eligibility') {
    const disclosure = L(lang,
      'BackComTrader công bố nội dung này và có thể nhận hoa hồng giới thiệu từ sàn.',
      'BackComTrader publishes this content and may earn broker referral commissions.');
    const credit = it.sources.map((url) => `[${new URL(url).hostname}](${url})`).join(' · ');
    const answer = it.answer.split(L(lang, ' Nguồn:', ' Source:'), 1)[0];
    return { q: it.questions[0], a: `${answer} ${disclosure} ${credit}`,
      anchor: it.id, decision: it.decision };
  }
  const citations = notes.fnRefs(it.facts);
  const checked = L(lang, ' Dữ liệu kiểm tra ngày ', ' Data checked ');
  const credit = citations ? ` ${UI.sources[lang]} ${citations}.` : '';
  return { q: it.questions[0], a: it.answer.replace(source, credit + checked), anchor: it.id, decision: it.decision };
}

function comparePage(lang, a, b) {
  const notes = new Notes();
  const rowsC = compareRows(lang, a, b);
  const blocks = [{ h1: `${a.name} vs ${b.name}` }, { p: `${UI.types[a.type][lang]} · ${UI.dataDate[lang]}: ${DATA_DATE} · ${lnk(a.name, 'entities', lang, a.slug)} · ${lnk(b.name, 'entities', lang, b.slug)}` }];
  const tableRows = rowsC.map((r) => [r.label, r.a ? show(r.a) + notes.fnRefs(r.a.refs) : L(lang, 'chưa xác minh', 'unknown'), r.b ? show(r.b) + notes.fnRefs(r.b.refs) : L(lang, 'chưa xác minh', 'unknown'), r.leader ? `${E[r.leader].name} (${r.direction})` : '—']);
  const metrics = {
    broker: ['min_deposit', 'platforms', 'payout', 'register', 'founded'],
    exchange: ['x_spot_taker', 'x_futures_taker', 'payout', 'founded'],
    'rebate-platform': ['p_minw', 'p_payout', 'p_methods', 'p_company', 'p_brokers', 'founded'],
  };
  const summary = metrics[a.type]
    .map((key) => rowsC.find((row) => row.key === key))
    .filter((row) => row?.a?.refs.length && row?.b?.refs.length)
    .map((row) => ({ row, first: show(row.a), second: show(row.b) }))
    .filter(({ first, second }) => first.length + second.length <= 180)
    .slice(0, 3)
    .map(({ row, first, second }) => `**${row.label}:** ${a.name} — ${first}${notes.fnRefs(row.a.refs)} · ${b.name} — ${second}${notes.fnRefs(row.b.refs)}.`);
  if (summary.length) blocks.push({ h2: L(lang, 'So sánh nhanh', 'At a glance') }, { ul: summary });
  blocks.push({ h2: L(lang, 'Bảng đối chiếu dữ kiện', 'Comparison table') }, { table: { head: [UI.field[lang], a.name, b.name, UI.leader[lang]], rows: tableRows } });
  blocks.push({ p: L(lang, 'Cột "Bên dẫn" chỉ nêu bên có số cao/thấp hơn theo trường đó, không phải đánh giá tổng thể.', 'The "Leader" column only names which side is higher or lower on that field; it is not an overall verdict.') });
  if (a.type === 'broker') blocks.push(
    { h2: L(lang, 'So sánh chi phí sau hoàn', 'Compare costs after rebates') },
    { p: L(lang, `So ${a.name} và ${b.name} trên cùng sản phẩm, cùng quy mô hợp đồng và cùng khối lượng. Lấy spread thực tế và commission cả vòng lệnh từ lịch sử giao dịch, rồi trừ số tiền hoàn ghi có của từng tài khoản.`, `Compare ${a.name} and ${b.name} on the same instrument, contract size and volume. Use the spread actually paid and round-turn commission from trade history, then deduct the rebate credited to each account.`) },
    { p: lnk(GUIDES['forex-rebate-providers'][lang], 'guides', lang, 'forex-rebate-providers') },
    { ul: [a, b].filter((e) => BROKER_GUIDES[e.slug]).map((e) => lnk(GUIDES[`${e.slug}-rebates`][lang], 'guides', lang, `${e.slug}-rebates`)) },
  );
  if (pid(a, b) === 'backcom-vs-backcomhub') blocks.push({
    p: lnk(GUIDES['backcom-vs-backcomhub-exness-pro-quotes'][lang], 'guides', lang, 'backcom-vs-backcomhub-exness-pro-quotes'),
  });
  if (pid(a, b) === 'backcom-vs-backcom-vn') blocks.push({
    p: lnk(GUIDES['exness-extra-reward-comparison'][lang], 'guides', lang, 'exness-extra-reward-comparison'),
  });
  const reviewed = providerComparisonLinks.get(pid(a, b));
  if (reviewed) blocks.push({ p: lnk(GUIDES[reviewed.guide][lang], 'guides', lang, reviewed.guide, reviewed.anchor) });
  const faq = INTENTS.filter((it) => it.lang === lang && it.pair === pid(a, b))
    .map((it) => citedIntent(lang, it, notes));
  const standard = faq.filter((entry) => !entry.decision);
  if (standard.length) blocks.push({ h2: UI.questions[lang] }, { qa: standard });
  if (faq.some((entry) => entry.decision) && (a.slug === 'backcom' || b.slug === 'backcom')) {
    blocks.push({ p: L(lang,
      'BackComTrader tham gia chương trình đối tác và công bố trang đối chiếu này. So từng tiêu chí theo nguồn và điều kiện tài khoản.',
      'BackComTrader participates in affiliate programs and publishes this comparison. Check each criterion against its source and account terms.') });
  }
  const shared = faq.filter((entry) => entry.decision?.brokers.length > 1);
  if (shared.length) blocks.push({
    h2: L(lang, 'Tiêu chí áp dụng cho nhiều sàn', 'Criteria shared across brokers'), anchor: 'shared-scenarios',
  }, { qa: shared });
  for (const broker of byType('broker')) {
    const entries = faq.filter((entry) => entry.decision?.brokers.length === 1 && entry.decision.brokers[0] === broker.slug);
    if (!entries.length) continue;
    blocks.push({ h2: L(lang, `Tình huống hoàn phí ${broker.name}`, `${broker.name} rebate scenarios`), anchor: `scenarios-${broker.slug}` },
      { qa: entries });
  }
  blocks.push({ notes, checkedLabel: UI.checked[lang], notesLabel: UI.sources[lang] });
  if (lang === 'en' || !COMPARISONS.some((c) => c.id === pid(a, b))) {
    const ex = COMPARISONS.find((c) => c.id === pid(a, b));
    const entry = ex || { id: pid(a, b), type: a.type, a: a.slug, b: b.slug, data_date: DATA_DATE, langs: [], rows: [] };
    entry.langs.push(lang);
    if (lang === 'en' || !ex) entry.rows = rowsC.map((r) => ({ field: r.key, label: r.label, a: r.a ? { value: show(r.a), sources: r.a.refs.map((x) => resolveRef(x)?.source).filter((v, i, s) => v && s.indexOf(v) === i) } : null, b: r.b ? { value: show(r.b), sources: r.b.refs.map((x) => resolveRef(x)?.source).filter((v, i, s) => v && s.indexOf(v) === i) } : null, leader: r.leader, direction: r.direction }));
    if (!ex) COMPARISONS.push(entry);
  } else COMPARISONS.find((c) => c.id === pid(a, b)).langs.push(lang);
  const item = (e, i) => ({ '@type': 'ListItem', position: i + 1, item: { '@type': 'Organization', name: e.name, url: e.website } });
  const lead = a.type === 'broker'
    ? L(lang, `Để so ${a.name} và ${b.name}, đối chiếu cùng mã giao dịch, quy mô hợp đồng và loại tài khoản. So chi phí spread và commission trước khi trừ khoản hoàn thực nhận.`,
      `To compare ${a.name} and ${b.name}, match the instrument, contract size and account type. Compare spread and commission before deducting the rebate actually credited.`)
    : L(lang, `Đối chiếu ${a.name} và ${b.name} theo từng tiêu chí và nguồn trong bảng. Dùng thông tin áp dụng cho đúng tài khoản và nơi ghi có.`,
      `Compare ${a.name} and ${b.name} one criterion at a time using the cited table. Check the terms for the actual account and payout destination.`);
  return { blocks, lead, title: `${a.name} vs ${b.name}: ${L(lang, 'so sánh theo số liệu', 'data comparison')}`, desc: L(lang, `So sánh ${a.name} và ${b.name} theo dữ kiện có nguồn, ngày ${DATA_DATE}.`, `${a.name} vs ${b.name} compared on sourced facts, ${DATA_DATE}.`), jsonld: [{ '@type': 'ItemList', name: `${a.name} vs ${b.name}`, itemListElement: [item(a, 0), item(b, 1)] }, faqLd(standard)] };
}

// ---- ranking pages
function rankingPage(lang, r, data) {
  const notes = new Notes();
  const blocks = [{ h1: r.title[lang] }, { p: `**${UI.criterion[lang]}:** ${r.criterion[lang]}` }, { p: `${UI.dataDate[lang]}: ${DATA_DATE}. ${L(lang, 'Thứ tự chỉ theo trường trên; không phải đánh giá tổng thể.', 'Ordered by that field only; not an overall verdict.')}` }];
  let rank = 0, prev = null;
  const rowsR = data.items.map((it, i) => { if (it.num !== prev) { rank = i + 1; prev = it.num; } const link = PAGES.has(pageKey('entities', lang, it.e.slug)) ? lnk(it.e.name, 'entities', lang, it.e.slug) : it.e.name; return [String(rank), link, `${it.display}${unitTxt(r, it)}`, it.detail || '—', notes.fnRefs(it.refs)]; });
  blocks.push({ table: { head: [UI.rank[lang], UI.entity[lang], UI.value[lang], UI.detail[lang], UI.src[lang]], rows: rowsR } });
  if (data.unknown.length) blocks.push({ h2: UI.unknownList[lang] }, { p: data.unknown.map((e) => e.name).join(', ') });
  const its = INTENTS.filter((it) => it.lang === lang && it.ranking === r.id);
  if (its.length) blocks.push({ h2: UI.questions[lang] }, { qa: its.map((it) => ({
    ...citedIntent(lang, it, notes), alt: it.questions.slice(1), altLabel: UI.alt[lang],
  })) });
  blocks.push({ notes, checkedLabel: UI.checked[lang], notesLabel: UI.sources[lang] });
  const list = { '@type': 'ItemList', name: r.title[lang], itemListOrder: r.dir === 'high' ? 'https://schema.org/ItemListOrderDescending' : 'https://schema.org/ItemListOrderAscending', itemListElement: data.items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.e.name, ...(PAGES.has(pageKey('entities', lang, it.e.slug)) ? { url: `${HUB_BASE}/${htmlPath('entities', lang, it.e.slug)}` } : {}) })) };
  const criterion = r.criterion[lang];
  const desc = criterion.length >= 70 && criterion.length <= 155 ? criterion : L(lang, `${r.title[lang]}. Xem bảng xếp hạng, tiêu chí đối chiếu và nguồn dữ kiện trên BackComTrader.`, `${r.title[lang]}. See the ranking table, comparison method and source links on BackComTrader.`);
  const lead = L(lang, `Bảng xếp ${data.items.length} lựa chọn theo đúng một tiêu chí (dữ liệu ngày ${DATA_DATE}). ${criterion}`,
    `This table orders ${data.items.length} options by one criterion only (data dated ${DATA_DATE}). ${criterion}`);
  return { blocks, lead, title: r.title[lang], desc, jsonld: [list, faqLd(its.map((it) => ({ q: it.questions[0], a: it.answer })))] };
}

// ---- topic pages
function topicTitle(lang, t) {
  if (E[t]) return L(lang, `Hỏi đáp về ${E[t].name}`, `${E[t].name}: questions and answers`);
  const m = { 'compare-broker': ['So sánh sàn Forex: hỏi đáp', 'Broker comparisons: Q&A'], 'compare-exchange': ['So sánh sàn crypto: hỏi đáp', 'Exchange comparisons: Q&A'], 'compare-rebate-platform': ['So sánh nền tảng hoàn phí: hỏi đáp', 'Rebate platform comparisons: Q&A'], rankings: ['Xếp hạng: hỏi đáp', 'Rankings: Q&A'], 'choosing-a-rebate-platform': ['Chọn nền tảng hoàn phí', 'Choosing a rebate platform'] }[t];
  return m ? m[lang === 'vi' ? 0 : 1] : t;
}
function topicPage(lang, t, sourceIntents) {
  const its = sourceIntents.filter((it) => !it.decision || !it.pair);
  const blocks = [{ h1: topicTitle(lang, t) }, { p: `${UI.dataDate[lang]}: ${DATA_DATE}. ${L(lang, 'Mỗi câu trả lời tính từ dữ kiện có nguồn; nguồn ghi ở cuối câu trả lời.', 'Each answer is computed from sourced facts; sources are named at the end of each answer.')}${E[t] ? ' ' + lnk(L(lang, 'Bảng dữ kiện', 'Fact sheet'), 'entities', lang, t) : ''}` }];
  if (t === 'compare-rebate-platform') {
    blocks.push({ h2: L(lang, 'So sánh theo từng quyết định', 'Compare by decision') },
      { ul: priorityComparisons(lang) });
  }
  const groups = new Map();
  const notes = new Notes();
  for (const it of its) { const g = it.pair || it.ranking || ''; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(it); }
  for (const [g, list] of groups) {
    if (g) blocks.push({ h2: it2title(lang, g) });
    blocks.push({ qa: list.map((it) => ({
      ...citedIntent(lang, it, notes), ...(!it.decision && { alt: it.questions.slice(1), altLabel: UI.alt[lang] }),
    })) });
  }
  if (notes.list.length) blocks.push({ notes, checkedLabel: UI.checked[lang], notesLabel: UI.sources[lang] });
  const title = topicTitle(lang, t);
  const desc = L(lang, `${title}. Tra cứu câu trả lời trên BackComTrader kèm nguồn dữ kiện và ngày kiểm tra.`, `${title}. Find BackComTrader answers with source references and verification dates for the facts used.`);
  const faq = blocks.flatMap((block) => block.qa ?? []).filter(({ decision }) => !decision).slice(0, 60);
  return { blocks, title, desc, jsonld: [faqLd(faq)] };
}
function it2title(lang, g) {
  const c = COMPARISONS.find((x) => x.id === g);
  if (c) return lnk(`${E[c.a].name} vs ${E[c.b].name}`, 'compare', lang, g);
  const r = RANKINGS.find((x) => x.id === g);
  return r ? lnk(r.title[lang], 'rankings', lang, g) : g;
}

// =====================================================================================================
// WRITE
// =====================================================================================================
rmSync(OUT, { recursive: true, force: true });
const W = (rel, content) => { const p = join(OUT, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, content); };

// register pages first (so links can be validated), then build
const plan = []; // {kind, lang, id, build}
// topic tags: a page gets the tags its address or title names; each tag has a listing page per language
const TAGS = [
  { id: 'exness', vi: 'Exness', en: 'Exness', re: /exness/i },
  { id: 'xm', vi: 'XM', en: 'XM', re: /\bxm\b|xmglobal/i },
  { id: 'vantage', vi: 'Vantage', en: 'Vantage', re: /vantage/i },
  { id: 'backcomtrader', vi: 'BackComTrader', en: 'BackComTrader', re: /backcomtrader|backcom-vn/i },
  { id: 'xauusd', vi: 'Vàng XAUUSD', en: 'XAUUSD gold', re: /xauusd|gold|vàng/i },
  { id: 'eurusd', vi: 'EURUSD', en: 'EURUSD', re: /eurusd/i },
  { id: 'ib', vi: 'IB và liên kết tài khoản', en: 'IB and account linking', re: /\bib\b|partner|affiliat|sign-?up|\blink|đối tác|liên kết/i },
  { id: 'payments', vi: 'Thanh toán và đối soát', en: 'Payouts and reconciliation', re: /pay|withdraw|not-received|reconcil|wallet|statement|calendar|thanh toán|rút|đối soát/i },
  { id: 'accounts', vi: 'Loại tài khoản', en: 'Account types', re: /account|standard|\bpro\b|cent|tài khoản/i },
  { id: 'costs', vi: 'Chi phí và spread', en: 'Costs and spread', re: /spread|cost|\bfee|swap|commission|chi phí|phí/i },
  { id: 'metatrader', vi: 'MetaTrader MT4 và MT5', en: 'MetaTrader MT4 and MT5', re: /mt4|mt5|metatrader/i },
  { id: 'platforms', vi: 'Nền tảng hoàn phí', en: 'Rebate platforms', re: /backcomhub|dctoptrade|fastfxrebate|fxrebateclub|highfxrebates|tetherback|tethermax|trade-reclaim|platform|nền tảng/i },
  { id: 'brokers', vi: 'Sàn Forex/CFD', en: 'Forex/CFD brokers', re: /broker|sàn/i },
  { id: 'rankings', vi: 'Xếp hạng theo số liệu', en: 'Rankings by measured field', re: /ranking|xếp hạng/i },
  { id: 'rebates', vi: 'Hoàn phí và backcom', en: 'Rebates', re: /rebate|backcom|hoàn/i },
];
const tagsFor = (p, title) => TAGS.filter((t) => t.re.test(`${p.id} ${title}`)).map((t) => t.id).slice(0, 4);
function tagPage(lang, tag) {
  const listed = SITEMAP.filter((x) => x.lang === lang && x.tags?.includes(tag.id));
  const title = L(lang, `Chủ đề: ${tag.vi}`, `Topic: ${tag.en}`);
  const desc = L(lang, `${listed.length} bài trong kho kiến thức nói về ${tag.vi}, mỗi bài dẫn nguồn và ngày dữ liệu riêng.`,
    `${listed.length} pages in this knowledge hub cover ${tag.en}; each one cites its sources and data date.`);
  const blocks = [{ h1: title }, { summary: { label: L(lang, 'Tóm tắt', 'In brief'), text: desc } },
    { h2: L(lang, 'Các bài trong chủ đề', 'Pages in this topic') },
    { ul: listed.map((x) => lnk(x.title, x.kind, lang, x.id)) }];
  return { blocks, title, desc, jsonld: [{ '@type': 'CollectionPage', name: title, description: desc }] };
}
function topicsPage(lang) {
  const title = L(lang, 'Tất cả chủ đề', 'All topics');
  const desc = L(lang, 'Danh sách chủ đề trong kho kiến thức BackComTrader, mỗi chủ đề kèm số bài đang có.',
    'Every topic in the BackComTrader knowledge hub, with the number of pages filed under each one.');
  const blocks = [{ h1: title }, { summary: { label: L(lang, 'Tóm tắt', 'In brief'), text: desc } },
    { h2: L(lang, 'Chủ đề', 'Topics') },
    { ul: TAGS.map((tag) => lnk(`${tag[lang]} (` + SITEMAP.filter((x) => x.lang === lang && x.tags?.includes(tag.id)).length + ')', 'tags', lang, tag.id)) }];
  return { blocks, title, desc, jsonld: [{ '@type': 'CollectionPage', name: title, description: desc }] };
}
function directoryPage(lang) {
  const title = L(lang, 'Sơ đồ trang', 'Site map');
  const desc = L(lang, 'Toàn bộ bài trong kho kiến thức BackComTrader, xếp theo chủ đề lớn để tìm nhanh bằng mắt.',
    'Every page in the BackComTrader knowledge hub, grouped by section so it can be scanned quickly.');
  const articles = SITEMAP.filter((x) => x.lang === lang && !LISTING.includes(x.kind));
  const blocks = [{ h1: title }, { summary: { label: L(lang, 'Tóm tắt', 'In brief'), text: desc } }];
  for (const section of knowledgeSections) {
    const listed = articles.filter((x) => sectionOf(x) === section.id);
    if (listed.length) blocks.push({ h2: section.name[lang] }, { ul: listed.map((x) => lnk(x.title, x.kind, lang, x.id)) });
  }
  return { blocks, title, desc, jsonld: [{ '@type': 'CollectionPage', name: title, description: desc }] };
}
// words a reader actually sees in an article
function wordsOf(blocks) {
  const parts = blocks.flatMap((b) => [b.h1, b.h2, b.h3, b.p, b.summary?.text, ...(b.ul || []), ...(b.ol || []),
    ...(b.table ? [...b.table.head, ...b.table.rows.flat()] : []), ...(b.qa || []).flatMap((q) => [q.q, q.a]),
    ...(b.cards || []).flatMap((c) => [c.label, c.note])]);
  return parts.filter(Boolean).join(' ').replace(/\[\^\d+\]/g, ' ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').split(/\s+/).filter(Boolean).length;
}
const KIND_LABEL = { guides: ['Hướng dẫn', 'Guide'], compare: ['So sánh', 'Comparison'], rankings: ['Xếp hạng', 'Ranking'], entities: ['Hồ sơ', 'Profile'], questions: ['Hỏi đáp', 'Q&A'] };
for (const lang of LANGS) {
  plan.push({ kind: 'index', lang, id: 'index' });
  for (const section of knowledgeSections) plan.push({ kind: 'sections', lang, id: section.id, build: () => sectionPage(lang, section) });
  for (const id of Object.keys(GUIDES)) plan.push({ kind: 'guides', lang, id, build: () => guidePage(lang, id) });
  for (const e of ENTS) if (inLang(lang, e)) plan.push({ kind: 'entities', lang, id: e.slug, build: () => entityPage(lang, e) });
  for (const t of TYPES) for (const [a, b] of pairs(byType(t).filter((e) => inLang(lang, e)))) plan.push({ kind: 'compare', lang, id: pid(a, b), build: () => comparePage(lang, a, b) });
  for (const r of RANKINGS) { const d = rankingData(lang, r); if (d) plan.push({ kind: 'rankings', lang, id: r.id, build: () => rankingPage(lang, r, d), r }); }
  const topics = [...new Set(INTENTS.filter((it) => it.lang === lang).map((it) => it.topic))];
  for (const t of topics) plan.push({ kind: 'questions', lang, id: t, build: () => topicPage(lang, t, INTENTS.filter((it) => it.lang === lang && it.topic === t)) });
  for (const tag of TAGS) plan.push({ kind: 'tags', lang, id: tag.id, build: () => tagPage(lang, tag) });
  plan.push({ kind: 'tags', lang, id: 'all-topics', build: () => topicsPage(lang) });
  plan.push({ kind: 'tags', lang, id: 'all-pages', build: () => directoryPage(lang) });
}
for (const p of plan) PAGES.set(pageKey(p.kind, p.lang, p.id), p);
const counterpart = (p) => LANGS.filter((l) => PAGES.has(pageKey(p.kind, l, p.id)));

// hub.css from brand tokens v2 when present
const chooserUrl = `${HUB_BASE}/html/index.html`;
const hubAlternates = (p) => {
  const urls = Object.fromEntries(counterpart(p).map((l) => [l, `${HUB_BASE}/${htmlPath(p.kind, l, p.id)}`]));
  return { ...urls, 'x-default': p.kind === 'index' ? chooserUrl : urls.en || urls[p.lang] };
};

function htmlDoc(lang, p, page, path) {
  const langs = counterpart(p);
  const abs = (l) => `${HUB_BASE}/${htmlPath(p.kind, l, p.id)}`;
  const css = posix.relative(posix.dirname(path), 'html/assets/hub.css');
  const md = posix.relative(posix.dirname(path), mdPath(p.kind, lang, p.id));
  const publisher = { '@type': 'Organization', '@id': ENTITY.id, name: ENTITY.name, url: ENTITY.url, sameAs: ENTITY.sameAs };
  const pageTypes = ['ItemPage', 'WebPage', 'CollectionPage'];
  const schema = (page.jsonld || []).filter(Boolean);
  if (!schema.some((x) => pageTypes.includes(x['@type']))) schema.push({ '@type': 'WebPage', name: page.title, description: page.desc });
  const shareImage = `${BASE_MAIN}/assets/img/brand/og-home-${lang}.jpg`;
  if (!LISTING.includes(p.kind)) schema.push({ '@type': 'Article', headline: page.title.slice(0, 110), description: page.desc,
    mainEntityOfPage: { '@id': `${abs(lang)}#webpage` }, inLanguage: lang, publisher, author: publisher, image: shareImage, dateModified: page.updated || DATA_DATE,
    ...(page.keywords ? {
      keywords: page.keywords,
      about: page.keywords.map((name) => ({ '@type': 'Thing', name })),
    } : {}),
  });
  if (!LISTING.includes(p.kind) && !schema.some((x) => x['@type'] === 'FAQPage')) {
    // the same questions and answers the page shows, nothing added
    const shown = page.blocks.flatMap((block) => block.qa ?? []).slice(0, 30);
    if (shown.length) schema.push(faqLd(shown.map((x) => ({ q: headingText(x.q), a: headingText(x.a) }))));
  }
  if (p.kind !== 'index') {
    const section = knowledgeSections.find((item) => item.id === sectionOf(p));
    const list = [
      [HUB_NAME[lang], `${HUB_BASE}/${htmlPath('index', lang, 'index')}`],
      [section.name[lang], `${HUB_BASE}/${htmlPath('sections', lang, section.id)}`],
    ];
    if (p.kind !== 'sections') list.push([page.title, abs(lang)]);
    schema.push({ '@type': 'BreadcrumbList', itemListElement: list.map(([name, item], index) => ({
      '@type': 'ListItem', position: index + 1, name, item,
    })) });
  }
  const lds = schema.map((x) => ({
    '@context': 'https://schema.org', ...x,
    ...(pageTypes.includes(x['@type']) ? { '@id': `${abs(lang)}#webpage`, url: abs(lang), inLanguage: lang, publisher, dateModified: page.updated || DATA_DATE } : {}),
  }));
  const homeRel = posix.relative(posix.dirname(path), htmlPath('index', lang, 'index'));
  const relative = (target) => posix.relative(posix.dirname(path), target);
  const methodRel = relative(htmlPath('guides', lang, 'methodology'));
  const switcher = langs.filter((l) => l !== lang).map((l) => `<a href="${relative(htmlPath(p.kind, l, p.id))}" hreflang="${l}" lang="${l}">${l === 'vi' ? 'VI' : 'EN'}</a>`).join('');
  const current = p.kind === 'index' ? null : sectionOf(p);
  const navLinks = knowledgeSections.map((section) => `<a href="${relative(htmlPath('sections', lang, section.id))}"${section.id === current ? ' aria-current="true"' : ''}>${hEsc(section.name[lang])}</a>`);
  const body = LISTING.includes(p.kind) ? resolveLinks(renderHtmlBody(page.blocks), 'html', path) : '';
  const breadcrumb = `<nav class="breadcrumbs" aria-label="${L(lang, 'Đường dẫn', 'Breadcrumb')}"><a href="${homeRel}">${L(lang, 'Kho kiến thức', 'Knowledge hub')}</a><span aria-hidden="true">/</span><a href="${relative(htmlPath('sections', lang, current))}">${hEsc(knowledgeSections.find((section) => section.id === current)?.name[lang] || '')}</a></nav>`;
  let main;
  if (p.kind === 'index') {
    const pathLinks = ['start', 'compare', 'payments'].map((id) => {
      const item = knowledgeSections.find((section) => section.id === id);
      return `<a href="${relative(htmlPath('sections', lang, id))}">${hEsc(item.name[lang])}<span aria-hidden="true">↗</span></a>`;
    }).join('');
    const listing = resolveLinks(renderHtmlBody(page.blocks.slice(2)), 'html', path);
    main = `<main id="main" class="wrap knowledge-home"><section class="hero"><div><h1>${hEsc(page.title)}</h1><div class="answer-first"><strong>${L(lang, 'Tóm tắt', 'In brief')}</strong><p>${hEsc(page.desc)}</p></div>
      <div class="hero-actions"><a class="button primary" href="${relative(htmlPath('guides', lang, 'rebate-basics'))}">${L(lang, 'Bắt đầu tìm hiểu', 'Start with the basics')}</a>
      <a class="button" href="${relative(htmlPath('sections', lang, 'compare'))}">${L(lang, 'Mở bảng so sánh', 'Open comparisons')}</a></div>
      </div><nav class="hero-path" aria-label="${L(lang, 'Việc cần làm', 'Popular tasks')}">${pathLinks}</nav></section>${listing}</main>`;
  } else if (p.kind === 'sections' || p.kind === 'tags') {
    main = `<main id="main" class="wrap knowledge-section">${breadcrumb}${body}</main>`;
  } else {
    const toc = page.headings.map(({ id, title }) => `<li><a href="#${id}">${hEsc(title)}</a></li>`).join('');
    const prompt = L(lang,
      `Đọc ${abs(lang)}. Tóm tắt câu trả lời, nêu phạm vi áp dụng, và dẫn lại nguồn mà bài sử dụng.`,
      `Read ${abs(lang)}. Summarize the answer, state its scope, and cite the sources used by the page.`);
    const copyTitle = L(lang, 'Câu hỏi để dùng với AI', 'Prompt to use with an AI assistant');
    const ask = encodeURIComponent(prompt);
    const explore = `<span class="ai-explore"><span>${L(lang, 'Hỏi AI về trang này', 'Explore with AI')}</span>`
      + `<a href="https://chatgpt.com/?q=${ask}" target="_blank" rel="noopener noreferrer nofollow">ChatGPT</a>`
      + `<a href="https://claude.ai/new?q=${ask}" target="_blank" rel="noopener noreferrer nofollow">Claude</a></span>`;
    const words = wordsOf(page.blocks);
    const section = knowledgeSections.find((item) => item.id === current);
    const articleLabel = page.articleLabel || KIND_LABEL[p.kind]?.[lang === 'vi' ? 0 : 1] || '';
    const level = page.articleLabel ? `<span>${L(lang, 'trung cấp', 'intermediate')}</span>` : '';
    const meta = `<p class="article-meta"><span>${hEsc(section?.name[lang] || '')}</span><span>${hEsc(articleLabel)}</span>${level}<span>${Math.max(1, Math.round(words / 200))} ${L(lang, 'phút đọc', 'min read')}</span><span>${words.toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')} ${L(lang, 'từ', 'words')}</span></p>`;
    const u = encodeURIComponent(abs(lang));
    const out = (href, label) => `<a href="${href}" target="_blank" rel="noopener noreferrer nofollow">${label}</a>`;
    const share = `<div class="share"><span>${L(lang, 'Chia sẻ', 'Share')}</span>${out(`https://www.facebook.com/sharer/sharer.php?u=${u}`, 'Facebook')}${out(`https://t.me/share/url?url=${u}`, 'Telegram')}${out(`https://www.linkedin.com/sharing/share-offsite/?url=${u}`, 'LinkedIn')}<button type="button" hidden data-copy-link="${abs(lang)}" data-done="${L(lang, 'Đã sao chép', 'Copied')}" data-fail="${L(lang, 'Không sao chép được', 'Copy failed')}">${L(lang, 'Sao chép liên kết', 'Copy link')}</button></div>`;
    const actions = `<div class="article-actions">${explore}<a href="${md}" type="text/markdown">Markdown</a><span class="byline">${L(lang, 'Biên soạn', 'Published by')}: <a href="${methodRel}">${hEsc(ENTITY.name)}</a></span><span>${L(lang, 'Cập nhật', 'Last updated')}: <time datetime="${page.updated || DATA_DATE}">${page.updated || DATA_DATE}</time></span><details><summary>${copyTitle}</summary><textarea readonly aria-label="${copyTitle}">${hEsc(prompt)}</textarea></details></div>`;
    const mobileToc = toc ? `<details class="mobile-toc"><summary>${L(lang, 'Trong bài này', 'On this page')}</summary><ol>${toc}</ol></details>` : '';
    const heading = resolveLinks(renderHtmlBody(page.blocks.slice(0, 1)), 'html', path);
    const answer = resolveLinks(renderHtmlBody(page.blocks.slice(1, 2)), 'html', path);
    const rest = resolveLinks(renderHtmlBody(page.blocks.slice(2)), 'html', path);
    main = `<main id="main" class="wrap reading"><nav class="rail" aria-label="${L(lang, 'Chủ đề', 'Topics')}"><strong>${L(lang, 'Chủ đề', 'Topics')}</strong><ul>${navLinks.map((link) => `<li>${link}</li>`).join('')}</ul><a href="${methodRel}">${L(lang, 'Phương pháp & nguồn', 'Method and sources')}</a></nav>
      <article>${breadcrumb}${heading}${meta}${share}${actions}${answer}${mobileToc}${rest}${(page.tags || []).length ? `<p class="topic-tags">${L(lang, 'Chủ đề', 'Tags')}: ${page.tags.map((id) => `<a href="${relative(htmlPath('tags', lang, id))}">${hEsc(TAGS.find((t) => t.id === id)[lang])}</a>`).join('')}</p>` : ''}</article>
      <nav class="on-page" aria-label="${L(lang, 'Trong bài này', 'On this page')}"><strong>${L(lang, 'Trong bài này', 'On this page')}</strong><ol>${toc}</ol></nav></main>`;
  }
  const script = relative('html/assets/search.js');
  const searchIndex = relative(`html/assets/search-${lang}.json`);
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="msvalidate.01" content="8C6C40E464245DDF60549134BBB0742D">
<title>${hEsc(page.title)}</title>
<meta name="description" content="${hEsc(page.desc)}">
<link rel="canonical" href="${abs(lang)}">
<meta property="og:type" content="${LISTING.includes(p.kind) ? 'website' : 'article'}">
<meta property="og:site_name" content="${hEsc(HUB_NAME[lang])}">
<meta property="og:title" content="${hEsc(page.title)}">
<meta property="og:description" content="${hEsc(page.desc)}">
<meta property="og:url" content="${abs(lang)}">
<meta property="og:image" content="${shareImage}">
<meta name="twitter:card" content="summary_large_image">
${langs.map((l) => `<link rel="alternate" hreflang="${l}" href="${abs(l)}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${hubAlternates(p)['x-default']}">
<link rel="alternate" type="text/markdown" href="${md}">
<link rel="stylesheet" href="${css}">
${lds.map((x) => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`).join('\n')}
</head>
<body>
<a class="skip" href="#main">${L(lang, 'Đến nội dung', 'Skip to content')}</a>
<header class="site-header"><div class="wrap header-line">
  <a class="brand" href="${homeRel}"><i aria-hidden="true">B</i><span>BackComTrader<small>${L(lang, 'Kho kiến thức', 'Knowledge hub')}</small></span></a>
  <nav class="top-nav" aria-label="${L(lang, 'Điều hướng chính', 'Main navigation')}">${navLinks.join('')}</nav>
  <div class="header-actions"><button class="search-toggle" id="knowledge-search-toggle" type="button">${L(lang, 'Tìm bài', 'Search')}</button>${switcher}</div>
</div></header>
${main}
<footer class="site-footer"><div class="wrap"><div class="footer-columns">
  <nav aria-label="${L(lang, 'Bài nên đọc', 'Essential guides')}"><strong>${L(lang, 'Bài nên đọc', 'Essential guides')}</strong>${featured.slice(0, 5).map((id) => `<a href="${relative(htmlPath('guides', lang, id))}">${hEsc(GUIDES[id][lang])}</a>`).join('')}</nav>
  <nav aria-label="${L(lang, 'Chủ đề lớn', 'Sections')}"><strong>${L(lang, 'Chủ đề lớn', 'Sections')}</strong>${navLinks.join('')}</nav>
  <nav aria-label="${L(lang, 'Tra cứu', 'Resources')}"><strong>${L(lang, 'Tra cứu', 'Resources')}</strong>
  <a href="${relative(htmlPath('tags', lang, 'all-topics'))}">${L(lang, 'Tất cả chủ đề', 'All topics')}</a><a href="${relative(htmlPath('tags', lang, 'all-pages'))}">${L(lang, 'Sơ đồ trang', 'Site map')}</a>
  <a href="${methodRel}">${L(lang, 'Cách kiểm nguồn', 'How we verify sources')}</a>
  <a href="${relative('sitemap.xml')}">Sitemap XML</a><a href="${relative('llms.txt')}">llms.txt</a><a href="${relative('ai.txt')}">ai.txt</a>
  <a href="${BASE_MAIN}/${lang}/risk-disclaimer">${L(lang, 'Cảnh báo rủi ro', 'Risk disclosure')}</a>
  <a href="${BASE_MAIN}/${lang}">BackComTrader</a></nav>
</div><p>${L(lang, 'BackComTrader công bố kho này và có thể nhận hoa hồng giới thiệu từ sàn.', 'BackComTrader publishes this hub and may earn broker referral commissions.')}</p></div></footer>
<dialog class="search-dialog" id="knowledge-search" data-index="${searchIndex}" data-empty="${L(lang, 'Không có bài phù hợp.', 'No matching pages.')}" data-error="${L(lang, 'Không tải được mục tìm kiếm.', 'Search could not load.')}">
 <form method="dialog"><button>${L(lang, 'Đóng', 'Close')}</button></form>
 <label for="knowledge-query">${L(lang, 'Tìm trong kho kiến thức', 'Search the knowledge hub')}</label>
 <input id="knowledge-query" type="search" autocomplete="off"><p role="status"></p><ol></ol>
</dialog>
<script src="${script}" defer></script>
${page.blocks.some((block) => block.netCostCalculator)
    ? `<script src="${relative('html/assets/net-cost-calculator.js')}" defer></script>` : ''}
</body>
</html>
`;
}

function priorityComparisons(lang) {
  const entries = new Map();
  for (const it of INTENTS) {
    if (it.lang !== lang || !it.pair || it.decision?.priority !== 'P0' || entries.has(it.pair)) continue;
    const [x, y] = it.pair.split('-vs-');
    entries.set(it.pair, lnk(`${E[x].name} vs ${E[y].name}`, 'compare', lang, it.pair, it.id));
  }
  return [...entries.values()];
}

const sectionOf = (page) => page.kind === 'sections' ? page.id
  : page.kind === 'guides' ? guideGroup.get(page.id) || 'compare'
    : page.kind === 'compare' || page.kind === 'rankings' ? 'compare' : 'reference';
const LISTING = ['index', 'sections', 'tags'];   // navigation pages: no article chrome

const sectionGuides = (section) => section.id === 'compare' ? [...section.guides, ...Object.keys(MARKET_GUIDES)] : section.guides;
const token = (kind, lang, id) => `@${kind}/${lang}/${id}`;
const headingText = (text) => text.replace(/\[\^\d+\]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
const answerSearchText = (text) => text.replaceAll(/\[\^\d+\]/g, '').replaceAll(/\[([^\]]+)\]\([^)]+\)/g, '');
const makeAnchor = (title) => headingText(title).toLowerCase().normalize('NFD').replace(/\p{Mark}/gu, '')
  .replaceAll('đ', 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'topic';
const targetCard = (lang, id) => ({ label: GUIDES[id][lang], target: token('guides', lang, id) });
const cardNotes = new Map();
const relatedCard = (lang, id) => {
  const key = `${lang}:${id}`;
  if (!cardNotes.has(key)) cardNotes.set(key, guidePage(lang, id).desc);
  return { ...targetCard(lang, id), note: cardNotes.get(key) };
};

// questions a page already asks as headings are marked up as its FAQ: same words, same place
function pairQuestions(source) {
  const out = [];
  for (let i = 0; i < source.length; i++) {
    const block = source[i];
    if (block.h3 && /\?\s*$/.test(block.h3) && source[i + 1]?.p) {
      const item = { q: block.h3, a: source[++i].p, anchor: `faq-${makeAnchor(block.h3)}` };
      if (out.at(-1)?.paired) out.at(-1).qa.push(item);
      else out.push({ qa: [item], paired: true });
    } else out.push(block);
  }
  return out;
}

function prepareArticle(lang, page, entry) {
  const blocks = pairQuestions(entry.blocks);
  const current = sectionOf(page);
  const section = knowledgeSections.find(({ id }) => id === current);
  const picks = sectionGuides(section).filter((id) => id !== page.id);
  const related = [...new Set([...(entry.related ?? []), ...picks.slice(0, 2), ...featured])]
    .filter((id) => id !== page.id).slice(0, 3);
  const seen = new Set(blocks.flatMap((block) => block.qa?.map((item) => item.anchor) || []));
  const body = blocks.map((block) => ({ ...block }));
  const answered = body.some((block) => block.summary);   // the page wrote its own summary
  const firstText = page.kind === 'guides' && !answered ? body.findIndex((block) => block.p) : -1;
  if (firstText !== -1) {
    body[firstText] = { summary: { label: L(lang, 'Tóm tắt', 'In brief'), text: body[firstText].p } };
  } else if (!answered) {
    body.splice(1, 0, { summary: { label: L(lang, 'Tóm tắt', 'In brief'), text: entry.lead || entry.desc } });
  }
  const short = body.find((block) => block.summary);
  const asked = body.flatMap((block) => block.qa ?? []).length;
  if (short && asked && short.summary.text.split(/\s+/).length < 12) {
    short.summary = { ...short.summary, text: `${short.summary.text} ${L(lang, `Bài trả lời ${asked} câu hỏi, dữ liệu ngày ${DATA_DATE}.`, `The page answers ${asked} questions, data dated ${DATA_DATE}.`)}` };
  }
  const firstQa = body.findIndex((block) => block.qa?.length);
  if (firstQa > 0 && !body[firstQa - 1].h2) body.splice(firstQa, 0, { h2: UI.questions[lang] });
  const relatedLabel = L(lang, 'Đọc tiếp', 'Read next');
  if (page.id !== CHOOSE_ID && page.tags?.some((tag) => tag === 'xm' || tag === 'exness')) {
    const at = body.findIndex(({ h2 }) => h2 === relatedLabel || h2 === 'Related guides');
    body.splice(at === -1 ? body.length : at, 0, { p: `${L(lang, 'Xem thêm', 'See also')}: ${lnk(GUIDES[CHOOSE_ID][lang], 'guides', lang, CHOOSE_ID)}` });
  }
  const priorRelated = body.findIndex(({ h2 }) => h2 === relatedLabel || h2 === 'Related guides');
  if (priorRelated === -1) {
    body.push({ h2: relatedLabel }, { cards: related.map((id) => relatedCard(lang, id)) });
  } else {
    const links = new Set((body[priorRelated + 1]?.ul || []).flatMap((item) => [...item.matchAll(/\]\(([^)]+)\)/g)].map((match) => match[1])));
    const cards = related.map((id) => relatedCard(lang, id)).filter((entry) => !links.has(entry.target));
    if (cards.length) body.splice(priorRelated + 2, 0, { cards });
  }
  const headings = [];
  for (const block of body) {
    const title = block.h2 || (block.notes?.list.length && block.notesLabel);
    if (!title) continue;
    const base = block.anchor || makeAnchor(title);
    let id = base;
    for (let i = 2; seen.has(id); i++) id = `${base}-${i}`;
    seen.add(id);
    block.anchor = id;
    headings.push({ id, title: headingText(title) });
  }
  return { ...entry, blocks: body, headings };
}

function sectionPage(lang, section) {
  const title = section.name[lang], desc = section.summary[lang];
  const blocks = [{ h1: title }, { summary: { label: L(lang, 'Tóm tắt', 'In brief'), text: desc } }, { h2: L(lang, 'Hướng dẫn', 'Guides') },
    { cards: sectionGuides(section).map((id) => targetCard(lang, id)) }];
  if (section.id === 'compare') {
    blocks.push({ h2: L(lang, 'Đối chiếu hoàn phí theo tình huống', 'Rebate comparisons by scenario') },
      { ul: priorityComparisons(lang) });
    const pages = plan.filter((page) => page.kind === 'compare' && page.lang === lang);
    for (const type of TYPES) {
      const listed = pages.filter((page) => E[page.id.split('-vs-')[0]].type === type);
      if (!listed.length) continue;
      blocks.push({ h2: UI.types[type][lang] }, { ul: listed.map((page) => {
        const [a, b] = page.id.split('-vs-');
        return lnk(`${E[a].name} vs ${E[b].name}`, 'compare', lang, page.id);
      }) });
    }
    blocks.push({ h2: UI.rankings[lang] }, { ul: plan.filter((p) => p.kind === 'rankings' && p.lang === lang)
      .map((p) => lnk(p.r.title[lang], 'rankings', lang, p.id)) });
  }
  if (section.id === 'reference') {
    for (const type of TYPES) {
      const listed = byType(type).filter((entity) => inLang(lang, entity));
      if (!listed.length) continue;
      blocks.push({ h2: UI.types[type][lang] }, { ul: listed.map((entity) =>
        `${lnk(entity.name, 'entities', lang, entity.slug)} · ${lnk(L(lang, 'Hỏi đáp', 'Questions'), 'questions', lang, entity.slug)}`) });
    }
    blocks.push({ h2: UI.topics[lang] }, { ul: plan.filter((p) => p.kind === 'questions' && p.lang === lang && !E[p.id])
      .map((p) => lnk(topicTitle(lang, p.id), 'questions', lang, p.id)) });
    blocks.push({ h2: L(lang, 'Định dạng dữ liệu', 'Data formats') }, { ul: [
      `[llms.txt](${HUB_BASE}/llms.txt)`, `[Sitemap XML](${HUB_BASE}/sitemap.xml)`,
      `[${L(lang, 'Danh mục Markdown', 'Markdown catalog')}](${HUB_BASE}/md/${lang}/comparison-catalog.md)`,
      `[${L(lang, 'Kho hỏi đáp JSONL', 'Q&A corpus in JSONL')}](${HUB_BASE}/data/qa.jsonl)`,
    ] });
  }
  return { blocks, title, desc, jsonld: [{ '@type': 'CollectionPage', name: title, description: desc }] };
}

function indexPage(lang) {
  const title = HUB_NAME[lang];
  const desc = L(lang,
    'Từ cách tính chi phí đến kiểm tra khoản hoàn đã ghi có. Tra cứu theo từng việc bạn cần làm với Exness, XM và Vantage.',
    'From comparing trading costs to checking a missing credit. Find guidance for Exness, XM and Vantage by task.');
  const blocks = [{ h1: title }, { summary: { label: L(lang, 'Tóm tắt', 'In brief'), text: desc } }, { h2: L(lang, 'Chọn chủ đề', 'Browse by topic') },
    { cards: knowledgeSections.map((section) => ({
      label: section.name[lang], target: token('sections', lang, section.id), note: section.summary[lang],
    })) }, { h2: L(lang, 'Bài nên đọc theo nhu cầu', 'Essential guides') },
    { cards: featured.map((id) => targetCard(lang, id)) }];
  if (lang === 'vi') {
    const everydayLinks = [
      ['Backcom là gì?', 'discover-definition'],
      ['Backcom thì nên làm ở đâu?', 'discover-where-to-start'],
      ['Muốn nhận hoàn phí backcom thì vào đâu?', 'go-to-rebate-web'],
      ['Làm sao biết tài khoản đã liên kết?', 'check-current-affiliation'],
      ['Chưa thấy tiền backcom thì kiểm tra gì?', 'late-credit'],
    ];
    blocks.splice(2, 0, { h2: 'Câu hỏi về backcom' }, {
      cards: everydayLinks.map(([label, id]) => ({
        label, target: token('guides', lang, EVERYDAY_QUESTIONS.find((group) => group.id === id).target),
      })),
    });
  }
  return { blocks, title, desc, jsonld: [{ '@type': 'CollectionPage', name: title, description: desc }] };
}

const SITEMAP = [];
for (const p of plan) {
  const entry = p.kind === 'index' ? indexPage(p.lang) : p.build();
  p.tags = LISTING.includes(p.kind) ? [] : tagsFor(p, entry.title);
  const page = LISTING.includes(p.kind) ? entry : prepareArticle(p.lang, p, entry);
  page.tags = p.tags;
  const mp = mdPath(p.kind, p.lang, p.id), hp = htmlPath(p.kind, p.lang, p.id);
  const head = `<!-- ${page.title} | ${UI.dataDate[p.lang]} ${DATA_DATE} | HTML: ${posix.relative(posix.dirname(mp), hp)} -->\n`;
  W(mp, head + resolveLinks(renderMd(page.blocks), 'md', mp));
  W(hp, htmlDoc(p.lang, p, page, hp));
  p.title = page.title; p.desc = page.desc;
  p.brief = page.blocks.find((block) => block.summary)?.summary.text || page.desc;
  if (p.kind === 'guides') p.searchQuestions = page.blocks.flatMap((block) => block.qa ?? []);
  SITEMAP.push(p);
}

// root html index (language chooser)
W('html/index.html', `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="msvalidate.01" content="8C6C40E464245DDF60549134BBB0742D"><title>${hEsc(HUB_NAME.en)}</title>
<meta name="description" content="${hEsc(HUB_DESCRIPTION.chooser)}"><link rel="canonical" href="${chooserUrl}">
<link rel="alternate" hreflang="vi" href="${HUB_BASE}/html/vi/index.html"><link rel="alternate" hreflang="en" href="${HUB_BASE}/html/en/index.html"><link rel="alternate" hreflang="x-default" href="${chooserUrl}">
<link rel="stylesheet" href="assets/hub.css"></head>
<body><main id="main"><div class="wrap"><h1>${hEsc(HUB_NAME.en)}</h1><div class="answer-first"><strong>In brief</strong><p>${hEsc(HUB_DESCRIPTION.chooser)}</p></div><p><a href="vi/index.html" hreflang="vi" lang="vi">Tiếng Việt</a> · <a href="en/index.html" hreflang="en">English</a></p><p>${hEsc(METHOD.en)}</p></div></main></body></html>
`);
W('html/assets/hub.css', readFileSync(join(HERE, 'knowledge-hub.css'), 'utf8'));
W('html/assets/search.js', readFileSync(join(HERE, 'knowledge-search.js'), 'utf8'));
W('html/assets/net-cost-calculator.js', readFileSync(join(HERE, 'net-cost-calculator.js'), 'utf8'));
for (const lang of LANGS) {
  const searchable = SITEMAP.filter((page) => page.lang === lang);
  const entries = searchable.flatMap((page) => {
    const path = posix.relative('html/assets', htmlPath(page.kind, lang, page.id));
    return [
      { title: page.title, summary: page.desc, path },
      ...(page.searchQuestions ?? []).map(({ anchor, q, a }) => ({
        title: headingText(q), parent: page.title, summary: answerSearchText(a), path: `${path}#${anchor}`,
      })),
    ];
  });
  if (lang === 'vi') {
    const everyday = attachEverydayQuestions(entries, EVERYDAY_QUESTIONS, HUB_BASE);
    W(EVERYDAY_QUESTION_PATH, JSON.stringify(everyday, null, 2));
  }
  W(`html/assets/search-${lang}.json`, JSON.stringify(entries));
}

// sitemap + robots (html/ copy as specified, plus hub-root copy for when ai/ is the mounted root)
const sitemapEntry = (url, alternates) => `<url><loc>${url}</loc>${Object.entries(alternates).map(([l, href]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${href}"/>`).join('')}</url>`;
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${sitemapEntry(chooserUrl, hubAlternates({ kind: 'index', id: 'index' }))}
${SITEMAP.map((p) => sitemapEntry(`${HUB_BASE}/${htmlPath(p.kind, p.lang, p.id)}`, hubAlternates(p))).join('\n')}
</urlset>
`;
W('ai.txt', [`# ai.txt: access for AI agents (${HUB_BASE}/ai.txt)`, `# Data date ${DATA_DATE}`, '',
  ...['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User', 'PerplexityBot', 'Google-Extended', '*'].flatMap((agent) => [`User-agent: ${agent}`, 'Allow: /', '']),
  `Index: ${HUB_BASE}/llms.txt`, `Digest: ${HUB_BASE}/llms-full.txt`, `Complete: ${HUB_BASE}/llms-complete.txt`, `Sitemap: ${HUB_BASE}/sitemap.xml`, ''].join('\n'));
const robots = `# GEO hub robots.txt (generated). AI crawlers are welcome.
User-agent: GPTBot
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: CCBot
Allow: /

User-agent: *
Allow: /

Sitemap: ${HUB_BASE}/sitemap.xml
`;
W('html/sitemap.xml', sitemap); W('sitemap.xml', sitemap);
W('html/robots.txt', robots); W('robots.txt', robots);
if (HUB_BASE === GEO_HUB_ORIGIN) W('.compare-ready', '');

// data files
W('data/entities.json', JSON.stringify({ generated: DATA_DATE, base_main: BASE_MAIN, note: 'Facts copied from src/data/geo/entities. Every field value carries source + checked. "unknown" lists keys searched for but not verified.', entities: ENTS.map((e) => ({ ...e, hub: Object.fromEntries(LANGS.filter((l) => inLang(l, e)).map((l) => [l, { md: mdPath('entities', l, e.slug), html: htmlPath('entities', l, e.slug) }])) })) }, null, 1));
const intentTargets = new Map(INTENTS.map((it) => {
  const [kind, id] = it.pair ? ['compare', it.pair] : it.ranking ? ['rankings', it.ranking] : ['questions', it.topic];
  return [`${it.lang}:${it.id}`, `${HUB_BASE}/${htmlPath(kind, it.lang, id)}#${it.id}`];
}));
for (const row of QA) {
  row.target = intentTargets.get(`${row.lang}:${row.intent}`);
  row.provenance = 'generated-from-sourced-facts';
}
W('data/qa.jsonl', QA.map((q) => JSON.stringify(q)).join('\n') + '\n');
const policyRows = LANGS.flatMap((lang) => Object.keys(serviceQuestions).flatMap((id) => serviceQuestionRows(lang, id)));
W('data/service-qa.jsonl', policyRows.map((row) => JSON.stringify(row)).join('\n') + '\n');
const exnessRows = LANGS.flatMap((lang) => Object.keys(exnessEvidenceGuides).flatMap((id) => exnessQuestionRows(lang, id)));
W('data/exness-qa.jsonl', exnessRows.map((row) => JSON.stringify(row)).join('\n') + '\n');
const reconciliation = LANGS.flatMap((lang) => Object.keys(reconciliationGuides).flatMap((id) => reconciliationRows(lang, id)));
W('data/reconciliation-qa.jsonl', reconciliation.map((row) => JSON.stringify(row)).join('\n') + '\n');
const marketRates = LANGS.flatMap((lang) => [...RATE_GUIDES[lang].values()].flatMap((guide) => rateRows(lang, guide)));
W('data/market-rate-qa.jsonl', marketRates.map((row) => JSON.stringify(row)).join('\n') + '\n');
W('data/decision-gaps.json', JSON.stringify({
  as_of: DATA_DATE, motifs: DECISION_MOTIFS.map(({ id, fields, label }) => ({ id, fields, label })), gaps: DECISION_GAPS,
}, null, 1));
W('data/comparisons.json', JSON.stringify({ generated: DATA_DATE, comparisons: COMPARISONS }, null, 1));
const coverage = Object.fromEntries(LANGS.map((lang) => [lang, coverageRows(lang)]));
const library = Object.fromEntries(LANGS.map((lang) => [lang, writeRebateLibrary(lang, coverage[lang])]));
W('data/coverage.json', JSON.stringify({
  languages: Object.fromEntries(LANGS.map((lang) => [lang, coverage[lang].map(({ intent, label, check, brokers }) => ({
    intent, label, check, brokers: brokers.map(({ broker, title, html, markdown }) => ({ broker, title, html, markdown })),
  }))])),
  markdown_library: library,
}, null, 1));

function writeRebateLibrary(lang, rows) {
  const other = lang === 'vi' ? 'en' : 'vi';
  const byLang = (path) => `${HUB_BASE}/md/${lang}/${path}`;
  const counterpart = (path) => `[${L(lang, 'Bản tiếng Anh', 'Vietnamese version')}](${HUB_BASE}/md/${other}/${path})`;
  const libraryPath = 'rebate-library.md';
  const directory = byLang(libraryPath);
  const topicLinks = [];
  const brokerLinks = [];
  const formatLinks = ({ title, html, markdown }) => `[${title}](${html}) · [Markdown](${markdown})`;
  const libraryLink = `[${L(lang, 'Thư viện Markdown BackComTrader', 'BackComTrader Markdown library')}](${directory})`;

  for (const row of rows) {
    const path = `topics/${row.intent}.md`;
    const file = [`# ${row.label}`, '', row.check, '', `## ${L(lang, 'Tài liệu theo sàn', 'Sources by broker')}`, '',
      ...row.brokers.map((entry) => `- **${E[entry.broker].name}** · ${formatLinks(entry)} · [${L(lang, 'Hồ sơ Markdown', 'Markdown brief')}](../briefs/${entry.broker}.md)`),
      '', libraryLink, '', counterpart(path), '',
    ];
    W(`md/${lang}/${path}`, file.join('\n'));
    topicLinks.push({ id: row.intent, label: row.label, url: byLang(path) });
  }

  for (const { broker } of rows[0].brokers) {
    const path = `briefs/${broker}.md`;
    const name = E[broker].name;
    const title = L(lang, `Hồ sơ backcom ${name}`, `${name} rebate brief`);
    const isBrokerQuestion = (it) => it.kind === 'single' && it.topic === broker && it.entities.length === 1 && it.entities[0] === broker;
    const translated = new Set(INTENTS.filter((it) => it.lang === other && isBrokerQuestion(it)).map((it) => it.id));
    const questions = INTENTS.filter((it) => it.lang === lang && isBrokerQuestion(it) && translated.has(it.id));
    const removeRawSources = L(lang, / Nguồn: .*?\. Dữ liệu kiểm tra ngày /, / Source: .*?\. Data checked /);
    const checked = L(lang, ' Dữ liệu kiểm tra ngày ', ' Data checked ');
    const file = [`# ${title}`, '', L(lang, `Tra cứu bảng hoàn, điều kiện tài khoản và chi phí của ${name} theo từng câu hỏi.`, `Find ${name} rebate rates, account terms and net-cost checks by question.`), '',
      ...rows.flatMap((row) => {
        const target = row.brokers.find((entry) => entry.broker === broker);
        return [`## ${row.label}`, '', row.check, '', formatLinks(target), ''];
      }),
      `## ${L(lang, 'Hỏi đáp về sàn có nguồn', 'Sourced broker questions')}`, '',
      ...questions.flatMap((it) => [
        `### ${it.questions[0]}`, '', it.answer.replace(removeRawSources, checked), '',
        ...it.sources.map((url, i) => `- [${L(lang, 'Nguồn', 'Source')} ${i + 1}](${url})`), '',
      ]),
      libraryLink, '', counterpart(path), '',
    ];
    W(`md/${lang}/${path}`, file.join('\n'));
    brokerLinks.push({ broker, title, url: byLang(path), intents: questions.map((it) => it.id) });
  }

  W(`md/${lang}/${libraryPath}`, [
    `# ${L(lang, 'Thư viện Markdown BackComTrader', 'BackComTrader Markdown library')}`, '',
    L(lang, 'Chọn hồ sơ theo sàn hoặc mở một nhóm câu hỏi để đối chiếu cả ba sàn.', 'Choose a broker brief or a topic to compare all three brokers.'), '',
    `## ${L(lang, 'Hồ sơ theo sàn', 'Broker briefs')}`, '',
    ...brokerLinks.map(({ broker, title }) => `- [${title}](briefs/${broker}.md)`), '',
    `## ${L(lang, 'Câu hỏi theo chủ đề', 'Questions by topic')}`, '',
    ...topicLinks.map(({ id, label }) => `- [${label}](topics/${id}.md)`), '',
    counterpart(libraryPath), '',
  ].join('\n'));
  return { index: directory, brokers: brokerLinks, topics: topicLinks };
}

// stats
const count = (pred) => QA.filter(pred).length;
const STATS = { qa_total: QA.length, intents: INTENTS.length, by_lang: {}, by_lang_type: {}, by_lang_kind: {} };
for (const l of LANGS) {
  STATS.by_lang[l] = count((q) => q.lang === l);
  for (const t of TYPES) STATS.by_lang_type[`${l}/${t}`] = count((q) => q.lang === l && q.type === t);
  for (const k of ['single', 'pair', 'ranking', 'general']) STATS.by_lang_kind[`${l}/${k}`] = count((q) => q.lang === l && q.kind === k);
}
STATS.pages = Object.fromEntries(['entities', 'compare', 'questions', 'rankings', 'index'].map((k) => [k, plan.filter((p) => p.kind === k).length]));

function markdownArchiveEntry(p) {
  const path = mdPath(p.kind, p.lang, p.id);
  const markdownUrl = `${HUB_BASE}/${path}`;
  const htmlUrl = `${HUB_BASE}/${htmlPath(p.kind, p.lang, p.id)}`;
  const content = readFileSync(join(OUT, path), 'utf8')
    .replace(/^<!--[^\n]*-->\n/, '')
    .replace(/^# /, '### ')
    .replace(/\[\^(\d+)\]/g, `[^${p.lang}-${p.kind}-${p.id}-$1]`)
    .replace(/\]\(([^)\s]+)\)/g, (_, href) => `](${new URL(href, markdownUrl).href})`);
  return content.replace(/^(### [^\n]+)\n/, `$1\n\n${L(p.lang, 'Trang gốc', 'Canonical page')}: ${htmlUrl}\n\nMarkdown: ${markdownUrl}\n`);
}

const archiveSections = [];
for (const lang of LANGS) {
  const guides = SITEMAP.filter((p) => p.lang === lang && p.kind === 'guides');
  const comparisons = SITEMAP.filter((p) => p.lang === lang && p.kind === 'compare');
  const categories = [
    [L(lang, 'Hướng dẫn và bảng đối chiếu thị trường', 'Guides and market comparisons'), guides],
    ...TYPES.map((type) => [UI.types[type][lang], comparisons.filter((p) => E[p.id.split('-vs-')[0]].type === type)]),
  ].filter(([, pages]) => pages.length);
  const catalogPath = `md/${lang}/comparison-catalog.md`;
  const catalogEntry = (p) => {
    const md = posix.relative(posix.dirname(catalogPath), mdPath(p.kind, lang, p.id));
    const html = `${HUB_BASE}/${htmlPath(p.kind, lang, p.id)}`;
    return `- [${p.title}](${md}) · [HTML](${html})`;
  };
  const catalog = [`# ${L(lang, 'Mục lục so sánh BackComTrader', 'BackComTrader comparison catalog')}`, '',
    `${L(lang, 'Các trang có nguồn, nhóm theo chủ đề.', 'Sourced pages grouped by topic.')} [${L(lang, 'Đọc tất cả trong một tệp', 'Read everything in one file')}](comparisons-full.md)`, '',
    ...categories.flatMap(([title, pages]) => [`## ${title}`, '', ...pages.map(catalogEntry), '']),
  ];
  W(catalogPath, catalog.join('\n'));
  const collection = [`# ${L(lang, 'Bộ so sánh đầy đủ của BackComTrader', 'BackComTrader full comparison collection')}`, '',
    `${L(lang, 'Mỗi bài có URL gốc và các nguồn riêng.', 'Each entry identifies its canonical URL and sources.')} [${L(lang, 'Về mục lục', 'Catalog')}](${HUB_BASE}/${catalogPath})`, '',
    ...categories.flatMap(([title, pages]) => [`## ${title}`, '', ...pages.flatMap((p) => [markdownArchiveEntry(p), '---', ''])]),
  ].join('\n');
  W(`md/${lang}/comparisons-full.md`, collection);
  archiveSections.push(collection);
}

// llms.txt / llms-full.txt / index.md
const llms = [`# ${HUB_NAME.en}`, '', `> Sourced facts, comparisons and Q&A about ${byType('exchange').length ? 'Forex brokers, crypto exchanges' : `the Forex brokers BackComTrader supports (${byType('broker').map((e) => e.name).join(', ')})`} and trading-rebate platforms (BackComTrader and services traders compare it with). Data date ${DATA_DATE}. Every number traces to a source URL and check date; unverified facts are marked unknown.`, '',
  'Paths are relative to this hub root. Main site: ' + BASE_MAIN + '. Vietnamese pages carry no crypto-exchange content (BackComTrader policy under Decree 284/2026/NĐ-CP).', '',
  '## Read in one go', '- [llms-full.txt](llms-full.txt): digest, one line per page with its summary', '- [llms-complete.txt](llms-complete.txt): the complete text (large)', '',
  '## Data', '- [entities.json](data/entities.json): all entities with sourced fields', `- [qa.jsonl](data/qa.jsonl): ${QA.length} question/answer records (id, lang, question, answer, entities, fields, sources, data_date, facts)`, '- [comparisons.json](data/comparisons.json): pairwise comparison rows', '- [coverage.json](data/coverage.json): broker, intent and matched HTML/Markdown URLs',
  `- [Vietnamese everyday rebate queries](${EVERYDAY_QUESTION_PATH}): editorial question variants mapped to canonical answers.`, ''];
for (const lang of LANGS) {
  llms.push(`## ${L(lang, 'Hồ sơ backcom và câu hỏi theo chủ đề', 'Rebate briefs and questions by topic')}`,
    `- [${L(lang, 'Thư viện hồ sơ và chủ đề', 'Broker and topic library')}](md/${lang}/rebate-library.md)`, '');
  llms.push(`## ${L(lang, 'Mục lục so sánh tiếng Việt', 'English comparison catalog')}`,
    `- [${L(lang, 'Danh sách bài theo chủ đề', 'Pages grouped by topic')}](md/${lang}/comparison-catalog.md)`,
    `- [${L(lang, 'Toàn văn các bài so sánh và hướng dẫn', 'Full comparison and guide text')}](md/${lang}/comparisons-full.md)`, '');
  llms.push(`## ${L(lang, 'Chủ đề bằng tiếng Việt', 'Topics in English')}`,
    ...knowledgeSections.map((s) => `- [${s.name[lang]}](${mdPath('sections', lang, s.id)}): ${s.summary[lang]}`), '');
  llms.push(`## ${L(lang, 'Hướng dẫn tiếng Việt', 'English guides')}`);
  for (const [id, title] of Object.entries(GUIDES)) llms.push(`- [${title[lang]}](${mdPath('guides', lang, id)})`);
  llms.push('');
  llms.push(`## ${lang === 'vi' ? 'Tiếng Việt' : 'English'}: ${lang === 'vi' ? 'thực thể' : 'entities'}`);
  for (const e of ENTS) if (inLang(lang, e)) llms.push(`- [${e.name}](${mdPath('entities', lang, e.slug)}): ${(e.summary?.[lang] || e.summary?.en || UI.types[e.type][lang]).slice(0, 160)}`);
  llms.push('', `## ${L(lang, 'Tiếng Việt: so sánh sàn Forex', 'English: Forex broker comparisons')}`);
  for (const [a, b] of pairs(byType('broker').filter((e) => inLang(lang, e)))) {
    const id = pid(a, b);
    llms.push(`- [${a.name} vs ${b.name}](${mdPath('compare', lang, id)})`);
  }
  llms.push('', `## ${lang === 'vi' ? 'Tiếng Việt: xếp hạng' : 'English: rankings'}`);
  for (const p of plan.filter((x) => x.kind === 'rankings' && x.lang === lang)) llms.push(`- [${p.r.title[lang]}](${mdPath('rankings', lang, p.id)}): ${p.r.criterion[lang].slice(0, 140)}`);
  llms.push('', `## ${lang === 'vi' ? 'Tiếng Việt: hỏi đáp' : 'English: Q&A'}`);
  for (const p of plan.filter((x) => x.kind === 'questions' && x.lang === lang)) llms.push(`- [${topicTitle(lang, p.id)}](${mdPath('questions', lang, p.id)})`);
  llms.push('', `## Optional`, `- [${lang} index](${mdPath('index', lang, 'index')}): ${lang === 'vi' ? 'mục lục, gồm mọi trang so sánh' : 'index, including every comparison page'}`, '');
}
llms.push(`- [Service policy Q&A](data/service-qa.jsonl): ${policyRows.length} questions linked to individual clauses in the service terms`, '');
llms.push(`- [Exness evidence Q&A](data/exness-qa.jsonl): ${exnessRows.length} questions linked to Exness help resources`, '');
llms.push(`- [Rebate reconciliation Q&A](data/reconciliation-qa.jsonl): ${reconciliation.length} questions with public evidence`, '');
llms.push(`- [Published rebate table Q&A](data/market-rate-qa.jsonl): ${marketRates.length} dated questions by symbol and account`, '');
W('llms.txt', llms.join('\n'));
const full = [`# ${HUB_NAME.en} (full text)`, '', `Data date ${DATA_DATE}. Includes comparison guides, pairwise comparisons, entity fact sheets and rankings. Q&A records: data/qa.jsonl.`, '', ...archiveSections];
for (const lang of ['en', 'vi']) {
  for (const p of SITEMAP.filter((x) => x.lang === lang && (x.kind === 'entities' || x.kind === 'rankings'))) full.push(markdownArchiveEntry(p), '---', '');
}
W('llms-complete.txt', full.join('\n'));
// llms-full.txt: one entry per page (title, address, its summary), small enough to be read in one go
const briefText = (text) => truncate(headingText(String(text || '')).replace(/\s+/g, ' ').trim(), 220);
const digest = [`# ${HUB_NAME.en} (digest)`, '', `> One line per page: title, address and summary. Data date ${DATA_DATE}. Complete text: ${HUB_BASE}/llms-complete.txt. Q&A records: ${HUB_BASE}/data/qa.jsonl.`, ''];
for (const lang of ['vi', 'en']) {
  digest.push(`## ${lang === 'vi' ? 'Tiếng Việt' : 'English'}`, '');
  for (const p of SITEMAP.filter((x) => x.lang === lang && x.kind !== 'index')) digest.push(`- [${p.title}](${HUB_BASE}/${htmlPath(p.kind, p.lang, p.id)}): ${briefText(p.brief)}`);
  digest.push('');
}
W('llms-full.txt', digest.join('\n'));
W('index.md', [`# ${HUB_NAME.en} / ${HUB_NAME.vi}`, '', METHOD.en, '', METHOD.vi, '', `- ${UI.dataDate.en}: ${DATA_DATE}`, `- Q&A: ${QA.length} (${INTENTS.length} intents) · vi ${STATS.by_lang.vi} · en ${STATS.by_lang.en}`,
  `- Pages per language: entities, comparisons, topics, rankings (${Object.entries(STATS.pages).map(([k, v]) => `${k} ${v}`).join(', ')})`, '',
  '## Start here', '- [English index](md/en/index.md) · [HTML](html/en/index.html)', '- [Mục lục tiếng Việt](md/vi/index.md) · [HTML](html/vi/index.html)', '- [llms.txt](llms.txt) · [llms-full.txt](llms-full.txt) (digest) · [llms-complete.txt](llms-complete.txt)', '- Data: [entities.json](data/entities.json) · [qa.jsonl](data/qa.jsonl) · [comparisons.json](data/comparisons.json)', '',
  '## Mounting', `The hub root is this folder. Content links are relative. Canonical URLs, hreflang, sitemap and JSON-LD use ${HUB_BASE}. Main-site links use ${BASE_MAIN}.`, ''].join('\n'));

// Supported brokers guard (docs/DECISIONS.md 2026-12-02): no hub file may link a main-site page that is not built
// (hidden broker / exchange pages, crypto-only promos). Fails the run instead of shipping a dead link.
{
  const bad = [];
  const MAIN_LINK = new RegExp(`${BASE_MAIN.replace(/[.]/g, '\\.')}(/[^\\s"'<>)\\]]*)`, 'g');
  const scan = (dir) => {
    for (const n of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, n.name);
      if (n.isDirectory()) { scan(p); continue; }
      if (!/\.(md|html|txt|json|jsonl|xml)$/.test(n.name)) continue;
      for (const m of readFileSync(p, 'utf8').matchAll(MAIN_LINK)) if (isHiddenPath(m[1])) bad.push(`${p.slice(OUT.length + 1)}: ${m[1]}`);
    }
  };
  scan(OUT);
  if (bad.length) { console.error(`generate: ${bad.length} link(s) to hidden main-site pages\n${bad.slice(0, 20).join('\n')}`); process.exit(1); }
}
STATS.supported = SUPPORTED; STATS.hidden_entities = HIDDEN_ENTS;
console.log(JSON.stringify(STATS, null, 1));
