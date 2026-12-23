// AI assistant "Lisa" (owner request 2026-12-23, docs/ai-assistant.md): customer care on every page with a role per page,
// answers from the RAG memory (lib/ai/kb.mjs), section-aware suggested questions, hand-over to the support chat, and the
// admin screen Trợ Lý AI (budget, spend, conversations, knowledge, settings).
//
// Budget rule (owner): shown spend = real provider cost × multiplier (default 2); answers stop when the shown spend
// reaches the budget (default 20 USD). Both numbers are stored per call (ai_usage), so a later multiplier change does not
// rewrite history.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ok, fail, HttpError } from '../lib/http.mjs';
import { requireAdmin, body, str, bool, int, numOr, idParam, iso, MIN, HOUR, DAY, limit, pageParams } from '../lib/api.mjs';
import { randomId } from '../lib/crypto.mjs';
import { Provider, DEFAULT_MODEL, ProviderError } from '../lib/ai/provider.mjs';
import { KnowledgeBase, resolveSiteDir, normPath, words, chunkSections } from '../lib/ai/kb.mjs';
import { BUILTIN } from '../lib/ai/builtin.mjs';
import { SCOPES, SCOPE_DEFAULTS, SCOPE_LABELS, scopeOf } from '../lib/ai/scopes.mjs';
import { Translator, UI_STRINGS, langCode } from '../lib/ai/i18n.mjs';
import { systemPrompt, knowledgeBlock, parseAnswer, suggestPrompt, parseQuestions, rewritePrompt, parseRewrite, DEEP_RE } from '../lib/ai/prompt.mjs';

const SERVER_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const SETTING = 'ai';
const TOKEN_RE = /^[A-Za-z0-9_-]{32}$/;
const CONV_TTL = 7 * DAY;
const HISTORY = 12;
const AVATAR = '/assets/img/brand/ai-bot.svg';
const VN_DAY = (col) => `strftime('%Y-%m-%d', ${col} / 1000 + 7 * 3600, 'unixepoch')`;
const round = (n, d = 6) => Math.round(Number(n || 0) * 10 ** d) / 10 ** d;

