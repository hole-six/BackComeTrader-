// /{lang}/exness-turbo — Exness Turbo (BackComTrader program, formerly Backcom.io). Copy: src/data/promos/turbo.json (extracted from backcom.io SSR + RSC props).
// Leaderboard: src/data/promos/turbo-leaderboard.json — snapshot of the hourly server-rendered board (no public API; re-snapshot with
// `node devtools/T3-extract-turbo.cjs --live`). Interactive widgets (gauge, calculator, countdown, join tabs, video) live in promos.js and
// re-implement the source React components TurboBoostGauge / TurboCalculator / TurboCountdown / TurboJoin (chunk 0a8czr9l5p4b8.js).
import { loadData, esc, attr, icon, ic3d, youtubeIcon, heroBand, crumbs, pageCss, pageJs, finish, seoCrumbs, brokerSeller, BRAND, promoLangs, altsFor, branch, metaOf, tryLang } from './_shared.mjs';
import { promotion, rebateOffer, faqPage } from '../../lib/seo.mjs';

const data = loadData('turbo.json');
const board = loadData('turbo-leaderboard.json');

// ---- shared tier model (module 46519 on source) ----
const TIERS = [{ max: 60, pct: 5 }, { max: 120, pct: 4 }, { max: 180, pct: 3 }, { max: 240, pct: 2 }, { max: 300, pct: 1 }];
const usd = (n) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ---- gauge geometry, identical maths to TurboBoostGauge ----
const GEARS = [45, 90, 150, 210, 270];
const OPAC = [1, 0.8, 0.62, 0.46, 0.32];
const ang = (s) => 150 + (240 * Math.min(Math.max(s, 0), 360)) / 360;
const pt = (deg, r) => { const a = (deg * Math.PI) / 180; return [(130 + r * Math.cos(a)).toFixed(2), (124 + r * Math.sin(a)).toFixed(2)]; };
function gaugeSvg(g) {
  const ticks = Array.from({ length: 37 }, (_, t) => { const major = t % 6 === 0; const [x1, y1] = pt(ang(10 * t), 112); const [x2, y2] = pt(ang(10 * t), 102 + (major ? 17 : 13)); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${major ? 'tb-g-major' : 'tb-g-minor'}" stroke-width="${major ? 1.6 : 1}"/>`; }).join('');
  const arcs = Array.from({ length: 36 }, (_, t) => {
    const s0 = 10 * t, tier = t < 30 ? Math.floor(t / 6) : -1, off = tier < 0;
    const [a, b] = pt(ang(s0 + 1.4), 102), [c, d] = pt(ang(s0 + 8.6), 102);
    const lit = s0 < g; const op = lit ? (off ? 0.9 : OPAC[tier]) : (off ? 0.16 : 0.1);
    return `<path d="M${a} ${b}A102 102 0 0 1 ${c} ${d}" fill="none" stroke-width="14" class="${off ? 'tb-g-off' : 'tb-g-on'}" opacity="${op}" data-s0="${s0}" data-arc-tier="${tier}"/>`;
  }).join('');
  const labels = [60, 120, 180, 240, 300].map((s) => { const [x, y] = pt(ang(s), 80); return `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle" font-size="10" class="tb-g-lbl">${s}</text>`; }).join('');
  const [x1, y1] = pt(ang(g), 78), [x2, y2] = pt(ang(g), 114);
  return `<svg viewBox="0 0 260 186" aria-hidden="true" class="tb-gauge__svg">${ticks}${arcs}${labels}<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="tb-g-needle" stroke-width="4" stroke-linecap="round" data-needle/></svg>`;
}

const eyebrow = (e) => `<p class="tb-eyebrow"><span class="tb-eyebrow__n">${esc(e.n)}</span><span class="tb-eyebrow__rule" aria-hidden="true"></span>${esc(e.t)}</p>`;
const lockup = () => `<span class="tb-lockup"><img src="/assets/img/promos/turbo/exness.svg" alt="Exness" width="84" height="14"><span class="tb-lockup__x" aria-hidden="true">×</span><img src="/assets/img/promos/turbo/logo-backcom.png" alt="${BRAND.name}" width="86" height="14"></span>`;
const copyField = (label, value, copyWord) => `<span class="pr-cf-row" data-md-skip><span class="pr-cf-lbl">${esc(label)}</span><span class="pr-cf-val">${esc(value)}</span><button type="button" class="pr-cf-copy" data-copy="${attr(value)}" aria-label="${attr(copyWord + ': ' + label)}" title="${attr(copyWord)}"><span class="pr-cf-ic">${icon.copy()}</span><span class="pr-cf-ok">${icon.tick()}</span></button></span>`;
const checkIc = `<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="tb-who__ic"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>`;
// Muse 3D icons (docs/brand/muse/MAPPING.md) by card order: fits = scalper / EA bot / news / day trader; none = swing / social+PM
const FIT_3D = { fit: ['bc-ic-instant', 'bc-ic-ea-bot', 'bc-ic-economic-calendar', 'bc-ic-candlestick'], none: ['bc-ic-forex', 'bc-ic-copy-trade'] };
const TAB_3D = { fresh: 'bc-ic-step-register', have: 'bc-ic-spread' };

function fitCard(c, none, i = 0) {
  const bar = c.bar ? `<div class="tb-fit__bar"><div class="tb-fit__segs">${c.bar.segs.map((o, i) => `<span class="${i < 5 ? 'is-on' : 'is-off'}" style="opacity:${o}"></span>`).join('')}</div><span class="tb-fit__cut" style="left:83.33%"></span><span class="tb-fit__range${c.bar.down ? ' is-down' : ''}" style="left:${c.bar.left}%;width:${c.bar.width}%"></span></div>` : '';
  return `<li class="tb-fit${none ? ' tb-fit--none' : ''}"><div class="tb-fit__head"><span class="tb-fit__ic tb-fit__ic--3d">${ic3d(FIT_3D[none ? 'none' : 'fit'][i] || 'bc-ic-instant', 48)}</span><h3>${esc(c.h)}</h3></div><p class="tb-fit__p">${esc(c.p)}</p><p class="tb-fit__range-t is-${c.rangeCls}">${esc(c.range)}</p>${bar}${c.hold ? `<p class="tb-fit__hold">${esc(c.hold)}</p>` : ''}</li>`;
}

function boardRow(r, medals, best = {}) {
  const top = r.rank <= 3;
  const rank = top ? `<span class="tb-medal">${medals[r.rank - 1].replace('<svg ', '<svg width="36" height="36" ')}</span><span class="sr-only" data-md-keep>${r.rank}</span>` : `<span class="tb-rank">${r.rank}</span>`;
  return `<tr${r.rank === 1 ? ' class="is-first"' : ''}><td>${rank}</td><td class="tb-acct">${esc(r.acct)}</td><td class="tb-r${+r.orders === best.orders ? ' is-best' : ''}">${esc(r.orders)}</td><td class="tb-r tb-lotc${+r.lot === best.lot ? ' is-best' : ''}"><span>${esc(r.lot)}</span></td><td class="tb-bonus${top ? ' is-top' : ''}">${esc(r.bonus)}</td></tr>`;
}
const colgroup = '<colgroup><col class="tb-c1"><col><col class="tb-c3"><col class="tb-c4"><col class="tb-c5"></colgroup>';

function joinSteps(blocks, d, j, signupAt) {
  const first = signupAt ? blocks.findIndex((b) => 'items' in b) : -1;
  return `<div class="tb-steps">${blocks.map((b, bi) => ('items' in b
    ? `<ol>${b.items.map((it, i) => `<li><span class="tb-steps__line" aria-hidden="true"></span>${b.kind === 'ol' ? `<span class="tb-steps__n">${i + 1}</span>` : '<span class="tb-steps__dot" aria-hidden="true"><span></span></span>'}<div class="tb-steps__body"><span class="pr-xp">${it}</span>${bi === first && i === 0 && signupAt ? `<div class="tb-signup" data-md-skip><a class="tb-btn-exness" href="${attr(d.signup)}" target="_blank" rel="nofollow noopener" data-track="broker_signup" data-track-broker="exness" data-track-link="${attr(signupAt)}">${esc(j.signup)} ${icon.arrow()}</a><span class="tb-signup__code">${copyField(j.code, d.code, j.copy)}</span></div>` : ''}${d.signup && it.includes(d.signup) && !it.includes(`href="${d.signup}`) ? `<span class="pr-cf">${copyField(j.link, d.signup, j.copy)}</span>` : ''}</div></li>`).join('')}</ol>`
    : b.kind === 'note' ? `<div class="tb-note">${icon.info()}<div class="pr-xp">${b.html}</div></div>` : `<p class="pr-xp">${b.html}</p>`)).join('')}</div>`;
}
const noteBox = (html) => `<div class="tb-note">${icon.info()}<div class="pr-xp">${html}</div></div>`;
const videoBtn = (v, j) => `<button type="button" class="tb-vbtn" data-yt="${attr(v.id)}" data-yt-title="${attr(v.title)}">${youtubeIcon(18)}${esc(j.video)}</button>`;

function render(lang, langs) {
  const t = branch(lang, data, 'turbo');
  const g = t.gauge.copy, rate = t.gauge.rate;
  const cp = t.calcProps, cc = cp.copy, rates = cp.rates;
  const jp = t.joinProps, jd = jp.data, j = jp.copy;
  const cd = t.countdown;
  const initPct = TIERS[0].pct;
  const est = { rebate: 20 * rates.std, bonus: (20 * rates.std * initPct) / 100 };
  const ex = g.example.replace('{secs}', String(GEARS[0])).replace('{rate}', usd(rate)).replace('{bonus}', usd((rate * TIERS[0].pct) / 100));
  const rows = board.rows;
  const top = rows.slice(0, 10), rest = rows.slice(10);
  const best = { orders: Math.max(...rows.map((r) => +r.orders)), lot: Math.max(...rows.map((r) => +r.lot)) };
  const accts = [{ id: 'std', label: 'Standard', k: 'accent' }, { id: 'pro', label: 'Pro', k: 'nav' }, { id: 'raw', label: 'Raw & Zero', k: 'info' }];
  const bd = t.board;

  const body = `<main id="main" tabindex="-1" class="pr pr-turbo"><div class="pr-wrap tb">
${heroBand()}
<section class="tb-hero">
  <div class="tb-hero__glow" aria-hidden="true"></div>
  <div class="tb-hero__main">
    ${crumbs(t.crumbs, 'slash', t.navLabel).replace('pr-crumbs pr-crumbs--slash', 'pr-crumbs pr-crumbs--slash tb-crumbs')}
    <div class="tb-tags">${lockup()}<p class="tb-tag"><span class="tb-tag__dot"></span>${esc(t.tag)}</p></div>
    <h1 id="tb-h1" class="tb-h1 pr-t-h1"><span class="tb-grad">${esc(t.h1.grad)}</span>${esc(t.h1.rest)}</h1>
    <p class="tb-lead">${esc(t.lead)}</p>
    <ul class="tb-kpis">${t.kpis.map((k) => `<li><p class="tb-kpis__v${k.accent ? ' is-accent' : ''}">${esc(k.v)}</p><p class="tb-kpis__l">${esc(k.l)}</p></li>`).join('')}</ul>
    <div class="tb-ctas" data-md-skip><a class="tb-cta" href="${attr(t.ctas[0].href)}" data-track="cta_click" data-track-id="turbo_hero_app">${esc(t.ctas[0].text)} ${icon.arrow()}</a><a class="tb-cta-ex" href="${attr(t.ctas[1].href)}" data-track="cta_click" data-track-id="turbo_hero_open_exness">${esc(t.ctas[1].text)}</a></div>
    <p class="tb-switch">${esc(t.switchNote.pre)} <a href="${attr(t.switchNote.link.href)}">${esc(t.switchNote.link.text)}</a> ${esc(t.switchNote.post)}</p>
    <div class="tb-cd-wrap" data-md-skip><div class="tb-cd" role="timer" data-turbo-cd data-live="${attr(cd.labels.live)}" data-soon="${attr(cd.labels.soon)}" data-ended="${attr(cd.labels.ended)}">
      <span class="tb-cd__txt"><span class="tb-cd__lbl" data-cd-lbl>&nbsp;</span>${cd.sub ? `<span class="tb-cd__sub">${esc(cd.sub)}</span>` : ''}</span>
      <span class="tb-cd__boxes">${cd.labels.units.map((u, i) => `<span class="tb-cd__box"><span class="tb-cd__v" data-cd-v="${i}">--</span><span class="tb-cd__u">${esc(u)}</span></span>`).join('')}</span>
    </div><p class="tb-cd__end" data-cd-end hidden>${esc(cd.labels.ended)}${cd.sub ? `<span class="tb-cd__sub">${esc(cd.sub)}</span>` : ''}</p></div>
  </div>
  <aside class="tb-ladder" aria-labelledby="tb-ladder">
    <h2 id="tb-ladder" class="pr-t-title">${esc(t.ladder.title)}</h2>
    <p class="tb-ladder__sub">${esc(t.ladder.sub)}</p>
    <div class="tb-gauge" data-turbo-gauge data-rate="${rate}" data-example="${attr(g.example)}" data-rows='${attr(JSON.stringify(g.rows)).replace(/'/g, '&#39;')}' data-over="${attr(g.over)}" data-boost="${attr(g.boost)}" data-off="${attr(g.off)}" data-unit="${attr(g.unit)}">
      <div class="tb-gauge__dial">
        <div class="tb-gauge__wash" aria-hidden="true" data-wash style="opacity:1"></div>
        ${gaugeSvg(GEARS[0])}
        <div class="tb-gauge__center" aria-hidden="true">
          <span class="tb-gauge__bars" data-bars>${TIERS.map(() => '<span class="is-on"></span>').join('')}</span>
          <span class="tb-gauge__state" data-state>${esc(g.boost)}</span>
          <span class="tb-gauge__pct" data-pct>+5%</span>
          <span class="tb-gauge__time" data-time>0:45 · ${esc(g.rows[0])}</span>
        </div>
      </div>
      <p class="sr-only" aria-live="polite" data-live>${esc(g.rows[0])}: +5% ${esc(g.unit)}</p>
      <div class="tb-gears" data-md-skip role="group" aria-label="${attr(g.gearsLabel)}">${TIERS.map((tr, i) => `<button type="button" class="tb-gear${i === 0 ? ' is-on' : ''}" aria-pressed="${i === 0}" data-gear="${i}"><span class="tb-gear__l">${esc(g.gears[i])}</span><span class="sr-only">(${esc(g.rows[i])})</span><span class="tb-gear__p">+${tr.pct}%</span></button>`).join('')}</div>
      <div class="tb-gauge__foot"><p class="tb-gauge__ex" data-example-out>${esc(ex)}</p><button type="button" class="tb-rev" data-md-skip title="${attr(g.revAria)}" data-rev>${esc(g.rev)}</button></div>
    </div>
    <p class="tb-ladder__after">${esc(t.ladder.after)}</p>
  </aside>
