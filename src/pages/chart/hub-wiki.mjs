// BackComTrader Wiki data (chart hub → Khác → Wiki). OWNER: hub module more-wiki-settings.
// Reads our own glossary content from src/data/hub/wiki/*.json, validates it and emits one compact index per language:
//   /data/hub/wiki/vi.json, /data/hub/wiki/en.json   (fetched lazily by assets/js/pages/hub-wiki.js)
// Validation (build fails on any error): unique slugs, a known domain per page, both languages present, every [[wiki-link]]
// resolves, every blog link points to an existing post of that language that is not hidden by src/config/brokers.mjs,
// every tool / book key exists. Derived here so the browser does no graph work: links, backlinks, tag counts, domain counts.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isHiddenPath } from '../../config/brokers.mjs';
import { liveNewLangCodes } from '../../config/live-langs.mjs';
import { isData } from '../../lib/broker-data.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const DIR = join(ROOT, 'src/data/hub/wiki');
const LANGS = ['vi', 'en'];
// Translated languages (the live ones, src/config/live-langs.mjs): a language gets its own /data/hub/wiki/<code>.json only when
// src/data/<code>/wiki-ui.json exists. That file is a flat { key: text } overlay on the ENGLISH content, missing key = English.
//   meta:title meta:tagline | domain:<id>.t domain:<id>.s | tag:<k> | tool:<k> | <slug>:title <slug>:sum <slug>:body[<i>]
// Written by scripts/i18n-export-wiki.mjs (src/data/en/wiki-ui.json, src/data/vi/wiki-ui.json); docs/i18n-inventory.md section 4.
export const wikiDictFile = (code) => `src/data/${code}/wiki-ui.json`;
const extraLangs = (root) => liveNewLangCodes(root).filter((c) => existsSync(join(root, wikiDictFile(c))));
/** flat translatable texts of one half ('en' | 'vi') of the wiki source */
export function wikiTexts(L, root = ROOT) {
  const { meta, pages } = loadWikiSource(root);
  const o = {};
  const put = (k, v) => { if (typeof v === 'string' && v && !isData(v)) o[k] = v; };
  put('meta:title', meta.title[L]); put('meta:tagline', meta.tagline[L]);
  for (const d of meta.domains) { put(`domain:${d.id}.t`, d[L]); put(`domain:${d.id}.s`, d['d' + L]); }
  for (const [k, v] of Object.entries(meta.tags)) put(`tag:${k}`, v[L]);
  for (const [k, v] of Object.entries(meta.tools)) put(`tool:${k}`, v[L]);
  for (const p of pages) {
    const c = p[L]; if (!c) continue;
    put(`${p.slug}:title`, c.title); put(`${p.slug}:sum`, c.sum);
    (c.body || []).forEach((line, i) => put(`${p.slug}:body[${i}]`, line));
  }
  return o;
}
const LINK_RE = /\[\[([a-z0-9-]+)(?:\|([^\]]+))?\]\]/g;

export function loadWikiSource(root = ROOT) {
  const dir = join(root, 'src/data/hub/wiki');
  const meta = JSON.parse(readFileSync(join(dir, 'domains.json'), 'utf8'));
  const pages = [];
  for (const f of readdirSync(dir).filter((n) => /^concepts-.*\.json$/.test(n)).sort()) {
    for (const p of JSON.parse(readFileSync(join(dir, f), 'utf8'))) pages.push({ ...p, _file: f });
  }
  return { meta, pages };
}

