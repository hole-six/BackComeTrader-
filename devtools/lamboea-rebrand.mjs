import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRAND, CONTACT, EA_NAME, renameEa } from '../src/config/brand.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const [installation, destination, mode] = process.argv.slice(2);
if (!installation || !destination) {
  throw new Error('Usage: node devtools/lamboea-rebrand.mjs <installed LamboEA directory> <new output directory> [--qa|--demo]');
}
if (mode && !['--qa', '--demo'].includes(mode)) throw new Error('Unknown build mode.');
const source = resolve(installation);
const output = resolve(destination);
const sourceAsar = join(source, 'resources', 'app.asar');
if (existsSync(output) || output.toLowerCase().startsWith(source.toLowerCase() + '\\')) {
  throw new Error('Choose a new directory outside the installed application.');
}

const archive = readFileSync(sourceAsar);
const header = JSON.parse(archive.toString('utf8', 16, 16 + archive.readUInt32LE(12)));
const dataOffset = 8 + archive.readUInt32LE(4);

function* entries(tree, prefix = '') {
  for (const [name, entry] of Object.entries(tree.files)) {
    if (/[\\/:]/.test(name) || name === '.' || name === '..') throw new Error('Invalid archive entry');
    const path = prefix ? `${prefix}/${name}` : name;
    if (entry.files) yield* entries(entry, path);
    else yield [path, entry];
  }
}

function extract(path, entry) {
  if (entry.link) throw new Error(`Unexpected archive link: ${path}`);
  if (entry.unpacked) return readFileSync(join(sourceAsar + '.unpacked', path));
  const start = dataOffset + Number(entry.offset);
  if (!Number.isSafeInteger(start) || start < dataOffset || start + entry.size > archive.length) {
    throw new Error(`Invalid archive offset: ${path}`);
  }
  return archive.subarray(start, start + entry.size);
}

function replaceOnce(content, before, after) {
  const position = content.indexOf(before);
  if (position < 0 || content.indexOf(before, position + before.length) >= 0) {
    throw new Error(`Unexpected release layout for: ${before}`);
  }
  return content.slice(0, position) + after + content.slice(position + before.length);
}

const files = new Map([...entries(header)].map(([path, entry]) => [path, extract(path, entry)]));
const manifest = JSON.parse(files.get('package.json'));
if (manifest.name !== 'lamboea' || manifest.version !== '1.0.0') throw new Error('Expected LamboEA 1.0.0.');
manifest.productName = EA_NAME;
manifest.author = 'BackComTrader';
manifest.description = `${EA_NAME} · BackComTrader · MT5`;
files.set('package.json', JSON.stringify(manifest, null, 2) + '\n');
const renderer = 'out/renderer/';
const entry = renderer + 'index.html';
const html = files.get(entry).toString();
const stylesheet = renderer + html.match(/href="\.\/([^"]+\.css)"/)[1];
const javascript = renderer + html.match(/src="\.\/([^"]+\.js)"/)[1];
const stylesheetLink = html.match(/<link rel="stylesheet"[^>]*>/)[0];
const css = files.get(stylesheet).toString();
const palette = [
  ['141 255 8', '255 199 44'], ['#8dff08', '#ffc72c'],
  ['8 255 181', '52 211 153'], ['#08ffb5', '#34d399'],
  ['#070806', '#0b0b0c'], ['#f5f7f1', '#f7f6f2'],
  ['245 247 241', '247 246 242'], ['157 162 150', '175 173 180'],
  ['123 129 116', '146 143 153'],
];
const themedCss = palette.reduce((result, [original, brand]) => result.replaceAll(original, brand), css);
if (themedCss === css) throw new Error('Expected to find the original app palette.');
files.set(stylesheet, themedCss);
files.set(entry, replaceOnce(
  replaceOnce(html, '<title>LamboEA</title>', `<title>${EA_NAME} · BackComTrader</title>`),
  stylesheetLink,
  stylesheetLink + '\n    <link rel="stylesheet" href="./backcomtrader.css">'
));
const js = files.get(javascript).toString();
const oldBrand = '(0,J.jsx)(q,{size:34})';
const newBrand = '(0,J.jsx)(\x60img\x60,{src:\x60./backcomtrader-mark.svg\x60,alt:\x60\x60,width:34,height:34,className:\x60bct-mark\x60})';
const withSidebarMark = replaceOnce(js, oldBrand, newBrand);
const withSignInMark = replaceOnce(withSidebarMark, '(0,Y.jsx)(q,{size:52})',
  newBrand.replace('J.jsx', 'Y.jsx').replaceAll('34', '52'));
