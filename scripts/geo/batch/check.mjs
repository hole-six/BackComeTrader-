#!/usr/bin/env node
// Structure check for drop-in guide batches. Fast (no site build). Run before the full gate:
//   node scripts/geo/batch/check.mjs <name>-guides.mjs [more files]      (no argument: every batch file)
// The full gate is: GEO_BATCH_ONLY=<file> GEO_OUT=<folder> node scripts/geo/generate.mjs && GEO_OUT=<folder> node scripts/geo/validate.mjs
// Exit code 1 on any problem. What it enforces is what the site owner's rules and the hub's own shape need:
//   every item is bilingual, cites at least one real https source, has a question that is unique in the whole corpus,
//   names no hidden broker/exchange as supported, and makes no absolute or guaranteed claim.
import { readdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const files = (args.length ? args : readdirSync(HERE).filter((f) => f.endsWith('-guides.mjs'))).sort();
process.env.GEO_BATCH_ONLY = files.join(',');

const { reconciliationGuides } = await import('../reconciliation-questions.mjs');
const { BATCH_GUIDES, BATCH_FILE } = await import('./index.mjs');
const { HIDDEN } = await import('../../../src/config/brokers.mjs');

const errors = [];
const warns = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);
const warn = (where, msg) => warns.push(`${where}: ${msg}`);

// ---- the rest of the corpus (everything that is not in the files being checked) ----
const norm = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const seenQuestion = { vi: new Map(), en: new Map() };
const seenItem = new Map();
const seenLead = new Map();
for (const [gid, guide] of Object.entries(reconciliationGuides)) {
  const mine = BATCH_GUIDES[gid] !== undefined;
  for (const lang of ['vi', 'en']) if (guide.lead?.[lang]) seenLead.set(norm(guide.lead[lang]).slice(0, 150), gid);
  for (const it of guide.items || []) {
    if (!it || typeof it !== 'object' || !it.question) continue;
    if (!mine) {
      for (const lang of ['vi', 'en']) if (it.question[lang]) seenQuestion[lang].set(norm(it.question[lang]), `${gid}#${it.id}`);
      seenItem.set(it.id, gid);
    }
  }
}

