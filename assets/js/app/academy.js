/* BackComTrader /app — Academy runtime: catalogue, course, lesson, quiz. OWNER: app builder 2.
 * Port of pages_dashboard_academy/** (ledger APP-114; vectors APP-V229, V230). Content comes from
 * GET /api/user/academy/... (lang param); progress writes (enroll, complete, quiz submit) in demo mode live in demoDb.
 */
import { api, t, lang, appHref, registerMock, loadMock, demoDb, fmt } from './api.js';
import { ready } from './shell.js';
import { $, $$, h, countUp, ok, err, ICON } from './tools.js';

// ============================================================================ pure logic
/** Quiz pass (server decides; >= inferred, APP-V229/V230). */
export const quizPass = (score, passScore) => score >= passScore;
/** Score = round(correct / gradable * 100). Reflection questions are not graded. */
export const quizScore = (correct, total) => (total ? Math.round(correct / total * 100) : 0);
/** Course progress percent from the "my" block. */
export const coursePercent = (my) => (my && my.total_lessons ? Math.round((my.completed_lessons || 0) / my.total_lessons * 100) : 0);
/** Course status label key: not_started | in_progress | completed. */
export const courseStatus = (my) => (!my || (!my.enrolled && !(my.completed_lessons > 0)) ? 'not_started' : my.all_done || (my.total_lessons && my.completed_lessons >= my.total_lessons && my.passed_quizzes >= my.total_quizzes) ? 'completed' : 'in_progress');
/** Catalogue filter: scope (all | mine = enrolled/started), level, search (title/excerpt, both languages). */
export function filterCourses(list, { scope = 'all', level = 'all', q = '' } = {}) {
  const s = q.trim().toLowerCase();
  return list.filter((c) => (scope !== 'mine' || (c.progress && (c.progress.enrolled || c.progress.completed_lessons > 0)))
    && (level === 'all' || c.level === level)
    && (!s || [c.title, c.title_vi, c.excerpt, c.excerpt_vi].some((x) => String(x || '').toLowerCase().includes(s))));
}
export const logic = { quizPass, quizScore, coursePercent, courseStatus, filterCourses };

