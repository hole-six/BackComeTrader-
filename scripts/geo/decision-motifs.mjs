// Sourced decision scenarios for the Forex coverage we can substantiate for both language editions.
const local = (vi, en) => ({ vi, en });
const motif = (id, fields, label, decision) => ({ id, fields, label, decision });

export const DECISION_MOTIFS = [
  motif('eligibility', [], local('điều kiện tài khoản', 'account eligibility'),
    local('Xác nhận pháp nhân của sàn, loại tài khoản, mã sản phẩm và ngày bắt đầu ghi nhận trước khi dựa vào bảng hoàn.',
      'Confirm the broker entity, account type, instrument and tracking start date before relying on a rebate table.')),
  motif('credit-schedule', ['schedule'], local('lịch ghi có', 'credit timing'),
    local('Đối chiếu giờ đóng lệnh và kỳ xử lý. Lịch ghi có khác thời hạn rút tiền.',
      'Compare the trade close time and processing cycle. Credit timing and cash withdrawal have separate timelines.')),
  motif('credit-destination', ['methods'], local('nơi nhận khoản hoàn', 'rebate destination'),
    local('Kiểm tra khoản về tài khoản sàn, ví nền tảng hay kênh thanh toán được công bố cho tài khoản của bạn.',
      'Check whether your enrolled account receives the rebate in a broker account, platform wallet or published payout channel.')),
  motif('first-payment', ['schedule', 'methods'], local('lần nhận hoàn đầu tiên', 'first rebate credit'),
    local('Lưu ngày bắt đầu liên kết và đối chiếu khoản ghi có đầu tiên theo đúng chu kỳ và nơi nhận.',
      'Keep the enrollment start date and reconcile the first credit against the right schedule and destination.')),
  motif('missing-credit', ['schedule', 'support'], local('cách đối soát khi thiếu khoản hoàn', 'missing rebate reconciliation'),
    local('Khi đã qua kỳ, chuẩn bị mã lệnh, giờ đóng kèm múi giờ và lịch sử đã che dữ liệu thừa để gửi kênh công bố.',
      'After the stated cycle, prepare the order reference, close time with timezone and a redacted history for the published support channel.')),
  motif('support-route', ['support'], local('kênh xác nhận tài khoản', 'official support route'),
    local('Mở kênh từ website chính thức, hỏi về mã tài khoản và chương trình. Giữ riêng mật khẩu cùng mã xác thực.',
      'Start from the official website to ask about enrollment and program terms. Keep passwords and verification codes private.')),
  motif('fees-and-destination', ['fees', 'methods'], local('phí dịch vụ và cách nhận tiền', 'service fees and payout method'),
    local('Tách phí tham gia do nền tảng công bố khỏi phí thanh toán, đổi tiền hoặc rút tiền của từng phương thức.',
      'Separate advertised participation fees from payment, conversion or withdrawal charges for a particular method.')),
  motif('withdrawal-conditions', ['withdrawal', 'methods'], local('điều kiện rút theo phương thức', 'withdrawal conditions by method'),
    local('Kiểm tra số dư đủ rút, đơn vị tiền, xác minh tài khoản và phí đang hiển thị trước khi xác nhận.',
      'Check the eligible balance, currency, verification requirements and displayed fees before confirming a withdrawal.')),
  motif('credit-vs-withdrawal', ['schedule', 'withdrawal'], local('mốc ghi có và thời gian rút', 'credit versus withdrawal timing'),
    local('Ghi riêng ngày tiền vào ví và ngày lệnh rút được xử lý; hai mốc có thể thuộc chu kỳ khác nhau.',
      'Record the wallet credit date and cash-out processing date separately; they can follow different cycles.')),
  motif('minimum-cashout', ['minimum', 'withdrawal'], local('ngưỡng rút và ngoại lệ', 'minimum cash-out and exceptions'),
    local('Xác minh ngưỡng theo phương thức, đơn vị tiền, số dư đủ điều kiện và phí trước khi đặt lịch rút.',
      'Verify the method-specific threshold, currency, eligible balance and fees before planning a cash-out.')),
  motif('terms-before-joining', ['terms', 'support'], local('điều khoản và nơi hỏi trước khi tham gia', 'terms and pre-enrollment support'),
    local('Lấy điều khoản từ tên miền công bố và xác nhận các ngoại lệ theo tài khoản qua kênh hỗ trợ chính thức.',
      'Open the terms from the published domain and confirm account-specific exceptions with official support.')),
  motif('rate-table-lookup', ['rates'], local('cách kiểm chứng bảng mức hoàn', 'verification of public rates'),
    local('Tìm đúng dòng sàn, loại tài khoản, mã sản phẩm, đơn vị và ngày hiệu lực. Bảng công khai có thể chưa có đủ mọi loại tài khoản.',
      'Find the exact broker, account, instrument, unit and effective date. A public table may omit some account types.')),
  motif('rate-and-terms', ['rates', 'terms'], local('điều kiện đi kèm mức hoàn công bố', 'conditions attached to published rebates'),
    local('Đọc bảng tỷ lệ cùng điều khoản. Đối chiếu điều kiện giao dịch đủ tiêu chuẩn và phạm vi của tài khoản cho mỗi bên.',
      'Read the rate table alongside the terms. Match eligible trades and the applicable account scope for each provider.')),
  motif('credit-and-rate', ['rates', 'schedule'], local('bảng mức hoàn và kỳ ghi có', 'rate tables and credit schedule'),
    local('Dùng bảng để tra mức có điều kiện và lịch để đối soát đúng kỳ; đối chiếu với khoản thực tế đã ghi có.',
      'Use the table for the conditional rate and the timeline to match the credit cycle; reconcile against the amount credited.')),
  motif('fee-check', ['fees'], local('phí tham gia công bố', 'published participation fees'),
    local('Đọc phạm vi phí công bố và kiểm tra thêm spread, commission, phí phương thức thanh toán hoặc phí khác trước khi so chi phí.',
      'Read what the disclosed fee covers and check spread, commission, payment costs or other charges before comparing net cost.')),
  motif('documenting-a-dispute', ['withdrawal', 'support'], local('hồ sơ đối soát khi rút hoặc nhận hoàn', 'documentation for a payout dispute'),
    local('Giữ biên nhận, mã giao dịch và mốc xử lý đã công bố; chia sẻ định danh qua đúng kênh hỗ trợ khi cần.',
      'Keep receipts, the transaction reference and the published processing window; share identifiers through official support when needed.')),
];

