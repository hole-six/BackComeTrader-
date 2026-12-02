#!/usr/bin/env node
// Academy ("Học viện") data step. Reads the owner's captured academy (docs/research/rea/academy/raw, gitignored; owner has
// the rights, see docs/DECISIONS.md "Academy") and writes clean, committed data the page module renders at build time:
//   src/data/academy/index.json             courses + lesson list (no lesson bodies)
//   src/data/academy/<course-slug>.json     full lessons (sanitised semantic HTML, quizzes, self-check cards, gallery)
//   assets/img/academy/*.webp               every referenced image (+ the 3 course covers)
// Run once after a new capture:  node scripts/academy/build-data.mjs && node scripts/academy/dewatermark.cjs
// (the second step removes the old site's watermark baked into the lesson images; see that file)
// The output is deterministic; it fails (exit 1) if any brand residue (old site name / domain / watermark) survives.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const RAW = join(ROOT, 'docs/research/rea/academy/raw');
const ASSETS = join(ROOT, 'docs/research/rea/academy/assets');
const OUT = join(ROOT, 'src/data/academy');
const IMG_OUT = join(ROOT, 'assets/img/academy');
const IMG_URL = '/assets/img/academy/';
const MAP = JSON.parse(readFileSync(join(ASSETS, 'map.json'), 'utf8'));
const SRC_HOST = 'https://lab.tradingmientrung.com';

// Course 1 "Kiểm tra nhanh" answer key (the capture has the questions, not the key). Written from each lesson's own text and
// its "Tự kiểm tra" answers (same questions, prose answers), one letter per question, lesson order 1..20.
const C1_KEYS = ['BCA', 'ABC', 'CBD', 'BAD', 'CBA', 'DAC', 'CAD', 'BCA', 'BCD', 'ACD', 'BCA', 'DBA', 'BCA', 'CDA', 'BCA', 'CAD', 'ADB', 'ACD', 'BCA', 'ACD'];
const KIND = { '391d598c-c2e4-4f49-8936-b816dda6bcf3': 'tabs', '6ab09e99-1860-4d49-8677-76c032c3ebb2': 'article', '63e2fa1a-5797-54e5-b20f-742336fb82aa': 'gallery' };
const TAB_KEYS = { 'Kiến thức': 'learn', 'Nên / Không nên': 'dos', 'Thực hành': 'practice', 'Thuật ngữ & nguồn': 'terms' };

