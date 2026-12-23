// AI assistant: the knowledge base (RAG memory). Three sources, one SQLite FTS5 index:
//   site     every public page of the site, read from the `.md` twin the build writes next to each page
//            (<site>/vi/**.md, <site>/en/**.md), split by headings; re-read when a new release goes live
//   builtin  hand-written facts about the app and the admin that have no public page (lib/ai/builtin.mjs)
//   manual   what the team writes in Admin → Trợ Lý AI → Kiến thức, including corrected answers ("dạy lại")
// The deploy provider has no embeddings API, so retrieval is BM25 over FTS5 with `remove_diacritics 2` (a question typed
// without accents still finds the accented text), Vietnamese stop words dropped, two-word phrases scored higher, a small
// synonym table for the trade words, and boosts for the team's own knowledge, the page being read and its section.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, existsSync, realpathSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const CHUNK_MAX = 1400;
const LANGS = ['vi', 'en'];
const SKIP_DIRS = new Set(['go', 'app', 'admin', 'auth', '404']);
const hash = (s) => createHash('sha1').update(s).digest('hex');
export const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

// common Vietnamese / English words that carry no topic (compared without accents)
const STOP = new Set(`la gi co khong va cua cho toi minh ban thi a nhe sao the nao nhu duoc nay do voi cac nhung mot de khi o tren trong
ra vao len xuong lam roi da dang se van con hay hoac neu vi nen ma cung rat qua thoi chi em anh chi oi a ah u uh nhi vay day kia ay
bao nhieu giup hoi muon biet can phai lai di den tu tai theo ve ai gi j k ko dc duoc hok hem thui
the a an is are was were be to of in on at for and or what how why which who when where do does did can could should would will
i you me my your we our it this that these those with from about please tell explain`.split(/\s+/).filter(Boolean));

// trade words people mix up: a hit on the left also searches the right
const SYNONYMS = [
  [['backcom', 'rebate', 'rebates', 'hoan phi', 'hoan tien'], ['hoàn phí', 'backcom', 'rebate']],
  [['san', 'broker', 'brokers'], ['sàn', 'broker']],
  [['rut tien', 'withdraw', 'withdrawal'], ['rút tiền', 'withdraw']],
  [['nap tien', 'deposit'], ['nạp tiền', 'deposit']],
  [['ea', 'bot', 'robot', 'expert advisor'], ['bot', 'EA']],
  [['chi bao', 'indicator', 'indicators'], ['chỉ báo', 'indicator']],
  [['tin hieu', 'signal', 'signals'], ['tín hiệu', 'signal']],
  [['ket noi', 'lien ket', 'link tai khoan', 'connect'], ['kết nối', 'liên kết']],
  [['mt5', 'metatrader 5'], ['MT5', 'MetaTrader 5']],
  [['mt4', 'metatrader 4'], ['MT4', 'MetaTrader 4']],
];

