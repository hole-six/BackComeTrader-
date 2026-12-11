/* BackComTrader admin DEMO backend (static preview only). OWNER: admin-ui.
 * Loaded lazily by api.js when no backend answers. Every record is clearly fake: names start with "Demo", e-mails end
 * in @demo.invalid, wallet addresses contain "DEMO", UIDs are random. Deterministic (seeded) so screenshots are stable.
 * Mutations live in memory and sessionStorage ("ad_demo_db") for the tab. Money is integer cents (*_cents).
 * Root-admin email codes in demo: the code is always 246810 (shown in the code-sent hint).
 * Shapes follow docs/research/rea/admin/api-admin.json; additions (notifications, audit-log, integrations, leads,
 * broadcasts) are documented in docs/research/admin-ui/API-CONTRACT.md.
 * Supported brokers (docs/DECISIONS.md): like the live API, the demo offers only the venues in window.BC_SUPPORTED
 * (Exness, XM, Vantage). Other venues keep an inactive, hidden catalogue row; no demo link, payout, campaign or CMS row
 * names them, and crypto-only data (UID links, weekly batches, Binance sessions) is empty while crypto is off. */
import { ss, W } from './core.js';
import { isSupportedVenue, cryptoOn } from './venues.js';

const DEMO_CODE = '246810';
let seed = 20261202;
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const ri = (a, b) => Math.floor(rnd() * (b - a + 1)) + a;
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const wpick = (pairs) => { const t = pairs.reduce((a, p) => a + p[1], 0); let x = rnd() * t; for (const [v, w] of pairs) { if ((x -= w) <= 0) return v; } return pairs[0][0]; };
const NOW = Date.now();
const DAY = 86400e3;
const ago = (days, jitterH = 24) => new Date(NOW - days * DAY - ri(0, jitterH * 3600) * 1000).toISOString();
const hex = (n) => Array.from({ length: n }, () => '0123456789abcdef'[ri(0, 15)]).join('');
const digits = (n) => String(ri(1, 9)) + Array.from({ length: n - 1 }, () => ri(0, 9)).join('');

const LAST = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đặng', 'Bùi', 'Đỗ', 'Hồ', 'Ngô', 'Dương', 'Lý'];
const FIRST = ['An', 'Bình', 'Chi', 'Dũng', 'Giang', 'Hà', 'Hải', 'Hùng', 'Khánh', 'Lan', 'Linh', 'Minh', 'Nam', 'Ngọc', 'Phúc', 'Quân', 'Sơn', 'Tâm', 'Thảo', 'Trang', 'Tuấn', 'Việt', 'Yến', 'Long', 'Mai'];
const ascii = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const CRYPTO = ['Binance', 'OKX', 'Bybit', 'Bitget', 'MEXC', 'Gate.io', 'KuCoin', 'BingX', 'Bitunix'];
const FOREX = ['Exness', 'HFM', 'XM', 'Vantage', 'IC Markets', 'Tickmill', 'TMGM', 'VT Markets', 'EC Markets', 'Ultima'];
const CRYPTO_ON = CRYPTO.filter(isSupportedVenue);
const FOREX_ON = FOREX.filter(isSupportedVenue);
const VENUES_ON = [...FOREX_ON, ...CRYPTO_ON];
const NETS = [['TRC20', 'USDT · Tron (TRC20)'], ['BEP20', 'USDT · BNB Chain (BEP20)'], ['ERC20', 'USDT · Ethereum (ERC20)'], ['SOL', 'USDT · Solana'], ['BINANCE_UID', 'Binance Pay (UID)']].filter(([c]) => c !== 'BINANCE_UID' || isSupportedVenue('binance'));
const addr = (net) => (net === 'TRC20' ? 'TDEMO' + hex(28).toUpperCase().slice(0, 29) : net === 'SOL' ? 'DEMO' + hex(36) : net === 'BINANCE_UID' ? digits(9) : '0xDE' + hex(36));

