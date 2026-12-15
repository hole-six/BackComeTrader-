// LIVE-ONLY languages of the static site (src/config/live-langs.mjs, src/lib/lang-pages.mjs): a language other than vi / en exists on the
// site only when src/data/<code>/static/home.json exists. Not-live languages are invisible: switcher, hreflang, og:locale, stubs.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

delete process.env.BC_LIVE_LANGS; delete process.env.BC_LIVE_ONLY;
const REPO = join(import.meta.dirname, '..', '..');
const SRC = (p) => pathToFileURL(join(REPO, 'src', p)).href;
const { liveLangCodes, liveNewLangCodes, isLiveLang, forcedLive, resetLiveLangs, liveLangCodesInDist } = await import(SRC('config/live-langs.mjs'));
const { LANG_LIST } = await import(SRC('config/langs.mjs'));
const LP = await import(SRC('lib/lang-pages.mjs'));
const NEW13 = ['zh', 'tw', 'es', 'de', 'ru', 'tr', 'fa', 'he', 'it', 'pl', 'nl', 'uk', 'tl'];

const tmpRoot = async (t, langs = []) => {
  const root = await mkdtemp(join(tmpdir(), 'bct-live-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const c of langs) { await mkdir(join(root, 'src', 'data', c, 'static'), { recursive: true }); await writeFile(join(root, 'src', 'data', c, 'static', 'home.json'), '{}'); }
  return root;
};

describe('liveLangCodes: vi + en always, the rest only with static/home.json', () => {
  test('an empty tree has vi and en only; a language goes live the moment its home.json exists', async (t) => {
    const root = await tmpRoot(t);
    assert.deepEqual(liveLangCodes(root), ['en', 'vi']);
    const root2 = await tmpRoot(t, ['ko', 'zh']);
    assert.deepEqual(liveLangCodes(root2), ['en', 'vi', 'ko', 'zh'], 'registry order, not creation order');
    assert.deepEqual(liveNewLangCodes(root2), ['ko', 'zh']);
    assert.equal(isLiveLang('ko', root2), true);
    assert.equal(isLiveLang('fr', root2), false);
  });
  test('other data without home.json does not make a language live (translators can work for weeks)', async (t) => {
    const root = await tmpRoot(t);
    await mkdir(join(root, 'src', 'data', 'tr', 'static'), { recursive: true });
    for (const f of ['static/about-us.json', 'ui.json', 'app-ui.json', 'admin-ui.json', 'ui-js.json']) await writeFile(join(root, 'src', 'data', 'tr', f), '{}');
    assert.equal(isLiveLang('tr', root), false);
    assert.equal(LP.hasStatic('tr', 'about-us', root), false, 'hasStatic is false for a language that is not live');
    assert.equal(LP.hasData('tr', 'ui.json', root), false);
    assert.equal(LP.hasHome('tr', root), false);
    assert.deepEqual(LP.homeFallbacks(root), { en: '/en', vi: '/vi' });
  });
  test('hasStatic / hasHome / homeFallbacks follow home.json', async (t) => {
    const root = await tmpRoot(t, ['de']);
    await writeFile(join(root, 'src', 'data', 'de', 'static', 'about-us.json'), '{}');
    LP.resetLangCache();
    assert.equal(LP.hasStatic('de', 'about-us', root), true);
    assert.equal(LP.hasStatic('de', 'privacy-policy', root), false);
    assert.equal(LP.hasHome('de', root), true);
    assert.equal(LP.hasHome('vi', root) && LP.hasHome('en', root), true);
    assert.deepEqual(LP.homeFallbacks(root), { en: '/en', vi: '/vi', de: '/de' });
    LP.resetLangCache();
  });
  test('BC_LIVE_LANGS adds languages, BC_LIVE_ONLY pins the set; both are parsed leniently', () => {
    assert.deepEqual(forcedLive('all'), { all: true, codes: new Set() });
    assert.deepEqual([...forcedLive('zh, tw ,xx').codes], ['zh', 'tw'], 'unknown codes are dropped');
    assert.equal(forcedLive('').all, false);
    const run = (env) => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `import { liveLangCodes } from ${JSON.stringify(SRC('config/live-langs.mjs'))}; console.log(JSON.stringify(liveLangCodes()))`], { env: { ...process.env, ...env }, encoding: 'utf8' }));
    assert.equal(run({ BC_LIVE_LANGS: 'all' }).length, LANG_LIST.length);
    assert.deepEqual(run({ BC_LIVE_ONLY: 'ko,fr' }), ['en', 'vi', 'ko', 'fr']);
    assert.deepEqual(run({ BC_LIVE_ONLY: '' }), ['en', 'vi']);
  });
  test('liveLangCodesInDist reads the built site: vi, en and every language folder with an index.html', async (t) => {
    const dist = await mkdtemp(join(tmpdir(), 'bct-dist-'));
    t.after(() => rm(dist, { recursive: true, force: true }));
    for (const c of ['ko', 'tw']) { await mkdir(join(dist, c), { recursive: true }); await writeFile(join(dist, c, 'index.html'), '<html></html>'); }
    await mkdir(join(dist, 'zh'), { recursive: true }); // folder without index.html: not live
    assert.deepEqual(liveLangCodesInDist(dist), ['en', 'vi', 'ko', 'tw']);
  });
});

