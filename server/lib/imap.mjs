// Minimal IMAP4rev1 client over TLS (RFC 3501), enough for the partner-report inbox: LOGIN, SELECT, UID SEARCH,
// UID FETCH (size + whole message), UID STORE \Seen, LOGOUT. No dependencies, one command at a time.
// The password is only ever written to the socket: errors are scrubbed (scrubImap) and the LOGIN line is never logged.
import tls from 'node:tls';

const CRLF = '\r\n';

/** IMAP quoted string. */
export const quote = (s) => '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';

/** Remove a password (and anything that looks like an app password) from text before it is shown. */
export function scrubImap(text, secret) {
  let t = String(text ?? '');
  if (secret && secret.length >= 4) {
    t = t.split(secret).join('<secret>');
    if (/^[a-z]{16}$/i.test(secret)) t = t.split(secret.match(/.{4}/g).join(' ')).join('<secret>'); // Gmail shows "abcd efgh ijkl mnop"
  }
  return t.replace(/\bLOGIN\s+"(?:[^"\\]|\\.)*"\s+"(?:[^"\\]|\\.)*"/g, 'LOGIN <user> <secret>');
}

export class ImapError extends Error {
  constructor(message, { status = null, auth = false } = {}) { super(message); this.status = status; this.auth = auth; }
}

export class ImapClient {
  /**
   * @param {object} o
   * @param {string} o.host
   * @param {number} [o.port=993]
   * @param {Function} [o.connect]  (opts) => Duplex; default tls.connect (tests pass net.connect to a fake server)
   * @param {number} [o.timeoutMs=30000]
   * @param {number} [o.maxBytes]   cap for one response (default 32 MB)
   */
  constructor({ host, port = 993, connect = null, timeoutMs = 30_000, maxBytes = 32 * 1024 * 1024 }) {
    this.host = host; this.port = port; this.connectFn = connect; this.timeoutMs = timeoutMs; this.maxBytes = maxBytes;
    this.buf = Buffer.alloc(0); this.waiter = null; this.n = 0; this.sock = null; this.closed = false; this.secret = null;
  }

  async open() {
    const opts = { host: this.host, port: this.port, servername: this.host };
    this.sock = this.connectFn ? this.connectFn(opts) : tls.connect(opts);
    this.sock.on('data', (d) => {
      this.buf = Buffer.concat([this.buf, d]);
      if (this.buf.length > this.maxBytes) { this.fail(new ImapError('IMAP response too large')); this.sock.destroy(); return; }
      this.wake();
    });
    this.sock.on('error', (e) => this.fail(new ImapError('IMAP connection error: ' + scrubImap(e.message, this.secret))));
    this.sock.on('close', () => { this.closed = true; this.fail(new ImapError('IMAP connection closed')); });
    const greet = await this.readLine();
    if (!/^\* (OK|PREAUTH)/i.test(greet)) throw new ImapError('unexpected IMAP greeting');
    return this;
  }

  wake() { const w = this.waiter; if (w) { this.waiter = null; w.resolve(); } }
  fail(e) { this.error = this.error || e; const w = this.waiter; if (w) { this.waiter = null; w.reject(e); } }

