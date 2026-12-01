// T7-reader-app: fetch public-domain trading classics from Project Gutenberg (mirror aleph.gutenberg.org,
// because www.gutenberg.org was in maintenance on 2026-12-01) and split them into chapter JSON for the library.
// Usage (from devtools/): node T7-gutenberg.cjs [cacheDir]
// Output: ../src/data/library/books/<slug>.json, ../src/data/library/gutenberg-license.json,
//         ../assets/img/library/<slug>/* (cover + illustrations)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CACHE = process.argv[2] || path.join(require('os').tmpdir(), 't7gut');
const OUT = path.join(ROOT, 'src/data/library/books');
const IMG = path.join(ROOT, 'assets/img/library');
const MIRROR = 'http://aleph.gutenberg.org';

const BOOKS = [
  {
    slug: 'reminiscences-of-a-stock-operator', id: 60979, title: 'Reminiscences of a Stock Operator',
    author: 'Edwin Lefèvre', year: 1923, category: 'memoir',
    skip: /contents|transcriber/i,
    chapterTitle: (t, i) => `Chapter ${t.replace(/\d+$/, '').trim()}`,
    desc: {
      en: 'The thinly fictionalised life of Jesse Livermore told through "Larry Livingston": bucket shops, tape reading, the 1907 panic, cotton corners and the hard lessons of speculation.',
      vi: 'Cuộc đời được hư cấu nhẹ của Jesse Livermore qua nhân vật "Larry Livingston": bucket shop, đọc băng giá, khủng hoảng 1907, thao túng bông và những bài học đắt giá về đầu cơ.',
    },
  },
  {
    slug: 'psychology-of-the-stock-market', id: 75570, title: 'Psychology of the Stock Market',
    author: 'G. C. Selden', year: 1912, category: 'psychology',
    skip: /contents|transcriber|^$/i,
    desc: {
      en: 'One of the first books on market psychology: the speculative cycle, inverted reasoning, "they", confusing the present with the future, panic and boom, and the trader\'s mental attitude.',
      vi: 'Một trong những cuốn sách đầu tiên về tâm lý thị trường: chu kỳ đầu cơ, suy luận ngược, "họ", nhầm hiện tại với tương lai, hoảng loạn và bùng nổ, cùng thái độ tinh thần của nhà giao dịch.',
    },
  },
  {
    slug: 'the-psychology-of-speculation', id: 73647, title: 'The Psychology of Speculation',
    author: 'Henry Howard Harper', year: 1926, category: 'psychology',
    subtitle: 'The Human Element in Stock Market Transactions',
    skip: /transcriber/i,
    desc: {
      en: 'Short, sharp chapters on the human element in stock market transactions: the ticker\'s pernicious influence, sudden gains and losses, bears, whims and fallacies.',
      vi: 'Những chương ngắn, sắc về yếu tố con người trong giao dịch chứng khoán: tác hại của máy điện báo giá, lãi lỗ bất ngờ, phe gấu, những thói quen và ngộ nhận khi đầu cơ.',
    },
  },
  {
    slug: 'theory-of-stock-exchange-speculation', id: 59518, title: 'The Theory of Stock Exchange Speculation',
    author: 'Arthur Crump', year: 1874, category: 'strategy',
    skip: /contents|footnotes|rosenbaum/i,
    desc: {
      en: 'A Victorian guide to how the Stock Exchange really works: jobbers and brokers, options, the conditions of success, and why most speculators lose. American edition of 1887 with notes.',
      vi: 'Cẩm nang thời Victoria về cách Sở Giao dịch thực sự vận hành: jobber và môi giới, quyền chọn, điều kiện để thành công và vì sao phần lớn nhà đầu cơ thua lỗ. Ấn bản Mỹ năm 1887 có chú thích.',
    },
  },
  {
    slug: 'money-mania-madness-of-crowds', id: 24518, title: 'Money Mania: Extraordinary Popular Delusions',
    author: 'Charles Mackay', year: 1841, category: 'history',
    subtitle: 'From Memoirs of Extraordinary Popular Delusions and the Madness of Crowds',
    keep: /^(preface|money mania|the south-sea bubble|the tulipomania)/i,
    chapterTitle: (t) => t.replace(/^MONEY MANIA\.—/i, ''),
    desc: {
      en: 'The three classic bubbles that open Mackay\'s 1841 book: John Law\'s Mississippi Scheme, the South-Sea Bubble and the Dutch Tulipomania.',
      vi: 'Ba bong bóng kinh điển mở đầu cuốn sách năm 1841 của Mackay: Kế hoạch Mississippi của John Law, Bong bóng South Sea và Cơn sốt hoa tulip ở Hà Lan.',
    },
  },
];

