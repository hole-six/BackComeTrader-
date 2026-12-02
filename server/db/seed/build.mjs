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
// XM and Vantage keep their current codes and the site's current links until the owner sends ours, docs/PARTNER-CODES.md).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { rulesFromBrokerJson } from '../../lib/rebates.mjs';
import { SUPPORTED } from '../../lib/supported.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..', '..');
const src = process.argv[2] || join(root, 'src', 'data', 'brokers.json');
const { PARTNER_GO } = await import(pathToFileURL(join(root, 'src', 'config', 'brand.mjs')).href);
const data = JSON.parse(readFileSync(src, 'utf8'));

const LEGACY = /backcom\.io/i;
/** Partner link without the old site's redirector or tracking query. */
function partnerLink(slug, url) {
  if (!url) return PARTNER_GO[slug]?.href || null;
  if (LEGACY.test(url)) return PARTNER_GO[slug]?.href || null;
  return url;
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
  });
}
const bad = JSON.stringify(out).match(LEGACY);
if (bad) throw new Error('seed would contain backcom.io: fix src/data/brokers.json or PARTNER_GO first');
writeFileSync(join(here, 'exchanges.json'), JSON.stringify({ generated: new Date().toISOString().slice(0, 10), source: 'src/data/brokers.json', supported: SUPPORTED, exchanges: out }, null, 1) + '\n');
console.log(`wrote ${out.length} exchanges (${out.filter((e) => e.status === 'active').length} active: ${SUPPORTED.join(', ')}) to server/db/seed/exchanges.json`);
