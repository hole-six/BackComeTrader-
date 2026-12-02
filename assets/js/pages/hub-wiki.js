/*! BackComTrader chart hub — Wiki tab (Khác → Wiki). OWNER: hub module more-wiki-settings.
 * Behaviour mirrors the reference hub's knowledge wiki (docs/research/rea/turtle-hub/training-quant-more/LEDGER.md
 * WIKI-1, WIKI-2; screens.md §6): three columns (explorer · article · graph/TOC/backlinks), a home index of navigation pages
 * and concepts by domain with counts, tag pages, full-text search in a modal with a preview, a local link graph with
 * visited nodes, reader mode, collapsible explorer state, and a phone layout whose sidebars collapse into a top bar.
 * Content is OUR OWN glossary (src/data/hub/wiki/*, emitted as /data/hub/wiki/{vi,en}.json by src/pages/chart/hub-wiki.mjs).
 * No third-party data, no network calls other than our own JSON.
 * Pure helpers are exported as window.BCHubWiki (and module.exports in Node) for devtools/parity-hub-more.cjs.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') { window.BCHubWiki = api; api.boot(); }
})(this, function () {
  'use strict';

  // ------------------------------------------------------------------ pure helpers (unit-tested)
  /** Lower-case, strip Vietnamese diacritics (đ → d), char-by-char so indices stay aligned with the source string. */
  function fold(s) {
    s = String(s == null ? '' : s);
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (c === 'đ' || c === 'Đ') { out += 'd'; continue; }
      var b = c.normalize ? c.normalize('NFD').replace(/[̀-ͯ]/g, '') : c;
      out += (b.length === 1 ? b : c).toLowerCase();
    }
    return out;
  }
  var LINK_RE = /\[\[([a-z0-9-]+)(?:\|([^\]]+))?\]\]/g;
  /** Plain text of a body (links → label or target title, markup removed). */
  function plainText(lines, pages) {
    return (lines || []).join(' ').replace(LINK_RE, function (m, s, lab) { return lab || (pages && pages[s] ? pages[s].t : s); })
      .replace(/\*\*|`/g, '').replace(/(^|\s)(##|\$|-)\s/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function tokens(s) { return fold(s).split(/[^a-z0-9%.]+/).map(function (x) { return x.replace(/^\.+|\.+$/g, ''); }).filter(Boolean); }

  /** Build the search index: per page, weighted token sets (title 10, tags 5, summary 3, body 1). */
  function buildIndex(data) {
    var idx = [];
    Object.keys(data.pages).forEach(function (slug) {
      var p = data.pages[slug];
      var tagText = (p.tags || []).map(function (t) { return (data.tagNames && data.tagNames[t]) || t; }).join(' ');
      var body = plainText(p.b, data.pages);
      idx.push({ slug: slug, title: p.t, ft: fold(p.t), tt: tokens(p.t), tg: tokens(tagText), su: tokens(p.s), bo: tokens(body), plain: body });
    });
    return idx;
  }
  function hasPrefix(list, q) { for (var i = 0; i < list.length; i++) if (list[i].indexOf(q) === 0) return true; return false; }
  /** Forward (prefix) search, every query token must match somewhere; ranked by weight, then title. */
  function search(index, query, limit) {
    var qt = tokens(query);
    if (!qt.length) return [];
    var fq = fold(query).trim();
    var res = [];
    index.forEach(function (e) {
      var score = 0;
      for (var i = 0; i < qt.length; i++) {
        var q = qt[i], s = 0;
        if (hasPrefix(e.tt, q)) s += 10;
        if (hasPrefix(e.tg, q)) s += 5;
        if (hasPrefix(e.su, q)) s += 3;
        if (hasPrefix(e.bo, q)) s += 1;
        if (!s) return;
        score += s;
      }
      if (e.ft === fq) score += 50; else if (e.ft.indexOf(fq) === 0) score += 20; else if (e.ft.indexOf(fq) >= 0) score += 8;
      res.push({ slug: e.slug, title: e.title, score: score, snippet: snippet(e.plain, qt) });
    });
    res.sort(function (a, b) { return b.score - a.score || (a.title < b.title ? -1 : a.title > b.title ? 1 : 0); });
    return res.slice(0, limit || 30);
  }
  /** ±70 chars around the first matching token, with the match ranges for highlighting. */
  function snippet(plain, qt) {
    var f = fold(plain), at = -1, len = 0;
    for (var i = 0; i < qt.length && at < 0; i++) {
      var re = new RegExp('(^|[^a-z0-9])' + qt[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      var m = re.exec(f); if (m) { at = m.index + m[1].length; len = qt[i].length; }
    }
    if (at < 0) return { text: plain.slice(0, 140) + (plain.length > 140 ? '…' : ''), hl: [] };
    var a = Math.max(0, at - 70), b = Math.min(plain.length, at + len + 70);
    var text = (a > 0 ? '…' : '') + plain.slice(a, b) + (b < plain.length ? '…' : '');
    var off = (a > 0 ? 1 : 0) - a;
    return { text: text, hl: [[at + off, at + off + len]] };
  }

  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }
  /** Inline markup → HTML: [[slug|label]] wiki links, **bold**, `code`. Input is escaped first. */
  function inline(text, pages) {
    return esc(text)
      .replace(LINK_RE, function (m, s, lab) {
        var p = pages && pages[s];
        return '<a class="hw-l" href="?tab=wiki&amp;w=' + s + '" data-w="' + s + '"' + (p ? ' title="' + esc(p.s) + '"' : '') + '>' + (lab || (p ? esc(p.t) : s)) + '</a>';
      })
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/([0-9A-Za-z)\]])\^(-?[0-9A-Za-z]+)/g, '$1<sup>$2</sup>');
  }
  /** Body blocks → HTML. '## ' heading (id h-<n>), '- ' list item (consecutive ones grouped), '$ ' formula, else paragraph. */
  function renderBody(lines, pages) {
    var html = '', inList = false, h = 0;
    (lines || []).forEach(function (line) {
      var isLi = line.indexOf('- ') === 0;
      if (inList && !isLi) { html += '</ul>'; inList = false; }
      if (line.indexOf('## ') === 0) html += '<h2 id="h-' + (h++) + '">' + inline(line.slice(3), pages) + '</h2>';
      else if (isLi) { if (!inList) { html += '<ul>'; inList = true; } html += '<li>' + inline(line.slice(2), pages) + '</li>'; }
      else if (line.indexOf('$ ') === 0) html += '<div class="hw-f" role="math">' + inline(line.slice(2), pages) + '</div>';
      else html += '<p>' + inline(line, pages) + '</p>';
    });
    if (inList) html += '</ul>';
    return html;
  }
  function toc(lines) {
    var out = [], h = 0;
    (lines || []).forEach(function (l) { if (l.indexOf('## ') === 0) out.push({ id: 'h-' + (h++), text: l.slice(3).replace(LINK_RE, function (m, s, lab) { return lab || s; }).replace(/\*\*|`/g, '') }); });
    return out;
  }
  /** Neighbourhood graph: the page, its links and backlinks (depth 1), optionally their neighbours (depth 2). */
  function localGraph(pages, slug, depth) {
    var seen = {}, order = [];
    var add = function (s) { if (!seen[s] && pages[s]) { seen[s] = true; order.push(s); } };
    add(slug);
    var frontier = [slug];
    for (var d = 0; d < (depth || 1); d++) {
      var next = [];
      frontier.forEach(function (s) { var p = pages[s]; if (!p) return; (p.l || []).concat(p.bl || []).forEach(function (n) { if (!seen[n]) { add(n); next.push(n); } }); });
      frontier = next;
    }
    var edges = [], ek = {};
    order.forEach(function (s) {
      (pages[s].l || []).forEach(function (t) {
        if (!seen[t]) return;
        var k = s < t ? s + '|' + t : t + '|' + s; if (ek[k]) return; ek[k] = 1; edges.push([s, t]);
      });
    });
    return { nodes: order, edges: edges };
  }
  /** Deterministic force layout (no randomness: nodes start on a golden-angle spiral). Returns {slug: [x, y]} in [-1, 1]. */
  function layout(g, iters) {
    var n = g.nodes.length, pos = {}, vel = {}, i, j;
    g.nodes.forEach(function (s, k) { var a = k * 2.399963, r = k === 0 ? 0 : 0.2 + 0.8 * Math.sqrt(k / n); pos[s] = [Math.cos(a) * r, Math.sin(a) * r]; vel[s] = [0, 0]; });
    var deg = {}; g.edges.forEach(function (e) { deg[e[0]] = (deg[e[0]] || 0) + 1; deg[e[1]] = (deg[e[1]] || 0) + 1; });
    var K = 0.9 / Math.sqrt(Math.max(1, n));
    for (var it = 0; it < (iters || 220); it++) {
      var f = {}; g.nodes.forEach(function (s) { f[s] = [-pos[s][0] * 0.02, -pos[s][1] * 0.02]; });
      for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) {
        var a = g.nodes[i], b = g.nodes[j], dx = pos[a][0] - pos[b][0], dy = pos[a][1] - pos[b][1], d2 = dx * dx + dy * dy + 1e-4, rep = K * K / d2 * (n > 40 ? 0.22 : 0.12);
        f[a][0] += dx * rep; f[a][1] += dy * rep; f[b][0] -= dx * rep; f[b][1] -= dy * rep;
      }
      g.edges.forEach(function (e) {
        var a = e[0], b = e[1], dx = pos[b][0] - pos[a][0], dy = pos[b][1] - pos[a][1], dd = Math.sqrt(dx * dx + dy * dy) || 1e-3, s = (dd - K * 1.6) * 0.06;
        f[a][0] += dx / dd * s; f[a][1] += dy / dd * s; f[b][0] -= dx / dd * s; f[b][1] -= dy / dd * s;
      });
      var cool = 1 - it / (iters || 220);
      g.nodes.forEach(function (s, k) {
        if (k === 0 && g.pin) return;
        vel[s][0] = (vel[s][0] + f[s][0]) * 0.6; vel[s][1] = (vel[s][1] + f[s][1]) * 0.6;
        pos[s][0] += vel[s][0] * cool; pos[s][1] += vel[s][1] * cool;
      });
    }
    var mx = 1e-6; g.nodes.forEach(function (s) { mx = Math.max(mx, Math.abs(pos[s][0]), Math.abs(pos[s][1])); });
    g.nodes.forEach(function (s) { pos[s] = [pos[s][0] / mx, pos[s][1] / mx]; });
    return pos;
  }
  function readMinutes(words, lang) { return Math.max(1, Math.round(words / (lang === 'en' ? 220 : 200))); }
  /** Route value of the ?w= param: '' (home) | '<slug>' | 'tag:<id>' | 'd:<domain>'. Unknown values fall back to home. */
  function parseRoute(w, data) {
    w = String(w || '');
    if (!w) return { kind: 'home' };
    if (w.indexOf('tag:') === 0 && data.tagNames[w.slice(4)]) return { kind: 'tag', id: w.slice(4) };
    if (w.indexOf('d:') === 0 && data.domains.some(function (d) { return d.id === w.slice(2); })) return { kind: 'domain', id: w.slice(2) };
    if (data.pages[w]) return { kind: 'page', id: w };
    return { kind: 'home', missing: w };
  }

  // ------------------------------------------------------------------ module (browser only)
  var MUSE = { nav: 'faq', markets: 'forex', costs: 'spread', orders: 'platform', risk: 'risk', ta: 'chart-tool', indicators: 'candlestick',
    derivatives: 'leverage', orderflow: 'lots', macro: 'economic-calendar', backtest: 'calculator', psychology: 'academy' };
  var P = function (d) { return '<path d="' + d + '"/>'; };
  var ICONS = {
    search: '<circle cx="11" cy="11" r="6.5"/>' + P('m16 16 4.5 4.5'),
    menu: P('M4 7h16M4 12h16M4 17h16'),
    x: P('M6 6l12 12M18 6 6 18'),
    chev: P('m9.5 6 6 6-6 6'),
    reader: P('M4 5.5h6.5a2 2 0 0 1 2 2V19a2 2 0 0 0-2-2H4zM20 5.5h-6.5a2 2 0 0 0-2 2V19a2 2 0 0 1 2-2H20z'),
    sun: '<circle cx="12" cy="12" r="4"/>' + P('M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4'),
    moon: P('M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z'),
    expand: P('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'),
    home: P('M4 11 12 4l8 7M6.5 9.5V20h11V9.5'),
    tag: P('M3.5 12.5V4h8.5l8.5 8.5-8.5 8.5z') + '<circle cx="8" cy="8.5" r="1.4"/>',
    ext: P('M8 16 16 8M9.5 8H16v6.5'),
    tool: P('M14.5 6.5a4 4 0 0 0-5.3 5.3L4 17l3 3 5.2-5.2a4 4 0 0 0 5.3-5.3l-2.6 2.6-2.4-.6-.6-2.4z'),
    book: P('M3 5.5c2.7-1 6-1 9 1 3-2 6.3-2 9-1V19c-2.7-1-6-1-9 1-3-2-6.3-2-9-1zM12 6.5V20'),
    arrow: P('M5 12h14M13 6l6 6-6 6'),
    graph: '<circle cx="6" cy="7" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="12" cy="17" r="2"/>' + P('M7.8 7.6 10.6 15.4M16.4 7.2l-3.2 8M8 7h8')
  };
  var ic = function (k, cls) { return '<svg class="hw-ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[k] + '</svg>'; };
  var cache = {};
  function version() { try { var b = document.getElementById('hub-bar'); return b && b.dataset.v ? '?v=' + b.dataset.v : ''; } catch (e) { return ''; } }
  function loadData(lang) {
    if (!cache[lang]) {
      cache[lang] = fetch('/data/hub/wiki/' + lang + '.json' + version(), { credentials: 'same-origin' })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (d) { d.index = buildIndex(d); return d; })
        .catch(function (e) { delete cache[lang]; throw e; });
    }
    return cache[lang];
  }

  function mount(el, ctx) {
    var T = ctx.t, lang = ctx.lang;
    var D = null, route = { kind: 'home' }, results = [], sel = 0, graphG = null, graphPos = null, hover = null, globalOpen = false;
    var visited = ctx.store.get('visited', []); if (!Array.isArray(visited)) visited = [];
    var tree = ctx.store.get('tree', {}); if (!tree || typeof tree !== 'object') tree = {};
    var reader = !!ctx.store.get('reader', false);

    el.classList.add('hw');
    el.innerHTML = '<div class="hw-load" aria-busy="true">' + esc(T('Đang tải wiki…', 'Loading the wiki…')) + '</div>';
    return loadData(lang).then(function (data) {
      D = data;
      build();
      go(ctx.param('w') || '', { replace: true });
      wire();
    }).catch(function (err) {
      el.innerHTML = '<div class="hub-state"><img src="/assets/img/icons3d/bc-ic-library-256.webp" alt="" width="96" height="96"><h2>' + esc(T('Không tải được wiki', 'Could not load the wiki')) + '</h2><p>' + esc(err && err.message) + '</p><div class="hub-state-act"><button type="button" class="hub-btn is-pri" data-hw-retry>' + esc(T('Thử lại', 'Retry')) + '</button></div></div>';
      el.querySelector('[data-hw-retry]').addEventListener('click', function () { el.innerHTML = ''; mount(el, ctx); }, { signal: ctx.signal });
    });

    // ---------------------------------------------------------------- skeleton
    function build() {
      var total = Object.keys(D.pages).length;
      el.dataset.reader = reader ? '1' : '0';
      el.innerHTML =
        '<header class="hw-mbar">' +
          '<button type="button" class="hw-ibtn" data-hw="drawer" aria-label="' + esc(T('Mục lục wiki', 'Wiki contents')) + '" aria-expanded="false" aria-controls="hw-left">' + ic('menu') + '</button>' +
          '<a class="hw-mtitle" href="?tab=wiki" data-w="">' + esc(D.title) + '</a>' +
          '<button type="button" class="hw-ibtn" data-hw="search" aria-label="' + esc(T('Tìm kiếm', 'Search')) + '">' + ic('search') + '</button>' +
        '</header>' +
        '<div class="hw-grid">' +
          '<aside class="hw-left" id="hw-left" aria-label="' + esc(T('Điều hướng wiki', 'Wiki navigation')) + '">' +
            '<a class="hw-brand" href="?tab=wiki" data-w=""><img src="/assets/img/icons3d/bc-ic-library-256.webp" alt="" width="28" height="28"><span>' + esc(D.title) + '</span></a>' +
            '<button type="button" class="hw-sbtn" data-hw="search">' + ic('search') + '<span>' + esc(T('Tìm kiếm', 'Search')) + '</span><kbd>Ctrl K</kbd></button>' +
            '<div class="hw-toggles">' +
              '<button type="button" class="hw-ibtn" data-hw="theme" aria-label="' + esc(T('Đổi giao diện sáng/tối', 'Toggle light/dark')) + '" title="' + esc(T('Giao diện sáng/tối', 'Light/dark')) + '"></button>' +
              '<button type="button" class="hw-ibtn" data-hw="reader" aria-pressed="' + reader + '" aria-label="' + esc(T('Chế độ đọc', 'Reader mode')) + '" title="' + esc(T('Chế độ đọc', 'Reader mode')) + '">' + ic('reader') + '</button>' +
              '<span class="hw-count">' + total + ' ' + esc(T('trang', 'pages')) + '</span>' +
            '</div>' +
            '<nav class="hw-tree" aria-label="' + esc(T('Nội dung', 'Contents')) + '"><h3 class="hw-h3">' + esc(T('Nội dung', 'Contents')) + '</h3>' + treeHtml() + '</nav>' +
          '</aside>' +
          '<main class="hw-main" tabindex="-1"><div class="hw-reader-pin" role="toolbar" aria-label="' + esc(T('Chế độ đọc', 'Reader mode')) + '">' +
              '<button type="button" class="hw-ibtn" data-hw="search" aria-label="' + esc(T('Tìm kiếm', 'Search')) + '">' + ic('search') + '</button>' +
              '<button type="button" class="hw-ibtn" data-hw="theme" aria-label="' + esc(T('Đổi giao diện sáng/tối', 'Toggle light/dark')) + '"></button>' +
              '<button type="button" class="hw-ibtn" data-hw="reader" aria-pressed="true" aria-label="' + esc(T('Thoát chế độ đọc', 'Exit reader mode')) + '" title="' + esc(T('Thoát chế độ đọc', 'Exit reader mode')) + '">' + ic('reader') + '</button>' +
            '</div><div class="hw-article" id="hw-article"></div></main>' +
          '<aside class="hw-right" aria-label="' + esc(T('Liên quan', 'Related')) + '">' +
            '<section class="hw-box hw-graphbox"><div class="hw-boxh"><h3 class="hw-h3">' + esc(T('Sơ đồ', 'Graph')) + '</h3><button type="button" class="hw-ibtn hw-ibtn-sm" data-hw="global" aria-label="' + esc(T('Mở sơ đồ toàn bộ', 'Open the full graph')) + '" title="' + esc(T('Sơ đồ toàn bộ', 'Full graph')) + '">' + ic('expand') + '</button></div>' +
              '<canvas class="hw-graph" id="hw-graph" role="img" aria-label="' + esc(T('Sơ đồ liên kết của trang', 'Link graph of this page')) + '"></canvas></section>' +
            '<section class="hw-box hw-tocbox" id="hw-toc"></section>' +
            '<section class="hw-box hw-backbox" id="hw-back"></section>' +
          '</aside>' +
        '</div>' +
        '<div class="hw-scrim" data-hw="close-drawer" hidden></div>' +
        '<div class="hw-search" id="hw-search" role="dialog" aria-modal="true" aria-label="' + esc(T('Tìm trong wiki', 'Search the wiki')) + '" hidden>' +
          '<div class="hw-sbox">' +
            '<div class="hw-sin">' + ic('search') + '<input type="search" id="hw-q" autocomplete="off" spellcheck="false" placeholder="' + esc(T('Tìm khái niệm, công thức, thẻ…', 'Search concepts, formulas, tags…')) + '" aria-controls="hw-res" aria-autocomplete="list"><button type="button" class="hw-ibtn" data-hw="close-search" aria-label="' + esc(T('Đóng', 'Close')) + '">' + ic('x') + '</button></div>' +
            '<div class="hw-sgrid"><ul class="hw-res" id="hw-res" role="listbox"></ul><div class="hw-prev" id="hw-prev" aria-live="polite"></div></div>' +
          '</div>' +
        '</div>' +
        '<div class="hw-gmodal" id="hw-gmodal" role="dialog" aria-modal="true" aria-label="' + esc(T('Sơ đồ toàn bộ', 'Full graph')) + '" hidden>' +
          '<div class="hw-gbox"><div class="hw-boxh"><h3 class="hw-h3">' + esc(T('Sơ đồ toàn bộ', 'Full graph')) + ' · ' + total + '</h3><button type="button" class="hw-ibtn" data-hw="close-global" aria-label="' + esc(T('Đóng', 'Close')) + '">' + ic('x') + '</button></div><canvas class="hw-graph hw-graph-xl" id="hw-gcanvas"></canvas></div>' +
        '</div>';
      syncTheme();
    }
    function treeHtml() {
      return D.domains.map(function (d) {
        var open = tree[d.id] != null ? !!tree[d.id] : d.id === 'nav';
        var items = Object.keys(D.pages).filter(function (s) { return D.pages[s].d === d.id; })
          .sort(function (a, b) { return D.pages[a].t.localeCompare(D.pages[b].t, lang); });
        return '<details class="hw-fold" data-d="' + d.id + '"' + (open ? ' open' : '') + '><summary>' + ic('chev', 'hw-caret') + '<span>' + esc(d.t) + '</span><em>' + d.n + '</em></summary><ul>' +
          items.map(function (s) { return '<li><a href="?tab=wiki&amp;w=' + s + '" data-w="' + s + '">' + esc(D.pages[s].t) + '</a></li>'; }).join('') + '</ul></details>';
      }).join('');
    }

    // ---------------------------------------------------------------- routing
    function go(w, o) {
      o = o || {};
      route = parseRoute(w, D);
      var val = route.kind === 'home' ? '' : route.kind === 'page' ? route.id : (route.kind === 'tag' ? 'tag:' : 'd:') + route.id;
      if (o.push && ctx.active()) {
        var p = new URLSearchParams(location.search); p.set('tab', 'wiki'); if (val) p.set('w', val); else p.delete('w');
        try { history.pushState(Object.assign({}, history.state || {}, { hubTab: 'wiki', hubWiki: val }), '', location.pathname + '?' + p.toString()); } catch (e) { /* noop */ }
      }
      ctx.setParam('w', val || null);
      render();
      if (route.missing && !o.silent) ctx.toast(T('Không tìm thấy trang này, đã mở trang chủ wiki.', 'Page not found, showing the wiki home.'));
      closeDrawer();
    }
    function render() {
      var art = el.querySelector('#hw-article');
      if (route.kind === 'page') art.innerHTML = pageHtml(route.id);
      else if (route.kind === 'domain') art.innerHTML = listHtml('domain', route.id);
      else if (route.kind === 'tag') art.innerHTML = listHtml('tag', route.id);
      else art.innerHTML = homeHtml();
      el.querySelectorAll('.hw-tree a[data-w]').forEach(function (a) {
        var on = route.kind === 'page' && a.dataset.w === route.id;
        a.classList.toggle('is-on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      });
      if (route.kind === 'page') {
        var dEl = el.querySelector('.hw-fold[data-d="' + D.pages[route.id].d + '"]'); if (dEl && !dEl.open) dEl.open = true;
        markVisited(route.id);
      }
      el.querySelector('#hw-toc').innerHTML = tocHtml();
      el.querySelector('#hw-back').innerHTML = backHtml();
      el.dataset.route = route.kind;
      var main = el.querySelector('.hw-main'); if (main) main.scrollTop = 0;
      el.scrollTop = 0;
      drawLocal();
    }
    function markVisited(s) {
      var i = visited.indexOf(s); if (i >= 0) visited.splice(i, 1); visited.push(s);
      if (visited.length > 300) visited = visited.slice(-300);
      ctx.store.set('visited', visited);
    }
    function domainOf(id) { return D.domains.filter(function (d) { return d.id === id; })[0]; }
    function chip(href, w, label, cls) { return '<a class="hw-chip' + (cls ? ' ' + cls : '') + '" href="' + href + '" data-w="' + w + '">' + label + '</a>'; }

    function homeHtml() {
      var nav = Object.keys(D.pages).filter(function (s) { return D.pages[s].d === 'nav'; });
      var total = Object.keys(D.pages).filter(function (s) { return D.pages[s].d !== 'nav'; }).length;
      var tags = Object.keys(D.tags).sort(function (a, b) { return D.tags[b] - D.tags[a]; });
      return '<div class="hw-hero"><img src="/assets/img/icons3d/bc-ic-library-256.webp" alt="" width="88" height="88"><div><p class="hw-eyebrow">' + esc(T('Kiến thức', 'Knowledge')) + '</p><h1>' + esc(D.title) + '</h1><p class="hw-lead">' + esc(D.tagline) + '</p>' +
        '<button type="button" class="hw-hsearch" data-hw="search">' + ic('search') + '<span>' + esc(T('Tìm trong ', 'Search ')) + total + esc(T(' khái niệm…', ' concepts…')) + '</span><kbd>Ctrl K</kbd></button></div></div>' +
        '<h2 class="hw-sec">' + esc(T('Điều hướng', 'Navigation')) + '</h2><div class="hw-navs">' +
        nav.map(function (s) { return '<a class="hw-nav" href="?tab=wiki&amp;w=' + s + '" data-w="' + s + '"><b>' + esc(D.pages[s].t) + '</b><small>' + esc(D.pages[s].s) + '</small>' + ic('arrow') + '</a>'; }).join('') + '</div>' +
        '<h2 class="hw-sec">' + esc(T('Khái niệm theo chủ đề', 'Concepts by domain')) + ' <em>' + total + '</em></h2><div class="hw-domains">' +
        D.domains.filter(function (d) { return d.id !== 'nav'; }).map(function (d) {
          return '<a class="hw-dom" href="?tab=wiki&amp;w=d:' + d.id + '" data-w="d:' + d.id + '"><img src="/assets/img/icons3d/bc-ic-' + MUSE[d.id] + '-256.webp" alt="" width="44" height="44" loading="lazy"><span><b>' + esc(d.t) + '</b><small>' + esc(d.s) + '</small></span><em>' + d.n + '</em></a>';
        }).join('') + '</div>' +
        '<h2 class="hw-sec">' + esc(T('Thẻ', 'Tags')) + '</h2><div class="hw-chips">' +
        tags.map(function (t) { return chip('?tab=wiki&amp;w=tag:' + t, 'tag:' + t, '#' + esc(D.tagNames[t]) + ' <em>' + D.tags[t] + '</em>'); }).join('') + '</div>' +
        '<p class="hw-note">' + esc(T('Nội dung do BackComTrader biên soạn, chỉ nhằm mục đích giáo dục, không phải lời khuyên đầu tư.', 'Written by BackComTrader for education only; not investment advice.')) + '</p>';
    }
    function crumbs(parts) {
      return '<nav class="hw-crumbs" aria-label="' + esc(T('Đường dẫn', 'Breadcrumb')) + '"><a href="?tab=wiki" data-w="">' + ic('home') + '<span>Wiki</span></a>' +
        parts.map(function (x) { return '<span class="hw-sep" aria-hidden="true">›</span>' + (x[1] != null ? '<a href="?tab=wiki&amp;w=' + x[1] + '" data-w="' + x[1] + '">' + esc(x[0]) + '</a>' : '<span aria-current="page">' + esc(x[0]) + '</span>'); }).join('') + '</nav>';
    }
    function cardList(slugs) {
      return '<div class="hw-cards">' + slugs.map(function (s) {
        var p = D.pages[s];
        return '<a class="hw-card" href="?tab=wiki&amp;w=' + s + '" data-w="' + s + '"' + (visited.indexOf(s) >= 0 ? ' data-seen="1"' : '') + '><b>' + esc(p.t) + '</b><small>' + esc(p.s) + '</small></a>';
      }).join('') + '</div>';
    }
    function listHtml(kind, id) {
      var slugs = Object.keys(D.pages).filter(function (s) { return kind === 'domain' ? D.pages[s].d === id : D.pages[s].tags.indexOf(id) >= 0; })
        .sort(function (a, b) { return D.pages[a].t.localeCompare(D.pages[b].t, lang); });
      if (kind === 'domain') {
        var d = domainOf(id);
        return crumbs([[d.t, null]]) + '<header class="hw-head hw-head-dom"><img src="/assets/img/icons3d/bc-ic-' + (MUSE[id] || 'library') + '-256.webp" alt="" width="64" height="64"><div><h1>' + esc(d.t) + '</h1><p class="hw-lead">' + esc(d.s) + ' · ' + slugs.length + ' ' + esc(T('trang', 'pages')) + '</p></div></header>' + cardList(slugs);
      }
      return crumbs([[T('Thẻ', 'Tags'), null], ['#' + D.tagNames[id], null]]) + '<header class="hw-head"><h1>' + ic('tag') + ' #' + esc(D.tagNames[id]) + '</h1><p class="hw-lead">' + slugs.length + ' ' + esc(T('trang có thẻ này', 'pages with this tag')) + '</p></header>' + cardList(slugs);
    }
    function pageHtml(s) {
      var p = D.pages[s], d = domainOf(p.d);
      var siblings = Object.keys(D.pages).filter(function (x) { return D.pages[x].d === p.d; }).sort(function (a, b) { return D.pages[a].t.localeCompare(D.pages[b].t, lang); });
      var i = siblings.indexOf(s), next = siblings[(i + 1) % siblings.length];
      var reads = p.r.concat(p.k);
      var tools = (p.o || []).map(function (k) { return D.tools[k] ? { k: k, t: D.tools[k] } : null; }).filter(Boolean);
      return crumbs([[d.t, 'd:' + d.id], [p.t, null]]) +
        '<article class="hw-page"><header class="hw-head"><h1>' + esc(p.t) + '</h1><p class="hw-sum">' + esc(p.s) + '</p>' +
        '<div class="hw-meta">' + chip('?tab=wiki&amp;w=d:' + d.id, 'd:' + d.id, esc(d.t), 'is-dom') +
        p.tags.map(function (t) { return chip('?tab=wiki&amp;w=tag:' + t, 'tag:' + t, '#' + esc(D.tagNames[t])); }).join('') +
        '<span class="hw-rt">' + readMinutes(p.w, lang) + ' ' + esc(T('phút đọc', 'min read')) + '</span></div></header>' +
        '<div class="hw-body">' + renderBody(p.b, D.pages) + '</div>' +
        (reads.length ? '<section class="hw-more"><h2 class="hw-sec">' + esc(T('Đọc thêm trên BackComTrader', 'Read more on BackComTrader')) + '</h2><ul class="hw-links">' +
          reads.map(function (r) { return '<li><a href="' + esc(r.h) + '">' + ic(r.h.indexOf('/library/') > 0 ? 'book' : 'arrow') + '<span>' + esc(r.t) + '</span></a></li>'; }).join('') + '</ul></section>' : '') +
        (tools.length ? '<section class="hw-more"><h2 class="hw-sec">' + esc(T('Thử trên công cụ', 'Try it in a tool')) + '</h2><div class="hw-tools">' +
          tools.map(function (x) {
            return x.t.hub ? '<button type="button" class="hw-tool" data-hub="' + x.t.hub + '">' + ic('tool') + '<span>' + esc(x.t.t) + '</span></button>'
              : '<a class="hw-tool" href="' + esc(x.t.h) + '">' + ic('tool') + '<span>' + esc(x.t.t) + '</span>' + ic('ext', 'hw-ext') + '</a>';
          }).join('') + '</div></section>' : '') +
        (next && next !== s ? '<a class="hw-next" href="?tab=wiki&amp;w=' + next + '" data-w="' + next + '"><small>' + esc(T('Tiếp trong ', 'Next in ')) + esc(d.t) + '</small><b>' + esc(D.pages[next].t) + '</b>' + ic('arrow') + '</a>' : '') +
        '</article>';
    }
    function tocHtml() {
      if (route.kind !== 'page') return '';
      var t = toc(D.pages[route.id].b);
      if (!t.length) return '';
      return '<h3 class="hw-h3">' + esc(T('Mục lục', 'On this page')) + '</h3><ol class="hw-toc">' + t.map(function (x) { return '<li><a href="#' + x.id + '" data-toc="' + x.id + '">' + esc(x.text) + '</a></li>'; }).join('') + '</ol>';
    }
    function backHtml() {
      if (route.kind !== 'page') return '';
      var bl = D.pages[route.id].bl;
      return '<h3 class="hw-h3">' + esc(T('Liên kết ngược', 'Backlinks')) + ' <em>' + bl.length + '</em></h3>' +
        (bl.length ? '<ul class="hw-bl">' + bl.map(function (s) { return '<li><a href="?tab=wiki&amp;w=' + s + '" data-w="' + s + '">' + esc(D.pages[s].t) + '</a></li>'; }).join('') + '</ul>'
          : '<p class="hw-empty">' + esc(T('Chưa có trang nào liên kết tới đây.', 'No page links here yet.')) + '</p>');
    }

    // ---------------------------------------------------------------- graph
    function colors() {
      var cs = getComputedStyle(el);
      var v = function (n, f) { return (cs.getPropertyValue(n) || '').trim() || f; };
      return { accent: v('--color-accent', '#FFC72C'), ink: v('--color-ink', '#F7F6F2'), ink3: v('--color-ink-3', '#CFCEC8'), ink4: v('--color-ink-4', '#A9A8A3'),
        edge: v('--color-edge-soft', '#34343B'), page: v('--color-page', '#0B0B0C'), seen: v('--color-ink-2', '#E6E5E0'), soft: v('--color-surface-3', '#232328') };
    }
    function sizeCanvas(cv) {
      var r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      var w = Math.max(10, Math.round(r.width)), h = Math.max(10, Math.round(r.height));
      if (cv.width !== w * dpr || cv.height !== h * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
      var g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { g: g, w: w, h: h };
    }
    function drawGraph(cv, G, pos, cur, opts) {
      if (!cv || !cv.getContext || !G) return;
      var s = sizeCanvas(cv), g = s.g, w = s.w, h = s.h, c = colors(), pad = opts.big ? 28 : 18;
      var X = function (n) { return pad + (pos[n][0] + 1) / 2 * (w - pad * 2); }, Y = function (n) { return pad + (pos[n][1] + 1) / 2 * (h - pad * 2); };
      g.clearRect(0, 0, w, h);
      var hv = opts.hover, nb = {};
      if (hv) { nb[hv] = 1; G.edges.forEach(function (e) { if (e[0] === hv) nb[e[1]] = 1; if (e[1] === hv) nb[e[0]] = 1; }); }
      g.lineWidth = 1;
      G.edges.forEach(function (e) {
        var lit = hv && (e[0] === hv || e[1] === hv) || (!hv && (e[0] === cur || e[1] === cur));
        g.strokeStyle = lit ? c.accent : c.edge; g.globalAlpha = lit ? 0.9 : (hv ? 0.25 : 0.7);
        g.beginPath(); g.moveTo(X(e[0]), Y(e[0])); g.lineTo(X(e[1]), Y(e[1])); g.stroke();
      });
      g.globalAlpha = 1;
      var deg = {}; G.edges.forEach(function (e) { deg[e[0]] = (deg[e[0]] || 0) + 1; deg[e[1]] = (deg[e[1]] || 0) + 1; });
      G.nodes.forEach(function (n) {
        var r = (opts.big ? 3 : 3.5) + Math.min(5, Math.sqrt(deg[n] || 0) * (opts.big ? 0.9 : 1.1));
        if (n === cur) r += 2;
        g.globalAlpha = hv && !nb[n] ? 0.3 : 1;
        g.beginPath(); g.arc(X(n), Y(n), r, 0, Math.PI * 2);
        g.fillStyle = n === cur ? c.accent : visited.indexOf(n) >= 0 ? c.seen : c.ink4;
        g.fill();
        if (n === cur) { g.strokeStyle = c.page; g.lineWidth = 2; g.stroke(); g.lineWidth = 1; }
      });
      g.globalAlpha = 1;
      g.font = (opts.big ? '12px ' : '11px ') + (getComputedStyle(el).fontFamily || 'sans-serif');
      g.textAlign = 'center'; g.textBaseline = 'top';
      G.nodes.forEach(function (n) {
        var show = n === cur || n === hv || (!opts.big && G.nodes.length <= 14) || (hv && nb[n] && opts.big);
        if (!show) return;
        var label = D.pages[n].t; if (label.length > 26) label = label.slice(0, 25) + '…';
        var tw = g.measureText(label).width, x = Math.max(tw / 2 + 4, Math.min(w - tw / 2 - 4, X(n))), y = Math.min(h - 16, Y(n) + 9);
        g.fillStyle = c.page; g.globalAlpha = 0.75; g.fillRect(x - tw / 2 - 3, y - 1, tw + 6, 15); g.globalAlpha = 1;
        g.fillStyle = n === cur || n === hv ? c.ink : c.ink3; g.fillText(label, x, y);
      });
      cv._hit = function (mx, my) {
        var best = null, bd = 14 * 14;
        G.nodes.forEach(function (n) { var dx = X(n) - mx, dy = Y(n) - my, dd = dx * dx + dy * dy; if (dd < bd) { bd = dd; best = n; } });
        return best;
      };
    }
    function drawLocal() {
      var cv = el.querySelector('#hw-graph'); if (!cv) return;
      var box = el.querySelector('.hw-graphbox');
      box.hidden = route.kind === 'domain' || route.kind === 'tag';
      if (box.hidden) return;
      if (route.kind === 'home') { graphG = globalGraph(); graphPos = graphG._pos; drawGraph(cv, graphG, graphPos, null, { hover: hover }); return; }
      graphG = localGraph(D.pages, route.id, 1); graphG.pin = true;
      if (graphG.nodes.length < 6) { graphG = localGraph(D.pages, route.id, 2); graphG.pin = true; }
      graphPos = layout(graphG, 200);
      drawGraph(cv, graphG, graphPos, route.id, { hover: hover });
    }
    var globalCache = null;
    function globalGraph() {
      if (globalCache) return globalCache;
      var all = Object.keys(D.pages), seen = {}, edges = [];
      all.forEach(function (s) { D.pages[s].l.forEach(function (t) { var k = s < t ? s + '|' + t : t + '|' + s; if (!seen[k]) { seen[k] = 1; edges.push([s, t]); } }); });
      globalCache = { nodes: all, edges: edges };
      globalCache._pos = layout(globalCache, 260);
      return globalCache;
    }
    function openGlobal() {
      var m = el.querySelector('#hw-gmodal'); m.hidden = false; globalOpen = true;
      var cv = el.querySelector('#hw-gcanvas');
      var G = globalGraph();
      requestAnimationFrame(function () { drawGraph(cv, G, G._pos, route.kind === 'page' ? route.id : null, { big: true }); });
      m.querySelector('[data-hw="close-global"]').focus();
    }
    function closeGlobal() { el.querySelector('#hw-gmodal').hidden = true; globalOpen = false; }

    // ---------------------------------------------------------------- search
    function openSearch() {
      var s = el.querySelector('#hw-search'); s.hidden = false;
      var q = el.querySelector('#hw-q'); q.value = ''; runSearch('');
      setTimeout(function () { q.focus(); }, 0);
    }
    function closeSearch() { var s = el.querySelector('#hw-search'); if (s.hidden) return false; s.hidden = true; return true; }
    function runSearch(q) {
      results = q.trim() ? search(D.index, q, 30) : Object.keys(D.pages).filter(function (s) { return D.pages[s].d === 'nav'; }).concat(visited.slice().reverse().filter(function (s) { return D.pages[s] && D.pages[s].d !== 'nav'; }).slice(0, 8))
        .map(function (s) { return { slug: s, title: D.pages[s].t, snippet: { text: D.pages[s].s, hl: [] } }; });
      sel = 0;
      var ul = el.querySelector('#hw-res');
      if (!results.length) {
        ul.innerHTML = '<li class="hw-noresult"><img src="/assets/img/icons3d/bc-ic-faq-256.webp" alt="" width="56" height="56"><span>' + esc(T('Không có kết quả cho “', 'No results for “')) + esc(q) + '”</span></li>';
        el.querySelector('#hw-prev').innerHTML = '';
        return;
      }
      ul.innerHTML = (q.trim() ? '' : '<li class="hw-reshead" role="presentation">' + esc(T('Gợi ý', 'Suggestions')) + '</li>') + results.map(function (r, i) {
        var sn = r.snippet, t = sn.text, hl = sn.hl[0];
        var snHtml = hl ? esc(t.slice(0, hl[0])) + '<mark>' + esc(t.slice(hl[0], hl[1])) + '</mark>' + esc(t.slice(hl[1])) : esc(t);
        var p = D.pages[r.slug], d = domainOf(p.d);
        return '<li role="option" id="hw-r' + i + '" data-i="' + i + '" aria-selected="' + (i === 0) + '"><b>' + esc(r.title) + '</b><em>' + esc(d.t) + '</em><small>' + snHtml + '</small></li>';
      }).join('');
      preview();
    }
    function preview() {
      el.querySelectorAll('#hw-res [role=option]').forEach(function (li) { var on = +li.dataset.i === sel; li.setAttribute('aria-selected', on); if (on) { li.scrollIntoView({ block: 'nearest' }); el.querySelector('#hw-q').setAttribute('aria-activedescendant', li.id); } });
      var r = results[sel], pv = el.querySelector('#hw-prev');
      if (!r || ctx.isMobile()) { pv.innerHTML = ''; return; }
      var p = D.pages[r.slug];
      pv.innerHTML = '<h2>' + esc(p.t) + '</h2><p class="hw-sum">' + esc(p.s) + '</p><div class="hw-body">' + renderBody(p.b, D.pages) + '</div>';
    }
    function pick(i) { var r = results[i]; if (!r) return; closeSearch(); go(r.slug, { push: true }); focusMain(); }
    function focusMain() { var m = el.querySelector('.hw-main'); try { m.focus({ preventScroll: true }); } catch (e) { m.focus(); } }

    // ---------------------------------------------------------------- misc UI
    function syncTheme() { el.querySelectorAll('[data-hw="theme"]').forEach(function (b) { b.innerHTML = ic(ctx.theme() === 'light' ? 'moon' : 'sun'); }); }
    function setReader(on) { reader = on; el.dataset.reader = on ? '1' : '0'; ctx.store.set('reader', on); var b = el.querySelector('.hw-left [data-hw="reader"]'); if (b) b.setAttribute('aria-pressed', on); setTimeout(drawLocal, 0); }
    function openDrawer() { el.classList.add('is-drawer'); el.querySelector('.hw-scrim').hidden = false; el.querySelector('[data-hw="drawer"]').setAttribute('aria-expanded', 'true'); var f = el.querySelector('.hw-left .hw-sbtn'); if (f) f.focus(); }
    function closeDrawer() { if (!el.classList.contains('is-drawer')) return; el.classList.remove('is-drawer'); el.querySelector('.hw-scrim').hidden = true; el.querySelector('[data-hw="drawer"]').setAttribute('aria-expanded', 'false'); }
    function setTheme() {
      var next = ctx.theme() === 'light' ? 'dark' : 'light';
      if (window.BC && typeof window.BC.setTheme === 'function') window.BC.setTheme(next);
      else { document.documentElement.setAttribute('data-theme', next); try { localStorage.setItem('bc-theme', next); } catch (e) { /* noop */ } }
    }

    function wire() {
      var sig = { signal: ctx.signal };
      el.addEventListener('click', function (e) {
        var a = e.target.closest('a[data-w]');
        if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) { e.preventDefault(); closeSearch(); go(a.dataset.w, { push: true }); focusMain(); return; }
        var tc = e.target.closest('a[data-toc]');
        if (tc) { e.preventDefault(); var h = el.querySelector('#' + tc.dataset.toc); if (h) h.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); return; }
        var hb = e.target.closest('[data-hub]'); if (hb) { ctx.go(hb.dataset.hub); return; }
        var li = e.target.closest('#hw-res [role=option]'); if (li) { pick(+li.dataset.i); return; }
        var b = e.target.closest('[data-hw]'); if (!b) { if (e.target.id === 'hw-search') closeSearch(); if (e.target.id === 'hw-gmodal') closeGlobal(); return; }
        var k = b.dataset.hw;
        if (k === 'search') openSearch();
        else if (k === 'close-search') closeSearch();
        else if (k === 'reader') setReader(!reader);
        else if (k === 'theme') setTheme();
        else if (k === 'drawer') { if (el.classList.contains('is-drawer')) closeDrawer(); else openDrawer(); }
        else if (k === 'close-drawer') closeDrawer();
        else if (k === 'global') openGlobal();
        else if (k === 'close-global') closeGlobal();
      }, sig);
      el.addEventListener('toggle', function (e) {
        var d = e.target; if (!d.classList || !d.classList.contains('hw-fold')) return;
        tree[d.dataset.d] = d.open; ctx.store.set('tree', tree);
      }, Object.assign({ capture: true }, sig));
      var q = el.querySelector('#hw-q');
      q.addEventListener('input', function () { runSearch(q.value); }, sig);
      q.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown') { e.preventDefault(); if (results.length) { sel = (sel + 1) % results.length; preview(); } }
        else if (e.key === 'ArrowUp') { e.preventDefault(); if (results.length) { sel = (sel - 1 + results.length) % results.length; preview(); } }
        else if (e.key === 'Enter') { e.preventDefault(); pick(sel); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSearch(); }
      }, sig);
      ctx.onKey(function (e) {
        var typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') || (e.target && e.target.isContentEditable);
        if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); openSearch(); return; }
        if (e.key === '/' && !typing) { e.preventDefault(); openSearch(); return; }
        if (e.key === 'Escape') { if (closeSearch()) return; if (globalOpen) { closeGlobal(); return; } closeDrawer(); }
      });
      // graph hover / click (local and global)
      ['#hw-graph', '#hw-gcanvas'].forEach(function (sel2) {
        var cv = el.querySelector(sel2), big = sel2 === '#hw-gcanvas';
        cv.addEventListener('mousemove', function (e) {
          if (!cv._hit) return; var r = cv.getBoundingClientRect(), n = cv._hit(e.clientX - r.left, e.clientY - r.top);
          if (n === hover) return; hover = n; cv.style.cursor = n ? 'pointer' : 'default';
          if (big) { var G = globalGraph(); drawGraph(cv, G, G._pos, route.kind === 'page' ? route.id : null, { big: true, hover: hover }); }
          else drawGraph(cv, graphG, graphPos, route.kind === 'page' ? route.id : null, { hover: hover });
        }, sig);
        cv.addEventListener('mouseleave', function () { hover = null; if (big) { var G = globalGraph(); drawGraph(cv, G, G._pos, route.kind === 'page' ? route.id : null, { big: true }); } else drawLocal(); }, sig);
        cv.addEventListener('click', function (e) {
          if (!cv._hit) return; var r = cv.getBoundingClientRect(), n = cv._hit(e.clientX - r.left, e.clientY - r.top);
          if (n) { hover = null; if (big) closeGlobal(); go(n, { push: true }); }
        }, sig);
      });
      window.addEventListener('popstate', function () { if (!ctx.active()) return; var w = new URLSearchParams(location.search).get('w') || ''; var cur = route.kind === 'home' ? '' : route.kind === 'page' ? route.id : (route.kind === 'tag' ? 'tag:' : 'd:') + route.id; if (w !== cur) go(w, { silent: true }); }, sig);
      var rz = 0;
      window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { if (ctx.active()) drawLocal(); }, 120); }, sig);
      ctx.onTheme(function () { syncTheme(); drawLocal(); if (globalOpen) openGlobal(); });
      // below 1100 px the graph / TOC / backlinks column flows under the article (inside the scrolling main column)
      var mqR = window.matchMedia('(max-width: 1099px)');
      var placeRight = function () {
        var r = el.querySelector('.hw-right'), main = el.querySelector('.hw-main'), grid = el.querySelector('.hw-grid');
        if (!r || !main || !grid) return;
        if (mqR.matches) { if (r.parentNode !== main) main.appendChild(r); } else if (r.parentNode !== grid) grid.appendChild(r);
        drawLocal();
      };
      placeRight();
      if (mqR.addEventListener) mqR.addEventListener('change', placeRight, sig); else mqR.addListener(placeRight);
    }
  }

  var def = {
    id: 'wiki',
    keepAlive: true,
    css: '/assets/css/pages/hub-more.css',
    mount: mount,
    onShow: function () { window.dispatchEvent(new Event('resize')); }
  };
  function boot() {
    if (window.BCHub && typeof window.BCHub.register === 'function') window.BCHub.register(def);
    else (window.BCHubQueue = window.BCHubQueue || []).push(def);
  }

  return { fold: fold, tokens: tokens, plainText: plainText, buildIndex: buildIndex, search: search, snippet: snippet, inline: inline, renderBody: renderBody,
    toc: toc, localGraph: localGraph, layout: layout, readMinutes: readMinutes, parseRoute: parseRoute, def: def, boot: boot };
});
