import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { assertValid, body, idParam, requireAdmin } from '../lib/api.mjs';
import { HttpError, ok, redirect } from '../lib/http.mjs';

const kinds = new Set(['blog', 'library', 'academy']);
const locales = new Set(['vi', 'en']);
const statuses = new Set(['draft', 'published']);
const adminPath = '/api/admin/editorial';
const pagePath = '/api/editorial/:locale/:kind';
const title = { vi: { blog: 'Bài viết mới', library: 'Sách và tài liệu mới', academy: 'Bài học mới' },
  en: { blog: 'New articles', library: 'New books and resources', academy: 'New lessons' } };

function escape(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}

function catalogUrl(locale, kind) {
  if (kind === 'academy') return `${locale === 'vi' ? '/vi' : ''}/app/hoc-vien`;
  return `/${locale}/${kind === 'library' ? 'library/books' : 'blog'}`;
}

function entryUrl(entry) {
  return `${catalogUrl(entry.locale, entry.kind)}/published/${entry.slug}`;
}

const fold = (text) => String(text).normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();

function renderBlogSearch(rows, query) {
  const terms = fold(query).slice(0, 150).split(/\s+/).filter(Boolean);
  const matches = rows.flatMap((row) => {
    const primary = fold(row.title);
    const secondary = fold(`${row.summary} ${row.content}`);
    if (!terms.every((term) => primary.includes(term) || secondary.includes(term))) return [];
    return [{
      titleMatch: terms.every((term) => primary.includes(term)),
      t: row.title, u: entryUrl(row), e: row.summary, i: `/assets/img/brand/og-home-${row.locale}.jpg`,
      d: new Date(row.published_at).toISOString().slice(0, 10),
      m: Math.max(1, Math.ceil(row.content.split(/\s+/).length / 220)),
    }];
  });
  return `<script type="application/json" id="bct-editorial-search">${JSON.stringify(matches).replace(/</g, '\\u003c')}</script>`;
}

function formatText(text) {
  return text.split(/\n[ \t]*\n/).filter(Boolean).map((block) => {
    const lines = block.split('\n');
    const heading = /^(#{1,3})[ \t]+(.+)$/.exec(lines[0]);
    if (heading) {
      const tag = heading[1].length === 1 ? 'h2' : 'h3';
      return `<${tag}>${escape(heading[2])}</${tag}>${lines.length > 1 ? `<p>${lines.slice(1).map(escape).join('<br>')}</p>` : ''}`;
    }
    if (lines.every((line) => /^[-*] /.test(line))) {
      return `<ul>${lines.map((line) => `<li>${escape(line.slice(2))}</li>`).join('')}</ul>`;
    }
    return `<p>${lines.map(escape).join('<br>')}</p>`;
  }).join('\n');
}

function renderEntry(entry) {
  const vi = entry.locale === 'vi';
  const back = catalogUrl(entry.locale, entry.kind);
  const when = entry.published_at ? new Date(entry.published_at) : null;
  const byline = [entry.author, when && new Intl.DateTimeFormat(vi ? 'vi-VN' : 'en-GB', {
    dateStyle: 'long', timeZone: 'Asia/Ho_Chi_Minh',
  }).format(when)].filter(Boolean).map(escape).join(' · ');
  return `<article><a class="bct-editorial-back" href="${back}">${vi ? '← Về danh mục' : '← Back to catalogue'}</a>
<h1>${escape(entry.title)}</h1>${byline ? `<p class="bct-editorial-byline">${byline}</p>` : ''}
<p class="bct-editorial-intro">${escape(entry.summary)}</p>${formatText(entry.content)}
${entry.source_url ? `<p><a class="bct-editorial-source" href="${escape(entry.source_url)}" rel="noopener noreferrer">${vi ? 'Mở tài liệu đính kèm' : 'Open linked resource'}</a></p>` : ''}</article>`;
}

function renderCatalog(rows, locale, kind) {
  if (!rows.length) return '';
  return `<section class="bct-editorial-list"${kind === 'library' ? ' data-catalog-section' : ' '} aria-labelledby="bct-editorial-latest"><h2 id="bct-editorial-latest">${title[locale][kind]}</h2><ul>
${rows.map((row) => `<li data-catalog-item="${escape([row.title, row.author, row.summary].join(' '))}"><a href="${entryUrl(row)}"><strong>${escape(row.title)}</strong><small>${escape(row.summary)}</small></a></li>`).join('\n')}</ul></section>`;
}

function sendPage(res, html, { privatePage = false, status = 200 } = {}) {
  // The rendered document uses the same scripts and styles as its static page shell.
  res.removeHeader('Content-Security-Policy');
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(html),
    'Cache-Control': privatePage ? 'private, no-store' : 'no-cache',
    ...(privatePage ? { 'X-Robots-Tag': 'noindex, nofollow' } : {}),
  });
  res.end(html);
}

