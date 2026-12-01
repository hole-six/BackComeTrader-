const { chromium } = require('playwright');
const urls = ['/vi/blog', '/en/blog', '/vi/blog/kien-thuc', '/en/blog/bybit', '/vi/blog/forex/page/3', '/vi/author/mrdat', '/en/author/backcom', '/vi/sideway-la-gi-thi-truong-di-ngang-forex', '/vi/san-forex-spread-thap-chi-phi-giao-dich', '/vi/cach-chuyen-ib-doi-tac-exness-de-nhan-hoan-phi', '/en/binance-trading-fees-spot-futures', '/vi/hypurrscan-hyperliquid-backcomio'];
(async () => { const b = await chromium.launch(); const bad = [];
  for (const w of [375, 768, 1280, 1920]) { const p = await b.newPage({ viewport: { width: w, height: 900 } });
    for (const u of urls) { await p.goto('http://localhost:4305' + u, { waitUntil: 'load' }); await p.waitForTimeout(150);
      const r = await p.evaluate(() => { const sw = document.documentElement.scrollWidth, cw = document.documentElement.clientWidth; let off = ''; if (sw > cw) { for (const e of document.querySelectorAll('main *')) { const r = e.getBoundingClientRect(); if (r.right > cw + 1 && getComputedStyle(e).position !== 'fixed') { off = e.tagName + '.' + e.className.toString().slice(0, 40); break; } } } return { sw, cw, off }; });
      if (r.sw > r.cw) bad.push(`${w} ${u} ${r.sw}>${r.cw} ${r.off}`); }
    await p.close(); }
  console.log(bad.length ? bad.join('\n') : 'no horizontal overflow'); await b.close(); })();
