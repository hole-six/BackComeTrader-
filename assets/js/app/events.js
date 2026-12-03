/* BackComTrader /app — Events runtime (/events, source /dashboard/campaigns, ledger APP-20).
 * GET /api/campaigns -> {campaigns: [...]}; broker filter pills from the campaigns themselves; detail modal with the
 * campaign content (sanitised), dates and the "Join" link. Nothing is invented: no campaigns -> empty state.
 */
import { api, t, lang, appHref, fmt } from './api.js';
import { ready } from './shell.js';
import { $, $$, h, modal } from './tools.js';

const L = lang === 'vi' ? 'vi-VN' : 'en-US';
const day = (d) => { const x = new Date(d); return isNaN(x.getTime()) ? '' : x.toLocaleDateString(L, { day: '2-digit', month: '2-digit', year: 'numeric' }); };
/** ongoing | upcoming | ended for a campaign (null dates = open-ended). */
export function phase(c, now = Date.now()) {
  const s = c.start_date ? Date.parse(c.start_date) : NaN, e = c.end_date ? Date.parse(c.end_date) : NaN;
  if (!isNaN(s) && now < s) return 'upcoming';
  if (!isNaN(e) && now > e) return 'ended';
  return 'ongoing';
}
const view = (c) => {
  const vi = lang === 'vi';
  return {
    title: (vi && c.title_vi) || c.title || '',
    desc: (vi && c.description_vi) || c.description || '',
    content: (vi && c.content_vi) || c.content || '',
    thumb: fmt.assetUrl((vi && c.thumbnail_vi) || c.thumbnail) || '/assets/img/icons3d/bc-cover-plate.webp',
  };
};
function safeHtml(html) {
  const tpl = document.createElement('template'); tpl.innerHTML = String(html || '');
  const okTags = new Set(['P', 'B', 'STRONG', 'I', 'EM', 'U', 'BR', 'UL', 'OL', 'LI', 'A', 'H2', 'H3', 'H4', 'SPAN', 'IMG', 'BLOCKQUOTE']);
  const walk = (n) => {
    for (const c of Array.from(n.children)) {
      if (!okTags.has(c.tagName)) { c.replaceWith(...c.childNodes); continue; }
      for (const a of Array.from(c.attributes)) { const nm = a.name.toLowerCase(); if (!['href', 'src', 'alt', 'title'].includes(nm) || /^\s*javascript:/i.test(a.value)) c.removeAttribute(a.name); }
      if (c.tagName === 'A') { c.setAttribute('target', '_blank'); c.setAttribute('rel', 'noopener noreferrer'); }
      walk(c);
    }
  };
  walk(tpl.content); return tpl.innerHTML;
}

function open(c) {
  const v = view(c), link = String(c.link_to_post || '');
  const internal = /^\/(vi\/)?app\//.test(link), ext = /^https:\/\//i.test(link);
  const href = internal ? appHref(link.replace(/^\/(vi\/)?app/, '')) : ext ? link : '';
  const m = modal(`<div class="ev-m"><img class="ev-m-th" src="${h(v.thumb)}" alt="">
<h2 class="ev-m-t">${h(v.title)}</h2>
<p class="ev-m-d"><span>${h(t('dashboard:index.campaigns.card.start_date'))}: <b>${h(day(c.start_date) || '-')}</b></span><span>${h(t('dashboard:index.campaigns.card.end_date'))}: <b>${h(day(c.end_date) || '-')}</b></span></p>
<div class="ev-m-c">${safeHtml(v.content) || (v.desc ? `<p>${h(v.desc)}</p>` : '')}</div>
<div class="ev-m-f">${href ? `<a class="ap-btn is-lg" href="${h(href)}"${ext ? ' target="_blank" rel="noopener noreferrer"' : ''} data-pk-close>${h(t('app:campaign_join'))}</a>` : `<button type="button" class="ap-btn is-lg" data-pk-close>${h(t('app:campaign_close'))}</button>`}</div></div>`, { label: v.title, size: 'md' });
  return m;
}

async function init(root) {
  const grid = $('[data-ev-grid]', root), filters = $('[data-ev-filters]', root);
  const r = await api.get('/api/campaigns');
  if (!r.ok) { grid.innerHTML = `<p class="pk-dash">${h(t('app:events_failed'))}</p>`; return; }
  const list = (r.data && Array.isArray(r.data.campaigns) ? r.data.campaigns : []).slice()
    .sort((a, b) => ['ongoing', 'upcoming', 'ended'].indexOf(phase(a)) - ['ongoing', 'upcoming', 'ended'].indexOf(phase(b)) || Date.parse(b.start_date || 0) - Date.parse(a.start_date || 0));
  const brokers = [...new Map(list.filter((c) => c.exchange_id && c.exchange_name).map((c) => [String(c.exchange_id), c.exchange_name])).entries()];
  filters.insertAdjacentHTML('beforeend', brokers.map(([id, name]) => `<button type="button" class="pk-pill" aria-pressed="false" data-ex="${h(id)}">${h(name)}</button>`).join(''));
  filters.hidden = brokers.length === 0;
  let ex = '';
  const draw = () => {
    const shown = list.filter((c) => !ex || String(c.exchange_id) === ex);
    if (!shown.length) { grid.innerHTML = `<p class="pk-dash ev-empty">${h(t('app:events_empty'))}</p>`; return; }
    grid.innerHTML = shown.map((c) => {
      const v = view(c), ph = phase(c);
      return `<button type="button" class="ap-card ev-card is-${ph}" data-ev-id="${h(c.id)}"><span class="ev-th"><img src="${h(v.thumb)}" alt="" loading="lazy"></span>
<span class="ev-card-b"><span class="ev-tags"><span class="ev-ph is-${ph}">${h(t(`app:events_${ph}`))}</span>${c.exchange_name ? `<span class="ev-ex">${h(c.exchange_name)}</span>` : ''}</span>
<span class="ev-t">${h(v.title)}</span>${v.desc ? `<span class="ev-d">${h(v.desc)}</span>` : ''}
<span class="ev-dates">${h(day(c.start_date) || '…')} – ${h(day(c.end_date) || '…')}</span></span></button>`;
    }).join('');
  };
  filters.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ex]'); if (!b) return;
    ex = b.dataset.ex;
    $$('[data-ex]', filters).forEach((x) => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
    draw();
  });
  grid.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ev-id]'); if (!b) return;
    const c = list.find((x) => String(x.id) === b.dataset.evId); if (c) open(c);
  });
  draw();
}

const root = $('[data-ev]');
if (root) ready.then(() => init(root));
