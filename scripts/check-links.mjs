// Crawls dist/ and checks that the site never 404s in any language.
//   node scripts/check-links.mjs [dist] [--quiet] [--strict] [--lang=ko] [--max=15]
// 1. Every English URL (dist/en/** and the English app /app/**) exists in every other language: a translated page or a redirect
//    stub (src/lib/lang-pages.mjs). A missing one is an ERROR.
// 2. Every redirect stub points at an existing English page. ERROR otherwise.
// 3. Every internal href (a, link: canonical, alternate, stylesheet ...) of every page resolves to a file in dist/.
//    Broken links on pages of the new languages are ERRORs; on vi / en pages they are reported as warnings (--strict: errors),
//    because those two languages carry legacy links that were never part of this check.
// 4. deploy/nginx-backcomtrader.vn.conf lists every registry language code (home redirect), scripts/sync-lang-lists.mjs keeps it so.
// 5. A registry language that is NOT live (no src/data/<code>/static/home.json) leaves no trace in dist: no folder, no sitemap, no .md twin.
//    "Live" is read from dist itself (a language folder with an index.html), not from src/data, so the check judges the build it is given.
// Exit code 1 on any error. Output: one table per language, then the broken targets (with one example source page each).
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_LANG_CODES as LANG_CODES, ALL_NEW_LANG_CODES as NEW_LANG_CODES, LANGS, isStub, liveLangCodesInDist } from '../src/lib/lang-pages.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const opt = (n, d = '') => (args.find((a) => a.startsWith(`--${n}=`)) || `--${n}=${d}`).split('=').slice(1).join('=');
const dist = resolve(args.find((a) => !a.startsWith('--')) || join(ROOT, 'dist'));
const maxShow = Number(opt('max', '15'));
const onlyLang = opt('lang');
if (!existsSync(dist)) { console.error(`no ${dist}; run node build.mjs first`); process.exit(1); }

const LIVE = liveLangCodesInDist(dist); // vi, en and every language with a folder in dist
const LIVE_NEW = LIVE.filter((c) => !LANGS[c].full);

// ---- every file in dist (relative, forward slashes)
const files = new Set();
const htmlFiles = [];
(function walk(d) {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else { const rel = relative(dist, p).replace(/\\/g, '/'); files.add(rel); if (n.endsWith('.html')) htmlFiles.push(rel); }
  }
})(dist);

