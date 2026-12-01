// REA brokers area: drive the live backcom.io calculators / tables with harmless inputs and record the
// rendered outputs (ground truth for test-vectors.json). Launches ONE headless chromium, closes it at the end.
// Usage: node devtools/rea-brokers-measure.cjs <outJson> [flowName...]
const { chromium } = require('playwright');
const fs = require('fs');

const T = 15000;
const settle = (p, ms = 250) => p.waitForTimeout(ms);

async function setNative(loc, value) {
  await loc.evaluate((el, v) => {
    const proto = Object.getPrototypeOf(el);
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, String(v));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

// ---------- forex RebateCalc ----------
async function fxRead(page) {
  return page.evaluate(() => {
    const r = document.querySelector('.bk4-calc');
    const q = (s) => r.querySelector(s);
    const txt = (e) => (e ? e.innerText.replace(/\s+/g, ' ').trim() : null);
    const seg = [...r.querySelectorAll('.bk4-seg-btn')];
    const picks = [...r.querySelectorAll('button[role=combobox]')];
    return {
      tierUi: seg.length ? 'segmented' : 'combobox',
      tier: seg.length ? txt(seg.find((b) => b.getAttribute('aria-pressed') === 'true')) : txt(picks[0]),
      symbol: txt(picks[picks.length - 1]),
      lotsInput: q('input.bk4-num')?.value,
      range: q('input[type=range]')?.value,
      rangeP: q('.bk4-rangewrap')?.style.getPropertyValue('--p'),
      bubble: txt(q('.bk4-bubble')),
      chips: [...r.querySelectorAll('.bk4-chip-btn')].map((b) => [txt(b), b.getAttribute('aria-pressed')]),
      month: txt(q('.bk4-big')),
      year: txt(q('.bk4-calc-out p.text-lead')),
      formula: txt(q('.bk4-formula')),
      none: q('.bk4-big') ? null : txt(q('.bk4-calc-out p.text-body')),
      cmp: [...r.querySelectorAll('.bk4-cmpbar')].map((b) => ({ text: txt(b), pressed: b.getAttribute('aria-pressed'), fill: b.querySelector('.bk4-fill')?.style.transform })),
      cta: q('a.bk2-cta') ? { href: q('a.bk2-cta').getAttribute('href'), target: q('a.bk2-cta').getAttribute('target'), rel: q('a.bk2-cta').getAttribute('rel'), text: txt(q('a.bk2-cta')) } : null,
    };
  });
}
async function fxOpts(page, which) {
  const picks = page.locator('.bk4-calc button[role=combobox]');
  const n = await picks.count();
  if (!n) return null;
  const btn = which === 'tier' ? picks.first() : picks.last();
  if (which === 'tier' && n < 2) return null;
  await btn.click({ timeout: T });
  await settle(page);
  const opts = await page.evaluate(() => [...document.querySelectorAll('.bk4-menu[data-open] .bk4-opt')].map((o) => ({ text: o.innerText.replace(/\s+/g, ' ').trim(), selected: o.getAttribute('aria-selected'), hot: o.querySelector('.bk4-opt-meta')?.classList.contains('is-hot') || false })));
  await page.keyboard.press('Escape');
  await settle(page);
  return opts;
}
async function fxPick(page, which, label) {
  const seg = page.locator('.bk4-calc .bk4-seg-btn');
  if (which === 'tier' && (await seg.count())) {
    await seg.filter({ hasText: label }).first().click({ timeout: T });
  } else {
    const picks = page.locator('.bk4-calc button[role=combobox]');
    const btn = which === 'tier' ? picks.first() : picks.last();
    await btn.dispatchEvent('click');
    await settle(page, 150);
    await page.locator('.bk4-menu[data-open] .bk4-opt').filter({ hasText: label }).first().dispatchEvent('click');
  }
  await settle(page);
}
async function fxFlow(page, url, steps) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.locator('.bk4-calc').first().waitFor({ state: 'visible', timeout: 60000 });
  await settle(page, 800);
  const err = (e) => 'ERR ' + e.message.split('\n')[0];
  const out = { url, initial: await fxRead(page), tierOptions: await fxOpts(page, 'tier').catch(err), symbolOptions: await fxOpts(page, 'symbol').catch(err), steps: [] };
  for (const s of steps) {
    try {
      if (s.chip) await page.locator('.bk4-calc .bk4-chip-btn').filter({ hasText: new RegExp(`^${s.chip} `) }).first().click({ timeout: T });
      if (s.lots !== undefined) await page.locator('.bk4-calc input.bk4-num').first().fill(String(s.lots), { timeout: T });
      if (s.range !== undefined) await setNative(page.locator('.bk4-calc input[type=range]').first(), s.range);
      if (s.tier) await fxPick(page, 'tier', s.tier);
      if (s.symbol) await fxPick(page, 'symbol', s.symbol);
      if (s.cmp !== undefined) await page.locator('.bk4-calc .bk4-cmpbar').nth(s.cmp).click({ timeout: T });
      await settle(page, 300);
      out.steps.push({ input: s, output: await fxRead(page) });
    } catch (e) {
      out.steps.push({ input: s, error: e.message.split('\n')[0] });
    }
  }
  return out;
}

// ---------- crypto RebateCalc ----------
async function cxRead(page) {
  return page.evaluate(() => {
    const r = document.querySelector('.bk4-calc');
    const txt = (e) => (e ? e.innerText.replace(/\s+/g, ' ').trim() : null);
    const nums = [...r.querySelectorAll('input.bk4-num')];
    const out = r.querySelector('.bk4-calc-out');
    return {
      volume: nums[0]?.value,
      rate: nums[1]?.value,
      chips: [...r.querySelectorAll('.bk4-chip-btn')].map((b) => [txt(b), b.getAttribute('aria-pressed')]),
      fees: txt(out.querySelector('p:first-child span:last-child')),
      result: txt(out.querySelector('.bk4-big')),
      lines: [...out.querySelectorAll('ul li')].map(txt),
    };
  });
}
async function cxFlow(page, url, steps) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.locator('.bk4-calc').first().waitFor({ state: 'visible', timeout: 60000 });
  await settle(page, 800);
  const out = { url, initial: await cxRead(page), steps: [] };
  for (const s of steps) {
    try {
      if (s.volChip) await page.locator('.bk4-calc .bk4-chip-btn').filter({ hasText: new RegExp(`^\\${s.volChip}$`) }).first().click({ timeout: T });
      if (s.rateChip) await page.locator('.bk4-calc .bk4-chip-btn').filter({ hasText: new RegExp(`^${s.rateChip.replace('.', '\\.')}%$`) }).first().click({ timeout: T });
      if (s.volume !== undefined) await page.locator('.bk4-calc input.bk4-num').nth(0).fill(String(s.volume), { timeout: T });
      if (s.rate !== undefined) await page.locator('.bk4-calc input.bk4-num').nth(1).fill(String(s.rate), { timeout: T });
      await settle(page, 300);
      out.steps.push({ input: s, output: await cxRead(page) });
    } catch (e) {
      out.steps.push({ input: s, error: e.message.split('\n')[0] });
    }
  }
  return out;
}

