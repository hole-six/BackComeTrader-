// T7-reader-app shared helpers + i18n. build.mjs imports every .mjs under src/pages, so this module
// also exports a no-op default (returns no pages).
export default async function noPages() { return []; }

const svg = (d, extra = '') => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;
export const ICON = {
  back: svg('<path d="m15 18-6-6 6-6"/>'),
  chevL: svg('<path d="m15 18-6-6 6-6"/>'),
  chevR: svg('<path d="m9 18 6-6-6-6"/>'),
  list: svg('<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  bookmark: svg('<path d="M6 3h12v18l-6-4.5L6 21z"/>'),
  type: svg('<path d="M3 19 8 5l5 14M4.8 14h6.4M15 19l3-8 3 8M15.9 16.6h4.2"/>'),
  focus: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  close: svg('<path d="M18 6 6 18M6 6l12 12"/>'),
  book: svg('<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 19.5V21.5M8 7h8M8 11h6"/>'),
  article: svg('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  star: svg('<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z"/>'),
  tag: svg('<path d="M20 13 13 20l-9-9V4h7z"/><circle cx="8.5" cy="8.5" r="1"/>'),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>'),
  highlight: svg('<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>'),
  note: svg('<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>'),
  copy: svg('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>'),
  trash: svg('<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>'),
  alignLeft: svg('<path d="M3 6h18M3 10h12M3 14h18M3 18h12"/>'),
  alignJustify: svg('<path d="M3 6h18M3 10h18M3 14h18M3 18h18"/>'),
  home: svg('<path d="m3 11 9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>'),
  mail: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
  globe: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
  archive: svg('<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11h14V8M10 12h4"/>'),
  bookOpen: svg('<path d="M2 5h6a4 4 0 0 1 4 4v11a3 3 0 0 0-3-3H2zM22 5h-6a4 4 0 0 0-4 4v11a3 3 0 0 1 3-3h7z"/>'),
  logo: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19V5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z"/><path d="M8 7h7M8 11h5"/><path d="m14 21 2-2 2 2"/></svg>',
};

export const fmtNum = (n, lang) => new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-US').format(n);
export function fmtDuration(min, lang) {
  min = Math.max(1, Math.round(min));
  const h = Math.floor(min / 60), m = min % 60;
  if (lang === 'vi') return h ? `${h} giờ${m ? ` ${m} phút` : ''}` : `${m} phút`;
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
}
export function fmtDate(iso, lang) {
  const d = new Date(String(iso).slice(0, 10) + 'T00:00:00Z');
  if (isNaN(d)) return String(iso);
  if (lang === 'vi') return `${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.${d.getUTCFullYear()}`;
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
}
// lowercase + strip diacritics (đ → d) for client-side search
export const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
export const stripHtml = (h) => String(h || '')
  .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<\/(p|li|h[1-6]|blockquote|tr|div|figcaption)>/gi, '\n')
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<[^>]+>/g, '')
  .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e.toLowerCase()] ?? m))
  .replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();

// ---------- reading-hub helpers (behaviour of the reference hub, rebuilt) ----------
const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Month label used in the archive tree: VI "Th11", EN "Nov". */
export const monthLabel = (m, lang) => (lang === 'vi' ? `Th${+m}` : MON_EN[+m - 1]);
/** Card date: VI "28 Th10 2026", EN "28 Oct 2026". */
export function hubDate(iso, lang) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  return `${+m[3]} ${monthLabel(m[2], lang)} ${m[1]}`;
}
/** Card excerpt: plain text, first 180 characters, "…" when cut (reference rule). */
export function excerpt(text, max = 180) {
  const t = stripHtml(text).replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max) + '…' : t;
}
/**
 * Pager items for page `page` of `total` (reference rule): current page, next page, "…" when pages are skipped,
 * last page, then "next ›". No "previous" link and no first page after page 1.
 * Returns [{ type: 'cur'|'page'|'dots'|'next', n }].
 */
