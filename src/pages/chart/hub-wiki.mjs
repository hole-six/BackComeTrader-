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

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const DIR = join(ROOT, 'src/data/hub/wiki');
const LANGS = ['vi', 'en'];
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
  const linksOf = (p, L) => {
    const out = [];
    for (const line of p[L] ? p[L].body : []) for (const m of line.matchAll(LINK_RE)) out.push(m[1]);
    return out;
  };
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
  for (const L of LANGS) {
    const back = {};
    const idx = {};
    for (const p of pages) {
      const links = [...new Set(linksOf(p, L))].filter((s) => s !== p.slug);
      for (const s of links) (back[s] = back[s] || []).push(p.slug);
      const c = p[L];
      const plain = c.body.join(' ').replace(LINK_RE, (m, s, lab) => lab || (bySlug.get(s)[L].title)).replace(/[*`$#-]/g, ' ');
      idx[p.slug] = {
        d: p.domain, t: c.title, s: c.sum, tags: p.tags || [], b: c.body, l: links,
        r: ((p.read && p.read[L]) || []).map((s) => ({ h: `/${L}/${s}`, t: postTitle(L, s) })),
        k: (p.books || []).map((b) => ({ h: `/${L}/library/${b}`, t: bookTitle(L, b) })),
        o: p.tools || [],
        w: plain.split(/\s+/).filter(Boolean).length,
      };
    }
    for (const s of Object.keys(idx)) idx[s].bl = (back[s] || []).sort();
    const tags = {};
    for (const s of Object.keys(idx)) for (const t of idx[s].tags) tags[t] = (tags[t] || 0) + 1;
    out[L] = {
      v: 1, lang: L, title: meta.title[L], tagline: meta.tagline[L],
      domains: meta.domains.map((d) => ({ id: d.id, icon: d.icon, t: d[L], s: d['d' + L], n: pages.filter((p) => p.domain === d.id).length })),
      tagNames: Object.fromEntries(Object.entries(meta.tags).map(([k, v]) => [k, v[L]])),
      tags,
      tools: Object.fromEntries(Object.entries(meta.tools).map(([k, v]) => [k, { t: v[L], hub: v.hub || null, h: v.href ? v.href[L] : null }])),
      pages: idx,
    };
  }
  return out;
}

export default async function () {
  if (!existsSync(DIR)) return [];
  const w = buildWiki(ROOT);
  return LANGS.map((L) => ({ url: `/data/hub/wiki/${L}.json`, html: JSON.stringify(w[L]) }));
}