// ------------------------------------------------------------------------------------------------ build the DB
function build() {
  const db = { seq: {} };
  const nextId = (k, start) => { db.seq[k] = (db.seq[k] || start) + 1; return db.seq[k]; };
  // exchanges
  db.exchanges = [...CRYPTO.map((n, i) => ({ id: i + 1, name: n, broker_type: 'crypto' })), ...FOREX.map((n, i) => ({ id: 20 + i, name: n, broker_type: 'forex' }))].map((e) => ({
    ...e, status: isSupportedVenue(e.name) ? 'active' : 'inactive', hidden: !isSupportedVenue(e.name), supported: isSupportedVenue(e.name), allow_connect: isSupportedVenue(e.name), broker_id: e.broker_type === 'crypto' ? 1 : 2, broker: e.broker_type === 'crypto' ? 'Crypto Exchanges' : 'Forex Brokers',
    auto_cashback_rate: e.broker_type === 'crypto' ? ri(20, 45) : null, auto_profit_rate: e.broker_type === 'crypto' ? ri(5, 15) : null, manual_cashback_rate: ri(30, 60), manual_profit_rate: ri(5, 20),
    payout_mode: e.name === 'BingX' ? 'auto' : e.broker_type === 'crypto' ? (e.name === 'KuCoin' ? 'import' : 'approve') : 'api', description: `Demo exchange profile for ${e.name}.`, created_at: ago(300 + e.id), updated_at: ago(ri(1, 60)),
    api_health: wpick([['ok', 8], ['warn', 1], ['error', 1]]), late_close: e.name === 'MEXC',
  }));
  const exById = (id) => db.exchanges.find((e) => e.id === id);
  const crypto = db.exchanges.filter((e) => e.broker_type === 'crypto' && e.supported);
  const forex = db.exchanges.filter((e) => e.broker_type === 'forex' && e.supported);
  const offered = [...forex, ...crypto];
  // users
  db.users = [];
  for (let i = 0; i < 148; i++) {
    const fn = pick(FIRST), ln = pick(LAST);
    const age = Math.floor(Math.pow(rnd(), 1.7) * 420);
    const id = 1001 + i;
    const u = {
      id, uid: 'BCT' + digits(7), first_name: fn, last_name: 'Demo ' + ln, name: `Demo ${ln} ${fn}`, email: `${ascii(fn)}.${ascii(ln)}${id % 97}@demo.invalid`,
      country: wpick([['VN', 70], ['TH', 5], ['ID', 5], ['PH', 4], ['MY', 3], ['SG', 3], ['AE', 3], ['IN', 3], ['US', 2], ['KR', 2]]),
      tier: wpick([['basic', 86], ['vip1', 8], ['vip2', 4], ['vip3', 2]]), status: wpick([['active', 92], ['suspended', 3], ['inactive', 3], ['pending', 2]]), role: 'user',
      email_verified_at: rnd() < 0.82 ? ago(age - 0.1) : null, two_factor_enabled: rnd() < 0.3, email_notifications: rnd() < 0.85,
      telegram_username: rnd() < 0.5 ? 'demo_' + ascii(fn) + id % 50 : null, telegram_id: null, zalo: rnd() < 0.35 ? '09' + digits(8) : null, facebook: rnd() < 0.2 ? 'https://facebook.com/demo.' + id : null,
      phone: rnd() < 0.6 ? '+849' + digits(8) : null, gender: pick(['male', 'female', 'other']), birth: null, address: null,
      created_at: ago(age), updated_at: ago(Math.max(0, age - ri(0, 10))), last_login_at: rnd() < 0.9 ? ago(Math.floor(Math.pow(rnd(), 2) * Math.min(age, 90))) : null, last_login_ip: `203.0.113.${ri(1, 254)}`,
      referral_code: 'DEMO' + digits(5), referred_by: null, signup: { method: wpick([['google', 55], ['email', 35], ['telegram', 10]]), landing: pick(['/vi', '/vi/broker/exness', '/vi/khuyen-mai', '/en', '/vi/tools/chart', '/vi/blog/hoan-phi-la-gi']), first: { source: pick(['google / organic', 'facebook / social', 'telegram', 'tiktok / bio', 'direct']), at: ago(age + 1) }, last: { source: pick(['google / organic', 'direct', 'backcomtrader.vn/go / broker_exness']), at: ago(age) } },
      ban: null, ban_history: [], wallet_balance_cents: 0, trading_volume: 0, total_backcom_cashback_amount_cents: 0, total_exchange_cashback_amount_cents: 0,
      exchanges_count: 0, approved_exchanges_count: 0, forex_connections: 0,
    };
    if (u.status === 'suspended') { u.ban = { reason: pick(['Gian Lận Hoàn Phí', 'Spam / Quảng Cáo', 'Giả Mạo BackComTrader']), at: ago(ri(1, 30)), by: 'root@demo.invalid' }; u.ban_history.push({ action: 'ban', reason: u.ban.reason, note: '', by: 'root@demo.invalid', at: u.ban.at }); }
    if (u.created_at > ago(0.5) && i % 2) u.signup = { ...u.signup };
    db.users.push(u);
  }
  db.users[0] = { ...db.users[0], name: 'Demo Root Admin', first_name: 'Root', last_name: 'Demo', email: 'root@demo.invalid', role: 'admin', tier: 'vip3', status: 'active' };
  db.users[1] = { ...db.users[1], name: 'Demo Biên Tập', first_name: 'Editor', last_name: 'Demo', email: 'editor@demo.invalid', role: 'editor' };
  db.users.forEach((u, i) => { if (i > 10 && rnd() < 0.35) u.referred_by = pick(db.users.slice(2, 30)).id; });
  const uById = (id) => db.users.find((u) => u.id === id);
  // wallets
  db.wallets = db.users.filter((u, i) => i % 7 !== 3).map((u, i) => ({ id: 5001 + i, user_id: u.id, balance_cents: 0, created_at: u.created_at }));
  const walletOf = (uid) => db.wallets.find((w) => w.user_id === uid);
  // crypto links
  db.user_exchanges = [];
  for (let i = 0; i < (crypto.length ? 168 : 0); i++) {
    const u = pick(db.users.slice(2)); const ex = pick(crypto);
    const st = i < 14 ? 'pending' : wpick([['approved', 80], ['rejected', 8], ['inactive', 6], ['pending', 2]]);
    const created = i < 14 ? ago(ri(0, 6), 20) : ago(ri(3, 380));
    db.user_exchanges.push({ id: 7001 + i, user_id: u.id, exchange_id: ex.id, uid: digits(ex.name === 'Binance' ? 9 : 8), connection_type: rnd() < 0.25 ? 'auto' : 'manual', status: st,
      reject_reason: st === 'rejected' ? pick(['UID không nằm dưới link giới thiệu của BackComTrader.', 'UID không tồn tại trên sàn.', 'Tài khoản đã được người khác kết nối.']) : null,
      spot_rate: ex.name === 'Binance' && rnd() < 0.2 ? ri(30, 45) : null, futures_rate: ex.name === 'Binance' && rnd() < 0.2 ? ri(25, 40) : null,
      trading_volume: st === 'approved' ? ri(5, 4000) * 1000 : 0, last_cashback_at: st === 'approved' && rnd() < 0.8 ? ago(ri(1, 20)) : null, created_at: created, updated_at: created });
  }
  // forex links
  db.forex = [];
  for (let i = 0; i < 74; i++) {
    const u = pick(db.users.slice(2)); const ex = pick(forex.filter((e) => e.status === 'active'));
    const st = i < 9 ? 'pending' : wpick([['approved', 82], ['rejected', 10], ['inactive', 8]]);
    db.forex.push({ id: 8001 + i, user_id: u.id, exchange_id: ex.id, account_number: digits(8), status: st, reject_reason: st === 'rejected' ? 'Tài khoản MT không thuộc IB của BackComTrader.' : null,
      rebate_cents: st === 'approved' ? ri(500, 280000) : 0, volume: st === 'approved' ? ri(1, 900) * 100000 : 0, lots: st === 'approved' ? ri(1, 900) : 0, last_sync_at: st === 'approved' ? ago(ri(0, 3), 12) : null, created_at: i < 9 ? ago(ri(0, 5)) : ago(ri(5, 300)) });
  }
  db.forex_sync = {};
  // transactions
  db.transactions = [];
  const addTx = (t) => { const id = nextId('tx', 90000); const tx = { id, note: null, detail: null, onchain_transaction_id: null, network: null, whitelist_address: null, exchange_id: null, user_exchange_id: null, period: null, updated_at: t.created_at, ...t }; db.transactions.push(tx); return tx; };
  // credits come from approved crypto UID links and approved forex accounts (only offered venues have any)
  const approvedLinks = [...db.user_exchanges.filter((x) => x.status === 'approved'), ...db.forex.filter((x) => x.status === 'approved').map((f) => ({ id: null, user_id: f.user_id, exchange_id: f.exchange_id }))];
  for (let i = 0; i < 520; i++) {
    const link = pick(approvedLinks); const dAgo = Math.floor(Math.pow(rnd(), 1.3) * 360);
    const amt = Math.round(Math.pow(rnd(), 2.2) * 30000) + 150;
    const wk = new Date(NOW - dAgo * DAY); const p = wk.toISOString().slice(0, 10);
    addTx({ user_id: link.user_id, type: 'cashback', status: 'completed', amount_cents: amt, fee_cents: Math.round(amt * (100 / ri(30, 60))), exchange_id: link.exchange_id, user_exchange_id: link.id, period: p, volume: amt * ri(80, 300), created_at: ago(dAgo) });
  }
  for (let i = 0; i < 60; i++) { const u = pick(db.users.slice(2, 60)); addTx({ user_id: u.id, type: 'referral_reward', status: 'completed', amount_cents: ri(200, 4000), created_at: ago(ri(1, 300)) }); }
  for (let i = 0; i < 22; i++) { const l = pick(approvedLinks); addTx({ user_id: l.user_id, type: 'deposit', status: 'completed', amount_cents: ri(500, 20000) * (rnd() < 0.15 ? -1 : 1), user_exchange_id: l.id, exchange_id: l.exchange_id, note: pick(['Bù hoàn phí tuần thiếu', 'Điều chỉnh sai lệch import', 'Thưởng sự kiện tháng']), detail: 'admin adjust (demo)', created_at: ago(ri(1, 200)) }); }
  // balances from credits
  for (const tx of db.transactions) { const w = walletOf(tx.user_id); if (w) w.balance_cents += tx.amount_cents; const u = uById(tx.user_id); if (tx.type === 'cashback') { u.total_backcom_cashback_amount_cents += tx.amount_cents; u.total_exchange_cashback_amount_cents += Math.round(tx.amount_cents * 0.4); u.trading_volume += tx.volume; } }
  // withdrawals (from users with balance)
  db.whitelist = [];
  const rich = db.wallets.filter((w) => w.balance_cents > 2000);
  for (let i = 0; i < 96; i++) {
    const w = pick(rich); const u = uById(w.user_id); const net = wpick([['TRC20', 50], ['BEP20', 30], ['ERC20', 8], ['SOL', 6], ['BINANCE_UID', 6]].filter(([c]) => NETS.some((n) => n[0] === c)));
    let wl = db.whitelist.find((x) => x.user_id === u.id && x.network === net);
    if (!wl) { wl = { id: nextId('wl', 300), user_id: u.id, network: net, address: addr(net), created_at: ago(ri(5, 200)), verified: true }; db.whitelist.push(wl); }
    const pending = i < 13;
    const amt = Math.min(w.balance_cents, Math.round(Math.max(1000, w.balance_cents * (0.2 + rnd() * 0.7)) / 100) * 100);
    if (amt < 1000) continue;
    const st = pending ? 'pending' : wpick([['completed', 70], ['approved', 8], ['rejected', 12]]);
    const tx = addTx({ user_id: u.id, type: 'withdraw', status: st, amount_cents: -amt, network: net, whitelist_address: wl.address, whitelist_id: wl.id, fee_cents: net === 'ERC20' ? 300 : 100, created_at: pending ? ago(ri(0, 4), 30) : ago(ri(2, 300)),
      onchain_transaction_id: st === 'completed' || st === 'approved' ? (net === 'BINANCE_UID' ? 'BP' + digits(12) : '0xdemo' + hex(58)) : null, note: st === 'rejected' ? pick(['Ví nhận chưa qua duyệt video.', 'Phát hiện nhiều tài khoản dùng chung ví.', 'Sai mạng — vui lòng tạo lại lệnh.']) : null });
    if (st !== 'rejected') w.balance_cents -= amt;
  }
  // a shared wallet to trigger the linked-accounts flag
  const pend = db.transactions.filter((t) => t.type === 'withdraw' && t.status === 'pending');
  if (pend.length > 2) { pend[1].whitelist_address = pend[0].whitelist_address; pend[1].network = pend[0].network; }
  db.users.forEach((u) => { const w = walletOf(u.id); u.wallet_balance_cents = w ? Math.max(0, w.balance_cents) : 0; if (w && w.balance_cents < 0) w.balance_cents = 0;
    const links = db.user_exchanges.filter((x) => x.user_id === u.id); u.exchanges_count = links.length; u.approved_exchanges_count = links.filter((x) => x.status === 'approved').length; u.forex_connections = db.forex.filter((x) => x.user_id === u.id).length; });
  db.user_exchanges.forEach((x) => { const w = walletOf(x.user_id); x.wallet = w ? { id: w.id, balance_cents: w.balance_cents } : null; });
  db.adjust_requests = new Set();
  // consult + fb leads
  db.consult = Array.from({ length: 46 }, (_, i) => { const fn = pick(FIRST), ln = pick(LAST); const st = i < 9 ? 'new' : wpick([['contacted', 40], ['done', 45], ['spam', 8], ['new', 7]]); const u = rnd() < 0.3 ? pick(db.users.slice(2)) : null;
    return { id: 3001 + i, name: `Demo ${ln} ${fn}`, phone: '09' + digits(8), email: rnd() < 0.6 ? `${ascii(fn)}${i}@demo.invalid` : null, telegram: rnd() < 0.4 ? '@demo_' + ascii(fn) + i : null, exchange: pick([...VENUES_ON, 'Chưa chọn']), page: pick(['/vi', '/vi/broker/exness', '/vi/khuyen-mai/exness-turbo', '/en/broker/xm', '/vi/blog/hoan-phi-la-gi']),
      status: st, note: st === 'contacted' && rnd() < 0.5 ? 'Đã gọi, hẹn gửi hướng dẫn mở tài khoản Exness qua Zalo.' : null, handled_by: st !== 'new' ? 'root@demo.invalid' : null, user_id: u ? u.id : null, ip_hash: hex(10), source: pick(['google / organic', 'facebook / cpc', 'direct', 'tiktok / bio', 'telegram']), country: wpick([['VN', 85], ['TH', 5], ['US', 5], ['SG', 5]]), created_at: i < 9 ? ago(ri(0, 3), 20) : ago(ri(3, 120)) }; });
  const GROUPS = ['Demo Cộng Đồng Trader Exness VN', 'Demo Hội Trader Vàng XM', 'Demo Forex Việt Nam 2026'];
  db.fb_leads = Array.from({ length: 34 }, (_, i) => { const fn = pick(FIRST), ln = pick(LAST); const u = rnd() < 0.2 ? pick(db.users.slice(2)) : null;
    return { id: 4001 + i, name: `Demo ${ln} ${fn}`, phone: '09' + digits(8), answers: pick(['Đang trade Exness được 1 năm, muốn hoàn phí.', 'Mới bắt đầu, cần tư vấn sàn.', 'Đang trade vàng trên XM, muốn chuyển IB.', 'Muốn tham gia nhóm học.']), group: pick(GROUPS),
      status: i < 8 ? 'new' : wpick([['contacted', 40], ['no_answer', 20], ['done', 30], ['spam', 10]]), note: null, handled_by: null, user_id: u ? u.id : null, first_seen_at: i < 8 ? ago(ri(0, 2)) : ago(ri(2, 60)), created_at: ago(ri(0, 60)) }; });
  // tickets
  db.tickets = Array.from({ length: 31 }, (_, i) => { const u = pick(db.users.slice(2)); const cat = wpick([['general', 3], ['account', 2], ['withdraw', 3], ['rebate', 3], ['wallet_verify', 2]]); const st = i < 7 ? 'open' : wpick([['pending', 3], ['closed', 6], ['open', 1]]);
    const subj = { general: 'Hỏi về cách tính hoàn phí', account: 'Không đăng nhập được bằng Google', withdraw: 'Lệnh rút chưa về ví', rebate: 'Tuần này chưa thấy hoàn phí Exness', wallet_verify: 'Xác minh ví on-chain' }[cat];
    const created = i < 7 ? ago(ri(0, 3)) : ago(ri(3, 90));
    const msgs = [{ id: 1, author: 'customer', name: u.name, content: `${subj}. Mình là khách demo, nhờ BackComTrader kiểm tra giúp.`, created_at: created }];
    if (cat === 'wallet_verify') msgs.unshift({ id: 0, author: 'system', name: 'Hệ thống', content: 'Khách đã gửi video xác minh ví. Ticket này được tạo tự động.', created_at: created });
    if (st !== 'open') msgs.push({ id: 2, author: 'staff', name: 'Demo Support', content: 'Chào bạn, bên mình đã kiểm tra. Hoàn phí sẽ được cộng vào Thứ Hai tuần tới.', created_at: ago(ri(0, 2)) });
    return { id: 6001 + i, subject: subj, category: cat, status: st, user_id: u.id, messages: msgs, wallet_review_id: cat === 'wallet_verify' ? 9001 + (i % 6) : null, created_at: created, updated_at: msgs[msgs.length - 1].created_at };
  });
  // wallet reviews
  db.wallet_reviews = Array.from({ length: 17 }, (_, i) => { const u = pick(db.users.slice(2)); const net = pick(['TRC20', 'BEP20', 'SOL']); const st = i < 5 ? 'pending' : i < 8 ? 'awaiting_video' : wpick([['approved', 6], ['rejected', 2], ['expired', 2]]);
    return { id: 9001 + i, user_id: u.id, network: net, address: addr(net), code: 'BCT-' + hex(4).toUpperCase(), status: st, video: st === 'awaiting_video' ? null : { seconds: ri(25, 110), mb: +(rnd() * 40 + 5).toFixed(1) }, shared_count: i === 2 ? 2 : 0,
      uids: db.user_exchanges.filter((x) => x.user_id === u.id && x.status === 'approved').slice(0, 3).map((x) => ({ exchange: exById(x.exchange_id).name, uid: x.uid })), reason: st === 'rejected' ? 'Video không thấy rõ địa chỉ ví trên trang Nạp.' : null, watched: false, ticket_id: 6001 + i, created_at: i < 8 ? ago(ri(0, 4)) : ago(ri(4, 90)), decided_at: ['approved', 'rejected'].includes(st) ? ago(ri(0, 3)) : null };
  });
  // crypto payout batches
  db.crypto_payouts = [];
  const weeks = [1, 2, 3, 4, 5];
  for (const w of weeks) for (const exn of ['Binance', 'OKX', 'Bybit', 'Bitget', 'BingX'].filter((n) => CRYPTO_ON.includes(n))) {
    if (w > 3 && exn === 'Bitget') continue;
    const ex = crypto.find((e) => e.name === exn);
    const end = new Date(NOW - (w * 7 - 6) * DAY); const start = new Date(end.getTime() - 6 * DAY);
    const st = w === 1 && exn !== 'BingX' ? (exn === 'Bybit' ? 'approved' : 'pending') : exn === 'BingX' ? 'recorded' : w === 3 && exn === 'Bitget' ? 'rejected' : 'approved';
    const rows = db.user_exchanges.filter((x) => x.exchange_id === ex.id && x.status === 'approved').slice(0, ri(6, 14)).map((x) => { const comm = ri(300, 22000); const fee = Math.round(comm * 100 / 40); const exc = Math.round(fee * 0.2); const bc = Math.round(fee * (ex.name === 'BingX' ? 0 : 0.3)); return { user_id: x.user_id, uid: x.uid, volume: comm * ri(90, 260), commission_cents: comm, fee_cents: fee, exchange_cents: exc, backcom_cents: bc, status: exn === 'BingX' ? 'recorded' : st === 'approved' ? wpick([['credited', 9], ['duplicate_period', 1]]) : wpick([['credited', 8], ['held', 1], ['skipped', 1]]) }; });
    db.crypto_payouts.push({ id: nextId('cp', 400), exchange: exn, exchange_id: ex.id, period_start: start.toISOString().slice(0, 10), period_end: end.toISOString().slice(0, 10), status: st, users: rows.length, volume: rows.reduce((a, r) => a + r.volume, 0), commission_cents: rows.reduce((a, r) => a + r.commission_cents, 0), backcom_cents: rows.reduce((a, r) => a + r.backcom_cents, 0), exchange_pct: 20, backcom_pct: exn === 'BingX' ? 0 : 30, divisor: 40, mode: ex.payout_mode, built_at: new Date(end.getTime() + 2 * DAY + 2 * 3600e3).toISOString(), processed_at: st === 'pending' ? null : new Date(end.getTime() + 3 * DAY).toISOString(), rows });
  }
  // exness turbo
  db.turbo = ['2026-12', '2026-11', '2026-10', '2026-09'].map((p, i) => {
    const st = ['calculating', 'locked', 'paid', 'paid'][i];
    const rows = Array.from({ length: ri(8, 16) }, (_, j) => { const u = pick(db.users.slice(2)); const rew = ri(200, 26000); return { id: nextId('tp', 100), user_id: u.id, orders: ri(4, 420), reward_cents: rew, carried_cents: rew < 1000 ? 0 : ri(0, 1) * ri(100, 800), pay_cents: rew >= 1000 ? rew : 0, status: st === 'calculating' ? 'provisional' : st === 'paid' ? (rew >= 1000 ? 'paid' : 'carried') : rew < 1000 ? 'carried' : j === 2 ? 'held' : 'awaiting', flags: [rew >= 10000 ? 'big' : null, j % 5 === 1 ? 'ultra_short' : null].filter(Boolean), hold_reason: j === 2 && st === 'locked' ? 'Kiểm tra lệnh ≤ 5 giây.' : null }; });
    const [y, m] = p.split('-').map(Number);
    return { period: p, label: `Tháng ${m}/${y}`, status: st, users: rows.length, orders_short: rows.reduce((a, r) => a + r.orders, 0), lots: ri(200, 2400), rebate_cents: rows.reduce((a, r) => a + r.reward_cents, 0) * 3, pay_cents: rows.reduce((a, r) => a + r.pay_cents, 0), exness_cents: rows.reduce((a, r) => a + r.reward_cents, 0) * 2, due_date: new Date(y, m, 15).toISOString().slice(0, 10), ended_at: new Date(y, m, 1).toISOString(), rows };
  });
  // rewards, events, campaigns, referral
  db.events = Array.from({ length: 14 }, (_, i) => { const type = pick(['checkin', 'social', 'referral', 'custom']); const t = ['Điểm danh hằng ngày', 'Tham gia nhóm Telegram', 'Theo dõi Fanpage', 'Mời bạn nhận thưởng', 'Kết nối sàn đầu tiên', 'Chia sẻ bài viết', 'Đua top volume tháng', 'Đánh giá ứng dụng', 'Xem video hướng dẫn', 'Hoàn thành hồ sơ', 'Tham gia livestream', 'Quiz kiến thức', 'Sinh nhật BackComTrader', 'Tuần lễ Exness'][i];
    return { id: 101 + i, title: t, en_title: null, slug: ascii(t).replace(/[^a-z0-9]+/g, '-'), type, reward_point: [5, 10, 20, 50, 100][ri(0, 4)], status: i % 5 === 4 ? 'inactive' : 'active', thumbnail: null, start_date: ago(ri(5, 90)), end_date: i % 3 === 0 ? null : new Date(NOW + ri(-10, 60) * DAY).toISOString(), is_check: rnd() < 0.5, social_link: type === 'social' ? 'https://t.me/backcomtrader16666' : null, description: `Sự kiện demo: ${t}.`, en_description: null, details: null, config: { 'telegram.chat_id': '-100demo' }, claims: ri(0, 900), created_at: ago(ri(60, 200)), updated_at: ago(ri(1, 30)) }; });
  db.inventory = Array.from({ length: 14 }, (_, i) => { const cash = i % 3 === 0; const n = cash ? `Voucher ${[5, 10, 20, 50, 100][i % 5]} USDT` : ['Áo thun BackComTrader', 'Mũ lưỡi trai vàng', 'Bình giữ nhiệt', 'Sổ tay trader', 'Móc khoá logo', 'Balo laptop', 'Áo hoodie', 'Lót chuột lớn', 'Ly sứ'][i % 9];
    return { id: 201 + i, type: cash ? 'cash' : 'swag', name: n, en_name: null, slug: ascii(n).replace(/[^a-z0-9]+/g, '-'), point: cash ? [500, 1000, 2000, 5000, 10000][i % 5] : ri(3, 40) * 100, unit: cash ? 'cash' : pick(['pcs', 'set']), stock: i % 7 === 6 ? 0 : ri(3, 200), cash_amount_cents: cash ? [500, 1000, 2000, 5000, 10000][i % 5] : null, limit_per_user: pick([0, 1, 2, 5]), status: i % 6 === 5 ? 'inactive' : 'active', countries: ['VN'], description: null, created_at: ago(ri(30, 300)) }; });
  db.reward_histories = Array.from({ length: 46 }, (_, i) => { const it = pick(db.inventory); const u = pick(db.users.slice(2)); return { id: 1201 + i, user_id: u.id, item_id: it.id, type: it.type, item_name: it.name, point: it.point, quantity: 1, status: i < 8 ? 'Pending' : wpick([['Delivery', 3], ['Complete', 7], ['Pending', 1]]), note: i % 6 === 1 ? 'Giao qua GHN demo' : null, created_at: ago(ri(0, 120)) }; });
  db.campaigns = Array.from({ length: 9 }, (_, i) => { const ex = pick(offered); const tagv = pick(['ongoing', 'ended', 'coming_soon', 'exclusive']); return { id: 301 + i, exchange_id: ex.id, title: `${ex.name} ${pick(['Trading Competition', 'Deposit Bonus', 'Fee Rebate Week', 'New User Bonus'])} (demo)`, title_vi: null, description: 'Demo campaign description.', description_vi: null, link_to_post: 'https://backcomtrader.vn/vi/khuyen-mai', tag: tagv, thumbnail: null, start_date: ago(ri(-20, 40)), end_date: new Date(NOW + ri(-5, 60) * DAY).toISOString(), created_at: ago(ri(10, 90)) }; });
  db.referral_config = {};
  // content
  db.categories = ['Kiến thức', 'Hướng dẫn', 'Tin tức', 'Khuyến mãi', 'Phân tích'].map((n, i) => ({ id: 11 + i, name: n, slug: ascii(n).replace(/[^a-z0-9]+/g, '-'), description: null, is_active: i !== 4, order: i, created_at: ago(200 - i) }));
  db.posts = Array.from({ length: 13 }, (_, i) => { const c = pick(db.categories); const t = ['Hoàn phí là gì? Hướng dẫn cho người mới', 'Cách kết nối tài khoản XM', 'Exness Turbo tháng 11 có gì mới', 'So sánh phí giao dịch Exness, XM, Vantage', 'Rút tiền về ví TRC20 an toàn', 'Bảo mật tài khoản với 2FA', 'Lịch kinh tế tuần này', 'Chiến lược quản lý vốn', 'Hướng dẫn xác minh ví on-chain', 'Cập nhật chính sách hoàn phí OKX', 'Top sai lầm khi trade futures', 'Phí qua đêm forex là gì', 'Mời bạn bè nhận thưởng'][i];
    return { id: 401 + i, title: t + ' (demo)', slug: ascii(t).replace(/[^a-z0-9]+/g, '-'), excerpt: 'Bài viết demo.', content: '<p>Nội dung demo.</p>', category_id: c.id, is_published: i % 4 !== 3, author_name: 'Demo Editor', thumbnail: null, created_at: ago(ri(1, 200)) }; });
  db.academy_categories = ['Nhập môn', 'Phân tích kỹ thuật', 'Quản lý vốn', 'Crypto'].map((n, i) => ({ id: 21 + i, name: ['Getting started', 'Technical analysis', 'Risk management', 'Crypto'][i], name_vi: n, slug: ascii(n).replace(/[^a-z0-9]+/g, '-'), description: null, description_vi: null, order: i, is_active: true }));
  db.courses = Array.from({ length: 7 }, (_, i) => ({ id: 501 + i, title: ['Forex 101', 'Reading candlesticks', 'Position sizing', 'Crypto futures basics', 'Support & resistance', 'Trading psychology', 'Using the rebate app'][i], title_vi: ['Forex nhập môn', 'Đọc nến Nhật', 'Tính khối lượng lệnh', 'Futures crypto cơ bản', 'Hỗ trợ & kháng cự', 'Tâm lý giao dịch', 'Dùng app hoàn phí'][i], slug: 'course-' + (i + 1), category_id: 21 + (i % 4), level: pick(['beginner', 'intermediate', 'advanced']), status: i === 6 ? 'coming_soon' : i === 5 ? 'draft' : 'published', access: i % 3 === 0 ? 'members' : 'public', locale: 'vi', order: i, duration_minutes: ri(20, 180), lessons: ri(3, 12), quizzes: ri(0, 3), created_at: ago(ri(20, 200)) }));
  db.lessons = {}; db.quizzes = {};
  // site CMS
  db.site_exchanges = offered.map((e, i) => ({ id: 601 + i, exchange_id: e.id, name: e.name, market: e.broker_type, rebate_title: e.broker_type === 'forex' ? `Hoàn đến ${ri(50, 95)}% spread` : `Hoàn ${ri(20, 50)}% phí`, rebate_max: e.broker_type === 'forex' ? `$${ri(5, 16)}/lot` : `${ri(30, 60)}%`, payment: e.broker_type === 'forex' ? 'Hằng ngày' : 'Thứ Hai hằng tuần', rate_cells: ri(2, 8), videos: ri(0, 4), status: e.status === 'active' ? 'published' : 'draft', slug: ascii(e.name).replace(/[^a-z0-9]+/g, '-'), app_link: true, updated_at: ago(ri(1, 60)) }));
  db.site_videos = Array.from({ length: 12 }, (_, i) => ({ id: 701 + i, exchange: pick(VENUES_ON), youtube: 'https://www.youtube.com/watch?v=demo' + hex(5), region: pick(['vn', 'global']), title: pick(['Hướng dẫn mở tài khoản', 'Cách lấy UID', 'Cách nạp tiền', 'Rút tiền về ví']) + ' (demo)', order: i, status: i % 5 === 4 ? 'draft' : 'published' }));
  db.site_account_types = Array.from({ length: 12 }, (_, i) => { const ex = pick(FOREX_ON); return { id: 801 + i, name: pick(['Standard', 'Pro', 'Raw Spread', 'Zero', 'ECN', 'Cent']), exchange: ex, min_deposit: pick(['$10', '$100', '$200', '$500']), spread: pick(['từ 0.0', 'từ 0.2', 'từ 1.0']), leverage: pick(['1:2000', '1:1000', '1:500', 'Không giới hạn']), rebate: `$${ri(2, 12)}/lot`, rebate_cap: `$${ri(8, 16)}/lot`, status: i % 6 === 5 ? 'draft' : 'published' }; });
  db.site_bonuses = Array.from({ length: 8 }, (_, i) => ({ id: 901 + i, title: pick(['Bonus nạp 100%', 'Thưởng 30$ không cần nạp', 'Hoàn tiền thua lỗ', 'Lucky draw tháng']) + ' (demo)', exchange: pick(VENUES_ON), start: ago(ri(1, 30)), end: new Date(NOW + ri(5, 60) * DAY).toISOString(), visible: i % 4 !== 3, home: i < 3, status: i % 4 === 3 ? 'draft' : 'published', body: '' }));
  db.site_reviews = Array.from({ length: 22 }, (_, i) => ({ id: 1001 + i, author: `Demo ${pick(LAST)} ${pick(FIRST)}`, exchange: pick(VENUES_ON), body: pick(['Hoàn phí về đều mỗi tuần, hỗ trợ nhanh.', 'Rút tiền hơi chậm lúc đầu nhưng ổn.', 'App dễ dùng, giao diện đẹp.', 'Nên có thêm sàn mới.']), ratings: [ri(3, 5), ri(3, 5), ri(3, 5), ri(3, 5)], verified: rnd() < 0.5, status: i < 5 ? 'pending' : wpick([['published', 8], ['rejected', 2]]), created_at: ago(ri(0, 60)) }));
  db.site_categories = ['Kiến thức', 'Sàn forex', 'Sàn crypto', 'Khuyến mãi', 'Công cụ', 'Tin tức'].map((n, i) => ({ id: 1101 + i, locale: 'vi', name: n, slug: ascii(n).replace(/[^a-z0-9]+/g, '-'), posts: ri(2, 40), order: i }));
  db.site_posts = Array.from({ length: 14 }, (_, i) => ({ id: 1201 + i, locale: i % 3 === 2 ? 'en' : 'vi', title: pick(['Đánh giá sàn Exness 2026', 'Hướng dẫn hoàn phí Vantage', 'Top 5 sàn spread thấp', 'Khuyến mãi tháng 12', 'Cách dùng máy tính khối lượng']) + ' (demo)', category_id: 1101 + (i % 6), status: i % 4 === 3 ? 'draft' : 'published', author: 'Demo Editor', updated_at: ago(ri(0, 90)), translation_of: null }));
  db.site_media = Array.from({ length: 16 }, (_, i) => ({ id: 1301 + i, file: `demo-image-${i + 1}.webp`, alt_vi: `Ảnh demo ${i + 1}`, alt_en: `Demo image ${i + 1}`, source_url: null, size_kb: ri(40, 900), width: 1200, height: 675, created_at: ago(ri(0, 120)) }));
  // marketing + links
  const usedSlugs = new Set(); db.short_links = Array.from({ length: 18 }, (_, i) => { const base = ['exness', 'xm', 'vantage', 'turbo', 'bio-tiktok', 'telegram', 'app', 'exness-ib', 'xm-gold', 'vantage-raw'][i % 10]; const s = usedSlugs.has(base) ? base + '-' + i : base; usedSlugs.add(s); const head = s.split('-')[0]; return { slug: s, target: ['exness', 'xm', 'vantage'].includes(head) ? `https://backcomtrader.vn/vi/broker/${head}?utm_source=go` : `https://backcomtrader.vn/vi/${head === 'turbo' ? 'exness-turbo' : head === 'app' ? 'app' : 'lien-he'}?utm_source=go`, code: 302, active: i % 9 !== 8, clicks: ri(20, 4000), prev: ri(20, 4000), uniques: ri(10, 2500), attributed: ri(5, 1500), top_source: pick(['post', 'bio', 'broker', 'telegram', 'home']), total: ri(500, 40000), created_at: ago(ri(10, 300)) }; });
  db.bio = ['tiktok-main', 'tiktok-forex', 'instagram', 'youtube'].map((s, i) => ({ slug: s, channel: ['TikTok BackComTrader', 'TikTok Forex Tips', 'Instagram', 'YouTube'][i], url: `https://www.tiktok.com/@demo_${s}`, views: ri(1000, 30000), uniques: ri(500, 15000), clicks: ri(100, 5000), ref_clicks: ri(50, 2000), top_button: pick(['Mở tài khoản Exness', 'Nhóm Telegram', 'App hoàn phí']), active: i !== 3 }));
  db.segments = [['Tất cả khách', 'system', 0], ['Khách mới 30 ngày', 'system', 0], ['Có số dư > 10 USDT', 'dynamic', 2], ['Trader Exness', 'dynamic', 1], ['Danh sách VIP', 'static', 0], ['Ngủ đông 60 ngày', 'dynamic', 1]].map(([n, k, r], i) => ({ id: 1401 + i, name: n, kind: k, rules_count: r, count: ri(20, 140), updated_at: ago(ri(0, 30)) }));
  db.documents = ['Báo cáo tuần', 'Chào mừng #1', 'Chào mừng #2', 'Lịch kinh tế', 'Hoàn phí đầu tiên', 'Tiền chờ rút'].map((n, i) => ({ id: 1501 + i, name: n, kind: 'template', subject: `${n} — BackComTrader`, updated_at: ago(ri(0, 60)), blocks: 6 }));
  db.automations = [['weekly_report', 'Báo cáo tuần', 'periodic'], ['economic_calendar', 'Lịch kinh tế', 'periodic'], ['welcome_1', 'Chào mừng #1', 'behavior'], ['welcome_2', 'Chào mừng #2', 'behavior'], ['welcome_3', 'Chào mừng #3', 'behavior'], ['first_rebate', 'Hoàn phí đầu tiên', 'behavior'], ['pending_withdraw', 'Tiền chờ rút', 'behavior'], ['stuck_connection', 'Kết nối bị kẹt', 'behavior'], ['inactive', 'Lâu không giao dịch', 'behavior'], ['milestone', 'Cột mốc', 'behavior']].map(([k, n, g], i) => ({ key: k, name: n, group: g, d7: ri(0, 200), d30: ri(10, 900), total: ri(100, 9000), errors_30d: ri(0, 4), unsubscribed: ri(0, 30), live: i % 4 !== 3 }));
  db.mk_perf = Array.from({ length: 10 }, (_, i) => ({ kind: pick(['weekly_report', 'welcome_1', 'first_rebate', 'economic_calendar']), period: new Date(NOW - i * 7 * DAY).toISOString().slice(0, 10), name: pick(['Báo cáo tuần', 'Chào mừng #1', 'Hoàn phí đầu tiên', 'Lịch kinh tế']), sent: ri(80, 2000), open_rate: +(0.2 + rnd() * 0.4).toFixed(3), click_rate: +(0.02 + rnd() * 0.12).toFixed(3), bounce_spam: +(rnd() * 0.02).toFixed(3), unsub: ri(0, 12) }));
  db.suppressions = Array.from({ length: 8 }, (_, i) => ({ email: `blocked${i}@demo.invalid`, reason: pick(['ib_partner', 'test', 'invalid', 'other']), created_at: ago(ri(0, 200)) }));
  // settings
  db.settings = settingsDefaults();
  // audit log
  db.audit = [];
  const acts = [['transaction.approve', 'Duyệt lệnh rút #{id}'], ['transaction.reject', 'Từ chối lệnh rút #{id}'], ['user_exchange.approve', 'Duyệt kết nối UID #{id}'], ['settings.update', 'Sửa cài đặt withdraw.limits'], ['user.ban', 'Khoá nick khách #{id}'], ['wallet.adjust', 'Cộng ví khách #{id}'], ['crypto_payout.approve', 'Duyệt đợt hoàn phí #{id}'], ['broadcast.send', 'Gửi email hàng loạt'], ['user.view_as', 'Xem như khách #{id}'], ['auth.login', 'Đăng nhập admin']];
  for (let i = 0; i < 84; i++) { const [a, t] = pick(acts); const id = ri(1000, 9999); db.audit.push({ id: 20001 + i, action: a, summary: t.replace('{id}', id), actor: pick(['root@demo.invalid', 'ops@demo.invalid', 'editor@demo.invalid']), target: a.split('.')[0] + ':' + id, ip: `198.51.100.${ri(1, 254)}`, meta: { demo: true }, created_at: ago(Math.floor(Math.pow(rnd(), 1.5) * 60)) }); }
  db.audit.sort((a, b) => b.created_at.localeCompare(a.created_at));
  db.broadcasts = [{ id: 1, subject: 'Hoàn phí tuần 47 đã về ví (demo)', to: 'all', queued: 128, created_at: ago(3), by: 'root@demo.invalid' }, { id: 2, subject: 'Bảo trì hệ thống 02:00 (demo)', to: 'all', queued: 131, created_at: ago(12), by: 'ops@demo.invalid' }];
  db.jobs = [...(CRYPTO_ON.length ? [['crypto_payout_weekly', 'Tổng kết hoàn phí crypto tuần', 'Thứ Hai 09:00'], ['crypto_payout_late', 'Tổng kết sàn đóng trễ', 'Thứ Hai 10:00']] : []), ['forex_sync', 'Đồng bộ forex', 'mỗi 30 phút'], ['exness_turbo_scan', 'Quét Exness Turbo', 'mỗi giờ'], ['exchange_health', 'Kiểm tra API sàn', 'mỗi phút'], ['mail_weekly_report', 'Email báo cáo tuần', 'Chủ Nhật 20:00'], ['mail_queue', 'Hàng đợi email', 'liên tục'], ['wallet_video_cleanup', 'Xoá video ví hết hạn', 'hằng ngày 03:00'], ...(CRYPTO_ON.length ? [['session_check', 'Kiểm tra phiên Binance', 'mỗi 15 phút']] : []), ['backup_db', 'Sao lưu cơ sở dữ liệu', 'hằng ngày 02:30']].map(([k, n, s], i) => ({ key: k, name: n, schedule: s, next_at: new Date(NOW + ri(1, 600) * 60e3).toISOString(), last_at: ago(0, 2), last_status: i === 4 ? 'failed' : 'ok', runs_24h: ri(1, 1440), fails_24h: i === 4 ? 2 : 0, enabled: i !== 7, running: false }));
  return db;
}
function settingsDefaults() {
  const s = (key, group, label, value, def, desc) => ({ key, group, label, value, default: def, is_default: JSON.stringify(value) === JSON.stringify(def), updated_by: JSON.stringify(value) === JSON.stringify(def) ? null : 'root@demo.invalid', updated_at: JSON.stringify(value) === JSON.stringify(def) ? null : new Date(NOW - 5 * DAY).toISOString(), description: desc });
  return [
    s('withdraw.limits', 'withdraw', 'Giới hạn rút', { max_pending_per_user: 1, max_per_request: 5000, max_per_24h: 10000, only_connected_uid: true }, { max_pending_per_user: 1, max_per_request: 2000, max_per_24h: 5000, only_connected_uid: true }, 'Số lệnh chờ tối đa mỗi khách, số tiền tối đa mỗi lệnh và trong 24 giờ (chờ + đã duyệt).'),
    s('withdraw.audit', 'withdraw', 'Kiểm toán bắt buộc', { enabled: true, from_amount: 1000, from_risk_score: 60 }, { enabled: false, from_amount: 1000, from_risk_score: 60 }, 'Từ số tiền hoặc điểm rủi ro này, chỉ được duyệt ở trang kiểm toán.'),
    s('withdraw.review', 'withdraw', 'Duyệt ví on-chain', { max_video_mb: 50, max_seconds: 120, retention_days: 30 }, { max_video_mb: 50, max_seconds: 120, retention_days: 30 }, 'Giới hạn video và số ngày lưu.'),
    s('withdraw.networks', 'withdraw', 'Mạng rút', NETS.map(([code, label]) => ({ code, label, enabled: code !== 'ERC20', min: code === 'ERC20' ? 50 : 10, fee: code === 'ERC20' ? 3 : 1 })), [], 'Mạng, phí và mức rút tối thiểu (phí < tối thiểu).'),
    s('crypto.payout', 'crypto', 'Chế độ chi trả theo sàn', { monday_time: '09:00', modes: { Binance: 'approve', OKX: 'approve', Bybit: 'approve', Bitget: 'approve', MEXC: 'approve', BingX: 'auto', KuCoin: 'import' } }, { monday_time: '09:00', modes: {} }, 'approve = duyệt rồi cộng ví · auto = sàn tự hoàn, chỉ ghi · import = nhập tay.'),
    s('rewards.checkin', 'rewards', 'Điểm danh', { max_streak: 7, points: [5, 5, 10, 10, 15, 15, 30] }, { max_streak: 7, points: [5, 5, 10, 10, 15, 15, 30] }, 'Chuỗi tối đa và điểm mỗi ngày.'),
    s('rewards.referral', 'rewards', 'Thưởng giới thiệu', { reward_per_million: 10, max_volume_millions: 100, min_volume_usd: 1000 }, { reward_per_million: 10, max_volume_millions: 100, min_volume_usd: 1000 }, 'USDT mỗi 1 triệu volume của người được giới thiệu.'),
    s('rewards.telegram', 'rewards', 'Thưởng hoạt động Telegram', { normal: 1, top: 5 }, { normal: 1, top: 5 }, ''),
    s('telegram.routing', 'telegram', 'Định tuyến Telegram', { main_chat: '-100demo', community_group: '-100demo2', topics: { new_users: 2, connections: 3, payouts: 4, consult: 5, tickets: 6 } }, { main_chat: '', community_group: '', topics: {} }, 'Nhóm và topic nhận thông báo.'),
    s('system.alerts', 'system', 'Ngưỡng cảnh báo', { cpu_warn: 70, cpu_error: 90, ram_warn: 75, ram_error: 90, disk_warn: 80, disk_error: 92, db_slow_ms: 200 }, { cpu_warn: 70, cpu_error: 90, ram_warn: 75, ram_error: 90, disk_warn: 80, disk_error: 92, db_slow_ms: 200 }, 'Phần trăm CPU / RAM / đĩa và độ trễ DB.'),
    s('general', 'general', 'Thông tin chung', { app_name: 'BackComTrader', default_locale: 'vi', mail_from_name: 'BackComTrader', mail_from: 'no-reply@demo.invalid' }, { app_name: 'BackComTrader', default_locale: 'vi', mail_from_name: 'BackComTrader', mail_from: '' }, ''),
  ].filter((x) => x.group !== 'crypto' || CRYPTO_ON.length); // crypto payout modes only while a crypto venue is offered
}

