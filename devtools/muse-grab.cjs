// Download every Muse image whose caption names a bc-* file. Saves to docs/brand/muse/out/<name>.<ext>
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const outDir = path.join(__dirname, '../docs/brand/muse/out'); fs.mkdirSync(outDir, { recursive: true });
  const b = await chromium.connectOverCDP('http://127.0.0.1:9350');
  const m = b.contexts().flatMap(c => c.pages()).find(p => /muse\.ai/.test(p.url()));
  const items = await m.evaluate(async () => {
    // walk the DOM in order; remember the last bc-* name seen in text, attach to following images
    const res = []; let last = null;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      if (n.nodeType === 3) { const mm = n.textContent.match(/\b(bc-(?:ic|hero|eco|spot|empty|cover|promo)[a-z0-9-]*)/); if (mm) last = mm[1]; }
      else if (n.tagName === 'IMG' && n.naturalWidth >= 256 && last) { res.push({ name: last, src: n.currentSrc || n.src }); last = null; }
    }
    const out = [];
    for (const r of res) {
      try { const blob = await (await fetch(r.src)).blob(); const buf = await blob.arrayBuffer();
        let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
        out.push({ name: r.name, type: blob.type, b64: btoa(s) }); } catch (e) { out.push({ name: r.name, err: String(e) }); }
    }
    return out;
  });
  let saved = 0;
  for (const it of items) {
    if (it.err) { console.log('ERR', it.name, it.err); continue; }
    const ext = /png/.test(it.type) ? 'png' : /webp/.test(it.type) ? 'webp' : 'jpg';
    fs.writeFileSync(path.join(outDir, `${it.name}.${ext}`), Buffer.from(it.b64, 'base64')); saved++;
  }
  console.log('saved', saved, 'names:', [...new Set(items.map(i => i.name))].join(' '));
  process.exit(0);
})();
