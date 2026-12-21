// Admin "Nhập từ file Word (.docx)": assets/js/admin/docx-md.js turns a Word guide into the library's Markdown subset.
// The test builds a tiny .docx (a zip with word/document.xml) so it needs no fixture file.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateRawSync, crc32 } from 'node:zlib';
import { docxToMarkdown, documentXmlToMarkdown, unzipEntry } from '../../assets/js/admin/docx-md.js';
import { renderMd } from '../../assets/js/app/indicator-md.js';

function zip(files, { store = false } = {}) {
  const parts = []; const central = []; let off = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text, 'utf8'); const comp = store ? data : deflateRawSync(data); const nm = Buffer.from(name);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(store ? 0 : 8, 8);
    lh.writeUInt32LE(crc32(data), 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nm.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(store ? 0 : 8, 10);
    ch.writeUInt32LE(crc32(data), 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    parts.push(lh, nm, comp); central.push(ch, nm); off += 30 + nm.length + comp.length;
  }
  const cd = Buffer.concat(central); const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, end]);
}
const run = (t, bold = false) => `<w:r>${bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${t}</w:t></w:r>`;
const para = (inner, style = '', list = false) => `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${list ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' : ''}</w:pPr>${inner}</w:p>`;
const cell = (t) => `<w:tc>${para(run(t))}</w:tc>`;
const row = (...c) => `<w:tr>${c.map(cell).join('')}</w:tr>`;
const DOC = `<?xml version="1.0"?><w:document><w:body>
${para(run('1. Cần chuẩn bị gì'), 'Heading1')}
${para(run('File ') + run('EA.ex5', true) + run(' &amp; MT5.'), 'ListParagraph', true)}
${para(run('Đọc trước khi dùng:', true) + run(' đây là EA lưới.'))}
${para(run('[ Chèn ảnh: cửa sổ Options ]'))}
${para(run('Bước 1'), 'Heading2')}
<w:tbl>${row('Thông số', 'Ý nghĩa', 'Cách chỉnh')}${row('Lot cơ sở', 'Khối lượng nền', 'Người mới để 0.01')}${row('Lưới', 'Khoảng cách', '')}</w:tbl>
${para('')}
</w:body></w:document>`;

test('document.xml -> Markdown: headings, bold, bullets, warning quote, tables as lists, picture placeholders dropped', () => {
  const { markdown, stats } = documentXmlToMarkdown(DOC);
  assert.equal(markdown, [
    '## 1. Cần chuẩn bị gì', '',
    '- File **EA.ex5** & MT5.', '',
    '> **Đọc trước khi dùng:** đây là EA lưới.', '',
    '### Bước 1', '',
    '- **Lot cơ sở:** Khối lượng nền. Người mới để 0.01',
    '- **Lưới:** Khoảng cách',
  ].join('\n'));
  assert.deepEqual(stats, { paragraphs: 0, headings: 2, bullets: 3, tables: 1 });
  const html = renderMd(markdown);
  assert.match(html, /<h3>1\. Cần chuẩn bị gì<\/h3>/);
  assert.match(html, /<blockquote>/);
  assert.doesNotMatch(html, /\*\*/, 'no raw markers left in the rendered text');
});

test('a .docx (deflated or stored) is read; anything else is refused', async () => {
  for (const store of [false, true]) {
    const bytes = zip({ '[Content_Types].xml': '<x/>', 'word/document.xml': DOC }, { store });
    const r = await docxToMarkdown(bytes);
    assert.match(r.markdown, /^## 1\. Cần chuẩn bị gì/);
    assert.equal(Buffer.from(await unzipEntry(bytes, 'word/document.xml')).toString('utf8'), DOC);
  }
  await assert.rejects(docxToMarkdown(Buffer.from('plain text, not a zip at all, long enough to scan')), /not_a_docx/);
  await assert.rejects(docxToMarkdown(zip({ 'other.txt': 'hi' })), /not_a_docx/);
});