// ------------------------------------------------------------------------------------------------ helpers
export const slugify = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
  .toLowerCase().replace(/&/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const decode = (s) => String(s).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const escA = (s) => String(s).replace(/&(?!(?:[a-z]+|#\d+);)/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const text = (h) => decode(String(h).replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ')).replace(/[\s\u200b]+/g, ' ').trim();
const BRAND_RE = /Tradingmientrung\s*Lab|TradingMienTrung|Tradingmientrung|Trading\s+Miền\s+Trung/gi;
const brand = (s) => s.replace(BRAND_RE, 'BackComTrader');
const GO_EXNESS = '{{GO_EXNESS}}'; // resolved per language at render time (/vi/go/exness | /en/go/exness)

/** Width/height of a .webp file (VP8 / VP8L / VP8X headers). */
function webpSize(file) {
  try {
    const b = readFileSync(file);
    const fmt = b.toString('ascii', 12, 16);
    if (fmt === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
    if (fmt === 'VP8L') { const n = b.readUInt32LE(21); return { w: (n & 0x3fff) + 1, h: ((n >> 14) & 0x3fff) + 1 }; }
    if (fmt === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
  } catch (e) { /* unreadable */ }
  return null;
}

const usedImages = new Set();
function imgFile(src) {
  const id = (String(src).match(/editor-assets\/([0-9a-f-]{36})/) || [])[1];
  if (!id) return null;
  const f = MAP[`${SRC_HOST}/api/editor-assets/${id}`] || (existsSync(join(ASSETS, id + '.webp')) ? id + '.webp' : null);
  if (!f) { console.warn('  ! image not captured:', src); return null; }
  usedImages.add(f);
  return f;
}

// ------------------------------------------------------------------------------------------------ sanitiser
// Allow-list of semantic tags; app chrome is dropped with its whole subtree; wrappers are unwrapped (children kept).
const KEEP = new Set(['h2', 'h3', 'h4', 'p', 'ul', 'ol', 'li', 'strong', 'em', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'figure', 'figcaption', 'img', 'blockquote', 'a', 'br', 'hr', 'small', 'code', 'sup', 'sub']);
const RENAME = { b: 'strong', i: 'em', h1: 'h2', h5: 'h4', h6: 'h4' };
const DROP = new Set(['button', 'svg', 'dialog', 'form', 'nav', 'input', 'script', 'style', 'noscript', 'select', 'textarea', 'iframe', 'video', 'audio', 'template']);
const VOID = new Set(['img', 'br', 'hr', 'input', 'meta', 'link', 'source', 'wbr', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon']);
const DROP_CLASS = /protected-content-label|course-roadmap_(actions|pager|filters)|course-quiz/;

function attrs(s) {
  const o = {};
  for (const m of String(s).matchAll(/([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) o[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  return o;
}

function linkFor(href, ctx) {
  const h = decode(href).trim();
  if (/tradingmientrung/i.test(h)) return /exness/i.test(h) ? GO_EXNESS : null; // never ship a link to the old site
  const m = h.match(/\/app\/hoc-tap\/(?:khoa\/)?([0-9a-f-]{36})/);
  if (m) { const r = ctx.route(m[1]); return r || null; }
  if (/^https?:\/\//i.test(h)) return h;
  if (h.startsWith('#')) return h;
  return null;
}

export function sanitize(html, ctx) {
  let s = String(html).replace(/<!--[\s\S]*?-->/g, '');
  // the old site's "register through our link" line (plain text URL, not an anchor) -> our Exness partner route
  s = s.replace(/https?:\/\/(?:www\.)?tradingmientrung\.com\/[^\s<"]*exness[^\s<"]*/gi, '[[GO_EXNESS]]');
  const out = [];
  const tokens = s.split(/(<\/?[a-zA-Z][^>]*>)/);
  let skip = null; // { tag, depth }
  const open = []; // stack of {tag, kept}
  for (const tok of tokens) {
    if (!tok) continue;
    const m = tok.match(/^<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*?)(\/?)>$/);
    if (!m) { if (!skip) out.push(tok); continue; }
    const close = !!m[1]; let tag = m[2].toLowerCase(); const a = m[3]; const selfClose = !!m[4] || VOID.has(tag);
    if (skip) {
      if (tag === skip.tag && !selfClose) skip.depth += close ? -1 : 1;
      if (skip.depth === 0) skip = null;
      continue;
    }
    if (!close) {
      const at = attrs(a);
      if (DROP.has(tag) || DROP_CLASS.test(at.class || '')) { if (!selfClose) skip = { tag, depth: 1 }; continue; }
      tag = RENAME[tag] || tag;
      if (!KEEP.has(tag)) { if (!selfClose) open.push({ tag, kept: false }); continue; }
      if (tag === 'img') {
        const f = imgFile(at.src || '');
        if (!f) continue;
        let w = at.width, h = at.height;
        if (!w || !h) { const d = webpSize(join(ASSETS, f)); if (d) { w = d.w; h = d.h; } }
        out.push(`<img src="${IMG_URL}${f}" alt="${escA(decode(at.alt || at.title || ''))}"${w ? ` width="${w}"` : ''}${h ? ` height="${h}"` : ''} loading="lazy" decoding="async">`);
        continue;
      }
      if (tag === 'a') {
        const href = linkFor(at.href || '', ctx);
        if (!href) { open.push({ tag: 'a', kept: false }); continue; }
        const ext = /^https?:/i.test(href);
        out.push(`<a href="${escA(href)}"${ext ? ' target="_blank" rel="noopener noreferrer nofollow"' : href === GO_EXNESS ? ' target="_blank" rel="sponsored noopener"' : ''}>`);
        open.push({ tag: 'a', kept: true });
        continue;
      }
      const span = (tag === 'td' || tag === 'th') ? `${at.colspan ? ` colspan="${parseInt(at.colspan, 10) || 1}"` : ''}${at.rowspan ? ` rowspan="${parseInt(at.rowspan, 10) || 1}"` : ''}` : '';
      if (tag === 'table') out.push('<div class="hv-table">');
      out.push(`<${tag}${span}>`);
      if (!selfClose) open.push({ tag, kept: true });
    } else {
      tag = RENAME[tag] || tag;
      // pop to the matching open element
      let i = open.length - 1;
      while (i >= 0 && open[i].tag !== tag) i--;
      if (i < 0) continue;
      while (open.length > i) {
        const e = open.pop();
        if (e.kept) { out.push(`</${e.tag}>`); if (e.tag === 'table') out.push('</div>'); }
      }
    }
  }
  while (open.length) { const e = open.pop(); if (e.kept) out.push(`</${e.tag}>`); }
  let r = out.join('');
  r = r.replace(/\[\[GO_EXNESS\]\]/g, `<a href="${GO_EXNESS}" target="_blank" rel="sponsored noopener">Mở tài khoản Exness qua BackComTrader</a>`);
  r = brand(r);
  // tidy: empty paragraphs / list items / headings, whitespace-only text runs
  r = r.replace(/\u200b/g, '').replace(/&nbsp;/g, ' ');
  for (let k = 0; k < 3; k++) r = r.replace(/<(p|li|h2|h3|h4|strong|em|small|blockquote|ul|ol)>\s*<\/\1>/g, '');
  r = r.replace(/(^|\n)(<strong>[^<]*<\/strong>\s*<a [^>]*>[^<]*<\/a>)(?=\n|$)/g, '$1<p>$2</p>'); // orphan inline line (unwrapped divs)
  r = r.replace(/>\s+</g, (m) => (m.includes('\n') ? '>\n<' : '> <')).replace(/\n{2,}/g, '\n').trim();
  return r;
}

// merge PDF line-wrapped paragraphs: "<p>… ở</p><p>đáy …</p>" -> one paragraph
const mergeWrapped = (h) => h.replace(/([^.!?…”")\]>])<\/p>\s*<p>(?=\p{Ll})/gu, '$1 ');

// ------------------------------------------------------------------------------------------------ course 1 parts
function parseC1Quiz(html, order) {
  const sec = html.slice(html.indexOf('<section class="course-quiz'));
  const key = C1_KEYS[order - 1] || '';
  const qs = sec.split('<fieldset').slice(1).map((f, i) => {
    const q = text((f.match(/<legend>([\s\S]*?)<\/legend>/) || [])[1] || '').replace(/^Câu\s*\d+\s*:\s*/, '');
    const options = [...f.matchAll(/<span>([\s\S]*?)<\/span>/g)].map((m) => text(m[1]).replace(/^[A-D]\s*\.\s*/, ''));
    const answer = 'ABCD'.indexOf(key[i]);
    return { q: brand(q), options: options.map(brand), answer, explain: '' };
  });
  if (qs.length !== key.length || qs.some((q) => q.options.length !== 4 || q.answer < 0)) throw new Error(`course 1 lesson ${order}: quiz/key mismatch`);
  return qs;
}

function splitSelfCheck(html, ctx) {
  const i = html.indexOf('<h3>Tự kiểm tra</h3>');
  if (i < 0) return { html, cards: [] };
  const before = html.slice(0, i) + '</article></div>';
  const tail = html.slice(i + '<h3>Tự kiểm tra</h3>'.length).replace(/<\/article>[\s\S]*$/, '');
  const ps = [...tail.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => m[1]);
  const cards = [];
  const isQ = (p) => /^\s*<strong>[\s\S]*<\/strong>\s*$/.test(p);
  if (ps.length && isQ(ps[0])) {
    for (let k = 0; k < ps.length; k++) {
      if (isQ(ps[k])) cards.push({ q: brand(text(ps[k])), a: '' });
      else if (cards.length) cards[cards.length - 1].a += (cards[cards.length - 1].a ? '' : '') + `<p>${sanitize(ps[k], ctx)}</p>`;
    }
  } else {
    // answers only (they answer the numbered practice items above): pair with those items
    const items = [...(html.slice(0, i).match(/<ol>([\s\S]*?)<\/ol>/) || ['', ''])[1].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => text(m[1]));
    ps.forEach((p, k) => cards.push({ q: brand(items[k] || `Bài thực hành ${k + 1}`), a: `<p>${sanitize(p, ctx)}</p>` }));
  }
  return { html: before, cards: cards.filter((c) => c.q && c.a) };
}

const dropLeadH2 = (h, name) => h.replace(/^<h2>([^<]*)<\/h2>\s*/, (m, t) => (decode(t).trim() === name ? '' : m));

function buildC1Lesson(raw, ctx) {
  const tabs = [];
  let quiz = [], selfCheck = [];
  for (const t of raw.tabs) {
    if (!TAB_KEYS[t.name]) continue; // "Lưu kết quả" / "Làm lại" are quiz buttons captured as tabs
    let h = t.html;
    if (t.name === 'Kiến thức') { quiz = parseC1Quiz(h, raw.order); h = h.slice(0, h.indexOf('<section class="course-quiz')); }
    if (t.name === 'Thực hành') { const r = splitSelfCheck(h, ctx); h = r.html; selfCheck = r.cards; }
    let clean = dropLeadH2(sanitize(h, ctx), decode(t.name));
    if (!text(clean) && !(t.name === 'Thực hành' && selfCheck.length)) continue; // empty tab (e.g. lesson 20 practice)
    tabs.push({ key: TAB_KEYS[t.name], name: t.name, html: clean });
  }
  return { tabs, quiz, selfCheck };
}

// ------------------------------------------------------------------------------------------------ course 2 parts
function buildArticleLesson(raw, ctx, order) {
  const p = raw.paperHtml;
  const iq = p.indexOf('<h2>Kiểm tra nhanh</h2>');
  const ia = p.indexOf('<h3>Đáp án và giải thích</h3>');
  if (iq < 0) return { html: sanitize(p, ctx), quiz: [], tail: '', quizFallback: '' };
  const end = ia < 0 ? -1 : p.indexOf('<h2>', ia);
  const head = p.slice(0, iq);
  const qPart = p.slice(iq + '<h2>Kiểm tra nhanh</h2>'.length, ia < 0 ? undefined : ia);
  const aPart = ia < 0 ? '' : p.slice(ia + '<h3>Đáp án và giải thích</h3>'.length, end < 0 ? undefined : end);
  const tail = end < 0 ? '' : p.slice(end);
  const quiz = qPart.split('<h3>').slice(1).map((blk) => {
    const q = text(blk.slice(0, blk.indexOf('</h3>'))).replace(/^Câu\s*\d+\s*:\s*/, '');
    const options = [...blk.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => text(m[1]).replace(/^[A-D]\s*[.)]\s*/, ''));
    return { q: brand(q), options: options.map(brand), answer: -1, explain: '' };
  });
  const ans = aPart.split(/<p><strong>(?=Câu\s*\d+)/).slice(1).map((blk) => {
    const head2 = text(blk.slice(0, blk.indexOf('</strong>')));
    const m = head2.match(/^Câu\s*(\d+)\s*:\s*([A-D])\b/);
    const rest = blk.slice(blk.indexOf('</strong>') + 9).replace(/^<\/p>/, '').replace(/<hr\s*\/?>[\s\S]*$/, '');
    return m ? { n: +m[1], letter: m[2], explain: sanitize(rest, ctx) } : null;
  });
  let ok = quiz.length > 0 && ans.length === quiz.length && ans.every(Boolean);
  if (ok) ans.forEach((a) => { const q = quiz[a.n - 1]; if (!q || q.options.length < 2) { ok = false; return; } q.answer = 'ABCD'.indexOf(a.letter); q.explain = a.explain; if (q.answer < 0 || q.answer >= q.options.length) ok = false; });
  if (!ok || quiz.some((q) => q.answer < 0)) {
    console.warn(`  ! course 2 lesson ${order}: quiz not parsed, kept as a collapsible block`);
    return { html: sanitize(head, ctx), quiz: [], quizFallback: sanitize(p.slice(iq, end < 0 ? undefined : end), ctx), tail: sanitize(tail, ctx) };
  }
  return { html: sanitize(head, ctx), quiz, quizFallback: '', tail: sanitize(tail, ctx) };
}

// ------------------------------------------------------------------------------------------------ course 3 parts
function buildGalleryLesson(raw, ctx) {
  let p = raw.paperHtml;
  const gs = p.indexOf('<section class="lesson-image-gallery');
  const ge = p.indexOf('</section>', gs) + '</section>'.length;
  const gal = p.slice(gs, ge);
  const labels = [...gal.slice(0, gal.indexOf('_stage')).matchAll(/<button[^>]*aria-pressed="(true|false)"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => ({ label: decode(text(m[2])), on: m[1] === 'true' }));
  const stageImg = (gal.match(/_stage[\s\S]*?<img [^>]*src="([^"]+)"/) || [])[1];
  const stageCap = text((gal.match(/_caption[^"]*">([\s\S]*?)<\/p>/) || [])[1] || '');
  const items = labels.map(({ label, on }) => {
    let src, caption;
    if (on) { src = stageImg; caption = stageCap; }
    else {
      const re = new RegExp(`<img[^>]*title="${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '&amp;')}"[^>]*src="([^"]+)"[\\s\\S]*?<figcaption>([\\s\\S]*?)<\\/figcaption>`);
      const m = p.match(re) || p.match(new RegExp(`<img[^>]*src="([^"]+)"[^>]*alt="${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[\\s\\S]*?<figcaption>([\\s\\S]*?)<\\/figcaption>`));
      if (!m) { console.warn('  ! gallery layer without image:', label); return null; }
      src = m[1]; caption = text(m[2]);
    }
    const f = imgFile(src);
    if (!f) return null;
    const d = webpSize(join(ASSETS, f)) || {};
    return { label: brand(label), src: IMG_URL + f, w: d.w || null, h: d.h || null, caption: brand(caption), on };
  }).filter(Boolean);
  p = p.slice(0, gs) + '<p>[[GALLERY]]</p>' + p.slice(ge);
  let html = mergeWrapped(sanitize(p, ctx));
  html = html.replace(/<p>[^<]*\b[A-Z][a-z]{2} \d{1,2}, \d{4}\s*·\s*@\w+[^<]*<\/p>\s*/g, ''); // author/date stamp of the source editor
  html = html.replace(/<p>\[\[GALLERY\]\]<\/p>/, '<!--GALLERY-->');
  html = html.replace('bấm vào hình để phóng to', 'bấm vào hình để xem lớn');
  return { html, gallery: items };
}

// ------------------------------------------------------------------------------------------------ main
const index = JSON.parse(readFileSync(join(RAW, 'index.json'), 'utf8'));
const files = readdirSync(RAW);
mkdirSync(OUT, { recursive: true });
mkdirSync(IMG_OUT, { recursive: true });

// routes first (lesson links inside lessons point at our own routes)
const courses = index.courses.map((c) => {
  const meta = JSON.parse(readFileSync(join(RAW, `${c.id}__course.json`), 'utf8'));
  const slug = slugify(meta.title);
  const seen = new Set();
  const lessons = meta.cards.map((card, i) => {
    const id = card.href.split('/').pop();
    const lines = card.text.split('\n').map((x) => x.trim()).filter(Boolean);
    let ls = slugify(lines[2] || `bai-${i + 1}`);
    if (seen.has(ls)) ls = `${ls}-${i + 1}`;
    seen.add(ls);
    return { id, n: i + 1, slug: ls, tag: lines[1] || '', title: lines[2] || '', summary: lines[3] || '', meta: lines[4] || '' };
  });
  return { id: c.id, slug, meta, lessons };
});
const routeOf = new Map();
for (const c of courses) for (const l of c.lessons) routeOf.set(l.id, `{{APP}}/hoc-vien/${c.slug}/${l.slug}`);
const ctx = { route: (id) => routeOf.get(id) || null };

const outIndex = { generated: 'scripts/academy/build-data.mjs', source: 'owner academy capture (docs/research/rea/academy, owner rights)', courses: [] };
let residue = 0;
for (const c of courses) {
  const kind = KIND[c.id] || 'article';
  const chapters = c.meta.filters.filter((f) => f !== 'Tất cả');
  const chapterOf = (tag) => chapters.find((f) => f === tag || f.endsWith(tag) || f.includes(tag)) || (chapters.length === 1 ? chapters[0] : tag);
  const cover = `cover-${c.id}.webp`;
  if (existsSync(join(ASSETS, cover))) usedImages.add(cover);
  console.log(`${c.meta.title} (${kind}): ${c.lessons.length} lessons`);
  const full = [];
  for (const l of c.lessons) {
    const f = files.find((x) => x.startsWith(`${c.id}__${String(l.n).padStart(2, '0')}__${l.id}`));
    const raw = JSON.parse(readFileSync(join(RAW, f), 'utf8'));
    const desc = brand(Array.isArray(raw.desc) ? raw.desc[0] || l.summary : raw.desc || l.summary);
    const body = kind === 'tabs' ? buildC1Lesson(raw, ctx) : kind === 'gallery' ? buildGalleryLesson(raw, ctx) : buildArticleLesson(raw, ctx, l.n);
    full.push({ id: l.id, n: l.n, slug: l.slug, title: brand(raw.title || l.title), desc, chapter: chapterOf(l.tag), tag: brand(l.tag), summary: brand(l.summary), meta: l.meta, ...body });
  }
  const lessonsLite = full.map(({ id, n, slug, title, chapter, tag, summary, meta, quiz }) => ({ id, n, slug, title, chapter, tag, summary, meta, questions: (quiz || []).length }));
  const course = { id: c.id, slug: c.slug, kind, title: brand(c.meta.title), desc: brand(c.meta.desc), cover: IMG_URL + cover, chapters, lessons: lessonsLite };
  outIndex.courses.push(course);
  const json = JSON.stringify({ ...course, lessons: full }, null, 1);
  const bad = json.match(/tradingmientrung|cce3c1b1|backcom\.io|Trading Miền Trung/gi);
  if (bad) { residue += bad.length; console.error(`  x brand residue in ${c.slug}: ${[...new Set(bad)].join(', ')}`); }
  writeFileSync(join(OUT, `${c.slug}.json`), json + '\n');
}
writeFileSync(join(OUT, 'index.json'), JSON.stringify(outIndex, null, 1) + '\n');
for (const f of usedImages) copyFileSync(join(ASSETS, f), join(IMG_OUT, f));
console.log(`images: ${usedImages.size} copied -> assets/img/academy/ (originals carry the old site's watermark: now run node scripts/academy/dewatermark.cjs)`);
if (residue) { console.error(`FAILED: ${residue} brand residue match(es)`); process.exit(1); }