const wordmark = (scope, size) => `(0,${scope}.jsx)("span",{className:"bct-wordmark bct-wordmark--${size}",children:"${EA_NAME}"})`;
const navWordmark = replaceOnce(withSignInMark, '(0,J.jsx)(sp,{height:12,className:\x60text-white\x60})', wordmark('J', 'nav'));
const signInWordmark = replaceOnce(navWordmark, '(0,Y.jsx)(sp,{height:19,className:\x60text-white\x60})', wordmark('Y', 'hero'));
const supportPages = ['vi', 'en'].map((lang) => BRAND.origin + '/' + lang + '/contact-us');
const supportCall = 'S(' + supportPages.map((url) => JSON.stringify(url)).join(',') + ')';
let brandedRenderer = replaceOnce(signInWordmark,
  'S(\x60Nhắn \x24{pp.ten}\x60,\x60Message \x24{pp.ten}\x60)',
  'S("Chat qua Telegram","Chat on Telegram")');
brandedRenderer = replaceOnce(brandedRenderer, 'c&&(0,J.jsxs)(\x60button\x60,{type:\x60button\x60,onClick:()=>void window.lambo.app.openLink(c.url),title:S(c.mo.vi,c.mo.en)',
  '(0,J.jsxs)(\x60button\x60,{type:\x60button\x60,onClick:()=>void window.lambo.app.openLink(' + supportCall + ')');
brandedRenderer = replaceOnce(brandedRenderer, '\x60Telegram \x60,c.ten', 'S("Kênh liên hệ","Contact options")');
const layoutHooks = [
  ['\x60app-bg flex h-full\x60,x?', '\x60app-bg bct-workspace flex h-full\x60,x?'],
  ['\x60gap-3 p-3\x60),children:[!x', '\x60bct-workspace--docked\x60),children:[!x'],
  ['\x60flex w-[232px] shrink-0\x60', '\x60bct-sidebar flex shrink-0\x60'],
  ['\x60lg-glass flex min-h-0 grow flex-col rounded-[28px] px-2.5 pb-2.5 pt-5\x60', '\x60bct-dock flex min-h-0 grow flex-col\x60'],
  ['\x60mb-6 flex shrink-0 items-center gap-2.5 px-3 [@media(max-height:780px)]:mb-4\x60', '\x60bct-masthead flex shrink-0 items-center\x60'],
  ['\x60lg-glass drag relative z-30 flex min-h-14 items-center gap-3 rounded-2xl py-2 pl-3.5 pr-2\x60', '\x60bct-topbar drag relative z-30 flex min-h-14 items-center gap-3 py-2 pl-3.5 pr-2\x60'],
  ['\x60dash-enter mx-auto flex w-full flex-col\x60', '\x60dash-enter bct-content mx-auto flex w-full flex-col\x60'],
  ['\x60grid w-full max-w-[980px] grid-cols-1 items-center gap-10 lg:grid-cols-[1.05fr_1fr]\x60', '\x60bct-signin grid w-full grid-cols-1 items-stretch\x60'],
  ['\x60hidden flex-col gap-7 lg:flex\x60', '\x60bct-signin-story flex flex-col\x60'],
  ['\x60lg-glass rounded-[24px] p-7\x60', '\x60bct-signin-panel\x60'],
  ['S(\x60Giao Dịch An Toàn Hơn, Nhận Đủ Hoàn Phí\x60,\x60Trade Safer, Collect Every Rebate\x60)', 'S("Không gian làm việc MT5","Your MT5 workspace")'],
  ['\x60max-w-[18ch] text-[34px] font-bold leading-[1.15] tracking-[-0.02em]\x60', '\x60bct-signin-headline\x60'],
  ['\x60flex flex-wrap items-stretch gap-5\x60,children:[(0,X.jsx)(ne,{className:\x60flex-[2_1_520px]\x60,children:', '\x60bct-home-lead\x60,children:[(0,X.jsx)(ne,{className:\x60bct-home-intro\x60,children:'],
  ['\x60grid grid-cols-[repeat(auto-fit,minmax(min(112px,100%),1fr))] gap-2.5\x60', '\x60bct-home-shortcuts grid grid-cols-[repeat(auto-fit,minmax(min(112px,100%),1fr))] gap-2.5\x60'],
  ['"aria-labelledby":\x60h-reb\x60,className:\x60relative flex', '"aria-labelledby":\x60h-reb\x60,className:\x60bct-payout relative flex'],
  ['"aria-labelledby":\x60h-missed\x60,className:\x60flex', '"aria-labelledby":\x60h-missed\x60,className:\x60bct-opportunities flex'],
];
for (const [before, after] of layoutHooks) brandedRenderer = replaceOnce(brandedRenderer, before, after);
files.set(javascript, brandedRenderer);
files.set(renderer + 'backcomtrader-mark.svg', readFileSync(join(repo, 'assets/img/brand/logo-mark.svg')));
files.set(renderer + 'backcomtrader.css', readFileSync(new URL('./lamboea-rebrand.css', import.meta.url)));

