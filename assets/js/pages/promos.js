/* T3 promos & events: shared vanilla behaviours (spot glow). Page-specific widgets are appended below. */
(function () {
  'use strict';
  // bc-spot pointer glow: radial highlight follows the pointer (source sets --fx-x / --fx-y)
  document.querySelectorAll('[data-spot]').forEach(function (el) {
    el.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect();
      el.style.setProperty('--fx-x', (e.clientX - r.left) + 'px');
      el.style.setProperty('--fx-y', (e.clientY - r.top) + 'px');
    }, { passive: true });
  });
})();

/* ---- XM Lucky Draw (.ld): port of the source inline script #bc-ld-js ----
   phase = before (now < data-start) | running (<= data-end) | ended; boxes show d/h/m/s to the next boundary. */
(function () {
  'use strict';
  var root = document.querySelector('[data-ld]');
  if (!root) return;
  var st = Date.parse(root.getAttribute('data-start'));
  var en = Date.parse(root.getAttribute('data-end'));
  var lbl = document.getElementById('ld-count-lbl');
  var box = document.getElementById('ld-count');
  var L = { before: root.getAttribute('data-l-before'), running: root.getAttribute('data-l-running'), ended: root.getAttribute('data-l-ended') };
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  if (box && lbl && !isNaN(st) && !isNaN(en)) {
    var cells = {};
    ['d', 'h', 'm', 's'].forEach(function (u) { cells[u] = box.querySelector('[data-u="' + u + '"]'); });
    var paint = function (ms) {
      var t = Math.max(0, Math.floor(ms / 1000));
      var v = { d: Math.floor(t / 86400), h: Math.floor(t % 86400 / 3600), m: Math.floor(t % 3600 / 60), s: t % 60 };
      for (var u in v) if (cells[u]) cells[u].textContent = pad(v[u]);
    };
    var timer = setInterval(tick, 1000);
    function tick() {
      var now = Date.now();
      if (now < st) { root.setAttribute('data-phase', 'before'); lbl.textContent = L.before; paint(st - now); }
      else if (now <= en) { root.setAttribute('data-phase', 'running'); lbl.textContent = L.running; paint(en - now); }
      else { root.setAttribute('data-phase', 'ended'); lbl.textContent = L.ended; paint(0); clearInterval(timer); }
    }
    tick();
  }
  // copy partner code
  var cp = root.querySelector('.ld-copy');
  if (cp) cp.addEventListener('click', function () {
    var code = cp.getAttribute('data-code') || '';
    var done = function () { cp.classList.add('is-ok'); setTimeout(function () { cp.classList.remove('is-ok'); }, 1800); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done).catch(function () {});
    else {
      var t = document.createElement('textarea'); t.value = code; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch (e) {} document.body.removeChild(t);
    }
  });
  // video lightbox (youtube-nocookie)
  var vbox = document.getElementById('ld-vbox'), vframe = document.getElementById('ld-vbox-frame');
  function closeV() { if (!vbox) return; vbox.hidden = true; vframe.innerHTML = ''; document.body.style.overflow = ''; }
  if (vbox && vframe) {
    root.querySelectorAll('.ld-vid').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-v'); if (!id) return;
        vframe.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?autoplay=1&rel=0" title="' + (root.getAttribute('data-l-video') || 'Video') + '" allow="accelerometer; autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>';
        vbox.hidden = false; document.body.style.overflow = 'hidden';
      });
    });
    vbox.querySelectorAll('[data-vclose]').forEach(function (x) { x.addEventListener('click', closeV); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeV(); });
  }
})();

