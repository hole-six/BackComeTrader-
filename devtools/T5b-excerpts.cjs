// Snapshot per-post details the post JSON does not carry, from T5a's raw HTML cache (read-only):
//   e: full excerpt (shown untruncated in "Related posts" cards of other posts)
//   av: header avatar (legacy WordPress gravatar vs brand avatar), an: header author name
//   ab: author box {n: name, r: role, b: bio}
// Output: src/pages/blog/_postmeta.json  { vi: {slug: {...}}, en: {...} }
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const ROOT = path.join(__dirname, '..'); const C = path.join(ROOT, 'docs/research/T5a-content-scraper/cache');
const dec = (s) => String(s || '').replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const GRAV = { '1dd57bdd': 'gravatar-backcom.png', '04ffc27d': 'gravatar-mrdat.png', b0b29292: 'gravatar-bermouth.png', '9b75054c': 'gravatar-bermouth2.jpg' };
const BRAND = { 'backcom-icon.svg': 'backcom-icon.svg', 'cyber-owl.webp': 'cyber-owl.webp', 'jack-lambo.webp': 'jack-lambo.webp', 'astro-panda.webp': 'astro-panda.webp' };
const out = { vi: {}, en: {} };
const ex = { vi: {}, en: {} };
for (const f of fs.readdirSync(C)) {
  const lang = f.slice(0, 2); if (!out[lang]) continue;
  const slug = f.replace(/^(vi|en)__/, '').replace(/\.html\.gz$/, '');
  let h; try { h = zlib.gunzipSync(fs.readFileSync(path.join(C, f))).toString('utf8'); } catch { continue; }
  const i = h.indexOf('id="bc-related-title"');
  if (i >= 0) {
    const sec = h.slice(i, h.indexOf('</section>', i));
    for (const m of sec.matchAll(/<a href="\/(?:vi|en)\/([^"\/?#]+)"[\s\S]*?<span class="hidden flex-1 text-small leading-relaxed text-ink-4 sm:block">([\s\S]*?)<\/span>/g)) if (!ex[lang][m[1]]) ex[lang][m[1]] = dec(m[2]);
  }
  const top = h.indexOf('id="bc-post-top"'); if (top < 0) continue;
  const hd = h.slice(top, top + 6000);
  const meta = {};
  const av = (hd.match(/<img src="([^"]*)" alt="" width="40" height="40"/) || [])[1] || '';
  const g = av.match(/avatar\/([a-f0-9]{8})/); const bn = av.split('/').pop();
  if (g && GRAV[g[1]]) meta.av = GRAV[g[1]]; else if (BRAND[bn]) meta.av = BRAND[bn];
  const rt = hd.match(/<b class="font-semibold text-ink-2">([\d.]+)<\/b>\/5 · (?:<!-- -->)?(\d+)/);
  if (rt) meta.rt = { s: Number(rt[1]), c: Number(rt[2]) };
  meta.an = dec((hd.match(/rel="author"[^>]*>([\s\S]*?)<\/a>/) || [])[1]);
  const j = h.indexOf('<p class="text-micro font-semibold tracking-[0.06em] text-ink-4 uppercase">');
  if (j >= 0) {
    const box = h.slice(j, h.indexOf('</aside>', j));
    const first = box.slice(0, box.indexOf('</div></div>') > 0 ? box.indexOf('</div></div>') : box.length);
    const ps = [...first.matchAll(/<p class="([^"]*)">([\s\S]*?)<\/p>/g)].map((m) => ({ c: m[1], t: m[2] }));
    const name = ps.find((p) => /text-title/.test(p.c)); const role = ps.find((p) => /text-accent/.test(p.c)); const bio = ps.find((p) => /mt-2 text-small/.test(p.c));
    meta.ab = { n: dec(name && name.t), r: role ? dec(role.t) : '', b: bio ? dec(bio.t) : '' };
  }
  out[lang][slug] = meta;
}
for (const l of ['vi', 'en']) for (const [s, e] of Object.entries(ex[l])) (out[l][s] = out[l][s] || {}).e = e;
fs.writeFileSync(path.join(ROOT, 'src/pages/blog/_postmeta.json'), JSON.stringify(out));
const cnt = (l) => Object.values(out[l]); console.log('vi', cnt('vi').length, 'with av', cnt('vi').filter((m) => m.av).length, 'en', cnt('en').length, cnt('en').filter((m) => m.av).length);
console.log(JSON.stringify(out.vi['backcom-hfm-hoan-phi-hfm']), JSON.stringify(out.vi['sideway-la-gi-thi-truong-di-ngang-forex']).slice(0, 300));
