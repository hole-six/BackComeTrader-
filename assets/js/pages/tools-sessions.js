/* T4-tools: Forex market hours board — port of backcom.io component 55127 (needs tools-fxcore.js).
   Ticks every second; timezone select + 24h toggle; DST handled by Intl time-zone maths. */
(function () {
  'use strict';
  var FX = window.BCFX;
  var VI_DAYS = ['Chủ Nhật', 'thứ Hai', 'thứ Ba', 'thứ Tư', 'thứ Năm', 'thứ Sáu', 'thứ Bảy'];
  var EN_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var VI_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  var WEEKEND = {
    vi: function (t, d) { return 'Thị trường forex nghỉ cuối tuần, từ 17:00 thứ Sáu tới 17:00 Chủ Nhật giờ New York. Mở lại lúc ' + t + ' ' + (VI_DAYS[d] || '') + ' theo múi giờ đang chọn.'; },
    en: function (t, d) { return 'The forex market is closed for the weekend, from 17:00 Friday to 17:00 Sunday New York time. It reopens at ' + t + ' on ' + (EN_DAYS[d] || '') + ' in the selected time zone.'; },
  };
  var ZONES_VI = ['Asia/Ho_Chi_Minh', 'Asia/Bangkok', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney', 'Asia/Dubai', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'UTC'];
  var ZONES_EN = ['UTC', 'Europe/London', 'Europe/Berlin', 'Africa/Lagos', 'Africa/Johannesburg', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'America/Sao_Paulo', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Kuala_Lumpur', 'Asia/Singapore', 'Asia/Hong_Kong', 'Asia/Tokyo', 'Australia/Sydney'];
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function flag(f) { return '<img class="bcs-flag" src="/assets/img/tools/flags/' + f + '.svg" alt="" width="22" height="16" loading="lazy" decoding="async">'; }

  function boot() {
    var el = document.querySelector('[data-bcs-root]');
    if (!el || !FX) return;
    var cfg = JSON.parse(document.getElementById('bcs-config').textContent);
    var L = cfg.lang, S = cfg.m, XS = cfg.x || null, MN = XS && XS.market; // XS: strings of a translated language (page config "x", ui-tools.json js.sessions.*)
    var viewer = FX.viewerTz(), tz = viewer, h24 = true;
    var sel = el.querySelector('[data-bcs=tz]'), tog = el.querySelector('[data-bcs=h24]');
    var markets = FX.forLocale(L), mk = FX.majors(markets);
    var pill = function (on) { return '<span class="bcs-pill bcs-pill--' + (on ? 'on' : 'off') + '">' + esc(S[on ? 'open' : 'closed']) + '</span>'; };
    var fmtC = function (ts, z) { return FX.clock(ts, z, h24); };
    var lastMin = -1;

    function zoneOptions(now) {
      var base = FX.isGlobal(L) ? ZONES_EN : ZONES_VI, list = base.indexOf(tz) >= 0 ? base : [tz].concat(base);
      if (list.indexOf(viewer) < 0) list = [viewer].concat(list);
      sel.innerHTML = list.map(function (z) { return '<option value="' + esc(z) + '"' + (z === tz ? ' selected' : '') + '>' + esc(z.replace(/_/g, ' ') + '  (' + FX.offsetLabel(FX.offsetMin(now, z)) + ')') + '</option>'; }).join('');
      sel.disabled = false; sel.removeAttribute('aria-busy');
    }

    function render() {
      var now = Date.now(), minute = Math.floor(now / 6e4);
      var d0 = FX.dayStart(now, tz), d1 = d0 + 864e5;
      // rows (states)
      var rows = markets.map(function (m) {
        var st = FX.state(m, now), p = FX.parts(now, m.tz);
        return { m: m, st: st, clock: fmtC(now, m.tz), off: FX.offsetLabel(FX.offsetMin(now, m.tz)),
          date: (XS && XS.dayShort ? XS.dayShort[p.weekday] : L === 'vi' ? VI_SHORT[p.weekday] : p.weekdayShort) + ', ' + FX.pad(p.day) + '/' + FX.pad(p.month) + '/' + p.year,
          prog: Math.round(100 * FX.progress(st, now)) };
      });
      var cd = function (u) { return u === null ? '—' : FX.duration(u - now); };
      // now line + chip
      var nowEl = el.querySelector('.bcs-now');
      nowEl.style.left = ((now - d0) / 864e5 * 100) + '%';
      nowEl.style.visibility = '';
      nowEl.firstChild.textContent = fmtC(now, tz);
      // cards (every second for countdowns)
      el.querySelector('.bcs-cards').innerHTML = rows.filter(function (r) { return r.m.major; }).map(function (r) {
        return '<div class="bcs-card"><div class="bcs-card-top">' + flag(r.m.flag) + '<span class="bcs-card-name">' + esc(FX.marketName(r.m, L, MN)) + '</span>' + pill(r.st.open) + '</div>' +
          '<div class="bcs-card-time"><b>' + esc(r.clock) + '</b><span>' + esc(r.off) + '</span></div><div class="bcs-card-meta">' + esc(r.date) + '</div>' +
          '<div class="bcs-card-cd">' + esc(r.st.open ? S.toClose : S.toOpen) + ' <b>' + cd(r.st.until) + '</b></div></div>';
      }).join('');
      // table
      el.querySelector('.bcs-tbl tbody').innerHTML = rows.map(function (r) {
        return '<tr data-key="' + r.m.key + '" data-offset="' + r.off + '" data-until="' + (r.st.until === null ? '' : new Date(r.st.until).toISOString()) + '"' + (r.m.major ? ' class="is-major"' : '') + '><td><span class="bcs-mk">' + flag(r.m.flag) + esc(FX.marketName(r.m, L, MN)) + '</span></td><td class="bcs-num">' + esc(r.clock) + '</td>' +
          '<td class="bcs-num">' + FX.pad(r.m.open) + ':00 – ' + FX.pad(r.m.close) + ':00</td><td>' + pill(r.st.open) + '</td>' +
          '<td><span class="bcs-left"><span class="bcs-bar' + (r.st.open ? '' : ' is-off') + '"><i style="width:' + r.prog + '%"></i></span><span class="bcs-num">' + cd(r.st.until) + '</span></span></td></tr>';
      }).join('');
      if (minute === lastMin) return;
      lastMin = minute;
      // per-minute: segments, activity, overlaps, weekend line
      var names = {}; markets.forEach(function (m) { names[m.key] = FX.marketName(m, L, MN); });
      el.querySelector('.bcs-bars').innerHTML = mk.map(function (m) {
        var isOpen = FX.state(m, now).open;
        return '<div class="bcs-row">' + FX.windows(m, now).map(function (w) {
          var a = Math.max(w.open, d0), b = Math.min(w.close, d1);
          if (b <= a) return '';
          var range = fmtC(w.open, tz) + ' – ' + fmtC(w.close, tz);
          return '<div class="bcs-seg bcs-seg--' + m.key + (isOpen ? '' : ' bcs-seg--off') + '" style="left:' + ((a - d0) / 864e5 * 100) + '%;width:' + ((b - a) / 864e5 * 100) + '%" title="' + esc(names[m.key] + ' ' + range) + '">' + flag(m.flag) + '<b>' + esc(names[m.key]) + '</b><i>' + esc(range) + '</i></div>';
        }).join('') + '</div>';
      }).join('');
      var bars = FX.activity(now, tz, markets);
      var ov = el.querySelector('.bcs-ov-bars');
      ov.innerHTML = bars.map(function (x) {
        return '<span data-n="' + x.level + '"' + (x.isNow ? ' class="is-now"' : '') + ' style="height:' + x.heightPct + '%" title="' + esc(x.label + ' · ' + (x.openCount > 0 ? x.volumePct + '% ' + S.ofPeak + ' · ' + x.openCount + ' ' + S.sess : S.noSession)) + '"></span>';
      }).join('');
      ov.style.visibility = '';
      var list = FX.overlaps(now, tz, markets).map(function (o) { return o.keys.map(function (k) { return names[k]; }).join('–') + ' ' + fmtC(o.start, tz) + ' – ' + fmtC(o.end, tz); }).join('; ');
      ov.setAttribute('aria-label', list ? S.overlapAria.replace('{list}', list) : S.overlapAriaNone);
      var foot = el.querySelector('.bcs-foot'), fw = FX.forexWeek(now);
      foot.dataset.weekOpen = new Date(fw.open).toISOString(); foot.dataset.weekClose = new Date(fw.close).toISOString();
      if (FX.weekendClosed(now, markets)) { var wo = FX.forexWeek(now).open; foot.textContent = XS && XS.weekend ? XS.weekend.replace('{time}', fmtC(wo, tz)).replace('{day}', (XS.day || [])[FX.parts(wo, tz).weekday] || '') : WEEKEND[L === 'vi' ? 'vi' : 'en'](fmtC(wo, tz), FX.parts(wo, tz).weekday); } else foot.textContent = '';
    }
    zoneOptions(Date.now());
    sel.addEventListener('change', function () { tz = sel.value; lastMin = -1; render(); });
    tog.addEventListener('change', function () { h24 = tog.checked; lastMin = -1; zoneOptions(Date.now()); render(); });
    render();
    setInterval(render, 1000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
