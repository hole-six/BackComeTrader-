// Usage: node --require devtools/rea-home-static-pwreg.cjs <rea.mjs> ...  (registers the playwright-core resolve hook)
const { register } = require('module');
const { pathToFileURL } = require('url');
register(pathToFileURL(require('path').join(__dirname, 'rea-home-static-pwhook.cjs')).href);
