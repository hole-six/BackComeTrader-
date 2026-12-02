/* BackComTrader /app — Học viện (Academy) runtime: progress, chapter chips, lesson tabs, quizzes, figure switcher.
 * Pages: src/pages/app/hoc-vien.mjs (all content is server-rendered; this file only adds behaviour).
 * Progress lives in localStorage under "bct_academy_v1:<user id>" (per signed-in user; "guest" before /me answers):
 *   { done: { <lessonId>: <ISO time> }, quiz: { <lessonId>: { <questionIndex>: <chosenIndex> } } }
 */
import { ready, toast } from './shell.js';

const D = document;
const $ = (s, r = D) => r.querySelector(s);
const $$ = (s, r = D) => Array.from(r.querySelectorAll(s));
const data = (() => { try { return JSON.parse(($('#hv-data') || {}).textContent || '{}'); } catch (e) { return {}; } })();
const S = data.s || {};
const fill = (s, v) => String(s || '').replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));

// ------------------------------------------------------------------------------------------------ store
const KEY_PREFIX = 'bct_academy_v1:';
let key = KEY_PREFIX + 'guest';
export function load(k = key) {
  try { const v = JSON.parse(localStorage.getItem(k) || 'null'); if (v && typeof v === 'object') return { done: v.done || {}, quiz: v.quiz || {} }; } catch (e) { /* blocked storage */ }
  return { done: {}, quiz: {} };
}
function save(p) { try { localStorage.setItem(key, JSON.stringify(p)); } catch (e) { /* private mode: progress only for this page view */ } }
let P = load();
/** Completed count of a course (pure). */
export const doneCount = (lessons, done) => lessons.filter((l) => done[l.id]).length;

// ------------------------------------------------------------------------------------------------ progress paint
function paint() {
  for (const box of $$('[data-hv-prog]')) {
    const c = (data.courses || {})[box.dataset.hvProg]; if (!c) continue;
    const n = c.lessons.length, x = doneCount(c.lessons, P.done);
    const bar = $('[data-hv-bar]', box); if (bar) bar.style.width = (n ? Math.round(x / n * 100) : 0) + '%';
    const pb = $('[role=progressbar]', box); if (pb) { pb.setAttribute('aria-valuenow', String(x)); pb.setAttribute('aria-label', fill(S.done_of, { x, n })); }
    const t = $('[data-hv-count]', box); if (t) t.textContent = fill(t.dataset.tpl, { x, n });
  }
  $$('[data-hv-l]').forEach((a) => a.classList.toggle('is-done', !!P.done[a.dataset.hvL]));
  const page = $('[data-hv]');
  const course = page && (data.courses || {})[page.dataset.course];
  if (course) {
    const x = doneCount(course.lessons, P.done), n = course.lessons.length;
    const tc = $('[data-hv-tocc]'); if (tc) tc.textContent = `${x}/${n}`;
    const st = $('[data-hv-start]');
    if (st) {
      const nextL = course.lessons.find((l) => !P.done[l.id]);
      const target = nextL || course.lessons[0];
      st.href = `${data.base}/${page.dataset.course}/${target.slug}`;
      const label = x === 0 ? st.dataset.lStart : nextL ? st.dataset.lResume : st.dataset.lReview;
      st.firstChild.textContent = label;
    }
  }
  const btn = $('[data-hv-complete]');
  if (btn) {
    const on = !!P.done[page.dataset.lesson];
    btn.setAttribute('aria-pressed', String(on)); btn.classList.toggle('is-done', on);
    $('[data-hv-complete-l]', btn).textContent = on ? btn.dataset.lDone : btn.dataset.lTodo;
  }
}

