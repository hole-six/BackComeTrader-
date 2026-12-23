// AI assistant: every site language (owner 2026-12-23: "buộc phải trả lời đa ngôn ngữ"). Answers follow the language the
// person writes in (else the page language). The widget's own words, the greeting, the role title and the suggestions exist
// in vi / en; for the other 26 registry languages they are translated by the model ONCE and cached (table ai_i18n). Only
// these fixed texts are ever translated (no free text from the browser), so the cache stays small and cannot be abused.
import { createHash } from 'node:crypto';
import { LANGS, matchLang } from '../langs.mjs';

/** English words of the widget (assets/js/ai-chat.js looks each one up by its English text; {name} / {n} stay as is). */
export const UI_STRINGS = Object.freeze([
  'Hide tip', 'Ask {name}', 'Ask {name}, AI assistant', 'AI assistant', 'Any question? Ask me 👋', 'Ask {name}: ',
  'Open the AI assistant', 'Close assistant', 'Conversation with the assistant', 'Suggested questions', 'Type your question…',
  'Your question', 'Send', 'Talk to a person', 'Lisa is an AI assistant and can be wrong. Not investment advice.', 'Sources',
  'Follow-up questions', 'Helpful answer', 'Not helpful', 'Lisa is typing…', 'Thanks, the team will review this answer.',
  'Try again', 'You are asking a bit fast, please wait {n} s.', 'You can ask again now.',
  'The assistant is taking a short break. Please message our support team, they will reply soon.',
  'That question could not be sent, please try a shorter one.', 'Connection lost. Check your network and try again.',
  'Lisa could not answer right now.',
]);

/** Registry code of a language tag or path prefix ('pt-BR' -> pt, 'zh-TW' -> tw); '' when unknown. */
export const langCode = (v) => matchLang(v);

/** "Tiếng Việt", "English", "한국어 (ko)" … for prompts. */
export function langName(code) {
  if (code === 'vi') return 'tiếng Việt';
  if (code === 'en') return 'English';
  const l = LANGS[code];
  return l ? `${l.name} (${code})` : 'tiếng Việt';
}

const key = (s) => createHash('sha1').update(s).digest('hex').slice(0, 20);

export class Translator {
  constructor({ db, now = Date.now, chat, record, log = console }) {
    this.db = db;
    this.now = now;
    this.chat = chat; // (messages, opts) => provider result
    this.record = record; // (result) => void, books the cost
    this.log = log;
    this.pending = new Map();
    db.exec(`CREATE TABLE IF NOT EXISTS ai_i18n (
      lang TEXT NOT NULL, k TEXT NOT NULL, src TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL,
      PRIMARY KEY (lang, k));`);
    this.get = db.prepare('SELECT k, text FROM ai_i18n WHERE lang = ?');
    this.put = db.prepare('INSERT OR REPLACE INTO ai_i18n (lang, k, src, text, created_at) VALUES (?,?,?,?,?)');
  }

  /** Cached translations of `texts` (English) into `lang`: { [english]: translated } for the ones already done. */
  cached(lang, texts) {
    const have = new Map(this.get.all(lang).map((r) => [r.k, r.text]));
    const out = {};
    for (const t of texts) { const v = have.get(key(t)); if (v) out[t] = v; }
    return out;
  }

  /**
   * Translate the missing ones (one model call per language and batch, shared by concurrent callers), then return all
   * that are known. Never throws: on failure the caller keeps English.
   */
  async ensure(lang, texts) {
    if (!LANGS[lang] || lang === 'en' || lang === 'vi') return {};
    const have = this.cached(lang, texts);
    const missing = texts.filter((t) => !have[t]);
    if (!missing.length) return have;
    const id = lang + '\u0001' + key(missing.join('\u0002'));
    if (!this.pending.has(id)) {
      this.pending.set(id, (async () => {
        const res = await this.chat([
          { role: 'system', content: `Translate each line of the JSON array from English into ${langName(lang)} for the chat widget of BackComTrader, a trading rebate website. Keep {name}, {n}, emoji, "Lisa", "BackComTrader", "Exness", "XM", "Vantage", "MT4", "MT5", "Bot EA" unchanged. Natural, short, friendly UI wording. Never use the word "forex" (say CFD). Reply with ONLY a JSON array of the translations, same order, same length.` },
          { role: 'user', content: JSON.stringify(missing) },
        ], { maxTokens: 3000, reasoning: 'none', temperature: 0 });
        this.record(res);
        const m = /\[[\s\S]*\]/.exec(res.content || '');
        const arr = m ? JSON.parse(m[0]) : null;
        if (!Array.isArray(arr) || arr.length !== missing.length) throw new Error('bad translation shape');
        const t = this.now();
        missing.forEach((src, i) => { const v = String(arr[i] ?? '').trim(); if (v && v.length < src.length * 4 + 40) this.put.run(lang, key(src), src, v, t); });
      })().finally(() => this.pending.delete(id)));
    }
    try { await this.pending.get(id); } catch (e) { this.log.warn?.(`[ai] translate ${lang}: ${e.message}`); }
    return this.cached(lang, texts);
  }

  count() { return this.db.prepare('SELECT COUNT(*) n FROM ai_i18n').get().n; }
}
