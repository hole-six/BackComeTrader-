import { isHiddenPath } from '../../config/brokers.mjs';
import { gridCard, pager } from './_listing.mjs';
import { dec, esc, I } from './_shared.mjs';

const COPY = {
  vi: {
    newsPath: 'tin-tuc', knowledgePath: 'kien-thuc',
    news: 'Tin tức & phân tích', knowledge: 'Trung tâm kiến thức',
    newsDesc: 'Đọc các bài phân tích dữ liệu kinh tế, sự kiện thị trường và chi phí giao dịch từ BackComTrader.',
    knowledgeDesc: 'Tìm hướng dẫn theo từng việc cần làm, từ mở tài khoản, dùng MT4/MT5 đến kiểm tra hoàn phí và xử lý lỗi.',
    latest: 'Bài phân tích & cập nhật', topics: 'Tìm theo chủ đề',
    topicGuide: 'Hướng dẫn trong chủ đề', search: 'Tìm bài trong chủ đề', noMatch: 'Không tìm thấy bài phù hợp.',
    sort: 'Sắp xếp bài viết', recommended: 'Thứ tự hướng dẫn', newest: 'Mới nhất',
    count: (n) => `${n} bài`, page: (n) => `Trang ${n}`, blog: 'Blog',
  },
  en: {
    newsPath: 'news', knowledgePath: 'knowledge',
    news: 'Market updates & analysis', knowledge: 'Trading knowledge centre',
    newsDesc: 'Read BackComTrader analyses of economic releases, market events and trading costs.',
    knowledgeDesc: 'Find guides for opening accounts, using MT4 and MT5, checking rebates and troubleshooting common problems.',
    latest: 'Analysis and updates', topics: 'Browse by topic',
    topicGuide: 'Guides in this topic', search: 'Find a guide in this topic', noMatch: 'No matching guides.',
    sort: 'Sort guides', recommended: 'Reading order', newest: 'Newest first',
    count: (n) => `${n} ${n === 1 ? 'article' : 'articles'}`, page: (n) => `Page ${n}`, blog: 'Blog',
  },
};