export function buildWiki(root = ROOT) {
  const { meta, pages } = loadWikiSource(root);
  const errors = [];
  const extra = extraLangs(root), dict = {};
  for (const C of extra) { try { dict[C] = JSON.parse(readFileSync(join(root, wikiDictFile(C)), 'utf8')); } catch (e) { console.warn(`! wiki [${C}] ${wikiDictFile(C)} unreadable, language skipped: ${e.message}`); dict[C] = null; } }
  const domainIds = new Set(meta.domains.map((d) => d.id));
  const bySlug = new Map();
  for (const p of pages) {
    if (!/^[a-z0-9-]+$/.test(p.slug || '')) errors.push(`${p._file}: bad slug ${p.slug}`);
    if (bySlug.has(p.slug)) errors.push(`duplicate slug ${p.slug} (${bySlug.get(p.slug)._file}, ${p._file})`);
    bySlug.set(p.slug, p);
    if (!domainIds.has(p.domain)) errors.push(`${p.slug}: unknown domain ${p.domain}`);
    for (const t of p.tags || []) if (!meta.tags[t]) errors.push(`${p.slug}: unknown tag ${t}`);
    for (const k of p.tools || []) if (!meta.tools[k]) errors.push(`${p.slug}: unknown tool ${k}`);
    for (const b of p.books || []) if (!existsSync(join(root, 'src/data/library/books', b + '.json'))) errors.push(`${p.slug}: unknown book ${b}`);
    for (const L of LANGS) {
      const c = p[L];
      if (!c || !c.title || !c.sum || !Array.isArray(c.body) || !c.body.length) { errors.push(`${p.slug}: missing ${L} content`); continue; }
      for (const s of (p.read && p.read[L]) || []) {
        const f = join(root, 'src/data', L, 'posts', s + '.json');
        if (!existsSync(f)) errors.push(`${p.slug}: ${L} post not found: ${s}`);
        else if (isHiddenPath(`/${L}/${s}`)) errors.push(`${p.slug}: ${L} post is hidden: ${s}`);
      }
    }
  }
  const linksIn = (lines) => { const out = []; for (const line of lines) for (const m of line.matchAll(LINK_RE)) out.push(m[1]); return out; };
  const linksOf = (p, L) => linksIn(p[L] ? p[L].body : []);
  for (const p of pages) {
    for (const L of LANGS) for (const s of linksOf(p, L)) if (!bySlug.has(s)) errors.push(`${p.slug} (${L}): broken link [[${s}]]`);
    const a = [...new Set(linksOf(p, 'vi'))].sort().join(','), b = [...new Set(linksOf(p, 'en'))].sort().join(',');
    if (a !== b) errors.push(`${p.slug}: VI and EN link different pages (vi: ${a} | en: ${b})`);
  }
  if (errors.length) throw new Error('hub wiki content:\n  ' + errors.join('\n  '));

  const postTitle = (L, s) => { try { return JSON.parse(readFileSync(join(root, 'src/data', L, 'posts', s + '.json'), 'utf8')).title; } catch (e) { return s; } };
  const bookTitle = (L, b) => {
    try { const j = JSON.parse(readFileSync(join(root, 'src/data/library/books', b + '.json'), 'utf8')); return (j[L] && j[L].title) || j.title || b; } catch (e) { return b; }
  };
  const out = {};
  // translated languages: the English page with every key found in src/data/<code>/wiki-ui.json put on top
  const live = extra.filter((C) => dict[C]), ovPages = {};
  const linkSet = (lines) => [...new Set(lines.flatMap((l) => [...l.matchAll(LINK_RE)].map((m) => m[1])))].sort().join(',');
  for (const C of live) {
    const d = dict[C], str = (k, dflt) => (typeof d[k] === 'string' && d[k] ? d[k] : dflt);
    ovPages[C] = {};
    for (const p of pages) {
      const body = p.en.body.map((line, i) => str(`${p.slug}:body[${i}]`, line));
      const ok = linkSet(body) === linkSet(p.en.body);
      if (!ok) console.warn(`! wiki [${C}] ${p.slug}: [[links]] differ from English, English body kept`);
      ovPages[C][p.slug] = { title: str(`${p.slug}:title`, p.en.title), sum: str(`${p.slug}:sum`, p.en.sum), body: ok ? body : p.en.body };
    }
  }
  const content = (p, L) => (ovPages[L] ? ovPages[L][p.slug] : p[L]);
  const T = (L, k, dflt) => (ovPages[L] && typeof dict[L][k] === 'string' && dict[L][k] ? dict[L][k] : dflt); // vi / en: dflt
  const own = (L) => !!ovPages[L];
  const postHref = (L, s) => (!own(L) || existsSync(join(root, 'src/data', L, 'posts', s + '.json')) ? [L, `/${L}/${s}`] : ['en', `/en/${s}`]); // [title language, href]
  for (const L of [...LANGS, ...live]) {
    const back = {};
    const idx = {};
    for (const p of pages) {
      const c = content(p, L);
      const links = [...new Set(linksIn(c.body))].filter((s) => s !== p.slug);
      for (const s of links) (back[s] = back[s] || []).push(p.slug);
      const plain = (own(L) ? p.en : c).body.join(' ').replace(LINK_RE, (m, s, lab) => lab || (bySlug.get(s)[own(L) ? 'en' : L].title)).replace(/[*`$#-]/g, ' ');
      idx[p.slug] = {
        d: p.domain, t: c.title, s: c.sum, tags: p.tags || [], b: c.body, l: links,
        r: ((p.read && p.read[own(L) ? 'en' : L]) || []).map((s) => { const [tl, h] = postHref(L, s); return { h, t: postTitle(tl, s) }; }),
        k: (p.books || []).map((b) => ({ h: own(L) ? `/en/library/${b}` : `/${L}/library/${b}`, t: bookTitle(own(L) ? 'en' : L, b) })),
        o: p.tools || [],
        w: plain.split(/\s+/).filter(Boolean).length,
      };
    }
    for (const s of Object.keys(idx)) idx[s].bl = (back[s] || []).sort();
    const tags = {};
    for (const s of Object.keys(idx)) for (const t of idx[s].tags) tags[t] = (tags[t] || 0) + 1;
    const S = own(L) ? 'en' : L; // source half
    out[L] = {
      v: 1, lang: L, title: T(L, 'meta:title', meta.title[S]), tagline: T(L, 'meta:tagline', meta.tagline[S]),
      domains: meta.domains.map((d) => ({ id: d.id, icon: d.icon, t: T(L, `domain:${d.id}.t`, d[S]), s: T(L, `domain:${d.id}.s`, d['d' + S]), n: pages.filter((p) => p.domain === d.id).length })),
      tagNames: Object.fromEntries(Object.entries(meta.tags).map(([k, v]) => [k, T(L, `tag:${k}`, v[S])])),
      tags,
      tools: Object.fromEntries(Object.entries(meta.tools).map(([k, v]) => [k, { t: T(L, `tool:${k}`, v[S]), hub: v.hub || null, h: v.href ? (own(L) ? v.href.en.replace(/^\/en(?=\/|$)/, `/${L}`) : v.href[L]) : null }])),
      pages: idx,
    };
  }
  return out;
}

export default async function () {
  if (!existsSync(DIR)) return [];
  const w = buildWiki(ROOT);
  return Object.keys(w).map((L) => ({ url: `/data/hub/wiki/${L}.json`, html: JSON.stringify(w[L]) }));
}
