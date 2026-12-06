/* BackComTrader admin: route table + sidebar groups. OWNER: admin-ui.
 * Shared by the build (src/pages/admin/index.mjs renders one HTML shell per route and language) and the client router
 * (assets/js/admin/app.js). Pure data, no DOM.
 *
 * Source: the original admin (REA docs/research/rea/admin): 73 routes from the build manifest, 7 nav groups / 45 links
 * (screens.md §0, LEDGER ADM-5). BackComTrader additions are flagged `added: true` (Leads inbox, Email broadcast,
 * Integrations & Keys, Audit log, Integrations key guide).
 *
 * Paths are VI paths (/admin/...). EN pages live under /en/admin/... (same tail). Dynamic segments are `:name`; the
 * build emits them with the placeholder `_` (/admin/requests/_/index.html) and the router reads the real value from the
 * URL (needs the SPA fallback in docs/research/admin-ui/nginx-admin.conf), or from `?id=` on the placeholder page.
 *
 * Supported brokers (docs/DECISIONS.md): items and routes flagged `crypto: true` are crypto-only. While no crypto venue
 * is offered (src/config/brokers.mjs SUPPORTED = Exness, XM, Vantage) the sidebar and palette drop them (navFor) and the
 * router shows a disabled-feature notice instead of the screen (assets/js/admin/app.js).
 */

export const NAV = [
  { id: 'overview', title: 'Tổng Quan', items: [
    { name: 'Dashboard', href: '/admin', icon: 'home' },
    { name: 'Trạng Thái Hệ Thống', href: '/admin/system', icon: 'server' },
  ] },
  { id: 'customers', title: 'Khách Hàng', items: [
    { name: 'Khách Hàng', href: '/admin/users', icon: 'users' },
    { name: 'Hộp Thư Lead', href: '/admin/leads', icon: 'inbox', added: true },
    { name: 'Góp Ý Website', href: '/admin/feedback', icon: 'chat', added: true },
    { name: 'Đăng Ký Tư Vấn', href: '/admin/consult', icon: 'chat' },
    { name: 'Khách Nhóm Facebook', href: '/admin/fb-leads', icon: 'userGroup' },
    { name: 'Kết Nối Sàn', icon: 'link', children: [
      { name: 'Crypto', href: '/admin/user-exchanges', crypto: true },
      { name: 'Forex', href: '/admin/user-forex-exchanges' },
    ] },
    { name: 'Bot EA (Đối Tác)', href: '/admin/bot-ea', icon: 'sparkles', added: true },
    { name: 'Đào tạo đối tác', href: '/admin/partner-training', icon: 'academic', added: true },
    { name: 'Giới Thiệu', href: '/admin/referrals', icon: 'share' },
    { name: 'Hỗ Trợ', href: '/admin/tickets', icon: 'lifebuoy' },
  ] },
  { id: 'finance', title: 'Tài Chính', items: [
    { name: 'Yêu Cầu Rút Tiền', href: '/admin/requests', icon: 'banknotes' },
    { name: 'Duyệt Ví', href: '/admin/wallet-reviews', icon: 'shieldCheck' },
    { name: 'Giao Dịch', href: '/admin/transactions', icon: 'arrows' },
    { name: 'Chi Trả Crypto', href: '/admin/crypto-payouts', icon: 'coins', crypto: true },
    { name: 'Exness Turbo', href: '/admin/exness-turbo', icon: 'bolt' },
    { name: 'Dữ Liệu Affiliate', icon: 'table', children: [
      { name: 'Nhập File', href: '/admin/affiliate-import' },
      { name: 'Đã Nhập', href: '/admin/affiliate-data' },
    ] },
  ] },
  { id: 'marketing', title: 'Marketing', items: [
    { name: 'Email Marketing', icon: 'mail', children: [
      { name: 'Chiến Dịch Email', href: '/admin/marketing/campaigns', added: true },
      { name: 'Soạn Email', href: '/admin/marketing/email' },
      { name: 'Mẫu Email', href: '/admin/marketing/templates' },
      { name: 'Email Tự Động', href: '/admin/marketing/automations' },
      { name: 'Danh Bạ', href: '/admin/marketing/audience' },
      { name: 'Phân Nhóm', href: '/admin/marketing/segments' },
      { name: 'Xem Trước', href: '/admin/marketing/preview' },
      { name: 'Hiệu Suất Email', href: '/admin/marketing/performance' },
    ] },
    { name: 'Gửi Email Hàng Loạt', href: '/admin/broadcast', icon: 'send', added: true },
    { name: 'Thông Báo Tổng', href: '/admin/announcements', icon: 'bell', added: true },
    { name: 'Chiến Dịch Sàn', href: '/admin/campaigns', icon: 'megaphone' },
    { name: 'Link Theo Dõi', icon: 'cursor', children: [
      { name: 'Link Rút Gọn', href: '/admin/short-links' },
      { name: 'Link Bio', href: '/admin/bio' },
    ] },
    { name: 'Sự Kiện', icon: 'calendar', children: [
      { name: 'Sự Kiện', href: '/admin/events' },
      { name: 'Thống Kê Sự Kiện', href: '/admin/events/statistics' },
    ] },
  ] },
  { id: 'content', title: 'Nội Dung', items: [
    { name: 'Academy', icon: 'academic', children: [
      { name: 'Khoá Học', href: '/admin/academy' },
      { name: 'Danh Mục', href: '/admin/academy/categories' },
    ] },
    { name: 'Chỉ Báo', href: '/admin/indicators', icon: 'chart', added: true },
    { name: 'Blog', icon: 'doc', children: [
      { name: 'Bài Viết', href: '/admin/blog' },
      { name: 'Danh Mục', href: '/admin/categories' },
    ] },
  ] },
  { id: 'website', title: 'Website', editor: true, items: [
    { name: 'Sàn & Hoàn Phí', href: '/admin/site/exchanges', icon: 'building' },
    { name: 'Video Hướng Dẫn', href: '/admin/site/videos', icon: 'video' },
    { name: 'Loại Tài Khoản', href: '/admin/site/account-types', icon: 'idCard' },
    { name: 'Bonus', href: '/admin/site/bonuses', icon: 'sparkles' },
    { name: 'Đánh Giá', href: '/admin/site/reviews', icon: 'star' },
    { name: 'Bài Viết', href: '/admin/site/posts', icon: 'news' },
    { name: 'Chuyên Mục', href: '/admin/site/categories', icon: 'folder' },
    { name: 'Ảnh', href: '/admin/site/media', icon: 'photo' },
  ] },
  { id: 'config', title: 'Cấu Hình', items: [
    { name: 'Sàn Giao Dịch', href: '/admin/exchanges', icon: 'globe' },
    { name: 'Cài Đặt', href: '/admin/settings', icon: 'cog' },
    { name: 'Tích Hợp & Khoá', href: '/admin/integrations', icon: 'key', added: true },
    { name: 'Nhật Ký Admin', href: '/admin/audit-log', icon: 'clipboard', added: true },
  ] },
];