// Reading order is editorial. English results use the corresponding articles, where available.
const TOPICS = [
  {
    slug: { vi: 'bat-dau', en: 'getting-started' },
    title: { vi: 'Bắt đầu giao dịch', en: 'Getting started' },
    description: {
      vi: 'Tìm hiểu Forex và các bước mở tài khoản Exness, XM hoặc Vantage.',
      en: 'Learn how forex works and find account setup guides for Exness, XM and Vantage.',
    },
    icon: 'academy',
    posts: ['forex-la-gi-huong-dan-cho-nguoi-moi', 'cach-dang-ky-tai-khoan-exness', 'cach-dang-ky-tai-khoan-vantage', 'huong-dan-tao-tai-khoan-xm', 'nap-toi-thieu-exness-theo-loai-tai-khoan'],
  },
  {
    slug: { vi: 'nhan-hoan-phi', en: 'earning-rebates' },
    title: { vi: 'Nhận và kiểm tra hoàn phí', en: 'Earning and checking rebates' },
    description: {
      vi: 'Hiểu cách tính tiền hoàn theo lot, khi nào tiền về và cần kiểm tra gì khi chưa nhận được hoàn phí.',
      en: 'Understand how per-lot rebates are calculated, when they are paid and what to check if they are missing.',
    },
    icon: 'rebate',
    posts: ['rebate-forex-la-gi-cach-tinh-so-tien-hoan-theo-lot', 'chuong-trinh-hoan-phi-forex-hoat-dong', 'may-tinh-hoan-phi-forex-tinh-tien-hoan-moi-lot', 'khi-nao-nhan-hoan-phi-forex', 'hoan-phi-co-lam-tang-spread-khong', 'hoan-phi-forex-tai-khoan-cent'],
  },
  {
    slug: { vi: 'tai-khoan-nen-tang', en: 'accounts-platforms' },
    title: { vi: 'Tài khoản & nền tảng', en: 'Accounts & platforms' },
    description: {
      vi: 'So sánh loại tài khoản, đọc thông tin máy chủ và đăng nhập MT4 hoặc MT5 đúng cách.',
      en: 'Compare account types, check server details and sign in to MT4 or MT5.',
    },
    icon: 'blog',
    posts: ['cac-loai-tai-khoan-exness-so-sanh-chi-tiet', 'cac-loai-tai-khoan-xm-so-sanh-chi-tiet', 'cac-loai-tai-khoan-vantage', 'huong-dan-dang-nhap-exness-vao-mt4-mt5', 'dang-nhap-xm-vao-mt4-mt5-chi-tiet-cho-nguoi-moi', 'huong-dan-dang-nhap-vantage-vao-mt4-mt5', 'khong-tim-thay-server-exness-mt5'],
  },
  {
    slug: { vi: 'nap-rut', en: 'deposits-withdrawals' },
    title: { vi: 'Nạp và rút tiền', en: 'Deposits & withdrawals' },
    description: {
      vi: 'Đối chiếu phương thức, thời gian xử lý và thông tin cần kiểm tra trước khi nạp hoặc rút.',
      en: 'Review payment methods, processing times and what to check before depositing or withdrawing.',
    },
    icon: 'coins',
    posts: ['nap-rut-tien-exness-thoi-gian-xu-ly', 'nap-rut-tien-xm-thoi-gian-phi', 'nap-toi-thieu-exness-theo-loai-tai-khoan', 'nap-tien-san-forex-bang-usdt'],
  },
  {
    slug: { vi: 'san-pham-chi-phi', en: 'instruments-trading-costs' },
    title: { vi: 'Sản phẩm & chi phí giao dịch', en: 'Instruments & trading costs' },
    description: {
      vi: 'Tìm hiểu spread, phí qua đêm, chi phí giao dịch vàng và rủi ro khi giá mở cửa có khoảng trống.',
      en: 'Understand spreads, overnight charges, gold trading costs and the risks of price gaps.',
    },
    icon: 'candlestick',
    posts: ['phi-giao-dich-exness', 'phi-giao-dich-xm-chi-tiet', 'phi-giao-dich-vantage', 'hoan-phi-vang-xauusd-moi-lot-6-san', 'gap-gia-la-gi-gap-dau-tuan', 'don-bay-trong-forex-la-gi-cach-tinh'],
  },
  {
    slug: { vi: 'doi-tac-ib', en: 'ib-partners' },
    title: { vi: 'Đối tác IB', en: 'IB partners' },
    description: {
      vi: 'Tìm hiểu vai trò của IB và đọc hướng dẫn chuyển đối tác cho Exness, XM hoặc Vantage.',
      en: 'Learn what introducing brokers do and find partner-change guides for Exness, XM and Vantage.',
    },
    icon: 'community',
    posts: ['ib-forex-la-gi-introducing-broker', 'cach-chuyen-ib-doi-tac-exness-de-nhan-hoan-phi', 'cach-chuyen-ib-doi-tac-xm-de-nhan-hoan-phi', 'chuyen-ib-doi-tac-vantage-nhan-hoan-phi-giao-dich'],
  },
  {
    slug: { vi: 'xu-ly-su-co', en: 'troubleshooting' },
    title: { vi: 'Xử lý lỗi thường gặp', en: 'Troubleshooting' },
    description: {
      vi: 'Tra cứu cách xử lý khi mất kết nối, không nhận mã xác minh hoặc gặp lỗi mở tài khoản.',
      en: 'Find help with connection errors, missing verification codes and account setup problems.',
    },
    icon: 'security',
    posts: ['trang-web-san-forex-khong-vao-duoc-tren-may-tinh', 'khac-phuc-loi-dang-nhap-san-forex-tren-dien-thoai', 'khong-nhan-duoc-ma-xac-minh-dang-nhap-san-forex', 'loi-khi-mo-tai-khoan-exness-cach-xu-ly', 'exness-bi-chan-truy-cap-dns-chrome', 'xm-bi-chan-truy-cap-dns-chrome', 'vantage-bi-chan-truy-cap-dns-chrome'],
  },
];