export function registerAiRoutes(route, app) {
  const { db, audit } = app;
  const env = app.config.env || {};
  db.exec(`CREATE TABLE IF NOT EXISTS ai_conversations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token TEXT NOT NULL UNIQUE,
    scope TEXT NOT NULL,
    path TEXT NOT NULL DEFAULT '/',
    lang TEXT NOT NULL DEFAULT 'vi',
    user_id INTEGER,
    summary TEXT NOT NULL DEFAULT '',
    messages INTEGER NOT NULL DEFAULT 0,
    cost_usd REAL NOT NULL DEFAULT 0,
    billed_usd REAL NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    last_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS ai_conversations_last ON ai_conversations(last_at);
  CREATE TABLE IF NOT EXISTS ai_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id INTEGER NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    sources TEXT NOT NULL DEFAULT '[]',
    followups TEXT NOT NULL DEFAULT '[]',
    vote INTEGER,
    note TEXT,
    unanswered INTEGER NOT NULL DEFAULT 0,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    cached_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    cost_usd REAL NOT NULL DEFAULT 0,
    billed_usd REAL NOT NULL DEFAULT 0,
    model TEXT,
    ms INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS ai_messages_conv ON ai_messages(conversation_id, id);
  CREATE TABLE IF NOT EXISTS ai_usage (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at INTEGER NOT NULL,
    kind TEXT NOT NULL,
    scope TEXT NOT NULL DEFAULT 'site',
    conversation_id INTEGER,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    cached_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    cost_usd REAL NOT NULL DEFAULT 0,
    billed_usd REAL NOT NULL DEFAULT 0,
    multiplier REAL NOT NULL DEFAULT 1,
    model TEXT
  );
  CREATE INDEX IF NOT EXISTS ai_usage_at ON ai_usage(at);
  CREATE TABLE IF NOT EXISTS ai_suggestions (
    path TEXT NOT NULL,
    section TEXT NOT NULL,
    lang TEXT NOT NULL,
    questions TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (path, section, lang)
  );`);
  const P = (s) => db.prepare(s);
  if (!P('PRAGMA table_info(ai_messages)').all().some((c) => c.name === 'unanswered')) db.exec('ALTER TABLE ai_messages ADD COLUMN unanswered INTEGER NOT NULL DEFAULT 0');

  const provider = new Provider({ key: env.DEPLOY_API_KEY, model: env.AI_CHAT_MODEL || DEFAULT_MODEL, fetchImpl: app.fetchImpl || globalThis.fetch });
  const kb = new KnowledgeBase({ db, now: app.now, siteDir: resolveSiteDir(env, SERVER_DIR), log: app.log });
  try { kb.syncBuiltin(BUILTIN); } catch (e) { app.log.error?.('[ai] builtin knowledge:', e.message); }
  const inflight = new Map();
  const translator = new Translator({ db, now: app.now, log: app.log,
    chat: (messages, o) => provider.chat({ messages, ...o }),
    record: (res) => record('translate', 'site', null, res, settings().multiplier) });
  /** Fixed texts in `lang` (vi / en as written; other languages translated once, then cached). Waits at most `wait` ms. */
  async function localise(lang, texts, wait = 9000) {
    if (lang === 'vi' || lang === 'en') return {};
    if (status() !== 'on') return translator.cached(lang, texts);
    return Promise.race([translator.ensure(lang, texts), new Promise((r) => setTimeout(() => r(translator.cached(lang, texts)), wait).unref?.())]);
  }

  // ---------------------------------------------------------------------------------------------- settings
  function settings() {
    const s = app.settings.get(SETTING) || {};
    const scopes = {};
    for (const k of SCOPES) {
      const o = s.scopes?.[k] || {};
      scopes[k] = { enabled: o.enabled !== false, title: str(o.title), greeting: str(o.greeting), instructions: str(o.instructions),
        suggestions: Array.isArray(o.suggestions) ? o.suggestions.map(str).filter(Boolean).slice(0, 4) : [] };
    }
    const budget = numOr(s.budget_usd, 20);
    const mult = numOr(s.multiplier, 2);
    return {
      enabled: s.enabled !== false && env.AI_CHAT !== 'off',
      name: str(s.name) || 'Lisa',
      budget_usd: budget >= 0 ? budget : 20,
      multiplier: mult >= 1 ? mult : 2,
      model: provider.model,
      max_answer_tokens: Math.min(4000, Math.max(200, int(s.max_answer_tokens, 1200) || 1200)),
      reasoning: ['none', 'low', 'high'].includes(s.reasoning) ? s.reasoning : 'low',
      deep_reasoning: ['none', 'low', 'high'].includes(s.deep_reasoning) ? s.deep_reasoning : 'low',
      rewrite: s.rewrite !== false,
      scopes,
    };
  }
  /** The effective role of a scope in a language (owner edits override the Vietnamese texts and the instructions). */
  function role(scope, lang, s = settings()) {
    const d = SCOPE_DEFAULTS[scope] || SCOPE_DEFAULTS.site;
    const o = s.scopes[scope] || {};
    const L = lang === 'vi' ? d.vi : d.en; // every non-Vietnamese language starts from the English texts
    const vi = lang !== 'en';
    return {
      enabled: o.enabled !== false,
      title: (vi && o.title) || L.title,
      greeting: (vi && o.greeting) || L.greeting,
      suggestions: vi && o.suggestions?.length ? o.suggestions : L.suggestions,
      instructions: o.instructions || d.instructions,
    };
  }
  const totals = () => P('SELECT COALESCE(SUM(billed_usd), 0) AS billed, COALESCE(SUM(cost_usd), 0) AS cost FROM ai_usage').get();
  function status(s = settings()) {
    if (!s.enabled) return 'off';
    if (!provider.ready) return 'no_key';
    if (totals().billed >= s.budget_usd) return 'budget_reached';
    return 'on';
  }
  function gate(s) {
    const st = status(s);
    if (st === 'budget_reached') throw new HttpError(402, 'ai_budget_reached');
    if (st !== 'on') throw new HttpError(503, 'ai_unavailable');
  }
  function record(kind, scope, convId, r, mult) {
    const billed = r.cost * mult;
    P(`INSERT INTO ai_usage (at, kind, scope, conversation_id, input_tokens, cached_tokens, output_tokens, cost_usd, billed_usd, multiplier, model)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(app.now(), kind, scope, convId, r.tokens.input, r.tokens.cached, r.tokens.output, r.cost, billed, mult, r.model);
    return billed;
  }
  function providerFail(e) {
    if (!(e instanceof ProviderError)) throw e;
    app.log.warn?.(`[ai] provider ${e.status} ${e.code}: ${e.message}`);
    if (e.code === 'rate_limited') throw new HttpError(429, 'too_many_requests', { data: { retry_after: 5 }, headers: { 'Retry-After': '5' } });
    if (e.code === 'timeout') throw new HttpError(504, 'ai_timeout');
    throw new HttpError(503, 'ai_unavailable');
  }

  // ---------------------------------------------------------------------------------------------- shared helpers
  const userOf = (ctx) => { try { return ctx.user?.() || null; } catch { return null; } };
  const isStaff = (u) => Boolean(u && app.roles.can(u, 'admin.access'));
  /** Page language: the `lang` sent by the widget (html lang tag), else the path prefix (/ko/…), the EN app (/app/…) is en, else vi. */
  const langOf = (v, path) => langCode(v) || langCode((/^\/([a-z]{2})(?:\/|$)/.exec(path) || [])[1]) || (/^\/app(\/|$)/.test(path) ? 'en' : 'vi');
  function cleanContext(c) {
    const out = {};
    if (!c || typeof c !== 'object' || Array.isArray(c)) return out;
    for (const [k, v] of Object.entries(c).slice(0, 8)) {
      if (!/^[a-z_]{1,20}$/.test(k)) continue;
      const s = typeof v === 'string' || typeof v === 'number' ? String(v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 200) : '';
      if (s) out[k] = s;
    }
    while (JSON.stringify(out).length > 1000) delete out[Object.keys(out).pop()];
    return out;
  }
  const shapeMsg = (m) => {
    let sources = [];
    let followups = [];
    try { sources = JSON.parse(m.sources); } catch { /* none */ }
    try { followups = JSON.parse(m.followups); } catch { /* none */ }
    return { id: m.id, role: m.role, content: m.content, sources, followups, vote: m.vote ?? null };
  };
  // links in an answer: our own pages that exist (or app / admin routes), the support channels; anything else -> plain text
  const knownRef = P("SELECT 1 FROM ai_docs WHERE ref = ? AND source = 'site' LIMIT 1");
  const OUR = /^https:\/\/(?:www\.)?backcomtrader\.vn(\/[^\s)]*)?$/i;
  const CHANNELS = /^https:\/\/(?:t\.me|wa\.me|zalo\.me|compare\.backcomtrader\.vn)\//i;
  function checkLinks(md) {
    return md.replace(/(!?)\[([^\]\n]{1,200})\]\(([^)\s]{1,400})\)/g, (m, bang, text, url) => {
      if (bang) return text;
      let u = url;
      const own = OUR.exec(u);
      if (own) u = own[1] || '/';
      if (CHANNELS.test(u)) return m;
      if (!u.startsWith('/') || u.startsWith('//')) return text;
      const p = normPath(u);
      if (/^\/(?:[a-z]{2}\/)?(?:app|admin)(?:\/|$)/.test(p) || /^\/(?:vi|en)\/tools\/chart$/.test(p) || knownRef.get(p) || kb.pageExists(p)) return `[${text}](${u})`;
      return text;
    });
  }
  const conversation = (token) => (TOKEN_RE.test(token || '') ? P('SELECT * FROM ai_conversations WHERE token = ?').get(token) : null);

  /**
   * One answer. kind 'chat' keeps the conversation; 'test' (admin) answers without storing a conversation.
   * Returns { conversation_id, message, handoff_suggested }.
   */
  async function respond({ message, path, title, lang, context, user, kind = 'chat', token = '' }) {
    const s = settings();
    gate(s);
    const scope = scopeOf(path, context.tab);
    const staff = scope === 'admin' && isStaff(user);
    if (scope === 'admin' && !staff) throw new HttpError(403, 'forbidden');
    const r = role(scope, lang, s);
    if (!r.enabled && kind === 'chat') throw new HttpError(503, 'ai_unavailable');
    const t = app.now();
    let conv = kind === 'chat' ? conversation(token) : null;
    if (conv && (conv.last_at < t - CONV_TTL || (conv.user_id && conv.user_id !== user?.id))) conv = null;
    const history = conv ? P('SELECT role, content FROM ai_messages WHERE conversation_id = ? ORDER BY id DESC LIMIT ?').all(conv.id, HISTORY).reverse() : [];
    const lastQuestion = [...history].reverse().find((m) => m.role === 'user')?.content || '';
    const short = words(message).length <= 7;
    const page = { path, title: str(title).slice(0, 200), section: context.section || '', tab: context.tab || '',
      extra: [context.symbol && `mã ${context.symbol}`, context.tf && `khung ${context.tf}`, context.screen && `màn hình ${context.screen}`].filter(Boolean).join(', ') };
    // 1. rewrite the question (follow-ups, "phần này", typos, no accents) into a standalone question + search phrasings
    let rw = { standalone: message, queries: [], deep: DEEP_RE.test(message) };
    let rwCost = null;
    if (s.rewrite) {
      try {
        const r0 = await provider.chat({ messages: rewritePrompt({ question: message, history, page }), maxTokens: 220, reasoning: 'none', temperature: 0 });
        rw = parseRewrite(r0.content, message);
        if (DEEP_RE.test(message)) rw.deep = true;
        rwCost = r0;
      } catch (e) { if (!(e instanceof ProviderError)) throw e; app.log.warn?.(`[ai] rewrite: ${e.code}`); }
    }
    // 2. retrieve with every phrasing, fused
    const answerLang = langCode(rw.lang) || lang;
    const searchLang = answerLang === 'en' || (lang === 'en' && answerLang !== 'vi') ? 'en' : 'vi';
    const chunks = kb.search(rw.standalone, { scope, lang: searchLang, staff, path, section: context.section || '', extra: short && !rwCost ? lastQuestion : '',
      queries: rw.standalone !== message ? [message, ...rw.queries] : rw.queries, limit: rw.deep ? 10 : 8, maxChars: rw.deep ? 15000 : 11000 });
    // a page that is not in the index (the 26 other languages): the part being read, straight from its HTML
    if (context.section && !kb.pageDoc(path)) {
      const h = kb.pageHtmlSection(path, context.section);
      if (h) chunks.unshift({ id: `html:${h.url}`, title: h.title, heading: h.heading, text: h.text, url: h.url, source: 'site', page: 'section' });
    }
    // the team's own knowledge (written, corrected, live) first, then the part of the page being read, then the rest
    const rankOf = (c) => (c.source && c.source !== 'site' ? 0 : c.page === 'section' ? 1 : c.page === 'page' ? 2 : 3);
    chunks.sort((x, y) => rankOf(x) - rankOf(y));
    const system = systemPrompt({ name: s.name, scope, role: r, lang: answerLang, page, user: user ? { name: user.first_name || user.name?.split(' ').pop() || '' } : null, staff, summary: conv?.summary || '', now: t, standalone: rw.standalone !== message ? rw.standalone : '', deep: rw.deep })
      + '\n\n' + knowledgeBlock(chunks.map((c) => ({ ...c, staff: c.source !== 'site' && staff })));
    const messages = [{ role: 'system', content: system }, ...history.map((m) => ({ role: m.role, content: m.content.slice(0, 2000) })), { role: 'user', content: message }];
    let res;
    try {
      const reasoning = rw.deep && s.reasoning !== 'none' ? s.deep_reasoning : s.reasoning;
      res = await provider.chat({ messages, maxTokens: (rw.deep ? Math.max(s.max_answer_tokens, 2400) : s.max_answer_tokens) + (reasoning === 'none' ? 0 : reasoning === 'high' ? 4000 : 1500), reasoning, temperature: 0.3 });
    } catch (e) { providerFail(e); }
    const a = parseAnswer(res.content);
    a.content = checkLinks(a.content);
    if (!a.content) {
      a.content = lang === 'en' ? 'Sorry, I could not answer that one. Our support team can help you right away.' : 'Xin lỗi, câu này mình chưa trả lời được. Bạn chat với nhân viên hỗ trợ để được giúp ngay nhé.';
      a.handoff = true;
    }
    const seen = new Set();
    const sources = a.used.map((i) => chunks[i - 1]).filter((c) => c && c.url && !seen.has(c.url) && seen.add(c.url))
      .slice(0, 4).map((c) => ({ title: c.title, url: c.url }));
    let convId = null;
    let msgId = null;
    let billed = 0;
    db.exec('BEGIN');
    try {
      if (kind === 'chat') {
        if (!conv) {
          const id = Number(P(`INSERT INTO ai_conversations (token, scope, path, lang, user_id, created_at, last_at) VALUES (?,?,?,?,?,?,?)`)
            .run(randomId(24), scope, path, lang, user?.id ?? null, t, t).lastInsertRowid);
          conv = P('SELECT * FROM ai_conversations WHERE id = ?').get(id);
        }
        convId = conv.id;
        P('INSERT INTO ai_messages (conversation_id, role, content, created_at) VALUES (?,?,?,?)').run(conv.id, 'user', message, t);
      }
      billed = record(kind, scope, convId, res, s.multiplier);
      if (rwCost) billed += record('rewrite', scope, convId, rwCost, s.multiplier);
      if (kind === 'chat') {
        msgId = Number(P(`INSERT INTO ai_messages (conversation_id, role, content, sources, followups, unanswered, input_tokens, cached_tokens, output_tokens, cost_usd, billed_usd, model, ms, created_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(conv.id, 'assistant', a.content, JSON.stringify(sources), JSON.stringify(a.followups), a.handoff || !sources.length ? 1 : 0, res.tokens.input, res.tokens.cached,
          res.tokens.output, res.cost, billed, res.model, res.ms, app.now()).lastInsertRowid);
        P(`UPDATE ai_conversations SET scope = ?, path = ?, lang = ?, user_id = COALESCE(user_id, ?), summary = CASE WHEN ? != '' THEN ? ELSE summary END,
          messages = messages + 2, cost_usd = cost_usd + ?, billed_usd = billed_usd + ?, last_at = ? WHERE id = ?`)
          .run(scope, path, lang, user?.id ?? null, a.summary, a.summary, res.cost, billed, app.now(), conv.id);
      }
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    return {
      conversation_id: conv?.token || null,
      message: { id: msgId, role: 'assistant', content: a.content, sources, followups: a.followups },
      handoff_suggested: a.handoff,
      ...(kind === 'test' ? { scope, chunks: chunks.map((c) => ({ title: c.title, heading: c.heading, url: c.url, source: c.source })), tokens: res.tokens, spent_usd: round(billed), ms: res.ms } : {}),
    };
  }

  // ---------------------------------------------------------------------------------------------- public
  route('GET', '/api/ai/config', async (ctx) => {
    const q = ctx.url.searchParams;
    const path = normPath(q.get('path') || '/');
    const lang = langOf(q.get('lang'), path);
    const scope = scopeOf(path, q.get('tab'));
    const s = settings();
    const r = role(scope, lang, s);
    const st = status(s);
    const allowed = scope !== 'admin' || isStaff(userOf(ctx));
    const enabled = allowed && r.enabled && (st === 'on' || st === 'budget_reached');
    const tr = enabled ? await localise(lang, [...UI_STRINGS, r.title, r.greeting, ...r.suggestions]) : {};
    const ui = {};
    for (const k of UI_STRINGS) if (tr[k]) ui[k] = tr[k];
    ctx.res.setHeader('Cache-Control', 'private, max-age=60');
    ok(ctx.res, {
      enabled, resting: st === 'budget_reached',
      name: s.name, avatar: AVATAR, scope, title: tr[r.title] || r.title, greeting: tr[r.greeting] || r.greeting,
      suggestions: r.suggestions.map((q) => tr[q] || q), handoff: true, lang, ui,
    });
  });

  route('POST', '/api/ai/chat', async (ctx) => {
    const b = await body(ctx, 16 * 1024);
    const message = str(b.message).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
    if (!message || message.length > 1500) throw new HttpError(422, 'validation_failed', { errors: { message: [message ? 'too_long' : 'required'] } });
    const user = userOf(ctx);
    limit(app, `ai:m:${ctx.ip}`, 8, MIN);
    limit(app, `ai:h:${ctx.ip}`, 80, HOUR);
    if (user) limit(app, `ai:u:${user.id}`, 200, DAY);
    const path = normPath(b.path || '/');
    const out = await respond({ message, path, title: b.title, lang: langOf(b.lang, path), context: cleanContext(b.context), user, token: str(b.conversation_id) });
    ok(ctx.res, out);
  });

  route('GET', '/api/ai/conversations/:token', (ctx) => {
    const conv = conversation(ctx.params.token);
    const user = userOf(ctx);
    if (!conv || conv.last_at < app.now() - CONV_TTL || (conv.user_id && conv.user_id !== user?.id)) return fail(ctx.res, 404, 'not_found');
    const msgs = P('SELECT * FROM ai_messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 40').all(conv.id).reverse();
    ok(ctx.res, { conversation_id: conv.token, scope: conv.scope, messages: msgs.map(shapeMsg) });
  });

  route('POST', '/api/ai/feedback', async (ctx) => {
    const b = await body(ctx, 8 * 1024);
    limit(app, `ai:f:${ctx.ip}`, 30, MIN);
    const conv = conversation(str(b.conversation_id));
    const id = int(b.message_id, 0);
    const vote = int(b.vote, 0);
    if (!conv || ![1, -1, 0].includes(vote)) throw new HttpError(422, 'validation_failed', { errors: { vote: ['invalid'] } });
    const m = P("SELECT id FROM ai_messages WHERE id = ? AND conversation_id = ? AND role = 'assistant'").get(id, conv.id);
    if (!m) return fail(ctx.res, 404, 'not_found');
    P('UPDATE ai_messages SET vote = ?, note = ? WHERE id = ?').run(vote || null, str(b.note).slice(0, 500) || null, id);
    ok(ctx.res, { vote: vote || null });
  });

  const template = (section, lang) => {
    const s = section.length > 60 ? section.slice(0, 57) + '…' : section;
    return lang !== 'vi'
      ? [`What does "${s}" mean?`, `Explain "${s}" in detail`, `A practical example of "${s}"?`]
      : [`Phần "${s}" nói gì?`, `Giải thích kỹ "${s}" giúp mình`, `Ví dụ thực tế về "${s}"?`];
  };
  route('GET', '/api/ai/suggest', async (ctx) => {
    const q = ctx.url.searchParams;
    const path = normPath(q.get('path') || '/');
    const lang = langOf(q.get('lang'), path);
    const scope = scopeOf(path, q.get('tab'));
    const section = str(q.get('section')).replace(/\s+/g, ' ').slice(0, 140);
    const s = settings();
    const done = (questions, cache = true) => {
      ctx.res.setHeader('Cache-Control', cache ? 'public, max-age=3600' : 'no-store');
      ok(ctx.res, { section, questions });
    };
    const base = role(scope, lang, s).suggestions.slice(0, 3);
    const trs = lang === 'vi' || lang === 'en' ? {} : translator.cached(lang, base);
    const defaults = base.map((q) => trs[q] || q);
    if (!section) return done(defaults);
    // the section of the page being read: from the index (vi / en .md twins, app pages), else straight from the built HTML
    // (the 26 other languages); either way only a real heading of a real page
    const doc = kb.pageDoc(path);
    const parts = doc ? kb.sectionChunks(doc, section) : [];
    const html = parts.length ? null : kb.pageHtmlSection(path, section);
    if (!parts.length && !html) return done(template(section, lang), false);
    const ref = doc ? doc.ref : html.url;
    const key = (parts[0]?.heading || html.heading).slice(0, 200);
    const cached = P('SELECT questions FROM ai_suggestions WHERE path = ? AND section = ? AND lang = ?').get(ref, key, lang);
    if (cached) { try { return done(JSON.parse(cached.questions)); } catch { /* regenerate */ } }
    if (status(s) !== 'on' || !app.limiter.hit(`ai:s:${ctx.ip}`, 30, MIN).allowed || !app.limiter.hit('ai:s:all', 600, HOUR).allowed) return done(template(section, lang), false);
    const k = `${ref}\u0001${key}\u0001${lang}`;
    if (!inflight.has(k)) {
      inflight.set(k, (async () => {
        const text = parts.length ? parts.map((c) => c.text).join('\n\n') : html.text;
        const res = await provider.chat({ messages: suggestPrompt({ lang, title: doc ? doc.title : html.title, section: key, text }), maxTokens: 200, reasoning: 'none', temperature: 0.5 });
        record('suggest', scope, null, res, s.multiplier);
        const qs = parseQuestions(res.content);
        if (qs.length >= 2) P('INSERT OR REPLACE INTO ai_suggestions (path, section, lang, questions, created_at) VALUES (?,?,?,?,?)').run(ref, key, lang, JSON.stringify(qs), app.now());
        return qs;
      })().finally(() => inflight.delete(k)));
    }
    let qs = [];
    try { qs = await inflight.get(k); } catch (e) { if (!(e instanceof ProviderError)) throw e; app.log.warn?.(`[ai] suggest: ${e.code}`); }
    return qs.length >= 2 ? done(qs) : done(template(section, lang), false);
  });

  // ---------------------------------------------------------------------------------------------- admin
  const READ = 'settings.read';
  const WRITE = 'settings.write';
  const log = (ctx, me, action, id, payload) => audit.log(me, action, { targetType: 'ai', targetId: id ?? null, payload, ip: ctx.ip });

  route('GET', '/api/admin/ai/overview', (ctx) => {
    requireAdmin(app, ctx, READ);
    const s = settings();
    const tot = totals();
    const t = app.now();
    const today = new Date(t + 7 * HOUR).toISOString().slice(0, 10);
    const from = t - 30 * DAY;
    const days = P(`SELECT ${VN_DAY('at')} AS date, SUM(kind IN ('chat','test')) AS questions, SUM(billed_usd) AS spent FROM ai_usage WHERE at >= ? GROUP BY date ORDER BY date`).all(from);
    const byDay = new Map(days.map((d) => [d.date, d]));
    const list = [];
    for (let i = 29; i >= 0; i--) {
      const date = new Date(t + 7 * HOUR - i * DAY).toISOString().slice(0, 10);
      const d = byDay.get(date);
      list.push({ date, questions: d?.questions || 0, spent_usd: round(d?.spent) });
    }
    const td = byDay.get(today);
    ok(ctx.res, {
      status: status(s), key_set: provider.ready, model: provider.model, name: s.name,
      budget_usd: s.budget_usd, spent_usd: round(tot.billed), remaining_usd: round(Math.max(0, s.budget_usd - tot.billed)),
      real_usd: round(tot.cost), multiplier: s.multiplier,
      questions_total: P("SELECT COUNT(*) n FROM ai_usage WHERE kind IN ('chat','test')").get().n,
      today: { questions: td?.questions || 0, spent_usd: round(td?.spent) },
      days: list,
      by_scope: P(`SELECT scope, SUM(kind IN ('chat','test')) AS questions, SUM(billed_usd) AS spent FROM ai_usage GROUP BY scope ORDER BY spent DESC`).all()
        .map((r) => ({ scope: r.scope, label: SCOPE_LABELS[r.scope] || r.scope, questions: r.questions, spent_usd: round(r.spent) })),
      kb: kb.stats(),
      suggestions_cached: P('SELECT COUNT(*) n FROM ai_suggestions').get().n,
      translations_cached: translator.count(),
      conversations: P('SELECT COUNT(*) n FROM ai_conversations').get().n,
      feedback: P('SELECT COALESCE(SUM(vote = 1), 0) AS up, COALESCE(SUM(vote = -1), 0) AS down FROM ai_messages').get(),
      unanswered: P("SELECT COUNT(*) n FROM ai_messages WHERE unanswered = 1 AND (note IS NULL OR note != 'Đã dạy lại')").get().n,
    });
  });

  route('GET', '/api/admin/ai/settings', (ctx) => {
    requireAdmin(app, ctx, READ);
    const s = settings();
    const scopes = {};
    for (const k of SCOPES) { const r = role(k, 'vi', s); scopes[k] = { label: SCOPE_LABELS[k], enabled: r.enabled, title: r.title, greeting: r.greeting, instructions: r.instructions, suggestions: r.suggestions }; }
    ok(ctx.res, { ...s, scopes, key_set: provider.ready });
  });

  route('PUT', '/api/admin/ai/settings', async (ctx) => {
    const me = requireAdmin(app, ctx, WRITE);
    const b = await body(ctx, 64 * 1024);
    const prev = app.settings.get(SETTING) || {};
    const next = { ...prev, scopes: { ...(prev.scopes || {}) } };
    const e = {};
    if ('enabled' in b) next.enabled = bool(b.enabled);
    if ('name' in b) { const v = str(b.name); if (!v || v.length > 40) e.name = ['invalid']; else next.name = v; }
    if ('budget_usd' in b) { const v = numOr(b.budget_usd, NaN); if (!(v >= 0 && v <= 100000)) e.budget_usd = ['invalid']; else next.budget_usd = Math.round(v * 100) / 100; }
    if ('multiplier' in b) { const v = numOr(b.multiplier, NaN); if (!(v >= 1 && v <= 10)) e.multiplier = ['invalid']; else next.multiplier = Math.round(v * 100) / 100; }
    if ('max_answer_tokens' in b) { const v = int(b.max_answer_tokens, NaN); if (!(v >= 200 && v <= 4000)) e.max_answer_tokens = ['invalid']; else next.max_answer_tokens = v; }
    if ('reasoning' in b) { if (!['none', 'low', 'high'].includes(b.reasoning)) e.reasoning = ['invalid']; else next.reasoning = b.reasoning; }
    if ('deep_reasoning' in b) { if (!['none', 'low', 'high'].includes(b.deep_reasoning)) e.deep_reasoning = ['invalid']; else next.deep_reasoning = b.deep_reasoning; }
    if ('rewrite' in b) next.rewrite = bool(b.rewrite);
    if (b.scopes && typeof b.scopes === 'object') {
      for (const [k, v] of Object.entries(b.scopes)) {
        if (!SCOPES.includes(k) || !v || typeof v !== 'object') { e[`scopes.${k}`] = ['invalid']; continue; }
        const o = { ...(next.scopes[k] || {}) };
        const d = SCOPE_DEFAULTS[k];
        if ('enabled' in v) o.enabled = bool(v.enabled);
        for (const [f, max] of [['title', 60], ['greeting', 400], ['instructions', 3000]]) {
          if (!(f in v)) continue;
          const t = String(v[f] ?? '').replace(/\r\n?/g, '\n').trim();
          if (t.length > max) e[`scopes.${k}.${f}`] = ['too_long'];
          else o[f] = t === (f === 'instructions' ? d.instructions : d.vi[f]) ? '' : t; // the default text is stored as "no override"
        }
        if ('suggestions' in v) {
          const list = (Array.isArray(v.suggestions) ? v.suggestions : String(v.suggestions || '').split('\n')).map(str).filter(Boolean);
          if (list.length > 4 || list.some((x) => x.length > 120)) e[`scopes.${k}.suggestions`] = ['invalid'];
          else o.suggestions = JSON.stringify(list) === JSON.stringify(d.vi.suggestions) ? [] : list;
        }
        next.scopes[k] = o;
      }
    }
    if (Object.keys(e).length) throw new HttpError(422, 'validation_failed', { errors: e });
    app.settings.set(SETTING, next, me.id);
    log(ctx, me, 'ai.settings', null, { keys: Object.keys(b), budget_usd: next.budget_usd, multiplier: next.multiplier, enabled: next.enabled });
    const s = settings();
    const scopes = {};
    for (const k of SCOPES) { const r = role(k, 'vi', s); scopes[k] = { label: SCOPE_LABELS[k], enabled: r.enabled, title: r.title, greeting: r.greeting, instructions: r.instructions, suggestions: r.suggestions }; }
    ok(ctx.res, { ...s, scopes, key_set: provider.ready }, 'updated');
  });

  route('GET', '/api/admin/ai/conversations', (ctx) => {
    requireAdmin(app, ctx, READ);
    const q = ctx.url.searchParams;
    const { page, perPage, offset } = pageParams(q, { perPage: 20, max: 100 });
    const where = [];
    const args = [];
    const scope = q.get('scope');
    if (scope && SCOPES.includes(scope)) { where.push('c.scope = ?'); args.push(scope); }
    const vote = q.get('vote');
    if (vote === 'unanswered') where.push('EXISTS (SELECT 1 FROM ai_messages v WHERE v.conversation_id = c.id AND v.unanswered = 1)');
    else if (vote === 'down' || vote === 'up') { where.push('EXISTS (SELECT 1 FROM ai_messages v WHERE v.conversation_id = c.id AND v.vote = ?)'); args.push(vote === 'up' ? 1 : -1); }
    const term = str(q.get('q')).slice(0, 100);
    if (term) { where.push("(EXISTS (SELECT 1 FROM ai_messages s WHERE s.conversation_id = c.id AND s.content LIKE ? ESCAPE '\\') OR c.summary LIKE ? ESCAPE '\\' OR c.path LIKE ? ESCAPE '\\')"); const like = `%${term.replace(/[\\%_]/g, (m) => '\\' + m)}%`; args.push(like, like, like); }
    const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = P(`SELECT COUNT(*) n FROM ai_conversations c ${w}`).get(...args).n;
    const rows = P(`SELECT c.*, u.name AS user_name, u.email AS user_email,
        (SELECT content FROM ai_messages f WHERE f.conversation_id = c.id AND f.role = 'user' ORDER BY f.id LIMIT 1) AS first_question,
        (SELECT COUNT(*) FROM ai_messages a WHERE a.conversation_id = c.id AND a.vote = 1) AS up,
        (SELECT COUNT(*) FROM ai_messages a WHERE a.conversation_id = c.id AND a.vote = -1) AS down,
        (SELECT COUNT(*) FROM ai_messages a WHERE a.conversation_id = c.id AND a.unanswered = 1) AS unanswered
      FROM ai_conversations c LEFT JOIN users u ON u.id = c.user_id ${w} ORDER BY c.last_at DESC LIMIT ? OFFSET ?`).all(...args, perPage, offset);
    ok(ctx.res, {
      items: rows.map((r) => ({ id: r.id, scope: r.scope, scope_label: SCOPE_LABELS[r.scope] || r.scope, path: r.path, lang: r.lang,
        user: r.user_id ? { id: r.user_id, name: r.user_name || '', email: r.user_email || '' } : null,
        first_question: (r.first_question || '').slice(0, 300), summary: r.summary, messages: r.messages, spent_usd: round(r.billed_usd),
        votes: { up: r.up, down: r.down }, unanswered: r.unanswered, created_at: iso(r.created_at), last_at: iso(r.last_at) })),
      meta: { page, per_page: perPage, total, last_page: Math.max(1, Math.ceil(total / perPage)) },
    });
  });

  route('GET', '/api/admin/ai/conversations/:id', (ctx) => {
    requireAdmin(app, ctx, READ);
    const c = P('SELECT c.*, u.name AS user_name, u.email AS user_email FROM ai_conversations c LEFT JOIN users u ON u.id = c.user_id WHERE c.id = ?').get(idParam(ctx));
    if (!c) return fail(ctx.res, 404, 'not_found');
    const msgs = P('SELECT * FROM ai_messages WHERE conversation_id = ? ORDER BY id').all(c.id);
    ok(ctx.res, {
      id: c.id, scope: c.scope, scope_label: SCOPE_LABELS[c.scope] || c.scope, path: c.path, lang: c.lang, summary: c.summary,
      user: c.user_id ? { id: c.user_id, name: c.user_name || '', email: c.user_email || '' } : null,
      spent_usd: round(c.billed_usd), created_at: iso(c.created_at), last_at: iso(c.last_at),
      messages: msgs.map((m) => ({ ...shapeMsg(m), note: m.note || null, unanswered: Boolean(m.unanswered), spent_usd: round(m.billed_usd),
        tokens: { input: m.input_tokens, cached: m.cached_tokens, output: m.output_tokens }, ms: m.ms, created_at: iso(m.created_at) })),
    });
  });

  // knowledge
  const docShape = (d, full = false) => {
    let scopes = ['all'];
    try { scopes = JSON.parse(d.scopes); } catch { /* default */ }
    return { id: d.id, source: d.source, title: d.title, url: d.url, lang: d.lang, audience: d.audience, scopes, enabled: Boolean(d.enabled),
      editable: d.source === 'manual', body: full ? d.body : d.body.slice(0, 300), created_at: iso(d.created_at), updated_at: iso(d.updated_at) };
  };
  function cleanEntry(b, prev = null) {
    const e = {};
    const has = (k) => k in b;
    const title = has('title') ? str(b.title) : prev?.title || '';
    const text = has('body') ? String(b.body ?? '').replace(/\r\n?/g, '\n').trim() : prev?.body || '';
    if (!title || title.length > 200) e.title = [title ? 'too_long' : 'required'];
    if (!text || text.length > 8000) e.body = [text ? 'too_long' : 'required'];
    const audience = has('audience') ? b.audience : prev?.audience || 'public';
    if (!['public', 'staff'].includes(audience)) e.audience = ['invalid'];
    let scopes = has('scopes') ? b.scopes : prev ? JSON.parse(prev.scopes) : ['all'];
    if (!Array.isArray(scopes) || !scopes.length) scopes = ['all'];
    if (scopes.some((x) => x !== 'all' && !SCOPES.includes(x))) e.scopes = ['invalid'];
    if (scopes.includes('all')) scopes = ['all'];
    const lang = has('lang') ? (b.lang === 'en' ? 'en' : 'vi') : prev?.lang || 'vi';
    if (Object.keys(e).length) throw new HttpError(422, 'validation_failed', { errors: e });
    return { title, body: text, audience, scopes, lang, enabled: has('enabled') ? bool(b.enabled) : prev ? Boolean(prev.enabled) : true };
  }
  const saveManual = (v, me, prev = null) => {
    const ref = prev?.ref || `m-${randomId(9)}`;
    const id = kb.upsert({ source: 'manual', ref, title: v.title, url: '', lang: v.lang, audience: v.audience, scopes: v.scopes,
      body: `${v.title}\n\n${v.body}`.slice(0, 8300), by: me.id });
    P('UPDATE ai_docs SET body = ?, enabled = ?, updated_by = ? WHERE id = ?').run(v.body, v.enabled ? 1 : 0, me.id, id);
    return id;
  };

  route('GET', '/api/admin/ai/knowledge', (ctx) => {
    requireAdmin(app, ctx, READ);
    const q = ctx.url.searchParams;
    const { page, perPage, offset } = pageParams(q, { perPage: 30, max: 100 });
    const where = [];
    const args = [];
    const src = q.get('source');
    if (src === 'manual') where.push("source = 'manual'");
    else if (src === 'site') where.push("source IN ('site','builtin','live')");
    const term = str(q.get('q')).slice(0, 100);
    if (term) { const like = `%${term.replace(/[\\%_]/g, (m) => '\\' + m)}%`; where.push("(title LIKE ? ESCAPE '\\' OR url LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\')"); args.push(like, like, like); }
    const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = P(`SELECT COUNT(*) n FROM ai_docs ${w}`).get(...args).n;
    const rows = P(`SELECT * FROM ai_docs ${w} ORDER BY (source = 'manual') DESC, updated_at DESC, id DESC LIMIT ? OFFSET ?`).all(...args, perPage, offset);
    ok(ctx.res, { items: rows.map((d) => docShape(d)), meta: { page, per_page: perPage, total, last_page: Math.max(1, Math.ceil(total / perPage)) }, stats: kb.stats() });
  });

  route('GET', '/api/admin/ai/knowledge/:id', (ctx) => {
    requireAdmin(app, ctx, READ);
    const d = P('SELECT * FROM ai_docs WHERE id = ?').get(idParam(ctx));
    if (!d) return fail(ctx.res, 404, 'not_found');
    ok(ctx.res, docShape(d, true));
  });

  route('POST', '/api/admin/ai/knowledge', async (ctx) => {
    const me = requireAdmin(app, ctx, WRITE);
    const v = cleanEntry(await body(ctx, 64 * 1024));
    const id = saveManual(v, me);
    log(ctx, me, 'ai.knowledge.create', id, { title: v.title, audience: v.audience, scopes: v.scopes });
    ok(ctx.res, docShape(P('SELECT * FROM ai_docs WHERE id = ?').get(id), true), 'created', 201);
  });

  route('PUT', '/api/admin/ai/knowledge/:id', async (ctx) => {
    const me = requireAdmin(app, ctx, WRITE);
    const d = P('SELECT * FROM ai_docs WHERE id = ?').get(idParam(ctx));
    if (!d) return fail(ctx.res, 404, 'not_found');
    const b = await body(ctx, 64 * 1024);
    if (d.source !== 'manual') { // site pages and built-in facts: on / off only
      if (typeof b.enabled !== 'boolean') throw new HttpError(422, 'validation_failed', { errors: { enabled: ['required'] } });
      P('UPDATE ai_docs SET enabled = ?, updated_by = ? WHERE id = ?').run(b.enabled ? 1 : 0, me.id, d.id);
      log(ctx, me, b.enabled ? 'ai.knowledge.on' : 'ai.knowledge.off', d.id, { ref: d.ref });
      return ok(ctx.res, docShape(P('SELECT * FROM ai_docs WHERE id = ?').get(d.id), true), 'updated');
    }
    const v = cleanEntry(b, d);
    saveManual(v, me, d);
    log(ctx, me, 'ai.knowledge.update', d.id, { title: v.title, audience: v.audience, scopes: v.scopes, enabled: v.enabled });
    ok(ctx.res, docShape(P('SELECT * FROM ai_docs WHERE id = ?').get(d.id), true), 'updated');
  });

  route('DELETE', '/api/admin/ai/knowledge/:id', (ctx) => {
    const me = requireAdmin(app, ctx, WRITE);
    const d = P('SELECT * FROM ai_docs WHERE id = ?').get(idParam(ctx));
    if (!d) return fail(ctx.res, 404, 'not_found');
    if (d.source !== 'manual') throw new HttpError(422, 'validation_failed', { errors: { source: ['not_manual'] } });
    kb.remove(d.id);
    log(ctx, me, 'ai.knowledge.delete', d.id, { title: d.title });
    ok(ctx.res, null, 'deleted');
  });

  route('POST', '/api/admin/ai/knowledge/from-message', async (ctx) => {
    const me = requireAdmin(app, ctx, WRITE);
    const b = await body(ctx, 64 * 1024);
    const m = P("SELECT m.*, c.scope, c.lang FROM ai_messages m JOIN ai_conversations c ON c.id = m.conversation_id WHERE m.id = ? AND m.role = 'assistant'").get(int(b.message_id, 0));
    if (!m) return fail(ctx.res, 404, 'not_found');
    const question = str(b.question).slice(0, 1500);
    const answer = String(b.answer ?? '').replace(/\r\n?/g, '\n').trim();
    if (!question || !answer || answer.length > 6000) throw new HttpError(422, 'validation_failed', { errors: { ...(!question ? { question: ['required'] } : {}), ...(!answer || answer.length > 6000 ? { answer: ['invalid'] } : {}) } });
    const v = { title: question.slice(0, 200), body: `Câu hỏi: ${question}\n\nCâu trả lời đúng (đội BackComTrader đã duyệt): ${answer}`, audience: m.scope === 'admin' ? 'staff' : 'public',
      scopes: ['all'], lang: m.lang === 'en' ? 'en' : 'vi', enabled: true };
    const id = saveManual(v, me);
    P('UPDATE ai_messages SET note = COALESCE(note, ?) WHERE id = ?').run('Đã dạy lại', m.id);
    log(ctx, me, 'ai.knowledge.teach', id, { message_id: m.id, title: v.title });
    ok(ctx.res, docShape(P('SELECT * FROM ai_docs WHERE id = ?').get(id), true), 'created', 201);
  });

  route('POST', '/api/admin/ai/reindex', async (ctx) => {
    const me = requireAdmin(app, ctx, WRITE);
    const r = await kb.syncSite({ force: true });
    log(ctx, me, 'ai.reindex', null, r);
    ok(ctx.res, r);
  });

  route('POST', '/api/admin/ai/test', async (ctx) => {
    const me = requireAdmin(app, ctx, WRITE);
    const b = await body(ctx, 16 * 1024);
    const message = str(b.message);
    if (!message || message.length > 1500) throw new HttpError(422, 'validation_failed', { errors: { message: ['invalid'] } });
    limit(app, `ai:t:${me.id}`, 20, MIN);
    const path = normPath(b.path || '/vi');
    ok(ctx.res, await respond({ message, path, title: str(b.title) || path, lang: langOf(b.lang, path), context: cleanContext(b.context), user: me, kind: 'test' }));
  });

  // ---------------------------------------------------------------------------------------------- live knowledge
  // what changes without a release: the announcements running now (promotions) and the indicator / Bot EA library
  // (partners-only guides stay out: only the public description, features and FAQ of those items)
  const fmtDate = (ms) => new Date(ms).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' });
  const jsonOr = (v, d) => { try { return JSON.parse(v); } catch { return d; } };
  function syncLive() {
    const keep = new Set();
    const put = (ref, lang, title, url, sections) => {
      const chunks = chunkSections(sections.filter((x) => x.text && x.text.trim()));
      if (!chunks.length) return;
      keep.add(ref);
      kb.upsert({ source: 'live', ref, title, url, lang, body: sections.map((x) => (x.heading ? `## ${x.heading}\n` : '') + x.text).join('\n\n'), chunks });
    };
    const t = app.now();
    try {
      for (const a of P('SELECT * FROM announcements WHERE active = 1 AND starts_at <= ? AND ends_at > ? ORDER BY priority DESC, id DESC LIMIT 20').all(t, t)) {
        put(`ann-${a.id}`, 'vi', `Khuyến mãi / thông báo đang chạy: ${a.title}`, a.cta_url && a.cta_url.startsWith('/') ? a.cta_url : '',
          [{ heading: '', text: `${a.title}. (Thông báo hiện trên web từ ${fmtDate(a.starts_at)} đến hết ${fmtDate(a.ends_at - 1)}; thời gian của chính chương trình nằm trong nội dung bên dưới.)${a.audience === 'users' ? ' Dành cho thành viên đã đăng nhập.' : ''}\n${a.body || ''}${a.cta_url ? `\nXem chi tiết: ${a.cta_url}` : ''}` }]);
      }
    } catch { /* no announcements table */ }
    try {
      for (const it of P("SELECT * FROM indicators WHERE visibility != 'hidden' ORDER BY sort_order, id").all()) {
        const partners = it.visibility === 'partners';
        for (const lang of ['vi', 'en']) {
          const c = jsonOr(lang === 'vi' ? it.content_vi : it.content_en, {});
          if (!c.summary && !c.about) continue;
          const vi = lang === 'vi';
          const name = (vi ? it.name : it.name_en) || it.name;
          const tags = jsonOr(it.tags, []);
          const sections = [
            { heading: '', text: `${name} (${it.platform}${tags.length ? ', ' + tags.join(', ') : ''}) — ${partners ? (vi ? 'chỉ dành cho đối tác BackComTrader (miễn phí khi đủ điều kiện)' : 'for BackComTrader partners only (free when eligible)') : (vi ? 'miễn phí' : 'free')}. ${c.summary || ''}` },
            { heading: vi ? 'Tính năng' : 'Features', text: (c.features || []).map((f) => `- ${f}`).join('\n') },
            { heading: vi ? 'Giới thiệu' : 'About', text: c.about || '' },
            ...(!partners ? [
              { heading: vi ? 'Cài đặt' : 'Install', text: (c.steps || []).map((s, i) => `${i + 1}. ${s.title}: ${s.body}`).join('\n') },
              { heading: vi ? 'Hướng dẫn' : 'Guide', text: String(c.guide || '').slice(0, 12000) },
            ] : []),
            { heading: vi ? 'Hỏi đáp' : 'FAQ', text: (c.faq || []).map((f) => `Hỏi: ${f.q}\nĐáp: ${f.a}`).join('\n\n') },
          ];
          put(`ind-${it.slug}-${lang}`, lang, name, `${vi ? '/vi' : ''}/app/chi-bao?i=${encodeURIComponent(it.slug)}`, sections);
        }
      }
    } catch { /* no indicators table */ }
    for (const r of P("SELECT id, ref FROM ai_docs WHERE source = 'live'").all()) if (!keep.has(r.ref)) kb.remove(r.id);
    return keep.size;
  }
  try { syncLive(); } catch (e) { app.log.warn?.('[ai] live knowledge:', e.message); }
  const liveTimer = setInterval(() => { try { syncLive(); } catch (e) { app.log.warn?.('[ai] live knowledge:', e.message); } }, 5 * MIN);
  liveTimer.unref?.();

  // ---------------------------------------------------------------------------------------------- site index
  // the live site is read a few seconds after start and again whenever a new release is switched in (checked every 10 min);
  // tests and the in-memory dev server index only when AI_SITE_DIR says where the pages are
  const auto = env.AI_INDEX !== 'off' && (app.config.dbPath !== ':memory:' || env.AI_SITE_DIR);
  if (auto && kb.siteDir) {
    const run = () => kb.syncSite().then((r) => { if (!r.skipped) app.log.info?.(`[ai] indexed ${r.site_pages} pages, ${r.chunks} chunks in ${r.ms} ms`); })
      .catch((e) => app.log.error?.('[ai] index failed:', e.message));
    setTimeout(run, 4000).unref?.();
    setInterval(run, 10 * MIN).unref?.();
  }

  app.ai = { provider, kb, settings, status, respond, syncLive };
}
