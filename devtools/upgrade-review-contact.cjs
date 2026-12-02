// Upgrade consistency review: contact sheets of before | after (first screen) for the key pages of every area.
// Before = each area's own before shot (docs/research/upgrade/<area>/before, taken at the start of the upgrade pass);
// home uses the QA snapshot; the /ai/ ranking page uses review/before (old hub.css, see upgrade-review-shots.cjs --aiold)
// (was: home and /ai/ use the QA snapshot (docs/research/qa-visual/shots) because no area took one. After = review/after.
// Writes docs/research/upgrade/contact-<w>-<theme>.png. Usage (from devtools/): node upgrade-review-contact.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const R = path.join(__dirname, '..', 'docs/research');
const U = path.join(R, 'upgrade');
const before = (name, w, t) => {
  const d = w === 1440 ? 'd' : 'm';
  const map = {
    home: `qa-visual/shots/home-vi.loc-${t}.${w}.png`,
    'broker-hub': `upgrade/brokers/before/vi-broker-${w}-${t}.png`,
    'broker-exness': `upgrade/brokers/before/vi-exness-${w}-${t}.png`,
    compare: `upgrade/brokers/before/vi-compare-${w}-${t}.png`,
    'okx-en': `upgrade/brokers/before/en-okx-${w}-${t}.png`,
    bonus: `upgrade/promos/before/bonus-${w}-${t}.png`,
    turbo: `upgrade/promos/before/exness-turbo-${w}-${t}.png`,
    lamboea: `upgrade/promos/before/lamboea-${w}-${t}.png`,
    'tools-hub': `upgrade/tools/before/hub-${w}-${t}.png`,
    lotsize: `upgrade/tools/before/lotsize-${w}-${t}.png`,
    blog: `upgrade/blog/before/index-${w}-${t}.png`,
    post: `upgrade/blog/before/post-tables-${w}-${t}.png`,
    about: `upgrade/static/before/about-${d}-${t}.jpg`,
    vip: `upgrade/static/before/vip-${d}-${t}.jpg`,
    privacy: `upgrade/static/before/privacy-${d}-${t}.jpg`,
    chart: `upgrade/chart+library/before/chart-${w === 1440 ? 'single' : 'm'}-${t}.png`,
    library: `upgrade/chart+library/before/lib-hub${w === 1440 ? '' : '-m'}-${t}.png`,
    ai: `qa-visual/shots/aihub-vi.loc-${t}.${w}.png`,
    'ai-rank': `upgrade/review/before/ai-rank-${w}-${t}.png`,
  };
  return map[name] ? path.join(R, map[name]) : null;
};
const NAMES = ['home', 'broker-hub', 'broker-exness', 'compare', 'okx-en', 'bonus', 'turbo', 'lamboea', 'tools-hub', 'lotsize', 'blog', 'post', 'about', 'vip', 'privacy', 'chart', 'library', 'ai-rank'];
const LABEL = { home: '/vi/ home', 'broker-hub': '/vi/broker', 'broker-exness': '/vi/broker/exness', compare: '/vi/so-sanh-hoan-phi-cac-san', 'okx-en': '/en/exchange/okx', bonus: '/vi/bonus', turbo: '/vi/exness-turbo', lamboea: '/vi/lamboea', 'tools-hub': '/vi/tools', lotsize: '/vi/tools/position-size-calculator', blog: '/vi/blog', post: '/vi/phi-giao-dich-xm-chi-tiet', about: '/vi/about-us', vip: '/vi/vip', privacy: '/vi/privacy-policy', chart: '/vi/tools/chart', library: '/vi/library', ai: '/ai/ (no area owner)', 'ai-rank': '/ai/ ranking page (no area owner)' };
const uri = (f) => `data:image/${f.endsWith('.jpg') ? 'jpeg' : 'png'};base64,` + fs.readFileSync(f).toString('base64');
const LBL = 'font:600 13px/1.2 system-ui,sans-serif;color:#F7F6F2;padding:7px 9px;background:#1B1B1F;border-bottom:2px solid #FFC72C;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
const SUB = 'font:500 11px/1 system-ui,sans-serif;color:#A9A8A3;padding:5px 0 4px';
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
  for (const [w, t] of [[1440, 'dark'], [1440, 'light'], [390, 'dark'], [390, 'light']]) {
    const vh = w === 1440 ? 900 : 844;
    const s = w === 1440 ? 0.3 : 0.5;
    const cw = Math.round(w * s), ch = Math.round(vh * s);
    const per = w === 1440 ? 2 : 4;
    const cell = (f) => f && fs.existsSync(f)
      ? `<div style="width:${cw}px;height:${ch}px;overflow:hidden;background:#000"><img src="${uri(f)}" style="width:${cw}px;display:block"></div>`
      : `<div style="width:${cw}px;height:${ch}px;display:grid;place-items:center;background:#141416;color:#8E8E93;font:12px system-ui">no before shot</div>`;
    const tiles = NAMES.map((n) => {
      const a = path.join(U, 'review/after', `${n}-${w}-${t}.png`);
      return `<div style="width:${cw * 2 + 6}px"><div style="${LBL}">${LABEL[n]}</div>
        <div style="display:flex;gap:6px"><div><div style="${SUB}">before</div>${cell(before(n, w, t))}</div><div><div style="${SUB}">after</div>${cell(a)}</div></div></div>`;
    }).join('');
    await p.setContent(`<body style="margin:0;background:#2C2C32;padding:14px;width:${per * (cw * 2 + 6) + (per - 1) * 18}px">
      <div style="font:700 18px system-ui;color:#FFC72C;margin:0 0 12px">BackComTrader upgrade review · first screen · ${w}px · ${t}</div>
      <div style="display:flex;flex-wrap:wrap;gap:16px 18px">${tiles}</div></body>`);
    await p.waitForTimeout(400);
    const out = path.join(U, `contact-${w}-${t}.png`);
    await (await p.$('body')).screenshot({ path: out });
    console.log('ok', out);
  }
  await b.close();
})();
