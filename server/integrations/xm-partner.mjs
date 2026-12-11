// XM Partners "Trader Verification API" (XM's PDF "API Information", 2026-12-09): is one trading account under our
// affiliate account?
//   GET https://mypartners.xm.com/api/traders/{loginId}   Authorization: Bearer <token>
//   200 {campaignID, serverName, loginID, archived, validated, campaignName, accountType, activationDate, signupDate}
//   400 bad parameters · 401 "affiliate not authorized to view requested information" · 404 not found
// The owner has two XM affiliate accounts, each with its own token (XM sends a token in two halves; token = part1 + part2):
//   XM_API_TOKEN_CLIENT  the customer program (link affs.click/oetd7, code BACKCOMTRADER)
//   XM_API_TOKEN_IB      the IB-recruitment program (PipAffiliates link)
// Written by server/xm-api-setup.mjs into /etc/backcomtrader/api.env (mode 600). Nothing is called without a token.
// A 401 is never read as "not ours": it can also mean a wrong token, so it is a failed check that a person looks at.

export const XM_API_BASE = 'https://mypartners.xm.com';
export const PROGRAMS = Object.freeze(['client', 'ib']); // asked in this order
export const LOGIN_RE = /^\d{4,12}$/;
const TOKEN_RE = /^[A-Za-z0-9+/=_-]{16,512}$/;

/** A token half as pasted: spaces removed, a sentence's closing full stop dropped (never part of a base64 token). */
export function cleanPart(v) { return String(v ?? '').replace(/\s+/g, '').replace(/\.+$/, ''); }
export const validToken = (t) => TOKEN_RE.test(String(t || ''));

/**
 * The token half inside a whole pasted chat message ("Token Part1: abc…", "Please find the second part … abc= Note …"):
 * the longest run of token characters that has a digit or + / = in it (plain words have none). null when there is none.
 */