  wait() {
    if (this.error) return Promise.reject(this.error);
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { this.waiter = null; reject(new ImapError('IMAP timeout')); }, this.timeoutMs);
      this.waiter = { resolve: () => { clearTimeout(t); resolve(); }, reject: (e) => { clearTimeout(t); reject(e); } };
    });
  }

  async readLine() {
    for (;;) {
      const i = this.buf.indexOf('\r\n');
      if (i >= 0) { const line = this.buf.subarray(0, i).toString('utf8'); this.buf = this.buf.subarray(i + 2); return line; }
      await this.wait();
    }
  }

  async readBytes(n) {
    while (this.buf.length < n) await this.wait();
    const b = this.buf.subarray(0, n); this.buf = this.buf.subarray(n); return Buffer.from(b);
  }

  /** Send one command; resolves {status, text, lines: [{line, literals: [Buffer]}]} after the tagged reply. */
  async cmd(text) {
    if (this.closed) throw new ImapError('IMAP connection closed');
    const tag = 'B' + (++this.n);
    this.sock.write(tag + ' ' + text + CRLF);
    const lines = [];
    for (;;) {
      let line = await this.readLine();
      const literals = [];
      // a line ending in {n} is followed by n raw bytes, then the rest of the line
      for (let m = /\{(\d+)\}$/.exec(line); m; m = /\{(\d+)\}$/.exec(line)) {
        const n = Number(m[1]);
        if (n > this.maxBytes) throw new ImapError('IMAP literal too large');
        literals.push(await this.readBytes(n));
        line = line + '\u0000' + (await this.readLine());
      }
      if (line.startsWith(tag + ' ')) {
        const m = /^\S+ (OK|NO|BAD)\b ?(.*)$/i.exec(line);
        const status = m ? m[1].toUpperCase() : 'BAD';
        return { status, text: m ? m[2] : line, lines };
      }
      if (line.startsWith('+')) continue; // continuation (not used: literals are never sent)
      lines.push({ line, literals });
    }
  }

  async ok(text, what) {
    const r = await this.cmd(text);
    if (r.status !== 'OK') throw new ImapError(`IMAP ${what} failed: ${scrubImap(r.text, this.secret).slice(0, 200)}`, { status: r.status });
    return r;
  }

  async login(user, pass) {
    this.secret = pass;
    const r = await this.cmd(`LOGIN ${quote(user)} ${quote(pass)}`);
    if (r.status !== 'OK') {
      throw new ImapError(`IMAP login refused (${r.status}): check the mailbox address and that the app password was pasted whole (Gmail: IMAP on, 2-Step Verification on, app password)`, { status: r.status, auth: true });
    }
  }

  async select(box = 'INBOX') {
    const r = await this.ok(`SELECT ${quote(box)}`, 'SELECT');
    const exists = r.lines.map((l) => /^\* (\d+) EXISTS/i.exec(l.line)).find(Boolean);
    const validity = r.lines.map((l) => /\[UIDVALIDITY (\d+)\]/i.exec(l.line)).find(Boolean);
    return { exists: exists ? Number(exists[1]) : 0, uidvalidity: validity ? validity[1] : '0' };
  }

  /** UID SEARCH with a raw criteria string (e.g. 'UNSEEN SINCE 01-Dec-2026'). */
  async search(criteria) {
    const r = await this.ok(`UID SEARCH ${criteria}`, 'SEARCH');
    const ids = [];
    for (const l of r.lines) { const m = /^\* SEARCH\b(.*)$/i.exec(l.line); if (m) ids.push(...m[1].trim().split(/\s+/).filter(Boolean).map(Number)); }
    return ids.filter((n) => Number.isInteger(n) && n > 0).sort((a, b) => a - b);
  }

  async size(uid) {
    const r = await this.ok(`UID FETCH ${uid} (RFC822.SIZE)`, 'FETCH');
    for (const l of r.lines) { const m = /RFC822\.SIZE (\d+)/i.exec(l.line); if (m) return Number(m[1]); }
    return null;
  }

  /** Whole message (BODY.PEEK[]: does not set \Seen). */
  async fetchRaw(uid) {
    const r = await this.ok(`UID FETCH ${uid} (BODY.PEEK[])`, 'FETCH');
    const hit = r.lines.find((l) => l.literals.length && /FETCH/i.test(l.line));
    return hit ? hit.literals[0] : null;
  }

  async markSeen(uid) { await this.ok(`UID STORE ${uid} +FLAGS.SILENT (\\Seen)`, 'STORE'); }

  async logout() {
    try { if (!this.closed) await this.cmd('LOGOUT'); } catch { /* closing anyway */ }
    try { this.sock?.end(); this.sock?.destroy(); } catch { /* ignore */ }
  }
}

/** IMAP SEARCH date (DD-Mon-YYYY) for a UTC ms. */
export function imapDate(ms) {
  const d = new Date(ms);
  return `${d.getUTCDate()}-${'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[d.getUTCMonth()]}-${d.getUTCFullYear()}`;
}