// ============================================================================ demo handlers
const M = () => loadMock('academy');
const prog = () => demoDb.get('ac_progress', { enrolled: {}, done: [], passed: [], best: {}, attempts: {} });
const saveProg = (p) => demoDb.set('ac_progress', p);
function myBlock(course) {
  const p = prog();
  const lessons = course.lessons || [], quizzes = course.quizzes || [];
  const doneIds = lessons.filter((l) => p.done.includes(l.id)).map((l) => l.id);
  const passedIds = quizzes.filter((q) => p.passed.includes(q.id)).map((q) => q.id);
  const next = lessons.find((l) => !p.done.includes(l.id));
  const total = course.lessons_count || lessons.length;
  return { enrolled: !!p.enrolled[course.slug], enrolled_at: p.enrolled[course.slug] || null, completed_at: null, total_lessons: total, completed_lessons: doneIds.length, percent: total ? Math.round(doneIds.length / total * 100) : 0, completed_lesson_ids: doneIds, total_quizzes: quizzes.length, passed_quizzes: passedIds.length, passed_quiz_ids: passedIds, next_lesson_slug: next ? next.slug : null, all_done: !!lessons.length && doneIds.length === lessons.length && passedIds.length === quizzes.length };
}
const quizMy = (q) => { const p = prog(); return { attempts: p.attempts[q.id] || 0, best_score: p.best[q.id] ?? null, passed: p.passed.includes(q.id), last: null }; };
registerMock('GET', '/api/user/academy/courses', async () => {
  const m = await M();
  const list = m['GET /user/academy/courses'].data.courses.map((c) => { const d = m[`GET /user/academy/courses/${c.slug}`]; return { ...c, progress: d ? myBlock(d.data) : null }; });
  return { message: 'Success', data: { courses: list } };
});
registerMock('GET', '/api/user/academy/courses/{slug}', async ({ params }) => {
  const d = (await M())[`GET /user/academy/courses/${params.slug}`];
  if (!d) return { status: 404, success: false, message: 'Course not found' };
  return { message: 'Success', data: { ...d.data, quizzes: d.data.quizzes.map((q) => ({ ...q, my: quizMy(q) })), my: myBlock(d.data) } };
});
registerMock('GET', '/api/user/academy/courses/{slug}/lessons/{lesson}', async ({ params }) => {
  const m = await M();
  const d = m[`GET /user/academy/courses/${params.slug}/lessons/${params.lesson}`];
  if (!d) return { status: 404, success: false, message: 'Lesson not found' };
  const c = m[`GET /user/academy/courses/${params.slug}`].data;
  return { message: 'Success', data: { ...d.data, completed: prog().done.includes(d.data.id), quiz: d.data.quiz ? { ...d.data.quiz, my: quizMy(d.data.quiz) } : null, my: myBlock(c) } };
});
registerMock('GET', '/api/user/academy/quizzes/{id}', async ({ params }) => {
  const d = (await M())[`GET /user/academy/quizzes/${params.id}`];
  if (!d) return { status: 404, success: false, message: 'Quiz not found' };
  const data = JSON.parse(JSON.stringify(d.data));
  data.questions.forEach((q) => delete q.demo_answer); // answers stay "server side"
  return { message: 'Success', data: { ...data, my: quizMy(data) } };
});
registerMock('POST', '/api/user/academy/courses/{slug}/enroll', async ({ params }) => { const p = prog(); p.enrolled[params.slug] = p.enrolled[params.slug] || new Date().toISOString(); saveProg(p); return { message: 'Enrolled', data: {} }; });
registerMock('POST', '/api/user/academy/lessons/{id}/complete', async ({ params }) => { const p = prog(); const id = Number(params.id); if (!p.done.includes(id)) p.done.push(id); saveProg(p); return { message: 'Lesson completed', data: {} }; });
registerMock('DELETE', '/api/user/academy/lessons/{id}/complete', async ({ params }) => { const p = prog(); p.done = p.done.filter((x) => x !== Number(params.id)); saveProg(p); return { message: 'OK', data: {} }; });
registerMock('POST', '/api/user/academy/quizzes/{id}/submit', async ({ params, body }) => {
  const d = (await M())[`GET /user/academy/quizzes/${params.id}`];
  if (!d) return { status: 404, success: false, message: 'Quiz not found' };
  const qs = d.data.questions.filter((q) => q.type === 'choice');
  const ans = body.answers || {};
  const results = qs.map((q) => ({ index: q.index, correct: Number(ans[q.index]) === q.demo_answer, correct_index: q.demo_answer }));
  const correct = results.filter((r) => r.correct).length;
  const score = quizScore(correct, qs.length);
  const passed = quizPass(score, d.data.pass_score);
  const p = prog(); const id = Number(params.id);
  p.attempts[id] = (p.attempts[id] || 0) + 1; p.best[id] = Math.max(p.best[id] ?? 0, score); if (passed && !p.passed.includes(id)) p.passed.push(id); saveProg(p);
  return { message: 'OK', data: { score, correct, total: qs.length, passed, results } };
});

// ============================================================================ UI
const A = (k, v) => t(`dashboard/academy:${k}`, v);
const L = (o, k) => (lang === 'vi' ? o[`${k}_vi`] || o[k] : o[k] || o[`${k}_vi`]) || '';
const levelChip = (lv) => `<span class="ac-level">${h(A(`level.${lv || 'beginner'}`))}</span>`;
const catName = (c) => (c && c.category ? (lang === 'vi' ? c.category.name_vi || c.category.name : c.category.name) : '');
const cover = (c, cls = '') => `<img class="ac-cover ${cls}" src="${h(fmt.assetUrl(c.cover || c.thumbnail) || '/assets/img/icons3d/bc-eco-academy-dark.webp')}" alt="" loading="lazy" decoding="async">`;
const statusTxt = (st) => A(st);
const q = { lang };

