import { $, L, esc, adminHref } from '../core.js';
import { consult } from './customers.js';
import { supportInbox } from './support.js';
import { feedback } from './extra.js';

export function inbox(ctx) {
  const tabs = [
    ['tickets', L('Yêu cầu hỗ trợ', 'Support tickets'), supportInbox],
    ['feedback', L('Góp ý website', 'Website feedback'), feedback],
    ['consult', L('Đăng ký tư vấn', 'Consult requests'), consult],
  ];
  const [active, , screen] = tabs.find(([key]) => key === ctx.query.get('tab')) || tabs[0];
  const nav = tabs.map(([key, label]) => `<a class="${active === key ? 'ad-btn' : 'ad-btn-2'}" href="${adminHref(`/admin/inbox?tab=${key}`)}"${active === key ? ' aria-current="page"' : ''}>${esc(label)}</a>`).join('');
  ctx.el.innerHTML = `<nav class="ad-row" style="gap:.5rem;flex-wrap:wrap;margin-bottom:1rem" aria-label="${esc(L('Loại yêu cầu', 'Request type'))}">${nav}</nav><div data-inbox-panel></div>`;
  return screen({ ...ctx, el: $('[data-inbox-panel]', ctx.el) });
}
