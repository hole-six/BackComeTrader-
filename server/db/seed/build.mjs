#!/usr/bin/env node
// Rebuild server/db/seed/exchanges.json from the site's src/data/brokers.json (the exchange/broker catalogue seed).
// Run from the project root after regenerating brokers.json: node server/db/seed/build.mjs
// The server ships only this compact file (server/ is deployed on its own, without src/).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { rulesFromBrokerJson } from '../../lib/rebates.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const src = process.argv[2] || join(here, '..', '..', '..', 'src', 'data', 'brokers.json');
const data = JSON.parse(readFileSync(src, 'utf8'));
const out = [];
let order = 0;
for (const b of Object.values(data.brokers)) {
  const en = b.i18n?.en || b.i18n?.vi || {};
  const vi = b.i18n?.vi || null;
  const hub = b.hub?.en || b.hub?.vi || {};
  const rules = rulesFromBrokerJson(b);
  const codes = [];
  const push = (code, link, label) => {
    if (!code) return;
    const prev = codes.find((c) => c.code === code);
    if (prev) { prev.link ||= link || null; return; }
    codes.push({ code, link: link || null, label, is_default: codes.length === 0 });
  };
  push(hub.go?.code || en.code, hub.go?.url || en.signup, 'web-en');
  if (vi) push(b.hub?.vi?.go?.code || vi.code, b.hub?.vi?.go?.url || vi.signup, 'web-vi');
  out.push({
    slug: b.slug,
    name: en.name || b.slug,
    broker_type: b.kind === 'forex' ? 'forex' : 'crypto',
    logo: hub.logo || en.logo || null,
    website: b.website?.url || null,
    order_id: ++order,
    rate_pct: rules.kind === 'forex' ? rules.ib_share_pct : rules.total_pct,
    ref_code: codes[0]?.code || null,
    auto_link: codes[0]?.link || null,
    tutorial_url: hub.guide || null,
    rules,
    partner_codes: codes,
  });
}
writeFileSync(join(here, 'exchanges.json'), JSON.stringify({ generated: new Date().toISOString().slice(0, 10), source: 'src/data/brokers.json', exchanges: out }, null, 1) + '\n');
console.log(`wrote ${out.length} exchanges to server/db/seed/exchanges.json`);
