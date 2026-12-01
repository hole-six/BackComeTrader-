// Promos obligations (numbering = LEDGER.md) -> obligations.json + REA ledger input; then merge evidence and run the ledger.
// Usage: node devtools/rea-promos-oblig.cjs <scratchDir>
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { EV, LISTENERS } = require('./rea-promos-build.cjs');
const root = path.resolve(__dirname, '..');
const P = path.join(root, 'docs/research/rea/promos');
const SCR = process.argv[2] || P;
const O = [];
const ob = (id, title, layer, family, location, evs, cases = ['positive'], orig = 'runtime') => O.push({ id, title, layer, family, location, evs, cases, orig });
ob('PROMO-01', 'Turbo top bar #ldtb on every promo page: markup, VI/EN copy, link to /{lang}/exness-turbo; close sets html.ldtb-off + localStorage bc_turbo_bar_until=now+7d; head script hides when stored value>now or now>2027-04-28T23:59:59Z', 'persistence', 'global-bar', 'inline <head> script + #ldtb inline script', [EV.ldtb, EV.turboPage], ['positive', 'negative']);
ob('PROMO-02', 'Turbo top bar responsive + motion: <=860px short text and no separator; <=600px hide "Xem Chi Tiết"; ldtb-sweep 1.9s cubic-bezier(.16,1,.3,1) .7s; hidden under prefers-reduced-motion', 'application', 'global-bar', 'CSS 2ftkn0e7o9pl6.css', [EV.turboHashM, EV.ldtb]);
ob('PROMO-03', 'Turbo tiers: <=60s +5%, <=120 +4%, <=180 +3%, <=240 +2%, <=300 +1%, >=301 none; turboTierFor null for NaN/negative/>300', 'application', 'turbo-logic', 'chunk 0a8czr9l5p4b8.js module 46519', [EV.turboPage, EV.turboCalcVi], ['positive', 'negative', 'malformed'], 'static');
ob('PROMO-04', 'turboEstimate(lots,rate,pct): rebate=max(0,lots)*max(0,rate); bonus=rebate*max(0,pct)/100; total=rebate+bonus; usd() = "$"+toLocaleString("en-US", 2 decimals)', 'application', 'turbo-logic', 'module 46519', [EV.turboPage, EV.turboCalcVi, EV.turboEn], ['positive', 'negative'], 'static');
ob('PROMO-05', 'Turbo calculator UI: range #tb-lots 1..300 step 1 default 20 with output "N lot(s)"; account buttons std/pro/raw (aria-pressed, default std); 5 hold-tier buttons (default <=60s); outputs rebate + account badge, "+$bonus / tháng|month" with +pct%, total; aria-live polite', 'application', 'turbo-calculator', 'module 78273 TurboCalculator', [EV.turboCalcVi, EV.turboEn, EV.turboPage], ['positive', 'negative']);
ob('PROMO-06', 'Turbo commission rates are server data {std:7.96, pro:3.47, raw:3, liveAt} from the Exness live table, refreshed every 15 min (ISR); VI liveAt "HH:MM DD/MM/YYYY" (VN time), EN "HH:MM UTC, D Mon YYYY"; no client fetch', 'protocol', 'turbo-data', 'RSC props of TurboCalculator', [EV.turboCalcVi, EV.turboEn, EV.turboCompare], ['positive'], 'external');
ob('PROMO-07', 'Turbo countdown: turboPeriod soon(<2026-10-31T17:00Z)/live/ended(>2027-04-28T23:59:59Z); live month in UTC+7, first period clamped to 11/2026; target = last second of the VN month capped at program end; 1s tick; SSR placeholders "--"; VI/EN labels with zero-padded {m}', 'runtime', 'turbo-countdown', 'module 95999 TurboCountdown + 46519', [EV.turboPage, EV.turboCalcVi, EV.turboEn], ['positive', 'negative']);
ob('PROMO-08', 'Turbo boost gauge SVG geometry and centre readout (viewBox 0 0 260 186, centre 130,124, angle 150+240*s/360, 36 segments, 37 ticks, labels 60..300, needle r78..r114, +pct% / 0% Hết Turbo, m:ss · row, 5 pills, glow opacity pct/5)', 'application', 'turbo-gauge', 'module 96880 TurboBoostGauge', [EV.turboPage, EV.turboCalcVi, EV.turboEn], ['positive'], 'static');
ob('PROMO-09', 'Turbo gauge motion: IntersectionObserver .6 once -> 0(220ms) ->352(1250ms) ->343/352/345(70ms each) -> gear seconds(950ms back-ease); gear click -> 650ms to [45,90,150,210,270][i]; Nhấn Ga/Rev It replays; reduced-motion jumps; example sentence', 'runtime', 'turbo-gauge', 'module 96880', [EV.turboCalcVi, EV.turboEn], ['positive', 'cancellation']);
ob('PROMO-10', 'Turbo join tabs fresh/have: initial from location.hash (#dang-ky|#chuyen-doi-tac VI, #sign-up|#switch-partner EN), default fresh; click -> history.replaceState hash; ArrowLeft/Right toggle, Home=fresh, End=have, focus follows; roving tabindex; hashchange re-sync', 'application', 'turbo-join', 'module 75373 TurboJoin', [EV.turboCalcVi, EV.turboEn, EV.turboHashM], ['positive', 'negative']);
ob('PROMO-11', 'Turbo copy chips [data-copy]: delegated click; clipboard.writeText with textarea+execCommand fallback; .is-done 1600 ms, ignored while done', 'application', 'turbo-join', 'module 75373 + 9752 copyText', [EV.turboCalcVi, EV.turboEn], ['positive', 'negative']);
ob('PROMO-12', 'Turbo video modal: native dialog showModal; youtube-nocookie iframe mounted only while open; backdrop/close/Esc close; iframe unmounted on close', 'application', 'turbo-join', 'module 75373', [EV.turboEn], ['positive', 'teardown']);
ob('PROMO-13', 'Turbo leaderboard: hourly server data; period label; "N tài khoản có thưởng · Cập nhật HH:MM DD/MM/YYYY"; top-10 + details "Xem Hạng 11–N"; masked account, trades<=5m, lots 2dp, est reward $ 2dp, sorted by reward desc', 'protocol', 'turbo-leaderboard', 'server-rendered table', [EV.turboCalcVi, EV.turboPage], ['positive'], 'external');
ob('PROMO-14', 'Native details accordions on promo pages: first FAQ open, independent items', 'application', 'accordion', 'server HTML', [EV.lamboVi, EV.vantage, EV.ticket, EV.v10], ['positive']);
ob('PROMO-15', 'XM Lucky Draw countdown phases before/running/ended (2026-10-01T00:00+07:00 .. 2026-10-31T23:59:59+07:00), zero-padded cells, interval cleared on end, ended boxes opacity .45', 'runtime', 'lucky-draw', 'inline script #bc-ld-js', [EV.ldVi, EV.ldEn, EV.ldViM], ['positive', 'negative']);
ob('PROMO-16', 'XM Lucky Draw join tabs are CSS-only radios (#ldjoin1 default, #ldjoin2), no JS listeners', 'application', 'lucky-draw', 'CSS 0lux2klsmsnyd.css', [EV.ldVi], ['positive']);
ob('PROMO-17', 'XM Lucky Draw copy BCGLOBAL: clipboard.writeText -> .is-ok 1800 ms; rejection silent; execCommand fallback only without clipboard API', 'application', 'lucky-draw', 'inline script #bc-ld-js', [EV.ldVi, EV.ldViCopyFail], ['positive', 'negative']);
ob('PROMO-18', 'XM Lucky Draw video lightbox #ld-vbox: lazy iframe (src about:blank, data-src) never loads on source; overflow lock; data-vclose/Escape close', 'application', 'lucky-draw', 'inline script #bc-ld-js', [EV.ldVi], ['positive', 'teardown']);
ob('PROMO-19', 'XM Lucky Draw mechanics content: 5 x $100 random draw from XM eligible list; 4 required conditions; no on-page draw/leaderboard', 'application', 'lucky-draw', 'page content', [EV.ldVi, EV.ldEn, EV.ldEvent], ['positive', 'negative'], 'static');
ob('PROMO-20', 'Legacy .bc-elx content scripts executed exactly once (window.__bcElxParsed)', 'runtime', 'lucky-draw', 'chunk 0m8nmpi5wemqo.js module 23535 ElementorRuntime', [EV.ldVi], ['positive'], 'static');
ob('PROMO-21', 'LamboEA feature tabs terminal/tracker/accounts with ArrowLeft/Right wrap + Home/End', 'application', 'lamboea', 'chunk 09jkxcbyl-5dt.js module 41968 LamboFeatures', [EV.lamboVi, EV.lamboLoad], ['positive']);
ob('PROMO-22', 'LamboEA agent 5-step vertical tablist (Arrow keys wrap, Home/End), stacked images 200ms fade, alt only on active', 'application', 'lamboea', 'module 98347 LamboAgent', [EV.lamboVi, EV.lamboLoad], ['positive']);
ob('PROMO-23', 'LamboEA hub content/data: download URL, version/size line, bot library cards with status badges, JSON-LD SoftwareApplication, support links', 'application', 'lamboea', 'server HTML', [EV.lamboVi, EV.lamboEn], ['positive'], 'static');
ob('PROMO-24', 'EA detail template (5 bots) with risk details, version log, requirements, other-bots list; no performance stats or charts on web', 'application', 'ea-pages', 'server HTML', [EV.v10, EV.keltner, EV.haScalp, EV.lamboCopy], ['positive', 'negative'], 'static');
ob('PROMO-25', 'Bonus hub: stats 2/2, live cards, explainer, ended list (VI 3, EN 1)', 'application', 'bonus-hub', 'server HTML', [EV.bonusVi, EV.bonusEn], ['positive'], 'static');
ob('PROMO-26', 'Bonus detail template incl. ended-state banner and "Ưu Đãi Khác" excluding self', 'application', 'bonus-detail', 'server HTML', [EV.vantage, EV.ticket, EV.nap100, EV.ldEvent, EV.vrace], ['positive', 'negative'], 'static');
ob('PROMO-27', 'Bonus detail mobile bar #bnp-mbar (<1024px): fixed bottom CTA, html padding-bottom 104px, risk bar hidden, support bubble raised', 'application', 'bonus-detail', 'CSS 2ftkn0e7o9pl6.css', [EV.vantageM], ['positive']);
ob('PROMO-28', 'Vantage X3 registration = external Google Form link; no on-site form; VC formulas', 'protocol', 'bonus-detail', 'server HTML', [EV.vantage, EV.vantageM], ['positive'], 'static');
ob('PROMO-29', 'XM ticket cashback tables and examples (ended program)', 'application', 'bonus-detail', 'server HTML', [EV.ticket], ['positive'], 'static');
ob('PROMO-30', 'okx-bot hero with CTA href="#"', 'application', 'misc', 'server HTML', [EV.okx], ['positive'], 'static');
ob('PROMO-31', 'su-kien-san (VI only): 5 event cards, absolute links, no pagination', 'application', 'misc', 'server HTML', [EV.suKien], ['positive'], 'static');
ob('PROMO-32', 'No application API on promo pages (document GETs, Cloudflare trace/challenge, GA, YouTube only)', 'protocol', 'network', 'HAR + scenario network events', [EV.turboCompare, EV.turboHar, EV.ldHar, EV.lamboHar, EV.bonusHar, EV.turboBundle], ['positive', 'negative'], 'external');
ob('PROMO-33', 'Dependency on T0 globals: disclaimer dialog #bcdc (bc_disc_v1, 30 days) blocks interaction until dismissed; risk bar #bc-rb (bc_riskbar_v1)', 'persistence', 'global-dependency', 'inline scripts (T0)', [EV.ldtb, EV.turboCalcVi], ['positive']);
ob('PROMO-34', 'Locale parity VI/EN for every EN route; EN labels for countdown, gauge, calculator, tab anchors', 'application', 'i18n', 'RSC props per locale', [EV.turboEn, EV.ldEn, EV.lamboEn, EV.bonusEn], ['positive'], 'static');
const deps = { 'PROMO-02': ['PROMO-01'], 'PROMO-05': ['PROMO-03', 'PROMO-04', 'PROMO-06'], 'PROMO-07': ['PROMO-03'], 'PROMO-09': ['PROMO-08'], 'PROMO-08': ['PROMO-03'], 'PROMO-11': ['PROMO-10'], 'PROMO-12': ['PROMO-10'], 'PROMO-17': ['PROMO-16'], 'PROMO-18': ['PROMO-16'] };
const ledgerInput = {
  reviewed_obligations: O.map(o => ({
    obligation_id: o.id, obligation_version: 1, title: o.title, application_layer: o.layer, family: o.family,
    target: { artifact_sha256: null, application_node_id: null, semantic_node_id: null, location: o.location },
    required: true, required_case_kinds: o.cases, required_original_authority: o.orig,
    required_fixture_authority: 'renderer', required_verifier_authority: 'renderer', requires_parser_type: false,
    dependency_obligation_ids: deps[o.id] || [], residual_unknown_ids: [],
    unavailable_authority: o.orig === 'external' ? ['server-side data source not observable from the client'] : [],
    required_next_evidence: [], disposition: 'active', review_evidence_ids: [...new Set(o.evs.filter(Boolean))],
  })),
  manifest: { bindings: [], contradictions: [] },
};
fs.writeFileSync(path.join(P, 'obligations.json'), JSON.stringify(O, null, 1));
// merge evidence bundles that the obligations cite
const files = fs.readdirSync(P).filter(f => f.endsWith('-scenario.json') || ['exness-turbo-bundle.json', 'exness-turbo-page.json', 'compare-endpoints-exness-turbo.json'].includes(f)).map(f => path.join(P, f))
  .concat(fs.readdirSync(path.join(P, 'har')).filter(f => f.endsWith('-har-evidence.json')).map(f => path.join(P, 'har', f)));
const merged = path.join(SCR, 'promos-ledger-evidence.json');
execFileSync('node', [path.join(__dirname, 'rea-promos-merge.cjs'), merged, ...files], { stdio: 'inherit' });
ledgerInput.evidence_bundle = JSON.parse(fs.readFileSync(merged, 'utf8'));
const inFile = path.join(SCR, 'promos-ledger-input.json');
fs.writeFileSync(inFile, JSON.stringify(ledgerInput));
console.log('obligations', O.length, 'input', inFile, fs.statSync(inFile).size);
