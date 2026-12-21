/* BackComTrader admin — indicator library "Chỉ báo" (/admin/indicators, /admin/indicators/:id). Owner 2026-12-05.
 * API: server/routes/indicators.mjs (reading: posts.write, changes: posts.publish; every change is audit-logged).
 *
 * List screen: the quick "Thêm chỉ báo" form comes first: (1) name, (2) YouTube link in any format (watch?v=, youtu.be/,
 * shorts/, embed/) with an instant thumbnail preview, (3) the file(s) by drag-and-drop (.ex5 / .ex4 / .mq5 / .zip,
 * ≤ 20 MB; an .ex5 and an .ex4 together = MT5 + MT4) with an upload progress bar. Save -> visible to members at once.
 * Everything else is optional, in collapsible sections. Below: the list with inline "Sửa" (name + link), "Thay file",
 * show / hide and delete, and a link to the full editor.
 * Editor screen: texts per language (summary, highlights, about, numbered install steps with screenshots, guide, FAQ,
 * risk note) with a Markdown toolbar + live preview, cover, tags, visibility, files per platform (versions kept,
 * downloadable by admins, changelog notes) and stats (downloads per day, last downloaders).
 */
import { $, $$, esc, L, adminHref, dateTime, num } from '../core.js';
import { api, refreshSession } from '../api.js';
import { badge, confirm, errorBox, icon, openDialog, pageHeader, toast, toastErr } from '../ui.js';
import { renderMd } from '../../app/indicator-md.js';
import { docxToMarkdown } from '../docx-md.js';

const EP = '/api/admin/indicators';
const MAX = 20 * 1024 * 1024;
const EXTS = ['ex5', 'ex4', 'mq5', 'zip'];
const VIS = { all: L('Công khai mô tả', 'Public listing'), partners: L('Đánh dấu đối tác', 'Partner label'), hidden: L('Ẩn', 'Hidden') };
const VIS_TONE = { all: 'success', partners: 'info', hidden: 'muted' };
const mb = (b) => (b / 1048576).toFixed(b >= 1048576 ? 1 : 2) + ' MB';
const kb = (b) => (b >= 1048576 ? mb(b) : Math.max(1, Math.round(b / 1024)) + ' KB');
const extOf = (n) => (/\.([a-z0-9]+)$/i.exec(n || '')?.[1] || '').toLowerCase();
const platformOfExt = (e) => (e === 'ex4' ? 'MT4' : e === 'zip' ? '' : 'MT5');

/** Same rules as the server (routes/indicators.mjs youtubeId). '' = empty, null = invalid. */
export function ytId(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  let u; try { u = new URL(s); } catch (e) { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  let id = null;
  if (host === 'youtu.be') id = u.pathname.split('/')[1];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') id = u.searchParams.get('v') || (/^\/(?:embed|shorts|live|v)\/([^/?#]+)/.exec(u.pathname) || [])[1];
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

/** multipart POST with upload progress (XMLHttpRequest; fetch has no upload progress). One retry after a token refresh. */
function upload(path, form, onProgress) {
  const send = () => new Promise((resolve) => {
    const x = new XMLHttpRequest();
    x.open('POST', path);
    x.withCredentials = true;
    x.setRequestHeader('Accept', 'application/json');
    x.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
    x.onload = () => { let j = null; try { j = JSON.parse(x.responseText); } catch (e) { j = null; } resolve({ ok: x.status >= 200 && x.status < 300 && (!j || j.success !== false), status: x.status, data: j && j.data, message: j && j.message, errors: j && j.errors }); };
    x.onerror = () => resolve({ ok: false, status: 0, data: null, message: 'network_error' });
    x.send(form);
  });
  return send().then(async (r) => (r.status === 401 && await refreshSession() ? send() : r));
}
const errMsg = (r) => {
  if (!r) return L('Lỗi không xác định.', 'Unknown error.');
  if (r.status === 415) return L('Chỉ nhận file .ex5, .ex4, .mq5 hoặc .zip (đúng định dạng MetaTrader).', 'Only real .ex5, .ex4, .mq5 or .zip files are accepted.');
  if (r.status === 413) return L('File vượt quá 20 MB (hoặc giới hạn máy chủ hiện tại 12 MB).', 'The file is over 20 MB (or the current server limit of 12 MB).');
  if (r.status === 409) return L('Phiên bản này đã có. Nhập số phiên bản khác.', 'That version already exists. Use another version number.');
  if (r.status === 403) return L('Tài khoản không có quyền thay đổi chỉ báo.', 'This account cannot change indicators.');
  const e = r.errors || {};
  if (e.name) return L('Nhập tên chỉ báo (tối đa 200 ký tự).', 'Enter the indicator name (max 200 characters).');
  if (e.youtube_url) return L('Link YouTube chưa đúng.', 'The YouTube link is not valid.');
  if (e.slug) return L('Đường dẫn (slug) đã dùng hoặc không hợp lệ.', 'The slug is taken or invalid.');
  if (r.status === 409 || r.message === 'conflict') return L('Đường dẫn (slug) đã có chỉ báo khác dùng.', 'Another indicator already uses that slug.');
  return L('Chưa lưu được. Kiểm tra thông tin rồi thử lại.', 'Could not save. Check the form and try again.') + (r.message ? ` (${r.message})` : '');
};

// ------------------------------------------------------------------------------------------------ shared bits
const ytPreview = (id, bad) => (bad ? `<p class="ad-ind-yt is-bad">${icon('alert')}${L('Link chưa đúng. Dán link dạng youtube.com/watch?v=…, youtu.be/…, /shorts/… hoặc /embed/…', 'Not a valid link. Paste a youtube.com/watch?v=…, youtu.be/…, /shorts/… or /embed/… link')}</p>`
  : id ? `<div class="ad-ind-yt"><img src="https://i.ytimg.com/vi/${esc(id)}/mqdefault.jpg" alt="" width="160" height="90"><span>${icon('checkCircle')}<b>${L('Video hợp lệ', 'Valid video')}</b><code>${esc(id)}</code></span></div>` : '');
function wireYt(input, box) {
  const paint = () => { const id = ytId(input.value); box.innerHTML = ytPreview(id, id === null); input.setAttribute('aria-invalid', String(id === null)); };
  input.addEventListener('input', paint);
  paint();
  return () => ytId(input.value);
}
/** Drag-and-drop file picker. Returns get() -> File[] (validated by extension and size). */
/** Extensions a platform block accepts (.zip goes to whichever block it is dropped in). */
const BLOCK_EXTS = { MT5: ['ex5', 'mq5', 'zip'], MT4: ['ex4', 'zip'] };
/** Drag-and-drop picker for one file of one platform. get() -> File | null. */
function wireDrop(zone, input, list, pf) {
  let file = null;
  const okExts = BLOCK_EXTS[pf] || EXTS;
  const bad = (f) => (!okExts.includes(extOf(f.name)) ? (EXTS.includes(extOf(f.name)) ? L(`file này dành cho ${platformOfExt(extOf(f.name))}, không phải ${pf}`, `this file is for ${platformOfExt(extOf(f.name))}, not ${pf}`) : L('định dạng không hỗ trợ', 'unsupported type')) : f.size > MAX ? L('quá 20 MB', 'over 20 MB') : '');
  const paint = () => {
    list.innerHTML = file ? `<li class="ad-ind-file${bad(file) ? ' is-bad' : ''}">${icon(bad(file) ? 'alert' : 'doc')}<span class="ad-trunc">${esc(file.name)}</span><span class="ad-muted ad-xs">${kb(file.size)}${bad(file) ? ' · ' + bad(file) : ''}</span><button type="button" class="ad-act" data-rm aria-label="${L('Bỏ file', 'Remove file')}">${icon('x')}</button></li>` : '';
  };
  const add = (fl) => { const f = Array.from(fl || [])[0]; if (f) { file = f; paint(); } };
  zone.addEventListener('click', () => input.click());
  zone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  input.addEventListener('change', () => { add(input.files); input.value = ''; });
  ['dragenter', 'dragover'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.classList.remove('is-over'); }));
  zone.addEventListener('drop', (e) => add(e.dataTransfer && e.dataTransfer.files));
  list.addEventListener('click', (e) => { if (e.target.closest('[data-rm]')) { file = null; paint(); } });
  return { get: () => file, problem: () => (file && bad(file) ? `${pf}: ${bad(file)}` : ''), clear: () => { file = null; paint(); } };
}
const dropHtml = (id, pf) => `<div class="ad-drop ad-ind-drop" role="button" tabindex="0" data-drop aria-describedby="${id}-h">${icon('upload')}<b>${L(`Kéo thả file ${pf} vào đây`, `Drop the ${pf} file here`)}</b><span class="ad-xs" id="${id}-h">${L('hoặc bấm để chọn', 'or click to choose')} · ${(BLOCK_EXTS[pf] || EXTS).map((x) => '.' + x).join(', ')} · ${L('tối đa 20 MB', 'up to 20 MB')}</span></div>
<input type="file" hidden accept="${(BLOCK_EXTS[pf] || EXTS).map((x) => '.' + x).join(',')}" data-file><ul class="ad-ind-files" data-files></ul>`;
const progHtml = '<div class="ad-ind-prog" data-prog hidden><span><i data-bar></i></span><b data-pct>0%</b></div>';
const field = (label, input, hint = '') => `<label class="ad-field"><span class="ad-label">${label}</span>${input}${hint ? `<span class="ad-hint ad-xs ad-muted">${hint}</span>` : ''}</label>`;
const setProg = (root, p) => { const box = $('[data-prog]', root); if (!box) return; box.hidden = p == null; if (p == null) return; $('[data-bar]', box).style.width = Math.round(p * 100) + '%'; $('[data-pct]', box).textContent = Math.round(p * 100) + '%'; };

