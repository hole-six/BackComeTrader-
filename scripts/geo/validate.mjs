#!/usr/bin/env node
// GEO hub validator (G3). Zero dependencies. Run after scripts/geo/generate.mjs.
// Independently re-resolves every fact reference in ai/data/qa.jsonl against src/data/geo/entities/*.json and checks:
//   1. every number in every answer traces to a resolved fact value (with a source URL and check date),
//      a fact's check date, or a derivation that is recomputed here from fact values;
//   2. no duplicate questions (per language) and no duplicate ids;
//   3. record shape, sources = the facts' sources, data_date = latest check date, no "undefined"/"NaN" text;
//   4. VI policy: no crypto-exchange facts in Vietnamese records (backcom.io policy, Decree 284/2026/NĐ-CP);
//   5. every relative link in ai/html and ai/md resolves to a file, JSON-LD parses, each HTML page has canonical + hreflang;
//   6. prints counts per language / type / kind and fails when the total is below MIN_TOTAL;
//   7. supported brokers (src/config/brokers.mjs, docs/DECISIONS.md 2026-12-02): no record or page about a hidden broker /
//      exchange as a BackComTrader venue, BackComTrader's supported_brokers = SUPPORTED, no link to a hidden main-site page.
// Usage: node scripts/geo/validate.mjs   (exit code 1 on any failure)

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SUPPORTED, VENUES, HIDDEN, isHiddenPath } from '../../src/config/brokers.mjs';
import { ENTITY } from '../../src/lib/seo.mjs';
import { GEO_HUB_ORIGIN } from '../../src/config/geo-hub.mjs';
import { COVERAGE_INTENTS } from './rebate-coverage.mjs';
import { everydayQuestions, EVERYDAY_QUESTION_PATH, normalizeQuestion } from './everyday-questions.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ENT_DIR = join(ROOT, 'src/data/geo/entities');
const AI = process.env.GEO_OUT ? resolve(process.env.GEO_OUT) : join(ROOT, 'ai');
const HUB_BASE = (process.env.GEO_HUB_BASE || GEO_HUB_ORIGIN).replace(/\/+$/, '');
const VI_CRYPTO = process.env.GEO_VI_CRYPTO === '1';
// Backstop for regression in the bilingual corpus. A reduction can reflect a real source/scope correction.
const MIN_TOTAL = 7000;

const E = Object.fromEntries(readdirSync(ENT_DIR).filter((f) => f.endsWith('.json')).map((f) => { const e = JSON.parse(readFileSync(join(ENT_DIR, f), 'utf8')); return [e.slug, e]; }));
const errors = [];
const err = (m) => { if (errors.length < 200) errors.push(m); else if (errors.length === 200) errors.push('... more errors truncated'); };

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
const NUM_RE = /\d+(?:,\d{3})*(?:\.\d+)?/g;
const toNum = (s) => Number(s.replace(/,/g, ''));
function numbersIn(v, out = []) {
  if (v == null) return out;
  if (typeof v === 'number') { out.push(v); return out; }
  if (typeof v === 'string') { for (const m of v.match(NUM_RE) || []) out.push(toNum(m)); return out; }
  if (Array.isArray(v)) { v.forEach((x) => numbersIn(x, out)); return out; }
  if (typeof v === 'object') { Object.values(v).forEach((x) => numbersIn(x, out)); return out; }
  return out;
}
const decimals = (s) => (s.includes('.') ? s.split('.')[1].length : 0);
const round = (x, dp) => { const m = 10 ** dp; return Math.round(x * m) / m; };

// ---- Q&A -------------------------------------------------------------------------------------------
const qaPath = join(AI, 'data/qa.jsonl');
if (!existsSync(qaPath)) { console.error('ai/data/qa.jsonl missing: run node scripts/geo/generate.mjs first'); process.exit(1); }
const QA = readFileSync(qaPath, 'utf8').trim().split('\n').map((l, i) => { try { return JSON.parse(l); } catch { err(`qa.jsonl line ${i + 1}: invalid JSON`); return null; } }).filter(Boolean);