// ---------- hub tables (FxTable / CxTable) ----------
async function hubRead(page) {
  return page.evaluate(() => {
    const txt = (e) => (e ? e.innerText.replace(/\s+/g, ' ').trim() : null);
    const bar = document.querySelector('.bkh-bar');
    const groups = [...bar.querySelectorAll('.bkh-chips')].map((g) => ({ label: txt(g.querySelector('span')), chips: [...g.querySelectorAll('button')].map((b) => [txt(b), b.getAttribute('aria-pressed')]) }));
    const table = document.querySelector('.bkh-table');
    return {
      count: txt(bar.querySelector('[aria-live]')),
      toggle: bar.querySelector('.bkh-toggle')?.getAttribute('aria-pressed') ?? null,
      groups,
      groupLabels: [...table.querySelectorAll('.bkh-group')].map(txt),
      rows: [...table.querySelectorAll('li.bkh-row')].map((li) => ({
        name: txt(li.querySelector('[data-a=name] a')),
        sel: li.querySelector('.bkh-check')?.getAttribute('aria-pressed'),
        selDisabled: li.querySelector('.bkh-check')?.disabled || false,
        gold: txt(li.querySelector('[data-a=gold]')),
        total: txt(li.querySelector('[data-a=total]')),
        cta: li.querySelector('[data-a=act] a.bk2-cta')?.getAttribute('href') || null,
        existing: li.querySelector('[data-a=act] span a:last-child')?.getAttribute('href') || null,
      })),
      empty: txt(table.querySelector('.border-dashed p')),
      footer: [...document.querySelectorAll('.bkh-table + div p')].map(txt),
      cmpbar: txt(document.querySelector('.bkh-cmpbar')),
      cmpCards: [...document.querySelectorAll('#hub-cmp dl')].map((dl) => txt(dl.parentElement)),
    };
  });
}
async function hubFlow(page, url, steps) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.locator('.bkh-bar').first().waitFor({ state: 'visible', timeout: 60000 });
  await settle(page, 800);
  const out = { url, initial: await hubRead(page), steps: [] };
  for (const s of steps) {
    try {
      if (s.sort) await page.locator('.bkh-bar .bkh-chips').nth(0).locator('button').filter({ hasText: s.sort }).first().click({ timeout: T });
      if (s.filter) await page.locator('.bkh-bar .bkh-chips').nth(1).locator('button').filter({ hasText: s.filter }).first().click({ timeout: T });
      if (s.q !== undefined) await page.locator('.bkh-bar input.bkh-q').fill(s.q, { timeout: T });
      if (s.toggle) await page.locator('.bkh-bar .bkh-toggle').click({ timeout: T });
      if (s.select) await page.locator('li.bkh-row').filter({ has: page.locator(`[data-a=name] a:text-is("${s.select}")`) }).locator('.bkh-check').click({ timeout: T });
      if (s.openCompare) await page.locator('.bkh-cmpbar .bk2-cta').dispatchEvent('click');
      if (s.clear) await page.locator('.bkh-cmpbar button').last().dispatchEvent('click');
      if (s.reset) await page.locator('.bkh-table .border-dashed button').click({ timeout: T });
      if (s.pick) await page.locator('button', { hasText: s.pick }).first().click({ timeout: T });
      if (s.fxCalcChip) await page.locator('div.rounded-3xl:has(ol) .bk4-chip-btn').filter({ hasText: new RegExp(`^${s.fxCalcChip} `) }).first().click({ timeout: T });
      await settle(page, 350);
      const o = await hubRead(page);
      if (s.readFxCalc) o.fxCalc = await fxCalcRead(page);
      out.steps.push({ input: s, output: o });
    } catch (e) {
      out.steps.push({ input: s, error: e.message.split('\n')[0] });
    }
  }
  return out;
}
async function fxCalcRead(page) {
  return page.evaluate(() => {
    const txt = (e) => (e ? e.innerText.replace(/\s+/g, ' ').trim() : null);
    const box = [...document.querySelectorAll('div.rounded-3xl')].find((d) => d.querySelector('ol') && d.querySelector('.bk4-chip-btn') && !d.querySelector('#cx-vol'));
    if (!box) return null;
    return {
      chips: [...box.querySelectorAll('.bk4-chip-btn')].map((b) => [txt(b), b.getAttribute('aria-pressed')]),
      mode: txt(box.querySelector('.sm\\:ml-auto')),
      rows: [...box.querySelectorAll('ol li')].map((li) => ({ text: txt(li), bar: li.querySelector('.bkh-track span')?.style.width, cls: li.querySelector('.bkh-track span')?.className })),
    };
  });
}

