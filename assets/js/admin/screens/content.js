/* Content: academy (ADM-61) and app blog posts / categories (ADM-60). OWNER: admin-ui. */
import { $, esc, L, adminHref, date } from '../core.js';
import { api, listOf, errText } from '../api.js';
import { icon, badge, tag, toast, toastErr, formDialog, card } from '../ui.js';
import { listPage, formPage, del, autoSlug } from './_kit.js';

const LEVELS = [['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']];
const CSTATUS = [['draft', 'Draft'], ['published', 'Published'], ['coming_soon', 'Coming soon']];
const acCats = async () => { const r = await api.get('/api/admin/academy/categories', { per_page: 100 }); return r.ok ? listOf(r, 'categories').rows : []; };

export async function academy(ctx) {
  const table = listPage(ctx, { title: 'Academy', desc: L('Khoá học, bài học và quiz. Khoá học đã xuất bản tự đồng bộ lên trang Academy của website.', 'Courses, lessons and quizzes. Published courses sync to the website academy.'), actions: `<a class="ad-btn-2 is-sm" href="${adminHref('/admin/academy/categories')}" data-nav>${icon('folder')}${L('Danh Mục', 'Categories')}</a><a class="ad-btn is-sm" href="${adminHref('/admin/academy/create')}" data-nav>${icon('plus')}${L('Tạo Khoá Học', 'Create course')}</a>`, api: '/api/admin/academy/courses', key: 'courses',
    table: { id: 'academy', exportName: 'courses', search: { placeholder: L('Tìm khoá học…', 'Search courses…') }, sort: { key: 'order', dir: 'asc' },
      columns: [
        { key: 'order', label: '#', cls: 'c-num c-tight', sort: true, render: (c) => `<span class="ad-row nw"><button type="button" class="ad-act" data-act="up" title="${L('Lên', 'Up')}">${icon('arrowUp', 's3')}</button>${c.order + 1}</span>` },
        { key: 'title', label: L('Khoá học', 'Course'), nohide: true, render: (c) => `<p style="color:var(--ad-text);font-weight:500">${esc(L(c.title_vi || c.title, c.title))}</p><p class="ad-xs ad-muted">${esc(c.category ? L(c.category.name_vi || c.category.name, c.category.name) : '—')} · ${c.lessons || 0} ${L('bài', 'lessons')} · ${c.quizzes || 0} quiz · ${c.duration_minutes || 0}′</p>` },
        { key: 'level', label: 'Level', render: (c) => tag((LEVELS.find((x) => x[0] === c.level) || [, c.level])[1]) },
        { key: 'access', label: L('Quyền xem', 'Access'), render: (c) => tag(c.access === 'members' ? 'Members' : 'Public') },
        { key: 'status', label: 'Status', sort: true, render: (c) => badge(c.status, (CSTATUS.find((x) => x[0] === c.status) || [, c.status])[1]) },
        { key: 'actions', label: '', cls: 'c-act', nohide: true, render: (c) => `<div class="ad-acts"><a class="ad-act" href="${adminHref('/admin/academy/edit/' + c.id)}" data-nav title="Edit">${icon('pencil')}</a><button type="button" class="ad-act err" data-act="del" title="Delete">${icon('trash')}</button></div>` },
      ],
      rowClick: (c) => ctx.nav('/admin/academy/edit/' + c.id),
      onAction: {
        del: (c) => del(`/api/admin/academy/courses/${c.id}`, c.title, () => table.reload()),
        up: async (c, b, t) => { const rows = t.rows.slice().sort((a, x) => a.order - x.order); const i = rows.findIndex((x) => x.id === c.id); if (i <= 0) return; [rows[i - 1], rows[i]] = [rows[i], rows[i - 1]]; const r = await api.post('/api/admin/academy/courses/reorder', { ids: rows.map((x) => x.id) }); if (!r.ok) return toastErr(r); toast(L('Đã sắp xếp lại', 'Reordered')); t.reload(); },
      } } });
}
export async function academyCategories(ctx) {
  const F = [{ name: 'name', label: 'Name (EN)', required: true, maxLen: 255 }, { name: 'name_vi', label: 'Tên (VI)', maxLen: 255 }, { name: 'slug', label: 'Slug', pattern: [/^[a-z0-9-]+$/, 'a-z, 0-9, -'] }, { name: 'order', label: 'Order', type: 'number', int: true, min: 0 }, { name: 'description', label: 'Description (EN)', type: 'textarea', rows: 2 }, { name: 'description_vi', label: 'Mô tả (VI)', type: 'textarea', rows: 2 }, { name: 'is_active', label: 'Active', type: 'switch' }];
  const edit = async (c) => { const v = await formDialog({ title: c ? L('Sửa danh mục', 'Edit category') : L('Thêm danh mục', 'Add category'), fields: F, values: c || { is_active: true, order: 0 }, onSubmit: (x) => (c ? api.put(`/api/admin/academy/categories/${c.id}`, x) : api.post('/api/admin/academy/categories', x)) }); if (v) { toast(L('Đã lưu', 'Saved')); table.reload(); } };
  const table = listPage(ctx, { title: L('Danh Mục Academy', 'Academy Categories'), actions: `<button type="button" class="ad-btn is-sm" data-new>${icon('plus')}${L('Thêm danh mục', 'Add category')}</button>`, api: '/api/admin/academy/categories', key: 'categories',
    table: { id: 'ac-cats', exportName: 'academy-categories', columns: [{ key: 'name', label: 'Name', render: (c) => `${esc(c.name)}<br><span class="ad-xs ad-muted">${esc(c.name_vi || '')}</span>` }, { key: 'slug', label: 'Slug', render: (c) => `<span class="ad-mono">${esc(c.slug)}</span>` }, { key: 'order', label: 'Order', cls: 'c-num' }, { key: 'is_active', label: 'Status', render: (c) => badge(c.is_active ? 'active' : 'inactive') }, { key: 'actions', label: '', cls: 'c-act', render: () => `<div class="ad-acts"><button type="button" class="ad-act" data-act="edit">${icon('pencil')}</button><button type="button" class="ad-act err" data-act="del">${icon('trash')}</button></div>` }],
      onAction: { edit: (c) => edit(c), del: (c) => del(`/api/admin/academy/categories/${c.id}`, c.name, () => table.reload()) } } });
  ctx.el.addEventListener('click', (e) => { if (e.target.closest('[data-new]')) edit(null); });
}
export async function courseForm(ctx) {
  const id = ctx.params.id; const cats = await acCats(); const crumb = { href: adminHref('/admin/academy'), label: 'Academy' };
  await formPage(ctx, { title: id ? L('Sửa Khoá Học', 'Edit course') : L('Tạo Khoá Học', 'Create course'), crumb, submitLabel: id ? 'Save Changes' : L('Tạo Khoá Học', 'Create course'),
    load: id ? () => api.get(`/api/admin/academy/courses/${id}`) : async () => ({ level: 'beginner', status: 'draft', access: 'public', locale: 'vi', order: 0 }),
    sections: [
      { title: L('Thông tin khoá học', 'Course'), fields: [{ name: 'title', label: 'Title (EN)', required: true, maxLen: 255 }, { name: 'title_vi', label: 'Tiêu đề (VI)', maxLen: 255 }, { name: 'slug', label: 'Slug', pattern: [/^[a-z0-9-]+$/, 'a-z, 0-9, -'] }, { name: 'category_id', label: L('Danh mục', 'Category'), type: 'select', options: [['', '—'], ...cats.map((c) => [c.id, L(c.name_vi || c.name, c.name)])] }, { name: 'level', label: 'Level', type: 'select', options: LEVELS }, { name: 'status', label: 'Status', type: 'select', options: CSTATUS }, { name: 'access', label: L('Quyền xem', 'Access'), type: 'select', options: [['public', 'Public'], ['members', 'Members']] }, { name: 'locale', label: L('Ngôn ngữ', 'Language'), type: 'select', options: [['en', 'English'], ['vi', 'Tiếng Việt']] }, { name: 'order', label: 'Order', type: 'number', int: true, min: 0 }, { name: 'duration_minutes', label: L('Thời lượng (phút)', 'Duration (minutes)'), type: 'number', int: true, min: 0 }, { name: 'thumbnail', label: 'Thumbnail URL', type: 'url', span: 2 }, { name: 'description', label: 'Description', type: 'textarea', span: 2, rows: 3 }] },
      ...(id ? [{ title: L('Bài học & Quiz', 'Lessons & quizzes'), fields: [], html: (v) => `<p class="ad-sm ad-muted">${L(`Khoá này có ${v.lessons || 0} bài học và ${v.quizzes || 0} quiz. Bài học được sắp xếp bằng kéo thả trên backend (POST /api/admin/academy/lessons/reorder).`, `This course has ${v.lessons || 0} lessons and ${v.quizzes || 0} quizzes. Lessons are reordered via POST /api/admin/academy/lessons/reorder.`)}</p>` }] : []),
    ],
    wire: (form) => autoSlug(form, 'title', 'slug'),
    save: (v) => (id ? api.put(`/api/admin/academy/courses/${id}`, v) : api.post('/api/admin/academy/courses', v)),
    onSaved: () => ctx.nav('/admin/academy') });
}

