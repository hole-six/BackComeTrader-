// /styleguide — BackComTrader live catalogue of shared components (components.css + core.js hooks). OWNER: T0-foundation.
// Not a backcom.io page; excluded in robots.txt. Copy markup from here into page modules.
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ARROW = '<svg class="bc-arrow" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"></path></svg>';
const CHEV = '<svg class="bc-chev" aria-hidden="true" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l4 4 4-4"></path></svg>';
const FAQ_IC = '<span aria-hidden="true" class="bc-faq-ic"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"></path></svg></span>';
const COPY_IC = '<svg class="bc-cf-ic" aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"></rect><path d="M5 15V5a2 2 0 0 1 2-2h10"></path></svg><svg class="bc-cf-ok" aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg>';
const B = '/assets/img/brand/brokers/';
import { logoSvg } from '../../layout/logo.mjs';

function demo(title, html, note = '') {
  return `<section class="sg-block"><div class="sg-head"><h2 class="t-title t-ink">${title}</h2>${note ? `<p class="t-caption t-dim">${note}</p>` : ''}</div><div class="sg-demo">${html}</div><details class="sg-code"><summary class="t-caption t-ink-4">HTML</summary><pre><code>${esc(html.trim())}</code></pre></details></section>`;
}

export default async function (ctx) {
  const swatches = ['page', 'surface-1', 'surface-2', 'surface-3', 'well', 'hairline', 'edge-soft', 'edge', 'ink', 'ink-2', 'ink-3', 'ink-4', 'ink-dim', 'accent', 'accent-edge', 'accent-soft', 'accent-faint', 'nav', 'nav-soft', 'cta', 'cta-hover', 'cta-press', 'cta-disabled', 'warn', 'warn-soft', 'up', 'down', 'alert', 'success', 'mark', 'info']
    .map((c) => `<div class="sg-sw"><span style="background:var(--color-${c})"></span><code>--color-${c}</code></div>`).join('');
  const ramp = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map((k) => `<div class="sg-sw"><span style="background:var(--gold-${k})"></span><code>--gold-${k}</code></div>`).join('')
    + ['cta', 'brand', 'text'].map((g) => `<div class="sg-sw" style="width:16rem"><span style="width:5rem;background:var(--bc-grad-${g})"></span><code>--bc-grad-${g}</code></div>`).join('');
  const type = [['t-display', 'Display 84'], ['t-h1', 'Heading 1'], ['t-h2', 'Heading 2'], ['t-h3', 'Heading 3'], ['t-h4', 'Heading 4'], ['t-title', 'Title'], ['t-lead', 'Lead paragraph'], ['t-body', 'Body text — Hoàn phí giao dịch tự động'], ['t-small', 'Small text'], ['t-caption', 'Caption'], ['t-micro', 'Micro'], ['t-eyebrow', 'Eyebrow label'], ['t-mono', 'bc1000 · XAUUSD'], ['t-num t-h3', '$7.96/lot · 1,234.50 · 8.2M+']]
    .map(([c, x]) => `<p class="${c} t-ink">${x} <code class="t-micro t-dim">.${c}</code></p>`).join('');
  const body = `<main id="main" class="bc-container sg">
<style>
.sg{padding-block:2.5rem 4rem}.sg-intro{max-width:52rem}.sg-block{margin-top:2rem;border:1px solid var(--color-hairline);border-radius:var(--radius-2xl);background:color-mix(in srgb,var(--color-surface-1) 60%,transparent);overflow:hidden}
.sg-head{padding:1rem 1.25rem;border-bottom:1px solid var(--color-hairline);display:flex;flex-wrap:wrap;gap:.25rem 1rem;align-items:baseline}.sg-demo{padding:1.25rem;display:flex;flex-wrap:wrap;gap:.75rem;align-items:center}
.sg-demo.is-col{display:block}.sg-code{border-top:1px solid var(--color-hairline)}.sg-code summary{cursor:pointer;padding:.5rem 1.25rem}.sg-code pre{margin:0;padding:1rem 1.25rem;overflow:auto;max-height:22rem;font:12px/1.6 var(--font-mono);color:var(--color-ink-3);background:var(--color-well)}
.sg-sw{display:flex;align-items:center;gap:.5rem;width:13rem}.sg-sw span{width:2rem;height:2rem;border-radius:.5rem;box-shadow:inset 0 0 0 1px var(--color-hairline)}.sg-sw code{font-size:12px;color:var(--color-ink-4)}
.sg-logo{height:40px}.sg-grid{display:grid;gap:1rem;width:100%}@media(min-width:48rem){.sg-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
</style>
<nav aria-label="Breadcrumb"><ol class="bc-crumbs"><li><a href="/vi">BackComTrader</a></li><li><a href="/vi/tools">Công Cụ</a></li><li><span aria-current="page">Styleguide</span></li></ol></nav>
<div class="sg-intro" style="margin-top:1.5rem"><p class="bc-sh-eyebrow">Design system</p><h1 class="t-h1 t-ink" style="margin-top:.75rem">BackComTrader component styleguide</h1><p class="t-lead t-ink-4" style="margin-top:1rem">Shared classes from <code>/assets/css/components.css</code> and behaviour hooks from <code>/assets/js/core.js</code> (documented at the top of that file). Toggle the theme in the header to check both modes.</p></div>
<section class="sg-block"><div class="sg-head"><h2 class="t-title t-ink">Logo</h2><p class="t-caption t-dim">Concept A · Return Loop + wordmark. Header/footer inline <code>logoSvg()</code> (src/layout/logo.mjs): gold mark on dark, gold tile on light; files in /assets/img/brand/</p></div><div class="sg-demo">${logoSvg('BackComTrader', 'sg-logo')}<span style="background:#0B0B0C;padding:8px;border-radius:12px;display:inline-flex"><img src="/assets/img/brand/logo-mark.svg" alt="" width="40" height="40"></span><img src="/assets/img/brand/app-icon.svg" alt="" width="56" height="56"><img src="/assets/img/brand/app-icon-dark.svg" alt="" width="56" height="56"><img src="/assets/img/brand/favicon.svg" alt="" width="32" height="32"><span style="background:#0B0B0C;padding:12px;border-radius:12px"><img src="/assets/img/brand/logo-stacked-on-dark.svg" alt="" width="180" height="144"></span><span style="background:#F6F5F1;padding:12px;border-radius:12px"><img src="/assets/img/brand/logo-stacked-on-light.svg" alt="" width="180" height="158"></span></div></section>
<section class="sg-block"><div class="sg-head"><h2 class="t-title t-ink">Colour tokens</h2><p class="t-caption t-dim">tokens.css (brand v2 Gold on Graphite) — never use raw hex in page CSS. Light theme: gold is a fill, gold text = --color-accent #805B00</p></div><div class="sg-demo">${swatches}</div><div class="sg-demo" style="border-top:1px solid var(--color-hairline)">${ramp}</div></section>
<section class="sg-block"><div class="sg-head"><h2 class="t-title t-ink">Typography</h2><p class="t-caption t-dim">Be Vietnam Pro 400/500/600/700 (text) + Inter with tabular figures (numbers: .t-num / .num / [data-countup]) + JetBrains Mono (codes), self-hosted</p></div><div class="sg-demo is-col">${type}</div></section>
${demo('Buttons', `
<a class="bc-btn bc-btn--cta bc-cta" href="#">Khám Phá Các Sàn Hỗ Trợ ${ARROW}</a>
<a class="bc-btn bc-btn--grad" href="#">Nhận Hoàn Phí Ngay ${ARROW}</a>
<a class="bc-btn bc-btn--outline" href="#">Đăng Ký Tư Vấn</a>
<button class="bc-btn bc-btn--surface bc-btn--md" type="button">Surface</button>
<button class="bc-btn bc-btn--solid bc-btn--md bc-btn--square" type="button">Solid square</button>
<button class="bc-btn bc-btn--ghost bc-btn--sm" type="button">Ghost small</button>
<button class="bc-btn bc-btn--cta bc-btn--sm" type="button" disabled>Disabled</button>
<button class="bc-icon-btn bc-icon-btn--line" type="button" aria-label="Theme" data-bc-theme-toggle><svg class="bc-theme-sun" viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="10" cy="10" r="3.6"></circle><path d="M10 1.8v1.7M10 16.5v1.7M1.8 10h1.7M16.5 10h1.7M4.4 4.4l1.2 1.2M14.4 14.4l1.2 1.2M15.6 4.4l-1.2 1.2M5.6 14.4l-1.2 1.2"></path></svg><svg class="bc-theme-moon" viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M16.2 12.6A6.9 6.9 0 0 1 7.4 3.8a6.9 6.9 0 1 0 8.8 8.8Z"></path></svg></button>`, '.bc-btn + --cta | --grad | --outline | --surface | --solid | --ghost, sizes --md --sm, --square, --block; .bc-icon-btn')}
${demo('Chips, pills & badges', `
<button class="bc-chip bc-chip-on" type="button" aria-pressed="true"><img src="${B}exness.webp" alt="">Exness</button>
<button class="bc-chip" type="button" aria-pressed="false"><img src="${B}xm.webp" alt="">XM</button>
<button class="bc-chip bc-chip--sm" type="button">Small chip</button>
<span class="bc-pill">10K+ trader tin dùng</span>
<span class="bc-badge">Default</span><span class="bc-badge bc-badge--accent">Mới</span><span class="bc-badge bc-badge--nav">Soon</span>
<span class="bc-badge bc-badge--warn">Rủi ro</span><span class="bc-badge bc-badge--down">-2.4%</span><span class="bc-badge bc-badge--mono">$7.96/lot</span>
<span class="bc-dot bc-dot--live"></span>`, '.bc-chip (.bc-chip-on / aria-pressed=true), .bc-pill, .bc-badge--accent|nav|warn|down|outline|mono, .bc-dot--live')}
${demo('Cards & stats', `
<div class="sg-grid">
<article class="bc-card bc-rise bc-spot"><span class="bc-card-ic"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"></path><path d="m7 15 4-4 3 3 5-6"></path></svg></span><h3 class="bc-card-title" style="margin-top:.75rem">Hoàn phí tự động</h3><p class="bc-card-text" style="margin-top:.25rem">.bc-card .bc-rise .bc-spot — lift + pointer spotlight on hover.</p></article>
<a class="bc-card bc-card--glass bc-fx-beam" href="#"><h3 class="bc-card-title">Glass card + beam</h3><p class="bc-card-text">.bc-card--glass .bc-fx-beam</p></a>
<dl class="bc-card bc-stat"><div><dd data-countup="$8.2M+">$8.2M+</dd><dt>Đã Hoàn Lại</dt></div></dl>
</div>`, 'data-countup animates numbers on first view')}
${demo('Forms', `
<div class="sg-grid">
<label class="bc-field"><span class="bc-label">Email</span><input class="bc-input" type="email" placeholder="you@example.com"><span class="bc-help">Helper text</span></label>
<label class="bc-field"><span class="bc-label">Sàn giao dịch</span><select class="bc-select"><option>Exness</option><option>XM</option></select></label>
<label class="bc-field"><span class="bc-label">Lời nhắn</span><textarea class="bc-textarea" rows="2"></textarea></label>
</div>
<form class="bc-input-group" style="width:100%;max-width:560px" onsubmit="return false"><input type="search" placeholder="Tìm bài viết, sàn, công cụ…"><button class="bc-btn bc-btn--cta bc-btn--md bc-btn--square">Tìm</button></form>
<label class="bc-check"><input type="checkbox" checked> Checkbox</label>
<label class="bc-switch"><input type="checkbox" role="switch" checked aria-label="Switch"><span class="bc-switch-track"></span></label>
<div class="bc-seg" role="group"><button type="button" aria-pressed="true">Forex</button><button type="button" aria-pressed="false">Crypto</button></div>
<div style="width:100%;max-width:460px"><input class="bc-range" data-bc-range type="range" min="1" max="500" value="50" aria-label="Lots"></div>`, '.bc-input/.bc-select/.bc-textarea, .bc-input-group, .bc-switch, .bc-seg, .bc-range[data-bc-range]')}
${demo('Accordion / FAQ', `
<div class="bc-faq" style="width:100%">
<details class="bc-faq-item" data-bc-accordion-group="faq" open><summary><span class="bc-faq-num">01</span><span class="bc-faq-q">BackComTrader Có Uy Tín Không?</span>${FAQ_IC}</summary><div class="bc-faq-a"><p>BackComTrader là một trong những dịch vụ hoàn phí Forex uy tín hàng đầu thị trường.</p></div></details>
<details class="bc-faq-item" data-bc-accordion-group="faq"><summary><span class="bc-faq-num">02</span><span class="bc-faq-q">Mức Hoàn Phí Tại BackComTrader Bao Nhiêu?</span>${FAQ_IC}</summary><div class="bc-faq-a"><p>Hoàn tới 100% hoa hồng IB.</p></div></details>
</div>
<details class="bc-acc" style="width:100%"><summary>Compact accordion ${CHEV}</summary><div class="bc-acc-body">.bc-acc for cards-style disclosure.</div></details>`, 'native details; data-bc-accordion-group keeps one open')}
${demo('Tabs', `
<div data-bc-tabs class="bc-tabs" style="width:100%">
<div role="tablist" class="bc-tabs-list" aria-label="Demo"><button role="tab" class="bc-tab" id="sg-t1" aria-controls="sg-p1" aria-selected="true">Forex</button><button role="tab" class="bc-tab" id="sg-t2" aria-controls="sg-p2">Crypto</button><button role="tab" class="bc-tab" id="sg-t3" aria-controls="sg-p3">VIP</button></div>
<div role="tabpanel" class="bc-tab-panel" id="sg-p1" aria-labelledby="sg-t1">Forex panel</div><div role="tabpanel" class="bc-tab-panel" id="sg-p2" aria-labelledby="sg-t2" hidden>Crypto panel</div><div role="tabpanel" class="bc-tab-panel" id="sg-p3" aria-labelledby="sg-t3" hidden>VIP panel</div>
</div>
<div data-bc-tabs class="bc-tabs bc-tabs--pill"><div role="tablist" class="bc-tabs-list"><button role="tab" class="bc-tab" aria-controls="sg-q1" aria-selected="true">Tháng</button><button role="tab" class="bc-tab" aria-controls="sg-q2">Năm</button></div><div role="tabpanel" class="bc-tab-panel" id="sg-q1">Monthly</div><div role="tabpanel" class="bc-tab-panel" id="sg-q2" hidden>Yearly</div></div>`, '[data-bc-tabs] with role=tablist/tab/tabpanel; .bc-tabs--pill variant')}
${demo('Table', `
<div class="bc-table-wrap" style="width:100%"><table class="bc-table"><thead><tr><th>Sàn</th><th>Tài khoản</th><th class="is-num">Hoàn / lot</th></tr></thead><tbody>
<tr><td class="is-strong"><span style="display:inline-flex;align-items:center;gap:.5rem"><span class="bc-logo-tile" style="--s:28px"><img src="${B}exness.webp" alt=""></span>Exness</span></td><td>Standard</td><td class="is-num">$7.96</td></tr>
<tr><td class="is-strong"><span style="display:inline-flex;align-items:center;gap:.5rem"><span class="bc-logo-tile" style="--s:28px"><img src="${B}xm.webp" alt=""></span>XM</span></td><td>Standard</td><td class="is-num">$18.00</td></tr>
</tbody></table></div>`)}
${demo('Section heading, rating, broker tiles', `
<div class="bc-sh"><p class="bc-sh-eyebrow">Máy Tính Hoàn Phí</p><h2 class="bc-sh-title">Bạn đang mất bao nhiêu mỗi tháng?</h2><p class="bc-sh-sub">Chọn sàn của bạn và nhập khối lượng giao dịch để xem số tiền lẽ ra được hoàn.</p></div>
<span class="bc-rating"><span class="bc-stars" style="--v:4.6"></span><b>4.6</b> / 5</span>
<a class="bc-broker-chip is-on" href="#"><img src="${B}exness.webp" alt="">Exness</a><a class="bc-broker-chip" href="#"><img src="${B}vantage.webp" alt="">Vantage</a>
<span class="bc-logo-tile"><img src="${B}hfm.webp" alt="HFM"></span><span class="bc-logo-tile bc-logo-tile--round"><img src="${B}okx.webp" alt="OKX"></span>
<ul style="width:100%;max-width:420px"><li><a class="bc-broker-row" href="#"><img src="/assets/img/brand/partners/exness-300x300.jpeg" alt=""><span class="bc-broker-row-name">Exness</span><span class="bc-broker-row-val">Hoàn tới <b>$7.96</b>/lot</span></a></li></ul>`)}
${demo('Copy rows, toast, modal', `
<div class="bc-cf" style="width:100%;max-width:520px"><div class="bc-cf-row"><span class="bc-cf-lbl">Mã đối tác</span><span class="bc-cf-val">backcom</span><button type="button" class="bc-cf-copy" data-bc-copy="backcom" aria-label="Sao chép">${COPY_IC}</button></div></div>
<button class="bc-btn bc-btn--surface bc-btn--md" type="button" data-bc-toast="Đã lưu lựa chọn">Show toast</button>
<button class="bc-btn bc-btn--outline bc-btn--md" type="button" data-bc-modal-open="sg-modal">Open modal</button>
<button class="bc-btn bc-btn--ghost bc-btn--md" type="button" data-cookie-settings>Cookie settings</button>
<div class="bc-modal" data-bc-modal="sg-modal" hidden><div class="bc-modal-panel bc-glass-dialog" role="dialog" aria-modal="true" aria-label="Demo"><button class="bc-icon-btn bc-modal-x" data-bc-modal-close aria-label="Đóng">×</button><h3 class="t-title t-ink">Modal</h3><p class="t-small t-ink-3" style="margin-top:.5rem">Esc, backdrop or [data-bc-modal-close] closes it.</p></div></div>`, 'data-bc-copy, data-bc-toast / BC.toast(), data-bc-modal-open + data-bc-modal')}
${demo('Glass & effects', `
<div class="bc-glass" style="border-radius:1rem;padding:1.25rem;min-width:200px">.bc-glass</div>
<div class="bc-lens" style="border-radius:1rem;padding:1.25rem;min-width:200px">.bc-lens</div>
<div class="bc-card bc-fx-ring" style="border:1px solid;min-width:220px">.bc-fx-ring (hover)</div>
<p class="t-h3 bc-grad-text">.bc-grad-text</p>
<div data-rv="pop" class="bc-card" style="min-width:200px">data-rv="pop"</div>`)}
</main>`;
  const pages = ctx.langs.map((lang) => ({
    url: lang === 'vi' ? '/styleguide' : '/en/styleguide',
    html: ctx.renderPage({ lang, url: lang === 'vi' ? '/styleguide' : '/en/styleguide', title: 'Styleguide | BackComTrader', description: 'BackComTrader shared components', body, bodyClass: 'page-styleguide', alternates: { vi: '/styleguide', en: '/en/styleguide' }, head: '<meta name="robots" content="noindex">' }),
  }));
  // chrome:'app' preview (slim header used by the chart / library apps)
  const appBody = '<main id="main" style="height:calc(100dvh - 52px);display:grid;place-items:center;background:var(--color-well)"><p class="t-small t-dim">chrome: app — full-screen app area</p></main>';
  for (const lang of ctx.langs) {
    const u = lang === 'vi' ? '/styleguide/app' : '/en/styleguide/app';
    pages.push({ url: u, html: ctx.renderPage({ lang, url: u, title: 'App chrome | BackComTrader', body: appBody, chrome: 'app', bodyClass: 'page-app-demo', alternates: { vi: '/styleguide/app', en: '/en/styleguide/app' }, head: '<meta name="robots" content="noindex">' }) });
  }
  return pages;
}
