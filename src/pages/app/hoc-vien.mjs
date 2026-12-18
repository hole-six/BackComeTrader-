// BackComTrader /app — "Học viện" (Academy): free CFD courses inside the signed-in app (docs/DECISIONS.md "Academy").
// Routes (VI /vi/app/…, EN /app/…; EN pages carry the same Vietnamese content with English chrome):
//   /hoc-vien                              course list (cover, chapters · lessons · free, progress)
//   /hoc-vien/<course>                     roadmap: progress, chapter chips, lesson cards
//   /hoc-vien/<course>/<lesson>            reader: hero, "Nội dung lộ trình" sidebar, tabs / article, quizzes, prev/next
// Content: src/data/academy/*.json, produced once by scripts/academy/build-data.mjs from the owner's own academy capture
// (already sanitised: semantic HTML only, images under /assets/img/academy/). Runtime (progress in localStorage, tabs,
// quizzes, gallery): assets/js/app/hoc-vien.js. Pages are noindex like every /app page (shell).
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appPage, appUrl, both, esc, icon } from './_shell.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const DATA = join(ROOT, 'src/data/academy');
const read = (f) => JSON.parse(readFileSync(join(DATA, f), 'utf8'));
const BASE = '/hoc-vien';
const CSS = ['/assets/css/app/hoc-vien.css'];
const JS = ['/assets/js/app/hoc-vien.js'];

export const S = {
  vi: {
    soon: 'Khóa học mới đang được biên soạn và sẽ sớm có mặt tại đây.',
    title: 'Học viện', h1: 'Học viện BackComTrader', sub: 'Lộ trình học giao dịch CFD miễn phí: từ an toàn, mở tài khoản và đặt lệnh trên MT5 đến phân tích kỹ thuật và chiến lược.',
    chapters: 'chương', lessons: 'bài học', free: 'Miễn phí', start: 'Bắt đầu học', resume: 'Học tiếp', review: 'Xem lại từ đầu',
    done_of: '{x}/{n} bài hoàn thành', all: 'Tất cả', lesson: 'Bài', back_home: 'Học viện', toc: 'Nội dung lộ trình', filter: 'Lọc theo chương',
    complete: 'Hoàn thành bài', completed: 'Đã hoàn thành', prev: 'Bài trước', next: 'Bài tiếp theo', quiz: 'Kiểm tra nhanh',
    quiz_hint: 'Chọn một đáp án cho mỗi câu. Kết quả được lưu trên thiết bị này.', score: '{x}/{n} câu đúng', retry: 'Làm lại',
    right: 'Chính xác!', wrong: 'Chưa đúng. Đáp án đúng: {a}.', question: 'Câu', selfcheck: 'Tự kiểm tra', reveal: 'Xem đáp án', hide: 'Ẩn đáp án',
    answers: 'Đáp án và giải thích', tabs: 'Phần nội dung', gallery: 'Chọn vùng minh họa', zoom: 'Xem lớn hình minh họa', close: 'Đóng',
    prev_img: 'Hình trước', next_img: 'Hình tiếp theo', done_badge: 'Đã học', saved: 'Đã lưu tiến độ', unsaved: 'Đã bỏ đánh dấu hoàn thành',
    all_done: 'Bạn đã hoàn thành lộ trình này!', note: '', lessons_of: '{n} bài', min: 'phút', questions: 'câu hỏi',
  },
  en: {
    soon: 'A new course is being prepared and will be available here soon.',
    title: 'Academy', h1: 'BackComTrader Academy', sub: 'Free CFD trading courses: safety, opening an account and placing orders on MT5, then technical analysis and strategy.',
    chapters: 'chapters', lessons: 'lessons', free: 'Free', start: 'Start learning', resume: 'Continue', review: 'Start over',
    done_of: '{x}/{n} lessons completed', all: 'All', lesson: 'Lesson', back_home: 'Academy', toc: 'Course contents', filter: 'Filter by chapter',
    complete: 'Mark as complete', completed: 'Completed', prev: 'Previous lesson', next: 'Next lesson', quiz: 'Quick check',
    quiz_hint: 'Pick one answer per question. Results are saved on this device.', score: '{x}/{n} correct', retry: 'Try again',
    right: 'Correct!', wrong: 'Not quite. Correct answer: {a}.', question: 'Question', selfcheck: 'Self-check', reveal: 'Show answer', hide: 'Hide answer',
    answers: 'Answers and explanations', tabs: 'Lesson sections', gallery: 'Choose an illustration', zoom: 'Enlarge illustration', close: 'Close',
    prev_img: 'Previous image', next_img: 'Next image', done_badge: 'Done', saved: 'Progress saved', unsaved: 'Marked as not completed',
    all_done: 'You have completed this course!', note: 'This course is in Vietnamese.', lessons_of: '{n} lessons', min: 'min', questions: 'questions',
  },
};
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
const TAB_EN = { learn: 'Knowledge', dos: 'Do / Don’t', practice: 'Practice', terms: 'Terms & sources' };

