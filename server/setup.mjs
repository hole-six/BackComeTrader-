#!/usr/bin/env node
// Interactive config writer for the BackComTrader API.
//   sudo node server/setup.mjs                 -> /etc/backcomtrader/api.env (on the VPS, as root)
//   node server/setup.mjs                      -> server/.env (local dev; or when /etc/backcomtrader is not writable)
//   node server/setup.mjs --file=/path/api.env -> explicit target
//   node server/setup.mjs --print-google       -> only print the Google Cloud Console values
//   node server/setup.mjs --rotate-secret      -> generate a new SESSION_SECRET (signs everyone out)
// The file is written with mode 600. Secrets are typed with a masked prompt and never echoed.
import { readFileSync, writeFileSync, chmodSync, mkdirSync, accessSync, constants, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { parseEnv, quoteEnv, SYSTEM_ENV_FILE, LOCAL_ENV_FILE, buildConfig } from './lib/config.mjs';

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => (args.find((a) => a.startsWith(n + '=')) || '').slice(n.length + 1);
const { stdin, stdout } = process;
const DEV_ORIGIN = 'http://localhost:4700';

// ------------------------------------------------------------------------------------------------ prompts
const pipedLines = [];
let pipedEnded = false;
const pipedWaiters = [];
if (!stdin.isTTY) {
  let buf = '';
  stdin.setEncoding('utf8');
  stdin.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) { pipedLines.push(buf.slice(0, i).replace(/\r$/, '')); buf = buf.slice(i + 1); }
    while (pipedWaiters.length && pipedLines.length) pipedWaiters.shift()(pipedLines.shift());
  });
  stdin.on('end', () => {
    if (buf) pipedLines.push(buf);
    pipedEnded = true;
    while (pipedWaiters.length) pipedWaiters.shift()(pipedLines.shift() ?? '');
  });
}

function readPiped(q) {
  stdout.write(q);
  return new Promise((resolve) => {
    if (pipedLines.length) return resolve(pipedLines.shift());
    if (pipedEnded) return resolve('');
    pipedWaiters.push(resolve);
  }).then((v) => { stdout.write('\n'); return v; });
}

function readTty(q, mask) {
  return new Promise((resolve) => {
    stdout.write(q);
    stdin.setRawMode(true);
    stdin.setEncoding('utf8');
    stdin.resume();
    let val = [];
    const finish = () => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');
      resolve(val.join(''));
    };
    const onData = (chunk) => {
      for (const ch of chunk.replace(/\u001b\[[0-9;]*[A-Za-z~]/g, '')) {
        if (ch === '\r' || ch === '\n') return finish();
        if (ch === '\u0003') { stdout.write('\n'); process.exit(130); }
        if (ch === '\u007f' || ch === '\b') { if (val.length) { val.pop(); stdout.write('\b \b'); } continue; }
        if (ch < ' ') continue;
        val.push(ch);
        stdout.write(mask ? '*' : ch);
      }
    };
    stdin.on('data', onData);
  });
}

const read = (q, mask = false) => (stdin.isTTY ? readTty(q, mask) : readPiped(q));

async function ask(label, def = '', { mask = false, hint = '', validate } = {}) {
  for (;;) {
    const shown = def ? (mask ? ' [keep current]' : ` [${def}]`) : '';
    if (hint) stdout.write(`  ${hint}\n`);
    const v = (await read(`${label}${shown}: `, mask)).trim();
    const out = v || def;
    const err = validate ? validate(out) : null;
    if (!err) return out;
    stdout.write(`  ! ${err}\n`);
    if (!stdin.isTTY) return out; // non-interactive: do not loop forever
  }
}