</section>

<section class="tb-sec" id="${lang === 'vi' ? 'bang-xep-hang' : 'leaderboard'}" aria-labelledby="tb-board">
  ${eyebrow(bd.eyebrow)}
  <h2 id="tb-board" class="tb-h2 pr-t-h2">${esc(bd.h2)}</h2>
  <p class="tb-sub">${esc(bd.sub)}</p>
  <div class="tb-board">
    <div class="tb-board__head"><p class="tb-board__period"><span class="tb-dot"></span>${esc(bd.period)}</p><p class="tb-board__meta"><strong>${esc(String(rows.length))}</strong> ${esc(bd.countLabel)} <span aria-hidden="true">·</span> ${esc(bd.updated)}</p></div>
    <div class="tb-board__connect" data-md-skip><p>${esc(bd.connect.text)}</p><a href="${attr(bd.connect.cta.href)}" data-track="cta_click" data-track-id="turbo_board_app">${esc(bd.connect.cta.text)} ${icon.arrow()}</a></div>
    <table class="tb-table">${colgroup}<thead><tr><th class="tb-c">${esc(bd.cols[0])}</th><th>${esc(bd.cols[1])}</th><th class="tb-r">${esc(bd.cols[2])}</th><th class="tb-r tb-lotc"><span>${esc(bd.cols[3])}</span></th><th class="tb-r tb-last">${esc(bd.cols[4])}</th></tr></thead><tbody>${top.map((r) => boardRow(r, t.medals, best)).join('')}</tbody></table>
    ${rest.length ? `<details class="tb-board__more"><summary>${esc(bd.more.replace(/\d+$/, String(rows.length)))} ${icon.chevD({ size: 14 })}</summary><div class="tb-board__rest"><table class="tb-table">${colgroup}<thead class="sr-only"><tr><th>${esc(bd.cols[0])}</th><th>${esc(bd.cols[1])}</th><th>${esc(bd.cols[2])}</th><th>${esc(bd.cols[3])}</th><th>${esc(bd.cols[4])}</th></tr></thead><tbody>${rest.map((r) => boardRow(r, t.medals, best)).join('')}</tbody></table></div></details>` : ''}
    <p class="tb-board__note">${esc(bd.note)}</p>
  </div>