export default async () => [];

export function editorialLinks(lang) {
  const c = COPY[lang];
  return [
    { url: `/${lang}/${c.newsPath}`, title: c.news, description: c.newsDesc, icon: 'economic-calendar' },
    { url: `/${lang}/${c.knowledgePath}`, title: c.knowledge, description: c.knowledgeDesc, icon: 'academy' },
  ];
}

export function editorialNav(lang) {
  return `<nav class="bcb-editorial-nav" aria-label="${lang === 'vi' ? 'Khám phá blog' : 'Explore the blog'}">
  ${editorialLinks(lang).map(({ url, title }) => `<a class="bcb-chip" href="${url}">${esc(title)}${I.arrowR('bcp-ic14')}</a>`).join('')}
</nav>`;
}

const articlePath = (p) => `/${p.lang}/${p.slug}`;
const visible = (p) => p && !isHiddenPath(articlePath(p));
const publishDate = (p) => p.publishedAt || p.published || '';

function topicPosts(topic, blog, viBlog) {
  return [...new Set(topic.posts.map((slug) => {
    const localSlug = blog.lang === 'vi' ? slug : viBlog.posts.get(slug)?.alternates.en?.split('/').filter(Boolean).at(-1);
    return blog.posts.get(localSlug);
  }).filter(visible))];
}

function topicUrl(lang, topic) {
  return `/${lang}/${COPY[lang].knowledgePath}${topic ? '/' + topic.slug[lang] : ''}`;
}

function topicsMenu(blog, viBlog, current) {
  const { lang } = blog;
  const c = COPY[lang];
  return `<nav class="bcb-editorial-nav" aria-label="${esc(c.topics)}">
    ${TOPICS.map((topic) => `<a class="bcb-chip${topic === current ? ' is-cur' : ''}" ${topic === current ? 'aria-current="page"' : ''} href="${topicUrl(lang, topic)}">${esc(topic.title[lang])} <small>${esc(c.count(topicPosts(topic, blog, viBlog).length))}</small></a>`).join('')}
  </nav>`;
}

function hero(blog, title, description, parent) {
  const { lang } = blog;
  const crumbs = [`<a href="/${lang}/blog">${esc(COPY[lang].blog)}</a>`];
  if (parent) crumbs.push(`<a href="${parent.url}">${esc(parent.title)}</a>`);
  return `<header class="bcb-editor-hero"><nav class="bcb-crumb" aria-label="${lang === 'vi' ? 'Đường dẫn' : 'Breadcrumb'}">${crumbs.join('<span aria-hidden="true">›</span>')}</nav>
    <h1 class="bcb-h1">${esc(title)}</h1><p class="bcb-sub">${esc(description)}</p></header>`;
}

function grid(blog, posts, filterable = false) {
  return `<div class="bcb-grid bcb-editor-grid"${filterable ? ' data-editor-results' : ''}>${posts.map((p) => `<div class="bcx-x2"${filterable ? ` data-editor-item data-editor-text="${esc(dec([p.title, p.description, ...p.tags].filter(Boolean).join(' ')))}" data-editor-date="${esc(publishDate(p))}"` : ''}>${gridCard(blog, p)}</div>`).join('')}</div>`;
}

function wrap(head, content) {
  return `<main id="main" tabindex="-1" class="bcb-mainwrap bcb-v3"><div class="bcb-wrap bcb-editorial">${head}${content}</div></main>`;
}