const mainPath = 'out/main/index.js';
let main = files.get(mainPath).toString();
const showcaseCredential = main.match(/var XEM_TK = \{[^}]*\bpass:\s*"([^"]+)"[^}]*\};/)?.[1];
if (!showcaseCredential) throw new Error('Expected a legacy showcase credential to remove.');
main = replaceOnce(main, 'let electron_updater = require("electron-updater");', [
  'let electron_updater = require("electron-updater");',
  'const brandedProfile = node_path.join(electron.app.getPath("appData"), ' +
    JSON.stringify(mode ? 'LamboEA BackComTrader' : 'Nam Anh EA Production') + ');',
  'node_fs.mkdirSync(brandedProfile, { recursive: true });',
  'electron.app.setPath("userData", brandedProfile);',
].join('\n'));
main = replaceOnce(main, 'backgroundColor: "#070806"', 'backgroundColor: "#090B0E"');
main = replaceOnce(main, 'title: "LamboEA",\n\t\t...electron.app', `title: "${EA_NAME} · BackComTrader",\n\t\t...electron.app`);
main = replaceOnce(main, 'tray.setToolTip("LamboEA");', `tray.setToolTip("${EA_NAME}");`);
main = replaceOnce(main, 'if (!SNAPSHOT || process.env["LAMBO_UPDATE_TEST"]) startUpdater();', '// This build has no BackComTrader update channel.');
main = replaceOnce(main, 'return url === HO_TRO_TELEGRAM.url || CONG_DONG.some((n) => n.url === url);',
  'return ' + JSON.stringify(supportPages) + '.includes(url) || url === HO_TRO_TELEGRAM.url || CONG_DONG.some((n) => n.url === url);');
