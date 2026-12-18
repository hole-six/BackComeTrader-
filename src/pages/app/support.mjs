// BackComTrader /app — Support tickets (source /dashboard/support, /create, /[id]). Ledger APP-33…APP-35, APP-116.
// Demo only until the backend exists: tickets come from GET /api/user/tickets (mock/support.json in demo mode).
// Ticket detail pages are generated for the demo ids plus "1" (observed "Ticket not found." state) and a generic
// /support/_ticket template that reads the id from ?id= (backend rewrite target for /app/support/<id>).
import { appPage, both } from './_shell.mjs';
import { T, esc, icon, pageHead, skel, mock, KIT_CSS, KIT_JS, link } from './tools-kit.mjs';

const NS = ['dashboard/support'];
const CSS = [KIT_CSS, '/assets/css/app/support.css'];
const JS = [KIT_JS, '/assets/js/app/support.js'];
const CATS = ['general', 'account', 'rebate']; // 'withdraw' hidden (owner 2026-12-17)

function listBody(lang) {
  const t = T(lang);
  const s = (k) => t(`dashboard/support:${k}`);
  return `<div class="ap-page sp" data-sp="list">
${pageHead({ title: s('title'), sub: s('subtitle'), right: `<a class="ap-btn" href="${link(lang, '/support/new')}">${icon('plus')}<span>${esc(s('new'))}</span></a>` })}
<div data-sp-list><div class="pk-stack">${skel('is-h16 is-wfull')}${skel('is-h16 is-wfull')}</div></div>
</div>`;
}

function createBody(lang) {
  const t = T(lang);
  const c = (k) => t(`dashboard/support:create.${k}`);
  return `<div class="ap-page sp sp-narrow" data-sp="create">
<a class="pk-back" href="${link(lang, '/support')}">${icon('arrowRight', 'is-flip')}${esc(t('dashboard/support:back'))}</a>
<h1 class="pk-h1 sp-create-h">${esc(c('title'))}</h1>
<form class="ap-card sp-form" data-sp-form novalidate>
<label class="pk-field"><span class="ap-label">${esc(c('subject'))}</span><input class="ap-input" name="subject" maxlength="200" placeholder="${esc(c('subject_ph'))}" autocomplete="off"></label>
<div class="pk-field"><span class="ap-label" id="sp-cat-l">${esc(c('category'))}</span><div class="sp-cats" role="radiogroup" aria-labelledby="sp-cat-l">${CATS.map((k, i) => `<button type="button" role="radio" class="pk-chipbtn${i === 0 ? ' is-on' : ''}" aria-checked="${i === 0}" data-cat="${k}">${esc(t(`dashboard/support:category.${k}`))}</button>`).join('')}</div></div>
<label class="pk-field"><span class="ap-label">${esc(c('message'))}</span><textarea class="ap-input sp-msgbox" name="content" rows="6" placeholder="${esc(c('message_ph'))}"></textarea></label>
<div class="sp-form-foot"><button type="submit" class="ap-btn" data-sp-submit disabled>${esc(c('submit'))}</button></div>
</form></div>`;
}

function detailBody(lang, id) {
  const t = T(lang);
  return `<div class="ap-page sp sp-narrow" data-sp="detail" data-id="${esc(id)}">
<a class="pk-back" href="${link(lang, '/support')}">${icon('arrowRight', 'is-flip')}${esc(t('dashboard/support:back'))}</a>
<div data-sp-thread>${skel('is-h9 is-w44')}<div class="pk-stack">${skel('is-h16 is-wfull')}${skel('is-h16 is-wfull')}</div></div>
</div>`;
}

export default async (ctx) => {
  const M = mock('support');
  const ids = M['GET /user/tickets'].data.tickets.map((x) => String(x.id));
  const page = (lang, path, title, body) => appPage(ctx, { wrap: false, lang, path, title, body, css: CSS, modules: JS, i18n: NS });
  const out = [
    ...both((lang) => page(lang, '/support', T(lang)('dashboard/support:title'), listBody(lang))),
    ...both((lang) => page(lang, '/support/new', T(lang)('dashboard/support:create.title'), createBody(lang))),
    ...both((lang) => page(lang, '/support/_ticket', T(lang)('dashboard/support:title'), detailBody(lang, ''))),
    ...both((lang) => page(lang, '/support/ticket', T(lang)('dashboard/support:title'), detailBody(lang, ''))), // ?id=<n> (real tickets)
  ];
  for (const id of [...ids, '1']) out.push(...both((lang) => page(lang, `/support/${id}`, T(lang)('dashboard/support:title'), detailBody(lang, id))));
  return out;
};
