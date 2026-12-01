// Re-skin helper: find lime/mint rasters under assets/img/** by hue analysis and recolour them to the
// BackComTrader gold palette (docs/brand/tokens-v2.css), keeping their shading.
//
//   node recolor.cjs --scan              analyse only, write the report (no image is changed)
//   node recolor.cjs --apply             recolour every image the scan flags (originals kept, see below)
//   node recolor.cjs --apply --only=a,b  recolour only paths containing one of the fragments
//   node recolor.cjs --force=path,...    add these paths even if the scan does not flag them
//   node recolor.cjs --apply --only=x --out=DIR   preview: write recoloured copies to DIR, change nothing
//   node recolor.cjs --restore           copy every original back from docs/brand/lime-originals/
//
// Run from devtools/. Uses one headless Chromium page and a <canvas>: decode, recolour per pixel, encode in the
// same format (webp/png/jpeg). Originals are copied once to docs/brand/lime-originals/<path under assets/img>,
// so --apply is idempotent (it always starts from the original) and --restore undoes it.
//
// Detection: an image is "lime" when at least MIN_LIME of its opaque pixels sit in the BackCom lime band
// (hue 76-104 deg, saturation >= .62, value >= .5; #8DFF08 is 88 deg) or the mint band (#08FFB5, hue 152-170,
// s >= .72, v >= .72) AND the lime band has some presence. These bands are narrow on purpose: trading
// greens (#26A69A 174 deg, #0ECB81 156 deg at lower brightness, HFM/XM greens ~140-150 deg) stay out, so
// third-party screenshots and charts are not altered.
//
// Recolour: every pixel with hue 58-178 deg is pulled toward gold hue 44 deg (#FFC72C) with a weight feathered
// at both ends and scaled by its saturation, so grey pixels stay grey. Lime-ish hues (< 128 deg) keep their
// saturation (x .9) -> BackCom Gold; mint-ish hues (> 128 deg) are lifted to pale gold (#FFDF85: lower
// saturation, same value). Value (brightness) is kept, so 3D shading, gradients and anti-aliasing survive.
//
// Never touched: partner/broker/exchange logos and flags, people photos, the Muse gold set (icons3d), SVGs.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const IMG = path.join(ROOT, 'assets/img');
const ORIG = path.join(ROOT, 'docs/brand/lime-originals');
const REPORT = path.join(ROOT, 'docs/brand/lime-originals/_report.json');
const MIN_LIME = 0.012; // 1.2 % of opaque pixels in the lime band
const MIN_ANY = 0.02; // or 2 % lime+mint with lime >= 0.4 %

const args = process.argv.slice(2);
const flag = (n) => args.some((a) => a === '--' + n || a.startsWith('--' + n + '='));
const val = (n) => (args.find((a) => a.startsWith('--' + n + '=')) || '').split('=').slice(1).join('=');
const ONLY = val('only') ? val('only').split(',') : null;
const FORCE = val('force') ? val('force').split(',') : [];
const OUTDIR = val('out'); // preview: write results here instead of in place (originals untouched)

// Exclusions (relative path under assets/img, forward slashes)
const EXCLUDE = [
  /^icons3d\//, // Muse gold set
  /(^|\/)(brokers\/(sq|wide)|brand\/brokers|brand\/partners|brand\/lang|flags|symbols|tools\/brokers|tools\/flags)\//, // partner logos, flags, symbols
  /(^|\/)(people|reviews|support)\//, // people photos, review-site logos, support channel icons (team/ = cartoon avatars, scanned)
  /logo/i, // any *logo* file (partner or app-store logos)
  /(^|\/)brokers\/[^/]+\.(png|jpe?g|webp)$/, // brokers root = logos
  /(^|\/)(exness|xm|vantage|hfm|icmarkets|ic-markets|ecmarkets|ec-markets|vtmarkets|ultima|tickmill|tmgm|binance|okx|bybit|bitget|gate|mexc|lbank|htx|kucoin|bingx)(-\d+x\d+)?\.(png|jpe?g|webp)$/i,
];
const isExcluded = (rel) => EXCLUDE.some((re) => re.test(rel));

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(webp|png|jpe?g)$/i.test(e.name)) out.push(p);
  }
  return out;
}
const rel = (p) => path.relative(IMG, p).split(path.sep).join('/');
const mime = (p) => (/\.png$/i.test(p) ? 'image/png' : /\.jpe?g$/i.test(p) ? 'image/jpeg' : 'image/webp');

