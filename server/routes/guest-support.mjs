import { DAY, MIN, idParam, iso, limit, str } from '../lib/api.mjs';
import { randomId, sha256 } from '../lib/crypto.mjs';
import { tx } from '../lib/db.mjs';
import { addCookie, HttpError, ok, serializeCookie } from '../lib/http.mjs';
import { appendSupportMessage, readSupportMessage, serveSupportAttachment, supportContents } from '../lib/support.mjs';

const base = '/api/support/guest';
const expiresIn = 30 * DAY;
const serviceEmail = 'guest-support@local.invalid';
const label = 'Guest visitor';

export function registerGuestSupportRoutes(route, app) {
  const { db, users } = app;
  const secure = app.config.secureCookies;
  const cookie = secure ? '__Host-bct_guest_support' : 'bct_guest_support';
  const P = sql => db.prepare(sql);
  const token = ctx => typeof ctx.cookies[cookie] === 'string' && /^[A-Za-z0-9_-]{43}$/.test(ctx.cookies[cookie]) ? ctx.cookies[cookie] : null;
  const session = ctx => {
    const raw = token(ctx);
    return raw ? P('SELECT id FROM support_guest_sessions WHERE token_hash=? AND expires_at>?').get(sha256(raw), app.now()) : null;
  };
  const requireGuest = ctx => {
    const g = session(ctx);
    if (!g) throw new HttpError(401, 'guest_session_required');
    return g;
  };
  const ticketOf = (guest, id) => {
    const ticket = P(`SELECT t.* FROM support_guest_tickets g JOIN tickets t ON t.id=g.ticket_id
      WHERE g.guest_id=? AND g.ticket_id=?`).get(guest.id, id);
    if (!ticket) throw new HttpError(404, 'not_found');
    return ticket;
  };
  const guestOwner = () => {
    const existing = users.byEmail(serviceEmail);
    if (existing) return existing.id;
    // One inert identity keeps guest conversations in the existing ticket and attachment model.
    const owner = users.create({ email: serviceEmail, name: 'Guest Support' });
    P("UPDATE users SET status='suspended', email_notifications=0, referral_code=NULL WHERE id=?").run(owner.id);
    return owner.id;
  };
  const shape = (t) => ({
    id: t.id, subject: t.subject, status: t.status, unread: Boolean(t.user_unread),
    updated_at: iso(t.updated_at), last_message: t.last_message ?? null,
  });
  const detail = t => ({
    ...shape(t),
    contents: supportContents(db, t.id, base + '/tickets').map(c => ({
      id: c.id, author: c.author === 'customer' ? 'you' : c.author,
      created_at: iso(c.created_at), content: c.content, attachments: c.attachments,
    })),
  });

  route('POST', base + '/session', (ctx) => {
    if (!session(ctx)) {
      limit(app, 'guest-support-session:' + ctx.ip, 10, 60 * MIN);
      const raw = randomId();
      const now = app.now();
      P('INSERT INTO support_guest_sessions(token_hash,created_at,expires_at) VALUES (?,?,?)').run(sha256(raw), now, now + expiresIn);
      addCookie(ctx.res, serializeCookie(cookie, raw, { secure, maxAge: expiresIn / 1000 }));
    }
    ok(ctx.res, { ready: true });
  });

  route('GET', base + '/tickets', ctx => {
    const g = requireGuest(ctx);
    const tickets = P(`SELECT t.*, (SELECT substr(c.content,1,180) FROM ticket_contents c
      WHERE c.ticket_id=t.id ORDER BY c.id DESC LIMIT 1) AS last_message
      FROM support_guest_tickets g JOIN tickets t ON t.id=g.ticket_id WHERE g.guest_id=?
      ORDER BY t.updated_at DESC, t.id DESC LIMIT 50`).all(g.id);
    ok(ctx.res, { tickets: tickets.map(shape), unread: tickets.filter(t => t.user_unread).length });
  });

  route('POST', base + '/tickets', async ctx => {
    const g = requireGuest(ctx);
    limit(app, 'guest-support-create-ip:' + ctx.ip, 8, DAY);
    limit(app, 'guest-support-create:' + g.id, 3, DAY);
    const message = await readSupportMessage(ctx);
    const subject = str(message.fields.subject);
    const name = str(message.fields.name).replace(/[\p{Cc}\p{Cf}]/gu, '').slice(0, 80);
    if (!subject || subject.length > 200) throw new HttpError(422, 'validation_failed', { errors: { subject: ['invalid'] } });
    const now = app.now();
    const id = tx(db, () => {
      const ownerId = guestOwner();
      const created = P("INSERT INTO tickets(user_id,subject,category,status,created_at,updated_at) VALUES (?,?,'general','open',?,?)")
        .run(ownerId, subject, now, now).lastInsertRowid;
      P('INSERT INTO support_guest_tickets(ticket_id,guest_id,display_name) VALUES (?,?,?)').run(created, g.id, name || label);
      appendSupportMessage(db, created, 'customer', null, now, message);
      return Number(created);
    });
    ok(ctx.res, detail(ticketOf(g, id)), 'created', 201);
  });

  route('GET', base + '/tickets/:id', ctx => {
    const row = ticketOf(requireGuest(ctx), idParam(ctx));
    if (row.user_unread) P('UPDATE tickets SET user_unread=0 WHERE id=?').run(row.id);
    ok(ctx.res, detail(row));
  });

  route('POST', base + '/tickets/:id/contents', async ctx => {
    const g = requireGuest(ctx);
    const row = ticketOf(g, idParam(ctx));
    limit(app, 'guest-support-reply-ip:' + ctx.ip, 60, 60 * MIN);
    limit(app, 'guest-support-reply:' + g.id, 24, 60 * MIN);
    const message = await readSupportMessage(ctx);
    const now = app.now();
    tx(db, () => {
      appendSupportMessage(db, row.id, 'customer', null, now, message);
      P("UPDATE tickets SET status='open', updated_at=? WHERE id=?").run(now, row.id);
    });
    ok(ctx.res, detail(ticketOf(g, row.id)), 'replied', 201);
  });

  route('GET', base + '/tickets/:id/attachments/:fileId', ctx => {
    const row = ticketOf(requireGuest(ctx), idParam(ctx));
    serveSupportAttachment(ctx, db, row.id);
  });
}