function validateDraft(raw, existing) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new HttpError(422, 'invalid_content');
  const value = (key) => typeof raw[key] === 'string' ? raw[key].trim() : '';
  const draft = {
    kind: existing?.kind ?? value('kind'), locale: existing?.locale ?? value('locale'),
    slug: existing?.slug ?? value('slug'), title: value('title'), summary: value('summary'),
    content: value('content').replace(/\r\n?/g, '\n'), author: value('author'),
    source_url: value('source_url'), status: value('status') || 'draft',
  };
  const errors = {};
  if (!kinds.has(draft.kind)) errors.kind = ['invalid'];
  if (!locales.has(draft.locale)) errors.locale = ['invalid'];
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(draft.slug) || draft.slug.length > 100) errors.slug = ['invalid'];
  if (!draft.title || draft.title.length > 160) errors.title = ['invalid'];
  if (!draft.summary || draft.summary.length > 320) errors.summary = ['invalid'];
  if (draft.author.length > 100) errors.author = ['invalid'];
  if (draft.content.length > 200000) errors.content = ['too_long'];
  if (!statuses.has(draft.status)) errors.status = ['invalid'];
  if (draft.source_url) {
    let url;
    try { url = new URL(draft.source_url); } catch { /* report alongside other validation errors */ }
    if (!url || url.protocol !== 'https:' || url.username || url.password || draft.source_url.length > 1024) errors.source_url = ['invalid'];
  }
  if (draft.status === 'published' && !draft.content && !draft.source_url) errors.content = ['required_to_publish'];
  assertValid(errors);
  return draft;
}

