// REA brokers area: write capture-browser-scenario input files (launch mode, overlays pre-dismissed).
// Usage: node devtools/rea-brokers-scenarios.cjs <outDir>
const fs = require('fs');
const path = require('path');
const EXE = 'C:/Users/AnhDuong/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const lit = (v) => ({ source: 'literal', value: String(v) });
const css = (selector) => ({ kind: 'css', selector });
let n = 0;
const click = (sel, id) => ({ step_id: id || `c${++n}`, action: 'click', locator: css(sel), timeout_ms: 20000 });
const fill = (sel, v, id) => ({ step_id: id || `f${++n}`, action: 'fill', locator: css(sel), value: lit(v), timeout_ms: 20000 });
const wait = (sel, id) => ({ step_id: id || `w${++n}`, action: 'wait_for', locator: css(sel), state: 'visible', timeout_ms: 90000 });
const pause = (ms) => ({ step_id: `p${++n}`, action: 'wait_for_timeout', duration_ms: ms });
function scenario(url, actions, lang) {
  return {
    browser: { mode: 'launch', executable_path: EXE },
    start_url: { url },
    environment: { viewport: { width: 1280, height: 900, device_scale_factor: 1 }, locale: lang === 'vi' ? 'vi-VN' : 'en-US', timezone: 'Asia/Ho_Chi_Minh', color_scheme: 'dark', reduced_motion: 'reduce', service_workers: 'block' },
    storage: { cookies: [], local_storage: [{ origin: 'https://backcom.io', entries: [{ name: 'bc_disc_v1', value: lit(Date.now()) }, { name: 'bc_riskbar_v1', value: lit('1') }, { name: 'bc_turbo_bar_until', value: lit(Date.now() + 864e5 * 30) }] }], session_storage: [] },
    actions,
    capture: { after_each_step: ['accessibility'], at_end: ['url', 'storage', 'history'], events: ['console', 'page-errors', 'network'], network: { request_body: true, response_body: false, header_values: false } },
    command_timeout_ms: 180000,
  };
}
const C = '.bk4-calc';
const S = {
  'vi-exness-calc': scenario('https://backcom.io/vi/broker/exness', [
    wait(C, 'wait-calc'), click(`${C} .bk4-chip-btn:nth-of-type(2)`, 'chip-50'), fill(`${C} input.bk4-num`, 123, 'lots-123'),
    click(`${C} > div:first-child > div:nth-child(1) button[role=combobox]`, 'open-tier'), click(`${C} .bk4-menu[data-open] li:nth-child(2)`, 'pick-pro'),
    click(`${C} > div:first-child > div:nth-child(2) button[role=combobox]`, 'open-symbol'), click(`${C} .bk4-menu[data-open] li:nth-child(7)`, 'pick-eurusd'),
    click(`${C} .bk4-calc-out li:nth-child(3) .bk4-cmpbar`, 'cmp-raw'), pause(600),
    click('#bk2-cta a[data-tab]', 'tab-existing'), pause(500),
  ], 'vi'),
  'vi-hfm-none': scenario('https://backcom.io/vi/broker/hfm', [
    wait(C, 'wait-calc'), click(`${C} > div:first-child > div:nth-child(2) button[role=combobox]`, 'open-symbol'), click(`${C} .bk4-menu[data-open] li:nth-child(2)`, 'pick-xag'), pause(500),
  ], 'vi'),
  'en-okx-calc': scenario('https://backcom.io/en/exchange/okx', [
    wait(C, 'wait-calc'), click(`${C} > div:first-child > div:nth-child(1) .bk4-chip-btn:nth-of-type(1)`, 'vol-100k'), fill(`${C} input.bk4-num[step="0.005"]`, '0.04', 'rate-0.04'), fill(`${C} input.bk4-num[step="1000"]`, '2500000', 'vol-2.5m'), pause(500),
  ], 'en'),
  'vi-broker-hub': scenario('https://backcom.io/vi/broker', [
    wait('.bkh-bar', 'wait-hub'), click('.bkh-bar .bkh-chips:nth-of-type(1) button:nth-of-type(3)', 'sort-gold'),
    click('.bkh-bar .bkh-chips:nth-of-type(2) button:nth-of-type(1)', 'filter-daily'), fill('.bkh-bar input.bkh-q', 'xm', 'search-xm'), fill('.bkh-bar input.bkh-q', '', 'search-clear'),
    click('.bkh-bar .bkh-toggle', 'toggle-normal'), click('li.bkh-row:first-child .bkh-check', 'select-first'), pause(500),
  ], 'vi'),
  'en-exchange-hub': scenario('https://backcom.io/en/exchange', [
    wait('.bkh-bar', 'wait-hub'), click('.bkh-bar .bkh-chips:nth-of-type(1) button:nth-of-type(3)', 'sort-fast'), click('.bkh-bar .bkh-chips:nth-of-type(2) button:nth-of-type(2)', 'filter-two'),
    click('div.rounded-3xl:has(#cx-vol) .bk4-chip-btn:nth-of-type(2)', 'rate-maker'), pause(500),
  ], 'en'),
  'vi-compare-sort': scenario('https://backcom.io/vi/so-sanh-hoan-phi-cac-san', [
    wait('section.bct-tool table', 'wait-table'), click('section.bct-tool thead th:nth-child(4) button', 'sort-max'), click('section.bct-tool thead th:nth-child(1) button', 'sort-name'), click('section.bct-tool thead th:nth-child(5) button', 'sort-freq'), pause(300),
  ], 'vi'),
};
const out = process.argv[2];
for (const [k, v] of Object.entries(S)) fs.writeFileSync(path.join(out, k + '.json'), JSON.stringify(v, null, 1));
console.log(Object.keys(S).join(' '));
