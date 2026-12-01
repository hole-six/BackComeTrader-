// parity-library — finish the Mackay illustrations (Project Gutenberg eBook #24518, public domain).
// Usage (from devtools/): node parity-library-mackay.cjs <dir with imageNN.png + th_imageNN.png downloaded from the Gutenberg mirror>
//   e.g. curl http://aleph.gutenberg.org/2/4/5/1/24518/24518-h/images/image03.png
// What it does (idempotent):
//   1. full-size engravings imageNN.png -> assets/img/library/<slug>/imageNN.webp (<= 1100 px wide, via Chromium canvas)
//   2. each illustration becomes <figure class="rd-fig"> with width/height, a zoom link to the full-size file and a <figcaption>
//   3. moves the chapter-opening engravings to the chapter they belong to (in the Gutenberg HTML they sit just before the next
//      chapter heading, so the split put JOHN LAW at the end of the Preface, SOUTH-SEA HOUSE at the end of the Mississippi Scheme,
//      CONRAD GESNER at the end of the South-Sea Bubble and the alchemist vignette at the end of the Tulipomania)
//   4. adds the frontispiece (image01) and the title vignette (image02) to the Preface; drops image34 (belongs to "The Alchymists")
//   5. stores a landscape hub thumbnail (frontispiece, 640 px WebP) as book.thumb
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const SLUG = 'money-mania-madness-of-crowds';
const JSON_PATH = path.join(ROOT, 'src/data/library/books', SLUG + '.json');
const IMG = path.join(ROOT, 'assets/img/library', SLUG);
const PUB = `/assets/img/library/${SLUG}`;
const SRC = process.argv[2];
if (!SRC || !fs.existsSync(SRC)) { console.error('usage: node parity-library-mackay.cjs <download dir>'); process.exit(1); }

const pad = (n) => String(n).padStart(2, '0');
function pngSize(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 1, 4) !== 'PNG') throw new Error('not a png: ' + file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}
// captions/alt text of the engravings that are not in the chapter HTML yet (from the Gutenberg HTML of #24518)
const EXTRA = {
  1: { alt: 'A garden landscape.', cap: 'THE MISSISSIPPI SCHEME: GARDENS OF THE HOTEL DE SOISSONS, 1720.' },
  2: { alt: 'A coat of arms.', cap: 'THE BUBBLERS’ ARMS—PROSPERITY.' },
};