async function initCatalogue(root) {
  const grid = $('[data-ac-grid]', root);
  const r = await api.get('/api/user/academy/courses', { lang, per_page: 50 });
  if (noAcademy(r)) return;
  const list = (r.ok && r.data && r.data.courses) || [];
  const f = { scope: 'all', level: 'all', q: '' };
  const draw = () => {
    const v = filterCourses(list, f);
    grid.innerHTML = v.length ? v.map((c) => {
      const my = c.progress; const st = courseStatus(my); const pct = coursePercent(my);
      return `<a class="ap-card ac-card" href="${appHref(`/academy/${c.slug}`)}"><div class="ac-cover-w">${cover(c)}${levelChip(c.level)}<span class="ac-cover-t" aria-hidden="true">${h(L(c, 'title'))}</span></div>
<div class="ac-card-b"><p class="ac-eyebrow">${h(catName(c))}</p><h2 class="ac-card-t">${h(L(c, 'title'))}</h2><p class="ac-card-d">${h(L(c, 'excerpt'))}</p>
<div class="ac-card-meta"><span>${ICON.clock}${h(c.duration_minutes)} ${h(A('minutes'))} · ${h(c.lessons_count)} ${h(A('lessons'))}</span><span class="${st === 'completed' ? 't-primary' : ''}">${h(statusTxt(st))}</span></div>
<div class="pk-bar is-sm"><span style="width:${pct}%"></span></div></div></a>`;
    }).join('') : `<p class="pk-dash ac-span">${h(A('empty'))}</p>`;
  };
  $('[data-ac-search]', root).addEventListener('input', (e) => { f.q = e.target.value; draw(); });
  root.addEventListener('click', (e) => {
    const s = e.target.closest('[data-scope]'), l = e.target.closest('[data-level]');
    if (s) { f.scope = s.dataset.scope; $$('[data-scope]', root).forEach((b) => { const on = b === s; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); }); draw(); }
    if (l) { f.level = l.dataset.level; $$('[data-level]', root).forEach((b) => { const on = b === l; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); }); draw(); }
  });
  draw();
}

async function initCourse(root) {
  const slug = root.dataset.slug || location.pathname.replace(/\/+$/, '').split('/').pop();
  const box = $('[data-ac-course]', root);
  const r = await api.get(`/api/user/academy/courses/${encodeURIComponent(slug)}`, { lang });
  if (noAcademy(r)) return;
  if (!r.ok || !r.data) { box.innerHTML = `<p class="pk-dash">${h(r.message || A('empty'))}</p>`; return; }
  const c = r.data, my = c.my || {};
  const quizByLesson = new Map((c.quizzes || []).map((x) => [x.lesson_id, x]));
  const lessons = c.lessons || [];
  const pct = coursePercent(my);
  const started = my.enrolled || my.completed_lessons > 0;
  const nextSlug = my.next_lesson_slug || (lessons[0] && lessons[0].slug);
  const curriculum = lessons.map((l, i) => {
    const done = (my.completed_lesson_ids || []).includes(l.id);
    return `<li><a class="ac-les${done ? ' is-done' : ''}" href="${appHref(`/academy/${c.slug}/${l.slug}`)}"><span class="ac-les-c">${done ? ICON.check : ''}</span><span class="ac-les-n">${i + 1}</span><span class="ac-les-t">${h(L(l, 'title'))}</span><span class="ac-acc is-${l.access === 'public' ? 'free' : 'mem'}">${l.access === 'public' ? `${ICON.ext}${h(A('free_preview'))}` : `${ICON.lock}${h(A('members_only'))}`}</span><span class="ac-les-m">${h(l.duration_minutes)} ${h(A('minutes'))}</span></a></li>`;
  }).join('');
  const quizzes = (c.quizzes || []).map((x) => {
    const l = lessons.find((y) => y.id === x.lesson_id);
    const passed = x.my && x.my.passed;
    return `<li class="ac-qrow"><span class="ac-q-ic">${ICON.info}</span><div class="pk-minw0 ac-q-m"><p class="ac-q-t">${h(L(x, 'title'))}</p><p class="ac-q-s">${h(A('quiz.attached_to'))}: ${h(l ? L(l, 'title') : '')} · ${h(A('quiz.questions', { count: x.questions_count }))} · ${h(A('quiz.pass_score', { score: x.pass_score }))}</p></div><span class="ac-q-st${passed ? ' t-primary' : ''}">${h(passed ? `${A('quiz.passed')}${x.my.best_score != null ? ` · ${A('quiz.best', { score: x.my.best_score })}` : ''}` : A('quiz.not_passed'))}</span><a class="ap-btn-ghost is-sm ac-q-btn" href="${appHref(`/academy/${c.slug}/quiz/${x.id}`)}">${h(passed ? A('quiz.retake') : A('quiz.take'))}</a></li>`;
  }).join('');
  const faq = (c.faq || []).map((f) => `<details class="pk-acc"><summary>${h(L(f, 'q'))}${ICON.chev}</summary><div class="pk-acc-b"><p>${h(L(f, 'a'))}</p></div></details>`).join('');
  const cta = !lessons.length ? '' : my.all_done ? `<a class="ap-btn is-lg ac-cta" href="${appHref(`/academy/${c.slug}/${lessons[0].slug}`)}">${h(A('review'))}</a>` : `<button type="button" class="ap-btn is-lg ac-cta" data-ac-start>${ICON.arrow}${h(started ? A('resume') : A('start'))}</button>`;
  box.innerHTML = `<div class="ac-course-main">
<div class="ac-chips">${levelChip(c.level)}<span class="ac-eyebrow">${h(catName(c))}</span></div>
<h1 class="ac-h1">${h(L(c, 'title'))}</h1><p class="ac-lead">${h(L(c, 'excerpt'))}</p>
<p class="ac-meta">${ICON.clock}${h(c.duration_minutes)} ${h(A('minutes'))} · ${h(c.lessons_count)} ${h(A('lessons'))}${quizzes ? ` · <a href="#ac-quizzes">${h(A('quizzes'))}</a>` : ''}</p>
<div class="ac-hero-w">${cover(c, 'is-hero')}<span class="ac-cover-t is-lg" aria-hidden="true">${h(L(c, 'title'))}</span></div>
${curriculum ? `<h2 class="pk-h2 ac-sec-h">${h(A('curriculum'))}</h2><ol class="ac-curr">${curriculum}</ol>` : ''}
${quizzes ? `<h2 class="pk-h2 ac-sec-h" id="ac-quizzes">${h(A('quizzes'))}</h2><ul class="ac-quizzes">${quizzes}</ul>` : ''}
<h2 class="pk-h2 ac-sec-h">${h(A('about'))}</h2><div class="ac-prose">${L(c, 'content')}</div>
${faq ? `<h2 class="pk-h2 ac-sec-h">${h(A('faq'))}</h2><div class="ac-faq">${faq}</div>` : ''}
</div>
<aside class="ac-course-side"><div class="ap-card ac-side"><div class="ac-side-row"><span>${h(A('progress', { done: my.completed_lessons || 0, total: my.total_lessons || c.lessons_count }))}</span><b data-ac-pct>0%</b></div><div class="pk-bar is-sm"><span style="width:${pct}%"></span></div>
<p class="ac-side-q">${h(A('quizzes'))}: ${h(my.passed_quizzes || 0)}/${h(my.total_quizzes || 0)} ${h(A('quiz.passed').toLowerCase())}</p>${cta}<p class="ac-side-h">${h(my.all_done ? A('course_completed') : A('course_completed_hint'))}</p></div></aside>`;
  countUp($('[data-ac-pct]', box), pct, (x) => `${Math.round(x)}%`);
  const start = $('[data-ac-start]', box);
  if (start) start.addEventListener('click', async () => {
    start.disabled = true;
    if (!my.enrolled) { const e = await api.post(`/api/user/academy/courses/${encodeURIComponent(c.slug)}/enroll`); if (!e.ok) { err(e.message || A('empty')); start.disabled = false; return; } }
    location.href = appHref(`/academy/${c.slug}/${nextSlug}`);
  });
}

