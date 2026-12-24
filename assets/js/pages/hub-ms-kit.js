/*
 * Market Structure shared UI kit (window.BCMs.kit): the settings panel, the modal and the colour ramps that the footprint,
 * heatmap, liquidation-map and Big Tape modules use, so every panel looks and behaves the same.
 * Loaded by assets/js/pages/hub-structure.js before the feature modules. Styles: .msk-* in assets/css/pages/hub-structure.css.
 */
(function (root, factory) {
  const kit = factory();
  if (typeof module === 'object' && module.exports) module.exports = kit;
  if (root && root.document) { root.BCMs = root.BCMs || {}; root.BCMs.kit = kit; }
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- colour ramps: stops [position 0..1, r, g, b]; ramp(name, t) → [r, g, b] ----------
  const RAMPS = {
    ember: [[0, 18, 24, 46], [0.25, 24, 74, 110], [0.5, 46, 125, 80], [0.72, 214, 150, 32], [0.88, 224, 72, 32], [1, 255, 244, 224]],
    viridis: [[0, 68, 1, 84], [0.25, 59, 82, 139], [0.5, 33, 145, 140], [0.75, 94, 201, 98], [1, 253, 231, 37]],
    deep: [[0, 8, 18, 48], [0.5, 28, 88, 190], [1, 190, 230, 255]],
    ocean: [[0, 6, 32, 40], [0.5, 14, 130, 140], [1, 200, 255, 240]],
    spectrum: [[0, 60, 40, 140], [0.25, 40, 130, 220], [0.5, 50, 190, 110], [0.75, 240, 200, 40], [1, 235, 60, 50]],
    gold: [[0, 40, 30, 10], [0.5, 170, 120, 20], [1, 255, 226, 130]],
    ink: [[0, 90, 90, 96], [1, 250, 250, 250]],
  };
  function ramp(name, t) {
    const st = RAMPS[name] || RAMPS.ember; t = clamp(+t || 0, 0, 1);
    let i = 1; while (i < st.length - 1 && t > st[i][0]) i++;
    const a = st[i - 1], b = st[i], f = clamp((t - a[0]) / ((b[0] - a[0]) || 1), 0, 1);
    return [1, 2, 3].map((k) => Math.round(a[k] + (b[k] - a[k]) * f));
  }
  /** Value at quantile q (0..1) of a numeric array (copied, not sorted in place). */
  function quantile(arr, q) { if (!arr.length) return 0; const s = Float64Array.from(arr).sort(); return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))]; }

  // ---------- settings panel ----------
  // rows: {type:'title', label} | {type:'seg', k, label, opts:[[value, label]…]} | {type:'toggle', k, label, tip?}
  //       | {type:'range', k, label, min, max, step, fmt?(v)} | {type:'num', k, label, min, max, step?, hint?} | {type:'note', text}
  // Two toggles in a row share one line. values: current settings; onChange(k, value) after every edit; onReset() → new values.
  // close() is also called on outside click and Escape. Only one panel is open at a time; clicking the same button closes it.
  let open = null;
  function rowHtml(r, v) {
    if (r.type === 'title') return `<h5 class="msk-t">${esc(r.label)}</h5>`;
    if (r.type === 'note') return `<p class="msk-note">${esc(r.text)}</p>`;
    if (r.type === 'seg') return `<div class="msk-row"><span>${esc(r.label)}</span><span class="msk-seg" role="group" aria-label="${esc(r.label)}">${r.opts.map(([o, l]) => `<button type="button" data-seg="${esc(r.k)}" data-v="${esc(o)}" aria-pressed="${String(v[r.k]) === String(o)}">${esc(l)}</button>`).join('')}</span></div>`;
    if (r.type === 'toggle') return `<label class="msk-tg"${r.tip ? ` title="${esc(r.tip)}"` : ''}><span>${esc(r.label)}</span><input type="checkbox" role="switch" data-tgk="${esc(r.k)}"${v[r.k] ? ' checked' : ''}><i aria-hidden="true"></i></label>`;
    if (r.type === 'range') return `<label class="msk-row"><span>${esc(r.label)}<small data-rv="${esc(r.k)}">${esc(r.fmt ? r.fmt(v[r.k]) : v[r.k])}</small></span><input type="range" data-rk="${esc(r.k)}" min="${r.min}" max="${r.max}" step="${r.step || 1}" value="${esc(v[r.k])}"></label>`;
    if (r.type === 'num') return `<label class="msk-row"><span>${esc(r.label)}<small>${esc(r.hint || r.min + ' – ' + r.max)}</small></span><input type="number" inputmode="decimal" data-nk="${esc(r.k)}" min="${r.min}" max="${r.max}" step="${r.step || 1}" value="${esc(v[r.k])}"></label>`;
    return '';
  }
  function panel(btn, o) {
    if (open) { const same = open.btn === btn; open.close(); if (same) return null; }
    const d = document, el = d.createElement('div'); el.className = 'msk-panel'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', o.title);
    const byK = {}; o.rows.forEach((r) => { if (r.k) byK[r.k] = r; });
    const paint = (v) => {
      let html = `<header><b>${esc(o.title)}</b><button type="button" data-x aria-label="${esc(o.closeLabel || 'Close')}">×</button></header><div class="msk-body">`;
      for (let i = 0; i < o.rows.length; i++) {
        const r = o.rows[i], n = o.rows[i + 1];
        if (r.type === 'toggle') { html += '<div class="msk-two">' + rowHtml(r, v) + (n && n.type === 'toggle' ? rowHtml(o.rows[++i], v) : '') + '</div>'; } else html += rowHtml(r, v);
      }
      el.innerHTML = html + '</div>' + (o.onReset ? `<footer><button type="button" data-reset>${esc(o.resetLabel || 'Reset')}</button></footer>` : '');
    };
    paint(o.values); (d.fullscreenElement || d.body).appendChild(el);
    const place = () => { const r = btn.getBoundingClientRect(); el.style.maxHeight = Math.max(200, innerHeight - Math.min(innerHeight - 220, r.bottom + 6) - 8) + 'px'; el.style.left = clamp(r.left, 8, Math.max(8, innerWidth - el.offsetWidth - 8)) + 'px'; el.style.top = Math.min(innerHeight - 220, r.bottom + 6) + 'px'; };
    place();
    const set = (k, v) => { o.values = Object.assign({}, o.values, { [k]: v }); o.onChange(k, v); };
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-x]')) return close(true);
      if (e.target.closest('[data-reset]')) { o.values = o.onReset() || o.values; paint(o.values); return; }
      const b = e.target.closest('[data-seg]'); if (!b) return; const r = byK[b.dataset.seg], opt = r.opts.find(([x]) => String(x) === b.dataset.v); if (!opt) return;
      el.querySelectorAll(`[data-seg="${b.dataset.seg}"]`).forEach((n) => n.setAttribute('aria-pressed', String(n === b))); set(r.k, opt[0]);
    });
    el.addEventListener('input', (e) => { const k = e.target.dataset.rk; if (!k) return; const v = +e.target.value, r = byK[k], s = el.querySelector(`[data-rv="${k}"]`); if (s) s.textContent = r.fmt ? r.fmt(v) : v; set(k, v); });
    el.addEventListener('change', (e) => {
      const t = e.target; if (t.dataset.tgk) return set(t.dataset.tgk, t.checked);
      if (t.dataset.nk) { const r = byK[t.dataset.nk]; let v = parseFloat(t.value); if (!isFinite(v)) v = o.values[r.k]; v = clamp(v, r.min, r.max); t.value = v; set(r.k, v); }
    });
    const out = (e) => { if (!el.contains(e.target) && !btn.contains(e.target)) close(); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(true); } };
    d.addEventListener('pointerdown', out, true); d.addEventListener('keydown', key, true); addEventListener('resize', place);
    function close(focus) { if (!open || open.el !== el) return; open = null; el.remove(); d.removeEventListener('pointerdown', out, true); d.removeEventListener('keydown', key, true); removeEventListener('resize', place); if (focus === true && btn.isConnected) btn.focus(); if (o.onClose) o.onClose(); }
    open = { el, btn, close }; return { el, close };
  }

  // ---------- modal ----------
  // modal({title, sub?, html, cls?, closeLabel?, onClose?}) → {el (card), body, setSub(text), close()}
  const modals = new Set();
  function modal(o) {
    const d = document, m = d.createElement('div'), back = d.activeElement, id = 'msk-m' + Date.now(); m.className = 'msk-modal ' + (o.cls || '');
    m.innerHTML = `<div class="msk-bg" data-x></div><div class="msk-card" role="dialog" aria-modal="true" aria-labelledby="${id}"><header><h3 id="${id}">${esc(o.title)}</h3><small data-sub>${esc(o.sub || '')}</small><button type="button" data-x aria-label="${esc(o.closeLabel || 'Close')}">×</button></header><div class="msk-mbody">${o.html || ''}</div></div>`;
    (d.fullscreenElement || d.body).appendChild(m);
    const key = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
      if (e.key !== 'Tab') return; const f = [...m.querySelectorAll('button,select,input,a[href]')].filter((x) => !x.disabled && x.offsetParent); if (!f.length) return;
      if (e.shiftKey && d.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && d.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    };
    function close() { if (!modals.has(close)) return; modals.delete(close); m.remove(); d.removeEventListener('keydown', key, true); if (back && back.isConnected && back.focus) back.focus(); if (o.onClose) o.onClose(); }
    modals.add(close); m.addEventListener('click', (e) => { if (e.target.closest('[data-x]')) close(); }); d.addEventListener('keydown', key, true);
    m.querySelector('header button').focus();
    return { el: m.querySelector('.msk-card'), body: m.querySelector('.msk-mbody'), setSub: (t) => { m.querySelector('[data-sub]').textContent = t; }, close };
  }
  function closeAll() { if (open) open.close(); [...modals].forEach((c) => c()); }

  return { esc, clamp, RAMPS, ramp, quantile, panel, modal, closeAll };
});