// ------------------------------------------------------------------------------------------------ persistence
let DB;
// v2: demo data follows the supported-brokers switch (older saved demo DBs still listed every venue)
const DB_KEY = 'ad_demo_db_v2:' + (W.BC_SUPPORTED || []).join(',');
function load() {
  if (DB) return DB;
  const saved = ss.get(DB_KEY);
  if (saved) { try { DB = JSON.parse(saved); DB.adjust_requests = new Set(DB.adjust_requests || []); return DB; } catch (e) {} }
  DB = build();
  return DB;
}
let saveT;
function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { ss.set(DB_KEY, JSON.stringify({ ...DB, adjust_requests: [...DB.adjust_requests] })); } catch (e) {} }, 200); }
W.__adDemoReset = () => { ss.del(DB_KEY); DB = null; };

// ------------------------------------------------------------------------------------------------ helpers
const ok = (data, message = 'ok') => ({ status: 200, data, message });
const fail = (status, message, errors) => ({ status, message, errors });
const userLite = (u) => (u ? { id: u.id, uid: u.uid, name: u.name, email: u.email, first_name: u.first_name, last_name: u.last_name, tier: u.tier, status: u.status, country: u.country } : null);
const U = (id) => DB.users.find((u) => u.id === +id);
const EX = (id) => DB.exchanges.find((e) => e.id === +id);
const exLite = (e) => (e ? { id: e.id, name: e.name, broker_type: e.broker_type, logo: null } : null);
function audit(action, summary, target) { DB.audit.unshift({ id: (DB.audit[0] ? DB.audit[0].id : 20000) + 1, action, summary, actor: 'root@demo.invalid', target, ip: '198.51.100.7', meta: { demo: true }, created_at: new Date().toISOString() }); }
function paginate(rows, q, key, extra = {}) {
  const per = Math.max(1, Math.min(1000, +q.per_page || 15)); const page = Math.max(1, +q.page || 1);
  const total = rows.length; const last = Math.max(1, Math.ceil(total / per));
  return ok({ [key]: rows.slice((page - 1) * per, page * per), pagination: { current_page: Math.min(page, last), last_page: last, total, per_page: per }, ...extra });
}
function sortRows(rows, q, def = 'created_at') {
  const k = q.sort_by || def; const d = (q.sort_direction || q.sort_order || 'desc') === 'asc' ? 1 : -1;
  return rows.slice().sort((a, b) => { const x = a[k] ?? a[k + '_cents'], y = b[k] ?? b[k + '_cents']; return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), undefined, { numeric: true })) * d; });
}
const textHit = (row, s, fields) => { if (!s) return true; const n = String(s).toLowerCase(); return fields.some((f) => String(typeof f === 'function' ? f(row) : row[f] ?? '').toLowerCase().includes(n)); };
const inRange = (iso, from, to) => (!from || iso >= from) && (!to || iso <= to + 'T23:59:59');
const sum = (rows, k) => rows.reduce((a, r) => a + (+r[k] || 0), 0);
const dayKey = (iso) => new Date(new Date(iso).getTime() + 7 * 3600e3).toISOString().slice(0, 10);
const withUser = (r) => ({ ...r, user: userLite(U(r.user_id)) });
const txOut = (t) => ({ ...t, user: userLite(U(t.user_id)), username: U(t.user_id) ? U(t.user_id).name : null, email: U(t.user_id) ? U(t.user_id).email : null, exchange: t.exchange_id ? exLite(EX(t.exchange_id)) : null, amount: (t.amount_cents / 100).toFixed(2) });

// ------------------------------------------------------------------------------------------------ routes
const routes = [];
const on = (method, pattern, fn) => { const keys = []; const re = new RegExp('^' + pattern.replace(/\{(\w+)\}/g, (m, k) => { keys.push(k); return '([^/]+)'; }) + '$'); routes.push({ method, re, keys, fn }); };

// auth (demo admin) — ?role=editor|user previews the gate
on('GET', '/api/auth/me', () => {
  const q = new URLSearchParams(location.search); const r = q.get('role'); if (r) ss.set('ad_demo_role', r);
  const role = ss.get('ad_demo_role') || 'admin';
  if (role === 'guest') return fail(401, 'unauthenticated');
  return ok({ user: { id: 1001, uid: 'BCT0000001', name: role === 'editor' ? 'Demo Biên Tập' : 'Demo Root Admin', first_name: 'Demo', last_name: role === 'editor' ? 'Editor' : 'Admin', email: role === 'editor' ? 'editor@demo.invalid' : 'root@demo.invalid', role, is_root: role === 'admin', status: 'active', locale: 'vi', email_verified_at: new Date(NOW - 300 * DAY).toISOString() } });
});
on('POST', '/api/auth/logout', () => ok(null, 'logged_out'));
on('GET', '/api/admin/me', () => { const role = ss.get('ad_demo_role') || 'admin'; if (!['admin', 'staff', 'editor'].includes(role)) return fail(403, 'forbidden'); return ok({ role, root: role === 'admin', permissions: role === 'admin' ? ['*'] : role === 'editor' ? ['posts.write'] : ['users.read', 'links.decide'] }); });

// notifications + nav counts
on('GET', '/api/admin/notifications', () => {
  const pw = DB.transactions.filter((t) => t.type === 'withdraw' && t.status === 'pending');
  const pc = DB.user_exchanges.filter((x) => x.status === 'pending').length; const pf = DB.forex.filter((x) => x.status === 'pending').length;
  const pb = DB.crypto_payouts.filter((b) => b.status === 'pending').length; const wr = DB.wallet_reviews.filter((x) => x.status === 'pending').length;
  const tk = DB.tickets.filter((x) => x.status === 'open').length; const cl = DB.consult.filter((x) => x.status === 'new').length + DB.fb_leads.filter((x) => x.status === 'new').length;
  const items = [];
  if (pw.length) items.push({ title: `${pw.length} lệnh rút chờ duyệt`, text: `${(sum(pw, 'amount_cents') / -100).toLocaleString('en-US', { minimumFractionDigits: 2 })} USDT`, href: '/admin/requests', icon: 'banknotes', tone: 'warn' });
  if (pb) items.push({ title: `${pb} đợt hoàn phí crypto chờ duyệt`, text: 'Duyệt & cộng ví (cần mã root)', href: '/admin/crypto-payouts', icon: 'coins' });
  if (pc + pf) items.push({ title: `${pc + pf} kết nối sàn chờ duyệt`, text: cryptoOn() ? `${pc} crypto · ${pf} forex` : `${pf} forex`, href: cryptoOn() ? '/admin/user-exchanges' : '/admin/user-forex-exchanges', icon: 'link', tone: 'info' });
  if (wr) items.push({ title: `${wr} ví chờ duyệt video`, text: 'Duyệt Ví On-Chain', href: '/admin/wallet-reviews', icon: 'shieldCheck' });
  if (tk) items.push({ title: `${tk} ticket chờ trả lời`, text: 'Ticket Hỗ Trợ', href: '/admin/tickets', icon: 'lifebuoy', tone: 'info' });
  if (cl) items.push({ title: `${cl} lead mới`, text: 'Hộp Thư Lead', href: '/admin/leads', icon: 'inbox' });
  items.push({ title: '1 job lỗi trong 24 giờ', text: 'exchange_health', href: '/admin/system', icon: 'alert', tone: 'err' });
  return ok({ items, counts: { '/admin/requests': pw.length, '/admin/wallet-reviews': wr, '/admin/tickets': tk, '/admin/leads': cl, '/admin/crypto-payouts': pb } });
});

// dashboard
on('GET', '/api/admin/dashboard/home', () => {
  const tx = DB.transactions; const today = dayKey(new Date().toISOString()); const yday = dayKey(new Date(NOW - DAY).toISOString());
  const onDay = (t, d) => dayKey(t.created_at) === d;
  const cb = (d) => tx.filter((t) => t.type === 'cashback' && onDay(t, d));
  const paid = (d) => tx.filter((t) => t.type === 'withdraw' && ['approved', 'completed'].includes(t.status) && onDay(t, d));
  const pw = tx.filter((t) => t.type === 'withdraw' && t.status === 'pending');
  const flow = Array.from({ length: 30 }, (_, i) => { const d = dayKey(new Date(NOW - (29 - i) * DAY).toISOString()); return { date: d, in_cents: sum(tx.filter((t) => t.amount_cents > 0 && onDay(t, d)), 'amount_cents'), out_cents: -sum(tx.filter((t) => t.type === 'withdraw' && t.status !== 'rejected' && onDay(t, d)), 'amount_cents') }; });
  const last30 = tx.filter((t) => t.type === 'cashback' && t.created_at > new Date(NOW - 30 * DAY).toISOString());
  const byEx = {}; for (const t of last30) { const e = EX(t.exchange_id).name; byEx[e] = byEx[e] || { exchange: e, cashback_cents: 0, users: new Set() }; byEx[e].cashback_cents += t.amount_cents; byEx[e].users.add(t.user_id); }
  const recent = [
    ...DB.users.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 4).map((u) => ({ kind: 'new_user', text: `${u.name} đăng ký`, sub: u.email, at: u.created_at, href: '/admin/users?q=' + encodeURIComponent(u.email) })),
    ...tx.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5).map((t) => ({ kind: 'transaction', text: `${t.type} ${(t.amount_cents / 100).toFixed(2)} USDT`, sub: U(t.user_id).name, at: t.created_at, href: '/admin/transactions', type: t.type, amount_cents: t.amount_cents })),
    ...DB.user_exchanges.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 3).map((x) => ({ kind: 'connection', text: `${EX(x.exchange_id).name} UID ${x.uid}`, sub: U(x.user_id).name, at: x.created_at, href: '/admin/user-exchanges' })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 9);
  const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(NOW); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - (11 - i)); const k = d.toISOString().slice(0, 7); const rows = tx.filter((t) => t.type === 'cashback' && t.created_at.slice(0, 7) === k); return { month: k, volume: sum(rows, 'volume'), cashback_cents: sum(rows, 'amount_cents') }; });
  const newU = (d) => DB.users.filter((u) => dayKey(u.created_at) === d).length;
  const conns = (d) => DB.user_exchanges.filter((x) => dayKey(x.created_at) === d).length + DB.forex.filter((x) => dayKey(x.created_at) === d).length;
  const oldest = (rows) => rows.reduce((m, r) => (!m || r.created_at < m ? r.created_at : m), null);
  const pcx = DB.user_exchanges.filter((x) => x.status === 'pending'); const pfx = DB.forex.filter((x) => x.status === 'pending'); const pbat = DB.crypto_payouts.filter((b) => b.status === 'pending');
  return ok({
    pending: { withdrawals: { count: pw.length, total_cents: -sum(pw, 'amount_cents'), oldest_at: oldest(pw), href: '/admin/requests' }, crypto_batches: { count: pbat.length, total_cents: sum(pbat, 'backcom_cents'), exchanges: pbat.map((b) => b.exchange), href: '/admin/crypto-payouts' }, crypto_connections: { count: pcx.length, oldest_at: oldest(pcx), href: '/admin/user-exchanges' }, forex_connections: { count: pfx.length, oldest_at: oldest(pfx), href: '/admin/user-forex-exchanges' }, failed_jobs_24h: DB.jobs.reduce((a, j) => a + j.fails_24h, 0) },
    today: { cashback: { value_cents: sum(cb(today), 'amount_cents'), prev_cents: sum(cb(yday), 'amount_cents'), count: cb(today).length }, paid_out: { value_cents: -sum(paid(today), 'amount_cents'), prev_cents: -sum(paid(yday), 'amount_cents'), requests: tx.filter((t) => t.type === 'withdraw' && onDay(t, today)).length }, new_users: { value: newU(today), prev: newU(yday), logged_in: DB.users.filter((u) => u.last_login_at && dayKey(u.last_login_at) === today).length }, new_connections: { value: conns(today), prev: conns(yday) } },
    flow_30d: flow, by_exchange: Object.values(byEx).map((x) => ({ exchange: x.exchange, cashback_cents: x.cashback_cents, users: x.users.size })).sort((a, b) => b.cashback_cents - a.cashback_cents),
    recent, lifetime: { customers: DB.users.length, active_connections: DB.user_exchanges.filter((x) => x.status === 'approved').length + DB.forex.filter((x) => x.status === 'approved').length, total_volume: sum(DB.users, 'trading_volume'), total_cashback_cents: sum(DB.users, 'total_backcom_cashback_amount_cents') + sum(DB.users, 'total_exchange_cashback_amount_cents'), backcom_paid_cents: sum(DB.users, 'total_backcom_cashback_amount_cents'), exchange_rebated_cents: sum(DB.users, 'total_exchange_cashback_amount_cents'), cached_at: new Date().toISOString() },
    monthly: months,
  });
});
on('GET', '/api/admin/dashboard/forex', () => {
  const brokers = FOREX_ON.map((n) => ({ name: n, rebate_cents: ri(20000, 900000), lots: ri(80, 2400), trades: ri(300, 9000), per_lot: ri(200, 1200), peak_accounts: ri(3, 60), last_sync: ago(0, 2) }));
  const series = Array.from({ length: 30 }, (_, i) => { const by = {}; brokers.forEach((b) => { by[b.name] = Math.round(b.rebate_cents / 30 * (0.4 + rnd() * 1.2)); }); return { date: dayKey(new Date(NOW - (29 - i) * DAY).toISOString()), by }; });
  return ok({ totals: { rebate_cents: sum(brokers, 'rebate_cents'), rebate_delta: 12.4, lots: sum(brokers, 'lots'), lots_delta: -3.1, connections: DB.forex.filter((x) => x.status === 'approved').length, pending: DB.forex.filter((x) => x.status === 'pending').length, linked_share: 0.62 }, series, brokers, top: DB.users.slice(5, 11).map((u) => ({ name: u.name, email: u.email, lots: ri(20, 400), rebate_cents: ri(5000, 90000) })) });
});
on('GET', '/api/admin/analytics/ga', ({ q }) => (q.part === 'week'
  ? ok({ users: 4821, sessions: 7302, new_users: 3110, sources: [['google / organic', 2810], ['direct', 1490], ['facebook / social', 820], ['tiktok / bio', 610], ['telegram', 380]].map(([s, n]) => ({ source: s, sessions: n })), countries: [['VN', 4100], ['TH', 160], ['US', 140], ['SG', 90]].map(([c, n]) => ({ country: c, users: n })) })
  : ok({ active_users: ri(18, 64), per_minute: Array.from({ length: 30 }, () => ri(0, 9)), countries: [['VN', ri(14, 40)], ['TH', ri(0, 4)], ['US', ri(0, 3)]].map(([c, n]) => ({ country: c, users: n })) })));
