// BackComTrader session for the recovered Electron main process. The web
// session stays in this process and is never sent through the preload bridge.
function createSession({ origin, lang, brokerKey, fetchImpl = fetch, now = Date.now }) {
  const base = new URL(origin);
  if (base.pathname !== '/' || base.search || base.hash || base.username || base.password ||
      (base.protocol !== 'https:' && !(base.protocol === 'http:' && base.hostname === '127.0.0.1'))) {
    throw new Error('Expected a BackComTrader HTTPS origin.');
  }
  const server = { base: base.origin, host: base.host, staging: false, unlocked: true };
  // BackComTrader sign-in cookies: short access token, rotating refresh token, legacy v1 session (server/lib/sessions.mjs).
  // `cookie` holds them as one Cookie header value; every response's Set-Cookie updates it (rotation, expiry, logout).
  const prefix = base.protocol === 'https:' ? '__Host-' : '';
  const cookieNames = ['bct_at', 'bct_rt', 'bct_sid'].map((name) => prefix + name);
  function mergeCookies(current, setCookies) {
    const jar = new Map(String(current || '').split('; ').filter(Boolean).map((pair) => [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)]));
    let touched = false;
    for (const line of setCookies) {
      const pair = line.split(';', 1)[0];
      const name = pair.slice(0, pair.indexOf('='));
      if (!cookieNames.includes(name)) continue;
      touched = true;
      const value = pair.slice(name.length + 1);
      if (!value || /;\s*Max-Age=0\b/i.test(line)) jar.delete(name); else jar.set(name, value);
    }
    return touched ? ([...jar].map(([name, value]) => name + '=' + value).join('; ') || null) : current;
  }
  const fxPath = '/api/user/user-forex-exchanges';
  const t = (vi, en) => lang() === 'vi' ? vi : en;
  let cookie, user, pending, ended;
  let revision = 0;

  function clear(reason) {
    ended = reason && user ? { reason, email: user.email } : null;
    cookie = user = pending = null;
    revision++;
  }

  async function request(path, { body, sid = cookie, epoch = revision } = {}) {
    const headers = { Accept: 'application/json', 'X-Locale': lang() };
    if (sid) headers.Cookie = sid;
    if (body !== undefined) {
      headers.Origin = base.origin;
      headers['Content-Type'] = 'application/json';
    }
    const response = await fetchImpl(base.origin + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    if (revision === epoch) cookie = mergeCookies(sid, response.headers.getSetCookie());
    return { status: response.status, ...(await response.json()) };
  }

  const failure = (code, vi, en) => ({ ok: false, code, message: t(vi, en) });
  const invalid = () => failure('invalid', 'Email hoặc mật khẩu không đúng.', 'Incorrect email or password.');
  const authExpired = () => failure('auth', 'Phiên đăng nhập đã kết thúc.', 'Your session has ended.');
  const network = () => failure('network', 'Không kết nối được BackComTrader. Hãy thử lại.', 'Could not reach BackComTrader. Please try again.');

  async function login(input) {
    const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : '';
    const password = typeof input?.password === 'string' ? input.password : '';
    const code = typeof input?.code === 'string' ? input.code.trim() : '';
    if (!email || !password) return invalid();
    const epoch = ++revision;
    const challenge = pending;
    pending = null;
    try {
      const verify = code && challenge?.email === email;
      const result = verify
        ? await request('/api/2fa/verify', {
          epoch, sid: null, body: { temp_token: challenge.token, ...(/^\d{6}$/.test(code) ? { code } : { recovery_code: code }) },
        })
        : await request('/api/auth/login', { epoch, sid: null, body: { email, password, remember: false } });
      if (revision !== epoch) return authExpired();
      if (result.success && result.data?.two_factor_required && typeof result.data.temp_token === 'string') {
        pending = { email, token: result.data.temp_token };
        return failure('code_required', 'Nhập mã xác thực hai bước.', 'Enter your two-factor code.');
      }
      if (result.message === 'invalid_code' && verify) {
        pending = challenge;
        return failure('code_required', 'Mã xác thực chưa đúng.', 'Incorrect verification code.');
      }
      if (result.message === 'invalid_token' && verify) {
        return failure('invalid', 'Mã xác thực đã hết hạn. Hãy đăng nhập lại.', 'Verification expired. Sign in again.');
      }
      if (result.status === 429) {
        if (verify) pending = challenge;
        return failure(verify ? 'code_required' : 'invalid', 'Bạn thử quá nhiều lần. Hãy đợi rồi thử lại.', 'Too many attempts. Please wait and try again.');
      }
      if (result.message === 'email_not_verified') return failure('invalid', 'Hãy xác minh email trên BackComTrader.', 'Verify your email on BackComTrader.');
      if (!result.success || !result.data?.user || !cookie) return result.status >= 500 ? network() : invalid();
      const account = result.data.user;
      user = { id: String(account.id), name: account.name || [account.first_name, account.last_name].filter(Boolean).join(' ') || account.email, email: account.email };
      ended = null;
      return { ok: true };
    } catch {
      if (revision === epoch && code) pending = challenge;
      return network();
    }
  }

  async function logout(reason) {
    const sid = cookie;
    clear(reason);
    try {
      if (sid) await request('/api/auth/logout', { sid, epoch: -1, body: {} });
    } catch { /* The local session ends even when the network is unavailable. */ }
  }

  async function creditedCashback(epoch, sid) {
    const month = new Date(now()).toISOString().slice(0, 7);
    const credits = new Map();
    const dayTotals = new Map();
    for (let page = 1; page <= 10; page++) {
      const query = new URLSearchParams({ type: 'cashback', status: 'completed', date_from: month + '-01', per_page: '200', page: String(page) });
      const result = await request('/api/user/transactions?' + query, { epoch, sid });
      if (revision !== epoch || result.status === 401) return { expired: true };
      if (!result.success || !Array.isArray(result.data?.data)) return null;
      const pagination = result.data.pagination;
      if (pagination?.current_page !== page || !Number.isInteger(pagination.last_page) ||
          pagination.last_page < page || pagination.last_page > 10) return null;
      for (const tx of result.data.data) {
        const date = String(tx.created_at ?? '').slice(0, 10);
        const id = String(tx.id ?? '');
        const amount = String(tx.amount ?? '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !date.startsWith(month) || !id || tx.type !== 'cashback' ||
            tx.status !== 'completed' || tx.direction !== 'credit' || !/^\d+(?:\.\d{1,2})?$/.test(amount)) return null;
        const cents = Math.round(Number(amount) * 100);
        if (!Number.isSafeInteger(cents)) return null;
        credits.set(id, { date, cents });
      }
      if (page === pagination.last_page) {
        if (credits.size !== pagination.total) return null;
        let cents = 0;
        for (const credit of credits.values()) {
          cents += credit.cents;
          dayTotals.set(credit.date, (dayTotals.get(credit.date) ?? 0) + credit.cents);
        }
        if (!Number.isSafeInteger(cents)) return null;
        const daily = [...dayTotals].sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => ({ date, amount: value / 100 }));
        return { monthTotal: cents / 100, daily, latest: daily.at(-1) ?? null };
      }
    }
    return null;
  }

  async function overview() {
    if (!user || !cookie) return authExpired();
    const epoch = revision;
    try {
      const result = await request(fxPath, { epoch });
      if (revision !== epoch) return authExpired();
      if (result.status === 401) {
        clear('expired');
        return authExpired();
      }
      if (!result.success || !Array.isArray(result.data)) return network();
      const accounts = result.data.map((row) => ({
        id: String(row.id),
        broker: brokerKey(row.exchange?.name),
        login: /^\d{3,20}$/.test(row.account_number) ? String(row.account_number) : '',
        status: ({ approved: 'verified', pending: 'pending', rejected: 'rejected', inactive: 'inactive' })[row.status] || 'unknown',
        rawStatus: row.status,
      }));
      // This is actual wallet credit by UTC posting date, not an allocation
      // of trading periods or broker rebates credited outside this wallet.
      const posted = await creditedCashback(epoch, cookie).catch(() => null);
      if (revision !== epoch) return authExpired();
      if (posted?.expired) {
        clear('expired');
        return authExpired();
      }
      return {
        ok: true,
        data: {
          user, accounts,
          rebate: { currency: 'USDT', monthTotal: posted?.monthTotal ?? null, latest: posted?.latest ?? null, daily: posted?.daily ?? [], estimate: false, syncing: false },
          fetchedAt: new Date().toISOString(),
        },
      };
    } catch {
      return network();
    }
  }

  return { login, logout, overview, status: () => ({ server, user: user ?? null, expiresAt: null, ended: ended ?? null }) };
}

module.exports = { createSession };
