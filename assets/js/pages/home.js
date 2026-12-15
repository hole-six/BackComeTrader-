/* T1 home + static pages behaviour (vanilla). Re-implemented from backcom.io client components:
   RebateCalc (93692), ExchangeSection/CodeChip (19125), CompareRows (30164), StickyCta (947), TwTrack (93616),
   CountUp (9753), RevealRoot (55355), SpotlightRoot, ConsultForm (19052), PartnerForm (61547). See docs/research/T1-home-static/NOTES.md */
(function () {
  'use strict';
  var d = document, w = window;
  var reduce = function () { return w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches; };
  var $ = function (s, r) { return (r || d).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };
  var COPIED_MS = 1600;

  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(t).then(function () { return true; }, fallback);
    }
    return Promise.resolve(fallback());
    function fallback() {
      var ta = d.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      d.body.appendChild(ta); ta.select(); var ok = false; try { ok = d.execCommand('copy'); } catch (e) { ok = false; } ta.remove(); return ok;
    }
  }

  /* ---------------- dialogs ---------------- */
  function dialogs() {
    d.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('[data-dialog]');
      if (t) { var dlg = d.getElementById(t.getAttribute('data-dialog')); if (dlg && dlg.showModal) { dlg.showModal(); } return; }
      var c = e.target.closest && e.target.closest('[data-close]');
      if (c) { var p = c.closest('dialog'); if (p) p.close(); return; }
      if (e.target.tagName === 'DIALOG' && e.target.open) e.target.close();
    });
    var vd = d.getElementById('xp-video');
    if (vd) {
      d.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('[data-video]'); if (!b) return;
        var id = b.getAttribute('data-video'), title = b.getAttribute('data-video-title') || '';
        vd.setAttribute('aria-label', title); $('[data-video-title]', vd).textContent = title;
        var f = $('[data-video-frame]', vd); f.innerHTML = '';
        var ifr = d.createElement('iframe'); ifr.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?autoplay=1&rel=0';
        ifr.title = title; ifr.allow = 'autoplay; encrypted-media; picture-in-picture'; ifr.allowFullscreen = true; f.appendChild(ifr);
        vd.showModal();
      });
      vd.addEventListener('close', function () { $('[data-video-frame]', vd).innerHTML = ''; });
    }
  }

  /* ---------------- copy chips ---------------- */
  function copies() {
    d.addEventListener('click', function (e) {
      var chip = e.target.closest && e.target.closest('[data-copy-code]');
      if (chip) {
        if (chip.classList.contains('is-done')) return;
        copyText(chip.getAttribute('data-copy-code')).then(function (ok) {
          if (!ok) return; var txt = $('.xp-code__txt', chip);
          chip.classList.add('is-done'); if (txt) txt.textContent = chip.getAttribute('data-copied');
          setTimeout(function () { chip.classList.remove('is-done'); if (txt) txt.textContent = chip.getAttribute('data-copy-label'); }, COPIED_MS);
        });
        return;
      }
      var cf = e.target.closest && e.target.closest('[data-copy]');
      if (cf && !cf.classList.contains('is-done')) {
        copyText(cf.getAttribute('data-copy') || '').then(function (ok) { if (ok) { cf.classList.add('is-done'); setTimeout(function () { cf.classList.remove('is-done'); }, COPIED_MS); } });
      }
    });
  }

  /* ---------------- number spin (RebateCalc "s" component) ---------------- */
  var spinId = 0;
  function Spin(el, value, fmt, opt) {
    opt = opt || {}; var dur = opt.dur || 700, maxSkew = opt.skew == null ? 12 : opt.skew, maxBlur = opt.blur == null ? 7 : opt.blur;
    var id = 'bcsp' + (++spinId);
    var svgNS = 'http://www.w3.org/2000/svg', svg = d.createElementNS(svgNS, 'svg'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.style.position = 'absolute';
    var flt = d.createElementNS(svgNS, 'filter'); flt.setAttribute('id', id); flt.setAttribute('x', '-20%'); flt.setAttribute('y', '0'); flt.setAttribute('width', '140%'); flt.setAttribute('height', '100%');
    var blur = d.createElementNS(svgNS, 'feGaussianBlur'); blur.setAttribute('stdDeviation', '0 0'); flt.appendChild(blur); svg.appendChild(flt);
    el.parentNode.insertBefore(svg, el);
    var cur = value, raf = 0;
    this.set = function (v) {
      cancelAnimationFrame(raf);
      var from = cur, done = function () { cur = v; el.textContent = fmt(v); el.style.transform = ''; el.style.filter = ''; blur.setAttribute('stdDeviation', '0 0'); };
      if (from === v || reduce()) return done();
      var t0 = performance.now(); el.style.filter = 'url(#' + id + ')';
      var step = function (now) {
        var p = Math.min(1, (now - t0) / dur), val = from + (v - from) * (1 - Math.pow(1 - p, 3)), g = (1 - p) * (1 - p);
        cur = val; el.textContent = fmt(val); el.style.transform = 'skewX(' + (-maxSkew * g).toFixed(2) + 'deg)'; blur.setAttribute('stdDeviation', (maxBlur * g).toFixed(2) + ' 0');
        if (p < 1) raf = requestAnimationFrame(step); else done();
      };
      raf = requestAnimationFrame(step);
    };
  }

  /* ---------------- broker wiring router (RebateCalc layout) ---------------- */
  var half = function (e) { return Math.round(2 * e) / 2; };
  function lanes(xs, targets, top, bottom, gap) {
    var idx = xs.map(function (e, t) { return t; });
    var up = idx.filter(function (a) { return targets[a] > xs[a] + 0.5; });
    var down = idx.filter(function (a) { return targets[a] < xs[a] - 0.5; }).reverse();
    var l = Math.max(up.length, down.length), o = l > 1 ? Math.min(gap, (bottom - top) / (l - 1)) : 0, c = (top + bottom) / 2 + (l - 1) * o / 2;
    var out = xs.map(function () { return null; });
    up.forEach(function (e, t) { out[e] = c - t * o; }); down.forEach(function (e, t) { out[e] = c - t * o; });
    return out;
  }
  function assign(xs, slots) {
    var a = xs.length, s = slots.length; if (!a) return [];
    if (a > s) {
      var pick = [], n = 0;
      xs.forEach(function (r) { while (n + 1 < s && Math.abs(slots[n + 1] - r) <= Math.abs(slots[n] - r)) n++; pick.push(n); });
      return pick.map(function (e, i) { var cnt = pick.filter(function (t) { return t === e; }).length, before = pick.slice(0, i).filter(function (t) { return t === e; }).length; return slots[e] + (before - (cnt - 1) / 2) * 3; });
    }
    var D = []; for (var r = 0; r <= a; r++) { D.push([]); for (var c = 0; c <= s; c++) D[r].push(Infinity); }
    for (var e = 0; e <= s; e++) D[0][e] = 0;
    for (r = 1; r <= a; r++) for (c = r; c <= s; c++) D[r][c] = Math.min(D[r][c - 1], D[r - 1][c - 1] + Math.abs(xs[r - 1] - slots[c - 1]));
    var res = new Array(a), i2 = s;
    for (e = a; e >= 1; e--) { while (i2 > e && D[e][i2] === D[e][i2 - 1]) i2--; res[e - 1] = slots[i2 - 1]; i2--; }
    return res;
  }
  function pathD(pts, bend) {
    var a = [];
    pts.forEach(function (p) { var l = a[a.length - 1]; if (!(l && Math.abs(l[0] - p[0]) < 0.5 && Math.abs(l[1] - p[1]) < 0.5)) a.push(p); });
    var s = [];
    for (var i = 0; i < a.length; i++) { var t = s[s.length - 1], n = a[i], r = a[i + 1]; if (t && r && ((Math.abs(t[0] - n[0]) < 0.5 && Math.abs(n[0] - r[0]) < 0.5) || (Math.abs(t[1] - n[1]) < 0.5 && Math.abs(n[1] - r[1]) < 0.5))) continue; s.push(n); }
    if (s.length < 2) return '';
    var out = ['M' + half(s[0][0]) + ' ' + half(s[0][1])];
    for (var k = 1; k < s.length - 1; k++) {
      var p0 = s[k - 1], p1 = s[k], p2 = s[k + 1], h = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), m = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), x = Math.min(bend, h / 2, m / 2);
      out.push('L' + half(p1[0] - (p1[0] - p0[0]) / h * x) + ' ' + half(p1[1] - (p1[1] - p0[1]) / h * x));
      out.push('L' + half(p1[0] + (p2[0] - p1[0]) / m * x) + ' ' + half(p1[1] + (p2[1] - p1[1]) / m * x));
    }
    var last = s[s.length - 1]; out.push('L' + half(last[0]) + ' ' + half(last[1]));
    return out.join(' ');
  }
  function route(chips, hub, width) {
    var bend = 5, laneGap = 7; if (!chips.length) return [];
    var order = chips.map(function (e, t) { return t; }).sort(function (t, a) { return chips[t].top - chips[a].top || chips[t].left - chips[a].left; });
    var rows = [];
    order.forEach(function (s) { var t = rows[rows.length - 1]; if (t && Math.abs(chips[t[0]].top - chips[s].top) <= 6) t.push(s); else rows.push([s]); });
    rows.forEach(function (t) { t.sort(function (x, y) { return chips[x].left - chips[y].left; }); });
    var wires = [], prevBottom = 0;
    rows.forEach(function (row, ri) {
      var top = Math.min.apply(null, row.map(function (t) { return chips[t].top; }));
      if (ri > 0 && wires.length) {
        var slots = [], first = chips[row[0]], lastc = chips[row[row.length - 1]];
        if (first.left - 12 >= 2) slots.push(first.left - 12);
        for (var a = 0; a + 1 < row.length; a++) { var n1 = chips[row[a]], n2 = chips[row[a + 1]]; if (n2.left - n1.right >= 2) slots.push((n1.right + n2.left) / 2); }
        if (lastc.right + 12 <= width - 2) slots.push(lastc.right + 12);
        wires.sort(function (x, y) { return x.x - y.x; });
        var tg = assign(wires.map(function (e) { return e.x; }), slots);
        var m = Math.min(5, (top - prevBottom) / 4);
        var ly = lanes(wires.map(function (e) { return e.x; }), tg, prevBottom + m, top - m, laneGap);
        wires.forEach(function (e, t) { var yy = ly[t]; if (yy != null) e.pts.push([e.x, yy], [tg[t], yy]); else e.pts.push([tg[t], (prevBottom + top) / 2]); e.x = tg[t]; });
      }
      row.forEach(function (ci) { var c = chips[ci], cx = (c.left + c.right) / 2; wires.push({ idx: ci, pts: [[cx, c.bottom]], x: cx }); });
      prevBottom = Math.max.apply(null, row.map(function (t) { return chips[t].bottom; }));
    });
    wires.sort(function (x, y) { return x.x - y.x; });
    var dn = wires.length, hh = (hub.bottom - hub.top) / 2 + 2, lo = hub.left + hh, hi = Math.max(lo, hub.right - hh), mid = (hub.left + hub.right) / 2;
    var u = dn > 1 ? Math.min(16, (hi - lo) / (dn - 1)) : 0, ports = wires.map(function (e, t) { return mid + (t - (dn - 1) / 2) * u; });
    var f = Math.min(6, (hub.top - prevBottom) / 5);
    var ly2 = lanes(wires.map(function (e) { return e.x; }), ports, prevBottom + f, hub.top - f - 2, laneGap);
    wires.forEach(function (e, a) { var yy = ly2[a]; if (yy != null) e.pts.push([e.x, yy], [ports[a], yy]); e.pts.push([ports[a], hub.top]); });
    var len = function (p) { var s = 0; for (var i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; };
    var out = new Array(chips.length);
    wires.forEach(function (e, k) { out[e.idx] = { pts: e.pts, d: pathD(e.pts, bend), port: [ports[k], hub.top], len: len(e.pts) }; });
    return out;
  }

  /* ---------------- rebate calculator ---------------- */
  function calc(root) {
    var cfg; try { cfg = JSON.parse(root.getAttribute('data-calc')); } catch (e) { return; }
    var lang = cfg.lang, loc = lang === 'vi' ? 'vi-VN' : 'en-US', crypto = cfg.mode === 'crypto', brokers = cfg.brokers;
    var fmt = function (n) { return '$' + Math.round(n).toLocaleString(loc, { maximumFractionDigits: 0 }); };
    var compact = function (n) { return '$' + new Intl.NumberFormat(loc, { notation: 'compact', maximumFractionDigits: 1 }).format(n); };
    var net = $('[data-calc-net]', root), hubEl = $('[data-calc-hub]', root), range = $('[data-calc-range]', root), chips = $$('[data-chip]', root);
    var sel = 0, hover = -1, lots = +range.value, slider = +range.value;
    var monthEl = $('[data-calc-month]', root), yearEl = $('[data-calc-year]', root), monthSr = $('[data-calc-month-sr]', root), yearSr = $('[data-calc-year-sr]', root);
    var spinM, spinY;
    var volume = function () { var g = 1e4 * Math.pow(2000, slider / 100), f = Math.pow(10, Math.floor(Math.log10(g)) - 1); return Math.round(g / f) * f; };
    var amount = function () { var b = brokers[sel]; return b ? (crypto ? volume() * cfg.feeCrypto * (b.rebate / 100) : lots * (b.perLot || 0)) : 0; };
    var svgNS = 'http://www.w3.org/2000/svg', svg = null, wires = [];
    function draw() {
      var box = net.getBoundingClientRect(); if (!box.width) return;
      var rel = function (r) { return { left: r.left - box.left, top: r.top - box.top, right: r.right - box.left, bottom: r.bottom - box.top }; };
      wires = route(chips.map(function (c) { return rel(c.getBoundingClientRect()); }), rel(hubEl.getBoundingClientRect()), box.width)
        .map(function (e) { return { d: e.d, len: e.len, sx: e.pts[0][0], sy: e.pts[0][1], px: e.port[0], py: e.port[1] }; });
      if (!svg) { svg = d.createElementNS(svgNS, 'svg'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', 'bcx-lines'); net.insertBefore(svg, net.firstChild); }
      svg.setAttribute('width', box.width); svg.setAttribute('height', box.height); svg.setAttribute('viewBox', '0 0 ' + box.width + ' ' + box.height);
      paint();
    }
    function paint() {
      if (!svg) return;
      var W = crypto ? slider / 100 : (lots - 1) / 499, K = [90, 130, 175, 230][W < 0.1 ? 0 : W < 0.3 ? 1 : W < 0.6 ? 2 : 3];
      var html = wires.map(function (e) { return '<path d="' + e.d + '" class="bcx-u"/>'; }).join('');
      wires.map(function (e, k) { return { w: e, k: k }; }).sort(function (a, b) { return Number(a.k === sel) - Number(b.k === sel); }).forEach(function (o) {
        var e = o.w, k = o.k, on = k === sel, dur = on ? 0.22 * e.len / K : e.len / 60;
        html += '<g' + (on ? ' class="is-on"' : k === hover ? ' class="is-hover"' : '') + '>' + (on ? '<path d="' + e.d + '" class="bcx-glow"/>' : '') + '<path d="' + e.d + '" class="bcx-l"/>'
          + '<path d="' + e.d + '" pathLength="100" class="bcx-run" style="animation-duration:' + dur.toFixed(2) + 's;animation-delay:-' + ((0.37 * k) % 1 * dur).toFixed(2) + 's"/>'
          + '<circle cx="' + e.sx + '" cy="' + (e.sy + 1) + '" r="2.4" class="bcx-pad"/><rect x="' + (e.px - 2) + '" y="' + (e.py - 3) + '" width="4" height="3" rx="1" class="bcx-pin"/></g>';
      });
      svg.innerHTML = html;
    }
    function update(anim) {
      var b = brokers[sel], O = amount();
      chips.forEach(function (c, i) { c.setAttribute('aria-pressed', String(i === sel)); });
      $('[data-calc-rate]', root).textContent = crypto ? b.rebate + '% ' + cfg.ofFees : '$' + b.perLot + cfg.perLotSuffix;
      if (crypto) { $('[data-calc-qty]', root).textContent = compact(volume()); range.setAttribute('aria-valuetext', compact(volume())); range.style.setProperty('--p', slider + '%'); }
      else { $('[data-calc-qty]', root).textContent = lots + ' ' + cfg.suffixForex; range.style.setProperty('--p', ((lots - 1) / 499 * 100) + '%'); }
      if (anim === false) { monthEl.textContent = fmt(O); yearEl.textContent = fmt(12 * O); }
      spinM.set(O); spinY.set(12 * O);
      if (monthSr) monthSr.textContent = fmt(O); if (yearSr) yearSr.textContent = fmt(12 * O);
      $('[data-calc-est]', root).textContent = crypto ? cfg.t.estC.replace('{fee}', cfg.feePct).replace('{r}', b.rebate + '%') : cfg.t.estF.replace('{x}', '$' + b.perLot + cfg.perLotSuffix);
      var a = $('[data-calc-cta]', root); a.href = b.url; a.setAttribute('data-track-broker', b.name); a.setAttribute('data-track-lots', crypto ? 'vol:' + Math.round(volume()) : String(lots)); $('[data-calc-cta-t]', root).textContent = O > 0 ? cfg.t.cta.replace('{v}', fmt(O)).replace('{n}', b.name) : cfg.calcCta;
      $('[data-calc-pay]', root).style.setProperty('--pay', Math.max(0.5, Math.min(1.6, 1.6 - 0.32 * Math.log10(1 + O))).toFixed(2) + 's');
      paint();
    }
    chips.forEach(function (c, i) {
      c.addEventListener('click', function () { sel = i; update(); draw(); });
      c.addEventListener('pointerenter', function () { hover = i; paint(); }); c.addEventListener('pointerleave', function () { hover = -1; paint(); });
      c.addEventListener('focus', function () { hover = i; paint(); }); c.addEventListener('blur', function () { hover = -1; paint(); });
    });
    range.addEventListener('input', function () { if (crypto) slider = +range.value; else lots = +range.value; update(); });
    // paused when off-screen
    if ('IntersectionObserver' in w) new IntersectionObserver(function (es) { root.toggleAttribute('data-paused', !es[0].isIntersecting); }).observe(root);
    if ('ResizeObserver' in w) new ResizeObserver(draw).observe(net); else w.addEventListener('resize', draw);
    spinM = new Spin(monthEl, amount(), fmt); spinY = new Spin(yearEl, 12 * amount(), fmt, { blur: 4, skew: 10 });
    update(false); draw();
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(draw);
  }

  /* ---------------- compare ---------------- */
  function compare(root) {
    var cfg; try { cfg = JSON.parse(root.getAttribute('data-cmp')); } catch (e) { return; }
    var loc = cfg.lang === 'vi' ? 'vi-VN' : 'en-US', fmt = function (n) { return '$' + new Intl.NumberFormat(loc, { maximumFractionDigits: 0 }).format(n); };
    var btns = $$('[data-lots]', root);
    function set(i, focus) {
      btns.forEach(function (b, k) { b.setAttribute('aria-checked', String(k === i)); b.tabIndex = k === i ? 0 : -1; });
      var v = +btns[i].getAttribute('data-lots');
      $('[data-cmp-scale]', root).textContent = cfg.scale[i] + ' · ' + v + ((cfg.t && cfg.t.lot) || ' lot') + cfg.per;
      if (cfg.perLot) {
        var N = v * cfg.perLot;
        $('[data-cmp-month]', root).textContent = fmt(N);
        $('[data-cmp-year]', root).textContent = cfg.t.year.replace('{v}', fmt(12 * N));
        $('[data-cmp-miss]', root).textContent = cfg.t.miss.replace('{v}', fmt(N));
      }
      if (focus) btns[i].focus();
    }
    btns.forEach(function (b, i) {
      b.addEventListener('click', function () { set(i); });
      b.addEventListener('keydown', function (e) {
        var t = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0; if (!t) return;
        e.preventDefault(); var cur = btns.findIndex(function (x) { return x.getAttribute('aria-checked') === 'true'; }); set((cur + t + btns.length) % btns.length, true);
      });
    });
  }

  /* ---------------- exchange picker ---------------- */
  function exchanges(root) {
    var mk = $$('[data-market]', root);
    mk.forEach(function (b) {
      b.addEventListener('click', function () {
        var m = b.getAttribute('data-market');
        mk.forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); });
        $$('[data-market-panel]', root).forEach(function (p) { p.hidden = p.getAttribute('data-market-panel') !== m; });
      });
    });
    $$('.xp-grid', root).forEach(function (grid) {
      var list = $('.xp-list', grid), items = $$('[data-pick-card]', list), cards = $$('.xp-card', grid);
      function pick(i, focus) {
        items.forEach(function (b, k) { b.setAttribute('aria-selected', String(k === i)); b.tabIndex = k === i ? 0 : -1; });
        cards.forEach(function (c, k) {
          c.hidden = k !== i;
          if (k === i) { // link-type choice resets to the best link whenever a card is re-opened
            $$('[data-pick]', c).forEach(function (b) { b.setAttribute('aria-checked', b.getAttribute('data-default') || 'false'); });
            var on = $('[data-pick][aria-checked="true"]', c); if (on) $$('[data-variant]', c).forEach(function (x) { x.hidden = x.getAttribute('data-variant') !== on.getAttribute('data-pick'); });
          }
        });
        if (focus) items[i].focus();
        // keep the selected item in view inside the horizontal (mobile) list
        var it = items[i]; if (list.scrollWidth > list.clientWidth) list.scrollTo({ left: it.offsetLeft - 16, behavior: reduce() ? 'auto' : 'smooth' });
      }
      items.forEach(function (b, i) { b.addEventListener('click', function () { pick(i); }); });
      list.addEventListener('keydown', function (e) {
        var n = items.length, cur = items.findIndex(function (x) { return x.getAttribute('aria-selected') === 'true'; }), go = null;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') go = (cur + 1) % n; else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') go = (cur - 1 + n) % n; else if (e.key === 'Home') go = 0; else if (e.key === 'End') go = n - 1;
        if (go != null) { e.preventDefault(); pick(go, true); }
      });
      // the fresh/have tab is shared by every card of the group (state lives in the group component in the source)
      function tab(k) {
        $$('[data-tab]', grid).forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-tab') === k)); });
        $$('[data-panel]', grid).forEach(function (p) { p.hidden = p.getAttribute('data-panel') !== k; });
        $$('[data-tab-show]', grid).forEach(function (v) { v.hidden = v.getAttribute('data-tab-show') !== k; });
      }
      cards.forEach(function (card) {
        var guide = $('[data-guide]', card); if (!guide) return;
        $$('[data-pick]', guide).forEach(function (b) { b.setAttribute('data-default', b.getAttribute('aria-checked')); });
        $$('[data-tab]', guide).forEach(function (b) { b.addEventListener('click', function () { tab(b.getAttribute('data-tab')); }); });
        $$('[data-tab-go]', guide).forEach(function (b) { b.addEventListener('click', function () { tab(b.getAttribute('data-tab-go')); }); });
        $$('[data-pick]', guide).forEach(function (b) {
          b.addEventListener('click', function () {
            var v = b.getAttribute('data-pick');
            $$('[data-pick]', guide).forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); });
            $$('[data-variant]', guide).forEach(function (x) { x.hidden = x.getAttribute('data-variant') !== v; });
          });
        });
      });
    });
  }

  /* ---------------- sticky mobile CTA ---------------- */
  function stickyCta() {
    var el = $('[data-sticky-cta]'), hero = d.getElementById('bc-hero'), list = d.getElementById('san');
    if (!el || !('IntersectionObserver' in w)) return;
    var pastHero = false, inList = false, a = $('a', el);
    var apply = function () { var on = pastHero && !inList; el.classList.toggle('is-on', on); el.setAttribute('aria-hidden', String(!on)); if (a) { if (on) a.removeAttribute('tabindex'); else a.tabIndex = -1; } };
    var io = new IntersectionObserver(function (es) { es.forEach(function (s) { if (s.target === hero) pastHero = !s.isIntersecting; if (s.target === list) inList = s.isIntersecting; }); apply(); });
    if (hero) io.observe(hero); if (list) io.observe(list);
  }

  /* ---------------- testimonials auto-scroll (TwTrack) ---------------- */
  function twTracks() {
    var mq = w.matchMedia('(min-width: 1024px) and (prefers-reduced-motion: no-preference)');
    $$('[data-tw-speed]').forEach(function (tr) {
      var speed = +tr.getAttribute('data-tw-speed') || 28, orig = Array.prototype.slice.call(tr.children), started = false, timer = 0;
      var clear = function () { $$('[data-tw-clone]', tr).forEach(function (c) { c.remove(); }); tr.removeAttribute('data-run'); };
      var run = function () {
        clear(); if (!mq.matches || !orig.length) return;
        var H = (tr.parentElement && tr.parentElement.clientHeight) || 620;
        var add = function () { orig.forEach(function (o) { var c = o.cloneNode(true); c.setAttribute('data-tw-clone', ''); c.setAttribute('aria-hidden', 'true'); c.inert = true; tr.appendChild(c); }); };
        add();
        var l = $('[data-tw-clone]', tr).offsetTop - orig[0].offsetTop; if (l <= 0) return clear();
        var n = 0; while (tr.scrollHeight < H + l && n++ < 20) add();
        tr.style.setProperty('--tw-shift', -l + 'px'); tr.style.setProperty('--tw-dur', l / speed + 's'); tr.setAttribute('data-run', '');
      };
      var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); started = true; run(); } }, { rootMargin: '800px 0px' });
      io.observe(tr.parentElement || tr);
      if ('ResizeObserver' in w) new ResizeObserver(function () { if (started) { clearTimeout(timer); timer = setTimeout(run, 150); } }).observe(tr.parentElement || tr);
      if (mq.addEventListener) mq.addEventListener('change', function () { if (started) run(); });
    });
  }

  /* ---------------- FAQ "show more" ---------------- */
  function faqMore() {
    $$('[data-faq-more]').forEach(function (b) {
      b.addEventListener('click', function () { var box = b.closest('[data-faq]') || d; $$('[data-more]', box).forEach(function (x) { x.hidden = false; }); b.hidden = true; });
    });
  }

  /* ---------------- partner form (PartnerForm port, POST /api/consult, same contract as the source) ---------------- */
  function consultForms() {
    $$('form[data-partner-form]').forEach(function (form) {
      var t0 = performance.now(), state = 'idle', cfg = {}, offline = false, chans = [];
      try { chans = JSON.parse(form.getAttribute('data-channels') || '[]'); } catch (e) { chans = []; }
      try { cfg = JSON.parse(form.getAttribute('data-partner-form') || '{}'); } catch (e) { cfg = {}; }
      var endpoint = form.getAttribute('action') || '/api/consult', errEl = $('[data-alert]', form), submit = $('[type=submit]', form), ok = d.getElementById(form.getAttribute('data-ok'));
      if (!errEl && submit) { errEl = d.createElement('p'); errEl.setAttribute('role', 'alert'); errEl.setAttribute('data-alert', ''); errEl.className = 'pt-err'; errEl.hidden = true; var row = submit.parentNode; row.parentNode.insertBefore(errEl, row); }
      form.addEventListener('submit', function (ev) {
        ev.preventDefault(); if (state === 'sending') return;
        if (!form.reportValidity()) return;
        var fd = new FormData(form), g = function (k) { return String(fd.get(k) || '').trim(); };
        var type = (cfg.types || []).find(function (t) { return t.key === g('partnerType'); }), label = type ? (type.value || type.label) : null;
        state = 'sending'; if (submit) { submit.disabled = true; submit.setAttribute('aria-busy', 'true'); submit.textContent = cfg.sending; }
        if (errEl) errEl.hidden = true;
        var wait = Math.max(0, 2100 - (performance.now() - t0));
        setTimeout(function () {
          fetch(endpoint, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: g('name'), email: g('email'), phone: g('phone'), telegram: g('telegram'), exchange: label ? (cfg.exchangePrefix + ' · ' + label).slice(0, 64) : cfg.exchangePrefix, locale: cfg.locale, page: location.pathname, source: 'page', fillMs: Math.round(performance.now() - t0), website: g('website') }) })
            .then(function (r) { offline = r.status === 404 || r.status === 405 || r.status === 501 || (r.status >= 502 && r.status <= 504); return r.ok ? 'ok' : r.status === 400 || r.status === 422 ? 'invalid' : r.status === 429 ? 'tooMany' : 'failed'; }, function () { offline = true; return 'failed'; })
            .then(function (s) {
              state = s;
              if (s === 'ok' && ok) { form.hidden = true; ok.hidden = false; ok.focus(); return; }
              if (submit) { submit.disabled = false; submit.removeAttribute('aria-busy'); submit.textContent = cfg.submit; }
              if (errEl) {
                errEl.textContent = s === 'invalid' ? cfg.errInvalid : s === 'tooMany' ? cfg.errTooMany : cfg.errFailed;
                // offline fallback (no /api/consult behind the static build): offer the chat channels
                if (s === 'failed' && offline && chans.length) { var sp = d.createElement('span'); sp.setAttribute('data-offline', ''); sp.appendChild(d.createTextNode(' ')); chans.forEach(function (c, i) { if (i) sp.appendChild(d.createTextNode(' · ')); var a = d.createElement('a'); a.href = c.href; a.textContent = c.label || c.name; a.target = '_blank'; a.rel = 'noopener'; a.style.textDecoration = 'underline'; sp.appendChild(a); }); errEl.appendChild(sp); }
                errEl.hidden = false;
              }
            });
        }, wait);
      });
    });
  }

  /* ---------------- print buttons (legal pages) / TOC highlight ---------------- */
  function printBtns() { $$('[data-print]').forEach(function (b) { b.addEventListener('click', function () { w.print(); }); }); }
  function tocSpy() {
    var toc = $('[data-toc]'); if (!toc || !('IntersectionObserver' in w)) return;
    var links = $$('a[href^="#"]', toc), map = {};
    links.forEach(function (a) { var el = d.getElementById(decodeURIComponent(a.getAttribute('href').slice(1))); if (el) map[el.id] = a; });
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting && map[e.target.id]) { links.forEach(function (l) { l.removeAttribute('aria-current'); }); map[e.target.id].setAttribute('aria-current', 'true'); } }); }, { rootMargin: '-20% 0px -70% 0px' });
    Object.keys(map).forEach(function (id) { io.observe(d.getElementById(id)); });
  }

  /* ---------------- brand assets CopyButton ---------------- */
  function copyButtons() {
    $$('[data-cb]').forEach(function (b) {
      var cfg; try { cfg = JSON.parse(b.getAttribute('data-cb')); } catch (e) { return; }
      var label = b.querySelector('span[aria-hidden]'), status = b.querySelector('[role=status]'), timer = 0, icon = b.querySelector('svg'), iconHtml = icon ? icon.outerHTML : '';
      var CHECK = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" width="16" height="16"><path d="m5 12 5 5 9-10"/></svg>';
      var set = function (s) {
        b.classList.toggle('is-cb-done', s === 'done'); b.classList.toggle('is-cb-failed', s === 'failed');
        var t = s === 'done' ? cfg.done : s === 'failed' ? cfg.failed : cfg.idle;
        if (label) label.textContent = t; if (status) status.textContent = s === 'idle' ? '' : t;
        var cur = b.querySelector('svg'); if (cur) cur.outerHTML = s === 'done' ? CHECK : iconHtml;
      };
      b.addEventListener('click', function () { copyText(cfg.text).then(function (ok) { set(ok ? 'done' : 'failed'); clearTimeout(timer); timer = setTimeout(function () { set('idle'); }, 2000); }); });
    });
  }
  /* ---------------- crypto referral-code buttons (/en/ma-gioi-thieu-backcom-crypto) ---------------- */
  function codeCopy() {
    $$('[data-cc-copy]').forEach(function (b) {
      var live = b.querySelector('[aria-live]'), timer = 0;
      b.addEventListener('click', function () {
        copyText(b.getAttribute('data-cc-copy')).then(function (ok) {
          if (!ok) return;
          b.setAttribute('data-state', 'copied'); if (live) live.textContent = 'Copied';
          clearTimeout(timer); timer = setTimeout(function () { b.setAttribute('data-state', 'idle'); if (live) live.textContent = ''; }, COPIED_MS);
        });
      });
    });
  }
  /* ---------------- community TikTok creator embeds (TikTokFeeds: load on demand) ---------------- */
  function tiktok() {
    var sec = d.getElementById('tiktok'); if (!sec) return;
    var btns = $$('.bc-cm-tt button', sec); if (!btns.length) return;
    var escA = function (s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); };
    var load = function () {
      $$('li', sec).forEach(function (li) {
        var a = li.querySelector('a[href*="tiktok.com/@"]'), box = li.querySelector('.bc-cm-tt'); if (!a || !box) return;
        var href = a.getAttribute('href'), handle = '@' + href.split('/@')[1].replace(/[/?#].*$/, '');
        box.innerHTML = '<div class="bc-cm-tt-frame"><blockquote class="tiktok-embed" cite="' + escA(href) + '" data-unique-id="' + escA(handle.slice(1)) + '" data-embed-type="creator" style="max-width:780px;min-width:288px;margin:0 auto"><section><a target="_blank" rel="noopener" href="' + escA(href) + '?refer=creator_embed">' + escA(handle) + '</a></section></blockquote></div>';
      });
      var note = sec.querySelector('ul + p'); if (note) note.remove();
      var s = d.createElement('script'); s.src = 'https://www.tiktok.com/embed.js'; s.async = true; d.body.appendChild(s);
    };
    btns.forEach(function (b) { b.addEventListener('click', load, { once: true }); });
  }

  /* ---------------- /vi/forex broker carousel (ElementorRuntime n-carousel port) + counters ---------------- */
  function fxCarousel() {
    $$('[data-fx-car]').forEach(function (car) {
      var s; try { s = JSON.parse(car.getAttribute('data-fx-car')); } catch (e) { return; }
      var track = $('.fx-track', car), slides = $$('.fx-slide', track), dots = $$('[data-go]', car), step = 0, paused = false, hover = false;
      var layout = function () {
        var mob = w.matchMedia('(max-width: 767px)').matches, tab = !mob && w.matchMedia('(max-width: 1024px)').matches;
        var n = mob ? s.perViewMobile : tab ? s.perViewTablet : s.perView, gap = mob ? s.gapMobile : s.gap, off = mob ? s.offsetMobile : s.offset;
        var wd = (track.clientWidth - gap * (n - 1) - off) / n;
        track.style.setProperty('--fx-gap', gap + 'px'); slides.forEach(function (sl) { sl.style.setProperty('--fx-w', wd + 'px'); });
        step = wd + gap;
      };
      var go = function (dir) { var max = track.scrollWidth - track.clientWidth - 2; if (dir === 1 && track.scrollLeft >= max) track.scrollTo({ left: 0, behavior: 'smooth' }); else if (dir === -1 && track.scrollLeft <= 2) track.scrollTo({ left: track.scrollWidth, behavior: 'smooth' }); else track.scrollBy({ left: dir * step, behavior: 'smooth' }); };
      layout(); w.addEventListener('resize', layout);
      dots.forEach(function (dt, i) { dt.addEventListener('click', function () { paused = true; track.scrollTo({ left: i * step, behavior: 'smooth' }); }); });
      track.addEventListener('scroll', function () { var i = Math.round(track.scrollLeft / step); dots.forEach(function (dt, k) { dt.classList.toggle('is-on', k === i); }); }, { passive: true });
      track.addEventListener('pointerdown', function () { paused = true; });
      if (s.pauseOnHover) { car.addEventListener('mouseenter', function () { hover = true; }); car.addEventListener('mouseleave', function () { hover = false; }); }
      if (s.autoplay && !reduce()) setInterval(function () { if (!hover && !paused && !d.hidden) go(1); }, s.speed || 5000);
    });
    // Elementor counter: 0 -> data-count-to once in view
    if (!('IntersectionObserver' in w)) return;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return; io.unobserve(e.target);
        var el = e.target, to = +el.getAttribute('data-count-to'), dur = +el.getAttribute('data-count-dur') || 2000, t0 = performance.now();
        if (reduce()) return;
        var tick = function (now) { var p = Math.min(1, (now - t0) / dur); el.textContent = String(Math.round(to * p)); if (p < 1) requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
      });
    });
    $$('[data-count-to]').forEach(function (el) { io.observe(el); });
  }

  function siteFeedback() {
    var form = $('[data-site-feedback]');
    if (!form) return;
    var status = $('[role="status"]', form), submit = $('[type="submit"]', form);
    var lang = (d.documentElement.lang || 'vi').slice(0, 2) !== 'vi' ? 'en' : 'vi';
    var M = {}; try { M = JSON.parse(form.getAttribute('data-msgs') || '{}'); } catch (e) {} /* other languages: texts rendered into the page from src/data/<code>/ui-home.json */
    var msg = function (vi, en, k) { return M[k] || (lang === 'vi' ? vi : en); };
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (submit.disabled) return;
      var data = new FormData(form), message = data.get('message').trim();
      if (message.length < 10) { status.textContent = msg('Nhập ít nhất 10 ký tự.', 'Enter at least 10 characters.', 'short'); return; }
      submit.disabled = true;
      status.textContent = msg('Đang gửi…', 'Sending…', 'sending');
      try {
        var response = await fetch(form.action, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind: data.get('kind'), message: message, contact: data.get('contact'), context: { url: location.pathname, lang: lang } }) });
        if (!response.ok) {
          status.textContent = response.status === 429 ? msg('Bạn đã gửi nhiều lần. Vui lòng thử lại sau.', 'You have sent several messages. Try again later.', 'many')
            : msg('Chưa gửi được góp ý. Vui lòng thử lại.', 'Your feedback could not be sent. Please try again.', 'fail');
          return;
        }
        form.reset();
        status.textContent = msg('Đã nhận góp ý. Cảm ơn bạn!', 'Feedback received. Thank you!', 'ok');
      } catch (err) {
        status.textContent = msg('Chưa gửi được góp ý. Kiểm tra kết nối và thử lại.', 'Your feedback could not be sent. Check your connection and retry.', 'offline');
      } finally { submit.disabled = false; }
    });
  }

  function init() {
    dialogs(); copies(); copyButtons(); codeCopy(); tiktok(); fxCarousel();
    $$('[data-calc]').forEach(calc);
    $$('[data-cmp]').forEach(compare);
    $$('[data-xp]').forEach(exchanges);
    stickyCta(); twTracks(); faqMore(); consultForms(); printBtns(); tocSpy(); siteFeedback();
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init); else init();
})();
