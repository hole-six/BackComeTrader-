// Playwright check for the live broker data (owner request 2026-12-02: "Admin must be able to edit these numbers and what is
// displayed"). Boots a THROWAWAY API in-process (server/test/helpers.mjs: in-memory SQLite, fake mail, never the live DB)
// that also serves the local dist/, signs in an admin, then proves with a real browser that:
//   1. the homepage rebate calculator starts from the API values (same as the build: Exness $7.96/lot, 30 lots = $239;
//      owner 2026-12-05: one lots slider per broker, default profile 30 / 15 / 5 lots, CTA = our /vi/go/exness page);
//   2. an admin edit (PUT /api/admin/exchanges/exness/display: Standard $/lot 10, IB 95 %, weekly, code bcnew1, new link)
//      changes the terminal numbers (badge, option data-per, month/year, slider maths), the IB line, the code chip and the
//      CTA, and the other home sections / header ticker / broker hub card;
//   3. with the API down the static values stay and nothing throws.
// Usage (project root, after `node build.mjs --only=pages/home` and `--only=pages/brokers`):
//   C:\Users\AnhDuong\tools\node-v24.23.0-win-x64\node.exe devtools/broker-live-check.mjs [--live=https://backcomtrader.vn]
// --live additionally checks that the live homepage terminal matches the live GET /api/public/brokers (read-only).
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { startApp, linkFrom, ORIGIN } from '../server/test/helpers.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LIVE = (process.argv.find((a) => a.startsWith('--live=')) || '').slice(7);
const results = [];
const check = (name, ok, got) => { results.push({ name, ok: !!ok, got }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${JSON.stringify(got)}`}`); };

