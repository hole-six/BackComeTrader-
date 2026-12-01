const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
(async () => {
  const b = await chromium.connectOverCDP('http://127.0.0.1:9350');
  const m = b.contexts().flatMap(c => c.pages()).find(p => /muse\.ai/.test(p.url()));
  const btn = m.getByRole('button', { name: 'Download' }).last();
  const [dl] = await Promise.all([m.waitForEvent('download', { timeout: 90000 }), btn.click()]);
  const dir = path.join(__dirname, '../docs/brand/muse/zip'); fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, dl.suggestedFilename() || 'backcom-icon-set.zip');
  await dl.saveAs(out);
  console.log('saved', out, fs.statSync(out).size);
  await m.keyboard.press('Escape').catch(() => {});
  process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
