// REA brokers area: obligation catalogue -> build-reconstruction-obligation-ledger input.
// Usage: node devtools/rea-brokers-obligations.cjs <evidence-bundle.json> <out-input.json> [catalogue-out.json]
const fs = require('fs');
const E = {
  // REA evidence aliases (see docs/research/rea/brokers/LEDGER.md "Evidence index")
  'B-exness': 'ev_b934e0f5e0b59bce5cca4ede22b17a122cbd9569db3b440151c305754b191582',
  'B-exness2': 'ev_e078b2309ef9594871a06c6789b043d4aec6b2e317e41bb837c6cd494cca73b7',
  'B-vibroker': 'ev_7542c74e4dcca230acd4c4813bfb151dcde23cb972c4c58e3deae5aabd9c2000',
  'B-enexchange': 'ev_fe62fa9edd365ab2014bcd45af70a2e356caa7b013bff5c68ba26f2c3f7d5676',
  'B-okx': 'ev_aecaec43a7bf76095d3ce46d5a0aa1d95e6328438b6d80a47bc3b22418c4d255',
  'B-binance': 'ev_a5fcd44463d63c7c68a94aec87132c60fc0feeb6be2144ac2475ecfd90e35b31',
  'B-xm': 'ev_e39a7af8e54960afcfa91129b6a1ce2ce369c901264444232a6dae0977dad7cc',
  'B-compare': 'ev_85eda1ddc3aded99662d667d3fff11026a7c2758816e8d6d31bd136270cf4426',
  'P-vibroker': 'ev_84186ce7cb13558712765721acc0c6bf8dc02338b7108f726c8c7ab3672d351e',
  'P-enexchange': 'ev_31d12ff0abc98e3c5b47668fc3235b89d58645ba47996e70659edf8823fe16ef',
  'P-okx': 'ev_4c7f2104d126f2ba1163e9190f2d2f34de96d8512b5b2a98870ae84fd2bb5812',
  'P-binance': 'ev_cb07e288a7db0a481d0ebae59dd0580ed6e2de3f6839a24ba795dca41fba4141',
  'P-xm': 'ev_c735ac2b2b30dd50cf53fdcdfd703679fbde349b960d0d6c924cfbf3946fe587',
  'P-compare': 'ev_a7307f883979e3bcc295a07792c8f03e991fab79aaac54e8780c5b02756acbe3',
  'P-exness': 'ev_5de519e8c13cdb3e95407ed76237965f885a93e73b4ea13352eb2f25f78ba5d0',
  'L-copy': 'ev_0431db964fdaeef6cebf08cafe939926a617cb9e5893db94dbec45dcce346d66',
  'L-tab': 'ev_969bcba39b8de17e46f77c72ac7d6d0ba3e7373c7c77636633d7fb67ef0f8634',
  'L-rvform': 'ev_99e9676ee2a6dda36c757d420bc37c7e0a59c599084af057c76d15dea5ad2e90',
  'L-snext': 'ev_5c3d6d3b802babd0777c1d75b6e4fa46ceb40f94d3d6afabb68fc4a277fea34c',
  'L-strack': 'ev_e700c5a2fa1ad3154e479dabdc4ff05744352e36c5fd60aac77ff88f5bcfe752',
  'L-range': 'ev_0f5012509a485f60f906b80e45c97e0fb8a2d8fda3cddbb3396db9b187825fc5',
  'L-chip': 'ev_17d57c36f364324296347812f3729f279d503af72e0eecdc8bd4a8bde8fae56a',
  'L-more': 'ev_b75d513b48c0b600ff38b680fbdb39e3b3761af945fafe6f00d036d703c852b3',
  'L-toggle': 'ev_a884fdf3772e61cf1657f252001d661664d4d1d00fa184f2e03891b55dd972aa',
  'L-q': 'ev_9b27a5d974c17d715750ad6a5605af79fa022367f850573cdd9b28bd27f9adc0',
  'L-check': 'ev_80d0637e7e9b9b702573b181bc47ec127ca1e3a97d36d99f3bc21ee1ee5a3d6b',
  'L-cxvol': 'ev_2ed4dcfca6d667d76117aeee7b6f3d17b9af5ab531907c2f6c07a2b73f897c63',
  'L-cxchips': 'ev_b2dfff0649d4162b6d628f2da49750ffb8fec70e01a4ddd09813b60132afd62d',
  'L-cmpth': 'ev_699d9d7aafa6fb10976b5c85bb180c672902696c0b58c8e035d21b5fec5a8e46',
  'L-tocl': 'ev_598c122cf9f7d80ffb82779fa3923f28bfe3991c1224cc2d1b993c7f5475d2d5',
  'S-exness': 'ev_ca1b66f942b034e9b38b653404c6a2ec84e7016cdd1921f9800c0b9bbdd64692',
  'S-hfm': 'ev_936ebd736344c6c2e04389f3bcbdd33787e99b5543da8158f8a4b8ac9c43f8c9',
  'S-okx': 'ev_ac8b03066fcd32adb70f88ee91e6240cdc98cb1fb68b599eb1b9b9a0ca14b2a3',
  'S-vibroker': 'ev_50519fa2c704d2ad0d7963dc10df7784daebf467ed47a22686b8926f4e168a08',
  'S-enexchange': 'ev_f3df3b080ebd91103dacdb66a779e5ef3ed327da464f8db60deebb32c595e8fa',
  'S-compare': 'ev_133fe24f7868afd837cff236344aea081b6f1b3718cc236cc37fa5d0b5fc8685',
  'H-har': 'ev_da3127dfe5c692f7fa074a96bac831d614e8f44a7c77e29abf24ff49a7d1b51f',
  'C-endpoints': 'ev_8498ff83dc1dd80e485d26e5c4e6d2219e11fee950a196b2a9e4663c6eb320ad',
  'A-js': 'ev_844e544d5aed7286240fd8cd4b432ef2ab0859bc5249c5776d4b669e7df4265f',
  'T-reviews': 'ev_90711eb766bc0e5e8f3d725b6e91f0cb17727a3b675bc1dd9ae72464bf080cee',
  'T-499': 'ev_56cb16ab23260e4e806831a91cee8be833f97cd313abc5024c0ece428f061317',
  'T-fetch': 'ev_ba0560f631cb8dae88b33505b10087730d7a751c182284eee5acdecb38b8853c',
};
const CH42 = '6e507b4360dcc7543524c6e6a574eb0ea3bbc2a4aad16f4a020918114479a2ee';
const CH3U = '60c7a7e475d1a54f1783cdc3572520d964bc7babe12f877915de1dc66691c095';
const CH0L = '373694387a81c7c18022654ed8212cbe4b71e0cf0ab5b8af60e1d604f625ae6f';
// [id, title, layer, family, chunkSha|null, location, evidence aliases, case kinds]
const O = [
  ['BRK-01', 'Rebate rates are server-supplied data (RSC props / static HTML), not fetched by the client', 'application', 'data-source', null, 'RSC flight props of RebateCalc/FxTable/CxTable/CompareTable', ['B-exness', 'B-vibroker', 'H-har', 'C-endpoints'], ['positive']],
  ['BRK-02', 'VI crypto routes: /vi/exchange is a noindex "not available" page, /vi/exchange/<slug> 301 -> /en/exchange/<slug>', 'protocol', 'routing', null, 'HTTP responses', ['P-okx'], ['positive']],
  ['BRK-03', 'Each page carries its own dataset snapshot (compare page values differ from hub/detail values)', 'application', 'data-source', null, 'CompareTable rows vs FxTable rows', ['P-compare', 'P-vibroker'], ['positive']],
  ['BRK-10', 'Forex RebateCalc props contract (kind, tiers, rows.cells, default tier/symbol, strings, cta)', 'application', 'forex-calc', CH42, '42ujrnudpb9f-.js module 12297 RebateCalc/j', ['B-exness', 'S-exness'], ['positive']],
  ['BRK-11', 'Tier selector is segmented when <=3 tiers and every label <=24 chars, else a listbox combobox', 'application', 'forex-calc', CH42, 'module 12297 fn j: M=e.length<=3&&e.every(label.length<=24)', ['S-exness', 'P-xm'], ['positive', 'negative']],
  ['BRK-12', 'Option meta shows "$rate/lot" (or "—") for the current symbol/tier; tier option flagged hot when it has the max rate', 'application', 'forex-calc', CH42, 'module 12297 fn j opts meta/hot', ['S-exness', 'S-hfm'], ['positive', 'negative']],
  ['BRK-13', 'Lots input: default 10, number clamp [0,100000] (non-finite -> 0), range 1..500 showing min(lots,500), --p=(min(max(lots,1),500)-1)/499, quick chips 10/50/200', 'application', 'forex-calc', CH42, 'module 12297 fn j/v()', ['S-exness', 'L-range', 'L-chip', 'T-499'], ['positive', 'negative', 'malformed']],
  ['BRK-14', 'Monthly = lots x cells[tier][symbol]; yearly = 12 x monthly; money formatted by y(); formula line', 'application', 'forex-calc', CH42, 'module 12297 fn j C=u*$; y()', ['S-exness'], ['positive']],
  ['BRK-15', 'Symbol missing for selected tier -> "none" message replaces the result; compare list keeps only tiers that have the symbol', 'application', 'forex-calc', CH42, 'module 12297 fn j void 0===$', ['S-hfm'], ['negative']],
  ['BRK-16', 'Compare-by-tier bars: lots x rate per tier, scaleX(rate/maxRate), click selects tier', 'application', 'forex-calc', CH42, 'module 12297 fn j I/T', ['S-exness'], ['positive']],
  ['BRK-17', 'Count-up animation of headline figures: 380ms easeOutCubic via rAF, instant under reduced motion; secondary lines not animated', 'runtime', 'animation', CH42, 'module 12297 fn N(e,t=380)', ['S-okx', 'S-exness'], ['positive']],
  ['BRK-18', 'Calculator CTA anchor uses props.cta href/target/rel/label', 'application', 'partner-links', CH42, 'module 12297 fn j r&&a', ['S-exness'], ['positive']],
  ['BRK-19', 'Listbox combobox keyboard model (arrows, Home/End, PageUp/Down ±10, Enter/Space, Escape, Tab, 700ms typeahead), flip-up placement, outside click closes', 'application', 'forex-calc', CH42, 'module 12297 fn k', ['S-exness'], ['positive', 'cancellation']],
  ['BRK-20', 'Crypto RebateCalc props contract (kind crypto, total, upTo, split[], strings)', 'application', 'crypto-calc', CH42, 'module 12297 fn f', ['S-okx', 'P-okx', 'P-binance'], ['positive']],
  ['BRK-21', 'Crypto inputs: volume default 1e6 clamp [0,1e12] step 1000; fee rate default 0.05 clamp [0,1] step 0.005; quick picks $100K/$1M/$10M and 0.02/0.05/0.10%', 'application', 'crypto-calc', CH42, 'module 12297 fn f u=[1e5,1e6,1e7] b=[.02,.05,.1]', ['S-okx'], ['positive', 'negative', 'malformed']],
  ['BRK-22', 'Crypto formulas: fees=vol*rate/100, rebate=fees*total/100, split line=fees*pct/100, year=12*rebate with "≤ " when upTo', 'application', 'crypto-calc', CH42, 'module 12297 fn f m/x/j', ['S-okx'], ['positive']],
  ['BRK-30', 'Forex hub FxTable props contract (rows incl. gold/goldN/max/maxN/go/goN, partner, daily, top, dep, score, lic)', 'application', 'forex-hub', CH42, 'module 17868 FxTable', ['P-vibroker', 'S-vibroker'], ['positive']],
  ['BRK-31', 'Hub search: trimmed lower-case substring on name or slug', 'application', 'forex-hub', CH42, 'module 17868 FxTable/CxTable filter', ['S-vibroker', 'L-q'], ['positive', 'negative']],
  ['BRK-32', 'Forex filters (AND, toggle): daily, deposit <= $10 (null excluded), FCA/ASIC (row.top)', 'application', 'forex-hub', CH42, 'module 17868 i=["daily","dep","top"]', ['S-vibroker'], ['positive', 'negative']],
  ['BRK-33', 'Forex sort comparators partner/score/gold/dep/az with verbatim tie-breaks; gold uses goldN when normal-only toggle on', 'application', 'forex-hub', CH42, 'module 17868 FxTable sort map', ['S-vibroker'], ['positive']],
  ['BRK-34', 'Partner sort groups rows into "priority partners" and "other brokers" lists', 'application', 'forex-hub', CH42, 'module 17868 D', ['S-vibroker'], ['positive']],
  ['BRK-35', 'Normal-spread-only toggle swaps gold/max/go -> goldN/maxN/goN and footer wording; unknown -> "not confirmed"', 'application', 'forex-hub', CH42, 'module 17868 d/m', ['S-vibroker', 'L-toggle'], ['positive']],
  ['BRK-36', 'Result count "{n} / {total}" and empty state with reset (clears filters + query, keeps sort)', 'application', 'forex-hub', CH42, 'module 17868 S()', ['S-vibroker'], ['negative']],
  ['BRK-37', 'Hub row rendering: x() money format, ≈ for estimates, CTA href ext vs relative, existing-account deep link, copy code', 'application', 'forex-hub', CH42, 'module 17868 z()', ['S-vibroker', 'P-vibroker'], ['positive']],
  ['BRK-38', 'Compare selection: max 3, others disabled, sticky bar Compare(n)/Hide/Clear, deselect-to-0 closes, PickCompare picks first 3 and opens', 'application', 'forex-hub', CH42, 'module 17868 HubProvider/PickCompare/L', ['S-vibroker', 'L-check'], ['positive', 'negative']],
  ['BRK-39', 'Hub gold calculator FxCalc: lots chips 10/50/200, amount x lots, sorted desc with unknown last, bar width max(2,round(v/top*100))%', 'application', 'forex-hub', CH42, 'module 17868 FxCalc', ['S-vibroker'], ['positive', 'negative']],
  ['BRK-40', 'Exchange hub filters auto/two/bc and search', 'application', 'crypto-hub', CH42, 'module 17868 d=["auto","two","bc"]', ['S-enexchange', 'L-cxchips'], ['positive', 'negative']],
  ['BRK-41', 'Exchange sorts score/total/fast/az; fast = min cadence rank instant0 hourly1 daily2 weekly3 monthly4 (missing 9)', 'application', 'crypto-hub', CH42, 'module 17868 c/m/o', ['S-enexchange'], ['positive']],
  ['BRK-42', 'Cadence wording: weekly+day -> "every {day}" (days[1]=Monday) else cad[cadence] lower-case', 'application', 'crypto-hub', CH42, 'module 17868 u()', ['S-enexchange', 'S-okx'], ['positive']],
  ['BRK-43', 'Exchange row rendering: total% with "up to", split bar flex-grow, joined "N+", CTA "Get {pre}{p}% Back", guide link', 'application', 'crypto-hub', CH42, 'module 17868 CxTable row', ['S-enexchange', 'P-enexchange'], ['positive']],
  ['BRK-44', 'CxCalc: 12-step volume slider (default $1M), fee presets taker .05/maker .02/spot .1, best share + tie names, per-exchange split amounts, year ≈12x', 'application', 'crypto-hub', CH42, 'module 17868 CxCalc E/I/T', ['S-enexchange', 'L-cxvol'], ['positive']],
  ['BRK-45', 'Three money formatters y(), p(), x() differ and must be kept per component', 'application', 'formatting', CH42, 'module 12297 y/w, 17868 x/p', ['S-exness', 'S-enexchange', 'S-vibroker'], ['positive']],
  ['BRK-50', 'Compare page table sort: default max/desc, per-key first direction, toggle, missing last, locale collator, stable, aria-sort, caption + live announcement', 'application', 'compare-table', null, '1kz88hnlrw7z_.js module 10791', ['S-compare', 'L-cmpth', 'B-compare'], ['positive', 'negative']],
  ['BRK-51', 'Payout-frequency rank parser (instant 0, daily 1, weekly 2, monthly 3, else ∞) with verbatim regexes', 'application', 'compare-table', null, '1kz88hnlrw7z_.js fn a()', ['S-compare'], ['positive', 'negative']],
  ['BRK-60', 'Copy buttons: clipboard write (execCommand fallback), label -> data-done for 1600ms with .is-done', 'application', 'detail-shell', CH42, 'module 8038 BrokerPageClient [data-copy]', ['L-copy'], ['positive']],
  ['BRK-61', 'Guide tabs are CSS radios bk2g1/bk2g2; [data-tab] links check the target radio', 'application', 'detail-shell', CH42, 'module 8038 [data-tab]', ['L-tab', 'S-exness'], ['positive']],
  ['BRK-62', 'Hash #da-co-tai-khoan / #existing-account selects the existing-account tab and scrolls to the guide', 'application', 'detail-shell', CH42, 'module 8038 hash', ['P-exness'], ['positive']],
  ['BRK-63', 'Read-more (#bk2-more): short detection (+24px), auto-expand for in-panel anchors/hashchange, collapse scroll-back', 'application', 'detail-shell', CH42, 'module 8038 .bk2-more', ['L-more'], ['positive']],
  ['BRK-64', 'Scroll-spy and TOC progress via IntersectionObserver (rootMargin -35% 0px -55%)', 'runtime', 'detail-shell', CH42, 'module 8038 data-spy', ['P-exness'], ['positive']],
  ['BRK-65', 'Reading progress bar/percent from #bk2-body geometry', 'runtime', 'detail-shell', CH42, 'module 8038 data-read-fill', ['P-exness'], ['positive']],
  ['BRK-66', 'Mobile sticky CTA bar #bk2-mbar shown only when the hero CTA aside has scrolled above the viewport; sets html[data-bk-mbar] + --bk-mbar-h', 'runtime', 'responsive', CH42, 'module 8038 bk2-mbar', ['P-exness'], ['positive']],
  ['BRK-67', 'Account-type carousel: prev/next by card width+gap, mouse drag-scroll (4px threshold) with click suppression, edge states', 'application', 'detail-shell', CH42, 'module 8038 [data-slider]', ['L-snext', 'L-strack'], ['positive']],
  ['BRK-68', 'Review form: lazy captcha, POST /api/reviews payload, 201/429/422 handling and messages', 'protocol', 'api', CH42, 'module 8038 .bk2-rvform submit', ['L-rvform', 'T-reviews', 'T-fetch', 'C-endpoints'], ['positive', 'negative', 'malformed']],
  ['BRK-69', 'Star rating: GET /api/post-rating?path=, localStorage bc_rate_<path> + bc_voter, POST {path,stars,voter}, aggregate display', 'protocol', 'api', CH0L, '0lndga4314193.js module 53993 BlogRating', ['C-endpoints', 'S-exness', 'S-okx'], ['positive', 'negative']],
  ['BRK-70', 'Partner signup links: go.backcom.io/<slug>?utm_source=web-<lang>&utm_medium=<placement>&utm_campaign=broker-<slug>, target _blank rel nofollow noopener sponsored', 'protocol', 'partner-links', null, 'RSC props cta/go/goN', ['S-exness', 'S-vibroker'], ['positive']],
  ['BRK-71', 'UTM attribution: sessionStorage bc_ad_src capture and partner/app link rewrite on click/auxclick/contextmenu', 'persistence', 'partner-links', CH3U, '3uav081ov7jhd.js module 13409 TrackClicks', ['B-exness'], ['positive', 'negative']],
  ['BRK-72', 'Click analytics events broker_signup/app_open/checker_open/consult_open/data-track to dataLayer/gtag/fbq', 'application', 'analytics', CH3U, 'module 13409 TrackClicks', ['B-exness', 'S-exness'], ['positive']],
  ['BRK-80', 'API endpoints are same-origin only (no Access-Control-Allow-Origin); rebuild must self-host or degrade to server-rendered initial values', 'protocol', 'api', null, '/api/post-rating, /api/reviews', ['C-endpoints', 'H-har'], ['negative']],
  ['BRK-81', 'No network request is made by any calculator, sort, filter, search or compare interaction', 'protocol', 'api', null, 'HAR + scenarios', ['H-har', 'S-exness', 'S-vibroker', 'S-enexchange', 'S-compare', 'S-okx'], ['positive']],
  ['BRK-90', 'Persistence keys (bc-theme, bc_disc_v1, bc_riskbar_v1, bc_turbo_bar_until, bc_rate_*, bc_voter, session bc_ad_src); tool state is not persisted and not in the URL', 'persistence', 'persistence', null, 'storage inventory', ['P-vibroker', 'P-okx', 'S-exness'], ['positive']],
  ['BRK-95', 'Responsive: no horizontal scroll at 390px; calculator single column; hub header row hidden and per-cell labels shown on mobile', 'application', 'responsive', null, 'layout', ['P-vibroker', 'P-exness'], ['positive']],
];
const [bundlePath, outPath, catPath] = process.argv.slice(2);
const bundle = JSON.parse(fs.readFileSync(bundlePath, 'utf8'));
const have = new Set(bundle.records.map((r) => r.evidence_id));
const reviewed = O.map(([id, title, layer, family, sha, loc, ev, cases]) => {
  const ids = ev.map((a) => { if (!E[a]) throw new Error('alias ' + a); return E[a]; });
  const missing = ids.filter((x) => !have.has(x));
  if (missing.length) throw new Error(id + ' missing evidence ' + missing.join(','));
  return {
    obligation_id: id, obligation_version: 1, title, application_layer: layer, family,
    target: { artifact_sha256: sha, application_node_id: null, semantic_node_id: null, location: loc },
    required: true, required_case_kinds: cases,
    required_original_authority: ['BRK-01', 'BRK-02', 'BRK-80', 'BRK-81'].includes(id) ? 'external' : sha ? 'static' : 'runtime',
    required_fixture_authority: 'live-observation', required_verifier_authority: 'renderer', requires_parser_type: false,
    dependency_obligation_ids: [], residual_unknown_ids: [], unavailable_authority: [], required_next_evidence: ['rebuilt page run against test-vectors.json'],
    disposition: 'active', review_evidence_ids: ids,
  };
});
fs.writeFileSync(outPath, JSON.stringify({ evidence_bundle: bundle, reviewed_obligations: reviewed, manifest: { bindings: [], contradictions: [] } }));
if (catPath) fs.writeFileSync(catPath, JSON.stringify({ aliases: E, obligations: O.map(([id, title, layer, family, sha, loc, ev, cases]) => ({ id, title, layer, family, chunk_sha256: sha, location: loc, evidence: ev, cases })) }, null, 1));
console.log('obligations', reviewed.length);