const ids = new Set(), qs = { vi: new Set(), en: new Set() };
const byIntent = new Map(), targetOwners = new Map(), destinationIds = new Map();
let questionTargetsChecked = 0, decisionQuestionsChecked = 0;

function checkQuestionTarget(q) {
  const parsed = URL.canParse(q.target) ? new URL(q.target) : null;
  const fragment = parsed?.hash.slice(1);
  if (!parsed || parsed.origin !== new URL(HUB_BASE).origin || !parsed.pathname.startsWith(`/html/${q.lang}/`)
    || !/^\/html\/(?:vi|en)\/(?:compare|questions|rankings)\/[-a-z0-9]+\.html$/.test(parsed.pathname)
    || parsed.search || !/^[-a-z0-9_]+$/.test(fragment || '') || fragment !== q.intent
    || q.provenance !== 'generated-from-sourced-facts') {
    err(`${q.id}: invalid or incorrect canonical answer target`);
    return;
  }
  if (!destinationIds.has(parsed.pathname)) {
    const file = join(AI, parsed.pathname);
    const matches = existsSync(file) ? [...readFileSync(file, 'utf8').matchAll(/\bid="([^"]+)"/g)] : [];
    const count = new Map();
    for (const [, key] of matches) count.set(key, (count.get(key) || 0) + 1);
    destinationIds.set(parsed.pathname, count);
  }
  if (destinationIds.get(parsed.pathname).get(fragment) !== 1) err(`${q.id}: answer anchor is missing or duplicated at ${q.target}`);
  const key = `${q.lang}:${q.intent}`;
  const old = byIntent.get(key);
  if (old && (old.target !== q.target || old.answer !== q.answer)) err(`${q.id}: variants of an intent disagree on target or answer`);
  if (!old) byIntent.set(key, q);
  const owner = targetOwners.get(q.target);
  if (owner && owner !== key) err(`${q.id}: two intents claim the same answer anchor`);
  targetOwners.set(q.target, key);
  questionTargetsChecked++;
}
const normQ = (q) => q.normalize('NFC').toLowerCase().replace(/[?!.,:;"'“”()]/g, ' ').replace(/\s+/g, ' ').trim();
let numbersChecked = 0, derivedChecked = 0, refsChecked = 0;
const ruleOps = {
  sub: (a, b) => a - b, add: (...x) => x.reduce((s, n) => s + n, 0), mul: (a, b) => a * b, net: (fee, pct) => (fee * (100 - pct)) / 100,
};

for (const q of QA) {
  const where = q.id || '(no id)';
  for (const k of ['id', 'lang', 'question', 'answer', 'entities', 'fields', 'sources', 'data_date', 'facts', 'type', 'kind', 'topic']) if (q[k] == null || q[k] === '') err(`${where}: missing ${k}`);
  if (ids.has(q.id)) err(`${where}: duplicate id`); ids.add(q.id);
  if (!['vi', 'en'].includes(q.lang)) { err(`${where}: bad lang`); continue; }
  checkQuestionTarget(q);
  if (q.decision) {
    decisionQuestionsChecked++;
    const { motif, brokers, providers, priority } = q.decision;
    if (!/^[-a-z0-9]+$/.test(motif || '') || !Array.isArray(brokers) || !brokers.length || new Set(brokers).size !== brokers.length
      || brokers.some((broker) => !SUPPORTED.includes(broker)) || !['P0', 'P1', 'P2'].includes(priority)
      || !Array.isArray(providers) || providers.length !== (q.kind === 'pair' ? 2 : 1)
      || new Set(providers).size !== providers.length
      || providers.some((provider) => E[provider]?.type !== 'rebate-platform'
        || !q.facts?.some((ref) => ref.startsWith(`${provider}|supported_brokers|`)))) {
      err(`${where}: invalid decision metadata or no cited broker coverage for a provider`);
    }
  }
  const nq = normQ(q.question);
  if (qs[q.lang].has(nq)) err(`${where}: duplicate question "${q.question}"`); qs[q.lang].add(nq);
  if (/undefined|NaN|\[object|\bnull\b/.test(q.answer + ' ' + q.question)) err(`${where}: placeholder text in question/answer`);
  if (!Array.isArray(q.facts) || !q.facts.length) { err(`${where}: no facts`); continue; }

  const allowed = [];
  const srcs = new Set();
  let maxChecked = '0000';
  for (const ref of q.facts) {
    refsChecked++;
    const r = resolveRef(ref);
    if (!r || r.value == null || r.value === '') { err(`${where}: fact ${ref} does not resolve`); continue; }
    if (!/^https?:\/\/\S+$/.test(r.source || '')) err(`${where}: fact ${ref} has no source URL`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.checked || '')) err(`${where}: fact ${ref} has no check date`);
    srcs.add(r.source);
    if (r.checked > maxChecked) maxChecked = r.checked;
    numbersIn(r.value, allowed);
    numbersIn(r.checked, allowed);
    if (q.lang === 'vi' && !VI_CRYPTO) {
      const [slug, key] = ref.split('|');
      if (E[slug]?.type === 'exchange' || key === 'supported_exchanges') err(`${where}: VI record uses crypto-exchange fact ${ref}`);
    }
  }
  if (q.data_date !== maxChecked) err(`${where}: data_date ${q.data_date} != latest check ${maxChecked}`);
  numbersIn(q.data_date, allowed);
  const qs2 = new Set(q.sources);
  if (qs2.size !== srcs.size || [...srcs].some((s) => !qs2.has(s))) err(`${where}: sources field does not match the facts' sources`);
  if (!q.answer.includes(q.data_date)) err(`${where}: answer does not state the data date`);

  // derivations, recomputed in order
  const year = Number(q.data_date.slice(0, 4));
  for (const d of q.derived || []) {
    derivedChecked++;
    if (d.op === 'count') {
      const uniq = new Set(d.args);
      if (uniq.size !== d.args.length || d.args.some((a) => !q.facts.includes(a) || resolveRef(a)?.value == null)) err(`${where}: count derivation references unknown or repeated facts`);
      if (d.value !== d.args.length) err(`${where}: count ${d.value} != ${d.args.length}`);
      allowed.push(d.value);
      continue;
    }
    const nums = d.args.map((a) => {
      if (typeof a === 'string') { if (!q.facts.includes(a)) err(`${where}: derivation arg ${a} not among facts`); return Number(resolveRef(a)?.value); }
      if (!allowed.some((x) => x === a)) err(`${where}: derivation literal ${a} does not trace to a fact`);
      return a;
    });
    let v;
    if (d.op === 'years') v = year - nums[0];
    else if (ruleOps[d.op]) v = ruleOps[d.op](...nums);
    else { err(`${where}: unknown op ${d.op}`); continue; }
    const dp = decimals(String(d.value));
    if (!Number.isFinite(v) || Math.abs(round(v, Math.max(dp, 4)) - d.value) > 10 ** -Math.max(dp, 2) / 2 + 1e-9) err(`${where}: derivation ${d.op}(${nums}) = ${v}, recorded ${d.value}`);
    allowed.push(d.value, Math.abs(d.value));
  }

  // every number in the answer (URLs removed) must trace
  const text = q.answer.replace(/https?:\/\/\S+/g, ' ');
  for (const m of text.match(NUM_RE) || []) {
    numbersChecked++;
    const t = toNum(m), dp = decimals(m.replace(/,/g, ''));
    if (!allowed.some((a) => a === t || round(a, dp) === t)) err(`${where}: number ${m} in answer does not trace to a fact (question: ${q.question})`);
  }
}

// ---- files: links, JSON-LD, canonical/hreflang -----------------------------------------------------
function walk(dir) { return existsSync(dir) ? readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; }) : []; }
const rel = (p) => p.slice(AI.length + 1).replace(/\\/g, '/');
let htmlFiles = 0, mdFiles = 0, linksChecked = 0;
const canonicalUrls = new Set();
const descriptionsByText = new Map();
for (const f of walk(join(AI, 'html')).filter((p) => p.endsWith('.html'))) {
  htmlFiles++;
  const s = readFileSync(f, 'utf8'), r = rel(f);
  const url = `${HUB_BASE}/${r}`;
  const canonical = s.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  if (canonical !== url) err(`${r}: expected canonical ${url}, found ${canonical}`);
  canonicalUrls.add(url);
  const descriptions = [...s.matchAll(/<meta name="description" content="([^"]+)"/g)];
  const description = descriptions[0]?.[1] ?? '';
  const length = description.replace(/&(?:amp|quot|lt|gt);/g, 'x').length;
  const minimum = /^html\/(?:(?:vi|en)\/)?index\.html$/.test(r) ? 80 : 50;
  if (descriptions.length !== 1 || length < minimum || length > 160) err(`${r}: expected one meta description (${minimum}–160 characters), found ${length} characters`);
  if (description) {
    const previous = descriptionsByText.get(description);
    if (previous) err(`${r}: meta description duplicates ${previous}`);
    else descriptionsByText.set(description, r);
  }
  if (!/hreflang="x-default"/.test(s)) err(`${r}: no hreflang x-default`);
  if (r.startsWith('html/vi/')) {
    const en = r.replace(/^html\/vi\//, 'html/en/');
    const enFile = join(AI, en);
    if (!existsSync(enFile)) err(`${r}: no English counterpart`);
    else if (!s.includes(`hreflang="en" href="${HUB_BASE}/${en}"`) || !readFileSync(enFile, 'utf8').includes(`hreflang="vi" href="${url}"`)) err(`${r}: missing reciprocal Vietnamese–English hreflang`);
  }
  if (!/<main\b[^>]*\bid="main"[^>]*>/.test(s)) err(`${r}: no <main id="main">`);
  const ids = new Set();
  for (const [, id] of s.matchAll(/\bid="([^"]+)"/g)) {
    if (ids.has(id)) err(`${r}: duplicate HTML anchor ${id}`);
    ids.add(id);
  }
  for (const [, id] of s.matchAll(/\bhref="#([^"]+)"/g)) {
    if (!ids.has(id)) err(`${r}: missing in-page anchor ${id}`);
  }
  const nodes = [];
  for (const m of s.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { nodes.push(JSON.parse(m[1])); } catch { err(`${r}: JSON-LD does not parse`); }
  }
  if (r !== 'html/index.html' && !nodes.some((node) => node.url === url && node.publisher?.['@id'] === ENTITY.id)) {
    err(`${r}: page schema is missing the canonical BackComTrader publisher`);
  }
  for (const m of s.matchAll(/(?:href|src)="([^"#]+)(?:#[^"]*)?"/g)) {
    const h = m[1];
    if (/^(https?:|mailto:|tel:)/.test(h)) continue;
    linksChecked++;
    if (!existsSync(join(AI, posix.normalize(posix.join(posix.dirname(r), h))))) err(`${r}: broken link ${h}`);
  }
}
const sitemapFile = join(AI, 'sitemap.xml');
if (existsSync(sitemapFile)) {
  const locations = [...readFileSync(sitemapFile, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  if (locations.length !== new Set(locations).size) err('sitemap.xml: duplicate URLs');
  for (const location of locations) if (!canonicalUrls.delete(location)) err(`sitemap.xml: unexpected URL ${location}`);
  for (const location of canonicalUrls) err(`sitemap.xml: missing URL ${location}`);
} else err('missing ai/sitemap.xml');
const coverageFile = join(AI, 'data', 'coverage.json');
if (existsSync(coverageFile)) {
  const { languages, markdown_library: library } = JSON.parse(readFileSync(coverageFile, 'utf8'));
  const coveredBrokers = SUPPORTED.filter((slug) => E[slug]?.type === 'broker');
  for (const lang of ['vi', 'en']) {
    const rows = languages?.[lang] ?? [];
    if (rows.map((row) => row.intent).join() !== COVERAGE_INTENTS.map(({ id }) => id).join()) err(`coverage.json: incomplete intent list for ${lang}`);
    for (const row of rows) {
      if (row.brokers.map(({ broker }) => broker).join() !== coveredBrokers.join()) err(`coverage.json: incomplete broker list for ${lang}/${row.intent}`);
      for (const { broker, html, markdown } of row.brokers) {
        if (row.intent === 'published-rates') {
          const expected = `https://backcomtrader.vn/${lang}/broker/${broker}`;
          if (html !== expected || markdown !== expected + '.md') err(`coverage.json: unexpected published rates URL for ${lang}/${broker}`);
        } else {
          for (const [url, kind] of [[html, 'html'], [markdown, 'md']]) {
            const prefix = `${HUB_BASE}/${kind}/${lang}/`;
            if (!url.startsWith(prefix) || !existsSync(join(AI, url.slice(HUB_BASE.length + 1)))) err(`coverage.json: missing ${kind} target ${url}`);
          }
        }
      }
    }
    const collection = library?.[lang];
    const expected = ['rebate-library.md', ...coveredBrokers.map((slug) => `briefs/${slug}.md`), ...COVERAGE_INTENTS.map(({ id }) => `topics/${id}.md`)];
    const actual = collection ? [collection.index, ...collection.brokers.map(({ url }) => url), ...collection.topics.map(({ url }) => url)] : [];
    if (actual.join() !== expected.map((path) => `${HUB_BASE}/md/${lang}/${path}`).join()) err(`coverage.json: incomplete Markdown library for ${lang}`);
    const other = lang === 'vi' ? 'en' : 'vi';
    for (const path of expected) {
      const file = join(AI, 'md', lang, path);
      const translated = `${HUB_BASE}/md/${other}/${path}`;
      if (!existsSync(file)) err(`missing Markdown library file md/${lang}/${path}`);
      else if (!readFileSync(file, 'utf8').includes(`(${translated})`)) err(`md/${lang}/${path}: missing counterpart link`);
    }
  }
  for (const broker of coveredBrokers) {
    const vi = library?.vi?.brokers.find((entry) => entry.broker === broker)?.intents ?? [];
    const en = library?.en?.brokers.find((entry) => entry.broker === broker)?.intents ?? [];
    if (!vi.length || [...vi].sort().join() !== [...en].sort().join() || new Set(vi).size !== vi.length) err(`coverage.json: missing or duplicate sourced Q&A pairs for ${broker}`);
  }
} else err('missing ai/data/coverage.json');
for (const f of walk(join(AI, 'md')).filter((p) => p.endsWith('.md')).concat([join(AI, 'index.md'), join(AI, 'llms.txt')])) {
  mdFiles++;
  const s = readFileSync(f, 'utf8'), r = rel(f);
  for (const m of s.matchAll(/\]\(([^)\s#]+)(?:#[^)]*)?\)/g)) {
    const h = m[1];
    if (/^(https?:|mailto:)/.test(h)) continue;
    linksChecked++;
    if (!existsSync(join(AI, posix.normalize(posix.join(posix.dirname(r), h))))) err(`${r}: broken link ${h}`);
  }
}
for (const f of ['data/entities.json', 'data/comparisons.json', 'llms.txt', 'llms-full.txt', 'llms-complete.txt', 'index.md', 'html/sitemap.xml', 'html/robots.txt', 'html/assets/hub.css']) if (!existsSync(join(AI, f))) err(`missing ai/${f}`);
let searchTargets = 0;
const vietnameseAliases = new Map();
for (const lang of ['vi', 'en']) {
  const searchFile = join(AI, 'html', 'assets', `search-${lang}.json`);
  const docs = new Map();
  const paths = new Set();
  for (const { path, title, parent, aliases = [] } of JSON.parse(readFileSync(searchFile, 'utf8'))) {
    const [target, anchor] = path.split('#');
    const html = posix.normalize(posix.join('html/assets', target));
    if (!html.startsWith(`html/${lang}/`) || !existsSync(join(AI, html)) || paths.has(path) || !title) {
      err(`search-${lang}.json: invalid or duplicate target ${path}`);
      continue;
    }
    paths.add(path);
    if (anchor) {
      if (!docs.has(html)) docs.set(html, readFileSync(join(AI, html), 'utf8'));
      if (!docs.get(html).includes(`<section class="q" id="${anchor}"`) || !parent) {
        err(`search-${lang}.json: missing question ${path}`);
        continue;
      }
    }
    for (const alias of aliases) {
      const key = normalizeQuestion(alias);
      if (lang !== 'vi' || !key || vietnameseAliases.has(key)) {
        err(`search-${lang}.json: invalid or duplicate query alias ${alias}`);
      } else {
        vietnameseAliases.set(key, `${HUB_BASE}/${html}${anchor ? '#' + anchor : ''}`);
      }
    }
    searchTargets++;
  }
  const dir = join(AI, 'md', lang);
  const catalog = join(dir, 'comparison-catalog.md');
  const full = join(dir, 'comparisons-full.md');
  if (!existsSync(catalog) || !existsSync(full)) { err(`md/${lang}: missing comparison catalog or collection`); continue; }
  const catalogText = readFileSync(catalog, 'utf8');
  const fullText = readFileSync(full, 'utf8');
  for (const kind of ['compare', 'guides']) {
    for (const file of walk(join(dir, kind)).filter((p) => p.endsWith('.md'))) {
      const path = rel(file);
      const htmlUrl = `${HUB_BASE}/${path.replace(/^md\//, 'html/').replace(/\.md$/, '.html')}`;
      if (!catalogText.includes(`(${htmlUrl})`)) err(`${path}: missing HTML URL in comparison catalog`);
      if (!fullText.includes(`Markdown: ${HUB_BASE}/${path}\n`)) err(`${path}: missing from full comparison collection`);
    }
  }
  const notes = [...fullText.matchAll(/^\[\^([^\]]+)\]:/gm)].map((m) => m[1]);
  if (notes.length !== new Set(notes).size) err(`md/${lang}/comparisons-full.md: duplicate footnote ids`);
}
const everydayGroups = everydayQuestions();
const everydayMap = JSON.parse(readFileSync(join(AI, EVERYDAY_QUESTION_PATH), 'utf8'));
let expectedAliases = 0;
for (const group of everydayGroups) {
  const [id, anchor] = group.target.split('#');
  const url = `${HUB_BASE}/html/vi/guides/${id}.html${anchor ? '#' + anchor : ''}`;
  const published = everydayMap.groups.find((entry) => entry.id === group.id);
  if (published?.target !== url || JSON.stringify(published.queries) !== JSON.stringify(group.queries)) {
    err(`Everyday question map contains an incorrect target or incomplete phrases for ${group.id}`);
  }
  for (const phrase of group.queries) {
    expectedAliases++;
    if (vietnameseAliases.get(normalizeQuestion(phrase)) !== url) err(`Vietnamese search alias does not lead to ${url}: ${phrase}`);
  }
}
if (vietnameseAliases.size !== expectedAliases || everydayMap.counts.phrases !== expectedAliases
  || everydayMap.groups.length !== everydayGroups.length) err('Vietnamese everyday question counts are inconsistent');
const robots = existsSync(join(AI, 'html/robots.txt')) ? readFileSync(join(AI, 'html/robots.txt'), 'utf8') : '';
for (const bot of ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended', 'CCBot']) if (!new RegExp(`User-agent: ${bot}\\s+Allow: /`).test(robots)) err(`robots.txt does not allow ${bot}`);

// ---- supported brokers (docs/DECISIONS.md "Supported brokers", 2026-12-02) ------------------------------
{
  const want = SUPPORTED.map((s) => VENUES[s].name).join('|');
  const got = (E.backcom?.fields?.supported_brokers?.value || []).join('|');
  if (got !== want) err(`backcom.json supported_brokers is "${got}", expected "${want}" (src/config/brokers.mjs SUPPORTED)`);
  if ((E.backcom?.fields?.supported_exchanges?.value || []).some((n) => !SUPPORTED.some((s) => VENUES[s].name === n))) err('backcom.json supported_exchanges lists a hidden exchange');
  const hiddenNames = HIDDEN.map((s) => VENUES[s].name.replace(/[.]/g, '\\.')).join('|');
  const claim = new RegExp(`BackComTrader (?:lists|có liệt kê) (?:${hiddenNames})\\b|^(?:Yes|Có)\\. (?:${hiddenNames}) (?:is in|nằm trong danh sách)[^.]*BackComTrader`);
  for (const q of QA) {
    const hid = (q.entities || []).filter((s) => HIDDEN.includes(s));
    if (hid.length) err(`${q.id}: record is about hidden venue(s) ${hid.join(', ')}`);
    if (claim.test(q.answer)) err(`${q.id}: answer presents a hidden venue as BackComTrader-supported`);
    if ((q.facts || []).some((r) => HIDDEN.includes(r.split('|')[0]))) err(`${q.id}: uses facts of a hidden venue`);
  }
  for (const h of HIDDEN) for (const l of ['vi', 'en']) if (existsSync(join(AI, 'md', l, 'entities', `${h}.md`))) err(`ai/md/${l}/entities/${h}.md: page for a hidden venue`);
  const MAIN = /https:\/\/backcomtrader\.vn(\/[^\s"'<>)\]]*)/g;
  for (const f of walk(AI).filter((p) => /\.(md|html|txt|json|jsonl|xml)$/.test(p))) for (const m of readFileSync(f, 'utf8').matchAll(MAIN)) if (isHiddenPath(m[1])) err(`${rel(f)}: links hidden main-site page ${m[1]}`);
}

// ---- counts ----------------------------------------------------------------------------------------
const counts = {};
for (const q of QA) for (const k of [`total`, `lang:${q.lang}`, `lang:${q.lang}/type:${q.type}`, `lang:${q.lang}/kind:${q.kind}`]) counts[k] = (counts[k] || 0) + 1;
const intents = new Set(QA.map((q) => `${q.lang}|${q.intent}`)).size;
const decisionIntents = [...byIntent.values()].filter((q) => q.decision);
const tiers = Object.fromEntries(['P0', 'P1', 'P2'].map((tier) => [tier,
  decisionIntents.filter((q) => q.decision.priority === tier).length]));
const gapFile = join(AI, 'data/decision-gaps.json');
let gaps = null;
if (existsSync(gapFile)) {
  const { motifs, gaps: missing } = JSON.parse(readFileSync(gapFile, 'utf8'));
  const motifsById = new Map(motifs.map((item) => [item.id, item.fields]));
  gaps = missing.length;
  const keyOf = (lang, row) => JSON.stringify([lang, row.broker, row.providers, row.motif]);
  const active = new Set(decisionIntents.flatMap((q) =>
    q.decision.brokers.map((broker) => keyOf(q.lang, { ...q.decision, broker }))));
  for (const entry of missing) {
    if (active.has(keyOf(entry.lang, entry)) || !entry.missing.length
      || entry.missing.some(({ provider, axis }) => !entry.providers.includes(provider)
        || !motifsById.get(entry.motif)?.includes(axis))) {
      err('decision-gaps.json: unresolved gap is invalid or emitted as an answer');
    }
  }
} else {
  err('missing ai/data/decision-gaps.json');
}
if (QA.length < MIN_TOTAL) err(`only ${QA.length} Q&A records (target ${MIN_TOTAL})`);

console.log(JSON.stringify({ counts, intents,
  everyday_vi: { phrases: expectedAliases, groups: everydayGroups.length, destinations: new Set(vietnameseAliases.values()).size },
  decisions: { questions: decisionQuestionsChecked, intents: decisionIntents.length, priority: tiers, gaps },
  checks: { targets: questionTargetsChecked, refs: refsChecked, numbers: numbersChecked, derivations: derivedChecked,
    html_files: htmlFiles, md_files: mdFiles, links: linksChecked, search_targets: searchTargets },
}, null, 1));
if (errors.length) { console.error(`\nFAILED: ${errors.length} problem(s)`); for (const e of errors) console.error(' - ' + e); process.exit(1); }
console.log('\nOK: all checks passed');
