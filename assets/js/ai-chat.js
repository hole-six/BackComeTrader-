/* BackComTrader AI assistant "Lisa": launcher + chat panel (contract: docs/ai-assistant.md).
 * Plain deferred script, no dependencies. Renders nothing until GET /api/ai/config says enabled.
 * The tag may carry data-css (stylesheet, injected only when enabled) and data-md (indicator-md.js, imported lazily
 * when the panel opens) so both URLs keep the build's content hash.
 * Position: stacked above the support chat launcher (.sw-launch, measured), bottom corner when there is none. */
(function () {
  'use strict';
  var W = window, D = document, H = D.documentElement;
  if (W.__bcAiChat || !W.fetch || !W.Promise) return;
  W.__bcAiChat = 1;
  var me = D.currentScript;
  var CSS = (me && me.dataset.css) || '/assets/css/ai-chat.css';
  var MD = (me && me.dataset.md) || '/assets/js/app/indicator-md.js';
  var vi = /^vi/i.test(H.lang || '');
  // every site language: the server maps the html lang tag (pt-BR, zh-TW…) and sends the widget's words translated (cfg.ui,
  // keyed by the English text); vi uses the Vietnamese text, every other language its translation or English
  var LANG = (H.lang || 'vi').slice(0, 12);
  var UI = {};
  var L = function (a, b) { return vi ? a : (UI[b] || b); };
  var MAX = 1500, DAY = 864e5, GAP = 10;
  var PHONE = '(max-width: 640px)';

  function store(kind) {
    return {
      get: function (k) { try { return W[kind].getItem(k); } catch (e) { return null; } },
      set: function (k, v) { try { W[kind].setItem(k, v); } catch (e) { /* private mode */ } },
      del: function (k) { try { W[kind].removeItem(k); } catch (e) { /* private mode */ } },
    };
  }
  var LS = store('localStorage'), SS = store('sessionStorage');

  function api(method, url, body) {
    return fetch(url, {
      method: method, credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (j) {
        var retry = Number((j && j.data && j.data.retry_after) || res.headers.get('Retry-After')) || 0;
        return { ok: res.ok && j.success !== false, status: res.status, data: j && j.data, message: j && j.message, retry: retry };
      });
    }, function () { return { ok: false, status: 0, data: null }; });
  }

  function el(tag, cls, text) {
    var n = D.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function svg(markup) { var t = D.createElement('template'); t.innerHTML = markup; return t.content.firstChild; } // static markup only
  var BOT = '<svg class="ai-bot" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path d="M32 7.5v4" stroke="#FFC72C" stroke-width="3" stroke-linecap="round"/><circle class="ai-tip" cx="32" cy="5" r="3.6" fill="#FFC72C"/><rect x="1.5" y="29" width="6" height="14" rx="3" fill="#FFC72C"/><rect x="56.5" y="29" width="6" height="14" rx="3" fill="#FFC72C"/><rect x="6.5" y="11.5" width="51" height="49" rx="16" fill="#121110" stroke="#FFC72C" stroke-width="3"/><g transform="translate(23.3 13.9) scale(.268)"><g fill="none" stroke="#FFC72C" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 10.5V54"/><path stroke-linecap="butt" d="M20.34 44.79A14 14 0 1 0 37.38 26.54"/></g><path fill="#FFC72C" stroke="#FFC72C" stroke-width="2" stroke-linejoin="round" d="M39.07 17.69L27.46 24.07L34.71 35.15Z"/></g><rect x="12.5" y="32" width="39" height="22" rx="11" fill="#2B2720" stroke="#FFC72C" stroke-opacity=".45" stroke-width="1.5"/><g class="ai-eyes"><rect x="19" y="38" width="9" height="8" rx="4" fill="#FFC72C"/><rect x="36" y="38" width="9" height="8" rx="4" fill="#FFC72C"/><circle cx="25.6" cy="40.4" r="1.3" fill="#FFF3CC"/><circle cx="42.6" cy="40.4" r="1.3" fill="#FFF3CC"/></g><path d="M28.5 49.6q3.5 2 7 0" fill="none" stroke="#FFC72C" stroke-width="2" stroke-linecap="round"/></svg>';
  var SEND = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg>';
  var UP = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M7 10v10H4V10h3Zm0 0 4-7c1.7 0 2.6 1 2.3 2.7L12.8 9H19a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.8 20H7"/></svg>';
  var DOWN = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M7 14V4H4v10h3Zm0 0 4 7c1.7 0 2.6-1 2.3-2.7l-.5-3.3H19a2 2 0 0 0 2-2.3l-1.2-7A2 2 0 0 0 17.8 4H7"/></svg>';
  var CLOSE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  var PERSON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>';

  // ---- page facts ---------------------------------------------------------------------------------------------------
  var isHub = function () { return (D.body && D.body.classList.contains('page-chart')) || /\/tools\/chart\/?$/.test(location.pathname); };
  var qp = function (k) { try { return new URLSearchParams(location.search).get(k); } catch (e) { return null; } };
  var hubTab = null;
  var tab = function () { return isHub() ? (hubTab || qp('tab') || 'chart') : null; };
  function context() {
    var c = {};
    if (section) c.section = section.slice(0, 200);
    var t = tab();
    if (t) {
      c.tab = t;
      var sym = qp('sym'), tf = qp('tf');
      try { var lay = W.BCChart && W.BCChart.layout; if (lay) { sym = lay.sym || sym; tf = lay.tf || tf; } } catch (e) { /* chart not ready */ }
      if (sym) c.symbol = String(sym).slice(0, 40);
      if (tf) c.tf = String(tf).slice(0, 12);
    }
    return Object.keys(c).length ? c : undefined;
  }
  function withTab(url) { var t = tab(); return t ? url + '&tab=' + encodeURIComponent(t) : url; }

  // ---- state --------------------------------------------------------------------------------------------------------
  var cfg = null, host, dock, launch, bubble, bubbleQ, panel, log, chips, form, input, count, human, sub, title;
  var built = false, restoredFor = null, busy = false, convId = null, section = null, typingEl = null;
  var md = null;
  var loadMd = function () {
    if (!md) md = import(MD).then(function (m) { return m.renderMd; }, function () { md = null; return null; });
    return md;
  };
  var convKey = function () { return 'bc_ai_conv:' + (cfg && cfg.scope || 'site'); };
  function readConv() {
    try { var o = JSON.parse(LS.get(convKey()) || 'null'); if (o && o.id && Date.now() - o.ts < DAY) return o.id; } catch (e) { /* bad JSON */ }
    return null;
  }
  function saveConv(id) { if (id) LS.set(convKey(), JSON.stringify({ id: String(id), ts: Date.now() })); else LS.del(convKey()); }

  // ---- boot ---------------------------------------------------------------------------------------------------------
  function getConfig() {
    return api('GET', withTab('/api/ai/config?path=' + encodeURIComponent(location.pathname))).then(function (r) {
      return r.ok && r.data && r.data.enabled ? r.data : null;
    });
  }
  function boot() {
    getConfig().then(function (c) {
      if (!c) return;
      cfg = c; UI = c.ui || {};
      if (!D.querySelector('link[href*="/assets/css/ai-chat.css"]')) {
        var link = el('link'); link.rel = 'stylesheet'; link.href = CSS;
        link.onload = mount; link.onerror = function () { link.remove(); };
        D.head.appendChild(link);
      } else mount();
    });
  }

  function mount() {
    if (host) return;
    host = el('div', 'ai-host');
    host.setAttribute('data-ai-scope', cfg.scope || 'site');
    dock = el('div', 'ai-dock');
    bubble = el('div', 'ai-bubble'); bubble.hidden = true;
    bubbleQ = el('button', 'ai-bubble-q'); bubbleQ.type = 'button';
    var bx = el('button', 'ai-bubble-x', '×'); bx.type = 'button';
    bx.setAttribute('aria-label', L('Ẩn gợi ý', 'Hide tip'));
    bubble.append(bubbleQ, bx);
    launch = el('button', 'ai-launch'); launch.type = 'button';
    launch.setAttribute('aria-haspopup', 'dialog'); launch.setAttribute('aria-expanded', 'false'); launch.setAttribute('aria-controls', 'bc-ai-chat');
    launch.append(svg(BOT), el('span', 'ai-launch-t', L('Hỏi {name}', 'Ask {name}').replace('{name}', cfg.name || 'Lisa')));
    dock.append(bubble, launch);
    host.append(dock);
    D.body.appendChild(host);
    labels();
    launch.addEventListener('click', function () { if (panel && panel.open) close(); else open(); });
    bubbleQ.addEventListener('click', function () {
      var q = bubbleQ.dataset.q;
      hideBubble();
      open().then(function () { if (q) send(q); });
    });
    bx.addEventListener('click', function () { SS.set('bc_ai_bubble', 'off'); hideBubble(); });
    // the support chat opens over our panel: close ours first
    D.addEventListener('click', function (e) { if (panel && panel.open && e.target.closest && e.target.closest('.sw-launch')) close(true); }, true);
    trackPosition();
    trackSections();
    setTimeout(function () { bubbleTick(true); }, 3500);
    setInterval(bubbleGuard, 1500);
  }
  function labels() {
    var name = cfg.name || 'Lisa';
    launch.setAttribute('aria-label', L('Hỏi {name}, trợ lý AI', 'Ask {name}, AI assistant').replace('{name}', name));
    launch.querySelector('.ai-launch-t').textContent = L('Hỏi {name}', 'Ask {name}').replace('{name}', name);
    if (built) { title.textContent = name; sub.textContent = cfg.title || L('Trợ lý AI', 'AI assistant'); }
  }

  // ---- position: above the support launcher ------------------------------------------------------------------------
  var raf = 0, soloOk = false;
  function place() {
    raf = 0;
    var sw = D.querySelector('.sw-launch');
    var r = sw && sw.getBoundingClientRect();
    if (r && r.width) {
      host.removeAttribute('data-ai-solo');
      var rtl = (H.getAttribute('dir') || '').toLowerCase() === 'rtl';
      host.style.setProperty('--ai-end', Math.max(0, Math.round(rtl ? r.left : H.clientWidth - r.right)) + 'px');
      // other floating pills in the same corner column (the app's "Admin panel" entry for staff): stack above them too
      var top = r.top;
      Array.prototype.forEach.call(D.querySelectorAll('[data-admin-entry]'), function (n) {
        var o = n.getBoundingClientRect();
        if (o.width && o.top < top && o.left < r.right && o.right > r.left) top = o.top;
      });
      host.style.setProperty('--ai-bottom', Math.max(0, Math.round(W.innerHeight - top + GAP)) + 'px');
    } else {
      host.style.removeProperty('--ai-end'); host.style.removeProperty('--ai-bottom');
      host.toggleAttribute('data-ai-solo', !sw && soloOk); // no support launcher (after it had time to mount)
    }
  }
  var schedule = function () { if (!raf) raf = requestAnimationFrame(place); };
  function trackPosition() {
    setTimeout(function () { soloOk = true; schedule(); }, 5000);
    W.addEventListener('resize', schedule);
    var ro = W.ResizeObserver ? new ResizeObserver(schedule) : null, watched = null;
    var watch = function () {
      var sw = D.querySelector('.sw-launch');
      if (sw && sw !== watched && ro) { ro.disconnect(); ro.observe(sw); watched = sw; }
      schedule();
    };
    if (W.MutationObserver) {
      new MutationObserver(watch).observe(D.body, { childList: true });
      new MutationObserver(schedule).observe(H, { attributes: true, attributeFilter: ['class', 'style', 'dir'] });
    }
    watch();
  }

  // ---- sections in view -------------------------------------------------------------------------------------------
  var heads = [], secTimer = 0, suggestCache = new Map();
  function findHeads() {
    if (cfg.scope === 'admin') return [];
    var root = D.querySelector('article') || D.querySelector('main, #main');
    if (!root) return [];
    return Array.prototype.filter.call(root.querySelectorAll('h2, h3'), function (h) {
      return !h.closest('header, footer, nav, aside, dialog, [role="dialog"], .ai-host, .sw-host, .bca, .bc-dc-scrim') && h.textContent.trim().length > 2;
    });
  }
  function trackSections() {
    if (!W.IntersectionObserver) return;
    heads = findHeads();
    if (heads.length < 2) return;
    var io = new IntersectionObserver(function () {
      var line = W.innerHeight * 0.45, cur = null;
      for (var i = 0; i < heads.length; i++) {
        var top = heads[i].getBoundingClientRect().top;
        if (top < line) cur = heads[i]; else break;
      }
      var text = cur ? cur.textContent.replace(/\s+/g, ' ').trim().slice(0, 200) : null;
      if (text === section) return;
      clearTimeout(secTimer);
      secTimer = setTimeout(function () { section = text; onSection(); }, 800);
    }, { rootMargin: '0px 0px -55% 0px', threshold: 0 });
    heads.forEach(function (h) { io.observe(h); });
  }
  function suggest(sec) {
    var key = (tab() || '') + '|' + (sec || '');
    if (!sec) return Promise.resolve((cfg.suggestions || []).slice(0, 4));
    if (!suggestCache.has(key)) {
      suggestCache.set(key, api('GET', withTab('/api/ai/suggest?path=' + encodeURIComponent(location.pathname) + '&section=' + encodeURIComponent(sec) + '&lang=' + LANG)).then(function (r) {
        var q = r.ok && r.data && Array.isArray(r.data.questions) ? r.data.questions.filter(function (s) { return typeof s === 'string' && s.trim(); }) : [];
        if (!r.ok) suggestCache.delete(key);
        return q.length ? q : (cfg.suggestions || []);
      }));
    }
    return suggestCache.get(key);
  }
  function onSection() {
    var sec = section;
    if (panel && panel.open) paintChips();
    if (!sec) return;
    suggest(sec).then(function (q) { if (sec === section && q[0]) { pendingQ = { text: q[0], q: q[0] }; bubbleTick(); } });
  }

  // ---- bubble ---------------------------------------------------------------------------------------------------------
  var lastChange = 0, pendingQ = null, shownQ = null, bubbleTimer = 0, hideTimer = 0, wantBubble = false;
  var bubbleOff = function () { return SS.get('bc_ai_bubble') === 'off'; };
  function blocked() {
    if (D.hidden) return true;
    // cookie bar / risk disclaimer / announcement / any open dialog (some stay in the DOM hidden: check they show)
    var m = D.querySelectorAll('.bc-ck-bar, .bc-ck-scrim, .bc-dc-scrim:not(.is-closing), .bca, dialog[open], [aria-modal="true"]');
    for (var i = 0; i < m.length; i++) if (m[i].getClientRects().length && getComputedStyle(m[i]).visibility !== 'hidden') return true;
    return false;
  }
  function bubbleTick(first) {
    if (bubbleOff()) return;
    if (first) { wantBubble = true; if (!pendingQ) pendingQ = { text: L('Thắc mắc gì hỏi tớ nhé 👋', 'Any question? Ask me 👋'), q: '' }; }
    if (!wantBubble || !pendingQ) return;
    var wait = lastChange + 20000 - Date.now();
    clearTimeout(bubbleTimer);
    if (wait > 0) { bubbleTimer = setTimeout(bubbleTick, wait); return; }
    if (blocked()) { bubbleTimer = setTimeout(bubbleTick, 1500); return; }
    bubbleQ.textContent = pendingQ.text;
    bubbleQ.dataset.q = pendingQ.q;
    bubbleQ.setAttribute('aria-label', pendingQ.q ? L('Hỏi {name}: ', 'Ask {name}: ').replace('{name}', cfg.name || 'Lisa') + pendingQ.q : L('Mở trợ lý AI', 'Open the AI assistant'));
    shownQ = pendingQ; pendingQ = null;
    lastChange = Date.now();
    bubble.hidden = false;
    bubble.classList.remove('is-in'); void bubble.offsetWidth; bubble.classList.add('is-in');
    clearTimeout(hideTimer);
    if (W.matchMedia(PHONE).matches) hideTimer = setTimeout(function () { bubble.hidden = true; }, 12000);
  }
  function hideBubble() { bubble.hidden = true; clearTimeout(hideTimer); }
  // something modal came up over the page (cookie bar, disclaimer, announcement, a dialog): hide, show again when free
  function bubbleGuard() {
    if (bubble.hidden || !blocked()) return;
    hideBubble();
    if (!pendingQ) pendingQ = shownQ;
    lastChange = 0;
    bubbleTick();
  }

  // ---- panel ----------------------------------------------------------------------------------------------------------
  function build() {
    built = true;
    panel = el('dialog', 'ai-panel'); panel.id = 'bc-ai-chat';
    panel.setAttribute('aria-labelledby', 'ai-title');
    var head = el('header', 'ai-head');
    var av = el('span', 'ai-av'); av.append(svg(BOT));
    var hd = el('div', 'ai-hd');
    title = el('h2', 'ai-title'); title.id = 'ai-title';
    sub = el('p', 'ai-sub');
    hd.append(title, sub);
    var x = el('button', 'ai-close'); x.type = 'button'; x.append(svg(CLOSE));
    x.setAttribute('aria-label', L('Đóng trợ lý', 'Close assistant'));
    head.append(av, hd, x);
    log = el('div', 'ai-log'); log.setAttribute('role', 'log'); log.setAttribute('aria-live', 'polite'); log.tabIndex = 0;
    log.setAttribute('aria-label', L('Hội thoại với trợ lý', 'Conversation with the assistant'));
    chips = el('div', 'ai-chips'); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', L('Câu hỏi gợi ý', 'Suggested questions'));
    form = el('form', 'ai-form');
    input = el('textarea', 'ai-input'); input.rows = 1; input.maxLength = MAX;
    input.placeholder = L('Nhập câu hỏi…', 'Type your question…');
    input.setAttribute('aria-label', L('Câu hỏi của bạn', 'Your question'));
    input.setAttribute('enterkeyhint', 'send');
    var sendBtn = el('button', 'ai-send'); sendBtn.type = 'submit'; sendBtn.setAttribute('aria-label', L('Gửi', 'Send')); sendBtn.append(svg(SEND));
    count = el('span', 'ai-count'); count.hidden = true; count.setAttribute('aria-live', 'polite');
    form.append(input, sendBtn, count);
    var foot = el('footer', 'ai-foot');
    human = el('button', 'ai-human'); human.type = 'button'; human.append(svg(PERSON), el('span', '', L('Gặp nhân viên', 'Talk to a person')));
    foot.append(human, el('small', 'ai-disc', L('Lisa là trợ lý AI, có thể sai. Không phải lời khuyên đầu tư.', 'Lisa is an AI assistant and can be wrong. Not investment advice.')));
    panel.append(head, log, chips, form, foot);
    host.append(panel);
    labels();

    x.addEventListener('click', function () { close(); });
    human.addEventListener('click', handoff);
    form.addEventListener('submit', function (e) { e.preventDefault(); send(input.value); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); send(input.value); }
    });
    input.addEventListener('input', function () {
      grow();
      var n = input.value.length;
      count.hidden = n < MAX - 300;
      count.textContent = n + '/' + MAX;
    });
    chips.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b && !busy) send(b.dataset.q || b.textContent); });
    log.addEventListener('click', onLogClick);
    panel.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      var f = Array.prototype.filter.call(panel.querySelectorAll('button, [href], textarea, [tabindex]:not([tabindex="-1"])'), function (n) { return !n.disabled && n.getClientRects().length; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && D.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && D.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    panel.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
    panel.addEventListener('click', function (e) { // tap on the modal backdrop (phone sheet never leaves one, but be safe)
      if (e.target !== panel) return;
      var r = panel.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
    });
    if (W.visualViewport) { W.visualViewport.addEventListener('resize', fit); W.visualViewport.addEventListener('scroll', fit); }
  }
  function grow() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 132) + 'px'; }
  function fit() {
    var v = W.visualViewport;
    if (!v || !panel || !panel.open) return;
    panel.style.setProperty('--ai-vh', Math.floor(v.height) + 'px');
    panel.style.setProperty('--ai-kb', Math.max(0, Math.floor(W.innerHeight - v.height - v.offsetTop)) + 'px');
    if (D.activeElement === input) log.scrollTop = log.scrollHeight;
  }

  function open() {
    if (!built) build();
    hideBubble();
    if (!panel.open) {
      var phone = W.matchMedia(PHONE).matches;
      panel.classList.toggle('is-sheet', phone);
      try { if (phone) panel.showModal(); else panel.show(); } catch (e) { panel.setAttribute('open', ''); }
      host.classList.add('is-open');
      launch.setAttribute('aria-expanded', 'true');
      fit();
      if (phone) panel.querySelector('.ai-close').focus({ preventScroll: true });
      else input.focus({ preventScroll: true });
    }
    return restore();
  }
  function close(silent) {
    if (!panel || !panel.open) return;
    panel.close();
    host.classList.remove('is-open');
    launch.setAttribute('aria-expanded', 'false');
    if (!silent) launch.focus({ preventScroll: true });
    if (!bubbleOff() && pendingQ) bubbleTick();
  }

  // first open per scope: greeting + the stored conversation (24 h)
  var restoring = null;
  function restore() {
    var scope = cfg.scope || 'site';
    if (restoredFor === scope) return restoring || Promise.resolve();
    restoredFor = scope;
    convId = readConv();
    log.textContent = '';
    restoring = loadMd().then(function () {
      if (cfg.greeting) addBot({ content: cfg.greeting }, true);
      if (cfg.resting) fail({ status: 503 }, ''); // budget reached: say so before the visitor types
      paintChips();
      if (!convId) return;
      var id = convId;
      var wait = typing();
      return api('GET', '/api/ai/conversations/' + encodeURIComponent(id)).then(function (r) {
        wait.remove();
        if (convId !== id) return;
        if (r.status === 404) { convId = null; saveConv(null); return; }
        if (!r.ok || !r.data) return;
        (r.data.messages || []).forEach(function (m) {
          if (m.role === 'user') addUser(m.content); else if (m.role === 'assistant') addBot(m);
        });
        log.scrollTop = log.scrollHeight;
      });
    });
    return restoring;
  }

  function paintChips() {
    var sec = section;
    suggest(sec).then(function (list) {
      if (sec !== section || !chips) return;
      chips.textContent = '';
      list.slice(0, 4).forEach(function (q) {
        var b = el('button', 'ai-chip', q); b.type = 'button'; b.dataset.q = q;
        chips.append(b);
      });
      chips.hidden = !list.length;
    });
  }

  function addUser(text) {
    dropFollowups();
    var m = el('div', 'ai-msg ai-me');
    m.append(el('p', '', text));
    log.append(m);
    return m;
  }
  function safeHref(u) {
    u = String(u || '').trim();
    return /^https:\/\/[^\s"'<>]+$/i.test(u) || /^\/(?!\/)[^\s"'<>]*$/.test(u) ? u : null;
  }
  function addBot(m, greeting) {
    var box = el('div', 'ai-msg ai-bot');
    var body = el('div', 'ai-md');
    loadMd().then(function (render) {
      if (render) body.innerHTML = render(m.content || '', { h: 4 }); // renderMd escapes all HTML first
      else body.append(el('p', '', m.content || ''));
    });
    box.append(body);
    var src = (m.sources || []).map(function (s) { return { t: s && s.title, u: safeHref(s && s.url) }; }).filter(function (s) { return s.u && s.t; });
    if (src.length) {
      var ul = el('ul', 'ai-src'); ul.setAttribute('aria-label', L('Nguồn', 'Sources'));
      src.slice(0, 5).forEach(function (s) {
        var li = el('li'), a = el('a', '', s.t); a.href = s.u;
        if (/^https:/i.test(s.u) && s.u.indexOf(location.origin) !== 0) { a.target = '_blank'; a.rel = 'noopener nofollow'; }
        li.append(a); ul.append(li);
      });
      box.append(ul);
    }
    if (!greeting && Array.isArray(m.followups)) {
      var fu = el('div', 'ai-fu'); fu.setAttribute('role', 'group'); fu.setAttribute('aria-label', L('Hỏi tiếp', 'Follow-up questions'));
      m.followups.filter(function (q) { return typeof q === 'string' && q.trim(); }).slice(0, 3).forEach(function (q) {
        var b = el('button', 'ai-chip ai-fu-q', q); b.type = 'button'; b.dataset.q = q; fu.append(b);
      });
      if (fu.children.length) { dropFollowups(); box.append(fu); }
    }
    if (!greeting && m.id != null) {
      var v = el('div', 'ai-vote'); v.dataset.id = m.id;
      [[1, UP, L('Câu trả lời hữu ích', 'Helpful answer')], [-1, DOWN, L('Câu trả lời chưa đúng', 'Not helpful')]].forEach(function (o) {
        var b = el('button', 'ai-v'); b.type = 'button'; b.dataset.vote = o[0];
        b.setAttribute('aria-label', o[2]); b.title = o[2];
        b.setAttribute('aria-pressed', String(Number(m.vote) === o[0]));
        b.append(svg(o[1])); v.append(b);
      });
      box.append(v);
    }
    log.append(box);
    return box;
  }
  function dropFollowups() { Array.prototype.forEach.call(log.querySelectorAll('.ai-fu'), function (n) { n.remove(); }); } // only under the latest answer
  function typing() {
    var t = el('div', 'ai-msg ai-bot ai-typing');
    t.setAttribute('role', 'status');
    t.setAttribute('aria-label', L('Lisa đang trả lời…', 'Lisa is typing…'));
    t.append(el('i'), el('i'), el('i'));
    log.append(t);
    log.scrollTop = log.scrollHeight;
    return t;
  }
  function onLogClick(e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.classList.contains('ai-v')) vote(b);
    else if (b.classList.contains('ai-fu-q')) { if (!busy) send(b.dataset.q); }
    else if (b.dataset.retry != null) { b.closest('.ai-msg').remove(); ask(b.dataset.retry); }
    else if (b.classList.contains('ai-handoff')) handoff();
  }
  function vote(b) {
    var box = b.parentNode, val = Number(b.dataset.vote);
    if (b.getAttribute('aria-pressed') === 'true' || !convId) return;
    var prev = box.querySelector('[aria-pressed="true"]');
    box.querySelectorAll('.ai-v').forEach(function (n) { n.setAttribute('aria-pressed', String(n === b)); });
    api('POST', '/api/ai/feedback', { conversation_id: convId, message_id: box.dataset.id, vote: val }).then(function (r) {
      if (!r.ok) { box.querySelectorAll('.ai-v').forEach(function (n) { n.setAttribute('aria-pressed', String(n === prev)); }); return; }
      if (val < 0 && !box.querySelector('.ai-thanks')) {
        box.append(el('p', 'ai-thanks', L('Cảm ơn bạn, đội ngũ sẽ xem lại câu trả lời này.', 'Thanks, the team will review this answer.')));
        strongHandoff(true);
      }
    });
  }

  function send(text) {
    text = String(text || '').trim().slice(0, MAX);
    if (!text || busy) return;
    addUser(text);
    input.value = ''; grow(); count.hidden = true;
    ask(text);
  }
  function ask(text) {
    busy = true;
    panel.classList.add('is-busy');
    var wait = typing();
    var body = { path: location.pathname, title: D.title, lang: LANG, message: text };
    if (convId) body.conversation_id = convId;
    var ctx = context();
    if (ctx) body.context = ctx;
    api('POST', '/api/ai/chat', body).then(function (r) {
      wait.remove();
      busy = false;
      panel.classList.remove('is-busy');
      if (r.ok && r.data && r.data.message) {
        if (r.data.conversation_id) { convId = r.data.conversation_id; saveConv(convId); }
        addBot(r.data.message);
        strongHandoff(!!r.data.handoff_suggested);
      } else fail(r, text);
      log.scrollTop = log.scrollHeight;
    });
  }
  function fail(r, text) {
    var box = el('div', 'ai-msg ai-bot ai-err'), p = el('p');
    box.append(p);
    var retry = function (label) { var b = el('button', 'ai-retry', label || L('Thử lại', 'Try again')); b.type = 'button'; b.dataset.retry = text; box.append(b); return b; };
    var hand = function () { var b = el('button', 'ai-handoff'); b.type = 'button'; b.append(svg(PERSON), el('span', '', L('Gặp nhân viên', 'Talk to a person'))); box.append(b); };
    if (r.status === 429) {
      var left = Math.max(1, Math.ceil(r.retry || 10));
      var btn = retry(); btn.disabled = true;
      var tick = function () {
        p.textContent = L('Bạn hỏi hơi nhanh, đợi {n} giây nhé.', 'You are asking a bit fast, please wait {n} s.').replace('{n}', left);
        if (left-- <= 0) { btn.disabled = false; p.textContent = L('Bạn có thể hỏi lại rồi.', 'You can ask again now.'); return; }
        setTimeout(tick, 1000);
      };
      tick();
    } else if (r.status === 402 || r.status === 503) {
      p.textContent = L('Trợ lý đang tạm nghỉ. Bạn nhắn nhân viên hỗ trợ nhé, đội ngũ sẽ trả lời sớm.', 'The assistant is taking a short break. Please message our support team, they will reply soon.');
      hand(); strongHandoff(true);
    } else if (r.status === 422) {
      p.textContent = r.message || L('Câu hỏi chưa hợp lệ, bạn thử viết ngắn gọn hơn nhé.', 'That question could not be sent, please try a shorter one.');
    } else if (r.status === 0) {
      p.textContent = L('Mất kết nối. Kiểm tra mạng rồi thử lại nhé.', 'Connection lost. Check your network and try again.');
      retry(); strongHandoff(true);
    } else {
      p.textContent = L('Lisa chưa trả lời được lúc này.', 'Lisa could not answer right now.');
      retry(); hand(); strongHandoff(true);
    }
    log.append(box);
  }
  function strongHandoff(on) { if (human) human.classList.toggle('is-strong', on); }
  function handoff() {
    var sw = D.querySelector('.sw-launch');
    if (sw && sw.getClientRects().length) { close(true); sw.click(); return; }
    location.href = vi ? '/vi/app/support' : '/app/support';
  }

  // ---- chart hub tabs switch the role -------------------------------------------------------------------------------
  W.addEventListener('bchub:tab', function (e) {
    if (!cfg) return;
    hubTab = (e.detail && e.detail.id) || 'chart';
    getConfig().then(function (c) {
      if (!host) return;
      if (!c) { close(true); host.hidden = true; return; }
      host.hidden = false;
      var changed = c.scope !== cfg.scope;
      cfg = c; UI = c.ui || UI;
      host.setAttribute('data-ai-scope', cfg.scope || 'site');
      labels();
      if (changed) { restoredFor = null; if (panel && panel.open) restore(); }
      else if (panel && panel.open) paintChips();
    });
  });

  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
})();