describe('locale mapping: og:locale, hreflang, <html lang>', () => {
  test('og:locale of the 13 new languages (and every older one) is defined', () => {
    assert.deepEqual(Object.fromEntries(NEW13.map((c) => [c, LP.ogLocale(c)])), { zh: 'zh_CN', tw: 'zh_TW', es: 'es_ES', de: 'de_DE', ru: 'ru_RU', tr: 'tr_TR', fa: 'fa_IR', he: 'he_IL', it: 'it_IT', pl: 'pl_PL', nl: 'nl_NL', uk: 'uk_UA', tl: 'fil_PH' });
    for (const l of LANG_LIST) assert.ok(LP.OG_LOCALES[l.code], `OG_LOCALES.${l.code}`);
  });
  test('hreflang = the registry html value (zh-CN, zh-TW, fil ...)', () => {
    assert.equal(LP.hreflangOf('zh'), 'zh-CN');
    assert.equal(LP.hreflangOf('tw'), 'zh-TW');
    assert.equal(LP.hreflangOf('tl'), 'fil');
    assert.equal(LP.hreflangOf('pt'), 'pt-BR');
    assert.equal(LP.hreflangOf('x-default'), 'x-default');
  });
  test('langCodeOfHtml maps <html lang> back to the site code (zh-TW -> tw, fil -> tl, not the first two letters)', () => {
    for (const [tag, want] of [['vi-VN', 'vi'], ['vi', 'vi'], ['en', 'en'], ['zh-CN', 'zh'], ['zh-TW', 'tw'], ['fil', 'tl'], ['pt-BR', 'pt'], ['he', 'he'], ['fa', 'fa'], ['uk', 'uk'], ['', '']]) assert.equal(LP.langCodeOfHtml(tag), want, tag);
  });
});

describe('a build that has every language live (BC_LIVE_LANGS=all) lists all of them; the real build lists the live ones only', () => {
  const probe = (env) => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `
    const { header } = await import(${JSON.stringify(SRC('layout/chrome.mjs'))});
    const seo = await import(${JSON.stringify(SRC('lib/seo.mjs'))});
    const html = header({ lang: 'en', url: '/en', alternates: { en: '/en', vi: '/vi' }, chrome: 'full', homeFallback: {} });
    const grid = [...html.matchAll(/<ul class="bc-lang-menu">(.*?)<\\/ul>/g)][0][1];
    const codes = [...grid.matchAll(/bc-flag--(\\w+)/g)].map((m) => m[1]);
    const alts = seo.normalizeAlternates({ vi: '/vi', en: '/en', zh: '/zh', tw: '/tw', tl: '/tl', he: '/he' });
    const meta = seo.metaTags({ lang: 'en', url: '/en', alternates: { vi: '/vi', en: '/en', tw: '/tw', tl: '/tl' }, full: true });
    console.log(JSON.stringify({ codes, alts, ogAlt: [...meta.matchAll(/og:locale:alternate" content="([^"]+)"/g)].map((m) => m[1]), live: seo.LANGS }));
  `], { env: { ...process.env, ...env }, encoding: 'utf8', cwd: REPO }));

  test('BC_LIVE_LANGS=all: 28 switcher items in registry order, hreflang + og:locale:alternate for the new languages', () => {
    const r = probe({ BC_LIVE_LANGS: 'all' });
    assert.deepEqual(r.codes, LANG_LIST.map((l) => l.code));
    assert.equal(r.codes.length, 28);
    assert.deepEqual(Object.keys(r.alts), ['vi', 'en', 'zh-CN', 'zh-TW', 'he', 'fil', 'x-default']);
    assert.deepEqual(r.ogAlt.sort(), ['fil_PH', 'vi_VN', 'zh_TW']);
  });
  test('only vi, en and ko live: the switcher shows three languages and hreflang drops everything else', () => {
    const r = probe({ BC_LIVE_ONLY: 'ko' });
    assert.deepEqual(r.codes, ['en', 'vi', 'ko']);
    assert.deepEqual(r.live, ['vi', 'en', 'ko']);
    assert.deepEqual(Object.keys(r.alts), ['vi', 'en', 'x-default'], 'zh / tw / tl / he are not live: no hreflang alternate');
    assert.deepEqual(r.ogAlt, ['vi_VN'], 'no og:locale:alternate for a language that is not live');
  });
});

after(() => resetLiveLangs());

test('every registry language that is live on the site has its flag file', () => {
  for (const c of liveLangCodes(REPO)) assert.ok(existsSync(join(REPO, 'assets', 'img', 'brand', 'lang', `${c}.svg`)), c);
});
