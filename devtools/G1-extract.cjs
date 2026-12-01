// G1: print structured sections of a saved backcom broker/exchange page compactly
const fs = require('fs');
const file = process.argv[2];
const L = fs.readFileSync(file, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
const idx = (re, from = 0) => { for (let i = from; i < L.length; i++) if (re.test(L[i])) return i; return -1; };
const seg = (a, b) => (a < 0 ? '' : L.slice(a, b < 0 ? a + 30 : b).join(' | '));
const out = [];
const start = idx(/^(Log In|Đăng Nhập)$/);
const heroEnd = idx(/^(No account yet|Chưa có tài khoản)/, start);
out.push('HERO: ' + seg(start + 1, heroEnd));
// rate tables: header line containing tab and starting with Symbol/Mã/Sản phẩm etc.
for (let i = 0; i < L.length; i++) {
  if (/\t/.test(L[i]) && i > heroEnd && !/^(Partner tier|Cấp đối tác|Criteria|Tiêu chí)/.test(L[i])) {
    let j = i; while (j < L.length && !/(USD\/lot ·|\/lot ·|· (fixed|cố định|live|trực tiếp)|effective|hiệu lực|cập nhật|updated)/i.test(L[j]) && j < i + 80) j++;
    out.push('TABLE: ' + seg(i - 1, j + 1)); i = j;
  }
}
const safe = idx(/^(Is .* Safe\?|.* Có Uy Tín Không\?|.*An Toàn Không\?)$/);
if (safe >= 0) out.push('SAFE: ' + seg(safe, idx(/^(BACKCOM.IO SCORE|ĐIỂM BACKCOM)/i, safe)));
const lic = idx(/^(Licenses|Giấy phép|Giấy Phép)$/, safe > 0 ? safe : 0);
if (lic >= 0) out.push('LIC+SPEC: ' + seg(lic, idx(/^(Pros & Cons|Ưu & Nhược Điểm)$/, lic)));
const pay = idx(/^(HOW REBATES ARE PAID|CÁCH TRẢ HOÀN PHÍ|CÁCH THANH TOÁN)/i);
if (pay >= 0) out.push('PAY: ' + seg(pay, pay + 13));
const nc = idx(/^(NOT COVERED|KHÔNG ÁP DỤNG)/i);
if (nc >= 0) out.push('NOTCOVERED: ' + seg(nc, pay));
const acc = idx(/Account Types$|Các Loại Tài Khoản|Loại Tài Khoản .*$/);
if (acc >= 0) out.push('ACCOUNTS: ' + seg(acc, idx(/^(Ready To Get|Sẵn Sàng)/, acc)));
const faq = idx(/(Rebate FAQ|Hỏi Đáp|FAQ)$/, acc > 0 ? acc : 0);
if (faq >= 0) out.push('FAQ: ' + seg(faq, idx(/^(IN-DEPTH GUIDE|HƯỚNG DẪN CHUYÊN SÂU|Read More|Đọc Thêm)/, faq)));
console.log(out.join('\n\n'));