if (!mode) {
  main = replaceOnce(main, 'var FAKE = !electron.app.isPackaged && !!process.env["LAMBO_FAKE"];', 'var FAKE = false;');
  main = replaceOnce(main, 'var SNAPSHOT = !electron.app.isPackaged && !!process.env["LAMBO_SNAPSHOT"];', 'var SNAPSHOT = false;');
  const fixtureStart = main.indexOf('//#region src/main/fake.ts');
  const fixtureEnd = main.indexOf('//#region src/main/session.ts', fixtureStart);
  if (fixtureStart < 0 || fixtureEnd < 0) throw new Error('Could not locate the legacy MT5 fixtures.');
  main = main.slice(0, fixtureStart) + main.slice(fixtureEnd);
  main = replaceOnce(main, 'var BASE = "https://app.backcom.io".replace(/\\/+$/, "");',
    'var BASE = ' + JSON.stringify(BRAND.origin) + ';');
  const legacyHandlers = [
    'electron.ipcMain.handle("auth:status", () => status());',
    'electron.ipcMain.handle("auth:renew", () => endSession("renew"));',
    'electron.ipcMain.handle("auth:login", (_e, input) => login(input));',
    'electron.ipcMain.handle("auth:logout", () => logout());',
    'electron.ipcMain.handle("auth:unlockStaging", (_e, password) => unlockStaging(password));',
    'electron.ipcMain.handle("data:overview", () => overview());',
  ].join('\n\t');
  const sessionHandlers = [
    'const desktop = require("./nam-anh-ea-session.cjs").createSession({ origin: BASE, lang: appLang, brokerKey: exchangeKey });',
    'electron.ipcMain.handle("auth:status", desktop.status);',
    'electron.ipcMain.handle("auth:renew", () => desktop.logout("renew"));',
    'electron.ipcMain.handle("auth:login", (_e, input) => desktop.login(input));',
    'electron.ipcMain.handle("auth:logout", () => desktop.logout());',
    'electron.ipcMain.handle("data:overview", desktop.overview);',
  ].join('\n\t');
  main = replaceOnce(main, legacyHandlers, sessionHandlers);
  const userFixture = main.indexOf('var fakeUser = {');
  const registerIpc = main.indexOf('function registerBackcomIpc()', userFixture);
  const fixtureIpc = main.indexOf('\n\tif (FAKE) {', registerIpc);
  const liveIpc = main.indexOf('\n\tconst desktop = require(', fixtureIpc);
  if ([userFixture, registerIpc, fixtureIpc, liveIpc].some((position) => position < 0)) {
    throw new Error('Could not separate the demo authentication paths.');
  }
  main = main.slice(0, userFixture) + main.slice(registerIpc, fixtureIpc) + main.slice(liveIpc);
  main = replaceOnce(main, 'if (typeof path === "string" && path.startsWith("/") && !path.startsWith("//")) electron.shell.openExternal(BASE + (appLang() === "vi" ? "/vi" : "") + path);', [
    'const routes = new Map([["/dashboard","/dashboard"], ["/dashboard/forex-exchanges","/rebates/forex"], ["/dashboard/support","/support"], ["/register","/register"], ["/forgot-password","/forgot-password"]]);',
    'const target = routes.get(path);',
    'if (target) electron.shell.openExternal(BASE + (appLang() === "vi" ? "/vi/app" : "/app") + target);',
  ].join('\n\t\t'));
  main = replaceOnce(main, 'const remote = FAKE || !findBot(id)?.showcase ? null : await serverPerf(id);', 'const remote = null;');
  files.set('out/main/nam-anh-ea-session.cjs', readFileSync(new URL('./nam-anh-ea-session.cjs', import.meta.url)));
}
if (mode === '--qa' || mode === '--demo') {
  main = replaceOnce(main, 'var FAKE = !electron.app.isPackaged && !!process.env["LAMBO_FAKE"];', [
    ...(mode === '--qa' ? ['if (!process.env["LAMBO_SNAPSHOT"]) throw new Error("QA build requires LAMBO_SNAPSHOT.");'] : []),
    'var FAKE = true;',
    'globalThis.fetch = async () => { throw new Error("External request blocked in local demo."); };',
    ...(mode === '--demo' ? ['electron.shell.openExternal = async () => {};'] : []),
  ].join('\n'));
  main = replaceOnce(main, 'var SNAPSHOT = !electron.app.isPackaged && !!process.env["LAMBO_SNAPSHOT"];', 'var SNAPSHOT = true;');
  main = replaceOnce(main, 'capturePage()).toPNG());\n\t\t\t\t\telectron.app.quit();', 'capturePage()).toPNG());\n\t\t\t\t\telectron.app.exit(0);');
  main = replaceOnce(main, 'if (!electron.app.isPackaged) {\n\t\twin.webContents.on("console-message"', 'if (!electron.app.isPackaged || SNAPSHOT) {\n\t\twin.webContents.on("console-message"');
  main = replaceOnce(main, 'const screen = !electron.app.isPackaged ?', 'const screen = (!electron.app.isPackaged || SNAPSHOT) ?');
  main = replaceOnce(main, 'var DEV_LANG = electron.app.isPackaged ? void 0 : process.env["LAMBO_LANG"];', 'var DEV_LANG = process.env["LAMBO_LANG"];');
  main = replaceOnce(main, 'user: fakeUser,\n\t\t\texpiresAt: fakeExpires,',
    'user: process.env["LAMBO_QA_SIGN_IN"] ? null : fakeUser,\n\t\t\texpiresAt: fakeExpires,');
  main = replaceOnce(main, 'if (SNAPSHOT) electron.app.setPath("userData", (0, node_path.join)(electron.app.getPath("userData"), "dev-snapshot"));',
    'electron.app.setPath("userData", node_fs.mkdtempSync(node_path.join(require("node:os").tmpdir(), "lamboea-rea-profile-")));');
  main = replaceOnce(main, 'registerWindowIpc();\n\t\tregisterBackcomIpc();',
    'electron.session.defaultSession.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"] }, (_details, callback) => callback({ cancel: true }));\n\t\tregisterWindowIpc();\n\t\tregisterBackcomIpc();');
}
if (mode === '--demo') {
  main = replaceOnce(main, 'if (FAKE) {\n\t\tverified = new Set(fakeOverview()', 'if (FAKE) {\n\t\tlet demoSignedIn = false;\n\t\tverified = new Set(fakeOverview()');
  main = replaceOnce(main, 'user: process.env["LAMBO_QA_SIGN_IN"] ? null : fakeUser,', 'user: demoSignedIn ? fakeUser : null,');
  main = replaceOnce(main, 'electron.ipcMain.handle("auth:login", () => ({ ok: true }));', [
    'electron.ipcMain.handle("auth:login", (_event, input) => {',
    '  if (String(input?.email ?? "").trim().toLowerCase() !== "demo@nam-anh.example" || input?.password !== "NamAnhDemo2026!") {',
    '    return { ok: false, code: "invalid", message: tr("Sai thông tin tài khoản demo.", "Incorrect demo credentials.") };',
    '  }',
    '  demoSignedIn = true;',
    '  return { ok: true };',
    '});',
  ].join('\n'));
  main = replaceOnce(main, 'electron.ipcMain.handle("auth:logout", () => void 0);', 'electron.ipcMain.handle("auth:logout", () => { demoSignedIn = false; });');
  main = replaceOnce(main, 'electron.ipcMain.handle("auth:renew", () => void 0);', 'electron.ipcMain.handle("auth:renew", () => { demoSignedIn = false; });');
  files.set(javascript, replaceOnce(files.get(javascript),
    'S(\x60Dùng chính tài khoản Backcom.io của bạn.\x60,\x60Use your Backcom.io account.\x60)',
    'S("Bản demo cục bộ · Dùng tài khoản thử để xem giao diện.","Local demo · Sign in with the demo account.")'));
}
files.set(mainPath, main);

