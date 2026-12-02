// BackComTrader /app — Academy: catalogue, course, lesson, quiz (source /dashboard/academy/**). Ledger APP-22…APP-25, APP-114.
// Pages are generated for the course/lesson/quiz slugs known at build time (demo catalogue in mock/academy.json);
// the content itself is always fetched at runtime from GET /api/user/academy/... so a live backend can change it.
// A future Node backend should rewrite unknown /app/academy/<slug>[/<lesson>|/quiz/<id>] to the matching "_" template.
import { appPage, both } from './_shell.mjs';
import { T, esc, icon, pageHead, skel, mock, KIT_CSS, KIT_JS, link } from './tools-kit.mjs';

const NS = ['dashboard/academy'];
const CSS = [KIT_CSS, '/assets/css/app/academy.css'];
const JS = [KIT_JS, '/assets/js/app/academy.js'];

function catalogue(lang) {
  const t = T(lang);
  const a = (k) => t(`dashboard/academy:${k}`);
  const levels = ['all', 'beginner', 'intermediate', 'advanced'];
  return `<div class="ap-page ac" data-ac="catalogue">
<div class="ac-cat-head">${pageHead({ title: a('title'), sub: a('description') })}
<label class="pk-search ac-search">${icon('search')}<input type="search" data-ac-search placeholder="${esc(a('search'))}" aria-label="${esc(a('search'))}"></label></div>
<div class="ac-filters"><div class="pk-seg is-boxed" role="group"><button type="button" class="pk-seg-b is-solid is-on" aria-pressed="true" data-scope="all">${esc(a('all_courses'))}</button><button type="button" class="pk-seg-b is-solid" aria-pressed="false" data-scope="mine">${esc(a('my_courses'))}</button></div>
<div class="ac-levels" role="group">${levels.map((l, i) => `<button type="button" class="pk-pill${i === 0 ? ' is-on' : ''}" aria-pressed="${i === 0}" data-level="${l}">${esc(a(`level.${l}`))}</button>`).join('')}</div></div>
<div class="ac-grid" data-ac-grid>${[0, 1].map(() => `<div class="ap-card ac-card is-skel">${skel('ac-cover-skel')}<div class="ac-card-b">${skel('is-h4 is-w24')}${skel('is-h6 is-wfull')}${skel('is-h12 is-wfull')}</div></div>`).join('')}</div>
</div>`;
}

function course(lang, slug) {
  const t = T(lang);
  return `<div class="ap-page ac" data-ac="course" data-slug="${esc(slug)}">
<a class="pk-back" href="${link(lang, '/academy')}">${icon('arrowRight', 'is-flip')}${esc(t('dashboard/academy:back'))}</a>
<div class="ac-course" data-ac-course><div class="ac-course-main">${skel('is-h4 is-w24')}${skel('is-h9 is-wfull')}${skel('is-h16 is-wfull')}${skel('ac-hero-skel')}</div><aside class="ac-course-side">${skel('is-h28 is-wfull')}</aside></div>
</div>`;
}

function lesson(lang, slug, lessonSlug) {
  return `<div class="ap-page ac" data-ac="lesson" data-slug="${esc(slug)}" data-lesson="${esc(lessonSlug)}"><div class="ac-lesson" data-ac-lesson>${skel('is-h4 is-w44')}${skel('is-h9 is-wfull')}${skel('is-h40 is-wfull')}</div></div>`;
}

function quiz(lang, slug, id) {
  return `<div class="ap-page ac" data-ac="quiz" data-slug="${esc(slug)}" data-quiz="${esc(id)}"><div class="ac-quiz" data-ac-quiz>${skel('is-h4 is-w44')}${skel('is-h9 is-w44')}${skel('is-h40 is-wfull')}</div></div>`;
}

export default async (ctx) => {
  const M = mock('academy');
  const courses = M['GET /user/academy/courses'].data.courses;
  const out = [];
  const page = (lang, path, title, body) => appPage(ctx, { wrap: false, lang, path, title, body, css: CSS, modules: JS, i18n: NS, bodyClass: 'ac-page' });
  out.push(...both((lang) => page(lang, '/academy', T(lang)('dashboard/academy:title'), catalogue(lang))));
  for (const c of courses) {
    const detail = M[`GET /user/academy/courses/${c.slug}`];
    out.push(...both((lang) => page(lang, `/academy/${c.slug}`, lang === 'vi' ? c.title_vi : c.title, course(lang, c.slug))));
    for (const l of (detail && detail.data.lessons) || []) {
      out.push(...both((lang) => page(lang, `/academy/${c.slug}/${l.slug}`, lang === 'vi' ? l.title_vi : l.title, lesson(lang, c.slug, l.slug))));
    }
    for (const q of (detail && detail.data.quizzes) || []) {
      out.push(...both((lang) => page(lang, `/academy/${c.slug}/quiz/${q.id}`, lang === 'vi' ? q.title_vi : q.title, quiz(lang, c.slug, q.id))));
    }
  }
  // Generic templates for slugs the build does not know (backend rewrite target).
  out.push(...both((lang) => page(lang, '/academy/_course', T(lang)('dashboard/academy:title'), course(lang, ''))));
  out.push(...both((lang) => page(lang, '/academy/_lesson', T(lang)('dashboard/academy:title'), lesson(lang, '', ''))));
  out.push(...both((lang) => page(lang, '/academy/_quiz', T(lang)('dashboard/academy:title'), quiz(lang, '', ''))));
  return out;
};
