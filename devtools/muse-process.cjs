// Turn the Muse PNGs (solid #0B0B0C background) into web assets:
//   assets/img/icons3d/<name>.webp      transparent background, 512px (icons) / 1600px max side (scenes)
//   assets/img/icons3d/<name>-256.webp  transparent, small (icons only)
//   assets/img/icons3d/<name>-dark.webp original background kept (scenes only, for full-bleed dark cards)
// Background removal: alpha from colour distance to the background colour with a soft ramp, plus un-premultiply
// against the background so dark edges don't halo on light themes.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const SRC = path.resolve(__dirname, '../docs/brand/muse/zip/extracted');
const OUT = path.resolve(__dirname, '../assets/img/icons3d');
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.setContent('<canvas id=c></canvas>');
  const files = fs.readdirSync(SRC).filter((f) => f.endsWith('.png'));
  for (const f of files) {
    const name = f.replace(/\.png$/, '');
    const isIcon = name.startsWith('bc-ic-');
    const dataUrl = 'data:image/png;base64,' + fs.readFileSync(path.join(SRC, f)).toString('base64');
    const res = await p.evaluate(async ({ dataUrl, isIcon }) => {
      const img = new Image(); img.src = dataUrl; await img.decode();
      const W = img.naturalWidth, H = img.naturalHeight;
      const c = document.getElementById('c'); c.width = W; c.height = H;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, W, H); const a = d.data;
      // background = median of the four corners
      const corner = (cx, cy) => { const i = (cy * W + cx) * 4; return [a[i], a[i + 1], a[i + 2]]; };
      const cs = [corner(2, 2), corner(W - 3, 2), corner(2, H - 3), corner(W - 3, H - 3)];
      const bg = [0, 1, 2].map((k) => cs.map((c) => c[k]).sort((m, n) => m - n)[1]);
      // Flood-fill the background from the image border (only pixels close to bg colour), so dark graphite
      // parts INSIDE the object stay opaque. Then soften the boundary band.
      const N = W * H, dist = new Float32Array(N), isBg = new Uint8Array(N);
      for (let p = 0, i = 0; p < N; p++, i += 4) {
        const dr = a[i] - bg[0], dg = a[i + 1] - bg[1], db = a[i + 2] - bg[2];
        dist[p] = Math.sqrt(dr * dr + dg * dg + db * db);
      }
      const T = 16, stack = [];
      const push = (p) => { if (!isBg[p] && dist[p] <= T) { isBg[p] = 1; stack.push(p); } };
      for (let xx = 0; xx < W; xx++) { push(xx); push((H - 1) * W + xx); }
      for (let yy = 0; yy < H; yy++) { push(yy * W); push(yy * W + W - 1); }
      while (stack.length) {
        const p = stack.pop(), px = p % W;
        if (px > 0) push(p - 1); if (px < W - 1) push(p + 1);
        if (p >= W) push(p - W); if (p < N - W) push(p + W);
      }
      for (let p = 0, i = 0; p < N; p++, i += 4) {
        if (isBg[p]) { a[i + 3] = 0; continue; }
        // boundary softening: object pixels next to background get partial alpha by closeness to bg
        const px = p % W;
        const nearBg = (px > 0 && isBg[p - 1]) || (px < W - 1 && isBg[p + 1]) || (p >= W && isBg[p - W]) || (p < N - W && isBg[p + W]);
        if (nearBg && dist[p] < 60) {
          const al = Math.max(0.35, dist[p] / 60);
          a[i] = Math.min(255, Math.max(0, bg[0] + (a[i] - bg[0]) / al));
          a[i + 1] = Math.min(255, Math.max(0, bg[1] + (a[i + 1] - bg[1]) / al));
          a[i + 2] = Math.min(255, Math.max(0, bg[2] + (a[i + 2] - bg[2]) / al));
          a[i + 3] = Math.round(al * 255);
        }
      }
      const t = document.createElement('canvas'); t.width = W; t.height = H; t.getContext('2d').putImageData(d, 0, 0);
      const scaled = (src, max) => { const s = Math.min(1, max / Math.max(W, H)); const o = document.createElement('canvas');
        o.width = Math.round(W * s); o.height = Math.round(H * s); const ox = o.getContext('2d'); ox.imageSmoothingQuality = 'high';
        ox.drawImage(src, 0, 0, o.width, o.height); return o.toDataURL('image/webp', 0.9); };
      return isIcon
        ? { main: scaled(t, 512), small: scaled(t, 256) }
        : { main: scaled(t, 1600), dark: scaled(img, 1600) };
    }, { dataUrl, isIcon });
    const save = (suffix, url) => fs.writeFileSync(path.join(OUT, `${name}${suffix}.webp`), Buffer.from(url.split(',')[1], 'base64'));
    save('', res.main);
    if (res.small) save('-256', res.small);
    if (res.dark) save('-dark', res.dark);
    process.stdout.write('.');
  }
  await b.close();
  console.log(`\n${files.length} sources -> ${fs.readdirSync(OUT).length} files in assets/img/icons3d`);
})();