for (const [path, sourceFile] of files) {
  if (path !== mainPath && !(path.startsWith(renderer) && path.endsWith('.js'))) continue;
  let content = sourceFile.toString().replaceAll(showcaseCredential, '');
  content = content
    .replaceAll('https://t.me/jacklambo', CONTACT.telegram)
    .replaceAll('https://t.me/BackcomGlobal', CONTACT.telegram)
    .replaceAll('@jacklambo', '@backcomtradervn');
  if (path.startsWith(renderer)) {
    content = renameEa(content).replaceAll('by Backcom.io', 'by BackComTrader');
    if (!mode) content = content.replace(/(?<![\w./@-])Backcom\.io(?![\w/.-])/g, BRAND.name);
    if (path.includes('/Bots-')) {
      content = replaceOnce(content, 'E.pass]];return', 'E.pass]];if(!E.pass)return null;return');
      if (!mode) {
        content = replaceOnce(content, 'Se={"lambo-v10":pe}', 'Se={}');
        content = replaceOnce(content,
          'Bot do BackComTrader làm và tự chạy trước. Mỗi thẻ ghi rõ số nào là tiền thật, số nào là mô phỏng.',
          'Danh mục bot, yêu cầu cài đặt và rủi ro khi chạy trên MT5.');
        content = replaceOnce(content,
          'Bots built by BackComTrader and run with its own money first. Every card says which figures are live money and which are simulated.',
          'Bot catalog, installation requirements and risks for MT5.');
      }
    }
    if (!mode && path.includes('/bots-')) {
      content = replaceOnce(content, 'new Set(u.flatMap(e=>e.showcase?[e.showcase.login]:[]))',
        'u=u.map(({showcase,giaDinh,congCu,copy,von,mocSoSanh,vonGhiChu,...bot})=>({...bot,soChinh:{}})),new Set()');
    }
    if (!mode && path === javascript) {
      content = content
        .replaceAll('Hoàn Phí Tháng Này', 'Hoàn phí đã ghi có (USDT)')
        .replaceAll('Rebates This Month', 'Cashback credited (USDT)')
        .replaceAll('Hoàn Phí Tích Luỹ', 'Hoàn phí đã ghi có theo ngày')
        .replaceAll('Cumulative Rebates', 'Cashback credited by day');
    }
  }
  files.set(path, content);
}

const executableName = EA_NAME + (mode === '--demo' ? ' Demo' : '') + '.exe';
mkdirSync(output);
for (const name of readdirSync(source)) {
  if (name !== 'resources' && !name.startsWith('Uninstall ')) {
    cpSync(join(source, name), join(output, name === 'LamboEA.exe' ? executableName : name), { recursive: true });
  }
}
const resources = join(output, 'resources');
mkdirSync(resources);
for (const name of readdirSync(join(source, 'resources'))) {
  if (!['app.asar', 'app.asar.unpacked', 'app-update.yml'].includes(name)) {
    cpSync(join(source, 'resources', name), join(resources, name), { recursive: true });
  }
}
for (const [path, data] of files) {
  const target = join(resources, 'app', path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, data);
}
console.log(`${files.size} bundled files recovered. Launch ${join(output, executableName)}`);