/* ---- Exness Turbo: vanilla ports of TurboBoostGauge / TurboCalculator / TurboCountdown / TurboJoin (source chunk 0a8czr9l5p4b8.js) ---- */
(function () {
  'use strict';
  /* Shared tier model: verbatim port of source module 46519 (TURBO_TIERS, turboTierFor, turboBonus, turboEstimate, usd,
     turboPeriod, turboCountdownParts). Exposed as window.BCTurbo so the same maths can be reused/tested (devtools/parity-promos.cjs). */
  var TURBO_TIERS = [{ maxSeconds: 60, pct: 5 }, { maxSeconds: 120, pct: 4 }, { maxSeconds: 180, pct: 3 }, { maxSeconds: 240, pct: 2 }, { maxSeconds: 300, pct: 1 }];
  var TURBO_START = Date.parse('2026-10-31T17:00:00Z'), TURBO_END = Date.parse('2027-04-28T23:59:59Z'), VN_OFFSET = 252e5;
  function turboTierFor(s) { if (!Number.isFinite(s) || s < 0) return null; for (var i = 0; i < TURBO_TIERS.length; i++) if (s <= TURBO_TIERS[i].maxSeconds) return TURBO_TIERS[i]; return null; }
  function turboBonus(rate, s) { var t = turboTierFor(s); return t === null || !isFinite(rate) || rate <= 0 ? 0 : rate * t.pct / 100; }
  function turboEstimate(lots, rate, pct) { var rebate = Math.max(0, lots) * Math.max(0, rate), bonus = rebate * Math.max(0, pct) / 100; return { rebate: rebate, bonus: bonus, total: rebate + bonus }; }
  function usd(n) { return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function turboPeriod(now) {
    if (now < TURBO_START) return { state: 'soon', target: TURBO_START };
    if (now > TURBO_END) return { state: 'ended' };
    var a = new Date(now + VN_OFFSET), y = a.getUTCFullYear(), m = a.getUTCMonth() + 1;
    if (12 * y + m < 24323) { y = 2026; m = 11; }
    return { state: 'live', month: m, year: y, target: Math.min(Date.UTC(y, m, 1) - VN_OFFSET - 1000, TURBO_END) };
  }
  function turboCountdownParts(ms) { var t = Math.max(0, Math.floor(ms / 1000)); return [Math.floor(t / 86400), Math.floor(t % 86400 / 3600), Math.floor(t % 3600 / 60), t % 60]; }
  window.BCTurbo = { TURBO_TIERS: TURBO_TIERS, turboTierFor: turboTierFor, turboBonus: turboBonus, turboEstimate: turboEstimate, usd: usd, turboPeriod: turboPeriod, turboCountdownParts: turboCountdownParts };
  var TIERS = TURBO_TIERS.map(function (t) { return { max: t.maxSeconds, pct: t.pct }; });
  function tierFor(s) { var t = turboTierFor(s); return t ? TIERS[TURBO_TIERS.indexOf(t)] : null; }
  function pad(n) { return String(n).padStart(2, '0'); }
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Gauge: needle sweeps 0..360s; arcs light up to the needle; centre shows tier for the needle position. */
  var gauge = document.querySelector('[data-turbo-gauge]');
  if (gauge) (function () {
    var GEARS = [45, 90, 150, 210, 270], OPAC = [1, 0.8, 0.62, 0.46, 0.32];
    var rate = parseFloat(gauge.getAttribute('data-rate')) || 0;
    var rows = JSON.parse(gauge.getAttribute('data-rows') || '[]');
    var exampleTpl = gauge.getAttribute('data-example') || '';
    var txt = { over: gauge.getAttribute('data-over'), boost: gauge.getAttribute('data-boost'), off: gauge.getAttribute('data-off'), unit: gauge.getAttribute('data-unit') };
    var arcs = gauge.querySelectorAll('path[data-s0]');
    var needle = gauge.querySelector('[data-needle]');
    var wash = gauge.querySelector('[data-wash]');
    var bars = gauge.querySelectorAll('[data-bars] span');
    var state = gauge.querySelector('[data-state]'), pctEl = gauge.querySelector('[data-pct]'), timeEl = gauge.querySelector('[data-time]');
    var live = gauge.querySelector('[data-live]'), exOut = gauge.querySelector('[data-example-out]');
    var gears = gauge.querySelectorAll('[data-gear]');
    var ang = function (s) { return 150 + 240 * Math.min(Math.max(s, 0), 360) / 360; };
    var pt = function (deg, r) { var a = deg * Math.PI / 180; return [(130 + r * Math.cos(a)).toFixed(2), (124 + r * Math.sin(a)).toFixed(2)]; };
    var cur = GEARS[0], sel = 0, raf = 0;
    function paint(g) {
      cur = g;
      for (var i = 0; i < arcs.length; i++) {
        var s0 = +arcs[i].getAttribute('data-s0'), tier = +arcs[i].getAttribute('data-arc-tier'), off = tier < 0, lit = s0 < g;
        arcs[i].setAttribute('opacity', lit ? (off ? 0.9 : OPAC[tier]) : (off ? 0.16 : 0.1));
      }
      var p1 = pt(ang(g), 78), p2 = pt(ang(g), 114);
      needle.setAttribute('x1', p1[0]); needle.setAttribute('y1', p1[1]); needle.setAttribute('x2', p2[0]); needle.setAttribute('y2', p2[1]);
      var S = Math.round(g), t = tierFor(S), T = t ? TIERS.indexOf(t) : -1, pct = t ? t.pct : 0;
      wash.style.opacity = pct / 5;
      for (var b = 0; b < bars.length; b++) bars[b].classList.toggle('is-on', b < pct);
      state.textContent = pct ? txt.boost : txt.off; state.classList.toggle('is-off', !pct);
      pctEl.textContent = pct ? '+' + pct + '%' : '0%'; pctEl.classList.toggle('is-off', !pct);
      timeEl.textContent = Math.floor(S / 60) + ':' + pad(S % 60) + ' · ' + (T >= 0 ? rows[T] : txt.over);
    }
    function run(seq) {
      cancelAnimationFrame(raf);
      var last = seq[seq.length - 1]; if (!last) return;
      if (reduce) { paint(last.to); return; }
      var k = 0, from = cur, t0 = performance.now();
      var step = function (now) {
        var s = seq[k]; if (!s) return;
        var p = Math.min(1, (now - t0) / s.ms);
        paint(from + (s.to - from) * s.ease(p));
        if (p >= 1) { k++; from = s.to; t0 = now; if (k >= seq.length) return; }
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }
    var easeOut = function (e) { return 1 - Math.pow(1 - e, 3); };
    var easeInOut = function (e) { return e < 0.5 ? 4 * e * e * e : 1 - Math.pow(-2 * e + 2, 3) / 2; };
    var back = function (e) { return 1 + 2.2 * Math.pow(e - 1, 3) + 1.2 * Math.pow(e - 1, 2); };
    var lin = function (e) { return e; };
    function rev() { run([{ to: 0, ms: 220, ease: easeOut }, { to: 352, ms: 1250, ease: easeInOut }, { to: 343, ms: 70, ease: lin }, { to: 352, ms: 70, ease: lin }, { to: 345, ms: 70, ease: lin }, { to: GEARS[sel], ms: 950, ease: back }]); }
    function select(n) {
      sel = n;
      gears.forEach(function (b, i) { b.classList.toggle('is-on', i === n); b.setAttribute('aria-pressed', i === n); });
      var A = GEARS[n], tier = TIERS[n];
      live.textContent = rows[n] + ': +' + tier.pct + '% ' + txt.unit;
      var t = tierFor(A); var bonus = t ? rate * t.pct / 100 : 0;
      exOut.textContent = exampleTpl.replace('{secs}', String(A)).replace('{rate}', usd(rate)).replace('{bonus}', usd(bonus));
      run([{ to: A, ms: 650, ease: back }]);
    }
    gears.forEach(function (b) { b.addEventListener('click', function () { select(+b.getAttribute('data-gear')); }); });
    gauge.querySelector('[data-rev]').addEventListener('click', rev);
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (en) { if (en[0] && en[0].isIntersecting) { io.disconnect(); rev(); } }, { threshold: 0.6 });
      io.observe(gauge.querySelector('.tb-gauge__dial'));
    }
  })();

  /* Calculator: rebate = lots × rate(account); bonus = rebate × tier% ; total = rebate + bonus */
  var calc = document.querySelector('[data-turbo-calc]');
  if (calc) (function () {
    var rates = JSON.parse(calc.getAttribute('data-rates'));
    var lots = 20, acct = 'std', tier = 0;
    var range = calc.querySelector('[data-lots]'), out = calc.querySelector('[data-lots-out]');
    var unit = out.textContent.replace(/^\d+\s*/, '');
    var acctBtns = calc.querySelectorAll('[data-acct]'), tierBtns = calc.querySelectorAll('[data-tier]');
    var acctOut = calc.querySelector('[data-acct-out]'), acctName = calc.querySelector('[data-acct-name]');
    function update() {
      var pct = TIERS[tier].pct, est = turboEstimate(lots, rates[acct], pct), rebate = est.rebate, bonus = est.bonus;
      out.textContent = lots + ' ' + unit;
      calc.querySelector('[data-rebate]').textContent = usd(rebate);
      calc.querySelector('[data-bonus]').textContent = '+' + usd(bonus);
      calc.querySelector('[data-total]').textContent = usd(rebate + bonus);
      calc.querySelector('[data-pct-out]').textContent = '+' + pct + '%';
      acctBtns.forEach(function (b) { var on = b.getAttribute('data-acct') === acct; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); if (on) { acctName.textContent = b.getAttribute('data-label'); acctOut.className = 'tb-calc__acct is-' + b.getAttribute('data-k'); } });
      tierBtns.forEach(function (b, i) { b.classList.toggle('is-on', i === tier); b.setAttribute('aria-pressed', i === tier); });
    }
    range.addEventListener('input', function () { lots = Number(range.value); update(); });
    acctBtns.forEach(function (b) { b.addEventListener('click', function () { acct = b.getAttribute('data-acct'); update(); }); });
    tierBtns.forEach(function (b) { b.addEventListener('click', function () { tier = +b.getAttribute('data-tier'); update(); }); });
    update();
  })();

  /* Countdown: program 2026-11-01 00:00 → 2027-04-28 23:59:59 (VN, UTC+7); counts to the end of the current monthly period. */
  var cd = document.querySelector('[data-turbo-cd]');
  if (cd) (function () {
    var lbl = cd.querySelector('[data-cd-lbl]'), vals = cd.querySelectorAll('[data-cd-v]'), endP = cd.parentNode.querySelector('[data-cd-end]');
    var timer;
    function tick() {
      var now = Date.now(), p = turboPeriod(now);
      if (p.state === 'ended') { cd.hidden = true; endP.hidden = false; clearInterval(timer); return; }
      lbl.textContent = p.state === 'soon' ? cd.getAttribute('data-soon') : cd.getAttribute('data-live').replace('{m}', pad(p.month)).replace('{mn}', String(p.month)).replace('{y}', String(p.year));
      var parts = turboCountdownParts(p.target - now);
      for (var i = 0; i < vals.length; i++) vals[i].textContent = pad(parts[i]);
    }
    tick(); timer = setInterval(tick, 1000);
  })();

  /* Join tabs (hash-synced: #dang-ky / #chuyen-doi-tac), copy fields, YouTube dialog */
  var join = document.querySelector('[data-turbo-join]');
  if (join) (function () {
    var anchors = { fresh: join.getAttribute('data-anchor-fresh'), have: join.getAttribute('data-anchor-have') };
    var keys = ['fresh', 'have'];
    function show(k, focus) {
      keys.forEach(function (x) {
        var tab = document.getElementById('tb-tab-' + x), panel = document.getElementById('tb-panel-' + x), on = x === k;
        tab.classList.toggle('is-on', on); tab.setAttribute('aria-selected', on); tab.tabIndex = on ? 0 : -1; panel.hidden = !on;
        if (on && focus) tab.focus();
      });
    }
    function fromHash() { var h = location.hash.slice(1); if (h === anchors.have) show('have'); else if (h === anchors.fresh) show('fresh'); }
    keys.forEach(function (k) {
      var tab = document.getElementById('tb-tab-' + k);
      tab.addEventListener('click', function () { show(k); history.replaceState(history.state, '', '#' + anchors[k]); });
      tab.addEventListener('keydown', function (e) {
        var cur = tab.getAttribute('data-tab'), nxt = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') nxt = cur === 'fresh' ? 'have' : 'fresh';
        else if (e.key === 'Home') nxt = 'fresh'; else if (e.key === 'End') nxt = 'have';
        if (nxt) { e.preventDefault(); show(nxt, true); history.replaceState(history.state, '', '#' + anchors[nxt]); }
      });
    });
    window.addEventListener('hashchange', fromHash);
    fromHash();
  })();

  // copy buttons ([data-copy]) — shared by Turbo and other promo pages
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-copy]');
    if (!b || b.classList.contains('is-done')) return;
    var v = b.getAttribute('data-copy') || '';
    var ok = function () { b.classList.add('is-done'); setTimeout(function () { b.classList.remove('is-done'); }, 1600); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(ok, function () { legacy(v) && ok(); });
    else if (legacy(v)) ok();
  });
  function legacy(v) { var t = document.createElement('textarea'); t.value = v; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); var r = false; try { r = document.execCommand('copy'); } catch (e) {} t.remove(); return r; }

  // YouTube dialog ([data-yt] buttons + one <dialog data-yt-dialog> per page)
  var dlg = document.querySelector('[data-yt-dialog]');
  if (dlg) {
    var frame = dlg.querySelector('[data-yt-frame]'), title = dlg.querySelector('[data-yt-dtitle]');
    document.querySelectorAll('[data-yt]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-yt'), tt = b.getAttribute('data-yt-title') || '';
        title.textContent = tt; dlg.setAttribute('aria-label', tt);
        frame.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?autoplay=1&rel=0" title="' + tt.replace(/"/g, '&quot;') + '" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>';
        if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
      });
    });
    dlg.querySelector('[data-yt-close]').addEventListener('click', function () { dlg.close ? dlg.close() : dlg.removeAttribute('open'); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', function () { frame.innerHTML = ''; });
  }
})();

