import { $, L, esc, adminHref } from '../core.js';
import { consult } from './customers.js';
import { feedback } from './extra.js';
import { icon } from '../ui.js';

export function inbox(ctx) {
  const tabs = [
    ['feedback', L('Góp ý website', 'Website feedback'), feedback, 'chat'],
    ['consult', L('Đăng ký tư vấn', 'Consult requests'), consult, 'users'],
  ];
  const [active, , screen] = tabs.find(([key]) => key === ctx.query.get('tab')) || tabs[0];
  const nav = tabs.map(([key, label, , ic]) => `<a class="ad-tab" href="${adminHref(`/admin/inbox?tab=${key}`)}" data-nav${active === key ? ' aria-current="page"' : ''}>${icon(ic)}${esc(label)}</a>`).join('');
  ctx.el.innerHTML = `<nav class="ad-tabs ad-inbox-tabs" aria-label="${esc(L('Góp ý và tư vấn', 'Feedback and consultations'))}">${nav}</nav><div data-inbox-panel></div>`;
  return screen({ ...ctx, el: $('[data-inbox-panel]', ctx.el) });
}