/** Words of a text, lower case, punctuation removed (accents kept: FTS folds them). */
export function words(text) {
  return String(text || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(/\s+/).filter(Boolean);
}

/** FTS5 query (OR of words and two-word phrases), or '' when nothing is left. */
export function ftsQuery(...texts) {
  const terms = [];
  const seen = new Set();
  const add = (t) => { const k = fold(t); if (k && !seen.has(k) && terms.length < 28) { seen.add(k); terms.push(`"${t.replace(/"/g, '')}"`); } };
  for (const text of texts) {
    const ws = words(text).slice(0, 60);
    const keep = ws.map((w) => (!STOP.has(fold(w)) && (w.length > 1 || /\d/.test(w)) ? w : null));
    for (let i = 0; i < keep.length - 1; i++) if (keep[i] && keep[i + 1]) add(`${keep[i]} ${keep[i + 1]}`);
    for (const w of keep) if (w) add(w);
    const f = ` ${ws.map(fold).join(' ')} `;
    for (const [from, to] of SYNONYMS) if (from.some((s) => f.includes(` ${s} `))) to.forEach(add);
  }
  return terms.join(' OR ');
}

/** Split a site `.md` twin into { meta, title, url, lang, sections:[{heading, text}] }. */
export function parseSiteMd(raw) {
  let text = String(raw || '').replace(/\r\n?/g, '\n');
  const meta = {};
  const fm = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (fm) {
    for (const line of fm[1].split('\n')) {
      const m = /^([a-z_]+):\s*(.*)$/i.exec(line);
      if (m) meta[m[1]] = m[2].replace(/^"(.*)"$/, '$1').trim();
    }
    text = text.slice(fm[0].length);
  }
  const clean = (s) => s
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '') // pictures: their alt text repeats the paragraph
    .replace(/\[([^\]]+)\]\((?:[^()]|\([^)]*\))*\)/g, '$1') // links -> their text
    .replace(/<[^>]+>/g, ' ')
    .replace(/[ \t]+/g, ' ');
  const sections = [];
  let heading = '';
  let h1 = '';
  let buf = [];
  const flush = () => {
    const body = clean(buf.join('\n')).replace(/\n{3,}/g, '\n\n').trim();
    if (body) sections.push({ heading, text: body });
    buf = [];
  };
  for (const line of text.split('\n')) {
    if (/^\[[^\]]+\]\([^)]*\)\s*›/.test(line)) continue; // breadcrumb
    const m = /^(#{1,4})\s+(.+?)\s*#*\s*$/.exec(line);
    if (m) {
      flush();
      const h = clean(m[2]).trim();
      if (m[1].length === 1) { h1 = h; heading = ''; } else heading = h;
      continue;
    }
    buf.push(line);
  }
  flush();
  return { meta, title: meta.title || h1, h1, url: meta.url || '', lang: meta.lang || '', sections };
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
const decode = (s) => s.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+\d*);/gi, (m, e) => (e[0] === '#'
  ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e.toLowerCase()] ?? m));

