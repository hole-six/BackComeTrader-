// POST /api/consult: the source site's consult / rebate-signup / partner form endpoint (contract: src/api/home-static.md).
// Same request and response shapes as the source; the lead is stored in SQLite and e-mailed to ADMIN_EMAILS.
import { fail, sendJson, readJson } from '../lib/http.mjs';
import { URL_RE, EMAIL_RE } from '../lib/users.mjs';
import { fmtTime } from '../mail/templates.mjs';
import { isLang } from '../lib/langs.mjs';

export const MIN_FILL_MS = 1500;
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 10 * 60 * 1000;

export const INVALID_MESSAGE = {
  vi: 'Thông tin đăng ký chưa hợp lệ.',
  en: 'Registration details are invalid.',
  ko: '등록 정보가 올바르지 않습니다.',
};
const OK_MESSAGE = { vi: 'Đăng ký thành công.', en: 'Registration received.', ko: '등록이 완료되었습니다.' };
// languages without their own message (every registry language except vi / en / ko) fall back to English
const okMessage = (l) => OK_MESSAGE[l] || OK_MESSAGE.en;
const invalidMessage = (l) => INVALID_MESSAGE[l] || INVALID_MESSAGE.en;
// App service request forms (src/pages/app/vps.mjs, trade-quy.mjs): their own source value and a free-text request
// summary (plan, broker, experience, account size, the customer's note) stored in the lead's note column.
export const SOURCES = ['popup', 'page', 'vps', 'trade-quy'];
const SOURCE_LABEL = { vps: 'Thuê VPS', 'trade-quy': 'Trade quỹ' };
export const NOTE_MAX = 1000;

/** Server-side validation (mirrors the client's validateConsult). Returns {field: ['invalid'|'too_fast']}. */
export function validateConsult(v) {
  const errors = {};
  const digits = v.phone.replace(/\D/g, '');
  const tg = v.telegram.replace(/^(https?:\/\/)?(t\.me|telegram\.me)\//i, '');
  if (v.name.length > 80 || URL_RE.test(v.name)) errors.name = ['invalid'];
  if (v.email.length > 191 || !EMAIL_RE.test(v.email)) errors.email = ['invalid'];
  if (!/^\+?[0-9 ().-]+$/.test(v.phone) || digits.length < 6 || digits.length > 15 || v.phone.length > 32) errors.phone = ['invalid'];
  if (tg && (tg.length > 64 || URL_RE.test(tg))) errors.telegram = ['invalid'];
  if (!Number.isFinite(v.fillMs) || v.fillMs < MIN_FILL_MS) errors.fillMs = ['too_fast'];
  return errors;
}

export function registerConsultRoutes(route, app) {
  const { db, mailer, limiter, config, log } = app;
  const insert = db.prepare(`INSERT INTO consult_leads (name, email, phone, telegram, exchange, locale, source, page, note, fill_ms, ip, user_agent, created_at)
                             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);

  route('POST', '/api/consult', async (ctx) => {
    const rl = limiter.hit(`consult:${ctx.ip}`, RATE_LIMIT, RATE_WINDOW_MS);
    if (!rl.allowed) return fail(ctx.res, 429, 'tooMany', null, null, { 'Retry-After': String(rl.retryAfter) });

    const b = await readJson(ctx.req); // malformed JSON -> 400 badJson (HttpError)
    if (!b || typeof b !== 'object' || Array.isArray(b) || !Object.keys(b).length) return fail(ctx.res, 400, 'badBody');
    const s = (k) => (typeof b[k] === 'string' ? b[k].trim() : '');
    const v = {
      name: s('name'), email: s('email'), phone: s('phone'), telegram: s('telegram'),
      exchange: s('exchange').slice(0, 64), website: s('website'),
      locale: isLang(b.locale) ? b.locale : 'vi',
      source: SOURCES.includes(b.source) ? b.source : 'page',
      page: s('page').slice(0, 300),
      note: s('note').slice(0, NOTE_MAX),
      fillMs: typeof b.fillMs === 'number' ? b.fillMs : Number(b.fillMs),
    };
    if (!v.name || !v.email || !v.phone) return fail(ctx.res, 400, 'badBody');

    // Honeypot: answer like a success, store nothing.
    if (v.website) return sendJson(ctx.res, 200, { success: true, message: okMessage(v.locale), data: null });

    const errors = validateConsult(v);
    if (Object.keys(errors).length) return fail(ctx.res, 422, invalidMessage(v.locale), errors);

    const t = app.now();
    const r = insert.run(v.name, v.email, v.phone, v.telegram || null, v.exchange || null, v.locale, v.source, v.page || null, v.note || null,
      Math.round(v.fillMs), ctx.ip, String(ctx.ua || '').slice(0, 300), t);
    const id = Number(r.lastInsertRowid);
    const tag = SOURCE_LABEL[v.source] ? `[${SOURCE_LABEL[v.source]}] ` : '';
    app.notifier?.admin(`${tag}Lead tư vấn mới #${id}: ${v.name} · ${v.phone}${v.exchange ? ' · ' + v.exchange : ''}${v.telegram ? ' · TG ' + v.telegram : ''} (${v.source === 'popup' ? 'popup' : v.page || 'form'})${v.note ? '\n' + v.note.slice(0, 400) : ''}`);
    if (config.adminEmails.length && mailer.configured) {
      for (const to of config.adminEmails) {
        mailer.trySend('consult-lead', {
          to, locale: 'vi', replyTo: v.email,
          data: { ...v, id, ip: ctx.ip, time: fmtTime(t, 'vi') },
        });
      }
    } else {
      log.warn?.(`[consult] lead #${id} stored; not e-mailed (${mailer.configured ? 'ADMIN_EMAILS is empty' : 'mail not configured'})`);
    }
    sendJson(ctx.res, 201, { success: true, message: okMessage(v.locale), data: null });
  });
}
