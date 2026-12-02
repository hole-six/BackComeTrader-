// nginx config for the chart sign-in gate (deploy/nginx-backcomtrader.vn.conf, synced from the server).
// Static checks always run. The real `nginx -t` runs on the VPS only when BCT_NGINX_SSH is set, e.g.
//   BCT_NGINX_SSH="-i ~/.ssh/backcomtrader_deploy root@14.225.255.110" node --test server/test/index.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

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

describe('nginx: chart sign-in gate', { skip: !existsSync(CONF) && 'deploy/nginx-backcomtrader.vn.conf not found' }, () => {
  const src = existsSync(CONF) ? readFileSync(CONF, 'utf8') : '';
  const code = src.replace(/#[^\n]*/g, '');

  test('braces balance', () => {
    let depth = 0;
    for (const ch of code) { if (ch === '{') depth++; if (ch === '}') depth--; assert.ok(depth >= 0); }
    assert.equal(depth, 0);
  });

  test('the chart pages (VI + EN, with or without a trailing slash / index.html) go through auth_request', () => {
    const b = block(src, '~ ^/(vi|en)/tools/chart(/|/index\\.html)?$');
    assert.ok(b, 'chart location present');
    assert.match(b, /auth_request\s+\/_bct_auth_check;/);
    assert.match(b, /error_page\s+401\s+=\s+@chart_login;/);
    assert.doesNotMatch(b, /add_header/, 'add_header here would drop the server-level security headers');
    const re = /^\/(vi|en)\/tools\/chart(\/|\/index\.html)?$/;
    for (const p of ['/vi/tools/chart', '/en/tools/chart', '/vi/tools/chart/', '/en/tools/chart/index.html']) assert.ok(re.test(p), p);
    for (const p of ['/vi/tools', '/vi/tools/chart.md', '/vi/tools/charts', '/assets/js/pages/chart.js']) assert.ok(!re.test(p), p);
  });

  test('the auth subrequest is internal, body-less and points at GET /api/auth/check', () => {
    const b = block(src, '= /_bct_auth_check');
    assert.ok(b);
    assert.match(b, /internal;/);
    assert.match(b, /proxy_pass\s+http:\/\/127\.0\.0\.1:4700\/api\/auth\/check;/);
    assert.match(b, /proxy_pass_request_body\s+off;/);
    assert.match(b, /proxy_set_header\s+X-Real-IP\s+\$remote_addr;/, 'per-visitor rate limits, not 127.0.0.1');
  });

  test('401 is turned into the API login redirect that keeps the original URL', () => {
    const b = block(src, '@chart_login');
    assert.ok(b);
    assert.match(b, /rewrite\s+\^\s+\/api\/auth\/gate\s+break;/);
    assert.match(b, /proxy_set_header\s+X-Original-URI\s+\$request_uri;/);
  });

  test('nginx -t on the server', { skip: !process.env.BCT_NGINX_SSH && 'set BCT_NGINX_SSH to run nginx -t on the VPS' }, () => {
    const args = [...process.env.BCT_NGINX_SSH.split(/\s+/).filter(Boolean), 'nginx -t 2>&1'];
    const out = execFileSync('ssh', args, { encoding: 'utf8', timeout: 30_000 });
    assert.match(out, /syntax is ok/);
    assert.match(out, /test is successful/);
  });
});
