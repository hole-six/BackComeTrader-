// Exports the live header lockup (src/layout/logo.mjs, concept A) as SVG + transparent PNGs:
// lockup on dark (white wordmark), lockup on light (dark wordmark), mark only, and the header pill as shown in the site.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'docs/brand/logo-export');
(async () => {
  const { logoSvg } = await import('../src/layout/logo.mjs');
  const raw = logoSvg('BackComTrader').replace(' class="bc-logo bc-logo-svg"', ' xmlns="http://www.w3.org/2000/svg"');
  const dark = raw.replace(/<g class="lg-l"[\s\S]*?<\/g><\/g>/, '').replace('stroke="currentColor"', 'stroke="#FFFFFF"');
  const light = raw.replace(/<g class="lg-l"[\s\S]*?<\/g><\/g>/, '').replace('stroke="currentColor"', 'stroke="#121110"');
  const mark = dark.replace(/<g fill="none" stroke="#FFFFFF"[\s\S]*<\/g><\/svg>$/, '</svg>').replace(/viewBox="[^"]+"/, 'viewBox="1.2 1.2 54.4 54.4"');
  const files = { 'backcomtrader-logo-on-dark.svg': dark, 'backcomtrader-logo-on-light.svg': light, 'backcomtrader-mark.svg': mark };
  for (const [f, s] of Object.entries(files)) fs.writeFileSync(path.join(OUT, f), s);
  const b = await chromium.launch(); const p = await b.newPage({ deviceScaleFactor: 1 });
  async function png(svg, w, h, file, bg = 'transparent', pad = 0) {
    await p.setViewportSize({ width: w + pad * 2, height: h + pad * 2 });
    await p.setContent(`<html><body style="margin:0;background:${bg}"><div style="padding:${pad}px;width:${w}px;height:${h}px">${svg.replace('<svg ', `<svg width="${w}" height="${h}" `)}</div></body></html>`);
    await p.screenshot({ path: path.join(OUT, file), omitBackground: bg === 'transparent' });
  }
  const R = 332.52 / 54.4;
  for (const w of [1200, 2400]) { const h = Math.round(w / R); await png(dark, w, h, `backcomtrader-logo-on-dark-${w}.png`); await png(light, w, h, `backcomtrader-logo-on-light-${w}.png`); }
  for (const s of [512, 1024]) await png(mark, s, s, `backcomtrader-mark-${s}.png`);
  // header pill exactly like the screenshot (dark rounded pill, gold b, white wordmark)
  const pw = 1400, ph = 300;
  await p.setViewportSize({ width: pw, height: ph });
  await p.setContent(`<html><body style="margin:0;background:transparent"><div style="width:${pw}px;height:${ph}px;border-radius:${ph / 2}px;background:#1a1a1c;border:4px solid #2c2c30;box-sizing:border-box;display:flex;align-items:center;justify-content:center">${dark.replace('<svg ', `<svg width="${pw - 260}" height="${Math.round((pw - 260) / R)}" `)}</div></body></html>`);
  await p.screenshot({ path: path.join(OUT, 'backcomtrader-logo-pill.png'), omitBackground: true });
  await b.close(); console.log(fs.readdirSync(OUT).join('\n'));
})();