/**
 * One platform block (MT5 or MT4): its own YouTube guide (validated, thumbnail preview), its own file (upload or replace)
 * and version. `item` = the stored indicator when editing (shows the current file and video of that platform).
 */
function blockHtml(pf, item = null) {
  const cur = item?.files_by_platform?.[pf];
  const yt = item?.variants?.[pf]?.youtube_id || '';
  const k = pf.toLowerCase();
  return `<fieldset class="ad-ind-block" data-block="${pf}">
    <legend><span class="ad-ind-pf">${pf}</span>${pf === 'MT5' ? L('MetaTrader 5 · file .ex5', 'MetaTrader 5 · .ex5 file') : L('MetaTrader 4 · file .ex4', 'MetaTrader 4 · .ex4 file')}</legend>
    ${cur ? `<p class="ad-xs ad-ind-cur">${icon('checkCircle')}${L('Đang dùng', 'Current')}: <b>v${esc(cur.version)}</b> · ${esc(cur.name)} · ${kb(cur.size)}</p>` : `<p class="ad-xs ad-muted">${L('Chưa có file ' + pf + ' (không bắt buộc).', 'No ' + pf + ' file yet (optional).')}</p>`}
    ${field(L(`Link YouTube hướng dẫn ${pf}`, `${pf} YouTube guide`), `<input class="ad-input" name="youtube_url_${k}" inputmode="url" placeholder="https://youtu.be/…" value="${yt ? 'https://youtu.be/' + esc(yt) : ''}">`)}<div data-yt></div>
    <div class="ad-field"><span class="ad-label">${cur ? L(`Thay file ${pf} (phiên bản mới)`, `Replace the ${pf} file (new version)`) : L(`File ${pf}`, `${pf} file`)}</span>${dropHtml(`ind-${k}-${item?.id || 'new'}`, pf)}</div>
    ${field(L('Phiên bản', 'Version'), `<input class="ad-input" name="version_${k}" maxlength="20" placeholder="${cur ? esc(cur.version) + ' → ' + L('tự tăng', 'auto') : '1.0'}">`, cur ? L('Để trống = tự tăng (VD 3.42 → 3.43)', 'Empty = bump automatically (3.42 → 3.43)') : L('Để trống = 1.0', 'Empty = 1.0'))}
  </fieldset>`;
}
function wireBlock(root, pf) {
  const b = $(`[data-block="${pf}"]`, root);
  const k = pf.toLowerCase();
  return {
    pf, el: b,
    yt: wireYt($(`[name=youtube_url_${k}]`, b), $('[data-yt]', b)),
    drop: wireDrop($('[data-drop]', b), $('[data-file]', b), $('[data-files]', b), pf),
    version: () => $(`[name=version_${k}]`, b).value.trim(),
    ytRaw: () => $(`[name=youtube_url_${k}]`, b).value.trim(),
  };
}