on('GET', '/api/admin/system', ({ q }) => (q.light ? ok({ status: { ok: 12, warn: 1, err: 1 }, ram_pct: 61, disk_pct: 48, load: 0.62, queue: 3, errors_24h: 2, pending: 18, sessions_disconnected: 1 }) : ok({
  server: { disk_pct: 48, disk_free_gb: 41, uptime_s: 1834200, node: 'v24.15.0', build: '2026.12.02-demo' }, db: { ok: true, ms: 3, engine: 'SQLite (node:sqlite) · SELECT 1' }, redis: { configured: false }, queue: { waiting: 3, stuck: 0, failed_last: { job: 'exchange_health', at: ago(0, 3), error: 'Exness report fetch timeout (demo)' } },
  exchanges: CRYPTO_ON.map((n) => { const e = DB.exchanges.find((x) => x.name === n); const last = DB.crypto_payouts.find((b) => b.exchange === n); return { name: n, status: e.status, api: e.api_health, daily: e.name !== 'KuCoin', mode: e.payout_mode, last_batch: last ? { status: last.status, period: last.period_end } : null, users: DB.user_exchanges.filter((x) => x.exchange_id === e.id && x.status === 'approved').length }; }),
  forex: FOREX_ON.map((n, i) => ({ name: n, configured: i < 5, check: i < 5 ? (i === 3 ? 'warn' : 'ok') : 'unsupported', last_sync: i < 5 ? ago(0, 1) : null })),
  sessions: CRYPTO_ON.includes('Binance') ? [{ exchange: 'Binance', state: 'expired', logged_in_at: ago(9), last_ok_at: ago(1), expires_at: ago(0, 1), last_error: 'Session expired (demo)' }] : [],
})));
on('GET', '/api/admin/system/live', () => ok({ cpu: ri(8, 46), cores: 4, load: +(rnd() * 1.4).toFixed(2), ram_pct: ri(55, 68), ram_app_mb: ri(180, 260), net_in: ri(20, 900) * 1024, net_out: ri(20, 600) * 1024, db_ms: ri(1, 9), queue: { waiting: ri(0, 6), stuck: 0, disk_pct: 48 }, at: new Date().toISOString() }));
on('GET', '/api/admin/system/history', ({ q }) => { const n = 60; return ok({ range: q.range || '1h', points: Array.from({ length: n }, (_, i) => ({ t: new Date(NOW - (n - i) * 60e3).toISOString(), cpu: ri(5, 50), ram: ri(55, 70), db_ms: ri(1, 12) })) }); });
on('GET', '/api/admin/system/jobs', () => ok({ jobs: DB.jobs, logs: Array.from({ length: 40 }, (_, i) => ({ at: new Date(NOW - i * 97e3).toISOString(), level: i % 13 === 3 ? 'error' : i % 7 === 2 ? 'warn' : 'info', job: pick(DB.jobs).key, msg: i % 13 === 3 ? 'Exness report fetch timeout after 10000 ms (demo)' : i % 7 === 2 ? 'Retrying in 30 s (demo)' : pick(['done in 1.2 s', 'synced 42 accounts', 'queue empty', 'built batch 0 rows']) })) }));
on('POST', '/api/admin/system/jobs', ({ b }) => { const j = DB.jobs.find((x) => x.key === b.key); if (!j) return fail(404, 'not_found'); if (b.action === 'enable') j.enabled = true; if (b.action === 'disable') j.enabled = false; if (b.action === 'run') { j.last_at = new Date().toISOString(); j.runs_24h++; j.last_status = 'ok'; } audit('system.job.' + b.action, `${b.action} ${j.key}`, 'job:' + j.key); save(); return ok(j); });

// users
const userRow = (u) => ({ ...u, wallet_balance: (u.wallet_balance_cents / 100).toFixed(2) });
on('GET', '/api/admin/users', ({ q }) => {
  let rows = DB.users.filter((u) => u.status !== 'deleted');
  const s = q.email || q.name || q.search; if (s) rows = rows.filter((u) => textHit(u, s, q.name ? ['name'] : ['email', 'name', 'uid']));
  if (q.status) rows = rows.filter((u) => u.status === q.status);
  if (q.tier) rows = rows.filter((u) => (q.tier === 'vip' ? u.tier !== 'basic' : u.tier === q.tier));
  const seg = q.segment; const d7 = new Date(NOW - 7 * DAY).toISOString(); const d30 = new Date(NOW - 30 * DAY).toISOString();
  if (seg === 'new7') rows = rows.filter((u) => u.created_at > d7); if (seg === 'unverified') rows = rows.filter((u) => !u.email_verified_at); if (seg === 'no_exchange') rows = rows.filter((u) => !u.exchanges_count && !u.forex_connections);
  if (seg === 'has_cashback') rows = rows.filter((u) => u.total_backcom_cashback_amount_cents > 0); if (seg === 'has_balance') rows = rows.filter((u) => u.wallet_balance_cents > 0); if (seg === 'dormant') rows = rows.filter((u) => !u.last_login_at || u.last_login_at < d30);
  if (q.country) rows = rows.filter((u) => u.country === q.country);
  return paginate(sortRows(rows, q), q, 'users', { matched: rows.length });
});
on('GET', '/api/admin/users/select', ({ q }) => ok({ users: DB.users.filter((u) => textHit(u, q.search, ['email', 'name', 'uid'])).slice(0, +q.limit || 10).map(userLite) }));
on('GET', '/api/admin/users/overview', () => {
  const us = DB.users; const d7 = new Date(NOW - 7 * DAY).toISOString(), d30 = new Date(NOW - 30 * DAY).toISOString();
  const spark = Array.from({ length: 30 }, (_, i) => { const d = dayKey(new Date(NOW - (29 - i) * DAY).toISOString()); return us.filter((u) => dayKey(u.created_at) === d).length; });
  const ctry = {}; us.forEach((u) => { ctry[u.country] = (ctry[u.country] || 0) + 1; });
  const verified = us.filter((u) => u.email_verified_at).length; const ver = (u) => !!u.email_verified_at; const conn = us.filter((u) => ver(u) && (u.exchanges_count || u.forex_connections)).length; const appr = us.filter((u) => ver(u) && u.approved_exchanges_count).length; const cbk = us.filter((u) => ver(u) && u.approved_exchanges_count && u.total_backcom_cashback_amount_cents > 0).length;
  const bal = us.filter((u) => u.wallet_balance_cents > 0);
  return ok({ total: us.length, vip: us.filter((u) => u.tier !== 'basic').length, signups_30d: spark, new_7d: us.filter((u) => u.created_at > d7).length, new_30d: us.filter((u) => u.created_at > d30).length, active_7d: us.filter((u) => u.last_login_at && u.last_login_at > d7).length, dormant_30d: us.filter((u) => !u.last_login_at || u.last_login_at < d30).length,
    wallet_total_cents: sum(us, 'wallet_balance_cents'), with_balance: bal.length, top_wallet_cents: Math.max(0, ...us.map((u) => u.wallet_balance_cents)), verified, twofa: us.filter((u) => u.two_factor_enabled).length, telegram: us.filter((u) => u.telegram_username).length,
    funnel: [{ key: 'all', label: 'Đăng ký', count: us.length }, { key: 'verified', label: 'Xác minh email', count: verified }, { key: 'connected', label: 'Kết nối sàn', count: conn }, { key: 'approved', label: 'Được duyệt', count: appr }, { key: 'has_cashback', label: 'Có cashback', count: cbk }],
    quick: { new7: us.filter((u) => u.created_at > d7).length, unverified: us.length - verified, no_exchange: us.length - conn },
    countries: Object.entries(ctry).map(([code, count]) => ({ code, count })).sort((a, b) => b.count - a.count), top: us.slice().sort((a, b) => b.total_backcom_cashback_amount_cents - a.total_backcom_cashback_amount_cents).slice(0, 5).map((u) => ({ id: u.id, name: u.name, email: u.email, cashback_cents: u.total_backcom_cashback_amount_cents })) });
});
on('GET', '/api/admin/users/{id}', ({ p }) => { const u = U(p.id); return u ? ok(userRow(u)) : fail(404, 'not_found'); });
on('PUT', '/api/admin/users/{id}', ({ p, b }) => {
  const u = U(p.id); if (!u) return fail(404, 'not_found');
  const e = {};
  if (b.first_name && b.first_name.length > 100) e.first_name = ['First name may not be greater than 100 characters.'];
  if (b.tier && !['basic', 'vip1', 'vip2', 'vip3'].includes(b.tier)) e.tier = ['Tier must be one of: basic, vip1, vip2, vip3'];
  if (b.status && !['active', 'inactive', 'suspended'].includes(b.status)) e.status = ['Status must be one of: active, inactive, suspended'];
  if (b.phone && String(b.phone).length > 20) e.phone = ['Phone may not be greater than 20 characters.'];
  if (b.facebook && !/^https?:\/\//.test(b.facebook)) e.facebook = ['Facebook must be a valid URL.'];
  if (Object.keys(e).length) return fail(422, 'validation_failed', e);
  Object.assign(u, b, { name: [b.first_name || u.first_name, b.last_name || u.last_name].join(' ').trim() || u.name, updated_at: new Date().toISOString() });
  audit('user.update', `Sửa hồ sơ khách #${u.id}`, 'user:' + u.id); save(); return ok(userRow(u), 'User updated successfully');
});
on('GET', '/api/admin/users/{id}/attribution', ({ p }) => { const u = U(p.id); return ok(u.created_at < '2026-10-27' ? { method: u.signup.method, landing: null, first: null, last: null, unknown: true } : u.signup); });
on('GET', '/api/admin/users/{id}/ban', ({ p }) => { const u = U(p.id); return ok({ ban: u.ban, history: u.ban_history }); });
on('POST', '/api/admin/users/{id}/ban', ({ p, b }) => {
  const u = U(p.id); if (b.action === 'ban' && (!b.reason || b.reason.trim().length < 3)) return fail(422, 'validation_failed', { reason: ['Lý do tối thiểu 3 ký tự'] });
  if (b.action === 'ban') { u.ban = { reason: b.reason, at: new Date().toISOString(), by: 'root@demo.invalid' }; u.status = 'suspended'; } else { u.ban = null; u.status = 'active'; }
  u.ban_history.unshift({ action: b.action, reason: b.reason || '', note: b.note || '', by: 'root@demo.invalid', at: new Date().toISOString() });
  audit('user.' + b.action, `${b.action === 'ban' ? 'Khoá' : 'Mở khoá'} nick khách #${u.id}`, 'user:' + u.id); save(); return ok(userRow(u));
});
on('POST', '/api/admin/users/{id}/email', ({ p, b }) => { const u = U(p.id); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email || '')) return fail(422, 'validation_failed', { email: ['Email không hợp lệ'] }); if (b.email === u.email) return fail(422, 'validation_failed', { email: ['Email mới phải khác email hiện tại'] }); if (!b.reason || b.reason.length < 3) return fail(422, 'validation_failed', { reason: ['Lý do tối thiểu 3 ký tự'] }); u.email = b.email; audit('user.email_change', `Đổi email khách #${u.id}`, 'user:' + u.id); save(); return ok(userRow(u)); });
on('POST', '/api/admin/users/{id}/view-as', ({ p }) => { audit('user.view_as', `Xem như khách #${p.id}`, 'user:' + p.id); save(); return ok({ token: 'demo-view-as-' + p.id, url: '/vi/app/dashboard?demo=1&view_as=' + p.id, expires_at: new Date(NOW + 30 * 60e3).toISOString() }); });