async function initLesson(root) {
  const parts = location.pathname.replace(/\/+$/, '').split('/');
  const slug = root.dataset.slug || parts[parts.length - 2];
  const les = root.dataset.lesson || parts[parts.length - 1];
  const box = $('[data-ac-lesson]', root);
  const r = await api.get(`/api/user/academy/courses/${encodeURIComponent(slug)}/lessons/${encodeURIComponent(les)}`, { lang });
  if (noAcademy(r)) return;
  if (!r.ok || !r.data) { box.innerHTML = `<p class="pk-dash">${h(r.message || A('empty'))}</p>`; return; }
  const l = r.data;
  let done = !!l.completed;
  const qz = l.quiz;
  const draw = () => {
    box.innerHTML = `<a class="pk-back" href="${appHref(`/academy/${slug}`)}">${ICON.arrow.replace('ap-ic', 'ap-ic is-flip')}${h(L(l.course || {}, 'title'))}</a>
<p class="ac-lmeta"><span>${h(A('lesson'))} ${h(l.position)}/${h(l.total)}</span><span class="ac-acc is-${l.access === 'public' ? 'free' : 'mem'}">${l.access === 'public' ? h(A('free_preview')) : h(A('members_only'))}</span><span>${ICON.clock}${h(l.duration_minutes)} ${h(A('minutes'))}</span></p>
<h1 class="ac-h1 is-lesson">${h(L(l, 'title'))}</h1>${L(l, 'excerpt') ? `<p class="ac-lead">${h(L(l, 'excerpt'))}</p>` : ''}
<article class="ap-card ac-lbody ac-prose">${L(l, 'content')}</article>
${qz ? `<div class="ap-card ac-lquiz"><span class="ac-q-ic">${ICON.info}</span><div class="pk-minw0"><p class="ac-q-t">${h(L(qz, 'title'))}</p><p class="ac-q-s">${h(A('quiz.questions', { count: qz.questions_count }))} · ${h(A('quiz.pass_score', { score: qz.pass_score }))} · ${h(qz.my && qz.my.passed ? A('quiz.passed') : A('quiz.not_passed'))}</p></div><a class="ap-btn is-sm" href="${appHref(`/academy/${slug}/quiz/${qz.id}`)}">${h(qz.my && qz.my.passed ? A('quiz.retake') : A('quiz.take'))}</a></div>` : ''}
<div class="ac-lnav">${l.prev ? `<a class="ac-lnav-a" href="${appHref(`/academy/${slug}/${l.prev.slug}`)}">${ICON.arrow.replace('ap-ic', 'ap-ic is-flip')}${h(A('prev'))}</a>` : '<span></span>'}
<button type="button" class="${done ? 'ap-btn-ghost' : 'ap-btn'} ac-done" data-ac-done>${ICON.check}${h(done ? A('undo_complete') : A('mark_complete'))}</button>
${l.next ? `<a class="ac-lnav-a is-next" href="${appHref(`/academy/${slug}/${l.next.slug}`)}">${h(A('next'))}${ICON.arrow}</a>` : `<a class="ac-lnav-a is-next" href="${appHref(`/academy/${slug}`)}">${h(A('back_to_course'))}${ICON.arrow}</a>`}</div>`;
    $('[data-ac-done]', box).addEventListener('click', async (e) => {
      const b = e.currentTarget; b.disabled = true;
      const res = done ? await api.del(`/api/user/academy/lessons/${l.id}/complete`) : await api.post(`/api/user/academy/lessons/${l.id}/complete`);
      if (res.ok) { done = !done; if (done) ok(A('lesson_completed')); draw(); } else { err(res.message || A('empty')); b.disabled = false; }
    });
  };
  draw();
}