// ------------------------------------------------------------------------------------------------ chapter chips (roadmap)
D.addEventListener('click', (e) => {
  const chip = e.target.closest('[data-hv-chip]'); if (!chip) return;
  const v = chip.dataset.hvChip;
  $$('[data-hv-chip]').forEach((b) => { const on = b === chip; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
  $$('[data-hv-lessons] [data-ch]').forEach((a) => { a.hidden = v !== '' && a.dataset.ch !== v; });
});

// ------------------------------------------------------------------------------------------------ tabs (WAI-ARIA tabs, manual activation on click, arrows move)
function selectTab(tab, focus) {
  const list = tab.closest('[role=tablist]');
  $$('[role=tab]', list).forEach((t) => {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
    const p = D.getElementById(t.getAttribute('aria-controls')); if (p) p.hidden = !on;
  });
  if (focus) tab.focus();
  try { history.replaceState(null, '', '#' + tab.dataset.tab); } catch (e) { /* file:// */ }
}
D.addEventListener('click', (e) => { const t = e.target.closest('[role=tab]'); if (t) selectTab(t); });
D.addEventListener('keydown', (e) => {
  const t = e.target.closest && e.target.closest('[role=tab]'); if (!t) return;
  const tabs = $$('[role=tab]', t.closest('[role=tablist]')); const i = tabs.indexOf(t);
  const j = e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i - 1 + tabs.length) % tabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1;
  if (j >= 0) { e.preventDefault(); selectTab(tabs[j], true); }
});
if (location.hash) { const t = $(`[role=tab][data-tab="${CSS.escape(location.hash.slice(1))}"]`); if (t) selectTab(t); }

// ------------------------------------------------------------------------------------------------ quiz
const LETTERS = 'ABCD';
function showAnswer(fs, chosen) {
  const ans = Number(fs.dataset.answer);
  const opts = $$('.hv-opt', fs);
  opts.forEach((o, k) => {
    o.classList.toggle('is-right', k === ans);
    o.classList.toggle('is-wrong', k === chosen && k !== ans);
    const inp = $('input', o); inp.checked = k === chosen; inp.disabled = true;
  });
  fs.classList.add('is-answered'); fs.classList.toggle('is-correct', chosen === ans);
  const fb = $('[data-fb]', fs); fb.hidden = false;
  fb.classList.toggle('is-right', chosen === ans);
  $('[data-fb-t]', fs).textContent = chosen === ans ? S.right : fill(S.wrong, { a: LETTERS[ans] });
}
function paintQuiz() {
  const q = $('[data-hv-quiz]'); if (!q) return;
  const lid = $('[data-hv]').dataset.lesson;
  const saved = P.quiz[lid] || {};
  let right = 0, answered = 0;
  $$('.hv-q', q).forEach((fs) => {
    const c = saved[fs.dataset.q];
    if (c == null) return;
    answered++; if (Number(c) === Number(fs.dataset.answer)) right++;
    showAnswer(fs, Number(c));
  });
  const sc = $('[data-hv-score]', q); sc.textContent = fill(sc.dataset.tpl, { x: right, n: q.dataset.n });
  sc.classList.toggle('is-full', right === Number(q.dataset.n));
  $('[data-hv-retry]', q).hidden = answered === 0;
}
D.addEventListener('change', (e) => {
  const inp = e.target.closest('.hv-q input[type=radio]'); if (!inp) return;
  const fs = inp.closest('.hv-q'); const lid = $('[data-hv]').dataset.lesson;
  P.quiz[lid] = Object.assign({}, P.quiz[lid], { [fs.dataset.q]: Number(inp.value) });
  save(P); paintQuiz();
});
D.addEventListener('click', (e) => {
  if (!e.target.closest('[data-hv-retry]')) return;
  const q = $('[data-hv-quiz]'); const lid = $('[data-hv]').dataset.lesson;
  delete P.quiz[lid]; save(P);
  $$('.hv-q', q).forEach((fs) => {
    fs.classList.remove('is-answered', 'is-correct');
    $$('.hv-opt', fs).forEach((o) => { o.classList.remove('is-right', 'is-wrong'); const i = $('input', o); i.checked = false; i.disabled = false; });
    $('[data-fb]', fs).hidden = true;
  });
  paintQuiz();
  const first = $('.hv-q input', q); if (first) first.focus();
});

// ------------------------------------------------------------------------------------------------ complete lesson
D.addEventListener('click', (e) => {
  const b = e.target.closest('[data-hv-complete]'); if (!b) return;
  const lid = $('[data-hv]').dataset.lesson;
  if (P.done[lid]) { delete P.done[lid]; save(P); paint(); toast(S.unsaved); return; }
  P.done[lid] = new Date().toISOString(); save(P); paint();
  const page = $('[data-hv]'); const c = (data.courses || {})[page.dataset.course];
  if (c && doneCount(c.lessons, P.done) === c.lessons.length) toast(S.all_done, { type: 'success' });
  else toast(S.saved, { type: 'success' });
  const nx = $('[data-hv-next]'); if (nx) nx.classList.add('is-hint');
});

// ------------------------------------------------------------------------------------------------ figure switcher (course 3)
for (const fig of $$('[data-hv-gallery]')) {
  let items = []; try { items = JSON.parse(fig.dataset.items); } catch (e) { continue; }
  let cur = Number(fig.dataset.cur) || 0;
  const img = $('[data-gal-img]', fig), cap = $('[data-gal-cap]', fig), count = $('[data-gal-count]', fig);
  const dlg = $('[data-gal-dialog]', fig), zimg = $('[data-gal-zimg]', fig), zcap = $('[data-gal-zcap]', fig);
  const btns = $$('.hv-gal-b', fig);
  const show = (i, focus) => {
    cur = (i + items.length) % items.length; const it = items[cur];
    img.src = it.src; img.alt = it.label; if (it.w) { img.width = it.w; img.height = it.h; }
    cap.textContent = it.caption; count.textContent = `${cur + 1}/${items.length} · ${it.label}`;
    btns.forEach((b, k) => { b.classList.toggle('is-on', k === cur); b.setAttribute('aria-pressed', String(k === cur)); });
    if (focus) btns[cur].focus();
    if (zimg) { zimg.src = it.src; zimg.alt = it.label; zcap.textContent = it.caption; }
  };
  fig.addEventListener('click', (e) => {
    const b = e.target.closest('.hv-gal-b'); if (b) { show(Number(b.dataset.i)); return; }
    const st = e.target.closest('[data-gal-step]'); if (st) { show(cur + Number(st.dataset.galStep)); return; }
    if (e.target.closest('[data-hv-zoom]') && dlg && dlg.showModal) dlg.showModal();
  });
  fig.addEventListener('keydown', (e) => {
    if (!e.target.closest('.hv-gal-btns')) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); show(cur + 1, true); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); show(cur - 1, true); }
  });
  if (dlg) dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  // warm the cache so switching is instant
  setTimeout(() => items.forEach((it) => { const im = new Image(); im.decoding = 'async'; im.src = it.src; }), 1500);
}

// ------------------------------------------------------------------------------------------------ mobile: course contents collapse
const toc = $('[data-hv-toc]');
if (toc && window.matchMedia && window.matchMedia('(max-width: 1023px)').matches) toc.open = false;

// ------------------------------------------------------------------------------------------------ boot
paint(); paintQuiz();
ready.then((u) => {
  if (!u || u.id == null) return;
  const k = KEY_PREFIX + u.id;
  if (k === key) return;
  // first sign-in on this device: carry over anything done as "guest" (before /me answered)
  const guest = load(KEY_PREFIX + 'guest'); const mine = load(k);
  key = k;
  P = { done: Object.assign({}, guest.done, mine.done), quiz: Object.assign({}, guest.quiz, mine.quiz) };
  save(P);
  try { localStorage.removeItem(KEY_PREFIX + 'guest'); } catch (e) { /* ignore */ }
  paint(); paintQuiz();
});

window.BCTAcademy = { load: () => P, doneCount };
