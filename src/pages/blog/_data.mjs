// T5b-blog data layer: reads whatever T5a has written to src/data/{lang}/ at build time and merges it with
// the listing snapshot in _taxonomy.json (verbatim labels/colours/icons + source display order).
// BLOG_DATA_DIR=<dir> overrides src/data (used for offline fixtures).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AVATARS } from './_shared.mjs';
import { tr as trLang } from '../../lib/i18n.mjs';
import { uiTree } from '../../lib/ui-tree.mjs';

export default async () => [];

const HERE = dirname(fileURLToPath(import.meta.url));
const readJson = (p, fb) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return fb; } };
const TAX = readJson(join(HERE, '_taxonomy.json'), {});
const META = readJson(join(HERE, '_postmeta.json'), {});

// _taxonomy.json = the STRUCTURE of the listing snapshot per language (order, groups, colours, icons, post lists, links); every text of it
// (t.*, category / author labels, meta titles) lives in src/data/<code>/ui-misc.json "blog.*" and is laid over it here.
// A language without its own snapshot (every translated language) uses the English structure with its own (or English) text.
const NO_TAX = { t: {}, order: [], cats: {}, authors: {}, lists: {} };
export function localTax(lang) {
  const sk = trLang(TAX, lang) || NO_TAX; const d = uiTree(lang, 'blog');
  const dt = d.t || {};
  const cats = {}; for (const [slug, c] of Object.entries(sk.cats || {})) cats[slug] = { ...c, ...((d.cat || {})[slug] || {}) };
  const authors = {};
  for (const [slug, a] of Object.entries(sk.authors || {})) { const { teamLabel, ...txt } = (d.au || {})[slug] || {}; authors[slug] = { ...a, ...txt, team: a.team ? { ...a.team, ...(teamLabel === undefined ? {} : { label: teamLabel }) } : a.team }; }
  const meta = {}; const m = d.meta || {};
  if (m.index) meta['/blog'] = m.index;
  for (const slug of Object.keys(sk.cats || {})) if (m.cat && m.cat[slug]) meta[`/blog/${slug}`] = m.cat[slug];
  for (const slug of Object.keys(sk.authors || {})) if (m.au && m.au[slug]) meta[`/author/${slug}`] = m.au[slug];
  return { ...sk, t: { ...(sk.t || {}), ...dt, app: { ...(sk.t || {}).app, ...dt.app }, ad: { ...(sk.t || {}).ad, ...dt.ad } }, cats, authors, meta };
}

// root-level routes that are not articles on the source (static pages handled elsewhere)
const NOT_ARTICLE = new Set(['refer-a-friend', 'rebate-signup']);

const cache = new Map();
export function loadBlog(root, lang) {
  const key = `${root}|${lang}`;
  if (cache.has(key)) return cache.get(key);
  const dataDir = process.env.BLOG_DATA_DIR || join(root, 'src/data');
  const tax = localTax(lang);
  const pdir = join(dataDir, lang, 'posts');
  const bidx = readJson(join(dataDir, lang, 'blog-index.json'), {}) || {};
  const cards = bidx.cards || {};
  const posts = new Map();
  if (existsSync(pdir)) {
    for (const f of readdirSync(pdir)) {
      if (!f.endsWith('.json')) continue;
      const p = readJson(join(pdir, f), null);
      if (!p || !p.slug || !p.title || typeof p.html !== 'string' || NOT_ARTICLE.has(p.slug)) continue;
      p.lang = lang;
      p.url = p.url || `/${lang}/${p.slug}`;
      p.categories = Array.isArray(p.categories) ? p.categories : [];
      p.tags = Array.isArray(p.tags) ? p.tags : [];
      p.toc = Array.isArray(p.toc) ? p.toc : [];
      p.faq = Array.isArray(p.faq) ? p.faq : [];
      p.related = Array.isArray(p.related) ? p.related : [];
      p.readingMinutes = Number(p.readingMinutes) || Math.max(1, Math.round(p.html.replace(/<[^>]+>/g, ' ').split(/\s+/).length / 230));
      const pm = (trLang(META, lang) && trLang(META, lang)[p.slug]) || {};
      p.excerptFull = pm.e || '';
      p.headAvatar = pm.av ? `/assets/img/blog/${pm.av}` : '';
      p.headAuthor = pm.an || '';
      p.authorBox = pm.ab || null;
      if (!p.rating && pm.rt) p.rating = { score: pm.rt.s, count: pm.rt.c };
      // listing cards on the source show their own reading time (differs from the article header)
      p.listMinutes = Number(cards[p.slug] && cards[p.slug].readingMinutes) || p.readingMinutes;
      posts.set(p.slug, p);
    }
  }
  // authors.json (T5a) merged over the snapshot; avatars always point at local copies when known
  const authors = {};
  for (const [slug, a] of Object.entries(tax.authors || {})) authors[slug] = { ...a };
  for (const a of readJson(join(dataDir, lang, 'authors.json'), []) || []) {
    if (!a || !a.slug) continue;
    authors[a.slug] = { ...(authors[a.slug] || {}), ...Object.fromEntries(Object.entries(a).filter(([, v]) => v !== '' && v != null)) };
  }
  for (const a of Object.values(authors)) a.avatarLocal = AVATARS[a.slug] || a.avatar || '';

  const byDate = (a, b) => String(b.publishedAt || b.published || '').localeCompare(String(a.publishedAt || a.published || ''));
  const ordered = (snapList, pred) => {
    const seen = new Set();
    const out = [];
    for (const s of snapList || []) { const p = posts.get(s); if (p && !seen.has(s) && (!pred || pred(p, true))) { seen.add(s); out.push(p); } }
    const rest = [...posts.values()].filter((p) => !seen.has(p.slug) && pred && pred(p, false)).sort(byDate);
    // keep the source order but slot newer local-only posts in by date
    for (const p of rest) {
      const i = out.findIndex((q) => byDate(p, q) < 0);
      if (i < 0) out.push(p); else out.splice(i, 0, p);
    }
    return out;
  };
  const snapIndex = tax.lists['/blog'] || [];
  const all = ordered(snapIndex, () => true);

  const catOf = (slug) => tax.cats[slug];
  const inCat = (p, slug) => p.category === slug || p.categories.includes(slug) || (tax.lists[`/blog/${slug}`] || []).includes(p.slug);
  const catPosts = (slug) => ordered(tax.lists[`/blog/${slug}`], (p) => inCat(p, slug));
  const authorPosts = (slug) => ordered(tax.lists[`/author/${slug}`], (p, inSnap) => inSnap || p.author === slug);

  const primaryCat = (p) => {
    const c = catOf(p.category) || Object.values(tax.cats).find((x) => x.group === 'topic' && p.categories.includes(x.slug));
    return c || null;
  };

  const blog = { lang, tax, t: tax.t, posts, all, authors, catOf, catPosts, authorPosts, inCat, primaryCat };
  cache.set(key, blog);
  return blog;
}

// first n words of an excerpt, source style ("…" appended when cut)
export function trimWords(s, n) {
  const clean = String(s || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const words = clean.replace(/…$/, '').split(' ');
  if (words.length <= n && !clean.endsWith('…')) return clean;
  return words.slice(0, n).join(' ').replace(/[,;:]$/, '') + '…';
}
export const excerptOf = (p, n) => (p.excerptFull ? trimWords(p.excerptFull, n) : p.excerpt ? trimWords(p.excerpt, n) : trimWords(p.description, n));
export const excerptLong = (p) => p.excerptFull || (p.excerpt && !p.excerpt.endsWith('…') ? p.excerpt : '') || p.description || p.excerpt || '';