const words = (s) => String(s).trim().split(/\s+/).filter(Boolean).length;
const HIDDEN_RE = new RegExp(`\\b(${[...HIDDEN, 'hotforex', 'ic markets', 'ic-markets', 'ec markets', 'vt markets', 'gate\\.io', 'binance', 'bybit', 'okx', 'bitget', 'kucoin', 'mexc', 'bingx'].join('|')})\\b`, 'i');
const ABSOLUTE_EN = /\b(always the best|always best|guaranteed?|risk[- ]free|no risk|best in the world|#1\b|number one|never lose|100% safe|sure profit|easy money|get rich)\b/i;
const ABSOLUTE_VI = /(luôn luôn tốt nhất|luôn tốt nhất|đảm bảo (lợi nhuận|sinh lời|có lãi)|không rủi ro|không có rủi ro|tốt nhất thế giới|số 1|chắc chắn (có )?lãi|làm giàu nhanh|kiếm tiền dễ)/i;
const STALE = /19\+|19 sàn|19 exchanges|19 partner brokers/i;
const URL_RE = /^https:\/\/[^\s/]+\.[^\s/]+\/?\S*$/;
const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const guideIds = Object.keys(BATCH_GUIDES);
if (!guideIds.length) err('batch', 'no guides loaded');
let itemCount = 0;

for (const [gid, guide] of Object.entries(BATCH_GUIDES)) {
  const w = `${BATCH_FILE[gid]} › ${gid}`;
  if (!ID_RE.test(gid) || gid.length > 80) err(w, 'guide id must be lower-case kebab-case, up to 80 characters');
  if (reconciliationGuides[gid] !== guide) err(w, 'guide id collides with an existing guide');
  for (const lang of ['vi', 'en']) {
    if (!guide.title?.[lang]) err(w, `title.${lang} missing`);
    const lead = guide.lead?.[lang] || '';
    if (lead.length < 70 || lead.length > 300) err(w, `lead.${lang} must be 70–300 characters (it becomes the meta description), found ${lead.length}`);
    const key = norm(lead).slice(0, 150);
    if (seenLead.has(key) && seenLead.get(key) !== gid) err(w, `lead.${lang} duplicates the lead of ${seenLead.get(key)}`);
  }
  const items = guide.items || [];
  if (items.length < 4) err(w, `needs at least 4 items, has ${items.length}`);
  if (items.length > 12) warn(w, `${items.length} items: consider splitting into two guides`);
  const here = new Set();
  for (const it of items) {
    itemCount++;
    const iw = `${w} #${it?.id}`;
    if (!it || typeof it !== 'object') { err(w, 'item is not an object'); continue; }
    if (!ID_RE.test(it.id || '') || it.id.length > 90) err(iw, 'item id must be lower-case kebab-case, up to 90 characters');
    if (seenItem.has(it.id)) err(iw, `item id already used in ${seenItem.get(it.id)}`);
    if (here.has(it.id)) err(iw, 'item id repeated in this guide');
    here.add(it.id); seenItem.set(it.id, gid);
    if (!Array.isArray(it.refs) || !it.refs.length) err(iw, 'refs: at least one source is required');
    for (const r of it.refs || []) {
      for (const k of ['id', 'entity', 'url', 'label']) if (!r?.[k] || typeof r[k] !== 'string') err(iw, `ref.${k} missing`);
      if (r?.url && !URL_RE.test(r.url)) err(iw, `ref.url is not a plain https URL: ${r.url}`);
      if (r?.url && /example\.(com|org|net)|localhost|127\.0\.0\.1/.test(r.url)) err(iw, `ref.url is a placeholder: ${r.url}`);
    }
    for (const lang of ['vi', 'en']) {
      const q = it.question?.[lang], a = it.answer?.[lang], c = it.condition?.[lang];
      if (!q) err(iw, `question.${lang} missing`); else {
        if (!/[?？]$/.test(q.trim())) err(iw, `question.${lang} must end with a question mark`);
        if (q.length > 190) err(iw, `question.${lang} is ${q.length} characters (max 190)`);
        const nq = norm(q);
        if (seenQuestion[lang].has(nq)) err(iw, `question.${lang} duplicates ${seenQuestion[lang].get(nq)}`);
        seenQuestion[lang].set(nq, `${gid}#${it.id}`);
      }
      if (!a) err(iw, `answer.${lang} missing`); else {
        const n = words(a);
        if (n < 18 || n > 90) err(iw, `answer.${lang} is ${n} words (18–90)`);
        if (/undefined|NaN|\[object|\bnull\b|TODO|lorem/i.test(a)) err(iw, `answer.${lang} has placeholder text`);
      }
      if (!c) err(iw, `condition.${lang} missing (scope or the date the page was read)`);
      const text = `${q} ${a} ${c}`;
      if (HIDDEN_RE.test(text)) err(iw, `${lang}: names a hidden broker or exchange (${text.match(HIDDEN_RE)[0]}); only Exness, XM and Vantage are supported`);
      if (STALE.test(text)) err(iw, `${lang}: repeats the stale "19+ exchanges/brokers" claim`);
      if ((lang === 'en' ? ABSOLUTE_EN : ABSOLUTE_VI).test(text)) err(iw, `${lang}: absolute or guaranteed claim (${text.match(lang === 'en' ? ABSOLUTE_EN : ABSOLUTE_VI)[0]})`);
    }
    if (it.question?.vi && it.question?.en && norm(it.question.vi) === norm(it.question.en)) err(iw, 'vi and en questions are identical (translate it)');
    if (it.answer?.vi && it.answer?.en && norm(it.answer.vi) === norm(it.answer.en)) err(iw, 'vi and en answers are identical (translate it)');
    if (it.comparison && !it.disclosure) err(iw, 'a comparison item needs a disclosure (BackComTrader earns commission from broker partners)');
  }
}

console.log(`${files.length} batch file(s), ${guideIds.length} guide(s), ${itemCount} item(s)`);
for (const m of warns) console.log(`warn  ${m}`);
for (const m of errors) console.log(`ERROR ${m}`);
if (errors.length) { console.log(`\n${errors.length} problem(s).`); process.exit(1); }
console.log('OK: structure check passed');
