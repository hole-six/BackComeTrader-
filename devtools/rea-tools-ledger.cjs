// Build the input for `rea build-reconstruction-obligation-ledger` for the /tools area and write it to
// docs/research/rea/tools/ledger-input.json. Usage: node devtools/rea-tools-ledger.cjs
const fs = require('fs'); const path = require('path');
const R = path.join(__dirname, '..', 'docs', 'research', 'rea', 'tools');
const J = (f) => JSON.parse(fs.readFileSync(path.join(R, f), 'utf8'));
const bundles = ['psc-bundle.json', 'econ-bundle.json', 'fxh-bundle.json', 'acc-bundle.json', 'candle-bundle.json', 'fgi-bundle.json', 'index-bundle.json', 'har-api-evidence.json', 'app-econ-analysis.json'].map(J);
const keyOf = (x) => x.evidence_id || x.id || x.unknown_id || JSON.stringify(x);
const bundle = { evidence_format: 2 };
for (const k of ['artifacts', 'captures', 'environments', 'providers', 'records', 'scenarios', 'unknowns']) {
  const m = new Map();
  for (const b of bundles) for (const x of b[k] || []) m.set(k === 'artifacts' ? x.digest.sha256 : keyOf(x), x);
  bundle[k] = [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map((e) => e[1]);
}
const ids = Object.fromEntries(bundles.map((b, i) => [['psc', 'econ', 'fxh', 'acc', 'candle', 'fgi', 'index', 'har', 'appEcon'][i], b.records.filter((r) => r.operation !== 'inspect_analysis_view').map((r) => r.evidence_id)[0]]));
const ob = (id, title, family, location, ev, extra = {}) => ({
  obligation_id: id, obligation_version: 1, title, application_layer: extra.layer || 'application', family,
  target: { artifact_sha256: null, application_node_id: null, semantic_node_id: null, location },
  required: true, required_case_kinds: extra.cases || ['positive', 'negative'], required_original_authority: extra.orig || 'static',
  required_fixture_authority: extra.fixture || 'unit', required_verifier_authority: extra.verifier || 'unit', requires_parser_type: false,
  dependency_obligation_ids: extra.deps || [], residual_unknown_ids: [], unavailable_authority: extra.unavailable || [], required_next_evidence: extra.next || [],
  disposition: extra.disposition || 'active', review_evidence_ids: ev,
});
const o = [
  ob('tools.index.routes', 'Tools index lists 7 tools with VI/EN slugs and links', 'routing', 'https://backcom.io/{vi,en}/tools', [ids.index], { fixture: 'renderer', verifier: 'renderer', cases: ['positive'] }),
  ob('tools.index.marketnow', 'Market-right-now widget: 30 s clock tick, VN/viewer zone, sessions, next high-impact event via /api/econcal/week.json', 'live-widget', 'module 42984 MarketNow', [ids.index, ids.har], { orig: 'runtime', fixture: 'live-observation', verifier: 'integration', deps: ['tools.fxh.engine', 'tools.econ.api'] }),
  ob('tools.psc.instruments', 'Position size: 8 instruments with pip size, contract size, decimals verbatim', 'data-table', 'module 77036 const s', [ids.psc]),
  ob('tools.psc.parse', 'Position size: locale-tolerant number parser i(value, kind)', 'parser', 'module 77036 function i', [ids.psc], { cases: ['positive', 'negative', 'malformed'] }),
  ob('tools.psc.formula', 'Position size: riskAmount, pip value, stop distance, floor-to-0.01 lots, units and warnings precedence', 'formula', 'module 77036 compute', [ids.psc], { cases: ['positive', 'negative', 'malformed'], deps: ['tools.psc.instruments', 'tools.psc.parse'] }),
  ob('tools.psc.ui-state', 'Position size: defaults, per-symbol rate map, shared entry/stop, onBlur balance reformat, placeholders, output formatting', 'ui-state', 'module 77036 component', [ids.psc], { fixture: 'renderer', verifier: 'renderer', deps: ['tools.psc.formula'] }),
  ob('tools.econ.api', 'Economic calendar API contract, fallback order, memo cache, same-origin only (no CORS)', 'api', 'GET /api/econcal, /api/econcal/week.json', [ids.econ, ids.har, ids.appEcon], { layer: 'protocol', orig: 'external', fixture: 'live-observation', verifier: 'protocol', cases: ['positive', 'negative', 'malformed'] }),
  ob('tools.econ.dates', 'Economic calendar: week offsets (Mon-Sun), offset bounds, range clamp to bounds and 30 days, dd/mm/yyyy labels', 'date-logic', 'module 77942 d,u,x,m,p,h,f,b', [ids.econ, ids.appEcon], { cases: ['positive', 'negative', 'malformed'] }),
  ob('tools.econ.filters', 'Economic calendar: view modes, impact filter (all/med+/high), currency filter (default USD), day ordering today-first then past descending, hidden empty days', 'filter', 'module 77942 component', [ids.econ], { fixture: 'renderer', verifier: 'renderer', deps: ['tools.econ.dates'] }),
  ob('tools.econ.timezone', 'Economic calendar: EN converts times to viewer zone (en-GB h23) with day suffix when local date differs; VI shows payload VN time, no notice', 'timezone', 'module 77942 A()', [ids.econ], { fixture: 'renderer', verifier: 'renderer' }),
  ob('tools.fxh.engine', 'Forex hours engine: 12 centres, DST-aware zone math, forex week Sun 17:00-Fri 17:00 New York clip, state/countdown/progress/overlaps', 'time-engine', 'module 99967', [ids.fxh], { cases: ['positive', 'negative'] }),
  ob('tools.fxh.activity', 'Forex hours activity bars: 96 x 15-min slots, BST/GMT EURUSD tick-volume profiles verbatim, level/height rules', 'data-table', 'module 99967 activityProfile', [ids.fxh], { deps: ['tools.fxh.engine'] }),
  ob('tools.fxh.ui', 'Forex hours UI: timezone select lists per locale, 24h toggle, 1 s ticker, timeline segments, cards, table, weekend line', 'ui-state', 'module 55127', [ids.fxh], { fixture: 'renderer', verifier: 'renderer', deps: ['tools.fxh.engine'] }),
  ob('tools.candle.data', 'Candlestick: 53 cards (16/16/6/6/9) with slug, group, names, reliability, identify/meaning/caution, candles or path data', 'data-table', 'RSC props cards', [ids.candle], { cases: ['positive'] }),
  ob('tools.candle.search', 'Candlestick: accent-folding search with aliases, stopwords, 2->hai 3->ba, token rules, group filter', 'filter', 'module 42858 m()', [ids.candle], { cases: ['positive', 'negative', 'malformed'] }),
  ob('tools.candle.dialog', 'Candlestick: flip-card dialog, #nen-<slug> deep link, Escape/scrim/close, body scroll lock, focus restore, seeded CRC32-LCG chart SVG', 'ui-state', 'module 42858 CandlestickExplorerShell', [ids.candle], { fixture: 'renderer', verifier: 'renderer', cases: ['positive', 'teardown'], deps: ['tools.candle.data'] }),
  ob('tools.acc.validation', 'Account checker: broker list/modes, input config per broker, regex validation, value normalisation, masking', 'validation', 'module 59594', [ids.acc], { cases: ['positive', 'negative', 'malformed'] }),
  ob('tools.acc.api', 'Account checker: POST /api/account-check contract, Turnstile token, response mapping, 10 s polling up to 6 min, 429 handling', 'api', 'module 59594 em()/eM()/eT()', [ids.acc], { layer: 'protocol', orig: 'external', fixture: 'external', verifier: 'protocol', cases: ['positive', 'negative', 'malformed', 'cancellation'], unavailable: ['real account lookups (captcha + privacy)'], next: ['owner-provided test account to observe da-ve/chua-ve/dong-bo responses'], deps: ['tools.acc.validation'] }),
  ob('tools.acc.result', 'Account checker: result card per state with CTAs, guides, sync progress bar, support channels per locale', 'ui-state', 'module 59594 ec()', [ids.acc], { fixture: 'renderer', verifier: 'renderer', deps: ['tools.acc.api'] }),
  ob('tools.fgi.render', 'Fear & greed: server-rendered gauge (needle -90+1.8v, 1.2s sweep), 4 comparisons, 5 bands, 30-day chart, stats, stale notice', 'server-render', 'fear-greed page SSR', [ids.fgi], { orig: 'runtime', fixture: 'live-observation', verifier: 'renderer' }),
  ob('tools.fgi.source', 'Fear & greed data source alternative.me fng (CORS *), hourly refresh, classification labels', 'api', 'https://api.alternative.me/fng/', [ids.fgi], { layer: 'protocol', orig: 'external', fixture: 'external', verifier: 'protocol', cases: ['positive', 'negative'] }),
];
const input = { evidence_bundle: bundle, reviewed_obligations: o, manifest: { bindings: [], contradictions: [] } };
fs.writeFileSync(path.join(R, 'ledger-input.json'), JSON.stringify(input));
console.log('obligations', o.length, 'records', bundle.records.length, JSON.stringify(ids));