// wallets
on('GET', '/api/admin/wallets/user/{userId}', ({ p }) => { const w = DB.wallets.find((x) => x.user_id === +p.userId); return w ? ok(w) : fail(404, 'wallet_not_found'); });
on('POST', '/api/admin/wallets', ({ b }) => { let w = DB.wallets.find((x) => x.user_id === +b.user_id); if (!w) { w = { id: 5001 + DB.wallets.length + 100, user_id: +b.user_id, balance_cents: 0, created_at: new Date().toISOString() }; DB.wallets.push(w); DB.user_exchanges.filter((x) => x.user_id === w.user_id).forEach((x) => { x.wallet = { id: w.id, balance_cents: 0 }; }); } save(); return ok(w, 'Wallet created'); });
on('POST', '/api/admin/wallets/{id}/adjust-code', ({ b }) => (!b.amount || !b.note ? fail(422, 'validation_failed', { note: ['Note is required'] }) : ok({ email: 'root@demo.invalid', expires_in: 600, demo_code: DEMO_CODE })));
on('PUT', '/api/admin/wallets/{id}', ({ p, b }) => {
  const w = DB.wallets.find((x) => x.id === +p.id); if (!w) return fail(404, 'not_found');
  if (b.email_code !== DEMO_CODE) return fail(422, 'invalid_code', { email_code: ['Mã không đúng hoặc đã hết hạn (demo: 246810)'] });
  if (DB.adjust_requests.has(b.request_id)) return fail(409, 'already_applied');
  if (!b.note || String(b.note).length > 500) return fail(422, 'validation_failed', { note: ['Note is required (≤500)'] });
  DB.adjust_requests.add(b.request_id);
  const c = Math.round(Math.abs(+b.amount) * 100) * (b.type === 'withdraw' ? -1 : 1);
  if (w.balance_cents + c < 0) return fail(422, 'insufficient_balance', { amount: ['Số dư không đủ để trừ'] });
  w.balance_cents += c; const u = U(w.user_id); u.wallet_balance_cents = w.balance_cents;
  DB.user_exchanges.filter((x) => x.user_id === w.user_id).forEach((x) => { x.wallet = { id: w.id, balance_cents: w.balance_cents }; });
  DB.transactions.push({ id: (DB.seq.tx = (DB.seq.tx || 90000) + 1), user_id: w.user_id, type: 'deposit', status: 'completed', amount_cents: c, user_exchange_id: +b.user_exchange_id || null, note: b.note, detail: 'admin adjust', created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
  audit('wallet.adjust', `${c > 0 ? 'Cộng' : 'Trừ'} ví khách #${w.user_id}: ${(c / 100).toFixed(2)} USDT`, 'wallet:' + w.id); save(); return ok(w, 'Wallet updated');
});

// transactions + payout audit
on('GET', '/api/admin/transactions', ({ q }) => {
  let rows = DB.transactions;
  if (q.type) rows = rows.filter((t) => t.type === q.type); if (q.status) rows = rows.filter((t) => t.status === q.status);
  if (q.network) rows = rows.filter((t) => t.network === q.network); if (q.exchange_id) rows = rows.filter((t) => t.exchange_id === +q.exchange_id);
  if (q.user_id) rows = rows.filter((t) => t.user_id === +q.user_id);
  if (q.username) rows = rows.filter((t) => textHit(U(t.user_id), q.username, ['name', 'email']));
  if (q.address) rows = rows.filter((t) => String(t.whitelist_address || '').toLowerCase().includes(q.address.toLowerCase()));
  if (q.search) rows = rows.filter((t) => textHit(t, q.search, [(r) => U(r.user_id).name, (r) => U(r.user_id).email, 'whitelist_address', 'id']));
  if (q.date_from || q.date_to) rows = rows.filter((t) => inRange(t.created_at, q.date_from, q.date_to));
  const counts = {}; ['pending', 'approved', 'completed', 'rejected'].forEach((s) => { counts[s] = DB.transactions.filter((t) => (!q.type || t.type === q.type) && t.status === s).length; });
  return paginate(sortRows(rows, { ...q, sort_by: q.sort_by === 'amount' ? 'amount_cents' : q.sort_by }).map(txOut), q, 'transactions', { counts });
});
on('GET', '/api/admin/transactions/overview', ({ q }) => {
  const days = { '7d': 7, '30d': 30, '90d': 90, '12m': 365, all: 99999 }[q.range || '30d'] || 30; const from = new Date(NOW - days * DAY).toISOString();
  const rows = DB.transactions.filter((t) => t.created_at >= from && t.status !== 'rejected');
  const by = (type) => rows.filter((t) => t.type === type);
  const ex = {}; by('cashback').forEach((t) => { const e = EX(t.exchange_id); ex[e.id] = ex[e.id] || { id: e.id, name: e.name, cashback_cents: 0, count: 0 }; ex[e.id].cashback_cents += t.amount_cents; ex[e.id].count++; });
  const us = {}; rows.filter((t) => t.amount_cents > 0).forEach((t) => { const u = U(t.user_id); us[u.id] = us[u.id] || { id: u.id, name: u.name, email: u.email, amount_cents: 0 }; us[u.id].amount_cents += t.amount_cents; });
  const n = Math.min(days, 90); const series = Array.from({ length: n }, (_, i) => { const d = dayKey(new Date(NOW - (n - 1 - i) * DAY).toISOString()); const dr = rows.filter((t) => dayKey(t.created_at) === d); return { date: d, in_cents: sum(dr.filter((t) => t.amount_cents > 0), 'amount_cents'), out_cents: -sum(dr.filter((t) => t.type === 'withdraw'), 'amount_cents') }; });
  return ok({ range: q.range || '30d', totals: { cashback_cents: sum(by('cashback'), 'amount_cents'), withdraw_cents: -sum(by('withdraw'), 'amount_cents'), referral_reward_cents: sum(by('referral_reward'), 'amount_cents'), deposit_cents: sum(by('deposit'), 'amount_cents'), counts: { cashback: by('cashback').length, withdraw: by('withdraw').length, referral_reward: by('referral_reward').length, deposit: by('deposit').length } }, top_exchanges: Object.values(ex).sort((a, b) => b.cashback_cents - a.cashback_cents).slice(0, 6), top_users: Object.values(us).sort((a, b) => b.amount_cents - a.amount_cents).slice(0, 6), series });
});
on('PATCH', '/api/admin/transactions/{id}/status', ({ p, b }) => {
  const t = DB.transactions.find((x) => x.id === +p.id); if (!t) return fail(404, 'not_found');
  if (t.status !== 'pending') return fail(422, 'not_pending', { status: ['Chỉ xử lý được giao dịch đang chờ'] });
  if (b.status === 'approved') {
    if (t.type === 'withdraw' && (!b.onchain_transaction_id || b.onchain_transaction_id.length > 255)) return fail(422, 'validation_failed', { onchain_transaction_id: ['Onchain transaction ID is required'] });
    const aud = DB.settings.find((s) => s.key === 'withdraw.audit').value;
    if (t.type === 'withdraw' && aud.enabled && !b.from_audit && (-t.amount_cents >= aud.from_amount * 100 || riskOf(t).score >= aud.from_risk_score)) return fail(403, 'Lệnh này vượt ngưỡng kiểm toán bắt buộc — chỉ duyệt ở trang Kiểm toán.');
    t.status = 'approved'; t.onchain_transaction_id = b.onchain_transaction_id || null; t.note = b.note || t.note;
  } else if (b.status === 'rejected') {
    t.status = 'rejected'; t.note = b.note || null;
    if (t.type === 'withdraw') { const w = DB.wallets.find((x) => x.user_id === t.user_id); if (w) { w.balance_cents += -t.amount_cents; U(t.user_id).wallet_balance_cents = w.balance_cents; } }
  } else return fail(422, 'validation_failed', { status: ['invalid'] });
  t.updated_at = new Date().toISOString();
  audit('transaction.' + (b.status === 'approved' ? 'approve' : 'reject'), `${b.status === 'approved' ? 'Duyệt' : 'Từ chối'} ${t.type} #${t.id}`, 'transaction:' + t.id); save();
  return ok(txOut(t), b.status === 'approved' ? 'Payout approved successfully' : 'Request rejected successfully');
});
on('GET', '/api/admin/transactions/export-monthly-report', ({ q }) => { const rows = DB.transactions.filter((t) => inRange(t.created_at, q.start_date, q.end_date)); const csv = 'id,date,type,status,amount_usdt,user\n' + rows.map((t) => [t.id, t.created_at, t.type, t.status, (t.amount_cents / 100).toFixed(2), U(t.user_id).email].join(',')).join('\n'); return { status: 200, blob: new Blob([csv], { type: 'text/csv' }), data: { rows: rows.length } }; });
function riskOf(t) {
  const u = U(t.user_id); const flags = [];
  const ageD = (NOW - new Date(u.created_at).getTime()) / DAY;
  if (ageD < 14) flags.push({ level: 'high', code: 'new_account', text: `Tài khoản mới ${Math.floor(ageD)} ngày tuổi` });
  if (DB.transactions.some((x) => x.id !== t.id && x.type === 'withdraw' && x.whitelist_address === t.whitelist_address && x.user_id !== t.user_id)) flags.push({ level: 'high', code: 'shared_address', text: 'Ví nhận đã được tài khoản khác dùng' });
  if (!u.email_verified_at) flags.push({ level: 'medium', code: 'email_unverified', text: 'Email chưa xác minh' });
  const prev = DB.transactions.filter((x) => x.user_id === t.user_id && x.type === 'withdraw' && x.id !== t.id && x.status !== 'rejected');
  if (!prev.length) flags.push({ level: 'medium', code: 'first_withdraw', text: 'Lần rút đầu tiên' });
  if (-t.amount_cents > 50000) flags.push({ level: 'medium', code: 'large_amount', text: 'Số tiền lớn (> 500 USDT)' });
  if (!u.two_factor_enabled) flags.push({ level: 'low', code: 'no_2fa', text: 'Chưa bật 2FA' });
  if (u.country !== 'VN') flags.push({ level: 'low', code: 'country', text: `Quốc gia ${u.country}` });
  const score = Math.min(100, flags.reduce((a, f) => a + (f.level === 'high' ? 30 : f.level === 'medium' ? 12 : 4), 0));
  return { score, level: score >= 60 ? 'high' : score >= 25 ? 'medium' : 'low', flags };
}
on('GET', '/api/admin/payout-audit/overview', () => {
  const pw = DB.transactions.filter((t) => t.type === 'withdraw' && t.status === 'pending'); const risks = pw.map(riskOf);
  const paid = DB.transactions.filter((t) => t.type === 'withdraw' && ['approved', 'completed'].includes(t.status));
  const series = Array.from({ length: 30 }, (_, i) => { const d = dayKey(new Date(NOW - (29 - i) * DAY).toISOString()); return -sum(paid.filter((t) => dayKey(t.created_at) === d), 'amount_cents'); });
  const byNet = {}; pw.forEach((t) => { byNet[t.network] = byNet[t.network] || { network: t.network, count: 0, total_cents: 0 }; byNet[t.network].count++; byNet[t.network].total_cents -= t.amount_cents; });
  const since = (d) => new Date(NOW - d * DAY).toISOString();
  return ok({ queue: { count: pw.length, total_cents: -sum(pw, 'amount_cents'), oldest_at: pw.reduce((m, t) => (!m || t.created_at < m ? t.created_at : m), null) }, risk: { high: risks.filter((r) => r.level === 'high').length, medium: risks.filter((r) => r.level === 'medium').length, low: risks.filter((r) => r.level === 'low').length, scored: risks.length }, paid_30d: { total_cents: series.reduce((a, b) => a + b, 0), series, d7_cents: -sum(paid.filter((t) => t.created_at > since(7)), 'amount_cents'), rejected_cents: -sum(DB.transactions.filter((t) => t.type === 'withdraw' && t.status === 'rejected' && t.created_at > since(30)), 'amount_cents') }, by_network: Object.values(byNet) });
});
on('POST', '/api/admin/payout-audit/risk', ({ b }) => { const scores = {}; (b.ids || []).forEach((id) => { const t = DB.transactions.find((x) => x.id === +id); if (t) scores[id] = riskOf(t); }); return ok({ scores }); });
on('GET', '/api/admin/payout-audit/{id}', ({ p }) => {
  const t = DB.transactions.find((x) => x.id === +p.id); if (!t) return fail(404, 'not_found');
  const u = U(t.user_id); const mine = DB.transactions.filter((x) => x.user_id === u.id);
  const cb = sum(mine.filter((x) => x.type === 'cashback'), 'amount_cents'), dep = sum(mine.filter((x) => x.type === 'deposit'), 'amount_cents'), ref = sum(mine.filter((x) => x.type === 'referral_reward'), 'amount_cents');
  const wd = -sum(mine.filter((x) => x.type === 'withdraw' && x.status !== 'rejected'), 'amount_cents');
  const book = cb + dep + ref - wd; const wal = DB.wallets.find((w) => w.user_id === u.id); const wallet = wal ? wal.balance_cents : 0;
  const ex = {}; mine.filter((x) => x.type === 'cashback').forEach((x) => { const e = EX(x.exchange_id).name; ex[e] = ex[e] || { exchange: e, count: 0, fee_cents: 0, cashback_cents: 0, volume: 0 }; ex[e].count++; ex[e].fee_cents += x.fee_cents || 0; ex[e].cashback_cents += x.amount_cents; ex[e].volume += x.volume || 0; });
  const months = {}; mine.forEach((x) => { const m = x.created_at.slice(0, 7); months[m] = months[m] || { month: m, in_cents: 0, out_cents: 0 }; if (x.amount_cents > 0) months[m].in_cents += x.amount_cents; else if (x.type === 'withdraw' && x.status !== 'rejected') months[m].out_cents -= x.amount_cents; });
  const others = (pred) => DB.users.filter((o) => o.id !== u.id && pred(o)).slice(0, 5).map(userLite);
  const sameAddr = DB.transactions.filter((x) => x.whitelist_address === t.whitelist_address && x.user_id !== u.id).map((x) => x.user_id);
  if (p.mark || true) t.audited_at = new Date().toISOString();
  return ok({ request: txOut(t), user: { ...userLite(u), created_at: u.created_at, email_verified_at: u.email_verified_at, two_factor_enabled: u.two_factor_enabled, last_login_at: u.last_login_at, referred_by: u.referred_by ? userLite(U(u.referred_by)) : null, exchanges_count: u.exchanges_count }, risk: riskOf(t),
    ledger: { cashback_cents: cb, deposit_cents: dep, referral_cents: ref, rewards_cents: 0, withdraw_cents: wd, book_cents: book, wallet_cents: wallet, wallets: wal ? 1 : 0, diff_cents: wallet - book, tolerance_cents: 1 },
    by_exchange: Object.values(ex).sort((a, b) => b.cashback_cents - a.cashback_cents), credits: mine.filter((x) => x.amount_cents > 0).sort((a, b) => b.created_at.localeCompare(a.created_at)).map((x) => ({ date: x.created_at, source: x.type, exchange: x.exchange_id ? EX(x.exchange_id).name : null, uid: x.user_exchange_id ? (DB.user_exchanges.find((l) => l.id === x.user_exchange_id) || {}).uid : null, period: x.period, fee_cents: x.fee_cents || 0, amount_cents: x.amount_cents })),
    withdrawals: mine.filter((x) => x.type === 'withdraw').sort((a, b) => b.created_at.localeCompare(a.created_at)).map((x) => ({ id: x.id, date: x.created_at, amount_cents: -x.amount_cents, status: x.status, network: x.network, address: x.whitelist_address })),
    monthly: Object.values(months).sort((a, b) => a.month.localeCompare(b.month)).slice(-12),
    linked: { whitelist: DB.whitelist.filter((w) => w.user_id === u.id).map((w) => ({ ...w, this: w.address === t.whitelist_address })), same_address: [...new Set(sameAddr)].map((id) => userLite(U(id))), same_withdraw_address: [], same_ip: others((o) => o.last_login_ip === u.last_login_ip), same_uid: [] }, built_at: new Date().toISOString() });
});
on('GET', '/api/admin/proof-of-reserve', () => { const owed = sum(DB.wallets, 'balance_cents'); const parts = CRYPTO_ON.length ? [['Binance', 0.55], ['OKX', 0.2], ['Bybit', 0.15], ['Ví nóng TRC20', 0.1]].filter(([n]) => !CRYPTO.includes(n) || CRYPTO_ON.includes(n)) : [['Ví nóng TRC20', 0.6], ['Ví nóng BEP20', 0.25], ['Ví lạnh', 0.15]]; const total = Math.round(owed * 1.34); return ok({ exchanges: parts.map(([n, f]) => ({ name: n, balance_cents: Math.round(total * f) })), total_cents: total, owed_cents: owed, coverage: +(total / Math.max(1, owed)).toFixed(2), updated_at: ago(0, 1) }); });
on('GET', '/api/admin/networks', () => ok(NETS.map(([code, label]) => ({ code, label }))));
on('GET', '/api/admin/brokers', () => ok([{ id: 1, name: 'Crypto Exchanges' }, { id: 2, name: 'Forex Brokers' }]));

// wallet reviews
on('GET', '/api/admin/wallet-reviews', ({ q }) => { const rows = DB.wallet_reviews.filter((r) => !q.status || r.status === q.status).map(withUser); const counts = {}; DB.wallet_reviews.forEach((r) => { counts[r.status] = (counts[r.status] || 0) + 1; }); return ok({ reviews: rows, counts, drive: { configured: true, connected: true, email: 'drive-demo@demo.invalid' } }); });
on('GET', '/api/admin/wallet-reviews/{id}/video', ({ p }) => { const r = DB.wallet_reviews.find((x) => x.id === +p.id); r.watched = true; audit('wallet_review.watch', `Xem video ví #${r.id}`, 'wallet_review:' + r.id); save(); return { status: 200, blob: null, data: { demo: true, seconds: r.video ? r.video.seconds : 0 } }; });
on('POST', '/api/admin/wallet-reviews/{id}/decide', ({ p, b }) => { const r = DB.wallet_reviews.find((x) => x.id === +p.id); if (r.status !== 'pending') return fail(422, 'not_pending'); if (!b.approve && !b.reason) return fail(422, 'validation_failed', { reason: ['Cần lý do'] }); r.status = b.approve ? 'approved' : 'rejected'; r.reason = b.reason || null; r.decided_at = new Date().toISOString(); audit('wallet_review.' + (b.approve ? 'approve' : 'reject'), `${b.approve ? 'Duyệt' : 'Từ chối'} ví #${r.id}`, 'wallet_review:' + r.id); save(); return ok(withUser(r)); });
on('POST', '/api/admin/integrations/gdrive/connect', () => ok({ url: '#demo-gdrive-oauth' }));

// crypto payouts
on('GET', '/api/admin/crypto-payouts', () => ok({ batches: DB.crypto_payouts.map(({ rows, ...b }) => b).sort((a, b) => b.period_end.localeCompare(a.period_end) || a.exchange.localeCompare(b.exchange)), exchanges: ['Binance', 'OKX', 'Bybit', 'Bitget', 'MEXC'].filter((n) => CRYPTO_ON.includes(n)) }));
on('GET', '/api/admin/crypto-payouts/{id}', ({ p }) => { const b = DB.crypto_payouts.find((x) => x.id === +p.id); return b ? ok({ ...b, rows: b.rows.map(withUser) }) : fail(404, 'not_found'); });
on('POST', '/api/admin/crypto-payouts', ({ b }) => { const ex = DB.exchanges.find((e) => e.name === b.exchange); const end = new Date(NOW - ((new Date().getDay() + 6) % 7 + 1) * DAY); const ps = new Date(end.getTime() - 6 * DAY).toISOString().slice(0, 10); if (DB.crypto_payouts.some((x) => x.exchange === b.exchange && x.period_start === ps)) return fail(422, 'Đợt tuần trước của sàn này đã có.'); const rows = DB.user_exchanges.filter((x) => x.exchange_id === ex.id && x.status === 'approved').slice(0, 8).map((x) => { const comm = ri(300, 9000); const fee = comm * 100 / 40; return { user_id: x.user_id, uid: x.uid, volume: comm * 150, commission_cents: comm, fee_cents: Math.round(fee), exchange_cents: Math.round(fee * 0.2), backcom_cents: Math.round(fee * 0.3), status: 'credited' }; }); const nb = { id: (DB.seq.cp = (DB.seq.cp || 400) + 1), exchange: ex.name, exchange_id: ex.id, period_start: ps, period_end: end.toISOString().slice(0, 10), status: 'pending', users: rows.length, volume: sum(rows, 'volume'), commission_cents: sum(rows, 'commission_cents'), backcom_cents: sum(rows, 'backcom_cents'), exchange_pct: 20, backcom_pct: 30, divisor: 40, mode: ex.payout_mode, built_at: new Date().toISOString(), processed_at: null, rows }; DB.crypto_payouts.push(nb); audit('crypto_payout.build', `Tổng kết tuần trước ${ex.name}`, 'crypto_payout:' + nb.id); save(); return ok(nb); });
on('POST', '/api/admin/crypto-payouts/{id}/approve-code', () => ok({ email: 'root@demo.invalid', demo_code: DEMO_CODE }));
on('POST', '/api/admin/crypto-payouts/{id}', ({ p, b }) => { const bt = DB.crypto_payouts.find((x) => x.id === +p.id); if (bt.status !== 'pending') return fail(422, 'not_pending'); if (b.action === 'approve') { if (b.email_code !== DEMO_CODE) return fail(422, 'invalid_code', { email_code: ['Mã không đúng (demo: 246810)'] }); bt.status = 'approved'; bt.rows.forEach((r) => { if (r.status === 'credited') { const w = DB.wallets.find((x) => x.user_id === r.user_id); if (w) w.balance_cents += r.backcom_cents; } }); } else if (b.action === 'reject') bt.status = 'rejected'; else if (b.action === 'rebuild') bt.built_at = new Date().toISOString(); bt.processed_at = b.action === 'rebuild' ? null : new Date().toISOString(); audit('crypto_payout.' + b.action, `${b.action} đợt #${bt.id} ${bt.exchange}`, 'crypto_payout:' + bt.id); save(); return ok({ ...bt, rows: bt.rows.map(withUser) }); });

// exness turbo
on('GET', '/api/admin/exness-turbo', () => ok({ periods: DB.turbo.map(({ rows, ...x }) => x) }));
on('GET', '/api/admin/exness-turbo/{period}', ({ p, q }) => { const t = DB.turbo.find((x) => x.period === p.period); if (!t) return fail(404, 'not_found'); if (q.orders) { const n = Math.min(1000, ri(20, 60)); return ok({ orders: Array.from({ length: n }, (_, i) => ({ closed_at: ago(ri(1, 28)), account: digits(8), ticket: digits(9), hold_s: ri(2, 300), tier: ri(1, 5), reward_cents: ri(5, 400) })) }); } return ok({ ...t, rows: t.rows.map(withUser) }); });
on('POST', '/api/admin/exness-turbo', () => { audit('exness_turbo.rescan', 'Quét lại Exness Turbo từ 01/11', 'turbo'); save(); return ok({ queued: true }, 'Đã xếp lịch quét lại'); });
on('POST', '/api/admin/exness-turbo/{period}/pay-code', () => ok({ email: 'root@demo.invalid', demo_code: DEMO_CODE }));
on('POST', '/api/admin/exness-turbo/{period}', ({ p, b }) => {
  const t = DB.turbo.find((x) => x.period === p.period);
  if (b.action === 'lock') { if (t.status !== 'ended' && t.status !== 'calculating') return fail(422, 'Kỳ không ở trạng thái chờ chốt'); if (t.status === 'calculating') return fail(422, 'Kỳ phải kết thúc ít nhất 1 ngày'); t.status = 'locked'; t.rows.forEach((r) => { if (r.status === 'provisional') r.status = r.pay_cents ? 'awaiting' : 'carried'; }); }
  else if (b.action === 'reopen') { if (t.status !== 'locked') return fail(422, 'Chỉ mở lại kỳ đã chốt chưa trả'); t.status = 'ended'; }
  else if (b.action === 'pay') { if (b.email_code !== DEMO_CODE) return fail(422, 'invalid_code', { email_code: ['Mã không đúng (demo: 246810)'] }); t.status = 'paid'; t.rows.forEach((r) => { if (r.status === 'awaiting') r.status = 'paid'; }); }
  else if (b.action === 'hold' || b.action === 'release') { const r = t.rows.find((x) => x.id === +b.payout_id); r.status = b.action === 'hold' ? 'held' : 'awaiting'; r.hold_reason = b.action === 'hold' ? b.reason : null; }
  audit('exness_turbo.' + b.action, `${b.action} kỳ ${t.period}`, 'turbo:' + t.period); save(); return ok({ ...t, rows: t.rows.map(withUser) });
});

// affiliate
on('GET', '/api/admin/affiliate-data', ({ q }) => { if (!q.exchange_id) return ok({ inviters: [], pagination: { current_page: 1, last_page: 1, total: 0, per_page: 15 } }); const rows = DB.users.slice(2, 40).filter((u, i) => (u.id + +q.exchange_id) % 3 !== 0).map((u) => ({ id: u.id, name: u.name, email: u.email, referral_code: u.referral_code, total_refs: ri(1, 40), total_volume: ri(1, 900) * 10000, total_cashback_cents: ri(1000, 400000), total_acc_fee_cents: ri(2000, 900000) })); const k = q.sort_by || 'total_refs'; rows.sort((a, b) => (b[k] - a[k]) * ((q.sort_order || 'desc') === 'asc' ? -1 : 1)); return paginate(rows, q, 'inviters'); });
on('GET', '/api/admin/affiliate-data/{id}', ({ p }) => { const u = U(p.id); const ux = DB.user_exchanges.filter((x) => x.user_id === u.id).map((x) => ({ exchange: EX(x.exchange_id).name, uid: x.uid, trading_volume: x.trading_volume, acc_fee_cents: ri(100, 90000), count: ri(1, 30) })); return ok({ inviter: userLite(u), summary: { total_refs: ri(1, 30), total_volume: sum(ux, 'trading_volume'), total_cashback_cents: ri(1000, 90000), total_acc_fee_cents: sum(ux, 'acc_fee_cents') }, user_exchanges: ux }); });
on('POST', '/api/admin/affiliate-data/sync/{id}', () => ok({ queued: true }, 'Sync started'));
on('POST', '/api/admin/affiliate/preview-excel', ({ b }) => {
  if (!b.exchange_id) return fail(422, 'validation_failed', { exchange_id: ['Exchange is required'] });
  // forex broker (or no crypto links while crypto is off): preview the MT accounts linked to that broker
  const ex = EX(+b.exchange_id);
  const fx = DB.forex.filter((x) => x.exchange_id === +b.exchange_id).map((x) => ({ ...x, uid: x.account_number }));
  const links = ((ex && ex.broker_type === 'forex') || !DB.user_exchanges.length ? (fx.length ? fx : DB.forex.map((x) => ({ ...x, uid: x.account_number }))) : DB.user_exchanges).slice(0, 26);
  const rows = links.map((x, i) => { const fee = i % 9 === 7 ? 0 : ri(100, 30000); const st = i % 11 === 5 ? 'not_found' : i % 9 === 4 ? 'duplicate_period' : fee ? 'will_update' : 'no_cashback'; return { row: i + 2, uid: x.uid, fee_profit: (fee / 100).toFixed(2), volume: fee * 120, status: st, user: st === 'not_found' ? null : userLite(U(x.user_id)), fee_change: (fee / 100).toFixed(2), wallet_amount_cents: st === 'will_update' ? Math.round(fee * 0.6) : 0, cashback_cents: st === 'will_update' ? Math.round(fee * 0.6) : 0, duplicate: st === 'duplicate_period' ? { current_total: '12.40', new_total: '18.20', found_in: 'Import #77' } : null }; });
  return ok({ summary: { total: rows.length, valid: rows.filter((r) => r.status !== 'not_found').length, will_update: rows.filter((r) => r.status === 'will_update').length, issues: rows.filter((r) => ['not_found', 'duplicate_period'].includes(r.status)).length, volume: sum(rows, 'volume'), cashback_cents: sum(rows, 'cashback_cents') }, rows });
});
on('POST', '/api/admin/affiliate/import-code', () => ok({ email: 'root@demo.invalid', demo_code: DEMO_CODE }));
on('POST', '/api/admin/affiliate/import-excel', ({ b }) => (b.email_code !== DEMO_CODE ? fail(422, 'invalid_code', { email_code: ['Mã không đúng (demo: 246810)'] }) : (audit('affiliate.import', 'Import affiliate data', 'affiliate'), save(), ok({ imported: 19, duplicate: 2, skipped: 3, failed: 2, wallet_credited_cents: 84210, users_credited: 17, not_imported: [{ user: 'Demo Lê An', wallet_added: '0.00', existing: '2026-11-17 → 2026-11-23', found_on: 'Import #77' }, { user: 'Demo Trần Bình', wallet_added: '0.00', existing: '2026-11-17 → 2026-11-23', found_on: 'Import #77' }] }))));

// exchanges catalogue
on('GET', '/api/admin/exchanges', ({ q }) => { let rows = q.include_hidden ? DB.exchanges : DB.exchanges.filter((e) => e.supported); if (q.search) rows = rows.filter((e) => textHit(e, q.search, ['name'])); if (q.status) rows = rows.filter((e) => e.status === q.status); if (q.broker_type) rows = rows.filter((e) => e.broker_type === q.broker_type); if (q.broker_id) rows = rows.filter((e) => e.broker_id === +q.broker_id); return paginate(sortRows(rows, q, 'id'), q, 'exchanges'); });
on('GET', '/api/admin/exchanges/filter', ({ q }) => ok({ exchanges: (q && q.include_hidden ? DB.exchanges : DB.exchanges.filter((e) => e.supported)).map(exLite) }));
on('GET', '/api/admin/exchanges/{id}', ({ p }) => { const e = EX(p.id); return e ? ok({ ...e, slug: exSlug(e), display: dispOut(e) }) : fail(404, 'not_found'); });
on('POST', '/api/admin/exchanges', ({ b }) => { if (!b.name) return fail(422, 'validation_failed', { name: ['The name field is required.'] }); const e = { ...b, id: Math.max(...DB.exchanges.map((x) => x.id)) + 1, created_at: new Date().toISOString() }; DB.exchanges.push(e); audit('exchange.create', `Thêm sàn ${e.name}`, 'exchange:' + e.id); save(); return ok(e, 'Exchange created successfully'); });
on('PUT', '/api/admin/exchanges/{id}', ({ p, b }) => { const e = EX(p.id); Object.assign(e, b, { updated_at: new Date().toISOString() }); audit('exchange.update', `Sửa sàn ${e.name}`, 'exchange:' + e.id); save(); return ok(e, 'Exchange updated successfully'); });
on('PATCH', '/api/admin/exchanges/{id}/status', ({ p, b }) => { const e = EX(p.id); e.status = b.status; save(); return ok(e); });
on('DELETE', '/api/admin/exchanges/{id}', ({ p }) => { DB.exchanges = DB.exchanges.filter((e) => e.id !== +p.id); save(); return ok(null, 'Exchange deleted'); });
// website display fields (homepage Rebate Terminal), same shape and rules as server/lib/broker-display.mjs adminDisplay()
// and displayFields(). Answers by id (Exness 20, XM 22, Vantage 23) or slug; edits stay in the demo DB for the tab.
const DISPLAY_SEED = {
  exness: { sort: 1, highlight: true, ib_share_pct: 100, payout_cadence: 'daily', payout_time: 'Buổi trưa (UTC+7)', payout_time_en: 'Around noon (UTC+7)', partner_code: 'bc1000', signup_url: 'https://one.toexness.com/a/bc1000', ib_code: 'doitacsan', ib_url: 'https://one.toexness.com/a/doitacsan',
    account_types: [{ key: 'standard', name: 'Standard', name_en: null, per_lot_usd: 7.96, note: '40% spread', note_en: '40% of spread', default: true }, { key: 'pro', name: 'Pro', name_en: null, per_lot_usd: 3.47, note: '', note_en: '', default: false }, { key: 'raw_zero', name: 'Raw Spread & Zero', name_en: null, per_lot_usd: 3, note: '', note_en: '', default: false }, { key: 'standard_cent', name: 'Standard Cent', name_en: null, per_lot_usd: 0.0796, note: '', note_en: '', default: false }] },
  xm: { sort: 2, highlight: false, ib_share_pct: 90, payout_cadence: 'daily', payout_time: '8–9h (UTC+7)', payout_time_en: '8–9 am (UTC+7)', partner_code: 'BACKCOMTRADER', signup_url: 'https://affs.click/oetd7', ib_code: null, ib_url: 'https://clicks.pipaffiliates.com/c?c=723646&l=vi&p=101',
    account_types: [{ key: 'standard', name: 'Standard / Standard Micro', name_en: null, per_lot_usd: 18, note: '', note_en: '', default: true }, { key: 'ultra_low', name: 'Ultra Low / Micro Ultra Low', name_en: null, per_lot_usd: 9, note: '', note_en: '', default: false }] },
  vantage: { sort: 3, highlight: false, ib_share_pct: 100, payout_cadence: 'daily', payout_time: '9–11h (UTC+7)', payout_time_en: '9–11 am (UTC+7)', partner_code: 'backcomtrader', signup_url: 'https://www.vantagemarkets.com/vi/open-live-account/?affid=MzIzNjAxODY=&invitecode=backcomtrader', ib_code: 'backcomtrader', ib_url: 'https://www.vantagemarkets.com/vi/open-live-account/?affid=MzIzNjAxODY=&invitecode=backcomtrader',
    account_types: [{ key: 'standard_high', name: 'Standard — link Backcom Cao', name_en: 'Standard — High Rebate link', per_lot_usd: 18, note: 'Spread 32–36', note_en: 'Spread 32–36', default: true }, { key: 'standard_stp', name: 'Standard STP (link thường)', name_en: 'Standard STP (regular link)', per_lot_usd: 10, note: '', note_en: '', default: false }, { key: 'premium_unlimited', name: 'Premium Unlimited', name_en: null, per_lot_usd: 3.23, note: '', note_en: '', default: false }, { key: 'raw_ecn', name: 'RAW ECN', name_en: null, per_lot_usd: 1.6, note: '', note_en: '', default: false }] },
};
const exSlug = (e) => String(e.slug || e.name || '').toLowerCase().replace(/\.io$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const exByKey = (k) => EX(k) || DB.exchanges.find((e) => exSlug(e) === String(k).toLowerCase());
function dispOf(e) {
  DB.display = DB.display || {};
  const slug = exSlug(e);
  if (!DB.display[slug]) { const s = DISPLAY_SEED[slug] || { sort: e.id, highlight: false, ib_share_pct: null, payout_cadence: null, payout_time: null, payout_time_en: null, partner_code: null, signup_url: null, ib_code: null, ib_url: null, account_types: [] }; DB.display[slug] = { ...JSON.parse(JSON.stringify(s)), aliases: { codes: [], links: [], ib_codes: [], ib_links: [] }, updated_at: null }; }
  return DB.display[slug];
}
function dispOut(e) {
  const d = dispOf(e); const types = d.account_types || []; const def = types.find((t) => t.default) || types[0] || null;
  return { id: e.id, slug: exSlug(e), name: e.name, kind: e.broker_type, logo: e.logo || null, sort: d.sort ?? e.id, highlight: !!d.highlight, active: e.status === 'active', status: e.status, allow_connect: !!e.allow_connect,
    ib_share_pct: d.ib_share_pct ?? null, payout_cadence: d.payout_cadence || null, payout_time: d.payout_time || null, payout_time_en: d.payout_time_en || null, partner_code: d.partner_code || null, signup_url: d.signup_url || null, ib_code: d.ib_code || null, ib_url: d.ib_url || null,
    per_lot_usd: def ? def.per_lot_usd : null, account_types: types.map((t) => ({ ...t })), replaces: { codes: d.aliases.codes.filter((x) => x !== d.partner_code), links: d.aliases.links.filter((x) => x !== d.signup_url), ib_codes: d.aliases.ib_codes.filter((x) => x !== d.ib_code), ib_links: d.aliases.ib_links.filter((x) => x !== d.ib_url) }, aliases: d.aliases, updated_at: d.updated_at };
}
on('GET', '/api/admin/exchanges/{id}/display', ({ p }) => { const e = exByKey(p.id); return e ? ok(dispOut(e)) : fail(404, 'not_found'); });
on('PUT', '/api/admin/exchanges/{id}/display', ({ p, b }) => {
  const e = exByKey(p.id); if (!e) return fail(404, 'not_found');
  const d = dispOf(e); const err = {}; const has = (k) => Object.prototype.hasOwnProperty.call(b, k);
  const s = (v) => (v === null || v === undefined ? '' : String(v).trim()); const opt = (v) => s(v) || null;
  const linkOk = (v) => /^https?:\/\/[^\s"'<>]+$/i.test(v) || /^\/(?!\/)[^\s"'<>]*$/.test(v); const codeOk = (v) => /^[A-Za-z0-9_.-]{2,64}$/.test(v);
  const next = {}; const row = {};
  if (has('name')) { const v = s(b.name); if (!v || v.length > 100) err.name = ['required']; else row.name = v; }
  if (has('logo')) { const v = opt(b.logo); if (v && (v.length > 500 || !linkOk(v))) err.logo = ['invalid']; else row.logo = v; }
  if (has('active')) row.status = b.active === true || b.active === 'true' || b.active === 1 ? 'active' : 'inactive';
  if (has('sort') && b.sort !== null && b.sort !== '') { const v = Number(b.sort); if (!Number.isInteger(v) || v < 0 || v > 100000) err.sort = ['invalid']; else next.sort = v; }
  if (has('highlight')) next.highlight = b.highlight === true || b.highlight === 'true' || b.highlight === 1;
  if (has('ib_share_pct')) { if (b.ib_share_pct === null || b.ib_share_pct === '') next.ib_share_pct = null; else { const v = Number(b.ib_share_pct); if (!Number.isFinite(v) || v < 0 || v > 100) err.ib_share_pct = ['invalid']; else next.ib_share_pct = v; } }
  if (has('payout_cadence')) { const v = opt(b.payout_cadence); if (v && !['daily', 'weekly', 'monthly'].includes(v)) err.payout_cadence = ['invalid']; else next.payout_cadence = v; }
  for (const k of ['payout_time', 'payout_time_en']) if (has(k)) { const v = opt(b[k]); if (v && v.length > 80) err[k] = ['invalid']; else next[k] = v; }
  for (const k of ['partner_code', 'ib_code']) if (has(k)) { const v = opt(b[k]); if (v && !codeOk(v)) err[k] = ['invalid']; else next[k] = v; }
  for (const k of ['signup_url', 'ib_url']) if (has(k)) { const v = opt(b[k]); if (v && (v.length > 500 || !linkOk(v))) err[k] = ['invalid']; else next[k] = v; }
  if (has('account_types')) {
    const list = b.account_types;
    if (!Array.isArray(list)) err.account_types = ['invalid'];
    else if (list.length > 12) err.account_types = ['too_many'];
    else {
      const keys = new Set();
      const out = list.map((t, i) => {
        const name = s(t && t.name); if (!name || name.length > 80) err[`account_types.${i}.name`] = ['required'];
        const per = typeof t.per_lot_usd === 'number' ? t.per_lot_usd : Number(s(t.per_lot_usd).replace(',', '.'));
        if (s(t.per_lot_usd) === '' || !Number.isFinite(per) || per < 0 || per > 1000) err[`account_types.${i}.per_lot_usd`] = ['invalid'];
        if (s(t.note).length > 160 || s(t.note_en).length > 160) err[`account_types.${i}.note`] = ['invalid'];
        const base = (s(t.key).toLowerCase() || ascii(name).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'type').slice(0, 40); let k = base; let n = 2; while (keys.has(k)) k = `${base.slice(0, 36)}_${n++}`; keys.add(k);
        return { key: k, name, name_en: opt(t.name_en), per_lot_usd: Number.isFinite(per) ? Math.round(per * 10000) / 10000 : 0, note: s(t.note), note_en: s(t.note_en), default: t.default === true };
      });
      const di = out.findIndex((t) => t.default); out.forEach((t, i) => { t.default = di < 0 ? i === 0 : i === di; });
      next.account_types = out;
    }
  }
  if (Object.keys(err).length) return fail(422, 'validation_failed', err);
  if (row.status === 'active' && !isSupportedVenue(e.name)) return fail(409, 'venue_hidden', { status: ['venue_hidden'] });
  const changedKeys = [...Object.keys(row).filter((k) => String(e[k] ?? '') !== String(row[k] ?? '')), ...Object.keys(next).filter((k) => JSON.stringify(d[k] ?? null) !== JSON.stringify(next[k] ?? null))];
  if (!changedKeys.length) return ok(dispOut(e), 'unchanged');
  const add = (list, v) => { if (v && !list.includes(v)) list.push(v); while (list.length > 10) list.shift(); };
  if ('partner_code' in next && next.partner_code !== d.partner_code) add(d.aliases.codes, d.partner_code);
  if ('signup_url' in next && next.signup_url !== d.signup_url) add(d.aliases.links, d.signup_url);
  if ('ib_code' in next && next.ib_code !== d.ib_code) add(d.aliases.ib_codes, d.ib_code);
  if ('ib_url' in next && next.ib_url !== d.ib_url) add(d.aliases.ib_links, d.ib_url);
  Object.assign(e, row, { updated_at: new Date().toISOString() }); Object.assign(d, next, { updated_at: new Date().toISOString() });
  if ('partner_code' in next) e.ref_code = next.partner_code; if ('signup_url' in next) e.referral_link = next.signup_url;
  audit('exchange.display', `Sửa hiển thị website ${e.name}: ${changedKeys.join(', ')}`, 'exchange:' + e.id); save();
  return ok(dispOut(e), 'updated');
});

// user exchanges (crypto) + forex
const uxOut = (x) => ({ ...x, user: userLite(U(x.user_id)), exchange: exLite(EX(x.exchange_id)) });
on('GET', '/api/admin/user-exchanges', ({ q }) => { let rows = DB.user_exchanges; if (q.status) rows = rows.filter((x) => x.status === q.status); if (q.exchange_id) rows = rows.filter((x) => x.exchange_id === +q.exchange_id); if (q.user_id) rows = rows.filter((x) => x.user_id === +q.user_id); if (q.created_from || q.created_to) rows = rows.filter((x) => inRange(x.created_at, q.created_from, q.created_to)); if (q.search) rows = rows.filter((x) => textHit(x, q.search, ['uid', (r) => U(r.user_id).email, (r) => U(r.user_id).name, (r) => EX(r.exchange_id).name])); const counts = {}; DB.user_exchanges.forEach((x) => { counts[x.status] = (counts[x.status] || 0) + 1; }); return paginate(sortRows(rows, q).map(uxOut), q, 'user_exchanges', { counts }); });
on('PATCH', '/api/admin/user-exchanges/{id}/status', ({ p, b }) => { const x = DB.user_exchanges.find((r) => r.id === +p.id); if (b.status === 'rejected' && (!b.reject_reason || b.reject_reason.length > 1000)) return fail(422, 'validation_failed', { reject_reason: ['Reject reason is required'] }); x.status = b.status; x.reject_reason = b.status === 'rejected' ? b.reject_reason : null; x.updated_at = new Date().toISOString(); const u = U(x.user_id); u.approved_exchanges_count = DB.user_exchanges.filter((r) => r.user_id === u.id && r.status === 'approved').length; audit('user_exchange.' + (b.status === 'approved' ? 'approve' : 'reject'), `${b.status === 'approved' ? 'Duyệt' : 'Từ chối'} UID ${x.uid}`, 'user_exchange:' + x.id); save(); return ok(uxOut(x), b.status === 'approved' ? 'Exchange approved' : 'Exchange rejected'); });
on('PUT', '/api/admin/user-exchanges/{id}', ({ p, b }) => { const x = DB.user_exchanges.find((r) => r.id === +p.id); x.spot_rate = b.spot_rate === '' || b.spot_rate === null ? null : +b.spot_rate; x.futures_rate = b.futures_rate === '' || b.futures_rate === null ? null : +b.futures_rate; audit('user_exchange.rate', `Sửa % hoàn Binance UID ${x.uid}`, 'user_exchange:' + x.id); save(); return ok(uxOut(x)); });
on('DELETE', '/api/admin/user-exchanges/{id}', ({ p }) => { DB.user_exchanges = DB.user_exchanges.filter((r) => r.id !== +p.id); audit('user_exchange.delete', `Xoá kết nối #${p.id}`, 'user_exchange:' + p.id); save(); return ok(null, 'Deleted'); });
const fxOut = (x) => ({ ...x, user: userLite(U(x.user_id)), exchange: exLite(EX(x.exchange_id)), rebate: (x.rebate_cents / 100).toFixed(2) });
on('GET', '/api/admin/user-forex-exchanges', ({ q }) => { let rows = DB.forex; if (q.status) rows = rows.filter((x) => x.status === q.status); if (q.exchange_id) rows = rows.filter((x) => x.exchange_id === +q.exchange_id); if (q.search) rows = rows.filter((x) => textHit(x, q.search, ['account_number', (r) => U(r.user_id).email, (r) => U(r.user_id).name, (r) => U(r.user_id).uid, (r) => EX(r.exchange_id).name])); if (q.created_from || q.created_to) rows = rows.filter((x) => inRange(x.created_at, q.created_from, q.created_to)); return paginate(sortRows(rows, q).map(fxOut), q, 'user_forex_exchanges'); });
on('GET', '/api/admin/user-forex-exchanges/{id}', ({ p }) => ok(fxOut(DB.forex.find((x) => x.id === +p.id))));
on('PATCH', '/api/admin/user-forex-exchanges/{id}/status', ({ p, b }) => { const x = DB.forex.find((r) => r.id === +p.id); if (b.status === 'rejected' && !b.reject_reason) return fail(422, 'validation_failed', { reject_reason: ['Required'] }); x.status = b.status; x.reject_reason = b.reject_reason || null; audit('forex.' + b.status, `${b.status} forex #${x.id}`, 'forex:' + x.id); save(); return ok(fxOut(x)); });
on('POST', '/api/admin/user-forex-exchanges/{id}/sync', ({ p }) => { const x = DB.forex.find((r) => r.id === +p.id); x.last_sync_at = new Date().toISOString(); save(); return ok(fxOut(x), 'Sync triggered'); });
on('POST', '/api/admin/user-forex-exchanges/sync-bulk', () => ok({ queued: DB.forex.filter((x) => x.status === 'approved').length }, 'Bulk sync queued'));
on('GET', '/api/admin/user-forex-exchanges/{id}/sync-history', () => ok({ history: Array.from({ length: 8 }, (_, i) => ({ synced_at: ago(i, 2), volume: ri(1, 90) * 100000, lots: ri(1, 90), rebate_cents: ri(100, 9000), period: new Date(NOW - i * DAY).toISOString().slice(0, 10) })) }));
on('DELETE', '/api/admin/user-forex-exchanges/{id}', ({ p }) => { DB.forex = DB.forex.filter((r) => r.id !== +p.id); save(); return ok(null, 'Deleted'); });

// referrals
on('GET', '/api/admin/referrals/users-with-referrals', ({ q }) => { const map = {}; DB.users.forEach((u) => { if (u.referred_by) map[u.referred_by] = (map[u.referred_by] || 0) + 1; }); let rows = Object.entries(map).map(([id, n]) => ({ ...userLite(U(id)), referrals_count: n, created_at: U(id).created_at })); if (q.search) rows = rows.filter((r) => textHit(r, q.search, ['email', 'name', 'uid'])); return paginate(sortRows(rows, q), q, 'users'); });
on('GET', '/api/admin/referrals/user/{userId}/details', ({ p }) => { const u = U(p.userId); const refs = DB.users.filter((x) => x.referred_by === u.id).map((x) => ({ id: x.id, name: x.name, uid: x.uid, email: x.email, joined_at: x.created_at, volume: x.trading_volume, reward_cents: Math.round(x.trading_volume / 1e6 * 1000) })); const cfg = DB.referral_config[u.id]; const tot = sum(refs, 'reward_cents'); return ok({ user: userLite(u), summary: { total_referred: refs.length, total_volume: sum(refs, 'volume'), total_reward_cents: tot, claimed_cents: Math.round(tot * 0.6), pending_cents: tot - Math.round(tot * 0.6) }, config: cfg ? { ...cfg, is_default: false } : { reward_per_million: 10, max_volume_millions: 100, is_default: true }, referred: refs }); });
on('PUT', '/api/admin/referrals/user/{userId}/config', ({ p, b }) => { DB.referral_config[p.userId] = { reward_per_million: +b.reward_per_million, max_volume_millions: +b.max_volume_millions }; audit('referral.config', `Sửa cấu hình giới thiệu khách #${p.userId}`, 'user:' + p.userId); save(); return ok(DB.referral_config[p.userId], 'Configuration saved'); });

// generic CRUD collections
function crud(base, coll, key, { search = ['name', 'title'], idKey = 'id', out = (r) => r, filters = {} } = {}) {
  on('GET', base, ({ q }) => { let rows = DB[coll]; if (q.search) rows = rows.filter((r) => textHit(r, q.search, search)); for (const [k, fn] of Object.entries(filters)) if (q[k] !== undefined && q[k] !== '') rows = rows.filter((r) => fn(r, q[k])); return paginate(sortRows(rows, q, q.sort_by || 'id').map(out), q, key); });
  on('GET', base + '/{id}', ({ p }) => { const r = DB[coll].find((x) => String(x[idKey]) === p.id || x.slug === p.id); return r ? ok(out(r)) : fail(404, 'not_found'); });
  on('POST', base, ({ b }) => { const id = Math.max(0, ...DB[coll].map((x) => +x[idKey] || 0)) + 1; const r = { [idKey]: id, created_at: new Date().toISOString(), ...b }; DB[coll].unshift(r); audit(coll + '.create', `Tạo ${coll} #${r[idKey]}`, coll + ':' + r[idKey]); save(); return ok(out(r), 'Created successfully'); });
  const upd = ({ p, b }) => { const r = DB[coll].find((x) => String(x[idKey]) === p.id || x.slug === p.id); if (!r) return fail(404, 'not_found'); Object.assign(r, b, { updated_at: new Date().toISOString() }); audit(coll + '.update', `Sửa ${coll} #${r[idKey]}`, coll + ':' + r[idKey]); save(); return ok(out(r), 'Updated successfully'); };
  on('PUT', base + '/{id}', upd); on('PATCH', base + '/{id}', upd);
  on('DELETE', base + '/{id}', ({ p }) => { DB[coll] = DB[coll].filter((x) => String(x[idKey]) !== p.id && x.slug !== p.id); audit(coll + '.delete', `Xoá ${coll} #${p.id}`, coll + ':' + p.id); save(); return ok(null, 'Deleted successfully'); });
}
on('GET', '/api/admin/events/statistics', () => { const by = {}; DB.events.forEach((e) => { by[e.type] = (by[e.type] || 0) + 1; }); return ok({ total: DB.events.length, active: DB.events.filter((e) => e.status === 'active').length, inactive: DB.events.filter((e) => e.status !== 'active').length, total_rewards: DB.events.reduce((a, e) => a + e.claims * e.reward_point, 0), by_type: Object.entries(by).map(([type, count]) => ({ type, count })) }); });
on('POST', '/api/admin/events/bulk-update-status', ({ b }) => { DB.events.forEach((e) => { if ((b.event_ids || []).map(Number).includes(e.id)) e.status = b.status; }); save(); return ok({ updated: (b.event_ids || []).length }); });
on('GET', '/api/config/event-types', () => ok(['checkin', 'social', 'referral', 'custom']));
crud('/api/admin/events', 'events', 'events', { search: ['title', 'slug'], filters: { status: (r, v) => r.status === v, type: (r, v) => r.type === v, start_from: (r, v) => r.start_date >= v } });
on('GET', '/api/admin/reward-inventory/statistics', () => { const by = {}; DB.inventory.forEach((e) => { by[e.type] = (by[e.type] || 0) + 1; }); return ok({ total: DB.inventory.length, active: DB.inventory.filter((e) => e.status === 'active').length, inactive: DB.inventory.filter((e) => e.status !== 'active').length, out_of_stock: DB.inventory.filter((e) => !e.stock).length, stock_value: DB.inventory.reduce((a, e) => a + e.stock * e.point, 0), by_type: Object.entries(by).map(([type, count]) => ({ type, count })) }); });
on('POST', '/api/admin/reward-inventory/bulk-update-status', ({ b }) => { DB.inventory.forEach((e) => { if ((b.item_ids || []).map(Number).includes(e.id)) e.status = b.status; }); save(); return ok({ updated: (b.item_ids || []).length }); });
crud('/api/admin/reward-inventory', 'inventory', 'reward_inventories', { search: ['name', 'slug'], filters: { type: (r, v) => r.type === v, status: (r, v) => r.status === v, stock: (r, v) => (v === 'in' ? r.stock > 0 : r.stock <= 0) } });
crud('/api/admin/reward-histories', 'reward_histories', 'reward_histories', { search: ['note', 'item_name'], out: withUser, filters: { type: (r, v) => r.type === v, status: (r, v) => r.status === v, user_id: (r, v) => r.user_id === +v } });
crud('/api/admin/campaigns', 'campaigns', 'campaigns', { search: ['title'], out: (r) => ({ ...r, exchange: exLite(EX(r.exchange_id)) }), filters: { exchange_id: (r, v) => r.exchange_id === +v, tag: (r, v) => r.tag === v } });
crud('/api/admin/posts', 'posts', 'posts', { search: ['title', 'slug'], out: (r) => ({ ...r, category: DB.categories.find((c) => c.id === r.category_id) || null }) });
crud('/api/admin/categories', 'categories', 'categories', { search: ['name', 'slug'], out: (r) => ({ ...r, posts_count: DB.posts.filter((p) => p.category_id === r.id).length }) });
crud('/api/admin/academy/categories', 'academy_categories', 'categories', { search: ['name', 'name_vi'] });
crud('/api/admin/academy/courses', 'courses', 'courses', { search: ['title', 'title_vi'], out: (r) => ({ ...r, category: DB.academy_categories.find((c) => c.id === r.category_id) || null }) });
on('POST', '/api/admin/academy/courses/reorder', ({ b }) => { (b.ids || []).forEach((id, i) => { const c = DB.courses.find((x) => x.id === +id); if (c) c.order = i; }); save(); return ok(null, 'Reordered'); });
crud('/api/admin/site/exchanges', 'site_exchanges', 'exchanges', { search: ['name'], filters: { market: (r, v) => r.market === v } });
crud('/api/admin/site/videos', 'site_videos', 'videos', { search: ['title', 'exchange'] });
crud('/api/admin/site/account-types', 'site_account_types', 'account_types', { search: ['name', 'exchange'] });
crud('/api/admin/site/bonuses', 'site_bonuses', 'bonuses', { search: ['title', 'exchange'] });
on('POST', '/api/admin/site/reviews/bulk', ({ b }) => { DB.site_reviews.forEach((r) => { if ((b.ids || []).map(Number).includes(r.id)) r.status = b.status; }); save(); return ok({ updated: (b.ids || []).length }); });
crud('/api/admin/site/reviews', 'site_reviews', 'reviews', { search: ['author', 'body', 'exchange'], filters: { status: (r, v) => r.status === v } });
on('POST', '/api/admin/site/posts/bulk-publish', ({ b }) => { DB.site_posts.forEach((r) => { if ((b.ids || []).map(Number).includes(r.id)) r.status = 'published'; }); save(); return ok({ updated: (b.ids || []).length }); });
crud('/api/admin/site/posts', 'site_posts', 'posts', { search: ['title'], filters: { locale: (r, v) => r.locale === v } });
crud('/api/admin/site/categories', 'site_categories', 'categories', { search: ['name'] });
crud('/api/admin/site/media', 'site_media', 'media', { search: ['file', 'alt_vi', 'alt_en'] });
crud('/api/admin/short-links', 'short_links', 'links', { search: ['slug', 'target'], idKey: 'slug' });
crud('/api/admin/bio', 'bio', 'pages', { search: ['slug', 'channel'], idKey: 'slug' });
crud('/api/admin/marketing/segments', 'segments', 'segments', { search: ['name'] });
crud('/api/admin/marketing/documents', 'documents', 'documents', { search: ['name', 'subject'] });
on('GET', '/api/admin/marketing/automations', () => ok({ automations: DB.automations }));
on('PUT', '/api/admin/marketing/automations/{key}', ({ p, b }) => { const a = DB.automations.find((x) => x.key === p.key); Object.assign(a, b); save(); return ok(a); });
on('GET', '/api/admin/marketing/contacts', ({ q }) => { let rows = DB.users.map((u) => ({ id: u.id, email: u.email, name: u.name, locale: u.country === 'VN' ? 'vi' : 'en', telegram: !!u.telegram_username, cashback_cents: u.total_backcom_cashback_amount_cents, balance_cents: u.wallet_balance_cents, last_active_at: u.last_login_at, created_at: u.created_at, subscribed: u.email_notifications })); if (q.search) rows = rows.filter((r) => textHit(r, q.search, ['email', 'name'])); if (q.locale) rows = rows.filter((r) => r.locale === q.locale); return paginate(sortRows(rows, q), q, 'contacts'); });
on('GET', '/api/admin/marketing/suppressions', () => ok({ suppressions: DB.suppressions }));
on('POST', '/api/admin/marketing/suppressions', ({ b }) => { (b.emails || []).forEach((e) => DB.suppressions.unshift({ email: e, reason: b.reason, created_at: new Date().toISOString() })); save(); return ok(null, 'Added'); });
on('DELETE', '/api/admin/marketing/suppressions', ({ b }) => { DB.suppressions = DB.suppressions.filter((s) => s.email !== b.email); save(); return ok(null, 'Removed'); });
on('GET', '/api/admin/marketing/performance', () => ok({ campaigns: DB.mk_perf }));
on('GET', '/api/admin/marketing/performance/campaign', ({ q }) => ok({ kind: q.kind, period: q.period, hourly: Array.from({ length: 48 }, (_, i) => ({ h: i, opens: Math.max(0, Math.round(60 * Math.exp(-i / 8) + ri(-3, 3))), clicks: Math.max(0, Math.round(12 * Math.exp(-i / 8) + ri(-1, 1))) })), links: [['https://backcomtrader.vn/vi/app', 120], ['https://t.me/backcomtrader16666', 64], ['https://backcomtrader.vn/vi/broker/exness', 41]].map(([url, clicks]) => ({ url, clicks })), recipients: DB.users.slice(3, 23).map((u) => ({ email: u.email, name: u.name, source: 'app', status: pick(['delivered', 'opened', 'clicked', 'bounced']), sent_at: ago(2), opened_at: rnd() < 0.5 ? ago(1) : null, clicked_at: rnd() < 0.2 ? ago(1) : null })) }));
on('POST', '/api/admin/marketing/preview', () => ok({ sent: true }, 'Đã gửi mail test'));
on('GET', '/api/admin/marketing/sources', () => ok({ sources: FOREX_ON.map((s) => ({ source: s, contacts: ri(50, 900), synced_at: ago(ri(0, 5)) })) }));

// tickets
const tkOut = (t) => ({ ...t, user: userLite(U(t.user_id)), wallet_review: t.wallet_review_id ? (DB.wallet_reviews.find((w) => w.id === t.wallet_review_id) || null) : null });
on('GET', '/api/admin/tickets', ({ q }) => { let rows = DB.tickets; if (q.status) rows = rows.filter((t) => t.status === q.status); if (q.category) rows = rows.filter((t) => t.category === q.category); if (q.q || q.search) rows = rows.filter((t) => textHit(t, q.q || q.search, ['subject', 'id', (r) => U(r.user_id).email])); return paginate(sortRows(rows, { sort_by: 'updated_at' }).map(({ messages, ...t }) => ({ ...tkOut(t), messages_count: messages.length, last_message: messages[messages.length - 1] })), q, 'tickets'); });
on('GET', '/api/admin/tickets/{id}', ({ p }) => { const t = DB.tickets.find((x) => x.id === +p.id); return t ? ok(tkOut(t)) : fail(404, 'not_found'); });
on('POST', '/api/admin/tickets/{id}/contents', ({ p, b }) => { const t = DB.tickets.find((x) => x.id === +p.id); if (!b.content || !b.content.trim()) return fail(422, 'validation_failed', { content: ['Required'] }); t.messages.push({ id: t.messages.length + 1, author: 'staff', name: 'Demo Root Admin', content: b.content, created_at: new Date().toISOString() }); t.status = b.close ? 'closed' : 'pending'; t.updated_at = new Date().toISOString(); save(); return ok(tkOut(t), 'Đã gửi trả lời'); });
on('PUT', '/api/admin/tickets/{id}', ({ p, b }) => { const t = DB.tickets.find((x) => x.id === +p.id); t.status = b.status; save(); return ok(tkOut(t)); });

// consult / fb leads / unified leads
function leadsApi(base, coll, search) {
  on('GET', base, ({ q }) => { let rows = DB[coll]; if (q.status) rows = rows.filter((r) => r.status === q.status); if (q.group) rows = rows.filter((r) => r.group === q.group); if (q.search) rows = rows.filter((r) => textHit(r, q.search, search)); const counts = {}; DB[coll].forEach((r) => { counts[r.status] = (counts[r.status] || 0) + 1; }); return paginate(sortRows(rows, q), q, 'leads', { counts, groups: [...new Set(DB[coll].map((r) => r.group).filter(Boolean))] }); });
  on('PATCH', base + '/{id}', ({ p, b }) => { const r = DB[coll].find((x) => x.id === +p.id); if (b.status) { r.status = b.status; r.handled_by = 'root@demo.invalid'; } if (b.note !== undefined) r.note = b.note; save(); return ok(r); });
}
leadsApi('/api/admin/consult', 'consult', ['name', 'email', 'phone', 'telegram']);
leadsApi('/api/admin/fb-leads', 'fb_leads', ['name', 'phone', 'answers']);
on('GET', '/api/admin/leads', ({ q }) => {
  let rows = [...DB.consult.map((r) => ({ ...r, source_kind: 'consult', message: `Quan tâm sàn: ${r.exchange}` })), ...DB.fb_leads.map((r) => ({ ...r, source_kind: 'fb', email: null, message: r.answers, page: r.group }))];
  if (q.source) rows = rows.filter((r) => r.source_kind === q.source); if (q.status) rows = rows.filter((r) => r.status === q.status); if (q.search) rows = rows.filter((r) => textHit(r, q.search, ['name', 'email', 'phone', 'message']));
  return paginate(sortRows(rows, q), q, 'leads', { counts: { new: rows.filter((r) => r.status === 'new').length } });
});

// settings
on('GET', '/api/admin/settings', () => ok({ settings: DB.settings }));
on('PUT', '/api/admin/settings', ({ b }) => { const s = DB.settings.find((x) => x.key === b.key); if (!s) return fail(404, 'not_found'); s.value = b.value; s.is_default = JSON.stringify(b.value) === JSON.stringify(s.default); s.updated_by = 'root@demo.invalid'; s.updated_at = new Date().toISOString(); audit('settings.update', `Sửa cài đặt ${s.key}`, 'setting:' + s.key); save(); return ok(s, 'Đã lưu — có hiệu lực trong 30 giây'); });
on('DELETE', '/api/admin/settings', ({ b }) => { const s = DB.settings.find((x) => x.key === b.key); s.value = JSON.parse(JSON.stringify(s.default)); s.is_default = true; s.updated_by = null; s.updated_at = null; audit('settings.reset', `Về mặc định ${s.key}`, 'setting:' + s.key); save(); return ok(s, 'Đã về mặc định'); });

// BackComTrader additions: audit log, integrations, broadcast
on('GET', '/api/admin/audit-log', ({ q }) => { let rows = DB.audit; if (q.action) rows = rows.filter((r) => r.action.startsWith(q.action)); if (q.actor) rows = rows.filter((r) => r.actor === q.actor); if (q.search) rows = rows.filter((r) => textHit(r, q.search, ['summary', 'target', 'actor', 'action'])); if (q.date_from || q.date_to) rows = rows.filter((r) => inRange(r.created_at, q.date_from, q.date_to)); return paginate(rows, q, 'logs', { actors: [...new Set(DB.audit.map((r) => r.actor))] }); });
on('GET', '/api/admin/integrations', () => ok({ integrations: INTEGRATIONS }));
on('POST', '/api/admin/broadcast', ({ b }) => { if (!b.subject || !b.body) return fail(422, 'validation_failed', { subject: !b.subject ? ['required'] : undefined, body: !b.body ? ['required'] : undefined }); const pool = DB.users.filter((u) => u.email_notifications && u.email_verified_at && u.status === 'active' && (b.audience === 'has_balance' ? u.wallet_balance_cents > 0 : b.audience === 'has_exchange' ? u.exchanges_count + u.forex_connections > 0 : b.audience === 'no_exchange' ? !(u.exchanges_count + u.forex_connections) : true)); if (b.dry_run) return ok({ recipients: pool.length, dry_run: true }); DB.broadcasts.unshift({ id: DB.broadcasts.length + 1, subject: b.subject, to: b.audience, queued: pool.length, created_at: new Date().toISOString(), by: 'root@demo.invalid' }); audit('broadcast.send', `Gửi email "${b.subject}" tới ${pool.length} khách (${b.audience})`, 'broadcast'); save(); return { status: 202, data: { id: DB.broadcasts.length, queued: pool.length }, message: 'queued' }; });
on('GET', '/api/admin/broadcasts', () => ok({ broadcasts: DB.broadcasts }));
on('POST', '/api/admin/notify', ({ b }) => { const e = {}; if ((b.template || 'generic') === 'generic') { if (!b.subject || b.subject.length > 200) e.subject = ['invalid']; if (!b.body || b.body.length > 10000) e.body = ['invalid']; if (b.ctaUrl && !/^https?:\/\//.test(b.ctaUrl)) e.ctaUrl = ['invalid']; } if (!b.to) e.to = ['required']; if (Object.keys(e).length) return fail(422, 'validation_failed', e); const n = b.to === 'all' ? DB.users.filter((u) => u.email_notifications && u.email_verified_at && u.status === 'active').length : 1; DB.broadcasts.unshift({ id: DB.broadcasts.length + 1, subject: b.subject || b.template, to: b.to, queued: n, created_at: new Date().toISOString(), by: 'root@demo.invalid' }); audit('broadcast.send', `Gửi email "${b.subject || b.template}" tới ${b.to === 'all' ? n + ' khách' : b.to}`, 'broadcast'); save(); return { status: 202, data: { queued: n }, message: 'queued' }; });
const INTEGRATIONS = [
  { key: 'google_oauth', name: 'Google Sign-In (OAuth 2.0)', desc: 'Đăng nhập bằng Gmail cho App và admin.', configured: false, env: [{ name: 'GOOGLE_CLIENT_ID', set: false }, { name: 'GOOGLE_CLIENT_SECRET', set: false }], doc: ['google oauth', 'google'], used_by: ['/api/auth/google'] },
  { key: 'smtp', name: 'Gmail SMTP (App Password)', desc: 'Email xác minh, đặt lại mật khẩu, thông báo và gửi hàng loạt.', configured: true, env: [{ name: 'SMTP_USER', set: true }, { name: 'SMTP_APP_PASSWORD', set: true }, { name: 'MAIL_FROM_NAME', set: true }], doc: ['gmail app password', 'gmail'], used_by: ['/api/admin/notify', 'mail'] },
  { key: 'session', name: 'Session secret', desc: 'Ký cookie phiên đăng nhập.', configured: true, env: [{ name: 'SESSION_SECRET', set: true }], doc: ['tóm tắt', 'summary'], used_by: ['auth'] },
  { key: 'admins', name: 'Admin & root admin', desc: 'Email có quyền admin; tài khoản root duy nhất duyệt tiền.', configured: true, env: [{ name: 'ADMIN_EMAILS', set: true }, { name: 'ROOT_ADMIN_EMAIL', set: false }], doc: ['tóm tắt', 'summary'], used_by: ['/admin'] },
  { key: 'telegram', name: 'Telegram Bot', desc: 'Liên kết tài khoản khách, thông báo hoàn phí/rút tiền, cảnh báo admin (lead, lệnh rút, UID, lỗi).', configured: false, env: [{ name: 'TELEGRAM_BOT_TOKEN', set: false }, { name: 'TELEGRAM_BOT_USERNAME', set: false }, { name: 'TELEGRAM_WEBHOOK_SECRET', set: false }, { name: 'TELEGRAM_ADMIN_CHAT_ID', set: false }], doc: ['telegram'], used_by: ['consult', 'payouts', 'links'] },
  { key: 'gdrive', name: 'Google Drive (video duyệt ví)', desc: 'Lưu video xác minh ví on-chain.', configured: false, env: [{ name: 'GDRIVE_CLIENT_ID', set: false }, { name: 'GDRIVE_CLIENT_SECRET', set: false }], doc: ['google drive'], used_by: ['/admin/wallet-reviews'] },
  { key: 'ga4', name: 'Google Analytics 4', desc: 'Khách đang xem web và báo cáo 7 ngày trên Dashboard.', configured: false, env: [{ name: 'GA4_PROPERTY_ID', set: false }, { name: 'GA_SERVICE_ACCOUNT_FILE', set: false }], doc: ['ga4'], used_by: ['/admin'] },
  ...(isSupportedVenue('binance') ? [{ key: 'binance', name: 'Binance Broker API', desc: 'Kiểm UID và số liệu hoàn phí hằng ngày.', configured: false, env: [{ name: 'BINANCE_API_KEY', set: false }, { name: 'BINANCE_API_SECRET', set: false }], doc: ['crypto'], used_by: ['crypto payouts'] }] : []),
  ...(isSupportedVenue('okx') ? [{ key: 'okx', name: 'OKX Affiliate API', desc: 'Số liệu hoa hồng OKX.', configured: false, env: [{ name: 'OKX_API_KEY', set: false }, { name: 'OKX_API_SECRET', set: false }, { name: 'OKX_PASSPHRASE', set: false }], doc: ['crypto'], used_by: ['crypto payouts'] }] : []),
  { key: 'exness', name: 'Exness Partner API', desc: 'Đồng bộ tài khoản forex và Exness Turbo.', configured: false, env: [{ name: 'EXNESS_PARTNER_TOKEN', set: false }], doc: ['exness'], used_by: ['forex', 'exness-turbo'] },
  { key: 'wallet_reviewers', name: 'Người duyệt ví', desc: 'Danh sách email được mở trang Duyệt Ví.', configured: true, env: [{ name: 'WALLET_REVIEWERS', set: true }], doc: ['google drive', 'tóm tắt', 'summary'], used_by: ['/admin/wallet-reviews'] },
];

// customer e-mail system (screens/email.js): pacing + queue, automations, campaigns. Small, in memory, fixed numbers.
const EM = { seq: 3, cfg: { daily_limit: 500, transactional_reserve: 50, warmup_start: 50, warmup_step: 25, hourly_cap: 60, gap_min_s: 20, gap_max_s: 90, user_gap_hours: 48, user_week_max: 3, send_start_hour: 8, send_end_hour: 21 }, st: { bulk_cap_today: 150, sent_today: { transactional: 12, bulk: 96 }, sent_last_hour_bulk: 18, paused_until: null, pause_reason: null, pause_level: 0 }, autos: null, camps: null };
const emAuto = (key, category, name, trigger, subject, n) => ({ key, category, name, trigger, enabled: category === 'transactional', subject: { vi: '', en: '' }, intro: { vi: '', en: '' }, defaults: { subject, intro: { vi: 'Xin chào {{name}},', en: 'Hi {{name}},' } }, counts: { sent_total: n * 9, sent_7d: n, sent_30d: n * 4, queued: category === 'transactional' ? 0 : n % 5, failed: n % 3, unsubscribed: n % 4 } });
function emInit() {
  if (EM.autos) return;
  EM.autos = [
    emAuto('verify_email', 'transactional', { vi: 'Xác minh email', en: 'Verify e-mail' }, { vi: 'Ngay khi khách đăng ký', en: 'Right after sign-up' }, { vi: 'Xác minh email BackComTrader', en: 'Verify your BackComTrader e-mail' }, 41),
    emAuto('welcome_1', 'onboarding', { vi: 'Chào mừng #1: liên kết sàn', en: 'Welcome #1: link a broker' }, { vi: '1 ngày sau khi xác minh, nếu chưa liên kết sàn', en: '1 day after verifying, if no broker is linked' }, { vi: 'Bắt đầu nhận hoàn phí trong 3 bước', en: 'Start earning rebates in 3 steps' }, 22),
    emAuto('welcome_2', 'onboarding', { vi: 'Chào mừng #2: video hướng dẫn', en: 'Welcome #2: guide video' }, { vi: '4 ngày sau, nếu vẫn chưa liên kết', en: '4 days later, if still not linked' }, { vi: 'Xem cách mở tài khoản Exness nhận hoàn phí', en: 'How to open an Exness account with rebates' }, 15),
    emAuto('first_rebate', 'activity', { vi: 'Hoàn phí đầu tiên', en: 'First rebate' }, { vi: 'Khi khách nhận hoàn phí lần đầu', en: 'When a customer gets a first rebate' }, { vi: 'Bạn vừa nhận hoàn phí đầu tiên', en: 'Your first rebate is here' }, 9),
    emAuto('withdraw_reminder', 'activity', { vi: 'Nhắc rút tiền', en: 'Withdrawal reminder' }, { vi: 'Số dư đủ rút mà 14 ngày chưa rút', en: 'Balance can be withdrawn but untouched for 14 days' }, { vi: 'Bạn có tiền hoàn phí chờ rút', en: 'You have rebates ready to withdraw' }, 6),
    emAuto('pending_account', 'activity', { vi: 'Tài khoản đang chờ duyệt', en: 'Account awaiting approval' }, { vi: 'Tài khoản sàn chờ duyệt quá 3 ngày', en: 'A broker account pending for over 3 days' }, { vi: 'Tài khoản sàn của bạn đang được kiểm tra', en: 'Your broker account is being checked' }, 4),
    emAuto('monthly_report', 'monthly_report', { vi: 'Báo cáo hoàn phí tháng', en: 'Monthly rebate report' }, { vi: 'Ngày 1 mỗi tháng, 09:00', en: 'The 1st of each month, 09:00' }, { vi: 'Hoàn phí tháng {{month}} của bạn', en: 'Your rebates for {{month}}' }, 130),
    emAuto('promotions', 'promotions', { vi: 'Ưu đãi mới', en: 'New promotions' }, { vi: 'Khi có chương trình ưu đãi mới', en: 'When a new promotion starts' }, { vi: 'Ưu đãi mới từ BackComTrader', en: 'New offers from BackComTrader' }, 0),
  ];
  const iso = (ms) => new Date(Date.now() + ms).toISOString();
  const camp = (id, status, name, subject, seg, counts, extra = {}) => ({ id, name, subject, status, segment: seg, locale: '', body: 'Xin chào,\n\nĐây là **email demo**. [Xem chi tiết](/vi/khuyen-mai)\n\n- Ý thứ nhất\n- Ý thứ hai', image_url: '', cta_label: 'Mở App', cta_url: '/vi/app', created_at: iso(-3 * DAY), scheduled_at: null, started_at: null, finished_at: null, announcement_id: null, counts: { recipients: 0, queued: 0, sent: 0, failed: 0, skipped: 0, unsubscribed: 0, ...counts }, eta_at: null, ...extra });
  EM.camps = [
    camp(3, 'sending', 'Demo: Exness hoàn phí x2', 'Hoàn phí x2 cho tài khoản Exness mới', { type: 'not_backcom' }, { recipients: 412, queued: 268, sent: 140, failed: 2, skipped: 2, unsubscribed: 1 }, { started_at: iso(-DAY), eta_at: iso(2 * DAY) }),
    camp(2, 'done', 'Demo: Báo lịch nghỉ lễ', 'Lịch nghỉ lễ và thời gian xử lý rút tiền', { type: 'all' }, { recipients: 380, sent: 371, failed: 3, skipped: 6, unsubscribed: 4 }, { started_at: iso(-9 * DAY), finished_at: iso(-7 * DAY) }),
    camp(1, 'draft', '', 'Demo: Hướng dẫn rút tiền về ví', { type: 'active' }, {}),
  ];
}
const emPacing = () => {
  emInit();
  const h = new Date(Date.now() + 7 * 3600e3).getUTCHours(); const quiet = h < EM.cfg.send_start_hour || h >= EM.cfg.send_end_hour;
  const broadcast = EM.camps.filter((c) => c.status === 'sending').reduce((a, c) => a + c.counts.queued, 0);
  const queue = { transactional: 0, lifecycle: 14, broadcast, total_bulk: 14 + broadcast };
  return { config: { ...EM.cfg }, state: { ...EM.st, quiet_now: quiet, next_bulk_at: quiet ? null : new Date(Date.now() + 45e3).toISOString() }, queue, eta_at: queue.total_bulk ? new Date(Date.now() + Math.ceil(queue.total_bulk / 150) * DAY).toISOString() : null };
};
function emPool(seg, locale) {
  const s = seg || { type: 'all' };
  let rows = DB.users.filter((u) => u.email_verified_at && u.status === 'active');
  if (locale) rows = rows.filter((u) => (u.country === 'VN' ? 'vi' : 'en') === locale);
  let unmatched = [];
  if (s.type === 'not_backcom') rows = rows.filter((u) => !(u.exchanges_count + u.forex_connections));
  else if (s.type === 'active') rows = rows.filter((u) => u.total_backcom_cashback_amount_cents > 0 || u.id % 3 === 0);
  else if (s.type === 'broker') { const i = ['exness', 'xm', 'vantage'].indexOf(s.broker); rows = rows.filter((u) => u.id % 3 === Math.max(0, i)); }
  else if (s.type === 'inactive') rows = rows.filter((u) => !u.last_login_at || Date.parse(u.last_login_at) < Date.now() - (+s.days || 30) * DAY);
  else if (s.type === 'emails') { const want = (s.emails || []).map((e) => String(e).toLowerCase()); rows = rows.filter((u) => want.includes(u.email)); unmatched = want.filter((e) => !rows.some((u) => u.email === e)); }
  const recipients = rows.filter((u) => u.email_notifications).length;
  return { recipients, opted_out: rows.length - recipients, unmatched, eta_at: recipients ? new Date(Date.now() + Math.ceil(recipients / 150) * DAY).toISOString() : null };
}
const emEsc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function emHtml({ subject, body, image_url, cta_label, cta_url, locale }) {
  const inline = (t) => emEsc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2" style="color:#b8860b">$1</a>');
  const blocks = String(body || '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => {
    const img = p.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/); if (img) return `<p><img src="${emEsc(img[2])}" alt="${emEsc(img[1])}" style="max-width:100%;border-radius:8px"></p>`;
    const lines = p.split('\n'); if (lines.every((l) => l.startsWith('- '))) return `<ul>${lines.map((l) => `<li>${inline(l.slice(2))}</li>`).join('')}</ul>`;
    return `<p>${lines.map(inline).join('<br>')}</p>`;
  }).join('');
  const hi = locale === 'en' ? 'Hi Demo,' : 'Xin chào Demo,';
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${emEsc(subject)}</title></head><body style="margin:0;background:#f6f5f1;font-family:Arial,sans-serif;color:#121110"><div style="max-width:600px;margin:0 auto;padding:16px"><div style="background:#121110;color:#FFC72C;padding:16px 20px;border-radius:8px 8px 0 0;font-weight:700">BackComTrader <span style="color:#999;font-weight:400;font-size:12px">DEMO</span></div>${image_url ? `<img src="${emEsc(image_url)}" alt="" style="display:block;width:100%">` : ''}<div style="background:#fff;padding:20px;font-size:15px;line-height:1.6"><p>${hi}</p>${blocks}${cta_label && cta_url ? `<p><a href="${emEsc(cta_url)}" style="display:inline-block;background:#FFC72C;color:#121110;padding:10px 18px;border-radius:8px;font-weight:700;text-decoration:none">${emEsc(cta_label)}</a></p>` : ''}</div><p style="font-size:12px;color:#777;text-align:center">${locale === 'en' ? 'Unsubscribe' : 'Huỷ nhận email'} · BackComTrader</p></div></body></html>`;
  return { subject, html, size_bytes: new Blob([html]).size };
}
const emCamp = (id) => { emInit(); return EM.camps.find((c) => c.id === +id); };
const emCheck = (b) => { const e = {}; if (!b.subject) e.subject = ['required']; if (b.send && b.send !== 'draft' && !String(b.body || '').trim()) e.body = ['required']; if (b.cta_url && !/^(https?:\/\/|\/)\S*$/.test(b.cta_url)) e.cta_url = ['invalid_link']; if (b.send === 'schedule' && !(Date.parse(b.scheduled_at) > Date.now())) e.scheduled_at = ['in_past']; return Object.keys(e).length ? fail(422, 'validation_failed', e) : null; };
const emStart = (c, when) => { const n = emPool(c.segment, c.locale).recipients; c.counts = { recipients: n, queued: n, sent: 0, failed: 0, skipped: 0, unsubscribed: 0 }; if (when === 'now') { c.status = 'sending'; c.started_at = new Date().toISOString(); c.eta_at = new Date(Date.now() + Math.ceil(n / 150) * DAY).toISOString(); } else { c.status = 'scheduled'; c.scheduled_at = when; } };
const emFields = (b) => ({ name: b.name || '', subject: b.subject, body: b.body || '', image_url: b.image_url || '', cta_label: b.cta_label || '', cta_url: b.cta_url || '', segment: b.segment || { type: 'all' }, locale: b.locale || '' });
on('GET', '/api/admin/email/overview', () => ok({ smtp: { configured: true, host: 'smtp.gmail.com' }, pacing: emPacing() }));
on('PUT', '/api/admin/email/pacing', ({ b }) => { for (const k of Object.keys(EM.cfg)) if (b[k] !== undefined) EM.cfg[k] = +b[k]; return ok(emPacing()); });
on('POST', '/api/admin/email/pacing/resume', () => { EM.st.paused_until = null; EM.st.pause_reason = null; return ok(emPacing()); });
on('GET', '/api/admin/email/automations', () => { emInit(); return ok({ automations: EM.autos, job: { last_run_at: new Date(Date.now() - 6 * 60e3).toISOString(), next_at: new Date(Date.now() + 9 * 60e3).toISOString() } }); });
on('PUT', '/api/admin/email/automations/{key}', ({ p, b }) => { emInit(); const a = EM.autos.find((x) => x.key === p.key); if (!a) return fail(404, 'not_found'); if (b.enabled !== undefined) a.enabled = !!b.enabled; for (const l of ['vi', 'en']) { if (b['subject_' + l] !== undefined) a.subject[l] = b['subject_' + l]; if (b['intro_' + l] !== undefined) a.intro[l] = b['intro_' + l]; } return ok(a); });
on('GET', '/api/admin/email/automations/{key}/preview', ({ p, q }) => { emInit(); const a = EM.autos.find((x) => x.key === p.key); const l = q.locale === 'en' ? 'en' : 'vi'; return a ? ok(emHtml({ subject: a.subject[l] || a.defaults.subject[l], body: `${a.intro[l] || a.defaults.intro[l]}\n\n**${a.name[l]}**: ${a.trigger[l]}.`, cta_label: l === 'en' ? 'Open the app' : 'Mở App', cta_url: '/vi/app', locale: l })) : fail(404, 'not_found'); });
on('POST', '/api/admin/email/automations/{key}/test', () => ok({ to: 'root@demo.invalid' }));
on('GET', '/api/admin/email/campaigns', () => { emInit(); return ok({ campaigns: EM.camps.map(({ body, image_url, cta_label, cta_url, ...c }) => c) }); });
on('GET', '/api/admin/email/campaigns/{id}', ({ p }) => { const c = emCamp(p.id); return c ? ok(c) : fail(404, 'not_found'); });
on('POST', '/api/admin/email/campaigns', ({ b }) => { emInit(); const bad = emCheck(b); if (bad) return bad; const c = { id: ++EM.seq, status: 'draft', created_at: new Date().toISOString(), scheduled_at: null, started_at: null, finished_at: null, announcement_id: null, eta_at: null, counts: { recipients: 0, queued: 0, sent: 0, failed: 0, skipped: 0, unsubscribed: 0 }, ...emFields(b) }; if (b.send === 'now') emStart(c, 'now'); else if (b.send === 'schedule') emStart(c, b.scheduled_at); EM.camps.unshift(c); return { status: 201, data: c, message: 'created' }; });
on('PUT', '/api/admin/email/campaigns/{id}', ({ p, b }) => { const c = emCamp(p.id); if (!c) return fail(404, 'not_found'); if (!['draft', 'scheduled'].includes(c.status)) return fail(422, 'invalid_transition'); const bad = emCheck({ ...b, send: 'draft' }); if (bad) return bad; Object.assign(c, emFields(b)); return ok(c); });
on('POST', '/api/admin/email/campaigns/{id}/send', ({ p, b }) => { const c = emCamp(p.id); if (!c || !['draft', 'scheduled'].includes(c.status)) return fail(422, 'invalid_transition'); emStart(c, b.when === 'now' ? 'now' : b.when); return ok(c); });
on('POST', '/api/admin/email/campaigns/{id}/cancel', ({ p }) => { const c = emCamp(p.id); if (!c || !['sending', 'scheduled'].includes(c.status)) return fail(422, 'invalid_transition'); c.status = 'cancelled'; c.counts.queued = 0; c.finished_at = new Date().toISOString(); c.eta_at = null; return ok(c); });
on('DELETE', '/api/admin/email/campaigns/{id}', ({ p }) => { const c = emCamp(p.id); if (!c || !['draft', 'cancelled'].includes(c.status)) return fail(422, 'invalid_transition'); EM.camps = EM.camps.filter((x) => x !== c); return ok(null, 'deleted'); });
on('POST', '/api/admin/email/segment-count', ({ b }) => ok(emPool(b.segment, b.locale)));
on('POST', '/api/admin/email/preview', ({ b }) => ok(emHtml(b)));
on('POST', '/api/admin/email/test', ({ b }) => (b.subject ? ok({ to: 'root@demo.invalid' }) : fail(422, 'validation_failed', { subject: ['required'] })));
on('POST', '/api/admin/announcements/image', ({ b }) => ok({ url: b.file && W.Blob && b.file instanceof W.Blob ? URL.createObjectURL(b.file) : '/assets/img/brand/brokers/exness.webp' }));
on('POST', '/api/admin/announcements/{id}/email', ({ p, b }) => { emInit(); const c = { id: ++EM.seq, status: 'draft', created_at: new Date().toISOString(), scheduled_at: null, started_at: null, finished_at: null, announcement_id: +p.id, eta_at: null, counts: {}, ...emFields({ name: `Thông báo #${p.id}`, subject: `Demo: thông báo #${p.id}`, body: 'Nội dung thông báo (demo).', segment: b.segment, locale: b.locale }) }; emStart(c, 'now'); EM.camps.unshift(c); return { status: 201, data: { campaign: c }, message: 'created' }; });

// ------------------------------------------------------------------------------------------------ entry
export async function handle(method, path, q = {}, b = {}) {
  load();
  await new Promise((r) => setTimeout(r, 90 + Math.random() * 160));
  const clean = path.split('?')[0];
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = clean.match(r.re); if (!m) continue;
    const p = {}; r.keys.forEach((k, i) => { p[k] = decodeURIComponent(m[i + 1]); });
    try { return (await r.fn({ p, q, b: b || {} })) || ok(null); } catch (e) { console.error('[demo]', method, path, e); return fail(500, 'demo_error: ' + e.message); }
  }
  return fail(404, 'demo: no handler for ' + method + ' ' + clean);
}
export const DEMO = { code: DEMO_CODE };
