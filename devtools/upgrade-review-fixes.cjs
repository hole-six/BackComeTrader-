// Upgrade consistency review: element-level before | after sheet of the review's own fixes (docs/research/upgrade/REVIEW.md).
// "Before" is rendered from the same build with each stylesheet cut at its "consistency review (docs/research/upgrade/REVIEW.md)"
// block (and the AI hub stylesheet cut after its last original rule), so the only difference is the review's CSS.
// Writes docs/research/upgrade/contact-fixes-<theme>.png. Usage (from devtools/): node upgrade-review-fixes.cjs [--base=http://localhost:4399]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const BASE = arg('base', 'http://localhost:4399');
const OUT = path.join(__dirname, '..', 'docs/research/upgrade');
const TMP = path.join(OUT, 'review/fixes');
fs.mkdirSync(TMP, { recursive: true });
// [id, label, url, selector, width, height, dx, dy]   clip = element box origin + (dx, dy), fixed size
const ITEMS = [
  ['home-eyebrow', 'Home: section eyebrow (gold text + 1px line -> ink-4 + 16x2 gold bar)', '/vi/', '.hv-eyebrow', 720, 120, -12, -14],
  ['home-figs', 'Home: comparison figures in the number face', '/vi/', '.cmp-row--total', 1000, 120, -8, -8],
  ['hub-kpi', 'Broker hub: KPI figures in the number face', '/vi/broker', '.bkh > header > dl', 420, 300, -8, -8],
  ['exness-offer', 'Broker detail: cyan/violet diamond pill -> gold; rate in the number face', '/vi/broker/exness', '#bk2-cta', 520, 200, -8, -8],
  ['compare-th', 'Compare table: header 12.5px/800/ink-3 -> site table header', '/vi/so-sanh-hoan-phi-cac-san', '.bct-tool table', 1000, 150, -2, -2],
  ['turbo-eyebrow', 'Exness Turbo: eyebrow bar 20px gradient -> 16x2 solid gold', '/vi/exness-turbo', '.tb-eyebrow', 520, 60, -12, -16],
  ['turbo-gauge', 'Exness Turbo: gauge figure in the number face', '/vi/exness-turbo', '.tb-gauge__center', 300, 140, -60, -20],
  ['lotsize-table', 'Tool article table: header 13px/ink -> site table header', '/vi/tools/position-size-calculator', '.bct-article table', 860, 170, -2, -2],
  ['post-table', 'Blog table: header ink-4 -> ink-dim (hover neutral)', '/vi/phi-giao-dich-xm-chi-tiet', '[data-bc-blog-body] .bct-tw', 820, 170, -2, -2],
  ['post-abox', 'Blog author box: eyebrow bar 14px deep gold -> 16x2 gold', '/vi/phi-giao-dich-xm-chi-tiet', '.bcp-abox', 820, 120, -2, -2],
  ['about-timeline', 'About timeline: figures in mono -> number face', '/vi/about-us', '.st-row-12', 1000, 150, -8, -8],
  ['library-card', 'Library widget: light-theme inner highlight', '/vi/library', '.lib-w', 340, 160, -10, -10],
  ['ai-table', '/ai/ ranking table: caps header, zebra, 16px radius', '/ai/html/vi/rankings/broker-highest-gold-rebate.html', '.tw', 900, 220, -4, -4],
];
const cutReview = (css, file) => {
  if (file.endsWith('hub.css')) return css.split('ul.cols{columns:2 240px;padding-left:18px}')[0] + 'ul.cols{columns:2 240px;padding-left:18px}\n';
  const m = /\/\*[^*]*?[Cc]onsistency review \(docs\/research\/upgrade\/REVIEW\.md\)/.exec(css);
  return m ? css.slice(0, m.index) : css;
};
const uri = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
(async () => {
  const b = await chromium.launch();
  for (const theme of ['dark', 'light']) {
    for (const phase of ['before', 'after']) {
      const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', colorScheme: theme });
      await ctx.addInitScript((t) => { try { localStorage.setItem('bc-theme', t); localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); localStorage.setItem('bc_turbo_bar_until', String(Date.now() + 864e5)); } catch {} }, theme);
      if (phase === 'before') await ctx.route(/\.css(\?|$)/, async (r) => { const res = await r.fetch(); const u = new URL(r.request().url()).pathname; await r.fulfill({ response: res, body: cutReview(await res.text(), u) }); });
      const p = await ctx.newPage();
      for (const [id, , url, sel, w, h, dx, dy] of ITEMS) {
        try {
          await p.goto(BASE + url, { waitUntil: 'networkidle', timeout: 60000 });
          const el = await p.$(sel);
          if (!el) { console.log('MISSING', id, sel); continue; }
          await el.scrollIntoViewIfNeeded();
          await p.evaluate(() => window.scrollBy(0, -200));
          await p.waitForTimeout(400);
          const bb = await el.boundingBox();
          await p.screenshot({ path: path.join(TMP, `${id}-${theme}-${phase}.png`), animations: 'disabled', clip: { x: Math.max(0, bb.x + dx), y: Math.max(0, bb.y + dy), width: w, height: h } });
        } catch (e) { console.log('ERR', id, e.message.split('\n')[0]); }
      }
      await ctx.close();
    }
    const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
    const LBL = 'font:600 13px/1.3 system-ui,sans-serif;color:#F7F6F2;padding:7px 9px;background:#1B1B1F;border-bottom:2px solid #FFC72C';
    const SUB = 'font:500 11px/1 system-ui,sans-serif;color:#A9A8A3;padding:5px 0 4px';
    const S = 0.8;
    const rows = ITEMS.map(([id, label, , , w, h]) => {
      const cell = (ph) => { const f = path.join(TMP, `${id}-${theme}-${ph}.png`); return fs.existsSync(f) ? `<img src="${uri(f)}" style="display:block;width:${Math.round(w * S)}px;height:${Math.round(h * S)}px">` : `<div style="width:${Math.round(w * S)}px;height:${Math.round(h * S)}px;background:#141416"></div>`; };
      return `<div style="break-inside:avoid;margin:0 0 14px"><div style="${LBL}">${label}</div><div style="display:flex;gap:8px;flex-wrap:wrap"><div><div style="${SUB}">before review</div>${cell('before')}</div><div><div style="${SUB}">after review</div>${cell('after')}</div></div></div>`;
    }).join('');
    await p.setContent(`<body style="margin:0;background:#2C2C32;padding:14px;width:2560px"><div style="font:700 18px system-ui;color:#FFC72C;margin:0 0 12px">BackComTrader consistency review: element-level fixes · ${theme}</div><div style="columns:2;column-gap:24px">${rows}</div></body>`);
    await p.waitForTimeout(500);
    const out = path.join(OUT, `contact-fixes-${theme}.png`);
    await (await p.$('body')).screenshot({ path: out });
    await p.close();
    console.log('ok', out);
  }
  await b.close();
})();
