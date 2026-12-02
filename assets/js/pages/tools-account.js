/* T4-tools: Rebate account checker — port of backcom.io module 59594.
   POST /api/account-check {broker, value, captchaToken?, locale} -> {success, data:{state, masked, checkedAt, reason,
   remaining, limit, pollToken, retryAfterSec}}; 422 {errors:{value|captcha}}, 429 (+Retry-After) = out of checks,
   state "dong-bo" is polled with {pollToken} every retryAfterSec (3–60 s, default 10) for up to 6 minutes.
   The client posts to the same-origin relative URL exactly as the source (contract: src/api/tools.md). Turnstile only
   loads on backcom.io (the site key is bound to it). Offline fallback: when no backend answers the route (static host,
   404/405), the result is the source's own "chua-kiem" card with the support chat channels: never a guessed verdict.
   Manual-check brokers never call the API. */
(function () {
  'use strict';
  var SITEKEY = '0x4AAAAAAFAKhh_A8abAiUK5';
  var TS_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  var RE_EMAIL = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/, RE_ACC = /^\d{5,12}$/, RE_WAL = /^\d{4,12}$/, RE_UID = /^\d{4,20}$/;
  var STATES = ['da-ve', 'chua-ve', 'dong-bo', 'chua-kiem'], REASONS = ['left_ib', 'busy', 'no_api', 'upstream_error'];
  var ERRMAP = { invalid_email: 'invalidEmail', invalid_account: 'invalidAccount', invalid_wallet: 'invalidWallet', invalid_uid: 'invalidUid' };
  var FIELD_ERR = { invalidEmail: 1, invalidAccount: 1, invalidWallet: 1, invalidUid: 1 };
  function svg(d, w, sz) { return '<svg viewBox="0 0 24 24" width="' + (sz || 18) + '" height="' + (sz || 18) + '" fill="none" stroke="currentColor" stroke-width="' + (w || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + d + '</svg>'; }
  var IC = {
    check: function (s) { return svg('<path d="M20 6 9 17l-5-5"/>', 2.2, s); }, x: function (s) { return svg('<path d="M18 6 6 18M6 6l12 12"/>', 2.2, s); },
    sync: function (s) { return svg('<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/>', 2, s); }, q: function (s) { return svg('<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>', 2, s); },
    clock: function (s) { return svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', 2, s); }, arrow: function () { return svg('<path d="M5 12h14M13 6l6 6-6 6"/>', 2.2, 16); },
    chat: function () { return svg('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z"/>', 2, 16); }, mail: function () { return svg('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/>', 2, 16); },
    again: function () { return svg('<path d="M3 12a9 9 0 0 1 15.4-6.4L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.4 6.4L3 16M3 21v-5h5"/>', 2, 16); }, stop: function () { return svg('<rect x="6" y="6" width="12" height="12" rx="2"/>', 2, 16); },
  };
  var STATE_ICON = { 'da-ve': IC.check, 'chua-ve': IC.x, 'dong-bo': IC.sync, 'chua-kiem': IC.q, 'het-luot': IC.clock };
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function fill(t, p) { return String(t).replace(/\{(\w+)\}/g, function (m, k) { return k in p ? String(p[k]) : m; }); }
  var nn = function (v) { return typeof v === 'number' && isFinite(v) && v >= 0 ? Math.floor(v) : null; };
  var str = function (v, n) { return typeof v === 'string' && v !== '' ? v.slice(0, n) : null; };
  function first(a) { return Array.isArray(a) && typeof a[0] === 'string' ? a[0] : null; }
  function parseRetry(h, now) { if (!h) return null; var t = h.trim(); if (/^\d+$/.test(t)) return +t; var d = Date.parse(t); return isFinite(d) ? Math.max(0, Math.ceil((d - now) / 1e3)) : null; }
  function interpret(status, body, retry) {
    var r = body && typeof body === 'object' && !Array.isArray(body) ? body : null, d = r && r.data && typeof r.data === 'object' ? r.data : null;
    if (status === 429) { var lim = nn(d && d.limit) || 5; return { ok: true, result: { state: 'het-luot', masked: '', checkedAt: null, reason: null, remaining: 0, limit: lim > 0 ? lim : 5, pollToken: null, retryAfterSec: null, waitSec: parseRetry(retry, Date.now()) || 86400 } }; }
    if (status === 422) { var er = r && r.errors && typeof r.errors === 'object' ? r.errors : {}, v = first(er.value); return v && ERRMAP[v] ? { ok: false, error: ERRMAP[v] } : first(er.captcha) ? { ok: false, error: 'captcha' } : { ok: false, error: 'generic' }; }
    if (status >= 500) return { ok: false, error: 'network' };
    if (status === 404 || status === 405) return { ok: false, error: 'offline' }; // no backend behind the static build
    if (status !== 200 || !r || r.success !== true || !d) return { ok: false, error: 'generic' };
    var st = d.state;
    if (typeof st !== 'string' || STATES.indexOf(st) < 0) return { ok: false, error: 'generic' };
    var reason = typeof d.reason === 'string' && REASONS.indexOf(d.reason) >= 0 ? d.reason : null, tok = st === 'dong-bo' ? str(d.pollToken, 2048) : null, ra = nn(d.retryAfterSec);
    return { ok: true, result: { state: st !== 'dong-bo' || tok ? st : 'chua-kiem', masked: str(d.masked, 254) || '', checkedAt: str(d.checkedAt, 40), reason: st !== 'dong-bo' || tok ? reason : 'upstream_error',
      remaining: nn(d.remaining), limit: nn(d.limit), pollToken: tok, retryAfterSec: tok ? Math.min(60, Math.max(3, ra || 10)) : null, waitSec: null } };
  }
  function post(payload, signal) {
    return fetch('/api/account-check', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(payload), cache: 'no-store', credentials: 'same-origin', signal: signal })
      .then(function (res) { return res.json().catch(function () { return null; }).then(function (j) { return interpret(res.status, j, res.headers.get('retry-after')); }); })
      .catch(function (e) { if (signal && signal.aborted) return null; return { ok: false, error: 'network' }; });
  }
  function maskLocal(v) { var a = v.trim(), at = a.lastIndexOf('@'); return at > 0 ? a.slice(0, Math.min(3, at)) + '•••' + a.slice(at) : a.length <= 4 ? '•••' : a.length <= 6 ? a.slice(0, 2) + '•••' + a.slice(-1) : a.slice(0, 4) + '•••' + a.slice(-2); }
  function upstream(r) { var o = {}; for (var k in r) o[k] = r[k]; o.state = 'chua-kiem'; o.reason = 'upstream_error'; o.checkedAt = new Date().toISOString(); o.pollToken = null; o.retryAfterSec = null; return o; }

  function boot() {
    var root = document.querySelector('[data-ac-root]');
    if (!root) return;
    var cfg = JSON.parse(document.getElementById('ac-config').textContent);
    var t = cfg.t, L = cfg.lang, B = cfg.brokers;
    // supported brokers only (docs/DECISIONS.md "Supported brokers"; the layout sets window.BC_SUPPORTED from src/config/brokers.mjs)
    var SUP = window.BC_SUPPORTED || ['exness', 'xm', 'vantage'];
    ['forex', 'crypto'].forEach(function (k) { B[k] = (B[k] || []).filter(function (b) { return SUP.indexOf(b.slug) >= 0; }); });    var form = root.querySelector('form'), input = root.querySelector('[data-ac=value]'), lab = root.querySelector('[data-ac=label]'), hint = root.querySelector('[data-ac=hint]'),
      err = root.querySelector('[data-ac=error]'), status = root.querySelector('[data-ac=status]'), submit = root.querySelector('[data-ac=submit]'), remain = root.querySelector('[data-ac=remaining]'),
      out = root.querySelector('[data-ac=result]'), grid = root.querySelector('[data-ac=brokers]'), viNote = root.querySelector('[data-ac=vinote]'), capWrap = root.querySelector('[data-ac=captcha]');
    var kind = 'forex', slug = B.forex[0].slug, phase = 'idle', gen = 0, ctrl = null, pollT = null, tickT = null, startedAt = 0, current = null, ts = null, tsWidget = null;
    // Preselect from the query string: the source's /{lang}/<broker>-checker redirects use ?san=<slug>; blog checker blocks use ?broker=<slug>.
    (function () {
      var q; try { q = new URLSearchParams(location.search); } catch (e) { return; }
      var want = (q.get('san') || q.get('broker') || '').toLowerCase(); if (!want) return;
      ['forex', 'crypto'].forEach(function (k) { (B[k] || []).forEach(function (b) { if (b.slug === want) { kind = k; slug = b.slug; } }); });
    })();
    var live = /(^|\.)backcom\.io$/.test(location.hostname);
    function broker() { return (B[kind].filter(function (b) { return b.slug === slug; })[0]) || B[kind][0]; }
    function fieldFor(b) {
      var p = { broker: b.name }, num = { type: 'text', mode: 'numeric', ac: 'off' };
      switch (b.input) {
        case 'email': return { label: fill(t.form.labelEmail, p), hint: b.slug === 'exness' ? t.form.hintExness : t.form.hintVantage, ph: t.form.phEmail, type: 'email', mode: 'email', ac: 'email', max: 254 };
        case 'xm': return { label: t.form.labelXm, hint: t.form.hintXm, ph: t.form.phAccount, type: num.type, mode: num.mode, ac: num.ac, max: 16 };
        case 'hfm': return { label: t.form.labelHfm, hint: t.form.hintHfm, ph: t.form.phAccount, type: num.type, mode: num.mode, ac: num.ac, max: 16 };
        case 'uid': return { label: fill(t.form.labelUid, p), hint: fill(t.form.hintUid, p), ph: t.form.phUid, type: num.type, mode: num.mode, ac: num.ac, max: 24 };
        default: return { label: fill(t.form.labelManual, p), hint: fill(t.form.hintManual, p), ph: b.kind === 'crypto' ? t.form.phUid : t.form.phEmail, type: 'text', mode: 'text', ac: 'off', max: 254 };
      }
    }
    function invalidKey(b) { return b.input === 'hfm' ? 'invalidWallet' : b.input === 'uid' || (b.input === 'manual' && b.kind === 'crypto') ? 'invalidUid' : 'invalidAccount'; }
    function validate(b, v) {
      if (v.length > 254) return b.input === 'email' || v.indexOf('@') >= 0 ? 'invalidEmail' : invalidKey(b);
      switch (b.input) {
        case 'email': return RE_EMAIL.test(v) ? null : 'invalidEmail';
        case 'xm': return RE_ACC.test(v) ? null : 'invalidAccount';
        case 'hfm': return RE_WAL.test(v) ? null : 'invalidWallet';
        case 'uid': return RE_UID.test(v) ? null : 'invalidUid';
        default: if (v.indexOf('@') >= 0) return RE_EMAIL.test(v) ? null : 'invalidEmail'; return (b.kind === 'crypto' ? RE_UID : RE_ACC).test(v) ? null : invalidKey(b);
      }
    }
    function stopAll() { gen++; if (ctrl) ctrl.abort(); ctrl = null; clearTimeout(pollT); clearInterval(tickT); pollT = null; tickT = null; }
    function resetResult() { stopAll(); phase = 'idle'; current = null; out.innerHTML = ''; out.className = 'ac-out'; setStatus(null); paintSubmit(); }
    function setStatus(k) { status.className = k ? '' : 'tl-sr'; status.innerHTML = k ? '<p class="ac-warnbox"></p>' : ''; if (k) status.firstChild.textContent = t.errors[k]; }
    function setError(k) {
      if (k) { err.hidden = false; hint.hidden = true; err.textContent = t.errors[k]; input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', 'ac-hint ac-error'); }
      else { err.hidden = true; hint.hidden = false; err.textContent = ''; input.removeAttribute('aria-invalid'); input.setAttribute('aria-describedby', 'ac-hint'); }
    }
    function paintSubmit() {
      var b = broker(), busy = phase === 'checking';
      submit.disabled = busy;
      submit.innerHTML = (busy ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true" class="ac-spin"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-opacity="0.25" stroke-width="2.5"/><path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>'
        : svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', 2.2, 18)) + '<span>' + esc(busy ? t.form.checking : b.mode === 'manual' ? t.form.submitManual : t.form.submit) + '</span>';
      form.setAttribute('aria-busy', String(busy));
    }
    function paintForm() {
      root.querySelectorAll('[data-kind]').forEach(function (x) { x.setAttribute('aria-pressed', String(x.dataset.kind === kind)); });
      grid.innerHTML = B[kind].map(function (b) {
        var on = b.slug === broker().slug;
        return '<button type="button" class="ac-broker' + (on ? ' is-on' : '') + '" data-broker="' + b.slug + '" aria-pressed="' + on + '"><img src="/assets/img/tools/brokers/' + b.slug + '.webp" alt="" width="36" height="36" loading="lazy" decoding="async">' +
          '<span class="ac-broker-t"><span class="ac-broker-n">' + esc(b.name) + '</span><span class="ac-broker-m"><span class="ac-dot' + (b.mode === 'auto' ? ' is-auto' : '') + '" aria-hidden="true"></span><span>' + esc(b.mode === 'auto' ? t.form.tagAuto : t.form.tagManual) + '</span></span></span>' +
          (on ? '<span aria-hidden="true" class="ac-tick">' + IC.check(12) + '</span>' : '') + '</button>';
      }).join('');
      if (viNote) viNote.hidden = !(L === 'vi' && kind === 'crypto' && t.form.viCryptoNote);
      var f = fieldFor(broker());
      lab.textContent = f.label; input.type = f.type; input.inputMode = f.mode; input.autocomplete = f.ac; input.maxLength = f.max; input.placeholder = f.ph;
      hint.firstChild.textContent = f.hint + ' ';
      paintSubmit();
    }
    function pick(b) {
      if (b.slug === slug && b.kind === kind) return;
      var sameInput = broker().input === b.input;
      resetResult(); kind = b.kind; slug = b.slug; setError(null);
      if (!sameInput) input.value = '';
      paintForm();
    }
    function fmtChecked(iso) {
      if (!iso) return '';
      var d = new Date(iso); if (isNaN(d.getTime())) return '';
      return new Intl.DateTimeFormat(L, { hour: '2-digit', minute: '2-digit' }).format(d) + ' · ' + new Intl.DateTimeFormat(L, { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
    }
    function waitText(sec) {
      var u = function (n, unit) { try { return new Intl.NumberFormat(L, { style: 'unit', unit: unit, unitDisplay: 'long' }).format(n); } catch (e) { return n + ' ' + unit; } };
      var s = Math.max(60, Math.ceil(sec));
      if (s < 3600) return u(Math.ceil(s / 60), 'minute');
      var h = Math.floor(s / 3600), m = Math.ceil(s % 3600 / 60); if (m === 60) { h++; m = 0; }
      return m > 0 ? u(h, 'hour') + ' ' + u(m, 'minute') : u(h, 'hour');
    }
    function support() { return L === 'vi' ? [{ ch: 'telegram', href: '/vi/go/telegram', nt: true }, { ch: 'zalo', href: '/vi/go/zalo', nt: true }] : [{ ch: 'whatsapp', href: '/' + L + '/go/whatsapp', nt: true }, { ch: 'email', href: 'mailto:' + 'backcomtrader.vn@gmail.com'.replace('@', '%40'), nt: false }]; }
    function appUrl(p) { return 'https://app.backcom.io' + (L === 'vi' ? '/vi' : '') + '/' + p; }
    function brokerLink(b, which) {
      if (L === 'vi' && b.kind === 'crypto') return null;
      var base = '/' + L + '/' + (b.kind === 'crypto' ? 'exchange' : 'broker') + '/' + b.slug;
      return base + '#' + (L === 'vi' ? { existing: 'da-co-tai-khoan', join: 'huong-dan' } : { existing: 'existing-account', join: 'how-to' })[which];
    }
    function supportAction(s, primary) {
      var name = s.ch === 'telegram' ? 'Telegram' : s.ch === 'zalo' ? 'Zalo' : s.ch === 'whatsapp' ? 'WhatsApp' : t.result.labelEmail;
      return { kind: 'link', href: s.href, nt: s.nt, channel: s.ch, track: 'account_check_support', icon: s.ch === 'email' ? IC.mail() : IC.chat(), label: primary ? esc(t.result.cta.support) + '<span class="ac-sub">· ' + esc(name) + '</span>' : esc(name) };
    }
    function actions(b, r) {
      var sp = support(), c = t.result.cta, another = { kind: 'button', act: 'another', label: esc(c.another), icon: IC.again() };
      switch (r.state) {
        case 'da-ve': return [{ kind: 'link', href: appUrl('register'), nt: true, track: 'account_check_app', label: esc(c.trackApp), icon: IC.arrow() }, { kind: 'link', href: appUrl('login'), nt: true, track: 'account_check_login', label: esc(c.login) }];
        case 'chua-ve': {
          var reg = L === 'vi' && b.kind === 'crypto' ? null : brokerLink(b, 'join'), gd = b.kind === 'forex' ? brokerLink(b, 'existing') : null, a = [];
          if (reg) a.push({ kind: 'link', href: reg, nt: false, track: 'account_check_register', label: esc(fill(c.register, { broker: b.name })), icon: IC.arrow() });
          if (gd) a.push({ kind: 'link', href: gd, nt: false, track: 'account_check_guide', label: esc(c.guide) });
          if (b.kind === 'crypto') a.push(supportAction(sp[0], true));
          if (a.length < 2) a.push(another);
          return a;
        }
        case 'dong-bo': return [{ kind: 'button', act: 'stop', label: esc(c.stop), icon: IC.stop() }];
        case 'chua-kiem': return [supportAction(sp[0], true), supportAction(sp[1], false)];
        case 'het-luot': return [supportAction(sp[0], true), { kind: 'link', href: appUrl('login'), nt: true, track: 'account_check_open_app', label: esc(c.openApp) }];
      }
      return [];
    }
    function track(id, b, state, ch) { return ' data-track="cta_click" data-track-id="' + id + '" data-track-broker="' + b.slug + '" data-track-state="' + state + '"' + (ch ? ' data-track-channel="' + ch + '"' : ''); }
    function renderResult() {
      if (!current) { out.innerHTML = ''; return; }
      var b = current.broker, r = current.data, p = { broker: b.name };
      var text = r.state === 'chua-ve' && r.reason === 'left_ib' ? t.result.textLeftIb : r.state === 'chua-kiem' && r.reason === 'busy' ? fill(t.result.textBusy, p)
        : r.state === 'het-luot' ? fill(t.result.text['het-luot'], { max: r.limit || 5, wait: waitText(r.waitSec || 86400) }) : fill(t.result.text[r.state], p);
      var labelKey = { email: 'labelEmail', xm: 'labelAccount', hfm: 'labelWallet', uid: 'labelUid', manual: 'labelInfo' }[b.input];
      var src = r.state === 'da-ve' || r.state === 'chua-ve' ? fill(t.result.sourceLive, p) : r.state === 'dong-bo' ? fill(t.result.sourceChecking, p) : t.result.sourceManual;
      var acts = actions(b, r), hasAnother = acts.some(function (a) { return a.act === 'another'; });
      var ways = b.kind === 'crypto' ? t.result.waysCrypto : b.slug === 'exness' ? t.result.waysExness : t.result.waysForex;
      var waited = r.state === 'dong-bo' ? Math.floor((Date.now() - startedAt) / 1e3) : 0, pct = Math.min(100, Math.max(4, Math.round(waited / 360 * 100)));
      var sp = support()[0];
      var h = '<section aria-labelledby="ac-result-title" data-state="' + r.state + '" class="ac-res ac-res--' + r.state + '"><div class="ac-res-top"><span class="ac-res-logo"><img src="/assets/img/tools/brokers/' + b.slug + '.webp" alt="" width="56" height="56" decoding="async"><span aria-hidden="true" class="ac-res-ico">' + STATE_ICON[r.state](14) + '</span></span>' +
        '<div class="ac-res-txt"><p class="ac-res-eyebrow">' + esc(t.result.eyebrow[r.state]) + '</p><h2 id="ac-result-title">' + esc(fill(t.result.title[r.state], p)) + '</h2><p class="ac-res-p">' + esc(text) + '</p></div></div>';
      if (r.state !== 'het-luot') {
        h += '<dl class="ac-dl">' + [[t.result.labelBroker, esc(b.name), ''], [t.result[labelKey], esc(r.masked || '•••'), ' is-mono'], [t.result.labelSource, esc(src), ' is-soft'], [t.result.labelCheckedAt, '<span class="ac-tab">' + esc(fmtChecked(r.checkedAt) || '—') + '</span>', ' is-soft']]
          .map(function (x) { return '<div><dt>' + esc(x[0]) + '</dt><dd class="' + x[2].trim() + '">' + x[1] + '</dd></div>'; }).join('') + '</dl>';
      }
      if (r.state === 'chua-ve') {
        h += '<div class="ac-guide"><h3>' + esc(t.result.guideTitle) + '</h3><ol>' + ways.map(function (w, i) { return '<li><span aria-hidden="true">' + (i + 1) + '</span><p><b>' + esc(w.title) + '</b> — ' + esc(fill(w.text, p)) + '</p></li>'; }).join('') + '</ol>' +
          (r.reason !== 'left_ib' ? '<p class="ac-tip">' + IC.clock(14) + '<span>' + esc(t.result.delayTip) + '</span></p>' : '') + '</div>';
      }
      if (r.state === 'dong-bo') h += '<div class="ac-prog"><div role="progressbar" aria-valuemin="0" aria-valuemax="360" aria-valuenow="' + Math.min(360, waited) + '" class="ac-bar"><div style="width:' + pct + '%"></div></div><p>' + esc(fill(t.result.syncProgress, { s: waited })) + '</p></div>';
      if (acts.length) h += '<div class="ac-acts">' + acts.map(function (a, i) {
        var cls = i === 0 && r.state !== 'dong-bo' ? 'tl-cta ac-act ac-act--pri' : 'ac-act ac-act--sec';
        if (a.kind === 'button') return '<button type="button" class="' + cls + '" data-act="' + a.act + '">' + a.icon + '<span>' + a.label + '</span></button>';
        return '<a href="' + esc(a.href) + '"' + (a.nt ? ' target="_blank" rel="noopener"' : '') + track(a.track, b, r.state, a.channel) + ' class="' + cls + '">' + (a.channel ? a.icon : '') + '<span class="ac-act-l">' + a.label + '</span>' + (a.channel ? '' : (a.icon || '')) + '</a>';
      }).join('') + '</div>';
      var showSupport = r.state === 'chua-ve' && b.kind === 'forex', showAnother = !hasAnother && r.state !== 'dong-bo';
      if (showSupport || showAnother) h += '<div class="ac-foot">' + (showSupport ? '<a href="' + sp.href + '" target="_blank" rel="noopener"' + track('account_check_support', b, r.state, sp.ch) + ' class="ac-link">' + IC.chat() + esc(t.result.cta.support) + '</a>' : '') +
        (showAnother ? '<button type="button" class="ac-link ac-link--muted" data-act="another">' + IC.again() + esc(t.result.cta.another) + '</button>' : '') + '</div>';
      out.className = 'ac-out is-on';
      out.innerHTML = h + '</section>';
    }
    function scrollToResult() { requestAnimationFrame(function () { var rm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; out.scrollIntoView({ block: 'nearest', behavior: rm ? 'auto' : 'smooth' }); }); }
    function handle(b, value, res, g) {
      if (g !== gen) return;
      if (!res.ok && res.error === 'offline') { stopAll(); phase = 'idle'; current = { broker: b, data: { state: 'chua-kiem', masked: maskLocal(value), checkedAt: new Date().toISOString(), reason: 'upstream_error', remaining: null, limit: null, pollToken: null, retryAfterSec: null, waitSec: null } }; paintSubmit(); renderResult(); return; }
      if (!res.ok) { stopAll(); phase = 'idle'; paintSubmit(); if (FIELD_ERR[res.error]) { setError(res.error); input.focus(); } else setStatus(res.error); return; }
      var r = res.result;
      if (r.remaining !== null && r.limit !== null && r.limit > 0) { remain.hidden = false; remain.textContent = fill(t.form.remaining, { n: r.remaining, max: r.limit }); }
      current = { broker: b, data: r };
      if (r.state === 'dong-bo' && r.pollToken) {
        phase = 'syncing'; paintSubmit();
        if (!tickT) { startedAt = Date.now(); tickT = setInterval(renderResult, 1000); }
        renderResult(); schedulePoll(b, value, r, g); return;
      }
      stopAll(); phase = 'idle'; paintSubmit(); renderResult();
    }
    function schedulePoll(b, value, r, g) {
      clearTimeout(pollT);
      pollT = setTimeout(function () {
        pollT = null;
        if (g !== gen) return;
        if (Date.now() - startedAt >= 36e4) { stopAll(); phase = 'idle'; current = { broker: b, data: upstream(r) }; paintSubmit(); renderResult(); return; }
        ctrl = new AbortController();
        post({ broker: b.api, value: value, pollToken: r.pollToken || '', locale: L }, ctrl.signal).then(function (res) {
          if (!res || g !== gen) return;
          if (!res.ok && res.error === 'network') return schedulePoll(b, value, r, g);
          if (!res.ok) { stopAll(); phase = 'idle'; current = { broker: b, data: upstream(r) }; paintSubmit(); renderResult(); return; }
          handle(b, value, res, g);
        });
      }, (r.retryAfterSec || 10) * 1e3);
    }
    // Cloudflare Turnstile (only renders on backcom.io, where the site key is valid)
    function ensureTurnstile() {
      if (!live || ts) return;
      ts = new Promise(function (resolve, reject) {
        if (window.turnstile) return resolve(window.turnstile);
        var s = document.createElement('script'); s.src = TS_SRC; s.async = true;
        s.onload = function () { window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile-missing')); };
        s.onerror = function () { ts = null; reject(new Error('turnstile-load')); };
        document.head.appendChild(s);
      }).then(function (T) {
        var pending = null;
        tsWidget = T.render(capWrap, { sitekey: SITEKEY, action: 'account_check', theme: document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark', language: L, size: 'flexible', appearance: 'interaction-only', execution: 'execute',
          callback: function (tok) { if (pending) { pending.res(tok); pending = null; } }, 'error-callback': function () { if (pending) { pending.rej(new Error('turnstile-error')); pending = null; } return true; },
          'before-interactive-callback': function () { capWrap.classList.add('is-on'); } });
        return { T: T, token: function () { return new Promise(function (res, rej) { pending = { res: res, rej: rej }; setTimeout(function () { if (pending) { pending.rej(new Error('wait')); pending = null; } }, 9e4); T.reset(tsWidget); T.execute(tsWidget); }); } };
      });
      ts.catch(function () {});
    }
    form.addEventListener('focusin', ensureTurnstile);
    form.addEventListener('pointerdown', ensureTurnstile);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var b = broker();
      if (phase === 'checking') return;
      var raw = input.value.trim(), v = raw.indexOf('@') >= 0 || b.input === 'email' ? raw : raw.replace(/[\s-]+/g, '');
      var bad = validate(b, v);
      if (bad) { setError(bad); input.focus(); return; }
      resetResult(); setError(null);
      if (b.mode === 'manual') {
        current = { broker: b, data: { state: 'chua-kiem', masked: maskLocal(v), checkedAt: new Date().toISOString(), reason: 'no_api', remaining: null, limit: null, pollToken: null, retryAfterSec: null, waitSec: null } };
        renderResult(); scrollToResult(); return;
      }
      var g = gen; phase = 'checking'; paintSubmit(); ensureTurnstile();
      var tokenP = ts ? ts.then(function (x) { return x.token(); }) : Promise.resolve('');
      tokenP.then(function (tok) {
        if (g !== gen) return;
        ctrl = new AbortController();
        var payload = { broker: b.api, value: v, locale: L }; if (tok) payload.captchaToken = tok;
        return post(payload, ctrl.signal).then(function (res) { if (res && g === gen) { handle(b, v, res, g); if (res.ok) scrollToResult(); } });
      }, function () { if (g !== gen) return; phase = 'idle'; paintSubmit(); setStatus('captcha'); });
    });
    input.addEventListener('input', function () { if (!err.hidden) setError(null); });
    root.addEventListener('click', function (e) {
      var k = e.target.closest('[data-kind]');
      if (k && k.dataset.kind !== kind) { var b0 = B[k.dataset.kind][0]; if (b0) pick(b0); return; }
      var br = e.target.closest('[data-broker]');
      if (br) { pick(B[kind].filter(function (x) { return x.slug === br.dataset.broker; })[0]); return; }
      var a = e.target.closest('[data-act]');
      if (a) { if (a.dataset.act === 'another') { resetResult(); input.value = ''; setError(null); input.focus(); } else if (a.dataset.act === 'stop') { resetResult(); input.focus(); } }
    });
    paintForm();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
