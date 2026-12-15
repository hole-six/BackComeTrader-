import { $, $$, L, esc, adminHref, dateTime, boot, uiLang } from '../core.js';
import { api, errText } from '../api.js';
import { DataTable, badge, confirm, formDialog, icon, pageHeader, toast, toastErr } from '../ui.js';

const path = '/api/admin/editorial';
// every language of the site registry (src/config/langs.mjs, sent by the page shell as boot.langs): entries can be written in any of them
const languages = (Array.isArray(boot.langs) && boot.langs.length ? boot.langs.map((l) => [l.c, l.n]) : [['vi', 'Tiếng Việt'], ['en', 'English']]);
const langName = (code) => (languages.find(([c]) => c === code) || [code, code])[1];
const statuses = [['draft', L('Bản nháp', 'Draft')], ['published', L('Đã xuất bản', 'Published')]];
const tabs = [
  ['blog', 'Blog', L('Thêm bài viết', 'Add article')],
  ['academy', L('Học viện', 'Academy'), L('Thêm bài học', 'Add lesson')],
  ['library', L('Thư viện', 'Library'), L('Thêm sách hoặc tài liệu', 'Add book or resource')],
];

export async function editorial(ctx) {
  const { el, query } = ctx;
  const [kind, , createLabel] = tabs.find(([key]) => query.get('kind') === key) || tabs[0];
  const menu = tabs.map(([key, label]) => `<a class="${key === kind ? 'ad-btn' : 'ad-btn-2'}"
href="${adminHref(`/admin/editorial?kind=${key}`)}"${key === kind ? ' aria-current="page"' : ''}>${esc(label)}</a>`).join('');
  el.innerHTML = pageHeader({
    title: L('Blog, Học viện & Thư viện', 'Blog, Academy & Library'),
    desc: L('Nội dung mới xuất hiện trong danh mục của ngôn ngữ đã chọn sau khi xuất bản.', 'Published entries appear in the catalogue for the selected language.'),
    actions: `<button class="ad-btn" type="button" data-new>${icon('plus')}${esc(createLabel)}</button>`,
  }) + `<nav class="ad-row" style="gap:.5rem;flex-wrap:wrap;margin-bottom:1rem" aria-label="${esc(L('Loại nội dung', 'Content type'))}">${menu}</nav><details class="ad-card ad-matrix-wrap" data-matrix-wrap style="margin-bottom:1rem"><summary class="ad-b">${esc(L('Bản dịch theo ngôn ngữ', 'Translations by language'))}</summary><div data-matrix class="ad-matrix-scroll"><p class="ad-muted ad-xs">${esc(L('Mở để xem.', 'Open to load.'))}</p></div></details><div data-list></div>`;

  const table = new DataTable($('[data-list]', el), {
    id: `editorial-${kind}`, perPage: 20,
    search: { placeholder: L('Tìm theo tiêu đề hoặc đường dẫn', 'Search title or URL slug') },
    tabs: { key: 'status', items: [['', L('Tất cả', 'All')], ...statuses], value: '' },
    filters: [{ key: 'locale', label: L('Ngôn ngữ', 'Language'), options: [['', L('Tất cả ngôn ngữ', 'All languages')], ...languages] }],
    empty: L('Chưa có nội dung mới trong mục này.', 'This section has no new entries.'),
    fetch: async (state) => {
      const result = await api.get(path, { kind, status: state.tab, locale: state.filters.locale, search: state.q, page: state.page });
      if (!result.ok) return { error: errText(result, L) };
      return { rows: result.data.entries, total: result.data.total, lastPage: result.data.lastPage };
    },
    columns: [
      { key: 'title', label: L('Tiêu đề', 'Title'), nohide: true, render: (entry) => `<b>${esc(entry.title)}</b><p class="ad-xs ad-muted">${esc(entry.slug)}${entry.translation_group ? ` · ${esc(L('nhóm bản dịch', 'translation group'))}: ${esc(entry.translation_group)}` : ''}</p>` },
      { key: 'locale', label: L('Ngôn ngữ', 'Language'), render: (entry) => `<span title="${esc(langName(entry.locale))}">${esc(entry.locale.toUpperCase())}</span>` },
      { key: 'status', label: L('Trạng thái', 'Status'), render: (entry) => badge(entry.status, statuses.find(([key]) => key === entry.status)?.[1], entry.status === 'published' ? 'success' : 'muted') },
      { key: 'updated_at', label: L('Cập nhật', 'Updated'), render: (entry) => dateTime(entry.updated_at) },
      { key: 'actions', label: L('Thao tác', 'Actions'), nohide: true, render: (entry) => `<div class="ad-acts">
<a class="ad-link" href="${entry.status === 'published' ? esc(entry.url) : `${path}/${entry.id}/preview`}" target="_blank" rel="noopener">${L('Xem', 'View')}</a>
<button class="ad-btn-2 is-sm" type="button" data-act="edit">${L('Sửa', 'Edit')}</button>
${entry.status === 'draft' ? `<button class="ad-btn-2 is-sm" type="button" data-act="delete">${L('Xóa nháp', 'Delete draft')}</button>` : ''}</div>` },
    ],
    onAction: { edit, delete: remove },
  });
  $('[data-new]', el).addEventListener('click', () => edit());

  // Translation matrix: one row per translation group, one cell per language (published / draft / missing). A missing cell
  // starts a new entry in that language linked to the same group, so every page can be written in all 15 languages.
  const wrap = $('[data-matrix-wrap]', el);
  const matrix = $('[data-matrix]', el);
  const cell = (g, code) => {
    const e = g.langs[code];
    if (!e) return `<button type="button" class="ad-badge t-muted nodot" data-add="${esc(code)}" title="${esc(L('Thiếu bản dịch', 'Missing translation'))} · ${esc(langName(code))}">+</button>`;
    const pub = e.status === 'published';
    return `<button type="button" class="ad-badge t-${pub ? 'success' : 'warn'} nodot" data-open="${e.id}" title="${esc(langName(code))} · ${esc(pub ? L('Đã xuất bản', 'Published') : L('Bản nháp', 'Draft'))}">${pub ? '✓' : '✎'}</button>`;
  };
  async function loadMatrix() {
    matrix.innerHTML = `<p class="ad-muted ad-xs">${esc(L('Đang tải…', 'Loading…'))}</p>`;
    const result = await api.get(`${path}/translations`, { kind });
    if (!result.ok) { matrix.innerHTML = `<p class="ad-xs ad-err">${esc(errText(result, L))}</p>`; return; }
    const groups = result.data.groups;
    const head = languages.map(([c, n]) => `<th title="${esc(n)}">${esc(c.toUpperCase())}</th>`).join('');
    const rows = groups.slice(0, 200).map((g, i) => {
      const first = Object.values(g.langs)[0];
      return `<tr data-g="${i}"><td class="ad-matrix-t">${esc((g.langs.en || g.langs.vi || first).title)}<p class="ad-xs ad-muted">${esc(g.group || '')}</p></td>${languages.map(([c]) => `<td>${cell(g, c)}</td>`).join('')}</tr>`;
    }).join('');
    matrix.innerHTML = groups.length
      ? `<p class="ad-xs ad-muted">✓ ${esc(L('đã xuất bản', 'published'))} · ✎ ${esc(L('bản nháp', 'draft'))} · + ${esc(L('chưa có (bấm để tạo)', 'missing (click to create)'))}</p><div class="ad-tablewrap" style="overflow:auto"><table class="ad-table"><thead><tr><th>${esc(L('Nội dung', 'Entry'))}</th>${head}</tr></thead><tbody>${rows}</tbody></table></div>`
      : `<p class="ad-muted ad-xs">${esc(L('Chưa có nội dung.', 'No entries yet.'))}</p>`;
    matrix._groups = groups;
  }
  wrap.addEventListener('toggle', () => { if (wrap.open) loadMatrix(); });
  matrix.addEventListener('click', async (e) => {
    const open = e.target.closest('[data-open]');
    if (open) { const r = await api.get(`${path}/${open.dataset.open}`); if (!r.ok) return toastErr(r); return edit(r.data); }
    const add = e.target.closest('[data-add]');
    if (!add) return;
    const g = matrix._groups[Number(add.closest('tr').dataset.g)];
    const src = Object.values(g.langs)[0];
    let group = g.group;
    if (!group) { // link the existing entry first: its slug becomes the group id
      const full = await api.get(`${path}/${src.id}`);
      if (!full.ok) return toastErr(full);
      const put = await api.put(`${path}/${src.id}`, { ...full.data, translation_group: full.data.slug });
      if (!put.ok) return toastErr(put);
      group = full.data.slug;
    }
    await edit(null, { locale: add.dataset.add, translation_group: group, status: 'draft' });
  });

  async function edit(entry, preset) {
    let values = { locale: languages.some(([c]) => c === uiLang) ? uiLang : 'vi', status: 'draft', ...(preset || {}) };
    if (entry) {
      const result = await api.get(`${path}/${entry.id}`);
      if (!result.ok) return toastErr(result);
      values = result.data;
    }
    const fields = [
      { name: 'title', label: L('Tiêu đề', 'Title'), required: true, maxLen: 160, span: 2 },
      ...(!entry ? [
        { name: 'locale', label: L('Ngôn ngữ', 'Language'), type: 'select', options: languages },
        { name: 'slug', label: L('Đuôi URL', 'URL slug'), maxLen: 100,
          hint: L('Để trống để tạo từ tiêu đề. URL được cố định khi lưu lần đầu.', 'Leave blank to generate from title. The URL is fixed on first save.'),
          pattern: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'a-z, 0-9, -'] },
      ] : []),
      { name: 'translation_group', label: L('Nhóm bản dịch', 'Translation group'), maxLen: 100, span: 2,
        hint: L('Các bài cùng nhóm (a-z, 0-9, -) là bản dịch của nhau: trang xuất bản có liên kết hreflang giữa các ngôn ngữ. Để trống nếu không có bản dịch.', 'Entries that share this id (a-z, 0-9, -) are translations of each other: the published pages link to each other with hreflang. Leave empty when there are no translations.'),
        pattern: [/^([a-z0-9]+(?:-[a-z0-9]+)*)?$/, 'a-z, 0-9, -'] },
      { name: 'summary', label: L('Tóm tắt', 'Summary'), type: 'textarea', rows: 2, required: true, maxLen: 320, span: 2 },
      { name: 'author', label: L('Tác giả', 'Author'), maxLen: 100 },
      { name: 'status', label: L('Trạng thái', 'Status'), type: 'select', options: statuses },
      { name: 'content', label: L('Nội dung', 'Content'), type: 'textarea', rows: 12, maxLen: 200000, span: 2,
        hint: L('Dùng # cho tiêu đề, - cho danh sách. Có thể thay nội dung bằng liên kết tài liệu HTTPS.', 'Use # for headings and - for lists. You can supply an HTTPS resource link instead of text.') },
      { name: 'source_url', label: L('Liên kết tài liệu HTTPS', 'HTTPS resource link'), type: 'url', maxLen: 1024, span: 2 },
    ];
    const saved = await formDialog({
      title: entry ? L('Sửa nội dung', 'Edit entry') : createLabel,
      desc: entry ? `${entry.locale.toUpperCase()} · ${entry.slug}` : '',
      fields, values, size: 'lg',
      onSubmit: (data) => {
        if (entry) return api.put(`${path}/${entry.id}`, data);
        const slug = data.slug || data.title.normalize('NFD').replace(/\p{Diacritic}/gu, '')
          .toLowerCase().replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').slice(0, 100).replace(/^-|-$/g, '')
          // titles in non-Latin scripts (ko, ja, ar, ...) leave nothing to slugify: use the group id + language, else a time-based id
          || (data.translation_group ? `${data.translation_group}-${data.locale}` : `${kind}-${Date.now().toString(36)}`);
        return api.post(path, { ...data, kind, slug });
      },
    });
    if (saved) { toast(L('Đã lưu nội dung', 'Entry saved')); table.reload(); if (wrap.open) loadMatrix(); }
  }

  async function remove(entry) {
    if (!(await confirm({ title: L('Xóa bản nháp?', 'Delete this draft?'), desc: esc(entry.title), tone: 'danger' }))) return;
    const result = await api.del(`${path}/${entry.id}`);
    if (!result.ok) return toastErr(result);
    toast(L('Đã xóa bản nháp', 'Draft deleted'));
    table.reload();
  }
}