</section>

<section class="tb-sec" aria-labelledby="tb-fit">
  ${eyebrow(t.fit.eyebrow)}
  <h2 id="tb-fit" class="tb-h2 pr-t-h2">${esc(t.fit.h2)}</h2>
  <p class="tb-sub">${esc(t.fit.sub)}</p>
  <ul class="tb-fits">${t.fit.cards.map((c, i) => fitCard(c, false, i)).join('')}</ul>
  <h3 class="tb-fits__none-h">${esc(t.fit.noneH)}</h3>
  <ul class="tb-fits tb-fits--none">${t.fit.none.map((c, i) => fitCard(c, true, i)).join('')}</ul>
  <p class="tb-fine">${esc(t.fit.note)}</p>
</section>

<section class="tb-sec" aria-labelledby="tb-how">
  ${eyebrow(t.how.eyebrow)}
  <h2 id="tb-how" class="tb-h2 pr-t-h2">${esc(t.how.h2)}</h2>
  <p class="tb-sub">${esc(t.how.sub)}</p>
  <ol class="tb-how">${t.how.steps.map((s, i) => `<li class="${s.hi ? 'is-hi' : ''}">${i < t.how.steps.length - 1 ? `<span class="tb-how__arrow" aria-hidden="true">${icon.arrow({ size: 14 })}</span>` : ''}<span class="tb-how__n">${esc(s.n)}</span><h3 class="pr-t-title">${esc(s.h)}</h3><p>${esc(s.p)}</p><span class="tb-how__chip">${esc(s.chip)}</span></li>`).join('')}</ol>
  <p class="tb-formula"><span class="tb-formula__k">${esc(t.how.formula[0])}</span><span class="tb-formula__op">${esc(t.how.formula[1])}</span><span class="tb-formula__a">${esc(t.how.formula[2])}</span><span class="tb-formula__op">${esc(t.how.formula[3])}</span><span class="tb-formula__b">${esc(t.how.formula[4])}</span></p>
