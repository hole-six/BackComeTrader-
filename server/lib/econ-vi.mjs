// Economic calendar: deterministic EN → VI event names (no AI, no copied text). Used by server/integrations/hub-econ.mjs.
// A title is split into [country adjective] [qualifier] BASE [measure]; only a BASE found in the dictionary (or one of the
// patterns below: "X Speaks", "N-y Bond Auction", "<brand> Manufacturing PMI", "Core X") produces a VI name. Anything
// else returns null and the page shows the English title.

const MEASURE = [
  [/\s+m\/m$/i, '(tháng)'], [/\s+q\/q$/i, '(quý)'], [/\s+y\/y$/i, '(năm)'], [/\s+3m\/y$/i, '(3 tháng/năm)'],
  [/\s+w\/w$/i, '(tuần)'], [/\s+q\/y$/i, '(quý/năm)'], [/\s+6m\/y$/i, '(6 tháng/năm)'],
];
const QUAL = [
  [/^prelim(?:inary)?\s+/i, 'sơ bộ'], [/^flash\s+/i, 'sơ bộ'], [/^advance\s+/i, 'sơ bộ'], [/^final\s+/i, 'chính thức'],
  [/^revised\s+/i, 'điều chỉnh'], [/^second estimate\s+/i, 'ước tính lần 2'],
];
const MID_QUAL = [[/\s+flash estimate\b/i, 'sơ bộ'], [/\s+flash\b/i, 'sơ bộ'], [/\s+final\b/i, 'chính thức'], [/\s+prelim\b/i, 'sơ bộ']];
const COUNTRY = [
  [/^(?:german|germany)\s+/i, 'Đức', 'de'], [/^(?:french|france)\s+/i, 'Pháp', 'fr'], [/^(?:italian|italy)\s+/i, 'Ý', 'it'],
  [/^(?:spanish|spain)\s+/i, 'Tây Ban Nha', 'es'], [/^(?:eurozone|euro zone)\s+/i, 'Eurozone', 'eu'],
  [/^(?:chinese|china)\s+/i, 'Trung Quốc', 'cn'], [/^(?:japanese|japan)\s+/i, 'Nhật Bản', 'jp'],
];