// Course-relative placeholders written by the data step.
const resolve = (html, lang) => String(html || '').replace(/\{\{APP\}\}/g, appUrl(lang, '')).replace(/\{\{GO_EXNESS\}\}/g, `/${lang === 'vi' ? 'vi' : 'en'}/go/exness`);
const lessonMeta = (l, lang) => {
  let m = l.meta || '';
  if (l.questions && !/câu hỏi/.test(m)) m = m ? `${m} · ${l.questions} câu hỏi` : `${l.questions} câu hỏi`;
  return lang === 'en' ? m.replace(/(\d+) câu hỏi/g, '$1 questions').replace(/(\d+) phút/g, '$1 min') : m;
};
const courseMeta = (c, s) => `${c.chapters.length} ${s.chapters} · ${c.lessons.length} ${s.lessons} · ${s.free}`;
const note = (s) => (s.note ? `<p class="hv-note" lang="en">${icon('book')}<span>${esc(s.note)}</span></p>` : '');
const progress = (c, s, cls = '') => `<div class="hv-prog ${cls}" data-hv-prog="${esc(c.slug)}"><div class="hv-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${c.lessons.length}" aria-valuenow="0" aria-label="${esc(fill(s.done_of, { x: 0, n: c.lessons.length }))}"><i data-hv-bar style="width:0%"></i></div><span class="hv-prog-t" data-hv-count data-tpl="${esc(s.done_of)}">${esc(fill(s.done_of, { x: 0, n: c.lessons.length }))}</span></div>`;
const dataBlob = (courses, lang, extra = {}) => `<script type="application/json" id="hv-data">${JSON.stringify({ lang, s: S[lang], courses: Object.fromEntries(courses.map((c) => [c.slug, { title: c.title, lessons: c.lessons.map((l) => ({ id: l.id, slug: l.slug })) }])), base: appUrl(lang, BASE), ...extra }).replace(/</g, '\\u003c')}</script>`;
const lessonHref = (lang, c, l) => appUrl(lang, `${BASE}/${c.slug}/${l.slug}`);

// ------------------------------------------------------------------------------------------------ home
function home(lang, courses) {
  const s = S[lang];
  const cards = courses.map((c) => `<a class="hv-course" href="${appUrl(lang, `${BASE}/${c.slug}`)}" data-hv-course="${esc(c.slug)}">
<span class="hv-cover"><img src="${esc(c.cover)}" alt="" width="640" height="360" loading="lazy" decoding="async"></span>
<span class="hv-course-b"><span class="hv-course-t" lang="vi">${esc(c.title)}</span><span class="hv-course-d" lang="vi">${esc(c.desc)}</span><span class="hv-course-m">${esc(courseMeta(c, s))}</span>${progress(c, s)}</span></a>`).join('\n');
  return `<div class="ap-page hv" data-hv="home">
<header class="hv-head"><p class="hv-eyebrow">${icon('academy')}${esc(s.title)}</p><h1 class="hv-h1">${esc(s.h1)}</h1><p class="hv-sub">${esc(s.sub)}</p></header>
${note(s)}
<!--BCT-EDITORIAL-CATALOG-->
${courses.length ? `<div class="hv-courses">${cards}</div>` : `<p class="hv-note">${icon('book')}<span>${esc(s.soon)}</span></p>`}
${dataBlob(courses, lang)}
</div>`;
}