(async () => {
  const book = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));
  fs.mkdirSync(IMG, { recursive: true });

  // ---- 1. images: thumbnails (copy if missing) + full-size WebP ----
  const need = []; for (let i = 1; i <= 33; i++) need.push(i);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const toWebp = async (srcFile, maxW, q) => page.evaluate(async ({ data, maxW, q }) => {
    const img = new Image(); img.src = data; await img.decode();
    const w = Math.min(maxW, img.naturalWidth), h = Math.round(img.naturalHeight * w / img.naturalWidth);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.imageSmoothingQuality = 'high'; cx.drawImage(img, 0, 0, w, h);
    return { url: cv.toDataURL('image/webp', q), w, h };
  }, { data: 'data:image/png;base64,' + fs.readFileSync(srcFile).toString('base64'), maxW, q });
  const sizes = {};
  for (const i of need) {
    const th = path.join(IMG, `th_image${pad(i)}.png`);
    if (!fs.existsSync(th)) fs.copyFileSync(path.join(SRC, `th_image${pad(i)}.png`), th);
    const full = path.join(IMG, `image${pad(i)}.webp`);
    let fw, fh;
    if (!fs.existsSync(full)) {
      const r = await toWebp(path.join(SRC, `image${pad(i)}.png`), 1100, 0.86);
      fs.writeFileSync(full, Buffer.from(r.url.split(',')[1], 'base64'));
      fw = r.w; fh = r.h;
    } else {
      const s = pngSize(path.join(SRC, `image${pad(i)}.png`)); fw = Math.min(1100, s.w); fh = Math.round(s.h * fw / s.w);
    }
    sizes[i] = { th: pngSize(th), full: { w: fw, h: fh } };
  }
  const thumbFile = path.join(IMG, 'frontispiece-640.webp');
  if (!fs.existsSync(thumbFile)) {
    const r = await toWebp(path.join(SRC, 'image01.png'), 640, 0.82);
    fs.writeFileSync(thumbFile, Buffer.from(r.url.split(',')[1], 'base64'));
  }
  const ts = pngSize(path.join(SRC, 'image01.png'));
  book.thumb = { src: `${PUB}/frontispiece-640.webp`, w: 640, h: Math.round(ts.h * 640 / ts.w), alt: 'The Mississippi Scheme: gardens of the Hôtel de Soissons, 1720 (engraving).' };
  await browser.close();

  // ---- 2. normalise every illustration to a <figure> ----
  const fig = (n, alt, capHtml) => {
    const s = sizes[n];
    return `<figure class="rd-fig" data-fig="${pad(n)}"><a class="rd-fig__a" href="${PUB}/image${pad(n)}.webp" data-zoom data-w="${s.full.w}" data-h="${s.full.h}">` +
      `<img src="${PUB}/th_image${pad(n)}.png" width="${s.th.w}" height="${s.th.h}" loading="lazy" decoding="async" alt="${alt}"></a>` +
      (capHtml ? `<figcaption>${capHtml}</figcaption>` : '') + '</figure>';
  };
  const RE_OLD = new RegExp(`\\n?<img src="${PUB.replace(/[/.-]/g, '\\$&')}/th_image(\\d+)\\.png" loading="lazy" alt="([^"]*)">(?:<p class="rd-center">([\\s\\S]*?)</p>)?`, 'g');
  for (const c of book.chapters) {
    c.html = c.html.replace(RE_OLD, (m, n, alt, cap) => '\n' + (+n === 34 ? '' : fig(+n, alt, cap ? cap.trim() : '')));
    c.html = c.html.replace(/\n\n+/g, '\n');
  }

  // ---- 3. move chapter-opening engravings to their chapter ----
  const moveTail = (fromIdx, n) => {
    const from = book.chapters[fromIdx], to = book.chapters[fromIdx + 1];
    const re = new RegExp(`\\n?<figure class="rd-fig" data-fig="${pad(n)}">[\\s\\S]*?</figure>`);
    const m = from.html.match(re);
    if (!m) return; // already moved
    from.html = from.html.replace(re, '');
    to.html = m[0].trim() + '\n' + to.html.replace(/^\n+/, '');
  };
  moveTail(0, 3);  // JOHN LAW -> The Mississippi Scheme
  moveTail(1, 18); // SOUTH-SEA HOUSE -> The South-Sea Bubble
  moveTail(2, 33); // CONRAD GESNER -> The Tulipomania

  // ---- 4. frontispiece + title vignette at the start of the Preface ----
  const pre = book.chapters[0];
  if (!/data-fig="01"/.test(pre.html)) {
    pre.html = fig(1, EXTRA[1].alt, EXTRA[1].cap) + '\n' + fig(2, EXTRA[2].alt, EXTRA[2].cap) + '\n' + pre.html.replace(/^\n+/, '');
  }
  const stale = path.join(IMG, 'th_image34.png');
  if (fs.existsSync(stale)) fs.unlinkSync(stale);

  // ---- 5. word counts (same rule as T7-gutenberg.cjs) ----
  let total = 0;
  for (const c of book.chapters) {
    const plain = c.html.replace(/<aside[\s\S]*?<\/aside>/, '').replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ');
    c.words = (plain.match(/[\p{L}\p{N}’']+/gu) || []).length;
    total += c.words;
  }
  book.words = total;
  book.illustrations = { count: need.length, source: 'Project Gutenberg eBook #24518 (engravings from the 1852 edition)', full: `${PUB}/imageNN.webp` };
  fs.writeFileSync(JSON_PATH, JSON.stringify(book, null, 1));
  for (const c of book.chapters) console.log(c.n, c.title, c.words, (c.html.match(/<figure/g) || []).length, 'figures');
})().catch((e) => { console.error(e); process.exit(1); });