// keys are lower-case base names (after country / qualifier / measure are stripped)
const BASE = {
  'cpi': 'Chỉ số giá tiêu dùng (CPI)', 'core cpi': 'CPI lõi', 'hicp': 'Chỉ số giá tiêu dùng hài hòa (HICP)',
  'cpi, n.s.a': 'CPI chưa điều chỉnh mùa vụ', 'trimmed mean cpi': 'CPI bình quân cắt gọt', 'median cpi': 'CPI trung vị',
  'common cpi': 'CPI chung', 'national core cpi': 'CPI lõi toàn quốc', 'tokyo core cpi': 'CPI lõi Tokyo',
  'ppi': 'Chỉ số giá sản xuất (PPI)', 'core ppi': 'PPI lõi', 'ppi input': 'PPI đầu vào', 'ppi output': 'PPI đầu ra',
  'import prices': 'Giá nhập khẩu', 'import price index': 'Chỉ số giá nhập khẩu', 'export price index': 'Chỉ số giá xuất khẩu',
  'pce price index': 'Chỉ số giá PCE', 'core pce price index': 'Chỉ số giá PCE lõi',
  'gdp': 'Tổng sản phẩm quốc nội (GDP)', 'gdp price index': 'Chỉ số giá GDP', 'gdp annualized': 'GDP (năm hóa)',
  'non-farm employment change': 'Bảng lương phi nông nghiệp (NFP)', 'nonfarm payrolls': 'Bảng lương phi nông nghiệp (NFP)',
  'adp non-farm employment change': 'Thay đổi việc làm phi nông nghiệp ADP', 'adp nonfarm employment change': 'Thay đổi việc làm phi nông nghiệp ADP',
  'unemployment rate': 'Tỷ lệ thất nghiệp', 'monthly unemployment rate': 'Tỷ lệ thất nghiệp hàng tháng',
  'unemployment claims': 'Đơn xin trợ cấp thất nghiệp lần đầu', 'initial jobless claims': 'Đơn xin trợ cấp thất nghiệp lần đầu',
  'continuing jobless claims': 'Đơn xin trợ cấp thất nghiệp tiếp diễn', 'jobless claims 4-week avg.': 'Đơn trợ cấp thất nghiệp (TB 4 tuần)',
  'unemployment change': 'Thay đổi số người thất nghiệp', 'employment change': 'Thay đổi việc làm',
  'claimant count change': 'Thay đổi số người nhận trợ cấp thất nghiệp', 'average hourly earnings': 'Thu nhập bình quân theo giờ',
  'average earnings index': 'Chỉ số thu nhập bình quân', 'wage price index': 'Chỉ số giá tiền lương',
  'labor productivity': 'Năng suất lao động', 'unit labor costs': 'Chi phí lao động đơn vị', 'participation rate': 'Tỷ lệ tham gia lực lượng lao động',
  'jolts job openings': 'Cơ hội việc làm JOLTS', 'challenger job cuts': 'Cắt giảm việc làm Challenger',
  'jobs/applications ratio': 'Tỷ lệ việc làm/ứng viên',
  'retail sales': 'Doanh số bán lẻ', 'core retail sales': 'Doanh số bán lẻ lõi', 'brc retail sales monitor': 'Doanh số bán lẻ BRC',
  'brc shop price index': 'Chỉ số giá cửa hàng BRC', 'redbook': 'Doanh số bán lẻ Redbook',
  'manufacturing pmi': 'PMI sản xuất', 'services pmi': 'PMI dịch vụ', 'composite pmi': 'PMI tổng hợp', 'construction pmi': 'PMI xây dựng',
  'non-manufacturing pmi': 'PMI phi sản xuất', 'ism manufacturing pmi': 'PMI sản xuất ISM', 'ism services pmi': 'PMI dịch vụ ISM',
  'ism non-manufacturing pmi': 'PMI dịch vụ ISM', 'ism manufacturing prices': 'Chỉ số giá sản xuất ISM', 'ism services prices': 'Chỉ số giá dịch vụ ISM',
  'chicago pmi': 'PMI Chicago', 'empire state manufacturing index': 'Chỉ số sản xuất Empire State',
  'philly fed manufacturing index': 'Chỉ số sản xuất Fed Philadelphia', 'richmond manufacturing index': 'Chỉ số sản xuất Fed Richmond',
  'industrial production': 'Sản xuất công nghiệp', 'manufacturing production': 'Sản lượng ngành chế tạo',
  'capacity utilization rate': 'Tỷ lệ sử dụng công suất', 'industrial profits': 'Lợi nhuận công nghiệp',
  'factory orders': 'Đơn đặt hàng nhà máy', 'durable goods orders': 'Đơn hàng hàng hóa lâu bền', 'core durable goods orders': 'Đơn hàng hàng hóa lâu bền lõi',
  'construction spending': 'Chi tiêu xây dựng', 'building permits': 'Giấy phép xây dựng', 'building approvals': 'Phê duyệt xây dựng',
  'building consents': 'Giấy phép xây dựng', 'housing starts': 'Nhà ở khởi công', 'existing home sales': 'Doanh số nhà hiện có',
  'new home sales': 'Doanh số nhà mới', 'pending home sales': 'Doanh số nhà chờ bán', 'hpi': 'Chỉ số giá nhà',
  'nationwide hpi': 'Chỉ số giá nhà Nationwide', 'halifax hpi': 'Chỉ số giá nhà Halifax', 'house price index': 'Chỉ số giá nhà',
  's&p/cs composite-20 hpi': 'Chỉ số giá nhà S&P/CS 20 thành phố', 'mortgage approvals': 'Phê duyệt thế chấp',
  'net lending to individuals': 'Cho vay ròng cá nhân', 'consumer credit': 'Tín dụng tiêu dùng', 'private sector credit': 'Tín dụng khu vực tư nhân',
  'm2 money supply': 'Cung tiền M2', 'm3 money supply': 'Cung tiền M3', 'm4 money supply': 'Cung tiền M4', 'monetary base': 'Cơ sở tiền tệ',
  'new loans': 'Khoản vay mới', 'trade balance': 'Cán cân thương mại', 'goods trade balance': 'Cán cân thương mại hàng hóa',
  'current account': 'Tài khoản vãng lai', 'federal budget balance': 'Cán cân ngân sách liên bang', 'gov budget balance': 'Cán cân ngân sách chính phủ',
  'crude oil inventories': 'Tồn kho dầu thô EIA', 'natural gas storage': 'Dự trữ khí tự nhiên', 'api weekly statistical bulletin': 'Báo cáo tồn kho dầu API',
  'api weekly crude oil stock': 'Tồn kho dầu thô API',
  'consumer confidence': 'Niềm tin người tiêu dùng', 'cb consumer confidence': 'Niềm tin người tiêu dùng CB',
  'gfk consumer climate': 'Môi trường tiêu dùng GfK', 'gfk consumer confidence': 'Niềm tin người tiêu dùng GfK',
  'uom consumer sentiment': 'Tâm lý người tiêu dùng UoM', 'uom inflation expectations': 'Kỳ vọng lạm phát UoM',
  'westpac consumer sentiment': 'Tâm lý người tiêu dùng Westpac', 'business confidence': 'Niềm tin kinh doanh',
  'nab business confidence': 'Niềm tin kinh doanh NAB', 'anz business confidence': 'Niềm tin kinh doanh ANZ',
  'zew economic sentiment': 'Tâm lý kinh tế ZEW', 'ifo business climate': 'Môi trường kinh doanh Ifo', 'sentix investor confidence': 'Niềm tin nhà đầu tư Sentix',
  'tankan manufacturing index': 'Chỉ số Tankan ngành sản xuất', 'tankan non-manufacturing index': 'Chỉ số Tankan phi sản xuất',
  'economy watchers sentiment': 'Chỉ số Economy Watchers', 'household spending': 'Chi tiêu hộ gia đình',
  'personal spending': 'Chi tiêu cá nhân', 'personal income': 'Thu nhập cá nhân', 'company operating profits': 'Lợi nhuận hoạt động doanh nghiệp',
  'private capital expenditure': 'Chi tiêu vốn tư nhân', 'capital spending': 'Chi tiêu vốn', 'commodity prices': 'Giá hàng hóa',
  'mi inflation gauge': 'Thước đo lạm phát MI', 'inflation expectations': 'Kỳ vọng lạm phát', 'rcm/tipp economic optimism': 'Lạc quan kinh tế RCM/TIPP',
  'ibd/tipp economic optimism': 'Lạc quan kinh tế IBD/TIPP', 'omdia total vehicle sales': 'Tổng doanh số xe Omdia', 'total vehicle sales': 'Tổng doanh số xe',
  'kof economic barometer': 'Phong vũ biểu kinh tế KOF', 'kof leading indicators': 'Chỉ báo dẫn dắt KOF', 'leading index': 'Chỉ số dẫn dắt',
  'cb leading index': 'Chỉ số dẫn dắt CB', 'terms of trade index': 'Chỉ số tỷ giá thương mại', 'gdt price index': 'Chỉ số giá GDT',
  'globaldairytrade price index': 'Chỉ số giá GlobalDairyTrade', 'atlanta fed gdpnow': 'GDPNow của Fed Atlanta',
  'federal funds rate': 'Quyết định lãi suất Fed', 'fomc statement': 'Tuyên bố chính sách FOMC', 'fomc meeting minutes': 'Biên bản họp FOMC',
  'fomc press conference': 'Họp báo FOMC', 'fomc economic projections': 'Dự phóng kinh tế FOMC', 'beige book': 'Sách Be (Beige Book)',
  'main refinancing rate': 'Quyết định lãi suất ECB', 'deposit facility rate': 'Lãi suất tiền gửi ECB', 'monetary policy statement': 'Tuyên bố chính sách tiền tệ',
  'ecb press conference': 'Họp báo ECB', 'monetary policy meeting accounts': 'Biên bản họp chính sách ECB',
  'official bank rate': 'Quyết định lãi suất BoE', 'mpc official bank rate votes': 'Kết quả bỏ phiếu lãi suất MPC', 'monetary policy summary': 'Tóm tắt chính sách tiền tệ BoE',
  'boj policy rate': 'Quyết định lãi suất BoJ', 'boj press conference': 'Họp báo BoJ', 'boj outlook report': 'Báo cáo triển vọng BoJ',
  'cash rate': 'Quyết định lãi suất RBA', 'rba rate statement': 'Tuyên bố lãi suất RBA', 'rba monetary policy statement': 'Tuyên bố chính sách tiền tệ RBA',
  'rba press conference': 'Họp báo RBA', 'official cash rate': 'Quyết định lãi suất RBNZ', 'rbnz rate statement': 'Tuyên bố lãi suất RBNZ',
  'rbnz press conference': 'Họp báo RBNZ', 'overnight rate': 'Quyết định lãi suất BoC', 'boc rate statement': 'Tuyên bố lãi suất BoC',
  'boc press conference': 'Họp báo BoC', 'snb policy rate': 'Quyết định lãi suất SNB', 'snb monetary policy assessment': 'Đánh giá chính sách tiền tệ SNB',
  'snb press conference': 'Họp báo SNB', '1-y loan prime rate': 'Lãi suất cơ bản 1 năm (LPR)', '5-y loan prime rate': 'Lãi suất cơ bản 5 năm (LPR)',
  'interest rate decision': 'Quyết định lãi suất', 'bank holiday': 'Ngày nghỉ lễ ngân hàng', 'opec meetings': 'Họp OPEC', 'opec-jmmc meetings': 'Họp OPEC-JMMC',
  'opec meeting': 'Họp OPEC', 'parliamentary election': 'Bầu cử quốc hội', 'general election': 'Tổng tuyển cử', 'presidential election': 'Bầu cử tổng thống',
  'cftc speculative net positions': 'Vị thế ròng đầu cơ CFTC', 'treasury currency report': 'Báo cáo tiền tệ của Bộ Tài chính Mỹ',
  'tic long-term purchases': 'Giao dịch mua dài hạn TIC', 'foreign direct investment': 'Đầu tư trực tiếp nước ngoài',
  'official reserves assets': 'Tài sản dự trữ chính thức', 'foreign currency reserves': 'Dự trữ ngoại hối', 'reserve assets total': 'Tổng tài sản dự trữ',
  'fed\'s balance sheet': 'Bảng cân đối kế toán của Fed', 'construction orders': 'Đơn hàng xây dựng', 'net exports contribution': 'Đóng góp xuất khẩu ròng',
  'private house approvals': 'Phê duyệt nhà ở tư nhân', 'dallas fed mfg business index': 'Chỉ số sản xuất Fed Dallas',
  'mortgage lending': 'Cho vay thế chấp', 'boe consumer credit': 'Tín dụng tiêu dùng BoE', 'milk auctions': 'Đấu giá sữa',
  'durables excluding transport': 'Đơn hàng lâu bền trừ vận tải', 'durables excluding defense': 'Đơn hàng lâu bền trừ quốc phòng',
};

