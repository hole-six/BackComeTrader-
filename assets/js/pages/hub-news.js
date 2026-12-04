/*! BackComTrader chart hub — "News" tab (module id "news").
 * Behaviour rebuilt from docs/research/rea/turtle-hub/analysis-news-bds/LEDGER.md (HUB-analysis-news-bds-55…76, 96…100);
 * no third-party code, text or data. A link directory: titles stay in their original language, links open the original
 * article, no article bodies are copied and nothing is AI-written.
 * Sections (URL param n_s): home · hot · news · analysis · community · video · repo · pred · picks · cal; topic feed
 * n_topic=<topic>, search n_q=, page n_page=, source filter n_src=, show-all n_all=1.
 * Data:
 *   browser, keyless (ACAO *): MarketWatch RSS (feeds.content.dowjones.io), GitHub search API (repos), Polymarket Gamma +
 *     CLOB prices-history, our live econ calendar /data/econ/econcal.{lang}.json (static copy /{lang}/tools/economic-calendar/econcal.json)
 *   our server jobs (static JSON, stubs in server/integrations/hub-news.mjs, contract src/api/hub.md):
 *     /data/news/feed.json (RSS aggregator), /data/news/earnings.json, /data/news/vn-events.json, /data/news/kalshi.json,
 *     /data/news/picks.json (editor-curated)
 */
