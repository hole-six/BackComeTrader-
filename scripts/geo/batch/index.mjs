// Drop-in guide batches. Every scripts/geo/batch/<name>-guides.mjs is loaded here, so authors never edit the shared
// registries (reconciliation-questions.mjs, knowledge-map.mjs) and parallel tickets cannot collide.
//
// A batch file exports:
//   export const section = 'compare';          // one of: start | compare | accounts | costs | payments | reference
//   export const guides = { 'guide-id': { title: bi(..), lead: bi(..), items: [ {id, refs, question, answer, condition, ...} ] } };
// Same shape as every other guide module in scripts/geo/ (see rebate-comparison-method.mjs, xmglobal-funding-guides.mjs).
//
// GEO_BATCH_ONLY=name1-guides.mjs,name2-guides.mjs loads just those files (an author checks a batch without the others).
import { readdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SECTIONS = new Set(['start', 'compare', 'accounts', 'costs', 'payments', 'reference']);
const only = process.env.GEO_BATCH_ONLY ? new Set(process.env.GEO_BATCH_ONLY.split(',').map((s) => s.trim()).filter(Boolean)) : null;

export const BATCH_GUIDES = {};
/** guide id -> knowledge-map section id */
export const BATCH_SECTION = {};
/** guide id -> batch file, for error messages */
export const BATCH_FILE = {};

const files = readdirSync(HERE).filter((f) => f.endsWith('-guides.mjs') && (!only || only.has(f))).sort();
for (const file of files) {
  const mod = await import(`./${file}`);
  if (!SECTIONS.has(mod.section)) throw new Error(`batch/${file}: export const section must be one of ${[...SECTIONS].join(', ')}`);
  if (!mod.guides || typeof mod.guides !== 'object') throw new Error(`batch/${file}: export const guides is missing`);
  for (const [id, guide] of Object.entries(mod.guides)) {
    if (BATCH_GUIDES[id]) throw new Error(`batch/${file}: guide id "${id}" is already defined in batch/${BATCH_FILE[id]}`);
    BATCH_GUIDES[id] = guide;
    BATCH_SECTION[id] = mod.section;
    BATCH_FILE[id] = file;
  }
}