// ---------- CxCalc (/en/exchange) ----------
async function cxCalcRead(page) {
  return page.evaluate(() => {
    const txt = (e) => (e ? e.innerText.replace(/\s+/g, ' ').trim() : null);
    const vol = document.getElementById('cx-vol');
    const box = vol.closest('div.rounded-3xl');
    return {
      slider: vol.value,
      ariaValueText: vol.getAttribute('aria-valuetext'),
      out: txt(box.querySelector('output')),
      rates: [...box.querySelectorAll('.bk4-chip-btn')].map((b) => [txt(b), b.getAttribute('aria-pressed')]),
      dl: [...box.querySelectorAll('dl > div')].map(txt),
      rows: [...box.querySelectorAll('ol li')].map(txt),
    };
  });
}
async function cxCalcFlow(page, url, steps) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.locator('#cx-vol').waitFor({ state: 'attached', timeout: 60000 });
  await settle(page, 800);
  const out = { url, initial: await cxCalcRead(page), steps: [] };
  for (const s of steps) {
    try {
      if (s.slider !== undefined) await setNative(page.locator('#cx-vol'), s.slider);
      if (s.rate) await page.locator('#cx-vol').locator('xpath=ancestor::div[contains(@class,"rounded-3xl")][1]').locator('.bk4-chip-btn').filter({ hasText: s.rate }).first().click({ timeout: T });
      await settle(page, 300);
      out.steps.push({ input: s, output: await cxCalcRead(page) });
    } catch (e) {
      out.steps.push({ input: s, error: e.message.split('\n')[0] });
    }
  }
  return out;
}

