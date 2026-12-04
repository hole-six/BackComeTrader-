#!/usr/bin/env node
// Rebuild server/db/seed/exchanges.json from the site's src/data/brokers.json (the exchange/broker catalogue seed).
// Run from the project root after regenerating brokers.json: node server/db/seed/build.mjs
// The server ships only this compact file (server/ is deployed on its own, without src/).
//
// Supported brokers (docs/DECISIONS.md, owner 2026-12-02): only server/lib/supported.mjs SUPPORTED (= src/config/brokers.mjs)
// are seeded active. Every other venue keeps its row and rebate rules, status 'inactive', allow_connect 0, and NO partner
// link or code: those were the old site's partner accounts, and "NO backcom.io anywhere" bans its redirector links.
// Partner links of supported brokers never point at the old redirector: go.backcom.io/<broker> becomes the site's own
// target for that broker (src/config/brand.mjs PARTNER_GO; Exness = https://one.toexness.com/a/bc1000, code bc1000;
// Vantage = the owner's link, code backcomtrader; XM = code BACKCOMTRADER, xm.com until the owner sends the XM client link).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { rulesFromBrokerJson } from '../../lib/rebates.mjs';
import { SUPPORTED } from '../../lib/supported.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..', '..');
const src = process.argv[2] || join(root, 'src', 'data', 'brokers.json');
const { PARTNER_GO, PARTNER_CODES } = await import(pathToFileURL(join(root, 'src', 'config', 'brand.mjs')).href);
const data = JSON.parse(readFileSync(src, 'utf8'));

const LEGACY = /backcom\.io/i;
/** Partner link without the old site's redirector or tracking query. */
function partnerLink(slug, url) {
  if (!url) return PARTNER_GO[slug]?.href || null;
  if (LEGACY.test(url)) return PARTNER_GO[slug]?.href || null;
  if (url.startsWith('/')) return PARTNER_GO[slug]?.href || null; // the site's own /{lang}/go/<broker> page -> its target
  return url;
}

// IB partner recruitment ("Mã tuyển đối tác IB", owner 2026-12-04): Exness doitacsan, XM DOITACSAN (affs.click/fd5EX),
// Vantage backcomtrader (the same link as clients). src/config/brand.mjs PARTNER_CODES.
const IB = Object.fromEntries(Object.entries(PARTNER_CODES || {}).filter(([, c]) => c.ib && c.ibUrl).map(([k, c]) => [k, { code: c.ib, url: c.ibUrl }]));
const pct = (v) => { const s = String(v ?? ''); const n = Number(s.replace(/[^\d.]/g, '')); return s.includes('%') && Number.isFinite(n) ? n : null; };
/** "Standard · 40% spread" with label "Standard" -> "40% spread" */
const noteOf = (tier, label) => (tier && label && tier.startsWith(label) ? tier.slice(label.length).replace(/^\s*[·—-]\s*/, '').trim() : '');

/**
 * Display fields (migration 0004, owner request "Admin must be able to edit these numbers and what is displayed"), read
 * the way the site's build reads them, so the API and the static pages start from the same values:
 *   account types = the gold (XAUUSD) rebate per account type (src/pages/home/home-v3.mjs terminalBrokers()); the default
 *   one is the headline $/lot (hub.gold); IB % and payout from the hub row; partner code + signup link = partner codes.
 */
