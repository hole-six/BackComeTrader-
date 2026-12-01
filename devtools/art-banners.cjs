// Ad / promo banners and other template-built images: render each spec in docs/brand/art/banners.json
// ({ file, tpl, w?, h?, q?, data }) from docs/brand/art/templates/<tpl>.html to the same path and size as the
// original (size read from the existing file unless w/h are given). Originals are backed up once to
// docs/brand/art/originals/ (these sets are not reproducible by scrape-posts.mjs).
//
//   node art-banners.cjs [--only=frag,frag] [--out=DIR]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const L = require('./art-lib.cjs');
const args = process.argv.slice(2);
const val = (n) => (args.find((a) => a.startsWith('--' + n + '=')) || '').split('=').slice(1).join('=');
const ONLY = val('only') ? val('only').split(',') : null;
const OUT = val('out');
const SPEC = val('spec') || path.join(L.ROOT, 'docs/brand/art/banners.json');
const PORT = 4353;
(async () => {
  let specs = JSON.parse(fs.readFileSync(SPEC, 'utf8')).filter((s) => s.file);
  if (ONLY) specs = specs.filter((s) => ONLY.some((o) => s.file.includes(o)));
  const led = L.ledger('changed-banners');
  const srv = await L.serveRoot(PORT);
  const browser = await chromium.launch();
  const enc = await L.encoder(browser);
  const pg = await browser.newPage();
  for (const s of specs) {
    const f = L.abs(s.file);
    const d = fs.existsSync(f) ? L.dims(f) : null;
    const w = s.w || d.w, h = s.h || d.h;
    await pg.setViewportSize({ width: w, height: h });
    await pg.goto(`http://127.0.0.1:${srv.port}/docs/brand/art/templates/${s.tpl}.html`);
    await pg.evaluate((x) => window.render(x), s.data || {});
    const png = await pg.screenshot({ type: 'png' });
    const type = L.mimeOf(f);
    const buf = await enc(png, { type, q: s.q || (type === 'image/jpeg' ? 0.88 : 0.86) });
    if (OUT) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, path.basename(f)), buf); }
    else {
      const b0 = fs.existsSync(f) ? fs.statSync(f).size : 0;
      if (b0) L.backup(f);
      fs.writeFileSync(f, buf);
      led.note(s.file, s.kind || 'banner', b0, buf.length);
    }
    console.log(s.file, w + 'x' + h, Math.round(buf.length / 1024) + 'k');
  }
  if (!OUT) led.save();
  await browser.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