// ------------------------------------------------------------------------------------------------ helpers
function defaultTarget() {
  if (opt('--file')) return opt('--file');
  if (process.platform !== 'win32') {
    try {
      if (existsSync(SYSTEM_ENV_FILE)) { accessSync(SYSTEM_ENV_FILE, constants.W_OK); return SYSTEM_ENV_FILE; }
      const dir = dirname(SYSTEM_ENV_FILE);
      if (existsSync(dir)) { accessSync(dir, constants.W_OK); return SYSTEM_ENV_FILE; }
      accessSync('/etc', constants.W_OK);
      return SYSTEM_ENV_FILE;
    } catch { /* not root */ }
  }
  return LOCAL_ENV_FILE;
}

function printGoogle(origin) {
  const o = origin.replace(/\/+$/, '');
  const lines = [
    '',
    '================ Google Cloud Console: APIs & Services > Credentials > OAuth client (Web application) ================',
    '  Authorized JavaScript origins:',
    `    ${o}`,
    ...(o !== DEV_ORIGIN ? [`    ${DEV_ORIGIN}            (optional, local development)`] : []),
    '  Authorized redirect URIs:',
    `    ${o}/api/auth/google/callback`,
    ...(o !== DEV_ORIGIN ? [`    ${DEV_ORIGIN}/api/auth/google/callback   (optional, local development)`] : []),
    '  OAuth consent screen: User type External; scopes openid, email, profile (non-sensitive, no Google review needed).',
    `  Authorized domains (consent screen > Branding): the registrable domain of ${new URL(o).hostname} (for backcomtrader.vn: backcomtrader.vn).`,
    '=====================================================================================================================',
    '',
  ];
  stdout.write(lines.join('\n') + '\n');
}

const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