function displayFromBrokerJson(b, codes) {
  const vi = b.i18n?.vi || b.i18n?.en || {}; const en = b.i18n?.en || vi;
  const hv = b.hub?.vi || b.hub?.en || {}; const he = b.hub?.en || hv;
  const xv = (vi.rebates?.rows || []).find((r) => r.symbol === 'XAUUSD');
  const enLabel = (key) => (en.rebates?.tiers || []).find((t) => t.key === key)?.label || null;
  const types = (vi.rebates?.tiers || []).filter((t) => xv && typeof xv.cells?.[t.key] === 'number')
    .map((t) => ({ key: t.key, name: t.label, name_en: enLabel(t.key), per_lot_usd: xv.cells[t.key], note: '', note_en: '', default: false }));
  const gold = hv.gold && hv.gold !== 'unknown' ? hv.gold : null;
  const goldEn = he.gold && he.gold !== 'unknown' ? he.gold : gold;
  let def = gold ? types.find((t) => t.key === gold.tierKey && t.per_lot_usd === gold.amount) || types.find((t) => t.per_lot_usd === gold.amount) : types[0];
  if (!def && gold) { def = { key: 'default', name: gold.label || 'Standard', name_en: goldEn?.label || null, per_lot_usd: gold.amount, note: '', note_en: '', default: false }; types.unshift(def); }
  if (def) { def.default = true; def.note = noteOf(gold?.tier, gold?.label); def.note_en = noteOf(goldEn?.tier, goldEn?.label); }
  const ib = IB[b.slug] || null;
  return {
    ib_share_pct: pct(hv.ib),
    payout_cadence: ['daily', 'weekly', 'monthly'].includes(hv.cadence) ? hv.cadence : null,
    payout_time: hv.payT || null,
    payout_time_en: he.payT || null,
    ib_code: ib?.code || null,
    ib_url: ib?.url || null,
    account_types: types,
    highlight: false,
    // the values the static pages were built with: the site swaps them for the live ones (assets/js/broker-live.js)
    aliases: { codes: codes.map((c) => c.code), links: codes.map((c) => c.link).filter(Boolean), ib_codes: ib ? [ib.code] : [], ib_links: ib ? [ib.url] : [] },
  };
}

const out = [];
let order = 0;
for (const b of Object.values(data.brokers)) {
  const on = SUPPORTED.includes(b.slug);
  const en = b.i18n?.en || b.i18n?.vi || {};
  const vi = b.i18n?.vi || null;
  const hub = b.hub?.en || b.hub?.vi || {};
  const rules = rulesFromBrokerJson(b);
  const codes = [];
  const push = (code, link, label) => {
    if (!code || !on) return;
    const prev = codes.find((c) => c.code === code);
    if (prev) { prev.link ||= link || null; return; }
    codes.push({ code, link: link || null, label, is_default: codes.length === 0 });
  };
  push(hub.go?.code || en.code, partnerLink(b.slug, hub.go?.url || en.signup), 'web-en');
  if (vi) push(b.hub?.vi?.go?.code || vi.code, partnerLink(b.slug, b.hub?.vi?.go?.url || vi.signup), 'web-vi');
  const tutorial = hub.guide && !LEGACY.test(hub.guide) ? hub.guide : null;
  out.push({
    slug: b.slug,
    name: en.name || b.slug,
    broker_type: b.kind === 'forex' ? 'forex' : 'crypto',
    status: on ? 'active' : 'inactive',
    allow_connect: on,
    logo: hub.logo || en.logo || null,
    website: b.website?.url && !LEGACY.test(b.website.url) ? b.website.url : null,
    order_id: ++order,
    rate_pct: rules.kind === 'forex' ? rules.ib_share_pct : rules.total_pct,
    ref_code: codes[0]?.code || null,
    auto_link: codes[0]?.link || null,
    tutorial_url: tutorial,
    rules,
    partner_codes: codes,
    display: on && b.kind === 'forex' ? displayFromBrokerJson(b, codes) : null,
  });
}
const bad = JSON.stringify(out).match(LEGACY);
if (bad) throw new Error('seed would contain backcom.io: fix src/data/brokers.json or PARTNER_GO first');
writeFileSync(join(here, 'exchanges.json'), JSON.stringify({ generated: new Date().toISOString().slice(0, 10), source: 'src/data/brokers.json', supported: SUPPORTED, exchanges: out }, null, 1) + '\n');
console.log(`wrote ${out.length} exchanges (${out.filter((e) => e.status === 'active').length} active: ${SUPPORTED.join(', ')}) to server/db/seed/exchanges.json`);
