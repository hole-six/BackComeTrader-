import { $, L, esc, adminHref, dateTime } from '../core.js';
import { api, errText } from '../api.js';
import { DataTable, badge, confirm, formDialog, icon, pageHeader, toast, toastErr } from '../ui.js';

const path = '/api/admin/editorial';
const languages = [['vi', 'Tiếng Việt'], ['en', 'English']];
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
  }) + `<nav class="ad-row" style="gap:.5rem;flex-wrap:wrap;margin-bottom:1rem" aria-label="${esc(L('Loại nội dung', 'Content type'))}">${menu}</nav><div data-list></div>`;

  const table = new DataTable($('[data-list]', el), {
    id: `editorial-${kind}`, perPage: 20,
    search: { placeholder: L('Tìm theo tiêu đề hoặc đường dẫn', 'Search title or URL slug') },
    tabs: { key: 'status', items: [['', L('Tất cả', 'All')], ...statuses], value: '' },
    filters: [{ key: 'locale', label: L('Ngôn ngữ', 'Language'), options: [['', L('Cả hai', 'Both')], ...languages] }],
    empty: L('Chưa có nội dung mới trong mục này.', 'This section has no new entries.'),
    fetch: async (state) => {
      const result = await api.get(path, { kind, status: state.tab, locale: state.filters.locale, search: state.q, page: state.page });
      if (!result.ok) return { error: errText(result, L) };
      return { rows: result.data.entries, total: result.data.total, lastPage: result.data.lastPage };
    },
    columns: [
      { key: 'title', label: L('Tiêu đề', 'Title'), nohide: true, render: (entry) => `<b>${esc(entry.title)}</b><p class="ad-xs ad-muted">${esc(entry.slug)}</p>` },
      { key: 'locale', label: L('Ngôn ngữ', 'Language'), render: (entry) => esc(entry.locale.toUpperCase()) },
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

  async function edit(entry) {
    let values = { locale: 'vi', status: 'draft' };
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
          .toLowerCase().replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').slice(0, 100).replace(/^-|-$/g, '');
        return api.post(path, { ...data, kind, slug });
      },
    });
    if (saved) { toast(L('Đã lưu nội dung', 'Entry saved')); table.reload(); }
  }

  async function remove(entry) {
    if (!(await confirm({ title: L('Xóa bản nháp?', 'Delete this draft?'), desc: esc(entry.title), tone: 'danger' }))) return;
    const result = await api.del(`${path}/${entry.id}`);
    if (!result.ok) return toastErr(result);
    toast(L('Đã xóa bản nháp', 'Draft deleted'));
    table.reload();
  }
}