/* ---- LamboEA: LamboFeatures tabs (ArrowLeft/Right/Home/End) + LamboAgent vertical stepper (ArrowUp/Down too) ---- */
(function () {
  'use strict';
  var feat = document.querySelector('[data-lb-tabs]');
  if (feat) (function () {
    var tabs = [].slice.call(feat.querySelectorAll('[role=tab]'));
    function show(i, focus) {
      tabs.forEach(function (t, k) {
        var on = k === i, p = document.getElementById(t.getAttribute('aria-controls'));
        t.classList.toggle('is-on', on); t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; if (p) p.hidden = !on;
        if (on && focus) t.focus();
      });
    }
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { show(i); });
      t.addEventListener('keydown', function (e) {
        var n = tabs.length, j = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
        if (j !== null) { e.preventDefault(); show(j, true); }
      });
    });
  })();
  var ag = document.querySelector('[data-lb-agent]');
  if (ag) (function () {
    var steps = [].slice.call(ag.querySelectorAll('[role=tab]'));
    var shots = [].slice.call(ag.querySelectorAll('[data-shot]'));
    var panel = ag.querySelector('[role=tabpanel]');
    var m = Math.min(steps.length, shots.length), cur = 0;
    function show(i, focus) {
      cur = i;
      steps.forEach(function (s, k) { var on = k === i; s.classList.toggle('is-on', on); s.setAttribute('aria-selected', on); s.tabIndex = on ? 0 : -1; if (on && focus) s.focus(); });
      shots.forEach(function (im, k) { var on = k === i; im.classList.toggle('is-on', on); im.alt = on ? (im.getAttribute('data-alt') || '') : ''; if (on) im.removeAttribute('aria-hidden'); else im.setAttribute('aria-hidden', 'true'); if (on) im.loading = 'eager'; });
      panel.setAttribute('aria-labelledby', steps[i].id);
    }
    steps.forEach(function (s, i) {
      s.addEventListener('click', function () { show(i); });
      s.addEventListener('keydown', function (e) {
        var k = e.key, j = (k === 'ArrowDown' || k === 'ArrowRight') ? (cur + 1) % m : (k === 'ArrowUp' || k === 'ArrowLeft') ? (cur - 1 + m) % m : k === 'Home' ? 0 : k === 'End' ? m - 1 : null;
        if (j !== null) { e.preventDefault(); show(j, true); }
      });
    });
  })();
})();
