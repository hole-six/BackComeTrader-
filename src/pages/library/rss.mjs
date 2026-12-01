// RSS 2.0 feeds (DELTA L1, reference /feed.xml with language vi, AUTH-141), one per language:
//   /{lang}/library/rss.xml  the reading hub: books + articles, newest first (links to the library pages)
//   /{lang}/blog/rss.xml     the blog: articles, newest first (links to the original blog URLs)
// The blog module emits no feed, so the library owns both (coordinated in the library-delta task).
// Data: src/data/library/* and src/data/{lang}/posts/*.json, read through the library loaders. Deterministic output:
// lastBuildDate is the newest item date, never the build time.
import { join } from 'node:path';
import { ORIGIN, abs } from '../../lib/seo.mjs';
import { brandText } from '../../config/brand.mjs';
import { T, excerpt } from './shared.mjs';
import { readJSON, loadBooks, loadPosts, buildModel } from './index.mjs';

export const FEED_MAX = 50;

// XML 1.0 forbids most C0 controls, even escaped.
const x = (s) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
// Visible text (titles, descriptions, categories, names) gets the brand rename the layout applies to HTML pages.
const tx = (s) => x(brandText(s));
/** ISO date or date-time -> RFC 822 (RSS pubDate). Date-only values are taken as 00:00 UTC. */
export function rfc822(iso) {
  const s = String(iso || '');
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? s + 'T00:00:00Z' : s);
  return isNaN(d) ? '' : d.toUTCString();
}

/**
 * One RSS 2.0 document. ch: { title, link, self, description, lang }; items: [{ title, link, description, date, category, creator, image }].
 */
export function rssXml(ch, items) {
  const dates = items.map((i) => i.date).filter(Boolean).sort();
  const last = dates.length ? rfc822(dates[dates.length - 1]) : '';
  const item = (i) => [
    '    <item>',
    `      <title>${tx(i.title)}</title>`,
    `      <link>${x(abs(i.link))}</link>`,
    `      <guid isPermaLink="true">${x(abs(i.link))}</guid>`,
    i.description ? `      <description>${tx(i.description)}</description>` : '',
    i.date ? `      <pubDate>${rfc822(i.date)}</pubDate>` : '',
    ...[].concat(i.category || []).filter(Boolean).map((c) => `      <category>${tx(c)}</category>`),
    i.creator ? `      <dc:creator>${tx(i.creator)}</dc:creator>` : '',
    i.image ? `      <media:thumbnail url="${x(abs(i.image))}"/>` : '',
    '    </item>',
  ].filter(Boolean).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>${tx(ch.title)}</title>
    <link>${x(abs(ch.link))}</link>
    <atom:link href="${x(abs(ch.self))}" rel="self" type="application/rss+xml"/>
    <description>${tx(ch.description)}</description>
    <language>${ch.lang === 'vi' ? 'vi' : 'en'}</language>
${last ? `    <lastBuildDate>${last}</lastBuildDate>\n` : ''}    <image>
      <url>${ORIGIN}/assets/img/brand/icon-512.png</url>
      <title>${tx(ch.title)}</title>
      <link>${x(abs(ch.link))}</link>
    </image>
${items.map(item).join('\n')}
  </channel>
</rss>
`;
}

const COPY = {
  vi: { blogTitle: 'Blog BackComTrader', blogDesc: 'Bài viết mới nhất của BackComTrader về forex, crypto, sàn giao dịch và hoàn phí.' },
  en: { blogTitle: 'BackComTrader Blog', blogDesc: 'The latest BackComTrader articles on forex, crypto, brokers, exchanges and trading rebates.' },
};

export default async function rss(ctx) {
  const root = ctx.root;
  const catalog = readJSON(join(root, 'src/data/library/catalog.json'), { order: [], categories: {}, wpm: { en: 230, vi: 210 } });
  const books = loadBooks(root, catalog);
  const out = [];
  for (const lang of ctx.langs) {
    const t = T[lang];
    const posts = loadPosts(root, lang);
    const authors = readJSON(join(root, 'src/data', lang, 'authors.json'), []);
    const authorName = (slug) => (Array.isArray(authors) && authors.find((a) => a.slug === slug)?.name) || 'BackComTrader';
    const M = buildModel(lang, books, posts, catalog);

    // Library feed: every hub item (books + articles) in hub order, newest first.
    const libItems = M.items.slice(0, FEED_MAX).map((it) => (it.kind === 'book'
      ? { title: it.title, link: it.url, description: it.ex, date: catalog.added || it.date, category: it.tag.label, creator: it.book.author, image: it.book.cover?.src || it.book.thumb?.src }
      : { title: it.title, link: it.url, description: it.post.description || it.ex, date: it.post.publishedAt || it.date, category: it.tag.label, creator: authorName(it.post.author), image: it.post.coverCard || it.post.cover }));
    out.push({ url: `/${lang}/library/rss.xml`, html: rssXml({ title: t.hub.name, link: `/${lang}/library`, self: `/${lang}/library/rss.xml`, description: t.hubDesc, lang }, libItems) });

    // Blog feed: articles at their original blog URLs, newest first.
    const blog = posts.filter((p) => typeof p.url === 'string' && p.url.startsWith(`/${lang}/`))
      .sort((a, b) => String(b.publishedAt || b.published || '').localeCompare(String(a.publishedAt || a.published || '')) || a.slug.localeCompare(b.slug))
      .slice(0, FEED_MAX)
      .map((p) => ({ title: p.title, link: p.url, description: p.description || excerpt(p.excerpt || ''), date: p.publishedAt || p.published, category: p.category, creator: authorName(p.author), image: p.coverCard || p.cover }));
    out.push({ url: `/${lang}/blog/rss.xml`, html: rssXml({ title: COPY[lang].blogTitle, link: `/${lang}/blog`, self: `/${lang}/blog/rss.xml`, description: COPY[lang].blogDesc, lang }, blog) });
  }
  return out;
}
