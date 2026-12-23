/* BackComTrader admin: /admin/ai — "Trợ Lý AI" (owner request 2026-12-23). The AI customer-care assistant "Lisa":
 * Tổng quan (budget, spend, stats, last 30 days, spend by scope, test box) · Hội thoại (conversations, "Dạy lại") ·
 * Kiến thức (manual entries + site pages, reindex) · Cài đặt (on/off, name, budget, multiplier, per-scope roles).
 * Contract: docs/ai-assistant.md (/api/admin/ai/*). Owner rule: "Đã chi" (spent_usd) is the shown spend = real provider
 * cost × multiplier, computed by the server; the browser never recomputes it. The tab lives in ?tab= (reload keeps it).
 * OWNER: ai-assistant. */
import { $, $$, esc, L, fmt, debounce } from '../core.js';
import { api, errText } from '../api.js';
import { plainMd, renderMd } from '../../app/indicator-md.js';
import { badge, confirm, empty, errorBox, icon, openDialog, pageHeader, searchHtml, tabsHtml, toast, toastErr } from '../ui.js';

const BASE = '/api/admin/ai';
const SCOPES = ['site', 'blog', 'broker', 'app', 'bot_ea', 'chart', 'signal', 'admin'];
const SCOPE_LABEL = {
  site: L('Trang chung', 'General pages'), blog: L('Blog & Học viện', 'Blog & Academy'), broker: L('Trang sàn', 'Broker pages'),
  app: L('Khu khách hàng', 'Customer area'), bot_ea: L('Bot EA & Chỉ báo', 'Bot EA & Indicators'), chart: L('Biểu đồ', 'Charts'),
  signal: L('Tín hiệu', 'Signals'), admin: L('Quản trị', 'Admin'), all: L('Mọi trang', 'All pages'),
};
// a typical page per scope for the test box (the server resolves the scope from the path)
const SAMPLE_PATH = { site: '/vi', blog: '/vi/blog', broker: '/vi/broker/exness', app: '/vi/app/dashboard', bot_ea: '/vi/app/bot-ea', chart: '/vi/bieu-do', signal: '/vi/tin-hieu', admin: '/admin' };
const STATUS = {
  on: [L('Đang bật', 'On'), 'success'], off: [L('Đã tắt', 'Off'), 'muted'],
  no_key: [L('Chưa có khóa API', 'No API key'), 'warn'], budget_reached: [L('Hết ngân sách', 'Budget reached'), 'danger'],
};
const TABS = [['overview', L('Tổng quan', 'Overview')], ['conversations', L('Hội thoại', 'Conversations')], ['knowledge', L('Kiến thức', 'Knowledge')], ['settings', L('Cài đặt', 'Settings')]];
const BODY_MAX = 8000;

