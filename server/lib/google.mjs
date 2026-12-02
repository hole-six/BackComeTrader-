// Google OAuth 2.0 / OpenID Connect: authorization URL, code exchange (PKCE) and ID-token verification against JWKS.
import { createPublicKey, verify as cryptoVerify } from 'node:crypto';
import { fromB64url } from './crypto.mjs';

export const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const CLOCK_SKEW_S = 60;

export class GoogleError extends Error {
  constructor(code, detail) {
    super(detail || code);
    this.code = code;
  }
}

export function buildAuthUrl(g, { state, nonce, challenge, locale }) {
  const u = new URL(g.authUrl);
  u.search = new URLSearchParams({
    client_id: g.clientId,
    redirect_uri: g.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
    access_type: 'online',
    ...(locale ? { hl: locale } : {}),
  }).toString();
  return u.toString();
}

export async function exchangeCode(g, { code, verifier, fetchImpl = fetch }) {
  let res;
  try {
    res = await fetchImpl(g.tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams({
        code, client_id: g.clientId, client_secret: g.clientSecret, redirect_uri: g.redirectUri,
        grant_type: 'authorization_code', code_verifier: verifier,
      }).toString(),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (e) {
    throw new GoogleError('token_network', e.message);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.id_token) throw new GoogleError('token_exchange', body.error || `HTTP ${res.status}`);
  return body;
}

/** JWKS cache keyed by URL; honours Cache-Control max-age and refetches (rate-limited) on an unknown kid. */
export class Jwks {
  constructor({ url, fetchImpl = fetch, now = Date.now }) {
    this.url = url;
    this.fetchImpl = fetchImpl;
    this.now = now;
    this.keys = new Map();
    this.expires = 0;
    this.lastFetch = 0;
  }

  async refresh() {
    this.lastFetch = this.now();
    let res;
    try {
      res = await this.fetchImpl(this.url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10_000) });
    } catch (e) {
      throw new GoogleError('jwks_network', e.message);
    }
    if (!res.ok) throw new GoogleError('jwks_fetch', `HTTP ${res.status}`);
    const body = await res.json();
    const keys = new Map();
    for (const jwk of body.keys || []) {
      if (jwk.kty !== 'RSA' || !jwk.kid) continue;
      try { keys.set(jwk.kid, createPublicKey({ key: jwk, format: 'jwk' })); } catch { /* skip malformed key */ }
    }
    this.keys = keys;
    const m = /max-age=(\d+)/.exec(res.headers.get('cache-control') || '');
    this.expires = this.now() + (m ? Number(m[1]) * 1000 : 3600_000);
  }

  async get(kid) {
    if (this.now() >= this.expires) await this.refresh();
    if (!this.keys.has(kid) && this.now() - this.lastFetch > 60_000) await this.refresh();
    return this.keys.get(kid) || null;
  }
}

/** Verify a Google ID token: RS256 signature, iss, aud, azp, exp/iat, nonce, email_verified. Returns the claims. */
export async function verifyIdToken(idToken, { jwks, clientId, nonce, now = Date.now }) {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) throw new GoogleError('id_token_format');
  let header, claims;
  try {
    header = JSON.parse(fromB64url(parts[0]).toString('utf8'));
    claims = JSON.parse(fromB64url(parts[1]).toString('utf8'));
  } catch {
    throw new GoogleError('id_token_format');
  }
  if (header.alg !== 'RS256') throw new GoogleError('id_token_alg');
  const key = await jwks.get(header.kid);
  if (!key) throw new GoogleError('id_token_kid');
  const okSig = cryptoVerify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]), key, fromB64url(parts[2]));
  if (!okSig) throw new GoogleError('id_token_signature');
  const t = Math.floor(now() / 1000);
  if (!GOOGLE_ISSUERS.includes(claims.iss)) throw new GoogleError('id_token_iss');
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(clientId)) throw new GoogleError('id_token_aud');
  if (aud.length > 1 && claims.azp !== clientId) throw new GoogleError('id_token_azp');
  if (typeof claims.exp !== 'number' || claims.exp + CLOCK_SKEW_S < t) throw new GoogleError('id_token_expired');
  if (typeof claims.iat === 'number' && claims.iat - CLOCK_SKEW_S > t) throw new GoogleError('id_token_iat');
  if (!nonce || claims.nonce !== nonce) throw new GoogleError('id_token_nonce');
  if (!claims.sub) throw new GoogleError('id_token_sub');
  if (!claims.email || !(claims.email_verified === true || claims.email_verified === 'true')) throw new GoogleError('email_unverified');
  return claims;
}