// ---------------------------------------------------------------------------------------------- blog (app)
const blogCats = async () => { const r = await api.get('/api/admin/categories', { per_page: 100 }); return r.ok ? listOf(r, 'categories').rows : []; };
export async function blog(ctx) {
  const table = listPage(ctx, { title: 'Blog Posts', desc: 'Manage your blog posts and articles', actions: `<a class="ad-btn is-sm" href="${adminHref('/admin/blog/create')}" data-nav>${icon('plus')}Create Post</a>`, api: '/api/admin/posts', key: 'posts',
    table: { id: 'blog', exportName: 'posts', search: { placeholder: 'Search posts...' }, columns: [{ key: 'title', label: 'Post', nohide: true, render: (p) => `<p style="color:var(--ad-text);font-weight:500">${esc(p.title)}</p><p class="ad-xs ad-muted ad-mono">${esc(p.slug)}</p>` }, { key: 'category', label: 'Category', render: (p) => tag(p.category ? p.category.name : '—') }, { key: 'is_published', label: 'Status', render: (p) => badge(p.is_published ? 'published' : 'draft') }, { key: 'created_at', label: 'Created', sort: true, render: (p) => date(p.created_at) }, { key: 'actions', label: '', cls: 'c-act', render: () => `<div class="ad-acts"><button type="button" class="ad-act" data-act="edit">${icon('pencil')}</button><button type="button" class="ad-act err" data-act="del">${icon('trash')}</button></div>` }],
      rowClick: (p) => ctx.nav('/admin/blog/edit/' + p.id), onAction: { edit: (p) => ctx.nav('/admin/blog/edit/' + p.id), del: (p) => del(`/api/admin/posts/${p.id}`, p.title, () => table.reload()) } } });
}
export async function postForm(ctx) {
  const id = ctx.params.id; const cats = await blogCats();
  await formPage(ctx, { title: id ? 'Edit Post' : 'Create Post', crumb: { href: adminHref('/admin/blog'), label: 'Blog Posts' }, submitLabel: id ? 'Save Changes' : 'Create Post',
    load: id ? () => api.get(`/api/admin/posts/${id}`) : async () => ({ is_published: false, author_name: '' }),
    sections: [{ title: 'Post', fields: [{ name: 'title', label: 'Title', required: true, maxLen: 255, span: 2 }, { name: 'slug', label: 'Slug', required: true, pattern: [/^[a-z0-9-]+$/, 'a-z, 0-9, -'] }, { name: 'category_id', label: 'Category', type: 'select', required: true, options: [['', '—'], ...cats.map((c) => [c.id, c.name])] }, { name: 'excerpt', label: 'Excerpt', type: 'textarea', maxLen: 500, rows: 2, span: 2 }, { name: 'content', label: 'Content (HTML)', type: 'textarea', required: true, rows: 12, code: true, span: 2 }, { name: 'author_name', label: 'Author', maxLen: 255 }, { name: 'thumbnail', label: 'Thumbnail URL', type: 'url' }, { name: 'is_published', label: 'Published', type: 'switch' }] }],
    wire: (form) => autoSlug(form, 'title', 'slug'),
    save: (v) => (id ? api.put(`/api/admin/posts/${id}`, v) : api.post('/api/admin/posts', v)), onSaved: () => ctx.nav('/admin/blog') });
}
export async function categories(ctx) {
  const table = listPage(ctx, { title: 'Categories', desc: 'Manage blog categories and topics', actions: `<a class="ad-btn is-sm" href="${adminHref('/admin/categories/create')}" data-nav>${icon('plus')}Create Category</a>`, api: '/api/admin/categories', key: 'categories',
    table: { id: 'categories', exportName: 'categories', search: { placeholder: 'Search categories...' }, columns: [{ key: 'name', label: 'Name' }, { key: 'slug', label: 'Slug', render: (c) => `<span class="ad-mono">${esc(c.slug)}</span>` }, { key: 'posts_count', label: 'Posts', cls: 'c-num' }, { key: 'is_active', label: 'Status', render: (c) => badge(c.is_active ? 'active' : 'inactive') }, { key: 'created_at', label: 'Created', render: (c) => date(c.created_at) }, { key: 'actions', label: '', cls: 'c-act', render: () => `<div class="ad-acts"><button type="button" class="ad-act" data-act="edit">${icon('pencil')}</button><button type="button" class="ad-act err" data-act="del">${icon('trash')}</button></div>` }],
      onAction: { edit: (c) => ctx.nav('/admin/categories/edit/' + c.id), del: (c) => del(`/api/admin/categories/${c.id}`, c.name, () => table.reload()) } } });
}
export async function categoryForm(ctx) {
  const id = ctx.params.id;
  await formPage(ctx, { title: id ? 'Edit Category' : 'Create Category', crumb: { href: adminHref('/admin/categories'), label: 'Categories' }, submitLabel: id ? 'Save Changes' : 'Create Category',
    load: id ? () => api.get(`/api/admin/categories/${id}`) : async () => ({ is_active: true, order: 0 }),
    sections: [{ title: 'Category', fields: [{ name: 'name', label: 'Name', required: true, maxLen: 255 }, { name: 'slug', label: 'Slug', pattern: [/^[a-z0-9-]+$/, 'a-z, 0-9, -'] }, { name: 'order', label: 'Order', type: 'number', int: true, min: 0 }, { name: 'is_active', label: 'Active', type: 'switch' }, { name: 'description', label: 'Description', type: 'textarea', span: 2, rows: 3 }] }],
    wire: (form) => autoSlug(form, 'name', 'slug'),
    save: (v) => (id ? api.put(`/api/admin/categories/${id}`, v) : api.post('/api/admin/categories', v)), onSaved: () => ctx.nav('/admin/categories') });
}