// ------------------------------------------------------------------------------------------------ list screen
export async function indicators(ctx) {
  const { el } = ctx;
  let tab = ['MT5', 'MT4'].includes(String(ctx.query?.get?.('platform') || '').toUpperCase()) ? String(ctx.query.get('platform')).toUpperCase() : '';
  el.innerHTML = pageHeader({
    title: L('Chỉ báo & Bot EA', 'Indicators & Bot EAs'),
    desc: L('Thư viện chỉ báo và Bot EA MT4/MT5 (thêm bot mới ở đây: chọn Loại = Bot EA). Thư viện chỉ báo MT4/MT5 cho thành viên tải miễn phí (trang App → Chỉ báo, trang công khai /vi/chi-bao).', 'The MT4/MT5 indicator library members download for free (app → Indicators, public page /en/indicators).'),
    actions: `<a class="ad-btn-2" href="/vi/chi-bao" target="_blank" rel="noopener">${icon('external')}${L('Xem trang công khai', 'View public page')}</a>`,
  }) + `<section class="ad-card ad-ind-quick" aria-labelledby="ind-add-t">
  <header class="ad-card-h"><div><h2 class="ad-card-t" id="ind-add-t">${icon('plus')} ${L('Thêm chỉ báo / Bot EA', 'Add an indicator / Bot EA')}</h2><p class="ad-card-s">${L('Nhập tên, rồi điền khối MT5 và / hoặc MT4: mỗi khối có link YouTube và file riêng. Bấm Lưu là thành viên thấy ngay.', 'Enter the name, then fill the MT5 and / or MT4 block: each has its own YouTube link and file. Save and members see it at once.')}</p></div></header>
  <form class="ad-card-b ad-form ad-ind-form" data-add novalidate>
    <div class="ad-ind-steps">
      <div class="ad-ind-step"><span class="ad-ind-n">0</span>${field(L('Loại', 'Type'), `<select class="ad-input" name="kind"><option value="indicator">${L('Chỉ báo', 'Indicator')}</option><option value="ea">${L('Bot EA (hiện ở trang Bot EA, chỉ đối tác tải)', 'Bot EA (listed on the Bot EA page, partners download)')}</option></select>`, L('Chọn Bot EA: tự gắn thẻ "Bot EA", đặt quyền xem "Đánh dấu đối tác" (ẩn hướng dẫn với người ngoài) và dùng mẫu cài đặt cho EA.', 'Bot EA: adds the "Bot EA" tag, sets the visibility to "Partner label" (guide hidden from outsiders) and uses the EA install template.'))}</div>
      <div class="ad-ind-step" data-ea-only hidden><span class="ad-ind-n">!</span><div class="ad-field"><p class="ad-sm"><b>${L('Thêm Bot EA gồm 4 việc:', 'Adding a Bot EA takes 4 things:')}</b> ${L('(1) nhập tên, (2) tải file bot .ex5 ở ô "File MT5" bên dưới, (3) dán hoặc nhập hướng dẫn từ file Word ở ô "Hướng dẫn sử dụng", (4) bấm Lưu. Khách đủ điều kiện thấy bot ở trang Bot EA ngay.', '(1) enter the name, (2) upload the .ex5 in the "MT5 file" box below, (3) paste or import the guide from a Word file in "How to use", (4) Save. Eligible customers see the bot on the Bot EA page at once.')}</p></div></div>
      <div class="ad-ind-step"><span class="ad-ind-n">1</span>${field(L('Tên chỉ báo / Bot EA', 'Indicator / Bot EA name') + ' *', `<input class="ad-input" name="name" maxlength="200" required placeholder="${L('VD: Supply Demand XAUUSD: Chỉ Báo Tự Vẽ Vùng Cung Cầu Đa Khung', 'e.g. Supply Demand XAUUSD: Multi-Timeframe Zones')}">`)}</div>
      <div class="ad-ind-step"><span class="ad-ind-n">2</span><div class="ad-ind-blocks">${blockHtml('MT5')}${blockHtml('MT4')}</div></div>
      <div class="ad-ind-step" data-ea-only hidden><span class="ad-ind-n">3</span>${mdField('guide_vi', L('Hướng dẫn sử dụng bot (tiếng Việt)', 'How to use the bot (Vietnamese)'), '', 8, L('Bấm "Nhập từ file Word" để lấy hướng dẫn từ file .docx, hoặc tự gõ. Chỉ đối tác thấy phần này.', 'Use "Import from a Word file" or type it. Only partners see this.'), true)}</div>
    </div>
    <details class="ad-ind-more"><summary>${icon('chevronDown')}${L('Tuỳ chọn thêm (không bắt buộc): mô tả, ảnh bìa, thẻ, quyền xem', 'More options (optional): description, cover, tags, visibility')}</summary>
      <div class="ad-ind-grid">
        ${field(L('Mô tả ngắn (VI)', 'Short description (VI)'), '<textarea class="ad-textarea" name="summary_vi" rows="2" maxlength="600"></textarea>')}
        ${field(L('Mô tả ngắn (EN)', 'Short description (EN)'), '<textarea class="ad-textarea" name="summary_en" rows="2" maxlength="600"></textarea>')}
        ${field(L('Tên tiếng Anh', 'English name'), '<input class="ad-input" name="name_en" maxlength="200">')}
        ${field(L('Tác giả', 'Author'), '<input class="ad-input" name="author" maxlength="120" value="Nam Anh Investor">')}
        ${field(L('Thẻ (cách nhau bởi dấu phẩy)', 'Tags (comma separated)'), '<input class="ad-input" name="tags" placeholder="XAUUSD, Supply & Demand">')}
        ${field(L('Mã tập trung', 'Symbol focus'), '<input class="ad-input" name="symbol" maxlength="20" placeholder="XAUUSD">')}
        ${field(L('Quyền xem', 'Visibility'), `<select class="ad-input" name="visibility">${Object.entries(VIS).map(([k, v]) => `<option value="${k}"${k === 'all' ? ' selected' : ''}>${v}</option>`).join('')}</select>`)}
        ${field(L('Ảnh bìa (URL, không bắt buộc)', 'Cover image URL (optional)'), '<input class="ad-input" name="cover_url" placeholder="https://…">', L('Trống = dùng ảnh của video YouTube', 'Empty = the YouTube thumbnail'))}
        <label class="ad-field ad-ind-check"><input type="checkbox" name="featured"> <span>${L('Nổi bật (hiện lớn đầu trang)', 'Featured (large, at the top)')}</span></label>
      </div>
      <p class="ad-xs ad-muted">${L('Hướng dẫn cài đặt, hỏi đáp, cảnh báo rủi ro: sửa sau trong trang “Sửa chi tiết” (có sẵn mẫu 6 bước cài đặt).', 'Install steps, FAQ and the risk note: edit later in “Full editor” (a 6-step install template is filled in).')}</p>
    </details>
    ${progHtml}
    <p class="ad-err" role="alert" data-msg></p>
    <div class="ad-row"><button type="submit" class="ad-btn ad-ind-save">${icon('check')}${L('Lưu chỉ báo', 'Save indicator')}</button></div>
  </form>
</section>
<section class="ad-card" aria-labelledby="ind-list-t"><header class="ad-card-h"><div><h2 class="ad-card-t" id="ind-list-t">${L('Danh sách chỉ báo', 'Indicators')}</h2><p class="ad-card-s" data-sum></p></div><div data-tabs></div></header><div class="ad-card-b" data-list aria-live="polite">${L('Đang tải…', 'Loading…')}</div></section>
<section class="ad-card" data-links-card></section>`;

  const form = $('[data-add]', el);
  const blocks = ['MT5', 'MT4'].map((pf) => wireBlock(form, pf));
  const msg = $('[data-msg]', form);
  const list = $('[data-list]', el);
  const tabsBox = $('[data-tabs]', el);
  let items = [];

  // Bot EA: partners-only by default (the guide stays hidden from outsiders)
  const onKind = () => {
    const ea = form.kind.value === 'ea';
    if (ea) form.visibility.value = 'partners'; else if (form.visibility.value === 'partners') form.visibility.value = 'all';
    $$('[data-ea-only]', form).forEach((n) => { n.hidden = !ea; });
    const mt4 = $('[data-block="MT4"]', form); if (mt4) mt4.hidden = ea; // a Bot EA is an .ex5 (MT5); an MT4 build can be added later in the full editor
    const more = $('.ad-ind-more', form); if (more && ea) more.open = true;
    const wrap = $('.ad-ind-blocks', form); if (wrap) wrap.style.gridTemplateColumns = ea ? 'minmax(0, 1fr)' : '';
  };
  form.kind.addEventListener('change', onKind);
  wireMd(form);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.textContent = '';
    const name = form.name.value.trim();
    if (!name) { msg.textContent = L('Nhập tên chỉ báo.', 'Enter the indicator name.'); form.name.focus(); return; }
    for (const b of blocks) {
      if (b.yt() === null) { msg.textContent = L(`Link YouTube ${b.pf} chưa đúng.`, `The ${b.pf} YouTube link is not valid.`); return; }
      if (b.drop.problem()) { msg.textContent = b.drop.problem(); return; }
    }
    const fd = new FormData();
    fd.set('name', name);
    const files = [];
    for (const b of blocks) {
      const k = b.pf.toLowerCase();
      if (b.yt()) fd.set(`youtube_url_${k}`, b.yt());
      const f = b.drop.get();
      if (f) { fd.set(`file_${k}`, f, f.name); files.push(f); }
      if (b.version()) fd.set(`version_${k}`, b.version());
    }
    const v = (n) => (form[n] ? form[n].value.trim() : '');
    const isEa = form.kind.value === 'ea';
    const extra = {
      name_en: v('name_en'), author: v('author'), symbol: v('symbol'), tags: withEaTag(v('tags'), isEa), visibility: form.visibility.value, cover_url: v('cover_url'),
      featured: form.featured.checked, content_vi: template('vi', v('summary_vi'), files, isEa), content_en: template('en', v('summary_en'), files, isEa),
    };
    if (isEa && form.guide_vi && form.guide_vi.value.trim()) extra.content_vi.guide = form.guide_vi.value.trim();
    fd.set('data', JSON.stringify(extra));
    const btn = $('button[type=submit]', form); btn.disabled = true;
    setProg(form, files.length ? 0 : null);
    const r = await upload(EP, fd, (p) => setProg(form, p));
    btn.disabled = false; setProg(form, null);
    if (!ctx.alive()) return;
    if (!r.ok) { msg.textContent = errMsg(r); return; }
    toast(L('Đã thêm chỉ báo. Thành viên đã thấy trên trang Chỉ báo.', 'Indicator added. Members can see it now.'));
    form.reset(); blocks.forEach((b) => { b.drop.clear(); $('[data-yt]', b.el).innerHTML = ''; });
    onKind();
    await load();
  });

  const has = (i, pf) => (i.platforms || []).includes(pf);
  function paintList() {
    const shown = items.filter((i) => !tab || has(i, tab));
    const tb = (v, l) => `<button type="button" class="ad-tab" role="tab" data-ptab="${v}" aria-selected="${tab === v}">${l} <span class="cnt">${items.filter((i) => !v || has(i, v)).length}</span></button>`;
    tabsBox.innerHTML = `<div class="ad-tabs" role="tablist">${tb('', L('Tất cả', 'All'))}${tb('MT5', 'MT5')}${tb('MT4', 'MT4')}</div>`;
    list.innerHTML = shown.length ? `<ul class="ad-ind-list">${shown.map(row).join('')}</ul>` : `<p class="ad-muted">${tab ? L(`Chưa có chỉ báo ${tab}. Bấm “Sửa” ở một chỉ báo để thêm file ${tab}, hoặc thêm chỉ báo mới ở trên.`, `No ${tab} indicators yet. Use “Edit” on an indicator to add a ${tab} file, or add a new one above.`) : L('Chưa có chỉ báo. Dùng ô “Thêm chỉ báo” ở trên.', 'No indicators yet. Use “Add an indicator” above.')}</p>`;
  }
  async function load() {
    const r = await api.get(EP);
    if (!ctx.alive()) return;
    if (!r.ok || !Array.isArray(r.data?.items)) { list.innerHTML = errorBox(L('Chưa tải được danh sách chỉ báo.', 'Could not load the indicators.')); return; }
    items = r.data.items;
    const total = items.reduce((a, i) => a + (i.downloads || 0), 0);
    $('[data-sum]', el).textContent = L(`${items.length} chỉ báo · ${num(total)} lượt tải`, `${items.length} indicators · ${num(total)} downloads`);
    paintList();
  }
  tabsBox.addEventListener('click', (e) => { const b = e.target.closest('[data-ptab]'); if (b) { tab = b.dataset.ptab; paintList(); } });
  const row = (i) => {
    const vids = i.videos || {};
    const thumbId = (tab && vids[tab]) || vids.MT5 || vids.MT4 || i.youtube_id;
    const thumb = i.cover_url || (thumbId ? `https://i.ytimg.com/vi/${thumbId}/mqdefault.jpg` : '');
    const pfLine = (pf) => {
      const f = (i.files_by_platform || {})[pf]; const yt = (i.variants || {})[pf]?.youtube_id;
      return `<p class="ad-xs ad-ind-pfline"><span class="ad-ind-pf">${pf}</span>${f ? `v${esc(f.version)} · ${kb(f.size)}` : `<b class="ad-ind-warn">${L('chưa có file', 'no file')}</b>`} · ${yt ? `${icon('play')} ${esc(yt)}` : vids[pf] ? `${icon('play')} ${esc(vids[pf])} <span class="ad-muted">(${L('video chung', 'shared video')})</span>` : L('chưa có video', 'no video')}</p>`;
    };
    return `<li class="ad-ind-row" data-id="${i.id}">
      <span class="ad-ind-thumb">${thumb ? `<img src="${esc(thumb)}" alt="" loading="lazy" width="120" height="68">` : icon('chart')}</span>
      <div class="ad-ind-main">
        <a class="ad-ind-name" href="${adminHref('/admin/indicators/' + i.id)}" data-nav>${esc(i.name)}</a>
        ${(tab ? [tab] : ['MT5', 'MT4']).map(pfLine).join('')}
        <p class="ad-xs ad-muted">${icon('download')} ${num(i.downloads)} ${L('lượt tải', 'downloads')} · ${num(i.downloads_7d)} ${L('trong 7 ngày', 'in 7 days')}${i.featured ? ' · ★ ' + L('Nổi bật', 'Featured') : ''}</p>
      </div>
      <div class="ad-ind-acts">${badge(i.visibility, VIS[i.visibility], VIS_TONE[i.visibility])}
        <button type="button" class="ad-btn-2 is-sm" data-act="edit">${icon('pencil')}${L('Sửa (tên, MT5, MT4)', 'Edit (name, MT5, MT4)')}</button>
        <a class="ad-btn-2 is-sm" href="${adminHref('/admin/indicators/' + i.id)}" data-nav>${icon('doc')}${L('Sửa chi tiết', 'Full editor')}</a>
        <button type="button" class="ad-btn-2 is-sm" data-act="toggle">${i.visibility === 'hidden' ? icon('eye') + L('Hiện', 'Show') : icon('lock') + L('Ẩn', 'Hide')}</button>
        <button type="button" class="ad-btn-2 is-sm ad-ind-del" data-act="delete" aria-label="${L('Xoá', 'Delete')} ${esc(i.name)}">${icon('trash')}</button>
      </div>
    </li>`;
  };

  list.addEventListener('click', async (e) => {
    if (e.target.closest('[data-retry]')) { load(); return; }
    const b = e.target.closest('[data-act]'); if (!b) return;
    const item = items.find((x) => x.id === Number(b.closest('[data-id]').dataset.id)); if (!item) return;
    const act = b.dataset.act;
    if (act === 'edit') { if (await quickEdit(ctx, item, tab) && ctx.alive()) await load(); }
    else if (act === 'toggle') {
      b.disabled = true;
      const r = await api.put(`${EP}/${item.id}`, { visibility: item.visibility === 'hidden' ? 'all' : 'hidden' });
      if (!ctx.alive()) return;
      if (!r.ok) { b.disabled = false; toastErr(r); return; }
      toast(item.visibility === 'hidden' ? L('Đã hiện chỉ báo', 'Indicator shown') : L('Đã ẩn chỉ báo', 'Indicator hidden'));
      await load();
    } else if (act === 'delete') {
      const ok = await confirm({
        title: L('Xoá chỉ báo?', 'Delete this indicator?'), tone: 'danger', confirmLabel: L('Xoá vĩnh viễn', 'Delete permanently'),
        desc: `${esc(item.name)}<br>${L('Mọi phiên bản file, nhật ký tải và số liệu sẽ bị xoá. Muốn tạm dừng thì chọn “Ẩn”.', 'Every file version, the download log and the stats are removed. To pause it, use “Hide” instead.')}`,
        run: () => api.del(`${EP}/${item.id}`),
      });
      if (ok && ctx.alive()) { toast(L('Đã xoá chỉ báo', 'Indicator deleted')); await load(); }
    }
  });
  await load();
  await linksCard(ctx, $('[data-links-card]', el));
}

