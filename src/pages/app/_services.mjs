// BackComTrader /app — shared building blocks of the Bot EA group's service pages (owner 2026-12-03):
// Thuê VPS (src/pages/app/vps.mjs) and Trade quỹ (src/pages/app/trade-quy.mjs). Same look as the Bot EA page (gold hero,
// app cards), mobile first. Styles: assets/css/app/services.css. The request form posts to POST /api/consult
// (server/routes/consult.mjs, source "vps" / "trade-quy"; the plan / broker / experience / note go in the lead note) and is
// wired by assets/js/app/services.js (prefill from the signed-in user, validation, success / error states).
import { appPage, esc, icon } from './_shell.mjs';
import { muse } from './tools-kit.mjs';
import { BRAND } from '../../config/brand.mjs';

export const TELEGRAM = BRAND.handles.telegramSupport;

const ok = icon('checkCircle', 'sv-tick');

/** Partner (affiliate) button: gold, new tab, rel sponsored, tracked. p = {href, label, trackId}. */
export const partnerBtn = (p, cls = '') => `<a class="ap-btn sv-partner-btn${cls ? ' ' + cls : ''}" href="${esc(p.href)}" target="_blank" rel="noopener sponsored" data-track="cta_click" data-track-id="${esc(p.trackId)}">${icon('external')}<span>${esc(p.label)}</span></a>`;
/** Partner line + affiliate disclosure under a partner button. */
export const partnerNote = (p) => `<p class="sv-partner-note">${icon('shield', 'sv-partner-ic')}<span><b>${esc(p.note)}</b> <span class="sv-disclose">${esc(p.disclosure)}</span></span></p>`;

/** Hero: eyebrow, title (gold tail), lead, ticked points, CTA to the form + Telegram (or, with s.partner, the partner
 * link first and the form as the second option). */
export function hero(s) {
  if (s.partner) {
    return `<section class="sv-hero keep-dark" aria-labelledby="sv-h1">
  <span class="sv-hero-glow" aria-hidden="true"></span>
  <div class="sv-hero-main">
    <p class="sv-eyebrow"><img src="/assets/img/brand/logo-mark.svg" alt="" width="16" height="16">${esc(s.eyebrow)}</p>
    <h1 id="sv-h1" class="sv-h1">${esc(s.h1a)} <span class="sv-gold">${esc(s.h1b)}</span></h1>
    <p class="sv-lead">${esc(s.lead)}</p>
    <ul class="sv-points" role="list">${s.points.map((p) => `<li>${ok}<span>${esc(p)}</span></li>`).join('')}</ul>
    <div class="sv-cta-row">${partnerBtn(s.partner, 'sv-cta')}<a class="ap-btn-ghost sv-cta-2" href="#sv-form" data-sv-jump>${icon('settings')}<span>${esc(s.ctaForm)}</span></a></div>
    ${partnerNote(s.partner)}
  </div>
</section>`;
  }
  return heroPlain(s);
}
function heroPlain(s) {
  return `<section class="sv-hero keep-dark" aria-labelledby="sv-h1">
  <span class="sv-hero-glow" aria-hidden="true"></span>
  <div class="sv-hero-main">
    <p class="sv-eyebrow"><img src="/assets/img/brand/logo-mark.svg" alt="" width="16" height="16">${esc(s.eyebrow)}</p>
    <h1 id="sv-h1" class="sv-h1">${esc(s.h1a)} <span class="sv-gold">${esc(s.h1b)}</span></h1>
    <p class="sv-lead">${esc(s.lead)}</p>
    <ul class="sv-points" role="list">${s.points.map((p) => `<li>${ok}<span>${esc(p)}</span></li>`).join('')}</ul>
    <div class="sv-cta-row">
      <a class="ap-btn sv-cta" href="#sv-form" data-sv-jump>${icon('send')}<span>${esc(s.ctaForm)}</span></a>
      <a class="ap-btn-ghost sv-cta-2" href="${TELEGRAM}" target="_blank" rel="noopener" data-track="cta_click" data-track-id="${esc(s.trackId)}_telegram">${icon('telegram')}<span>${esc(s.ctaTg)}</span></a>
    </div>
  </div>
</section>`;
}

/** Section header. */
export const secHead = (id, title, sub) => `<header class="sv-sec-h"><h2 id="${id}" class="sv-h2">${esc(title)}</h2>${sub ? `<p class="sv-sub">${esc(sub)}</p>` : ''}</header>`;

/** Feature cards: [{img, t, d}] (img = 3D icon name). */
export function features(id, title, sub, items, cls = '') {
  return `<section class="sv-sec" aria-labelledby="${id}">${secHead(id, title, sub)}
  <ul class="sv-feats${cls ? ' ' + cls : ''}" role="list">${items.map((f) => `<li class="ap-card sv-feat">${muse(f.img, 40)}<p class="sv-feat-t">${esc(f.t)}</p><p class="sv-feat-d">${esc(f.d)}</p></li>`).join('')}</ul>
</section>`;
}

