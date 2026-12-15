// scripts/sync-lang-lists.mjs: the language lists of nginx / deploy.yml / server/lib/langs.mjs are rewritten from the registry.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { syncText, checkAll, FILES } from '../../scripts/sync-lang-lists.mjs';
import { NEW_LANG_CODES } from '../lib/langs.mjs';

const NEW = NEW_LANG_CODES.join('|');

describe('syncText regions', () => {
  test('new / vi+new / vi+en+new rewrite every alternation of three or more registry codes, in registry order', () => {
    const src = [
      '# BCT-LANGS-BEGIN new',
      'location ~ ^/(?<home_lang>ko|fr|id)(?:/|/index.html)$ { return 301 /$home_lang; }',
      '# BCT-LANGS-END',
      '# BCT-LANGS-BEGIN vi+new',
      'rewrite ^/(?:(?:vi|ko|fr)/)?app/x$ /y;',
      '# BCT-LANGS-END',
      '# BCT-LANGS-BEGIN vi+en+new',
      'location ~ ^/(?<l>vi|en|ko)/(?<c>blog|library/books)$ {',
      '# BCT-LANGS-END',
    ].join('\n');
    const out = syncText(src, { live: [] }).text.split('\n');
    assert.equal(out[1], `location ~ ^/(?<home_lang>${NEW})(?:/|/index.html)$ { return 301 /$home_lang; }`);
    assert.equal(out[4], `rewrite ^/(?:(?:vi|${NEW})/)?app/x$ /y;`);
    assert.equal(out[7], `location ~ ^/(?<l>vi|en|${NEW})/(?<c>blog|library/books)$ {`);
  });
  test('two-code alternations, non-language words and lines outside a region are left alone', () => {
    const src = ['location ~ ^/(vi|en)/tools/chart$ {', '# BCT-LANGS-BEGIN new', 'x ^/(vi|en)/a/(hoc-vien|academy|vps)(/|$) y', '# BCT-LANGS-END', 'a|b|c ko|fr|id'].join('\n');
    const out = syncText(src, { live: [] }).text;
    assert.equal(out, src, 'nothing to change inside, nothing outside');
  });
  test('words:new rewrites the shell for-loop list', () => {
    const src = ['# BCT-LANGS-BEGIN words:new', '  for l in ko fr id; do echo "$l"; done', '# BCT-LANGS-END'].join('\n');
    assert.equal(syncText(src, { live: [] }).text.split('\n')[1], `  for l in ${NEW.replace(/\|/g, ' ')}; do echo "$l"; done`);
  });
  test('the rewrite is idempotent and keeps CRLF files CRLF', () => {
    const src = ['# BCT-LANGS-BEGIN new', 'a ^/(?:ko|fr|id)/go$', '# BCT-LANGS-END', ''].join('\r\n');
    const once = syncText(src, { live: [] }).text;
    assert.ok(once.includes('\r\n') && !/(?<!\r)\n/.test(once));
    assert.equal(syncText(once, { live: [] }).text, once);
  });
  test('an unknown region name or a missing END is an error, never a silent no-op', () => {
    assert.throws(() => syncText('# BCT-LANGS-BEGIN nope\nx\n# BCT-LANGS-END', { live: [] }), /unknown region/);
    assert.throws(() => syncText('# BCT-LANGS-BEGIN new\nx', { live: [] }), /no BCT-LANGS-END/);
  });
});

describe('the committed files', () => {
  test('every file carries at least one region and none has drifted from the registry', () => {
    const { drift, files } = checkAll();
    assert.deepEqual(drift, []);
    assert.equal(files.length, FILES.length);
    for (const f of files) assert.match(f.text, /BCT-LANGS-BEGIN/, f.rel);
  });
});