/** Save the MT5 / MT4 blocks of an existing item: links first (one PUT), then each new file (its own upload). */
async function saveBlocks(id, blocks, extra, root) {
  for (const b of blocks) {
    if (b.yt() === null) return { ok: false, message: L(`Link YouTube ${b.pf} chưa đúng.`, `The ${b.pf} YouTube link is not valid.`) };
    if (b.drop.problem()) return { ok: false, message: b.drop.problem() };
  }
  const variants = Object.fromEntries(blocks.map((b) => [b.pf, { youtube_url: b.yt() || '' }]));
  const r = await api.put(`${EP}/${id}`, { ...extra, variants });
  if (!r.ok) return { ok: false, message: errMsg(r) };
  let last = r;
  for (const b of blocks) {
    const f = b.drop.get(); if (!f) continue;
    const fd = new FormData();
    fd.set('platform', b.pf);
    fd.set('file', f, f.name);
    if (b.version()) fd.set('version', b.version());
    setProg(root, 0);
    last = await upload(`${EP}/${id}/file`, fd, (p) => setProg(root, p));
    setProg(root, null);
    if (!last.ok) return { ok: false, message: `${b.pf}: ${errMsg(last)}` };
  }
  return { ok: true, data: last.data };
}

/** Inline "Sửa": the name and the two platform blocks (link + file + version), each editable on its own. */
async function quickEdit(ctx, item, focus = '') {
  const d = openDialog({
    title: L('Sửa chỉ báo', 'Edit indicator'), size: 'lg',
    body: `<form class="ad-form" data-q novalidate>
      ${field(L('Tên chỉ báo', 'Indicator name') + ' *', `<input class="ad-input" name="name" maxlength="200" required value="${esc(item.name)}">`)}
      ${field(L('Tên tiếng Anh', 'English name'), `<input class="ad-input" name="name_en" maxlength="200" value="${esc(item.name_en)}">`)}
      <div class="ad-ind-blocks">${(focus === 'MT4' ? ['MT4', 'MT5'] : ['MT5', 'MT4']).map((pf) => blockHtml(pf, item)).join('')}</div>
      ${progHtml}
      <p class="ad-err" role="alert" data-msg></p>
      <div class="ad-row"><button type="submit" class="ad-btn">${icon('check')}${L('Lưu', 'Save')}</button></div></form>`,
  });
  ctx.onCleanup(() => d.close(false));
  const f = $('[data-q]', d.body);
  const blocks = ['MT5', 'MT4'].map((pf) => wireBlock(f, pf));
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const m = $('[data-msg]', f); m.textContent = '';
    if (!f.name.value.trim()) { m.textContent = L('Nhập tên chỉ báo.', 'Enter the name.'); return; }
    const btn = $('button[type=submit]', f); btn.disabled = true;
    const r = await saveBlocks(item.id, blocks, { name: f.name.value.trim(), name_en: f.name_en.value.trim() }, f);
    btn.disabled = false;
    if (!r.ok) { m.textContent = r.message; return; }
    toast(L('Đã lưu', 'Saved'));
    d.close(true);
  });
  return d.result;
}


/** Tags with the "Bot EA" tag added (the Bot EA page lists every library item that carries it). */
const withEaTag = (tags, isEa) => { const list = String(tags || '').split(',').map((x) => x.trim()).filter(Boolean); if (isEa && !list.some((x) => x.toLowerCase() === 'bot ea')) list.unshift('Bot EA'); return list.join(', '); };

/** Install steps of a Bot EA (Experts folder, WebRequest, Algo Trading). */
function eaTemplate(lang, summary, files) {
  const mt4 = files.length && files.every((f) => extOf(f.name) === 'ex4');
  const P = mt4 ? 'MetaTrader 4' : 'MetaTrader 5'; const X = mt4 ? '.ex4' : '.ex5'; const Q = mt4 ? 'MQL4' : 'MQL5';
  const vi = lang !== 'en';
  return {
    summary,
    steps: (vi ? [
      { title: 'Tải file bot', body: `Bấm nút tải (${X}) trên trang này.` },
      { title: `Chép file vào ${P}`, body: `Trong ${P}, vào **File → Open Data Folder**, mở **${Q} → Experts** và dán file vào. Nhấn **Ctrl + N**, chuột phải **Expert Advisors → Refresh**.` },
      { title: 'Cho phép bot kết nối kích hoạt', body: 'Vào **Tools → Options → Expert Advisors**, tích **Allow algorithmic trading** và **Allow WebRequest for listed URL**, thêm các địa chỉ mà hướng dẫn của bot yêu cầu.' },
      { title: 'Gắn bot lên biểu đồ', body: 'Kéo bot từ Navigator thả vào biểu đồ, ở tab **Common** tích **Allow Algo Trading**, rồi bật nút **Algo Trading** (màu xanh).' },
      { title: 'Kích hoạt tài khoản', body: 'Gửi số tài khoản MT5 ở trang Bot EA để admin kích hoạt, rồi kiểm tra tab **Experts** không báo lỗi.' },
    ] : [
      { title: 'Download the bot', body: `Press the download button (${X}) on this page.` },
      { title: `Copy the file into ${P}`, body: `In ${P} choose **File → Open Data Folder**, open **${Q} → Experts** and paste the file. Press **Ctrl + N**, right-click **Expert Advisors → Refresh**.` },
      { title: 'Let the bot reach its activation check', body: 'Open **Tools → Options → Expert Advisors**, tick **Allow algorithmic trading** and **Allow WebRequest for listed URL**, and add the addresses the bot guide asks for.' },
      { title: 'Attach the bot to a chart', body: 'Drag the bot from the Navigator onto the chart, tick **Allow Algo Trading** on the **Common** tab, then turn on the **Algo Trading** button (green).' },
      { title: 'Activate the account', body: 'Send your MT5 account number on the Bot EA page so an admin can activate it, then check that the **Experts** tab shows no error.' },
    ]).map((s) => ({ ...s, image: '' })),
    faq: vi
      ? [{ q: 'Bot chạy trên điện thoại được không?', a: `Không. File \`${X}\` chỉ chạy trên **${P}** cài trên máy tính Windows hoặc VPS.` }]
      : [{ q: 'Does it run on a phone?', a: `No. The \`${X}\` file only runs on **${P}** installed on a Windows PC or VPS.` }],
    disclaimer: vi
      ? '**Cảnh báo rủi ro.** Giao dịch CFD, vàng và tiền tệ có đòn bẩy, bạn có thể mất một phần hoặc toàn bộ vốn. EA là công cụ hỗ trợ, **không đảm bảo lợi nhuận**. Hãy chạy thử trên tài khoản demo trước.'
      : '**Risk warning.** CFD, gold and currency trading is leveraged and you can lose some or all of your capital. An EA is a tool and **does not guarantee profit**. Try it on a demo account first.',
  };
}

