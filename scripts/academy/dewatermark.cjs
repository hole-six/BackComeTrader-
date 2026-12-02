// Academy images: remove the source site's tiled text watermark ("Tradingmientrung" + "lab.tradingmientrung.com", baked
// into every lesson image by the old site's image server) so no old-brand text ships (docs/DECISIONS.md "Academy").
// The stamp is one identical raster (font, size, angle, grey, opacity) placed 3x per image: top-left (fixed offset),
// centre, bottom-right (fixed offset from the corner). Method:
//   1. seed the stamp's darkening mask D (255 - grey, on white) from a clean instance;
//   2. align D on every image near the 3 nominal positions (normalised correlation, local search);
//   3. refine D as the per-pixel median over all well-aligned instances (removes the seed's noise);
//   4. invert the alpha blend   obs = bg*(1-a) + G*a,  a = D/(255-G)  =>  bg = (obs - G*a)/(1-a)
//      with the stamp grey G chosen to minimise the leftover stamp correlation on coloured backgrounds.
// Usage (after scripts/academy/build-data.mjs): node scripts/academy/dewatermark.cjs [outDir]
//   reads the originals in docs/research/rea/academy/assets/, writes cleaned .webp files (same names) to outDir
//   (default assets/img/academy/). Covers (cover-*.webp) carry no stamp and are left alone.
const { chromium } = require('../../devtools/node_modules/playwright');
const http = require('http'), fs = require('fs'), path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const SRC = path.join(ROOT, 'docs/research/rea/academy/assets');
const OUT = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, 'assets/img/academy');
const only = process.argv[3] ? process.argv[3].split(',') : null;
// Dark text cards (light stamp style): same text, redrawn at the original size.
const REDRAW = {
  '27c8c4b1': { w: 1182, h: 345, html: '<div class="y" style="position:absolute;left:62px;top:50px;font-size:196px;font-weight:800;letter-spacing:-6px;line-height:1">1:5</div><div style="position:absolute;left:394px;top:112px;font-size:25px;line-height:38px"><div><b>Risk:</b> số tiền sẵn sàng chấp nhận mất.</div><div><b>Reward:</b> số tiền mong muốn kiếm được.</div><div class="y m" style="margin-top:8px;font-size:23px;font-weight:700">Cắt lỗ 40 pips · Chốt lời 200 pips</div></div>' },
  '6b4a6c84': { w: 1182, h: 335, html: '<div class="y m" style="position:absolute;left:50px;top:50px;font-size:22px;font-weight:700;letter-spacing:4px">ĐIỀU CỐT LÕI: GHI NHỚ ĐẾN CHẾT</div>' + [['1', 'Breakout', 'Phá vỡ', 50], ['2', 'Pullback', 'Hồi giá', 420], ['3', 'Entry', 'Vào lệnh', 790]].map(([n, t, d, x]) => `<div style="position:absolute;left:${x}px;top:112px"><div class="y" style="font-size:70px;font-weight:800;line-height:1">${n}</div><div style="margin-top:22px;font-size:34px;font-weight:700;line-height:1.1">${t}</div><div style="margin-top:8px;font-size:22px;color:#C9CED8">${d}</div></div>`).join('') },
};
const files = fs.readdirSync(path.join(ROOT, 'assets/img/academy')).filter((f) => f.endsWith('.webp') && !f.startsWith('cover-') && (!only || only.some((o) => f.startsWith(o))));
fs.mkdirSync(OUT, { recursive: true });