async function initQuiz(root) {
  const parts = location.pathname.replace(/\/+$/, '').split('/');
  const slug = root.dataset.slug || parts[parts.length - 3];
  const id = root.dataset.quiz || parts[parts.length - 1];
  const box = $('[data-ac-quiz]', root);
  const r = await api.get(`/api/user/academy/quizzes/${encodeURIComponent(id)}`, { lang });
  if (noAcademy(r)) return;
  if (!r.ok || !r.data) { box.innerHTML = `<p class="pk-dash">${h(r.message || A('empty'))}</p>`; return; }
  const qz = r.data;
  const choice = qz.questions.filter((x) => x.type === 'choice');
  const lessonTitle = qz.lesson ? L(qz.lesson, 'title') : '';
  let result = null;
  const answers = {};
  const draw = () => {
    const res = result && new Map((result.results || []).map((x) => [x.index, x]));
    box.innerHTML = `<a class="pk-back" href="${appHref(`/academy/${slug}/${qz.lesson ? qz.lesson.slug : ''}`)}">${ICON.arrow.replace('ap-ic', 'ap-ic is-flip')}${h(lessonTitle)}</a>
<div class="ac-qwrap"><p class="ac-q-eye">${h(A('quiz.attached_to'))}: ${h(lessonTitle)}</p><h1 class="ac-h1">${h(L(qz, 'title'))}</h1>
<p class="ac-q-sub">${h(A('quiz.questions', { count: qz.questions_count }))}${qz.reflection_count ? ` + ${h(A('quiz.reflection_count', { count: qz.reflection_count }))}` : ''} · ${h(A('quiz.pass_score', { score: qz.pass_score }))}${qz.my && qz.my.attempts ? ` · ${h(A('quiz.attempts', { count: qz.my.attempts }))}${qz.my.best_score != null ? ` · ${h(A('quiz.best', { score: qz.my.best_score }))}` : ''}` : ''}</p>
${result ? `<div class="ap-card ac-result ${result.passed ? 'is-pass' : 'is-fail'}"><p class="ac-res-l">${h(A('quiz.your_score'))}</p><p class="ac-res-v"><span data-ac-score>0</span>% <span class="ac-res-c">(${h(result.correct)}/${h(result.total)})</span></p><p class="ac-res-m">${h(result.passed ? A('quiz.passed_msg') : A('quiz.failed_msg', { score: qz.pass_score }))}</p></div>` : ''}
<ol class="ac-qs">${qz.questions.map((x, i) => {
      if (x.type === 'reflection') return `<li class="ap-card ac-qq is-refl"><p class="ac-refl-l">${h(A('quiz.reflection'))}</p><p class="ac-qq-t"><span>${i + 1}.</span>${h(L(x, 'q'))}</p><textarea class="ap-input ac-refl" rows="3" placeholder="${h(A('quiz.reflection_hint'))}" data-refl="${x.index}">${h(answers[`r${x.index}`] || '')}</textarea><p class="ac-refl-n">${h(A('quiz.not_graded'))}</p></li>`;
      const rr = res && res.get(x.index);
      return `<li class="ap-card ac-qq${rr ? (rr.correct ? ' is-ok' : ' is-bad') : ''}"><p class="ac-qq-t"><span>${i + 1}.</span>${h(L(x, 'q'))}</p><div class="ac-opts" role="radiogroup">${x.options.map((o) => `<label class="ac-opt${answers[x.index] === o.index ? ' is-on' : ''}${rr && rr.correct_index === o.index ? ' is-right' : ''}"><input type="radio" name="q${x.index}" value="${o.index}"${answers[x.index] === o.index ? ' checked' : ''}${result ? ' disabled' : ''}><span class="ac-radio"></span><span>${h(L(o, 'text'))}</span></label>`).join('')}</div>${rr ? `<p class="ac-qq-r ${rr.correct ? 't-primary' : 't-amber'}">${h(rr.correct ? A('quiz.correct') : A('quiz.wrong'))}</p>` : ''}</li>`;
    }).join('')}</ol>
<p class="ap-err" data-ac-err hidden></p>
<div class="ac-qfoot">${result ? `<button type="button" class="ap-btn-ghost is-lg" data-ac-retake>${h(A('quiz.retake'))}</button>${qz.lesson ? `<a class="ap-btn is-lg" href="${appHref(`/academy/${slug}`)}">${h(A('back_to_course'))}</a>` : ''}` : `<button type="button" class="ap-btn is-lg" data-ac-submit>${h(A('quiz.submit'))}</button>`}</div></div>`;
    if (result) countUp($('[data-ac-score]', box), result.score, (v) => String(Math.round(v)));
  };
  box.addEventListener('change', (e) => { const i = e.target.closest('input[type=radio]'); if (i) { answers[Number(i.name.slice(1))] = Number(i.value); $$(`input[name="${i.name}"]`, box).forEach((x) => x.closest('.ac-opt').classList.toggle('is-on', x.checked)); } });
  box.addEventListener('input', (e) => { const r2 = e.target.closest('[data-refl]'); if (r2) answers[`r${r2.dataset.refl}`] = r2.value; });
  box.addEventListener('click', async (e) => {
    if (e.target.closest('[data-ac-retake]')) { result = null; Object.keys(answers).forEach((k) => { if (!k.startsWith('r')) delete answers[k]; }); draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    const b = e.target.closest('[data-ac-submit]'); if (!b) return;
    const e2 = $('[data-ac-err]', box);
    if (choice.some((x) => answers[x.index] === undefined)) { e2.hidden = false; e2.textContent = A('quiz.unanswered'); return; }
    e2.hidden = true; b.disabled = true; b.innerHTML = ICON.spin;
    const payload = {}; choice.forEach((x) => { payload[x.index] = answers[x.index]; });
    const res = await api.post(`/api/user/academy/quizzes/${encodeURIComponent(id)}/submit`, { answers: payload });
    if (!res.ok || !res.data) { err(res.message || A('empty')); b.disabled = false; b.textContent = A('quiz.submit'); return; }
    result = { ...res.data, passed: res.data.passed ?? quizPass(res.data.score, qz.pass_score) };
    qz.my = { ...(qz.my || {}), attempts: ((qz.my && qz.my.attempts) || 0) + 1, best_score: Math.max((qz.my && qz.my.best_score) || 0, result.score) };
    draw(); window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  draw();
}

// BackComTrader's API has no /api/user/academy (the owner's course lives in Học viện, /app/hoc-vien): an old academy link
// goes there instead of an error page (app audit 2026-12-03). Demo mode keeps the source catalogue.
function noAcademy(r) {
  if (r.ok || r.demo || r.status !== 404) return false;
  location.replace(appHref('/hoc-vien'));
  return true;
}
const root = $('[data-ac]');
if (root) ready.then(() => { const k = root.dataset.ac; if (k === 'catalogue') initCatalogue(root); else if (k === 'course') initCourse(root); else if (k === 'lesson') initLesson(root); else initQuiz(root); });
