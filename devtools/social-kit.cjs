// BackComTrader social media brand kit: Muse background plates (docs/brand/muse/social/plates, no text) + the exact
// vector logo (src/layout/logo.mjs) + owner slogan, rendered at each platform's size, dark and light.
// Output: docs/brand/social-kit/<theme>/*.png, contact sheets, README.md, and backcomtrader-social-kit.zip
//   node devtools/social-kit.cjs
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const PLATES = path.join(ROOT, 'docs/brand/muse/social/plates');
const OUT = path.join(ROOT, 'docs/brand/social-kit');
const FONTS = path.join(ROOT, 'assets/fonts');
const R = 332.52 / 54.4; // lockup width / height

const THEME = {
  dark: { bg: '#0B0B0C', ink: '#FFFFFF', sub: 'rgba(255,255,255,.72)', chip: 'rgba(255,199,44,.12)', chipInk: '#FFC72C', line: 'rgba(255,199,44,.35)' },
  light: { bg: '#F7F6F2', ink: '#121110', sub: 'rgba(18,17,16,.66)', chip: 'rgba(18,17,16,.06)', chipInk: '#8A6400', line: 'rgba(138,100,0,.35)' },
};
const SLOGAN_A = 'Hiểu Giao Dịch.', SLOGAN_B = 'Rõ Chi Phí.';
const TAG = 'Hoàn phí Exness · XM · Vantage';
const SITE = 'backcomtrader.vn';

