import { listDescription, listTitle } from '../../lib/seo-titles.mjs';
import { BACKCOM_EXPLAINER } from '../../config/geo-hub.mjs';
import { rebateReadingLinks } from '../../lib/rebate-reading.mjs';
// T5b-blog entry: renders every T5-blog route (blog index, categories (+/page/N), authors (+/page/N),
// all root-level articles) from whatever T5a has written to src/data at build time, plus client JSON
// for search / ?pg= / ?thi-truong= filtering.
// SEO: every page goes through src/lib/seo.mjs applySeo() (docs/seo/INTEGRATION.md §1 + T5b): one JSON-LD @graph,
// vi/en/x-default hreflang, absolute og:image, Markdown-twin link. No ratings in structured data.
import { loadBlog } from './_data.mjs';
import { renderArticle } from './_article.mjs';
import { renderIndex, renderCategory, renderAuthor, clientIndex, clientCats, authorSlices, PER } from './_listing.mjs';
import { buildEditorial, renderEditorial } from './_editorial.mjs';
import { S, dec } from './_shared.mjs';
import { applySeo, article, faqPage, itemList, profilePage } from '../../lib/seo.mjs';
import { tr as trLang } from '../../lib/i18n.mjs';
import { uiTree, tpl } from '../../lib/ui-tree.mjs';
import { htmlLang } from '../../lib/lang-pages.mjs';

const CSS = ['/assets/css/pages/blog.css'];
const JS = ['/assets/js/pages/blog.js'];
// same robots value as the source pages (backcom.io blog, 2026-12-01)
const ROBOTS = 'index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1';