/** Default texts for a new item: a 6-step MT5/MT4 install guide, FAQ and risk note the admin can edit later. */
function template(lang, summary, files, isEa = false) {
  if (isEa) return eaTemplate(lang, summary, files);
  const mt4 = files.length && files.every((f) => extOf(f.name) === 'ex4');
  const P = mt4 ? 'MetaTrader 4' : 'MetaTrader 5'; const X = mt4 ? '.ex4' : '.ex5'; const Q = mt4 ? 'MQL4' : 'MQL5';
  if (lang === 'en') {
    return {
      summary,
      steps: [
        { title: 'Download the file', body: `Press **Free download (${X})** on this page.` },
        { title: `Open the ${P} data folder`, body: `In ${P} choose **File → Open Data Folder**.` },
        { title: `Paste into ${Q} → Indicators`, body: `Open **${Q}**, then **Indicators**, and paste the \`${X}\` file there.` },
        { title: 'Refresh the Navigator', body: 'Open the **Navigator** (Ctrl+N), right-click **Indicators** → **Refresh**, or restart the terminal.' },
        { title: 'Drag it onto a chart', body: 'Drag the indicator from the Navigator onto the chart (or double-click its name).' },
        { title: 'Confirm the settings', body: 'Keep the defaults the first time and press **OK**.' },
      ].map((s) => ({ ...s, image: '' })),
      faq: [
        { q: 'Do I need to turn on Algo Trading?', a: 'No. **Algo Trading** is only for EAs; an indicator only draws on the chart.' },
        { q: 'My antivirus blocked the file', a: `A \`${X}\` file is a compiled ${P} indicator, not a program. Choose **Keep** or add the ${Q} folder to the exceptions, and compare the SHA-256 shown on this page.` },
      ],
      disclaimer: '**Risk warning.** CFD, gold and currency trading is leveraged and you can lose some or all of your capital. This indicator is an analysis aid only and **does not guarantee profit**.',
    };
  }
  return {
    summary,
    steps: [
      { title: 'Tải file chỉ báo', body: `Bấm **Tải miễn phí (${X})** trên trang này.` },
      { title: `Mở thư mục dữ liệu của ${P}`, body: `Trong ${P}, vào **File → Open Data Folder** (Tệp → Mở thư mục dữ liệu).` },
      { title: `Dán file vào ${Q} → Indicators`, body: `Vào **${Q}** rồi **Indicators**, dán file \`${X}\` vào đây.` },
      { title: 'Làm mới Navigator', body: 'Mở **Navigator** (Ctrl+N), bấm chuột phải vào **Indicators** → **Refresh**, hoặc khởi động lại phần mềm.' },
      { title: 'Kéo chỉ báo lên biểu đồ', body: 'Kéo chỉ báo từ Navigator thả vào biểu đồ (hoặc bấm đúp vào tên chỉ báo).' },
      { title: 'Xác nhận cài đặt', body: 'Lần đầu cứ giữ mặc định và bấm **OK**.' },
    ].map((s) => ({ ...s, image: '' })),
    faq: [
      { q: 'Có cần bật nút Algo Trading không?', a: 'Không. **Algo Trading** chỉ cần cho EA; chỉ báo chỉ vẽ lên biểu đồ.' },
      { q: 'Trình diệt virus chặn file?', a: `File \`${X}\` là chỉ báo đã biên dịch của ${P}, không phải chương trình. Chọn **Giữ lại (Keep)** hoặc thêm thư mục ${Q} vào ngoại lệ, và đối chiếu mã SHA-256 trên trang.` },
    ],
    disclaimer: '**Cảnh báo rủi ro.** Giao dịch CFD, vàng và tiền tệ có đòn bẩy, rủi ro mất một phần hoặc toàn bộ vốn. Chỉ báo chỉ là công cụ hỗ trợ phân tích, **không đảm bảo lợi nhuận**.',
  };
}

/** "Thay file": a new version for one platform (older versions are kept for admins). */
async function fileDialog(ctx, item, pf = 'MT5') {
  const cur = (item.files_by_platform || {})[pf];
  const d = openDialog({
    title: cur ? L(`Thay file ${pf} (phiên bản mới)`, `Replace the ${pf} file (new version)`) : L(`Tải file ${pf}`, `Upload the ${pf} file`), size: 'md',
    desc: cur ? `${pf}: v${esc(cur.version)} · ${esc(cur.name)}` : '',
    body: `<form class="ad-form" data-f novalidate>
      ${dropHtml('ind-rep', pf)}${progHtml}
      ${field(L('Phiên bản mới', 'New version'), '<input class="ad-input" name="version" maxlength="20">', L('Để trống = tự tăng (VD 3.42 → 3.43)', 'Empty = bump automatically (e.g. 3.42 → 3.43)'))}
      ${field(L('Ghi chú thay đổi (VI)', 'Changelog (VI)'), '<input class="ad-input" name="notes" maxlength="2000" placeholder="Bản nâng cấp…">')}
      ${field(L('Ghi chú thay đổi (EN)', 'Changelog (EN)'), '<input class="ad-input" name="notes_en" maxlength="2000">')}
      <p class="ad-err" role="alert" data-msg></p>
      <div class="ad-row"><button type="submit" class="ad-btn">${icon('upload')}${L('Tải lên', 'Upload')}</button></div></form>`,
  });
  ctx.onCleanup(() => d.close(false));
  const f = $('[data-f]', d.body);
  const drop = wireDrop($('[data-drop]', f), $('[data-file]', f), $('[data-files]', f), pf);
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const m = $('[data-msg]', f);
    const file = drop.get();
    if (!file) { m.textContent = L('Chọn file.', 'Choose a file.'); return; }
    if (drop.problem()) { m.textContent = drop.problem(); return; }
    const fd = new FormData();
    fd.set('file', file, file.name);
    fd.set('platform', pf);
    for (const k of ['version', 'notes', 'notes_en']) if (f[k].value.trim()) fd.set(k, f[k].value.trim());
    const btn = $('button[type=submit]', f); btn.disabled = true;
    const r = await upload(`${EP}/${item.id}/file`, fd, (p) => setProg(f, p));
    btn.disabled = false; setProg(f, null);
    if (!r.ok) { m.textContent = errMsg(r); return; }
    toast(L(`Đã tải lên phiên bản ${r.data?.version || ''}`, `Uploaded version ${r.data?.version || ''}`));
    d.close(true);
  });
  return d.result;
}