export function renderEditorial(blog, viBlog) {
  const { lang } = blog;
  const other = lang === 'vi' ? 'en' : 'vi';
  const c = COPY[lang];
  const [news, knowledge] = editorialLinks(lang);
  const pageLinks = (url, p) => p === 1 ? url : `${url}/page/${p}`;
  const from = (url, title) => ({ name: title, url });
  const blogCrumb = from(`/${lang}/blog`, c.blog);
  const knowledgeCrumb = from(knowledge.url, knowledge.title);
  const featured = new Set(['so-sanh-exness-va-vantage-phi-hoan-phi', 'cac-loai-tai-khoan-xm-so-sanh-chi-tiet', 'hoan-phi-vang-xauusd-moi-lot-6-san', 'kinh-nghiem-trade-tin-tuc-forex-quy-trinh']);
  const extra = new Set([...featured].map((s) => lang === 'vi' ? s : viBlog.posts.get(s)?.alternates.en?.split('/').filter(Boolean).at(-1)));
  const newsPosts = blog.all.filter((p) => visible(p) && (blog.inCat(p, lang === 'vi' ? 'phan-tich-co-ban' : 'fundamental-analysis') || extra.has(p.slug)))
    .sort((a, b) => publishDate(b).localeCompare(publishDate(a)) || a.slug.localeCompare(b.slug));
  const per = 12;
  const pages = Math.max(1, Math.ceil(newsPosts.length / per));
  const out = [];
  for (let n = 1; n <= pages; n++) {
    const url = pageLinks(news.url, n);
    const title = n === 1 ? news.title : `${news.title} · ${c.page(n)}`;
    const posts = newsPosts.slice((n - 1) * per, n * per);
    out.push({
      url, title, description: n === 1 ? news.description : `${news.description} ${c.page(n)}.`, posts,
      alternates: { [lang]: url, ...(n === 1 ? { [other]: editorialLinks(other)[0].url } : {}) },
      breadcrumbs: [blogCrumb, from(url, title)],
      body: wrap(hero(blog, title, news.description), `${editorialNav(lang)}<section class="bcb-editor-section"><h2 class="bcb-h2">${esc(c.latest)}</h2>
        ${grid(blog, posts)}${pager(n, pages, (i) => pageLinks(news.url, i))}</section>`),
    });
  }

  out.push({
    url: knowledge.url, title: knowledge.title, description: knowledge.description,
    alternates: { [lang]: knowledge.url, [other]: topicUrl(other) },
    breadcrumbs: [blogCrumb, knowledgeCrumb],
    topics: TOPICS.map((topic) => from(topicUrl(lang, topic), topic.title[lang])),
    body: wrap(hero(blog, knowledge.title, knowledge.description), `${editorialNav(lang)}
    <section class="bcb-editor-section"><h2 class="bcb-h2">${esc(c.topics)}</h2><div class="bcb-editor-topics">
      ${TOPICS.map((topic) => `<a class="bcb-editor-topic" href="${topicUrl(lang, topic)}">
        <img src="/assets/img/icons3d/bc-ic-${topic.icon}-256.webp" alt="" width="52" height="52" loading="lazy">
        <h3>${esc(topic.title[lang])}</h3><p>${esc(topic.description[lang])}</p><span>${esc(c.count(topicPosts(topic, blog, viBlog).length))}${I.arrowR('bcp-ic14')}</span>
      </a>`).join('')}
    </div></section>`),
  });

  for (const topic of TOPICS) {
    const url = topicUrl(lang, topic);
    const title = topic.title[lang];
    const description = topic.description[lang];
    const posts = topicPosts(topic, blog, viBlog);
    out.push({
      url, title, description, posts,
      alternates: { [lang]: url, [other]: topicUrl(other, topic) },
      breadcrumbs: [blogCrumb, knowledgeCrumb, from(url, title)],
      body: wrap(hero(blog, title, description, knowledge), `${topicsMenu(blog, viBlog, topic)}
      <section class="bcb-editor-section" data-editor-topic>
        <h2 class="bcb-h2">${esc(c.topicGuide)}</h2>
        <div class="bcb-editor-tools" data-editor-controls hidden>
          <input type="search" data-editor-search aria-label="${esc(c.search)}" placeholder="${esc(c.search)}">
          <select data-editor-sort aria-label="${esc(c.sort)}"><option value="guide">${esc(c.recommended)}</option><option value="recent">${esc(c.newest)}</option></select>
        </div>
        ${grid(blog, posts, true)}<p role="status" data-editor-empty hidden>${esc(c.noMatch)}</p>
      </section>`),
    });
  }
  return out;
}
