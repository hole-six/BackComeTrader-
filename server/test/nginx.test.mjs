// nginx config for public charts and protected resources.
// Static checks always run. The real `nginx -t` runs on the VPS only when BCT_NGINX_SSH is set, e.g.
//   BCT_NGINX_SSH="-i ~/.ssh/backcomtrader_deploy root@14.225.255.110" node --test server/test/index.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { NEW_LANG_CODES } from '../lib/langs.mjs';
import { checkAll } from '../../scripts/sync-lang-lists.mjs';

const CONF = new URL('../../deploy/nginx-backcomtrader.vn.conf', import.meta.url);

/** The body of the first `location <spec> {` block (brace-matched). */
function block(src, spec) {
  const i = src.indexOf(`location ${spec} {`);
  if (i < 0) return null;
  let depth = 0;
  for (let j = src.indexOf('{', i); j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}' && --depth === 0) return src.slice(i, j + 1);
  }
  return null;
}

describe('nginx: public chart and protected resources', { skip: !existsSync(CONF) && 'deploy/nginx-backcomtrader.vn.conf not found' }, () => {
  const src = existsSync(CONF) ? readFileSync(CONF, 'utf8') : '';
  const code = src.replace(/^[ \t]*#[^\n]*/gm, '');

  test('braces balance', () => {
    let depth = 0;
    for (const ch of code) { if (ch === '{') depth++; if (ch === '}') depth--; assert.ok(depth >= 0); }
    assert.equal(depth, 0);
  });

  test('the Vietnamese and English chart pages are public', () => {
    const b = block(src, '~ ^/(vi|en)/tools/chart(/|/index\\.html)?$');
    assert.ok(b, 'chart location present');
    assert.doesNotMatch(b, /auth_request|error_page\s+401/);
    assert.doesNotMatch(b, /add_header/, 'add_header here would drop the server-level security headers');
    const re = /^\/(vi|en)\/tools\/chart(\/|\/index\.html)?$/;
    for (const p of ['/vi/tools/chart', '/en/tools/chart', '/vi/tools/chart/', '/en/tools/chart/index.html']) assert.ok(re.test(p), p);
    for (const p of ['/vi/tools', '/vi/tools/chart.md', '/vi/tools/charts', '/assets/js/pages/chart.js']) assert.ok(!re.test(p), p);
  });

  test('partner resources check eligibility while signal files check sign-in', () => {
    const resources = block(src, `~ ^/((${['vi', ...NEW_LANG_CODES].join('|')})/)?app/(hoc-vien|academy|trade-quy|vps)(/|$)`);
    const signals = block(src, '^~ /data/hub/signals/');
    assert.match(resources, /auth_request\s+\/_bct_resource_check;/);
    assert.match(resources, /error_page\s+403\s+=\s+@resource_access;/);
    assert.match(signals, /auth_request\s+\/_bct_signal_check;/);
    assert.match(signals, /private, no-store/);
    const signalAuth = block(src, '= /_bct_signal_check');
    assert.match(signalAuth, /internal;/);
    assert.match(signalAuth, /proxy_pass\s+http:\/\/127\.0\.0\.1:4700\/api\/auth\/check;/);
  });

  test('the auth subrequest is internal, body-less and points at GET /api/auth/resource', () => {
    const b = block(src, '= /_bct_resource_check');
    assert.ok(b);
    assert.match(b, /internal;/);
    assert.match(b, /proxy_pass\s+http:\/\/127\.0\.0\.1:4700\/api\/auth\/resource;/);
    assert.match(b, /proxy_pass_request_body\s+off;/);
    assert.match(b, /proxy_set_header\s+X-Real-IP\s+\$remote_addr;/, 'per-visitor rate limits, not 127.0.0.1');
  });

  test('401 is turned into the API login redirect that keeps the original URL', () => {
    const b = block(src, '@resource_login');
    assert.ok(b);
    assert.match(b, /rewrite\s+\^\s+\/api\/auth\/gate\s+break;/);
    assert.match(b, /proxy_set_header\s+X-Original-URI\s+\$request_uri;/);
  });

  test('language lists (home redirect, /go/, editorial, academy, admin, app gate) are the whole registry (vi and en first, then registry order)', () => {
    const rule = (re) => [...src.matchAll(re)].map((m) => m[1]);
    const all = ['vi', 'en', ...NEW_LANG_CODES].join('|'), nonVi = ['vi', ...NEW_LANG_CODES].join('|'), nonEn = NEW_LANG_CODES.join('|');
    assert.deepEqual(rule(/\?<home_lang>([a-z|]+)\)/g), [nonEn]);
    assert.deepEqual(rule(/\?<editorial_locale>([a-z|]+)\)/g), [all, all]);
    assert.deepEqual(rule(/\?<hv_lang>([a-z|]+)\)/g), [nonVi]);
    assert.deepEqual(rule(/\?<adm_lang>([a-z|]+)\)/g), [nonEn]);
    assert.equal((src.match(/\^\/\(\?:(?:[a-z]{2}\|)+[a-z]{2}\)\/go\/\w+\$/g) || []).length, 6, 'six /<code>/go/<target> shortcuts');
  });

  test('every language list of the static files is in step with src/config/langs.mjs (scripts/sync-lang-lists.mjs --check)', () => {
    const { drift } = checkAll();
    assert.deepEqual(drift, [], 'run: node scripts/sync-lang-lists.mjs');
  });

  test('nginx -t on the server', { skip: !process.env.BCT_NGINX_SSH && 'set BCT_NGINX_SSH to run nginx -t on the VPS' }, () => {
    const args = [...process.env.BCT_NGINX_SSH.split(/\s+/).filter(Boolean), 'nginx -t 2>&1'];
    const out = execFileSync('ssh', args, { encoding: 'utf8', timeout: 30_000 });
    assert.match(out, /syntax is ok/);
    assert.match(out, /test is successful/);
  });
});