// ------------------------------------------------------------------------------------------------ full editor
const MD_TOOLS = [['h', '## ', L('Tiêu đề', 'Heading')], ['b', '**', L('Đậm', 'Bold')], ['ul', '- ', L('Gạch đầu dòng', 'Bullet')], ['ol', '1. ', L('Danh sách số', 'Numbered')], ['a', 'link', L('Liên kết', 'Link')], ['img', 'img', L('Ảnh', 'Image')]];
function mdField(name, label, value, rows = 6, hint = '', docx = false) {
  return `<div class="ad-field ad-ind-md"><span class="ad-label">${label}</span>
    <div class="ad-ind-mdbar" role="toolbar" aria-label="${esc(label)}">${MD_TOOLS.map(([k, , t]) => `<button type="button" class="ad-btn-2 is-sm" data-md="${k}" title="${esc(t)}">${k === 'h' ? 'H' : k === 'b' ? '<b>B</b>' : k === 'ul' ? '•' : k === 'ol' ? '1.' : k === 'a' ? icon('link') : icon('photo')}</button>`).join('')}<button type="button" class="ad-btn-2 is-sm" data-md-prev>${icon('eye')}${L('Xem trước', 'Preview')}</button></div>
    ${docx ? `<div class="ad-row" style="margin:.25rem 0"><button type="button" class="ad-btn-2 is-sm" data-docx>${icon('upload')}${L('Nhập từ file Word (.docx)', 'Import from a Word file (.docx)')}</button><span class="ad-xs ad-muted">${L('Chuyển file hướng dẫn Word thành văn bản có định dạng, rồi bạn sửa lại nếu cần.', 'Turns a Word guide into formatted text; edit it afterwards if needed.')}</span></div>` : ''}
    <textarea class="ad-textarea ad-mono" name="${name}" rows="${rows}">${esc(value || '')}</textarea>
    <div class="ad-ind-preview ib-md" data-prev hidden></div>${hint ? `<span class="ad-hint ad-xs ad-muted">${hint}</span>` : ''}</div>`;
}
async function uploadImage() {
  const pick = document.createElement('input'); pick.type = 'file'; pick.accept = 'image/png,image/jpeg,image/webp,image/gif';
  const file = await new Promise((res) => { pick.onchange = () => res(pick.files[0] || null); pick.click(); });
  if (!file) return null;
  if (file.size > 3 * 1024 * 1024) { toast(L('Ảnh tối đa 3 MB.', 'Images up to 3 MB.'), 'err'); return null; }
  const fd = new FormData(); fd.set('image', file, file.name);
  const r = await upload(`${EP}/images`, fd);
  if (!r.ok || !r.data?.url) { toast(errMsg(r), 'err'); return null; }
  return r.data.url;
}
function wireMd(root) {
  root.addEventListener('click', async (e) => {
    const dx = e.target.closest('[data-docx]');
    if (dx) {
      const box0 = dx.closest('.ad-ind-md'); const ta0 = $('textarea', box0);
      const pick = document.createElement('input'); pick.type = 'file'; pick.accept = '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      const file = await new Promise((res) => { pick.onchange = () => res(pick.files[0] || null); pick.click(); });
      if (!file) return;
      if (file.size > 10 * 1024 * 1024) { toast(L('File Word tối đa 10 MB.', 'Word files up to 10 MB.'), 'err'); return; }
      let r; try { r = await docxToMarkdown(await file.arrayBuffer()); } catch { toast(L('Không đọc được file. Hãy dùng file Word .docx.', 'Could not read the file. Use a Word .docx file.'), 'err'); return; }
      if (!r.markdown) { toast(L('File không có nội dung.', 'The file has no text.'), 'err'); return; }
      if (ta0.value.trim() && !(await confirm({ title: L('Thay nội dung hướng dẫn?', 'Replace the guide text?'), desc: L('Nội dung hiện tại sẽ bị thay bằng nội dung từ file Word.', 'The current text will be replaced by the Word file.'), tone: 'warn', confirmLabel: L('Thay', 'Replace') }))) return;
      ta0.value = r.markdown; const pv0 = $('[data-prev]', box0); if (pv0 && !pv0.hidden) pv0.innerHTML = renderMd(ta0.value);
      toast(L(`Đã nhập ${r.stats.headings} tiêu đề, ${r.stats.bullets} dòng, ${r.stats.tables} bảng (bảng thành danh sách). Hãy xem lại rồi bấm Lưu.`, `Imported ${r.stats.headings} headings, ${r.stats.bullets} bullets, ${r.stats.tables} tables (as lists). Review, then Save.`));
      return;
    }
    const b = e.target.closest('[data-md]'); const pv = e.target.closest('[data-md-prev]');
    const box = (b || pv) && (b || pv).closest('.ad-ind-md'); if (!box) return;
    const ta = $('textarea', box);
    if (pv) { const p = $('[data-prev]', box); p.hidden = !p.hidden; if (!p.hidden) p.innerHTML = renderMd(ta.value) || `<p class="ad-muted">—</p>`; return; }
    const k = b.dataset.md; const s = ta.selectionStart; const en = ta.selectionEnd; const sel = ta.value.slice(s, en);
    let ins;
    if (k === 'b') ins = `**${sel || L('chữ đậm', 'bold')}**`;
    else if (k === 'a') { const u = prompt(L('Dán đường link (https://… hoặc /vi/…)', 'Paste the link (https://… or /en/…)')); if (!u) return; ins = `[${sel || L('liên kết', 'link')}](${u.trim()})`; }
    else if (k === 'img') { const u = await uploadImage(); if (!u) return; ins = `\n![${sel || L('ảnh minh hoạ', 'screenshot')}](${u})\n`; }
    else { const pre = k === 'h' ? '## ' : k === 'ul' ? '- ' : '1. '; ins = (s && ta.value[s - 1] !== '\n' ? '\n' : '') + pre + (sel || ''); }
    ta.setRangeText(ins, s, en, 'end'); ta.focus();
    const p = $('[data-prev]', box); if (!p.hidden) p.innerHTML = renderMd(ta.value);
  });
  root.addEventListener('input', (e) => { const box = e.target.closest('.ad-ind-md'); const p = box && $('[data-prev]', box); if (p && !p.hidden) p.innerHTML = renderMd(e.target.value); });
}
const stepRow = (s = {}, i = 0) => `<li class="ad-ind-rep" data-step><span class="ad-ind-n">${i + 1}</span><div class="ad-ind-repb">
  <input class="ad-input" data-k="title" maxlength="200" placeholder="${L('Tên bước', 'Step title')}" value="${esc(s.title || '')}">
  <textarea class="ad-textarea" data-k="body" rows="2" maxlength="4000" placeholder="${L('Nội dung (Markdown: **đậm**, `code`)', 'Text (Markdown: **bold**, `code`)')}">${esc(s.body || '')}</textarea>
  <div class="ad-row nw"><input class="ad-input" data-k="image" placeholder="${L('Ảnh minh hoạ (URL) – bấm Tải ảnh', 'Screenshot URL – or Upload')}" value="${esc(s.image || '')}"><button type="button" class="ad-btn-2 is-sm" data-step-img>${icon('photo')}${L('Tải ảnh', 'Upload')}</button></div>
</div><div class="ad-ind-repa"><button type="button" class="ad-act" data-up title="${L('Lên', 'Up')}">${icon('arrowUp')}</button><button type="button" class="ad-act" data-down title="${L('Xuống', 'Down')}">${icon('arrowDown')}</button><button type="button" class="ad-act" data-del title="${L('Xoá', 'Remove')}">${icon('trash')}</button></div></li>`;
const faqRow = (q = {}) => `<li class="ad-ind-rep" data-faq><div class="ad-ind-repb"><input class="ad-input" data-k="q" maxlength="300" placeholder="${L('Câu hỏi', 'Question')}" value="${esc(q.q || '')}"><textarea class="ad-textarea" data-k="a" rows="2" maxlength="4000" placeholder="${L('Trả lời', 'Answer')}">${esc(q.a || '')}</textarea></div><div class="ad-ind-repa"><button type="button" class="ad-act" data-up>${icon('arrowUp')}</button><button type="button" class="ad-act" data-down>${icon('arrowDown')}</button><button type="button" class="ad-act" data-del>${icon('trash')}</button></div></li>`;
function langPanel(lang, c = {}) {
  return `<div class="ad-ind-lang" data-lang-panel="${lang}" ${lang === 'en' ? 'hidden' : ''}>
    <p class="ad-xs ad-muted">${lang === 'en' ? L('Bỏ trống mục nào thì trang tiếng Anh dùng nội dung tiếng Việt cho mục đó.', 'Any empty section falls back to the Vietnamese text.') : L('Mọi mục bên dưới đều do chủ sở hữu sửa được.', 'The owner can edit every section below.')}</p>
    ${field(L('Mô tả ngắn', 'Short description'), `<textarea class="ad-textarea" data-c="summary" rows="2" maxlength="600">${esc(c.summary || '')}</textarea>`)}
    ${field(L('Điểm nổi bật (mỗi dòng một ý, hiện dấu ✓ vàng)', 'Highlights (one per line, gold ✓ bullets)'), `<textarea class="ad-textarea" data-c="features" rows="4">${esc((c.features || []).join('\n'))}</textarea>`)}
    ${mdField(`about_${lang}`, L('Giới thiệu', 'About'), c.about, 6)}
    <div class="ad-field"><span class="ad-label">${L('Các bước cài đặt (dòng thời gian đánh số)', 'Install steps (numbered timeline)')}</span><ol class="ad-ind-reps" data-steps>${(c.steps || []).map(stepRow).join('')}</ol><button type="button" class="ad-btn-2 is-sm" data-add-step>${icon('plus')}${L('Thêm bước', 'Add a step')}</button></div>
    ${mdField(`guide_${lang}`, L('Hướng dẫn sử dụng (khung thời gian, cách đọc, mẹo)', 'How to use (timeframes, reading, tips)'), c.guide, 10, L('## tạo tiêu đề mục, - tạo gạch đầu dòng.', '## makes a section heading, - makes a bullet.'), true)}
    <div class="ad-field"><span class="ad-label">${L('Hỏi đáp (FAQ)', 'FAQ')}</span><ol class="ad-ind-reps" data-faqs>${(c.faq || []).map(faqRow).join('')}</ol><button type="button" class="ad-btn-2 is-sm" data-add-faq>${icon('plus')}${L('Thêm câu hỏi', 'Add a question')}</button></div>
    ${mdField(`disclaimer_${lang}`, L('Cảnh báo rủi ro', 'Risk warning'), c.disclaimer, 3)}
  </div>`;
}
function readLang(panel) {
  const val = (k) => ($(`[data-c="${k}"]`, panel)?.value || '').trim();
  const ta = (n) => ($(`textarea[name^="${n}_"]`, panel)?.value || '').trim();
  return {
    summary: val('summary'), features: val('features').split('\n').map((x) => x.trim()).filter(Boolean),
    about: ta('about'), guide: ta('guide'), disclaimer: ta('disclaimer'),
    steps: $$('[data-step]', panel).map((li) => ({ title: $('[data-k=title]', li).value.trim(), body: $('[data-k=body]', li).value.trim(), image: $('[data-k=image]', li).value.trim() })).filter((x) => x.title || x.body),
    faq: $$('[data-faq]', panel).map((li) => ({ q: $('[data-k=q]', li).value.trim(), a: $('[data-k=a]', li).value.trim() })).filter((x) => x.q && x.a),
  };
}