/** Numbered steps: [{t, d}]. */
export function steps(id, title, sub, items) {
  return `<section class="ap-card sv-sec sv-steps-card" aria-labelledby="${id}">${secHead(id, title, sub)}
  <ol class="sv-steps">${items.map((x, i) => `<li class="sv-step"><span class="sv-step-n">${i + 1}</span><div class="sv-step-b"><p class="sv-step-t">${esc(x.t)}</p><p class="sv-step-d">${esc(x.d)}</p></div></li>`).join('')}</ol>
</section>`;
}

/** Ticked checklist card: [{t, d}]. */
export function checklist(id, title, sub, items, note = '') {
  return `<section class="ap-card sv-sec sv-check-card" aria-labelledby="${id}">${secHead(id, title, sub)}
  <ul class="sv-check" role="list">${items.map((x) => `<li>${ok}<div><p class="sv-check-t">${esc(x.t)}</p><p class="sv-check-d">${esc(x.d)}</p></div></li>`).join('')}</ul>${note ? `<p class="sv-note">${icon('alert')}<span>${esc(note)}</span></p>` : ''}
</section>`;
}

/** FAQ (native <details>, keyboard friendly, no JS). */
export function faq(id, title, items) {
  return `<section class="sv-sec" aria-labelledby="${id}">${secHead(id, title)}
  <div class="ap-card sv-faq">${items.map(([q, a]) => `<details class="sv-qa"><summary>${esc(q)}${icon('chevronDown', 'sv-qa-chev')}</summary><p>${esc(a)}</p></details>`).join('')}</div>
</section>`;
}

/** Risk / honesty note. */
export const risk = (text, box = false) => `<p class="sv-risk${box ? ' is-box' : ''}"${box ? ' role="note"' : ''}>${icon('alert')}<span>${esc(text)}</span></p>`;

/**
 * Request form. fields: [{name, label, type, required, options: [[value, label]], placeholder, autocomplete, note, exchange, wide}]
 * note: label used when the value is written into the lead note; exchange: the value is also sent as the lead's broker.
 */
export function leadForm(s, source, fields) {
  const field = (f) => {
    const req = f.required ? ' required' : '';
    const star = f.required ? ' <b aria-hidden="true">*</b>' : ` <i>${esc(s.optional)}</i>`;
    const id = `sv-f-${f.name}`;
    const data = `${f.note ? ` data-note="${esc(f.note)}"` : ''}${f.exchange ? ' data-exchange' : ''}`;
    let ctl;
    if (f.type === 'select') ctl = `<select class="sv-input" id="${id}" name="${f.name}"${req}${data}><option value="">${esc(s.choose)}</option>${f.options.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select>`;
    else if (f.type === 'textarea') ctl = `<textarea class="sv-input" id="${id}" name="${f.name}" rows="3" maxlength="600" placeholder="${esc(f.placeholder || '')}"${req}${data}></textarea>`;
    else ctl = `<input class="sv-input" id="${id}" name="${f.name}" type="${f.type || 'text'}" maxlength="${f.max || 80}"${f.autocomplete ? ` autocomplete="${f.autocomplete}"` : ''}${f.inputmode ? ` inputmode="${f.inputmode}"` : ''} placeholder="${esc(f.placeholder || '')}"${req}${data}>`;
    return `<div class="sv-field${f.wide ? ' is-wide' : ''}"><label class="sv-label" for="${id}">${esc(f.label)}${star}</label>${ctl}<p class="sv-ferr" data-ferr="${f.name}" hidden></p></div>`;
  };
  return `<section class="ap-card sv-form-card" id="sv-form" aria-labelledby="sv-form-h">
  <div class="sv-form-head">${muse('bc-ic-contact', 44)}<div>${secHead('sv-form-h', s.formTitle, s.formSub)}</div></div>
  <form class="sv-form" data-sv-form data-source="${esc(source)}" novalidate>
    <div class="sv-grid">${fields.map(field).join('')}</div>
    <div class="sv-hp" aria-hidden="true"><label>Website<input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
    <p class="sv-form-err" data-sv-err role="alert" hidden></p>
    <div class="sv-form-foot"><button type="submit" class="ap-btn sv-submit">${icon('send')}<span>${esc(s.submit)}</span></button><p class="sv-privacy">${esc(s.privacy)}</p></div>
  </form>
  <div class="sv-done" data-sv-done tabindex="-1" hidden>
    <span class="sv-done-ic" aria-hidden="true">${icon('checkCircle')}</span>
    <p class="sv-done-t">${esc(s.doneTitle)}</p>
    <p class="sv-done-d">${esc(s.doneText)}</p>
    <div class="sv-done-a"><a class="ap-btn" href="${TELEGRAM}" target="_blank" rel="noopener">${icon('telegram')}<span>${esc(s.doneTg)}</span></a><button type="button" class="ap-btn-ghost" data-sv-again>${esc(s.again)}</button></div>
  </div>
</section>`;
}