</section>

<section class="tb-sec" id="uoc-tinh" aria-labelledby="tb-calc">
  ${eyebrow(t.calc.eyebrow)}
  <h2 id="tb-calc" class="tb-h2 pr-t-h2">${esc(t.calc.h2)}</h2>
  <div class="tb-calc" data-turbo-calc data-rates='${attr(JSON.stringify({ std: rates.std, pro: rates.pro, raw: rates.raw })).replace(/'/g, '&#39;')}'>
    <div class="tb-calc__in" data-md-skip>
      <div class="tb-calc__group"><label for="tb-lots" class="tb-calc__lbl">${esc(cc.lots)}</label>
        <div class="tb-calc__range"><input id="tb-lots" type="range" min="1" max="300" step="1" value="20" data-lots><output for="tb-lots" data-lots-out>20 ${esc(cc.lotUnit)}</output></div></div>
      <fieldset class="tb-calc__group"><legend class="tb-calc__lbl">${esc(cc.acct)}</legend>
        <div class="tb-opts">${accts.map((a, i) => `<button type="button" class="tb-opt tb-opt--${a.k}${i === 0 ? ' is-on' : ''}" aria-pressed="${i === 0}" data-acct="${a.id}" data-label="${attr(a.label)}" data-k="${a.k}"><span class="tb-opt__t"><span class="tb-opt__dot" aria-hidden="true"></span>${esc(a.label)}</span><span class="tb-opt__s">${usd(rates[a.id])} ${esc(cc.perLot || '/ lot')}</span></button>`).join('')}</div></fieldset>
      <fieldset class="tb-calc__group"><legend class="tb-calc__lbl">${esc(cc.hold)}</legend>
        <div class="tb-opts">${TIERS.map((tr, i) => `<button type="button" class="tb-opt tb-opt--tier${i === 0 ? ' is-on' : ''}" aria-pressed="${i === 0}" data-tier="${i}"><span class="tb-opt__t">${esc(cc.tierRows[i])}</span><span class="tb-opt__s">+${tr.pct}%</span></button>`).join('')}</div></fieldset>
      <p class="tb-calc__note">${esc(cc.rateNote)}</p>
    </div>
    <div class="tb-calc__out" aria-live="polite">
      <span class="tb-calc__orb" aria-hidden="true"></span>
      <div class="tb-calc__line"><span class="tb-calc__k">${esc(cc.rebate)} <span class="tb-calc__acct is-accent" data-acct-out><span class="tb-opt__dot"></span><span data-acct-name>Standard</span></span></span><span class="tb-calc__v" data-rebate>${usd(est.rebate)}</span></div>
      <div class="tb-calc__rule"></div>
      <div><p class="tb-calc__k">${esc(cc.bonus)} <span class="tb-calc__pct" data-pct-out>+${initPct}%</span></p><p class="tb-calc__big"><span data-bonus>+${usd(est.bonus)}</span><span class="tb-calc__per"> ${esc(cc.perMonth)}</span></p></div>
      <div class="tb-calc__rule"></div>
      <div class="tb-calc__line"><span class="tb-calc__k">${esc(cc.total)}</span><span class="tb-calc__v" data-total>${usd(est.rebate + est.bonus)}</span></div>
      <p class="tb-calc__fine">${esc(cc.note)}</p>
    </div>
  </div>
