const { chromium } = require('playwright');
const S = 'C:/Users/AnhDuong/Downloads/BackCom/docs/research/T7-reader-app/shots/';
const pairs = [['src-blog-1440.png', 'loc-hub-0.png', 'cmp-hub-1440.png', 1440, 900], ['src-blog-390.png', 'loc-hub-m-0.png', 'cmp-hub-390.png', 390, 844], ['src-post-top-1440.png', 'loc-read-0.png', 'cmp-reader-1440.png', 1440, 900], ['src-post-top-390.png', 'loc-read-m-0.png', 'cmp-reader-390.png', 390, 844]];
(async () => {
  const b = await chromium.launch();
  for (const [a, l, out, w, h] of pairs) {
    const p = await b.newPage({ viewport: { width: w * 2 + 30, height: h + 40 } });
    const html = `<body style="margin:0;background:#333;font:14px sans-serif;color:#fff;display:flex;gap:30px"><div><div style="height:30px">reference (app.turtletrading.vn blog)</div><div style="width:${w}px;height:${h}px;overflow:hidden;background:url('file:///${S}${a}') top left no-repeat"></div></div><div><div style="height:30px">local /vi/library</div><div style="width:${w}px;height:${h}px;overflow:hidden;background:url('file:///${S}${l}') top left no-repeat"></div></div></body>`;
    require('fs').writeFileSync(S + '_m.html', html);
    await p.goto('file:///' + S + '_m.html'); await p.waitForTimeout(300);
    await p.screenshot({ path: S + out }); await p.close();
  }
  require('fs').unlinkSync(S + '_m.html');
  await b.close();
})();