export function pagerItems(page, total) {
  const out = [];
  if (total <= 1) return out;
  out.push({ type: 'cur', n: page });
  if (page + 1 <= total) out.push({ type: 'page', n: page + 1 });
  if (page + 2 < total) out.push({ type: 'dots' });
  if (total > page + 1) out.push({ type: 'page', n: total });
  if (page < total) out.push({ type: 'next', n: page + 1 });
  return out;
}

const GUT = (b) => `https://www.gutenberg.org/ebooks/${b.source.ebook}`;

const vi = {
  hub: {
    name: 'Thư viện BackComTrader', h1: 'Thư viện Trading: sách kinh điển & bài viết', navLabel: 'Điều hướng thư viện',
    nav: { home: 'Trang chủ', blog: 'Blog', books: 'Sách', contact: 'Liên hệ' }, langSw: 'EN', langTitle: 'English',
    searchPh: 'Tìm bài viết…', searchBtn: 'Tìm kiếm', noHits: 'Không thấy bài nào.', foldNote: 'Kết quả khớp khi bỏ dấu:',
    wFeatured: 'Bài nổi bật', wTopics: 'Chủ đề', wArchive: 'Lưu trữ', next: 'Sau ›', pagerLabel: 'Phân trang', pageWord: 'trang',
    tagH: (l) => `Chủ đề: ${l}`, archH: (x) => `Lưu trữ: ${x}`, archTitle: (x) => `Lưu trữ ${x}`,
    kindBook: 'Sách', allPosts: 'Tất cả bài viết', related: 'Bài liên quan', empty: 'Chưa có nội dung.',
    disclaimer: 'Nội dung trong thư viện chỉ dùng để học tập và tham khảo, không phải khuyến nghị đầu tư. Giao dịch forex, crypto và chứng khoán có rủi ro mất vốn.',
    booksH1: 'Sách trading kinh điển', booksLead: 'Các đầu sách thuộc phạm vi công cộng, đọc miễn phí bản gốc tiếng Anh kèm phần giới thiệu và tóm tắt từng chương bằng tiếng Việt do BackComTrader biên soạn.',
    booksTitle: 'Sách trading kinh điển đọc miễn phí', contactH1: 'Liên hệ', contactTitle: 'Liên hệ thư viện',
    contactLead: 'Mọi góp ý về thư viện, đề xuất sách hay báo lỗi văn bản, bạn có thể liên hệ trực tiếp với BackComTrader qua các kênh sau:',
    contactNote: 'Thư viện không có biểu mẫu liên hệ và không thu thập thông tin của bạn. Tiến độ đọc, đánh dấu và ghi chú chỉ lưu trên trình duyệt của bạn.',
    viBadge: 'Tóm tắt của BackComTrader', viIntroH: 'Giới thiệu của BackComTrader (tiếng Việt)', viChapterH: 'Chương này nói về',
    viNote: 'Phần giới thiệu và tóm tắt tiếng Việt do BackComTrader biên soạn để hỗ trợ người đọc, không phải bản dịch của nguyên tác. Văn bản gốc tiếng Anh nằm ngay bên dưới.',
  },
  home: 'Trang chủ', library: 'Thư viện', hubTitle: 'Thư Viện Trading: Sách Kinh Điển & Bài Viết | BackComTrader',
  hubDesc: 'Thư viện đọc miễn phí của BackComTrader: sách trading kinh điển thuộc phạm vi công cộng (Reminiscences of a Stock Operator…) và bài viết BackComTrader, với trình đọc có mục lục, đánh dấu, ghi chú và lưu tiến độ.',
  heroTitle: 'Thư Viện <span class="lib-accent">Trading</span>',
  heroLead: 'Sách kinh điển về đầu cơ và tâm lý thị trường (bản gốc tiếng Anh, phạm vi công cộng) cùng các bài viết của BackComTrader — đọc miễn phí với trình đọc tập trung: mục lục, đánh dấu, tô sáng, ghi chú và tự lưu vị trí đang đọc.',
  booksWord: 'đầu sách', articlesWord: 'bài viết', chapters: 'chương', chaptersCap: 'Chương', wordsCap: 'Số từ', words: 'từ', readTime: 'Thời gian đọc', progress: 'Tiến độ',
  searchLabel: 'Tìm trong thư viện', searchPh: 'Tìm sách, chương, bài viết…', search: 'Tìm kiếm', suggest: 'Gợi ý',
  suggestions: ['Livermore', 'panic', 'tâm lý', 'bubble'],
  filters: 'Bộ lọc', typeLabel: 'Loại', topicLabel: 'Chủ đề', all: 'Tất cả', books: 'Sách', articles: 'Bài viết', article: 'Bài viết',
  continueReading: 'Đọc tiếp', clear: 'Xoá lịch sử', featuredBook: 'Sách nổi bật', startReading: 'Bắt đầu đọc', details: 'Chi tiết sách',
  classics: 'Sách trading kinh điển', publicDomain: 'Phạm vi công cộng · Project Gutenberg', publicDomainShort: 'Phạm vi công cộng', englishOriginal: 'Nguyên tác tiếng Anh',
  seeAll: 'Xem tất cả', results: 'Kết quả', resetFilters: 'Xoá bộ lọc', noResults: 'Không tìm thấy nội dung phù hợp. Thử từ khoá khác hoặc xoá bộ lọc.',
  loadMore: 'Xem thêm', highlights: 'Nổi bật', topics: 'Chủ đề',
  noArticlesTitle: 'Bài viết đang được cập nhật', noArticlesBody: 'Các bài viết của BackComTrader sẽ xuất hiện tại đây theo từng bộ sưu tập chủ đề.', openBlog: 'Mở Blog BackComTrader',
  aboutTitle: 'Về thư viện',
  aboutBody: 'Sách được lấy từ <a href="https://www.gutenberg.org/" rel="noopener" target="_blank">Project Gutenberg</a> và thuộc phạm vi công cộng tại Hoa Kỳ. Tiến độ, đánh dấu và ghi chú được lưu ngay trên trình duyệt của bạn.',
  keyChapter: 'Chương trước/sau', keyToc: 'Mục lục', keyFocus: 'Chế độ tập trung', keySearch: 'Tìm kiếm',
  coverOf: (t) => `Bìa sách ${t}`, by: 'Tác giả', toc: 'Mục lục', resetProgress: 'Xoá tiến độ', yourNotes: 'Đánh dấu & ghi chú của bạn',
  sourceLicense: 'Nguồn & giấy phép', fullLicense: 'Giấy phép Project Gutenberg (bản đầy đủ)', moreBooks: 'Sách khác',
  gutenbergAttr: (b) => `Văn bản lấy từ <a href="${GUT(b)}" rel="noopener" target="_blank">Project Gutenberg eBook #${b.source.ebook}</a> — <em>${b.title}</em>, ${b.author} (${b.year}). Tác phẩm thuộc phạm vi công cộng tại Hoa Kỳ; nếu bạn ở ngoài Hoa Kỳ, hãy kiểm tra luật bản quyền nơi bạn sống. BackComTrader chỉ chia chương và trình bày lại, không chỉnh sửa nội dung.`,
  bookTitle: (b) => `${b.title} — ${b.author} (${b.year}) | Đọc miễn phí | BackComTrader`,
  readFree: 'Đọc miễn phí trên Thư viện BackComTrader.',
  reader: {
    back: 'Quay lại', toc: 'Mục lục', search: 'Tìm trong sách', bookmark: 'Đánh dấu trang', settings: 'Cài đặt hiển thị', focus: 'Chế độ tập trung',
    exitFocus: 'Thoát tập trung', chapterNav: 'Điều hướng chương', prev: 'Trước', next: 'Tiếp', theEnd: 'Hết', theStart: 'Bắt đầu',
    bookmarks: 'Đánh dấu', notes: 'Ghi chú', close: 'Đóng', noBookmarks: 'Chưa có đánh dấu. Nhấn biểu tượng dấu trang (B) để lưu vị trí.',
    noNotes: 'Bôi đen một đoạn văn để tô sáng hoặc thêm ghi chú.', exportNotes: 'Sao chép tất cả',
    theme: 'Giao diện', themes: { auto: 'Tự động', light: 'Sáng', sepia: 'Giấy', dark: 'Tối' }, font: 'Phông chữ',
    fonts: { sans: 'Không chân', serif: 'Có chân', mono: 'Đơn cách' }, size: 'Cỡ chữ', lineHeight: 'Giãn dòng', width: 'Độ rộng',
    align: 'Căn lề', alignLeft: 'Trái', alignJustify: 'Đều', focusDim: 'Làm mờ đoạn ngoài vùng đọc', reset: 'Mặc định',
    keysHelp: 'Phím tắt: <kbd>←</kbd>/<kbd>→</kbd> chương, <kbd>T</kbd> mục lục, <kbd>/</kbd> tìm, <kbd>B</kbd> đánh dấu, <kbd>F</kbd> tập trung, <kbd>+</kbd>/<kbd>−</kbd> cỡ chữ, <kbd>Esc</kbd> đóng.',
    searchBook: 'Tìm trong toàn bộ sách…', searchDoc: 'Tìm trong bài…', searchHint: 'Nhập ít nhất 2 ký tự.',
    highlight: 'Tô sáng', colors: { yellow: 'vàng', green: 'xanh lá', blue: 'xanh dương', pink: 'hồng' }, addNote: 'Thêm ghi chú', note: 'Ghi chú',
    zoom: 'Xem tranh cỡ lớn', copy: 'Sao chép', findInBook: 'Tìm trong sách', remove: 'Xoá', notePh: 'Viết suy nghĩ của bạn…', cancel: 'Huỷ', save: 'Lưu',
    chapterOf: (n, total) => `Chương ${n}/${total}`,
    attribBook: (b) => `Nguồn: <a href="${GUT(b)}" rel="noopener" target="_blank">Project Gutenberg eBook #${b.source.ebook}</a> · Phạm vi công cộng tại Hoa Kỳ · <a href="/vi/library/${b.slug}#lic-t">Giấy phép</a>`,
    attribPost: (p) => `Bài viết gốc trên BackComTrader: <a href="${p.url}">${p.title}</a>`,
    js: {
      pct: '{p}% chương', leftCh: 'còn {t}', leftBook: '{t} cả sách', done: 'Đã đọc xong', resumed: 'Tiếp tục từ vị trí bạn đọc dở',
      toTop: 'Về đầu', bmAdded: 'Đã đánh dấu trang', bmRemoved: 'Đã bỏ đánh dấu', copied: 'Đã sao chép', hlSaved: 'Đã tô sáng',
      noteSaved: 'Đã lưu ghi chú', removed: 'Đã xoá', results: '{n} kết quả cho “{q}”', results0: 'Không có kết quả cho “{q}”', loading: 'Đang tải…',
      searchHint: 'Nhập ít nhất 2 ký tự.', chapter: 'Chương', thisChapter: 'Chương này', min: 'phút', h: 'giờ', exported: 'Đã sao chép ghi chú',
      swipePrev: 'Chương trước', swipeNext: 'Chương tiếp', focusOn: 'Chế độ tập trung — nhấn F hoặc Esc để thoát', nowAt: 'Vị trí',
      confirmReset: 'Xoá toàn bộ tiến độ, đánh dấu và ghi chú của cuốn này?', resetDone: 'Đã xoá tiến độ',
      continueCh: 'Đọc tiếp · {c}', readAgain: 'Đọc lại từ đầu', start: 'Bắt đầu đọc', ago: 'trước',
    },
  },
};