// ---------- compare page table ----------
async function cmpRead(page) {
  return page.evaluate(() => {
    const txt = (e) => (e ? e.innerText.replace(/\s+/g, ' ').trim() : null);
    const t = document.querySelector('section.bct-tool table');
    return {
      caption: txt(t.querySelector('caption')),
      ths: [...t.querySelectorAll('thead th')].map((th) => ({ text: txt(th), sort: th.getAttribute('aria-sort') })),
      rows: [...t.querySelectorAll('tbody tr')].map((tr) => [...tr.querySelectorAll('td,th')].map(txt).filter(Boolean).slice(0, 6).join(' | ')),
      status: txt(document.querySelector('section.bct-tool [role=status]')),
    };
  });
}
async function cmpFlow(page, url, clicks) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.locator('section.bct-tool table').waitFor({ state: 'visible', timeout: 60000 });
  await settle(page, 800);
  const out = { url, initial: await cmpRead(page), steps: [] };
  for (const c of clicks) {
    try {
      await page.locator('section.bct-tool thead th button').filter({ hasText: c }).first().click({ timeout: T });
      await settle(page, 250);
      out.steps.push({ input: { click: c }, output: await cmpRead(page) });
    } catch (e) {
      out.steps.push({ input: { click: c }, error: e.message.split('\n')[0] });
    }
  }
  return out;
}