</section>

<section class="tb-sec tb-join-sec" id="${attr(j.anchors.fresh)}" aria-labelledby="tb-join">
  <span id="${attr(j.anchors.have)}" class="tb-anchor" aria-hidden="true"></span>
  ${eyebrow(t.join.eyebrow)}
  <h2 id="tb-join" class="tb-h2 pr-t-h2">${esc(t.join.h2)}</h2>
  <p class="tb-sub">${esc(t.join.sub)}</p>
  <div class="tb-join" data-turbo-join data-anchor-fresh="${attr(j.anchors.fresh)}" data-anchor-have="${attr(j.anchors.have)}">
    <div class="tb-tabs" role="tablist" aria-label="${attr(j.tabsLabel)}">${['fresh', 'have'].map((k, i) => `<button id="tb-tab-${k}" type="button" role="tab" class="tb-tab${i === 0 ? ' is-on' : ''}" aria-selected="${i === 0}" aria-controls="tb-panel-${k}" tabindex="${i === 0 ? 0 : -1}" data-tab="${k}"><span class="tb-tab__ic tb-tab__ic--3d" aria-hidden="true">${ic3d(TAB_3D[k], 48)}</span><span class="tb-tab__txt"><span class="tb-tab__t">${esc(j.tabs[i].title)}</span><span class="tb-tab__s">${esc(j.tabs[i].sub)}</span></span></button>`).join('')}</div>
    <div id="tb-panel-fresh" role="tabpanel" aria-labelledby="tb-tab-fresh" class="tb-panel">
      <div class="tb-card">${joinSteps(jd.fresh, jd, j, 'turbo_fresh')}${jd.note ? `<div class="tb-gap">${noteBox(jd.note)}</div>` : ''}${jd.videos && jd.videos.fresh ? `<div class="tb-gap">${videoBtn(jd.videos.fresh, j)}</div>` : ''}</div>
    </div>
    <div id="tb-panel-have" role="tabpanel" aria-labelledby="tb-tab-have" class="tb-panel" hidden>
      <div class="tb-have${jd.have.length > 1 ? ' is-2' : ''}">${jd.have.map((h, i) => `<div class="tb-card tb-card--way${h.recommended ? ' is-rec' : ''}">${h.title ? `<p class="tb-card__t">${h.title}</p>` : ''}${joinSteps(h.blocks, jd, j, i === 0 ? 'turbo_have' : null)}</div>`).join('')}</div>
      <div class="tb-have__foot"><p>${esc(j.haveNote)}</p>${jd.videos && jd.videos.have ? videoBtn(jd.videos.have, j) : ''}</div>
    </div>
    <div class="tb-final" data-md-skip>
      <span class="tb-final__flag" aria-hidden="true"></span>
      <div class="tb-final__txt"><p class="tb-final__tag">${esc(j.final.tag)}</p><h3 class="pr-t-title">${esc(j.final.title)}</h3><p class="tb-final__body">${esc(j.final.body)}</p></div>
      <a class="tb-cta tb-cta--sm" href="${attr(jp.appHref)}" data-track="cta_click" data-track-id="turbo_join_app">${esc(j.final.cta)} ${icon.arrow()}</a>
    </div>
  </div>
  <dialog class="tb-video" data-yt-dialog aria-label=""><div class="tb-video__bar"><p class="tb-video__t" data-yt-dtitle></p><button type="button" class="tb-video__x" aria-label="${attr(j.close)}" data-yt-close>${icon.close()}</button></div><div class="tb-video__frame" data-yt-frame></div></dialog>
