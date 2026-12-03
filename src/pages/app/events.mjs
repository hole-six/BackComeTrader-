// BackComTrader /app — Events (source /dashboard/campaigns, ledger APP-20): every campaign from GET /api/campaigns,
// filtered by broker, with a detail modal. The dashboard "For you" box shows the first four and links here.
// Campaigns of hidden venues never reach the page (the API drops them); BackComTrader's own campaigns have no broker.
import { appPage, both } from './_shell.mjs';
import { T, esc, pageHead, skel, KIT_CSS, KIT_JS } from './tools-kit.mjs';

function body(lang) {
  const t = T(lang);
  return `<div class="ap-page ev" data-ev>
${pageHead({ title: t('app:events_title'), sub: t('app:events_sub') })}
<div class="ev-filters" role="group" aria-label="${esc(t('app:events_title'))}" data-ev-filters><button type="button" class="pk-pill is-on" aria-pressed="true" data-ex="">${esc(t('app:events_all'))}</button></div>
<div class="ev-grid" data-ev-grid>${[0, 1, 2].map(() => `<div class="ap-card ev-card is-skel">${skel('ev-th-skel')}<div class="ev-card-b">${skel('is-h4 is-w44')}${skel('is-h4 is-w24')}</div></div>`).join('')}</div>
</div>`;
}

export default async (ctx) => both((lang) => appPage(ctx, { wrap: false,
  lang, path: '/events', title: T(lang)('app:events_title'), body: body(lang),
  css: [KIT_CSS, '/assets/css/app/events.css'], modules: [KIT_JS, '/assets/js/app/events.js'], i18n: ['dashboard', 'common'],
}));