const dirOf = (id) => String(id).slice(0, -1).split('').join('/');

async function get(url, file, binary) {
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return true;
  const r = await fetch(url);
  if (!r.ok) { console.warn('  ! ' + r.status + ' ' + url); return false; }
  const buf = Buffer.from(await r.arrayBuffer());
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, buf);
  return true;
}

const SMALL = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'in', 'on', 'to', 'for', 'at', 'by', 'from', 'as', 'with', 'is', 'are', 'its']);
function titleCase(s) {
  if ((s.match(/[a-z]/g) || []).length > 3) return s.replace(/\.$/, ''); // already mixed case
  return s.toLowerCase().split(/(\s+|—|-)/).map((w, i) => {
    if (!w.trim() || w === '—' || w === '-') return w;
    if (i > 0 && SMALL.has(w)) return w;
    if (/^(i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|xiii|xiv|xv|xvi|xvii|xviii|xix|xx)\.?$/.test(w)) return w.toUpperCase();
    return w.replace(/^([“"‘(]*)(\p{L})/u, (m, p, c) => p + c.toUpperCase());
  }).join('').replace(/\.$/, '').replace(/([.;?]\s+)(\p{Ll})/gu, (m, p, c) => p + c.toUpperCase())
    .replace(/^Chapter ([IVXL]+)\. /, 'Chapter $1 · ');
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const b of BOOKS) {
    console.log('==', b.slug);
    const dir = path.join(CACHE, String(b.id));
    const base = `${MIRROR}/${dirOf(b.id)}/${b.id}`;
    await get(`${base}/${b.id}-h/${b.id}-h.htm`, path.join(dir, b.id + '.htm'));
    await get(`${base}/${b.id}-0.txt`, path.join(dir, b.id + '.txt'));
    const html = fs.readFileSync(path.join(dir, b.id + '.htm'), 'utf8');
    await page.setContent(html.replace(/<img[^>]*>/g, (m) => m.replace(/\ssrc=/, ' data-src=')), { waitUntil: 'domcontentloaded' });
    const raw = await page.evaluate(({ skipSrc, keepSrc }) => {
      const skip = skipSrc ? new RegExp(skipSrc, 'i') : null, keep = keepSrc ? new RegExp(keepSrc, 'i') : null;
      // boundaries: START / END markers
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let start = null, end = null, n;
      while ((n = walker.nextNode())) {
        if (!start && /\*\*\* ?START OF (THE|THIS) PROJECT GUTENBERG/.test(n.data)) start = n;
        if (/\*\*\* ?END OF (THE|THIS) PROJECT GUTENBERG/.test(n.data)) end = n;
      }
      const h2s = [...document.querySelectorAll('h2')].filter((h) =>
        (!start || (start.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING)) &&
        (!end || (end.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_PRECEDING)));
      const text = (el) => { const c = el.cloneNode(true); c.querySelectorAll('.pagenum, a.fnanchor, sup').forEach((x) => x.remove());
        c.querySelectorAll('br').forEach((x) => x.replaceWith(' ')); return c.textContent.replace(/\s+/g, ' ').trim(); };
      const ALLOW = new Set(['P', 'BLOCKQUOTE', 'EM', 'I', 'STRONG', 'B', 'BR', 'H3', 'H4', 'H5', 'UL', 'OL', 'LI', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH', 'IMG', 'FIGURE', 'FIGCAPTION', 'HR', 'SUP', 'SUB', 'A', 'CITE', 'Q', 'DL', 'DT', 'DD', 'PRE']);
      const DROP = new Set(['SCRIPT', 'STYLE', 'H1', 'H2']);
      const out = [];
      h2s.forEach((h, i) => {
        const title = text(h);
        if (skip && skip.test(title)) return;
        if (keep && !keep.test(title)) return;
        const r = document.createRange();
        r.setStartAfter(h);
        const nx = h2s[i + 1];
        if (nx) r.setEndBefore(nx); else if (end) r.setEndBefore(end.parentNode.nodeType === 1 ? end.parentNode : end); else r.setEndAfter(document.body.lastChild);
        const frag = r.cloneContents();
        const box = document.createElement('div');
        box.appendChild(frag);
        box.querySelectorAll('.pagenum, .pg-boilerplate, .toc, .tnote, .transnote').forEach((x) => x.remove());
        box.querySelectorAll('.sidenote').forEach((x) => { const p = document.createElement('p'); p.className = 'rd-sidenote'; p.textContent = x.textContent.replace(/\s+/g, ' ').trim(); x.replaceWith(p); });
        box.querySelectorAll('p, div').forEach((x) => { if (/^\s*contents\s*$/i.test(x.textContent)) x.remove(); });
        // footnotes referenced in this chapter
        const notes = [];
        box.querySelectorAll('a[href^="#"]').forEach((a) => {
          const id = a.getAttribute('href').slice(1);
          const isFn = /fn|foot|note/i.test(id) || a.classList.contains('fnanchor');
          if (!isFn) { a.replaceWith(...a.childNodes); return; }
          const tgt = document.getElementById(id);
          if (!tgt) { a.remove(); return; }
          const holder = tgt.closest('li, .footnote, .fndef, p, div') || tgt;
          const c = holder.cloneNode(true);
          c.querySelectorAll('a[href^="#"]').forEach((x) => { if (/^\[?\d+|^[A-Z]\]?$|^\[|return|back|↩/i.test(x.textContent.trim())) x.remove(); else x.replaceWith(...x.childNodes); });
          c.querySelectorAll('a:not([href]), abbr, cite, span').forEach((x) => { if (x.tagName === 'CITE') { const i = document.createElement('i'); i.append(...x.childNodes); x.replaceWith(i); } else x.replaceWith(...x.childNodes); });
          c.querySelectorAll('p').forEach((x) => x.replaceWith(...x.childNodes, ' '));
          const num = notes.length + 1;
          notes.push(c.innerHTML.replace(/\s+/g, ' ').replace(/^\s*Return\b|\bReturn\s*$/g, '').replace(/^\s*(<span[^>]*>\s*)?\[?\d+\]?\.?/, ''));
          const sup = document.createElement('sup');
          const link = document.createElement('a');
          link.setAttribute('href', '#fn-' + num); link.setAttribute('id', 'fnref-' + num); link.className = 'rd-fnref';
          link.textContent = num; sup.appendChild(link);
          (a.parentElement && a.parentElement.tagName === 'SUP' ? a.parentElement : a).replaceWith(sup);
        });
        // remove footnote bodies that were copied with the range
        box.querySelectorAll('.footnote, .footnotes, .fndef').forEach((x) => x.remove());
        // sanitize
        const clean = (el) => {
          [...el.childNodes].forEach((c) => {
            if (c.nodeType === 8) { c.remove(); return; }
            if (c.nodeType !== 1) return;
            if (DROP.has(c.tagName)) { c.remove(); return; }
            if (c.tagName === 'A' && !c.getAttribute('href')) { clean(c); c.replaceWith(...c.childNodes); return; }
            clean(c);
            if (!ALLOW.has(c.tagName)) { c.replaceWith(...c.childNodes); return; }
            const keepAttr = { IMG: ['data-src', 'alt'], A: ['href', 'id', 'class'], TD: ['colspan', 'rowspan'], TH: ['colspan', 'rowspan'] }[c.tagName] || [];
            const cls = c.getAttribute('class') || '';
            [...c.attributes].forEach((at) => { if (!keepAttr.includes(at.name)) c.removeAttribute(at.name); });
            if (c.tagName === 'P' && /center|tdc|caption/.test(cls)) c.setAttribute('class', 'rd-center');
            if (c.tagName === 'P' && /rd-sidenote/.test(cls)) c.setAttribute('class', 'rd-sidenote');
            if (c.tagName === 'P' && !c.textContent.trim() && !c.querySelector('img')) c.remove();
          });
        };
        clean(box);
        const BLK = '(?:p|li|ol|ul|blockquote|h3|h4|h5|table|thead|tbody|tr|td|th|figure|figcaption|dl|dt|dd|hr|br)';
        let htmlOut = box.innerHTML.replace(/\s+/g, ' ')
          .replace(new RegExp('\\s*(</?' + BLK + '\\b[^>]*>)\\s*', 'g'), '$1')
          .replace(new RegExp('(</(?:p|li|ol|ul|blockquote|h3|h4|h5|table|tr|figure|dl)>)', 'g'), '$1\n').trim();
        if (/^(\s|<br>|<hr>)*$/.test(htmlOut.replace(/<p>\s*<\/p>/g, ''))) return;
        out.push({ title, html: htmlOut, notes });
      });
      return out;
    }, { skipSrc: b.skip && b.skip.source, keepSrc: b.keep && b.keep.source });

    // images: download, rewrite
    const imgDir = path.join(IMG, b.slug);
    fs.mkdirSync(imgDir, { recursive: true });
    const chapters = [];
    for (let i = 0; i < raw.length; i++) {
      const c = raw[i];
      let h = c.html;
      const srcs = [...h.matchAll(/data-src="([^"]+)"/g)].map((m) => m[1]);
      for (const s of srcs) {
        const file = path.basename(s);
        const ok = await get(`${base}/${b.id}-h/${s}`, path.join(imgDir, file), true);
        h = h.split(`data-src="${s}"`).join(ok ? `src="/assets/img/library/${b.slug}/${file}" loading="lazy"` : '');
      }
      h = h.replace(/<img(?![^>]*src=)[^>]*>/g, '');
      if (c.notes.length) {
        h += '\n<aside class="rd-notes" role="doc-endnotes"><h3>Notes</h3><ol>' +
          c.notes.map((n, k) => `<li id="fn-${k + 1}">${n.trim()} <a href="#fnref-${k + 1}" class="rd-fnback" aria-label="Back">↩</a></li>`).join('') + '</ol></aside>';
      }
      const plain = h.replace(/<aside[\s\S]*?<\/aside>/, '').replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ');
      const words = (plain.match(/[\p{L}\p{N}’']+/gu) || []).length;
      let title = titleCase(c.title);
      if (b.chapterTitle) title = titleCase(b.chapterTitle(c.title, i));
      chapters.push({ n: i + 1, slug: String(i + 1), title, words, html: h });
    }
    // cover
    let cover = null;
    const coverSrc = path.join(dir, 'cover.jpg');
    if (await get(`${base}/${b.id}-h/images/cover.jpg`, coverSrc, true)) {
      // downscale to a 480px-wide WebP with the browser's canvas (no image deps)
      const dataUrl = 'data:image/jpeg;base64,' + fs.readFileSync(coverSrc).toString('base64');
      const webp = await page.evaluate(async (src) => {
        const img = new Image(); img.src = src; await img.decode();
        const w = 480, h = Math.round(img.naturalHeight * w / img.naturalWidth);
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const cx = cv.getContext('2d'); cx.imageSmoothingQuality = 'high'; cx.drawImage(img, 0, 0, w, h);
        return { url: cv.toDataURL('image/webp', 0.84), w, h };
      }, dataUrl);
      fs.writeFileSync(path.join(imgDir, 'cover.webp'), Buffer.from(webp.url.split(',')[1], 'base64'));
      try { fs.unlinkSync(path.join(imgDir, 'cover.jpg')); } catch {}
      cover = { src: `/assets/img/library/${b.slug}/cover.webp`, w: webp.w, h: webp.h };
    }
    const words = chapters.reduce((s, c) => s + c.words, 0);
    const book = {
      slug: b.slug, type: 'book', title: b.title, subtitle: b.subtitle || '', author: b.author, year: b.year,
      language: 'en', category: b.category, description: b.desc, cover,
      source: { name: 'Project Gutenberg', ebook: b.id, url: `https://www.gutenberg.org/ebooks/${b.id}`, mirror: `${base}/`, fetched: new Date().toISOString().slice(0, 10) },
      rights: 'Public domain in the USA.', words, chapters,
    };
    fs.writeFileSync(path.join(OUT, b.slug + '.json'), JSON.stringify(book, null, 1));
    console.log(`  ${chapters.length} chapters, ${words} words, cover=${!!cover}`);
    chapters.forEach((c) => console.log(`   ${c.n}. ${c.title} (${c.words})`));
  }
  await browser.close();

  // Full Project Gutenberg License text, from the most recent eBook file that carries it (#24518).
  const txt = fs.readFileSync(path.join(CACHE, '24518', '24518.txt'), 'utf8').replace(/\r/g, '');
  const i = txt.indexOf('*** END OF THE PROJECT GUTENBERG EBOOK');
  const lic = txt.slice(txt.indexOf('\n', i) + 1).trim();
  fs.writeFileSync(path.join(ROOT, 'src/data/library/gutenberg-license.json'), JSON.stringify({ source: 'Project Gutenberg eBook #24518 (license section)', text: lic }, null, 1));
  console.log('license chars', lic.length);
})();