export async function indicatorEdit(ctx) {
  const { el } = ctx;
  const id = Number(ctx.params.id || ctx.query?.get?.('id'));
  const back = { href: adminHref('/admin/indicators'), label: L('Chỉ báo', 'Indicators') };
  const r = await api.get(`${EP}/${id}`);
  if (!ctx.alive()) return;
  if (!r.ok || !r.data) { el.innerHTML = pageHeader({ title: L('Chỉ báo', 'Indicators'), crumb: back }) + `<section class="ad-card">${errorBox(L('Không tìm thấy chỉ báo.', 'Indicator not found.'), false)}</section>`; return; }
  let it = r.data;
  ctx.setTitle(it.name);
  const pub = `${L('vi', 'en') === 'en' ? '/en/indicators' : '/vi/chi-bao'}#${encodeURIComponent(it.slug)}`;
  el.innerHTML = pageHeader({ title: it.name, crumb: back, desc: `${badge(it.visibility, VIS[it.visibility], VIS_TONE[it.visibility])} · ${num(it.downloads)} ${L('lượt tải', 'downloads')}`,
    actions: `<a class="ad-btn-2" href="${pub}" target="_blank" rel="noopener">${icon('external')}${L('Xem trang', 'View page')}</a><button type="button" class="ad-btn" data-save>${icon('check')}${L('Lưu thay đổi', 'Save changes')}</button>` })
  + `<div class="ad-ind-edit">
  <form class="ad-card ad-card-b ad-form" data-ed novalidate>
    <h2 class="ad-card-t">${L('Thông tin chính', 'Basics')}</h2>
    <div class="ad-ind-grid">
      ${field(L('Tên chỉ báo', 'Name') + ' *', `<input class="ad-input" name="name" maxlength="200" required value="${esc(it.name)}">`)}
      ${field(L('Tên tiếng Anh', 'English name'), `<input class="ad-input" name="name_en" maxlength="200" value="${esc(it.name_en)}">`)}
      <div>${field(L('Video chung (dự phòng khi MT4 / MT5 chưa có video riêng)', 'Shared video (fallback when MT4 / MT5 has none)'), `<input class="ad-input" name="youtube_url" value="${it.youtube_id ? 'https://youtu.be/' + esc(it.youtube_id) : ''}">`)}<div data-yt></div></div>
      <div>${field(L('Ảnh bìa', 'Cover image'), `<div class="ad-row nw"><input class="ad-input" name="cover_url" value="${esc(it.cover_url)}" placeholder="${L('Trống = ảnh video YouTube', 'Empty = YouTube thumbnail')}"><button type="button" class="ad-btn-2 is-sm" data-cover>${icon('photo')}${L('Tải ảnh', 'Upload')}</button></div>`)}</div>
      ${field(L('Tác giả', 'Author'), `<input class="ad-input" name="author" maxlength="120" value="${esc(it.author)}">`)}
      ${field(L('Tên ngắn (nội bộ)', 'Short name (internal)'), `<input class="ad-input" name="short_name" maxlength="200" value="${esc(it.short_name)}">`)}
      ${field(L('Nền tảng', 'Platform'), `<select class="ad-input" name="platform">${['MT5', 'MT4', 'BOTH'].map((p) => `<option value="${p}"${it.platform === p ? ' selected' : ''}>${p === 'BOTH' ? 'MT4 + MT5' : p}</option>`).join('')}</select>`, L('Tự cập nhật khi tải file .ex4/.ex5', 'Set automatically when .ex4/.ex5 files are uploaded'))}
      ${field(L('Mã tập trung', 'Symbol focus'), `<input class="ad-input" name="symbol" maxlength="20" value="${esc(it.symbol)}">`)}
      ${field(L('Thẻ (cách nhau dấu phẩy)', 'Tags (comma separated)'), `<input class="ad-input" name="tags" value="${esc((it.tags || []).join(', '))}">`)}
      ${field(L('Đường dẫn (slug)', 'Slug'), `<input class="ad-input" name="slug" maxlength="120" value="${esc(it.slug)}">`)}
      ${field(L('Quyền xem', 'Visibility'), `<select class="ad-input" name="visibility">${Object.entries(VIS).map(([k, v]) => `<option value="${k}"${it.visibility === k ? ' selected' : ''}>${v}</option>`).join('')}</select>`, L('“Chỉ đối tác” dùng cùng điều kiện với Bot EA.', '“Partners only” uses the Bot EA partner rule.'))}
      ${field(L('Thứ tự (nhỏ đứng trước)', 'Order (lowest first)'), `<input class="ad-input" type="number" min="0" max="9999" name="sort_order" value="${it.sort_order ?? 0}">`)}
      <label class="ad-field ad-ind-check"><input type="checkbox" name="featured"${it.featured ? ' checked' : ''}> <span>${L('Nổi bật (hiện lớn đầu trang)', 'Featured (large, at the top)')}</span></label>
    </div>
    <h2 class="ad-card-t">${L('Theo nền tảng: MT5 và MT4', 'Per platform: MT5 and MT4')}</h2>
    <p class="ad-xs ad-muted">${L('Trang “Tải Metatrader 5” dùng video và lưu ý của khối MT5, trang “Tải Metatrader 4” dùng khối MT4. File của từng nền tảng: khung “File & phiên bản” bên cạnh.', 'The “Download MetaTrader 5” page uses the MT5 block, the MT4 one the MT4 block. Files per platform: the “Files & versions” panel.')}</p>
    <div class="ad-ind-blocks">${['MT5', 'MT4'].map((pf) => { const v = it.variants?.[pf] || {}; const k = pf.toLowerCase(); return `<fieldset class="ad-ind-block" data-vblock="${pf}"><legend><span class="ad-ind-pf">${pf}</span>${pf === 'MT5' ? 'MetaTrader 5' : 'MetaTrader 4'}</legend>${field(L(`Link YouTube hướng dẫn ${pf}`, `${pf} YouTube guide`), `<input class="ad-input" name="vyt_${k}" value="${v.youtube_id ? 'https://youtu.be/' + esc(v.youtube_id) : ''}" placeholder="https://youtu.be/…">`)}<div data-vyt></div>${field(L(`Lưu ý riêng cho ${pf} (VI, không bắt buộc)`, `${pf} notes (VI, optional)`), `<textarea class="ad-textarea" name="vnotes_${k}" rows="2" maxlength="4000">${esc(v.notes || '')}</textarea>`)}${field(L(`Lưu ý riêng cho ${pf} (EN)`, `${pf} notes (EN)`), `<textarea class="ad-textarea" name="vnotes_en_${k}" rows="2" maxlength="4000">${esc(v.notes_en || '')}</textarea>`)}</fieldset>`; }).join('')}</div>
    <h2 class="ad-card-t">${L('Nội dung trang', 'Page content')}</h2>
    <div class="ad-tabs" role="tablist"><button type="button" class="ad-tab" role="tab" aria-selected="true" data-lt="vi">Tiếng Việt</button><button type="button" class="ad-tab" role="tab" aria-selected="false" data-lt="en">English</button></div>
    ${langPanel('vi', it.content?.vi)}${langPanel('en', it.content?.en)}
    <p class="ad-err" role="alert" data-msg></p>
    <div class="ad-row"><button type="submit" class="ad-btn">${icon('check')}${L('Lưu thay đổi', 'Save changes')}</button></div>
  </form>
  <aside class="ad-stack">
    <section class="ad-card ad-card-b" data-files-card></section>
    <section class="ad-card ad-card-b" data-stats-card></section>
  </aside>
</div>`;
  const f = $('[data-ed]', el);
  const getYt = wireYt(f.youtube_url, $('[data-yt]', f));
  const vYt = Object.fromEntries(['MT5', 'MT4'].map((pf) => { const b = $(`[data-vblock="${pf}"]`, f); return [pf, wireYt($(`[name=vyt_${pf.toLowerCase()}]`, b), $('[data-vyt]', b))]; }));
  wireMd(f);
  f.addEventListener('click', async (e) => {
    const t = e.target;
    const lt = t.closest('[data-lt]');
    if (lt) { $$('[data-lt]', f).forEach((b) => b.setAttribute('aria-selected', String(b === lt))); $$('[data-lang-panel]', f).forEach((p) => { p.hidden = p.dataset.langPanel !== lt.dataset.lt; }); return; }
    if (t.closest('[data-cover]')) { const u = await uploadImage(); if (u) f.cover_url.value = u; return; }
    if (t.closest('[data-add-step]')) { const ol = $('[data-steps]', t.closest('[data-lang-panel]')); ol.insertAdjacentHTML('beforeend', stepRow({}, ol.children.length)); return; }
    if (t.closest('[data-add-faq]')) { $('[data-faqs]', t.closest('[data-lang-panel]')).insertAdjacentHTML('beforeend', faqRow({})); return; }
    const si = t.closest('[data-step-img]'); if (si) { const u = await uploadImage(); if (u) $('[data-k=image]', si.closest('[data-step]')).value = u; return; }
    const li = t.closest('.ad-ind-rep'); if (!li) return;
    if (t.closest('[data-del]')) li.remove();
    else if (t.closest('[data-up]') && li.previousElementSibling) li.parentNode.insertBefore(li, li.previousElementSibling);
    else if (t.closest('[data-down]') && li.nextElementSibling) li.parentNode.insertBefore(li.nextElementSibling, li);
    $$('[data-steps]', f).forEach((ol) => $$('[data-step] .ad-ind-n', ol).forEach((n, i) => { n.textContent = String(i + 1); }));
  });
  async function save(e) {
    if (e) e.preventDefault();
    const m = $('[data-msg]', f); m.textContent = '';
    const yt = getYt();
    if (yt === null) { m.textContent = L('Link YouTube chưa đúng.', 'The YouTube link is not valid.'); return; }
    for (const pf of ['MT5', 'MT4']) if (vYt[pf]() === null) { m.textContent = L(`Link YouTube ${pf} chưa đúng.`, `The ${pf} YouTube link is not valid.`); return; }
    const variants = Object.fromEntries(['MT5', 'MT4'].map((pf) => { const k = pf.toLowerCase(); return [pf, { youtube_url: vYt[pf]() || '', notes: f[`vnotes_${k}`].value.trim(), notes_en: f[`vnotes_en_${k}`].value.trim() }]; }));
    const body = {
      variants,
      name: f.name.value.trim(), name_en: f.name_en.value.trim(), youtube_url: yt, cover_url: f.cover_url.value.trim(), author: f.author.value.trim(),
      short_name: f.short_name.value.trim(), platform: f.platform.value, symbol: f.symbol.value.trim(), tags: f.tags.value, slug: f.slug.value.trim(),
      visibility: f.visibility.value, sort_order: Number(f.sort_order.value || 0), featured: f.featured.checked,
      content_vi: readLang($('[data-lang-panel=vi]', f)), content_en: readLang($('[data-lang-panel=en]', f)),
    };
    const btns = $$('[data-save], [data-ed] button[type=submit]', el); btns.forEach((b) => { b.disabled = true; });
    const r = await api.put(`${EP}/${id}`, body);
    btns.forEach((b) => { b.disabled = false; });
    if (!ctx.alive()) return;
    if (!r.ok) { m.textContent = errMsg(r); toast(errMsg(r), 'err'); return; }
    it = r.data; ctx.setTitle(it.name);
    toast(L('Đã lưu. Trang thành viên đã cập nhật.', 'Saved. The member page is updated.'));
  }
  f.addEventListener('submit', save);
  $('[data-save]', el).addEventListener('click', () => save());

  const filesCard = $('[data-files-card]', el);
  const statsCard = $('[data-stats-card]', el);
  function paintFiles() {
    const cur = it.files_by_platform || {};
    filesCard.innerHTML = `<div class="ad-row sb"><h2 class="ad-card-t">${L('File & phiên bản', 'Files & versions')}</h2><span class="ad-row nw">${['MT5', 'MT4'].map((pf) => `<button type="button" class="ad-btn-2 is-sm" data-up-file="${pf}">${icon('upload')}${pf}: ${cur[pf] ? L('Thay file', 'Replace') : L('Tải file', 'Upload')}</button>`).join('')}</span></div>
      ${(it.files || []).length ? `<ul class="ad-ind-vers">${it.files.map((v) => `<li class="${v.is_current ? 'is-cur' : ''}">
        <div class="ad-row sb nw"><b>${esc(v.platform)} v${esc(v.version)}</b>${v.is_current ? badge('active', L('Hiện tại', 'Current'), 'success') : `<button type="button" class="ad-link ad-xs" data-cur="${v.id}">${L('Dùng lại bản này', 'Make current')}</button>`}</div>
        <p class="ad-xs ad-muted">${esc(v.name)} · ${kb(v.size)} · ${dateTime(v.updated_at)} · ${num(v.downloads)} ${L('lượt', 'dl')}</p>
        <p class="ad-xs ad-mono ad-trunc" title="SHA-256">${esc(v.sha256)}</p>
        <div class="ad-row nw"><input class="ad-input is-sm" data-note="${v.id}" value="${esc(v.notes)}" placeholder="${L('Ghi chú thay đổi', 'Changelog note')}"><button type="button" class="ad-btn-2 is-sm" data-save-note="${v.id}">${L('Lưu', 'Save')}</button><a class="ad-btn-2 is-sm" href="${EP}/${id}/files/${v.id}/download" download>${icon('download')}</a></div>
      </li>`).join('')}</ul>` : `<p class="ad-muted">${L('Chưa có file. Thành viên sẽ thấy “File đang được cập nhật”.', 'No file yet. Members see “File is being updated”.')}</p>`}`;
  }
  function paintStats() {
    const st = it.stats || {};
    const days = st.per_day || [];
    const max = Math.max(1, ...days.map((d) => d.n));
    statsCard.innerHTML = `<h2 class="ad-card-t">${L('Thống kê tải', 'Download stats')}</h2>
      <p class="ad-xs ad-muted">${num(it.downloads)} ${L('lượt tải', 'downloads')} · ${num(it.downloads_7d)} ${L('trong 7 ngày', 'in 7 days')} · ${num(st.unique_users || 0)} ${L('người tải', 'people')}</p>
      ${days.length ? `<div class="ad-ind-bars" role="img" aria-label="${L('Lượt tải theo ngày (30 ngày)', 'Downloads per day (30 days)')}">${days.map((d) => `<span title="${esc(d.day)}: ${d.n}" style="height:${Math.max(6, Math.round(d.n / max * 100))}%"></span>`).join('')}</div><p class="ad-xs ad-muted">${esc(days[0].day)} → ${esc(days[days.length - 1].day)}</p>` : `<p class="ad-muted ad-xs">${L('Chưa có lượt tải trong 30 ngày.', 'No downloads in the last 30 days.')}</p>`}
      <h3 class="ad-sec-t">${L('Người tải gần đây', 'Last downloaders')}</h3>
      ${(st.last_downloads || []).length ? `<ul class="ad-ind-last">${st.last_downloads.map((d) => `<li><span class="ad-trunc"><b>${esc(d.user.name || '—')}</b> · ${esc(d.user.email)}</span><span class="ad-xs ad-muted">${dateTime(d.at)} · v${esc(d.version || '?')} · ${esc(d.ip || '')}</span></li>`).join('')}</ul>` : `<p class="ad-muted ad-xs">—</p>`}`;
  }
  async function reload() { const x = await api.get(`${EP}/${id}`); if (x.ok && ctx.alive()) { it = x.data; paintFiles(); paintStats(); } }
  filesCard.addEventListener('click', async (e) => {
    const uf = e.target.closest('[data-up-file]');
    if (uf) { if (await fileDialog(ctx, it, uf.dataset.upFile)) await reload(); return; }
    const sn = e.target.closest('[data-save-note]');
    if (sn) { const v = $(`[data-note="${sn.dataset.saveNote}"]`, filesCard).value; const x = await api.put(`${EP}/${id}/files/${sn.dataset.saveNote}`, { notes: v }); if (x.ok) { toast(L('Đã lưu ghi chú', 'Note saved')); it = x.data; paintFiles(); } else toastErr(x); return; }
    const cu = e.target.closest('[data-cur]');
    if (cu) { const x = await api.put(`${EP}/${id}/files/${cu.dataset.cur}`, { is_current: true }); if (x.ok) { toast(L('Đã chuyển phiên bản hiện tại', 'Current version changed')); it = x.data; paintFiles(); } else toastErr(x); }
  });
  paintFiles(); paintStats();
}