// ------------------------------------------------------------------------------------------------ course roadmap
function roadmap(lang, courses, c) {
  const s = S[lang];
  const chips = [`<button type="button" class="hv-chip is-on" aria-pressed="true" data-hv-chip="">${esc(s.all)}</button>`, ...c.chapters.map((ch, i) => `<button type="button" class="hv-chip" aria-pressed="false" data-hv-chip="${i}" lang="vi">${esc(ch)}</button>`)].join('');
  const cards = c.lessons.map((l) => `<a class="hv-lesson" href="${lessonHref(lang, c, l)}" data-hv-l="${esc(l.id)}" data-ch="${c.chapters.indexOf(l.chapter)}">
<span class="hv-lesson-top"><span class="hv-lesson-n">${icon('book')}${esc(s.lesson)} ${l.n}</span><span class="hv-done-badge">${icon('check')}${esc(s.done_badge)}</span></span>
<span class="hv-tag" lang="vi">${esc(l.tag)}</span><span class="hv-lesson-t" lang="vi">${esc(l.title)}</span><span class="hv-lesson-d" lang="vi">${esc(l.summary)}</span>
<span class="hv-lesson-f"><span>${esc(lessonMeta(l, lang))}</span>${icon('arrowRight')}</span></a>`).join('\n');
  return `<div class="ap-page hv" data-hv="course" data-course="${esc(c.slug)}">
<a class="hv-back" href="${appUrl(lang, BASE)}">${icon('chevronLeft')}${esc(s.back_home)}</a>
<header class="hv-chead"><img class="hv-chead-img" src="${esc(c.cover)}" alt="" width="640" height="360" decoding="async">
<div class="hv-chead-b"><p class="hv-eyebrow">${icon('academy')}${esc(s.title)}</p><h1 class="hv-h1" lang="vi">${esc(c.title)}</h1><p class="hv-sub" lang="vi">${esc(c.desc)}</p><p class="hv-course-m">${esc(courseMeta(c, s))}</p>
${progress(c, s, 'is-lg')}
<a class="ap-btn hv-start" href="${lessonHref(lang, c, c.lessons[0])}" data-hv-start data-l-start="${esc(s.start)}" data-l-resume="${esc(s.resume)}" data-l-review="${esc(s.review)}">${esc(s.start)}${icon('arrowRight')}</a></div></header>
${note(s)}
${c.chapters.length > 1 ? `<div class="hv-chips" role="group" aria-label="${esc(s.filter)}">${chips}</div>` : ''}
<div class="hv-lessons" data-hv-lessons>${cards}</div>
${dataBlob(courses, lang)}
</div>`;
}

// ------------------------------------------------------------------------------------------------ lesson reader
function quizHtml(lang, l) {
  const s = S[lang];
  if (!l.quiz || !l.quiz.length) return '';
  const qs = l.quiz.map((q, i) => `<fieldset class="hv-q" data-q="${i}" data-answer="${q.answer}">
<legend><span class="hv-qn">${esc(s.question)} ${i + 1}</span><span class="hv-qt">${esc(q.q)}</span></legend>
<div class="hv-opts">${q.options.map((o, k) => `<label class="hv-opt"><input type="radio" name="hv-q${i}" value="${k}"><span class="hv-letter" aria-hidden="true">${'ABCD'[k]}</span><span class="hv-opt-t"><span class="hv-sr">${'ABCD'[k]}. </span>${esc(o)}</span></label>`).join('')}</div>
<div class="hv-fb" data-fb aria-live="polite" hidden><p class="hv-fb-t" data-fb-t></p>${q.explain ? `<div class="hv-fb-x">${resolve(q.explain, lang)}</div>` : ''}</div>
</fieldset>`).join('\n');
  return `<section class="hv-quiz" aria-labelledby="hv-quiz-h" data-hv-quiz data-n="${l.quiz.length}">
<div class="hv-quiz-head"><h2 id="hv-quiz-h">${esc(s.quiz)}</h2><span class="hv-score" data-hv-score data-tpl="${esc(s.score)}">${esc(fill(s.score, { x: 0, n: l.quiz.length }))}</span></div>
<p class="hv-quiz-hint">${esc(s.quiz_hint)}</p>
<div lang="vi">${qs}</div>
<button type="button" class="ap-btn-ghost is-sm hv-retry" data-hv-retry hidden>${esc(s.retry)}</button>
</section>`;
}

function selfCheckHtml(lang, l) {
  const s = S[lang];
  if (!l.selfCheck || !l.selfCheck.length) return '';
  return `<section class="hv-checks" aria-label="${esc(s.selfcheck)}"><h3>${esc(s.selfcheck)}</h3>${l.selfCheck.map((c) => `<details class="hv-check"><summary><span class="hv-check-q">${esc(c.q)}</span><span class="hv-check-btn"><span class="hv-show">${esc(s.reveal)}</span><span class="hv-hide">${esc(s.hide)}</span></span></summary><div class="hv-check-a">${resolve(c.a, lang)}</div></details>`).join('')}</section>`;
}