</section>

<div class="tb-duo">
  <section class="tb-duo__col" aria-labelledby="tb-who">
    ${eyebrow(t.who.eyebrow)}
    <h2 id="tb-who" class="tb-h2 pr-t-h2">${esc(t.who.h2)}</h2>
    <ul class="tb-who">${t.who.items.map((it) => `<li>${checkIc}<span>${esc(it)}</span></li>`).join('')}</ul>
    <div class="tb-not"><p class="tb-not__h">${esc(t.who.notH)}</p><p class="tb-not__p">${esc(t.who.notP)}</p></div>
  </section>
  <section class="tb-duo__col" aria-labelledby="tb-time">
    ${eyebrow(t.sched.eyebrow)}
    <h2 id="tb-time" class="tb-h2 pr-t-h2">${esc(t.sched.h2)}</h2>
    <ol class="tb-sched">${t.sched.steps.map((s, i) => `<li${i === 0 ? ' class="is-now"' : ''}><div class="tb-sched__rail"><span class="tb-sched__n">${esc(s.n)}</span>${i < t.sched.steps.length - 1 ? '<span class="tb-sched__line"></span>' : ''}</div><div class="tb-sched__body"><p class="tb-sched__when">${esc(s.when)}</p><h3 class="pr-t-title">${esc(s.h)}</h3><p class="tb-sched__p">${esc(s.p)}</p></div></li>`).join('')}</ol>
    <p class="tb-fine tb-fine--sched">${esc(t.sched.note)}</p>
  </section>
