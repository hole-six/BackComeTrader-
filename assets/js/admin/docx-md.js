/* BackComTrader admin: Word (.docx) -> the Markdown subset of the indicator library (assets/js/app/indicator-md.js).
 * Pure ES module, no DOM and no libraries: a .docx is a zip; word/document.xml is read with DecompressionStream and turned
 * into Markdown with plain string handling, so it runs in the browser (admin editor) and in Node (tests).
 * Kept: headings (## / ### / ####), bold, bullet lists (list paragraphs, also numbered ones), paragraphs, quotes for a
 * paragraph that starts with a bold warning word (Đọc trước / Lưu ý / Cảnh báo / Warning / Note ...). Tables become bullet lists ("- **first cell:** the
 * other cells", the first row is the header and is dropped). Picture placeholders such as "[ Chèn ảnh: ... ]" and empty
 * paragraphs are dropped. Pictures inside the document are not imported (the library takes images by upload).
 */
const dec = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, '&');

/** Bytes of one file inside a zip (stored or deflated), or null. */
export async function unzipEntry(bytes, wanted) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('not_a_zip');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const td = new TextDecoder();
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true); const extraLen = dv.getUint16(p + 30, true); const cmtLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = td.decode(u8.subarray(p + 46, p + 46 + nameLen));
    if (name === wanted) {
      const lh = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
      const raw = u8.subarray(lh, lh + csize);
      if (method === 0) return raw;
      if (method !== 8) throw new Error('zip_method');
      const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    }
    p += 46 + nameLen + extraLen + cmtLen;
  }
  return null;
}

const runBold = (rPr) => /<w:b\s*\/>|<w:b\s+w:val="(?:1|true|on)"\s*\/>/.test(rPr || '');
function paraText(p) {
  const runs = p.match(/<w:r[ >][\s\S]*?<\/w:r>/g) || [];
  const parts = [];
  for (const r of runs) {
    const bold = runBold((/<w:rPr>([\s\S]*?)<\/w:rPr>/.exec(r) || [])[1]);
    let t = '';
    for (const m of r.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\s*\/>|<w:br\s*\/>/g)) t += m[1] === undefined ? ' ' : dec(m[1]);
    if (t) parts.push({ t, bold });
  }
  // merge neighbours of the same weight, then wrap bold runs (spaces stay outside the markers)
  const merged = [];
  for (const x of parts) { const l = merged[merged.length - 1]; if (l && l.bold === x.bold) l.t += x.t; else merged.push({ ...x }); }
  return merged.map(({ t, bold }) => {
    if (!bold || !t.trim()) return t;
    const lead = /^\s*/.exec(t)[0]; const trail = /\s*$/.exec(t)[0];
    return `${lead}**${t.trim()}**${trail}`;
  }).join('').replace(/\*\*\s*\*\*/g, '').replace(/\s+/g, ' ').trim();
}
const plain = (md) => md.replace(/\*\*/g, '').trim();

/** word/document.xml text -> { markdown, stats }. */
export function documentXmlToMarkdown(xml) {
  const body = (/<w:body>([\s\S]*)<\/w:body>/.exec(xml) || [, xml])[1];
  const blocks = body.match(/<w:tbl>[\s\S]*?<\/w:tbl>|<w:p[ >][\s\S]*?<\/w:p>/g) || [];
  const out = []; // { kind: 'h'|'p'|'li'|'q', text }
  let tables = 0;
  for (const b of blocks) {
    if (b.startsWith('<w:tbl>')) {
      tables++;
      const rows = (b.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g) || []).map((tr) => (tr.match(/<w:tc>[\s\S]*?<\/w:tc>/g) || []).map((tc) => (tc.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []).map((p) => plain(paraText(p))).filter(Boolean).join(' ')));
      const data = rows.length > 1 ? rows.slice(1) : rows;
      for (const cells of data) {
        const [first, ...rest] = cells.filter((c, i) => i === 0 || c);
        if (!first) continue;
        out.push({ kind: 'li', text: rest.length ? `**${first}:** ${rest.join('. ')}` : first });
      }
      out.push({ kind: 'gap' });
      continue;
    }
    const style = (/<w:pStyle\s+w:val="([^"]+)"/.exec(b) || [])[1] || '';
    const text = paraText(b);
    if (!plain(text)) continue;
    if (/^\[\s*(chèn ảnh|insert (image|picture)|ảnh)/i.test(plain(text))) continue;
    const heading = /^Heading([1-6])$/i.exec(style) || /^Title$/i.exec(style);
    if (heading) { out.push({ kind: 'h', level: heading[1] ? Number(heading[1]) : 1, text: plain(text) }); continue; }
    if (/<w:numPr>/.test(b) || /^ListParagraph$/i.test(style)) { out.push({ kind: 'li', text }); continue; }
    out.push({ kind: /^\*\*(đọc trước|lưu ý|cảnh báo|chú ý|warning|note|important|risk)/i.test(text) ? 'q' : 'p', text });
  }
  // Heading1 -> "##", Heading2 -> "###", Heading3+ -> "####" (the library's top heading is ##)
  const lines = [];
  let prev = '';
  for (const x of out) {
    if (x.kind === 'gap') { prev = ''; if (lines.length && lines[lines.length - 1] !== '') lines.push(''); continue; }
    const text = x.kind === 'h' ? `${'#'.repeat(Math.min(4, x.level + 1))} ${x.text}` : x.kind === 'li' ? `- ${x.text}` : x.kind === 'q' ? `> ${x.text}` : x.text;
    if (lines.length && !(x.kind === 'li' && prev === 'li')) lines.push('');
    lines.push(text); prev = x.kind;
  }
  const markdown = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { markdown, stats: { paragraphs: out.filter((x) => x.kind === 'p').length, headings: out.filter((x) => x.kind === 'h').length, bullets: out.filter((x) => x.kind === 'li').length, tables } };
}

/** A .docx (ArrayBuffer / Uint8Array / File bytes) -> { markdown, stats }. Throws 'not_a_docx' when it is something else. */
export async function docxToMarkdown(bytes) {
  let xml;
  try { const e = await unzipEntry(bytes, 'word/document.xml'); xml = e && new TextDecoder().decode(e); } catch { throw new Error('not_a_docx'); }
  if (!xml) throw new Error('not_a_docx');
  return documentXmlToMarkdown(xml);
}