const dosHtml = (html) => {
  const parts = html.split(/(?=<h2>)/).filter((p) => p.trim());
  return parts.length === 2 ? `<div class="hv-dos">${parts.map((p, i) => `<section class="hv-dos-col ${i ? 'is-dont' : 'is-do'}">${p}</section>`).join('')}</div>` : html;
};

function galleryHtml(lang, items) {
  const s = S[lang];
  if (!items || !items.length) return '';
  const cur = Math.max(0, items.findIndex((g) => g.on));
  const g = items[cur];
  return `<figure class="hv-gallery" data-hv-gallery data-items="${esc(JSON.stringify(items.map(({ label, src, w, h, caption }) => ({ label, src, w, h, caption }))))}" data-cur="${cur}">
<div class="hv-gal-btns" role="group" aria-label="${esc(s.gallery)}">${items.map((it, i) => `<button type="button" class="hv-gal-b${i === cur ? ' is-on' : ''}" aria-pressed="${i === cur}" data-i="${i}">${esc(it.label)}</button>`).join('')}</div>
<button type="button" class="hv-gal-stage" data-hv-zoom aria-label="${esc(s.zoom)}"><img src="${esc(g.src)}" alt="${esc(g.label)}"${g.w ? ` width="${g.w}" height="${g.h}"` : ''} decoding="async" data-gal-img></button>
<div class="hv-gal-bar"><button type="button" class="hv-gal-nav" data-gal-step="-1" aria-label="${esc(s.prev_img)}">${icon('chevronLeft')}</button><span class="hv-gal-count" aria-live="polite" data-gal-count>${cur + 1}/${items.length} · ${esc(g.label)}</span><button type="button" class="hv-gal-nav" data-gal-step="1" aria-label="${esc(s.next_img)}">${icon('chevronRight')}</button></div>
<figcaption data-gal-cap>${esc(g.caption)}</figcaption>
<dialog class="hv-zoom" data-gal-dialog aria-label="${esc(s.zoom)}"><form method="dialog"><button class="hv-zoom-x" aria-label="${esc(s.close)}">${icon('x')}</button></form><img src="${esc(g.src)}" alt="${esc(g.label)}" data-gal-zimg><p data-gal-zcap>${esc(g.caption)}</p></dialog>
</figure>`;
}