// diacritics-insensitive folding shared with assets/js/pages/blog.js (search)
export const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const plain = (html) => dec(String(html || '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#8217;|&rsquo;/g, '’').replace(/&#8211;|&ndash;/g, '–').replace(/&#8220;|&#8221;/g, '"').replace(/&#\d+;/g, ' '));
const tokens = (s) => [...new Set(fold(s).split(/\s+/).filter(Boolean))].join(' ');

// Search index for ?q= (the source's server index stops at 2026-10-02; this one covers EVERY post: title + description +
// summary + body + FAQ + headings + tags). The "top brokers" carousel that ends every body is not indexed (on the source
// "exness" matches 39 VI posts, not all of them). Body text is stored as de-duplicated folded tokens, which answers the same
// AND-of-substrings query as the full text (terms never contain spaces) at a fraction of the size.
function searchIndex(blog) {
  return {
    v: 1,
    posts: blog.all.map((p) => [p.slug, fold(dec(p.title)), tokens([p.description, p.summary, plain(p.html.replace(/<aside data-block="top-brokers"[\s\S]*?<\/aside>/g, ' ')), ...p.faq.map((f) => `${f.q} ${f.a}`), ...p.toc.map((t) => t.text), ...p.tags].map(dec).join(' '))]),
  };
}

// static stand-in for a server redirect (/blog/page/N -> ?pg=N, /page/1 -> archive root): noindex + refresh + replace().
// Its canonical is its own URL (a canonical pointing at the target would shadow the real page in canonical-keyed tools).
function redirectStub(lang, from, to) {
  return `<!doctype html><html lang="${htmlLang(lang)}"><head><meta charset="utf-8"><title>${uiTree(lang, 'blog.i').redirecting}</title>
<meta name="description" content=""><meta name="robots" content="noindex, follow"><link rel="canonical" href="https://backcomtrader.vn${from}">
<meta http-equiv="refresh" content="0; url=${to}"><script>location.replace(${JSON.stringify(to)} + location.hash)</script></head>
<body><p><a href="${to}">${to}</a></p></body></html>`;
}

export default async function blogPages(ctx) {
  const out = [];
  const page = (lang, o, seo) => applySeo(ctx.renderPage({ lang, css: CSS, js: JS, chrome: 'full', ...o }), {
    lang, url: o.url, title: o.title, description: o.description, alternates: o.alternates, robots: ROBOTS, replaceJsonLd: true, ...seo,
  });
  for (const lang of ctx.langs) {
    const blog = loadBlog(ctx.root, lang);
    const { tax } = blog;
    const meta = tax.meta || {};
    const otherLang = lang === 'vi' ? 'en' : 'vi';
    const otherTax = loadBlog(ctx.root, otherLang).tax;
    const blogName = dec(blog.t.blogName);
    const editorial = buildEditorial(blog, loadBlog(ctx.root, 'vi'));
    const metatrader = editorial.topics.find((topic) => topic.url.endsWith('/metatrader'));
    const freeChart = editorial.topics.find((topic) => topic.key === 'bieu-do-mien-phi');
    const extraTopics = [editorial.news, metatrader, freeChart].filter((topic) => topic?.n);
    const searchUrl = `/${lang}/blog?q={search_term_string}`;
    const listNodes = (url, posts, name) => [itemList(posts.map((p) => ({ name: dec(p.title), url: `/${lang}/${p.slug}`, image: p.cover })), { url, name: dec(name) })];

    // ---- articles
    for (const p of blog.posts.values()) {
      const links = editorial.linksFor(p);
      const guides = `/${lang}/${p.slug}` === trLang(BACKCOM_EXPLAINER, lang)
        ? [...links, ...rebateReadingLinks(lang).slice(1)
          .filter(([url]) => !links.some((link) => link.url === url)).map(([url, title]) => ({ url, title }))]
        : links;
      const r = renderArticle(blog, p, guides);
      const { article: a, faq, ...seo } = r.seo;
      out.push({ url: r.url, html: page(lang, { url: r.url, title: r.title, description: r.description, body: r.body, head: r.head, alternates: r.alternates, bodyClass: 'page-blog page-post' }, { ...seo, searchUrl, schema: [article(a), faqPage(faq, { url: r.url })] }) });
    }
    if (!blog.posts.size) continue;

    // ---- blog index (?pg=N / ?q= are rendered client-side from posts.json + search.json)
    const idx = renderIndex(blog, 1, extraTopics);
    const m0 = meta['/blog'] || {};
    const idxTitle = m0.title || blogName;
    out.push({ url: idx.url, html: page(lang, { url: idx.url, title: idxTitle, description: m0.description || blog.t.sub, body: idx.body, alternates: { [lang]: `/${lang}/blog`, [otherLang]: `/${otherLang}/blog` }, bodyClass: 'page-blog page-blog-index' }, { pageType: 'CollectionPage', searchUrl, breadcrumbs: [{ name: blogName, url: idx.url }], schema: listNodes(idx.url, idx.posts, idxTitle) }) });
    // /blog/page/N -> /blog?pg=N (301 on the source)
    for (let i = 1; i <= idx.total; i++) out.push({ url: `/${lang}/blog/page/${i}`, html: redirectStub(lang, `/${lang}/blog/page/${i}`, i === 1 ? `/${lang}/blog` : `/${lang}/blog?pg=${i}`) });

    for (const entry of renderEditorial(blog, editorial)) {
      const { url, title, description, body, alternates, breadcrumbs } = entry;
      const seoTitle = `${title} | BackComTrader`;
      out.push({ url, html: page(lang, { url, title: seoTitle, description, body, alternates, bodyClass: 'page-blog page-blog-editorial' },
        { pageType: 'CollectionPage', breadcrumbs, schema: listNodes(url, entry.posts, title) }) });
      const legacy = url.replace(`/${lang}/blog/`, `/${lang}/`);
      out.push({ url: legacy, html: redirectStub(lang, legacy, url) });
    }
    const legacyKnowledge = editorial.knowledge.url.replace(`/${lang}/blog/`, `/${lang}/`);
    out.push({ url: legacyKnowledge, html: redirectStub(lang, legacyKnowledge, editorial.knowledge.url) });

    const pageOf = (n, total) => (blog.t.pageTpl || '{n}/{t}').replace('{n}', n).replace('{t}', total);
    // ---- categories (+ /page/N)
    for (const slug of tax.order) {
      const cat = tax.cats[slug];
      if (!cat) continue;
      const n = blog.catPosts(slug).length;
      const pages = Math.max(1, Math.ceil(n / PER.cat));
      const m = meta[`/blog/${slug}`] || {};
      // matching category on the other language (same position in the snapshot order, e.g. kien-thuc <-> knowledge)
      const oi = tax.order.indexOf(slug);
      const oslug = otherTax.order[oi] && otherTax.cats[otherTax.order[oi]] && otherTax.cats[otherTax.order[oi]].group === cat.group ? otherTax.order[oi] : (otherTax.cats[slug] ? slug : '');
      for (let i = 1; i <= pages; i++) {
        const guideTiles = i === 1 && `/${lang}/blog/${slug}` === editorial.knowledge.url ? editorial.guideTiles : '';
        const r = renderCategory(blog, cat, i, { extraTopics, guideTiles });
        const alts = { [lang]: r.url };
        if (oslug && i === 1) alts[otherLang] = `/${otherLang}/blog/${oslug}`;
        const own = m.title || `${dec(cat.label)} | BackComTrader`;
        const title = i > 1 ? listTitle(own, dec(cat.label), tpl(uiTree(lang, 'blog.i').pageSuffix, { n: i })) : own;
        const schema = listNodes(r.url, r.posts, cat.h1 || cat.label);
        if (guideTiles) schema.push(itemList(editorial.topics.map(({ url, title }) => ({ url, name: title })), { url: r.url, id: 'guides' }));
        out.push({ url: r.url, html: page(lang, { url: r.url, title, description: i > 1 ? listDescription(`${dec(cat.h1 || cat.label)} · ${pageOf(i, pages)}`, r.posts.map((p) => dec(p.title))) : m.description || '', body: r.body, alternates: alts, bodyClass: 'page-blog page-blog-cat' }, { pageType: 'CollectionPage', breadcrumbs: [{ name: blogName, url: `/${lang}/blog` }, { name: dec(cat.h1 || cat.label), url: r.url }], schema }) });
      }
      out.push({ url: `/${lang}/blog/${slug}/page/1`, html: redirectStub(lang, `/${lang}/blog/${slug}/page/1`, `/${lang}/blog/${slug}`) });
    }

    // ---- authors (+ /page/N)
    for (const a of Object.values(blog.authors)) {
      if (!a.slug || !a.name) continue;
      const pages = authorSlices(blog, a).length;
      const m = meta[`/author/${a.slug}`] || {};
      for (let i = 1; i <= pages; i++) {
        const r = renderAuthor(blog, a, i);
        const own = m.title || `${dec(a.name)} | BackComTrader`;
        const title = i > 1 ? listTitle(own, dec(a.name), tpl(uiTree(lang, 'blog.i').pageSuffix, { n: i })) : own;
        const authorEntry = { slug: a.slug, name: dec(a.name), image: a.avatarLocal || a.avatar, jobTitle: a.jobTitle || undefined, bio: a.bio, sameAs: a.sameAs };
        out.push({ url: r.url, html: page(lang, { url: r.url, title, description: i > 1 ? listDescription(`${dec(a.name)} · ${pageOf(i, pages)}`, r.posts.map((p) => dec(p.title))) : m.description || a.bio || '', body: r.body, alternates: { [lang]: r.url, ...(i === 1 ? { [otherLang]: `/${otherLang}/author/${a.slug}` } : {}) }, bodyClass: 'page-blog page-blog-author' }, { type: 'profile', breadcrumbs: [{ name: blogName, url: `/${lang}/blog` }, { name: dec(a.name), url: r.url }], schema: [profilePage({ url: r.url, lang, name: title, description: m.description || a.bio || '', author: authorEntry }), ...listNodes(r.url, r.posts, a.allTitle || a.name)] }) });
      }
      if (pages > 1) out.push({ url: `/${lang}/author/${a.slug}/page/1`, html: redirectStub(lang, `/${lang}/author/${a.slug}/page/1`, `/${lang}/author/${a.slug}`) });
    }

    // ---- client data
    out.push({ url: `/${lang}/blog/posts.json`, html: JSON.stringify({ cats: clientCats(blog), posts: clientIndex(blog), s: { minRead: trLang(S, lang).minRead } }) });
    out.push({ url: `/${lang}/blog/search.json`, html: JSON.stringify(searchIndex(blog)) });
  }
  return out;
}