const en = {
  hub: {
    name: 'BackComTrader Library', h1: 'Trading library: classic books & articles', navLabel: 'Library navigation',
    nav: { home: 'Home', blog: 'Blog', books: 'Books', contact: 'Contact' }, langSw: 'VI', langTitle: 'Tiếng Việt',
    searchPh: 'Search posts…', searchBtn: 'Search', noHits: 'No posts found.', foldNote: 'Matches ignoring accents:',
    wFeatured: 'Featured', wTopics: 'Topics', wArchive: 'Archive', next: 'Next ›', pagerLabel: 'Pagination', pageWord: 'page',
    tagH: (l) => `Topic: ${l}`, archH: (x) => `Archive: ${x}`, archTitle: (x) => `Archive ${x}`,
    kindBook: 'Book', allPosts: 'All posts', related: 'Related', empty: 'Nothing here yet.',
    disclaimer: 'Library content is for learning and reference only and is not investment advice. Trading forex, crypto and stocks carries a risk of losing capital.',
    booksH1: 'Trading classics', booksLead: 'Public-domain books, free to read in the original English, with chapter-by-chapter navigation, progress, bookmarks and notes.',
    booksTitle: 'Trading classics to read free', contactH1: 'Contact', contactTitle: 'Contact the library',
    contactLead: 'For feedback about the library, book suggestions or a typo in a text, contact BackComTrader directly:',
    contactNote: 'The library has no contact form and collects nothing about you. Reading progress, bookmarks and notes stay in your own browser.',
    viBadge: 'BackComTrader summary', viIntroH: 'BackComTrader introduction', viChapterH: 'This chapter', viNote: '',
  },
  home: 'Home', library: 'Library', hubTitle: 'Trading Library: Classic Books & Articles | BackComTrader',
  hubDesc: 'BackComTrader free reading hub: public-domain trading classics (Reminiscences of a Stock Operator…) and BackComTrader articles, with a reader that has a table of contents, bookmarks, highlights, notes and saved progress.',
  heroTitle: 'Trading <span class="lib-accent">Library</span>',
  heroLead: 'Classic books on speculation and market psychology (public domain) plus BackComTrader articles — free to read in a distraction-free reader with contents, bookmarks, highlights, notes and automatic resume.',
  booksWord: 'books', articlesWord: 'articles', chapters: 'chapters', chaptersCap: 'Chapters', wordsCap: 'Words', words: 'words', readTime: 'Reading time', progress: 'Progress',
  searchLabel: 'Search the library', searchPh: 'Search books, chapters, articles…', search: 'Search', suggest: 'Try',
  suggestions: ['Livermore', 'panic', 'psychology', 'bubble'],
  filters: 'Filters', typeLabel: 'Type', topicLabel: 'Topic', all: 'All', books: 'Books', articles: 'Articles', article: 'Article',
  continueReading: 'Continue reading', clear: 'Clear history', featuredBook: 'Featured book', startReading: 'Start reading', details: 'Book details',
  classics: 'Trading classics', publicDomain: 'Public domain · Project Gutenberg', publicDomainShort: 'Public domain', englishOriginal: 'English original',
  seeAll: 'See all', results: 'Results', resetFilters: 'Clear filters', noResults: 'Nothing matches. Try another keyword or clear the filters.',
  loadMore: 'Load more', highlights: 'Highlights', topics: 'Topics',
  noArticlesTitle: 'Articles are on their way', noArticlesBody: 'BackComTrader articles will appear here, grouped into topic collections.', openBlog: 'Open BackComTrader Blog',
  aboutTitle: 'About the library',
  aboutBody: 'Books come from <a href="https://www.gutenberg.org/" rel="noopener" target="_blank">Project Gutenberg</a> and are in the public domain in the USA. Progress, bookmarks and notes are stored in your own browser.',
  keyChapter: 'Previous/next chapter', keyToc: 'Contents', keyFocus: 'Focus mode', keySearch: 'Search',
  coverOf: (t) => `Cover of ${t}`, by: 'By', toc: 'Contents', resetProgress: 'Reset progress', yourNotes: 'Your bookmarks & notes',
  sourceLicense: 'Source & license', fullLicense: 'Project Gutenberg License (full text)', moreBooks: 'More books',
  gutenbergAttr: (b) => `Text from <a href="${GUT(b)}" rel="noopener" target="_blank">Project Gutenberg eBook #${b.source.ebook}</a> — <em>${b.title}</em>, ${b.author} (${b.year}). This work is in the public domain in the USA; if you are outside the USA, check the laws of your country. BackComTrader only splits it into chapters and re-typesets it; the text is unchanged.`,
  bookTitle: (b) => `${b.title} by ${b.author} (${b.year}) | Read free | BackComTrader`,
  readFree: 'Read free in the BackComTrader Library.',
  reader: {
    back: 'Back', toc: 'Contents', search: 'Search in book', bookmark: 'Bookmark', settings: 'Display settings', focus: 'Focus mode',
    exitFocus: 'Exit focus', chapterNav: 'Chapter navigation', prev: 'Previous', next: 'Next', theEnd: 'The end', theStart: 'Beginning',
    bookmarks: 'Bookmarks', notes: 'Notes', close: 'Close', noBookmarks: 'No bookmarks yet. Tap the bookmark icon (B) to save your place.',
    noNotes: 'Select text to highlight it or add a note.', exportNotes: 'Copy all',
    theme: 'Theme', themes: { auto: 'Auto', light: 'Light', sepia: 'Paper', dark: 'Dark' }, font: 'Font',
    fonts: { sans: 'Sans', serif: 'Serif', mono: 'Mono' }, size: 'Text size', lineHeight: 'Line height', width: 'Column width',
    align: 'Alignment', alignLeft: 'Left', alignJustify: 'Justify', focusDim: 'Dim paragraphs outside reading zone', reset: 'Defaults',
    keysHelp: 'Shortcuts: <kbd>←</kbd>/<kbd>→</kbd> chapter, <kbd>T</kbd> contents, <kbd>/</kbd> search, <kbd>B</kbd> bookmark, <kbd>F</kbd> focus, <kbd>+</kbd>/<kbd>−</kbd> text size, <kbd>Esc</kbd> close.',
    searchBook: 'Search the whole book…', searchDoc: 'Search this article…', searchHint: 'Type at least 2 characters.',
    highlight: 'Highlight', colors: { yellow: 'yellow', green: 'green', blue: 'blue', pink: 'pink' }, addNote: 'Add note', note: 'Note',
    zoom: 'Full-size illustration', copy: 'Copy', findInBook: 'Find in book', remove: 'Remove', notePh: 'Write your thoughts…', cancel: 'Cancel', save: 'Save',
    chapterOf: (n, total) => `Chapter ${n} of ${total}`,
    attribBook: (b) => `Source: <a href="${GUT(b)}" rel="noopener" target="_blank">Project Gutenberg eBook #${b.source.ebook}</a> · Public domain in the USA · <a href="/en/library/${b.slug}#lic-t">License</a>`,
    attribPost: (p) => `Original article on BackComTrader: <a href="${p.url}">${p.title}</a>`,
    js: {
      pct: '{p}% of chapter', leftCh: '{t} left', leftBook: '{t} in book', done: 'Finished', resumed: 'Resumed where you left off',
      toTop: 'Back to start', bmAdded: 'Bookmark added', bmRemoved: 'Bookmark removed', copied: 'Copied', hlSaved: 'Highlighted',
      noteSaved: 'Note saved', removed: 'Removed', results: '{n} results for “{q}”', results0: 'No results for “{q}”', loading: 'Loading…',
      searchHint: 'Type at least 2 characters.', chapter: 'Chapter', thisChapter: 'This chapter', min: 'min', h: 'h', exported: 'Notes copied',
      swipePrev: 'Previous chapter', swipeNext: 'Next chapter', focusOn: 'Focus mode — press F or Esc to exit', nowAt: 'Position',
      confirmReset: 'Delete all progress, bookmarks and notes for this book?', resetDone: 'Progress cleared',
      continueCh: 'Continue · {c}', readAgain: 'Read again', start: 'Start reading', ago: 'ago',
    },
  },
};

export const T = { vi, en };
