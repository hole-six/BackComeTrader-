// Test harness: app on an ephemeral port with an in-memory DB, a fake SMTP transport, a controllable clock,
// a mock Google token endpoint + JWKS (real RS256 signatures) and a cookie-jar HTTP client.
import { createServer } from 'node:http';
import { generateKeyPairSync, createSign, createHash } from 'node:crypto';
import { buildConfig } from '../lib/config.mjs';
import { createApp } from '../app.mjs';

export const ORIGIN = 'https://backcomtrader.vn';
export const CLIENT_ID = 'test-client.apps.googleusercontent.com';
export const quietLog = { log() {}, info() {}, warn() {}, error() {} };

const b64u = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');

export function makeKeys(kid = 'k1') {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' };
  return { kid, privateKey, jwk };
}

export function signJwt(claims, { privateKey, kid }, header = {}) {
  const h = b64u({ alg: 'RS256', typ: 'JWT', kid, ...header });
  const p = b64u(claims);
  const s = createSign('RSA-SHA256').update(`${h}.${p}`).sign(privateKey).toString('base64url');
  return `${h}.${p}.${s}`;
}

/** Mock Google: POST /token (checks client, redirect_uri and PKCE) and GET /jwks. */
export async function startMockGoogle() {
  const keys = makeKeys('k1');
  const codes = new Map();
  const stats = { token: 0, jwks: 0 };
  const srv = createServer(async (req, res) => {
    if (req.url === '/jwks') {
      stats.jwks++;
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' });
      return res.end(JSON.stringify({ keys: [keys.jwk] }));
    }
    if (req.url === '/token' && req.method === 'POST') {
      stats.token++;
      let body = '';
      for await (const c of req) body += c;
      const p = new URLSearchParams(body);
      const entry = codes.get(p.get('code'));
      const bad = (error) => { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error })); };
      if (!entry) return bad('invalid_grant');
      codes.delete(p.get('code'));
      if (p.get('grant_type') !== 'authorization_code' || p.get('client_id') !== CLIENT_ID || p.get('client_secret') !== 'test-secret') return bad('invalid_client');
      if (p.get('redirect_uri') !== ORIGIN + '/api/auth/google/callback') return bad('redirect_uri_mismatch');
      const challenge = createHash('sha256').update(p.get('code_verifier') || '').digest('base64url');
      if (challenge !== entry.challenge) return bad('invalid_grant');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ access_token: 'at', token_type: 'Bearer', expires_in: 3599, id_token: entry.idToken }));
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  return {
    base, keys, stats,
    /** Register an authorization code that will yield `idToken`. */
    issueCode({ challenge, idToken }) {
      const code = 'code-' + Math.random().toString(36).slice(2);
      codes.set(code, { challenge, idToken });
      return code;
    },
    close: () => new Promise((r) => srv.close(r)),
  };
}

export function fakeTransport() {
  const t = {
    sent: [],
    failNext: 0,
    failWith: null,
    async sendMail(msg) {
      if (t.failNext > 0) {
        t.failNext--;
        const e = new Error(t.failWith?.message || 'temporary failure');
        if (t.failWith?.responseCode) e.responseCode = t.failWith.responseCode;
        throw e;
      }
      t.sent.push(msg);
      return { messageId: `<m${t.sent.length}@test>` };
    },
  };
  return t;
}

/** Minimal cookie jar client over fetch (no automatic redirects). */
export class Client {
  constructor(base, origin = ORIGIN) {
    this.base = base;
    this.origin = origin;
    this.jar = new Map();
  }
  cookieHeader() {
    return [...this.jar].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('; ');
  }
  async req(method, path, { json, body, headers = {}, origin = true, ua = 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36' } = {}) {
    const h = { 'User-Agent': ua, ...headers };
    if (this.jar.size) h.Cookie = this.cookieHeader();
    if (json !== undefined) { h['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
    if (origin && method !== 'GET' && !('Origin' in headers)) h.Origin = this.origin;
    const res = await fetch(this.base + path, { method, headers: h, body, redirect: 'manual' });
    const setCookies = res.headers.getSetCookie();
    for (const c of setCookies) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      const name = pair.slice(0, i);
      const value = decodeURIComponent(pair.slice(i + 1));
      if (/Max-Age=0\b/i.test(c)) this.jar.delete(name); else this.jar.set(name, value);
    }
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, headers: res.headers, body: data, text, setCookies, location: res.headers.get('location') };
  }
  get(path, o) { return this.req('GET', path, o); }
  post(path, json, o = {}) { return this.req('POST', path, { json, ...o }); }
}

/** Start an app instance. Returns helpers for clock, mail and Google. */
export async function startApp({ env = {}, google = true, smtp = true } = {}) {
  const clock = { t: Date.UTC(2026, 11, 1, 3, 0, 0) };
  const now = () => clock.t;
  const g = google ? await startMockGoogle() : null;
  const transport = smtp ? fakeTransport() : null;
  const config = buildConfig({
    APP_ORIGIN: ORIGIN,
    SESSION_SECRET: 'test-secret-'.padEnd(64, 'x'),
    DB_PATH: ':memory:',
    ADMIN_EMAILS: 'admin@example.com, boss@example.com',
    WITHDRAWALS_ENABLED: '1', // production keeps withdrawals locked (routes/user.mjs); the withdrawal suites run with them open
    ...(google ? {
      GOOGLE_CLIENT_ID: CLIENT_ID, GOOGLE_CLIENT_SECRET: 'test-secret',
      GOOGLE_TOKEN_URL: g.base + '/token', GOOGLE_JWKS_URL: g.base + '/jwks',
    } : {}),
    ...env,
  });
  // Google's token endpoint keeps real time: the mock signs ID tokens against the fake clock below.
  const app = createApp({ config, mailTransport: transport, now, log: quietLog, mailRetryDelays: [1000, 2000] });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  return {
    app, base, config, clock, google: g, transport,
    client: (origin) => new Client(base, origin),
    advance(ms) { clock.t += ms; },
    async mails() { await app.mailer.flush(); return transport.sent; },
    async close() { await app.close(); if (g) await g.close(); },
  };
}

/** Pull the first URL that contains `needle` out of a mail body. */
export function linkFrom(mail, needle) {
  const m = new RegExp(`https?://[^\\s"'<>]*${needle.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}[^\\s"'<>]*`).exec(mail.text);
  return m ? m[0] : null;
}

export function idTokenClaims(over = {}, nowMs) {
  const t = Math.floor(nowMs / 1000);
  return {
    iss: 'https://accounts.google.com', aud: CLIENT_ID, azp: CLIENT_ID, sub: '1001', email: 'gina@gmail.com', email_verified: true,
    name: 'Gina Google', given_name: 'Gina', family_name: 'Google', picture: 'https://lh3.googleusercontent.com/a/x', iat: t, exp: t + 3600, ...over,
  };
}
