/* Home v3 behaviour (docs/brand/LAYOUT-V3.md). Loaded after home.js, which keeps the exchange picker, compare rows,
   sticky CTA, testimonials, FAQ, copy chips and dialogs. This file adds:
   - the rebate network calculator (owner 2026-12-05): one lots slider per broker row, trading profiles, a donut with
     each broker's share of the total and animated wires from the broker nodes into it. Formula unchanged from the source
     RebateCalc (forex): month = lots × $/lot, year = 12 × month, rounded to $1; the total is the sum of the brokers.
     The selected row ([data-chip] aria-pressed on its node) owns the polite live region; every row keeps its CTA + tracking.
   - the rebate cycle diagram (live centre figure) and the ecosystem constellation wires (lazy, in view only);
   - hero scene parallax (pointer + scroll, transform only; off for reduced motion / coarse pointers);
   - the timeline connector fill. */
(function () {
  'use strict';
  var d = document, w = window;
  var reduce = function () { return w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches; };
  var $ = function (s, r) { return (r || d).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };

  /* number spin (same feel as the source RebateCalc "s" component: skew + horizontal blur, 700 ms, easeOutCubic) */
  var spinId = 0;
  function Spin(el, value, fmt, opt) {
    opt = opt || {}; var dur = opt.dur || 700, maxSkew = opt.skew == null ? 12 : opt.skew, maxBlur = opt.blur == null ? 7 : opt.blur;
    var id = 'bct-sp' + (++spinId), ns = 'http://www.w3.org/2000/svg', svg = d.createElementNS(ns, 'svg');
    svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.style.position = 'absolute';
    var flt = d.createElementNS(ns, 'filter'); flt.setAttribute('id', id); flt.setAttribute('x', '-20%'); flt.setAttribute('y', '0'); flt.setAttribute('width', '140%'); flt.setAttribute('height', '100%');
    var blur = d.createElementNS(ns, 'feGaussianBlur'); blur.setAttribute('stdDeviation', '0 0'); flt.appendChild(blur); svg.appendChild(flt);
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

  var SVGNS = 'http://www.w3.org/2000/svg';
  function svgEl(tag, attrs, parent) { var e = d.createElementNS(SVGNS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  /* run fn once the element is near the viewport; then toggle [data-paused] / .is-live with visibility */
  function whenSeen(el, onFirst, onVis) {
    if (!('IntersectionObserver' in w)) { onFirst(); if (onVis) onVis(true); return; }
    var seen = false;
    new IntersectionObserver(function (es) {
      var on = es[0].isIntersecting;
      if (on && !seen) { seen = true; onFirst(); }
      if (seen && onVis) onVis(on);
    }, { rootMargin: '160px 0px' }).observe(el);
  }
  function onResize(el, fn) {
    var raf = 0, go = function () { if (!raf) raf = requestAnimationFrame(function () { raf = 0; fn(); }); };
    if ('ResizeObserver' in w) new ResizeObserver(go).observe(el); else w.addEventListener('resize', go);
  }

  /* Rebate network (owner 2026-12-05): one lots slider per broker row, a donut with every broker's share of the total,
     animated wires from each broker node into the donut. Formula per broker unchanged: month = lots × $/lot (selected
     account type), year = 12 × month, rounded to $1; total = sum of the brokers. */
  function terminal(root) {
    var cfg; try { cfg = JSON.parse(root.getAttribute('data-terminal')); } catch (e) { return; }
    var loc = cfg.lang === 'vi' ? 'vi-VN' : 'en-US';
    var fmt = function (n) { return '$' + Math.round(n).toLocaleString(loc, { maximumFractionDigits: 0 }); };
    var net = $('[data-net]', root), wires = $('[data-wires]', root), core = $('[data-core]', root), donut = $('.bdx-donut', root);
    var totEl = $('[data-calc-total]', root), totSr = $('[data-calc-total-sr]', root), totYr = $('[data-calc-total-year]', root), profs = $$('[data-profile]', root);
    var srPrefix = totSr ? totSr.textContent.replace(/\s*\$[\d.,]+\s*$/, '') : '';
    var sel = 0, lastTotal = null, pulseAt = 0;
    var cards = $$('[data-calc-card]', root).map(function (el, i) {
      var acct = $('[data-acct]', el), opt = acct && acct.options[acct.selectedIndex], node = $('[data-chip="' + i + '"]', root);
      var c = { el: el, i: i, b: cfg.brokers[i], per: opt ? +opt.getAttribute('data-per') : cfg.brokers[i].perLot, acct: acct, range: $('[data-calc-range]', el),
        qty: $('[data-calc-qty]', el), month: $('[data-calc-month]', el), year: $('[data-calc-year]', el), monthSr: $('[data-calc-month-sr]', el), yearSr: $('[data-calc-year-sr]', el),
        rate: $('[data-calc-rate]', el), est: $('[data-calc-est]', el), cta: $('[data-calc-cta]', el), ctaT: $('[data-calc-cta-t]', el), pay: $('[data-calc-pay]', el),
        pick: $('[data-row-pick]', el), node: node, nodeM: node && $('[data-node-month]', node), nodeL: node && $('[data-node-lots]', node), seg: $('[data-seg="' + i + '"]', root), wire: null };
      c.lots = +c.range.value;
      c.spinM = new Spin(c.month, c.lots * c.per, fmt); c.spinY = new Spin(c.year, 12 * c.lots * c.per, fmt, { blur: 4, skew: 10 });
      if (c.nodeM) c.spinN = new Spin(c.nodeM, c.lots * c.per, fmt, { blur: 5, skew: 10 });
      return c;
    });
    if (!cards.length) return;
    var spinT = totEl ? new Spin(totEl, 0, fmt, { dur: 800 }) : null;
    var speed = function (L) { return Math.max(0.45, Math.min(1.8, 1.8 - 0.42 * Math.log10(1 + L))).toFixed(2) + 's'; };

    function paint(c, anim) {
      var L = c.lots, O = L * c.per, per = '$' + c.per + cfg.perLotSuffix, f = L / +c.range.max;
      c.qty.textContent = L + ' ' + cfg.suffixForex;
      c.range.style.setProperty('--p', (f * 100) + '%'); c.range.style.setProperty('--pn', String(f)); // --pn: thumb-aligned fill (home-v3.css)
      c.range.setAttribute('aria-valuetext', L + ' ' + cfg.suffixForex);
      c.rate.textContent = per;
      if (anim === false) { c.month.textContent = fmt(O); c.year.textContent = fmt(12 * O); if (c.nodeM) c.nodeM.textContent = fmt(O); }
      c.spinM.set(O); c.spinY.set(12 * O); if (c.spinN) c.spinN.set(O);
      c.monthSr.textContent = fmt(O); c.yearSr.textContent = fmt(12 * O);
      if (c.nodeL) c.nodeL.textContent = L + ' ' + cfg.suffixForex;
      c.est.textContent = cfg.t.estF.replace('{x}', per);
      c.cta.setAttribute('data-track-lots', String(L));
      if (c.acct) c.cta.setAttribute('data-track-account', c.acct.value);
      c.ctaT.textContent = O > 0 ? cfg.t.cta.replace('{v}', fmt(O)).replace('{n}', c.b.name) : cfg.calcCta;
      c.pay.style.setProperty('--pay', Math.max(0.5, Math.min(1.6, 1.6 - 0.32 * Math.log10(1 + O))).toFixed(2) + 's');
      if (c.wire) { c.wire.style.setProperty('--spd', speed(L)); c.wire.classList.toggle('is-off', L === 0); }
      if (c.node) c.node.classList.toggle('is-off', L === 0);
    }
    function totals() {
      var sum = 0; cards.forEach(function (c) { sum += c.lots * c.per; });
      if (spinT) spinT.set(sum);
      if (totYr) totYr.textContent = cfg.t.year.replace('{v}', fmt(12 * sum));
      if (totSr) totSr.textContent = srPrefix + ' ' + fmt(sum);
      // donut: one arc per broker, a 2-unit gap between non-empty arcs
      if (cards[0].seg) {
        var C = 2 * Math.PI * +cards[0].seg.getAttribute('r'), live = cards.filter(function (c) { return c.lots * c.per > 0; }).length, gap = live > 1 ? 2 : 0, at = 0;
        cards.forEach(function (c) {
          var len = sum > 0 ? (c.lots * c.per / sum) * C : 0, vis = Math.max(0, len - gap);
          c.seg.setAttribute('stroke-dasharray', vis.toFixed(2) + ' ' + C.toFixed(2)); c.seg.setAttribute('stroke-dashoffset', (-at).toFixed(2));
          at += len;
        });
      }
      profs.forEach(function (p) { var v = p.getAttribute('data-profile').split(','); p.setAttribute('aria-pressed', String(cards.every(function (c, i) { return +v[i] === c.lots; }))); });
      if (lastTotal !== null && Math.round(sum) !== Math.round(lastTotal) && core && !reduce()) {
        var now = performance.now();
        if (now - pulseAt > 420) { pulseAt = now; core.classList.remove('is-pulse'); void core.offsetWidth; core.classList.add('is-pulse'); }
      }
      lastTotal = sum;
    }
    function select(i) {
      sel = i;
      cards.forEach(function (c) {
        var on = c.i === i;
        c.el.classList.toggle('is-sel', on); c.el.setAttribute('aria-current', String(on));
        if (c.pick) c.pick.setAttribute('aria-expanded', String(on));
        if (c.node) { c.node.classList.toggle('is-sel', on); c.node.setAttribute('aria-pressed', String(on)); }
        if (c.wire) c.wire.classList.toggle('is-sel', on);
        c.monthSr.setAttribute('aria-live', on ? 'polite' : 'off'); c.yearSr.setAttribute('aria-live', on ? 'polite' : 'off');
      });
    }
    function update(anim) { cards.forEach(function (c) { c.lots = +c.range.value; paint(c, anim); }); totals(); }

    /* wires: broker node port (bottom centre) -> a port on the donut's top arc, cubic curve, drawn in .bdx-net coords */
    function draw() {
      if (!wires || !net || !donut) return;
      var nr = net.getBoundingClientRect(); if (!nr.width) return;
      var dr = (core || donut).getBoundingClientRect(), cx = dr.left - nr.left + dr.width / 2, cy = dr.top - nr.top + dr.height / 2, R = dr.width / 2 * 0.93; // core box: the rotated donut has a larger bounding box
      wires.setAttribute('viewBox', '0 0 ' + nr.width.toFixed(1) + ' ' + nr.height.toFixed(1));
      while (wires.firstChild) wires.removeChild(wires.firstChild);
      var n = cards.length, spread = Math.min(34, 110 / Math.max(1, n));
      donut.style.transform = 'rotate(' + (-90 - (n - 1) / 2 * spread).toFixed(1) + 'deg)'; // the first arc starts where the first wire lands
      cards.forEach(function (c, k) {
        if (!c.node) return;
        var r = c.node.getBoundingClientRect(), sx = r.left - nr.left + r.width / 2, sy = r.bottom - nr.top;
        var a = (-90 + (k - (n - 1) / 2) * spread) * Math.PI / 180, ex = cx + R * Math.cos(a), ey = cy + R * Math.sin(a);
        var dy = Math.max(30, ey - sy), k1 = dy * 0.55, k2 = dy * 0.5;
        var p = 'M' + sx.toFixed(1) + ' ' + sy.toFixed(1) + ' C' + sx.toFixed(1) + ' ' + (sy + k1).toFixed(1) + ' ' + (ex + Math.cos(a) * k2).toFixed(1) + ' ' + (ey + Math.sin(a) * k2).toFixed(1) + ' ' + ex.toFixed(1) + ' ' + ey.toFixed(1);
        var g = svgEl('g', { 'class': 'bdx-w' + (c.i === sel ? ' is-sel' : '') + (c.lots === 0 ? ' is-off' : ''), style: '--bc:' + (c.node.style.getPropertyValue('--bc') || '#FFC72C') + ';--spd:' + speed(c.lots) }, wires);
        svgEl('path', { d: p, 'class': 'bdx-w__glow' }, g); svgEl('path', { d: p, 'class': 'bdx-w__base' }, g);
        svgEl('path', { d: p, 'class': 'bdx-w__run' }, g); svgEl('path', { d: p, 'class': 'bdx-w__spark' }, g);
        svgEl('circle', { cx: ex.toFixed(1), cy: ey.toFixed(1), r: 3.2, 'class': 'bdx-w__end' }, g);
        c.wire = g;
      });
    }

    cards.forEach(function (c) {
      c.range.addEventListener('input', function () { c.lots = +c.range.value; paint(c); totals(); if (sel !== c.i) select(c.i); });
      if (c.node) c.node.addEventListener('click', function () { select(c.i); });
      if (c.pick) c.pick.addEventListener('click', function () { select(c.i); });
      c.el.addEventListener('focusin', function (e) { if (sel !== c.i && !e.target.closest('[data-calc-cta]')) select(c.i); });
      if (c.acct) c.acct.addEventListener('change', function () { c.per = +c.acct.options[c.acct.selectedIndex].getAttribute('data-per'); paint(c); totals(); if (sel !== c.i) select(c.i); });
    });
    profs.forEach(function (p) {
      p.addEventListener('click', function () {
        var v = p.getAttribute('data-profile').split(',');
        cards.forEach(function (c, i) { if (v[i] != null) c.range.value = v[i]; });
        update();
      });
    });
    whenSeen(root, function () { draw(); onResize(net || root, draw); }, function (on) { root.toggleAttribute('data-paused', !on); });
    // live broker data (assets/js/broker-live.js): it has rewritten the account-type options (data-per) and names from
    // GET /api/public/brokers; re-read them and re-run the maths so the sliders use the admin-edited $/lot.
    root.addEventListener('brokers:live', function () {
      cards.forEach(function (c) {
        var o = c.acct && c.acct.options[c.acct.selectedIndex]; if (o) c.per = +o.getAttribute('data-per');
        var nm = $('.bct-name', c.el); if (nm && nm.textContent) c.b.name = nm.textContent;
      });
      update();
    });
    lastTotal = null; update(false); lastTotal = cards.reduce(function (a, c) { return a + c.lots * c.per; }, 0);
  }

  /* rebate cycle ("Backcom là gì?"): centre = lots × the live $/lot of the default account type; SMIL dots run only in view */
  function cycle(fig) {
    var svg = $('.cy-ring', fig), amt = $('[data-cy-amt]', fig), slug = fig.getAttribute('data-cy-slug'), lots = +fig.getAttribute('data-cy-lots') || 50;
    var loc = !/^vi/i.test(d.documentElement.lang || 'vi') ? 'en-US' : 'vi-VN';
    if (svg && svg.pauseAnimations) svg.pauseAnimations();
    whenSeen(fig, function () {}, function (on) { fig.classList.toggle('is-live', on); if (svg && svg.pauseAnimations && !reduce()) { if (on) svg.unpauseAnimations(); else svg.pauseAnimations(); } });
    function setAmt(list) {
      if (!amt || !list) return;
      var b = null; for (var i = 0; i < list.length; i++) if (list[i].slug === slug) b = list[i];
      if (!b || !b.account_types || !b.account_types.length) return;
      var t = b.account_types.filter(function (x) { return x.default; })[0] || b.account_types[0];
      var v = '+$' + Math.round(lots * Number(t.per_lot_usd)).toLocaleString(loc, { maximumFractionDigits: 0 });
      if (!isFinite(Number(t.per_lot_usd))) return;
      var apply = function () {
        if (amt.hasAttribute('data-counting')) { setTimeout(apply, 300); return; }
        amt.setAttribute('data-countup', v);
        var kids = amt.children; if (kids.length) { for (var k = 0; k < kids.length; k++) kids[k].textContent = v; } else amt.textContent = v;
      };
      apply();
    }
    d.addEventListener('brokers:live', function (e) { setAmt(e.detail && e.detail.brokers); });
    if (w.BCBrokers && w.BCBrokers.list) setAmt(w.BCBrokers.list);
  }

  /* ecosystem constellation: a gold curve from every node to the core (desktop only), lit on hover / focus */
  function eco(root) {
    var svg = $('[data-eco-wires]', root), core = $('[data-eco-core]', root), nodes = $$('[data-eco-i]', root), drawn = [];
    if (!svg || !core) return;
    function draw() {
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      drawn = [];
      if (getComputedStyle(svg).display === 'none') return;
      var rr = root.getBoundingClientRect(), cr = core.getBoundingClientRect(); if (!rr.width) return;
      svg.setAttribute('viewBox', '0 0 ' + rr.width.toFixed(1) + ' ' + rr.height.toFixed(1));
      var cx = cr.left - rr.left + cr.width / 2, cy = cr.top - rr.top + cr.height / 2, R = cr.width / 2;
      nodes.forEach(function (a) {
        var r = a.getBoundingClientRect(), left = r.left + r.width / 2 < cr.left + cr.width / 2;
        var sx = (left ? r.right : r.left) - rr.left, sy = r.top - rr.top + r.height / 2;
        var ang = Math.atan2(sy - cy, sx - cx), ex = cx + R * Math.cos(ang), ey = cy + R * Math.sin(ang), k = Math.abs(ex - sx) * 0.5;
        var p = 'M' + sx.toFixed(1) + ' ' + sy.toFixed(1) + ' C' + (sx + (left ? k : -k)).toFixed(1) + ' ' + sy.toFixed(1) + ' ' + (ex + Math.cos(ang) * k * 0.6).toFixed(1) + ' ' + (ey + Math.sin(ang) * k * 0.6).toFixed(1) + ' ' + ex.toFixed(1) + ' ' + ey.toFixed(1);
        var g = svgEl('g', { 'class': 'hxe-w', style: '--d:' + (-((+a.getAttribute('data-eco-i')) * 0.37) % 2).toFixed(2) + 's' }, svg);
        svgEl('path', { d: p, 'class': 'hxe-w__base' }, g); svgEl('path', { d: p, 'class': 'hxe-w__flow' }, g);
        drawn[+a.getAttribute('data-eco-i')] = g;
      });
    }
    var hot = function (a, on) { var g = drawn[+a.getAttribute('data-eco-i')]; if (g) g.classList.toggle('is-hot', on); core.classList.toggle('is-hot', on); };
    nodes.forEach(function (a) {
      a.addEventListener('pointerenter', function () { hot(a, true); }); a.addEventListener('pointerleave', function () { hot(a, false); });
      a.addEventListener('focus', function () { hot(a, true); }); a.addEventListener('blur', function () { hot(a, false); });
    });
    whenSeen(root, function () { draw(); onResize(root, draw); }, function (on) { root.classList.toggle('is-live', on); });
  }

  /* hero scene parallax: pointer offset × depth (≤ 12 px) + scroll × 0.08, rAF-throttled */
  function parallax() {
    var scene = $('[data-v3-parallax]'); if (!scene || reduce()) return;
    var layers = $$('[data-v3-depth]', scene), fine = w.matchMedia('(hover: hover) and (pointer: fine)').matches;
    var px = 0, py = 0, raf = 0, hero = scene.parentNode;
    var apply = function () {
      raf = 0; var sy = Math.min(w.scrollY, 900) * 0.08;
      layers.forEach(function (l) { var k = +l.getAttribute('data-v3-depth') || 1; l.style.transform = 'translate3d(' + (px * 12 * k).toFixed(1) + 'px,' + (py * 12 * k - sy * k).toFixed(1) + 'px,0)'; });
    };
    var req = function () { if (!raf) raf = requestAnimationFrame(apply); };
    if (fine) hero.addEventListener('pointermove', function (e) { var r = hero.getBoundingClientRect(); px = (e.clientX - r.left) / r.width - 0.5; py = (e.clientY - r.top) / r.height - 0.5; req(); });
    w.addEventListener('scroll', req, { passive: true });
  }

  /* timeline: fill the connector when the rail enters the viewport */
  function timeline() {
    $$('[data-v3-timeline]').forEach(function (tl) {
      if (!('IntersectionObserver' in w) || reduce()) { tl.classList.add('is-on'); return; }
      var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { tl.classList.add('is-on'); io.disconnect(); } }, { threshold: 0.35 });
      io.observe(tl);
    });
  }

  function init() { $$('[data-terminal]').forEach(terminal); $$('[data-cycle]').forEach(cycle); $$('[data-eco]').forEach(eco); parallax(); timeline(); }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init); else init();
})();