// ---- URL resolution (what the static host serves: file, dir/index.html, path.html)
const DYNAMIC = /^\/(?:api|cdn-cgi|_editorial)(?:\/|$)|^\/(?:[a-z]{2}\/)?(?:blog|library\/books)\/published\/|^\/(?:[a-z]{2}\/)?app\/(?:hoc-vien\/published\/|auth\/google\/start)|^\/data\/(?:hub|news|analysis|econ)\//;
function resolves(path) {
  const p = path.replace(/^\/+/, '');
  if (p === '') return files.has('index.html');
  if (files.has(p)) return true;
  const q = p.replace(/\/+$/, '');
  return files.has(`${q}/index.html`) || files.has(`${q}.html`);
}
function internal(href) {
  if (!href) return null;
  let h = href.trim();
  if (/^(?:mailto:|tel:|javascript:|data:|blob:|sms:|#)/i.test(h)) return null;
  h = h.replace(/^https?:\/\/(?:www\.)?backcomtrader\.vn(?=\/|$)/i, '') || '/';
  if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(h) || /^[a-z][a-z0-9+.-]*:/i.test(h)) return null; // another origin
  if (!h.startsWith('/')) return null; // relative links are not used by the site
  h = h.replace(/[?#].*$/, '');
  try { h = decodeURIComponent(h); } catch { /* keep */ }
  return h || '/';
}
const pageLang = (rel) => {
  const seg = rel.split('/')[0];
  return LANG_CODES.includes(seg) ? seg : seg === 'app' ? 'en' : 'other'; // the English app lives at /app
};

const errors = [];
const warnings = [];

// ---- 1 + 2: stub coverage and stub targets
const enRoutes = []; // [path relative to the language folder, English URL]
for (const rel of htmlFiles) {
  if (!rel.endsWith('/index.html') && rel !== 'en/index.html') continue;
  const dir = rel.replace(/\/?index\.html$/, '');
  if (dir === 'en') enRoutes.push(['', '/en']);
  else if (dir.startsWith('en/')) enRoutes.push([dir.slice(3), `/${dir}`]);
  else if (dir === 'app' || dir.startsWith('app/')) enRoutes.push([dir, `/${dir}`]);
}
const coverage = {};
for (const code of LIVE_NEW) {
  if (onlyLang && code !== onlyLang) continue;
  const c = (coverage[code] = { real: 0, stub: 0, missing: 0 });
  for (const [sub, enUrl] of enRoutes) {
    const f = `${code}/${sub ? sub + '/' : ''}index.html`;
    if (!files.has(f)) { c.missing++; if (c.missing <= maxShow) errors.push(`missing: /${code}${sub ? '/' + sub : ''} (English page ${enUrl} has no counterpart in ${code})`); continue; }
    const html = readFileSync(join(dist, f), 'utf8');
    if (isStub(html)) {
      c.stub++;
      const to = (/<meta http-equiv="refresh" content="0;url=([^"]+)"/.exec(html) || [])[1];
      if (!to) errors.push(`stub without refresh target: /${code}${sub ? '/' + sub : ''}`);
      else if (to.replace(/&amp;/g, '&') !== enUrl) errors.push(`stub /${code}${sub ? '/' + sub : ''} points at ${to}, expected ${enUrl}`);
      else if (!resolves(enUrl)) errors.push(`stub /${code}${sub ? '/' + sub : ''} -> ${enUrl} does not exist`);
    } else c.real++;
  }
  if (c.missing > maxShow) errors.push(`... and ${c.missing - maxShow} more missing pages in ${code}`);
}

// ---- 3: internal links
const stats = {}; // lang -> { pages, links, broken }
const broken = new Map(); // `${lang} ${target}` -> { lang, target, n, from }
const HREF = /<(?:a|link|area)\b[^>]*?\shref=("([^"]*)"|'([^']*)')/gi;
for (const rel of htmlFiles) {
  if (/^(?:assets|ai|styleguide)\//.test(rel)) continue;
  const lang = pageLang(rel);
  if (onlyLang && lang !== onlyLang) continue;
  const html = readFileSync(join(dist, rel), 'utf8');
  if (isStub(html)) continue; // checked above
  const st = (stats[lang] ||= { pages: 0, links: 0, broken: 0 });
  st.pages++;
  const seen = new Set();
  for (const m of html.matchAll(HREF)) {
    const t = internal((m[2] ?? m[3] ?? '').replace(/&amp;/g, '&'));
    if (!t || seen.has(t)) continue;
    seen.add(t); st.links++;
    if (DYNAMIC.test(t) || resolves(t)) continue;
    st.broken++;
    const k = `${lang} ${t}`;
    const b = broken.get(k) || { lang, target: t, n: 0, from: '/' + rel.replace(/\/?index\.html$/, '') };
    b.n++; broken.set(k, b);
  }
}
for (const b of broken.values()) {
  const isNew = NEW_LANG_CODES.includes(b.lang);
  (isNew || flag('strict') ? errors : warnings).push(`broken link [${b.lang}] ${b.target}  (${b.n} page${b.n > 1 ? 's' : ''}, e.g. ${b.from})`);
}

// ---- 5: languages that are not live leave no trace
for (const code of LANG_CODES) {
  if (LIVE.includes(code)) continue;
  const traces = [...files].filter((p) => p.startsWith(`${code}/`) || p === `sitemap-${code}.xml` || p === `${code}.md`);
  if (traces.length) errors.push(`language ${code} is not live (no folder with an index.html) but dist has ${traces.length} file(s) for it, e.g. ${traces[0]}`);
}

// ---- 4: nginx lists every registry language (live or not: a rule for a language without pages matches nothing)
const nginx = join(ROOT, 'deploy/nginx-backcomtrader.vn.conf');
if (existsSync(nginx)) {
  const conf = readFileSync(nginx, 'utf8');
  const m = /\?<home_lang>([a-z|]+)\)/.exec(conf);
  const have = new Set((m?.[1] || '').split('|'));
  for (const c of NEW_LANG_CODES) if (!have.has(c)) errors.push(`deploy/nginx-backcomtrader.vn.conf: language ${c} missing from the home_lang redirect`);
}

// ---- report
const pad = (s, n) => String(s).padEnd(n);
console.log(`${pad('lang', 6)}${pad('name', 20)}${pad('real', 7)}${pad('stubs', 7)}${pad('missing', 9)}${pad('pages*', 8)}${pad('links', 8)}broken`);
for (const code of LIVE) {
  if (onlyLang && code !== onlyLang) continue;
  const c = coverage[code] || {}; const s = stats[code] || {};
  console.log(`${pad(code, 6)}${pad(LANGS[code].name, 20)}${pad(c.real ?? (s.pages ?? ''), 7)}${pad(c.stub ?? '', 7)}${pad(c.missing ?? '', 9)}${pad(s.pages ?? 0, 8)}${pad(s.links ?? 0, 8)}${s.broken ?? 0}`);
}
console.log('(* pages = non-stub pages crawled for links; real/stubs/missing = the English URL set, dist/en/** + /app/**, per language)');
const notLive = LANG_CODES.filter((c) => !LIVE.includes(c));
if (notLive.length) console.log(`not live (invisible, checked above): ${notLive.join(' ')}`);
const show = (label, list) => { if (!list.length) return; console.log(`\n${label} (${list.length})`); for (const l of list.slice(0, flag('quiet') ? 25 : 200)) console.log('  ' + l); if (flag('quiet') && list.length > 25) console.log(`  ... ${list.length - 25} more`); };
show('ERRORS', errors);
show('warnings (legacy vi/en links, use --strict to fail)', warnings);
console.log(`\n${errors.length ? 'FAIL' : 'ok'}: ${errors.length} error(s), ${warnings.length} warning(s)`);
process.exitCode = errors.length ? 1 : 0;
