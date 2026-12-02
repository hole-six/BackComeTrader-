#!/usr/bin/env node
// Create or reset the local admin account (A): username "administrator" + a password, no e-mail (lib/roles.mjs).
// The owner runs it on the VPS and types the password; it is never passed on the command line or stored anywhere
// except as the app's scrypt hash:
//
//   sudo /opt/node24/bin/node /var/www/backcomtrader/api/create-admin.mjs
//
// It reads the same config as server/index.mjs (lib/config.mjs: $CONFIG_FILE, else /etc/backcomtrader/api.env, else
// server/.env). The env file is root:root 600, so run it with sudo: it reads the file as root, then drops to the owner
// of the database directory (the service user, deploy) before opening the database, so no root-owned files appear.
import { statSync } from 'node:fs';
import { dirname } from 'node:path';
import { loadConfig } from './lib/config.mjs';
import { openDb } from './lib/db.mjs';
import { hashPassword } from './lib/crypto.mjs';
import { Users } from './lib/users.mjs';
import { LOCAL_ADMIN_USERNAME } from './lib/roles.mjs';

const MIN_LEN = 8;
const MAX_LEN = 128;
const die = (msg) => { process.stderr.write(`error: ${msg}\n`); process.exit(1); };

/** Hidden prompt: raw-mode stdin, nothing echoed. Prompts go to stderr so stdout carries only the result line. */
function askHidden(question) {
  const { stdin, stderr } = process;
  return new Promise((resolve, reject) => {
    stdin.setRawMode(true); // echo off before the prompt appears, so nothing typed early is echoed
    stdin.setEncoding('utf8');
    stdin.resume();
    stderr.write(question);
    let val = '';
    const done = (err) => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      stderr.write('\n');
      if (err) reject(err); else resolve(val);
    };
    function onData(chunk) {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n' || ch === '\u0004') return done();
        if (ch === '\u0003') return done(new Error('cancelled'));
        if (ch === '\u007f' || ch === '\b') { val = [...val].slice(0, -1).join(''); continue; }
        if (ch >= ' ') val += ch;
      }
    }
    stdin.on('data', onData);
  });
}

/** Running as root: drop to the owner of the database directory (the service user) once the env file is read. */
function dropPrivileges(dbPath) {
  if (typeof process.getuid !== 'function' || process.getuid() !== 0) return;
  let st;
  try { st = statSync(dirname(dbPath)); } catch { return; } // openDb creates it; keep root only for a fresh install
  if (st.uid === 0) return;
  process.setgroups?.([st.gid]);
  process.setgid(st.gid);
  process.setuid(st.uid);
}

async function main() {
  const config = loadConfig();
  if (config.envFileStatus !== 'loaded' && !process.env.DB_PATH) {
    die(`cannot read ${config.envFile} (${config.envFileStatus}). Run it with sudo: sudo /opt/node24/bin/node ${process.argv[1]}`);
  }
  if (config.dbPath === ':memory:') die('DB_PATH is :memory:; nothing to write');
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') die('needs an interactive terminal (the password is typed, never piped)');

  let password;
  try {
    password = await askHidden(`New password for "${LOCAL_ADMIN_USERNAME}" (min ${MIN_LEN} characters): `);
    if (password.length < MIN_LEN) die(`the password must have at least ${MIN_LEN} characters`);
    if (password.length > MAX_LEN) die(`the password must have at most ${MAX_LEN} characters`);
    const again = await askHidden('Repeat the password: ');
    if (again !== password) die('the passwords do not match');
  } catch (e) {
    die(e.message === 'cancelled' ? 'cancelled' : e.message);
  }

  const passwordHash = await hashPassword(password);
  password = null;
  dropPrivileges(config.dbPath);
  const db = openDb(config.dbPath);
  try {
    const { created } = new Users({ db, tokenKey: '' }).upsertLocalAdmin(passwordHash);
    process.stdout.write(`ok: ${LOCAL_ADMIN_USERNAME} account ${created ? 'created' : 'updated'}\n`);
  } finally {
    db.close();
  }
}

main().catch((e) => die(e.message));