export function extractPart(text) {
  const pieces = String(text ?? '').split(/\s+/).map((w) => w.replace(/^[:("'[]+|[.,;:)"'\]]+$/g, ''));
  const runs = pieces.filter((w) => /^[A-Za-z0-9+/=_-]{12,}$/.test(w) && /[0-9+/=]/.test(w));
  return runs.sort((a, b) => b.length - a.length)[0] || null;
}

export class XmError extends Error {
  constructor(message, { status = null, code = null } = {}) { super(message); this.status = status; this.code = code; }
}

export function scrubXm(text, secrets = []) {
  let t = String(text ?? '');
  for (const s of secrets) if (s && String(s).length >= 8) t = t.split(String(s)).join('<redacted>');
  return t.replace(/Bearer\s+\S+/gi, 'Bearer <redacted>');
}

export function createXmClient({ env = {}, fetchImpl = globalThis.fetch, log = console, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), base = XM_API_BASE } = {}) {
  const tokens = {};
  for (const p of PROGRAMS) {
    const t = String(env[`XM_API_TOKEN_${p.toUpperCase()}`] || '').trim();
    if (!t) continue;
    if (validToken(t)) tokens[p] = t;
    else log.warn?.(`[xm] XM_API_TOKEN_${p.toUpperCase()} is not a token (ignored)`);
  }
  const secrets = Object.values(tokens);
  const stats = { requests: 0 };

  /** One program's answer for one login: {status, found, info} (throws only for network or server trouble). */
  async function lookup(program, login, attempt = 0) {
    const token = tokens[program];
    if (!token) throw new XmError('xm_not_configured', { code: 'not_configured' });
    stats.requests++;
    let r;
    try {
      r = await fetchImpl(`${base}/api/traders/${encodeURIComponent(String(login))}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(20_000),
      });
    } catch (e) {
      if (attempt < 2) { await sleep(1000 * 2 ** attempt); return lookup(program, login, attempt + 1); }
      throw new XmError(`XM API unreachable (${scrubXm(e.message, secrets)})`, { code: 'network' });
    }
    if ((r.status === 429 || r.status >= 500) && attempt < 2) { await sleep(2000 * 2 ** attempt); return lookup(program, login, attempt + 1); }
    const raw = await r.text();
    if (r.status === 404) return { status: 404, found: false };
    if (r.status === 200) {
      let j;
      try { j = JSON.parse(raw); } catch { throw new XmError('XM API HTTP 200: response is not JSON', { status: 200, code: 'bad_response' }); }
      const row = Array.isArray(j) ? j[0] : j?.data && typeof j.data === 'object' ? (Array.isArray(j.data) ? j.data[0] : j.data) : j;
      if (!row || typeof row !== 'object') throw new XmError('XM returned no trader record', { status: 200, code: 'bad_response' });
      const pick = (...k) => { for (const x of k) if (row[x] !== undefined && row[x] !== null && row[x] !== '') return row[x]; return null; };
      const returnedLogin = String(pick('loginID', 'loginId', 'login') ?? '').trim();
      if (!/^\d+$/.test(returnedLogin) || returnedLogin.replace(/^0+(?=\d)/, '') !== String(login).replace(/^0+(?=\d)/, '')) {
        throw new XmError('XM returned a different trader ID', { status: 200, code: 'bad_response' });
      }
      return {
        status: 200, found: true,
        info: {
          login: returnedLogin, server: pick('serverName'), campaign: pick('campaignName'), campaign_id: pick('campaignID', 'campaignId'),
          account_type: pick('accountType'), validated: pick('validated'), archived: pick('archived'),
          signup_date: pick('signupDate') ? String(pick('signupDate')).slice(0, 10) : null, activation_date: pick('activationDate') ? String(pick('activationDate')).slice(0, 10) : null,
        },
      };
    }
    return { status: r.status, found: false, error: r.status === 401 ? 'unauthorized' : r.status === 400 ? 'bad_request' : `http_${r.status}` };
  }

  return {
    configured: secrets.length > 0,
    programs: PROGRAMS.filter((p) => tokens[p]),
    secrets, stats, lookup,

    /**
     * Is this trading account ours? The customer program first, then the IB program.
     * {found: true, program, info} · {found: false} (every configured program said 404) · {error} otherwise.
     */
    async check(login) {
      const id = String(login || '').trim();
      if (!LOGIN_RE.test(id)) return { error: 'invalid_login' };
      const answers = {};
      for (const p of PROGRAMS.filter((x) => tokens[x])) {
        let a;
        try { a = await lookup(p, id); } catch (e) { a = { error: e.code || 'network', message: e.message }; }
        answers[p] = a.status ?? a.error;
        if (a.found) return { found: true, program: p, info: a.info, login: id, answers };
        if (a.error && !a.status) answers[p] = a.error;
      }
      const all404 = Object.values(answers).length && Object.values(answers).every((s) => s === 404);
      return all404 ? { found: false, login: id, answers } : { error: Object.values(answers).includes(401) ? 'unauthorized' : 'check_failed', login: id, answers };
    },
  };
}

/** Pick part1 for each part2 by asking XM (setup): a token XM rejects with 401 on a probe login is the wrong pairing. */
export async function pairTokens({ parts, probe = '1', fetchImpl, sleep }) {
  const { client1, client2, ib1, ib2 } = parts;
  const try1 = async (client, ib) => {
    const c = createXmClient({ env: { XM_API_TOKEN_CLIENT: client, XM_API_TOKEN_IB: ib }, fetchImpl, log: { warn() {} }, sleep });
    const res = {};
    for (const p of c.programs) { try { res[p] = (await c.lookup(p, probe)).status; } catch (e) { res[p] = e.code || 'network'; } }
    return res;
  };
  const asGiven = { client: client1 + client2, ib: ib1 + ib2 };
  const swapped = { client: ib1 + client2, ib: client1 + ib2 };
  const ok = (s) => s === 200 || s === 404;
  const a = await try1(asGiven.client, asGiven.ib);
  if (ok(a.client) && ok(a.ib)) return { tokens: asGiven, statuses: a, pairing: 'as_given' };
  if (client1 !== ib1) {
    const b = await try1(swapped.client, swapped.ib);
    if (ok(b.client) && ok(b.ib)) return { tokens: swapped, statuses: b, pairing: 'swapped' };
    return { tokens: asGiven, statuses: a, swappedStatuses: b, pairing: 'unconfirmed' };
  }
  return { tokens: asGiven, statuses: a, pairing: 'unconfirmed' };
}

/** Stored check per forex link (table xm_api_checks) + what the admin queue and the customer page show. */
export class XmCheck {
  constructor(app, { client = null } = {}) {
    this.app = app;
    this.db = app.db;
    this.client = client || createXmClient({ env: app.config.env || {}, fetchImpl: app.fetchImpl, log: app.log });
    this.db.exec(`CREATE TABLE IF NOT EXISTS xm_api_checks (
      link_id INTEGER PRIMARY KEY REFERENCES user_forex_exchanges(id) ON DELETE CASCADE, result TEXT NOT NULL, checked_at INTEGER NOT NULL)`);
  }

  get configured() { return Boolean(this.client?.configured); }

  link(id) {
    return this.db.prepare(`SELECT f.*, e.slug AS ex_slug FROM user_forex_exchanges f JOIN exchanges e ON e.id = f.exchange_id WHERE f.id = ?`).get(id) || null;
  }

  /** The trading account to ask about: the one the admin typed, else the recorded account, else a numeric uid. */
  loginOf(link, typed = '') {
    for (const v of [typed, link?.account_number, link?.uid]) if (LOGIN_RE.test(String(v || '').trim())) return String(v).trim();
    return null;
  }

  checkFor(linkId) {
    const r = this.db.prepare('SELECT result FROM xm_api_checks WHERE link_id = ?').get(linkId);
    try { return r ? JSON.parse(r.result) : null; } catch { return null; }
  }

  checksFor(ids) {
    const out = new Map();
    const list = [...new Set(ids.map(Number).filter(Number.isInteger))].slice(0, 500);
    if (!list.length) return out;
    for (const r of this.db.prepare(`SELECT link_id, result FROM xm_api_checks WHERE link_id IN (${list.map(() => '?').join(',')})`).all(...list)) {
      try { out.set(r.link_id, JSON.parse(r.result)); } catch { /* skip */ }
    }
    return out;
  }

  async verifyLink(id, typed = '') {
    if (!this.configured) return null;
    const link = this.link(id);
    if (!link || link.ex_slug !== 'xm') return null;
    const login = this.loginOf(link, typed);
    const result = login ? await this.client.check(login) : { error: 'no_account' };
    if (result.message) delete result.message;
    this.db.prepare(`INSERT OR REPLACE INTO xm_api_checks (link_id, result, checked_at)
      SELECT id, ?, ? FROM user_forex_exchanges WHERE id = ? AND uid = ? AND account_number IS ?`)
      .run(JSON.stringify(result), this.app.now(), id, link.uid, link.account_number);
    return result;
  }

  verifyLinkSoon(id) {
    if (!this.configured) return;
    setTimeout(() => this.verifyLink(id).catch((e) => this.app.log?.warn?.(`[xm] check ${id}: ${scrubXm(e.message, this.client.secrets)}`)), 0).unref?.();
  }

  /** Why an XM link cannot be approved, or null after an affirmative trader check. */
  async approvalProblem(linkId, typed = '') {
    if (!this.configured) return null;
    const link = this.link(linkId);
    const login = this.loginOf(link, typed);
    if (!login || (typed && !LOGIN_RE.test(typed))) return 'xm_client_id_required';
    let c = this.checkFor(linkId);
    if (!c || c.error || c.login !== login) c = await this.verifyLink(linkId, typed);
    if (!c || c.error) return 'xm_check_failed';
    if (!c.found) return 'xm_not_our_client';
    return null;
  }

  /** For the customer's own account page. */
  customerState(link) {
    if (!this.configured || !link || link.ex_slug !== 'xm' || link.status !== 'pending') return null;
    const c = this.checkFor(link.id);
    if (!c) return 'checking';
    if (c.error === 'no_account') return 'client_id_required';
    if (c.login !== this.loginOf(link)) return 'checking';
    if (c.error) return 'check_failed';
    return c.found ? 'found' : 'not_found';
  }
}
