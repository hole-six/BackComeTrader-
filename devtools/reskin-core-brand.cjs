// reskin-core: builds the BackComTrader logo set (concept A "Return Loop" + monoline wordmark "BackComTrader")
// and rasterises icons / OG images with Playwright. Run from devtools/: node reskin-core-brand.cjs
// Outputs: assets/img/brand/* (svg + png + jpg), public/favicon.ico, public/site.webmanifest,
//          src/layout/logo.mjs (inline header/footer lockup used by chrome.mjs).
// Geometry: docs/brand/logo/README.md (64-unit mark grid, wordmark stroke 5.2 on a 30-unit cap height).
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'assets/img/brand');
const GOLD = '#FFC72C', INK = '#121110', PAPER = '#F7F6F2', TILE = '#16161A';

// ---------- mark (64 grid) ----------
const markPaths = (c, sw = 9, tri = 'M39.07 17.69L27.46 24.07L34.71 35.15Z') =>
  `<g fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 10.5V54"/><path stroke-linecap="butt" d="M20.34 44.79A14 14 0 1 0 37.38 26.54"/></g><path fill="${c}" stroke="${c}" stroke-width="2" stroke-linejoin="round" d="${tri}"/>`;
const FAV_TRI = 'M39.31 16.72L26.41 23.81L34.47 36.12Z';

// ---------- wordmark glyphs (local units, stroke 5.2, baseline 27.4, x-height top 11, cap top 2.6) ----------
// B a c k C o m: verbatim from docs/brand/logo/a-return-loop; T r d e: drawn on the same construction
// (e reuses the c terminal at 50 deg, d mirrors a with an ascender, r is a quarter-arc shoulder).
const BOWL = 'M2.6 19.2a8.2 8.2 0 1 0 16.4 0a8.2 8.2 0 1 0 -16.4 0';
const G = {
  B: 'M2.6 27.4V2.6H7.5A5.83 5.83 0 0 1 7.5 14.26H2.6M7.5 14.26H8.84A6.57 6.57 0 0 1 8.84 27.4H2.6',
  a: `${BOWL}M19 11V27.4`,
  c: 'M16.07 12.92A8.2 8.2 0 1 0 16.07 25.48',
  k: 'M2.6 2.6V27.4M15.88 11L2.6 20.84M8.71 16.31L16.28 27.4',
  C: 'M23.61 6.08A12.4 12.4 0 1 0 23.61 23.92',
  o: BOWL,
  m: 'M2.6 27.4V11M2.6 16.25A5.25 5.25 0 0 1 13.1 16.25V27.4M13.1 16.25A5.25 5.25 0 0 1 23.59 16.25V27.4',
  T: 'M2.6 2.6H20.6M11.6 2.6V27.4',
  r: 'M2.6 27.4V11M2.6 18.4A7.4 7.4 0 0 1 10 11H12.6',
  d: `${BOWL}M19 2.6V27.4`,
  e: 'M2.6 19.2H19A8.2 8.2 0 1 0 16.07 25.48',
};
const INKW = { B: 18.01, a: 21.6, c: 18.67, k: 18.88, C: 26.21, o: 21.6, m: 26.19, T: 23.2, r: 15.2, d: 21.6, e: 21.6 };
// advance from this glyph's origin to the next one (local units); first 6 from the concept file
const ADV = ['B', 21.51, 'a', 24.5, 'c', 21.17, 'k', 22.59, 'C', 28.91, 'o', 24.4, 'm', 27.8, 'T', 20.2, 'r', 17.6, 'a', 24.5, 'd', 24.5, 'e', 24.3, 'r'];
function wordmark({ x0, y0, s, color }) {
  let x = x0; const parts = [];
  for (let i = 0; i < ADV.length; i += 2) {
    const g = ADV[i];
    parts.push(`<path transform="translate(${+x.toFixed(2)} ${y0}) scale(${s})" d="${G[g]}"/>`);
    if (i + 1 < ADV.length) x += ADV[i + 1] * s;
    else x += INKW[g] * s;
  }
  return { svg: `<g fill="none" stroke="${color}" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round">${parts.join('')}</g>`, right: x };
}