/** Client strings shared by both forms (assets/js/app/services.js). */
export const FORM_STRINGS = {
  vi: {
    optional: '(không bắt buộc)', choose: 'Chọn…', submit: 'Gửi yêu cầu', sending: 'Đang gửi…',
    privacy: 'Chúng tôi chỉ dùng thông tin này để liên hệ tư vấn cho bạn.',
    doneTitle: 'Đã nhận yêu cầu của bạn', doneText: 'Đội ngũ BackComTrader sẽ liên hệ qua Zalo hoặc Telegram trong giờ làm việc (thường trong 24 giờ). Cần gấp? Nhắn ngay cho chúng tôi trên Telegram.',
    doneTg: 'Nhắn Telegram', again: 'Gửi yêu cầu khác',
    errName: 'Nhập họ tên (tối đa 80 ký tự).', errEmail: 'Email chưa đúng định dạng.', errPhone: 'Nhập số điện thoại / Zalo (6–15 chữ số).',
    errTelegram: 'Username Telegram chưa hợp lệ.', errRequired: 'Vui lòng chọn mục này.',
    errFix: 'Kiểm tra lại các ô được đánh dấu.', errRate: 'Bạn đã gửi nhiều yêu cầu. Vui lòng thử lại sau ít phút hoặc nhắn Telegram.',
    errSend: 'Chưa gửi được yêu cầu. Thử lại hoặc nhắn cho chúng tôi trên Telegram.',
  },
  en: {
    optional: '(optional)', choose: 'Choose…', submit: 'Send request', sending: 'Sending…',
    privacy: 'We only use these details to get back to you about your request.',
    doneTitle: 'Request received', doneText: 'The BackComTrader team will contact you on Zalo or Telegram during working hours (usually within 24 hours). In a hurry? Message us on Telegram now.',
    doneTg: 'Message us on Telegram', again: 'Send another request',
    errName: 'Enter your name (up to 80 characters).', errEmail: 'Enter a valid e-mail address.', errPhone: 'Enter your phone / Zalo number (6–15 digits).',
    errTelegram: 'That Telegram username is not valid.', errRequired: 'Please choose an option.',
    errFix: 'Please check the highlighted fields.', errRate: 'You have sent several requests. Please try again in a few minutes or message us on Telegram.',
    errSend: 'Could not send your request. Try again or message us on Telegram.',
  },
};

/** Contact fields shared by both forms (name, e-mail, phone / Zalo, Telegram). */
export const contactFields = (lang) => (lang === 'vi' ? [
  { name: 'name', label: 'Họ và tên', required: true, autocomplete: 'name', placeholder: 'Nguyễn Văn A' },
  { name: 'email', label: 'Email', type: 'email', required: true, autocomplete: 'email', max: 191, placeholder: 'ban@email.com' },
  { name: 'phone', label: 'Số điện thoại / Zalo', type: 'tel', required: true, autocomplete: 'tel', inputmode: 'tel', max: 32, placeholder: '09xx xxx xxx' },
  { name: 'telegram', label: 'Telegram', autocomplete: 'off', max: 64, placeholder: '@username' },
] : [
  { name: 'name', label: 'Full name', required: true, autocomplete: 'name', placeholder: 'Your name' },
  { name: 'email', label: 'E-mail', type: 'email', required: true, autocomplete: 'email', max: 191, placeholder: 'you@email.com' },
  { name: 'phone', label: 'Phone / Zalo', type: 'tel', required: true, autocomplete: 'tel', inputmode: 'tel', max: 32, placeholder: '+84 9xx xxx xxx' },
  { name: 'telegram', label: 'Telegram', autocomplete: 'off', max: 64, placeholder: '@username' },
]);

/** App page wrapper for a service page. */
export function servicePage(ctx, lang, { path, title, description, body, strings }) {
  const i18n = `<script type="application/json" data-sv-i18n>${JSON.stringify(strings).replace(/</g, '\\u003c')}</script>`;
  return appPage(ctx, {
    wrap: false, lang, path, title, description,
    body: `<div class="ap-page sv" data-sv>${i18n}${body}</div>`,
    css: ['/assets/css/app/services.css'], modules: ['/assets/js/app/services.js'],
  });
}

// Build walker imports every .mjs under src/pages: this module renders no pages itself.
export default async () => [];