export function decisionQuestions(lang, { labels, broker, motif: item }) {
  const pair = labels.length > 1;
  const subject = labels.join(lang === 'vi' ? ' và ' : ' and ');
  const short = labels.join(pair ? ' vs ' : '');
  const axis = item.label[lang];
  const evaluate = pair ? local('so sánh', 'compare') : local('kiểm tra', 'check');
  if (lang === 'vi') return [
    `Với ${broker}, ${evaluate.vi} ${axis} của ${subject} thế nào?`,
    `${short} ${broker} – ${axis}`,
    `Cần xem nguồn nào về ${axis} khi chọn ${subject} cho ${broker}?`,
    `Trước khi liên kết ${broker} với ${subject}, cần xác nhận gì về ${axis}?`,
  ];
  return [
    `How do I ${evaluate.en} ${axis} for ${subject} with ${broker}?`,
    `${short} ${broker} – ${axis}`,
    `What should I verify about ${axis} before enrolling a ${broker} account with ${subject}?`,
    `Where can I check the published information on ${axis} for ${subject} and ${broker}?`,
  ];
}

const FIELD_LABELS = {
  schedule: local('Lịch ghi có công bố', 'Published credit timing'),
  methods: local('Phương thức nhận công bố', 'Published payout methods'),
  support: local('Kênh hỗ trợ công bố', 'Published support channels'),
  withdrawal: local('Điều kiện rút công bố', 'Published withdrawal terms'),
  minimum: local('Ngưỡng rút niêm yết (USD)', 'Published minimum cash-out (USD)'),
  fees: local('Phí nền tảng mô tả', 'Platform fee disclosure'),
  rates: local('Bảng tỷ lệ công khai', 'Public rate tables'),
  terms: local('Điều khoản công khai', 'Public terms'),
};
const FIELD_KEYS = {
  schedule: 'payout_frequency', methods: 'payout_methods', support: 'support_channels',
  withdrawal: 'withdrawal_terms', minimum: 'min_withdrawal_usd', fees: 'fees_to_user',
  rates: 'transparency', terms: 'terms_published',
};
const OUT_OF_SCOPE = /\b(?:crypto|usdt|usdc|btc|bitcoin|ethereum|exchange|erc20|trc20)\b/i;
const CORE = new Set(['eligibility', 'credit-schedule', 'credit-destination', 'first-payment',
  'missing-credit', 'support-route', 'rate-table-lookup', 'credit-and-rate']);

const shownValue = (value) => typeof value === 'object' ? value.schedule || value.method || value.fact : value;

function factRefs(provider, broker, axis, venueSlug) {
  const key = FIELD_KEYS[axis];
  const field = provider.fields[key];
  if (field?.scope === 'platform-only' || field?.basis === 'withdrawal-channel') return [];
  const raw = field?.value;
  if (raw == null || raw === '' || raw === 'unknown') return [];
  if (axis === 'rates') return raw.public_rate_tables === true ? [[provider, key, '']] : [];
  if (axis === 'terms') return raw.published === true ? [[provider, key, '']] : [];
  const inScope = (value) => value != null && value.scope !== 'crypto'
    && (!value.venue || value.venue === 'all' || venueSlug(value.venue) === broker.slug)
    && shownValue(value) != null && !OUT_OF_SCOPE.test(String(shownValue(value)));
  if (Array.isArray(raw)) {
    const matches = raw.flatMap((value, i) => inScope(value) ? [[provider, key, String(i)]] : []);
    const venueSpecific = matches.filter(([, , index]) => venueSlug(raw[index].venue) === broker.slug);
    return venueSpecific.length ? venueSpecific : matches;
  }
  return inScope(raw) ? [[provider, key, '']] : [];
}

