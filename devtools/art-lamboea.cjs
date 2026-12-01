// LamboEA app screenshots: the sidebar lockup reads "LamboEA / by Backcom.io". Mask the "by Backcom.io" line with a
// patch in the sidebar's own colour (sampled left and right of the text) and set "by BackComTrader" over it in the
// same size and grey, as an HTML overlay rendered back to the same file (WebP q0.86). The agent-* dialog shots carry
// no wordmark and are left alone (they are only re-encoded by art-reencode.cjs if at all).
//   node art-lamboea.cjs [--out=DIR]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const L = require('./art-lib.cjs');
const OUT = (process.argv.find((a) => a.startsWith('--out=')) || '').slice(6);
const DIR = path.join(L.ROOT, 'assets/img/promos/lamboea');
// text box of "by Backcom.io" at 1440x900 (scaled for the 960x600 shots)
const BOX = { x: 77, y: 50, w: 86, h: 18, fs: 13.4, base: 63.5 };
(async () => {
  const files = fs.readdirSync(DIR).filter((f) => /^lamboea-(home|terminal|tracker|risk-guard|accounts)-(en|vi)-(1440|960)\.webp$/.test(f));
  const srv = await L.serveRoot(4353);
  const browser = await chromium.launch();
  const enc = await L.encoder(browser);
  const led = L.ledger('changed-lamboea');
  for (const f of files) {
    const file = path.join(DIR, f);
    const { w, h } = L.dims(file);
    const k = w / 1440;
    const pg = await browser.newPage({ viewport: { width: w, height: h } });
    await pg.goto(`http://127.0.0.1:${srv.port}/docs/brand/art/templates/fonts.css`); // same origin for the fonts
    await pg.setContent(`<!doctype html><html><head><link rel="stylesheet" href="http://127.0.0.1:${srv.port}/docs/brand/art/templates/fonts.css"></head>
<body style="margin:0;background:#000"><div style="position:relative;width:${w}px;height:${h}px">
<img id="i" src="http://127.0.0.1:${srv.port}/assets/img/promos/lamboea/${f}" style="display:block;width:${w}px;height:${h}px">
<div id="patch" style="position:absolute"></div><span id="t" style="position:absolute;white-space:nowrap;font-family:'Be Vietnam Pro';font-weight:500"></span></div></body></html>`);
    await pg.evaluate(async ({ B, k }) => {
      const img = document.getElementById('i'); await img.decode(); await document.fonts.load('500 14px "Be Vietnam Pro"');
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      const px = (X, Y) => { const d = x.getImageData(Math.round(X), Math.round(Y), 1, 1).data; return `rgb(${d[0]},${d[1]},${d[2]})`; };
      const bx = B.x * k, by = B.y * k, bw = B.w * k, bh = B.h * k;
      const left = px(bx - 3 * k, by + bh / 2), right = px(bx + bw + 3 * k, by + bh / 2), top = px(bx + bw / 2, by - 2 * k), bottom = px(bx + bw / 2, by + bh + 2 * k);
      // text colour: the lightest pixel of the old line (its glyph grey)
      let best = [0, 0, 0], lum = -1;
      const d = x.getImageData(Math.round(bx), Math.round(by), Math.round(bw), Math.round(bh)).data;
      for (let i = 0; i < d.length; i += 4) { const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; if (l > lum) { lum = l; best = [d[i], d[i + 1], d[i + 2]]; } }
      const p = document.getElementById('patch');
      Object.assign(p.style, { left: bx - 1 * k + 'px', top: by + 'px', width: bw + 34 * k + 'px', height: bh + 'px', background: `linear-gradient(90deg, ${left}, ${right})`, boxShadow: `0 0 ${2 * k}px ${2 * k}px ${top}`, maskImage: 'linear-gradient(90deg, transparent 0, #000 4px, #000 calc(100% - 8px), transparent)' });
      const t = document.getElementById('t');
      t.textContent = 'by BackComTrader';
      Object.assign(t.style, { left: bx + 2 * k + 'px', top: by + 'px', fontSize: B.fs * k + 'px', lineHeight: bh + 'px', color: `rgb(${best.map((v) => Math.round(v * 0.96)).join(',')})` });
    }, { B: BOX, k });
    const png = await pg.screenshot({ type: 'png' });
    await pg.close();
    const buf = await enc(png, { type: 'image/webp', q: 0.86 });
    if (OUT) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, f), buf); }
    else { const b0 = fs.statSync(file).size; L.backup(file); fs.writeFileSync(file, buf); led.note('/assets/img/promos/lamboea/' + f, 'lamboea', b0, buf.length); }
    console.log(f, Math.round(buf.length / 1024) + 'k');
  }
  if (!OUT) led.save();
  await browser.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
