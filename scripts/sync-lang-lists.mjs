#!/usr/bin/env node
// Keeps every hard-coded language list of the static text files in step with the language registry (src/config/langs.mjs).
//
//   node scripts/sync-lang-lists.mjs            rewrite the regions in place
//   node scripts/sync-lang-lists.mjs --check    change nothing, exit 1 when a file has drifted (CI + server/test/nginx.test.mjs run this)
//   node scripts/sync-lang-lists.mjs --print-live [dist]   print the live languages of a built site (space separated; CI smoke test)
//
// A region is the block of lines between two marker comments (a leading `#` in nginx / yml / shell, `//` in JS):
//     # BCT-LANGS-BEGIN <name>
//     ...lines...
//     # BCT-LANGS-END
// What is rewritten inside depends on <name>:
//   new | vi+new | vi+en+new   every alternation of three or more registry codes (a|b|c, as in an nginx regex) in the region becomes
//                              that set in registry order: new = every language except vi / en, vi+new = vi first, vi+en+new = both
//   words:new                  the word list of `for l in a b c; do` (shell)
//   server-registry            the RAW table of server/lib/langs.mjs (the server deploys without src/, so it carries a copy)
//   server-live                LIVE_CODES of server/lib/langs.mjs: the languages that have a home page TODAY (src/config/live-langs.mjs).
//                              Only the one-way rule is enforced by --check (the server may never name a language the site does not
//                              serve, or its links 404); a live language that is not listed yet is reported as a note.
// nginx rules for a language that is not live yet are harmless (they match nothing), so these files carry the WHOLE registry.
//
// ADD A LANGUAGE: add its row to src/config/langs.mjs, write the 13 files of src/data/<code>/, run this script (no flag), then commit.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

delete process.env.BC_LIVE_LANGS; delete process.env.BC_LIVE_ONLY; // preview switches must never leak into a committed file
const { LANG_LIST, NEW_LANG_CODES } = await import('../src/config/langs.mjs');
const { liveLangCodes, liveLangCodesInDist } = await import('../src/config/live-langs.mjs');

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** Files that carry marker regions (relative to the repo root). */
export const FILES = ['deploy/nginx-backcomtrader.vn.conf', 'deploy/nginx-api.snippet.conf', '.github/workflows/deploy.yml', 'server/lib/langs.mjs'];

const ALL = new Set(LANG_LIST.map((l) => l.code));
const sets = () => ({ new: NEW_LANG_CODES, 'vi+new': ['vi', ...NEW_LANG_CODES], 'vi+en+new': ['vi', 'en', ...NEW_LANG_CODES] });
const q = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

const MARK = /^([ \t]*)(?:#|\/\/) BCT-LANGS-(BEGIN|END)(?: (\S+))?[ \t]*$/;

function transform(name, lines, { eol, live }) {
  const S = sets();
  if (S[name]) {
    const alt = S[name].join('|');
    return lines.map((ln) => ln.replace(/(?<![\w|-])((?:[a-z]{2}\|)+[a-z]{2})(?![\w|-])/g, (m) => { const t = m.split('|'); return t.length >= 3 && t.every((c) => ALL.has(c)) ? alt : m; }));
  }
  if (name === 'words:new') return lines.map((ln) => ln.replace(/(\bfor \w+ in )([a-z]{2}(?: [a-z]{2})+)(; do\b)/g, (_m, a, _w, c) => `${a}${NEW_LANG_CODES.join(' ')}${c}`));
  if (name === 'server-registry') {
    const rows = LANG_LIST.map((l) => `  [${q(l.code)}, ${q(l.name)}, ${q(l.html)}, ${q(l.dir)}${l.full ? ', true' : ''}],`);
    return ['const RAW = [', ...rows, '];'];
  }
  if (name === 'server-live') {
    // the committed list may lag behind the site (a language that went live after the last sync); never ahead of it
    return [`const LIVE_CODES = [${live.map(q).join(', ')}];`];
  }
  throw new Error(`unknown region name "${name}"`);
}

/** Apply every region of one file. Returns { text, regions } (regions = [{ name, line }]). */
export function syncText(text, { live = liveLangCodes(ROOT), keepLive = null } = {}) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  const out = []; const regions = [];
  for (let i = 0; i < lines.length; i++) {
    const m = MARK.exec(lines[i]);
    if (!m || m[2] !== 'BEGIN') { out.push(lines[i]); continue; }
    const name = m[3]; let j = i + 1;
    while (j < lines.length && !(MARK.exec(lines[j])?.[2] === 'END')) j++;
    if (j >= lines.length) throw new Error(`BCT-LANGS-BEGIN ${name} (line ${i + 1}) has no BCT-LANGS-END`);
    const body = lines.slice(i + 1, j);
    out.push(lines[i]);
    let next = transform(name, body, { eol, live });
    if (name === 'server-live' && keepLive) next = body; // --check: judged separately
    out.push(...next, lines[j]);
    regions.push({ name, line: i + 1 });
    i = j;
  }
  return { text: out.join(eol), regions };
}

