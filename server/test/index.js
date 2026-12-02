// Entry for `node --test server/test`: Node 24 runs that argument as a module path, which resolves to this
// file, so it imports every *.test.mjs in this folder into one test process. `npm test` (in server/) does the same.
import { readdirSync } from 'node:fs';

const dir = new URL('./', import.meta.url);
for (const f of readdirSync(dir).filter((n) => n.endsWith('.test.mjs')).sort()) {
  await import(new URL(f, dir));
}