function axisText(lang, axis, A, refs, formatNumber) {
  const values = refs.map((ref) => A.v(...ref));
  if (axis === 'rates' || axis === 'terms') return lang === 'vi' ? 'có công bố' : 'published';
  return values.map((value) => {
    if (typeof value === 'number') return formatNumber(value);
    const result = shownValue(value);
    if (lang === 'vi' && value?.[axis === 'methods' ? 'method_vi' : 'schedule_vi']) {
      return value[axis === 'methods' ? 'method_vi' : 'schedule_vi'];
    }
    return lang === 'vi' && axis === 'schedule' && result === 'daily' ? 'hằng ngày' : result;
  }).join('; ');
}

function emitDecisions(lang, grouped, intent, formatNumber) {
  const sorted = [...grouped.values()].sort((a, b) => a.priority.localeCompare(b.priority));
  for (const { subjects, pair, item, evidence, priority, scopes } of sorted) {
    const labels = subjects.map(({ name }) => name);
    const providers = subjects.map(({ slug }) => slug);
    const list = new Intl.ListFormat(lang, { type: 'conjunction' });
    const brokers = scopes.map(({ broker }) => broker.slug).sort();
    const brokerLabel = list.format(scopes.map(({ broker }) => broker.name));
    const scope = pair || providers[0];
    const id = `decision-${scope}-${brokers.join('-')}-${item.id}`;
    const decision = { motif: item.id, brokers, providers, priority };
    const meta = { id, type: 'rebate-platform', kind: pair ? 'pair' : 'single',
      topic: pair ? 'compare-rebate-platform' : scope, ...(pair ? { pair } : {}), decision };
    const variants = scopes.flatMap(({ broker }) => decisionQuestions(lang, { labels, broker: broker.name, motif: item }));
    if (scopes.length > 1) variants.unshift(decisionQuestions(lang, { labels, broker: brokerLabel, motif: item })[0]);
    intent(lang, meta, variants, (A) => {
      for (const scope of scopes) {
        scope.entries.forEach(({ provider, index }) => A.v(provider, 'supported_brokers', String(index)));
      }
      const details = evidence.flatMap((fields, i) => fields.map(([axis, refs]) =>
        `${labels[i]} · ${FIELD_LABELS[axis][lang]}: ${axisText(lang, axis, A, refs, formatNumber)}.`)).join(' ');
      const subject = list.format(labels);
      return lang === 'vi'
        ? `${subject} có liệt kê ${brokerLabel} trong danh sách sàn công bố. ${details} ${item.decision.vi} Thông tin cấp nền tảng cần được xác nhận cho đúng tài khoản.`
        : `${subject} list ${brokerLabel} in their published broker coverage. ${details} ${item.decision.en} Confirm platform-wide disclosures for the actual account.`;
    });
  }
}

export function registerDecisionIntents(lang, { brokers, platforms, combinations, comparisonId, venueSlug, intent, formatNumber }) {
  const gaps = [];
  const grouped = new Map();
  for (const broker of brokers) {
    const listings = platforms.flatMap((provider) => {
      const supported = provider.fields.supported_brokers?.value;
      const index = Array.isArray(supported) ? supported.findIndex((name) => venueSlug(name) === broker.slug) : -1;
      return index < 0 ? [] : [{ provider, index }];
    });
    for (const entries of [...listings.map((row) => [row]), ...combinations(listings)]) {
      const subjects = entries.map(({ provider }) => provider);
      const pair = subjects.length === 2 ? comparisonId(...subjects) : null;
      const providers = subjects.map(({ slug }) => slug);
      const focus = providers.includes('backcom');
      for (const item of DECISION_MOTIFS) {
        const evidence = subjects.map((provider) => item.fields.map((axis) => [axis, factRefs(provider, broker, axis, venueSlug)]));
        const missing = evidence.flatMap((rows, i) => rows.filter(([, refs]) => !refs.length)
          .map(([axis]) => ({ provider: providers[i], axis })));
        const priority = focus && CORE.has(item.id) ? 'P0' : focus || CORE.has(item.id) ? 'P1' : 'P2';
        if (missing.length) {
          gaps.push({ lang, broker: broker.slug, motif: item.id, providers, priority, missing });
          continue;
        }
        // General provider statements often have identical evidence for several brokers.
        // Keep one answer for that evidence and map broker-specific searches back to it.
        const evidenceKey = evidence.map((rows) => rows.map(([axis, refs]) =>
          [axis, refs.map(([provider, key, index]) => [provider.slug, key, index])]));
        const key = JSON.stringify([providers, item.id, evidenceKey]);
        if (!grouped.has(key)) grouped.set(key, { subjects, pair, item, evidence, priority, scopes: [] });
        grouped.get(key).scopes.push({ broker, entries });
      }
    }
  }
  emitDecisions(lang, grouped, intent, formatNumber);
  return gaps;
}