/** NAV without the crypto-only entries when crypto is off (a parent left with one child keeps it as a sub-link). */
export function navFor({ crypto = true } = {}) {
  if (crypto) return NAV;
  return NAV.map((g) => ({ ...g, items: g.items.filter((it) => !it.crypto).map((it) => (it.children ? { ...it, children: it.children.filter((c) => !c.crypto) } : it)).filter((it) => !it.children || it.children.length) }));
}

/** Editor role: only /admin/site/* (ADM-1). */
export const EDITOR_HOME = '/admin/site/exchanges';
export const isSitePath = (p) => p === '/admin/site' || p.startsWith('/admin/site/');

// Screen module per screen key (assets/js/admin/screens/<module>.js).
// title = VI page title (source), the client translates it for EN.
export const ROUTES = [
  // 1. Overview
  { path: '/admin', screen: 'dashboard', mod: 'overview', title: 'Trung Tâm Điều Hành' },
  { path: '/admin/system', screen: 'system', mod: 'overview', title: 'Trạng Thái Hệ Thống' },
  // 2. Customers
  { path: '/admin/users', screen: 'users', mod: 'customers', title: 'Khách Hàng' },
  { path: '/admin/leads', screen: 'leads', mod: 'extra', title: 'Hộp Thư Lead', added: true },
  { path: '/admin/feedback', screen: 'feedback', mod: 'extra', title: 'Góp Ý Website', added: true },
  { path: '/admin/consult', screen: 'consult', mod: 'customers', title: 'Đăng Ký Tư Vấn' },
  { path: '/admin/fb-leads', screen: 'fbLeads', mod: 'customers', title: 'Khách Nhóm Facebook' },
  { path: '/admin/user-exchanges', screen: 'userExchanges', mod: 'customers', title: 'Kết Nối Sàn Crypto', crypto: true },
  { path: '/admin/user-forex-exchanges', screen: 'forexExchanges', mod: 'customers', title: 'Forex User Exchanges' },
  { path: '/admin/bot-ea', screen: 'botEa', mod: 'botea', title: 'Bot EA (Đối Tác)', added: true },
  { path: '/admin/partner-training', screen: 'partnerTraining', mod: 'partner-training', title: 'Đào tạo đối tác', added: true },
  { path: '/admin/referrals', screen: 'referrals', mod: 'customers', title: 'Referrals Management' },
  { path: '/admin/referrals/:userId', screen: 'referralDetail', mod: 'customers', title: 'Referral Details' },
  { path: '/admin/tickets', screen: 'tickets', mod: 'customers', title: 'Ticket Hỗ Trợ' },
  { path: '/admin/tickets/:id', screen: 'ticketDetail', mod: 'customers', title: 'Ticket Hỗ Trợ' },
  // 3. Finance
  { path: '/admin/requests', screen: 'requests', mod: 'finance', title: 'Payout Requests' },
  { path: '/admin/requests/:id', screen: 'requestAudit', mod: 'finance', title: 'Kiểm Toán Yêu Cầu Rút' },
  { path: '/admin/wallet-reviews', screen: 'walletReviews', mod: 'finance', title: 'Duyệt Ví On-Chain' },
  { path: '/admin/transactions', screen: 'transactions', mod: 'finance', title: 'Giao Dịch' },
  { path: '/admin/crypto-payouts', screen: 'cryptoPayouts', mod: 'finance', title: 'Duyệt Hoàn Phí Crypto', crypto: true },
  { path: '/admin/exness-turbo', screen: 'exnessTurbo', mod: 'finance', title: 'Exness Turbo' },
  { path: '/admin/affiliate-import', screen: 'affiliateImport', mod: 'finance', title: 'Affiliate Import' },
  { path: '/admin/affiliate-data', screen: 'affiliateData', mod: 'finance', title: 'Affiliate Data' },
  // 4. Marketing
  { path: '/admin/marketing/campaigns', screen: 'emailCampaigns', mod: 'email', title: 'Chiến Dịch Email', added: true },
  { path: '/admin/marketing/campaigns/new', screen: 'emailCompose', mod: 'email', title: 'Chiến Dịch Mới', added: true },
  { path: '/admin/marketing/campaigns/:id', screen: 'emailCompose', mod: 'email', title: 'Sửa Chiến Dịch', added: true },
  { path: '/admin/marketing/email', screen: 'mkEmail', mod: 'marketing', title: 'Soạn Email' },
  { path: '/admin/marketing/email/editor', screen: 'mkEditor', mod: 'marketing', title: 'Trình Soạn Email' },
  { path: '/admin/marketing/templates', screen: 'mkTemplates', mod: 'marketing', title: 'Mẫu Email' },
  { path: '/admin/marketing/automations', screen: 'emailAutomations', mod: 'email', title: 'Email Tự Động' },
  { path: '/admin/marketing/audience', screen: 'mkAudience', mod: 'marketing', title: 'Danh Bạ' },
  { path: '/admin/marketing/segments', screen: 'mkSegments', mod: 'marketing', title: 'Phân Nhóm' },
  { path: '/admin/marketing/preview', screen: 'mkPreview', mod: 'marketing', title: 'Xem Trước Email' },
  { path: '/admin/marketing/performance', screen: 'mkPerformance', mod: 'marketing', title: 'Hiệu Suất Email' },
  { path: '/admin/marketing/performance/:kind/:period', screen: 'mkPerfDetail', mod: 'marketing', title: 'Hiệu Suất Email' },
  { path: '/admin/marketing/subscribers', screen: 'mkSubscribers', mod: 'marketing', title: 'Subscribers' },
  { path: '/admin/broadcast', screen: 'broadcast', mod: 'extra', title: 'Gửi Email Hàng Loạt', added: true },
  { path: '/admin/announcements', screen: 'announcements', mod: 'announce', title: 'Thông Báo Tổng', added: true },
  { path: '/admin/announcements/new', screen: 'announcementForm', mod: 'announce', title: 'Thông Báo Mới', added: true },
  { path: '/admin/announcements/:id', screen: 'announcementForm', mod: 'announce', title: 'Sửa Thông Báo', added: true },
  { path: '/admin/campaigns', screen: 'campaigns', mod: 'rewards', title: 'Campaigns' },
  { path: '/admin/short-links', screen: 'shortLinks', mod: 'marketing', title: 'Link Rút Gọn' },
  { path: '/admin/short-links/:slug', screen: 'shortLinkDetail', mod: 'marketing', title: 'Link Rút Gọn' },
  { path: '/admin/bio', screen: 'bio', mod: 'marketing', title: 'Link Bio' },
  { path: '/admin/bio/:slug', screen: 'bioDetail', mod: 'marketing', title: 'Link Bio' },
  { path: '/admin/events', screen: 'events', mod: 'rewards', title: 'Events Management' },
  { path: '/admin/events/statistics', screen: 'eventStats', mod: 'rewards', title: 'Event Statistics' },
  { path: '/admin/events/create', screen: 'eventForm', mod: 'rewards', title: 'Create Event' },
  { path: '/admin/events/edit/:id', screen: 'eventForm', mod: 'rewards', title: 'Edit Event' },
  { path: '/admin/events/:id', screen: 'eventDetail', mod: 'rewards', title: 'Event Details' },
  { path: '/admin/inventory', screen: 'inventory', mod: 'rewards', title: 'Inventory Management' },
  { path: '/admin/inventory/statistics', screen: 'inventoryStats', mod: 'rewards', title: 'Inventory Statistics' },
  { path: '/admin/inventory/create', screen: 'inventoryForm', mod: 'rewards', title: 'Add Inventory' },
  { path: '/admin/inventory/edit/:id', screen: 'inventoryForm', mod: 'rewards', title: 'Edit Inventory' },
  { path: '/admin/inventory/:id', screen: 'inventoryDetail', mod: 'rewards', title: 'Inventory Details' },
  { path: '/admin/reward-histories', screen: 'rewardHistories', mod: 'rewards', title: 'Reward Histories' },
  // 5. Content
  { path: '/admin/academy', screen: 'academy', mod: 'content', title: 'Academy' },
  { path: '/admin/academy/categories', screen: 'academyCategories', mod: 'content', title: 'Danh Mục Academy' },
  { path: '/admin/academy/create', screen: 'courseForm', mod: 'content', title: 'Tạo Khoá Học' },
  { path: '/admin/academy/edit/:id', screen: 'courseForm', mod: 'content', title: 'Sửa Khoá Học' },
  { path: '/admin/indicators', screen: 'indicators', mod: 'indicators', title: 'Chỉ Báo', added: true },
  { path: '/admin/indicators/:id', screen: 'indicatorEdit', mod: 'indicators', title: 'Sửa Chỉ Báo', added: true },
  { path: '/admin/blog', screen: 'blog', mod: 'content', title: 'Blog Posts' },
  { path: '/admin/blog/create', screen: 'postForm', mod: 'content', title: 'Create Post' },
  { path: '/admin/blog/edit/:id', screen: 'postForm', mod: 'content', title: 'Edit Post' },
  { path: '/admin/categories', screen: 'categories', mod: 'content', title: 'Categories' },
  { path: '/admin/categories/create', screen: 'categoryForm', mod: 'content', title: 'Create Category' },
  { path: '/admin/categories/edit/:id', screen: 'categoryForm', mod: 'content', title: 'Edit Category' },
  // 6. Website CMS (editor allowed)
  { path: '/admin/site/exchanges', screen: 'siteExchanges', mod: 'site', title: 'Sàn & Hoàn Phí', editor: true },
  { path: '/admin/site/exchanges/:id', screen: 'siteExchangeEdit', mod: 'site', title: 'Hồ Sơ Sàn', editor: true },
  { path: '/admin/site/videos', screen: 'siteVideos', mod: 'site', title: 'Video Hướng Dẫn', editor: true },
  { path: '/admin/site/account-types', screen: 'siteAccountTypes', mod: 'site', title: 'Loại Tài Khoản', editor: true },
  { path: '/admin/site/bonuses', screen: 'siteBonuses', mod: 'site', title: 'Bonus', editor: true },
  { path: '/admin/site/bonuses/new', screen: 'siteBonusForm', mod: 'site', title: 'Bonus Mới', editor: true },
  { path: '/admin/site/bonuses/:id', screen: 'siteBonusForm', mod: 'site', title: 'Sửa Bonus', editor: true },
  { path: '/admin/site/reviews', screen: 'siteReviews', mod: 'site', title: 'Đánh Giá', editor: true },
  { path: '/admin/site/posts', screen: 'sitePosts', mod: 'site', title: 'Bài Viết', editor: true },
  { path: '/admin/site/posts/new', screen: 'sitePostForm', mod: 'site', title: 'Bài Viết Mới', editor: true },
  { path: '/admin/site/posts/:id', screen: 'sitePostForm', mod: 'site', title: 'Sửa Bài Viết', editor: true },
  { path: '/admin/site/categories', screen: 'siteCategories', mod: 'site', title: 'Chuyên Mục', editor: true },
  { path: '/admin/site/media', screen: 'siteMedia', mod: 'site', title: 'Ảnh', editor: true },
  // 7. Configuration
  { path: '/admin/exchanges', screen: 'exchanges', mod: 'config', title: 'Exchanges' },
  { path: '/admin/exchanges/add', screen: 'exchangeForm', mod: 'config', title: 'Add Exchange' },
  { path: '/admin/exchanges/edit/:id', screen: 'exchangeForm', mod: 'config', title: 'Edit Exchange' },
  { path: '/admin/exchanges/display/:id', screen: 'exchangeDisplay', mod: 'config', title: 'Hiển Thị Trên Website', added: true },
  { path: '/admin/settings', screen: 'settings', mod: 'config', title: 'Cài Đặt' },
  { path: '/admin/integrations', screen: 'integrations', mod: 'extra', title: 'Tích Hợp & Khoá', added: true },
  { path: '/admin/integrations/keys', screen: 'keysDoc', mod: 'extra', title: 'Hướng Dẫn Lấy Khoá', added: true },
  { path: '/admin/audit-log', screen: 'auditLog', mod: 'extra', title: 'Nhật Ký Admin', added: true },
  { path: '/admin/404', screen: 'notFound', mod: 'extra', title: 'Not Found' },
];