const srv = http.createServer((req, res) => {
  if (req.url === '/') { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><title>dw</title>'); return; }
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (u.startsWith('/assets/')) { fs.readFile(path.join(ROOT, u), (e, b) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': u.endsWith('.css') ? 'text/css' : 'font/woff2' }); res.end(b); }); return; }
  fs.readFile(path.join(SRC, u), (e, b) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': 'image/webp' }); res.end(b); });
}).listen(4398);

// ------------------------------------------------------------------------------------------------ in-page library
function lib() {
  const W = window;
  W.load = (f) => new Promise((ok, ko) => { const im = new Image(); im.onload = () => ok(im); im.onerror = ko; im.src = '/' + f; });
  W.pix = (im) => { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); return { c, x, d: x.getImageData(0, 0, c.width, c.height) }; };
  // darkening map: 255 - mean(rgb); "neutral" = low chroma (the stamp is grey)
  W.dark = (d, clamp, neutralOnly) => { const n = d.width * d.height, o = new Float32Array(n); for (let i = 0; i < n; i++) { const a = d.data[i * 4], b = d.data[i * 4 + 1], c = d.data[i * 4 + 2]; const v = 255 - (a + b + c) / 3; o[i] = neutralOnly && Math.max(a, b, c) - Math.min(a, b, c) >= 12 ? 0 : clamp ? Math.min(clamp, v) : v; } return { W: d.width, H: d.height, o }; };
  W.ncc = (I, T, ox, oy) => {
    let st = 0, so = 0, stt = 0, soo = 0, sto = 0, n = 0;
    for (let y = 0; y < T.H; y++) { const Y = oy + y; if (Y < 0 || Y >= I.H) continue; for (let x = 0; x < T.W; x++) { const X = ox + x; if (X < 0 || X >= I.W) continue; const t = T.o[y * T.W + x], o = I.o[Y * I.W + X]; st += t; so += o; stt += t * t; soo += o * o; sto += t * o; n++; } }
    if (n < T.W * T.H * 0.35) return -1;
    const c = sto - st * so / n, a = stt - st * st / n, b = soo - so * so / n; return a > 0 && b > 0 ? c / Math.sqrt(a * b) : 0;
  };
  // polarity-free matching map: |luminance - local mean| (the stamp darkens light areas and lightens dark ones)
  W.boxblur = (m, r) => { const { W: w, H: h, o } = m; const t = new Float32Array(w * h), u = new Float32Array(w * h); for (let y = 0; y < h; y++) { let s = 0, c = 0; for (let x = -r; x < w + r; x++) { if (x + r < w) { s += o[y * w + x + r]; c++; } if (x - r - 1 >= 0) { s -= o[y * w + x - r - 1]; c--; } if (x >= 0 && x < w) t[y * w + x] = s / c; } } for (let x = 0; x < w; x++) { let s = 0, c = 0; for (let y = -r; y < h + r; y++) { if (y + r < h) { s += t[(y + r) * w + x]; c++; } if (y - r - 1 >= 0) { s -= t[(y - r - 1) * w + x]; c--; } if (y >= 0 && y < h) u[y * w + x] = s / c; } } return { W: w, H: h, o: u }; };
  W.hp = (m) => { const b = W.boxblur(m, 3); const o = new Float32Array(m.o.length); for (let i = 0; i < o.length; i++) o[i] = Math.min(40, Math.abs(m.o[i] - b.o[i])); return { W: m.W, H: m.H, o }; };
  W.align = (I, T, nx, ny, r) => { let b = { s: -2, x: nx, y: ny }; for (let y = ny - r; y <= ny + r; y++) for (let x = nx - r; x <= nx + r; x++) { const s = W.ncc(I, T, x, y); if (s > b.s) b = { s, x, y }; } return b; };
  // TL at a fixed offset, BR at a fixed offset from the corner, both clamped toward the centre stamp on small images
  W.nominal = (w, h) => { const cx = Math.round(w / 2) - 109, cy = Math.round(h / 2) - 48; return [[Math.min(101, cx), Math.min(67, cy)], [cx, cy], [Math.max(w - 319, cx), Math.max(h - 163, cy)]]; };
  W.stampsOf = (d, T) => { const I = W.hp(W.dark(d, 0, false)); const TH = W.hp(T); return W.nominal(d.width, d.height).map(([x, y]) => W.align(I, TH, x, y, 13)); };
  W.invert = (d, T, st, G) => {
    for (const s of st) {
      for (let y = 0; y < T.H; y++) { const Y = s.y + y; if (Y < 0 || Y >= d.height) continue; for (let x = 0; x < T.W; x++) { const X = s.x + x; if (X < 0 || X >= d.width) continue; const D = T.o[y * T.W + x]; if (D <= 0.5) continue; const a = Math.min(0.92, D / (255 - G)); const i = (Y * d.width + X) * 4; for (let k = 0; k < 3; k++) d.data[i + k] = Math.max(0, Math.min(255, Math.round((d.data[i + k] - G * a) / (1 - a)))); } }
    }
  };
  // Per-stamp fit. The old site adapts the stamp to the background (grey on light images, light on dark ones), so each
  // instance gets its own grey G and peak opacity A (a = A * coverage), plus its position (aligned or nominal). The
  // criterion is the stamp-shaped detail left after inversion (|ncc| of the high-pass box with the template's); "no
  // change" (A = 0) is always a candidate, so a stamp is only touched when that clearly reduces the leftover.
  W.fit = (d, T, cands) => {
    const M = 4, BW = T.W + 2 * M, BH = T.H + 2 * M;
    let tmax = 0; for (const v of T.o) tmax = Math.max(tmax, v);
    const cov = new Float32Array(BW * BH); for (let y = 0; y < T.H; y++) for (let x = 0; x < T.W; x++) cov[(y + M) * BW + x + M] = T.o[y * T.W + x] / tmax;
    const tHP = W.hp({ W: BW, H: BH, o: cov.map((v) => v * 255) });
    const box = (pos) => { const o = new Float32Array(BW * BH * 3), ok = new Uint8Array(BW * BH); for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) { const X = pos.x - M + x, Y = pos.y - M + y; if (X < 0 || Y < 0 || X >= d.width || Y >= d.height) continue; const i = (Y * d.width + X) * 4, j = y * BW + x; ok[j] = 1; o[j * 3] = d.data[i]; o[j * 3 + 1] = d.data[i + 1]; o[j * 3 + 2] = d.data[i + 2]; } return { o, ok }; };
    const apply = (b, G, A) => { const L = new Float32Array(BW * BH); let clip = 0; for (let j = 0; j < BW * BH; j++) { const a = Math.min(0.9, A * cov[j]); let s = 0; for (let k = 0; k < 3; k++) { let v = a > 0 ? (b.o[j * 3 + k] - G * a) / (1 - a) : b.o[j * 3 + k]; if (v < -8 || v > 263) clip++; s += Math.max(0, Math.min(255, v)); } L[j] = s / 3; } return { L, clip }; };
    const left = (b, G, A) => { const r = apply(b, G, A); const h = W.hp({ W: BW, H: BH, o: r.L }); let st = 0, so = 0, stt = 0, soo = 0, sto = 0, n = 0; for (let j = 0; j < BW * BH; j++) { if (!b.ok[j]) continue; const t = tHP.o[j], o = h.o[j]; st += t; so += o; stt += t * t; soo += o * o; sto += t * o; n++; } const c = sto - st * so / n, va = stt - st * st / n, vb = soo - so * so / n; const v = va > 0 && vb > 0 ? c / Math.sqrt(va * vb) : 0; return Math.max(0, v) + r.clip / (n || 1) * 2; };
    let best = { e: Infinity };
    for (const pos of cands) {
      const b = box(pos);
      const e0 = left(b, 0, 0); if (e0 < best.e) best = { e: e0, e0, pos, G: 0, A: 0 };
      // physically consistent family: on white the stamp darkens by tmax = A*(255-G), so A follows from G
      for (let G = 125; G <= 145; G += 10) { const A = tmax / (255 - G); const e = left(b, G, A); if (e < best.e || best.A === 0) best = { e, e0, pos, G, A }; }
    }
    if (best.A > 0) { // refine around the best grid point
      const b = box(best.pos);
      for (let G = Math.max(125, best.G - 6); G <= Math.min(145, best.G + 6); G += 2) { const A = tmax / (255 - G); const e = left(b, G, A); if (e < best.e) best = { ...best, e, G, A }; }
    }
    return best;
  };
  // narrow images get a slightly smaller stamp: resample the template
  W.scaled = (T, k) => { if (k === 1) return T; const w = Math.round(T.W * k), h = Math.round(T.H * k), o = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const sx = Math.min(T.W - 1.001, x / k), sy = Math.min(T.H - 1.001, y / k), x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0; const v = (i, j) => T.o[j * T.W + i]; o[y * w + x] = v(x0, y0) * (1 - fx) * (1 - fy) + v(x0 + 1, y0) * fx * (1 - fy) + v(x0, y0 + 1) * (1 - fx) * fy + v(x0 + 1, y0 + 1) * fx * fy; } return { W: w, H: h, o }; };
  W.clean = (d, T0) => {
    let T = T0;
    if (d.width < 560) { let bestK = 1, bestS = -1; for (let k = 0.84; k <= 1.0001; k += 0.01) { const Tk = W.scaled(T0, +k.toFixed(2)); const sc = W.stampsOf(d, Tk).reduce((a, s) => a + s.s, 0); if (sc > bestS) { bestS = sc; bestK = +k.toFixed(2); } } T = W.scaled(T0, bestK); }
    const found = W.stampsOf(d, T); const nom = W.nominal(d.width, d.height), out = [];
    found.forEach((s, k) => {
      // the stamp is always there (server-side); trust the alignment when it is clear, else the measured nominal spot
      const cands = [s.s >= 0.4 ? { x: s.x, y: s.y } : { x: nom[k][0], y: nom[k][1] }];
      const f = W.fit(d, T, cands);
      if (d.width >= 560) {
        let tmax = 0; for (const v of T.o) tmax = Math.max(tmax, v);
        for (let y = 0; y < T.H; y++) { const Y = f.pos.y + y; if (Y < 0 || Y >= d.height) continue; for (let x = 0; x < T.W; x++) { const X = f.pos.x + x; if (X < 0 || X >= d.width) continue; const a = Math.min(0.9, f.A * T.o[y * T.W + x] / tmax); if (a <= 0.004) continue; const i = (Y * d.width + X) * 4; for (let c = 0; c < 3; c++) d.data[i + c] = Math.max(0, Math.min(255, Math.round((d.data[i + c] - f.G * a) / (1 - a)))); } }
        out.push({ s: +s.s.toFixed(2), G: f.G, A: +f.A.toFixed(2), gain: +(1 - f.e / f.e0).toFixed(2) });
      }
      if (d.width >= 560 || s.s > 0.2) {
        // fill pass: inside the (dilated) stamp mask, pixels in flat surroundings (paper, candle bodies, zones) take the
        // surrounding colour; this removes what the inversion leaves on saturated colours, and on narrow images (rescaled
        // stamp, sub-pixel offsets) it is the main method together with the blend-consistency test below
        const large = d.width >= 560; const q0 = large ? f.pos : s;
        let tmax = 0; for (const v of T.o) tmax = Math.max(tmax, v);
        const inM = (X, Y) => { const x = X - q0.x, y = Y - q0.y; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const xx = x + i, yy = y + j; if (xx >= 0 && yy >= 0 && xx < T.W && yy < T.H && T.o[yy * T.W + xx] / tmax > 0.08) return true; } return false; };
        const src = new Uint8ClampedArray(d.data); let filled = 0;
        for (let Y = Math.max(0, q0.y - 4); Y < Math.min(d.height, q0.y + T.H + 4); Y++) for (let X = Math.max(0, q0.x - 4); X < Math.min(d.width, q0.x + T.W + 4); X++) {
          if (!inM(X, Y)) continue; const i = (Y * d.width + X) * 4; const r = src[i], g = src[i + 1], b = src[i + 2];
          const nb = [[], [], []]; for (let j = -9; j <= 9; j++) for (let k = -9; k <= 9; k++) { const xx = X + k, yy = Y + j; if (xx < 0 || yy < 0 || xx >= d.width || yy >= d.height || inM(xx, yy)) continue; const q = (yy * d.width + xx) * 4; nb[0].push(src[q]); nb[1].push(src[q + 1]); nb[2].push(src[q + 2]); }
          const med = nb[0].length ? nb.map((v) => v.sort((a, b) => a - b)[Math.floor(v.length / 2)]) : [255, 255, 255];
          // flat surroundings (white paper, a candle body): every stamp pixel takes the surrounding colour
          const iqr = nb[0].length > 20 ? Math.max(...nb.map((v) => v[Math.floor(v.length * 0.8)] - v[Math.floor(v.length * 0.2)])) : 99;
          if (iqr <= 6) {
            // ...but only when the pixel is what the stamp does to that colour (a shift toward grey ~135 of at most ~55%);
            // real thin content on paper (an arrow, small text, a wick) shifts much further and is kept
            const px0 = [r, g, b]; let okp = Math.max(Math.abs(r - med[0]), Math.abs(g - med[1]), Math.abs(b - med[2])) > 3;
            // (the stamp also has a light fill that shows on saturated colours: a lift toward white of at most ~60% is also accepted)
            const towardGrey = [0, 1, 2].every((c) => { const den = med[c] - 135, dv = med[c] - px0[c]; return Math.abs(den) < 15 ? Math.abs(dv) <= 12 : dv / den >= -0.08 && dv / den <= 0.55; });
            const towardWhite = [0, 1, 2].every((c) => { const den = 255 - med[c], dv = px0[c] - med[c]; return den < 15 ? Math.abs(dv) <= 12 : dv / den >= -0.08 && dv / den <= 0.6; });
            if (!towardGrey && !towardWhite) okp = false;
            if (okp) { for (let c = 0; c < 3; c++) d.data[i + c] = med[c]; filled++; }
            continue;
          }
          // elsewhere replace only pixels that look like the surroundings blended toward the stamp grey (~135): every
          // usable channel must give a similar opacity; real content crossing the stamp (wicks, labels) fails and is kept
          if (large) continue;
          const px = [r, g, b], as = []; let bad = false;
          for (let c = 0; c < 3; c++) { const den = med[c] - 135; if (Math.abs(den) < 24) { if (Math.abs(px[c] - med[c]) > 40) bad = true; continue; } as.push((med[c] - px[c]) / den); }
          if (bad || !as.length) continue;
          const amin = Math.min(...as), amax = Math.max(...as);
          if (amax < 0.03 || amin < -0.05 || amax > 0.6 || amax - amin > 0.15) continue;
          for (let c = 0; c < 3; c++) d.data[i + c] = med[c]; filled++;
        }
        out.push({ s: +s.s.toFixed(2), inpaint: filled });
      } else if (d.width < 560) out.push({ s: +s.s.toFixed(2), skipped: true, e0: +f.e0.toFixed(2), e: +f.e.toFixed(2) });
    });
    return out;
  };
}

