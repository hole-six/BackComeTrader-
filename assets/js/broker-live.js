/* Live broker data (owner request 2026-12-02: "Admin must be able to edit these numbers and what is displayed").
 *
 * The pages are built with the values from src/data/brokers.json. This loader fetches GET /api/public/brokers once per
 * page (sessionStorage cache, 5 minutes) and, when it answers, swaps the admin-edited values into the SAME markup (text
 * and attributes only, never new boxes, so nothing shifts). When the API fails or is slow, the static values stay.
 *
 * Targets:
 *   - home Rebate Terminal ([data-terminal]): logo, name, the "% hoa hồng IB · Hàng ngày" line and the account-type
 *     options (data-per). It then fires 'brokers:live' on the terminal, and assets/js/pages/home-v3.js re-runs the
 *     lots × $/lot maths with the live per-lot values (badge, month, year, estimate, CTA text).
 *   - data-bl="<slug>" scopes with data-bl-f fields (home slip / plans / final picks / ticker, broker hub cards, header
 *     ticker, drawer quick grid, footer IB chips): per ($/lot of the default account type, only the number changes),
 *     tier (default account type [· note]), ib (n%), pay (cadence [· time]), name, logo.
 *   - broker hub matrix rows (li.bkh-row): gold $/lot + account type, IB %, payout; broker detail pages: the XAUUSD row of
 *     the rebate table (per account type) and the fact grid (.bk-facts).
 *   - everywhere: partner / IB codes and signup / IB links that an admin replaced ("replaces" in the API answer) are
 *     swapped by value: copy chips (data-copy, data-copy-code, data-code, aria-label, title), visible text and hrefs
 *     (also the site's /{lang}/go/<broker> pages once the signup link changed).
 * Brokers missing from the answer (inactive) keep their static values. A MutationObserver re-applies after page scripts
 * re-render (the hub table sorts / filters); every write is skipped when the value is already right, so it settles.
 * API: window.BCBrokers = { ready: Promise<list|null>, list, apply() }; document gets the same 'brokers:live' event. */
