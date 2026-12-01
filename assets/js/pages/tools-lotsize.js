/* T4-tools: Position Size Calculator — exact port of backcom.io's lot-size logic (chunk 77036).
   pip/contract per symbol, USD-base pairs need the current price, lots floored to 0.01. */
(function (root) {
  'use strict';
  var PRODUCTS = [
    { sym: 'EURUSD', pip: 1e-4, contract: 1e5, base: 'EUR', quote: 'USD', dec: 5 },
    { sym: 'GBPUSD', pip: 1e-4, contract: 1e5, base: 'GBP', quote: 'USD', dec: 5 },
    { sym: 'AUDUSD', pip: 1e-4, contract: 1e5, base: 'AUD', quote: 'USD', dec: 5 },
    { sym: 'NZDUSD', pip: 1e-4, contract: 1e5, base: 'NZD', quote: 'USD', dec: 5 },
    { sym: 'USDJPY', pip: 0.01, contract: 1e5, base: 'USD', quote: 'JPY', dec: 3 },
    { sym: 'USDCHF', pip: 1e-4, contract: 1e5, base: 'USD', quote: 'CHF', dec: 5 },
    { sym: 'USDCAD', pip: 1e-4, contract: 1e5, base: 'USD', quote: 'CAD', dec: 5 },
    { sym: 'XAUUSD', pip: 0.1, contract: 100, base: 'XAU', quote: 'USD', dec: 2 },
  ];
  function money(n) { return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  // tolerant number parser (accepts "10.000,5", "10,000", "1,5" ...) — same rules as the source
  function num(v, kind) {
    var s = String(v).replace(/[^\d.,-]/g, '');
    if (kind === 'balance') {
      var e = /^(-?\d{1,3}(?:\.\d{3})+)(?:,(\d+))?$/.exec(s);
      if (e) { var t = parseFloat(e[1].replace(/\./g, '') + (e[2] ? '.' + e[2] : '')); return isFinite(t) ? t : 0; }
    }
    var l = /^(-?\d*),(\d+)$/.exec(s);
    if (l && (kind === 'percent' || kind === 'rate' || l[2].length !== 3)) { var r = parseFloat((l[1] || '0') + '.' + l[2]); return isFinite(r) ? r : 0; }
    var n = parseFloat(String(v).replace(/[^\d.-]/g, ''));
    return isFinite(n) ? n : 0;
  }
  function pipValueUsd(p, rate) { if (p.base === 'USD') { var r = rate || 0; return r > 0 ? p.pip * p.contract / r : 0; } return p.pip * p.contract; }
  function calc(i) {
    var p = i.product, bal = i.balance, risk = i.riskPct, rate = i.rate;
    var riskAmount = bal * risk / 100;
    var dist = i.mode === 'pip' ? (i.pips || 0) * p.pip : Math.abs((i.entry || 0) - (i.stop || 0));
    var pv = pipValueUsd(p, rate);
    var lossPerLot = dist / p.pip * pv;
    var raw = lossPerLot > 0 ? riskAmount / lossPerLot : 0;
    var lots = Math.floor(raw * 100) / 100;
    var w = null;
    if (!(bal > 0)) w = 'balance';
    else if (!(risk > 0)) w = 'risk';
    else if (!(dist > 0)) w = 'stopLoss';
    else if (p.base === 'USD' && !((rate || 0) > 0)) w = 'rate';
    else if (raw < 0.01) w = 'belowMin';
    else if (risk > 2) w = 'riskHigh';
    return { lots: lots, rawLots: raw, riskAmount: riskAmount, pipValueUsd: pv, pipValueAtSize: pv * lots, stopDistance: dist, lossPerLot: lossPerLot,
      lossAtStop: lots * lossPerLot, warning: w, valid: bal > 0 && risk > 0 && dist > 0 && lossPerLot > 0, units: lots * p.contract, unitLabel: p.sym === 'XAUUSD' ? 'oz' : p.base };
  }
  var WARN = { balance: 'warnBalance', risk: 'warnRisk', stopLoss: 'warnStopLoss', rate: 'warnRate', belowMin: 'warnBelowMin', riskHigh: 'warnRiskHigh' };
  var PH = { XAUUSD: ['2650.00', '2645.00'], USDJPY: ['150.000', '149.800'] };
  var RATE_PH = { USDJPY: '150.000', USDCHF: '0.88000', USDCAD: '1.38000' };
  root.BCLOT = { PRODUCTS: PRODUCTS, calc: calc, num: num };

  if (typeof document === 'undefined') return;
  function boot() {
    var el = document.querySelector('[data-lot-root]');
    if (!el) return;
    var M = JSON.parse(document.getElementById('lot-config').textContent).m;
    var $ = function (s) { return el.querySelector(s); };
    var rates = { USDJPY: '150.00' };
    var st = { sym: 'XAUUSD', balance: '10,000', risk: '1', mode: 'pip', pips: '50', entry: '', stop: '' };
    var balIn = $('[data-k=balance]'), riskIn = $('[data-k=risk]'), symIn = $('[data-k=sym]'), pipsIn = $('[data-k=pips]'),
      entryIn = $('[data-k=entry]'), stopIn = $('[data-k=stop]'), rateIn = $('[data-k=rate]');
    function product() { for (var i = 0; i < PRODUCTS.length; i++) if (PRODUCTS[i].sym === st.sym) return PRODUCTS[i]; return PRODUCTS[7]; }
    function render() {
      var p = product();
      var input = { product: p, balance: num(st.balance, 'balance'), riskPct: num(st.risk, 'percent'), mode: st.mode, pips: num(st.pips, 'pips'),
        entry: num(st.entry, 'price'), stop: num(st.stop, 'price'), rate: num(rates[p.sym] || '', 'rate') };
      var r = calc(input);
      var rp = num(st.risk, 'percent');
      el.querySelectorAll('[data-risk]').forEach(function (b) { b.setAttribute('aria-pressed', String(Number(b.dataset.risk) === rp)); });
      el.querySelectorAll('[data-mode]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.mode === st.mode)); });
      $('[data-pane=pip]').hidden = st.mode !== 'pip';
      $('[data-pane=price]').hidden = st.mode !== 'price';
      $('[data-k=pipunit]').textContent = p.sym === 'XAUUSD' ? 'pip (0.1)' : 'pip';
      var ph = PH[p.sym] || ['1.08500', '1.08300'];
      entryIn.placeholder = ph[0]; stopIn.placeholder = ph[1];
      $('[data-pane=rate]').hidden = p.base !== 'USD';
      $('[data-k=ratesym]').textContent = '(' + p.sym + ')';
      rateIn.placeholder = RATE_PH[p.sym] || '';
      $('[data-out=lots]').textContent = r.valid ? r.lots.toFixed(2) : '0.00';
      $('[data-out=units]').textContent = r.valid ? (p.sym === 'XAUUSD' ? 'lot  ·  ' + r.units.toFixed(2) + ' oz' : 'lot  ·  ' + Math.round(r.units).toLocaleString('en-US') + ' ' + r.unitLabel) : 'lot';
      var warn = r.warning ? M[WARN[r.warning]].replace('{symbol}', p.sym) : '';
      var w = $('[data-out=warn]');
      w.innerHTML = warn ? '<p class="lot-warn"></p>' : '';
      if (warn) w.firstChild.textContent = warn;
      $('[data-out=riskAmount]').textContent = money(r.riskAmount);
      $('[data-out=pipValue]').textContent = r.valid ? money(r.pipValueAtSize) : money(0);
      $('[data-out=stopDistance]').textContent = !r.valid ? '0' : st.mode === 'pip' ? num(st.pips, 'pips') + ' pip'
        : r.stopDistance.toLocaleString('en-US', { minimumFractionDigits: Math.min(p.dec, 2), maximumFractionDigits: p.dec });
      $('[data-out=lossIfStopped]').textContent = r.valid ? money(r.lossAtStop) : money(0);
    }
    balIn.addEventListener('input', function () { st.balance = balIn.value; render(); });
    balIn.addEventListener('blur', function () { var v = num(st.balance, 'balance'); if (v > 0) { st.balance = v.toLocaleString('en-US'); balIn.value = st.balance; render(); } });
    riskIn.addEventListener('input', function () { st.risk = riskIn.value; render(); });
    el.querySelectorAll('[data-risk]').forEach(function (b) { b.addEventListener('click', function () { st.risk = b.dataset.risk; riskIn.value = st.risk; render(); }); });
    symIn.addEventListener('change', function () { st.sym = symIn.value; rateIn.value = rates[st.sym] || ''; render(); });
    el.querySelectorAll('[data-mode]').forEach(function (b) { b.addEventListener('click', function () { st.mode = b.dataset.mode; render(); }); });
    pipsIn.addEventListener('input', function () { st.pips = pipsIn.value; render(); });
    entryIn.addEventListener('input', function () { st.entry = entryIn.value; render(); });
    stopIn.addEventListener('input', function () { st.stop = stopIn.value; render(); });
    rateIn.addEventListener('input', function () { rates[st.sym] = rateIn.value; render(); });
    rateIn.value = rates[st.sym] || '';
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : globalThis);