const compiled = ROUTES.map((r) => {
  const keys = [];
  const re = new RegExp('^' + r.path.replace(/:(\w+)/g, (m, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  return { r, re, keys, score: r.path.split('/').length * 10 - keys.length };
}).sort((a, b) => b.score - a.score);

/** Match an admin path (VI form, no /en prefix). Static segments win over dynamic ones. */
export function matchRoute(path, query) {
  const p = (path || '/admin').replace(/\/+$/, '') || '/admin';
  for (const c of compiled) {
    const m = p.match(c.re);
    if (!m) continue;
    const params = {};
    c.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
    // placeholder page "/admin/requests/_" + ?id=123
    for (const k of c.keys) if (params[k] === '_' && query) params[k] = query.get(k) || query.get('id') || '_';
    return { route: c.r, params };
  }
  return null;
}

/** Sidebar active rule (source fn el): "/admin" is exact, everything else is a prefix match. */
export const navActive = (path, href) => (href === '/admin' ? path === '/admin' : path === href || path.startsWith(href + '/'));
/** Longest matching child href (source: active child = longest prefix). */
export function activeChild(path, children) {
  let best = null;
  for (const c of children) if (c.href && navActive(path, c.href) && (!best || c.href.length > best.length)) best = c.href;
  return best;
}
/** Flat list of nav links (for the command palette). */
export function navLinks(opts) {
  const out = [];
  for (const g of navFor(opts)) for (const it of g.items) {
    if (it.children) for (const c of it.children) out.push({ group: g.title, parent: it.name, name: c.name, href: c.href, icon: it.icon });
    else out.push({ group: g.title, name: it.name, href: it.href, icon: it.icon, added: it.added });
  }
  return out;
}

/** EN labels for nav names, group titles and route titles (VI source text -> EN). Missing keys fall back to the VI text,
 * which is already English for the source's English-only screens ("Payout Requests", "Events Management", ...). */
export const EN = {
  'Tổng Quan': 'Overview', 'Khách Hàng': 'Customers', 'Tài Chính': 'Finance', 'Nội Dung': 'Content', 'Cấu Hình': 'Configuration',
  'Trạng Thái Hệ Thống': 'System Status', 'Hộp Thư Lead': 'Leads Inbox', 'Đăng Ký Tư Vấn': 'Consult Requests',
  'Khách Nhóm Facebook': 'Facebook Group Leads', 'Kết Nối Sàn': 'Exchange Links', 'Giới Thiệu': 'Referrals', 'Hỗ Trợ': 'Support',
  'Yêu Cầu Rút Tiền': 'Withdrawals', 'Duyệt Ví': 'Wallet Reviews', 'Giao Dịch': 'Transactions', 'Chi Trả Crypto': 'Crypto Payouts',
  'Dữ Liệu Affiliate': 'Affiliate Data', 'Nhập File': 'Import File', 'Đã Nhập': 'Imported',
  'Soạn Email': 'Compose Email', 'Mẫu Email': 'Email Templates', 'Danh Bạ': 'Audience', 'Phân Nhóm': 'Segments', 'Xem Trước': 'Preview',
  'Hiệu Suất Email': 'Email Performance', 'Gửi Email Hàng Loạt': 'Email Broadcast', 'Chiến Dịch Sàn': 'Exchange Campaigns',
  'Link Theo Dõi': 'Tracking Links', 'Link Rút Gọn': 'Short Links', 'Sự Kiện & Thưởng': 'Events & Rewards', 'Sự Kiện': 'Events',
  'Thống Kê Sự Kiện': 'Event Statistics', 'Vật Phẩm': 'Inventory', 'Thống Kê Vật Phẩm': 'Inventory Statistics', 'Lịch Sử Thưởng': 'Reward History',
  'Khoá Học': 'Courses', 'Danh Mục': 'Categories', 'Bài Viết': 'Posts', 'Sàn & Hoàn Phí': 'Exchanges & Rebates', 'Video Hướng Dẫn': 'Guide Videos',
  'Loại Tài Khoản': 'Account Types', 'Đánh Giá': 'Reviews', 'Chuyên Mục': 'Sections', 'Ảnh': 'Media', 'Sàn Giao Dịch': 'Exchanges',
  'Cài Đặt': 'Settings', 'Tích Hợp & Khoá': 'Integrations & Keys', 'Nhật Ký Admin': 'Audit Log',
  'Trung Tâm Điều Hành': 'Control Center', 'Kết Nối Sàn Crypto': 'Crypto Exchange Links', 'Ticket Hỗ Trợ': 'Support Tickets',
  'Kiểm Toán Yêu Cầu Rút': 'Withdrawal Audit', 'Duyệt Ví On-Chain': 'On-Chain Wallet Reviews', 'Duyệt Hoàn Phí Crypto': 'Crypto Rebate Approval',
  'Trình Soạn Email': 'Email Editor', 'Xem Trước Email': 'Email Preview', 'Danh Mục Academy': 'Academy Categories',
  'Tạo Khoá Học': 'Create Course', 'Sửa Khoá Học': 'Edit Course', 'Hồ Sơ Sàn': 'Exchange Profile', 'Bonus Mới': 'New Bonus',
  'Sửa Bonus': 'Edit Bonus', 'Hiển Thị Trên Website': 'Shown on the Website', 'Bài Viết Mới': 'New Post', 'Sửa Bài Viết': 'Edit Post', 'Hướng Dẫn Lấy Khoá': 'Key Setup Guide',
  'Bot EA (Đối Tác)': 'Bot EA (Partners)',
  'Đào tạo đối tác': 'Partner training',
  'Chỉ Báo': 'Indicators',
  'Sửa Chỉ Báo': 'Edit indicator',
  'Thông Báo Tổng': 'Announcements', 'Thông Báo Mới': 'New Announcement', 'Sửa Thông Báo': 'Edit Announcement',
  'Chiến Dịch Email': 'Email Campaigns', 'Chiến Dịch Mới': 'New Campaign', 'Sửa Chiến Dịch': 'Edit Campaign', 'Email Tự Động': 'Automated Emails',
};
export const navLabel = (s, lang) => (lang === 'en' ? EN[s] || s : s);
