// Flow: backcom.io/en homepage — calculator in crypto mode, market tabs order, compare rows, EN chrome differences.
const base = require('./home-vi.cjs');
process.env.FLOW_LANG = 'en';
const calc = base.steps[0].read.calc;
const compare = base.steps[0].read.compare;
module.exports = {
  viewport: { width: 1440, height: 900 },
  clearStorage: true,
  steps: [
    { id: 'load', do: 'goto', url: 'https://backcom.io/en', ms: 4000, read: { calc, compare, chrome: base.steps[0].read.chrome, faq: `JSON.stringify({faqMore: !!document.getElementById('bc-faq-more'), details: document.querySelectorAll('main details').length, rb: !!document.getElementById('bc-rb')})`, hydrated: `JSON.stringify(!!Object.keys(document.getElementById('bc-calc-lots')||{}).find(k=>k.startsWith('__react')))` } },
    { id: 'disclaimer-ok', do: 'click', sel: '#bcdc-ok', ms: 400 },
    { id: 'vol-home', do: 'press', sel: '#bc-calc-lots', key: 'Home', ms: 1000, read: { calc } },
    { id: 'vol-right', do: 'press', sel: '#bc-calc-lots', key: 'ArrowRight', ms: 1000, read: { calc } },
    { id: 'vol-pageup-x5', do: 'eval', js: `(()=>{return 1})()` },
    { id: 'vol-50', do: 'press', sel: '#bc-calc-lots', key: 'PageUp', ms: 300 },
    { id: 'vol-60', do: 'press', sel: '#bc-calc-lots', key: 'PageUp', ms: 300 },
    { id: 'vol-70', do: 'press', sel: '#bc-calc-lots', key: 'PageUp', ms: 300 },
    { id: 'vol-80', do: 'press', sel: '#bc-calc-lots', key: 'PageUp', ms: 300 },
    { id: 'vol-90', do: 'press', sel: '#bc-calc-lots', key: 'PageUp', ms: 1000, read: { calc } },
    { id: 'vol-end', do: 'press', sel: '#bc-calc-lots', key: 'End', ms: 1000, read: { calc } },
    { id: 'chip-binance', do: 'click', sel: 'button.bcx-chip >> nth=3', ms: 1000, read: { calc } },
    { id: 'chip-gate', do: 'click', sel: 'button.bcx-chip >> nth=6', ms: 1000, read: { calc } },
    { id: 'vol-home-gate', do: 'press', sel: '#bc-calc-lots', key: 'Home', ms: 1000, read: { calc } },
    { id: 'market-tabs', do: 'eval', js: `JSON.stringify([...document.querySelectorAll('#san [role=tablist]:not([aria-orientation]) [role=tab]')].map(b=>b.textContent+':'+b.getAttribute('aria-selected')))` },
    { id: 'market-forex', do: 'click', sel: '#san [role=tablist]:not([aria-orientation]) [role=tab] >> nth=1', ms: 400, read: { s: `JSON.stringify({sel: [...document.querySelectorAll('#san [role=tablist]:not([aria-orientation]) [role=tab]')].map(b=>b.textContent+':'+b.getAttribute('aria-selected')), visibleCard: document.querySelector('#san [role=tabpanel]:not([hidden]) article:not([hidden]) h3')?.textContent})` } },
    { id: 'compare-200', do: 'click', sel: '.cmp [role=radio] >> nth=2', ms: 300, read: { compare } },
    { id: 'compare-10', do: 'click', sel: '.cmp [role=radio] >> nth=0', ms: 300, read: { compare } }
  ]
};