const title = 'BackComTrader';
const svgDoc = (vb, body, label = title) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-label="${label}"><title>${label}</title>${body}</svg>`;
const r2 = (n) => +n.toFixed(2);

// horizontal lockups (mark scale .88, wordmark from x 69, y 14.75, scale .88 — as in the concept)
const wmH = (color) => wordmark({ x0: 69, y0: 14.75, s: 0.88, color });
const H_RIGHT = wmH(PAPER).right;
const hDark = svgDoc(`9.4 3.24 ${r2(H_RIGHT + 3.7 - 9.4)} 50.28`, `<g transform="scale(0.88)">${markPaths(GOLD)}</g>${wmH(PAPER).svg}`);
const tileMark = (glyph = INK) => `<rect x="2" y="2" width="60" height="60" rx="16" fill="${GOLD}"/><g transform="translate(9.6 9.6) scale(.7)">${markPaths(glyph)}</g>`;
const hLight = svgDoc(`-4.24 -4.24 ${r2(H_RIGHT + 3.7 + 4.24)} 64.8`, `<g transform="scale(0.88)">${tileMark()}</g>${wmH(INK).svg}`);

// stacked lockups: wordmark (scale .87) centred under the mark
const wmS = (color) => wordmark({ x0: 0, y0: 102, s: 0.87, color });
const S_W = wmS(PAPER).right; // ink right edge
const markX = r2((S_W - 64 * 1.38) / 2);
const sDark = svgDoc(`-5.74 6.49 ${r2(S_W + 11.48)} 127.35`, `<g transform="translate(${markX} 0) scale(1.38)">${markPaths(GOLD)}</g>${wmS(PAPER).svg}`);
const sLight = svgDoc(`-5.74 -5.24 ${r2(S_W + 11.48)} 139.08`, `<g transform="translate(${markX} 0) scale(1.38)">${tileMark()}</g>${wmS(INK).svg}`);

const mark = svgDoc('0 0 64 64', markPaths(GOLD), 'BackComTrader mark (Return Loop)');
const markMono = svgDoc('0 0 64 64', markPaths('currentColor'), 'BackComTrader mark (Return Loop)').replace('<svg ', '<svg fill="currentColor" ');
const appIcon = svgDoc('0 0 512 512', `<rect width="512" height="512" rx="116" fill="${GOLD}"/><g transform="translate(76 76) scale(5.625)">${markPaths(INK)}</g>`, 'BackComTrader app icon');
const appIconDark = svgDoc('0 0 512 512', `<rect width="512" height="512" rx="116" fill="${TILE}"/><rect x="1.5" y="1.5" width="509" height="509" rx="114.5" fill="none" stroke="#FFFFFF" stroke-opacity=".08" stroke-width="3"/><g transform="translate(76 76) scale(5.625)">${markPaths(GOLD)}</g>`, 'BackComTrader app icon');
// maskable: glyph inside the 80% safe zone, full-bleed gold
const appMaskable = svgDoc('0 0 512 512', `<rect width="512" height="512" fill="${GOLD}"/><g transform="translate(112 112) scale(4.5)">${markPaths(INK)}</g>`, 'BackComTrader app icon');
const favicon = svgDoc('0 0 32 32', `<rect width="32" height="32" rx="8" fill="${GOLD}"/><g transform="translate(3.2 3.2) scale(.4)">${markPaths(INK, 10, FAV_TRI)}</g>`, 'BackComTrader');
// legacy file name kept for pages that still reference it (gold tile works on both themes)
const icon = svgDoc('0 0 32 32', `<rect width="32" height="32" rx="8" fill="${GOLD}"/><g transform="translate(3.2 3.2) scale(.4)">${markPaths(INK, 10, FAV_TRI)}</g>`, 'BackComTrader');

const files = {
  'logo-horizontal-on-dark.svg': hDark, 'logo-horizontal-on-light.svg': hLight,
  'logo-stacked-on-dark.svg': sDark, 'logo-stacked-on-light.svg': sLight,
  'logo-mark.svg': mark, 'logo-mark-mono.svg': markMono,
  'app-icon.svg': appIcon, 'app-icon-dark.svg': appIconDark, 'app-icon-maskable.svg': appMaskable,
  'favicon.svg': favicon, 'backcom-icon.svg': icon,
};
for (const [f, s] of Object.entries(files)) fs.writeFileSync(path.join(OUT, f), s + '\n');

// ---------- inline lockup for the site chrome (one SVG serves both themes) ----------
// dark: gold mark + currentColor wordmark; light: gold tile + ink glyph + currentColor wordmark (CSS toggles .lg-d/.lg-l)
const vbX = 1.2, vbY = 1.2, vbW = r2(H_RIGHT + 3.2 - vbX), vbH = 54.4;
const wmCur = wordmark({ x0: 69, y0: 14.75, s: 0.88, color: 'currentColor' });
const inline = `<svg class="bc-logo bc-logo-svg" viewBox="${vbX} ${vbY} ${vbW} ${vbH}" role="img" aria-label="__ALT__" focusable="false"><g class="lg-d" transform="scale(0.88)">${markPaths(GOLD)}</g><g class="lg-l" transform="scale(0.88)">${tileMark('#121110')}</g>${wmCur.svg}</svg>`;
fs.writeFileSync(path.join(ROOT, 'src/layout/logo.mjs'), `// GENERATED by devtools/reskin-core-brand.cjs: BackComTrader inline lockup (concept A + wordmark). OWNER: reskin-core (T0).
// Do not edit by hand; change the generator. ratio = width / height of the viewBox (for CSS sizing).
export const LOGO_RATIO = ${r2(vbW / vbH)};
const SVG = ${JSON.stringify(inline)};
export const logoSvg = (alt = 'BackComTrader', cls = '') => SVG.replace('__ALT__', String(alt).replace(/&/g, '&amp;').replace(/"/g, '&quot;')).replace('class="bc-logo bc-logo-svg"', \`class="bc-logo bc-logo-svg\${cls ? ' ' + cls : ''}"\`);
`);
console.log('svg written; horizontal width', r2(H_RIGHT), 'inline ratio', r2(vbW / vbH));

// ---------- rasterise ----------
function ico(pngs) { // pngs: [{size, buf}]
  const head = Buffer.alloc(6); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  const dir = Buffer.alloc(16 * pngs.length); let off = 6 + dir.length;
  pngs.forEach((p, i) => { const o = i * 16; dir[o] = p.size >= 256 ? 0 : p.size; dir[o + 1] = p.size >= 256 ? 0 : p.size; dir[o + 2] = 0; dir[o + 3] = 0; dir.writeUInt16LE(1, o + 4); dir.writeUInt16LE(32, o + 6); dir.writeUInt32LE(p.buf.length, o + 8); dir.writeUInt32LE(off, o + 12); off += p.buf.length; });
  return Buffer.concat([head, dir, ...pngs.map((p) => p.buf)]);
}

(async () => {
  if (process.argv.includes('--svg-only')) return;
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const shot = async (svg, w, h, file, { bg = 'transparent', type = 'png' } = {}) => {
    await page.setViewportSize({ width: w, height: h });
    await page.setContent(`<html><body style="margin:0;background:${bg}">${svg.replace('<svg ', `<svg width="${w}" height="${h}" `)}</body></html>`);
    const buf = await page.screenshot({ omitBackground: bg === 'transparent', type, clip: { x: 0, y: 0, width: w, height: h } });
    if (file) fs.writeFileSync(file, buf);
    return buf;
  };
  await shot(appIcon, 180, 180, path.join(OUT, 'apple-icon.png'));
  await shot(appIcon, 192, 192, path.join(OUT, 'icon-192.png'));
  await shot(appIcon, 512, 512, path.join(OUT, 'icon-512.png'));
  await shot(appMaskable, 512, 512, path.join(OUT, 'icon-maskable-512.png'));
  await shot(appIconDark, 512, 512, path.join(OUT, 'icon-dark-512.png'));
  await shot(appIcon, 1024, 1024, path.join(OUT, 'icon-1024.png'));
  const fav = [];
  for (const s of [16, 32, 48]) fav.push({ size: s, buf: await shot(favicon, s, s) });
  fs.writeFileSync(path.join(ROOT, 'public/favicon.ico'), ico(fav));
  // raster wordmarks (2x) for places that need an <img>: on dark (legacy logo-backcom.png name) and on light
  const vb = (s) => s.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
  const [, , hw, hh] = vb(hDark); const H = 60, W = Math.round(H * hw / hh);
  await shot(hDark, W, H, path.join(OUT, 'logo-backcom.png'));
  await shot(hDark, W, H, path.join(OUT, 'logo-backcomtrader-on-dark.png'));
  const [, , lw, lh] = vb(hLight); const LW = Math.round(H * lw / lh);
  await shot(hLight, LW, H, path.join(OUT, 'logo-backcomtrader-on-light.png'));

  // ---------- OG images (1200x630), same layout as the backcom.io cards, gold re-skin ----------
  const css = fs.readFileSync(path.join(ROOT, 'assets/css/fonts.css'), 'utf8').replace(/url\(\/assets\//g, `url(file:///${ROOT.replace(/\\/g, '/')}/assets/`);
  const hero = `file:///${ROOT.replace(/\\/g, '/')}/assets/img/icons3d/bc-hero-home-dark.webp`;
  const OGT = {
    vi: { h: 'Hoàn Phí Forex', sub: 'Tới <b>100%</b> Hoa Hồng IB', cta: 'Nhận Hoàn Phí Ngay' },
    en: { h: 'Forex Rebates', sub: 'Up To <b>100%</b> Of<br>IB Commission', cta: 'Get Rebates Now' },
  };
  for (const [lang, t] of Object.entries(OGT)) {
    await page.setViewportSize({ width: 1200, height: 630 });
    const htmlFile = path.join(require('os').tmpdir(), `bc-og-${lang}.html`);
    fs.writeFileSync(htmlFile, `<!doctype html><html lang="${lang}"><head><style>${css}
      *{box-sizing:border-box;margin:0}body{width:1200px;height:630px;overflow:hidden;background:#0B0B0C;font-family:"Be Vietnam Pro",sans-serif;color:#F7F6F2;position:relative}
      .hero{position:absolute;right:-150px;top:0;height:630px;width:auto}
      .wash{position:absolute;inset:0;background:radial-gradient(560px 420px at 78% 52%,#FFC72C26,#0000 70%),linear-gradient(90deg,#0B0B0C 0%,#0B0B0C 34%,#0B0B0Cd9 46%,#0B0B0C00 62%)}
      .in{position:absolute;left:60px;top:44px;right:0;bottom:0}
      .logo{height:58px;width:auto;display:block}
      h1{margin-top:118px;font-size:76px;line-height:1.08;letter-spacing:-.035em;font-weight:700}
      p.sub{margin-top:18px;font-size:38px;line-height:1.22;font-weight:600;letter-spacing:-.02em}
      p.sub b{color:#FFC72C;font-weight:700;font-family:Inter,sans-serif;font-feature-settings:"tnum" 1}
      .cta{margin-top:34px;display:inline-flex;align-items:center;gap:14px;height:72px;padding:0 36px;border-radius:999px;background:linear-gradient(324deg,#FFDF85 0%,#FFC72C 42%);color:#121110;font-size:27px;font-weight:700;box-shadow:0 18px 50px -18px #FFC72Ccc}
      .url{position:absolute;left:60px;bottom:40px;font-size:20px;font-weight:600;letter-spacing:.02em;color:#CFCEC8}
    </style></head><body>
      <img class="hero" src="${hero}" alt="">
      <div class="wash"></div>
      <div class="in">${hDark.replace('<svg ', '<svg class="logo" ')}
        <h1>${t.h}</h1><p class="sub">${t.sub}</p>
        <span class="cta">${t.cta} <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>
      </div>
      <div class="url">www.backcom.io</div>
    </body></html>`);
    await page.goto('file:///' + htmlFile.split(path.sep).join('/'), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(150);
    fs.writeFileSync(path.join(OUT, `og-home-${lang}.jpg`), await page.screenshot({ type: 'jpeg', quality: 88 }));
  }
  await browser.close();
  console.log('rasters + og done');
})().catch((e) => { console.error(e); process.exit(1); });