(async () => {
  const browser = await chromium.launch();
  const p = await browser.newPage();
  await p.goto('http://127.0.0.1:4398/');
  await p.evaluate(lib);
  const CACHE = path.join(require('os').tmpdir(), 'bct-academy-stamp.json');
  if (process.env.DW_CACHE && fs.existsSync(CACHE)) { const c = JSON.parse(fs.readFileSync(CACHE, 'utf8')); await p.evaluate((c) => { window.T = { W: c.W, H: c.H, o: Float32Array.from(c.o) }; }, c); console.log('template from cache'); } else {
  // 1. seed template
  const seedInfo = await p.evaluate(async () => {
    const s = pix(await load('04fb4d98-c0a8-4354-849e-b007d3b821f2.webp')).d; const D = dark(s, 0, true);
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (let y = 500; y < 625; y++) for (let x = 260; x < 480; x++) if (D.o[y * D.W + x] > 6) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    x0 -= 2; y0 -= 2; x1 += 2; y1 += 2;
    const T = { W: x1 - x0 + 1, H: y1 - y0 + 1, o: new Float32Array((x1 - x0 + 1) * (y1 - y0 + 1)) };
    for (let y = 0; y < T.H; y++) for (let x = 0; x < T.W; x++) T.o[y * T.W + x] = Math.max(0, D.o[(y + y0) * D.W + x + x0]);
    window.T = T; return { x0, y0, W: T.W, H: T.H };
  });
  console.log('seed stamp box', seedInfo);
  // 2-3. align on every image, collect well-aligned instances, refine the template (median), realign
  for (let pass = 0; pass < 2; pass++) {
    const r = await p.evaluate(async (files) => {
      const T = window.T; const stacks = Array.from({ length: T.W * T.H }, () => []); let good = 0;
      for (const f of files) {
        const d = pix(await load(f)).d; const N = dark(d, 0, false);
        for (const s of stampsOf(d, T)) {
          if (s.s < 0.55 || s.x < 0 || s.y < 0 || s.x + T.W > d.width || s.y + T.H > d.height) continue;
          good++;
          for (let y = 0; y < T.H; y++) for (let x = 0; x < T.W; x++) { const i = ((s.y + y) * d.width + s.x + x) * 4; const a = d.data[i], b = d.data[i + 1], c = d.data[i + 2]; if (Math.max(a, b, c) - Math.min(a, b, c) < 10 && (a + b + c) / 3 > 150) stacks[y * T.W + x].push(N.o[(s.y + y) * d.width + s.x + x]); }
        }
      }
      // median over instances; pixels with few clean samples fall back to the current template
      const o = new Float32Array(T.W * T.H);
      stacks.forEach((v, k) => { if (v.length >= 5) { v.sort((a, b) => a - b); o[k] = Math.max(0, v[Math.floor(v.length / 2)] - 0.5); } else o[k] = T.o[k]; });
      // the white background of the instances may be slightly off-white: subtract the box-border level
      let edge = []; for (let x = 0; x < T.W; x++) { edge.push(o[x], o[(T.H - 1) * T.W + x]); } edge.sort((a, b) => a - b); const base = edge[Math.floor(edge.length / 2)];
      for (let k = 0; k < o.length; k++) o[k] = Math.max(0, o[k] - base);
      window.T = { W: T.W, H: T.H, o }; let mx = 0; for (const v of o) mx = Math.max(mx, v);
      return { good, base, max: mx };
    }, files);
    console.log(`pass ${pass + 1}: ${r.good} clean instances, template max darkening ${r.max.toFixed(1)}, base ${r.base.toFixed(2)}`);
  }
  fs.writeFileSync(CACHE, JSON.stringify(await p.evaluate(() => ({ W: window.T.W, H: window.T.H, o: Array.from(window.T.o) }))));
  }
  // 4. per-stamp fit + inversion, encode every image
  let n = 0; const notes = [];
  for (const f of files) {
    if (REDRAW[f.slice(0, 8)]) continue;
    const r = await p.evaluate(async (f) => {
      const P = pix(await load(f)); const st = clean(P.d, window.T); P.x.putImageData(P.d, 0, 0);
      return { url: P.c.toDataURL('image/webp', 0.9), st };
    }, f);
    fs.writeFileSync(path.join(OUT, f), Buffer.from(r.url.split(',')[1], 'base64'));
    if (process.env.DW_VERBOSE || r.st.some((x) => x.skipped)) notes.push(`${f.slice(0, 8)} ${JSON.stringify(r.st)}`);
    n++;
  }
  // 5. the two dark text cards use a different (light) stamp style: they are pure typography, so redraw them clean
  for (const f of files) {
    const R = REDRAW[f.slice(0, 8)]; if (!R) continue;
    const q = await browser.newPage({ viewport: { width: R.w, height: R.h }, deviceScaleFactor: 1 });
    await q.goto('http://127.0.0.1:4398/');
    await q.setContent(`<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="http://127.0.0.1:4398/assets/css/fonts.css"><style>html,body{margin:0;background:#fff}*{box-sizing:border-box}.c{position:relative;width:${R.w}px;height:${R.h}px;border-radius:24px;background:#121a2b;color:#fff;font-family:'Be Vietnam Pro',system-ui,sans-serif;overflow:hidden}.y{color:#FDB813}.m{font-family:'JetBrains Mono',ui-monospace,monospace}</style></head><body><div class="c">${R.html}</div></body></html>`, { waitUntil: 'networkidle' });
    await q.evaluate(() => document.fonts.ready);
    const png = await q.screenshot({ type: 'png' }); await q.close();
    const url = await p.evaluate(async (b64) => { const im = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = 'data:image/png;base64,' + b64; }); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0); return c.toDataURL('image/webp', 0.92); }, png.toString('base64'));
    fs.writeFileSync(path.join(OUT, f), Buffer.from(url.split(',')[1], 'base64'));
    n++; notes.push(`${f.slice(0, 8)} redrawn (dark text card)`);
  }
  console.log(`cleaned ${n} images -> ${path.relative(ROOT, OUT) || OUT}`);
  if (notes.length) console.log('stamps left untouched (no confident fit) / fit details:\n  ' + notes.join('\n  '));
  await browser.close(); srv.close();
})();