// ------------------------------------------------------------------------------------------------ main
async function main() {
  const target = defaultTarget();
  let current = {};
  try { current = parseEnv(readFileSync(target, 'utf8')); } catch { /* new file */ }

  if (flag('--print-google')) {
    printGoogle(current.APP_ORIGIN || buildConfig({}).appOrigin);
    return;
  }

  const isSystem = target === SYSTEM_ENV_FILE;
  stdout.write('\nBackComTrader API setup\n');
  stdout.write(`Config file: ${target}${existsSync(target) ? ' (existing values are offered as defaults; press Enter to keep)' : ' (new)'}\n\n`);

  const v = { ...current };
  v.APP_ORIGIN = (await ask('APP_ORIGIN (public site origin, no trailing slash)', current.APP_ORIGIN || (isSystem ? 'https://backcomtrader.vn' : DEV_ORIGIN), {
    validate: (s) => { try { const u = new URL(s); return u.origin === s.replace(/\/+$/, '') ? null : 'Use scheme://host[:port] only'; } catch { return 'Not a URL'; } },
  })).replace(/\/+$/, '');
  v.PORT = await ask('PORT', current.PORT || '4700', { validate: (s) => (/^\d{2,5}$/.test(s) ? null : 'Port number') });
  v.GOOGLE_REDIRECT_URI = `${v.APP_ORIGIN}/api/auth/google/callback`;

  printGoogle(v.APP_ORIGIN);
  stdout.write('Google OAuth client (leave empty to skip; Google sign-in then answers 503 until set):\n');
  v.GOOGLE_CLIENT_ID = await ask('GOOGLE_CLIENT_ID', current.GOOGLE_CLIENT_ID || '', {
    validate: (s) => (!s || /\.apps\.googleusercontent\.com$/.test(s) ? null : 'Client IDs end with .apps.googleusercontent.com'),
  });
  v.GOOGLE_CLIENT_SECRET = await ask('GOOGLE_CLIENT_SECRET', current.GOOGLE_CLIENT_SECRET || '', { mask: true });

  stdout.write('\nGmail SMTP (needs 2-Step Verification + an App Password from https://myaccount.google.com/apppasswords):\n');
  v.SMTP_HOST = current.SMTP_HOST || 'smtp.gmail.com';
  v.SMTP_PORT = current.SMTP_PORT || '465';
  v.SMTP_USER = await ask('SMTP_USER (the Gmail address)', current.SMTP_USER || '', { validate: (s) => (!s || isEmail(s) ? null : 'Enter the full Gmail address') });
  const pw = await ask('SMTP_APP_PASSWORD (16 letters, spaces are ignored)', current.SMTP_APP_PASSWORD || '', {
    mask: true,
    validate: (s) => (!s || /^[a-z]{16}$/i.test(s.replace(/\s+/g, '')) ? null : 'An App Password is exactly 16 letters (not your normal Gmail password)'),
  });
  v.SMTP_APP_PASSWORD = pw.replace(/\s+/g, '');
  v.MAIL_FROM_NAME = await ask('MAIL_FROM_NAME', current.MAIL_FROM_NAME || 'BackComTrader');
  v.ADMIN_EMAILS = await ask('ADMIN_EMAILS (comma-separated consult notification recipients)', current.ADMIN_EMAILS || v.SMTP_USER || '');
  v.ROOT_ADMIN_EMAIL = await ask('ROOT_ADMIN_EMAIL (the single admin sign-in e-mail)', current.ROOT_ADMIN_EMAIL || v.ADMIN_EMAILS.split(/[,\s]+/)[0] || v.SMTP_USER || '');
  v.DB_PATH = await ask('DB_PATH', current.DB_PATH || (isSystem ? '/var/lib/backcomtrader/app.db' : 'server/data/app.db'));

  if (!current.SESSION_SECRET || current.SESSION_SECRET.length < 32 || flag('--rotate-secret')) {
    v.SESSION_SECRET = randomBytes(48).toString('base64url');
    stdout.write('\nSESSION_SECRET: generated a new random 64-character secret.\n');
  } else {
    v.SESSION_SECRET = current.SESSION_SECRET;
    stdout.write('\nSESSION_SECRET: kept the existing secret (use --rotate-secret to replace it and sign everyone out).\n');
  }

  const order = ['PORT', 'APP_ORIGIN', 'SESSION_SECRET', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI',
    'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_APP_PASSWORD', 'MAIL_FROM_NAME', 'DB_PATH', 'ADMIN_EMAILS', 'ROOT_ADMIN_EMAIL'];
  const extra = Object.keys(v).filter((k) => !order.includes(k));
  const body = [
    '# BackComTrader API configuration. Written by `node server/setup.mjs` on ' + new Date().toISOString() + '.',
    '# SECRET: keep this file mode 600 and never commit it. Read by systemd (EnvironmentFile) and by the API.',
    ...[...order, ...extra].map((k) => `${k}=${quoteEnv(v[k] ?? '')}`),
    '',
  ].join('\n');

  mkdirSync(dirname(target), { recursive: true, mode: 0o750 });
  writeFileSync(target, body, { mode: 0o600 });
  try { chmodSync(target, 0o600); } catch { /* Windows: no POSIX modes */ }

  const cfg = buildConfig(v);
  stdout.write(`\nWrote ${target} (mode 600).\n`);
  stdout.write(`  Google sign-in: ${cfg.google.configured ? 'configured' : 'NOT configured (503 until GOOGLE_CLIENT_ID/SECRET are set)'}\n`);
  stdout.write(`  E-mail:         ${cfg.smtp.configured ? 'configured' : 'NOT configured (503 for register/forgot until SMTP_USER/APP_PASSWORD are set)'}\n`);
  stdout.write('\nNext steps:\n');
  if (isSystem) {
    stdout.write('  sudo systemctl restart backcomtrader-api && systemctl status backcomtrader-api --no-pager\n');
    stdout.write(`  curl -s http://127.0.0.1:${v.PORT}/api/health\n`);
  } else {
    stdout.write('  node server/index.mjs\n');
  }
  if (cfg.smtp.configured) stdout.write(`  ${isSystem ? 'sudo ' : ''}node server/mail/test.mjs ${v.ADMIN_EMAILS.split(/[,\s]+/)[0] || 'you@example.com'}\n`);
  stdout.write('\n');
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