</div>

<section class="tb-sec tb-faq-sec" aria-labelledby="tb-faq">
  ${eyebrow(t.faq.eyebrow)}
  <h2 id="tb-faq" class="tb-h2 pr-t-h2">${esc(t.faq.h2)}</h2>
  ${t.faq.items.map((f) => `<details class="tb-faq"${f.open ? ' open' : ''}><summary><h3>${esc(f.q)}</h3><span class="tb-faq__plus" aria-hidden="true">+</span></summary><p>${esc(f.a)}</p></details>`).join('')}
</section>

<section class="tb-sec" aria-labelledby="tb-band">
  <div class="tb-band">
    <div class="tb-band__txt">${lockup()}<h2 id="tb-band" class="pr-t-h3">${esc(t.band.h2)}</h2><p>${esc(t.band.p)}</p></div>
    <div class="tb-band__ctas" data-md-skip>${t.band.links.map((l, i) => i === 0 ? `<a class="tb-cta tb-cta--lg" href="${attr(l.href)}" data-track="cta_click" data-track-id="turbo_band_app">${esc(l.text)}</a>` : i === 1 ? `<a class="tb-cta-ghost" href="${attr(l.href)}" target="_blank" rel="noopener" data-track="cta_click" data-track-id="turbo_band_support">${esc(l.text)}</a>` : `<a class="tb-band__alt" href="${attr(l.href)}" target="_blank" rel="noopener">${esc(l.text)}</a>`).join('')}</div>
  </div>
