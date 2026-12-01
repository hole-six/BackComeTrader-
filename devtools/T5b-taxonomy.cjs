// Builds src/pages/blog/_taxonomy.json from the listing snapshot (docs/research/T5b-blog/listing/*).
// Captures verbatim source strings (labels, descriptions, icons, colours, author heroes) and the ordered
// membership of every listing (index, categories, authors) so the static build reproduces backcom.io.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const L = path.join(ROOT, 'docs/research/T5b-blog/listing');
const C = path.join(L, 'cache');
const read = (p) => fs.readFileSync(path.join(C, p.replace(/^\//, '').replace(/[\/?=&]/g, '_') + '.html'), 'utf8');
const mainOf = (h) => h.slice(h.indexOf('<main'), h.indexOf('</main>'));
const strip = (s = '') => s.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const dec = (s = '') => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const txt = (s) => dec(strip(s));
const cleanSvg = (s) => s ? s.replace(/ class="[^"]*"/g, '').replace(/ aria-hidden="true"/g, '') : '';

const out = {};
for (const lang of ['vi', 'en']) {
  const snap = JSON.parse(fs.readFileSync(path.join(L, `${lang}.json`), 'utf8'));
  const idx = mainOf(read(`/${lang}/blog`));
  const T = {};
  // ---- index strings
  const crumb = idx.match(/<nav class="bcb-hero-crumb[^>]*>([\s\S]*?)<\/nav>/)[1];
  T.home = txt(crumb.match(/<a[^>]*>([\s\S]*?)<\/a>/)[1]);
  T.blogName = txt(crumb.match(/<span class="text-ink-3">([\s\S]*?)<\/span>/)[1]);
  const h1 = idx.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1];
  T.h1Lead = txt(h1.replace(/<span[\s\S]*$/, ''));
  T.h1Accent = txt((h1.match(/<span class="text-accent">([\s\S]*?)<\/span>/) || [])[1] || '');
  T.sub = txt(idx.match(/<p class="bcb-sub[^>]*>([\s\S]*?)<\/p>/)[1]);
  const hs = idx.match(/<form class="bcb-hero-search[\s\S]*?<\/form>/)[0];
  T.searchPh = dec(hs.match(/placeholder="([^"]*)"/)[1]);
  T.searchBtn = txt(hs.match(/<button[^>]*>([\s\S]*?)<\/button>/)[1]);
  const sug = idx.match(/<div class="mt-3 flex flex-wrap items-center gap-2 text-caption">([\s\S]*?)<\/div>/);
  T.suggestLabel = sug ? txt(sug[1].match(/<span[^>]*>([\s\S]*?)<\/span>/)[1]) : '';
  T.suggestions = sug ? [...sug[1].matchAll(/<a href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({ href: dec(m[1]), label: txt(m[2]) })) : [];
  // chip groups
  const nav = idx.match(/<nav aria-label="([^"]*)" class="bcb-chips-t[\s\S]*?<\/nav>/);
  T.chipsAria = dec(nav[1]);
  const groups = [...nav[0].matchAll(/<span class="w-\[76px\][^>]*>([\s\S]*?)<\/span><div[^>]*>([\s\S]*?)<\/div><\/div>/g)];
  T.groups = groups.map((g) => txt(g[1]));
  const cats = {};
  const order = [];
  groups.forEach((g, gi) => {
    for (const m of g[2].matchAll(/<a href="\/[a-z]+\/blog(?:\/([a-z0-9-]+))?"[^>]*>([\s\S]*?)<\/a>/g)) {
      const slug = m[1] || '';
      const dot = (m[2].match(/--dot:([^"]+)"/) || [])[1] || '';
      const label = txt(m[2].replace(/<span class="text-caption[\s\S]*?<\/span>/, ''));
      if (!slug) { T.allLabel = label; continue; }
      cats[slug] = { slug, label, group: ['market', 'topic', 'broker'][gi], dot };
      order.push(slug);
    }
  });
  T.updatedTitle = txt(idx.match(/<section class="flex flex-col rounded-3xl[\s\S]*?<h2[^>]*>([\s\S]*?)<\/h2>/)[1]);
  T.latestTitle = txt(idx.match(/<h2 class="text-h4 text-ink">([\s\S]*?)<\/h2>/)[1]);
  const pl = strip(idx.match(/<span class="shrink-0 text-caption text-ink-dim">([\s\S]*?)<\/span>/)[1]);
  T.pageTpl = pl.replace(/\d+/, '{n}').replace(/\d+/, '{t}');
  T.minRead = strip(idx.match(/<span>(\d+ [^<]*?)<\/span>/)[1]).replace(/^\d+ /, '');
  // sidebar app card
  const app = idx.match(/<div class="rounded-2xl border border-accent-edge bg-accent-faint p-5 bcb-w bcb-app">([\s\S]*?)<\/a><\/div>/)[1];
  T.app = { kicker: txt(app.match(/<p[^>]*>([\s\S]*?)<\/p>/)[1]), title: txt(app.match(/<h4[^>]*>([\s\S]*?)<\/h4>/)[1]), desc: txt(app.match(/<p class="mt-2[^>]*>([\s\S]*?)<\/p>/)[1]), href: dec(app.match(/<a href="([^"]*)"/)[1]), cta: txt(app.match(/<a [^>]*>([\s\S]*)$/)[1]) };
  const ad = idx.match(/<div class="bcb-w bcb-adslot">([\s\S]*?)<\/a><\/div>/)[1];
  T.ad = { label: txt(ad.match(/<p[^>]*>([\s\S]*?)<\/p>/)[1]), info: dec(ad.match(/aria-label="([^"]*)"/)[1]), tipTitle: txt(ad.match(/<p class="flex items-center[^>]*>([\s\S]*?)<\/p>/)[1]), tipBody: txt(ad.match(/<p class="mt-1\.5[^>]*>([\s\S]*?)<\/p>/)[1]), href: dec(ad.match(/<a href="([^"]*)"/)[1]), alt: dec(ad.match(/<img src="\/ads[^"]*" alt="([^"]*)"/)[1]) };
  // topics section
  const top = idx.match(/<section class="mt-16 sm:mt-20"><h2[^>]*>([\s\S]*?)<\/h2>([\s\S]*?)<\/section>/);
  T.topicsTitle = txt(top[1]);
  for (const m of top[2].matchAll(/<a href="\/[a-z]+\/blog\/([a-z0-9-]+)" class="bcb-topic[^"]*" style="--fc1:([^"]+)"><span[^>]*>(<svg[\s\S]*?<\/svg>)<\/span>[\s\S]*?<h3[^>]*>[\s\S]*?<\/h3><span[^>]*>([\s\S]*?)<\/span><\/span><span class="hidden text-small[^>]*>([\s\S]*?)<\/span><span[^>]*>([\s\S]*?)<svg/g)) {
    const c = cats[m[1]] || (cats[m[1]] = { slug: m[1], group: 'topic' });
    c.color = m[2]; c.icon = cleanSvg(m[3]); c.cardDesc = txt(m[5]);
    T.countTpl = strip(m[4]).replace(/\d+/, '{n}');
    T.viewCat = txt(m[6]);
  }
  // ---- category pages
  for (const slug of order) {
    const p = mainOf(read(`/${lang}/blog/${slug}`));
    const hd = p.match(/<header class="bcb-head[\s\S]*?<\/header>/)[0];
    const c = cats[slug];
    c.h1 = txt(hd.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1]);
    c.label = c.label || c.h1;
    c.color = c.color || hd.match(/--fc1:([^"]+)"/)[1];
    c.heroColor = hd.match(/--fc1:([^"]+)"/)[1];
    c.heroIcon = cleanSvg((hd.match(/--fc1:[^"]+">(<svg[\s\S]*?<\/svg>)/) || [])[1]);
    c.heroHtml = hd.match(/<div class="bcb-sub[^>]*>([\s\S]*?)<\/div>/)[1].replace(/<!-- -->/g, '');
    c.allTitle = txt(p.match(/<h2 class="text-h4 text-ink">([\s\S]*?)<\/h2>/)[1]);
    const chips = [...hd.matchAll(/<span class="rounded-full border border-hairline bg-surface-2[^>]*>([\s\S]*?)<\/span>/g)].map((m) => strip(m[1]));
    T.postsTpl = chips[0].replace(/\d+/, '{n}');
    T.updatedTpl = chips[1].replace(/[\d.]+$/, '{d}');
    if (!T.crumbBlog) T.crumbBlog = txt(hd.match(/<a href="\/[a-z]+\/blog"[^>]*>([\s\S]*?)<\/a>/)[1]);
    const up = p.match(/<section class="flex flex-col rounded-3xl[\s\S]*?<h2[^>]*>([\s\S]*?)<\/h2>/);
    if (up) T.catUpdatedTitle = txt(up[1]);
  }
  // pager page 2 title ("Tất Cả Bài Viết")
  try { T.allPostsTitle = txt(mainOf(read(`/${lang}/blog?pg=2`)).match(/<h2 class="text-h4 text-ink">([\s\S]*?)<\/h2>/)[1]); } catch { }
  // ---- authors
  const authors = {};
  for (const base of Object.keys(snap.lists).filter((k) => k.includes('/author/'))) {
    const slug = base.split('/').pop();
    const p = mainOf(read(base));
    const hd = p.match(/<header class="bcb-head[\s\S]*?<\/header>/)[0];
    const nav = hd.match(/<nav[^>]*>([\s\S]*?)<\/nav>/)[1];
    T.authorCrumb = txt(nav.match(/<span>([\s\S]*?)<\/span>/)?.[1] || '');
    const team = hd.match(/<a href="([^"]*)" class="inline-flex items-center gap-1\.5 rounded-full[^>]*>([\s\S]*?)<svg/);
    const h2s = [...p.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => txt(m[1]));
    authors[slug] = {
      slug,
      name: txt(hd.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1]),
      avatar: hd.match(/<img src="([^"]*)"/)[1],
      role: txt(hd.match(/<p class="mt-1 text-small[^>]*>([\s\S]*?)<\/p>/)[1]),
      bio: txt(hd.match(/<p class="bcb-sub[^>]*>([\s\S]*?)<\/p>/)[1]),
      topicsLabel: txt(hd.match(/<p class="text-micro[^>]*>([\s\S]*?)<\/p>/)[1]),
      team: team ? { href: team[1], label: txt(team[2]) } : null,
      updatedTitle: h2s.length > 1 ? h2s[0] : '',
      allTitle: h2s[h2s.length - 1],
      paginated: snap.lists[base].length > 1,
    };
  }
  // ---- membership (ordered)
  const lists = {};
  for (const [base, pages] of Object.entries(snap.lists)) {
    const seq = [];
    for (const pg of pages) for (const s of [pg.feat, ...pg.rows, ...pg.grid]) if (s && !seq.includes(s)) seq.push(s);
    lists[base.replace(`/${lang}`, '') || '/'] = seq;
  }
  const meta = {};
  for (const base of Object.keys(snap.lists)) {
    const h = read(base);
    meta[base.replace('/' + lang, '') || '/'] = { title: dec((h.match(/<title>([^<]*)<\/title>/) || [])[1] || ''), description: dec((h.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '') };
  }
  out[lang] = { t: T, order, cats, authors, lists, meta };
  console.log(lang, Object.keys(cats).length, 'cats', Object.keys(authors).length, 'authors', lists['/blog'].length, 'posts in index');
}
fs.writeFileSync(path.join(ROOT, 'src/pages/blog/_taxonomy.json'), JSON.stringify(out, null, 1));