/** Compare every file with what the registry says. Returns { drift: string[], notes: string[], files: [{ file, text, next }] }. */
export function checkAll(root = ROOT) {
  const drift = [], notes = [], files = [];
  const live = liveLangCodes(root);
  for (const rel of FILES) {
    const f = join(root, rel);
    if (!existsSync(f)) { drift.push(`${rel}: file not found`); continue; }
    const text = readFileSync(f, 'utf8');
    let r;
    try { r = syncText(text, { live, keepLive: true }); } catch (e) { drift.push(`${rel}: ${e.message}`); continue; }
    if (!r.regions.length) drift.push(`${rel}: no BCT-LANGS region found (the language lists must sit between BCT-LANGS-BEGIN / END markers)`);
    if (r.text !== text) {
      const a = text.split(/\r?\n/), b = r.text.split(/\r?\n/);
      const n = a.findIndex((ln, i) => ln !== b[i]);
      drift.push(`${rel}:${n + 1}: language list differs from src/config/langs.mjs (run: node scripts/sync-lang-lists.mjs)`);
    }
    const lm = /const LIVE_CODES = \[([^\]]*)\]/.exec(text);
    if (lm) {
      const have = [...lm[1].matchAll(/'([a-z]{2,3})'/g)].map((x) => x[1]);
      const ahead = have.filter((c) => !live.includes(c));
      if (ahead.length) drift.push(`${rel}: LIVE_CODES names ${ahead.join(', ')} but src/data/<code>/static/home.json does not exist (the server would link to pages that 404)`);
      const behind = live.filter((c) => !have.includes(c));
      if (behind.length) notes.push(`${rel}: live on the site but not yet in LIVE_CODES: ${behind.join(', ')} (run: node scripts/sync-lang-lists.mjs before the next API deploy)`);
    }
    files.push({ file: f, rel, text, next: syncText(text, { live }).text });
  }
  return { drift, notes, files };
}

const invoked = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  const args = process.argv.slice(2);
  if (args.includes('--print-live')) {
    const dist = resolve(args.find((a) => !a.startsWith('--')) || join(ROOT, 'dist'));
    console.log(liveLangCodesInDist(dist).join(' '));
  } else {
    const { drift, notes, files } = checkAll();
    if (args.includes('--check')) {
      for (const n of notes) console.log(`note: ${n}`);
      for (const d of drift) console.error(`drift: ${d}`);
      if (drift.length) process.exit(1);
      console.log(`language lists in sync with the registry (${LANG_LIST.length} languages, ${liveLangCodes(ROOT).length} live): ${FILES.length} files`);
    } else {
      let changed = 0;
      for (const f of files) if (f.next !== f.text) { writeFileSync(f.file, f.next); changed++; console.log(`updated ${f.rel}`); }
      console.log(changed ? `${changed} file(s) updated` : 'already in sync');
    }
  }
}