function reader(lang, courses, c, full, idx) {
  const s = S[lang];
  const l = full.lessons[idx];
  const prev = full.lessons[idx - 1], next = full.lessons[idx + 1];
  const groups = c.chapters.length ? c.chapters : [''];
  const toc = groups.map((ch) => {
    const ls = c.lessons.filter((x) => (ch ? x.chapter === ch : true));
    if (!ls.length) return '';
    return `${ch ? `<p class="hv-toc-ch" lang="vi">${esc(ch)}</p>` : ''}<ol class="hv-toc-list">${ls.map((x) => `<li><a href="${lessonHref(lang, c, x)}" data-hv-l="${esc(x.id)}"${x.id === l.id ? ' aria-current="page" class="is-cur"' : ''}><span class="hv-toc-n">${x.n}</span><span class="hv-toc-t" lang="vi">${esc(x.title)}</span>${icon('check', 'hv-toc-ok')}</a></li>`).join('')}</ol>`;
  }).join('');

  let main = '';
  if (full.kind === 'tabs') {
    const tabs = l.tabs;
    const label = (t) => (lang === 'en' ? TAB_EN[t.key] || t.name : t.name);
    main = `<div class="hv-tabs" role="tablist" aria-label="${esc(s.tabs)}">${tabs.map((t, i) => `<button type="button" role="tab" class="hv-tab" id="hv-tab-${t.key}" aria-controls="hv-panel-${t.key}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-tab="${t.key}">${esc(label(t))}</button>`).join('')}</div>
${tabs.map((t, i) => `<section role="tabpanel" class="hv-panel" id="hv-panel-${t.key}" aria-labelledby="hv-tab-${t.key}" tabindex="0"${i === 0 ? '' : ' hidden'}><div class="hv-prose" lang="vi">${t.key === 'dos' ? dosHtml(resolve(t.html, lang)) : resolve(t.html, lang)}</div>${t.key === 'practice' ? `<div lang="vi">${selfCheckHtml(lang, l)}</div>` : ''}</section>`).join('\n')}
${quizHtml(lang, l)}`;
  } else if (full.kind === 'gallery') {
    main = `<div class="hv-prose" lang="vi">${resolve(l.html, lang).replace('<!--GALLERY-->', galleryHtml(lang, l.gallery))}</div>`;
  } else {
    main = `<div class="hv-prose" lang="vi">${resolve(l.html, lang)}</div>
${quizHtml(lang, l)}
${l.quizFallback ? `<details class="hv-fallback"><summary>${esc(s.answers)}</summary><div class="hv-prose" lang="vi">${resolve(l.quizFallback, lang)}</div></details>` : ''}
${l.tail ? `<div class="hv-prose hv-tail" lang="vi">${resolve(l.tail, lang)}</div>` : ''}`;
  }
  const pager = `<nav class="hv-pager" aria-label="${esc(s.prev)} / ${esc(s.next)}">${prev ? `<a class="hv-pg is-prev" href="${lessonHref(lang, c, prev)}" rel="prev">${icon('chevronLeft')}<span><small>${esc(s.prev)}</small><span lang="vi">${esc(prev.title)}</span></span></a>` : '<span></span>'}${next ? `<a class="hv-pg is-next" href="${lessonHref(lang, c, next)}" rel="next" data-hv-next><span><small>${esc(s.next)}</small><span lang="vi">${esc(next.title)}</span></span>${icon('chevronRight')}</a>` : '<span></span>'}</nav>`;

  return `<div class="ap-page hv hv-reader" data-hv="lesson" data-course="${esc(c.slug)}" data-lesson="${esc(l.id)}">
<a class="hv-back" href="${appUrl(lang, `${BASE}/${c.slug}`)}">${icon('chevronLeft')}<span lang="vi">${esc(c.title)}</span></a>
<header class="hv-hero"><p class="hv-eyebrow">${icon('academy')}<span lang="vi">${esc(c.title)}</span> · ${esc(s.lesson)} ${l.n}</p><h1 class="hv-h1" lang="vi">${esc(l.title)}</h1><p class="hv-sub" lang="vi">${esc(l.desc)}</p>${progress(c, s)}</header>
${note(s)}
<div class="hv-layout">
<aside class="hv-side"><details class="hv-toc" open data-hv-toc><summary><span>${esc(s.toc)}</span><span class="hv-toc-c" data-hv-tocc>0/${c.lessons.length}</span>${icon('chevronDown', 'hv-toc-chev')}</summary><nav aria-label="${esc(s.toc)}">${toc}</nav></details></aside>
<article class="hv-main">
${main}
<div class="hv-actions"><button type="button" class="ap-btn is-lg hv-complete" data-hv-complete aria-pressed="false" data-l-todo="${esc(s.complete)}" data-l-done="${esc(s.completed)}">${icon('checkCircle')}<span data-hv-complete-l>${esc(s.complete)}</span></button></div>
${pager}
</article>
</div>
${dataBlob(courses, lang)}
</div>`;
}

// ------------------------------------------------------------------------------------------------ build
export default async (ctx) => {
  const idx = read('index.json');
  // Owner 2026-12-03: only the first course was published. Owner 2026-12-18: unpublished it (a new course is being written);
  // add slugs here to publish a course (the data files stay in src/data/academy).
  const SHOW = new Set([]);
  const courses = idx.courses.filter((c) => SHOW.has(c.slug));
  const out = [];
  const page = (lang, path, title, body, description = '') => appPage(ctx, { wrap: false, lang, path, title, description, body, css: CSS, modules: JS, bodyClass: 'hv-page' });
  out.push(...both((lang) => page(lang, BASE, `${S[lang].h1}`, home(lang, courses), S[lang].sub)));
  for (const c of courses) {
    const full = read(`${c.slug}.json`);
    out.push(...both((lang) => page(lang, `${BASE}/${c.slug}`, `${c.title} · ${S[lang].title}`, roadmap(lang, courses, c), c.desc)));
    full.lessons.forEach((l, i) => {
      out.push(...both((lang) => page(lang, `${BASE}/${c.slug}/${l.slug}`, `${l.title} · ${S[lang].title}`, reader(lang, courses, c, full, i), l.desc)));
    });
  }
  return out;
};