// ------------------------------------------------------------------------------------------------ MetaTrader links
/** "Link tải MetaTrader & sàn": the download buttons and support contacts on the MT4 / MT5 pages (setting indicators.links). */
async function linksCard(ctx, box) {
  const DEV = [['official', L('Trang tải chính thức', 'Official download page')], ['windows', 'Windows'], ['mac', 'macOS'], ['android', 'Android (Google Play)'], ['ios', 'iPhone / iPad (App Store)'], ['web', 'Web Terminal'], ['video', L('Video hướng dẫn cài đặt (link YouTube)', 'Install guide video (YouTube link)')], ['custom', L('Bản cài từ sàn (link tải thêm, không bắt buộc)', 'Broker installer (extra download link, optional)')], ['custom_label', L('Tên nút cho bản cài thêm', 'Label of the extra download button')]];
  const BRK = [['exness', 'Exness'], ['xm', 'XM'], ['vantage', 'Vantage']];
  async function paint() {
    const r = await api.get(`${EP}/links`);
    if (!ctx.alive()) return;
    if (!r.ok || !r.data?.links) { box.innerHTML = errorBox(L('Chưa tải được link MetaTrader.', 'Could not load the MetaTrader links.'), false); return; }
    const k = r.data.links;
    const inp = (name, v) => `<input class="ad-input" name="${name}" value="${esc(v || '')}">`;
    box.innerHTML = `<details class="ad-ind-more ad-card-b"><summary>${icon('chevronDown')}${L('Link tải MetaTrader 4 / 5, sàn đối tác và kênh hỗ trợ (trang “Tải Metatrader 4 / 5”)', 'MetaTrader 4 / 5 downloads, install videos, partner brokers and support (the “Download MetaTrader 4 / 5” pages)')}</summary>
      <form class="ad-form" data-links novalidate>
        <p class="ad-xs ad-muted">${L('Link bắt đầu bằng https:// hoặc đường dẫn trong site như /go/exness (tự thêm /vi hoặc /en). Để trống = dùng mặc định.', 'Links start with https:// or a site path such as /go/exness (/vi or /en is added). Empty = default.')}</p>
        <div class="ad-ind-blocks">${['mt5', 'mt4'].map((pf) => `<fieldset class="ad-ind-block"><legend><span class="ad-ind-pf">${pf.toUpperCase()}</span>MetaTrader ${pf.slice(2)}</legend>${DEV.map(([d, label]) => field(label, inp(`${pf}.${d}`, k[pf][d]))).join('')}${BRK.map(([b, name]) => field(L(`${name}: trang ${pf.toUpperCase()} của sàn`, `${name}: broker ${pf.toUpperCase()} page`), inp(`brokers.${b}.${pf}`, k.brokers[b][pf]))).join('')}</fieldset>`).join('')}</div>
        <div class="ad-ind-grid">${field('Telegram', inp('support.telegram', k.support.telegram))}${field('Zalo', inp('support.zalo', k.support.zalo))}${field('Email', inp('support.email', k.support.email))}</div>
        <p class="ad-err" role="alert" data-msg></p>
        <div class="ad-row"><button type="submit" class="ad-btn">${icon('check')}${L('Lưu link', 'Save links')}</button><button type="button" class="ad-btn-2" data-reset>${icon('refresh')}${L('Về mặc định', 'Reset to defaults')}</button></div>
      </form></details>`;
    const f = $('[data-links]', box);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const links = { mt5: {}, mt4: {}, brokers: { exness: {}, xm: {}, vantage: {} }, support: {} };
      for (const el of $$('input[name]', f)) {
        const path = el.name.split('.'); let o = links;
        for (let i = 0; i < path.length - 1; i++) o = o[path[i]];
        if (el.value.trim()) o[path[path.length - 1]] = el.value.trim();
      }
      const x = await api.put(`${EP}/links`, { links });
      if (!ctx.alive()) return;
      if (!x.ok) { $('[data-msg]', f).textContent = L('Có link chưa đúng: ', 'Some links are invalid: ') + Object.keys(x.errors || {}).join(', '); return; }
      toast(L('Đã lưu link. Trang MT4 / MT5 dùng link mới ngay.', 'Links saved. The MT4 / MT5 pages use them now.'));
    });
    $('[data-reset]', f).addEventListener('click', async () => {
      const ok = await confirm({ title: L('Về link mặc định?', 'Reset to the default links?'), run: () => api.put(`${EP}/links`, { reset: true }) });
      if (ok && ctx.alive()) { toast(L('Đã về mặc định', 'Defaults restored')); await paint(); }
    });
  }
  await paint();
}
