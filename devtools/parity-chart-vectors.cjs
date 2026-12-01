// Ledger test-vector checks for the BackCom chart (docs/research/rea/turtle-apps/test-vectors.json).
// `runVectors` is self-contained (no closures) so parity-chart.cjs can also run it inside the page against
// window.BCChartCore / window.BCIndicators — the exact code the browser ships.
function runVectors(C, I, V, fixtures) {
  const res = [];
  const r6 = (x) => (x == null ? x : Math.round(x * 1e6) / 1e6);
  const close = (a, b, tol) => a != null && b != null && Math.abs(a - b) <= (tol == null ? 1e-5 * Math.max(1, Math.abs(b)) : tol);
  const firstNN = (arr) => { for (let i = 0; i < arr.length; i++) if (arr[i] != null) return i; return -1; };
  const lastN = (arr, n) => arr.slice(-n);
  const eqArr = (a, b) => a.length === b.length && a.every((x, i) => close(x, b[i]));
  const ok = (v, pass, got) => res.push({ feature: v.feature, ledger: v.ledger, inputs: v.inputs, pass: !!pass, got: pass ? undefined : got, expected: pass ? undefined : v.expected });
  for (const v of V) {
    const x = v.inputs, e = v.expected;
    const bars = x.fixture ? fixtures[x.fixture].bars : null;
    const p = x.params || {};
    try {
      switch (v.feature) {
        case 'tf.minutes': ok(v, C.tfMins(x.tf) === e.minutes && C.tfSecs(x.tf) === e.seconds, [C.tfMins(x.tf), C.tfSecs(x.tf)]); break;
        case 'tf.calcBase': case 'tf.baseMap': { const g = C.calcBase(x.tf); ok(v, g.base === e.base && g.mult === e.mult, g); break; }
        case 'tf.gate': ok(v, C.tfAllowed(x.tf, x.kind) === e.allowed, C.tfAllowed(x.tf, x.kind)); break;
        case 'indicator.tfVisibility': ok(v, C.tfVisible(x.tfVis, x.tf) === e.visible, C.tfVisible(x.tfVis, x.tf)); break;
        case 'format.pricePrecision': { const d = C.pricePrecision(x.value, x.src, x.cross); const h = C.fmtHud(x.value, x.src); ok(v, d === e.decimals && h === e.hud, { d, h }); break; }
        case 'format.volume': ok(v, C.fmtVol(x.value) === e.text, C.fmtVol(x.value)); break;
        case 'format.duration': ok(v, C.fmtDur(x.seconds) === e.text, C.fmtDur(x.seconds)); break;
        case 'format.countdown': ok(v, C.fmtCountdown(x.seconds) === e.text, C.fmtCountdown(x.seconds)); break;
        case 'countdown.remaining': { const s = C.countdownRemaining(x.tf, x.nowSec); ok(v, s === e.seconds && C.fmtCountdown(s) === e.text, [s, C.fmtCountdown(s)]); break; }
        case 'data.aggregate': { const g = C.aggregate(x.bars, x.tf); ok(v, g.length === e.bars.length && g.every((b, i) => ['time', 'open', 'high', 'low', 'close', 'volume'].every((k) => close(b[k], e.bars[i][k], 1e-9))), g); break; }
        case 'indicator.sma': { const a = I.sma(I.src(bars, p.source), p.period); ok(v, firstNN(a) === e.firstNonNullIndex && eqArr(lastN(a, 3), e.last3), [firstNN(a), lastN(a, 3).map(r6)]); break; }
        case 'indicator.ema': { const a = I.ema(I.src(bars, p.source), p.period); ok(v, firstNN(a) === e.firstNonNullIndex && eqArr(lastN(a, 3), e.last3), [firstNN(a), lastN(a, 3).map(r6)]); break; }
        case 'indicator.wma': { const a = I.wma(I.src(bars, 'close'), p.period); ok(v, firstNN(a) === e.firstNonNullIndex && eqArr(lastN(a, 3), e.last3), [firstNN(a), lastN(a, 3).map(r6)]); break; }
        case 'indicator.hma': { const a = I.hma(I.src(bars, 'close'), p.period); ok(v, firstNN(a) === e.firstNonNullIndex && eqArr(lastN(a, 3), e.last3), [firstNN(a), lastN(a, 3).map(r6)]); break; }
        case 'indicator.rma': { const a = I.rma(I.src(bars, 'close'), p.period); ok(v, firstNN(a) === e.firstNonNullIndex && eqArr(lastN(a, 3), e.last3), [firstNN(a), lastN(a, 3).map(r6)]); break; }
        case 'indicator.rsi': { const r = I.rsiCalc(I.src(bars, 'close'), p.period); const em = I.ema(r, p.emaLen), wm = I.wma(r, p.wmaLen); ok(v, firstNN(r) === e.firstNonNullIndex && eqArr(lastN(r, 3), e.rsiLast3) && close(em[em.length - 1], e.emaOnRsiLast) && close(wm[wm.length - 1], e.wmaOnRsiLast), [firstNN(r), lastN(r, 3).map(r6), r6(em[em.length - 1]), r6(wm[wm.length - 1])]); break; }
        case 'indicator.macd': { const m = I.macdCalc(I.src(bars, 'close'), p.fast, p.slow, p.signal); const L = m.macd.length - 1; ok(v, firstNN(m.macd) === e.firstNonNullIndex && firstNN(m.sig) === e.firstSignalIndex && close(m.macd[L], e.macdLast) && close(m.sig[L], e.signalLast) && close(m.hist[L], e.histLast), [firstNN(m.macd), firstNN(m.sig), r6(m.macd[L]), r6(m.sig[L]), r6(m.hist[L])]); break; }
        case 'indicator.bb': { const d = I.BY_ID.BB.calc(bars, Object.assign(I.defaults('BB'), { length: p.period, mult: p.stddev })); const L = bars.length - 1; ok(v, firstNN(d.basis) === e.firstNonNullIndex && close(d.basis[L], e.middleLast) && close(d.upper[L], e.upperLast) && close(d.lower[L], e.lowerLast), [firstNN(d.basis), r6(d.basis[L]), r6(d.upper[L]), r6(d.lower[L])]); break; }
        case 'indicator.atr': { const a = I.atrCalc(bars, p.period); ok(v, firstNN(a) === e.firstNonNullIndex && eqArr(lastN(a, 3), e.last3), [firstNN(a), lastN(a, 3).map(r6)]); break; }
        case 'indicator.stoch': { const s = I.stochCalc(bars, p.period, p.smoothK, p.smoothD); const L = bars.length - 1; ok(v, firstNN(s.k) === e.firstNonNullIndex && close(s.k[L], e.kLast) && close(s.d[L], e.dLast), [firstNN(s.k), r6(s.k[L]), r6(s.d[L])]); break; }
        case 'indicator.cci': { const a = I.cciCalc(bars, p.period); ok(v, firstNN(a) === e.firstNonNullIndex && eqArr(lastN(a, 3), e.last3), [firstNN(a), lastN(a, 3).map(r6)]); break; }
        case 'indicator.willr': { const a = I.willrCalc(bars, p.period); ok(v, firstNN(a) === e.firstNonNullIndex && eqArr(lastN(a, 3), e.last3), [firstNN(a), lastN(a, 3).map(r6)]); break; }
        case 'indicator.mfi': { const a = I.mfiCalc(bars, p.period); ok(v, firstNN(a) === e.firstNonNullIndex && eqArr(lastN(a, 3), e.last3), [firstNN(a), lastN(a, 3).map(r6)]); break; }
        case 'indicator.obv': { const a = I.obvCalc(bars); ok(v, firstNN(a) === e.firstNonNullIndex && eqArr(lastN(a, 3), e.last3), [firstNN(a), lastN(a, 3)]); break; }
        case 'indicator.vwap': { const a = I.vwapCalc(bars, p.anchor, 'hlc3'); ok(v, firstNN(a) === e.firstNonNullIndex && eqArr(lastN(a, 3), e.last3), [firstNN(a), lastN(a, 3).map(r6)]); break; }
        case 'indicator.donchian': { const d = I.donchianCalc(bars, p.period); const L = bars.length - 1; ok(v, firstNN(d.upper) === e.firstNonNullIndex && close(d.upper[L], e.upperLast) && close(d.lower[L], e.lowerLast) && close(d.middle[L], e.middleLast), [firstNN(d.upper), d.upper[L], d.lower[L], d.middle[L]]); break; }
        case 'indicator.supertrend': { const s = I.supertrendCalc(bars, p.period, p.mult); const L = bars.length - 1; ok(v, firstNN(s.line) === e.firstNonNullIndex && close(s.line[L], e.lineLast) && s.dir[L] === e.dirLast, [firstNN(s.line), r6(s.line[L]), s.dir[L]]); break; }
        case 'indicator.psar': { const s = I.psarCalc(bars, p.step, p.max); const L = bars.length - 1; ok(v, firstNN(s.sar) === e.firstNonNullIndex && close(s.sar[L], e.sarLast) && s.dir[L] === e.dirLast, [firstNN(s.sar), r6(s.sar[L]), s.dir[L]]); break; }
        case 'indicator.roc': { const d = I.BY_ID.ROC.calc(bars, { length: p.period, source: 'close' }); ok(v, firstNN(d.roc) === e.firstNonNullIndex && close(d.roc[d.roc.length - 1], e.last), [firstNN(d.roc), r6(d.roc[d.roc.length - 1])]); break; }
        case 'indicator.momentum': { const d = I.BY_ID.MOM.calc(bars, { length: p.period, source: 'close' }); ok(v, firstNN(d.mom) === e.firstNonNullIndex && close(d.mom[d.mom.length - 1], e.last), [firstNN(d.mom), r6(d.mom[d.mom.length - 1])]); break; }
        case 'indicator.ao': { const d = I.BY_ID.AO.calc(bars, { fast: p.fast, slow: p.slow }); ok(v, firstNN(d.ao) === e.firstNonNullIndex && close(d.ao[d.ao.length - 1], e.last), [firstNN(d.ao), r6(d.ao[d.ao.length - 1])]); break; }
        case 'indicator.keltner': { const k = I.keltnerCalc(bars, p.period, p.atrPeriod, p.mult); const L = bars.length - 1; ok(v, firstNN(k.middle) === e.firstNonNullIndex && close(k.middle[L], e.middleLast) && close(k.upper[L], e.upperLast) && close(k.lower[L], e.lowerLast), [firstNN(k.middle), r6(k.middle[L]), r6(k.upper[L]), r6(k.lower[L])]); break; }
        case 'chart.heikinAshi': { const h = I.heikinAshi(bars).slice(0, x.first); ok(v, h.every((b, i) => ['time', 'open', 'high', 'low', 'close'].every((k) => close(b[k], e.bars[i][k]))), h); break; }
        case 'watchlist.pctChange': { const g = C.pctChange(x.price, x.baseline); ok(v, g.pct === e.pct && g.text === e.text && g.cls === e.cls, g); break; }
        case 'tf.favorites.toggle': { const g = C.favToggle(x.favs, x.toggle); ok(v, JSON.stringify(g) === JSON.stringify(e.favs), g); break; }
        case 'tf.custom.add': { const g = C.customTfAdd(x.input, [], ['1h']); const pass = g.accepted === e.accepted && (!e.accepted || (g.favs.includes(g.tf) && (e.note && /built-in/.test(e.note) ? !g.customTfs.includes(g.tf) : g.customTfs.includes(g.tf)))); ok(v, pass, g); break; }
        case 'drawing.fibLevels': ok(v, JSON.stringify(C.FIB_LEVELS) === JSON.stringify(e.levels), C.FIB_LEVELS); break;
        case 'drawing.fibExtLevels': ok(v, JSON.stringify(C.FIB_EXT_LEVELS) === JSON.stringify(e.levels), C.FIB_EXT_LEVELS); break;
        case 'drawing.harmonicLegValid': ok(v, C.harmonicLegValid(x.ratio, x.tolerance || 0.03) === e.valid, C.harmonicLegValid(x.ratio, x.tolerance || 0.03)); break;
        case 'measure.tool': { const g = C.measure(x.from, x.to); ok(v, close(g.dPrice, e.dPrice) && close(g.pct, e.pct) && g.decimals === e.decimals && g.duration === e.duration, g); break; }
        case 'url.deepLink': { const g = C.parseDeepLink(x.query); const pass = g.sym === e.activeCell.sym && (!e.activeCell.tf || g.tf === e.activeCell.tf) && (!e.display || g.display === e.display); ok(v, pass, g); break; }
        case 'url.watchlistShare': {
          const lists = x.lists || [{ name: 'Watchlist 1', syms: x.activeList }];
          const g = C.applyWatchlistShare(x.query, lists, 0);
          const pass = e.lists ? JSON.stringify(g.lists) === JSON.stringify(e.lists) && g.activeIndex === e.activeIndex : JSON.stringify(g.lists[g.activeIndex].syms) === JSON.stringify(e.activeList);
          ok(v, pass, g); break;
        }
        case 'symbol.normalize': { const g = C.normalizeSymbol(x.input); ok(v, g.sym === e.sym && (!e.display || g.display === e.display), g); break; }
        case 'symbol.classify': ok(v, C.classifySymbol(x.sym) === e.source, C.classifySymbol(x.sym)); break;
        case 'search.filter': { const g = C.searchFilter(x.universe || [], x.query, x.category || 'all', x.source || 'all').map((o) => o.sym); ok(v, e.syms ? JSON.stringify(g) === JSON.stringify(e.syms) : g.length === 0, g); break; }
        default: res.push({ feature: v.feature, ledger: v.ledger, skipped: true, reason: 'reader-hub vector (T7 scope)' });
      }
    } catch (err) { ok(v, false, String(err && err.stack || err)); }
  }
  return res;
}
module.exports = { runVectors };
