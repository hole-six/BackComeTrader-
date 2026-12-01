// List non-asset requests of a HAR (research helper). Usage: node devtools/rea-home-static-har.cjs <file.har> [filterRegex]
const h = JSON.parse(require('fs').readFileSync(process.argv[2], 'utf8'));
const re = process.argv[3] ? new RegExp(process.argv[3]) : null;
const seen = new Set();
for (const e of h.log.entries) {
  const u = e.request.url.replace(/\?.*/, '');
  if (!re && /\.(woff2|png|jpe?g|webp|svg|css|avif|gif|ico)$/.test(u)) continue;
  if (re && !re.test(e.request.url)) continue;
  const k = e.request.method + ' ' + e.request.url.slice(0, 160);
  if (seen.has(k)) continue; seen.add(k);
  console.log(e.response.status, e.request.method, e.request.url.slice(0, 170), e._resourceType, e.request.postData ? 'POST:' + e.request.postData.text.slice(0, 300) : '', e.response.content.text && process.argv[4] ? 'RESP:' + e.response.content.text.slice(0, 400) : '');
}
