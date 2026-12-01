/* T7-reader-app — reader (vanilla JS): chapter nav, TOC drawer, settings (localStorage), progress + resume,
   bookmarks, highlights + notes on selection, search inside book, time left, focus mode, keyboard, swipe.
   Storage keys (shared with library.js): bc-lib:settings | pos:<doc> | prog:<doc> | recent | bm:<doc> | hl:<doc> */
(function () {
  'use strict';
  var d = document, root = d.documentElement, rd = d.getElementById('rd');
  if (!rd) return;
  var I = {}; try { I = JSON.parse(d.getElementById('rd-i18n').textContent); } catch (e) {}
  var ds = rd.dataset;
  var DOC = ds.doc, CH = ds.ch, CHT = ds.chTitle, TITLE = ds.title, CHL = ds.chLabel, LANG = ds.lang;
  var WORDS = +ds.words || 0, AFTER = +ds.wordsAfter || 0, WPM = +ds.wpm || 230;
  var PREV = ds.prev || '', NEXT = ds.next || '', BASE = ds.base, IS_BOOK = DOC.indexOf('book:') === 0;
  var SELF = location.pathname.replace(/\/$/, '');
  var text = d.getElementById('rd-text');
  var $ = function (s, c) { return (c || rd).querySelector(s); }, $$ = function (s, c) { return [].slice.call((c || rd).querySelectorAll(s)); };
  var fmt = function (s, o) { return String(s || '').replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var store = {
    get: function (k, f) { try { var v = localStorage.getItem('bc-lib:' + k); return v ? JSON.parse(v) : f; } catch (e) { return f; } },
    set: function (k, v) { try { localStorage.setItem('bc-lib:' + k, JSON.stringify(v)); } catch (e) {} },
  };
  var uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };
  var coarse = matchMedia('(pointer: coarse)').matches;
  // ?hubtheme + link carrying live in the inline head script (window.__bcHub); the reader only uses its helpers.
  var hubtheme = new URLSearchParams(location.search).get('hubtheme');
  hubtheme = hubtheme === 'dark' || hubtheme === 'light' ? hubtheme : '';
  function withTheme(url) { return window.__bcHub && url ? window.__bcHub.withTheme(url) : url; }
  function go(url) { if (url) location.href = withTheme(url); }
  function fmtDur(min) {
    if (min < 1) return '<1 ' + I.min;
    min = Math.round(min);
    var h = Math.floor(min / 60), m = min % 60;
    return h ? h + ' ' + I.h + (m ? ' ' + m + ' ' + I.min : '') : m + ' ' + I.min;
  }
  function ago(t) {
    try {
      var rtf = new Intl.RelativeTimeFormat(LANG, { numeric: 'auto' }), s = (t - Date.now()) / 1000;
      var u = [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]];
      for (var i = 0; i < u.length; i++) if (Math.abs(s) >= u[i][1]) return rtf.format(Math.round(s / u[i][1]), u[i][0]);
      return rtf.format(0, 'minute');
    } catch (e) { return ''; }
  }

  /* ---------- toast ---------- */
  var toastEl = $('.rd-toast'), toastT;
  function toast(msg, action, fn) {
    clearTimeout(toastT);
    toastEl.innerHTML = '<span>' + esc(msg) + '</span>' + (action ? '<button type="button">' + esc(action) + '</button>' : '');
    toastEl.hidden = false;
    if (action) toastEl.querySelector('button').onclick = function () { fn(); toastEl.hidden = true; };
    toastT = setTimeout(function () { toastEl.hidden = true; }, action ? 6000 : 2200);
  }

  /* ---------- blocks (stable paragraph indexes for positions, bookmarks, highlights) ---------- */
  var BLOCK = 'p,li,h2,h3,h4,h5,blockquote,figcaption,td,th,dt,dd,pre';
  var blocks = $$(BLOCK, text).filter(function (el) { return !el.querySelector(BLOCK); });
  blocks.forEach(function (b, i) { b.setAttribute('data-pi', i); if (!b.id) b.id = 'p-' + i; });
  var tops = [].slice.call(text.children);

  /* ---------- header offset (T0 app header may be sticky) ---------- */
  function measureTop() {
    var h = d.querySelector('body > header');
    var top = 0;
    if (h && !d.body.classList.contains('rd-focus-on')) { var cs = getComputedStyle(h); if (cs.position === 'sticky' || cs.position === 'fixed') top = h.offsetHeight + (parseFloat(cs.top) || 0); }
    rd.style.setProperty('--rd-top', top + 'px');
    return top;
  }
  var headerTop = measureTop();
  var barH = function () { return rd.classList.contains('is-focus') ? 0 : headerTop + 56; };

  /* ---------- settings ---------- */
  var DEF = { theme: 'auto', font: 'sans', size: innerWidth < 640 ? 17 : 18, lh: 1.75, width: 680, align: 'left', dim: false };
  var S = Object.assign({}, DEF, store.get('settings', {}));
  function applyTheme() {
    root.classList.remove('rd-sepia');
    if (S.theme === 'light' || S.theme === 'dark') root.dataset.theme = S.theme;
    else if (S.theme === 'sepia') { root.dataset.theme = 'light'; root.classList.add('rd-sepia'); }
    else { var t = hubtheme; if (!t) try { t = localStorage.getItem('bc-theme'); } catch (e) {} root.dataset.theme = t || 'dark'; }
  }
  function applySettings(keepPos) {
    var anchor = keepPos ? topBlock() : null, off = anchor ? anchor.getBoundingClientRect().top : 0;
    rd.style.setProperty('--rd-size', S.size + 'px');
    rd.style.setProperty('--rd-lh', S.lh);
    rd.style.setProperty('--rd-w', S.width + 'px');
    rd.dataset.font = S.font; rd.dataset.align = S.align;
    rd.classList.toggle('is-dim', !!S.dim);
    applyTheme();
    $$('[data-set][data-val]').forEach(function (b) { b.setAttribute('aria-checked', String(S[b.dataset.set]) === b.dataset.val); });
    $$('input.rd-range[data-set]').forEach(function (r) {
      var k = r.dataset.set; r.value = S[k];
      r.style.setProperty('--p', ((S[k] - r.min) / (r.max - r.min) * 100) + '%');
    });
    var out = { size: S.size + 'px', lh: (+S.lh).toFixed(2), width: S.width + 'px' };
    $$('output[data-out]').forEach(function (o) { o.textContent = out[o.dataset.out]; });
    var dim = $('input[data-set=dim]'); if (dim) dim.checked = !!S.dim;
    if (anchor) window.scrollTo(0, anchor.getBoundingClientRect().top + scrollY - off);
    if (S.dim) updateActive();
  }
  function setSetting(k, v) {
    if (k === 'size') v = clamp(+v, 14, 28);
    if (k === 'lh' || k === 'width') v = +v;
    S[k] = v; store.set('settings', S); applySettings(true); schedule();
  }
  rd.addEventListener('click', function (e) {
    var b = e.target.closest('[data-set][data-val]');
    if (b) setSetting(b.dataset.set, b.dataset.val);
    var st = e.target.closest('[data-step]');
    if (st) setSetting(st.dataset.step, S[st.dataset.step] + (+st.dataset.d));
    if (e.target.closest('[data-reset-settings]')) { S = Object.assign({}, DEF); store.set('settings', S); applySettings(true); }
  });
  rd.addEventListener('input', function (e) {
    var r = e.target.closest('input.rd-range[data-set]');
    if (r) setSetting(r.dataset.set, r.value);
    if (e.target.matches('input[data-set=dim]')) setSetting('dim', e.target.checked);
  });

  /* ---------- geometry helpers ---------- */
  function topBlock() {
    var y = barH() + 8;
    for (var i = 0; i < blocks.length; i++) if (blocks[i].getBoundingClientRect().bottom > y) return blocks[i];
    return blocks[blocks.length - 1] || null;
  }
  function visibleRange() {
    var y0 = barH() + 8, y1 = innerHeight - 60, a = -1, b = -1;
    for (var i = 0; i < blocks.length; i++) {
      var r = blocks[i].getBoundingClientRect();
      if (r.bottom > y0 && r.top < y1) { if (a < 0) a = i; b = i; } else if (a >= 0) break;
    }
    return [a, b];
  }
  function scrollToEl(el, smooth) {
    if (!el) return;
    var y = el.getBoundingClientRect().top + scrollY - barH() - 20;
    window.scrollTo({ top: Math.max(0, y), behavior: smooth ? 'smooth' : 'auto' });
  }
  function flash(el) { if (!el) return; el.classList.remove('is-target'); void el.offsetWidth; el.classList.add('is-target'); }
  function progress() {
    var r = text.getBoundingClientRect(), y0 = barH(), span = r.height - (innerHeight - y0);
    if (span <= 0) return r.top < innerHeight ? 1 : 0;
    return clamp((y0 - r.top) / span, 0, 1);
  }

  /* ---------- progress, time left, saving ---------- */
  var pctEl = $('[data-pct]'), leftEl = $('[data-left]'), barEl = $('.rd-progress');
  var ready = false, ticking = false, saveT;
  var nCh = $$('.rd-toc li').length || 1;
  function docPct(prog) {
    if (!IS_BOOK) return prog[CH] || 0;
    var s = 0; Object.keys(prog).forEach(function (k) { s += prog[k] >= 0.97 ? 1 : prog[k]; });
    return clamp(s / nCh, 0, 1);
  }
  function update() {
    ticking = false;
    var p = progress();
    barEl.style.setProperty('--rd-p', p.toFixed(4));
    pctEl.textContent = Math.round(p * 100) + '%';
    pctEl.title = fmt(I.pct, { p: Math.round(p * 100) });
    if (p >= 0.995) leftEl.textContent = I.done + (AFTER ? ' · ' + fmt(I.leftBook, { t: fmtDur(AFTER / WPM) }) : '');
    else leftEl.textContent = fmt(I.leftCh, { t: fmtDur(WORDS * (1 - p) / WPM) }) + (IS_BOOK && AFTER ? ' · ' + fmt(I.leftBook, { t: fmtDur((WORDS * (1 - p) + AFTER) / WPM) }) : '');
    if (S.dim) updateActive();
    paintBookmarkBtn();
    if (ready) { clearTimeout(saveT); saveT = setTimeout(save, 350); }
  }
  function schedule() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
  function save() {
    var p = progress(), tb = topBlock(), pi = tb ? +tb.getAttribute('data-pi') : 0;
    var pos = { ch: CH, url: SELF, chTitle: CHT, chLabel: CHL, pi: pi, p: +p.toFixed(4), t: Date.now() };
    store.set('pos:' + DOC, pos);
    var prog = store.get('prog:' + DOC, {}) || {};
    if (!(prog[CH] >= p)) { prog[CH] = +p.toFixed(4); store.set('prog:' + DOC, prog); }
    var rec = (store.get('recent', []) || []).filter(function (r) { return r.doc !== DOC; });
    rec.unshift({ doc: DOC, url: SELF, pi: pi, title: IS_BOOK ? TITLE : CHT, chLabel: IS_BOOK ? CHL + ' · ' + CHT : TITLE, pct: +docPct(prog).toFixed(4), t: Date.now() });
    store.set('recent', rec.slice(0, 12));
    paintToc(prog);
  }
  function updateActive() {
    var y = innerHeight * 0.38, act = null;
    for (var i = 0; i < tops.length; i++) { var r = tops[i].getBoundingClientRect(); if (r.bottom > y) { act = tops[i]; break; } }
    tops.forEach(function (t) { t.classList.toggle('is-active', t === act || (act && t === act.nextElementSibling && t.getBoundingClientRect().top < innerHeight * 0.55)); });
  }

  /* ---------- bars auto-hide ---------- */
  var lastY = scrollY;
  window.addEventListener('scroll', function () {
    var y = scrollY, dy = y - lastY;
    if (!openName) {
      if (y < 80 || dy < -8) rd.classList.remove('is-bars-hidden');
      else if (dy > 8) rd.classList.add('is-bars-hidden');
    }
    if (Math.abs(dy) > 8) lastY = y;
    schedule();
    if (selPop && !selPop.hidden && !editGid) hideSel();
  }, { passive: true });
  window.addEventListener('resize', function () { headerTop = measureTop(); schedule(); });

  /* ---------- panels (drawer / settings / search / note) ---------- */
  var scrim = $('[data-scrim]'), openName = '', lastFocus = null;
  var panels = { toc: $('#rd-drawer'), settings: $('#rd-settings'), search: $('#rd-search'), note: $('#rd-note') };
  function openPanel(name) {
    if (openName === name) return closePanels();
    closePanels(true);
    var el = panels[name]; if (!el) return;
    lastFocus = d.activeElement;
    openName = name; el.hidden = false; scrim.hidden = false;
    scrim.classList.toggle('is-clear', name === 'settings' || name === 'search');
    rd.classList.remove('is-bars-hidden');
    requestAnimationFrame(function () { el.classList.add('is-open'); scrim.classList.add('is-open'); });
    $$('[data-act="' + name + '"]').forEach(function (b) { b.setAttribute('aria-expanded', 'true'); });
    if (name === 'toc') { renderAnn(); paintToc(); var cur = $('.rd-toc li.is-current', el); if (cur) cur.scrollIntoView({ block: 'center' }); setTimeout(function () { ($('.rd-tab.is-on', el) || el).focus(); }, 30); }
    if (name === 'search') setTimeout(function () { var q = $('[data-search-q]'); q.focus(); q.select(); }, 30);
    if (name === 'settings') setTimeout(function () { var b = $('[aria-checked=true]', el); (b || el).focus(); }, 30);
    if (name === 'note') setTimeout(function () { $('[data-note-text]').focus(); }, 30);
  }
  function closePanels(quick) {
    if (!openName) return;
    var el = panels[openName];
    $$('[data-act="' + openName + '"]').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
    el.classList.remove('is-open'); scrim.classList.remove('is-open');
    var name = openName; openName = '';
    var done = function () { if (openName !== name) el.hidden = true; if (!openName) scrim.hidden = true; };
    if (quick) done(); else setTimeout(done, 220);
    if (lastFocus && lastFocus.focus && !quick) try { lastFocus.focus({ preventScroll: true }); } catch (e) {}
  }
  scrim.addEventListener('click', function () { closePanels(); });
  rd.addEventListener('click', function (e) {
    var a = e.target.closest('[data-act]');
    if (a) {
      var act = a.dataset.act;
      if (act === 'focus') toggleFocus();
      else if (act === 'bookmark') toggleBookmark();
      else openPanel(act);
      return;
    }
    if (e.target.closest('[data-close]')) { closePanels(); return; }
    var tab = e.target.closest('[data-tab]');
    if (tab) showTab(tab.dataset.tab);
  });
  function showTab(name) {
    $$('.rd-tab').forEach(function (t) { var on = t.dataset.tab === name; t.classList.toggle('is-on', on); t.setAttribute('aria-selected', on); });
    $$('.rd-pane').forEach(function (p) { p.hidden = p.dataset.pane !== name; });
  }
  function paintToc(prog) {
    prog = prog || store.get('prog:' + DOC, {}) || {};
    $$('.rd-toc li[data-ch]').forEach(function (li) {
      var p = prog[li.dataset.ch] || 0;
      var s = li.querySelector('.rd-toc__s'); if (s) s.style.setProperty('--p', Math.round(p * 100) + '%');
      li.classList.toggle('is-done', p >= 0.97);
    });
  }

  /* ---------- focus mode ---------- */
  function toggleFocus(force) {
    var on = typeof force === 'boolean' ? force : !rd.classList.contains('is-focus');
    rd.classList.toggle('is-focus', on); d.body.classList.toggle('rd-focus-on', on);
    $$('.rd-bar [data-act=focus]').forEach(function (b) { b.setAttribute('aria-pressed', on); });
    closePanels(true); headerTop = measureTop();
    if (on) toast(I.focusOn);
    schedule();
  }

  /* ---------- bookmarks ---------- */
  var bmBtn = $('.rd-bar [data-act=bookmark]');
  var getBm = function () { return store.get('bm:' + DOC, []) || []; };
  function paintBookmarkBtn() {
    var vr = visibleRange(), bms = getBm();
    var on = bms.some(function (b) { return b.ch === CH && b.pi >= vr[0] && b.pi <= vr[1]; });
    bmBtn.setAttribute('aria-pressed', on);
  }
  function paintBookmarks() {
    var bms = getBm();
    blocks.forEach(function (b) { b.classList.remove('is-bm'); });
    bms.forEach(function (b) { if (b.ch === CH && blocks[b.pi]) blocks[b.pi].classList.add('is-bm'); });
  }
  function toggleBookmark() {
    var vr = visibleRange(), bms = getBm();
    var here = bms.filter(function (b) { return b.ch === CH && b.pi >= vr[0] && b.pi <= vr[1]; });
    if (here.length) { bms = bms.filter(function (b) { return here.indexOf(b) < 0; }); toast(I.bmRemoved); }
    else {
      var tb = topBlock(); if (!tb) return;
      var pi = +tb.getAttribute('data-pi');
      bms.push({ id: uid(), ch: CH, url: SELF, chTitle: CHT, pi: pi, text: tb.textContent.replace(/\s+/g, ' ').trim().slice(0, 180), t: Date.now() });
      toast(I.bmAdded);
    }
    store.set('bm:' + DOC, bms); paintBookmarks(); paintBookmarkBtn(); renderAnn();
  }

  /* ---------- text offsets / wrapping ---------- */
  function offsetIn(el, node, off) { var r = d.createRange(); r.selectNodeContents(el); r.setEnd(node, off); return r.toString().length; }
  function wrapOffsets(el, s, e, make) {
    var w = d.createTreeWalker(el, NodeFilter.SHOW_TEXT), pos = 0, n, list = [];
    while ((n = w.nextNode())) { var len = n.data.length; if (pos + len > s && pos < e) list.push([n, pos]); pos += len; if (pos >= e) break; }
    var marks = [];
    list.forEach(function (it) {
      var node = it[0], start = Math.max(0, s - it[1]), end = Math.min(node.data.length, e - it[1]);
      if (end <= start) return;
      if (start > 0) node = node.splitText(start);
      if (end - start < node.data.length) node.splitText(end - start);
      if (!node.data.trim() && node.parentNode && /^(TR|TBODY|TABLE|UL|OL)$/.test(node.parentNode.nodeName)) return;
      var m = make(); node.parentNode.insertBefore(m, node); m.appendChild(node); marks.push(m);
    });
    return marks;
  }
  function unwrap(m) { var p = m.parentNode; if (!p) return; while (m.firstChild) p.insertBefore(m.firstChild, m); p.removeChild(m); p.normalize(); }

  /* ---------- highlights + notes ---------- */
  var getHl = function () { return store.get('hl:' + DOC, []) || []; };
  function markFor(h) {
    return function () {
      var m = d.createElement('mark');
      m.className = 'rd-hl rd-hl--' + (h.color || 'yellow') + (h.note ? ' rd-hl--note' : '');
      m.setAttribute('data-gid', h.gid); if (h.note) m.title = h.note;
      return m;
    };
  }
  function paintHighlights() {
    $$('mark.rd-hl', text).forEach(unwrap);
    getHl().forEach(function (h) { if (h.ch === CH && blocks[h.pi]) wrapOffsets(blocks[h.pi], h.s, h.e, markFor(h)); });
  }
  var selPop = $('#rd-selpop'), editGid = '', pendingRange = null;
  function hideSel() { selPop.hidden = true; editGid = ''; pendingRange = null; }
  function placePop(rect) {
    selPop.hidden = false;
    var below = coarse || rect.top < barH() + 64;
    selPop.classList.toggle('is-below', below);
    var w = selPop.offsetWidth / 2 + 8;
    selPop.style.left = clamp(rect.left + rect.width / 2, w, innerWidth - w) + 'px';
    selPop.style.top = (below ? rect.bottom + 12 : rect.top - 12) + 'px';
    $('.rd-selpop__del', selPop).hidden = !editGid;
    $$('.rd-selpop__c', selPop).forEach(function (c) {
      var h = editGid && getHl().find(function (x) { return x.gid === editGid; });
      c.classList.toggle('is-on', !!h && h.color === c.dataset.hl);
    });
  }
  function checkSelection() {
    var sel = getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) { if (!editGid) selPop.hidden = true; return; }
    var r = sel.getRangeAt(0);
    if (!text.contains(r.commonAncestorContainer) || !r.toString().trim()) { if (!editGid) selPop.hidden = true; return; }
    editGid = ''; pendingRange = r.cloneRange();
    placePop(r.getBoundingClientRect());
  }
  var selT;
  d.addEventListener('selectionchange', function () { clearTimeout(selT); selT = setTimeout(checkSelection, coarse ? 350 : 180); });
  function createHighlight(color) {
    var r = pendingRange; if (!r) return null;
    var gid = uid(), list = getHl(), t = Date.now(), made = [];
    blocks.forEach(function (b, i) {
      if (!r.intersectsNode(b)) return;
      var len = b.textContent.length;
      var s = b.contains(r.startContainer) ? offsetIn(b, r.startContainer, r.startOffset) : 0;
      var e = b.contains(r.endContainer) ? offsetIn(b, r.endContainer, r.endOffset) : len;
      if (e - s < 1 || !b.textContent.slice(s, e).trim()) return;
      made.push({ id: uid(), gid: gid, ch: CH, url: SELF, chTitle: CHT, pi: i, s: s, e: e, text: b.textContent.slice(s, e).replace(/\s+/g, ' ').trim(), color: color, note: '', t: t });
    });
    if (!made.length) return null;
    store.set('hl:' + DOC, list.concat(made));
    getSelection().removeAllRanges();
    paintHighlights(); renderAnn();
    return gid;
  }
  function groupText(gid) { return getHl().filter(function (h) { return h.gid === gid; }).map(function (h) { return h.text; }).join(' … '); }
  function setGroup(gid, patch) {
    store.set('hl:' + DOC, getHl().map(function (h) { return h.gid === gid ? Object.assign(h, patch) : h; }));
    paintHighlights(); renderAnn();
  }
  function removeGroup(gid) { store.set('hl:' + DOC, getHl().filter(function (h) { return h.gid !== gid; })); paintHighlights(); renderAnn(); toast(I.removed); }
  function copy(str) {
    var ok = function () { toast(I.copied); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(str).then(ok, fallback); else fallback();
    function fallback() { var ta = d.createElement('textarea'); ta.value = str; ta.style.position = 'fixed'; ta.style.opacity = '0'; d.body.appendChild(ta); ta.select(); try { d.execCommand('copy'); ok(); } catch (e) {} ta.remove(); }
  }
  var noteGid = '';
  function openNote(gid) {
    noteGid = gid;
    var h = getHl().find(function (x) { return x.gid === gid; });
    $('[data-note-quote]').textContent = groupText(gid);
    $('[data-note-text]').value = (h && h.note) || '';
    hideSel(); openPanel('note');
  }
  $('[data-note-save]').addEventListener('click', function () {
    if (noteGid) { setGroup(noteGid, { note: $('[data-note-text]').value.trim() }); toast(I.noteSaved); }
    closePanels();
  });
  $('[data-note-text]').addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('[data-note-save]').click(); });
  selPop.addEventListener('mousedown', function (e) { e.preventDefault(); });
  selPop.addEventListener('click', function (e) {
    var c = e.target.closest('[data-hl]'), b = e.target.closest('[data-sel]');
    if (c) {
      if (editGid) { setGroup(editGid, { color: c.dataset.hl }); hideSel(); }
      else if (createHighlight(c.dataset.hl)) { hideSel(); toast(I.hlSaved); }
      return;
    }
    if (!b) return;
    var act = b.dataset.sel;
    var str = editGid ? groupText(editGid) : (pendingRange ? pendingRange.toString().replace(/\s+/g, ' ').trim() : '');
    if (act === 'copy') { copy(str); hideSel(); }
    else if (act === 'note') { var g = editGid || createHighlight('yellow'); if (g) openNote(g); }
    else if (act === 'find') { hideSel(); getSelection().removeAllRanges(); openPanel('search'); var q = $('[data-search-q]'); q.value = str.slice(0, 80); runSearch(); }
    else if (act === 'delete' && editGid) { removeGroup(editGid); hideSel(); }
  });
  text.addEventListener('click', function (e) {
    var m = e.target.closest('mark.rd-hl');
    var sel = getSelection();
    if (m && (!sel || sel.isCollapsed)) {
      editGid = m.getAttribute('data-gid'); pendingRange = null;
      var rects = $$('mark.rd-hl[data-gid="' + editGid + '"]', text).map(function (x) { return x.getBoundingClientRect(); });
      var r = rects[0], last = rects[rects.length - 1];
      placePop({ left: r.left, width: Math.max(r.width, 1), top: r.top, bottom: last.bottom });
      return;
    }
    if (!m && editGid) hideSel();
  });

  /* ---------- drawer lists ---------- */
  function renderAnn() {
    var bms = getBm().slice().sort(function (a, b) { return (+a.ch - +b.ch) || a.pi - b.pi || (a.ch > b.ch ? 1 : -1); });
    var groups = {}, order = [];
    getHl().forEach(function (h) { if (!groups[h.gid]) { groups[h.gid] = { h: h, parts: [] }; order.push(h.gid); } groups[h.gid].parts.push(h.text); });
    var hls = order.map(function (g) { return groups[g]; }).sort(function (a, b) { return (+a.h.ch - +b.h.ch) || a.h.pi - b.h.pi; });
    var where = function (x) { return (x.ch === CH ? I.thisChapter : x.chTitle) + ' · ' + ago(x.t); };
    $('[data-list-bm]').innerHTML = bms.map(function (b) {
      return '<li class="rd-ann"><a href="' + esc(withTheme(b.url) + '#p-' + b.pi) + '" data-jump="' + esc(b.ch) + '" data-pi="' + b.pi + '"><q>' + esc(b.text) + '</q><small>' + esc(where(b)) + '</small></a>' +
        '<button type="button" class="rd-ib rd-ann__del" data-del-bm="' + esc(b.id) + '" aria-label="' + esc(I.removed) + '"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg></button></li>';
    }).join('');
    $('[data-list-hl]').innerHTML = hls.map(function (g) {
      var h = g.h;
      return '<li class="rd-ann" style="--hl:var(--rd-hl-c-' + esc(h.color) + ')"><a href="' + esc(withTheme(h.url) + '#hl-' + h.gid) + '" data-jump="' + esc(h.ch) + '" data-gid="' + esc(h.gid) + '"><q class="rd-hl-q--' + esc(h.color) + '">' + esc(g.parts.join(' … ')) + '</q>' +
        (h.note ? '<p>' + esc(h.note) + '</p>' : '') + '<small>' + esc(where(h)) + '</small></a>' +
        '<button type="button" class="rd-ib rd-ann__del" data-del-hl="' + esc(h.gid) + '" aria-label="' + esc(I.removed) + '"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg></button></li>';
    }).join('');
    $('[data-empty-bm]').hidden = bms.length > 0; $('[data-empty-hl]').hidden = hls.length > 0;
    $('[data-count-bm]').textContent = bms.length || ''; $('[data-count-hl]').textContent = hls.length || '';
  }
  rd.addEventListener('click', function (e) {
    var del = e.target.closest('[data-del-bm]');
    if (del) { store.set('bm:' + DOC, getBm().filter(function (b) { return b.id !== del.dataset.delBm; })); paintBookmarks(); paintBookmarkBtn(); renderAnn(); return; }
    del = e.target.closest('[data-del-hl]');
    if (del) { removeGroup(del.dataset.delHl); return; }
    var j = e.target.closest('a[data-jump]');
    if (j && j.dataset.jump === CH) {
      e.preventDefault(); closePanels(true);
      if (j.dataset.gid) { var m = $('mark.rd-hl[data-gid="' + j.dataset.gid + '"]', text); scrollToEl(m, true); if (m) { m.classList.remove('is-flash'); void m.offsetWidth; m.classList.add('is-flash'); } }
      else { var b = blocks[+j.dataset.pi]; scrollToEl(b, true); flash(b); }
    }
    if (e.target.closest('[data-export]')) {
      var out = [TITLE, ''];
      var groups = {};
      getHl().forEach(function (h) { (groups[h.gid] = groups[h.gid] || { h: h, p: [] }).p.push(h.text); });
      Object.keys(groups).forEach(function (k) { var g = groups[k]; out.push('• ' + g.h.chTitle + ': “' + g.p.join(' … ') + '”' + (g.h.note ? '\n  — ' + g.h.note : '')); });
      copy(out.join('\n'));
    }
  });

  /* ---------- search (whole book via /library-data/<slug>.json, or this page) ---------- */
  var sq = $('[data-search-q]'), sList = $('[data-search-list]'), sSum = $('[data-search-sum]'), bookData = null, loading = null;
  // per-code-unit normalisation keeps indexes aligned with the original string
  function normKeep(s) {
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s[i], n = c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
      if (c === 'đ' || c === 'Đ') n = 'd';
      if (/\s/.test(c)) n = ' ';
      out += n.length === 1 ? n : (n[0] || ' ');
    }
    return out;
  }
  function loadBook() {
    if (bookData) return Promise.resolve(bookData);
    if (!ds.search) { bookData = { chapters: [{ n: CH, title: CHT, text: text.textContent }] }; return Promise.resolve(bookData); }
    if (!loading) loading = fetch(ds.search).then(function (r) { return r.json(); }).then(function (j) { bookData = j; return j; });
    return loading;
  }
  var searchT;
  function runSearch() {
    clearTimeout(searchT);
    searchT = setTimeout(function () {
      var q = sq.value.trim();
      if (q.length < 2) { sSum.textContent = I.searchHint; sList.innerHTML = ''; return; }
      sSum.textContent = I.loading;
      loadBook().then(function (data) {
        var nq = normKeep(q), total = 0, html = '';
        data.chapters.forEach(function (c) {
          if (!c._n) c._n = normKeep(c.text);
          var idx = 0, k = 0, hits = [];
          while ((idx = c._n.indexOf(nq, idx)) >= 0 && total + hits.length < 300) { hits.push([idx, k++]); idx += nq.length; }
          if (!hits.length) return;
          total += hits.length;
          var isCur = String(c.n) === CH || !ds.search;
          html += '<li class="rd-search__grp">' + esc((isCur ? I.thisChapter : I.chapter + ' ' + c.n) + ' · ' + c.title) + ' (' + hits.length + ')</li>';
          hits.slice(0, 30).forEach(function (h) {
            var a = Math.max(0, h[0] - 70), b = Math.min(c.text.length, h[0] + nq.length + 90);
            var snip = (a ? '…' : '') + esc(c.text.slice(a, h[0])) + '<mark>' + esc(c.text.slice(h[0], h[0] + nq.length)) + '</mark>' + esc(c.text.slice(h[0] + nq.length, b)) + (b < c.text.length ? '…' : '');
            html += '<li><button type="button" class="rd-search__hit" data-hit-ch="' + esc(c.n) + '" data-hit-k="' + h[1] + '">' + snip.replace(/\n/g, ' ') + '</button></li>';
          });
        });
        sSum.textContent = fmt(total ? I.results : I.results0, { n: total >= 300 ? '300+' : total, q: q });
        sList.innerHTML = html;
      }).catch(function () { sSum.textContent = I.results0.replace('{q}', q); });
    }, 220);
  }
  sq.addEventListener('input', runSearch);
  sq.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var f = $('.rd-search__hit', sList); if (f) f.click(); } });
  sList.addEventListener('click', function (e) {
    var h = e.target.closest('[data-hit-ch]'); if (!h) return;
    var ch = h.dataset.hitCh, k = +h.dataset.hitK, q = sq.value.trim();
    if (ch === CH || !ds.search) { closePanels(true); findInPage(q, k); }
    else go(BASE + ch + '?q=' + encodeURIComponent(q) + '&hit=' + k);
  });
  function clearFind() { $$('mark.rd-find', text).forEach(unwrap); }
  function findInPage(q, k) {
    clearFind();
    var nq = normKeep(q); if (!nq.trim()) return 0;
    var ranges = [], idx = 0, full = normKeep(text.textContent);
    while ((idx = full.indexOf(nq, idx)) >= 0 && ranges.length < 300) { ranges.push(idx); idx += nq.length; }
    var all = [];
    ranges.forEach(function (s, i) {
      var ms = wrapOffsets(text, s, s + nq.length, function () { var m = d.createElement('mark'); m.className = 'rd-find'; m.setAttribute('data-k', i); return m; });
      all.push(ms);
    });
    var cur = all[clamp(k || 0, 0, all.length - 1)];
    if (cur && cur[0]) { cur.forEach(function (m) { m.classList.add('is-cur'); }); scrollToEl(cur[0], false); window.scrollBy(0, -innerHeight * 0.25); }
    return ranges.length;
  }

  /* ---------- illustrations: full-size view (Mackay engravings) ---------- */
  var zoomEl = d.getElementById('rd-zoom') || d.createElement('div'), zoomImg = $('[data-zoom-img]', zoomEl), zoomCap = $('[data-zoom-cap]', zoomEl), zoomFrom = null;
  if (!zoomEl.id) zoomEl.hidden = true;
  function openZoom(a) {
    if (!zoomImg) return;
    var fig = a.closest('figure'), cap = fig && fig.querySelector('figcaption'), th = a.querySelector('img');
    zoomImg.src = a.getAttribute('href'); zoomImg.alt = th ? th.alt : '';
    if (a.dataset.w) { zoomImg.width = +a.dataset.w; zoomImg.height = +a.dataset.h; }
    zoomCap.textContent = cap ? cap.textContent : (th ? th.alt : '');
    zoomFrom = a; zoomEl.hidden = false; rd.classList.add('is-zoom');
    setTimeout(function () { var x = $('[data-zoom-close]', zoomEl); if (x) x.focus(); }, 20);
  }
  function closeZoom() { zoomEl.hidden = true; rd.classList.remove('is-zoom'); if (zoomImg) zoomImg.removeAttribute('src'); if (zoomFrom) zoomFrom.focus(); zoomFrom = null; }
  text.addEventListener('click', function (e) {
    var a = e.target.closest('a[data-zoom]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault(); openZoom(a);
  });
  zoomEl.addEventListener('click', function (e) { if (e.target === zoomEl || e.target.closest('[data-zoom-close]') || e.target === zoomImg) closeZoom(); });

  /* ---------- keyboard ---------- */
  d.addEventListener('keydown', function (e) {
    var tag = (e.target.tagName || '').toLowerCase(), typing = tag === 'input' || tag === 'textarea' || e.target.isContentEditable;
    if (e.key === 'Escape') {
      if (!zoomEl.hidden) { closeZoom(); return; }
      if (!selPop.hidden) { hideSel(); return; }
      if (openName) { closePanels(); return; }
      if (rd.classList.contains('is-focus')) { toggleFocus(false); return; }
      if ($('mark.rd-find', text)) { clearFind(); return; }
      return;
    }
    if (typing || e.ctrlKey || e.metaKey || e.altKey || !zoomEl.hidden) return;
    var k = e.key;
    if (k === 'ArrowLeft' && PREV && !openName) { e.preventDefault(); toast(I.swipePrev); go(PREV); }
    else if (k === 'ArrowRight' && NEXT && !openName) { e.preventDefault(); toast(I.swipeNext); go(NEXT); }
    else if (k === 't' || k === 'T') openPanel('toc');
    else if (k === '/' || k === 's' || k === 'S') { e.preventDefault(); openPanel('search'); }
    else if (k === 'b' || k === 'B') toggleBookmark();
    else if (k === 'f' || k === 'F') toggleFocus();
    else if (k === '+' || k === '=') setSetting('size', S.size + 1);
    else if (k === '-' || k === '_') setSetting('size', S.size - 1);
  });

  /* ---------- touch: swipe between chapters, tap toggles bars ---------- */
  var tx = 0, ty = 0, tt = 0, multi = false;
  var main = d.getElementById('rd-main');
  main.addEventListener('touchstart', function (e) { multi = e.touches.length > 1; var t = e.touches[0]; tx = t.clientX; ty = t.clientY; tt = Date.now(); }, { passive: true });
  main.addEventListener('touchend', function (e) {
    if (multi) return;
    var t = e.changedTouches[0], dx = t.clientX - tx, dy = t.clientY - ty, dt = Date.now() - tt;
    var sel = getSelection();
    if (sel && !sel.isCollapsed) return;
    if (e.target.closest('table, pre, .rd-endnav, a, mark')) return;
    if (Math.abs(dx) > 80 && Math.abs(dy) < 60 && dt < 700) {
      if (dx < 0 && NEXT) { toast(I.swipeNext); setTimeout(function () { go(NEXT); }, 80); }
      else if (dx > 0 && PREV) { toast(I.swipePrev); setTimeout(function () { go(PREV); }, 80); }
    } else if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && dt < 300 && !openName && selPop.hidden) {
      rd.classList.toggle('is-bars-hidden');
    }
  }, { passive: true });

  /* ---------- init + restore position ---------- */
  applySettings(false);
  // site theme toggle (core.js 'bc:theme'): the visitor chose a theme explicitly, so the reader follows it
  // ('auto') instead of keeping a forced reader theme that would disagree; ?hubtheme links carry the new value.
  window.addEventListener('bc:theme', function (e) {
    var t = e.detail && e.detail.theme;
    if (hubtheme && (t === 'dark' || t === 'light')) {
      hubtheme = t;
      try { var u = new URL(location.href); u.searchParams.set('hubtheme', t); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (er) {}
    }
    if (S.theme !== 'auto') { S.theme = 'auto'; store.set('settings', S); }
    applySettings(false);
  });
  // another tab changed the site theme: keep a forced reader theme, re-apply it over core.js' change
  window.addEventListener('storage', function (e) { if (e.key === 'bc-theme') applyTheme(); });
  paintHighlights(); paintBookmarks(); renderAnn(); paintToc();
  function restore(silent) {
    var sp = new URLSearchParams(location.search), hash = location.hash, m;
    if ((m = /^#p-(\d+)$/.exec(hash)) && blocks[+m[1]]) { scrollToEl(blocks[+m[1]]); flash(blocks[+m[1]]); return; }
    if ((m = /^#hl-(.+)$/.exec(hash))) { var mk = $('mark.rd-hl[data-gid="' + CSS.escape(m[1]) + '"]', text); if (mk) { scrollToEl(mk); mk.classList.add('is-flash'); return; } }
    if (hash && hash.length > 1) { var el = d.getElementById(decodeURIComponent(hash.slice(1))); if (el) { scrollToEl(el); return; } }
    if (sp.get('q')) {
      var n = findInPage(sp.get('q'), +sp.get('hit') || 0);
      sq.value = sp.get('q');
      if (!silent) toast(fmt(n ? I.results : I.results0, { n: n, q: sp.get('q') }));
      return;
    }
    var pos = store.get('pos:' + DOC, null);
    if (pos && String(pos.ch) === CH && pos.pi > 1 && blocks[pos.pi]) {
      scrollToEl(blocks[pos.pi]);
      if (!silent) toast(I.resumed, I.toTop, function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
    }
  }
  restore();
  var userScrolled = false;
  ['wheel', 'touchmove', 'keydown'].forEach(function (ev) { window.addEventListener(ev, function () { userScrolled = true; }, { once: true, passive: true }); });
  var settle = function () { if (!userScrolled) restore(true); ready = true; schedule(); };
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(function () { setTimeout(settle, 60); }); else setTimeout(settle, 300);
  setTimeout(function () { ready = true; schedule(); }, 1500);
  schedule();
  window.addEventListener('pagehide', function () { if (ready) save(); });
  d.addEventListener('visibilitychange', function () { if (d.visibilityState === 'hidden' && ready) save(); });
})();