const FLOWS = {
  'vi-exness': (p) => fxFlow(p, 'https://backcom.io/vi/broker/exness', [
    { chip: 50 }, { chip: 200 }, { lots: 123 }, { lots: 0 }, { lots: -5 }, { lots: 100001 }, { lots: 2.5 }, { lots: 750 }, { range: 500 }, { range: 1 },
    { lots: 10, tier: 'Pro' }, { symbol: 'EUR/USD' }, { cmp: 2 }, { tier: 'Standard Cent', symbol: 'Vàng' }, { lots: 1000 }, { lots: 0.5 },
  ]),
  'en-xm': (p) => fxFlow(p, 'https://backcom.io/en/broker/xm', [{ chip: 50 }, { tier: 'Ultra' }, { symbol: 'EUR/USD' }, { cmp: 0 }, { lots: 7 }]),
  'vi-hfm': (p) => fxFlow(p, 'https://backcom.io/vi/broker/hfm', [{ symbol: 'Bạc' }, { tier: 'Premium' }, { chip: 200 }]),
  'vi-tickmill': (p) => fxFlow(p, 'https://backcom.io/vi/broker/tickmill', [{ tier: 'Raw' }, { symbol: 'Forex' }, { tier: 'Classic' }]),
  'vi-vtmarkets': (p) => fxFlow(p, 'https://backcom.io/vi/broker/vtmarkets', [{ tier: 'MVP' }, { lots: 33 }]),
  'en-okx': (p) => cxFlow(p, 'https://backcom.io/en/exchange/okx', [{ volChip: '$100K' }, { volChip: '$10M' }, { rateChip: '0.02' }, { rateChip: '0.10' }, { volume: 2500000, rate: 0.04 }, { volume: -1 }, { volume: 1e13 }, { rate: 1.5 }, { rate: 0.005, volume: 999 }]),
  'en-binance': (p) => cxFlow(p, 'https://backcom.io/en/exchange/binance', [{ volChip: '$10M' }, { rateChip: '0.02' }, { volume: 12345, rate: 0.1 }]),
  'en-bitunix': (p) => cxFlow(p, 'https://backcom.io/en/exchange/bitunix', [{ volChip: '$100K' }]),
  'vi-broker-hub': (p) => hubFlow(p, 'https://backcom.io/vi/broker', [
    { sort: 'Điểm', readFxCalc: true }, { sort: 'Hoàn vàng' }, { sort: 'Nạp thấp' }, { sort: 'A–Z' }, { sort: 'Đối tác' },
    { filter: 'Trả hằng ngày' }, { filter: 'Nạp ≤ $10' }, { filter: 'FCA' }, { filter: 'Trả hằng ngày' }, { filter: 'Nạp ≤ $10' }, { filter: 'FCA' },
    { q: 'xm' }, { q: 'ZZZ' }, { reset: true }, { toggle: true, readFxCalc: true }, { fxCalcChip: 50, readFxCalc: true }, { fxCalcChip: 200, readFxCalc: true }, { toggle: true, readFxCalc: true },
    { select: 'Exness' }, { select: 'XM' }, { select: 'HFM' }, { openCompare: true }, { clear: true }, { pick: 'So Sánh 5 Sàn' }, { clear: true },
  ]),
  'en-broker-hub': (p) => hubFlow(p, 'https://backcom.io/en/broker', [{ sort: 'Score' }, { filter: 'Daily' }, { q: 'ic' }]),
  'en-exchange-hub': (p) => hubFlow(p, 'https://backcom.io/en/exchange', [
    { sort: 'Highest' }, { sort: 'Fastest' }, { sort: 'A–Z' }, { sort: 'Score' },
    { filter: 'automatically' }, { filter: 'Two' }, { filter: 'automatically' }, { filter: 'Two' }, { filter: 'Paid by' }, { filter: 'Paid by' },
    { q: 'bit' }, { q: '' }, { select: 'OKX' }, { select: 'Bybit' }, { openCompare: true }, { clear: true }, { pick: 'Compare The 3' },
  ]),
  'en-exchange-calc': (p) => cxCalcFlow(p, 'https://backcom.io/en/exchange', [{ slider: 0 }, { slider: 11 }, { slider: 4 }, { rate: 'maker' }, { rate: 'Spot' }, { slider: 6, rate: 'taker' }]),
  'vi-compare': (p) => cmpFlow(p, 'https://backcom.io/vi/so-sanh-hoan-phi-cac-san', ['Hoàn tối đa', 'Hoàn tối đa', 'Sàn giao dịch', 'Sàn giao dịch', 'Loại', 'Đánh giá', 'Tần suất', 'Tần suất']),
  'en-compare': (p) => cmpFlow(p, 'https://backcom.io/en/so-sanh-hoan-phi-cac-san', ['Max', 'Broker', 'Rating', 'Payout']),
  'vi-broker-cmp': (p) => hubFlow(p, 'https://backcom.io/vi/broker', [{ select: 'Exness' }, { select: 'TMGM' }, { openCompare: true }, { openCompare: true }, { clear: true }, { pick: 'So Sánh 2 Sàn' }, { select: 'XM' }, { select: 'ECMarkets' }]),
};

(async () => {
  const [outFile, ...names] = process.argv.slice(2);
  const list = names.length ? names : Object.keys(FLOWS);
  const browser = await chromium.launch();
  const results = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {};
  try {
    for (const n of list) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', locale: n.startsWith('vi') ? 'vi-VN' : 'en-US' });
      // dismiss site-wide overlays (disclaimer dialog, risk bar, turbo bar) so clicks reach the tools
      await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_turbo_bar_until', String(Date.now() + 864e5)); } catch {} });
      const page = await ctx.newPage();
      const t0 = Date.now();
      try {
        results[n] = { measuredAt: new Date().toISOString(), ...(await FLOWS[n](page)) };
      } catch (e) {
        results[n] = { error: e.message.split('\n')[0] };
      }
      console.log(n, ((Date.now() - t0) / 1000).toFixed(0) + 's', results[n].error || 'ok');
      fs.writeFileSync(outFile, JSON.stringify(results, null, 1));
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
})();