(function () {
  'use strict';

  // =============================== pure core ===============================
  var HOT_MIN_SOURCES = 2;          // HUB-64: hot = ≥ 2 distinct sources on the same story within 6 h
  var HOT_WINDOW = 6 * 3600;
  var BIG_RE = /FOMC|CPI|Inflation|Non-Farm|NFP|Payroll|Interest Rate|Rate Decision|GDP|Unemployment|PCE/i;
  function countdown(sec, lang) {
    if (!(sec > 0)) return '';
    var en = lang === 'en', d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60);
    var pre = en ? 'in ' : 'còn ', mm = en ? 'm' : 'p';
    if (d >= 1) return pre + d + 'd' + (h > 0 ? h + 'h' : '');
    if (sec >= 3600) return pre + Math.floor(sec / 3600) + 'h' + (m < 10 ? '0' : '') + m + mm;
    return pre + m + mm;
  }
  function isBig(title) { return BIG_RE.test(String(title || '')); }
  // HUB-70 hot window: macro event with a forecast and no actual, from 2 min before to 90 min after (seconds)
  function isHot(ev, now) {
    var k = ev.kind || 'macro';
    if (k !== 'macro' || !ev.forecast || ev.forecast === '—' || (ev.actual && ev.actual !== '—')) return false;
    return now >= ev.ts - 120 && now <= ev.ts + 5400;
  }
  function ccyFallback(saved, list) { return saved === 'ALL' || list.indexOf(saved) >= 0 ? saved : list.indexOf('USD') >= 0 ? 'USD' : 'ALL'; }
  // HUB-67: currency narrows only macro rows; a missing kind means macro
  function calFilter(events, kind, ccy) {
    return events.filter(function (e) {
      var k = e.kind || 'macro';
      if (kind !== 'ALL' && k !== kind) return false;
      if (ccy !== 'ALL' && k === 'macro' && e.ccy !== ccy) return false;
      return true;
    });
  }
  // HUB-58 new-items poll descriptor (null = no poll)
  function freshQuery(live) {
    if (!live || (live.page && live.page > 1) || (live.q && String(live.q).trim())) return null;
    var sp = new URLSearchParams();
    sp.set('since', live.since || '7d'); sp.set('after', live.after);
    ['tier', 'category', 'source'].forEach(function (k) { if (live[k]) sp.set(k, live[k]); });
    if (live.urgency) sp.set('urgency', '1');
    if (live.show_all) sp.set('show_all', '1');
    return 'new_count?' + sp.toString();
  }
  function relTime(sec, now, lang) {
    var d = Math.max(0, now - sec), en = lang === 'en';
    if (d < 3600) return Math.max(1, Math.floor(d / 60)) + (en ? ' min' : ' phút');
    if (d < 86400) return Math.floor(d / 3600) + (en ? ' h' : ' giờ');
    if (d < 86400 * 60) return Math.floor(d / 86400) + (en ? ' d' : ' ngày');
    return new Date(sec * 1000).toISOString().slice(0, 10);
  }
  var STOP = { the: 1, a: 1, an: 1, of: 1, to: 1, in: 1, on: 1, for: 1, and: 1, is: 1, as: 1, at: 1, by: 1, with: 1, from: 1, its: 1, after: 1, says: 1, '—': 1 };
  function tokens(t) {
    return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').split(/[^a-z0-9%$]+/)
      .filter(function (w) { return w.length > 2 && !STOP[w]; });
  }
  function jaccard(a, b) {
    if (!a.length || !b.length) return 0;
    var sa = {}, inter = 0, uni = 0, k; a.forEach(function (w) { sa[w] = 1; });
    var sb = {}; b.forEach(function (w) { sb[w] = 1; });
    for (k in sa) { uni++; if (sb[k]) inter++; } for (k in sb) if (!sa[k]) uni++;
    return inter / uni;
  }
  // deterministic clustering on normalised title tokens; returns items with .cluster and .hot
  // token set + size, for jaccard() without rebuilding both sets on every comparison (same value)
  function tokenSet(tk) { var o = new Set(tk); return { o: o, u: Array.from(o), n: o.size }; }
  function jaccardSet(a, b) {
    if (!a.n || !b.n) return 0;
    var s = a.n <= b.n ? a : b, l = s === a ? b : a, inter = 0;
    for (var i = 0; i < s.u.length; i++) if (l.o.has(s.u[i])) inter++;
    return inter / (a.n + b.n - inter);
  }
  function clusterItems(items) {
    var sorted = items.slice().sort(function (a, b) { return b.ts - a.ts; }), clusters = [], lo = 0;
    sorted.forEach(function (it) {
      var tk = tokens(it.title), ts = tokenSet(tk), best = null;
      // clusters are created newest first, so the ones within HOT_WINDOW of this (older) item are a tail of the list
      while (lo < clusters.length && clusters[lo].ts - it.ts > HOT_WINDOW) lo++;
      for (var i = lo; i < clusters.length; i++) { var c = clusters[i]; if (Math.abs(c.ts - it.ts) <= HOT_WINDOW && jaccardSet(c.set, ts) >= 0.5) { best = c; break; } }
      if (!best) { best = { ts: it.ts, tk: tk, items: [], sources: {} }; Object.defineProperty(best, 'set', { value: ts, enumerable: false }); clusters.push(best); }
      best.items.push(it); best.sources[it.source] = 1; it.cluster = best;
    });
    clusters.forEach(function (c) { c.n = Object.keys(c.sources).length; c.items.forEach(function (it) { it.hot = c.n >= HOT_MIN_SOURCES; }); });
    return clusters;
  }
  var TOPIC_RULES = [
    ['crypto', /bitcoin|btc\b|crypto|ethereum|\beth\b|solana|stablecoin|blockchain|defi|binance|coinbase|token|altcoin|tiền số|tiền mã hóa/i],
    ['geopolitics', /war\b|tariff|sanction|china|russia|ukraine|israel|iran|gaza|nato|election|white house|trump|xi jinping|putin|geopolit|military|thuế quan|chiến sự/i],
    ['vn-biz', /vietnam|việt nam|vn-index|vnindex|hose|hnx|doanh nghiệp|chứng khoán|vingroup|fpt|vinamilk/i],
    ['tech', /\bai\b|artificial intelligence|nvidia|apple|microsoft|google|alphabet|meta\b|amazon|tesla|chip|semiconductor|openai|software|tech/i],
    ['markets', /.*/]
  ];
  function topicOf(title) { for (var i = 0; i < TOPIC_RULES.length; i++) if (TOPIC_RULES[i][1].test(title)) return TOPIC_RULES[i][0]; return 'markets'; }
  function parseRss(xml, source, tier) {
    var doc = new DOMParser().parseFromString(xml, 'text/xml'), out = [];
    doc.querySelectorAll('item, entry').forEach(function (n) {
      var g = function (s) { var e = n.querySelector(s); return e ? (e.textContent || '').trim() : ''; };
      var link = g('link') || ((n.querySelector('link') || {}).getAttribute ? n.querySelector('link').getAttribute('href') : '');
      var ts = Date.parse(g('pubDate') || g('published') || g('updated')) / 1000;
      var title = g('title');
      if (title && link && ts) out.push({ title: title, url: link, source: source, ts: ts, tier: tier, topic: topicOf(title) });
    });
    return out;
  }
  var CORE = { countdown: countdown, isBig: isBig, isHot: isHot, ccyFallback: ccyFallback, calFilter: calFilter, freshQuery: freshQuery, relTime: relTime, tokens: tokens, jaccard: jaccard, clusterItems: clusterItems, topicOf: topicOf, HOT_MIN_SOURCES: HOT_MIN_SOURCES };
  if (typeof module !== 'undefined' && module.exports) module.exports = CORE;
  if (typeof window === 'undefined') return;
  CORE.parseRss = parseRss;
  window.BCHubNewsCore = CORE;

  // =============================== UI ===============================
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  var DATA = '/data/news/';
  var MW = 'https://feeds.content.dowjones.io/public/rss/';
  var RSS_FEEDS = [['mw_topstories', 'MarketWatch', 'news'], ['mw_realtimeheadlines', 'MarketWatch', 'news'], ['mw_bulletins', 'MarketWatch', 'news'], ['mw_marketpulse', 'MarketWatch', 'analysis']];
  var GH_TOPICS = ['algorithmic-trading', 'trading-bot', 'quantitative-finance'];
  var PER_PAGE = 50;
  var SECTIONS = [
    ['home', 'Trang chủ', 'Home', '<path d="M3 11l9-7 9 7v9H5v-9"/>'],
    ['hot', 'Tin nổi bật', 'Hot', '<path d="M12 3c1 4 6 6 6 11a6 6 0 01-12 0c0-3 2-4 2-7 2 1 3 2 4 4 0-3-1-5 0-8z"/>'],
    ['news', 'Tin tức', 'News', '<path d="M4 5h13v14H6a2 2 0 01-2-2zM17 9h3v8a2 2 0 01-2 2M7 9h7M7 13h7"/>'],
    ['analysis', 'Phân tích', 'Analysis', '<path d="M4 20V10M10 20V4M16 20v-7"/>'],
    ['community', 'Cộng đồng', 'Community', '<path d="M8 11a3 3 0 100-6 3 3 0 000 6zM2 20a6 6 0 0112 0M16 11a3 3 0 100-6M22 20a6 6 0 00-6-6"/>'],
    ['video', 'Video', 'Video', '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M10 9l5 3-5 3z"/>'],
    ['repo', 'Repo', 'Repo', '<path d="M8 6l-6 6 6 6M16 6l6 6-6 6"/>'],
    ['pred', 'Dự đoán', 'Predictions', '<path d="M4 19h16M6 15l4-5 3 3 5-7"/>'],
    ['picks', 'Đề xuất đọc', 'Reading picks', '<path d="M5 4h10l4 4v12H5zM9 12h6M9 16h4"/>'],
    ['cal', 'Lịch sự kiện', 'Calendar', '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>']
  ];
  var TIERS = { news: ['Tin tức', 'News'], analysis: ['Phân tích', 'Analysis'], community: ['Cộng đồng', 'Community'], video: ['Video', 'Video'], repo: ['Repo', 'Repo'] };
  var TOPICS = [['geopolitics', 'Địa chính trị', 'Geopolitics'], ['markets', 'Thị trường', 'Markets'], ['crypto', 'Crypto', 'Crypto'], ['tech', 'Công nghệ', 'Tech'],
    ['vn-biz', 'Doanh nghiệp VN', 'VN business'], ['vn-policy', 'Chính sách VN', 'VN policy'], ['vn-society', 'Xã hội VN', 'VN society'], ['philosophy', 'Tư duy', 'Thinking']];
  var FLAGS = { USD: '🇺🇸', EUR: '🇪🇺', GBP: '🇬🇧', JPY: '🇯🇵', AUD: '🇦🇺', CAD: '🇨🇦', CHF: '🇨🇭', NZD: '🇳🇿', CNY: '🇨🇳', VND: '🇻🇳' };

  function mount(el, ctx) {
    var L = ctx.lang === 'en' ? 'en' : 'vi', T = function (vi, en) { return L === 'en' ? en : vi; }, signal = ctx.signal;
    function now() { return Date.now() / 1000; }
    function getJson(url, fresh) { return fetch(url, { signal: signal, cache: fresh ? 'no-cache' : 'default', headers: { accept: 'application/json' } }).then(function (r) { if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; } return r.json(); }); }
    function getText(url, fresh) { var d = ctx.data || window.BCHubData; if (d && typeof d.text === 'function') return d.text(url, { signal: signal, fresh: fresh }); return fetch(url, { signal: signal, cache: fresh ? 'no-cache' : 'default' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }); }
    function pubJson(url) { var d = ctx.data || window.BCHubData; if (d && typeof d.json === 'function') return d.json(url, { signal: signal }); return getJson(url); }

    el.innerHTML = '<div class="nw">' +
      '<header class="nw-head"><div class="nw-r1"><span class="nw-brand"><svg viewBox="0 0 24 24"><path d="M4 5h13v14H6a2 2 0 01-2-2zM17 9h3v8a2 2 0 01-2 2M7 9h7M7 13h7"/></svg><b>' + T('Tin tức', 'News') + '</b></span>' +
        '<form class="nw-search" role="search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><input type="search" name="q" autocomplete="off" placeholder="' + T('Tìm tiêu đề hoặc nguồn', 'Search titles or sources') + '" aria-label="' + T('Tìm tin', 'Search news') + '"><div class="nw-sugg" role="listbox" hidden></div></form></div>' +
        '<nav class="nw-nav" aria-label="' + T('Mục tin', 'Sections') + '">' + SECTIONS.map(function (s) { return '<a href="#" data-sec="' + s[0] + '" class="nw-pill' + (s[0] === 'hot' ? ' nw-hotp' : '') + '"><svg viewBox="0 0 24 24">' + s[3] + '</svg>' + (L === 'en' ? s[2] : s[1]) + '</a>'; }).join('') + '</nav></header>' +
      '<main class="nw-main" data-main></main><button class="nw-fresh" data-fresh hidden></button>' +
      '<footer class="nw-foot">' + T('Danh bạ liên kết: tiêu đề giữ nguyên ngôn ngữ gốc, bấm để đọc bài trên trang nguồn. Không sao chép nội dung bài, không có nội dung do AI viết.', 'A link directory: titles stay in their original language; click to read on the source site. No article text is copied and nothing is AI-written.') + '</footer></div>';
    var root = el.firstChild, main = root.querySelector('[data-main]'), nav = root.querySelector('.nw-nav'), freshBtn = root.querySelector('[data-fresh]');
    var cleanups = [];
    function onCleanup(f) { cleanups.push(f); }

    // ---------- feed loading ----------
    var feed = null;
    function loadFeed(fresh) {
      if (feed && !fresh) return Promise.resolve(feed);
      var jobs = RSS_FEEDS.map(function (f) { return getText(MW + f[0], fresh).then(function (x) { return parseRss(x, f[1], f[2]); }).catch(function () { return []; }); });
      jobs.push(getJson(DATA + 'feed.json', fresh).then(function (j) { return (j.items || j).map(function (it) { return { title: it.title, url: it.url, source: it.source, ts: it.ts > 1e12 ? it.ts / 1000 : it.ts, tier: it.tier || 'news', topic: it.topic || topicOf(it.title) }; }); }).catch(function () { return []; }));
      jobs.push(repoItems(fresh));
      function merge(parts) {
        var seen = {}, items = [];
        parts.forEach(function (p) { (p || []).forEach(function (it) { var k = it.url.replace(/[?#].*$/, ''); if (seen[k]) return; seen[k] = 1; items.push(it); }); });
        items.sort(function (a, b) { return b.ts - a.ts; });
        clusterItems(items);
        return items;
      }
      var all = Promise.all(jobs).then(function (parts) { feed = merge(parts); return feed; });
      if (fresh) return all;
      // first paint (owner 2026-12-04 "laggy"): our own feed.json (the bulk of the items) plus whatever else answered within
      // 400 ms of it; the external RSS / GitHub parts that come later are merged in when they arrive (re-rendered in place
      // while the reader has not scrolled or clicked yet; otherwise they show up on the next view)
      var got = jobs.map(function (j) { var box = { v: null }; j.then(function (v) { box.v = v; }); return box; });
      var early = jobs[RSS_FEEDS.length].then(function () { return new Promise(function (r) { setTimeout(r, 400); }); })
        .then(function () { return { partial: true, items: merge(got.map(function (b) { return b.v; })) }; });
      return Promise.race([all.then(function (items) { return { items: items }; }), early]).then(function (r) {
        if (r.partial) { feed = r.items; all.then(function () { if (!touched && st().s !== 'cal' && st().s !== 'pred' && st().s !== 'picks') render(); }); }
        return r.items;
      });
    }
    var touched = false;
    ['scroll', 'click', 'keydown', 'touchstart'].forEach(function (ev) { root.addEventListener(ev, function () { touched = true; }, { passive: true, capture: true, signal: signal }); });
    function repoItems(fresh) {
      var key = 'bct.news.repos';
      try { var c = JSON.parse(sessionStorage.getItem(key) || 'null'); if (c && !fresh && Date.now() - c.t < 10 * 60e3) return Promise.resolve(c.items); } catch (e) { /* storage blocked */ }
      return Promise.all(GH_TOPICS.map(function (tp) { return pubJson('https://api.github.com/search/repositories?q=topic:' + tp + '&sort=updated&order=desc&per_page=20').catch(function () { return { items: [] }; }); }))
        .then(function (res) {
          var items = [];
          res.forEach(function (r) { (r.items || []).forEach(function (x) { items.push({ title: x.full_name + (x.description ? ' — ' + x.description : ''), url: x.html_url, source: 'GitHub', ts: Date.parse(x.pushed_at || x.updated_at) / 1000, tier: 'repo', topic: /crypto|bitcoin|defi|binance/i.test(x.description || x.full_name) ? 'crypto' : 'tech', stars: x.stargazers_count }); }); });
          try { sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), items: items })); } catch (e) { /* ignore */ }
          return items;
        });
    }

    // ---------- routing ----------
    function st() {
      return { s: ctx.param('n_s') || 'home', topic: ctx.param('n_topic') || '', q: ctx.param('n_q') || '', page: Math.max(1, +(ctx.param('n_page') || 1)), src: ctx.param('n_src') || '', all: ctx.param('n_all') === '1' };
    }
    function go(p) {
      ['n_s', 'n_topic', 'n_q', 'n_page', 'n_src', 'n_all'].forEach(function (k) { ctx.setParam(k, p[k] != null && p[k] !== '' ? String(p[k]) : null); });
      render();
    }
    function setActive(s) {
      nav.querySelectorAll('[data-sec]').forEach(function (a) { var on = a.getAttribute('data-sec') === s; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
      keepPillVisible();
    }
    // HUB-60: pin to 0 when the active pill fits in the first screen width, else centre it
    function keepPillVisible() {
      var a = nav.querySelector('.on'); if (!a) return;
      if (a.offsetLeft + a.offsetWidth <= nav.clientWidth) nav.scrollLeft = 0;
      else nav.scrollLeft = a.offsetLeft - (nav.clientWidth - a.offsetWidth) / 2;
    }
    var ro = new ResizeObserver(keepPillVisible); ro.observe(nav); onCleanup(function () { ro.disconnect(); });
    document.addEventListener('visibilitychange', keepPillVisible, { signal: signal });

    var live = null, timers = [];
    function clearTimers() { timers.splice(0).forEach(function (t) { if (typeof t === 'function') t(); else clearInterval(t); clearTimeout(t); }); }
    function render() {
      clearTimers(); freshBtn.hidden = true; live = null;
      var s = st(); setActive(s.topic || s.q ? '' : s.s);
      root.scrollTop = 0;
      if (s.s === 'cal') return renderCal();
      if (s.s === 'pred') return renderPred();
      if (s.s === 'picks') return renderPicks();
      main.innerHTML = '<p class="nw-load"><span class="nw-skel"></span><span class="nw-skel"></span><span class="nw-skel"></span></p>';
      loadFeed().then(function (items) {
        if (s.topic || s.q || s.src) renderList(items, s);
        else if (s.s === 'home') renderHome(items);
        else renderTier(items, s.s);
        startFresh(items, s);
      }).catch(function () { main.innerHTML = '<p class="nw-none">' + T('Không tải được tin, thử lại sau.', 'Could not load news, try again later.') + '</p>'; });
    }
    function inWindow(items, all) { var cut = now() - 7 * 86400; return all ? items : items.filter(function (it) { return it.ts >= cut || it.tier === 'repo'; }); }
    function tierBadge(t) { return '<span class="nw-tier nw-t-' + esc(t) + '">' + esc((TIERS[t] || [t, t])[L === 'en' ? 1 : 0]) + '</span>'; }
    function topicName(k) { var t = TOPICS.find(function (x) { return x[0] === k; }); return t ? (L === 'en' ? t[2] : t[1]) : k; }
    function link(it, cls) { return '<a class="' + (cls || 'nw-ttl') + '" href="' + esc(it.url) + '" target="_blank" rel="noopener noreferrer nofollow">' + esc(it.title) + '</a>'; }
    function itemRow(it, first) {
      return '<li class="nw-it">' + (first && it.hot ? '<span class="nw-fire" aria-hidden="true">🔥</span>' : '') + '<div>' + tierBadge(it.tier) + link(it) +
        '<p class="nw-meta"><a href="#" data-src="' + esc(it.source) + '">' + esc(it.source) + '</a> · ' + relTime(it.ts, now(), L) + (it.cluster && it.cluster.n > 1 ? ' · <span class="nw-rel" title="' + T('Nhiều nguồn cùng đưa tin', 'Covered by several sources') + '">★ ' + it.cluster.n + '</span>' : '') + '</p></div></li>';
    }
    function topicCards(items) {
      return '<div class="nw-topics">' + TOPICS.map(function (tp) {
        var list = items.filter(function (it) { return it.topic === tp[0]; });
        if (!list.length) return '';
        var firstHot = -1; list.slice(0, 5).some(function (it, i) { if (it.hot) { firstHot = i; return true; } return false; });
        return '<section class="nw-card"><h2><a href="#" data-topic="' + tp[0] + '">' + topicName(tp[0]) + ' →</a></h2><ul>' + list.slice(0, 5).map(function (it, i) { return itemRow(it, i === firstHot); }).join('') + '</ul><a href="#" class="nw-more" data-topic="' + tp[0] + '">' + T('Xem thêm →', 'More →') + '</a></section>';
      }).join('') + '</div>';
    }
    function hotCard(items) {
      var day = now() - 86400, hot = items.filter(function (it) { return it.hot && it.ts >= day; });
      var seen = {}; hot = hot.filter(function (it) { if (seen[it.cluster.ts]) return false; seen[it.cluster.ts] = 1; return true; });
      if (!hot.length) return '';
      var row = function (it) { return '<li>' + link(it) + '<time>' + relTime(it.ts, now(), L) + '</time></li>'; };
      return '<section class="nw-hot"><h2>🔥 ' + T('Tin nổi bật — ' + hot.length + ' tin 24 giờ qua', 'Hot — ' + hot.length + ' stories in 24 h') + '</h2><ul>' + hot.slice(0, 5).map(row).join('') + '</ul>' +
        (hot.length > 5 ? '<details><summary>▸ ' + T('Xem thêm ' + (hot.length - 5) + ' tin nổi bật', 'Show ' + (hot.length - 5) + ' more hot stories') + '</summary><ul>' + hot.slice(5).map(row).join('') + '</ul></details>' : '') + '</section>';
    }
    // HUB-56 deterministic "market focus": top clusters by source count (hidden when none qualifies)
    function focusCard(items) {
      var day = now() - 86400, cl = [], seen = {};
      items.forEach(function (it) { var c = it.cluster; if (c && c.n >= HOT_MIN_SOURCES && it.ts >= day && !seen[c.ts]) { seen[c.ts] = 1; cl.push(c); } });
      cl.sort(function (a, b) { return b.n - a.n || b.ts - a.ts; }); cl = cl.slice(0, 5);
      if (cl.length < 3) return '';
      return '<section class="nw-card nw-focus"><h2>🎯 ' + T('Tâm điểm hôm nay', 'In focus today') + ' <small class="nw-mute">' + T('(theo số nguồn cùng đưa tin)', '(by number of sources covering it)') + '</small></h2><ul>' + cl.map(function (c) {
        var it = c.items[0], t = it.title, dir = /\b(rise|rises|gain|jump|surge|rall|record high|beat|soar)/i.test(t) ? 'up' : /\b(fall|falls|drop|slump|plunge|slide|miss|tumble|sink)/i.test(t) ? 'dn' : 'flat';
        return '<li><span class="nw-dir nw-d-' + dir + '">' + (dir === 'up' ? '▲' : dir === 'dn' ? '▼' : '■') + '</span><span class="nw-tag">' + esc(topicName(it.topic)) + '</span>' + link(it) + ' <span class="nw-mute">· ' + c.n + T(' nguồn', ' sources') + '</span></li>';
      }).join('') + '</ul></section>';
    }
    function renderHome(items) {
      var w = inWindow(items, st().all);
      main.innerHTML = focusCard(w) + hotCard(w) + topicCards(w.filter(function (it) { return it.tier !== 'repo'; })) +
        '<p class="nw-all"><a href="#" data-all>' + T('Xem toàn bộ tin (gồm tin cũ hơn 7 ngày)', 'See every item (including older than 7 days)') + '</a></p>';
    }
    function renderTier(items, s) {
      var w = inWindow(items, st().all), list = s === 'hot' ? w.filter(function (it) { return it.hot; }) : w.filter(function (it) { return it.tier === s; });
      var name = (SECTIONS.find(function (x) { return x[0] === s; }) || [])[L === 'en' ? 2 : 1];
      var crumb = '<nav class="nw-crumb"><a href="#" data-sec="home">' + T('Trang chủ', 'Home') + '</a> / ' + esc(name) + '</nav>';
      if (!list.length) { main.innerHTML = crumb + emptyNote(s); return; }
      main.innerHTML = crumb + (s === 'repo' || s === 'hot' ? '<section class="nw-card"><ul>' + list.slice(0, 60).map(function (it) { return itemRow(it, s === 'hot'); }).join('') + '</ul></section>' : topicCards(list));
    }
    function emptyNote(s) {
      var why = s === 'community' || s === 'video' ? T('Nguồn cộng đồng và video (Reddit, YouTube RSS) chạy qua máy chủ của chúng tôi và đang được thiết lập.', 'Community and video sources (Reddit, YouTube RSS) run through our server and are being set up.')
        : s === 'hot' ? T('Chưa có câu chuyện nào được từ ' + HOT_MIN_SOURCES + ' nguồn trở lên cùng đưa tin trong 6 giờ.', 'No story has been covered by ' + HOT_MIN_SOURCES + '+ sources within 6 hours yet.')
        : T('Chưa có tin trong mục này.', 'Nothing in this section yet.');
      return '<div class="nw-empty"><img src="/assets/img/icons3d/bc-ic-announcement-256.webp" alt="" width="64" height="64" loading="lazy" onerror="this.remove()"><p>' + why + '</p></div>';
    }
    function renderList(items, s) {
      var list = inWindow(items, s.all), title;
      if (s.topic) { list = list.filter(function (it) { return it.topic === s.topic; }); title = topicName(s.topic); }
      if (s.src) { list = list.filter(function (it) { return it.source === s.src; }); title = s.src; }
      if (s.q) { var qq = s.q.toLowerCase(); list = list.filter(function (it) { return (it.title + ' ' + it.source).toLowerCase().indexOf(qq) >= 0; }); title = T('Tìm: ', 'Search: ') + s.q; }
      var pages = Math.max(1, Math.ceil(list.length / PER_PAGE)), p = Math.min(s.page, pages), slice = list.slice((p - 1) * PER_PAGE, p * PER_PAGE);
      main.innerHTML = '<nav class="nw-crumb"><a href="#" data-sec="home">' + T('Trang chủ', 'Home') + '</a> / ' + esc(title) + '</nav><p class="nw-count">' + list.length + T(' kết quả • trang ', ' results • page ') + p + '/' + pages + '</p>' +
        '<ol class="nw-flat">' + slice.map(function (it) {
          return '<li><p class="nw-meta">' + tierBadge(it.tier) + '<span class="nw-topic">' + esc(topicName(it.topic)) + '</span>' + (it.cluster && it.cluster.n > 1 ? '<span class="nw-rel">★</span>' : '') + '<a href="#" data-src="' + esc(it.source) + '">' + esc(it.source) + '</a> · ' + relTime(it.ts, now(), L) + '</p><h3>' + link(it) + '</h3></li>';
        }).join('') + '</ol>' +
        '<nav class="nw-pager">' + (p > 1 ? '<a href="#" data-page="' + (p - 1) + '">← ' + T('Trước', 'Previous') + '</a>' : '<span></span>') + (p < pages ? '<a href="#" data-page="' + (p + 1) + '">' + T('Sau', 'Next') + ' →</a>' : '') + '</nav>' +
        (!s.all ? '<p class="nw-all"><a href="#" data-all>' + T('Xem cả tin cũ hơn 7 ngày', 'Include items older than 7 days') + '</a></p>' : '');
    }
    // HUB-58 "N new items" pill (client-side: re-fetch our sources and count items newer than the baseline under the same filters)
    function startFresh(items, s) {
      live = { after: items.length ? new Date(items[0].ts * 1000).toISOString() : new Date().toISOString(), page: s.page, q: s.q, since: '7d', tier: TIERS[s.s] ? s.s : '', category: s.topic, source: s.src, urgency: s.s === 'hot', show_all: s.all };
      if (!freshQuery(live)) return;
      var base = items.length ? items[0].ts : now();
      function match(it) { return (!live.tier || it.tier === live.tier) && (!live.category || it.topic === live.category) && (!live.source || it.source === live.source) && (!live.urgency || it.hot); }
      function check() {
        loadFeed(true).then(function (all) {
          var n = all.filter(function (it) { return it.ts > base && match(it); }).length;
          freshBtn.hidden = !n; freshBtn.textContent = '↑ ' + n + T(' tin mới', ' new items');
        }).catch(function () {});
      }
      var first = setTimeout(function () { check(); timers.push(ctx.every(check, 60000)); }, 60000);
      timers.push(first);
      var vis = function () { if (document.visibilityState === 'visible') check(); };
      document.addEventListener('visibilitychange', vis);
      timers.push(function () { document.removeEventListener('visibilitychange', vis); });
    }
    freshBtn.addEventListener('click', function () { freshBtn.hidden = true; loadFeed(true).then(render); }, { signal: signal });

    // ---------- search + suggest (HUB-59) ----------
    var form = root.querySelector('.nw-search'), inp = form.querySelector('input'), sugg = form.querySelector('.nw-sugg'), sgT = 0, sgHide = 0, sgIdx = -1, sgSeq = 0;
    function suggest() {
      var qv = inp.value.trim(), seq = ++sgSeq;
      if (qv.length < 2) { sugg.hidden = true; return; }
      loadFeed().then(function (items) {
        if (seq !== sgSeq) return;  // drop out-of-order results
        var qq = qv.toLowerCase(), m = items.filter(function (it) { return (it.title + ' ' + it.source).toLowerCase().indexOf(qq) >= 0; }).slice(0, 8);
        sgIdx = -1;
        sugg.innerHTML = m.length ? m.map(function (it) { return '<a role="option" href="' + esc(it.url) + '" target="_blank" rel="noopener noreferrer nofollow"><b>' + esc(it.title) + '</b><span>' + esc(it.source) + '</span></a>'; }).join('') : '<p class="nw-mute">' + T('Không có gợi ý', 'No suggestions') + '</p>';
        sugg.hidden = false;
      });
    }
    inp.addEventListener('input', function () { clearTimeout(sgT); sgT = setTimeout(suggest, 180); }, { signal: signal });
    inp.addEventListener('focus', suggest, { signal: signal });
    inp.addEventListener('blur', function () { sgHide = setTimeout(function () { sugg.hidden = true; sgIdx = -1; }, 150); }, { signal: signal });
    inp.addEventListener('keydown', function (e) {
      var opts = sugg.querySelectorAll('a[role=option]');
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && opts.length && !sugg.hidden) { e.preventDefault(); sgIdx = (sgIdx + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length; opts.forEach(function (o, i) { o.classList.toggle('on', i === sgIdx); o.setAttribute('aria-selected', String(i === sgIdx)); }); }
      else if (e.key === 'Enter' && sgIdx >= 0 && opts[sgIdx] && !sugg.hidden) { e.preventDefault(); window.open(opts[sgIdx].href, '_blank', 'noopener'); sugg.hidden = true; }
      else if (e.key === 'Escape') { if (!sugg.hidden) e.preventDefault(); sugg.hidden = true; sgIdx = -1; }
    }, { signal: signal });
    sugg.addEventListener('mousedown', function (e) { e.preventDefault(); clearTimeout(sgHide); }, { signal: signal });
    form.addEventListener('submit', function (e) { e.preventDefault(); sugg.hidden = true; var qv = inp.value.trim(); go({ n_s: 'home', n_q: qv }); }, { signal: signal });

    root.addEventListener('click', function (e) {
      var a = e.target.closest('[data-sec]'); if (a) { e.preventDefault(); inp.value = ''; go({ n_s: a.getAttribute('data-sec') }); return; }
      var t = e.target.closest('[data-topic]'); if (t) { e.preventDefault(); go({ n_s: 'home', n_topic: t.getAttribute('data-topic') }); return; }
      var sc = e.target.closest('[data-src]'); if (sc) { e.preventDefault(); go({ n_s: 'home', n_src: sc.getAttribute('data-src') }); return; }
      var pg = e.target.closest('[data-page]'); if (pg) { e.preventDefault(); var s = st(); go({ n_s: s.s, n_topic: s.topic, n_q: s.q, n_src: s.src, n_all: s.all ? 1 : '', n_page: pg.getAttribute('data-page') }); return; }
      if (e.target.closest('[data-all]')) { e.preventDefault(); var s2 = st(); go({ n_s: s2.s, n_topic: s2.topic, n_q: s2.q, n_src: s2.src, n_all: 1 }); }
    }, { signal: signal });

    // ---------- calendar (HUB-66…71): reuses our econ-calendar snapshot ----------
    var DOW = { vi: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] };
    function ictParts(ts) { var d = new Date(ts * 1000 + 7 * 36e5); return { dow: DOW[L][d.getUTCDay()], dm: ('0' + d.getUTCDate()).slice(-2) + '/' + ('0' + (d.getUTCMonth() + 1)).slice(-2), hm: ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2) }; }
    var calEvents = null;
    function loadCal() {
      return Promise.all([
        getJson('/data/econ/econcal.' + L + '.json', true).catch(function () { return getJson('/' + L + '/tools/economic-calendar/econcal.json', true); }).then(function (j) {
          var d = j && j.data ? j.data : j, out = [];
          (d.days || []).forEach(function (day) { (day.rows || []).forEach(function (r) { if (r.imp !== 'high' && r.imp !== 'medium') return; out.push({ kind: 'macro', ts: Date.parse(r.iso) / 1000, ccy: r.cur, flag: r.flag, title: L === 'en' ? (r.titleEn || r.name) : r.name, actual: r.actual, forecast: r.forecast, previous: r.previous, imp: r.imp }); }); });
          return out;
        }).catch(function () { return []; }),
        getJson(DATA + 'earnings.json', true).then(function (j) { return (j.events || j).map(function (e) { return Object.assign({ kind: 'earnings-us', ccy: 'USD', flag: '🇺🇸' }, e); }); }).catch(function () { return []; }),
        getJson(DATA + 'vn-events.json', true).then(function (j) { return (j.events || j).map(function (e) { return Object.assign({ kind: 'vn-event', ccy: 'VND', flag: '🇻🇳' }, e); }); }).catch(function () { return []; })
      ]).then(function (p) { calEvents = p[0].concat(p[1], p[2]).filter(function (e) { return e.ts >= now() - 86400 && e.ts <= now() + 8 * 86400; }).sort(function (a, b) { return a.ts - b.ts; }); return calEvents; });
    }
    function renderCal() {
      main.innerHTML = '<section class="nw-card nw-cal"><div class="nw-cd" data-cd hidden></div><div class="nw-calh"><h2>' + T('Lịch sự kiện sắp tới', 'Upcoming events') + '</h2><div class="nw-kinds" data-kinds></div><div class="nw-ccys" data-ccys></div></div><ol class="nw-cl" data-cl><li class="nw-load"><span class="nw-skel"></span></li></ol>' +
        '<p class="nw-mute nw-calsrc">' + T('Nguồn: lịch kinh tế BackComTrader (vĩ mô); lợi nhuận Mỹ và sự kiện VN qua máy chủ. Giờ Việt Nam (ICT).', 'Sources: the BackComTrader economic calendar (macro); US earnings and VN events via our server. Vietnam time (ICT).') + '</p></section>';
      var kind = ctx.store.get('cal_kind', 'macro') || 'macro', ccy = ctx.store.get('cal_ccy', 'USD') || 'USD';
      var KINDS = [['ALL', T('Tất cả', 'All')], ['macro', '🌐 ' + T('Vĩ mô', 'Macro')], ['earnings-us', '🇺🇸 Earnings'], ['vn-event', '🇻🇳 ' + T('Sự kiện VN', 'VN events')]];
      function draw() {
        var ev = calEvents || [], ccys = []; ev.forEach(function (e) { if ((e.kind || 'macro') === 'macro' && ccys.indexOf(e.ccy) < 0) ccys.push(e.ccy); });
        ccys.sort(function (a, b) { return a === 'USD' ? -1 : b === 'USD' ? 1 : a.localeCompare(b); });
        ccy = ccyFallback(ccy, ccys);
        main.querySelector('[data-kinds]').innerHTML = KINDS.map(function (k) { return '<button data-kind="' + k[0] + '"' + (k[0] === kind ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>' + k[1] + '</button>'; }).join('');
        var cc = main.querySelector('[data-ccys]'); cc.hidden = !(kind === 'ALL' || kind === 'macro');
        cc.innerHTML = ['ALL'].concat(ccys).map(function (c) { return '<button data-ccy="' + c + '"' + (c === ccy ? ' class="on"' : '') + '>' + (c === 'ALL' ? T('Mọi tiền tệ', 'All currencies') : (FLAGS[c] || '') + ' ' + c) + '</button>'; }).join('');
        var list = calFilter(ev, kind, ccy), t = now(), next = list.find(function (e) { return e.ts > t; });
        var cl = main.querySelector('[data-cl]');
        cl.innerHTML = !ev.length ? '<li class="nw-none">' + T('Chưa có sự kiện nào.', 'No events yet.') + '</li>' : !list.length ? '<li class="nw-none">' + T('Không có sự kiện khớp bộ lọc.', 'No event matches the filter.') + '</li>' :
          list.map(function (e) {
            var p = ictParts(e.ts), k = e.kind || 'macro', extra = '';
            if (k === 'macro') extra = T('thực tế ', 'actual ') + esc(e.actual || '—') + ' · ' + T('dự báo ', 'forecast ') + esc(e.forecast || '—') + ' · ' + T('trước ', 'previous ') + esc(e.previous || '—');
            else if (k === 'earnings-us') extra = 'EPS ' + T('dự báo ', 'forecast ') + esc(e.eps_forecast != null ? '$' + e.eps_forecast : '—') + ' (' + T('năm ngoái ', 'last year ') + esc(e.eps_last != null ? '$' + e.eps_last : '—') + ')' + (e.session ? ' · ' + esc(e.session) : '') + (e.mcap ? ' · ' + T('vốn hóa $', 'mkt cap $') + Number(e.mcap).toLocaleString('en-US') : '');
            else extra = esc(e.note || '');
            var cls = e === next ? 'nw-next' : e.ts < t ? 'nw-past' : '';
            return '<li class="' + cls + '"><div class="nw-cl1"><b>' + p.dow + ' ' + p.dm + '</b><span>' + p.hm + '</span><span>' + esc(e.flag || '') + ' ' + esc(e.ccy || '') + '</span><span class="nw-clt">' + esc(e.title) + '</span>' + (e === next ? '<em class="nw-chip">' + countdown(e.ts - t, L) + '</em>' : '') + '</div>' + (extra ? '<div class="nw-cl2">' + extra + '</div>' : '') + '</li>';
          }).join('');
        var big = ev.find(function (e) { return (e.kind || 'macro') === 'macro' && e.ts > t && isBig(e.title); }), cd = main.querySelector('[data-cd]');
        if (big) { var bp = ictParts(big.ts); cd.hidden = false; cd.innerHTML = '<span>⏳</span><b>' + esc(big.title) + '</b><span>' + esc(big.flag || '') + '</span><span class="nw-cdt">' + bp.dow + ' ' + bp.dm + ' ' + bp.hm + ' · ' + countdown(big.ts - t, L) + '</span>'; }
        else cd.hidden = true;
      }
      main.querySelector('.nw-cal').addEventListener('click', function (e) {
        var k = e.target.closest('[data-kind]'); if (k) { kind = k.getAttribute('data-kind'); ctx.store.set('cal_kind', kind); draw(); return; }
        var c = e.target.closest('[data-ccy]'); if (c) { ccy = c.getAttribute('data-ccy'); ctx.store.set('cal_ccy', ccy); draw(); }
      });
      var loadT = 0;
      function schedule() {
        clearTimeout(loadT);
        var hot = (calEvents || []).some(function (e) { return isHot(e, now()); });
        loadT = setTimeout(function () { loadCal().then(function () { draw(); schedule(); }); }, hot ? 90000 : 30 * 60000);
      }
      loadCal().then(function () { draw(); schedule(); }).catch(function () { main.querySelector('[data-cl]').innerHTML = '<li class="nw-none">' + T('Không tải được lịch.', 'Could not load the calendar.') + '</li>'; });
      timers.push(function () { clearTimeout(loadT); });
      timers.push(ctx.every(function () { if (calEvents) draw(); }, 60000));
    }

    // ---------- predictions (HUB-72…74) ----------
    function normQ(s) { return tokens(s).sort().join(' '); }
    function renderPred() {
      main.innerHTML = '<nav class="nw-crumb"><a href="#" data-sec="home">' + T('Trang chủ', 'Home') + '</a> / ' + T('Dự đoán', 'Predictions') + '</nav><p class="nw-explain">' + T('Xác suất do người tham gia thị trường dự đoán định giá (Polymarket, Kalshi). Hai sàn được xếp xen kẽ theo khối lượng 24 giờ của riêng mỗi sàn; bỏ qua thể thao. Không phải lời khuyên đầu tư.', 'Probabilities priced by prediction-market traders (Polymarket, Kalshi). The two venues are interleaved by their own 24-hour volume; sports are excluded. Not investment advice.') + '</p><div class="nw-pgrid" data-pg><span class="nw-skel"></span></div>';
      var grid = main.querySelector('[data-pg]');
      Promise.all([
        pubJson('https://gamma-api.polymarket.com/events?limit=60&active=true&closed=false&order=volume24hr&ascending=false').catch(function () { return []; }),
        getJson(DATA + 'kalshi.json').then(function (j) { return j.markets || j; }).catch(function () { return []; })
      ]).then(function (res) {
        var poly = (res[0] || []).filter(function (e) { return !(e.tags || []).some(function (t) { return /sport|nba|nfl|soccer|football|tennis|mlb|nhl|ufc|esports|f1/i.test(t.slug || t.label || ''); }); }).map(function (e) {
          var ms = (e.markets || []).filter(function (m) { return m.active !== false && !m.closed; }), outs = [];
          if (ms.length === 1) {
            var o = JSON.parse(ms[0].outcomes || '[]'), p = JSON.parse(ms[0].outcomePrices || '[]');
            o.forEach(function (lb, i) { outs.push({ label: lb, p: +p[i] * 100, d: i === 0 && ms[0].oneDayPriceChange != null ? ms[0].oneDayPriceChange * 100 : null, token: JSON.parse(ms[0].clobTokenIds || '[]')[i] }); });
          } else ms.forEach(function (m) { var p = JSON.parse(m.outcomePrices || '[]'); outs.push({ label: m.groupItemTitle || m.question, p: +p[0] * 100, d: m.oneDayPriceChange != null ? m.oneDayPriceChange * 100 : null, token: JSON.parse(m.clobTokenIds || '[]')[0] }); });
          outs.sort(function (a, b) { return b.p - a.p; });
          var tag = (e.tags || []).find(function (t) { return t.label && !/recurring|all|featured/i.test(t.label); });
          return { venue: 'Polymarket', q: e.title, cat: tag ? tag.label : '', outs: outs.slice(0, 5), vol: +e.volume24hr || 0, volTxt: '$' + compact(+e.volume24hr || 0), end: (e.endDate || '').slice(0, 10), url: 'https://polymarket.com/event/' + e.slug, key: normQ(e.title) };
        });
        var kal = (res[1] || []).map(function (m) { return { venue: 'Kalshi', q: m.question, cat: m.category || '', outs: (m.outcomes || []).slice(0, 5), vol: +m.vol24 || 0, volTxt: compact(+m.vol24 || 0) + T(' hợp đồng', ' contracts'), end: m.end || '', url: m.url, key: m.key || normQ(m.question) }; });
        poly.sort(function (a, b) { return b.vol - a.vol; }); kal.sort(function (a, b) { return b.vol - a.vol; });
        var cards = [], byKey = {};
        for (var i = 0; i < Math.max(poly.length, kal.length); i++) {
          [kal[i], poly[i]].forEach(function (m) {
            if (!m) return;
            if (byKey[m.key]) { byKey[m.key].panes.push(m); return; }
            var c = { panes: [m] }; byKey[m.key] = c; cards.push(c);
          });
        }
        if (!cards.length) { grid.innerHTML = '<p class="nw-none">' + T('Không tải được dữ liệu dự đoán.', 'Could not load prediction markets.') + '</p>'; return; }
        grid.innerHTML = cards.slice(0, 36).map(function (c, ci) {
          var m0 = c.panes[0];
          return '<article class="nw-pc" data-card="' + ci + '"><div class="nw-pch">' + (m0.cat ? '<span class="nw-tag">' + esc(m0.cat) + '</span>' : '') + c.panes.map(function (p) { return '<span class="nw-venue">' + p.venue + '</span>'; }).join('') + '</div><h3>' + esc(m0.q) + '</h3>' +
            (c.panes.length > 1 ? '<div class="nw-ptabs" role="tablist">' + c.panes.map(function (p, i) { return '<button role="tab" data-pane="' + i + '" aria-selected="' + (i === c.panes.length - 1) + '">' + p.venue + '</button>'; }).join('') + '</div>' : '') +
            c.panes.map(function (p, i) {
              return '<div class="nw-pane" data-pi="' + i + '"' + (c.panes.length > 1 && i !== c.panes.length - 1 ? ' hidden' : '') + '>' + p.outs.map(function (o) {
                return '<div class="nw-out"><i style="width:' + Math.max(0, Math.min(100, o.p)).toFixed(1) + '%"></i><span>' + esc(o.label) + '</span><b>' + Math.round(o.p) + '%</b>' + (o.d != null && isFinite(o.d) ? '<em class="' + (o.d >= 0 ? 'up' : 'dn') + '">' + (o.d >= 0 ? '+' : '') + Math.round(o.d) + '</em>' : '') + '</div>';
              }).join('') + '<div class="nw-spark" data-token="' + esc((p.outs[0] || {}).token || '') + '"></div><p class="nw-pfoot">💰 ' + p.volTxt + ' / 24h · ⏳ ' + esc(p.end) + ' · <a href="' + esc(p.url) + '" target="_blank" rel="noopener noreferrer nofollow">' + T('Mở', 'Open') + ' ↗</a></p></div>';
            }).join('') + '</article>';
        }).join('');
        // lazy sparklines (whole life of the leading outcome) for visible cards only
        var io = new IntersectionObserver(function (ents) {
          ents.forEach(function (en) {
            if (!en.isIntersecting) return; io.unobserve(en.target);
            var tok = en.target.getAttribute('data-token'); if (!tok) return;
            pubJson('https://clob.polymarket.com/prices-history?market=' + encodeURIComponent(tok) + '&interval=max&fidelity=1440').then(function (j) { spark(en.target, j.history || []); }).catch(function () {});
          });
        }, { root: null, rootMargin: '200px' });
        grid.querySelectorAll('.nw-spark[data-token]').forEach(function (s) { if (s.getAttribute('data-token')) io.observe(s); });
        timers.push(function () { io.disconnect(); });
      });
      grid.addEventListener('click', function (e) {
        var tab = e.target.closest('[data-pane]'); if (!tab) return;
        var card = tab.closest('.nw-pc'), i = tab.getAttribute('data-pane');
        card.querySelectorAll('[data-pane]').forEach(function (b) { b.setAttribute('aria-selected', String(b === tab)); });
        card.querySelectorAll('.nw-pane').forEach(function (p) { p.hidden = p.getAttribute('data-pi') !== i; });
      });
    }
    function compact(v) { return v >= 1e9 ? (v / 1e9).toFixed(1) + 'B' : v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : String(Math.round(v)); }
    function spark(node, h) {
      if (h.length < 2) return;
      var ps = h.map(function (x) { return x.p * 100; }), lo = Math.min.apply(null, ps), hi = Math.max.apply(null, ps), sp = hi - lo || 1;
      var d = ps.map(function (p, i) { return (i ? 'L' : 'M') + (i / (ps.length - 1) * 100).toFixed(1) + ' ' + (26 - (p - lo) / sp * 24).toFixed(1); }).join('');
      var since = new Date(h[0].t * 1000), mm = ('0' + (since.getUTCMonth() + 1)).slice(-2) + '/' + since.getUTCFullYear();
      node.innerHTML = '<svg viewBox="0 0 100 28" preserveAspectRatio="none"><path d="' + d + '"/></svg><small>' + Math.round(lo) + '–' + Math.round(hi) + '% · ' + T('từ ', 'since ') + mm + '</small>';
    }

    // ---------- reading picks (editor-curated; the AI picks are out of scope) ----------
    function renderPicks() {
      main.innerHTML = '<nav class="nw-crumb"><a href="#" data-sec="home">' + T('Trang chủ', 'Home') + '</a> / ' + T('Đề xuất đọc', 'Reading picks') + '</nav><div data-picks><span class="nw-skel"></span></div>';
      var box = main.querySelector('[data-picks]');
      getJson(DATA + 'picks.json').then(function (j) {
        var items = j.items || j; if (!items.length) throw new Error('empty');
        box.innerHTML = '<section class="nw-card"><ul>' + items.map(function (it) { return '<li class="nw-it"><div><span class="nw-tag">' + esc(it.tag || '') + '</span>' + link(it) + '<p class="nw-meta">' + esc(it.source || '') + (it.note ? ' — ' + esc(it.note) : '') + '</p></div></li>'; }).join('') + '</ul></section>';
      }).catch(function () {
        box.innerHTML = '<div class="nw-empty"><img src="/assets/img/icons3d/bc-ic-library-256.webp" alt="" width="64" height="64" loading="lazy" onerror="this.remove()"><p>' + T('Danh sách đọc do biên tập viên BackComTrader chọn sẽ xuất hiện ở đây. Trong lúc chờ, xem thư viện bài viết của chúng tôi.', 'A reading list hand-picked by BackComTrader editors will appear here. Meanwhile, browse our article library.') + '</p><a class="nw-btn" href="/' + L + '/library">' + T('Mở thư viện', 'Open the library') + '</a></div>';
      });
    }

    render();
    return function () { clearTimers(); cleanups.splice(0).forEach(function (f) { f(); }); };
  }

  var cleanupFn = null;
  var def = {
    id: 'news',
    mount: function (el, ctx) { el.classList.add('nw-host'); cleanupFn = mount(el, ctx); },
    unmount: function () { if (cleanupFn) cleanupFn(); cleanupFn = null; }
  };
  if (window.BCHub && typeof window.BCHub.register === 'function') window.BCHub.register(def);
  else (window.BCHubQueue = window.BCHubQueue || []).push(def);
})();
