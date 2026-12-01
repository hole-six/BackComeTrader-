// Send one message to the Muse chat tab in the login browser. Usage: node muse-send.cjs <file-with-message>
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const msg = fs.readFileSync(process.argv[2], 'utf8').trim();
  const b = await chromium.connectOverCDP('http://127.0.0.1:9350');
  const m = b.contexts().flatMap(c => c.pages()).find(p => /muse\.ai/.test(p.url()));
  const box = m.getByPlaceholder('Message');
  await box.click();
  await box.fill(msg);
  await m.keyboard.press('Enter');
  console.log('sent', msg.length, 'chars');
  process.exit(0);
})();
