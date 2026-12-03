/*! BackComTrader chart hub — Quant tab (in-browser strategy backtester).
 * Behaviour rebuilt from our own obligation ledger (research ledger HUB-training-quant-more,
 * HUB-training-quant-more-39…61, 78–86). Runs 100% in the browser: strategy code never leaves the device.
 * Data: public keyless Binance / Hyperliquid klines via window.BCChartData; Binance futures funding history (CORS open).
 * Strategy contract is shared with the chart's code runner (onInit(ctx) / onBar(bar, ctx), ctx.params, ctx.ta,
 * buy_market(size, sl, tp) …) so "Apply to Chart" runs the same file there.
 * Part 1 (BCQuantCore) is pure logic, UMD-exported for devtools/parity-hub-training-quant.cjs.
 */
(function (root) {
  'use strict';

  // =====================================================================================
  // Part 1 — pure core
  // =====================================================================================
  const CORE = (function () {
    const TFS = ['5m', '15m', '30m', '1h', '2h', '4h', '6h', '8h', '12h', '1d', '1w', '1M'];
    const TF_MIN = { '5m': 5, '15m': 15, '30m': 30, '1h': 60, '2h': 120, '4h': 240, '6h': 360, '8h': 480, '12h': 720, '1d': 1440, '1w': 10080, '1M': 43200 };
    const BARS_PER_YEAR = { '5m': 105120, '15m': 35040, '30m': 17520, '1h': 8760, '2h': 4380, '4h': 2190, '6h': 1460, '8h': 1095, '12h': 730, '1d': 365, '1w': 52, '1M': 12 };
    const DEFAULTS = { tf: '1h', from: '2024-01-01', to: '2024-12-31', initialCash: 10000, slippagePct: 0.05, feePct: 0.02, fundingMode: 'hist', fundingPct: 0.01, riskPct: 1 };
    const PENDING_TTL = 5, MAX_LEVERAGE = 50, HISTORY_BUDGET = 5 * 1024 * 1024;
    const fundingInterval = (tf) => Math.max(1, Math.round(480 / TF_MIN[tf]));
    function uiToEngine(ui) {
      return { slippageBps: +(ui.slippagePct * 100).toFixed(6), feeBps: +(ui.feePct * 100).toFixed(6), fundingRate: ui.fundingMode === 'none' ? 0 : +(ui.fundingPct * 100 / 10000).toFixed(10), fundingInterval: fundingInterval(ui.tf), barsPerYear: BARS_PER_YEAR[ui.tf], riskPct: ui.riskPct / 100 };
    }
    const ROUNDTRIP_PRESET = { fee: '0.005', slippage: '0', funding: '0', fundingMode: 'none' };
    const ymd = (d) => d.toISOString().slice(0, 10);
    function rangePreset(kind, to, firstYear) {
      const d = new Date(to + 'T00:00:00Z'); const back = (y) => { const x = new Date(d); x.setUTCFullYear(x.getUTCFullYear() - y); return ymd(x); };
      switch (kind) { case 'ytd': return [d.getUTCFullYear() + '-01-01', to]; case '1y': return [back(1), to]; case '2y': return [back(2), to]; case '3y': return [back(3), to]; case '5y': return [back(5), to]; case 'max': return [firstYear + '-01-01', to]; default: return null; }
    }
    const encodeStrat = (code) => '#strat=' + encodeURIComponent((typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(String(code)))) : Buffer.from(String(code), 'utf8').toString('base64')));
    const decodeStrat = (frag) => { const m = String(frag).match(/^#strat=(.+)$/); if (!m) return null; const b = decodeURIComponent(m[1]); return typeof atob === 'function' ? decodeURIComponent(escape(atob(b))) : Buffer.from(b, 'base64').toString('utf8'); };
    function riskSize(equity, riskFrac, entry, sl, maxLev = MAX_LEVERAGE) {
      if (sl == null || !isFinite(sl) || !(entry > 0) || entry === sl || !(riskFrac > 0)) return 0;
      return Math.min(equity * riskFrac / Math.abs(entry - sl), maxLev * equity / entry);
    }
    function compile(code, extra) {
      const names = ['pine', 'barstate', 'na'];
      const fns = new Function(...names, String(code) + '\n;return { onInit: typeof onInit === "function" ? onInit : null, onBar: typeof onBar === "function" ? onBar : null, evaluateBatch: typeof evaluateBatch === "function" ? evaluateBatch : null };')((extra && extra.pine) || {}, (extra && extra.barstate) || {}, NaN);
      return fns;
    }
    function precheck(code, lang) {
      try { const f = compile(code); if (!f.onBar && !f.evaluateBatch) return { ok: false, msg: lang === 'en' ? 'Missing onBar(bar, ctx)' : 'Thiếu hàm onBar(bar, ctx)', line: null }; return { ok: true, fns: f }; }
      catch (e) { const m = String(e.stack || '').match(/(?:<anonymous>|Function):(\d+):\d+/); return { ok: false, msg: e.message, line: m ? Math.max(1, +m[1] - 2) : null }; }
    }

    // ---------------- engine ----------------
    // opts: { bars, code | fns, cfg:{ initialCash, slippageBps, feeBps, fundingRate, fundingInterval, fundingSeries:[[sec,rate]], riskPct, fillModel, pendingTTL, maxLeverage },
    //         IND, makeTa(bars, IND, iRef), makePine(), baseBars: { [barTime]: bar[] }, params, debug }
    function run(opts) {
      const bars = opts.bars; const n = bars.length; const cfg = Object.assign({ initialCash: 10000, slippageBps: 0, feeBps: 0, fundingRate: 0, fundingInterval: 8, riskPct: 0.01, fillModel: 'open-distance', pendingTTL: PENDING_TTL, maxLeverage: MAX_LEVERAGE }, opts.cfg || {});
      const slip = cfg.slippageBps / 10000, feeR = cfg.feeBps / 10000;
      const iRef = { i: -1 }; const pine = opts.makePine ? opts.makePine() : null;
      const barstate = { get islast() { return iRef.i === n - 1; }, get isfirst() { return iRef.i === 0; } };
      const fns = opts.fns || compile(opts.code, { pine, barstate });
      let cash = cfg.initialCash, pos = null, queued = null; const pendings = []; const trades = []; const equity = new Array(n); const logs = []; const plots = {}; const watch = {}; const marks = [];
      let fundingTotal = 0, feesTotal = 0, ambiguous = 0; let fi = 0; const fs = (cfg.fundingSeries || []).slice().sort((a, b) => a[0] - b[0]);
      const openPnl = (px) => (pos ? pos.side * (px - pos.entry) * pos.size : 0);
      const eqNow = (px) => cash + openPnl(px);
      function openPos(side, price, size, sl, tp, i, kind) {
        if (!(size > 0)) return;
        const fee = Math.abs(size * price) * feeR; cash -= fee; feesTotal += fee;
        pos = { side, entry: price, size, sl: sl != null && isFinite(sl) ? +sl : null, tp: tp != null && isFinite(tp) ? +tp : null, openIdx: i, openTime: bars[i].time, entryFee: fee, risk0: null, mae: 0, mfe: 0, kind };
        if (pos.sl != null) pos.risk0 = Math.abs(price - pos.sl) * size;
        marks.push({ i, side, kind: 'entry', price });
      }
      function closePos(price, reason, i, frac = 1) {
        if (!pos) return; const sz = pos.size * frac; const pnl = pos.side * (price - pos.entry) * sz; const fee = Math.abs(sz * price) * feeR; const efee = pos.entryFee * frac;
        cash += pnl - fee; feesTotal += fee;
        const r = pos.risk0 ? pnl / (pos.risk0 * frac) : null;
        trades.push({ openTime: pos.openTime, closeTime: bars[i].time, openIdx: pos.openIdx, closeIdx: i, side: pos.side, size: sz, entry: pos.entry, exit: price, pnl, fee: efee + fee, netPnl: pnl - efee - fee, r, holdBars: i - pos.openIdx, reason, barrier: reason === 'tp' ? 'tp' : reason === 'sl' || reason === 'sl_gap' ? 'sl' : 'timeout', maeR: pos.risk0 ? pos.mae * sz / (pos.risk0 * frac) : null, mfeR: pos.risk0 ? pos.mfe * sz / (pos.risk0 * frac) : null, partial: frac < 1 || undefined });
        marks.push({ i, side: pos.side, kind: 'exit', price, reason });
        if (frac >= 1) pos = null; else { pos.size -= sz; pos.entryFee -= efee; if (pos.risk0) pos.risk0 *= (1 - frac); }
      }
      const sizeFor = (size, sl, entry) => (size > 0 ? +size : sl != null ? riskSize(eqNow(entry), cfg.riskPct, entry, sl, cfg.maxLeverage) : Math.min(eqNow(entry), cfg.maxLeverage * eqNow(entry)) / entry);
      const ctx = {
        params: Object.assign({}, opts.params0 || {}), state: {},
        buy_market(size, sl, tp) { queued = { side: 1, size, sl, tp }; }, sell_market(size, sl, tp) { queued = { side: -1, size, sl, tp }; },
        buy_limit(price, size, sl, tp) { pendings.push({ side: 1, type: 'limit', price: +price, size, sl, tp, placed: iRef.i }); }, sell_limit(price, size, sl, tp) { pendings.push({ side: -1, type: 'limit', price: +price, size, sl, tp, placed: iRef.i }); },
        buy_stop(price, size, sl, tp) { pendings.push({ side: 1, type: 'stop', price: +price, size, sl, tp, placed: iRef.i }); }, sell_stop(price, size, sl, tp) { pendings.push({ side: -1, type: 'stop', price: +price, size, sl, tp, placed: iRef.i }); },
        close_all() { if (pos) ctx._close = { frac: 1 }; queued = null; }, close_partial(frac) { if (pos) ctx._close = { frac: Math.max(0, Math.min(1, +frac || 0)) }; },
        cancel_all() { pendings.length = 0; }, set_sl(p) { if (pos) { pos.sl = +p; if (pos.risk0 == null) pos.risk0 = Math.abs(pos.entry - pos.sl) * pos.size; } }, set_tp(p) { if (pos) pos.tp = +p; },
        risk_size(sl, riskPct, entry) { const e = entry != null ? entry : bars[iRef.i].close; return riskSize(eqNow(bars[iRef.i].close), riskPct != null ? riskPct : cfg.riskPct, e, sl, cfg.maxLeverage); },
        size_fixed_pct(pct, entry) { const e = entry || bars[iRef.i].close; return eqNow(bars[iRef.i].close) * pct / e; },
        position() { return pos ? { side: pos.side, size: pos.size, entry: pos.entry, sl: pos.sl, tp: pos.tp, bars: iRef.i - pos.openIdx } : null; },
        equity() { return eqNow(bars[iRef.i].close); }, cash: () => cash, bar_idx: () => iRef.i, n_bars: () => n,
        hour: () => new Date(bars[iRef.i].time * 1000).getUTCHours(), day_of_week: () => new Date(bars[iRef.i].time * 1000).getUTCDay(),
        funding: () => fundingTotal, log(...a) { if (logs.length < 2000) logs.push({ i: iRef.i, t: bars[iRef.i].time, msg: a.map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' ') }); },
        watch(k, v) { watch[k] = v; }, assert(c, m) { if (!c) throw new Error('assert: ' + (m || 'failed')); },
        plot(name, v, color) { (plots[name] = plots[name] || { color, data: [] }).data.push({ time: bars[iRef.i].time, value: +v }); },
        color: (c) => c, break() {}, fill_band() {},
      };
      ctx.ta = opts.makeTa && opts.IND ? opts.makeTa(bars, opts.IND, iRef) : {};
      if (pine) Object.assign(ctx.ta, { crossover: pine.crossover, crossunder: pine.crossunder, change: pine.change });
      if (fns.onInit) fns.onInit(ctx);
      if (opts.params) for (const [k, v] of Object.entries(opts.params)) if (k in ctx.params && isFinite(+v)) ctx.params[k] = +v;
      const params = Object.assign({}, ctx.params);
      const deadline = opts.deadline || 0;
      for (let i = 0; i < n; i++) {
        iRef.i = i; const b = bars[i];
        // 0. market order queued on the previous bar fills at this bar's open ± slippage
        if (queued) { const q = queued; queued = null; if (pos && pos.side !== q.side) closePos(q.side > 0 ? b.open * (1 + slip) : b.open * (1 - slip), 'flip', i); if (!pos) { const px = q.side > 0 ? b.open * (1 + slip) : b.open * (1 - slip); openPos(q.side, px, sizeFor(q.size, q.sl, px), q.sl, q.tp, i, 'market'); } }
        if (ctx._close) { const c = ctx._close; ctx._close = null; if (pos) closePos(pos.side > 0 ? b.open * (1 - slip) : b.open * (1 + slip), 'signal', i, c.frac); }
        // 1. funding
        if (pos) {
          if (fs.length) { while (fi < fs.length && fs[fi][0] <= b.time) { if (i > 0 && fs[fi][0] > bars[i - 1].time) { const f = -pos.side * pos.size * b.close * fs[fi][1]; cash += f; fundingTotal += f; } fi++; } }
          else if (cfg.fundingRate && i > 0 && i % cfg.fundingInterval === 0) { const f = -pos.side * pos.size * b.close * cfg.fundingRate; cash += f; fundingTotal += f; }
        } else if (fs.length) while (fi < fs.length && fs[fi][0] <= b.time) fi++;
        // 2. pending orders (active from the bar after placement, expire after pendingTTL bars)
        for (let k = pendings.length - 1; k >= 0; k--) {
          const o = pendings[k]; if (i <= o.placed) continue; if (i - o.placed > cfg.pendingTTL) { pendings.splice(k, 1); continue; }
          const long = o.side > 0; let px = null;
          if (o.type === 'limit' && (long ? b.low <= o.price : b.high >= o.price)) px = long ? Math.min(b.open, o.price) : Math.max(b.open, o.price);
          if (o.type === 'stop' && (long ? b.high >= o.price : b.low <= o.price)) px = long ? Math.max(b.open, o.price) * (1 + slip) : Math.min(b.open, o.price) * (1 - slip);
          if (px == null) continue;
          pendings.splice(k, 1); for (let j = pendings.length - 1; j >= 0; j--) if (pendings[j].side !== o.side) { pendings.splice(j, 1); if (j < k) k--; }
          if (pos && pos.side !== o.side) closePos(px, 'flip', i);
          if (!pos) openPos(o.side, px, sizeFor(o.size, o.sl, px), o.sl, o.tp, i, o.type);
        }
        // 3. SL / TP (gap through SL exits at the open)
        if (pos && (pos.sl != null || pos.tp != null)) {
          const L = pos.side > 0; const adv = (px) => (L ? px * (1 - slip) : px * (1 + slip));
          if (pos.sl != null && (L ? b.open <= pos.sl : b.open >= pos.sl) && pos.openIdx < i) closePos(adv(b.open), 'sl_gap', i);
          else {
            const slHit = pos.sl != null && (L ? b.low <= pos.sl : b.high >= pos.sl); const tpHit = pos.tp != null && (L ? b.high >= pos.tp : b.low <= pos.tp);
            let which = slHit && !tpHit ? 'sl' : tpHit && !slHit ? 'tp' : null;
            if (slHit && tpHit) {
              const fine = opts.baseBars && opts.baseBars[b.time];
              if (fine) for (const fb of fine) { const s1 = L ? fb.low <= pos.sl : fb.high >= pos.sl, t1 = L ? fb.high >= pos.tp : fb.low <= pos.tp; if (s1 && !t1) { which = 'sl'; break; } if (t1 && !s1) { which = 'tp'; break; } if (s1 && t1) break; }
              if (!which) { ambiguous++; which = cfg.fillModel === 'pessimistic' ? 'sl' : cfg.fillModel === 'optimistic' ? 'tp' : (Math.abs(b.open - pos.tp) < Math.abs(b.open - pos.sl) ? 'tp' : 'sl'); }
            }
            if (which) closePos(adv(which === 'sl' ? pos.sl : pos.tp), which, i);
          }
        }
        // 5. MAE / MFE
        if (pos) { const adv = pos.side > 0 ? pos.entry - b.low : b.high - pos.entry, fav = pos.side > 0 ? b.high - pos.entry : pos.entry - b.low; pos.mae = Math.max(pos.mae, adv); pos.mfe = Math.max(pos.mfe, fav); }
        // 6. strategy
        if (pine) pine._push(b);
        if (fns.onBar) fns.onBar({ time: b.time, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume || 0 }, ctx);
        if (deadline && (i & 1023) === 0 && Date.now() > deadline) throw new Error('timeout');
        // 8. equity mark
        equity[i] = eqNow(b.close);
      }
      return { trades, equity, params, logs, plots, watch, marks, fundingTotal, feesTotal, ambiguous, openPos: pos ? { side: pos.side, size: pos.size, entry: pos.entry } : null, finalCash: cash };
    }

    // ---------------- metrics ----------------
    const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
    const sdS = (a) => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)); };
    const pct = (sorted, p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(p * sorted.length)))] : 0);
    const normCdf = (x) => { const t = 1 / (1 + 0.2316419 * Math.abs(x)); const d = 0.3989423 * Math.exp(-x * x / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
    function returns(eq) { const r = []; for (let i = 1; i < eq.length; i++) r.push((eq[i] - eq[i - 1]) / Math.max(Math.abs(eq[i - 1]), 1e-9)); return r; }
    function drawdown(eq) { let peak = -Infinity, mdd = 0, mddV = 0; const dd = eq.map((v) => { peak = Math.max(peak, v); const d = peak > 0 ? (peak - v) / peak : 0; mdd = Math.max(mdd, d); mddV = Math.max(mddV, peak - v); return d; }); return { dd, maxDD: mdd, maxDDValue: mddV }; }
    function streaks(arr) { let w = 0, l = 0, mw = 0, ml = 0; for (const x of arr) { if (x > 0) { w++; l = 0; } else if (x < 0) { l++; w = 0; } mw = Math.max(mw, w); ml = Math.max(ml, l); } return { win: mw, loss: ml }; }
    function tradeStats(trades) {
      const wins = trades.filter((t) => t.pnl > 0), losses = trades.filter((t) => t.pnl < 0);
      const sw = wins.reduce((a, t) => a + t.pnl, 0), sl = losses.reduce((a, t) => a + t.pnl, 0); const n = trades.length;
      const wr = n ? wins.length / n : 0; const avgWin = wins.length ? sw / wins.length : 0, avgLoss = losses.length ? sl / losses.length : 0;
      const groups = new Map(); for (const t of trades) { if (t.r == null) continue; const k = t.openTime + '|' + t.side + '|' + t.entry; groups.set(k, (groups.get(k) || 0) + t.r); }
      const hold = (a) => (a.length ? mean(a.map((t) => t.holdBars)) : 0);
      return { trades: n, wins: wins.length, losses: losses.length, winRate: wr, profitFactor: losses.length ? sw / Math.abs(sl) : sw > 0 ? Infinity : 0, avgWin, avgLoss, expectancy: wr * avgWin + (1 - wr) * avgLoss, avgR: groups.size ? mean([...groups.values()]) : null, holdAll: hold(trades), holdWin: hold(wins), holdLoss: hold(losses), streaks: streaks(trades.map((t) => t.netPnl)), totalPnl: trades.reduce((a, t) => a + t.netPnl, 0), grossPnl: sw + sl, fees: trades.reduce((a, t) => a + t.fee, 0) };
    }
    function metrics(eq, trades, opt = {}) {
      const bpy = opt.barsPerYear || 365; const initial = opt.initialCash != null ? opt.initialCash : eq[0];
      const r = returns(eq); const m = mean(r), sd = sdS(r); const neg = r.filter((x) => x < 0); const dRms = neg.length ? Math.sqrt(neg.reduce((a, x) => a + x * x, 0) / neg.length) : 0;
      const { dd, maxDD, maxDDValue } = drawdown(eq);
      const final = eq.length ? eq[eq.length - 1] : initial; const totalReturn = initial ? final / initial - 1 : 0;
      const years = eq.length / bpy; const cagr = years > 0 && 1 + totalReturn > 0 ? Math.pow(1 + totalReturn, 1 / years) - 1 : 0;
      const out = Object.assign({ sharpe: sd ? m / sd * Math.sqrt(bpy) : 0, sortino: dRms ? m / dRms * Math.sqrt(bpy) : 0, maxDD, maxDDValue, totalReturn, cagr, calmar: maxDD ? cagr / maxDD : 0, finalEquity: final, bars: eq.length }, tradeStats(trades));
      // extended
      const srb = sd ? m / sd : 0; const sk = sd ? mean(r.map((x) => ((x - m) / sd) ** 3)) : 0; const ku = sd ? mean(r.map((x) => ((x - m) / sd) ** 4)) : 3;
      out.skew = sk; out.kurtosis = ku; out.psr = r.length > 2 ? normCdf(srb / Math.sqrt(Math.max(1e-12, (1 - sk * srb + (ku - 1) / 4 * srb * srb) / (r.length - 1)))) : null;
      const gains = r.filter((x) => x > 0).reduce((a, x) => a + x, 0), lossA = Math.abs(neg.reduce((a, x) => a + x, 0)); out.omega = lossA ? gains / lossA : gains > 0 ? Infinity : 0;
      out.ulcer = Math.sqrt(mean(dd.map((d) => (d * 100) ** 2)));
      let uw = 0, uwMax = 0, uwN = 0; for (const d of dd) { if (d >= 0.005) { uw++; uwN++; uwMax = Math.max(uwMax, uw); } else uw = 0; } out.underwaterLongest = uwMax; out.underwaterPct = dd.length ? uwN / dd.length : 0;
      if (r.length > 20) { const s = r.slice().sort((a, b) => a - b); out.var95 = pct(s, 0.05); out.var99 = pct(s, 0.01); const tail = (p) => { const k = Math.max(1, Math.floor(p * s.length)); return mean(s.slice(0, k)); }; out.cvar95 = tail(0.05); out.cvar99 = tail(0.01); const p95 = pct(s, 0.95), p05 = pct(s, 0.05); out.tailRatio = p05 ? Math.abs(p95) / Math.abs(p05) : null; out.commonSense = out.tailRatio != null ? out.tailRatio * Math.min(100, isFinite(out.profitFactor) ? out.profitFactor : 100) : null; }
      const tr = trades.map((t) => t.netPnl); if (tr.length > 10) { const mu = mean(tr), s2 = sdS(tr) ** 2; if (mu > 0 && s2 > 0) { out.miDD = s2 / (2 * mu) * (0.5772156649 + Math.log(tr.length * mu * mu / s2)); out.miRatio = out.miDD ? maxDDValue / out.miDD : null; } }
      out.feeDrag = initial ? out.fees / initial : 0; out.fundingDrag = initial && opt.funding != null ? opt.funding / initial : 0; out.avgFee = trades.length ? out.fees / trades.length : 0;
      if (opt.closes && opt.closes.length === eq.length && opt.closes[0] > 0) {
        const c = opt.closes; out.bhReturn = c[c.length - 1] / c[0] - 1; out.alpha = totalReturn - out.bhReturn;
        const rb = returns(c); const ex = r.map((x, i) => Math.log(1 + x) - Math.log(1 + rb[i])); const sdx = sdS(ex); out.infoRatio = sdx ? mean(ex) / sdx * Math.sqrt(bpy) : 0;
        const mb = mean(rb), mr = m; let cov = 0, vb = 0; for (let i = 0; i < r.length; i++) { cov += (rb[i] - mb) * (r[i] - mr); vb += (rb[i] - mb) ** 2; }
        out.beta = vb ? cov / vb : 0; out.jensenAlpha = mr - out.beta * mb; out.jensenAlphaAnn = out.jensenAlpha * bpy;
        let ssr = 0, sst = 0; for (let i = 0; i < r.length; i++) { const f = out.jensenAlpha + out.beta * rb[i]; ssr += (r[i] - f) ** 2; sst += (r[i] - mr) ** 2; } out.r2 = sst ? 1 - ssr / sst : 0;
        const se = r.length > 2 && vb ? Math.sqrt(ssr / (r.length - 2) / vb) : 0; out.betaT = se ? out.beta / se : 0;
      }
      const tb = { tp: [], sl: [], timeout: [] }; trades.forEach((t) => tb[t.barrier].push(t)); out.barriers = Object.fromEntries(Object.entries(tb).map(([k, a]) => [k, { n: a.length, wr: a.length ? a.filter((t) => t.pnl > 0).length / a.length : 0 }]));
      return out;
    }
    function sideEquity(trades, n, initial) { const add = new Array(n).fill(0); trades.forEach((t) => { add[t.closeIdx] += t.netPnl; }); const eq = new Array(n); let v = initial; for (let i = 0; i < n; i++) { v += add[i]; eq[i] = v; } return eq; }
    function perSide(trades, n, initial, bpy) {
      const total = trades.reduce((a, t) => a + t.netPnl, 0); const out = {};
      for (const [k, f] of [['long', (t) => t.side > 0], ['short', (t) => t.side < 0], ['both', () => true]]) { const tr = trades.filter(f); const eq = sideEquity(tr, n, initial); const mm = metrics(eq, tr, { barsPerYear: bpy, initialCash: initial }); mm.share = total ? mm.totalPnl / total : 0; out[k] = mm; }
      return out;
    }
    function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e9) / 1e9; }; }
    function monteCarlo(pnls, initial, opt = {}) {
      const paths = opt.paths || 100, variant = opt.variant || 'shuffle', block = opt.block || 5, R = rng(opt.seed || 7); const out = [];
      const ddOf = (seq) => { let e = initial, pk = initial, dd = 0; const curve = [e]; for (const p of seq) { e += p; pk = Math.max(pk, e); dd = Math.max(dd, pk ? (pk - e) / pk : 0); curve.push(e); } return { dd, final: e, curve }; };
      for (let k = 0; k < paths; k++) {
        let seq;
        if (variant === 'bootstrap') seq = pnls.map(() => pnls[Math.floor(R() * pnls.length)]);
        else if (variant === 'block') { seq = []; while (seq.length < pnls.length) { const s = Math.floor(R() * pnls.length); for (let j = 0; j < block && seq.length < pnls.length; j++) seq.push(pnls[(s + j) % pnls.length]); } }
        else { seq = pnls.slice(); for (let i = seq.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [seq[i], seq[j]] = [seq[j], seq[i]]; } }
        out.push(ddOf(seq));
      }
      const dds = out.map((x) => x.dd).sort((a, b) => a - b); const fin = out.map((x) => x.final);
      const actual = ddOf(pnls).dd; const p05 = pct(dds, 0.05), p95 = pct(dds, 0.95);
      return { paths: out, minFinal: Math.min(...fin), maxFinal: Math.max(...fin), worstDD: dds[dds.length - 1], meanDD: mean(dds), p05, p50: pct(dds, 0.5), p95, p99: pct(dds, 0.99), actualDD: actual, verdict: actual < p05 ? 'better' : actual > p95 ? 'worse' : 'typical', lossProb: fin.filter((v) => v < initial).length / fin.length };
    }
    function isOos(eq, trades, split, opt) {
      const k = Math.max(2, Math.floor(eq.length * split)); const a = eq.slice(0, k), b = eq.slice(k - 1);
      const mk = (e, tr) => metrics(e, tr, Object.assign({}, opt, { initialCash: e[0] }));
      return { is: mk(a, trades.filter((t) => t.closeIdx < k)), oos: mk(b, trades.filter((t) => t.closeIdx >= k)), split: k };
    }
    function monthly(bars, eq) {
      const out = {}; let prev = eq[0]; let curKey = null, last = null;
      bars.forEach((b, i) => { const d = new Date(b.time * 1000); const key = d.getUTCFullYear() + '-' + d.getUTCMonth(); if (curKey && key !== curKey) { const [y, m] = curKey.split('-').map(Number); (out[y] = out[y] || {})[m] = last / prev - 1; prev = last; } curKey = key; last = eq[i]; });
      if (curKey) { const [y, m] = curKey.split('-').map(Number); (out[y] = out[y] || {})[m] = last / prev - 1; }
      for (const y of Object.keys(out)) out[y].year = Object.values(out[y]).reduce((a, v) => a * (1 + v), 1) - 1;
      return out;
    }
    function timeGrid(trades, metric) {
      const g = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => []));
      trades.forEach((t) => { const d = new Date(t.openTime * 1000); g[(d.getUTCDay() + 6) % 7][d.getUTCHours()].push(t); });
      return g.map((row) => row.map((a) => (!a.length ? null : metric === 'wr' ? a.filter((t) => t.pnl > 0).length / a.length : metric === 'count' ? a.length : mean(a.map((t) => t.netPnl)))));
    }
    function rollingSharpe(eq, win, bpy) { const r = returns(eq); const out = new Array(eq.length).fill(null); for (let i = win; i <= r.length; i++) { const s = r.slice(i - win, i); const sd = sdS(s); out[i] = sd ? mean(s) / sd * Math.sqrt(bpy) : 0; } return out; }
    function downsample(arr, max) { if (arr.length <= max) return arr.slice(); const out = []; const step = (arr.length - 1) / (max - 1); for (let i = 0; i < max; i++) out.push(arr[Math.round(i * step)]); return out; }
    function pruneHistory(list, budget = HISTORY_BUDGET) {
      const size = () => JSON.stringify(list).length; const sorted = list.slice();
      while (size() > budget) { const idx = list.reduce((best, h, i) => (!h.pinned && (best < 0 || h.savedAt < list[best].savedAt) ? i : best), -1); if (idx < 0) break; list.splice(idx, 1); }
      return list.length !== sorted.length;
    }
    function hurst(r) { // rescaled-range estimate over doubling windows
      const pts = []; for (let w = 8; w <= r.length / 2; w *= 2) { const rs = []; for (let s = 0; s + w <= r.length; s += w) { const seg = r.slice(s, s + w); const m = mean(seg); let c = 0, mx = -Infinity, mn = Infinity; for (const x of seg) { c += x - m; mx = Math.max(mx, c); mn = Math.min(mn, c); } const sd = Math.sqrt(mean(seg.map((x) => (x - m) ** 2))); if (sd) rs.push((mx - mn) / sd); } if (rs.length) pts.push([Math.log(w), Math.log(mean(rs))]); }
      if (pts.length < 2) return null; const mx = mean(pts.map((p) => p[0])), my = mean(pts.map((p) => p[1])); let num = 0, den = 0; pts.forEach(([x, y]) => { num += (x - mx) * (y - my); den += (x - mx) ** 2; }); return den ? num / den : null;
    }
    function marketLab(bars, bpy) {
      const c = bars.map((b) => b.close); const r = returns(c).filter(isFinite); const m = mean(r), sd = sdS(r);
      const ac = (lag, a) => { const mm = mean(a); let num = 0, den = 0; for (let i = 0; i < a.length; i++) { den += (a[i] - mm) ** 2; if (i >= lag) num += (a[i] - mm) * (a[i - lag] - mm); } return den ? num / den : 0; };
      const sk = sd ? mean(r.map((x) => ((x - m) / sd) ** 3)) : 0, ku = sd ? mean(r.map((x) => ((x - m) / sd) ** 4)) : 3;
      return { n: r.length, meanAnn: m * bpy, volAnn: sd * Math.sqrt(bpy), skew: sk, exKurt: ku - 3, ac1: ac(1, r), acAbs1: ac(1, r.map(Math.abs)), hurst: hurst(r), upPct: r.filter((x) => x > 0).length / (r.length || 1), tail3: r.filter((x) => Math.abs(x - m) > 3 * sd).length / (r.length || 1) };
    }
    return { TFS, TF_MIN, BARS_PER_YEAR, DEFAULTS, PENDING_TTL, MAX_LEVERAGE, HISTORY_BUDGET, fundingInterval, uiToEngine, ROUNDTRIP_PRESET, rangePreset, encodeStrat, decodeStrat, riskSize, compile, precheck, run, returns, drawdown, metrics, tradeStats, perSide, sideEquity, monteCarlo, isOos, monthly, timeGrid, rollingSharpe, downsample, pruneHistory, marketLab, hurst, normCdf };
  })();

  if (typeof module === 'object' && module.exports) { module.exports = CORE; return; }
  root.BCQuantCore = CORE;

  // =====================================================================================
  // Part 2 — hub module
  // =====================================================================================
  const Q = CORE;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TEMPLATES = {
    'SMA Crossover': `// SMA crossover: go long when the fast average crosses above the slow one, short on the opposite cross.
function onInit(ctx) {
  ctx.params.fast = 10;
  ctx.params.slow = 30;
}
function onBar(bar, ctx) {
  const f = ctx.ta.sma(ctx.params.fast), s = ctx.ta.sma(ctx.params.slow);
  if (isNaN(f) || isNaN(s)) return;
  const m = ctx.state || (ctx.state = {});
  if (m.f != null && m.f <= m.s && f > s) ctx.buy_market();
  if (m.f != null && m.f >= m.s && f < s) ctx.sell_market();
  m.f = f; m.s = s;
  ctx.plot('fast', f, 'yellow');
  ctx.plot('slow', s, 'blue');
}`,
    'RSI Mean Reversion': `// RSI mean reversion: buy when RSI climbs back above the oversold line, exit when it recovers to the exit level.
function onInit(ctx) {
  ctx.params.len = 14;
  ctx.params.low = 30;
  ctx.params.exit = 55;
  ctx.params.atrMult = 2;
}
function onBar(bar, ctx) {
  const r = ctx.ta.rsi(ctx.params.len), a = ctx.ta.atr(14);
  if (isNaN(r) || isNaN(a)) return;
  const m = ctx.state || (ctx.state = {});
  const pos = ctx.position ? ctx.position() : null;
  if (!pos && m.r != null && m.r < ctx.params.low && r >= ctx.params.low) ctx.buy_market(0, bar.close - ctx.params.atrMult * a);
  if (pos && r > ctx.params.exit) ctx.close_all();
  m.r = r;
}`,
    'MACD Trend': `// MACD trend: follow signal-line crosses that happen on the right side of zero.
function onInit(ctx) {
  ctx.params.fast = 12;
  ctx.params.slow = 26;
  ctx.params.signal = 9;
}
function onBar(bar, ctx) {
  const x = ctx.ta.macd(ctx.params.fast, ctx.params.slow, ctx.params.signal);
  if (isNaN(x.macd) || isNaN(x.signal)) return;
  const m = ctx.state || (ctx.state = {});
  if (m.h != null && m.h <= 0 && x.histogram > 0 && x.macd > 0) ctx.buy_market();
  if (m.h != null && m.h >= 0 && x.histogram < 0 && x.macd < 0) ctx.sell_market();
  m.h = x.histogram;
}`,
    'Donchian Breakout': `// Donchian breakout: enter on a close beyond the previous N-bar channel, exit on the shorter opposite channel.
function onInit(ctx) {
  ctx.params.entry = 20;
  ctx.params.exit = 10;
}
function onBar(bar, ctx) {
  const m = ctx.state || (ctx.state = {});
  const pos = ctx.position ? ctx.position() : null;
  if (m.up != null) {
    if (bar.close > m.up) ctx.buy_market();
    else if (bar.close < m.dn) ctx.sell_market();
    else if (pos && pos.side > 0 && bar.close < m.xdn) ctx.close_all();
    else if (pos && pos.side < 0 && bar.close > m.xup) ctx.close_all();
  }
  const d = ctx.ta.donchian(ctx.params.entry), x = ctx.ta.donchian(ctx.params.exit);
  m.up = d.upper; m.dn = d.lower; m.xup = x.upper; m.xdn = x.lower;
}`,
    'BB Mean Reversion': `// Bollinger mean reversion: fade closes outside the bands, take profit at the middle band.
function onInit(ctx) {
  ctx.params.len = 20;
  ctx.params.mult = 2;
}
function onBar(bar, ctx) {
  const b = ctx.ta.bbands(ctx.params.len, ctx.params.mult);
  if (isNaN(b.lower)) return;
  const pos = ctx.position ? ctx.position() : null;
  if (!pos && bar.close < b.lower) ctx.buy_market();
  else if (!pos && bar.close > b.upper) ctx.sell_market();
  else if (pos && ((pos.side > 0 && bar.close >= b.mid) || (pos.side < 0 && bar.close <= b.mid))) ctx.close_all();
}`,
    'Supertrend Follow': `// Supertrend follow: always in the market on the side of the Supertrend direction.
function onInit(ctx) {
  ctx.params.period = 10;
  ctx.params.mult = 3;
}
function onBar(bar, ctx) {
  const s = ctx.ta.supertrend(ctx.params.period, ctx.params.mult);
  if (isNaN(s.trend)) return;
  const m = ctx.state || (ctx.state = {});
  if (m.t != null && s.trend !== m.t) { if (s.trend > 0) ctx.buy_market(); else ctx.sell_market(); }
  m.t = s.trend;
}`,
    'ATR Channel': `// ATR channel breakout around an EMA, with an ATR stop.
function onInit(ctx) {
  ctx.params.len = 20;
  ctx.params.mult = 2;
}
function onBar(bar, ctx) {
  const e = ctx.ta.ema(ctx.params.len), a = ctx.ta.atr(14);
  if (isNaN(e) || isNaN(a)) return;
  const pos = ctx.position ? ctx.position() : null;
  if (!pos && bar.close > e + ctx.params.mult * a) ctx.buy_market(0, bar.close - 2 * a);
  if (!pos && bar.close < e - ctx.params.mult * a) ctx.sell_market(0, bar.close + 2 * a);
  if (pos && ((pos.side > 0 && bar.close < e) || (pos.side < 0 && bar.close > e))) ctx.close_all();
}`,
    'Chandelier Exit': `// Chandelier exit: trend entries on new highs/lows, trailing exit at highest high − k·ATR.
function onInit(ctx) {
  ctx.params.len = 22;
  ctx.params.mult = 3;
}
function onBar(bar, ctx) {
  const hh = ctx.ta.highest(ctx.params.len), ll = ctx.ta.lowest(ctx.params.len), a = ctx.ta.atr(ctx.params.len);
  if (isNaN(hh) || isNaN(a)) return;
  const pos = ctx.position ? ctx.position() : null;
  if (!pos && bar.high >= hh) ctx.buy_market();
  else if (!pos && bar.low <= ll) ctx.sell_market();
  else if (pos && pos.side > 0 && bar.close < hh - ctx.params.mult * a) ctx.close_all();
  else if (pos && pos.side < 0 && bar.close > ll + ctx.params.mult * a) ctx.close_all();
}`,
    'VWAP Reclaim': `// VWAP reclaim: long when price closes back above the session VWAP, short when it loses it.
function onInit(ctx) {
  ctx.params.atrStop = 1.5;
}
function onBar(bar, ctx) {
  const v = ctx.ta.vwap(), a = ctx.ta.atr(14);
  if (isNaN(v) || isNaN(a)) return;
  const m = ctx.state || (ctx.state = {});
  if (m.c != null && m.c <= m.v && bar.close > v) ctx.buy_market(0, bar.close - ctx.params.atrStop * a);
  if (m.c != null && m.c >= m.v && bar.close < v) ctx.sell_market(0, bar.close + ctx.params.atrStop * a);
  m.c = bar.close; m.v = v;
}`,
    'Triple Confluence': `// Triple confluence: EMA trend + RSI side + MACD histogram must all agree.
function onInit(ctx) {
  ctx.params.fast = 50;
  ctx.params.slow = 200;
}
function onBar(bar, ctx) {
  const f = ctx.ta.ema(ctx.params.fast), s = ctx.ta.ema(ctx.params.slow), r = ctx.ta.rsi(14), x = ctx.ta.macd(12, 26, 9);
  if ([f, s, r, x.histogram].some(isNaN)) return;
  const pos = ctx.position ? ctx.position() : null;
  const up = f > s && r > 50 && x.histogram > 0, dn = f < s && r < 50 && x.histogram < 0;
  if (up && (!pos || pos.side < 0)) ctx.buy_market();
  else if (dn && (!pos || pos.side > 0)) ctx.sell_market();
  else if (pos && !up && !dn) ctx.close_all();
}`,
  };

  function mount(el, ctx) {
    const L = ctx.lang === 'en' ? 'en' : 'vi'; const T = (vi, en) => (L === 'vi' ? vi : en);
    const LWC = root.LightweightCharts, DATA = root.BCChartData, IND = root.BCIndicators, PINE = root.BCPine;
    const S = ctx.store, sig = ctx.signal; const on = (t, ev, fn, o) => t.addEventListener(ev, fn, Object.assign({ signal: sig }, o || {}));
    const costs0 = S.get('execution-costs', {}) || {}; const tb0 = S.get('toolbar', {}) || {};
    const st = {
      sym: tb0.sym || 'BTCUSDT', tf: tb0.tf || Q.DEFAULTS.tf, from: tb0.from || Q.DEFAULTS.from, to: tb0.to || Q.DEFAULTS.to, initialCash: tb0.initialCash || Q.DEFAULTS.initialCash, riskPct: tb0.riskPct != null ? tb0.riskPct : Q.DEFAULTS.riskPct,
      slippagePct: costs0.slippage != null ? +costs0.slippage : Q.DEFAULTS.slippagePct, feePct: costs0.fee != null ? +costs0.fee : Q.DEFAULTS.feePct, fundingPct: costs0.funding != null ? +costs0.funding : Q.DEFAULTS.fundingPct, fundingMode: costs0.fundingMode || Q.DEFAULTS.fundingMode,
      busy: false, last: null, side: 'both', stratName: S.get('last-named-slot', '') || '',
    };
    // data adapter: prefer the shared hub-data adapter when it offers the call, else the public keyless endpoint
    const QData = {
      bars: (id, tf, opt) => DATA.getBars(id, tf, opt),
      async funding(ref, fromSec, toSec) {
        if (ctx.data && typeof ctx.data.fundingHistory === 'function') return ctx.data.fundingHistory(ref, fromSec, toSec);
        let out = [], start = fromSec * 1000;
        for (let k = 0; k < 40; k++) { const r = await fetch(`https://fapi.binance.com/fapi/v1/fundingRate?symbol=${ref}&startTime=${start}&endTime=${toSec * 1000}&limit=1000`, { signal: sig }); if (!r.ok) throw new Error('funding ' + r.status); const rows = await r.json(); out = out.concat(rows.map((x) => [Math.floor(x.fundingTime / 1000), +x.fundingRate])); if (rows.length < 1000) break; start = rows[rows.length - 1].fundingTime + 1; }
        return out;
      },
    };
    const symList = () => DATA.SYMBOLS.filter((s) => s.provider === 'binance' || s.provider === 'hyperliquid');
    // replay feed (our server: FX, gold, indices, VN, US — Yahoo Finance / VNDirect): 5m since our server stores it, 1h ~2 years, D many years
    const FEED_SRC = { vn: 'VNDirect' };
    const symLabel = (s) => (s.provider === 'feed' ? `${s.disp} · ${s.name} · BackComTrader (${FEED_SRC[s.group] || 'Yahoo Finance'})` : `${s.short || s.id} · ${s.provider === 'binance' ? 'Binance' : T('Hyperliquid (5000 nến gần nhất)', 'Hyperliquid (last 5000 bars)')}`);
    const feedReady = () => (DATA.feedSymbols ? DATA.feedSymbols().catch(() => []) : Promise.resolve([]));
    const tplOpts = () => `<option value="">✎ (${T('bản nháp hiện tại', 'current draft')})</option><optgroup label="${T('Mẫu có sẵn', 'Templates')}">${Object.keys(TEMPLATES).map((k) => `<option value="tpl:${esc(k)}">${esc(k)}</option>`).join('')}</optgroup>`
      + (() => { const s = S.get('strats', {}) || {}; const ks = Object.keys(s); return ks.length ? `<optgroup label="${T('Đã lưu', 'Saved')}">${ks.map((k) => `<option value="mine:${esc(k)}">${esc(k)}</option>`).join('')}</optgroup>` : ''; })();
    el.innerHTML = `<div class="qnt-app">
      <div class="qnt-bar">
        <b class="qnt-title">Quant</b>
        <nav class="qnt-nav"><button type="button" class="is-on">Backtester</button><button type="button" data-act="docs">📖 Docs</button><button type="button" data-act="replay">↗ ${T('Luyện tay (Training)', 'Manual replay')}</button></nav>
        <label class="qnt-f">Symbol <input id="qnt-sym" list="qnt-syms" value="${esc(st.sym)}" spellcheck="false" autocomplete="off"><datalist id="qnt-syms">${symList().map((s) => `<option value="${esc(s.id)}">${esc(symLabel(s))}</option>`).join('')}</datalist></label>
        <label class="qnt-f">Order flow <select id="qnt-of"><option value="none">${T('Không dùng footprint', 'No footprint')}</option><option disabled>${T('Footprint (cần dữ liệu aggTrades)', 'Footprint (needs aggTrades data)')}</option></select></label>
        <label class="qnt-f">TF <select id="qnt-tf">${Q.TFS.map((t) => `<option${t === st.tf ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="qnt-f">From <input type="date" id="qnt-from" value="${st.from}"></label><label class="qnt-f">To <input type="date" id="qnt-to" value="${st.to}"></label>
        <button type="button" class="qnt-btn" data-act="latest">⇥ Latest</button>
        <select id="qnt-range" class="qnt-sel" aria-label="Range"><option value="">Range…</option><option value="ytd">YTD</option><option value="1y">1 ${T('năm', 'year')}</option><option value="2y">2 ${T('năm', 'years')}</option><option value="3y">3 ${T('năm', 'years')}</option><option value="5y">5 ${T('năm', 'years')}</option><option value="max">Max</option></select>
        <label class="qnt-f">Initial $ <input type="number" id="qnt-cash" step="1000" min="0" value="${st.initialCash}"></label>
        <label class="qnt-f">Slip(%) <input type="number" id="qnt-slip" step="0.01" min="0" value="${st.slippagePct}"></label>
        <label class="qnt-f">Fee(%) <input type="number" id="qnt-fee" step="0.005" min="0" value="${st.feePct}"></label>
        <label class="qnt-f">Swap/Funding <select id="qnt-fmode"><option value="hist">${T('Lịch sử (nếu có)', 'Historical (if any)')}</option><option value="flat">${T('Mức cố định', 'Flat rate')}</option><option value="none">${T('Không swap/funding', 'No swap/funding')}</option></select></label>
        <label class="qnt-f">Funding(%/8h) <input type="number" id="qnt-fund" step="0.001" value="${st.fundingPct}"></label>
        <button type="button" class="qnt-link" data-act="roundtrip" title="${T('Phí 0,005% mỗi chiều, không trượt giá, không funding', '0.005% fee per side, no slippage, no funding')}">0,01% / ${T('vòng', 'round trip')}</button>
        <label class="qnt-f">Risk(%) <input type="number" id="qnt-risk" step="0.1" min="0" value="${st.riskPct}"></label>
        <span class="qnt-icons"><button type="button" class="qnt-btn" data-act="sweep">Sweep</button><button type="button" class="qnt-btn" data-act="matrix">Matrix</button><button type="button" class="qnt-btn" data-act="stats">Stats</button><button type="button" class="qnt-btn" data-act="lab">Market Lab</button><button type="button" class="qnt-btn" data-act="history">History</button><button type="button" class="qnt-btn" data-act="import">Import .js</button><input type="file" id="qnt-file" accept=".js,.txt,text/javascript" hidden></span>
        <button type="button" class="qnt-btn" data-act="reset">↺ Reset</button>
      </div>
      <div class="qnt-bar qnt-sbar">
        <label class="qnt-f">Strategy <select id="qnt-strat">${tplOpts()}</select></label>
        <span class="qnt-icons"><button type="button" class="qnt-ib" data-act="save" title="${T('Lưu', 'Save')}" aria-label="${T('Lưu', 'Save')}">💾</button><button type="button" class="qnt-ib" data-act="saveas" title="${T('Lưu thành…', 'Save as…')}" aria-label="${T('Lưu thành', 'Save as')}">⧉</button><button type="button" class="qnt-ib" data-act="versions" title="${T('Phiên bản', 'Versions')}" aria-label="${T('Phiên bản', 'Versions')}">🕘</button><button type="button" class="qnt-ib" data-act="delete" title="${T('Xoá', 'Delete')}" aria-label="${T('Xoá', 'Delete')}">🗑</button><button type="button" class="qnt-ib" data-act="reload" title="${T('Nạp lại mẫu', 'Reload template')}" aria-label="${T('Nạp lại mẫu', 'Reload template')}">⟲</button><button type="button" class="qnt-ib" data-act="undo" aria-label="Undo">↶</button><button type="button" class="qnt-ib" data-act="redo" aria-label="Redo">↷</button></span>
        <button type="button" class="qnt-btn" data-act="format">≡ Format</button><button type="button" class="qnt-btn" data-act="compile">&lt;/&gt; Compile</button>
        <button type="button" class="qnt-btn qnt-run" data-act="run">▶ Run</button>
        <button type="button" class="qnt-btn" data-act="apply">📈 Apply to Chart</button><button type="button" class="qnt-btn" data-act="debug">⚙ Debug</button>
        <label class="qnt-chk"><input type="checkbox" id="qnt-stepbar"> step every bar</label>
        <span class="qnt-grow"></span><small class="qnt-note">${T('Chạy 100% trong trình duyệt — code không rời máy bạn', 'Runs 100% in your browser — your code never leaves this device')}</small>
      </div>
      <p class="qnt-status" id="qnt-status">${T('Sẵn sàng. Chọn symbol rồi bấm Run. ⚡ Strategy JS chạy ngay, không cần tải thêm.', 'Ready. Pick a symbol and press Run. ⚡ JS strategies run instantly, nothing to load.')}</p>
      <div class="qnt-work" id="qnt-work">
        <div class="qnt-ed"><pre class="qnt-gut" id="qnt-gut" aria-hidden="true"></pre><textarea id="qnt-code" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="${T('Mã chiến lược', 'Strategy code')}"></textarea></div>
        <div class="qnt-split" id="qnt-split" role="separator" aria-orientation="vertical"></div>
        <div class="qnt-right"><div class="qnt-chart" id="qnt-pc"><div class="qnt-ph" id="qnt-ph"><img src="/assets/img/icons3d/bc-ic-chart-tool-256.webp" alt="" width="72" height="72" loading="lazy"><b>${T('Chưa có kết quả', 'No results yet')}</b><span>${T('Bấm ▶ Run để xem giá, điểm vào/ra lệnh và đường vốn.', 'Press ▶ Run to see price, entries/exits and the equity curve.')}</span></div></div><div class="qnt-chart qnt-eqc" id="qnt-ec"></div>
          <div class="qnt-params"><table><thead><tr><th>${T('Tham số', 'Param')}</th><th>${T('Giá trị', 'Value')}</th><th>${T('Mặc định', 'Default')}</th></tr></thead><tbody id="qnt-ptab"></tbody></table><div class="qnt-dbg" id="qnt-dbg" hidden></div></div></div>
      </div>
      <div class="qnt-modal" id="qnt-modal" role="dialog" aria-modal="true" hidden><div class="qnt-dlg" id="qnt-dlg"></div></div>
    </div>`;
    const app = el.firstElementChild; const $ = (s) => app.querySelector(s);
    feedReady().then((list) => { const dl = $('#qnt-syms'); if (dl && list.length && !(sig && sig.aborted)) dl.insertAdjacentHTML('beforeend', list.map((s) => `<option value="${esc(s.id)}">${esc(symLabel(s))}</option>`).join('')); });
    $('#qnt-fmode').value = st.fundingMode; $('#qnt-fund').disabled = st.fundingMode !== 'flat';
    const status = (msg, cls) => { const n = $('#qnt-status'); n.textContent = msg; n.className = 'qnt-status' + (cls ? ' is-' + cls : ''); };
    const code = $('#qnt-code');
    code.value = S.get('strategy', null) || TEMPLATES['SMA Crossover'];
    function gutter() { const n = code.value.split('\n').length; $('#qnt-gut').textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n'); $('#qnt-gut').scrollTop = code.scrollTop; }
    let draftT = 0;
    on(code, 'input', () => { gutter(); clearTimeout(draftT); draftT = setTimeout(() => { S.set('strategy', code.value); renderParams(); }, 400); });
    on(code, 'scroll', () => { $('#qnt-gut').scrollTop = code.scrollTop; });
    on(code, 'keydown', (e) => { if (e.key === 'Tab') { e.preventDefault(); document.execCommand('insertText', false, '  '); } if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); runBacktest(); } });
    gutter();
    const ew = S.get('editor-width', null); if (ew) $('#qnt-work').style.setProperty('--qnt-ed-w', ew + 'px');
    on($('#qnt-split'), 'pointerdown', (e) => { e.preventDefault(); const r = $('#qnt-work').getBoundingClientRect(); const mv = (ev) => { const w = Math.max(260, Math.min(ev.clientX - r.left, r.width - 320)); $('#qnt-work').style.setProperty('--qnt-ed-w', w + 'px'); app._ew = Math.round(w); }; const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); if (app._ew) S.set('editor-width', app._ew); }; document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); });

    // ---------------- params table ----------------
    function renderParams() {
      const list = PINE ? PINE.stratParseParams(code.value) : [];
      $('#qnt-ptab').innerHTML = list.map((p) => `<tr><td>${esc(p.name)}</td><td><input type="number" step="any" data-param="${esc(p.name)}" value="${p.def}"></td><td>${T('mặc định', 'default')} ${p.def}</td></tr>`).join('') || `<tr><td colspan="3" class="qnt-muted">${T('Chưa khai báo ctx.params trong onInit.', 'No ctx.params declared in onInit.')}</td></tr>`;
    }
    on($('#qnt-ptab'), 'change', (e) => { const n = e.target.dataset.param; if (!n || !PINE || !isFinite(+e.target.value)) return; code.value = PINE.stratInjectParams(code.value, { [n]: +e.target.value }); S.set('strategy', code.value); gutter(); renderParams(); });
    renderParams();

    // ---------------- toolbar state ----------------
    const readUi = () => {
      st.sym = $('#qnt-sym').value.trim() || 'BTCUSDT'; st.tf = $('#qnt-tf').value; st.from = $('#qnt-from').value; st.to = $('#qnt-to').value; st.initialCash = +$('#qnt-cash').value || 10000; st.riskPct = +$('#qnt-risk').value || 0;
      st.slippagePct = Math.max(0, +$('#qnt-slip').value || 0); st.feePct = Math.max(0, +$('#qnt-fee').value || 0); st.fundingPct = +$('#qnt-fund').value || 0; st.fundingMode = $('#qnt-fmode').value;
    };
    const saveCosts = () => { readUi(); S.set('execution-costs', { fundingMode: st.fundingMode, fee: String(st.feePct), slippage: String(st.slippagePct), funding: String(st.fundingPct) }); };
    const saveTb = () => { readUi(); S.set('toolbar', { sym: st.sym, tf: st.tf, from: st.from, to: st.to, initialCash: st.initialCash, riskPct: st.riskPct }); };
    ['#qnt-slip', '#qnt-fee', '#qnt-fund'].forEach((id) => on($(id), 'change', saveCosts));
    on($('#qnt-fmode'), 'change', () => { $('#qnt-fund').disabled = $('#qnt-fmode').value !== 'flat'; saveCosts(); });
    ['#qnt-sym', '#qnt-tf', '#qnt-from', '#qnt-to', '#qnt-cash', '#qnt-risk'].forEach((id) => on($(id), 'change', saveTb));
    async function firstYear(id) { const c = S.get('first-' + id, null); if (c) return c; try { const m = await QData.bars(id, '1M', { limit: 1000 }); const y = m.length ? new Date(m[0].time * 1000).getUTCFullYear() : 2017; S.set('first-' + id, y); return y; } catch (e) { return 2017; } }
    on($('#qnt-range'), 'change', async (e) => { const k = e.target.value; if (!k) return; readUi(); const y = await firstYear(DATA.resolve(st.sym) ? DATA.resolve(st.sym).id : st.sym); const r = Q.rangePreset(k, st.to, y); if (r) { $('#qnt-from').value = r[0]; $('#qnt-to').value = r[1]; saveTb(); } e.target.value = ''; });

    // ---------------- charts ----------------
    const css = (n, fb) => (getComputedStyle(document.documentElement).getPropertyValue(n) || '').trim() || fb;
    const TH = () => ({ bg: css('--color-surface-1', '#141416'), text: css('--color-ink-3', '#B9B4A6'), grid: document.documentElement.dataset.theme === 'light' ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.05)', border: css('--color-hairline', '#2A2A2E'), up: css('--color-up', '#33D17A'), down: css('--color-down', '#FF5F57'), accent: css('--color-accent', '#FFC72C'), muted: css('--color-ink-4', '#8F8B80') });
    const chartOpt = (t) => ({ autoSize: true, layout: { background: { type: LWC.ColorType.Solid, color: t.bg }, textColor: t.text, fontSize: 11 }, grid: { vertLines: { color: t.grid }, horzLines: { color: t.grid } }, rightPriceScale: { borderColor: t.border }, timeScale: { borderColor: t.border, timeVisible: true } });
    let pc = null, ec = null, pSer = null, eSer = null, bhSer = null, pMarks = null, plotSers = [];
    function initCharts() {
      const t = TH(); pc = LWC.createChart($('#qnt-pc'), chartOpt(t)); ec = LWC.createChart($('#qnt-ec'), chartOpt(t));
      pSer = pc.addSeries(LWC.CandlestickSeries, { upColor: t.up, downColor: t.down, wickUpColor: t.up, wickDownColor: t.down, borderVisible: false });
      pMarks = LWC.createSeriesMarkers(pSer, []);
      eSer = ec.addSeries(LWC.AreaSeries, { lineColor: t.accent, topColor: 'rgba(255,199,44,.22)', bottomColor: 'rgba(255,199,44,0)', lineWidth: 2, priceLineVisible: false });
      bhSer = ec.addSeries(LWC.LineSeries, { color: t.muted, lineWidth: 1, lineStyle: 2, priceLineVisible: false, lastValueVisible: false });
    }
    function retheme() { if (!pc) return; const t = TH(); pc.applyOptions(chartOpt(t)); ec.applyOptions(chartOpt(t)); pSer.applyOptions({ upColor: t.up, downColor: t.down, wickUpColor: t.up, wickDownColor: t.down }); eSer.applyOptions({ lineColor: t.accent }); bhSer.applyOptions({ color: t.muted }); }
    function showResult(res) {
      const { bars, out } = res; const t = TH(); $('#qnt-ph').hidden = true;
      pSer.setData(bars.map((b) => ({ time: b.time, open: b.open, high: b.high, low: b.low, close: b.close })));
      plotSers.forEach((s) => pc.removeSeries(s)); plotSers = [];
      Object.entries(out.plots).slice(0, 8).forEach(([name, p], k) => { const s = pc.addSeries(LWC.LineSeries, { color: PINE ? PINE.colorOf(p.color, ['#FFC72C', '#4C9AFF', '#B07CFF', '#FF8A3D'][k % 4]) : '#FFC72C', lineWidth: 1, priceLineVisible: false, lastValueVisible: false, title: name }); s.setData(p.data.filter((d) => isFinite(d.value))); plotSers.push(s); });
      const ms = out.marks.slice(-1500).map((m) => ({ time: bars[m.i].time, position: (m.kind === 'entry') === (m.side > 0) ? 'belowBar' : 'aboveBar', shape: m.kind === 'entry' ? (m.side > 0 ? 'arrowUp' : 'arrowDown') : 'circle', color: m.kind === 'entry' ? (m.side > 0 ? t.up : t.down) : t.muted, text: m.kind === 'entry' ? (m.side > 0 ? 'L' : 'S') : '' }));
      pMarks.setMarkers(ms); pc.timeScale().fitContent();
      eSer.setData(bars.map((b, i) => ({ time: b.time, value: out.equity[i] }))); const c0 = bars[0].close; bhSer.setData(bars.map((b) => ({ time: b.time, value: res.cfg.initialCash * b.close / c0 }))); ec.timeScale().fitContent();
    }

    // ---------------- run ----------------
    async function fetchRange(id, tf, fromSec, toSec) {
      let out = [], end = toSec + 1, guard = 0;
      while (guard++ < 40) {
        const page = await QData.bars(id, tf, { endSec: end, limit: 5000 }); if (!page.length) break;
        out = page.concat(out); if (page[0].time <= fromSec || page.length < 5000) break; end = page[0].time;
      }
      const seen = new Set(); return out.filter((b) => b.time >= fromSec && b.time <= toSec && !seen.has(b.time) && seen.add(b.time));
    }
    function buildCfg() {
      readUi(); const e = Q.uiToEngine({ slippagePct: st.slippagePct, feePct: st.feePct, fundingPct: st.fundingPct, fundingMode: st.fundingMode, tf: st.tf, riskPct: st.riskPct });
      return Object.assign(e, { initialCash: st.initialCash, fundingMode: st.fundingMode });
    }
    function runOn(bars, cfg, extra = {}) {
      return Q.run(Object.assign({ bars, code: code.value, cfg, IND, makeTa: PINE && PINE.makeTa, makePine: PINE && PINE.makePine, deadline: Date.now() + 60000 }, extra));
    }
    async function runBacktest(opt = {}) {
      if (st.busy) return; const pre = Q.precheck(code.value, L);
      if (!pre.ok) { status(`❌ Compile FAIL${pre.line ? ` (line ${pre.line})` : ''}: ${pre.msg}`, 'err'); if (pre.line) gotoLine(pre.line); return; }
      saveTb(); if (/^rp:/i.test(st.sym)) await feedReady(); const sym = DATA.resolve(st.sym); if (!sym) return status(T('Không có mã này', 'Unknown symbol') + ': ' + st.sym, 'err');
      const fromSec = Date.parse(st.from + 'T00:00:00Z') / 1000, toSec = Date.parse(st.to + 'T23:59:59Z') / 1000;
      if (!(toSec > fromSec)) return status(T('Khoảng ngày không hợp lệ', 'Invalid date range'), 'err');
      st.busy = true; setRunBtn(); status(T('Đang tải dữ liệu…', 'Loading data…'));
      const t0 = performance.now();
      try {
        const bars = await fetchRange(sym.id, st.tf, fromSec, toSec);
        if (!bars.length) { status(T('Không có nến trong khoảng đã chọn — kiểm tra From / To.', 'No bars in the selected range — check From / To.'), 'err'); return; }
        const cfg = buildCfg(); let fundNote = '';
        if (st.fundingMode === 'hist') {
          const ref = sym.provider === 'binance' && /^(BTC|ETH|SOL)USDT$/.test(sym.ref) ? sym.ref : null;
          if (ref) { try { cfg.fundingSeries = await QData.funding(ref, fromSec, toSec); fundNote = ` + ${T('funding thật', 'real funding')} (${cfg.fundingSeries.length} settlements)`; } catch (e) { status(T('Không tải được funding lịch sử — chọn “Mức cố định” hoặc “Không swap/funding”.', 'Could not load funding history — choose “Flat rate” or “No swap/funding”.'), 'err'); return; } }
          else cfg.fundingRate = st.fundingPct * 100 / 10000;
        }
        status(`${T('Đã tải', 'Loaded')} ${bars.length} bars ${st.tf}${fundNote}. ${T('Đang chạy strategy…', 'Running strategy…')}`);
        await new Promise((r) => setTimeout(r, 16));
        let out = runOn(bars, cfg, { debug: opt.debug });
        // resolve ambiguous SL/TP bars with finer base bars when there are only a few
        if (out.ambiguous && out.ambiguous <= 40 && Q.TF_MIN[st.tf] >= 15) {
          const fine = Q.TF_MIN[st.tf] >= 240 ? '15m' : '5m'; const baseBars = {}; const need = new Set();
          out.trades.forEach((t) => { if (t.reason === 'sl' || t.reason === 'tp') need.add(bars[t.closeIdx].time); });
          for (const tm of need) { try { baseBars[tm] = await QData.bars(sym.id, fine, { endSec: tm + Q.TF_MIN[st.tf] * 60, limit: Math.ceil(Q.TF_MIN[st.tf] / Q.TF_MIN[fine]) }); } catch (e) { /* keep fill model */ } }
          out = runOn(bars, cfg, { baseBars });
        }
        const secs = ((performance.now() - t0) / 1000).toFixed(1);
        st.last = { bars, out, cfg, sym: sym.id, tf: st.tf, from: st.from, to: st.to, code: code.value, m: Q.metrics(out.equity, out.trades, { barsPerYear: cfg.barsPerYear, initialCash: cfg.initialCash, closes: bars.map((b) => b.close), funding: out.fundingTotal }) };
        status(`${T('Xong trong', 'Done in')} ${secs}s (path slow). ${out.trades.length} ${T('lệnh', 'trades')}.${out.ambiguous ? ` ${out.ambiguous} ${T('nến mơ hồ SL/TP', 'ambiguous SL/TP bars')}.` : ''}`, 'ok');
        showResult(st.last); autoHistory(); if (opt.debug) showDebug(out); else openStats();
      } catch (e) {
        const line = PINE && PINE.codeErrLine(e); status(`❌ ${e.message || e}${line ? ` (line ${line})` : ''}`, 'err'); if (line) gotoLine(line);
      } finally { st.busy = false; setRunBtn(); }
    }
    function setRunBtn() { const b = $('[data-act="run"]'); b.textContent = st.busy ? '⏹ Stop' : '▶ Run'; b.classList.toggle('is-busy', st.busy); }
    function gotoLine(n) { const lines = code.value.split('\n'); let pos = 0; for (let i = 0; i < n - 1 && i < lines.length; i++) pos += lines[i].length + 1; code.focus(); code.setSelectionRange(pos, pos + (lines[n - 1] || '').length); code.scrollTop = Math.max(0, (n - 5) * 18); }
    function showDebug(out) {
      const d = $('#qnt-dbg'); d.hidden = false;
      d.innerHTML = `<h4>Watch</h4><table>${Object.entries(out.watch).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(typeof v === 'number' ? +v.toFixed(6) : JSON.stringify(v))}</td></tr>`).join('') || `<tr><td class="qnt-muted">ctx.watch(name, value)</td></tr>`}</table><h4>Logs (${out.logs.length})</h4><pre>${esc(out.logs.slice(-200).map((l) => `#${l.i} ${l.msg}`).join('\n') || 'ctx.log(...)')}</pre>`;
    }

    // ---------------- stats modal ----------------
    function modal(html, cls) { $('#qnt-dlg').className = 'qnt-dlg ' + (cls || ''); $('#qnt-dlg').innerHTML = html; $('#qnt-modal').hidden = false; return $('#qnt-dlg'); }
    const closeModal = () => { $('#qnt-modal').hidden = true; $('#qnt-dlg').innerHTML = ''; };
    on($('#qnt-modal'), 'click', (e) => { if (e.target.id === 'qnt-modal' || e.target.closest('.qnt-x')) closeModal(); });
    const money = (v) => (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const pc2 = (v) => (v == null || !isFinite(v) ? '—' : (v * 100).toFixed(2) + '%');
    const n2 = (v, d = 2) => (v == null ? '—' : !isFinite(v) ? '∞' : (+v).toFixed(d));
    const cls = (v) => (v == null ? '' : v >= 0 ? 'up' : 'dn');
    const tile = (lab, val, c) => `<div class="qnt-tile"><small>${lab}</small><b class="${c || ''}">${val}</b></div>`;
    const sec = (title, inner) => `<section class="qnt-sec"><h3>${title}</h3>${inner}</section>`;
    function openStats() {
      const R = st.last; if (!R) return status(T('Chạy backtest trước đã.', 'Run a backtest first.'), 'err');
      const side = st.side; const trades = R.out.trades.filter((t) => side === 'both' || (side === 'long' ? t.side > 0 : t.side < 0));
      const eq = side === 'both' ? R.out.equity : Q.sideEquity(trades, R.bars.length, R.cfg.initialCash);
      const m = Q.metrics(eq, trades, { barsPerYear: R.cfg.barsPerYear, initialCash: R.cfg.initialCash, closes: R.bars.map((b) => b.close), funding: R.out.fundingTotal });
      const ps = Q.perSide(R.out.trades, R.bars.length, R.cfg.initialCash, R.cfg.barsPerYear);
      const mc = trades.length >= 3 ? Q.monteCarlo(trades.map((t) => t.netPnl), R.cfg.initialCash, { paths: 100 }) : null;
      const io = Q.isOos(eq, trades, 0.75, { barsPerYear: R.cfg.barsPerYear });
      const mo = Q.monthly(R.bars, eq); const MN = L === 'vi' ? ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'] : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const sideRows = [['Số lệnh', 'Trades', (x) => x.trades], ['Total P&L', 'Total P&L', (x) => money(x.totalPnl)], ['Tỷ trọng P&L', 'P&L share', (x) => pc2(x.share)], ['Return', 'Return', (x) => pc2(x.totalReturn)], ['CAGR', 'CAGR', (x) => pc2(x.cagr)], ['Win rate', 'Win rate', (x) => pc2(x.winRate)], ['Profit factor', 'Profit factor', (x) => n2(x.profitFactor)], ['Expectancy/lệnh', 'Expectancy/trade', (x) => money(x.expectancy)], ['Avg R', 'Avg R', (x) => n2(x.avgR)], ['Avg win / Avg loss', 'Avg win / Avg loss', (x) => money(x.avgWin) + ' / ' + money(x.avgLoss)], ['Giữ TB (nến) thắng / thua', 'Avg hold (bars) win / loss', (x) => n2(x.holdWin, 1) + ' / ' + n2(x.holdLoss, 1)], ['Max DD', 'Max DD', (x) => pc2(x.maxDD)], ['Calmar', 'Calmar', (x) => n2(x.calmar)], ['Sharpe', 'Sharpe', (x) => n2(x.sharpe)], ['Sortino', 'Sortino', (x) => n2(x.sortino)], ['Chuỗi thua dài nhất', 'Longest losing streak', (x) => x.streaks.loss], ['Phí', 'Fees', (x) => money(x.fees)]];
      const dlg = modal(`<div class="qnt-dlg-h"><b>Session Stats — ${esc(R.sym)} ${R.tf} · ${R.from} → ${R.to}</b><label class="qnt-f">${T('Chiều', 'Side')} <select id="qnt-side"><option value="both">Long + Short</option><option value="long">${T('Chỉ Long', 'Long only')}</option><option value="short">${T('Chỉ Short', 'Short only')}</option></select></label><button type="button" class="qnt-btn" data-act="logs">Strategy Logs</button><button type="button" class="qnt-x" aria-label="${T('Đóng', 'Close')}">✕</button></div>
      <div class="qnt-dlg-b">
        <div class="qnt-band"><span>${T('Kết quả', 'Result')}</span><b class="${cls(m.totalPnl)}">${money(m.totalPnl)} (${pc2(m.totalReturn)})</b><span>${m.trades} ${T('lệnh', 'trades')}</span><span>Sharpe ${n2(m.sharpe)}</span><span>Max DD ${pc2(m.maxDD)}</span><span>PF ${n2(m.profitFactor)}</span></div>
        ${sec('Charts', `<div class="qnt-cgrid">
          <figure><figcaption>Equity Curve <label><input type="checkbox" id="qnt-bh" checked> Buy & Hold</label></figcaption><canvas data-c="eq"></canvas></figure>
          <figure><figcaption>Drawdown (%)</figcaption><canvas data-c="dd"></canvas></figure>
          <figure><figcaption>${T('Phân phối P&L', 'P&L distribution')}</figcaption><canvas data-c="pnl"></canvas></figure>
          <figure><figcaption>${T('Phân phối R (lệnh có SL)', 'R-multiple distribution (SL trades)')}</figcaption><canvas data-c="r"></canvas></figure>
          <figure><figcaption>MAE / MFE (R)</figcaption><canvas data-c="mae"></canvas></figure>
          <figure><figcaption>${T('Thời gian giữ vs lợi nhuận', 'Duration vs growth')}</figcaption><canvas data-c="scatter"></canvas></figure>
          <figure><figcaption>Edge half-life — rolling Sharpe <input type="number" id="qnt-rsw" value="90" min="10" step="10" aria-label="window"></figcaption><canvas data-c="rs"></canvas></figure>
          <figure><figcaption>Monte Carlo (${T('xáo thứ tự lệnh', 'shuffled trades')}, 100 paths)</figcaption><canvas data-c="mc"></canvas></figure></div>`)}
        ${sec('Performance', `<div class="qnt-tiles">${[tile('Total P&L', money(m.totalPnl), cls(m.totalPnl)), tile('Return', pc2(m.totalReturn), cls(m.totalReturn)), tile('CAGR', pc2(m.cagr), cls(m.cagr)), tile(T('Số lệnh', 'Trades'), m.trades), tile('Win rate', pc2(m.winRate)), tile('Profit factor', n2(m.profitFactor), m.profitFactor >= 1 ? 'up' : 'dn'), tile('Expectancy', money(m.expectancy), cls(m.expectancy)), tile('Avg win', money(m.avgWin), 'up'), tile('Avg loss', money(m.avgLoss), 'dn'), tile('Avg R', n2(m.avgR), cls(m.avgR)), tile(T('Tổng phí', 'Total fees'), money(-m.fees), 'dn'), tile('Fee drag', pc2(m.feeDrag)), tile('Funding', money(R.out.fundingTotal), cls(R.out.fundingTotal)), tile('Funding drag', pc2(m.fundingDrag)), tile(T('Phí TB / lệnh', 'Avg fee / trade'), money(m.avgFee)), tile(T('Nến mơ hồ', 'Ambiguous bars'), R.out.ambiguous)].join('')}</div>`)}
        ${sec('Risk-adjusted', `<div class="qnt-tiles">${[tile('Sharpe', n2(m.sharpe), cls(m.sharpe)), tile('Sortino', n2(m.sortino), cls(m.sortino)), tile('Calmar', n2(m.calmar), cls(m.calmar)), tile('PSR', pc2(m.psr)), tile('Omega', n2(m.omega)), tile('Skew', n2(m.skew)), tile('Kurtosis', n2(m.kurtosis))].join('')}</div>`)}
        ${sec('Drawdown & pain', `<div class="qnt-tiles">${[tile('Max DD', pc2(m.maxDD), 'dn'), tile('Max DD $', money(-m.maxDDValue), 'dn'), tile('Ulcer index', n2(m.ulcer)), tile(T('Underwater dài nhất (nến)', 'Longest underwater (bars)'), m.underwaterLongest), tile(T('% thời gian underwater', '% time underwater'), pc2(m.underwaterPct)), tile('M-I DD', m.miDD != null ? money(-m.miDD) : '—'), tile('M-I ratio', n2(m.miRatio))].join('')}</div>`)}
        ${sec(T('Theo chiều', 'Per side'), `<div class="qnt-tw"><table class="qnt-table"><thead><tr><th></th><th>Long</th><th>Short</th><th>Long + Short</th></tr></thead><tbody>${sideRows.map(([vi, en, f]) => `<tr><td>${T(vi, en)}</td><td>${f(ps.long)}</td><td>${f(ps.short)}</td><td>${f(ps.both)}</td></tr>`).join('')}</tbody></table></div>`)}
        ${sec('Tail & distribution', `<div class="qnt-tiles">${[tile('VaR 95', pc2(m.var95)), tile('CVaR 95', pc2(m.cvar95)), tile('VaR 99', pc2(m.var99)), tile('CVaR 99', pc2(m.cvar99)), tile('Tail ratio', n2(m.tailRatio)), tile('Common sense', n2(m.commonSense))].join('')}</div>`)}
        ${sec('Trade behavior', `<div class="qnt-tiles">${[tile(T('Giữ TB (nến)', 'Avg hold (bars)'), n2(m.holdAll, 1)), tile(T('Giữ TB thắng', 'Avg hold win'), n2(m.holdWin, 1)), tile(T('Giữ TB thua', 'Avg hold loss'), n2(m.holdLoss, 1)), tile(T('Chuỗi thắng', 'Win streak'), m.streaks.win), tile(T('Chuỗi thua', 'Loss streak'), m.streaks.loss)].join('')}</div>`)}
        ${sec('Vs buy & hold · Alpha / Beta', `<div class="qnt-tiles">${[tile('Buy & Hold', pc2(m.bhReturn), cls(m.bhReturn)), tile('Alpha', pc2(m.alpha), cls(m.alpha)), tile('Information ratio', n2(m.infoRatio)), tile('β', n2(m.beta)), tile('β t-stat', n2(m.betaT)), tile('Jensen α / ' + T('năm', 'yr'), pc2(m.jensenAlphaAnn)), tile('R²', n2(m.r2))].join('')}</div>`)}
        ${sec('Triple-barrier', `<div class="qnt-tiles">${['tp', 'sl', 'timeout'].map((k) => tile(k.toUpperCase() + ` (${m.barriers[k].n})`, 'WR ' + pc2(m.barriers[k].wr))).join('')}</div>`)}
        ${sec('Time patterns', `<label class="qnt-f">Metric <select id="qnt-tm"><option value="pnl">Avg PnL</option><option value="wr">Win rate</option><option value="count">Count</option></select></label><div class="qnt-tw" id="qnt-heat"></div>
          <div class="qnt-tw"><table class="qnt-table qnt-month"><thead><tr><th></th>${MN.map((x) => `<th>${x}</th>`).join('')}<th>Σ</th></tr></thead><tbody>${Object.keys(mo).sort().map((y) => `<tr><td>${y}</td>${MN.map((_, i) => `<td class="${cls(mo[y][i])}">${mo[y][i] == null ? '' : (mo[y][i] * 100).toFixed(1)}</td>`).join('')}<td class="${cls(mo[y].year)}"><b>${(mo[y].year * 100).toFixed(1)}</b></td></tr>`).join('')}</tbody></table></div>`)}
        ${sec('Robustness', `${mc ? `<div class="qnt-tiles">${[tile('MC worst DD', pc2(mc.worstDD), 'dn'), tile('MC mean DD', pc2(mc.meanDD)), tile('DD p05', pc2(mc.p05)), tile('DD p50', pc2(mc.p50)), tile('DD p95', pc2(mc.p95)), tile('DD p99', pc2(mc.p99)), tile(T('DD thực tế', 'Actual DD'), pc2(mc.actualDD)), tile(T('Đánh giá', 'Verdict'), { typical: T('ĐIỂN HÌNH', 'TYPICAL'), better: T('TỐT HƠN ĐIỂN HÌNH', 'BETTER THAN TYPICAL'), worse: T('XẤU HƠN ĐIỂN HÌNH', 'WORSE THAN TYPICAL') }[mc.verdict]), tile(T('Xác suất lỗ', 'Loss probability'), pc2(mc.lossProb)), tile(T('Vốn cuối min / max', 'Final equity min / max'), money(mc.minFinal) + ' / ' + money(mc.maxFinal))].join('')}</div>` : `<p class="qnt-muted">${T('Cần ≥3 lệnh cho Monte Carlo.', 'Need ≥3 trades for Monte Carlo.')}</p>`}
          <h4>IS / OOS (75% / 25%)</h4><div class="qnt-tw"><table class="qnt-table"><thead><tr><th></th><th>In-sample</th><th>Out-of-sample</th><th>Δ</th></tr></thead><tbody>${[['Sharpe', 'sharpe', n2], ['Sortino', 'sortino', n2], ['Return', 'totalReturn', pc2], ['PnL', 'totalPnl', money], ['Max DD', 'maxDD', pc2], ['PF', 'profitFactor', n2], ['WR', 'winRate', pc2], ['Trades', 'trades', (v) => v]].map(([lab, k, f]) => `<tr><td>${lab}</td><td>${f(io.is[k])}</td><td>${f(io.oos[k])}</td><td>${typeof io.is[k] === 'number' && isFinite(io.is[k]) && isFinite(io.oos[k]) ? (k === 'trades' ? io.oos[k] - io.is[k] : f(io.oos[k] - io.is[k])) : '—'}</td></tr>`).join('')}</tbody></table></div>`)}
        ${sec(T('Danh sách lệnh', 'Trades'), `<div class="qnt-tw qnt-trades"><table class="qnt-table"><thead><tr><th>#</th><th>Open Time</th><th>Close Time</th><th>Side</th><th>Size</th><th>Entry</th><th>Exit</th><th>PnL</th><th>Fee</th><th>Net</th><th>R</th><th>Hold (bars)</th><th>Barrier</th><th>Reason</th></tr></thead><tbody>${trades.slice(-1000).map((t, i) => `<tr><td>${i + 1}</td><td>${fmtT(t.openTime)}</td><td>${fmtT(t.closeTime)}</td><td class="${t.side > 0 ? 'up' : 'dn'}">${t.side > 0 ? 'Long' : 'Short'}</td><td>${(+t.size.toPrecision(5))}</td><td>${dp(t.entry)}</td><td>${dp(t.exit)}</td><td class="${cls(t.pnl)}">${t.pnl.toFixed(2)}</td><td>${t.fee.toFixed(2)}</td><td class="${cls(t.netPnl)}">${t.netPnl.toFixed(2)}</td><td>${t.r == null ? '—' : t.r.toFixed(2)}</td><td>${t.holdBars}</td><td>${t.barrier}</td><td>${esc(t.reason)}</td></tr>`).join('')}</tbody></table></div>`)}
      </div>`, 'qnt-stats');
      dlg.querySelector('#qnt-side').value = side;
      dlg.querySelector('#qnt-side').addEventListener('change', (e) => { st.side = e.target.value; openStats(); });
      dlg.querySelector('[data-act="logs"]').addEventListener('click', () => { showDebug(R.out); closeModal(); });
      const heat = () => { const g = Q.timeGrid(trades, dlg.querySelector('#qnt-tm').value); const all = g.flat().filter((v) => v != null); const mx = Math.max(1e-9, ...all.map(Math.abs)); const D = L === 'vi' ? ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
        dlg.querySelector('#qnt-heat').innerHTML = `<table class="qnt-heat"><thead><tr><th></th>${Array.from({ length: 24 }, (_, h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${g.map((row, d) => `<tr><th>${D[d]}</th>${row.map((v) => `<td style="${v == null ? '' : `background:color-mix(in oklab, var(--color-${dlg.querySelector('#qnt-tm').value === 'pnl' && v < 0 ? 'down' : 'up'}) ${Math.round(Math.abs(v) / mx * 70)}%, transparent)`}" title="${v == null ? '' : n2(v)}"></td>`).join('')}</tr>`).join('')}</tbody></table>`; };
      dlg.querySelector('#qnt-tm').addEventListener('change', heat); heat();
      requestAnimationFrame(() => drawStats(dlg, R, eq, trades, mc));
      dlg.querySelector('#qnt-bh').addEventListener('change', () => drawStats(dlg, R, eq, trades, mc));
      dlg.querySelector('#qnt-rsw').addEventListener('change', () => drawStats(dlg, R, eq, trades, mc));
    }
    const fmtT = (t) => new Date(t * 1000).toISOString().slice(0, 16).replace('T', ' ');
    const dp = (v) => (Math.abs(v) >= 1000 ? v.toFixed(2) : Math.abs(v) >= 1 ? v.toFixed(4) : v.toPrecision(5));
    function drawStats(dlg, R, eq, trades, mc) {
      const t = TH(); const c = (k) => dlg.querySelector(`[data-c="${k}"]`);
      const bh = dlg.querySelector('#qnt-bh').checked ? R.bars.map((b) => R.cfg.initialCash * b.close / R.bars[0].close) : null;
      plot(c('eq'), [{ v: Q.downsample(eq, 800), color: t.accent, w: 2 }].concat(bh ? [{ v: Q.downsample(bh, 800), color: t.muted, w: 1, dash: true }] : []), t, { base: R.cfg.initialCash });
      const dd = Q.drawdown(eq).dd.map((x) => -x * 100); plot(c('dd'), [{ v: Q.downsample(dd, 800), color: t.down, w: 1.5, fill: true }], t, {});
      hist(c('pnl'), trades.map((x) => x.netPnl), t); hist(c('r'), trades.filter((x) => x.r != null).map((x) => x.r), t);
      hist(c('mae'), trades.filter((x) => x.maeR != null).map((x) => -x.maeR).concat(trades.filter((x) => x.mfeR != null).map((x) => x.mfeR)), t);
      scatter(c('scatter'), trades.slice(-500).map((x) => [x.holdBars, x.netPnl]), t);
      const rs = Q.rollingSharpe(eq, Math.max(10, +dlg.querySelector('#qnt-rsw').value || 90), R.cfg.barsPerYear); plot(c('rs'), [{ v: Q.downsample(rs, 800), color: t.accent, w: 1.5 }], t, { base: 0 });
      if (mc) plot(c('mc'), mc.paths.slice(0, 100).map((p, i) => ({ v: p.curve, color: i ? 'rgba(127,127,127,.18)' : t.accent, w: 1 })).concat([{ v: [R.cfg.initialCash].concat(trades.reduce((a, x) => (a.push((a.length ? a[a.length - 1] : R.cfg.initialCash) + x.netPnl), a), [])), color: t.accent, w: 2 }]), t, { base: R.cfg.initialCash });
    }
    function cv(canvas) { const w = canvas.clientWidth || 320, h = canvas.clientHeight || 160, d = root.devicePixelRatio || 1; canvas.width = w * d; canvas.height = h * d; const g = canvas.getContext('2d'); g.scale(d, d); return { g, w, h }; }
    function plot(canvas, series, t, opt) {
      if (!canvas) return; const { g, w, h } = cv(canvas); const all = series.flatMap((s) => s.v.filter((x) => x != null && isFinite(x))); if (!all.length) return;
      let lo = Math.min(...all), hi = Math.max(...all); if (opt.base != null) { lo = Math.min(lo, opt.base); hi = Math.max(hi, opt.base); } const span = hi - lo || 1; const P = 6;
      const Y = (v) => h - P - (v - lo) / span * (h - 2 * P);
      if (opt.base != null) { g.strokeStyle = t.border; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(0, Y(opt.base)); g.lineTo(w, Y(opt.base)); g.stroke(); g.setLineDash([]); }
      for (const s of series) {
        const n = s.v.length; const X = (i) => P + i * (w - 2 * P) / Math.max(1, n - 1); g.beginPath(); let st0 = false;
        s.v.forEach((v, i) => { if (v == null || !isFinite(v)) return; if (!st0) { g.moveTo(X(i), Y(v)); st0 = true; } else g.lineTo(X(i), Y(v)); });
        g.strokeStyle = s.color; g.lineWidth = s.w || 1; g.setLineDash(s.dash ? [4, 3] : []); g.stroke(); g.setLineDash([]);
        if (s.fill) { g.lineTo(X(n - 1), Y(Math.min(hi, Math.max(lo, 0)))); g.lineTo(X(0), Y(Math.min(hi, Math.max(lo, 0)))); g.closePath(); g.fillStyle = 'rgba(255,95,87,.16)'; g.fill(); }
      }
    }
    function hist(canvas, vals, t) {
      if (!canvas) return; const { g, w, h } = cv(canvas); if (vals.length < 3) { g.fillStyle = t.muted; g.font = '12px sans-serif'; g.fillText(T('Chưa đủ dữ liệu', 'Not enough data'), 10, 20); return; }
      const s = vals.slice().sort((a, b) => a - b); const lo0 = s[Math.floor(s.length * 0.01)], hi0 = s[Math.ceil(s.length * 0.99) - 1]; const clipped = vals.filter((v) => v < lo0 || v > hi0).length;
      const bins = 30, lo = lo0, hi = hi0 === lo0 ? lo0 + 1 : hi0, bw = (hi - lo) / bins; const cnt = new Array(bins).fill(0); vals.forEach((v) => { if (v < lo || v > hi) return; cnt[Math.min(bins - 1, Math.floor((v - lo) / bw))]++; });
      const mx = Math.max(...cnt, 1); const W = (w - 12) / bins;
      cnt.forEach((n, i) => { const bh = (h - 22) * n / mx; g.fillStyle = lo + (i + 0.5) * bw >= 0 ? t.up : t.down; g.globalAlpha = 0.75; g.fillRect(6 + i * W, h - 16 - bh, W - 1.5, bh); }); g.globalAlpha = 1;
      g.fillStyle = t.muted; g.font = '10px sans-serif'; g.fillText(n2(lo), 6, h - 3); const hl = n2(hi); g.fillText(hl, w - 6 - g.measureText(hl).width, h - 3);
      if (clipped) { const tx = `±${clipped} (${(clipped / vals.length * 100).toFixed(1)}%) outliers clipped`; g.fillText(tx, w / 2 - g.measureText(tx).width / 2, 11); }
    }
    function scatter(canvas, pts, t) {
      if (!canvas || !pts.length) return; const { g, w, h } = cv(canvas); const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); const x1 = Math.max(...xs, 1), y0 = Math.min(...ys, 0), y1 = Math.max(...ys, 0);
      const X = (v) => 8 + v / x1 * (w - 16), Y = (v) => h - 8 - (v - y0) / ((y1 - y0) || 1) * (h - 16);
      g.strokeStyle = t.border; g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(w, Y(0)); g.stroke();
      for (const [x, y] of pts) { g.fillStyle = y >= 0 ? t.up : t.down; g.beginPath(); if (y >= 0) { g.moveTo(X(x), Y(y) - 3.5); g.lineTo(X(x) + 3.5, Y(y)); g.lineTo(X(x), Y(y) + 3.5); g.lineTo(X(x) - 3.5, Y(y)); } else g.arc(X(x), Y(y), 2.8, 0, 7); g.fill(); }
    }

    // ---------------- history ----------------
    const nowName = () => { const d = new Date(); const z = (n) => String(n).padStart(2, '0'); return `auto: ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())} ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`; };
    function histEntry(R, name, type = 'backtest') {
      return { id: 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), version: 1, type, name, savedAt: Date.now(), pinned: false,
        config: { symbol: R.sym, tf: R.tf, dateStart: R.from, dateEnd: R.to, initialCash: R.cfg.initialCash, slippageBps: R.cfg.slippageBps, feeBps: R.cfg.feeBps, fundingRate: R.cfg.fundingRate, fundingMode: R.cfg.fundingMode, orderflowDataset: 'none', riskPct: R.cfg.riskPct, stratCode: R.code },
        summary: { sharpe: R.m.sharpe, pnl: R.m.totalPnl, maxDD: R.m.maxDD, trades: R.m.trades, winRate: R.m.winRate, pf: isFinite(R.m.profitFactor) ? R.m.profitFactor : null, ret: R.m.totalReturn },
        equity: Q.downsample(R.out.equity, 300).map((v) => +v.toFixed(2)) };
    }
    function histList() { return S.get('history', []) || []; }
    function histSave(list) { Q.pruneHistory(list); S.set('history', list); }
    function autoHistory() { if (!st.last) return; const list = histList(); list.unshift(histEntry(st.last, nowName())); histSave(list); }
    function openHistory() {
      let filter = 'all', q = '', sort = 'date'; const picked = new Set();
      const dlg = modal(`<div class="qnt-dlg-h"><b>History</b><button type="button" class="qnt-x" aria-label="${T('Đóng', 'Close')}">✕</button></div><div class="qnt-hbar">
        <select id="qh-f"><option value="all">All</option><option value="backtest">Backtest</option><option value="sweep">Sweep</option><option value="matrix">Matrix</option></select>
        <input id="qh-q" type="search" placeholder="${T('Tìm…', 'Search…')}"><select id="qh-s"><option value="date">Date (${T('ghim trước', 'pinned first')})</option><option value="name">Name A→Z</option><option value="sharpe">Sharpe ↓</option><option value="pnl">PnL ↓</option><option value="dd">MaxDD ↑</option></select>
        <button type="button" class="qnt-btn" data-h="save">${T('Lưu backtest hiện tại', 'Save current backtest')}</button><button type="button" class="qnt-btn" data-h="cmp">${T('So sánh đã chọn', 'Compare selected')}</button><button type="button" class="qnt-btn" data-h="clear">${T('Xoá auto-save', 'Clear auto-saves')}</button></div><div class="qnt-dlg-b" id="qh-list"></div>`, 'qnt-hist');
      const draw = () => {
        let list = histList().filter((h) => (filter === 'all' || h.type === filter) && (!q || (h.name + ' ' + h.config.symbol).toLowerCase().includes(q)));
        const by = { date: (a, b) => (b.pinned - a.pinned) || b.savedAt - a.savedAt, name: (a, b) => a.name.localeCompare(b.name), sharpe: (a, b) => (b.summary.sharpe || 0) - (a.summary.sharpe || 0), pnl: (a, b) => (b.summary.pnl || 0) - (a.summary.pnl || 0), dd: (a, b) => (a.summary.maxDD || 0) - (b.summary.maxDD || 0) };
        list.sort(by[sort]);
        dlg.querySelector('#qh-list').innerHTML = list.length ? `<table class="qnt-table"><thead><tr><th></th><th></th><th>${T('Tên', 'Name')}</th><th>Symbol</th><th>TF</th><th>${T('Khoảng', 'Range')}</th><th>Sharpe</th><th>PnL</th><th>Max DD</th><th>${T('Lệnh', 'Trades')}</th><th></th></tr></thead><tbody>${list.map((h) => `<tr><td><button type="button" class="qnt-ib" data-pin="${h.id}" aria-label="pin">${h.pinned ? '★' : '☆'}</button></td><td><input type="checkbox" data-pick="${h.id}"${picked.has(h.id) ? ' checked' : ''} aria-label="${T('Chọn', 'Select')}"></td><td>${esc(h.name)}</td><td>${esc(h.config.symbol)}</td><td>${h.config.tf}</td><td>${h.config.dateStart} → ${h.config.dateEnd}</td><td>${n2(h.summary.sharpe)}</td><td class="${cls(h.summary.pnl)}">${money(h.summary.pnl || 0)}</td><td>${pc2(h.summary.maxDD)}</td><td>${h.summary.trades}</td><td><button type="button" class="qnt-btn" data-load="${h.id}">Load</button><button type="button" class="qnt-ib" data-del="${h.id}" aria-label="${T('Xoá', 'Delete')}">✕</button></td></tr>`).join('')}</tbody></table>` : `<div class="qnt-empty"><img src="/assets/img/icons3d/bc-empty-state.webp" alt="" width="88" height="88"><p>${T('Chưa có lịch sử — mỗi lần Run sẽ tự lưu ở đây.', 'No history yet — every Run is saved here automatically.')}</p></div>`;
      };
      dlg.querySelector('#qh-f').addEventListener('change', (e) => { filter = e.target.value; draw(); });
      dlg.querySelector('#qh-q').addEventListener('input', (e) => { q = e.target.value.toLowerCase(); draw(); });
      dlg.querySelector('#qh-s').addEventListener('change', (e) => { sort = e.target.value; draw(); });
      dlg.addEventListener('click', (e) => {
        const g = (a) => e.target.closest(`[${a}]`) && e.target.closest(`[${a}]`).getAttribute(a); let list = histList();
        if (g('data-pin')) { const h = list.find((x) => x.id === g('data-pin')); if (h) h.pinned = !h.pinned; histSave(list); draw(); }
        else if (g('data-pick')) { const id = g('data-pick'); if (picked.has(id)) picked.delete(id); else picked.add(id); }
        else if (g('data-del')) { histSave(list.filter((x) => x.id !== g('data-del'))); draw(); }
        else if (g('data-load')) { const h = list.find((x) => x.id === g('data-load')); if (h) { loadConfig(h.config); closeModal(); status(T('Đã nạp cấu hình từ History (chưa chạy lại).', 'Loaded the configuration from History (not re-run).')); } }
        else if (g('data-h') === 'save') { if (st.last) { const nm = root.prompt(T('Tên', 'Name'), st.stratName || 'backtest'); if (nm) { list.unshift(Object.assign(histEntry(st.last, nm), { pinned: true })); histSave(list); draw(); } } }
        else if (g('data-h') === 'clear') { histSave(list.filter((x) => x.pinned || !/^auto:/.test(x.name))); draw(); }
        else if (g('data-h') === 'cmp') { const a = list.filter((x) => picked.has(x.id)).slice(0, 2); if (a.length < 2) return status(T('Tick 2 dòng để so sánh.', 'Tick 2 rows to compare.'), 'err'); dlg.querySelector('#qh-list').insertAdjacentHTML('afterbegin', `<table class="qnt-table qnt-cmp"><thead><tr><th></th>${a.map((h) => `<th>${esc(h.name)}</th>`).join('')}</tr></thead><tbody>${[['Sharpe', 'sharpe', n2], ['PnL', 'pnl', money], ['Return', 'ret', pc2], ['Max DD', 'maxDD', pc2], ['PF', 'pf', n2], ['WR', 'winRate', pc2], ['Trades', 'trades', (v) => v]].map(([l, k, f]) => `<tr><td>${l}</td>${a.map((h) => `<td>${h.summary[k] == null ? '—' : f(h.summary[k])}</td>`).join('')}</tr>`).join('')}</tbody></table>`); }
      });
      draw();
    }
    function loadConfig(c) {
      $('#qnt-sym').value = c.symbol; $('#qnt-tf').value = c.tf; $('#qnt-from').value = c.dateStart; $('#qnt-to').value = c.dateEnd; $('#qnt-cash').value = c.initialCash;
      $('#qnt-slip').value = c.slippageBps / 100; $('#qnt-fee').value = c.feeBps / 100; $('#qnt-fmode').value = c.fundingMode || 'hist'; $('#qnt-fund').value = +(c.fundingRate * 10000 / 100).toFixed(6) || $('#qnt-fund').value; if (c.riskPct != null) $('#qnt-risk').value = +(c.riskPct * 100).toFixed(4);
      if (c.stratCode) { code.value = c.stratCode; S.set('strategy', code.value); gutter(); renderParams(); } saveCosts(); saveTb();
    }

    // ---------------- sweep / matrix / lab / docs ----------------
    async function openSweep() {
      const list = PINE ? PINE.stratParseParams(code.value) : []; if (!list.length) return status(T('Chiến lược chưa khai báo ctx.params để quét.', 'The strategy declares no ctx.params to sweep.'), 'err');
      const dlg = modal(`<div class="qnt-dlg-h"><b>Parameter Sweep</b><button type="button" class="qnt-x" aria-label="${T('Đóng', 'Close')}">✕</button></div><div class="qnt-dlg-b">
        <p class="qnt-muted">${T('Dùng symbol / TF / khoảng ngày hiện tại. Lưới đầy đủ (tối đa 400 tổ hợp) hoặc ngẫu nhiên k mẫu.', 'Uses the current symbol / TF / date range. Full grid (up to 400 combinations) or k random samples.')}</p>
        <table class="qnt-table"><thead><tr><th>Param</th><th>Min</th><th>Max</th><th>Step</th></tr></thead><tbody>${list.map((p) => `<tr><td>${esc(p.name)}</td><td><input type="number" step="any" data-sw="${esc(p.name)}:min" value="${p.def}"></td><td><input type="number" step="any" data-sw="${esc(p.name)}:max" value="${p.def}"></td><td><input type="number" step="any" data-sw="${esc(p.name)}:step" value="${Math.max(1, Math.round(p.def / 5)) || 1}"></td></tr>`).join('')}</tbody></table>
        <div class="qnt-hbar"><label class="qnt-f">Mode <select id="sw-mode"><option value="grid">Grid (full)</option><option value="random">Random (k)</option></select></label><label class="qnt-f">k <input type="number" id="sw-k" value="50" min="1"></label><label class="qnt-f">Objective <select id="sw-obj"><option value="calmar">Calmar</option><option value="sharpe">Sharpe</option><option value="sortino">Sortino</option><option value="profitFactor">PF</option><option value="totalPnl">Total PnL</option><option value="expectancy">Expectancy</option></select></label><button type="button" class="qnt-btn qnt-run" id="sw-go">▶ ${T('Chạy', 'Run')}</button></div><div id="sw-out"></div></div>`, 'qnt-sweep');
      dlg.querySelector('#sw-go').addEventListener('click', async () => {
        if (st.busy) return; const rngs = list.map((p) => { const g = (k) => +dlg.querySelector(`[data-sw="${p.name}:${k}"]`).value; const vals = []; const st0 = g('step') > 0 ? g('step') : 1; for (let v = g('min'); v <= g('max') + 1e-9 && vals.length < 50; v += st0) vals.push(+v.toFixed(8)); return { name: p.name, vals: vals.length ? vals : [p.def] }; });
        let combos = [{}]; for (const r of rngs) combos = combos.flatMap((c) => r.vals.map((v) => Object.assign({}, c, { [r.name]: v })));
        if (dlg.querySelector('#sw-mode').value === 'random') { const k = Math.max(1, +dlg.querySelector('#sw-k').value || 50); combos = combos.sort(() => Math.random() - 0.5).slice(0, k); }
        combos = combos.slice(0, 400); const obj = dlg.querySelector('#sw-obj').value; const out = dlg.querySelector('#sw-out');
        const sym = DATA.resolve($('#qnt-sym').value.trim()); if (!sym) return; readUi(); st.busy = true; setRunBtn();
        try {
          out.textContent = T('Đang tải dữ liệu…', 'Loading data…');
          const bars = await fetchRange(sym.id, st.tf, Date.parse(st.from + 'T00:00:00Z') / 1000, Date.parse(st.to + 'T23:59:59Z') / 1000); const cfg = buildCfg(); if (st.fundingMode === 'hist') cfg.fundingRate = st.fundingPct * 100 / 10000;
          const rows = [];
          for (let i = 0; i < combos.length; i++) { const r = runOn(bars, cfg, { params: combos[i] }); const m = Q.metrics(r.equity, r.trades, { barsPerYear: cfg.barsPerYear, initialCash: cfg.initialCash }); rows.push({ p: combos[i], m }); if (i % 5 === 4) { out.textContent = `${i + 1} / ${combos.length}`; await new Promise((res) => setTimeout(res, 0)); } }
          rows.sort((a, b) => (isFinite(b.m[obj]) ? b.m[obj] : 1e9) - (isFinite(a.m[obj]) ? a.m[obj] : 1e9));
          out.innerHTML = `<div class="qnt-tw"><table class="qnt-table"><thead><tr><th>#</th>${rngs.map((r) => `<th>${esc(r.name)}</th>`).join('')}<th>${obj}</th><th>Sharpe</th><th>PnL</th><th>Max DD</th><th>Trades</th><th></th></tr></thead><tbody>${rows.slice(0, 100).map((r, i) => `<tr><td>${i + 1}</td>${rngs.map((x) => `<td>${r.p[x.name]}</td>`).join('')}<td><b>${n2(r.m[obj])}</b></td><td>${n2(r.m.sharpe)}</td><td class="${cls(r.m.totalPnl)}">${money(r.m.totalPnl)}</td><td>${pc2(r.m.maxDD)}</td><td>${r.m.trades}</td><td><button type="button" class="qnt-btn" data-apply='${esc(JSON.stringify(r.p))}'>${T('Áp dụng', 'Apply')}</button></td></tr>`).join('')}</tbody></table></div>`;
          const hl = histList(); hl.unshift({ id: 'h' + Date.now().toString(36), version: 1, type: 'sweep', name: nowName(), savedAt: Date.now(), pinned: false, config: { symbol: sym.id, tf: st.tf, dateStart: st.from, dateEnd: st.to, initialCash: cfg.initialCash, slippageBps: cfg.slippageBps, feeBps: cfg.feeBps, fundingRate: cfg.fundingRate, fundingMode: st.fundingMode, orderflowDataset: 'none', stratCode: code.value }, summary: Object.assign({ best: rows[0] && rows[0].p }, rows[0] ? { sharpe: rows[0].m.sharpe, pnl: rows[0].m.totalPnl, maxDD: rows[0].m.maxDD, trades: rows[0].m.trades } : {}) }); histSave(hl);
        } catch (e) { out.textContent = '❌ ' + (e.message || e); } finally { st.busy = false; setRunBtn(); }
      });
      dlg.addEventListener('click', (e) => { const b = e.target.closest('[data-apply]'); if (!b || !PINE) return; code.value = PINE.stratInjectParams(code.value, JSON.parse(b.dataset.apply)); S.set('strategy', code.value); gutter(); renderParams(); closeModal(); status(T('Đã áp bộ tham số vào code.', 'Parameters applied to the code.'), 'ok'); });
    }
    async function openMatrix() {
      const dlg = modal(`<div class="qnt-dlg-h"><b>Robustness Matrix</b><button type="button" class="qnt-x" aria-label="${T('Đóng', 'Close')}">✕</button></div><div class="qnt-dlg-b">
        <div class="qnt-hbar"><label class="qnt-chk"><input type="checkbox" data-mx="__draft" checked> ✎ ${T('bản nháp', 'draft')}</label>${Object.keys(TEMPLATES).map((k) => `<label class="qnt-chk"><input type="checkbox" data-mx="${esc(k)}"> ${esc(k)}</label>`).join('')}</div>
        <div class="qnt-hbar">${['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'PAXGUSDT'].map((s, i) => `<label class="qnt-chk"><input type="checkbox" data-ms="${s}"${i === 0 ? ' checked' : ''}> ${s.replace('USDT', '')}</label>`).join('')} · ${['1h', '4h', '1d'].map((t, i) => `<label class="qnt-chk"><input type="checkbox" data-mt="${t}"${i < 2 ? ' checked' : ''}> ${t}</label>`).join('')}
          <label class="qnt-f">Objective <select id="mx-obj"><option value="calmar">Calmar</option><option value="sharpe">Sharpe</option><option value="sortino">Sortino</option><option value="profitFactor">PF</option><option value="totalReturn">Total Return %</option></select></label><button type="button" class="qnt-btn qnt-run" id="mx-go">▶ ${T('Chạy', 'Run')}</button></div><div id="mx-out"></div></div>`, 'qnt-matrix');
      dlg.querySelector('#mx-go').addEventListener('click', async () => {
        if (st.busy) return; readUi(); const strats = [...dlg.querySelectorAll('[data-mx]:checked')].map((x) => x.dataset.mx); const syms = [...dlg.querySelectorAll('[data-ms]:checked')].map((x) => x.dataset.ms); const tfs = [...dlg.querySelectorAll('[data-mt]:checked')].map((x) => x.dataset.mt);
        const obj = dlg.querySelector('#mx-obj').value; const out = dlg.querySelector('#mx-out'); const rows = []; st.busy = true; setRunBtn();
        try {
          for (const s of syms) for (const tf of tfs) {
            out.textContent = `${s} ${tf}…`; const bars = await fetchRange(s, tf, Date.parse(st.from + 'T00:00:00Z') / 1000, Date.parse(st.to + 'T23:59:59Z') / 1000); if (!bars.length) continue;
            const cfg = Object.assign(buildCfg(), Q.uiToEngine({ slippagePct: st.slippagePct, feePct: st.feePct, fundingPct: st.fundingPct, fundingMode: st.fundingMode === 'hist' ? 'flat' : st.fundingMode, tf, riskPct: st.riskPct }));
            for (const k of strats) { try { const r = Q.run({ bars, code: k === '__draft' ? code.value : TEMPLATES[k], cfg, IND, makeTa: PINE && PINE.makeTa, makePine: PINE && PINE.makePine }); const m = Q.metrics(r.equity, r.trades, { barsPerYear: cfg.barsPerYear, initialCash: cfg.initialCash }); rows.push({ k: k === '__draft' ? '✎ draft' : k, s, tf, m }); } catch (e) { rows.push({ k, s, tf, err: e.message }); } }
            await new Promise((res) => setTimeout(res, 0));
          }
          out.innerHTML = `<div class="qnt-tw"><table class="qnt-table"><thead><tr><th>Strategy</th><th>Symbol</th><th>TF</th><th>${obj}</th><th>Sharpe</th><th>Return</th><th>Max DD</th><th>Trades</th></tr></thead><tbody>${rows.map((r) => (r.err ? `<tr><td>${esc(r.k)}</td><td>${r.s}</td><td>${r.tf}</td><td colspan="5" class="dn">${esc(r.err)}</td></tr>` : `<tr><td>${esc(r.k)}</td><td>${r.s}</td><td>${r.tf}</td><td><b class="${cls(r.m[obj])}">${obj === 'totalReturn' ? pc2(r.m[obj]) : n2(r.m[obj])}</b></td><td>${n2(r.m.sharpe)}</td><td class="${cls(r.m.totalReturn)}">${pc2(r.m.totalReturn)}</td><td>${pc2(r.m.maxDD)}</td><td>${r.m.trades}</td></tr>`)).join('')}</tbody></table></div>`;
          const ok = rows.filter((r) => !r.err); const hl = histList(); hl.unshift({ id: 'h' + Date.now().toString(36), version: 1, type: 'matrix', name: nowName(), savedAt: Date.now(), pinned: false, config: { symbol: syms.join(','), tf: tfs.join(','), dateStart: st.from, dateEnd: st.to, initialCash: st.initialCash, slippageBps: 0, feeBps: 0, fundingRate: 0, stratCode: code.value }, summary: { trades: ok.reduce((a, r) => a + r.m.trades, 0), sharpe: ok.length ? ok.reduce((a, r) => a + r.m.sharpe, 0) / ok.length : 0, pnl: ok.reduce((a, r) => a + r.m.totalPnl, 0), maxDD: ok.length ? Math.max(...ok.map((r) => r.m.maxDD)) : 0 } }); histSave(hl);
        } catch (e) { out.textContent = '❌ ' + (e.message || e); } finally { st.busy = false; setRunBtn(); }
      });
    }
    async function openLab() {
      readUi(); const dlg = modal(`<div class="qnt-dlg-h"><b>Market Lab</b><button type="button" class="qnt-x" aria-label="${T('Đóng', 'Close')}">✕</button></div><div class="qnt-dlg-b"><p class="qnt-muted">${T('Đặc tính thị trường — chỉ MÔ TẢ, không DỰ ĐOÁN.', 'Market characteristics — DESCRIPTIVE, not PREDICTIVE.')}</p>
        <div class="qnt-hbar"><label class="qnt-f">Symbol <input id="lab-sym" list="qnt-syms" value="${esc(st.sym)}"></label><label class="qnt-f">TF <select id="lab-tf">${Q.TFS.map((t) => `<option${t === st.tf ? ' selected' : ''}>${t}</option>`).join('')}</select></label><label class="qnt-f">From <input type="date" id="lab-from" value="${st.from}"></label><label class="qnt-f">To <input type="date" id="lab-to" value="${st.to}"></label><button type="button" class="qnt-btn qnt-run" id="lab-go">▶ ${T('Phân tích', 'Analyse')}</button></div><div id="lab-out"></div></div>`, 'qnt-lab');
      const go = async () => {
        const out = dlg.querySelector('#lab-out'); const sym = DATA.resolve(dlg.querySelector('#lab-sym').value.trim()); const tf = dlg.querySelector('#lab-tf').value; if (!sym) return;
        $('#qnt-from').value = dlg.querySelector('#lab-from').value; $('#qnt-to').value = dlg.querySelector('#lab-to').value; saveTb();
        out.textContent = T('Đang tải…', 'Loading…');
        try {
          const bars = await fetchRange(sym.id, tf, Date.parse(dlg.querySelector('#lab-from').value + 'T00:00:00Z') / 1000, Date.parse(dlg.querySelector('#lab-to').value + 'T23:59:59Z') / 1000); const r = Q.marketLab(bars, Q.BARS_PER_YEAR[tf]);
          const hv = r.hurst == null ? '—' : r.hurst.toFixed(3); const hText = r.hurst == null ? '' : r.hurst > 0.55 ? T('xu hướng / bền vững', 'trending / persistent') : r.hurst < 0.45 ? T('đảo chiều về trung bình', 'mean-reverting') : T('gần bước ngẫu nhiên', 'close to a random walk');
          out.innerHTML = `<div class="qnt-tiles">${[tile(T('Số lợi suất', 'Returns'), r.n), tile(T('Lợi suất TB / năm', 'Mean return / yr'), pc2(r.meanAnn), cls(r.meanAnn)), tile(T('Biến động / năm', 'Volatility / yr'), pc2(r.volAnn)), tile('Hurst (R/S)', hv + (hText ? ` · ${hText}` : '')), tile(T('Tự tương quan lag 1', 'Autocorrelation lag 1'), n2(r.ac1, 3)), tile(T('Cụm biến động (|r| lag 1)', 'Vol clustering (|r| lag 1)'), n2(r.acAbs1, 3)), tile('Skew', n2(r.skew)), tile(T('Đuôi dày (excess kurtosis)', 'Fat tails (excess kurtosis)'), n2(r.exKurt)), tile(T('% nến > 3σ', '% bars beyond 3σ'), pc2(r.tail3)), tile(T('% nến tăng', '% up bars'), pc2(r.upPct))].join('')}</div>`;
        } catch (e) { out.textContent = '❌ ' + (e.message || e); }
      };
      dlg.querySelector('#lab-go').addEventListener('click', go);
    }
    function openDocs() {
      modal(`<div class="qnt-dlg-h"><b>📚 ${T('Quant — tài liệu API', 'Quant — API reference')}</b><button type="button" class="qnt-x" aria-label="${T('Đóng', 'Close')}">✕</button></div><div class="qnt-dlg-b qnt-docs">
        <h4>${T('Cấu trúc chiến lược', 'Strategy contract')}</h4><pre>function onInit(ctx) { ctx.params.len = 20; }   // ${T('khai báo tham số (hiện ở bảng Params)', 'declare parameters (shown in the Params table)')}
function onBar(bar, ctx) { /* ${T('chạy mỗi nến', 'runs on every bar')} */ }</pre>
        <h4>${T('Lệnh', 'Orders')}</h4><p><code>buy_market(size?, sl?, tp?)</code> <code>sell_market(…)</code> — ${T('khớp ở giá mở của nến kế tiếp ± trượt giá; lệnh ngược chiều đóng vị thế trước (flip). size bỏ trống: theo Risk(%) nếu có SL, nếu không thì 1× vốn.', 'fill at the next bar open ± slippage; the opposite side closes the position first (flip). Empty size: Risk(%) sizing when an SL is given, else 1× equity.')}</p>
        <p><code>buy_limit(price, size?, sl?, tp?)</code> <code>sell_limit</code> — ${T('khớp ở min(open, limit) (mua) không trượt giá, hết hạn sau 5 nến.', 'fill at min(open, limit) (buy) with no slippage, expire after 5 bars.')} <code>buy_stop</code> <code>sell_stop</code> — ${T('khớp ở max(open, stop) (mua) cộng trượt giá.', 'fill at max(open, stop) (buy) plus slippage.')}</p>
        <p><code>close_all()</code> <code>close_partial(frac)</code> <code>cancel_all()</code> <code>set_sl(p)</code> <code>set_tp(p)</code> — ${T('SL bị gap qua sẽ thoát ở giá mở (sl_gap). SL và TP cùng nến: xét nến nhỏ hơn trước, nếu vẫn mơ hồ thì mức gần giá mở thắng.', 'A gapped SL exits at the open (sl_gap). SL and TP in the same bar: finer bars decide first, then the level nearer the open.')}</p>
        <h4>${T('Khối lượng & trạng thái', 'Sizing & state')}</h4><p><code>risk_size(sl, riskFrac?, entry?)</code> = equity·risk / |entry − SL|, ${T('tối đa đòn bẩy 50×', 'capped at 50× leverage')}. <code>size_fixed_pct(p)</code> <code>position()</code> <code>equity()</code> <code>cash()</code> <code>bar_idx()</code> <code>n_bars()</code> <code>hour()</code> <code>day_of_week()</code> <code>funding()</code></p>
        <h4>ctx.ta</h4><p><code>sma ema wma rma hma dema tema vwma linreg rsi cci roc williams_r mfi obv atr tr stdev highest lowest vwap macd bbands keltner donchian stoch adx supertrend psar aroon crossover crossunder change</code> — ${T('trả về giá trị tại nến hiện tại (NaN khi chưa đủ dữ liệu).', 'return the value at the current bar (NaN while warming up).')}</p>
        <h4>Debug & plots</h4><p><code>log(…)</code> <code>watch(name, v)</code> <code>assert(cond, msg)</code> <code>plot(name, v, color)</code></p>
        <h4>${T('Chi phí', 'Costs')}</h4><p>${T('Phí = |notional| × Fee% mỗi chiều. Funding mỗi 8 giờ: cash += −side × size × close × rate (rate > 0 thì Long trả). “Lịch sử” dùng funding thật của Binance cho BTC/ETH/SOL.', 'Fee = |notional| × Fee% per side. Funding every 8 hours: cash += −side × size × close × rate (longs pay when rate > 0). “Historical” uses real Binance funding for BTC/ETH/SOL.')}</p>
        <h4>Apply to Chart</h4><p>${T('Mở biểu đồ với chiến lược trong #strat= (base64, không gửi lên máy chủ). Biểu đồ dùng cùng onInit/onBar, ctx.ta, buy_market/sell_market/close_all, plot.', 'Opens the chart with the strategy in #strat= (base64, never sent to a server). The chart runs the same onInit/onBar, ctx.ta, buy_market/sell_market/close_all, plot.')}</p></div>`, 'qnt-docdlg');
    }
    function openVersions() {
      const all = S.get('strats', {}) || {}; const e = all[st.stratName]; const vs = e && typeof e === 'object' ? e.versions || [] : [];
      const dlg = modal(`<div class="qnt-dlg-h"><b>Strategy Versions — ${esc(st.stratName || T('(chưa lưu)', '(unsaved)'))}</b><button type="button" class="qnt-x" aria-label="${T('Đóng', 'Close')}">✕</button></div><div class="qnt-dlg-b">${vs.length ? `<table class="qnt-table"><tbody>${vs.slice().reverse().map((v, i) => `<tr><td>${new Date(v.ts).toLocaleString(L === 'vi' ? 'vi-VN' : 'en-US')}</td><td>${v.code.length} ${T('ký tự', 'chars')}</td><td><button type="button" class="qnt-btn" data-v="${vs.length - 1 - i}">${T('Nạp', 'Load')}</button><button type="button" class="qnt-btn" data-diff="${vs.length - 1 - i}">Diff</button></td></tr>`).join('')}</tbody></table><div id="qv-diff"></div>` : `<p class="qnt-muted">${T('Chưa có phiên bản — bấm 💾 để lưu.', 'No versions yet — press 💾 to save.')}</p>`}</div>`);
      dlg.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-v]'); if (b) { code.value = vs[+b.dataset.v].code; S.set('strategy', code.value); gutter(); renderParams(); closeModal(); return; }
        const d = ev.target.closest('[data-diff]'); if (d) { const a = vs[+d.dataset.diff].code.split('\n'), c = code.value.split('\n'); const n = Math.max(a.length, c.length); dlg.querySelector('#qv-diff').innerHTML = `<div class="qnt-diff"><pre>${Array.from({ length: n }, (_, i) => `<span class="${a[i] !== c[i] ? 'dn' : ''}">${esc(a[i] == null ? '' : a[i])}</span>`).join('\n')}</pre><pre>${Array.from({ length: n }, (_, i) => `<span class="${a[i] !== c[i] ? 'up' : ''}">${esc(c[i] == null ? '' : c[i])}</span>`).join('\n')}</pre></div>`; }
      });
    }
    function saveStrat(asNew) {
      let name = st.stratName; if (asNew || !name) { name = (root.prompt(T('Tên chiến lược', 'Strategy name'), name || 'My strategy') || '').trim(); if (!name) return; }
      const all = S.get('strats', {}) || {}; let e = all[name]; if (typeof e === 'string') e = { current: e, versions: [{ ts: Date.now(), code: e }] }; e = e || { current: '', versions: [] };
      e.current = code.value; e.versions.push({ ts: Date.now(), code: code.value }); if (e.versions.length > 30) e.versions.splice(0, e.versions.length - 30); all[name] = e;
      S.set('strats', all); st.stratName = name; S.set('last-named-slot', name); $('#qnt-strat').innerHTML = tplOpts(); $('#qnt-strat').value = 'mine:' + name; status(T('Đã lưu “', 'Saved “') + name + '”', 'ok');
    }
    function format() {
      let depth = 0; const out = code.value.replace(/\t/g, '  ').split('\n').map((ln) => { const s = ln.trim(); if (!s) return ''; const open = (s.match(/[{([]/g) || []).length, close = (s.match(/[})\]]/g) || []).length; if (/^[})\]]/.test(s)) depth = Math.max(0, depth - 1); const r = '  '.repeat(depth) + s; depth = Math.max(0, depth + open - close + (/^[})\]]/.test(s) ? 1 : 0)); return r; });
      code.value = out.join('\n').replace(/\n{3,}/g, '\n\n'); S.set('strategy', code.value); gutter();
    }
    function applyToChart() {
      if (st.busy) return status(T('Đợi backtest xong rồi hãy Apply to Chart.', 'Wait for the backtest to finish before Apply to Chart.'), 'err');
      const pre = Q.precheck(code.value, L); if (!pre.ok) return status(`❌ Compile FAIL${pre.line ? ` (line ${pre.line})` : ''}: ${pre.msg}`, 'err');
      if (!pre.fns.onBar) return status(T('Biểu đồ cần onBar(bar, ctx) — evaluateBatch chưa chạy được trên biểu đồ.', 'The chart needs onBar(bar, ctx) — evaluateBatch does not run on the chart yet.'), 'err');
      const url = `/${L}/tools/chart` + Q.encodeStrat(code.value);
      if (typeof ctx.applyStrategy === 'function') { ctx.applyStrategy(code.value); status('📈 ' + T('Đã áp chiến lược lên biểu đồ.', 'Strategy applied to the chart.'), 'ok'); return; }
      root.open(url, '_blank', 'noopener'); status('📈 ' + T('Đã mở biểu đồ với chiến lược — đổi symbol/TF trên biểu đồ để chạy lại như chỉ báo.', 'Opened the chart with the strategy — change symbol/TF there to re-run it as an indicator.'), 'ok');
    }

    // ---------------- events ----------------
    on($('#qnt-strat'), 'change', (e) => {
      const v = e.target.value; if (!v) return;
      if (v.startsWith('tpl:')) { code.value = TEMPLATES[v.slice(4)]; st.stratName = ''; }
      else if (v.startsWith('mine:')) { const n = v.slice(5); const s = (S.get('strats', {}) || {})[n]; code.value = typeof s === 'string' ? s : s ? s.current : code.value; st.stratName = n; S.set('last-named-slot', n); }
      S.set('strategy', code.value); gutter(); renderParams();
    });
    on($('#qnt-file'), 'change', async (e) => { const f = e.target.files && e.target.files[0]; if (!f) return; const txt = await f.text(); S.set('pending-import', { name: f.name, at: Date.now() }); code.value = txt; S.set('strategy', txt); S.del('pending-import'); gutter(); renderParams(); status(T('Đã nhập ', 'Imported ') + f.name, 'ok'); e.target.value = ''; });
    on(app, 'click', (e) => {
      const a = e.target.closest('[data-act]'); if (!a || !app.contains(a) || a.closest('.qnt-dlg')) return;
      switch (a.dataset.act) {
        case 'run': if (st.busy) { status(T('Đang chạy — chờ xong lượt này.', 'Running — wait for this pass to finish.')); return; } runBacktest(); break;
        case 'debug': runBacktest({ debug: true }); break; case 'stats': openStats(); break; case 'history': openHistory(); break; case 'sweep': openSweep(); break; case 'matrix': openMatrix(); break; case 'lab': openLab(); break; case 'docs': openDocs(); break;
        case 'apply': applyToChart(); break; case 'import': $('#qnt-file').click(); break;
        case 'compile': { const p = Q.precheck(code.value, L); if (p.ok) status('✅ Compile OK', 'ok'); else { status(`❌ Compile FAIL${p.line ? ` (line ${p.line})` : ''}: ${p.msg}`, 'err'); if (p.line) gotoLine(p.line); } break; }
        case 'format': format(); break; case 'save': saveStrat(false); break; case 'saveas': saveStrat(true); break; case 'versions': openVersions(); break;
        case 'delete': { if (!st.stratName) return; if (!root.confirm(T('Xoá chiến lược “', 'Delete strategy “') + st.stratName + '”?')) return; const all = S.get('strats', {}) || {}; delete all[st.stratName]; S.set('strats', all); st.stratName = ''; S.del('last-named-slot'); $('#qnt-strat').innerHTML = tplOpts(); break; }
        case 'reload': { const v = $('#qnt-strat').value; code.value = v.startsWith('tpl:') ? TEMPLATES[v.slice(4)] : TEMPLATES['SMA Crossover']; S.set('strategy', code.value); gutter(); renderParams(); break; }
        case 'undo': code.focus(); document.execCommand('undo'); break; case 'redo': code.focus(); document.execCommand('redo'); break;
        case 'latest': { const d = new Date(); $('#qnt-to').value = d.toISOString().slice(0, 10); saveTb(); status(`To = ${$('#qnt-to').value} (last bar)`); break; }
        case 'roundtrip': { const p = Q.ROUNDTRIP_PRESET; $('#qnt-fee').value = p.fee; $('#qnt-slip').value = p.slippage; $('#qnt-fund').value = p.funding; $('#qnt-fmode').value = p.fundingMode; $('#qnt-fund').disabled = true; saveCosts(); break; }
        case 'reset': { const d = Q.DEFAULTS; $('#qnt-tf').value = d.tf; $('#qnt-from').value = d.from; $('#qnt-to').value = d.to; $('#qnt-cash').value = d.initialCash; $('#qnt-slip').value = d.slippagePct; $('#qnt-fee').value = d.feePct; $('#qnt-fmode').value = d.fundingMode; $('#qnt-fund').value = d.fundingPct; $('#qnt-fund').disabled = true; $('#qnt-risk').value = d.riskPct; saveCosts(); saveTb(); break; }
        case 'replay': { const s = DATA.resolve($('#qnt-sym').value.trim()); const k = s && s.short ? s.short.toLowerCase() : 'btc'; ctx.go('training', { tsym: k }); break; }
        default: break;
      }
    });
    const escKey = (e) => { if (e.key === 'Escape' && !$('#qnt-modal').hidden) closeModal(); };
    if (typeof ctx.onKey === 'function') ctx.onKey(escKey); else on(document, 'keydown', escKey);

    if (!LWC || !DATA) { el.innerHTML = `<p class="qnt-muted">${T('Thiếu thư viện biểu đồ.', 'Chart library missing.')}</p>`; return { destroy() {} }; }
    initCharts(); ctx.onTheme(retheme);
    if (st.stratName && (S.get('strats', {}) || {})[st.stratName]) $('#qnt-strat').value = 'mine:' + st.stratName;
    el._qnt = { st: () => st, run: runBacktest, openStats, openHistory, openSweep, openMatrix, openLab, openDocs, applyToChart, code: () => code.value, setCode: (c) => { code.value = c; gutter(); renderParams(); } };
    return { destroy() { try { pc && pc.remove(); ec && ec.remove(); } catch (e) { /* noop */ } el.innerHTML = ''; } };
  }

  let inst = null;
  const def = { id: 'quant', mount(el, ctx) { inst = mount(el, ctx); }, unmount() { if (inst) inst.destroy(); inst = null; } };
  (root.BCHub && typeof root.BCHub.register === 'function') ? root.BCHub.register(def) : (root.BCHubQueue = root.BCHubQueue || []).push(def);
})(typeof self !== 'undefined' ? self : this);
