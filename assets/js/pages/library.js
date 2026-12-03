/* Library hub, catalogue and book detail (vanilla JS). The theme logic (?hubtheme, link carrying) runs inline in <head>
   (window.__bcHub). Reading state written by library-reader.js is read from localStorage ("bc-lib:*"). */
(function () {
  'use strict';
  var d = document, root = d.documentElement;
  var LANG = (root.lang || 'vi').slice(0, 2) === 'en' ? 'en' : 'vi';
  var L = {
    vi: { cont: 'Đọc tiếp · {c}', reading: 'Đang đọc', start: 'Bắt đầu đọc', confirm: 'Xoá toàn bộ tiến độ, đánh dấu và ghi chú của cuốn này?', bm: 'Đánh dấu' },
    en: { cont: 'Continue · {c}', reading: 'Reading', start: 'Start reading', confirm: 'Delete all progress, bookmarks and notes for this book?', bm: 'Bookmark' },
  }[LANG];
  var fmt = function (s, o) { return s.replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }); };
  var store = {
    get: function (k, f) { try { var v = localStorage.getItem('bc-lib:' + k); return v ? JSON.parse(v) : f; } catch (e) { return f; } },
    set: function (k, v) { try { localStorage.setItem('bc-lib:' + k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem('bc-lib:' + k); } catch (e) {} },
  };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var carry = function (el) { if (window.__bcHub) window.__bcHub.carry(el); };
  function ago(t) {
    try {
      var rtf = new Intl.RelativeTimeFormat(LANG, { numeric: 'auto' }), s = (t - Date.now()) / 1000;
      var u = [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]];
      for (var i = 0; i < u.length; i++) if (Math.abs(s) >= u[i][1]) return rtf.format(Math.round(s / u[i][1]), u[i][0]);
      return rtf.format(0, 'minute');
    } catch (e) { return ''; }
  }

  /* ---- sidebar title search (reference rule): on every input, v = value.trim().toLowerCase(); empty -> clear;
     otherwise titles whose lower-case form contains v, first 8; none -> "no posts" line. No diacritic folding. ---- */
  function titleSearch(value, index) {
    var v = String(value == null ? '' : value).trim().toLowerCase();
    if (!v) return null;
    return index.filter(function (x) { return String(x[0]).toLowerCase().indexOf(v) >= 0; }).slice(0, 8);
  }
  window.bcLibTitleSearch = titleSearch;
  /* BackComTrader fallback: when the exact (reference) match finds nothing, match again with diacritics folded on both
     sides (NFD, combining marks removed, đ -> d, spaces collapsed), so "toan hoc" finds "Toán học". Exact hits always win. */
  var fold = function (s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
  };
  function foldSearch(value, index) {
    var v = fold(value);
    if (!v) return null;
    return index.filter(function (x) { return fold(x[0]).indexOf(v) >= 0; }).slice(0, 8);
  }
  /** exact first, folded only when exact returns nothing. -> null (blank) | { hits, folded } */
  function titleSearchLoose(value, index) {
    var hits = titleSearch(value, index);
    if (!hits) return null;
    if (hits.length) return { hits: hits, folded: false };
    var f = foldSearch(value, index) || [];
    return { hits: f, folded: f.length > 0 };
  }
  window.bcLibFold = fold;
  window.bcLibTitleSearchLoose = titleSearchLoose;
  var q = d.getElementById('lib-q'), sres = d.getElementById('lib-sres');
  if (q && sres) {
    var IDX = []; try { IDX = JSON.parse(d.getElementById('lib-idx').textContent); } catch (e) {}
    var run = function () {
      var r = titleSearchLoose(q.value, IDX);
      if (!r) { sres.innerHTML = ''; return; }
      var hits = r.hits;
      sres.innerHTML = hits.length
        ? (r.folded ? '<p class="lib-sres__fold">' + esc(q.getAttribute('data-fold') || '') + '</p>' : '') +
          hits.map(function (x) { return '<div class="lib-pop lib-pop--hit"><a href="' + esc(x[1]) + '">' + esc(x[0]) + '</a></div>'; }).join('')
        : '<p class="lib-sres__none">' + esc(q.getAttribute('data-none')) + '</p>';
      sres.setAttribute('data-folded', r.folded ? '1' : '0');
      carry(sres);
    };
    q.addEventListener('input', run);
    var btn = d.querySelector('[data-lib-sbtn]');
    if (btn) btn.addEventListener('click', function () { q.focus(); run(); });
  }

  var catalogSearch = d.querySelector('[data-catalog-search]');
  if (catalogSearch) {
    var catalogInput = catalogSearch.querySelector('input');
    var catalogItems = Array.from(d.querySelectorAll('[data-catalog-item]')).map(function (el) {
      return { el: el, text: fold(el.getAttribute('data-catalog-item')) };
    });
    var catalogSections = d.querySelectorAll('[data-catalog-group], [data-catalog-section]');
    var catalogEmpty = d.querySelector('[data-catalog-empty]');
    var filterCatalog = function () {
      var terms = fold(catalogInput.value).split(' ');
      var visible = 0;
      catalogItems.forEach(function (item) {
        item.el.hidden = !terms.every(function (term) { return item.text.includes(term); });
        if (!item.el.hidden) visible++;
      });
      catalogSections.forEach(function (section) {
        section.hidden = !section.querySelector('[data-catalog-item]:not([hidden])');
      });
      catalogEmpty.hidden = visible > 0;
    };
    catalogSearch.hidden = false;
    catalogInput.addEventListener('input', filterCatalog);
    filterCatalog();
  }

  /* ---- pull to refresh (touch devices only, from the very top, ignored inside scrollable panes and dialogs) ---- */
  var PTR = 72;
  window.bcLibPtr = { threshold: PTR, armed: false };
  if (d.querySelector('[data-lib-page]') && window.matchMedia && matchMedia('(pointer: coarse)').matches) {
    var ind = d.createElement('div'); ind.className = 'lib-ptr'; ind.setAttribute('aria-hidden', 'true');
    ind.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg>';
    d.body.appendChild(ind);
    var y0 = null, dy = 0;
    var inScroller = function (el) {
      for (; el && el !== d.body; el = el.parentElement) {
        if (el.matches && el.matches('dialog,[role=dialog],[aria-modal=true],details[open] .lib-arch__m')) return true;
        var cs = getComputedStyle(el);
        if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight) return true;
      }
      return false;
    };
    window.addEventListener('touchstart', function (e) {
      y0 = null; dy = 0;
      if (e.touches.length !== 1 || (window.scrollY || d.documentElement.scrollTop) > 0 || inScroller(e.target)) return;
      y0 = e.touches[0].clientY;
    }, { passive: true });
    window.addEventListener('touchmove', function (e) {
      if (y0 == null) return;
      dy = e.touches[0].clientY - y0;
      if (dy <= 0) { ind.style.transform = ''; ind.classList.remove('is-on', 'is-ready'); return; }
      var pull = Math.min(dy * 0.6, 96);
      ind.classList.add('is-on'); ind.classList.toggle('is-ready', dy >= PTR);
      ind.style.transform = 'translate(-50%,' + pull + 'px) rotate(' + Math.round(dy * 3) + 'deg)';
      window.bcLibPtr.armed = dy >= PTR;
    }, { passive: true });
    window.addEventListener('touchend', function () {
      if (y0 == null) return;
      var go = dy >= PTR; y0 = null;
      if (go) { ind.classList.add('is-loading'); window.bcLibPtr.reloading = true; setTimeout(function () { location.reload(); }, 120); }
      else { ind.style.transform = ''; ind.classList.remove('is-on', 'is-ready'); }
      dy = 0;
    }, { passive: true });
  }

  /* ---- reading progress on cards (BackComTrader extension, shared schema with the reader) ---- */
  function docPct(doc, chs) {
    var prog = store.get('prog:' + doc, null);
    if (!prog) return null;
    var keys = Object.keys(prog);
    if (!keys.length) return null;
    if (doc.indexOf('article:') === 0) return Math.min(1, prog[keys[0]] || 0);
    var sum = 0;
    keys.forEach(function (k) { sum += Math.min(1, prog[k] >= 0.97 ? 1 : prog[k]); });
    return Math.min(1, sum / (chs || keys.length));
  }
  function paintProgress(scope) {
    (scope || d).querySelectorAll('.lib-c[data-doc], .lib-feat[data-doc], .lib-book[data-doc]').forEach(function (el) {
      var bar = el.querySelector('[data-prog]');
      if (!bar) return;
      var p = docPct(el.getAttribute('data-doc'), +el.getAttribute('data-chs') || 0);
      if (p == null) return;
      bar.hidden = false;
      bar.style.setProperty('--p', (p * 100).toFixed(1) + '%');
      var em = bar.querySelector('em');
      if (em) em.textContent = Math.round(p * 100) + '%';
    });
  }
  function paintResume(scope) {
    (scope || d).querySelectorAll('.lib-actions[data-doc]').forEach(function (box) {
      var pos = store.get('pos:' + box.getAttribute('data-doc'), null);
      var a = box.querySelector('[data-resume]'), lab = box.querySelector('[data-resume-label]');
      if (!pos || !a || !pos.url) return;
      a.href = pos.url + (pos.pi ? '#p-' + pos.pi : '');
      lab.textContent = fmt(L.cont, { c: pos.chLabel || pos.chTitle || '' });
      carry(box);
    });
  }
  paintProgress();
  window.addEventListener('pageshow', function () { paintProgress(); });

  /* ---- "Continue reading" shelf (catalogue page) ---- */
  var shelf = d.querySelector('[data-continue]');
  function renderContinue() {
    if (!shelf) return;
    var list = d.querySelector('[data-continue-list]');
    var rec = (store.get('recent', []) || []).slice(0, 6);
    shelf.hidden = !rec.length;
    list.innerHTML = rec.map(function (r) {
      var pct = Math.round((r.pct || 0) * 100);
      var icon = r.doc.indexOf('article:') === 0
        ? '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>'
        : '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M8 7h8M8 11h6"/></svg>';
      return '<a class="lib-cont" href="' + esc(r.url + (r.pi ? '#p-' + r.pi : '')) + '"><span class="lib-cont__ic">' + icon + '</span><span><strong>' + esc(r.title) + '</strong><small>' +
        esc((r.chLabel ? r.chLabel + ' · ' : '') + ago(r.t)) + '</small><span class="lib-prog" style="--p:' + pct + '%"><span></span><em>' + pct + '%</em></span></span></a>';
    }).join('');
    carry(shelf);
  }
  if (shelf) {
    renderContinue();
    d.addEventListener('click', function (e) { if (e.target.closest('[data-clear-recent]')) { store.del('recent'); renderContinue(); } });
  }

  /* ---- book detail ---- */
  var book = d.querySelector('.lib--book');
  if (book) initBook();
  function initBook() {
    var doc = book.getAttribute('data-doc'), chs = +book.getAttribute('data-chs');
    function paint() {
      var prog = store.get('prog:' + doc, {}) || {}, pos = store.get('pos:' + doc, null);
      var pct = docPct(doc, chs) || 0;
      var pctEl = d.querySelector('[data-book-pct]'); if (pctEl) pctEl.textContent = Math.round(pct * 100) + '%';
      var bar = d.querySelector('.lib-bk [data-prog]'); if (bar) bar.style.setProperty('--p', (pct * 100).toFixed(1) + '%');
      d.querySelectorAll('.lib-toc li[data-ch]').forEach(function (li) {
        var p = prog[li.getAttribute('data-ch')] || 0;
        li.querySelector('.lib-toc__s').style.setProperty('--p', Math.round(p * 100) + '%');
        li.classList.toggle('is-done', p >= 0.97);
        var last = pos && String(pos.ch) === li.getAttribute('data-ch');
        li.classList.toggle('is-last', !!last);
        if (last) li.querySelector('.lib-toc__t > span').setAttribute('data-last', L.reading);
      });
      var resetBtn = d.querySelector('[data-reset-book]');
      if (resetBtn) resetBtn.hidden = !pos && !Object.keys(prog).length;
      var bms = store.get('bm:' + doc, []) || [], hls = store.get('hl:' + doc, []) || [];
      var box = d.querySelector('[data-annots]'), list = d.querySelector('[data-annots-list]');
      var groups = {};
      hls.forEach(function (h) { var g = groups[h.gid || h.id]; if (!g) groups[h.gid || h.id] = g = { h: h, text: [] }; g.text.push(h.text); });
      var entries = Object.keys(groups).map(function (k) { var g = groups[k]; return { t: g.h.t, ch: +g.h.ch, pi: g.h.pi, url: g.h.url, chTitle: g.h.chTitle, text: g.text.join(' … '), note: g.h.note, color: g.h.color }; })
        .concat(bms.map(function (b) { return { t: b.t, ch: +b.ch, pi: b.pi, url: b.url, chTitle: b.chTitle, text: b.text, bm: true }; }))
        .sort(function (a, b) { return a.ch - b.ch || a.pi - b.pi; });
      box.hidden = !entries.length;
      list.innerHTML = entries.map(function (x) {
        return '<div class="lib-annot" style="--hl:var(--rd-hl-' + (x.color || 'yellow') + ', var(--color-mark))"><a href="' + esc(x.url + '#p-' + x.pi) + '"><q>' + esc(x.text) + '</q></a>' +
          (x.note ? '<p>' + esc(x.note) + '</p>' : '') + '<small>' + (x.bm ? L.bm + ' · ' : '') + esc(x.chTitle || '') + ' · ' + esc(ago(x.t)) + '</small></div>';
      }).join('');
      paintResume(); carry();
    }
    d.addEventListener('click', function (e) {
      if (e.target.closest('[data-reset-book]') && confirm(L.confirm)) {
        ['pos:', 'prog:', 'bm:', 'hl:'].forEach(function (k) { store.del(k + doc); });
        store.set('recent', (store.get('recent', []) || []).filter(function (r) { return r.doc !== doc; }));
        var a = d.querySelector('[data-resume]'), lab = d.querySelector('[data-resume-label]');
        a.href = a.closest('[data-first]').getAttribute('data-first'); lab.textContent = L.start;
        paint();
      }
    });
    paint();
    window.addEventListener('pageshow', paint);
  }
})();
