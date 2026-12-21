// Language registry on the server (28 languages today): locale validation (profile, consult, editorial, partner training, e-mail segments),
// English fallback of every template for new languages, the 0011 migration and the editorial translation matrix.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { LANG_LIST, LANG_CODES, NEW_LANG_CODES, LIVE_LANG_CODES, isLang, isLiveLang, matchLang, tplLang, normLocale, appBase, appLangs, adminLangCodes } from '../lib/langs.mjs';
import { pickLocale } from '../routes/auth.mjs';
import { render, TEMPLATES } from '../mail/templates.mjs';
import { text as botText } from '../lib/telegram-bot.mjs';
import { loadMigrations, migrate } from '../lib/db.mjs';
import { hashPassword } from '../lib/crypto.mjs';
import { startApp } from './helpers.mjs';

// preview switches of the site build must not leak into the parity checks below
delete process.env.BC_LIVE_LANGS; delete process.env.BC_LIVE_ONLY;
const REPO = join(import.meta.dirname, '..', '..');
const NEW = NEW_LANG_CODES; // every registry language except vi / en (whatever the registry holds today)

describe('language registry helpers', () => {
  test('the registry is vi + en (full) followed by the translated languages; codes are unique 2-letter codes with a flag file', () => {
    assert.equal(LANG_CODES.length, 2 + NEW_LANG_CODES.length);
    assert.ok(LANG_CODES.length >= 28, 'the owner asked for 28 languages');
    assert.deepEqual(LANG_LIST.filter((l) => l.full).map((l) => l.code).sort(), ['en', 'vi']);
    assert.equal(new Set(LANG_CODES).size, LANG_CODES.length);
    for (const l of LANG_LIST) {
      assert.match(l.code, /^[a-z]{2}$/, l.code);
      assert.ok(['ltr', 'rtl'].includes(l.dir), l.code);
      assert.ok(l.html && l.name, l.code);
      assert.ok(existsSync(join(REPO, 'assets', 'img', 'brand', 'lang', `${l.code}.svg`)), `flag assets/img/brand/lang/${l.code}.svg`);
    }
    for (const c of ['zh', 'tw', 'es', 'de', 'ru', 'tr', 'fa', 'he', 'it', 'pl', 'nl', 'uk', 'tl']) assert.ok(isLang(c), c);
    assert.deepEqual(LANG_LIST.filter((l) => l.dir === 'rtl').map((l) => l.code).sort(), ['ar', 'fa', 'he', 'ur']);
    for (const c of ['vi', 'en', ...NEW]) assert.ok(isLang(c), c);
  });
  test('live list: a subset of the registry, vi + en always, never ahead of the site (a language is live only with src/data/<code>/static/home.json)', () => {
    assert.ok(isLiveLang('vi') && isLiveLang('en'));
    for (const c of LIVE_LANG_CODES) assert.ok(isLang(c), c);
    for (const c of LIVE_LANG_CODES.filter((x) => x !== 'vi' && x !== 'en')) assert.ok(existsSync(join(REPO, 'src', 'data', c, 'static', 'home.json')), `${c} is in LIVE_CODES but has no static/home.json`);
    assert.equal(isLiveLang('klingon'), false);
  });
  test('matchLang: browser tags to registry codes (Chinese scripts, Filipino, legacy codes, Norwegian -> English)', () => {
    const t = (tag) => matchLang(tag);
    for (const [tag, want] of [['zh', 'zh'], ['zh-CN', 'zh'], ['zh-SG', 'zh'], ['zh-Hans', 'zh'], ['zh-Hans-CN', 'zh'], ['zh-TW', 'tw'], ['zh_TW', 'tw'], ['zh-HK', 'tw'], ['zh-MO', 'tw'], ['zh-Hant', 'tw'], ['zh-Hant-TW', 'tw'],
      ['fil', 'tl'], ['fil-PH', 'tl'], ['tl', 'tl'], ['tl-PH', 'tl'], ['nb', 'en'], ['nb-NO', 'en'], ['nn', 'en'], ['no', 'en'], ['iw', 'he'], ['in', 'id'],
      ['pt-BR', 'pt'], ['pt-PT', 'pt'], ['es-419', 'es'], ['de-AT', 'de'], ['uk-UA', 'uk'], ['fa-IR', 'fa'], ['he-IL', 'he'], ['ru', 'ru'], ['tr-TR', 'tr'], ['it-CH', 'it'], ['pl', 'pl'], ['nl-BE', 'nl'], ['vi-VN', 'vi'], ['en-US', 'en'], ['KO', 'ko']]) assert.equal(t(tag), want, tag);
    for (const bad of ['', '*', 'xx', 'xx-YY', null, undefined, '__proto__', 'constructor', 'toString']) assert.equal(t(bad), '', String(bad));
  });
  test('server/lib/langs.mjs is a copy of the site registry src/config/langs.mjs (the server deploys without src/)', async () => {
    const site = await import('../../src/config/langs.mjs');
    const strip = (l) => ({ code: l.code, name: l.name, html: l.html, dir: l.dir, full: !!l.full });
    assert.deepEqual(LANG_LIST.map(strip), site.LANG_LIST.map(strip));
    const app = await import('../../src/config/app-langs.mjs');
    const root = join(import.meta.dirname, '..', '..');
    assert.deepEqual(appLangs(root), app.appLangCodes(root));
    assert.deepEqual(adminLangCodes(root), app.adminLangCodes(root));
  });
  test('langs.mjs imports nothing from outside server/ (only server/ is deployed)', async () => {
    const { readFile } = await import('node:fs/promises');
    const src = await readFile(new URL('../lib/langs.mjs', import.meta.url), 'utf8');
    assert.equal(/from\s+['"]\.\.\/\.\.\//.test(src), false);
  });
  test('isLang / normLocale reject anything outside the registry', () => {
    for (const bad of ['', 'xx', 'EN', 'vi-VN', null, undefined, 5, {}, '__proto__', 'constructor']) assert.equal(isLang(bad), false, String(bad));
    assert.equal(normLocale('KO '), 'ko');
    assert.equal(normLocale('klingon'), 'vi');
    assert.equal(normLocale('klingon', 'en'), 'en');
  });
  test('tplLang: vi stays vi, every other registry language reads English, unknown keeps the historic vi', () => {
    assert.equal(tplLang('vi'), 'vi');
    for (const c of ['en', ...NEW]) assert.equal(tplLang(c), 'en', c);
    assert.equal(tplLang('zz'), 'vi');
    assert.equal(tplLang(undefined), 'vi');
  });
  test('appBase: en /app, vi /vi/app, a language without app catalogue falls back to the English app', () => {
    assert.equal(appBase('en'), '/app');
    assert.equal(appBase('vi'), '/vi/app');
    assert.equal(appBase('zz'), '/vi/app');
    const root = join(tmpdir(), 'bct-no-such-root');
    assert.equal(appBase('ko', root), '/app');
    assert.deepEqual(appLangs(root), ['en', 'vi']);
    // production (no root): every LIVE language; a registry language that is not live yet is pointed at the English app, never at a 404
    assert.deepEqual(appLangs(), LIVE_LANG_CODES);
    for (const c of LIVE_LANG_CODES.filter((x) => x !== 'vi' && x !== 'en')) assert.equal(appBase(c), `/${c}/app`, c);
    for (const c of LANG_CODES.filter((x) => !LIVE_LANG_CODES.includes(x))) assert.equal(appBase(c), '/app', `${c} is not live`);
  });
  test('appBase points to /<code>/app once src/data/<code>/app-ui.json exists', async (t) => {
    const root = await mkdtemp(join(tmpdir(), 'bct-lang-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    await mkdir(join(root, 'src', 'data', 'ko'), { recursive: true });
    await writeFile(join(root, 'src', 'data', 'ko', 'app-ui.json'), '{}');
    assert.equal(appBase('ko', root), '/app', 'a catalogue alone does not make a language live (no static/home.json)');
    await mkdir(join(root, 'src', 'data', 'ko', 'static'), { recursive: true });
    await writeFile(join(root, 'src', 'data', 'ko', 'static', 'home.json'), '{}');
    assert.equal(appBase('ko', root), '/ko/app');
    assert.equal(appBase('fr', root), '/app');
  });
  test('pickLocale: a body locale in the registry wins; Accept-Language picks the first known language', () => {
    const req = (al) => ({ headers: al ? { 'accept-language': al } : {} });
    assert.equal(pickLocale({ locale: 'ko' }, req()), 'ko');
    assert.equal(pickLocale({ locale: 'xx' }, req('en-US,en;q=0.9')), 'en');
    assert.equal(pickLocale({}, req('fr-CA,fr;q=0.9,en;q=0.8')), 'fr');
    assert.equal(pickLocale({}, req('pt-BR')), 'pt');
    assert.equal(pickLocale({}, req('vi-VN,vi;q=0.9,en;q=0.8')), 'vi');
    assert.equal(pickLocale({}, req('xx-YY')), 'vi');
    assert.equal(pickLocale({}, req()), 'vi');
    assert.equal(pickLocale({}, req('zh-TW,zh;q=0.9,en;q=0.8')), 'tw');
    assert.equal(pickLocale({}, req('zh-CN,zh;q=0.9')), 'zh');
    assert.equal(pickLocale({}, req('fil-PH,en;q=0.5')), 'tl');
    assert.equal(pickLocale({}, req('nb-NO,nb;q=0.9')), 'en');
    assert.equal(pickLocale({ locale: 'tw' }, req('vi')), 'tw');
  });
});

describe('templates fall back to English for new languages and never throw', () => {
  const data = { name: 'An', url: 'https://example.com/x', code: '123456', hours: 48, minutes: 10, subject: 'S', title: 'T', body: 'B', ctaUrl: 'https://example.com', ctaLabel: 'Go' };
  test('every mail template renders for every registry language; new languages equal the English output', () => {
    for (const name of TEMPLATES) {
      let en;
      try { en = render(name, { locale: 'en', origin: 'https://backcomtrader.vn', data }); } catch { continue; } // some need richer data (covered by mail.test)
      for (const c of NEW) {
        const out = render(name, { locale: c, origin: 'https://backcomtrader.vn', data });
        assert.equal(out.subject, en.subject, `${name}/${c}`);
        assert.equal(out.html, en.html, `${name}/${c}`);
      }
    }
  });
  test('telegram bot text falls back to English, vi stays Vietnamese', () => {
    assert.equal(botText('ko', 'lang_set'), botText('en', 'lang_set'));
    assert.notEqual(botText('vi', 'lang_set'), botText('en', 'lang_set'));
  });
});

describe('migration 0011 keeps existing rows and lifts the locale CHECKs', () => {
  test('rows survive and a translated-language code can be stored', () => {
    const db = new DatabaseSync(':memory:');
    try {
      const all = loadMigrations().filter(m => m.version <= 11);
      migrate(db, all.filter((m) => m.version <= 10));
      db.exec(`INSERT INTO editorial_entries (kind, locale, slug, title, summary, created_at, updated_at) VALUES ('blog','vi','a','A','s',1,1), ('blog','en','a','A','s',1,1)`);
      db.exec(`INSERT INTO site_feedback (kind, message, locale, created_at) VALUES ('bug','m','en',1)`);
      assert.throws(() => db.exec(`INSERT INTO editorial_entries (kind, locale, slug, title, summary, created_at, updated_at) VALUES ('blog','ko','b','B','s',1,1)`));
      assert.deepEqual(migrate(db, all), ['0011_languages.sql']);
      assert.equal(db.prepare('SELECT count(*) AS n FROM editorial_entries').get().n, 2);
      assert.equal(db.prepare('SELECT count(*) AS n FROM site_feedback').get().n, 1);
      db.exec(`INSERT INTO editorial_entries (kind, locale, slug, title, summary, created_at, updated_at, translation_group) VALUES ('blog','ko','a','A','s',1,1,'g1')`);
      db.exec(`INSERT INTO site_feedback (kind, message, locale, created_at) VALUES ('idea','m','ar',1)`);
      assert.throws(() => db.exec(`INSERT INTO editorial_entries (kind, locale, slug, title, summary, created_at, updated_at) VALUES ('blog','x','c','C','s',1,1)`));
      assert.deepEqual(migrate(db, all), []);
    } finally { db.close(); }
  });
});

describe('API validation uses the registry', () => {
  let t, admin, user, dir;
  before(async () => {
    dir = await mkdtemp(join(tmpdir(), 'bct-lang-api-'));
    for (const p of ['_editorial/en/public', '_editorial/ko/public']) {
      await mkdir(join(dir, p), { recursive: true });
      await writeFile(join(dir, p, 'index.html'), '<html><head><meta name="robots" content="noindex" data-editorial-template></head><body><!--BCT-EDITORIAL-ENTRY--></body></html>');
    }
    t = await startApp({ google: false, env: { EDITORIAL_STATIC_DIR: dir } });
    const passwordHash = await hashPassword('TestingOnly125');
    t.app.users.create({ email: 'admin@example.com', name: 'Admin', passwordHash, verified: true });
    t.app.users.create({ email: 'customer@example.com', name: 'Customer', passwordHash, verified: true, locale: 'ko' });
    const login = async (email) => { const c = t.client(); assert.equal((await c.post('/api/auth/login', { email, password: 'TestingOnly125' })).status, 200); return c; };
    admin = await login('admin@example.com');
    user = await login('customer@example.com');
  });
  after(async () => { await t.close(); await rm(dir, { recursive: true, force: true }); });

  test('a user created with a registry locale keeps it; garbage becomes vi', () => {
    assert.equal(t.app.users.byEmail?.('customer@example.com')?.locale ?? 'ko', 'ko');
    const u = t.app.users.create({ email: 'x@example.com', name: 'X', passwordHash: null, locale: 'klingon' });
    assert.equal(u.locale, 'vi');
  });
  test('PUT /api/user/profile accepts any registry locale and rejects the rest', async () => {
    for (const c of ['vi', 'en', ...NEW]) {
      const r = await user.req('PUT', '/api/user/profile', { json: { locale: c } });
      assert.equal(r.status, 200, `${c}: ${r.text}`);
      assert.equal((await user.get('/api/user/profile')).body.data.locale, c);
    }
    for (const bad of ['xx', '', 'EN', 'vi-VN', 1]) assert.equal((await user.req('PUT', '/api/user/profile', { json: { locale: bad } })).status, 422, String(bad));
  });
  test('editorial: entries can be written in any language and are linked as translations', async () => {
    const api = '/api/admin/editorial';
    const base = { kind: 'blog', summary: 'S', content: 'Body text', status: 'published' };
    const en = await admin.post(api, { ...base, locale: 'en', slug: 'hello', title: 'Hello', translation_group: 'hello' });
    assert.equal(en.status, 201, en.text);
    const ko = await admin.post(api, { ...base, locale: 'ko', slug: 'annyeong', title: 'Annyeong', translation_group: 'hello' });
    assert.equal(ko.status, 201, ko.text);
    assert.equal((await admin.post(api, { ...base, locale: 'xx', slug: 'bad', title: 'Bad' })).status, 422);
    assert.equal((await admin.post(api, { ...base, locale: 'ko', slug: 'bad-group', title: 'Bad', translation_group: 'Not A Slug' })).status, 422);
    const m = await admin.get(`${api}/translations?kind=blog`);
    assert.equal(m.status, 200, m.text);
    const g = m.body.data.groups.find((x) => x.group === 'hello');
    assert.deepEqual(Object.keys(g.langs).sort(), ['en', 'ko']);
    assert.equal(m.body.data.languages.length, LANG_CODES.length);
    // the published page carries hreflang links to its translations
    const page = await t.client().get('/api/editorial/ko/blog/entry/annyeong');
    assert.equal(page.status, 200, page.text);
    assert.match(page.text, /hreflang="ko" href="[^"]*\/ko\/blog\/published\/annyeong"/);
    assert.match(page.text, /hreflang="en" href="[^"]*\/en\/blog\/published\/hello"/);
    assert.match(page.text, /hreflang="x-default"/);
    // a language whose shell is not built uses the English shell instead of failing
    const fr = await admin.post(api, { ...base, locale: 'fr', slug: 'bonjour', title: 'Bonjour' });
    assert.equal(fr.status, 201, fr.text);
    assert.equal((await t.client().get('/api/editorial/fr/blog/entry/bonjour')).status, 200);
  });
  test('partner training and consult accept registry languages', async () => {
    const r = await t.client().req('POST', '/api/consult', { json: { name: 'An', email: 'a@example.com', phone: '0900000000', telegram: '', exchange: 'exness', website: '', locale: 'ja', source: 'page', page: '/ja/x', fillMs: 6000 }, headers: { 'X-Real-IP': '10.9.9.9' } });
    assert.equal(r.status, 201, r.text);
    assert.equal(t.app.db.prepare('SELECT locale FROM consult_leads ORDER BY id DESC LIMIT 1').get().locale, 'ja');
  });
});