async function terminalState(page) {
  return page.evaluate(() => {
    const card = [...document.querySelectorAll('[data-calc-card]')].find((c) => /exness/i.test(c.querySelector('.bct-name')?.textContent || ''));
    const opt = card.querySelector('select[data-acct]').selectedOptions[0];
    return {
      badge: card.querySelector('[data-calc-rate]').textContent, month: card.querySelector('[data-calc-month-sr]').textContent, year: card.querySelector('[data-calc-year-sr]').textContent,
      per: opt.getAttribute('data-per'), opt: opt.textContent, meta: card.querySelector('.bct-meta')?.textContent, code: card.querySelector('[data-copy-code]')?.getAttribute('data-copy-code'),
      codeText: card.querySelector('.xp-code__val')?.textContent, cta: card.querySelector('[data-calc-cta]').getAttribute('href'), ctaText: card.querySelector('[data-calc-cta-t]').textContent,
      slip: document.querySelector('[data-cy-amt]')?.textContent, plan: document.querySelector('.h3-plan[data-bl="exness"] [data-bl-f="per"]')?.textContent,
      tick: document.querySelector('.bc-hd3-tick-list [data-bl="exness"] [data-bl-f="per"]')?.textContent,
    };
  });
}
async function openHome(browser, base, { block = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort()); // nothing leaves the machine
  if (block) await page.route('**/api/public/brokers', (r) => r.abort());
  await page.goto(base + '/vi/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.BCBrokers && window.BCBrokers.ready);
  await page.evaluate(() => window.BCBrokers.ready);
  await page.waitForTimeout(150);
  return { ctx, page, errors };
}

const t = await startApp({ google: false, env: { STATIC_DIR: join(ROOT, 'dist'), ADMIN_EMAILS: 'admin@example.com' } });
const browser = await chromium.launch();
try {
  // admin session on the throwaway API
  await t.client().post('/api/auth/register', { name: 'admin', email: 'admin@example.com', password: 'Secret123' });
  await t.client().get(linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=').replace(ORIGIN, ''));
  const admin = t.client();
  check('admin signs in on the throwaway API', (await admin.post('/api/auth/login', { email: 'admin@example.com', password: 'Secret123' })).status === 200);

  // 1. initial values come from the API and equal the build
  let h = await openHome(browser, t.base);
  let s = await terminalState(h.page);
  check('API loaded on the homepage (window.BCBrokers.list)', (await h.page.evaluate(() => (window.BCBrokers.list || []).map((b) => b.slug).join(','))) === 'exness,xm,vantage');
  check('initial terminal: Exness $7.96/lot, 30 lots = $239', s.badge === '$7.96/lot' && s.month === '$239' && s.per === '7.96', s);
  check('initial code chip bc1000 + CTA /vi/go/exness (redirects to one.toexness.com/a/bc1000)', s.code === 'bc1000' && s.cta === '/vi/go/exness', s);
  check('no page errors (initial)', h.errors.length === 0, h.errors);
  await h.ctx.close();

  // 2. admin edit through the API
  const cur = (await admin.get('/api/admin/exchanges/exness/display')).body.data;
  const types = cur.account_types.map((x) => (x.key === 'standard' ? { ...x, per_lot_usd: 10 } : x));
  const r = await admin.req('PUT', '/api/admin/exchanges/exness/display', { json: { account_types: types, ib_share_pct: 95, payout_cadence: 'weekly', partner_code: 'bcnew1', signup_url: 'https://one.toexness.com/a/bcnew1' } });
  check('admin PUT /api/admin/exchanges/exness/display = 200', r.status === 200, r.body);

  h = await openHome(browser, t.base);
  s = await terminalState(h.page);
  check('terminal badge follows the admin edit ($10/lot)', s.badge === '$10/lot', s.badge);
  check('account option data-per = 10 and label "Standard · $10"', s.per === '10' && s.opt === 'Standard · $10', s);
  check('month/year for 30 lots = $300 / $3.600', s.month === '$300' && s.year === '$3.600', [s.month, s.year]);
  check('IB line = "95% hoa hồng IB · Hàng tuần"', s.meta === '95% hoa hồng IB · Hàng tuần', s.meta);
  check('code chip = bcnew1 (attribute + text)', s.code === 'bcnew1' && s.codeText === 'bcnew1', s);
  check('CTA href = new signup link, CTA text uses the new month', s.cta === 'https://one.toexness.com/a/bcnew1' && /\$300/.test(s.ctaText), [s.cta, s.ctaText]);
  check('rebate cycle (50 x $10 = +$500) / plan card / header ticker show $10', /\$500/.test(s.slip || '') && /\$10/.test(s.plan || '') && /^10\/lot$/.test(s.tick || ''), [s.slip, s.plan, s.tick]);
  // slider maths uses the live per-lot value
  await h.page.evaluate(() => { const r = document.querySelector('[data-calc-card="0"] [data-calc-range]'); r.value = '100'; r.dispatchEvent(new Event('input', { bubbles: true })); }); // the first-visit disclaimer dialog covers the page
  await h.page.waitForTimeout(100);
  const m100 = await h.page.evaluate(() => [...document.querySelectorAll('[data-calc-card]')].find((c) => /exness/i.test(c.textContent)).querySelector('[data-calc-month-sr]').textContent);
  check('slider at 100 lots: Exness month = $1.000 (100 × $10)', m100 === '$1.000', m100);
  check('no page errors (live)', h.errors.length === 0, h.errors);
  await h.page.screenshot({ path: join(tmpdir(), 'broker-live-home.png'), clip: await h.page.$eval('#bc-calc', (e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y + window.scrollY, width: b.width, height: Math.min(b.height, 900) }; }), fullPage: true }).catch(() => {});
  await h.ctx.close();

  // broker hub card follows too
  {
    const ctx = await browser.newContext(); const page = await ctx.newPage();
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (x) => x.abort());
    await page.goto(t.base + '/vi/broker/', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => window.BCBrokers.ready); await page.waitForTimeout(400);
    const hub = await page.evaluate(() => ({ per: document.querySelector('.bkv-plan[data-bl="exness"] [data-bl-f="per"]')?.textContent, ib: document.querySelector('.bkv-plan[data-bl="exness"] [data-bl-f="ib"]')?.textContent, row: [...document.querySelectorAll('li.bkh-row')].find((x) => x.querySelector('a[href$="/broker/exness"]'))?.querySelector('[data-a="gold"] p')?.textContent, codes: [...document.querySelectorAll('[data-copy],[data-code]')].map((x) => x.getAttribute('data-copy') || x.getAttribute('data-code')).filter((c) => /bc1000|bcnew1/.test(c)) }));
    check('broker hub: Exness card $10/lot, 95 %, matrix row $10, codes swapped', /\$10/.test(hub.per || '') && /95%/.test(hub.ib || '') && /\$10/.test(hub.row || '') && hub.codes.length > 0 && hub.codes.every((c) => c === 'bcnew1'), hub);
    await ctx.close();
  }

  // 3. API down: static values stay
  h = await openHome(browser, t.base, { block: true });
  s = await terminalState(h.page);
  check('API blocked: terminal keeps the static $7.96/lot and bc1000', s.badge === '$7.96/lot' && s.code === 'bc1000' && s.month === '$239', s);
  check('no page errors (API blocked)', h.errors.length === 0, h.errors);
  await h.ctx.close();

  if (LIVE) {
    const ctx = await browser.newContext(); const page = await ctx.newPage();
    const api = await (await fetch(LIVE + '/api/public/brokers')).json();
    await page.goto(LIVE + '/vi/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.BCBrokers && window.BCBrokers.ready, null, { timeout: 20000 });
    await page.evaluate(() => window.BCBrokers.ready); await page.waitForTimeout(300);
    const live = await page.evaluate(() => ({ list: (window.BCBrokers.list || []).map((b) => b.slug), cards: [...document.querySelectorAll('[data-calc-card]')].map((c) => ({ name: c.querySelector('.bct-name').textContent, badge: c.querySelector('[data-calc-rate]').textContent, code: c.querySelector('[data-copy-code]')?.getAttribute('data-copy-code') })) }));
    const want = api.data.brokers.map((b) => ({ name: b.name, badge: `$${b.per_lot_usd}/lot`, code: b.partner_code }));
    check(`LIVE ${LIVE}: terminal = /api/public/brokers`, live.list.join() === api.data.brokers.map((b) => b.slug).join() && JSON.stringify(live.cards) === JSON.stringify(want), { live, want });
    await ctx.close();
  }
} finally {
  await browser.close();
  await t.close();
}
const failed = results.filter((x) => !x.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exitCode = failed ? 1 : 0;
