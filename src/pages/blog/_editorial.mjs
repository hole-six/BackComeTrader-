import { isHiddenPath } from '../../config/brokers.mjs';
import { pager, renderEditorialArchive, topicTiles } from './_listing.mjs';
import { dec, esc } from './_shared.mjs';

const COPY = {
  vi: {
    newsPath: 'tin-tuc', knowledgePath: 'kien-thuc',
    news: 'Tin tức & phân tích', knowledge: 'Trung tâm kiến thức',
    newsDesc: 'Đọc các bài phân tích dữ liệu kinh tế, sự kiện thị trường và chi phí giao dịch từ BackComTrader.',
    topics: 'Hướng dẫn theo nhu cầu',
    search: 'Tìm bài trong chủ đề', noMatch: 'Không tìm thấy bài phù hợp.',
    sort: 'Sắp xếp bài viết', recommended: 'Thứ tự hướng dẫn', newest: 'Mới nhất',
    count: (n) => `${n} bài`, page: (n) => `Trang ${n}`, blog: 'Blog',
  },
  en: {
    newsPath: 'news', knowledgePath: 'knowledge',
    news: 'Market updates & analysis', knowledge: 'Trading knowledge centre',
    newsDesc: 'Read BackComTrader analyses of economic releases, market events and trading costs.',
    topics: 'Explore practical guides',
    search: 'Find a guide in this topic', noMatch: 'No matching guides.',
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

const sortMetaTrader = (a, b) => a.seriesOrder - b.seriesOrder || a.slug.localeCompare(b.slug);
const METATRADER = {
  slug: { vi: 'metatrader', en: 'metatrader' },
  title: { vi: 'Hướng dẫn MT4 & MT5', en: 'MT4 & MT5 guides' },
  description: {
    vi: 'Hướng dẫn MT4, MT5, chỉ báo, EA và biểu đồ cho trader Việt. Tra cứu thao tác, thử nghiệm trên demo và mở công cụ miễn phí của BackComTrader.',
    en: 'Find practical MT4 and MT5 guides on charts, orders, account history, errors, Expert Advisors, backtesting and VPS migration.',
  },
  icon: 'candlestick',
  posts: ['su-khac-nhau-giua-mt4-va-mt5', 'mt5-khong-ket-noi-duoc-no-connection-invalid-account', 'backtest-la-gi-backtest-ea-mt5'],
  extraPosts: (blog) => blog.all.filter((post) => post.series === 'metatrader').sort(sortMetaTrader),
};

const MT_RESOURCES = [
  [
    "https://www.metatrader4.com/en/download",
    "Tải MT4",
    "Bộ cài chính thức của MetaQuotes"
  ],
  [
    "https://www.metatrader5.com/en/download",
    "Tải MT5",
    "Bộ cài chính thức của MetaQuotes"
  ],
  [
    "/vi/chi-bao",
    "Thư viện chỉ báo",
    "Xem danh mục và video công khai. Đăng nhập để tải tệp."
  ],
  [
    "/vi/app/bot-ea",
    "Nam Anh EA",
    "Bản MT5 miễn phí cho đối tác đủ điều kiện."
  ],
  [
    "/vi/tools/chart",
    "Biểu đồ giao dịch",
    "Công cụ BackComTrader miễn phí. Đăng nhập để mở biểu đồ."
  ]
];
const MT_GROUPS = [
  [
    "indicators",
    "Chỉ báo"
  ],
  [
    "charts",
    "Biểu đồ"
  ],
  [
    "automation",
    "EA và backtest"
  ],
  [
    "orders",
    "Lệnh và giao dịch"
  ],
  [
    "reports",
    "Nhật ký và hoàn phí"
  ],
  [
    "setup",
    "Cài đặt và sửa lỗi"
  ]
];

function metaTraderResources() {
  return `<section class="bcb-mt-tools" aria-labelledby="bcb-mt-tools-title">
<h2 class="bcb-h2" id="bcb-mt-tools-title">Công cụ MetaTrader miễn phí</h2>
<ul class="bcb-mt-tools-list">${MT_RESOURCES.map(([href, title, description]) => `<li><a class="bcb-mt-tool" href="${esc(href)}"><strong>${esc(title)}</strong><span>${esc(description)}</span></a></li>`).join('')}</ul>
</section>`;
}

function metaTraderControls() {
  return `
<select data-editor-platform aria-label="Nền tảng"><option value="">MT4 và MT5</option><option value="mt4">MT4</option><option value="mt5">MT5</option></select>
<select data-editor-group aria-label="Nhóm bài viết"><option value="">Tất cả nhóm</option>${MT_GROUPS.map(([value, label]) => `<option value="${esc(value)}">${esc(label)}</option>`).join('')}</select>
<output class="bcb-mt-count" data-editor-count aria-live="polite"></output>`;
}

const FREE_CHART = {
  slug: { vi: 'bieu-do-mien-phi' },
  title: { vi: 'Biểu Đồ Miễn Phí BackComTrader' },
  description: { vi: '100 hướng dẫn tiếng Việt về biểu đồ giao dịch miễn phí, tìm mã, chỉ báo, công cụ vẽ và cách đọc tab Signal.' },
  icon: 'chart-tool',
  posts: [],
  extraPosts: (blog) => blog.all.filter((post) => post.series === 'free-chart').sort((a, b) => a.seriesOrder - b.seriesOrder),
};
const CHART_GROUPS = [
  ['start', 'Bắt đầu và bố cục'], ['markets', 'Thị trường và dữ liệu'], ['indicators', 'Chỉ báo kỹ thuật'],
  ['drawing', 'Vẽ và ghi chú'], ['signal', 'Tab Signal'],
];
function chartResources() {
  return `<section class="bcb-mt-tools" aria-labelledby="bcb-chart-start">
    <h2 class="bcb-h2" id="bcb-chart-start">Mở biểu đồ và thực hành</h2>
    <ul class="bcb-mt-tools-list">
      <li><a class="bcb-mt-tool" href="/vi/tools/chart"><strong>Chart miễn phí</strong><span>Xem biểu đồ, nguồn giá, chỉ báo và công cụ vẽ ngay trên trình duyệt.</span></a></li>
      <li><a class="bcb-mt-tool" href="/vi/tools/chart?sym=VN%3AHPG&amp;tf=1d"><strong>Biểu đồ HPG D1</strong><span>Mở sẵn mã HPG để đọc giá và khối lượng theo phiên.</span></a></li>
      <li><a class="bcb-mt-tool" href="/vi/tools/chart?tab=signal&amp;sig=v%3Ahpg"><strong>Signal HPG</strong><span>Xem trạng thái, nhiều khung và lịch sử bằng tài khoản đã xác minh.</span></a></li>
    </ul></section>`;
}
function chartControls() {
  return `<select data-editor-group aria-label="Nhóm hướng dẫn biểu đồ"><option value="">Tất cả nhóm</option>${CHART_GROUPS.map(([group, label]) => `<option value="${group}">${esc(label)}</option>`).join('')}</select>
    <output class="bcb-mt-count" data-editor-count aria-live="polite"></output>`;
}

export default async () => [];

const baseUrl = (lang, key) => `/${lang}/blog/${COPY[lang][key]}`;
const publishDate = (p) => p.publishedAt || p.published || '';
const visible = (p) => p && !isHiddenPath(`/${p.lang}/${p.slug}`);

export function buildEditorial(blog, viBlog) {
  const { lang } = blog;
  const c = COPY[lang];
  const localSlug = (slug) => lang === 'vi' ? slug : viBlog.posts.get(slug)?.alternates?.en?.split('/').filter(Boolean).at(-1);
  const knowledge = { url: baseUrl(lang, 'knowledgePath'), title: blog.catOf(c.knowledgePath)?.label || c.knowledge };
  const topics = [...TOPICS, METATRADER, ...(lang === 'vi' ? [FREE_CHART] : [])].map((topic) => {
    const featuredPosts = topic.posts.map((slug) => blog.posts.get(localSlug(slug)));
    const posts = [...new Set([...featuredPosts, ...(topic.extraPosts?.(blog) || [])].filter(visible))];
    const url = `${knowledge.url}/${topic.slug[lang]}`;
    return { url, alternatePath: topic.slug[lang === 'vi' ? 'en' : 'vi'], key: topic.slug[lang], href: url, title: topic.title[lang], label: topic.title[lang], cardDesc: topic.description[lang], muse: topic.icon, posts, n: posts.length };
  });
  const featured = new Set(['so-sanh-exness-va-vantage-phi-hoan-phi', 'cac-loai-tai-khoan-xm-so-sanh-chi-tiet', 'hoan-phi-vang-xauusd-moi-lot-6-san', 'kinh-nghiem-trade-tin-tuc-forex-quy-trinh'].map(localSlug));
  const newsPosts = blog.all.filter((p) => visible(p) && (blog.inCat(p, lang === 'vi' ? 'phan-tich-co-ban' : 'fundamental-analysis') || featured.has(p.slug)))
    .sort((a, b) => publishDate(b).localeCompare(publishDate(a)) || a.slug.localeCompare(b.slug));
  const news = { href: baseUrl(lang, 'newsPath'), label: c.news, cardDesc: c.newsDesc, muse: 'economic-calendar', posts: newsPosts, n: newsPosts.length };
  return {
    knowledge, topics, news,
    guideTiles: topicTiles(blog, c.topics, topics, { guides: true }),
    linksFor(post) {
      return topics.filter((topic) => topic.posts.includes(post)).map(({ url, title }) => ({ url, title }));
    },
  };
}

function topicMenu(topics, current, label) {
  return `<nav class="bcb-editorial-nav" aria-label="${esc(label)}">
    ${topics.map(({ href, title, n }) => `<a class="bcb-chip${href === current ? ' is-cur' : ''}"${href === current ? ' aria-current="page"' : ''} href="${esc(href)}">${esc(title)} <span class="bcb-chip-n">${n}</span></a>`).join('')}
  </nav>`;
}

export function renderEditorial(blog, editorial) {
  const { lang } = blog;
  const other = lang === 'vi' ? 'en' : 'vi';
  const c = COPY[lang];
  const { knowledge, topics, news } = editorial;
  const pageLink = (n) => n === 1 ? news.href : `${news.href}/page/${n}`;
  const from = (url, title) => ({ name: title, url });
  const blogCrumb = from(`/${lang}/blog`, c.blog);
  const knowledgeCrumb = from(knowledge.url, dec(knowledge.title));
  const per = 12;
  const pages = Math.max(1, Math.ceil(news.posts.length / per));
  const out = [];
  for (let n = 1; n <= pages; n++) {
    const url = pageLink(n);
    const title = n === 1 ? news.label : `${news.label} · ${c.page(n)}`;
    const posts = news.posts.slice((n - 1) * per, n * per);
    out.push({
      url, title, description: n === 1 ? c.newsDesc : `${c.newsDesc} ${c.page(n)}.`, posts,
      alternates: { [lang]: url, ...(n === 1 ? { [other]: baseUrl(other, 'newsPath') } : {}) },
      breadcrumbs: [blogCrumb, from(url, title)],
      body: renderEditorialArchive(blog, {
        title, description: c.newsDesc, posts, pageLabel: c.page(n),
        pagination: pager(n, pages, pageLink),
        extraTopics: [
          { ...news, current: true },
          ...(lang === 'vi' ? [{ label: 'Sự kiện sàn Forex', href: '/vi/su-kien-san' }] : []),
        ],
      }),
    });
  }

  const controls = (extra) => `<div class="bcb-editor-tools" data-editor-controls hidden>
    <input type="search" data-editor-search aria-label="${esc(c.search)}" placeholder="${esc(c.search)}">
    <select data-editor-sort aria-label="${esc(c.sort)}"><option value="guide">${esc(c.recommended)}</option><option value="recent">${esc(c.newest)}</option></select>
    ${extra}
  </div>`;
  for (const topic of topics) {
    const { url, title, cardDesc: description, posts } = topic;
    const metaTrader = lang === 'vi' && topic.alternatePath === METATRADER.slug.en;
    const freeChart = topic.key === FREE_CHART.slug.vi;
    out.push({
      url, title, description, posts,
      alternates: { [lang]: url, ...(topic.alternatePath ? { [other]: `${baseUrl(other, 'knowledgePath')}/${topic.alternatePath}` } : {}) },
      breadcrumbs: [blogCrumb, knowledgeCrumb, from(url, title)],
      body: renderEditorialArchive(blog, {
        title, description, posts, parent: knowledge, pageLabel: c.count(posts.length),
        extraTopics: [news], cat: blog.catOf(c.knowledgePath), topicMenu: topicMenu(topics, url, c.topics) + (metaTrader ? metaTraderResources() : freeChart ? chartResources() : ''),
        controls: controls(metaTrader ? metaTraderControls() : freeChart ? chartControls() : ''), empty: c.noMatch,
      }),
    });
  }
  return out;
}