(async () => {
  const { logoSvg } = await import(path.join(ROOT, 'src/layout/logo.mjs').replace(/\\/g, '/').replace(/^([A-Z]):/, 'file:///$1:'));
  const raw = logoSvg('BackComTrader').replace(' class="bc-logo bc-logo-svg"', ' xmlns="http://www.w3.org/2000/svg"').replace(/<g class="lg-l"[\s\S]*?<\/g><\/g>/, '');
  const lockup = (t) => raw.replace('stroke="currentColor"', `stroke="${THEME[t].ink}"`);
  const mark = (color = '#FFC72C') => raw.replace(/<g fill="none" stroke="currentColor"[\s\S]*<\/g><\/svg>$/, '</svg>').replace(/viewBox="[^"]+"/, 'viewBox="1.2 1.2 54.4 54.4"').replace(/#FFC72C/g, color);
  const sized = (svg, w, h) => svg.replace('<svg ', `<svg width="${w}" height="${h}" `);
  const plate = (name) => { const f = path.join(PLATES, name + '.png'); return 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'); };
  const fontCss = [400, 500, 600, 700, 800].flatMap((w) => ['latin', 'latin-ext', 'vietnamese'].map((s) => {
    const f = path.join(FONTS, `be-vietnam-pro-${w}-${s}.woff2`); return fs.existsSync(f) ? `@font-face{font-family:BVP;font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(f).toString('base64')}) format('woff2')}` : '';
  })).join('');

  const shell = (w, h, t, bgImg, body, pos = 'center') => `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
    *{box-sizing:border-box;margin:0}html,body{width:${w}px;height:${h}px;overflow:hidden}
    body{font-family:BVP,system-ui,sans-serif;background:${THEME[t].bg} ${bgImg ? `url(${bgImg}) ${pos}/cover no-repeat` : ''};color:${THEME[t].ink};position:relative}
    .slogan{font-weight:800;letter-spacing:-.02em;line-height:1.05}.slogan .g{color:#FFC72C}${t === 'light' ? '.slogan .g{color:#C99300}' : ''}
    .tag{font-weight:600;color:${THEME[t].sub}}.chip{display:inline-flex;align-items:center;gap:.5em;padding:.45em 1em;border-radius:999px;background:${THEME[t].chip};color:${THEME[t].chipInk};font-weight:700}
    .site{font-weight:700;color:${THEME[t].sub};letter-spacing:.02em}.rule{height:3px;background:linear-gradient(90deg,#FFC72C,transparent);border-radius:3px}
  </style></head><body>${body}</body></html>`;

  // banner content block: lockup + slogan + tag + site, sized from a base unit u (px)
  const block = (t, u, align = 'left', two = true) => `<div style="display:flex;flex-direction:column;align-items:${align === 'left' ? 'flex-start' : 'center'};gap:${u * 0.85}px;text-align:${align}">
      ${sized(lockup(t), Math.round(u * 17), Math.round(u * 17 / R))}
      <div class="rule" style="width:${u * 5}px"></div>
      <div class="slogan" style="font-size:${u * (two ? 2.6 : 2.2)}px"><span class="g">${SLOGAN_A}</span>${two ? '<br>' : ' '}${SLOGAN_B}</div>
      <div style="display:flex;gap:${u * 0.6}px;align-items:center;flex-wrap:wrap;justify-content:${align === 'left' ? 'flex-start' : 'center'}"><span class="chip" style="font-size:${u * 0.95}px">${TAG}</span><span class="site" style="font-size:${u * 0.95}px">${SITE}</span></div>
    </div>`;
  const pill = (t, w) => `<div style="display:inline-flex;align-items:center;padding:${w * 0.07}px ${w * 0.11}px;border-radius:999px;background:${t === 'dark' ? 'rgba(20,20,22,.78)' : 'rgba(255,255,255,.82)'};border:2px solid ${t === 'dark' ? 'rgba(255,255,255,.08)' : 'rgba(18,17,16,.08)'};backdrop-filter:blur(8px)">${sized(lockup(t), w, Math.round(w / R))}</div>`;

  const JOBS = [];
  for (const t of ['dark', 'light']) {
    const cover1 = plate(`bc-cover-social-${t}-1`), cover2 = plate(`bc-cover-social-${t}-2`), sq = plate(`bc-square-social-${t}-1`),
      story = plate(`bc-story-social-${t}-1`), ultra = plate(`bc-ultrawide-social-${t}-1`);
    // avatars (circle-safe: mark inside the central 56 %)
    JOBS.push([t, 'avatar-1080.png', 1080, 1080, shell(1080, 1080, t, null, `<div style="position:absolute;inset:0;display:grid;place-items:center;background:radial-gradient(circle at 50% 45%,${t === 'dark' ? '#232328' : '#FFFFFF'} 0%,${THEME[t].bg} 70%)">${sized(mark(t === 'dark' ? '#FFC72C' : '#E0A800'), 600, 600)}</div>`)]);
    JOBS.push([t, 'avatar-gold-1080.png', 1080, 1080, shell(1080, 1080, t, null, `<div style="position:absolute;inset:0;display:grid;place-items:center;background:radial-gradient(circle at 35% 30%,#FFD866 0%,#FFC72C 45%,#E0A800 100%)">${sized(mark(t === 'dark' ? '#121110' : '#FFFFFF'), 600, 600)}</div>`)]);
    // Facebook cover 1640x624 (mobile shows ~ the central 1230 px): content centred-left inside the safe band
    JOBS.push([t, 'facebook-cover-1640x624.png', 1640, 624, shell(1640, 624, t, cover1, `<div style="position:absolute;left:200px;top:0;bottom:0;display:flex;align-items:center">${block(t, 30)}</div>`, 'right center')]);
    // YouTube banner 2560x1440, everything inside the 1546x423 centre safe area
    JOBS.push([t, 'youtube-banner-2560x1440.png', 2560, 1440, shell(2560, 1440, t, cover1, `<div style="position:absolute;left:507px;top:508px;width:1546px;height:423px;display:flex;align-items:center;justify-content:center">${block(t, 37, 'center', false)}</div>`)]);
    // Wide banner 1500x500 (Zalo OA / Telegram / X-style headers)
    JOBS.push([t, 'banner-1500x500.png', 1500, 500, shell(1500, 500, t, ultra, `<div style="position:absolute;left:110px;top:0;bottom:0;display:flex;align-items:center">${block(t, 22, 'left', false)}</div>`, 'right center')]);
    // LinkedIn-style ultra-wide 1584x396
    JOBS.push([t, 'banner-1584x396.png', 1584, 396, shell(1584, 396, t, ultra, `<div style="position:absolute;left:100px;top:0;bottom:0;display:flex;align-items:center">${block(t, 17, 'left', false)}</div>`, 'right center')]);
    // Link preview / OG 1200x630
    JOBS.push([t, 'og-1200x630.png', 1200, 630, shell(1200, 630, t, cover1, `<div style="position:absolute;left:90px;top:0;bottom:0;display:flex;align-items:center">${block(t, 28)}</div>`, 'right center')]);
    // Square post 1080x1080 (logo + slogan) and an empty post template with the logo in the corner
    JOBS.push([t, 'post-1080.png', 1080, 1080, shell(1080, 1080, t, sq, `<div style="position:absolute;left:60px;right:60px;top:150px;bottom:120px;display:flex;align-items:center;justify-content:center">${block(t, 36, 'center')}</div>`)]);
    JOBS.push([t, 'post-template-1080.png', 1080, 1080, shell(1080, 1080, t, sq, `<div style="position:absolute;left:0;right:0;top:60px;display:flex;justify-content:center">${pill(t, 380)}</div><div style="position:absolute;left:0;right:0;top:170px;display:flex;justify-content:center"><span class="chip" style="font-size:24px">${SITE}</span></div>`)]);
    // Story 1080x1920
    JOBS.push([t, 'story-1080x1920.png', 1080, 1920, shell(1080, 1920, t, story, `<div style="position:absolute;left:70px;right:70px;top:260px">${block(t, 46)}</div>`)]);
    JOBS.push([t, 'story-template-1080x1920.png', 1080, 1920, shell(1080, 1920, t, story, `<div style="position:absolute;left:0;right:0;top:150px;display:flex;justify-content:center">${pill(t, 520)}</div>`)]);
    // clean backgrounds (no text) at full Muse resolution, for designers
    for (const n of [`bc-cover-social-${t}-1`, `bc-cover-social-${t}-2`, `bc-square-social-${t}-1`, `bc-story-social-${t}-1`, `bc-ultrawide-social-${t}-1`]) {
      fs.mkdirSync(path.join(OUT, t, 'backgrounds'), { recursive: true });
      fs.copyFileSync(path.join(PLATES, n + '.png'), path.join(OUT, t, 'backgrounds', n.replace('bc-', '').replace('-social', '') + '.png'));
    }
  }

  const b = await chromium.launch(); const p = await b.newPage();
  for (const [t, file, w, h, html] of JOBS) {
    fs.mkdirSync(path.join(OUT, t), { recursive: true });
    await p.setViewportSize({ width: w, height: h }); await p.setContent(html, { waitUntil: 'load' }); await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(OUT, t, file) });
    console.log(t, file);
  }
  // logo files
  const LOGO = path.join(OUT, 'logo'); fs.mkdirSync(LOGO, { recursive: true });
  for (const f of fs.readdirSync(path.join(ROOT, 'docs/brand/logo-export'))) fs.copyFileSync(path.join(ROOT, 'docs/brand/logo-export', f), path.join(LOGO, f));
  // contact sheets
  for (const t of ['dark', 'light']) {
    const files = JOBS.filter((j) => j[0] === t).map((j) => j[1]);
    const cells = files.map((f) => `<figure style="margin:0;background:#2a2a2e;padding:10px;border-radius:12px"><img src="data:image/png;base64,${fs.readFileSync(path.join(OUT, t, f)).toString('base64')}" style="width:100%;height:260px;object-fit:contain;display:block"><figcaption style="color:#ddd;font:14px system-ui;margin-top:6px">${f}</figcaption></figure>`).join('');
    await p.setViewportSize({ width: 1600, height: 1200 });
    await p.setContent(`<body style="margin:0;padding:20px;background:#141416"><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:14px">${cells}</div></body>`);
    await p.screenshot({ path: path.join(OUT, `contact-${t}.png`), fullPage: true });
  }
  await b.close();
  fs.writeFileSync(path.join(OUT, 'README.md'), `# BackComTrader social media kit

Dark and light versions of every file. Logo = exact vector lockup (concept A) from the website; background art generated with Meta Muse (no text), slogan "${SLOGAN_A} ${SLOGAN_B}".

| File | Use |
|---|---|
| avatar-1080.png / avatar-gold-1080.png | Profile picture: Facebook, YouTube, TikTok, Telegram, Zalo, Instagram (circle-safe) |
| facebook-cover-1640x624.png | Facebook page cover (content inside the mobile safe area) |
| youtube-banner-2560x1440.png | YouTube channel banner (content inside the 1546x423 safe area) |
| banner-1500x500.png | Zalo OA / Telegram / X-style header |
| banner-1584x396.png | LinkedIn-style banner |
| og-1200x630.png | Link preview / share image |
| post-1080.png, post-template-1080.png | Square posts (template = logo in the corner, empty centre) |
| story-1080x1920.png, story-template-1080x1920.png | Stories / Reels / TikTok covers |
| backgrounds/*.png | Clean backgrounds without text (2048 px class) |
| ../logo/ | Logo SVG + PNG (on dark, on light, mark only, pill) |

Rebuild: \`node devtools/social-kit.cjs\` (plates in docs/brand/muse/social/plates).
`);
  try { fs.unlinkSync(path.join(OUT, 'backcomtrader-social-kit.zip')); } catch {}
  execSync(`powershell -NoProfile -Command "Compress-Archive -Path '${OUT}\\dark','${OUT}\\light','${OUT}\\logo','${OUT}\\README.md' -DestinationPath '${OUT}\\backcomtrader-social-kit.zip' -Force"`);
  console.log('zip', fs.statSync(path.join(OUT, 'backcomtrader-social-kit.zip')).size);
})();
