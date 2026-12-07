// Owner rule: the word "forex" is never shown; links, enum values, queries and classes keep their spelling.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanText, cleanHtml, cleanJs, cleanJson } from '../lib/no-forex.mjs';

test('readable text uses CFD', () => {
  assert.equal(cleanText('Sàn Forex uy tín'), 'Sàn CFD uy tín');
  assert.equal(cleanText('Forex & CFD'), 'CFD');
  assert.equal(cleanText('thị trường ngoại hối (Forex).'), 'thị trường ngoại hối.');
  assert.equal(cleanText('/vi/forex-la-gi forex_connections forexfactory.com'), '/vi/forex-la-gi forex_connections forexfactory.com');
});

test('HTML: text and readable attributes change, links and classes do not', () => {
  assert.equal(cleanHtml('<a class="forex card" href="/blog/forex" title="Forex">Forex</a>'), '<a class="forex card" href="/blog/forex" title="CFD">CFD</a>');
});

test('scripts: values, queries and code stay', () => {
  for (const src of ["const forex = o.broker_type === 'forex';", 'const q = `SELECT * FROM x WHERE broker_type = \'forex\'`;', "const re = /forex/i; audit('forex.' + s);"]) assert.equal(cleanJs(src), src);
  assert.equal(cleanJs("L('Kết nối Forex', 'Forex links')"), "L('Kết nối CFD', 'CFD links')");
  assert.deepEqual(cleanJson({ type: 'forex', label: 'Forex', url: '/forex' }), { type: 'forex', label: 'CFD', url: '/forex' });
});
