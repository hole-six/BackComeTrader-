// AUTH test vectors (docs/research/rea/turtle-apps-auth/test-vectors.json) for the BackCom chart extras.
// `runAuthVectors` is self-contained (no closures) so parity-chart.cjs runs it in Node AND inside the page against
// window.BCPine / window.BCIndicators / window.BCChartCore — the exact code the browser ships.
// Every vector gets one row: pass | fail | skipped (with the reason: server-only contract, another ledger area, or
// reference transport we deliberately do not reproduce).
function runAuthVectors(X, I, C, V) {
  const out = [];
  const N = (x) => (x === 'NaN' ? NaN : x);
  const same = (a, b) => {
    if (typeof a === 'number' && typeof b === 'number') return (Number.isNaN(a) && Number.isNaN(b)) || Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
    if (a && b && typeof a === 'object' && typeof b === 'object') { const ka = Object.keys(a).filter((k) => a[k] !== undefined).sort(), kb = Object.keys(b).filter((k) => b[k] !== undefined).sort(); return ka.length === kb.length && ka.every((k, i) => k === kb[i] && same(a[k], b[k])); }
    return a === b;
  };
  const deN = (v) => (v === 'NaN' ? NaN : Array.isArray(v) ? v.map(deN) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deN(x)])) : v);
  const ok = (v, pass, got) => out.push({ id: v.id, pass: !!pass, got: pass ? undefined : got, expected: pass ? undefined : v.expected });
  const skip = (v, why) => out.push({ id: v.id, skipped: true, why });
  // the reference's Vietnamese confluence labels identify the rule (1..7); our UI uses its own wording per rule
  const RULE_OF = { 'Đồng thuận tăng': 1, 'Đồng thuận giảm': 2, 'Đa phần tăng': 3, 'Đa phần giảm': 4, 'Đều đi ngang': 5, 'Phân kỳ': 6, 'Đang chuyển': 7 };
  const SKIP = [
    [/^V-AL-(KEY|OK)-/, 'reference alert-key namespace (hub/server routing); BackComTrader alerts key on its own symbol ids (contract: src/api/chart.md §1)'],
    [/^V-AL-(PREFMERGE|CANON|THR|VAPID)/, 'server alert engine / Web Push (contract: src/api/chart.md §1)'],
    [/^V-SYNC-(HASH|ENC|DEC|STRIP|CANON|SEMEQ|MERGE|KEEP)|^V-HUB-SG/, 'cross-device sync (contract: src/api/chart.md §2)'],
    [/^V-HUB-CONTACT/, 'hub bug-report form (not reproduced: needs backend, low value per DELTA #21)'],
    [/^OVL-V(2|5|6|7|8|9)$/, 'GEX / liquidation / order-book data feeds (contract: src/api/chart.md §4; dormant overlays not copied)'],
    [/^IND-V/, 'valuation / on-chain data feeds (contract: src/api/chart.md §5-6)'],
    [/^OBS-V7$/, 'valuation legend (needs the P/E feed, src/api/chart.md §6)'],
    [/^OBS-V5$/, 'reference POSTs strategies to its server; BackComTrader computes its own built-ins in the browser (never calls that endpoint)'],
    [/^OBS-V6$/, 'Hyperliquid socket protocol — data layer outside this task (chart-data.js live stream, exercised by the live browser steps)'],
    [/^REG-V([5-9]|1[0-4])$/, 'regime-strip formulas (reference regime registry; BackComTrader ships its own regime set)'],
  ];
  for (const v of V) {
    const x = v.input, e = v.expected;
    const sk = SKIP.find(([re]) => re.test(v.id)); if (sk) { skip(v, sk[1]); continue; }
    try {
      switch (v.id) {
        case 'V-AL-FMT-1': case 'V-AL-FMT-2': case 'V-AL-FMT-3': case 'V-AL-FMT-4': case 'V-AL-FMT-5': case 'V-AL-FMT-6': case 'V-AL-FMT-7': { const g = X.fmtAlertPrice(x.v, x.pane); ok(v, g === e, g); break; }
        case 'V-SYNC-CODEHASH-1': case 'V-SYNC-CODEHASH-2': ok(v, X.stratCodeHash(x.code) === e, X.stratCodeHash(x.code)); break;
        case 'QSTRAT-V1': case 'QSTRAT-V2': { // #strat= intake: base64 + URI-decoded source; malformed escapes throw URIError and boot continues
          let code = null, err = null; try { code = X.codeFromHash(x.hash); } catch (er) { err = er.name; }
          ok(v, v.id === 'QSTRAT-V1' ? code === e.code && X.codeFromHash(X.codeToHash(code)) === code : err === e.throws, code || err); break;
        }
        case 'QSTRAT-V3': { const g = x.codes.map(X.stratCodeHash); ok(v, same(g, e.hashes), g); break; }
        case 'QSTRAT-V4': {
          const store = {}; let order = [];
          for (let k = 0; k <= 24; k++) order = X.lruPut(store, order, 'code' + k, 24).order;
          const count = Object.keys(store).length, first = order[0], evicted = X.stratCodeHash('code0');
          order = X.lruPut(store, order, 'code1', 24).order; const last = order[order.length - 1];
          const g = { countAfter25: count, evicted: store[evicted] ? null : evicted, firstKeyAfter25: first, lastKeyAfterRePut: last, lastEqualsHashOfCode1: last === X.stratCodeHash('code1'), stratCodeLast: store[last] };
          ok(v, same(g, e), g); break;
        }
        case 'QSTRAT-V5': { const g = X.codeAdopt(x.src); ok(v, same(g, e.stored), g); break; }
        case 'QSTRAT-V6': { const g = X.stratParseParams(x.code); ok(v, same(g, e.params), g); break; }
        case 'QSTRAT-V7': { const g = X.stratInjectParams(x.code, x.ov); ok(v, g === e.code, g); break; }
        case 'STRAT-V1': { const g = X.stratSplitLines(x.pts, x.barSpacing); ok(v, same(g, e.segments), g); break; }
        case 'STRAT-V2': { const g = X.stratFillSegs(x.top, x.bot, x.barSpacing); ok(v, same(g, e.segments), g); break; }
        case 'STRAT-V3': case 'STRAT-V4': case 'STRAT-V5': { const g = X.stratSignalView(x.resp, x.st); ok(v, same(g, e), g); break; }
        case 'STRAT-V6': {
          const fmt = x.pnl.map(X.stratPnlFmt);
          const labels = [X.stratExitLabel({ side: 1, pnl: x.pnl[0] }), X.stratExitLabel({ side: 1, pnl: x.pnl[1], partial: true }), X.stratExitLabel({ side: -1, pnl: x.pnl[2] })];
          ok(v, same(fmt, e.fmt) && same(labels, e.labels), { fmt, labels }); break;
        }
        case 'STRAT-V7': { const g = x.cases.map((c) => X.stratText(c.pos, c.lastClose)); ok(v, same(g, e.text), g); break; }
        case 'STRAT-V8': { const g = x.tfs.map((tf) => C.tfVisible(x.tfVis, tf)); ok(v, same(g, e.visible) && C.tfVisible(null, '5m') === e.nullCfg, g); break; }
        case 'CODE-V1': { const g = { code: X.codeStripFence(x.text), plain: X.codeStripFence('x = 1') }; ok(v, same(g, e), g); break; }
        case 'CODE-V2': { const g = x.values.map(X.codeNum); ok(v, same(g, e.out), g); break; }
        case 'CODE-V3': { const g = { line: X.codeErrLine(x.error), text: X.codeErrText(x.error, 'vi'), noStack: X.codeErrText({ message: 'boom' }, 'vi') }; ok(v, same(g, e), g); break; }
        case 'CODE-V4': {
          const resp = deN(x.resp); const s = X.codeRunSummary(resp);
          const t = X.codeSummaryText(s, { lines: 'Vẽ {n} đường', pane: 'khung', draws: 'hình vẽ', trades: 'lệnh' });
          ok(v, same(s, e.summary) && t === e.text, { s, t }); break;
        }
        case 'CODE-V5': {
          const P = X.makePine(); const a = x.arr, b = x.arrB;
          const g = { sum: P.sum(a, x.n), sma: P.sma(a, x.n), wma: P.wma(a, x.n), stdevB8: P.stdev(b, 8), highest: P.highest(a, x.n), lowest: P.lowest(a, x.n), smaShort: P.sma([1, 2], 4), smaWithNaN: P.sma([1, NaN, 3, 4], 4) };
          ok(v, same(g, deN(e)), g); break;
        }
        case 'CODE-V6': {
          const P = X.makePine(); const arr = []; const em = [], rm = [];
          for (const p of x.pushes) { arr.push(N(p)); em.push(P.ema(arr, x.n)); rm.push(P.rma(arr, x.n)); }
          ok(v, same(em, deN(e.ema)) && same(rm.map((y) => (Number.isNaN(y) ? y : Math.round(y * 1e6) / 1e6)), deN(e.rma)), { em, rm }); break;
        }
        case 'CODE-V7': { const P = X.makePine(); const g = { off0: P.linreg(x.arr, x.n, 0), off1: P.linreg(x.arr, x.n, 1) }; ok(v, same(g, e), g); break; }
        case 'CODE-V8': {
          const P = X.makePine(); const a = x.a, b = x.b;
          const g = { at0: P.at(a, 0), at2: P.at(a, 2), atOut: P.at(a, 5), change1: P.change(a, 1), change2: P.change(a, 2), crossover: P.crossover(a, b), crossunder: P.crossunder(b, a), crossoverTouch: P.crossover([3, 5], [3, 3]), nzNaN: P.nz(NaN), nzNaN7: P.nz(NaN, 7), avg: P.avg(1, 3, 5) };
          ok(v, same(g, deN(e)), g); break;
        }
        case 'CODE-V9': {
          const P1 = X.makePine(), P2 = X.makePine(); const a = []; const ph = [], pl = [];
          for (const s of x.series) { a.push(s); ph.push(P1.pivothigh(a, 2, 2)); pl.push(P2.pivotlow(a, 1, 1)); }
          ok(v, same(ph, deN(e.pivothigh)) && same(pl, deN(e.pivotlow)), { ph, pl }); break;
        }
        case 'CODE-V10': {
          const r = X.runProgram(x.program, x.bars, { IND: I });
          const plots = {}; for (const k of Object.keys(r.manual)) plots[k] = r.manual[k].map((p) => (p.value == null ? NaN : Math.round(p.value * 1e6) / 1e6));
          ok(v, same(plots, deN(e.plots)) && same(r.drawings, e.drawings), { plots, drawings: r.drawings }); break;
        }
        case 'CODE-V11': { const g = X.codeMarks(x.shapes, x.barsTimes); ok(v, same(g, e.markers), g); break; }
        case 'CODE-V12': {
          const g = { ext: X.codeLineExt(x.line, x.W), extRight: X.codeLineExt({ x1: 0, y1: 0, x2: 50, y2: 25, extend: 'right' }, 100), dashDashed2: X.codeDash('dashed', 2), dashDotted1: X.codeDash('dotted', 1), solid: X.codeDash('solid', 1) };
          ok(v, same(g, e), g); break; // extRight: the vector records only the output; input inferred as (0,0)-(50,25), width 100
        }
        case 'CODE-V13': { let l = []; for (let k = 0; k <= 13; k++) l = X.codeRecentAdd(l, 'h' + k, 12); l = X.codeRecentAdd(l, 'h5', 12); ok(v, same(l, e.list), l); break; }
        case 'CODE-V14': {
          const P = X.makePine(); const per = [];
          x.values.forEach((val, k) => { P._push({ time: k, open: val, high: val, low: val, close: val, volume: 0 }); per.push([P.sma(val * 2, 2), P.sma(val, 3)]); });
          ok(v, same(per, deN(e.perBar)), per); break;
        }
        case 'CODE-V15': {
          const P = X.makePine(); x.bars.forEach((b) => P._push(b));
          const g = { tr: P.tr.slice(), hl2: P.hl2.slice(), hlc3: P.hlc3.slice(), ohlc4: P.ohlc4.slice(), bar_index: P.bar_index };
          ok(v, same(g, e), g); break;
        }
        case 'MTF-V1': { const g = x.triples.map((t) => X.mtfConfluence(t)); ok(v, g.every((r, k) => r.k === e[k].k && r.rule === RULE_OF[e[k].l]), g); break; }
        case 'MTF-V2': { const g = x.triples.map((t) => ({ zone: X.mtfZone(t), rotateDeg: 36 * (X.mtfZone(t) - 2) })); ok(v, g.every((r, k) => r.zone === e[k].zone && r.rotateDeg === e[k].rotateDeg), g); break; }
        case 'OBS-V1': {
          const codes = [x.rh, x.rf, x.rd]; const r = X.mtfConfluence(codes);
          const chips = ['1H', '4H', '1D'].map((l, k) => X.mtfChip(l, codes[k])); const needle = `rotate(${36 * (X.mtfZone(codes) - 2)} 100 100)`;
          ok(v, r.rule === RULE_OF[e.label] && same(chips, e.chips) && needle === e.needle, { r, chips, needle }); break;
        }
        case 'OBS-V2': { const codes = x.chips.map((c) => ({ '↑': 1, '↓': -1, '~': 2, '—': 0 }[c.slice(-1)])); const r = X.mtfConfluence(codes); ok(v, r.rule === RULE_OF[e.label], r); break; }
        case 'OBS-V3': { const g = x.canvasHeight.map(X.shotHeaderH); ok(v, same(g, e), g); break; }
        case 'OBS-V4': { const g = x.map(X.shotName); ok(v, same(g, e), g); break; }
        case 'OVL-V1': { const g = x.cases.map(([t, tf]) => X.ovBucket(t, tf)); ok(v, same(g, e.map((r) => r.bucket)), g); break; }
        case 'OVL-V3': { const g = X.cvdCandles(x.rows, x.tf, x.priceBarTimes); ok(v, same(g, e), g); break; }
        case 'OVL-V4': { const g = X.deltaFlow(x.rows, x.tf, x.barTimes); ok(v, same(g, e), g); break; }
        case 'REG-V1': {
          const r = I.computeDivergence(x.osc, x.highs, x.lows, x.look, x.mode);
          const g = { pivots: r.pivots, count: r.count, lines: r.lines.map((l) => ({ color: l.color, lineWidth: l.lineWidth, dash: l.dash, nSeg: l.pts.length - 1 })), marks: r.marks };
          ok(v, same(g, e), g); break;
        }
        case 'REG-V2': {
          const b = I.computeDivergence(x.osc, x.highs, x.lows, x.look, 'both'), r = I.computeDivergence(x.osc, x.highs, x.lows, x.look, 'regular');
          const g = { both: { count: b.count, marks: b.marks.map((m) => ({ idx: m.idx, text: m.text })) }, regularOnly: { count: r.count } };
          ok(v, same(g, e), g); break;
        }
        case 'REG-V15': { const g = x.syms.map((s) => ({ sym: s, ccys: X.econCcys(s) })); ok(v, same(g, e), g); break; }
        case 'REG-V16': { const g = X.econGroups(x.events, x.barTimes, C.tfSecs(x.tf), x.sym).map((q) => ({ l: q.l, ccy: q.ccy, titles: q.titles })); ok(v, same(g, e), g); break; }
        case 'REG-V3': { const b = x.bars.map((q) => ({ open: q.o, high: q.h, low: q.l, close: q.c, volume: q.v })); const r = I.vpBin(b, 0, b.length - 1, x.rows); const g = { min: r.min, max: r.max, rowH: r.rowH, sums: r.sums, up: r.up, poc: r.poc, vaLo: r.vaLo, vaHi: r.vaHi, pocPrice: r.pocPrice, vah: r.vah, val: r.val }; ok(v, same(g, e), g); break; }
        case 'REG-V4': { const b = [0, 1].map(() => ({ open: 5, high: 5, low: 5, close: 5, volume: 10 })); const r = I.vpBin(b, 0, 1, x.rows); const g = { min: r.min, max: r.max, sums: r.sums, poc: r.poc, vaLo: r.vaLo, vaHi: r.vaHi }; ok(v, same(g, e), g); break; }
        case 'SMC-V1': case 'SMC-V2': case 'SMC-V3': {
          let bars;
          if (v.id === 'SMC-V3') { // synth(400, 12345) exactly as the ledger fixture generator describes
            let sd = 12345; const rnd = () => { sd = (Math.imul(1664525, sd) + 1013904223) >>> 0; return sd / 4294967296; }; const r4 = (q) => Math.round(q * 1e4) / 1e4;
            bars = []; let px = 100;
            for (let i = 0; i < 400; i++) { const dr = i < 150 ? 0.25 : i < 250 ? 0 : -0.25; const o = px; const c = r4(px + dr + (rnd() - 0.5) * 1.2); const h = r4(Math.max(o, c) + rnd() * 0.6); const l = r4(Math.min(o, c) - rnd() * 0.6); const vol = Math.round(1000 + rnd() * 1000 + (i % 37 === 0 ? 3000 : 0)); bars.push({ time: 1767225600 + i * 3600, open: o, high: h, low: l, close: c, volume: vol }); px = c; }
          } else bars = V.find((q) => q.id === 'SMC-V1').input.bars.map((q, i) => ({ time: i, open: q.o, high: q.h, low: q.l, close: q.c }));
          const r = I.smcCompute(bars, v.input.params);
          const z = (a, extra) => a.map((q) => Object.assign({ i: q.i1, endI: q.i2, top: q.top, bottom: q.bottom, bull: q.bull }, extra ? { active: q.active } : {}));
          let g, want = e;
          if (v.id === 'SMC-V1') g = { swings: r.swings.map((q) => ({ i: q.i, price: q.price, label: q.label })), struct: r.struct.map((q) => ({ fromI: q.i1, breakI: q.i2, price: q.price, bull: q.bull, choch: q.choch })), ob: z(r.ob, 1), fvg: z(r.fvg, 1), ifvg: z(r.ifvg, 1), liq: r.liq, pdz: r.pdz.map((q) => ({ i: q.i1, top: q.top, bottom: q.bottom, prem: q.prem })) };
          else if (v.id === 'SMC-V2') { g = { fvg: z(r.fvg), ifvg: z(r.ifvg), ob: r.ob.map((q) => ({ i: q.i1, top: q.top, bottom: q.bottom, bull: q.bull })), pdz: r.pdz.map((q) => ({ top: q.top, bottom: q.bottom, prem: q.prem })) }; }
          else g = { swings: r.swings.length, bos: r.struct.filter((q) => !q.choch).length, choch: r.struct.filter((q) => q.choch).length, liq: r.liq.length, zonesShown: { fvg: r.fvg.length, ifvg: r.ifvg.length, ob: r.ob.length }, pdz: r.pdz.length / 2 };
          ok(v, same(g, want), g); break;
        }
        default: skip(v, 'no BackComTrader counterpart');
      }
    } catch (er) { out.push({ id: v.id, pass: false, got: 'threw: ' + er.message }); }
  }
  return out;
}
module.exports = { runAuthVectors };