</section>
<p class="tb-risk">${esc(t.risk)}</p>
</div></main>`;

  const url = `/${lang}/exness-turbo`;
  const m = metaOf(lang, url);
  // Structured data (docs/seo/SPEC.md §3, promo detail): the Turbo program as a dated Offer sold by Exness, plus the factual
  // Exness rebate offer the calculator uses (rates from the dated snapshot in turbo.json), plus the visible FAQ. No ratings.
  const snap = data._snapshot || {};
  const acctName = { std: 'Standard', pro: 'Pro', raw: 'Raw & Zero' };
  const schema = [
    promotion({ url, name: m.title || `${t.h1.grad}${t.h1.rest}`, description: m.description || t.lead, validFrom: '2026-11-01T00:00:00+07:00', validThrough: '2027-04-28T23:59:59Z', seller: brokerSeller('Exness', lang), category: 'Exness Turbo' }),
    rebateOffer({ lang, url, broker: { name: 'Exness', website: 'https://www.exness.com', logo: '/assets/img/promos/turbo/exness.svg', type: 'broker' }, code: jd.code,
      rates: ['std', 'pro', 'raw'].map((k) => ({ name: `XAUUSD ${acctName[k]}`, value: rates[k], unit: 'USD/lot' })), checked: (snap.ratesAt || '').slice(0, 10) || undefined, source: url }),
    faqPage(t.faq.items, { url }),
  ];
  return { url, page: { lang, url, title: m.title, description: m.description, body, css: pageCss, js: pageJs, bodyClass: 'page-promos page-exness-turbo',
    alternates: altsFor(langs, '/exness-turbo') },
  seo: { meta: m, pageType: 'WebPage', breadcrumbs: seoCrumbs(t.crumbs, url), modified: snap.ratesAt, schema } };
}

export default async (ctx) => {
  const langs = promoLangs(ctx);
  return langs.map((l) => tryLang(l, 'exness-turbo', () => { const { page, seo } = render(l, langs); return finish(ctx, page, seo); })).filter(Boolean);
};
