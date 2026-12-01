// One-off brand swaps on single images that the template/matcher scripts do not cover:
//   - home/brand/app-mockup-v2.webp, app-phone.webp: the tilted phone shows "BACKCOM" in the app header. The gold
//     glyphs inside a rough region are found by colour, their principal axis gives the tilt, centre and extent; the
//     rotated box is painted over with the header colour (gradient across the box, sampled above/below it) and the
//     BackComTrader logo is drawn in its place at the same tilt.
//   - blog/gravatar-backcom.png: the BackComTrader author avatar (the new mark on graphite) instead of the old "C".
// Originals are backed up to docs/brand/art/originals/.   node art-appshots.cjs [--out=DIR]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const L = require('./art-lib.cjs');
const OUT = (process.argv.find((a) => a.startsWith('--out=')) || '').slice(6);
const TILTED = [
  { url: '/assets/img/home/brand/app-mockup-v2.webp', region: [395, 135, 630, 235], q: 0.86 },
  { url: '/assets/img/home/brand/app-phone.webp', region: [145, 38, 250, 95], q: 0.86 },
];
(async () => {
  const srv = await L.serveRoot(4353);
  const B = `http://127.0.0.1:${srv.port}`;
  const browser = await chromium.launch();
  const pg = await browser.newPage();
  await pg.goto(`${B}/docs/brand/art/templates/wordmark.html`);
  const led = L.ledger('changed-banners');
  const write = (url, buf, kind) => {
    const f = L.abs(url);
    if (OUT) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, path.basename(f)), buf); return; }
    const b0 = fs.statSync(f).size; L.backup(f); fs.writeFileSync(f, buf); led.note(url, kind, b0, buf.length);
  };
  for (const t of TILTED) {
    const r = await pg.evaluate(async ({ src, region, q, logo }) => {
      const load = (s) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = s; });
      const img = await load(src), lg = await load(logo);
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
      const [rx0, ry0, rx1, ry1] = region; const d = x.getImageData(rx0, ry0, rx1 - rx0, ry1 - ry0).data; const rw = rx1 - rx0;
      // gold glyph pixels: bright, warm (r > b by a margin)
      const pts = [];
      for (let i = 0; i < d.length; i += 4) { const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; if (l > 110 && d[i] - d[i + 2] > 70) { const p = i / 4; pts.push([rx0 + (p % rw), ry0 + Math.floor(p / rw)]); } }
      let mx = 0, my = 0; for (const [a, b] of pts) { mx += a; my += b; } mx /= pts.length; my /= pts.length;
      let sxx = 0, syy = 0, sxy = 0; for (const [a, b] of pts) { sxx += (a - mx) ** 2; syy += (b - my) ** 2; sxy += (a - mx) * (b - my); }
      const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy); const ca = Math.cos(ang), sa = Math.sin(ang);
      let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
      for (const [a, b] of pts) { const u = (a - mx) * ca + (b - my) * sa, v = -(a - mx) * sa + (b - my) * ca; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, cx = mx + cu * ca - cv * sa, cy = my + cu * sa + cv * ca;
      const W = u1 - u0, H = v1 - v0;
      // header colour above and below the word, along its normal
      const at = (k) => { const px = x.getImageData(Math.round(cx - k * sa), Math.round(cy + k * ca), 1, 1).data; return `rgb(${px[0]},${px[1]},${px[2]})`; };
      const above = at(-H * 0.95), below = at(H * 0.95);
      x.save(); x.translate(cx, cy); x.rotate(ang);
      const pw = W + H * 0.9, ph = H * 1.6;
      const g = x.createLinearGradient(0, -ph / 2, 0, ph / 2); g.addColorStop(0, above); g.addColorStop(1, below);
      x.fillStyle = g; x.filter = `blur(${Math.max(0.6, H * 0.06)}px)`; x.fillRect(-pw / 2, -ph / 2, pw, ph); x.filter = 'none';
      const lh = H * 1.55, lw = lh * 324.82 / 50.28; const sw = Math.min(lw, W * 1.12), sh = sw / (324.82 / 50.28);
      x.drawImage(lg, -W / 2 - H * 0.05, -sh / 2, sw, sh);
      x.restore();
      return { data: c.toDataURL('image/webp', q).split(',')[1], ang: ang * 180 / Math.PI, W, H, n: pts.length };
    }, { src: B + t.url, region: t.region, q: t.q, logo: B + '/assets/img/brand/logo-horizontal-on-dark.svg' });
    console.log(t.url, `tilt ${r.ang.toFixed(1)}deg box ${r.W.toFixed(0)}x${r.H.toFixed(0)} (${r.n} px)`);
    write(t.url, Buffer.from(r.data, 'base64'), 'app-shot');
  }
  // author avatar
  const av = await pg.evaluate(async ({ mark }) => {
    const i = new Image(); i.src = mark; await i.decode();
    const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d');
    x.fillStyle = '#0B0B0C'; x.fillRect(0, 0, 96, 96);
    const g = x.createRadialGradient(48, 44, 4, 48, 48, 60); g.addColorStop(0, 'rgba(255,199,44,.16)'); g.addColorStop(1, 'rgba(255,199,44,0)'); x.fillStyle = g; x.fillRect(0, 0, 96, 96);
    x.drawImage(i, 14, 12, 68, 68);
    return c.toDataURL('image/png').split(',')[1];
  }, { mark: B + '/assets/img/brand/logo-mark.svg' });
  write('/assets/img/blog/gravatar-backcom.png', Buffer.from(av, 'base64'), 'avatar');
  if (!OUT) led.save();
  await browser.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
