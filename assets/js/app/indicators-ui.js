/* BackComTrader — indicator library behaviour shared by the app page (assets/js/app/chi-bao.js) and the public teaser
 * (assets/js/pages/indicators-public.js): library <-> detail by URL hash (#slug; ?i=slug is accepted and turned into the
 * hash), click-to-play YouTube (youtube-nocookie iframe created on click only), search + chips, copy SHA-256, in-page
 * section jumps. Every listener is bound to an AbortSignal, so cleanup() removes them all (app router contract).
 */
import { libraryHtml, detailHtml, searchText, ytEmbed, S, chartNoteHtml, platformsOf, videoHtml } from './indicators-view.js';

export function mountLibrary(root, { items, ctx, onDownload = null, chartNote = false }) {
  const abort = new AbortController();
  const on = (el, ev, fn, o = {}) => el && el.addEventListener(ev, fn, { ...o, signal: abort.signal });
  const s = S(ctx.lang);
  const baseTitle = document.title;
  const bySlug = new Map(items.map((i) => [i.slug, i]));
  root.innerHTML = `<div class="ib-libview" data-ib-lib>${libraryHtml(items, ctx)}${chartNote ? chartNoteHtml(ctx) : ''}</div><div class="ib-detailview" data-ib-dwrap hidden></div>`;
  const lib = root.querySelector('[data-ib-lib]');
  const dwrap = root.querySelector('[data-ib-dwrap]');

  // ?i=slug (links from the public teaser and the login callback keep the query, not the hash) -> #slug
  try {
    const u = new URL(location.href);
    const q = u.searchParams.get('i');
    if (q) { u.searchParams.delete('i'); history.replaceState(history.state, '', u.pathname + u.search + '#' + encodeURIComponent(q)); }
  } catch (e) { /* noop */ }

  let shown = null;
  function show(slug, { scroll = true } = {}) {
    const item = slug && bySlug.get(slug);
    if (item) {
      if (shown !== slug) dwrap.innerHTML = detailHtml(item, ctx);
      shown = slug;
      lib.hidden = true; dwrap.hidden = false;
      document.title = `${item.name} | ${baseTitle}`;
    } else {
      shown = null;
      dwrap.hidden = true; dwrap.innerHTML = '';
      lib.hidden = false;
      document.title = baseTitle;
    }
    if (scroll) window.scrollTo({ top: Math.max(0, root.getBoundingClientRect().top + window.scrollY - 80), behavior: 'instant' in window ? 'instant' : 'auto' });
  }
  const fromHash = () => { let h = ''; try { h = decodeURIComponent(location.hash.slice(1)); } catch (e) { h = ''; } return bySlug.has(h) ? h : null; };
  show(fromHash(), { scroll: Boolean(fromHash()) });
  on(window, 'popstate', () => show(fromHash()));
  on(window, 'hashchange', () => { const h = fromHash(); if (h !== shown) show(h); });

  function filter() {
    const qEl = lib.querySelector('[data-ib-q]');
    const q = qEl ? qEl.value.trim().toLowerCase() : '';
    const chip = lib.querySelector('[data-ib-f][aria-pressed="true"]');
    const f = chip ? chip.dataset.ibF : '';
    let n = 0;
    lib.querySelectorAll('[data-ib-card]').forEach((li) => {
      const it = bySlug.get(li.dataset.ibCard);
      const okF = !f || (f.startsWith('pf:') ? platformsOf(it).includes(f.slice(3)) : (it.tags || []).includes(f.slice(4)));
      const okQ = !q || q.split(/\s+/).every((w) => searchText(it, ctx.lang).includes(w));
      li.hidden = !(okF && okQ);
      if (!li.hidden) n++;
    });
    const none = lib.querySelector('[data-ib-none]');
    if (none) none.hidden = n > 0;
  }
  on(root, 'input', (e) => { if (e.target.matches('[data-ib-q]')) filter(); });

  on(root, 'click', async (e) => {
    const t = e.target;
    const open = t.closest('[data-ib-open]');
    if (open && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
      e.preventDefault();
      history.pushState(history.state, '', location.pathname + location.search + '#' + encodeURIComponent(open.dataset.ibOpen));
      show(open.dataset.ibOpen);
      return;
    }
    if (t.closest('[data-ib-back]')) {
      e.preventDefault();
      history.pushState(history.state, '', location.pathname + location.search);
      show(null);
      return;
    }
    const chip = t.closest('[data-ib-f]');
    if (chip) {
      lib.querySelectorAll('[data-ib-f]').forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
      filter();
      return;
    }
    const jump = t.closest('[data-ib-jump]');
    if (jump) {
      e.preventDefault();
      const target = document.getElementById(jump.dataset.ibJump);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const vt = t.closest('[data-ib-vpf]');
    if (vt) {
      const det = vt.closest('[data-ib-detail]'); const it = det && bySlug.get(det.dataset.ibDetail); if (!it) return;
      vt.parentElement.querySelectorAll('[data-ib-vpf]').forEach((b) => b.setAttribute('aria-pressed', String(b === vt)));
      const box = det.querySelector('.ib-dhero-media .ib-video'); if (box) box.outerHTML = videoHtml(it, ctx.lang, { size: 'lg', pf: vt.dataset.ibVpf });
      return;
    }
    const vid = t.closest('[data-ib-video] .ib-video-btn');
    if (vid) {
      const box = vid.parentElement;
      const f = document.createElement('iframe');
      f.src = ytEmbed(box.dataset.ibVideo);
      f.title = box.dataset.ibTitle || 'YouTube';
      f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      f.allowFullscreen = true;
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      f.loading = 'eager';
      box.classList.add('is-playing');
      box.replaceChildren(f);
      return;
    }
    const copy = t.closest('[data-ib-copy]');
    if (copy) {
      const label = copy.querySelector('span');
      try { await navigator.clipboard.writeText(copy.dataset.ibCopy); if (label) { label.textContent = s.copied; setTimeout(() => { label.textContent = s.copy; }, 1600); } } catch (err) { /* clipboard blocked */ }
      return;
    }
    const dl = t.closest('[data-ib-dl]');
    if (dl && onDownload) {
      e.preventDefault();
      const item = items.find((i) => String(i.id) === dl.dataset.ibDl);
      if (item) await onDownload(item, dl, dl.closest('.ib-cta')?.querySelector('[data-ib-dl-msg]'), dl.dataset.ibPf || '');
    }
  });

  return {
    cleanup() { abort.abort(); document.title = baseTitle; },
    /** Bump the visible download counter after a download started. */
    bump(item) {
      item.downloads = (Number(item.downloads) || 0) + 1;
      root.querySelectorAll(`[data-ib-count="${item.id}"]`).forEach((el) => { el.textContent = Number(item.downloads).toLocaleString(ctx.lang === 'en' ? 'en-US' : 'vi-VN'); });
    },
  };
}