const SPEAKER = [
  [/^fed chair(?:man)?\s+/i, 'Chủ tịch Fed '], [/^fed vice chair(?: for supervision)?\s+/i, 'Phó Chủ tịch Fed '], [/^fomc member\s+/i, 'Thành viên FOMC '],
  [/^ecb president\s+/i, 'Chủ tịch ECB '], [/^ecb(?:'s)?\s+/i, 'ECB '], [/^boe gov(?:ernor)?\s+/i, 'Thống đốc BoE '], [/^mpc member\s+/i, 'Thành viên MPC '],
  [/^boj gov(?:ernor)?\s+/i, 'Thống đốc BoJ '], [/^rba gov(?:ernor)?\s+/i, 'Thống đốc RBA '], [/^rba assist gov\s+/i, 'Trợ lý Thống đốc RBA '],
  [/^rbnz gov(?:ernor)?\s+/i, 'Thống đốc RBNZ '], [/^boc gov(?:ernor)?\s+/i, 'Thống đốc BoC '], [/^snb chairman\s+/i, 'Chủ tịch SNB '],
  [/^german buba president\s+/i, 'Chủ tịch Bundesbank '], [/^buba president\s+/i, 'Chủ tịch Bundesbank '], [/^pboc gov(?:ernor)?\s+/i, 'Thống đốc PBoC '],
  [/^president\s+/i, 'Tổng thống '], [/^treasury sec(?:retary)?\s+/i, 'Bộ trưởng Tài chính Mỹ '],
];

function strip(list, s) {
  for (const [re, vi, code] of list) { if (re.test(s)) return { s: s.replace(re, ''), vi, code }; }
  return { s, vi: '', code: '' };
}

function base(s) {
  const k = s.toLowerCase().replace(/\s+/g, ' ').trim();
  if (BASE[k]) return BASE[k];
  let m;
  if ((m = /^(.+?)\s+speaks$/i.exec(s))) {
    for (const [re, vi] of SPEAKER) if (re.test(m[1])) return `${vi}${m[1].replace(re, '')} phát biểu`;
    return null;   // unknown speaker title: keep English
  }
  if ((m = /^(\d+)-(?:y|year)\s+(?:bond|note|jgb|bobl|bund|btp|oat|gilt|treasury gilt)?\s*auction$/i.exec(s))) return `Đấu giá trái phiếu ${m[1]} năm`;
  if ((m = /^(\d+)-(month|week)\s+bill auction$/i.exec(s))) return `Đấu giá tín phiếu ${m[1]} ${m[2].toLowerCase() === 'month' ? 'tháng' : 'tuần'}`;
  if ((m = /^(.+?)\s+(manufacturing|services|composite|construction|non-manufacturing)\s+pmi$/i.exec(s))) {
    const sec = { manufacturing: 'sản xuất', services: 'dịch vụ', composite: 'tổng hợp', construction: 'xây dựng', 'non-manufacturing': 'phi sản xuất' }[m[2].toLowerCase()];
    const brand = m[1].replace(/\b(?:germany|france|italy|spain|eurozone|india|china|japan|uk|us)\b/ig, '').replace(/\s+/g, ' ').trim();
    if (/manufacturing|services|composite|&|\band\b/i.test(brand)) return null;   // "X Manufacturing & Services PMI": keep English
    return `PMI ${sec}${brand ? ' ' + brand : ''}`;
  }
  if ((m = /^core\s+(.+)$/i.exec(s)) && BASE[m[1].toLowerCase()]) return `${BASE[m[1].toLowerCase()]} lõi`;
  if ((m = /^cftc\s+(.+?)\s+speculative net positions$/i.exec(s))) return `Vị thế ròng đầu cơ CFTC ${m[1]}`;
  return null;
}

/**
 * VI name for an English calendar title, or null when the base event is not in the dictionary.
 * @param {string} title  e.g. "German Final Manufacturing PMI", "CPI Flash Estimate y/y", "Fed Chair Powell Speaks"
 */
export function viTitle(title) {
  let s = String(title || '').trim();
  if (!s) return null;
  let measure = '';
  for (const [re, vi] of MEASURE) if (re.test(s)) { s = s.replace(re, ''); measure = vi; break; }
  const quals = [];
  let c = { vi: '' };
  for (let i = 0; i < 3; i++) {
    const q = strip(QUAL, s); if (q.vi) { s = q.s; quals.push(q.vi); continue; }
    const k = strip(COUNTRY, s); if (k.vi && !c.vi) { s = k.s; c = k; continue; }
    break;
  }
  for (const [re, vi] of MID_QUAL) if (re.test(s)) { s = s.replace(re, ''); quals.push(vi); }
  const b = base(s);
  if (!b) return null;
  return [b, /phát biểu$/.test(b) ? '' : c.vi, ...new Set(quals), measure].filter(Boolean).join(' ');
}

/** Country code (flag key) from an EUR title prefix: de, fr, it, es, else null. */
export function titleCountry(title) {
  const k = strip(COUNTRY, String(title || '').replace(/^(?:prelim|flash|final|revised)\s+/i, ''));
  return k.code || null;
}