/** An app page (no `.md` twin): { title, sections } from the <main> of its HTML, headings kept as sections. */
export function parseAppHtml(html) {
  const s = String(html || '');
  const title = decode((/<title>([^<]*)<\/title>/i.exec(s)?.[1] || '').trim());
  let main = /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(s)?.[1] || '';
  main = main.replace(/<(script|style|svg|template|noscript|nav|header|footer|form|dialog)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  const sections = [];
  let heading = '';
  for (const part of main.split(/(<h[1-3]\b[^>]*>[\s\S]*?<\/h[1-3]>)/i)) {
    const h = /^<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>$/i.exec(part);
    if (h) { heading = decode(h[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim(); continue; }
    const text = decode(part.replace(/<(br|\/p|\/li|\/div|\/tr)\b[^>]*>/gi, '\n').replace(/<li\b[^>]*>/gi, '- ').replace(/<[^>]+>/g, ' '))
      .replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{2,}/g, '\n').trim();
    if (text.length > 40) sections.push({ heading, text });
  }
  return { title, sections };
}

/** Sections -> chunks of at most CHUNK_MAX characters (split on paragraphs, then hard). */
export function chunkSections(sections) {
  const out = [];
  for (const s of sections) {
    let cur = '';
    const push = () => { if (cur.trim()) out.push({ heading: s.heading, text: cur.trim() }); cur = ''; };
    for (const para of s.text.split(/\n{2,}/)) {
      if (cur && cur.length + para.length + 2 > CHUNK_MAX) push();
      if (para.length > CHUNK_MAX) { for (let i = 0; i < para.length; i += CHUNK_MAX) { cur = para.slice(i, i + CHUNK_MAX); push(); } continue; }
      cur += (cur ? '\n\n' : '') + para;
    }
    push();
  }
  return out;
}

/** "/vi/x/" or "https://backcomtrader.vn/vi/x?y" -> "/vi/x". */
export function normPath(p) {
  let s = String(p || '').trim();
  try { if (/^https?:\/\//i.test(s)) s = new URL(s).pathname; } catch { /* keep */ }
  s = s.split(/[?#]/)[0].replace(/\/index\.html$/, '').replace(/\.html$/, '').replace(/\/+$/, '');
  return (s.startsWith('/') ? s : '/' + s).toLowerCase().slice(0, 300) || '/';
}

export class KnowledgeBase {
  constructor({ db, now = Date.now, siteDir = '', log = console }) {
    this.db = db;
    this.now = now;
    this.siteDir = siteDir;
    this.log = log;
    this.indexing = null;
    this.indexedAt = 0;
    this.release = '';
    db.exec(`CREATE TABLE IF NOT EXISTS ai_docs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL,
      ref TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      url TEXT NOT NULL DEFAULT '',
      lang TEXT NOT NULL DEFAULT 'vi',
      audience TEXT NOT NULL DEFAULT 'public',
      scopes TEXT NOT NULL DEFAULT '["all"]',
      body TEXT NOT NULL DEFAULT '',
      hash TEXT NOT NULL DEFAULT '',
      enabled INTEGER NOT NULL DEFAULT 1,
      created_by INTEGER, updated_by INTEGER,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
      UNIQUE (source, ref)
    );
    CREATE TABLE IF NOT EXISTS ai_chunks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doc_id INTEGER NOT NULL REFERENCES ai_docs(id) ON DELETE CASCADE,
      ord INTEGER NOT NULL,
      heading TEXT NOT NULL DEFAULT '',
      text TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS ai_chunks_doc ON ai_chunks(doc_id, ord);
    CREATE VIRTUAL TABLE IF NOT EXISTS ai_fts USING fts5(title, heading, text, tokenize = 'unicode61 remove_diacritics 2');`);
    const P = (s) => db.prepare(s);
    this.q = {
      byRef: P('SELECT id, hash, enabled FROM ai_docs WHERE source = ? AND ref = ?'),
      insDoc: P(`INSERT INTO ai_docs (source, ref, title, url, lang, audience, scopes, body, hash, enabled, created_by, updated_by, created_at, updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`),
      updDoc: P(`UPDATE ai_docs SET title = ?, url = ?, lang = ?, audience = ?, scopes = ?, body = ?, hash = ?, updated_by = ?, updated_at = ? WHERE id = ?`),
      chunksOf: P('SELECT id FROM ai_chunks WHERE doc_id = ?'),
      delFts: P('DELETE FROM ai_fts WHERE rowid = ?'),
      delChunks: P('DELETE FROM ai_chunks WHERE doc_id = ?'),
      delDoc: P('DELETE FROM ai_docs WHERE id = ?'),
      insChunk: P('INSERT INTO ai_chunks (doc_id, ord, heading, text) VALUES (?,?,?,?)'),
      insFts: P('INSERT INTO ai_fts (rowid, title, heading, text) VALUES (?,?,?,?)'),
      refs: P('SELECT id, ref FROM ai_docs WHERE source = ?'),
      doc: P('SELECT * FROM ai_docs WHERE id = ?'),
      pageDoc: P("SELECT * FROM ai_docs WHERE source = 'site' AND ref = ? AND enabled = 1"),
      pageChunks: P('SELECT id, heading, text, ord FROM ai_chunks WHERE doc_id = ? ORDER BY ord'),
    };
  }

  // ------------------------------------------------------------------------------------------------ writes
  /** Replace the chunks (and their FTS rows) of one doc. */
  rechunk(id, title, chunks) {
    for (const c of this.q.chunksOf.all(id)) this.q.delFts.run(c.id);
    this.q.delChunks.run(id);
    chunks.forEach((c, i) => {
      const cid = Number(this.q.insChunk.run(id, i, c.heading || '', c.text).lastInsertRowid);
      this.q.insFts.run(cid, title, c.heading || '', c.text);
    });
  }

  /** Insert or update one doc by (source, ref). Site/builtin docs keep the admin's on/off switch. Returns the id. */
  upsert({ source, ref, title, url = '', lang = 'vi', audience = 'public', scopes = ['all'], body, chunks = null, by = null }) {
    const t = this.now();
    const h = hash([title, url, lang, audience, JSON.stringify(scopes), body].join('\u0001'));
    const prev = this.q.byRef.get(source, ref);
    if (prev && prev.hash === h) return prev.id;
    const parts = chunks || chunkSections([{ heading: '', text: body }]);
    this.db.exec('BEGIN');
    try {
      let id;
      if (prev) { id = prev.id; this.q.updDoc.run(title, url, lang, audience, JSON.stringify(scopes), body, h, by, t, id); }
      else id = Number(this.q.insDoc.run(source, ref, title, url, lang, audience, JSON.stringify(scopes), body, h, 1, by, by, t, t).lastInsertRowid);
      this.rechunk(id, title, parts);
      this.db.exec('COMMIT');
      return id;
    } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }

  remove(id) {
    this.db.exec('BEGIN');
    try {
      for (const c of this.q.chunksOf.all(id)) this.q.delFts.run(c.id);
      this.q.delChunks.run(id);
      this.q.delDoc.run(id);
      this.db.exec('COMMIT');
    } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }

  /** Built-in facts (lib/ai/builtin.mjs): upsert each, drop the ones no longer listed. */
  syncBuiltin(entries) {
    const keep = new Set();
    for (const e of entries) {
      keep.add(e.ref);
      this.upsert({ source: 'builtin', ref: e.ref, title: e.title, url: e.url || '', lang: e.lang || 'vi', audience: e.audience || 'public', scopes: e.scopes || ['all'], body: e.body });
    }
    for (const r of this.q.refs.all('builtin')) if (!keep.has(r.ref)) this.remove(r.id);
  }

  /** Marker of the live release (the `current` symlink target, else the folder mtime). */
  releaseMarker() {
    if (!this.siteDir || !existsSync(this.siteDir)) return '';
    try { return realpathSync(this.siteDir) + ':' + statSync(join(this.siteDir, 'vi')).mtimeMs; } catch { return ''; }
  }

  /** Re-read the site pages when the release changed (or `force`). Yields to the event loop every 40 files. */
  syncSite({ force = false } = {}) {
    if (this.indexing) return this.indexing;
    const marker = this.releaseMarker();
    if (!marker) return Promise.resolve({ site_pages: 0, chunks: 0, ms: 0, skipped: 'no_site_dir' });
    if (!force && marker === this.release) return Promise.resolve({ site_pages: this.count('site'), chunks: this.chunkCount(), ms: 0, skipped: 'unchanged' });
    const started = Date.now();
    this.indexing = (async () => {
      const files = [];
      const walk = (dir, depth) => {
        let list = [];
        try { list = readdirSync(dir, { withFileTypes: true }); } catch { return; }
        for (const d of list) {
          if (d.isDirectory()) { if (depth > 0 || !SKIP_DIRS.has(d.name)) if (depth < 4) walk(join(dir, d.name), depth + 1); }
          else if (d.name.endsWith('.md')) files.push(join(dir, d.name));
        }
      };
      for (const l of LANGS) {
        const top = join(this.siteDir, l);
        if (existsSync(top)) { walk(top, 0); if (existsSync(top + '.md')) files.push(top + '.md'); }
      }
      const seen = new Set();
      let n = 0;
      for (const f of files) {
        const rel = relative(this.siteDir, f).split(sep).join('/').replace(/\.md$/, '');
        const lang = rel.split('/')[0];
        let raw;
        try { raw = readFileSync(f, 'utf8'); } catch { continue; }
        if (raw.length > 400_000) continue;
        const doc = parseSiteMd(raw);
        if (/^(redirect|noindex)$/i.test(doc.meta.type || '')) continue;
        const ref = normPath('/' + rel);
        // listing pages (blog categories, library archives, author pages) only repeat the titles of the articles
        if (doc.meta.type === 'profile' || (doc.meta.type === 'website' && /^\/[a-z]{2}\/(blog|library|author|tin-tuc|news|kien-thuc|knowledge)(\/|$)/.test(ref))) continue;
        const chunks = chunkSections(doc.sections);
        if (!chunks.length) continue;
        seen.add(ref);
        const title = (doc.h1 || doc.title || ref).slice(0, 300);
        const body = doc.sections.map((s) => (s.heading ? `## ${s.heading}\n` : '') + s.text).join('\n\n');
        try { this.upsert({ source: 'site', ref, title, url: ref, lang: doc.lang || lang, body, chunks }); } catch (e) { this.log.warn?.(`[ai] index ${ref}: ${e.message}`); }
        if (++n % 40 === 0) await new Promise((r) => setImmediate(r));
      }
      // the app has no `.md` twins: read the <main> of each app page (help centre articles included)
      const appPages = [];
      const walkApp = (dir, depth) => {
        let list = [];
        try { list = readdirSync(dir, { withFileTypes: true }); } catch { return; }
        for (const d of list) {
          if (d.isDirectory() && depth < 4 && !['login', 'logout', 'register', 'auth', 'reset-password', 'forgot-password', 'verify-email', '404', 'complete-profile'].includes(d.name)) walkApp(join(dir, d.name), depth + 1);
          else if (d.name === 'index.html') appPages.push(join(dir, d.name));
        }
      };
      walkApp(join(this.siteDir, 'vi', 'app'), 0);
      walkApp(join(this.siteDir, 'app'), 0);
      for (const f of appPages) {
        const rel = relative(this.siteDir, f).split(sep).join('/').replace(/\/?index\.html$/, '');
        const ref = normPath('/' + rel);
        if (ref.includes('/_/')) continue; // dynamic placeholders
        let raw;
        try { raw = readFileSync(f, 'utf8'); } catch { continue; }
        const doc = parseAppHtml(raw);
        const chunks = chunkSections(doc.sections);
        if (chunks.reduce((a, c) => a + c.text.length, 0) < 150) continue;
        seen.add(ref);
        const title = (doc.title.replace(/\s*[|·–-]\s*BackComTrader.*$/i, '') || ref).slice(0, 300);
        const body = doc.sections.map((s) => (s.heading ? `## ${s.heading}\n` : '') + s.text).join('\n\n');
        try { this.upsert({ source: 'site', ref, title, url: ref, lang: ref.startsWith('/vi/') ? 'vi' : 'en', body, chunks }); } catch (e) { this.log.warn?.(`[ai] index ${ref}: ${e.message}`); }
        if (++n % 40 === 0) await new Promise((r) => setImmediate(r));
      }
      for (const r of this.q.refs.all('site')) if (!seen.has(r.ref)) this.remove(r.id);
      this.release = marker;
      this.indexedAt = this.now();
      return { site_pages: seen.size, chunks: this.chunkCount(), ms: Date.now() - started };
    })().finally(() => { this.indexing = null; });
    return this.indexing;
  }

  count(source) { return this.db.prepare('SELECT COUNT(*) n FROM ai_docs WHERE source = ?').get(source).n; }
  chunkCount() { return this.db.prepare('SELECT COUNT(*) n FROM ai_chunks').get().n; }
  stats() {
    return { docs: this.db.prepare('SELECT COUNT(*) n FROM ai_docs').get().n, chunks: this.chunkCount(), site_pages: this.count('site'),
      manual: this.count('manual'), builtin: this.count('builtin'), live: this.count('live'), indexed_at: this.indexedAt ? new Date(this.indexedAt).toISOString() : null, indexing: Boolean(this.indexing) };
  }

  // ------------------------------------------------------------------------------------------------ reads
  pageDoc(path) { return this.q.pageDoc.get(normPath(path)) || null; }

  /** The chunk(s) of a page under a heading (exact, then accent-insensitive "contains"). */
  sectionChunks(doc, section) {
    if (!doc || !section) return [];
    const all = this.q.pageChunks.all(doc.id);
    const s = fold(section).trim();
    let hit = all.filter((c) => fold(c.heading).trim() === s);
    if (!hit.length) hit = all.filter((c) => c.heading && (fold(c.heading).includes(s) || s.includes(fold(c.heading))));
    return hit.slice(0, 2);
  }

  /** One FTS query -> rows scored with the source / language / page boosts, best first. */
  rank(q, { scope, lang, staff, doc }) {
    let rows = [];
    try {
      rows = this.db.prepare(`SELECT c.id, c.doc_id, c.heading, c.text, d.title, d.url, d.lang, d.source, d.scopes, d.ref, bm25(ai_fts, 3.0, 2.0, 1.0) AS score
        FROM ai_fts JOIN ai_chunks c ON c.id = ai_fts.rowid JOIN ai_docs d ON d.id = c.doc_id
        WHERE ai_fts MATCH ? AND d.enabled = 1 AND (d.audience = 'public' OR ? = 1)
        ORDER BY score LIMIT 60`).all(q, staff ? 1 : 0);
    } catch (e) { this.log.warn?.(`[ai] search: ${e.message}`); }
    const scored = [];
    for (const r of rows) {
      let scopes = ['all'];
      try { scopes = JSON.parse(r.scopes); } catch { /* default */ }
      if (r.source !== 'site' && !scopes.includes('all') && !scopes.includes(scope)) continue;
      let s = -r.score;
      if (r.source === 'manual') s *= 1.7; else if (r.source === 'builtin' || r.source === 'live') s *= 1.35;
      s *= r.lang === lang ? 1.2 : 0.75;
      if (doc && r.doc_id === doc.id) s *= 1.5;
      scored.push({ ...r, s });
    }
    return scored.sort((a, b) => b.s - a.s);
  }

  /**
   * A section of ANY built page read straight from its HTML (pages in the 26 other languages have no `.md` twin in the
   * index): { title, heading, text } when `section` is a real h1–h3 of that page, else null. Only existing files under the
   * site folder, so a request cannot make the model read arbitrary text.
   */
  /** True when a built page exists at this path (any language), e.g. /ko/broker/exness. */
  pageExists(path) {
    const p = normPath(path);
    if (!this.siteDir || p.includes('..') || !/^\/[a-z0-9/_-]*$/.test(p)) return false;
    return existsSync(join(this.siteDir, p, 'index.html')) || existsSync(join(this.siteDir, p + '.html'));
  }

  pageHtmlSection(path, section) {
    if (!this.siteDir || !section) return null;
    const p = normPath(path);
    if (p.includes('..') || !/^\/[a-z0-9/_-]*$/.test(p)) return null;
    let raw = '';
    for (const f of [join(this.siteDir, p, 'index.html'), join(this.siteDir, p + '.html')]) {
      try { if (statSync(f).size < 3_000_000) { raw = readFileSync(f, 'utf8'); break; } } catch { /* next */ }
    }
    if (!raw) return null;
    const doc = parseAppHtml(raw);
    const s = fold(section).trim();
    const hit = doc.sections.find((x) => x.heading && fold(x.heading).trim() === s)
      || doc.sections.find((x) => x.heading && s.length > 3 && (fold(x.heading).includes(s) || s.includes(fold(x.heading))));
    if (!hit) return null;
    const title = doc.title.replace(/\s*[|·–-]\s*BackComTrader.*$/i, '');
    return { title, heading: hit.heading, text: hit.text.slice(0, 4000), url: p };
  }

  /**
   * Best chunks for a question. opts: { scope, lang, staff, path, section, extra (older question), queries (rewrites), limit, maxChars }.
   * Returns [{ id, title, heading, text, url, source, page }].
   */
  search(question, { scope = 'site', lang = 'vi', staff = false, path = '', section = '', extra = '', queries = [], limit = 8, maxChars = 11000 } = {}) {
    const doc = path ? this.pageDoc(path) : null;
    const picked = new Map();
    const take = (c, why) => { if (!picked.has(c.id)) picked.set(c.id, { ...c, page: why }); };
    // the part of the page being read comes first, then the page's opening
    if (doc) {
      for (const c of this.sectionChunks(doc, section)) take({ id: c.id, title: doc.title, heading: c.heading, text: c.text, url: doc.url, source: 'site' }, 'section');
      const first = this.q.pageChunks.get(doc.id);
      if (first) take({ id: first.id, title: doc.title, heading: first.heading, text: first.text, url: doc.url, source: 'site' }, 'page');
    }
    // several searches (the question, the model's rewrites, the older question) fused by reciprocal rank
    const lists = [ftsQuery(question, section), ...queries.map((x) => ftsQuery(x)), extra ? ftsQuery(question, extra) : '']
      .filter((x, i, arr) => x && arr.indexOf(x) === i).map((q) => this.rank(q, { scope, lang, staff, doc }));
    const fused = new Map();
    lists.forEach((list, li) => list.forEach((r, i) => {
      const w = li === 0 ? 1.15 : 1; // the user's own words weigh a little more
      const f = fused.get(r.id) || { ...r, f: 0 };
      f.f += w / (40 + i);
      fused.set(r.id, f);
    }));
    const perDoc = new Map();
    for (const r of [...fused.values()].sort((x, y) => y.f - x.f)) {
      if (picked.size >= limit) break;
      const n = perDoc.get(r.doc_id) || 0;
      if (n >= 2) continue;
      perDoc.set(r.doc_id, n + 1);
      take({ id: r.id, title: r.title, heading: r.heading, text: r.text, url: r.url, source: r.source }, '');
    }
    const out = [];
    let chars = 0;
    for (const c of picked.values()) {
      if (chars + c.text.length > maxChars && out.length) break;
      chars += c.text.length;
      out.push(c);
    }
    return out;
  }
}

/** The folder of the live site: AI_SITE_DIR, the VPS release symlink, else the repo's dist/ (local). */
export function resolveSiteDir(env = {}, serverDir = '') {
  for (const d of [env.AI_SITE_DIR, env.STATIC_DIR, '/var/www/backcomtrader/current', serverDir && join(serverDir, '..', 'dist')]) {
    if (d && existsSync(join(d, 'vi'))) return d;
  }
  return '';
}