const scopeLabel = (s) => SCOPE_LABEL[s] || String(s || '—');
const n0 = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
/** USD for display: 2 decimals, 4 when the amount is below one cent ($0.0032). */
export function usd(v) {
  const x = n0(v); const a = Math.abs(x);
  const s = a > 0 && a < 0.01 ? a.toFixed(4) : a.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (x < 0 ? '-$' : '$') + s;
}
const num = (v) => fmt.num(n0(v));
const dayLabel = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || '')); return m ? `${m[3]}/${m[2]}` : esc(d); };
const safeHref = (u) => { const s = String(u || '').trim(); return /^https?:\/\/[^\s"'<>]+$/i.test(s) || /^\/(?!\/)[^\s"'<>]*$/.test(s) ? s : ''; };
const statusBadge = (st) => { const [label, tn] = STATUS[st] || [String(st || '—'), 'muted']; return badge(st || 'off', label, tn); };
const userText = (u) => (u ? (u.name || u.email || '#' + u.id) : L('Khách', 'Guest'));

function failHtml(r, what) {
  if (r && r.status === 403) return `<div class="ad-card">${errorBox(L('Tài khoản của bạn chưa có quyền xem Trợ lý AI (cần quyền cài đặt).', 'Your account cannot view the AI assistant (settings permission needed).'), false)}</div>`;
  return `<div class="ad-card">${errorBox(`${what} ${errText(r, L)}`)}</div>`;
}
function aiErr(r) {
  if (r && r.status === 402) return L('Đã hết ngân sách AI. Tăng ngân sách trong Cài đặt để trợ lý trả lời tiếp.', 'The AI budget is used up. Raise it in Settings to let the assistant answer again.');
  if (r && r.status === 503) return L('Trợ lý chưa sẵn sàng (đang tắt hoặc chưa có khóa API).', 'The assistant is not available (off or no API key).');
  if (r && r.status === 429) return L('Gửi quá nhanh, thử lại sau ít giây.', 'Too many requests, try again in a few seconds.');
  return errText(r, L);
}
const loadingHtml = () => `<div class="ad-stack g3" aria-busy="true"><span class="ad-sk-line h8" style="height:9rem"></span><span class="ad-sk-line h8" style="height:5rem"></span><span class="ad-sk-line h8" style="height:14rem"></span></div>`;
function pagerHtml(meta) {
  const page = n0(meta && meta.page) || 1; const per = n0(meta && meta.per_page) || 20; const total = n0(meta && meta.total);
  if (!total) return '';
  const last = Math.max(1, Math.ceil(total / per));
  const from = (page - 1) * per + 1; const to = Math.min(total, page * per);
  return `<div class="ad-pg"><p>${L(`Hiển thị ${from}–${to} trên ${total}`, `Showing ${from} to ${to} of ${total}`)}</p>${last > 1 ? `<div class="ad-pg-r"><button type="button" class="ad-pg-b" data-page="${page - 1}"${page <= 1 ? ' disabled' : ''}>${L('Trước', 'Previous')}</button><span>${L(`Trang ${page}/${last}`, `Page ${page} of ${last}`)}</span><button type="button" class="ad-pg-b" data-page="${page + 1}"${page >= last ? ' disabled' : ''}>${L('Sau', 'Next')}</button></div>` : ''}</div>`;
}
function sourcesHtml(sources) {
  const list = (Array.isArray(sources) ? sources : []).filter((s) => s && (s.title || s.url));
  if (!list.length) return '';
  return `<div class="ad-ai-src"><span>${L('Nguồn', 'Sources')}</span>${list.map((s) => { const h = safeHref(s.url); return h ? `<a href="${esc(h)}" target="_blank" rel="noopener">${esc(s.title || s.url)}</a>` : `<span class="ad-tag">${esc(s.title)}</span>`; }).join('')}</div>`;
}
/** Character counter under a textarea: <span data-count-for="name">. */
function wireCounter(root, name, max) {
  const ta = $(`[name="${name}"]`, root); const out = $(`[data-count-for="${name}"]`, root);
  if (!ta || !out) return;
  const paint = () => { const n = ta.value.length; out.textContent = `${num(n)} / ${num(max)}`; out.classList.toggle('is-over', n > max); };
  ta.addEventListener('input', paint); paint();
}

/** Remove a field's error message once the admin edits it. */
function clearOnEdit(form) {
  const clear = (e) => { const w = e.target.closest && e.target.closest('.has-err'); if (w) { w.classList.remove('has-err'); const p = $('.ad-err', w); if (p) p.textContent = ''; } };
  form.addEventListener('input', clear); form.addEventListener('change', clear);
}

export async function ai(ctx) {
  const { el } = ctx;
  let tab = TABS.some(([k]) => k === ctx.query.get('tab')) ? ctx.query.get('tab') : 'overview';
  let ovPromise = null;
  let seq = 0;
  const getOv = (fresh = false) => { if (fresh || !ovPromise) ovPromise = api.get(BASE + '/overview'); return ovPromise; };
  const dialogs = new Set();
  const keep = (d) => { dialogs.add(d); d.result.finally(() => dialogs.delete(d)); return d; };
  ctx.onCleanup(() => dialogs.forEach((d) => d.close(false)));

  el.innerHTML = pageHeader({
    title: L('Trợ Lý AI', 'AI Assistant'),
    desc: L('Lisa trả lời khách trên mọi trang từ nội dung website và kiến thức đội viết.', 'Lisa answers visitors on every page from the website content and the knowledge the team writes.'),
    badge: '<span data-ai-status></span>',
  }) + `<div class="ad-ai">${tabsHtml(TABS.map(([k, l]) => [k, l]), tab, 'data-ai-tab', 'ad-tabs ad-ai-tabs')}<div data-ai-panel></div></div>`;
  const panel = $('[data-ai-panel]', el);
  const statusEl = $('[data-ai-status]', el);
  const paintStatus = (r) => { if (r && r.ok && r.data) statusEl.innerHTML = statusBadge(r.data.status); };

  function show(next) {
    tab = next;
    $$('[data-ai-tab]', el).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.aiTab === tab)));
    const u = new URL(location.href);
    if (tab === 'overview') u.searchParams.delete('tab'); else u.searchParams.set('tab', tab);
    history.replaceState(history.state, '', u.pathname + u.search + u.hash);
    const my = ++seq;
    const alive = () => ctx.alive() && my === seq;
    panel.innerHTML = loadingHtml();
    panel.setAttribute('aria-busy', 'true');
    const done = () => { if (alive()) panel.setAttribute('aria-busy', 'false'); };
    const run = { overview, conversations, knowledge, settings }[tab];
    return Promise.resolve(run(alive)).finally(done);
  }
  $('.ad-ai-tabs', el).addEventListener('click', (e) => { const b = e.target.closest('[data-ai-tab]'); if (b && b.dataset.aiTab !== tab) show(b.dataset.aiTab); });

  // ---------------------------------------------------------------------------------------------- Tổng quan
  async function overview(alive) {
    const r = await getOv(true);
    if (!alive()) return;
    paintStatus(r);
    if (!r.ok || !r.data) { panel.innerHTML = failHtml(r, L('Chưa tải được tổng quan.', 'Could not load the overview.')); const b = $('[data-retry]', panel); if (b) b.onclick = () => show('overview'); return; }
    const o = r.data;
    const budget = n0(o.budget_usd); const spent = n0(o.spent_usd);
    const ratio = budget > 0 ? spent / budget : spent > 0 ? 1 : 0;
    const pct = Math.round(ratio * 1000) / 10;
    const meterCls = ratio >= 1 ? 'err' : ratio >= 0.8 ? 'warn' : '';
    const kb = o.kb || {}; const fb = o.feedback || {}; const today = o.today || {};
    const days = Array.isArray(o.days) ? o.days : [];
    const byScope = (Array.isArray(o.by_scope) ? o.by_scope : []).slice().sort((a, b) => n0(b.spent_usd) - n0(a.spent_usd));
    const note = o.status === 'no_key'
      ? `<div class="ad-note warn">${icon('key')}<p>${L('Chưa có khóa API của nhà cung cấp (DEPLOY_API_KEY trong api.env). Trợ lý chưa trả lời được.', 'The provider API key (DEPLOY_API_KEY in api.env) is missing. The assistant cannot answer yet.')}</p></div>`
      : o.status === 'budget_reached'
        ? `<div class="ad-note err">${icon('alert')}<p>${L('Đã chi chạm ngân sách: trợ lý ngừng trả lời và mời khách sang chat hỗ trợ. Tăng ngân sách trong Cài đặt.', 'Spend reached the budget: the assistant stops answering and offers the support chat. Raise the budget in Settings.')}</p></div>`
        : o.status === 'off' ? `<div class="ad-note">${icon('info')}<p>${L('Trợ lý đang tắt, khách không thấy nút chat AI. Bật lại trong Cài đặt.', 'The assistant is off; visitors do not see the AI chat. Turn it on in Settings.')}</p></div>` : '';
    const fig = (label, value, cls = '') => `<div class="ad-ai-fig ${cls}"><span>${label}</span><b class="ad-num">${value}</b></div>`;
    const maxDay = Math.max(0, ...days.map((d) => n0(d.spent_usd)));
    const chart = days.length ? `<div class="ad-ai-bars" role="img" aria-label="${esc(L('Chi phí 30 ngày', 'Spend over 30 days'))}">${days.map((d) => {
      const h = maxDay > 0 ? Math.max(n0(d.spent_usd) > 0 ? 3 : 0, (n0(d.spent_usd) / maxDay) * 100) : 0;
      const tip = `${dayLabel(d.date)}<br>${esc(L('Câu hỏi', 'Questions'))}: <b>${num(d.questions)}</b><br>${esc(L('Đã chi', 'Spent'))}: <b>${usd(d.spent_usd)}</b>`;
      return `<span class="ad-ai-bar" data-tip="${esc(tip)}"><i style="height:${h.toFixed(1)}%"></i></span>`;
    }).join('')}</div><div class="ad-ai-bars-x"><span>${dayLabel(days[0].date)}</span><span>${dayLabel(days[Math.floor(days.length / 2)].date)}</span><span>${dayLabel(days[days.length - 1].date)}</span></div>` : empty(L('Chưa có dữ liệu', 'No data yet'), 'chart');
    const dayRows = days.slice().reverse().map((d) => `<tr><td>${dayLabel(d.date)}</td><td class="c-num">${num(d.questions)}</td><td class="c-num">${usd(d.spent_usd)}</td></tr>`).join('');
    const scopeMax = Math.max(0, ...byScope.map((s) => n0(s.spent_usd)));
    const scopeRows = byScope.length ? byScope.map((s) => `<div class="ad-hbar"><span class="ad-trunc">${esc(scopeLabel(s.scope))}</span><span class="ad-hbar-t"><i style="width:${scopeMax > 0 ? Math.max(1.5, (n0(s.spent_usd) / scopeMax) * 100) : 1.5}%"></i></span><span class="ad-num ad-right ad-nowrap">${usd(s.spent_usd)} <span class="ad-xs ad-muted">${num(s.questions)} ${L('câu', 'q')}</span></span></div>`).join('') : empty(L('Chưa có câu hỏi nào', 'No questions yet'), 'chart');
    const kbSub = [kb.indexed_at ? L(`Cập nhật ${fmt.dateTime(kb.indexed_at)}`, `Indexed ${fmt.dateTime(kb.indexed_at)}`) : L('Chưa cập nhật từ website', 'Not indexed yet'),
      o.suggestions_cached !== undefined && o.suggestions_cached !== null ? L(`${num(o.suggestions_cached)} gợi ý theo mục đã lưu`, `${num(o.suggestions_cached)} cached section suggestions`) : ''].filter(Boolean).map(esc).join(' · ');
    const stat = (label, value, sub, ic) => `<div class="ad-card ad-kpi"><div class="ad-kpi-h"><span class="ad-kpi-l">${esc(label)}</span><span class="ad-kpi-ic">${icon(ic)}</span></div><div class="ad-kpi-v">${value}</div><div class="ad-kpi-s">${sub}</div></div>`;

    panel.innerHTML = `<div class="ad-stack g4">
      <section class="ad-card tone-gold ad-ai-budget">
        <header class="ad-card-h"><div><h2 class="ad-card-t">${icon('wallet')}${L('Ngân sách', 'Budget')}</h2><p class="ad-card-s">${esc(L(`Đã chi = chi phí thực × hệ số ${o.multiplier ?? 2}. Hết ngân sách thì trợ lý ngừng trả lời.`, `Spent = real cost × multiplier ${o.multiplier ?? 2}. At the budget the assistant stops answering.`))}</p></div></header>
        <div class="ad-card-b ad-stack g3">
          <div class="ad-ai-figs">${fig(L('Ngân sách', 'Budget'), usd(budget))}${fig(L('Đã chi', 'Spent'), usd(spent), meterCls)}${fig(L('Còn lại', 'Remaining'), usd(o.remaining_usd), ratio >= 1 ? 'err' : '')}</div>
          <div><div class="ad-meter ad-ai-meter ${meterCls}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, pct)}" aria-label="${esc(L('Phần ngân sách đã dùng', 'Budget used'))}"><i style="width:${Math.min(100, pct)}%"></i></div>
          <p class="ad-xs ad-muted ad-ai-meter-l"><span>${esc(L(`Đã dùng ${pct}% ngân sách`, `${pct}% of the budget used`))}</span><span>${esc(o.model || '')}</span></p></div>
          ${note}
        </div>
      </section>
      <div class="ad-grid ad-g4 keep2">
        ${stat(L('Câu hỏi hôm nay', 'Questions today'), num(today.questions), esc(L(`Tổng: ${num(o.questions_total)}`, `Total: ${num(o.questions_total)}`)), 'chat')}
        ${stat(L('Đã chi hôm nay', 'Spent today'), usd(today.spent_usd), esc(L('Theo giờ Việt Nam', 'Vietnam time')), 'coins')}
        ${stat(L('Đánh giá', 'Feedback'), `👍 ${num(fb.up)} <small>👎 ${num(fb.down)}</small>`, `<button type="button" class="ad-link" data-go-down>${esc(L('Xem câu trả lời bị chê', 'See disliked answers'))}</button>`, 'star')}
        ${stat(L('Chưa trả lời được', 'Not answered'), num(o.unanswered || 0), `<button type="button" class="ad-link" data-go-unanswered>${esc(L('Dạy lại cho Lisa', 'Teach Lisa'))}</button>`, 'info')}
        ${stat(L('Kiến thức', 'Knowledge'), `${num(kb.site_pages)} <small>${esc(L('trang web', 'site pages'))}</small> ${num(kb.manual)} <small>${esc(L('tự viết', 'manual'))}</small>`, kbSub, 'academic')}
      </div>
      <div class="ad-grid ad-g-2-1">
        <section class="ad-card"><header class="ad-card-h"><div><h2 class="ad-card-t">${L('30 ngày gần nhất', 'Last 30 days')}</h2><p class="ad-card-s">${L('Chi phí mỗi ngày (đã nhân hệ số)', 'Spend per day (multiplier included)')}</p></div></header>
          <div class="ad-card-b ad-stack g3">${chart}${days.length ? `<details class="ad-more"><summary>${L('Xem bảng theo ngày', 'Show the daily table')}</summary><div class="ad-more-b ad-tw ad-ai-scroll"><table class="ad-table is-compact"><thead><tr><th>${L('Ngày', 'Date')}</th><th class="c-num">${L('Câu hỏi', 'Questions')}</th><th class="c-num">${L('Đã chi', 'Spent')}</th></tr></thead><tbody>${dayRows}</tbody></table></div></details>` : ''}</div></section>
        <section class="ad-card"><header class="ad-card-h"><div><h2 class="ad-card-t">${L('Chi phí theo trang', 'Spend by page type')}</h2><p class="ad-card-s">${L('Mỗi loại trang có vai trò riêng', 'Each page type has its own role')}</p></div></header><div class="ad-card-b">${scopeRows}</div></section>
      </div>
      ${testBoxHtml()}
    </div>`;
    $('[data-go-down]', panel).addEventListener('click', () => { convState.vote = 'down'; convState.page = 1; show('conversations'); });
    $('[data-go-unanswered]', panel)?.addEventListener('click', () => { convState.vote = 'unanswered'; convState.page = 1; show('conversations'); });
    wireTestBox();
  }

  function testBoxHtml() {
    return `<section class="ad-card ad-ai-test"><header class="ad-card-h"><div><h2 class="ad-card-t">${icon('bot')}${L('Thử trợ lý', 'Try the assistant')}</h2><p class="ad-card-s">${L('Hỏi như khách trên một trang. Câu trả lời thử được tính vào chi phí.', 'Ask as a visitor on a page. Test answers count towards the spend.')}</p></div></header>
      <form class="ad-card-b ad-stack g3" data-test novalidate>
        <div class="ad-ai-test-row">
          <label class="ad-field"><span class="ad-label">${L('Loại trang', 'Page type')}</span><select class="ad-select" name="scope">${SCOPES.map((s) => `<option value="${s}">${esc(scopeLabel(s))}</option>`).join('')}</select></label>
          <label class="ad-field"><span class="ad-label">${L('Đường dẫn trang', 'Page path')}</span><input class="ad-input" name="path" value="${esc(SAMPLE_PATH.site)}" maxlength="300" autocomplete="off" spellcheck="false"></label>
        </div>
        <label class="ad-field"><span class="ad-label">${L('Câu hỏi', 'Question')}</span><textarea class="ad-textarea" name="message" rows="2" maxlength="1500" placeholder="${esc(L('Ví dụ: Hoàn phí Exness được trả khi nào?', 'E.g. When is the Exness rebate paid?'))}"></textarea></label>
        <p class="ad-err" data-test-err></p>
        <div class="ad-row"><button type="submit" class="ad-btn">${icon('send')}${L('Gửi thử', 'Send test')}</button></div>
        <div data-test-out aria-live="polite"></div>
      </form></section>`;
  }
  function wireTestBox() {
    const form = $('[data-test]', panel); if (!form) return;
    const scope = $('[name=scope]', form); const path = $('[name=path]', form); const msg = $('[name=message]', form);
    const err = $('[data-test-err]', form); const out = $('[data-test-out]', form); const btn = $('button[type=submit]', form);
    scope.addEventListener('change', () => { path.value = SAMPLE_PATH[scope.value] || '/vi'; });
    msg.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit(); } });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const message = msg.value.trim(); const p = path.value.trim() || '/vi';
      err.textContent = '';
      if (!message) { err.textContent = L('Nhập một câu hỏi.', 'Type a question.'); msg.focus(); return; }
      if (!p.startsWith('/')) { err.textContent = L('Đường dẫn phải bắt đầu bằng /', 'The path must start with /'); path.focus(); return; }
      btn.disabled = true; const old = btn.innerHTML; btn.innerHTML = `<span class="ad-spin sm"></span> ${L('Lisa đang trả lời…', 'Lisa is answering…')}`;
      out.setAttribute('aria-busy', 'true');
      const r = await api.post(BASE + '/test', { path: p, message });
      btn.disabled = false; btn.innerHTML = old; out.setAttribute('aria-busy', 'false');
      if (!form.isConnected) return;
      if (!r.ok || !r.data) { out.innerHTML = `<div class="ad-note err">${icon('xCircle')}<p>${esc(aiErr(r))}</p></div>`; return; }
      const m = r.data.message || {};
      out.innerHTML = `<div class="ad-ai-answer"><div class="ad-ai-answer-h"><span class="ad-b">${icon('bot')}${esc(L('Trả lời', 'Answer'))}</span>${r.data.handoff_suggested ? badge('handoff', L('Gợi ý chuyển người hỗ trợ', 'Suggests a human'), 'info') : ''}</div><div class="ad-ai-md">${renderMd(m.content || '')}</div>${sourcesHtml(m.sources)}</div>`;
      ovPromise = null;
    });
  }

  // ---------------------------------------------------------------------------------------------- Hội thoại
  const convState = { q: '', scope: '', vote: '', page: 1 };
  async function conversations(alive) {
    getOv().then((r) => { if (ctx.alive()) paintStatus(r); });
    panel.innerHTML = `<div class="ad-dt">
      <div class="ad-tb"><div class="ad-tb-l">${searchHtml(L('Tìm trong câu hỏi, email…', 'Search questions, e-mail…'), convState.q)}
        <select class="ad-select" data-f="scope" aria-label="${esc(L('Loại trang', 'Page type'))}"><option value="">${L('Mọi loại trang', 'All page types')}</option>${SCOPES.map((s) => `<option value="${s}"${convState.scope === s ? ' selected' : ''}>${esc(scopeLabel(s))}</option>`).join('')}</select>
        <select class="ad-select" data-f="vote" aria-label="${esc(L('Đánh giá', 'Feedback'))}"><option value="">${L('Mọi đánh giá', 'Any feedback')}</option><option value="down"${convState.vote === 'down' ? ' selected' : ''}>👎 ${L('Chỉ bị chê', 'Disliked only')}</option><option value="up"${convState.vote === 'up' ? ' selected' : ''}>👍 ${L('Chỉ được khen', 'Liked only')}</option><option value="unanswered"${convState.vote === 'unanswered' ? ' selected' : ''}>❓ ${L('Chưa trả lời được', 'Not answered')}</option></select>
        <span class="ad-tb-count" data-ai-count></span></div></div>
      <div data-list aria-busy="true"></div></div>`;
    const root = panel.firstElementChild;
    const list = $('[data-list]', root);
    const search = $('[data-search]', root); const clear = $('[data-search-clear]', root);
    let items = []; let lseq = 0;
    async function load() {
      const my = ++lseq;
      list.setAttribute('aria-busy', 'true');
      if (!items.length) list.innerHTML = `<div class="ad-tw">${'<div class="ad-ai-row is-sk"><span class="ad-sk-line w80"></span></div>'.repeat(6)}</div>`; else list.style.opacity = '.55';
      const r = await api.get(BASE + '/conversations', { scope: convState.scope, q: convState.q, vote: convState.vote, page: convState.page });
      if (!alive() || my !== lseq) return;
      list.style.opacity = ''; list.setAttribute('aria-busy', 'false');
      if (!r.ok || !r.data) { items = []; list.innerHTML = failHtml(r, L('Chưa tải được hội thoại.', 'Could not load conversations.')); const b = $('[data-retry]', list); if (b) b.onclick = load; $('[data-ai-count]', panel).textContent = ''; return; }
      items = Array.isArray(r.data.items) ? r.data.items : [];
      const meta = r.data.meta || {};
      $('[data-ai-count]', panel).textContent = meta.total ? L(`${num(meta.total)} hội thoại`, `${num(meta.total)} conversations`) : '';
      if (!items.length) { list.innerHTML = `<div class="ad-card">${empty(convState.q || convState.scope || convState.vote ? L('Không có hội thoại phù hợp.', 'No matching conversations.') : L('Chưa có hội thoại nào.', 'No conversations yet.'), 'chat')}</div>`; return; }
      list.innerHTML = `<div class="ad-tw"><div class="ad-ai-rows" role="list">
        <div class="ad-ai-row is-head" aria-hidden="true"><span>${L('Thời gian', 'Time')}</span><span>${L('Câu hỏi đầu tiên', 'First question')}</span><span>${L('Người hỏi', 'Asked by')}</span><span class="c-num">${L('Tin', 'Msgs')}</span><span class="c-num">${L('Đã chi', 'Spent')}</span></div>
        ${items.map((c, i) => `<button type="button" class="ad-ai-row" role="listitem" data-open="${i}">
          <span class="ad-ai-row-t"><span class="ad-num">${esc(fmt.dateTime(c.last_at))}</span>${badge(c.scope, scopeLabel(c.scope), 'gold')}</span>
          <span class="ad-ai-row-q"><b class="ad-ai-clamp2">${esc(c.first_question || '—')}</b>${c.summary ? `<span class="ad-ai-clamp1 ad-muted"><em>${L('Ý chính', 'Key points')}:</em> ${esc(c.summary)}</span>` : ''}<span class="ad-ai-path">${esc(c.path || '')}</span></span>
          <span class="ad-ai-row-u ad-trunc">${c.user ? esc(userText(c.user)) : `<span class="ad-muted">${L('Khách', 'Guest')}</span>`}${c.user && c.user.email && c.user.name ? `<small class="ad-trunc">${esc(c.user.email)}</small>` : ''}</span>
          <span class="c-num ad-ai-row-m">${num(c.messages)}${c.votes && (c.votes.up || c.votes.down) ? `<small>${c.votes.up ? `👍${num(c.votes.up)}` : ''} ${c.votes.down ? `👎${num(c.votes.down)}` : ''}</small>` : ''}${c.unanswered ? `<small title="${esc(L('Có câu chưa trả lời được', 'Has unanswered questions'))}">❓${num(c.unanswered)}</small>` : ''}</span>
          <span class="c-num ad-ai-row-s">${usd(c.spent_usd)}</span>
        </button>`).join('')}</div></div>${pagerHtml(meta)}`;
    }
    const onSearch = debounce(() => { convState.q = search.value.trim(); convState.page = 1; load(); }, 400);
    search.addEventListener('input', () => { clear.hidden = !search.value; onSearch(); });
    clear.addEventListener('click', () => { search.value = ''; clear.hidden = true; convState.q = ''; convState.page = 1; load(); search.focus(); });
    root.addEventListener('change', (e) => { const f = e.target.closest('[data-f]'); if (f) { convState[f.dataset.f] = f.value; convState.page = 1; load(); } });
    list.addEventListener('click', (e) => {
      const pg = e.target.closest('[data-page]'); if (pg && !pg.disabled) { convState.page = n0(pg.dataset.page) || 1; load(); panel.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
      const row = e.target.closest('[data-open]'); if (row) openConversation(items[n0(row.dataset.open)]);
    });
    await load();
  }

  function openConversation(c) {
    if (!c) return;
    const d = keep(openDialog({ title: L('Hội thoại', 'Conversation'), desc: `${esc(scopeLabel(c.scope))} · <span class="ad-ai-path">${esc(c.path || '')}</span>`, size: 'lg', body: `<div aria-busy="true">${loadingHtml()}</div>` }));
    d.el.classList.add('ad-ai-dlg');
    let msgs = [];
    d.body.addEventListener('click', (e) => {
      const t = e.target.closest('[data-teach]'); if (!t) return;
      const i = n0(t.dataset.teach); const m = msgs[i];
      let q = ''; for (let k = i - 1; k >= 0; k--) if (msgs[k].role === 'user') { q = msgs[k].content || ''; break; }
      teach(m, q);
    });
    const load = async () => {
      const r = await api.get(`${BASE}/conversations/${encodeURIComponent(c.id)}`);
      if (!d.el.isConnected) return;
      if (!r.ok || !r.data) { d.body.innerHTML = failHtml(r, L('Chưa tải được hội thoại.', 'Could not load the conversation.')); const b = $('[data-retry]', d.body); if (b) b.onclick = load; return; }
      const conv = r.data; msgs = Array.isArray(conv.messages) ? conv.messages : [];
      const total = msgs.reduce((a, m) => a + n0(m.spent_usd), 0);
      const head = `<dl class="ad-kv ad-ai-kv"><dt>${L('Người hỏi', 'Asked by')}</dt><dd>${esc(userText(conv.user))}${conv.user && conv.user.email ? ` · ${esc(conv.user.email)}` : ''}</dd><dt>${L('Bắt đầu', 'Started')}</dt><dd>${esc(fmt.dateTime(conv.created_at))}</dd><dt>${L('Đã chi', 'Spent')}</dt><dd class="ad-num">${usd(n0(c.spent_usd) || total)} · ${num(msgs.length)} ${L('tin', 'messages')}</dd></dl>`;
      const summary = conv.summary || c.summary;
      d.body.innerHTML = `<div class="ad-stack g3">${summary ? `<div class="ad-note gold">${icon('sparkles')}<div><p class="ad-b">${L('Ý chính', 'Key points')}</p><p class="ad-ai-pre">${esc(summary)}</p></div></div>` : ''}${head}
        <div class="ad-thread ad-ai-thread">${msgs.length ? msgs.map((m, i) => msgHtml(m, i)).join('') : empty(L('Không có tin nhắn.', 'No messages.'), 'chat')}</div></div>`;
    };
    load();
  }
  function msgHtml(m, i) {
    if (m.role === 'user') return `<div class="ad-msg cust ad-ai-msg"><div class="ad-msg-h"><span>${L('Khách hỏi', 'Visitor')}</span><span>${esc(fmt.time(m.created_at))}</span></div><div class="ad-ai-pre">${esc(m.content)}</div></div>`;
    const t = m.tokens || {};
    const unans = m.unanswered && m.note !== 'Đã dạy lại' ? `<span class="ad-ai-vote down">❓ ${L('Chưa trả lời được: nên dạy lại', 'Not answered: teach it')}</span>` : '';
    const vote = unans + (m.vote === 1 ? `<span class="ad-ai-vote up">👍 ${L('Hài lòng', 'Liked')}</span>` : m.vote === -1 ? `<span class="ad-ai-vote down">👎 ${L('Chưa hài lòng', 'Disliked')}</span>` : '');
    return `<div class="ad-msg me ad-ai-msg${m.vote === -1 ? ' is-down' : ''}"><div class="ad-msg-h"><span>${icon('bot')} Lisa</span><span>${esc(fmt.time(m.created_at))}</span></div>
      <div class="ad-ai-md">${renderMd(m.content || '')}</div>${sourcesHtml(m.sources)}
      ${vote || m.note ? `<div class="ad-ai-fb">${vote}${m.note ? `<span class="ad-ai-pre">“${esc(m.note)}”</span>` : ''}</div>` : ''}
      <div class="ad-ai-msg-f"><span class="ad-num">${usd(m.spent_usd)} · ${L('vào', 'in')} ${num(t.input)}${t.cached ? ` (${L('đệm', 'cached')} ${num(t.cached)})` : ''} · ${L('ra', 'out')} ${num(t.output)} tokens</span>
      <button type="button" class="ad-btn-2 is-sm" data-teach="${i}">${icon('academic')}${L('Dạy lại', 'Teach')}</button></div></div>`;
  }
  function teach(m, question) {
    if (!m) return;
    const d = keep(openDialog({
      title: L('Dạy lại cho trợ lý', 'Teach the assistant'), size: 'lg', ic: 'academic',
      desc: esc(L('Sửa câu trả lời cho đúng rồi lưu: câu hỏi và câu trả lời mới thành một mục kiến thức tự viết, trợ lý dùng cho các câu hỏi giống vậy.', 'Correct the answer and save: the question and the new answer become a manual knowledge entry the assistant uses for similar questions.')),
      body: `<form class="ad-form" novalidate>
        <div class="ad-field" data-field="question"><label class="ad-label" for="ai-tq">${L('Câu hỏi của khách', 'Visitor question')}</label><textarea id="ai-tq" class="ad-textarea" name="question" rows="2" maxlength="1500">${esc(question)}</textarea><p class="ad-err"></p></div>
        <div class="ad-field" data-field="answer"><label class="ad-label" for="ai-ta">${L('Câu trả lời đúng', 'Correct answer')}</label><textarea id="ai-ta" class="ad-textarea" name="answer" rows="9" maxlength="${BODY_MAX}">${esc(m.content || '')}</textarea><p class="ad-hint ad-ai-hintrow"><span>${L('Hỗ trợ **đậm**, danh sách “- ”, link [chữ](/duong-dan).', 'Supports **bold**, “- ” lists, [text](/path) links.')}</span><span class="ad-ai-count" data-count-for="answer"></span></p><p class="ad-err"></p></div>
      </form>`,
      footer: `<button type="button" class="ad-btn-2" data-close>${L('Huỷ', 'Cancel')}</button><button type="button" class="ad-btn" data-save>${icon('check')}${L('Lưu vào kiến thức', 'Save to knowledge')}</button>`,
    }));
    const form = $('form', d.el); wireCounter(form, 'answer', BODY_MAX); clearOnEdit(form);
    const save = $('[data-save]', d.el);
    const setErr = (name, text) => { const f = $(`[data-field="${name}"]`, form); f.classList.toggle('has-err', !!text); $('.ad-err', f).textContent = text || ''; };
    save.addEventListener('click', async () => {
      const q = $('[name=question]', form).value.trim(); const a = $('[name=answer]', form).value.trim();
      setErr('question', q ? '' : L('Nhập câu hỏi', 'Enter the question'));
      setErr('answer', !a ? L('Nhập câu trả lời', 'Enter the answer') : a.length > BODY_MAX ? L(`Tối đa ${BODY_MAX} ký tự`, `At most ${BODY_MAX} characters`) : '');
      if (!q || !a || a.length > BODY_MAX) return;
      save.disabled = true; const old = save.innerHTML; save.innerHTML = `<span class="ad-spin sm"></span> ${L('Đang lưu…', 'Saving…')}`;
      const r = await api.post(BASE + '/knowledge/from-message', { message_id: m.id, question: q, answer: a });
      save.disabled = false; save.innerHTML = old;
      if (!r.ok) { toastErr(r); return; }
      d.close(true); ovPromise = null;
      toast(L('Đã lưu vào kiến thức', 'Saved to knowledge'));
    });
  }

  // ---------------------------------------------------------------------------------------------- Kiến thức
  const kbState = { q: '', source: '', page: 1 };
  async function knowledge(alive) {
    getOv().then((r) => { if (ctx.alive()) paintStatus(r); });
    panel.innerHTML = `<div class="ad-dt">
      <div class="ad-tb"><div class="ad-tb-l">${searchHtml(L('Tìm kiến thức…', 'Search knowledge…'), kbState.q)}
        <select class="ad-select" data-f="source" aria-label="${esc(L('Nguồn', 'Source'))}"><option value="">${L('Mọi nguồn', 'All sources')}</option><option value="manual"${kbState.source === 'manual' ? ' selected' : ''}>${L('Tự viết', 'Written by the team')}</option><option value="site"${kbState.source === 'site' ? ' selected' : ''}>${L('Trang web', 'Website pages')}</option></select>
        <span class="ad-tb-count" data-ai-count></span></div>
        <div class="ad-tb-r"><button type="button" class="ad-btn-2" data-reindex>${icon('refresh')}${L('Cập nhật từ website', 'Update from the website')}</button><button type="button" class="ad-btn" data-add>${icon('plus')}${L('Thêm kiến thức', 'Add knowledge')}</button></div></div>
      <div data-list aria-busy="true"></div></div>`;
    const root = panel.firstElementChild;
    const list = $('[data-list]', root);
    const search = $('[data-search]', root); const clear = $('[data-search-clear]', root);
    let items = []; let lseq = 0;
    async function load() {
      const my = ++lseq;
      list.setAttribute('aria-busy', 'true');
      if (!items.length) list.innerHTML = `<div class="ad-tw">${'<div class="ad-ai-kb is-sk"><span class="ad-sk-line w60"></span><span class="ad-sk-line w80"></span></div>'.repeat(5)}</div>`; else list.style.opacity = '.55';
      const r = await api.get(BASE + '/knowledge', { q: kbState.q, source: kbState.source, page: kbState.page });
      if (!alive() || my !== lseq) return;
      list.style.opacity = ''; list.setAttribute('aria-busy', 'false');
      if (!r.ok || !r.data) { items = []; list.innerHTML = failHtml(r, L('Chưa tải được kiến thức.', 'Could not load the knowledge.')); const b = $('[data-retry]', list); if (b) b.onclick = load; $('[data-ai-count]', panel).textContent = ''; return; }
      items = Array.isArray(r.data.items) ? r.data.items : [];
      const meta = r.data.meta || {};
      $('[data-ai-count]', panel).textContent = meta.total ? L(`${num(meta.total)} mục`, `${num(meta.total)} entries`) : '';
      if (!items.length) { list.innerHTML = `<div class="ad-card">${empty(kbState.q || kbState.source ? L('Không có mục phù hợp.', 'No matching entries.') : L('Chưa có kiến thức. Bấm “Cập nhật từ website” hoặc thêm một mục tự viết.', 'No knowledge yet. Use “Update from the website” or add a manual entry.'), 'academic')}</div>`; return; }
      list.innerHTML = `<div class="ad-tw"><ul class="ad-ai-kbl">${items.map((k, i) => {
        const manual = k.source === 'manual'; const href = safeHref(k.url);
        const scopes = Array.isArray(k.scopes) && k.scopes.length ? k.scopes : ['all'];
        return `<li class="ad-ai-kb${k.enabled ? '' : ' is-off'}">
          <div class="ad-ai-kb-main">
            <div class="ad-row ad-ai-kb-tags">${manual ? badge('manual', L('Tự viết', 'Manual'), 'gold') : badge('site', L('Trang web', 'Website'), 'info')}${k.audience === 'staff' ? badge('staff', L('Nội bộ', 'Staff only'), 'warn') : ''}${scopes.map((s) => `<span class="ad-tag">${esc(scopeLabel(s))}</span>`).join('')}${k.enabled ? '' : badge('off', L('Đang tắt', 'Off'), 'muted')}</div>
            <p class="ad-ai-kb-t">${esc(k.title || '—')}</p>
            ${k.body ? `<p class="ad-ai-clamp2 ad-muted ad-sm">${esc(plainMd(k.body))}</p>` : ''}
            <p class="ad-xs ad-dim">${href ? `<a class="ad-link ad-ai-path" href="${esc(href)}" target="_blank" rel="noopener">${esc(k.url)}</a> · ` : ''}${esc(L(`Cập nhật ${fmt.dateTime(k.updated_at)}`, `Updated ${fmt.dateTime(k.updated_at)}`))}</p>
          </div>
          <div class="ad-ai-kb-a">
            <label class="ad-switch" title="${esc(L('Bật / tắt', 'On / off'))}"><input type="checkbox" role="switch" data-toggle="${i}"${k.enabled ? ' checked' : ''} aria-label="${esc(L('Dùng mục này', 'Use this entry') + ': ' + (k.title || ''))}"></label>
            ${manual ? `<button type="button" class="ad-act" data-edit="${i}" aria-label="${esc(L('Sửa', 'Edit'))}" title="${esc(L('Sửa', 'Edit'))}">${icon('pencil')}</button><button type="button" class="ad-act err" data-del="${i}" aria-label="${esc(L('Xóa', 'Delete'))}" title="${esc(L('Xóa', 'Delete'))}">${icon('trash')}</button>` : ''}
          </div></li>`;
      }).join('')}</ul></div>${pagerHtml(meta)}`;
    }
    const onSearch = debounce(() => { kbState.q = search.value.trim(); kbState.page = 1; load(); }, 400);
    search.addEventListener('input', () => { clear.hidden = !search.value; onSearch(); });
    clear.addEventListener('click', () => { search.value = ''; clear.hidden = true; kbState.q = ''; kbState.page = 1; load(); search.focus(); });
    root.addEventListener('change', async (e) => {
      const f = e.target.closest('[data-f]'); if (f) { kbState[f.dataset.f] = f.value; kbState.page = 1; load(); return; }
      const tg = e.target.closest('[data-toggle]'); if (!tg) return;
      const k = items[n0(tg.dataset.toggle)]; if (!k) return;
      tg.disabled = true;
      const r = await api.put(`${BASE}/knowledge/${encodeURIComponent(k.id)}`, { enabled: tg.checked });
      if (!alive()) return;
      tg.disabled = false;
      if (!r.ok) { tg.checked = !tg.checked; toastErr(r); return; }
      k.enabled = tg.checked; tg.closest('.ad-ai-kb').classList.toggle('is-off', !k.enabled);
      toast(k.enabled ? L('Đã bật mục kiến thức', 'Entry turned on') : L('Đã tắt mục kiến thức', 'Entry turned off'));
      ovPromise = null;
    });
    list.addEventListener('click', async (e) => {
      const pg = e.target.closest('[data-page]'); if (pg && !pg.disabled) { kbState.page = n0(pg.dataset.page) || 1; load(); panel.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
      const ed = e.target.closest('[data-edit]'); if (ed) { if (await editEntry(items[n0(ed.dataset.edit)]) && alive()) load(); return; }
      const del = e.target.closest('[data-del]');
      if (del) {
        const k = items[n0(del.dataset.del)]; if (!k) return;
        const ok = await confirm({ title: L('Xóa mục kiến thức?', 'Delete this knowledge entry?'), desc: `${esc(k.title)}<br>${esc(L('Trợ lý sẽ không dùng nội dung này nữa.', 'The assistant will no longer use it.'))}`, confirmLabel: L('Xóa', 'Delete'), tone: 'danger', run: () => api.del(`${BASE}/knowledge/${encodeURIComponent(k.id)}`) });
        if (ok && alive()) { toast(L('Đã xóa mục kiến thức', 'Entry deleted')); ovPromise = null; load(); }
      }
    });
    $('[data-add]', panel).addEventListener('click', async () => { if (await editEntry(null) && alive()) { kbState.page = 1; load(); } });
    const rx = $('[data-reindex]', panel);
    rx.addEventListener('click', async () => {
      rx.disabled = true; rx.setAttribute('aria-busy', 'true'); const old = rx.innerHTML; rx.innerHTML = `<span class="ad-spin sm"></span> ${L('Đang đọc website…', 'Reading the website…')}`;
      const r = await api.post(BASE + '/reindex', {});
      rx.disabled = false; rx.removeAttribute('aria-busy'); rx.innerHTML = old;
      if (!r.ok || !r.data) { toastErr(r); return; }
      ovPromise = null;
      toast(L(`Đã cập nhật ${num(r.data.site_pages)} trang, ${num(r.data.chunks)} đoạn (${(n0(r.data.ms) / 1000).toFixed(1)} giây)`, `Updated ${num(r.data.site_pages)} pages, ${num(r.data.chunks)} chunks (${(n0(r.data.ms) / 1000).toFixed(1)} s)`));
      if (alive()) load();
    });
    await load();
  }

  async function editEntry(item) {
    let k = item;
    if (item) {
      const r = await api.get(`${BASE}/knowledge/${encodeURIComponent(item.id)}`);
      if (!ctx.alive()) return false;
      if (!r.ok || !r.data) { toastErr(r); return false; }
      k = { ...item, ...r.data };
    }
    const scopes = k && Array.isArray(k.scopes) && k.scopes.length ? k.scopes : ['all'];
    const all = scopes.includes('all');
    const d = keep(openDialog({
      title: k ? L('Sửa kiến thức', 'Edit knowledge') : L('Thêm kiến thức', 'Add knowledge'), size: 'lg',
      body: `<form class="ad-form" novalidate>
        <div class="ad-field" data-field="title"><label class="ad-label" for="ai-kt">${L('Tiêu đề', 'Title')}<span class="req">*</span></label><input id="ai-kt" class="ad-input" name="title" maxlength="200" value="${esc(k?.title)}" placeholder="${esc(L('Ví dụ: Khi nào nhận hoàn phí Exness?', 'E.g. When is the Exness rebate paid?'))}"><p class="ad-err"></p></div>
        <div class="ad-field" data-field="body"><label class="ad-label" for="ai-kb">${L('Nội dung', 'Content')}<span class="req">*</span></label><textarea id="ai-kb" class="ad-textarea" name="body" rows="10" maxlength="${BODY_MAX}">${esc(k?.body)}</textarea><p class="ad-hint ad-ai-hintrow"><span>${L('Viết ngắn, đúng sự thật. Hỗ trợ **đậm**, danh sách “- ”, link [chữ](/duong-dan).', 'Short and factual. Supports **bold**, “- ” lists, [text](/path) links.')}</span><span class="ad-ai-count" data-count-for="body"></span></p><p class="ad-err"></p></div>
        <div class="ad-field" data-field="audience"><span class="ad-label">${L('Ai được thấy', 'Audience')}</span><div class="ad-row" role="radiogroup">
          <label class="ad-check"><input type="radio" name="audience" value="public"${k?.audience !== 'staff' ? ' checked' : ''}> ${L('Khách hàng (công khai)', 'Customers (public)')}</label>
          <label class="ad-check"><input type="radio" name="audience" value="staff"${k?.audience === 'staff' ? ' checked' : ''}> ${L('Nội bộ (chỉ quản trị)', 'Staff only (admin)')}</label></div><p class="ad-err"></p></div>
        <div class="ad-field" data-field="scopes"><span class="ad-label">${L('Dùng trên trang', 'Used on')}</span>
          <label class="ad-check"><input type="checkbox" name="scope_all"${all ? ' checked' : ''}> ${esc(SCOPE_LABEL.all)}</label>
          <div class="ad-ai-scopes" data-scope-list>${SCOPES.map((s) => `<label class="ad-check"><input type="checkbox" name="scope" value="${s}"${!all && scopes.includes(s) ? ' checked' : ''}${all ? ' disabled' : ''}> ${esc(scopeLabel(s))}</label>`).join('')}</div><p class="ad-err"></p></div>
        <div class="ad-field"><label class="ad-switch"><input type="checkbox" role="switch" name="enabled"${!k || k.enabled ? ' checked' : ''}> <span>${L('Đang dùng', 'In use')}</span></label></div>
      </form>`,
      footer: `<button type="button" class="ad-btn-2" data-close>${L('Huỷ', 'Cancel')}</button><button type="button" class="ad-btn" data-save>${icon('check')}${L('Lưu', 'Save')}</button>`,
    }));
    const form = $('form', d.el); wireCounter(form, 'body', BODY_MAX); clearOnEdit(form);
    const allBox = $('[name=scope_all]', form);
    allBox.addEventListener('change', () => { $$('[name=scope]', form).forEach((c) => { c.disabled = allBox.checked; if (allBox.checked) c.checked = false; }); });
    const setErr = (name, text) => { const f = $(`[data-field="${name}"]`, form); f.classList.toggle('has-err', !!text); $('.ad-err', f).textContent = text || ''; };
    const save = $('[data-save]', d.el);
    save.addEventListener('click', async () => {
      const title = $('[name=title]', form).value.trim(); const body = $('[name=body]', form).value.trim();
      const picked = $$('[name=scope]:checked', form).map((c) => c.value);
      const payload = { title, body, audience: $('[name=audience]:checked', form)?.value || 'public', scopes: allBox.checked ? ['all'] : picked, enabled: $('[name=enabled]', form).checked };
      setErr('title', title ? '' : L('Nhập tiêu đề', 'Enter a title'));
      setErr('body', !body ? L('Nhập nội dung', 'Enter the content') : body.length > BODY_MAX ? L(`Tối đa ${BODY_MAX} ký tự`, `At most ${BODY_MAX} characters`) : '');
      setErr('scopes', payload.scopes.length ? '' : L('Chọn ít nhất một loại trang hoặc “Mọi trang”', 'Pick at least one page type or “All pages”'));
      if (!title || !body || body.length > BODY_MAX || !payload.scopes.length) return;
      save.disabled = true; const old = save.innerHTML; save.innerHTML = `<span class="ad-spin sm"></span> ${L('Đang lưu…', 'Saving…')}`;
      const r = k ? await api.put(`${BASE}/knowledge/${encodeURIComponent(k.id)}`, payload) : await api.post(BASE + '/knowledge', payload);
      save.disabled = false; save.innerHTML = old;
      if (!r.ok) {
        if (r.errors && typeof r.errors === 'object') for (const [f, v] of Object.entries(r.errors)) if ($(`[data-field="${f}"]`, form)) setErr(f, Array.isArray(v) ? v[0] : String(v));
        toastErr(r); return;
      }
      ovPromise = null;
      toast(L('Đã lưu kiến thức', 'Knowledge saved'));
      d.close(true);
    });
    return d.result;
  }

  // ---------------------------------------------------------------------------------------------- Cài đặt
  async function settings(alive) {
    const [r, ovr] = await Promise.all([api.get(BASE + '/settings'), getOv(true)]);
    if (!alive()) return;
    paintStatus(ovr);
    if (!r.ok || !r.data) { panel.innerHTML = failHtml(r, L('Chưa tải được cài đặt.', 'Could not load the settings.')); const b = $('[data-retry]', panel); if (b) b.onclick = () => show('settings'); return; }
    let s = r.data; const o = (ovr.ok && ovr.data) || {};
    const sc = s.scopes || {};
    const scopeKeys = [...SCOPES.filter((k) => sc[k]), ...Object.keys(sc).filter((k) => !SCOPES.includes(k))];
    const field = (label, ctl, hint = '', name = '') => `<div class="ad-field"${name ? ` data-field="${name}"` : ''}><label class="ad-label">${label}</label>${ctl}${hint ? `<p class="ad-hint">${hint}</p>` : ''}<p class="ad-err"></p></div>`;
    panel.innerHTML = `<form class="ad-stack g4 ad-ai-settings" novalidate>
      <section class="ad-fsec"><h3>${L('Chung', 'General')}</h3><div class="ad-fgrid">
        <div class="ad-field span2"><label class="ad-switch"><input type="checkbox" role="switch" name="enabled"${s.enabled ? ' checked' : ''}> <span>${L('Bật trợ lý trên website, khu khách hàng và trang quản trị', 'Turn the assistant on for the website, the customer area and the admin')}</span></label></div>
        ${field(L('Tên trợ lý', 'Assistant name'), `<input class="ad-input" name="name" maxlength="40" value="${esc(s.name || 'Lisa')}">`, '', 'name')}
        ${field(L('Mô hình', 'Model'), `<input class="ad-input" value="${esc(s.model || o.model || '')}" readonly>`)}
        ${field(L('Độ dài trả lời tối đa (tokens)', 'Max answer length (tokens)'), `<input class="ad-input ad-num" type="number" name="max_answer_tokens" min="1" step="1" inputmode="numeric" value="${esc(s.max_answer_tokens ?? '')}">`, L('Câu trả lời dài hơn sẽ bị cắt. Càng dài càng tốn.', 'Longer answers are cut. Longer costs more.'), 'max_answer_tokens')}
      </div></section>
      <section class="ad-fsec"><h3>${L('Ngân sách & hệ số', 'Budget & multiplier')}</h3><div class="ad-fgrid">
        ${field(L('Ngân sách (USD)', 'Budget (USD)'), `<div class="ad-inwrap"><input class="ad-input ad-num" type="number" name="budget_usd" min="0" step="0.01" inputmode="decimal" value="${esc(s.budget_usd ?? 20)}"><span class="ad-in-sfx">USD</span></div>`, L('Khi “Đã chi” chạm ngân sách, trợ lý ngừng trả lời và mời khách sang chat hỗ trợ.', 'When “Spent” reaches the budget the assistant stops and offers the support chat.'), 'budget_usd')}
        ${field(L('Hệ số tính phí', 'Cost multiplier'), `<div class="ad-inwrap"><input class="ad-input ad-num" type="number" name="multiplier" min="0.1" step="0.1" inputmode="decimal" value="${esc(s.multiplier ?? 2)}"><span class="ad-in-sfx">×</span></div>`, L('Đã chi = chi phí thực của nhà cung cấp × hệ số. Mặc định 2.', 'Spent = real provider cost × multiplier. Default 2.'), 'multiplier')}
        <div class="span2 ad-ai-real"><div class="ad-ai-fig"><span>${L('Chi phí thực (nhà cung cấp)', 'Real cost (provider)')}</span><b class="ad-num">${o.real_usd !== undefined ? usd(o.real_usd) : '—'}</b></div><span class="ad-ai-real-x">× ${esc(o.multiplier ?? s.multiplier ?? 2)}</span><div class="ad-ai-fig"><span>${L('Đã chi', 'Spent')}</span><b class="ad-num">${o.spent_usd !== undefined ? usd(o.spent_usd) : '—'}</b></div><div class="ad-ai-fig"><span>${L('Ngân sách', 'Budget')}</span><b class="ad-num">${o.budget_usd !== undefined ? usd(o.budget_usd) : '—'}</b></div></div>
      </div></section>
      <section class="ad-fsec"><h3>${L('Vai trò theo loại trang', 'Role per page type')}</h3><div class="ad-fbody ad-stack g2">
        ${scopeKeys.length ? scopeKeys.map((k) => { const c = sc[k] || {}; return `<details class="ad-ai-scope" data-scope="${esc(k)}"><summary><span class="ad-b">${esc(scopeLabel(k))}</span><span class="ad-xs ad-muted ad-trunc">${esc(c.title || '')}</span>${c.enabled === false ? badge('off', L('Tắt', 'Off'), 'muted') : badge('on', L('Bật', 'On'), 'success')}${icon('chevronDown')}</summary>
          <div class="ad-fgrid">
            <div class="ad-field span2"><label class="ad-switch"><input type="checkbox" role="switch" data-k="enabled"${c.enabled !== false ? ' checked' : ''}> <span>${L('Hiện trợ lý trên loại trang này', 'Show the assistant on this page type')}</span></label></div>
            ${field(L('Tiêu đề khung chat', 'Chat title'), `<input class="ad-input" data-k="title" maxlength="80" value="${esc(c.title)}">`)}
            ${field(L('Lời chào', 'Greeting'), `<textarea class="ad-textarea" data-k="greeting" rows="2" maxlength="500">${esc(c.greeting)}</textarea>`)}
            <div class="span2">${field(L('Hướng dẫn cho trợ lý', 'Instructions for the assistant'), `<textarea class="ad-textarea" data-k="instructions" rows="5" maxlength="4000">${esc(c.instructions)}</textarea>`, L('Vai trò và cách trả lời trên loại trang này.', 'The role and answer style on this page type.'))}</div>
            <div class="span2" data-field="sug-${esc(k)}">${field(L('Câu hỏi gợi ý (mỗi dòng một câu, tối đa 4)', 'Suggested questions (one per line, up to 4)'), `<textarea class="ad-textarea" data-k="suggestions" rows="4" maxlength="800">${esc((Array.isArray(c.suggestions) ? c.suggestions : []).join('\n'))}</textarea>`)}</div>
          </div></details>`; }).join('') : empty(L('Chưa có vai trò nào.', 'No roles yet.'), 'bot')}
      </div></section>
      <div class="ad-ai-savebar"><button type="submit" class="ad-btn">${icon('check')}${L('Lưu cài đặt', 'Save settings')}</button><span class="ad-xs ad-muted">${L('Chỉ gửi những mục đã đổi.', 'Only changed fields are sent.')}</span></div>
    </form>`;
    const form = $('form', panel); clearOnEdit(form);
    const btn = $('button[type=submit]', form);
    const setErr = (wrap, text) => { if (!wrap) return; wrap.classList.toggle('has-err', !!text); const p = $('.ad-err', wrap); if (p) p.textContent = text || ''; };
    const lines = (v) => String(v || '').split('\n').map((x) => x.trim()).filter(Boolean);
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    function collect() {
      const out = {}; let bad = null;
      $$('.has-err', form).forEach((w) => setErr(w, ''));
      const en = $('[name=enabled]', form).checked; if (en !== !!s.enabled) out.enabled = en;
      const name = $('[name=name]', form).value.trim();
      if (!name) { setErr($('[data-field=name]', form), L('Nhập tên trợ lý', 'Enter a name')); bad = bad || 'name'; } else if (name !== (s.name || '')) out.name = name;
      for (const [key, min] of [['budget_usd', 0], ['multiplier', 0.1], ['max_answer_tokens', 1]]) {
        const raw = $(`[name=${key}]`, form).value.trim(); const v = Number(raw);
        if (raw === '' || !Number.isFinite(v) || v < min || (key === 'max_answer_tokens' && !Number.isInteger(v))) { setErr($(`[data-field=${key}]`, form), key === 'max_answer_tokens' ? L('Nhập số nguyên dương', 'Enter a whole number') : L(`Nhập số từ ${min} trở lên`, `Enter a number of ${min} or more`)); bad = bad || key; continue; }
        if (v !== Number(s[key])) out[key] = v;
      }
      const scopes = {};
      $$('[data-scope]', form).forEach((det) => {
        const k = det.dataset.scope; const prev = sc[k] || {};
        const val = { enabled: $('[data-k=enabled]', det).checked, title: $('[data-k=title]', det).value.trim(), greeting: $('[data-k=greeting]', det).value.trim(), instructions: $('[data-k=instructions]', det).value.trim(), suggestions: lines($('[data-k=suggestions]', det).value) };
        if (val.suggestions.length > 4) { setErr($(`[data-field="sug-${CSS.escape(k)}"] .ad-field`, det), L('Tối đa 4 câu gợi ý', 'Up to 4 suggestions')); det.open = true; bad = bad || k; return; }
        const before = { enabled: prev.enabled !== false, title: prev.title || '', greeting: prev.greeting || '', instructions: prev.instructions || '', suggestions: Array.isArray(prev.suggestions) ? prev.suggestions : [] };
        if (!same(val, before)) scopes[k] = val;
      });
      if (Object.keys(scopes).length) out.scopes = scopes;
      return { out, bad };
    }
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const { out, bad } = collect();
      if (bad) { const f = $('.has-err input, .has-err textarea', form); if (f) f.focus(); toast(L('Kiểm tra lại các ô báo lỗi.', 'Check the highlighted fields.'), 'warn'); return; }
      if (!Object.keys(out).length) { toast(L('Không có thay đổi', 'No changes'), 'info'); return; }
      btn.disabled = true; const old = btn.innerHTML; btn.innerHTML = `<span class="ad-spin sm"></span> ${L('Đang lưu…', 'Saving…')}`;
      const res = await api.put(BASE + '/settings', out);
      btn.disabled = false; btn.innerHTML = old;
      if (!alive()) return;
      if (!res.ok) { toastErr(res); return; }
      toast(L('Đã lưu cài đặt', 'Settings saved'));
      // the server answers with the full settings; otherwise merge what we sent
      s = res.data && typeof res.data === 'object' && 'enabled' in res.data ? res.data : { ...s, ...out, scopes: { ...sc, ...(out.scopes || {}) } };
      Object.assign(sc, s.scopes || {});
      ovPromise = null;
      show('settings');
    });
  }

  await show(tab);
}