export function registerEditorialRoutes(route, app) {
  const { db, config } = app;
  const fields = 'id, kind, locale, slug, title, summary, author, status, updated_at, published_at';
  const byId = db.prepare('SELECT * FROM editorial_entries WHERE id = ?');
  const lookup = (ctx) => {
    const entry = byId.get(idParam(ctx));
    if (!entry) throw new HttpError(404, 'not_found');
    return entry;
  };
  const shape = (entry) => ({ ...entry, url: entryUrl(entry) });
  const record = (ctx, actor, action, id) => app.audit.log(actor, `editorial.${action}`, {
    targetType: 'editorial_entry', targetId: id, ip: ctx.ip,
  });
  const staticRoot = config.editorialStaticDir || config.staticDir || '/var/www/backcomtrader/current';

  route('GET', adminPath, (ctx) => {
    requireAdmin(app, ctx, 'site.write');
    const kind = ctx.url.searchParams.get('kind');
    if (!kinds.has(kind)) throw new HttpError(422, 'invalid_kind');
    const locale = ctx.url.searchParams.get('locale') || '';
    const status = ctx.url.searchParams.get('status') || '';
    const search = String(ctx.url.searchParams.get('search') || '').trim().slice(0, 120);
    const query = "kind = ? AND (? = '' OR locale = ?) AND (? = '' OR status = ?) AND (? = '' OR instr(lower(title || ' ' || slug), lower(?)) > 0)";
    const where = [kind, locale, locale, status, status, search, search];
    const total = db.prepare(`SELECT count(*) AS count FROM editorial_entries WHERE ${query}`).get(...where).count;
    const perPage = 20;
    const lastPage = Math.max(1, Math.ceil(total / perPage));
    const page = Math.max(1, Math.min(lastPage, Math.trunc(Number(ctx.url.searchParams.get('page'))) || 1));
    const rows = db.prepare(`SELECT ${fields} FROM editorial_entries WHERE ${query} ORDER BY updated_at DESC, id DESC LIMIT ? OFFSET ?`)
      .all(...where, perPage, (page - 1) * perPage);
    ok(ctx.res, { entries: rows.map(shape), total, lastPage });
  });
  route('GET', `${adminPath}/:id`, (ctx) => {
    requireAdmin(app, ctx, 'site.write');
    ok(ctx.res, shape(lookup(ctx)));
  });
  route('POST', adminPath, async (ctx) => {
    const actor = requireAdmin(app, ctx, 'site.publish');
    const entry = validateDraft(await body(ctx, 768 * 1024));
    const now = app.now();
    const result = db.prepare(`INSERT INTO editorial_entries
      (kind, locale, slug, title, summary, content, author, source_url, status, created_at, updated_at, published_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(entry.kind, entry.locale, entry.slug, entry.title, entry.summary,
      entry.content, entry.author, entry.source_url, entry.status, now, now, entry.status === 'published' ? now : null);
    record(ctx, actor, entry.status === 'published' ? 'publish' : 'create', result.lastInsertRowid);
    ok(ctx.res, shape(byId.get(result.lastInsertRowid)), 'created', 201);
  });
  route('PUT', `${adminPath}/:id`, async (ctx) => {
    const actor = requireAdmin(app, ctx, 'site.publish');
    const raw = await body(ctx, 768 * 1024);
    const previous = lookup(ctx);
    const entry = validateDraft(raw, previous);
    const now = app.now();
    const published = entry.status === 'published' ? (previous.published_at ?? now) : null;
    db.prepare(`UPDATE editorial_entries SET title = ?, summary = ?, content = ?, author = ?, source_url = ?, status = ?,
      updated_at = ?, published_at = ? WHERE id = ?`).run(entry.title, entry.summary, entry.content, entry.author,
      entry.source_url, entry.status, now, published, previous.id);
    const action = previous.status === entry.status ? 'update' : entry.status === 'published' ? 'publish' : 'unpublish';
    record(ctx, actor, action, previous.id);
    ok(ctx.res, shape(byId.get(previous.id)), 'updated');
  });
  route('DELETE', `${adminPath}/:id`, (ctx) => {
    const actor = requireAdmin(app, ctx, 'site.publish');
    const entry = lookup(ctx);
    if (entry.status !== 'draft') throw new HttpError(409, 'unpublish_before_delete');
    db.prepare('DELETE FROM editorial_entries WHERE id = ?').run(entry.id);
    record(ctx, actor, 'delete', entry.id);
    ok(ctx.res, null, 'deleted');
  });
  route('GET', `${adminPath}/:id/preview`, (ctx) => {
    requireAdmin(app, ctx, 'site.write');
    const entry = lookup(ctx);
    const label = entry.locale === 'vi' ? 'Bản xem trước' : 'Preview';
    sendPage(ctx.res, `<!doctype html><html lang="${entry.locale}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(entry.title)}</title><link rel="stylesheet" href="/assets/css/editorial.css"><main class="bct-editorial"><p>${label}</p>${renderEntry(entry)}</main></html>`, { privatePage: true });
  });

  function checkPage(ctx, next) {
    const { locale, kind } = ctx.params;
    if (!locales.has(locale) || !kinds.has(kind)) throw new HttpError(404, 'not_found');
    if (kind !== 'academy') return true;
    const session = app.sessions.peek(ctx.cookies);
    const user = session && app.users.byId(session.user_id);
    const prefix = locale === 'vi' ? '/vi/app' : '/app';
    if (!user || user.status !== 'active') {
      redirect(ctx.res, `${prefix}/login?callbackUrl=${encodeURIComponent(next)}`);
      return false;
    }
    if (!app.botEa.resourceAccess(user)) {
      redirect(ctx.res, `${prefix}/bot-ea#check-account`);
      return false;
    }
    return true;
  }

  route('GET', `${pagePath}/catalog`, async (ctx) => {
    const { locale, kind } = ctx.params;
    const url = catalogUrl(locale, kind);
    if (!checkPage(ctx, url)) return;
    const original = await readFile(join(staticRoot, url, 'index.html'), 'utf8');
    const query = kind === 'blog' ? String(ctx.url.searchParams.get('q') || '').trim() : '';
    const rows = db.prepare(`SELECT ${fields}${query ? ', content' : ''} FROM editorial_entries WHERE locale = ? AND kind = ? AND status = 'published'
      ORDER BY published_at DESC, id DESC`).all(locale, kind);
    const section = query ? renderBlogSearch(rows, query) : renderCatalog(rows, locale, kind);
    const html = original.replace('<!--BCT-EDITORIAL-CATALOG-->', () => section);
    sendPage(ctx.res, rows.length && !query ? html.replace('</head>', '<link rel="stylesheet" href="/assets/css/editorial.css"></head>') : html,
      { privatePage: kind === 'academy' });
  });
  route('GET', `${pagePath}/entry/:slug`, async (ctx) => {
    const { locale, kind, slug } = ctx.params;
    const url = `${catalogUrl(locale, kind)}/published/${encodeURIComponent(slug)}`;
    if (!checkPage(ctx, url)) return;
    const entry = db.prepare(`SELECT * FROM editorial_entries WHERE locale = ? AND kind = ? AND slug = ? AND status = 'published'`).get(locale, kind, slug);
    if (!entry) throw new HttpError(404, 'not_found');
    const academy = kind === 'academy';
    const template = await readFile(join(staticRoot, '_editorial', locale, academy ? 'academy' : 'public', 'index.html'), 'utf8');
    let html = template.replaceAll('BCT_EDITORIAL_TITLE', () => escape(entry.title))
      .replaceAll('BCT_EDITORIAL_DESCRIPTION', () => escape(entry.summary))
      .replaceAll('/BCT_EDITORIAL_URL', () => url)
      .replace('<!--BCT-EDITORIAL-ENTRY-->', () => renderEntry(entry));
    if (!academy) {
      const schema = { '@context': 'https://schema.org', '@type': kind === 'library' ? 'Book' : 'BlogPosting',
        headline: entry.title, name: entry.title, description: entry.summary, url: config.appOrigin + url,
        inLanguage: locale, datePublished: new Date(entry.published_at).toISOString(),
        dateModified: new Date(entry.updated_at).toISOString(), ...(entry.author ? { author: { '@type': 'Person', name: entry.author } } : {}),
      };
      const ld = JSON.stringify(schema).replace(/</g, '\\u003c');
      html = html.replace('<meta name="robots" content="noindex" data-editorial-template>', '')
        .replace('</head>', () => `<script type="application/ld+json">${ld}</script></head>`);
    }
    sendPage(ctx.res, html, { privatePage: academy });
  });
}
