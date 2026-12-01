// Build + run one REA capture-browser-scenario (launch mode, own headless browser, cleaned up by REA).
// Usage: node devtools/rea-promos-scen.cjs <name> <url> <actionsJsonFile|-> [--bodies] [--mobile] [--light]
// Writes docs/research/rea/promos/scenarios/<name>.json and evidence docs/research/rea/promos/<name>-scenario.json
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const [name, url, actFile, ...flags] = process.argv.slice(2);
const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'docs/research/rea/promos');
const extra = actFile && actFile !== '-' ? JSON.parse(fs.readFileSync(actFile, 'utf8')) : [];
const mobile = flags.includes('--mobile');
const scen = {
  browser: { mode: 'launch', executable_path: 'C:/Users/AnhDuong/AppData/Local/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-win64/chrome-headless-shell.exe', headless: true },
  start_url: { url },
  command_timeout_ms: 60000,
  environment: {
    viewport: mobile ? { width: 390, height: 844, device_scale_factor: 1 } : { width: 1440, height: 900, device_scale_factor: 1 },
    locale: url.includes('/en') ? 'en-US' : 'vi-VN', timezone: 'Asia/Ho_Chi_Minh',
    color_scheme: flags.includes('--light') ? 'light' : 'dark', reduced_motion: 'no-preference', service_workers: 'block',
  },
  actions: [
    { step_id: 'settle', action: 'wait_for_timeout', duration_ms: 2500 },
    { step_id: 'disclaimerOk', timeout_ms: 8000, action: 'click', locator: { kind: 'css', selector: '#bcdc-ok' } },
    { step_id: 'disclaimerGone', timeout_ms: 8000, action: 'wait_for', locator: { kind: 'css', selector: '#bcdc' }, state: 'hidden' },
    ...extra,
    { step_id: 'final', action: 'wait_for_timeout', duration_ms: 400 },
  ],
  capture: {
    after_each_step: ['url', 'accessibility'],
    at_end: ['url', 'dom', 'storage', 'history'],
    events: ['network', 'console', 'page-errors'],
    network: { request_body: false, response_body: flags.includes('--bodies'), header_values: flags.includes('--bodies') },
    limits: flags.includes('--bodies') ? {
      max_network_body_bytes: 2097152, max_network_body_allocation_bytes: 33554432,
      max_events: 10000, max_event_allocation_bytes: 4194304, max_total_event_allocation_bytes: 16777216,
      max_network_transactions: 1024, max_network_header_allocation_bytes: 1048576, max_network_metadata_allocation_bytes: 1048576,
    } : undefined,
  },
};
if (!scen.capture.limits) delete scen.capture.limits;
const scenFile = path.join(outDir, 'scenarios', name + '.json');
fs.writeFileSync(scenFile, JSON.stringify(scen, null, 1));
const ev = path.join(outDir, name + '-scenario.json');
if (fs.existsSync(ev)) fs.unlinkSync(ev);
try {
  const out = execFileSync('bash', ['devtools/rea.sh', 'capture-browser-scenario', scenFile, '--detail', 'summary', '--evidence_output', ev], { cwd: root, encoding: 'utf8', timeout: 280000, maxBuffer: 64 << 20 });
  const lines = out.split('\n');
  const st = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^\s+step_id: (.*)$/);
    if (m) { const s = (lines[i + 2] || '').trim(); const e = (lines[i + 3] || '').trim(); st.push(`${m[1]}: ${s} ${e.startsWith('error: null') ? '' : e.slice(0, 200)}`); }
  }
  console.log(st.join('\n'));
  console.log('evidence', ev, fs.existsSync(ev) ? fs.statSync(ev).size : 'missing');
} catch (e) {
  console.error('FAILED', (e.stdout || '').slice(0, 3000), (e.stderr || '').slice(0, 1000));
}