(function () {
  'use strict';
  var d = document, w = window;
  if (w.BCBrokers) return;
  var KEY = 'bc_brokers_live_v1', TTL = 5 * 60 * 1000, API = '/api/public/brokers';
  var lang = /^vi/i.test(d.documentElement.getAttribute('lang') || 'vi') ? 'vi' : 'en'; // every language but Vietnamese reads the English fields
  var $$ = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };
  var BL = { list: null, ready: null, apply: function () { if (BL.list) apply(BL.list); } };
  w.BCBrokers = BL;

  // ------------------------------------------------------------------------------------------------ data
  function valid(list) {
    return Array.isArray(list) ? list.filter(function (b) { return b && typeof b.slug === 'string' && b.slug && Array.isArray(b.account_types); }) : null;
  }
  // a failed read is remembered for 1 minute, so a visitor browsing while the API is down does not retry on every page
  function cached() {
    try {
      var o = JSON.parse(sessionStorage.getItem(KEY) || 'null');
      if (o && o.fail && Date.now() - o.at < 60000) return 'fail';
      if (o && !o.fail && Date.now() - o.at < TTL) return valid(o.list);
    } catch (e) { /* storage blocked */ }
    return null;
  }
  function store(list) { try { sessionStorage.setItem(KEY, JSON.stringify(list ? { at: Date.now(), list: list } : { at: Date.now(), fail: true })); } catch (e) { /* storage blocked */ } }
  function fetchList() {
    if (!w.fetch) return Promise.resolve(null);
    var ctl = w.AbortController ? new AbortController() : null, t = setTimeout(function () { if (ctl) ctl.abort(); }, 6000);
    return fetch(API, { credentials: 'same-origin', headers: { Accept: 'application/json' }, signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { clearTimeout(t); var l = valid(j && j.success && j.data && j.data.brokers); l = l && l.length ? l : null; store(l); return l; })
      .catch(function () { clearTimeout(t); store(null); return null; });
  }

  // ------------------------------------------------------------------------------------------------ helpers
  var L = function (vi, en) { return lang === 'en' && en ? en : vi; };
  var defType = function (b) { var t = b.account_types; for (var i = 0; i < t.length; i++) if (t[i].default) return t[i]; return t[0] || null; };
  var typeName = function (t) { return L(t.name, t.name_en); };
  var typeNote = function (t) { return L(t.note, t.note_en) || ''; };
  var num = function (v) { return String(Math.round(Number(v) * 10000) / 10000); };
  var norm = function (s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); };
  function bySlug(list) { var o = {}; list.forEach(function (b) { o[b.slug] = b; }); return o; }
  function findByName(list, name) {
    var n = norm(name); if (!n) return null;
    for (var i = 0; i < list.length; i++) { var s = norm(list[i].slug); if (n === s || n.indexOf(s) === 0 || s.indexOf(n) === 0) return list[i]; }
    return null;
  }
  /** number formatted like the one it replaces ("$18.00" keeps two decimals, "$7.96" / "18" print the plain value) */
  function fmtLike(old, v, el) {
    var n = Math.round(Number(v) * 10000) / 10000, two = /\.\d\d$/.test(old) && (/\.00$/.test(old) || (el && el.tagName === 'TD'));
    return two && Math.abs(n * 100 - Math.round(n * 100)) < 1e-9 ? n.toFixed(2) : String(n);
  }
  function textNodes(el) {
    var out = [], tw = d.createTreeWalker(el, NodeFilter.SHOW_TEXT, null), n;
    while ((n = tw.nextNode())) out.push(n);
    return out;
  }
  /** replace the first match of re in the element's text nodes (children elements are kept) */
  function replaceIn(el, re, fn) {
    var ns = textNodes(el);
    for (var i = 0; i < ns.length; i++) {
      var m = re.exec(ns[i].nodeValue);
      if (!m) continue;
      var next = ns[i].nodeValue.slice(0, m.index) + fn(m) + ns[i].nodeValue.slice(m.index + m[0].length);
      if (next !== ns[i].nodeValue) ns[i].nodeValue = next;
      return true;
    }
    return false;
  }
  var NUM = /\d[\d,]*(?:\.\d+)?/;
  function setNum(el, v) { if (v == null || !isFinite(v)) return; replaceIn(el, NUM, function (m) { return fmtLike(m[0], v, el); }); }
  function setPct(el, v) { if (v == null || !isFinite(v)) return; replaceIn(el, /\d+(?:[.,]\d+)?(?=\s?%)/, function () { return num(v); }); }
  /** plain-text elements only (an element with child elements keeps its markup) */
  function setText(el, s) { if (s == null || s === '' || el.children.length) return; if (el.textContent !== s) el.textContent = s; }
  function setAttr(el, a, v) { if (v != null && el.getAttribute(a) !== v) el.setAttribute(a, v); }
  var CAD_VI = { daily: ['Hằng ngày', 'Hàng ngày'], weekly: ['Hằng tuần', 'Hàng tuần'], monthly: ['Hằng tháng', 'Hàng tháng'] };
  /** cadence label of a language that is not Vietnamese: BC.t (English text inline, other languages from src/data/<code>/ui-brokers-js.json) */
  function cadNative(c) {
    var BC = w.BC; if (!BC || !BC.t) return null;
    return c === 'daily' ? BC.t('brokers.cad.daily', 'Hằng ngày', 'Daily') : c === 'weekly' ? BC.t('brokers.cad.weekly', 'Hằng tuần', 'Weekly') : c === 'monthly' ? BC.t('brokers.cad.monthly', 'Hằng tháng', 'Monthly') : null;
  }
  /** cadence label in the wording the slot already uses ("Hằng ngày" vs "Hàng ngày") */
  function cadLabel(c, old) {
    old = String(old || '').trim();
    if (lang !== 'vi') { var n = cadNative(c); return n == null ? old : n; }
    var v = CAD_VI[c];
    if (!v) return old;
    if (v.indexOf(old) >= 0) return old;
    return /^Hàng/.test(old) ? v[1] : v[0];
  }
  function tierText(b, old) {
    var t = defType(b); if (!t) return null;
    var note = typeNote(t);
    return typeName(t) + (note && String(old).indexOf(' · ') >= 0 ? ' · ' + note : '');
  }
  function payText(b, old) {
    var parts = String(old || '').split(' · ');
    if (b.payout_cadence) parts[0] = cadLabel(b.payout_cadence, parts[0]);
    var time = L(b.payout_time, b.payout_time_en);
    if (parts.length > 1 && time) parts[1] = time;
    return parts.join(' · ');
  }

  // ------------------------------------------------------------------------------------------------ data-bl scopes
  function field(el, f, b) {
    switch (f) {
      case 'per': setNum(el, b.per_lot_usd); break;
      case 'ib': setPct(el, b.ib_share_pct); break;
      case 'tier': setText(el, tierText(b, el.textContent)); if (el.hasAttribute('title')) setAttr(el, 'title', el.textContent); break;
      case 'pay': setText(el, payText(b, el.textContent)); break;
      case 'name': setText(el, b.name); break;
      case 'logo': if (b.logo && el.tagName === 'IMG') setAttr(el, 'src', b.logo); break;
      case 'code': setText(el, b.partner_code); break;
      case 'signup': if (b.signup_url) setAttr(el, 'href', b.signup_url); break;
      default:
    }
  }
  function scopes(by) {
    $$('[data-bl]').forEach(function (sc) {
      var b = by[sc.getAttribute('data-bl')]; if (!b) return;
      var els = (sc.hasAttribute('data-bl-f') ? [sc] : []).concat($$('[data-bl-f]', sc).filter(function (el) { return el.closest('[data-bl]') === sc; }));
      els.forEach(function (el) { field(el, el.getAttribute('data-bl-f'), b); });
      highlight(sc, b);
    });
  }
  function highlight(el, b) { if (b.highlight) { if (!el.hasAttribute('data-bl-hl')) el.setAttribute('data-bl-hl', ''); } else if (el.hasAttribute('data-bl-hl')) el.removeAttribute('data-bl-hl'); }

  // ------------------------------------------------------------------------------------------------ home terminal
  function optSig(sel) {
    return Array.prototype.map.call(sel.options, function (o) { return o.value + ':' + o.getAttribute('data-per') + ':' + o.textContent + ':' + (o.defaultSelected ? 1 : 0); }).join('|');
  }
  function terminal(list) {
    $$('[data-terminal]').forEach(function (root) {
      var cfg; try { cfg = JSON.parse(root.getAttribute('data-terminal')); } catch (e) { return; }
      var changed = false;
      $$('[data-calc-card]', root).forEach(function (card, i) {
        var b = findByName(list, cfg.brokers && cfg.brokers[i] && cfg.brokers[i].name); if (!b) return;
        var nm = card.querySelector('.bct-name'); if (nm && b.name && nm.textContent !== b.name) { nm.textContent = b.name; changed = true; }
        var img = card.querySelector('.bct-logo img'); if (img && b.logo) setAttr(img, 'src', b.logo);
        var meta = card.querySelector('.bct-meta');
        if (meta) {
          var m = /^(\s*)(\d+(?:[.,]\d+)?)%(.*?)(?: · (.*))?$/.exec(meta.textContent);
          if (m) {
            var pct = b.ib_share_pct != null ? num(b.ib_share_pct) : m[2];
            var cad = m[4] != null ? (b.payout_cadence ? cadLabel(b.payout_cadence, m[4]) : m[4]) : null;
            setText(meta, m[1] + pct + '%' + m[3] + (cad != null ? ' · ' + cad : ''));
          }
        }
        var sel = card.querySelector('select[data-acct]');
        if (sel && b.account_types.length) {
          var dt = defType(b);
          var want = b.account_types.map(function (t) { return t.key + ':' + num(t.per_lot_usd) + ':' + typeName(t) + ' · $' + num(t.per_lot_usd) + ':' + (t === dt ? 1 : 0); }).join('|');
          if (optSig(sel) !== want) {
            // keep a type the visitor picked on purpose; otherwise select the (new) default
            var cur = sel.options[sel.selectedIndex], picked = cur && !cur.defaultSelected ? cur.value : null;
            while (sel.options.length) sel.remove(0);
            b.account_types.forEach(function (t) {
              var o = d.createElement('option');
              o.value = t.key; o.setAttribute('data-per', num(t.per_lot_usd)); o.textContent = typeName(t) + ' · $' + num(t.per_lot_usd);
              if (t === dt) o.defaultSelected = true;
              sel.appendChild(o);
            });
            var keep = picked && b.account_types.some(function (t) { return t.key === picked; });
            sel.value = keep ? picked : (dt ? dt.key : sel.options[0].value);
            changed = true;
          }
        }
        highlight(card, b);
      });
      if (changed) root.dispatchEvent(new CustomEvent('brokers:live', { bubbles: true, detail: { brokers: list } }));
    });
  }

  // ------------------------------------------------------------------------------------------------ broker pages
  function hubRows(by) {
    $$('li.bkh-row').forEach(function (row) {
      var a = row.querySelector('[data-a="name"] a[href*="/broker/"]'); if (!a) return;
      var b = by[(a.getAttribute('href').match(/\/broker\/([\w-]+)/) || [])[1]]; if (!b) return;
      var g = row.querySelectorAll('[data-a="gold"] p');
      if (g[0]) setNum(g[0], b.per_lot_usd);
      if (g[1]) { setText(g[1], tierText(b, g[1].textContent)); if (g[1].hasAttribute('title')) setAttr(g[1], 'title', g[1].textContent); }
      var ib = row.querySelector('[data-a="ib"] p'); if (ib) setPct(ib, b.ib_share_pct);
      var pay = row.querySelectorAll('[data-a="pay"] p');
      if (pay[0] && b.payout_cadence) setText(pay[0], cadLabel(b.payout_cadence, pay[0].textContent));
      if (pay[1]) setText(pay[1], L(b.payout_time, b.payout_time_en));
    });
  }
  var FACT = { gold: ['Hoàn vàng', 'Gold rebate'], ib: ['% IB', 'IB share'], pay: ['Lịch trả', 'Payout'] };
  function detail(by) {
    var m = location.pathname.match(/^\/(?:vi|en)\/broker\/([\w-]+)\/?$/); if (!m || !by[m[1]]) return;
    var b = by[m[1]];
    // rebate table: the gold row, one cell per account type (td[data-label] = the account type's name)
    $$('tr').forEach(function (tr) {
      var th = tr.querySelector('th'); if (!th || th.textContent.indexOf('XAUUSD') < 0) return;
      $$('td[data-label]', tr).forEach(function (td) {
        var lb = td.getAttribute('data-label');
        for (var i = 0; i < b.account_types.length; i++) { var t = b.account_types[i]; if (lb === t.name || lb === t.name_en) { setNum(td, t.per_lot_usd); break; } }
      });
    });
    // hero fact grid
    $$('.bk-facts li').forEach(function (li) {
      var k = li.querySelector('span > span'), v = li.querySelector('b'), sub = li.querySelector('.bk-fact-sub'); if (!k || !v) return;
      var label = k.textContent.trim();
      if (FACT.gold.indexOf(label) >= 0) { setNum(v, b.per_lot_usd); if (sub) setText(sub, tierText(b, sub.textContent)); }
      else if (FACT.ib.indexOf(label) >= 0) setPct(v, b.ib_share_pct);
      else if (FACT.pay.indexOf(label) >= 0) { if (b.payout_cadence) setText(v, cadLabel(b.payout_cadence, v.textContent)); if (sub) setText(sub, L(b.payout_time, b.payout_time_en)); }
    });
  }

  // ------------------------------------------------------------------------------------------------ codes + links by value
  var GENERIC = /^(standard|premium|classic|micro|cent|raw|zero|pro|vip|ecn|stp)$/i;
  function swaps(list) {
    var codes = {}, links = [];
    list.forEach(function (b) {
      var r = b.replaces || {};
      var addCodes = function (olds, to) { if (to) (olds || []).forEach(function (c) { if (c && c !== to && c.length >= 4 && !GENERIC.test(c)) codes[c] = to; }); };
      addCodes(r.codes, b.partner_code); addCodes(r.ib_codes, b.ib_code);
      var olds = (r.links || []).filter(function (x) { return x && x !== b.signup_url; });
      if (b.signup_url && olds.length) links.push({ to: b.signup_url, olds: olds, go: new RegExp('^/(?:vi|en)/go/' + b.slug + '/?(?:[?#].*)?$') });
      var ib = (r.ib_links || []).filter(function (x) { return x && x !== b.ib_url; });
      if (b.ib_url && ib.length) links.push({ to: b.ib_url, olds: ib, go: null });
    });
    return { codes: codes, keys: Object.keys(codes), links: links };
  }
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function byValue(sw) {
    if (sw.keys.length) {
      var re = new RegExp('(^|[^A-Za-z0-9_])(' + sw.keys.map(esc).join('|') + ')(?![A-Za-z0-9_])', 'g');
      var sub = function (s) { return s.replace(re, function (all, pre, c) { return pre + sw.codes[c]; }); };
      $$('[data-copy],[data-copy-code],[data-code],[data-track-code],[aria-label],[title]').forEach(function (el) {
        ['data-copy', 'data-copy-code', 'data-code', 'data-track-code'].forEach(function (a) { var v = el.getAttribute(a); if (v && sw.codes[v]) el.setAttribute(a, sw.codes[v]); });
        ['aria-label', 'title'].forEach(function (a) { var v = el.getAttribute(a); if (v) { var n = sub(v); if (n !== v) el.setAttribute(a, n); } });
      });
      textNodes(d.body).forEach(function (n) {
        var p = n.parentNode; if (!p || /^(SCRIPT|STYLE|TEXTAREA|NOSCRIPT)$/.test(p.nodeName)) return;
        var v = n.nodeValue, nv = sub(v); if (nv !== v) n.nodeValue = nv;
      });
    }
    if (sw.links.length) {
      $$('a[href]').forEach(function (a) {
        var h = a.getAttribute('href');
        for (var i = 0; i < sw.links.length; i++) {
          var s = sw.links[i]; if (h === s.to) return;
          var hit = (s.go && s.go.test(h)) || s.olds.some(function (o) { return h === o || h.indexOf(o + '?') === 0 || h.indexOf(o + '#') === 0; });
          if (hit) { a.setAttribute('href', s.to); return; }
        }
      });
    }
  }

  // ------------------------------------------------------------------------------------------------ apply + observe
  var busy = false;
  function apply(list) {
    if (busy) return; busy = true;
    try {
      var by = bySlug(list);
      terminal(list); scopes(by); hubRows(by); detail(by); byValue(swaps(list));
    } catch (e) { /* never break the page: the static values stay */ }
    busy = false;
  }
  var STYLE = '.bct-card[data-bl-hl],.h3-plan[data-bl-hl],.bkv-plan[data-bl-hl]{outline:2px solid rgba(240,185,11,.55);outline-offset:-2px}';
  function start(list) {
    BL.list = list;
    if (!d.getElementById('bl-style')) { var st = d.createElement('style'); st.id = 'bl-style'; st.textContent = STYLE; d.head.appendChild(st); }
    apply(list);
    d.dispatchEvent(new CustomEvent('brokers:live', { detail: { brokers: list } }));
    if (!w.MutationObserver) return;
    var t = 0;
    new MutationObserver(function (recs) {
      if (busy) return;
      // the terminal repaints its numbers every animation frame: those changes are ours to ignore
      for (var i = 0; i < recs.length; i++) {
        var n = recs[i].target; n = n.nodeType === 1 ? n : n.parentNode;
        if (n && n.closest && !n.closest('[data-terminal]')) { clearTimeout(t); t = setTimeout(function () { apply(list); }, 200); return; }
      }
    }).observe(d.body, { childList: true, subtree: true });
  }

  // a translated language gets its cadence words after /assets/i18n/<code>.json arrived
  if (w.BC && w.BC.i18n && w.BC.i18n.ready) w.BC.i18n.ready(function () { if (BL.list) apply(BL.list); });

  var hit = cached();
  BL.ready = new Promise(function (res) {
    var go = function () {
      if (hit === 'fail') { res(null); return; }
      if (hit) { start(hit); res(hit); return; }
      fetchList().then(function (l) { if (l) start(l); res(l); });
    };
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', go); else go();
  });
})();