const PAGE_JS = `
window.analyse = async (dataUrl) => {
  const img = new Image(); img.src = dataUrl; await img.decode();
  const W = img.naturalWidth, H = img.naturalHeight;
  const s = Math.min(1, 160 / Math.max(W, H));
  const w = Math.max(1, Math.round(W * s)), h = Math.max(1, Math.round(H * s));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
  const a = x.getImageData(0, 0, w, h).data;
  let op = 0, lime = 0, mint = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (a[i + 3] < 128) continue; op++;
    const r = a[i] / 255, g = a[i + 1] / 255, b = a[i + 2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (!d) continue;
    const S = d / mx, V = mx;
    let H = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; H *= 60; if (H < 0) H += 360;
    if (H >= 76 && H <= 104 && S >= 0.62 && V >= 0.5) lime++;
    else if (H >= 152 && H <= 170 && S >= 0.72 && V >= 0.72) mint++;
  }
  return { W, H, op, lime: op ? lime / op : 0, mint: op ? mint / op : 0 };
};
const sstep = (e0, e1, v) => { const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
window.recolor = async (dataUrl, type) => {
  const img = new Image(); img.src = dataUrl; await img.decode();
  const W = img.naturalWidth, H = img.naturalHeight;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, W, H); const a = d.data;
  const GOLD = 44, PALE = 45;
  let changed = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (!a[i + 3]) continue;
    const r = a[i] / 255, g = a[i + 1] / 255, b = a[i + 2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), dd = mx - mn;
    if (!dd) continue;
    let S = dd / mx; const V = mx;
    let Hh = mx === r ? ((g - b) / dd) % 6 : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4; Hh *= 60; if (Hh < 0) Hh += 360;
    if (Hh < 58 || Hh > 178) continue;
    const w = sstep(58, 72, Hh) * (1 - sstep(166, 178, Hh)) * sstep(0.06, 0.22, S);
    if (w <= 0) continue;
    const mintness = sstep(118, 140, Hh); // 0 = lime family, 1 = mint family
    const tH = GOLD + (PALE - GOLD) * mintness;
    const tS = S * (0.9 - 0.42 * mintness); // lime -> rich gold, mint -> pale gold
    // Gold reads darker than lime at the same HSV value; nudge mid/dark tones up a little so shading stays legible.
    const tV = Math.min(1, V * (1 + 0.04 * (1 - V)));
    const nH = Hh + (tH - Hh) * w, nS = S + (tS - S) * w, nV = V + (tV - V) * w;
    const C = nV * nS, X = C * (1 - Math.abs(((nH / 60) % 2) - 1)), m = nV - C;
    let R, G, B; const k = Math.floor(nH / 60) % 6;
    if (k === 0) { R = C; G = X; B = 0; } else if (k === 1) { R = X; G = C; B = 0; } else if (k === 2) { R = 0; G = C; B = X; }
    else if (k === 3) { R = 0; G = X; B = C; } else if (k === 4) { R = X; G = 0; B = C; } else { R = C; G = 0; B = X; }
    a[i] = Math.round((R + m) * 255); a[i + 1] = Math.round((G + m) * 255); a[i + 2] = Math.round((B + m) * 255);
    changed++;
  }
  x.putImageData(d, 0, 0);
  const q = type === 'image/png' ? undefined : 0.9;
  return { url: c.toDataURL(type, q), changed, W, H };
};`;

(async () => {
  if (flag('restore')) {
    const files = walk(ORIG);
    for (const f of files) {
      const r = path.relative(ORIG, f);
      fs.copyFileSync(f, path.join(IMG, r));
    }
    console.log('restored', files.length);
    return;
  }
  const all = walk(IMG).filter((p) => !isExcluded(rel(p)));
  const browser = await chromium.launch({ args: ['--disable-gpu'] });
  const page = await browser.newPage();
  await page.setContent('<html><body></body></html>');
  await page.addScriptTag({ content: PAGE_JS });

  let prev = {};
  try { prev = JSON.parse(fs.readFileSync(REPORT, 'utf8')); } catch {}
  const report = { generated: new Date().toISOString(), flagged: {}, scanned: 0 };
  const srcFor = (p) => { const o = path.join(ORIG, rel(p)); return fs.existsSync(o) ? o : p; }; // analyse the ORIGINAL
  const toData = (p) => 'data:' + mime(p) + ';base64,' + fs.readFileSync(p).toString('base64');

  let n = 0;
  for (const p of all) {
    const r = rel(p);
    if (ONLY && !ONLY.some((o) => r.includes(o))) continue;
    n++;
    let res;
    try { res = await page.evaluate((u) => window.analyse(u), toData(srcFor(p))); } catch (e) { continue; }
    report.scanned++;
    const hit = res.lime >= MIN_LIME || (res.lime + res.mint >= MIN_ANY && res.lime >= 0.004) || FORCE.some((f) => r.includes(f));
    if (hit) report.flagged[r] = { lime: +res.lime.toFixed(4), mint: +res.mint.toFixed(4), w: res.W, h: res.H };
    if (n % 250 === 0) console.log('scanned', n, 'flagged', Object.keys(report.flagged).length);
  }
  if (ONLY) report.flagged = { ...(prev.flagged || {}), ...report.flagged };
  fs.mkdirSync(ORIG, { recursive: true });
  fs.writeFileSync(REPORT, JSON.stringify(report, null, 1));
  console.log('scan done:', report.scanned, 'scanned,', Object.keys(report.flagged).length, 'flagged');

  if (flag('apply')) {
    let done = 0;
    for (const r of Object.keys(report.flagged)) {
      if (ONLY && !ONLY.some((o) => r.includes(o))) continue;
      const p = path.join(IMG, r);
      const o0 = path.join(ORIG, r);
      const o = OUTDIR && !fs.existsSync(o0) ? p : o0;
      if (!OUTDIR && !fs.existsSync(o)) { fs.mkdirSync(path.dirname(o), { recursive: true }); fs.copyFileSync(p, o); }
      const out = await page.evaluate(([u, t]) => window.recolor(u, t), [toData(o), mime(p)]);
      const buf = Buffer.from(out.url.split(',')[1], 'base64');
      if (!out.url.startsWith('data:' + mime(p))) { console.log('encoder fallback, skipped', r); continue; }
      if (OUTDIR) { const q = path.join(OUTDIR, r); fs.mkdirSync(path.dirname(q), { recursive: true }); fs.writeFileSync(q, buf); } else fs.writeFileSync(p, buf);
      done++;
    }
    console.log('recoloured', done);
  }
  await browser.close();
})();
