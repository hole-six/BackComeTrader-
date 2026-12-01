// ESM resolve hook: map bare "playwright-core" (missing from the REA CLI install) to devtools' copy.
// Loaded by rea-home-static-pwreg.cjs via module.register. Research helper, home-static area.
const { pathToFileURL } = require('url');
const path = require('path');
const target = pathToFileURL(path.join(__dirname, 'node_modules', 'playwright-core', 'index.mjs')).href;
exports.resolve = async function resolve(specifier, context, next) {
  if (specifier === 'playwright-core') return { url: target, shortCircuit: true, format: 'module' };
  return next(specifier, context);
};
