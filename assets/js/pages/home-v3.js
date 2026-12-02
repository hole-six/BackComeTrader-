/* Home v3 behaviour (docs/brand/LAYOUT-V3.md). Loaded after home.js, which keeps the exchange picker, compare rows,
   sticky CTA, testimonials, FAQ, copy chips and dialogs. This file adds:
   - the Rebate Terminal: ONE shared lots slider drives the 3 broker cards; each card has its own account type.
     Formula unchanged from the source RebateCalc (forex): month = lots × $/lot, year = 12 × month, rounded to $1.
     The selected card ([data-chip] aria-pressed) owns the polite live region; every card keeps its own CTA + tracking.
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

  function terminal(root) {
    var cfg; try { cfg = JSON.parse(root.getAttribute('data-terminal')); } catch (e) { return; }
    var loc = cfg.lang === 'vi' ? 'vi-VN' : 'en-US';
    var fmt = function (n) { return '$' + Math.round(n).toLocaleString(loc, { maximumFractionDigits: 0 }); };
    var range = $('[data-calc-range]', root), qty = $('[data-calc-qty]', root), presets = $$('[data-preset]', root);
    var lots = +range.value, sel = 0;
    var cards = $$('[data-calc-card]', root).map(function (el, i) {
      var acct = $('[data-acct]', el), opt = acct && acct.options[acct.selectedIndex];
      var c = { el: el, i: i, b: cfg.brokers[i], per: opt ? +opt.getAttribute('data-per') : cfg.brokers[i].perLot, acct: acct,
        month: $('[data-calc-month]', el), year: $('[data-calc-year]', el), monthSr: $('[data-calc-month-sr]', el), yearSr: $('[data-calc-year-sr]', el),
        rate: $('[data-calc-rate]', el), est: $('[data-calc-est]', el), cta: $('[data-calc-cta]', el), ctaT: $('[data-calc-cta-t]', el), pay: $('[data-calc-pay]', el), chip: $('[data-chip]', el) };
      c.spinM = new Spin(c.month, lots * c.per, fmt); c.spinY = new Spin(c.year, 12 * lots * c.per, fmt, { blur: 4, skew: 10 });
      return c;
    });
    function paint(c, anim) {
      var O = lots * c.per, per = '$' + c.per + cfg.perLotSuffix;
      c.rate.textContent = per;
      if (anim === false) { c.month.textContent = fmt(O); c.year.textContent = fmt(12 * O); }
      c.spinM.set(O); c.spinY.set(12 * O);
      c.monthSr.textContent = fmt(O); c.yearSr.textContent = fmt(12 * O);
      c.est.textContent = cfg.t.estF.replace('{x}', per);
      c.cta.setAttribute('data-track-lots', String(lots));
      if (c.acct) c.cta.setAttribute('data-track-account', c.acct.value);
      c.ctaT.textContent = O > 0 ? cfg.t.cta.replace('{v}', fmt(O)).replace('{n}', c.b.name) : cfg.calcCta;
      c.pay.style.setProperty('--pay', Math.max(0.5, Math.min(1.6, 1.6 - 0.32 * Math.log10(1 + O))).toFixed(2) + 's');
    }
    function select(i, scroll) {
      sel = i;
      cards.forEach(function (c) {
        var on = c.i === i;
        c.el.classList.toggle('is-sel', on); c.el.setAttribute('aria-current', String(on));
        c.chip.setAttribute('aria-pressed', String(on));
        c.monthSr.setAttribute('aria-live', on ? 'polite' : 'off'); c.yearSr.setAttribute('aria-live', on ? 'polite' : 'off');
        c.cta.classList.toggle('v3-btn--gold', on); c.cta.classList.toggle('v3-btn--line', !on);
      });
      // keep the chosen card in view inside the horizontal (mobile) row
      var row = cards[i].el.parentNode;
      if (scroll !== false && row.scrollWidth > row.clientWidth + 2) row.scrollTo({ left: cards[i].el.offsetLeft - row.offsetLeft - 16, behavior: reduce() ? 'auto' : 'smooth' });
    }
    function update(anim) {
      qty.textContent = lots + ' ' + cfg.suffixForex;
      range.style.setProperty('--p', ((lots - 1) / 499 * 100) + '%'); range.style.setProperty('--pn', String((lots - 1) / 499)); // --pn: thumb-aligned fill (home-v3.css)
      presets.forEach(function (p) { p.setAttribute('aria-pressed', String(+p.getAttribute('data-preset') === lots)); });
      cards.forEach(function (c) { paint(c, anim); });
    }
    range.addEventListener('input', function () { lots = +range.value; update(); });
    presets.forEach(function (p) { p.addEventListener('click', function () { range.value = p.getAttribute('data-preset'); lots = +range.value; update(); }); });
    cards.forEach(function (c) {
      c.chip.addEventListener('click', function () { select(c.i); });
      c.el.addEventListener('focusin', function (e) { if (e.target !== c.chip && sel !== c.i && !e.target.closest('[data-calc-cta]')) select(c.i); });
      if (c.acct) c.acct.addEventListener('change', function () { c.per = +c.acct.options[c.acct.selectedIndex].getAttribute('data-per'); paint(c); if (sel !== c.i) select(c.i); });
    });
    // mobile: the card scrolled into the middle of the row becomes the selected one (no layout jump: selection only)
    var row = $('.bct-cards', root), st = 0;
    if (row) row.addEventListener('scroll', function () {
      clearTimeout(st);
      st = setTimeout(function () {
        if (row.scrollWidth <= row.clientWidth + 2) return;
        var mid = row.scrollLeft + row.clientWidth / 2, best = sel, dist = 1e9;
        cards.forEach(function (c) { var m = c.el.offsetLeft - row.offsetLeft + c.el.offsetWidth / 2, dd = Math.abs(m - mid); if (dd < dist) { dist = dd; best = c.i; } });
        if (best !== sel) select(best, false);
      }, 120);
    }, { passive: true });
    if ('IntersectionObserver' in w) new IntersectionObserver(function (es) { root.toggleAttribute('data-paused', !es[0].isIntersecting); }).observe(root);
    // live broker data (assets/js/broker-live.js): it has rewritten the account-type options (data-per) and names from
    // GET /api/public/brokers; re-read them and re-run the maths so the slider uses the admin-edited $/lot.
    root.addEventListener('brokers:live', function () {
      cards.forEach(function (c) {
        var o = c.acct && c.acct.options[c.acct.selectedIndex]; if (o) c.per = +o.getAttribute('data-per');
        var nm = $('.bct-name', c.el); if (nm && nm.textContent) c.b.name = nm.textContent;
      });
      update();
    });
    update(false);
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

  function init() { $$('[data-terminal]').forEach(terminal); parallax(); timeline(); }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init); else init();
})();
