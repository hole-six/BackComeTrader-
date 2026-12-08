const bi = (vi, en) => ({ vi, en });
const exness = (id, slug, label) => ({
  id, entity: 'exness', url: `https://get.exness.help/hc/en-us/articles/${slug}`, label: `Exness · ${label}`,
});
const travel = exness('residence-exness-travel', '360017401440-Can-I-use-my-trading-accounts-internationally', 'International use');
const address = exness('residence-exness-address-change', '17537799854876-How-do-I-change-my-registered-address', 'Change registered address');
const requirements = exness('residence-exness-documents', '17537772392732-Verification-document-requirements', 'Verification documents');
const instructions = exness('residence-exness-verification', '360004039991-How-to-verify-your-Exness-account', 'Verification guide');
const vantage = {
  id: 'residence-vantage-swap-free', entity: 'vantage',
  url: 'https://global.vantagehelpcenter.com/hc/en-us/articles/14302813095311-How-can-I-open-a-Vantage-Swap-Free-account',
  label: 'Vantage · Swap-Free by region',
};
const exnessScope = bi('Phạm vi: hướng dẫn Exness về tài khoản và nơi cư trú của khách hàng.',
  'Scope: Exness’s account and residence guidance.');
const item = (id, refs, question, answer, condition = exnessScope) => ({ id, refs, question, answer, condition });

export const brokerResidenceGuide = {
  'broker-residence-verification': {
    title: bi('Kiểm quốc gia cư trú và điều kiện tài khoản sàn', 'Verify broker account and residence requirements'),
    lead: bi('Đọc yêu cầu giấy tờ, thay đổi địa chỉ và tùy chọn tài khoản theo phạm vi của từng sàn.',
      'Read document, address change and regional account requirements for the applicable broker.'),
    items: [
      item('residence-exness-temporary-travel', [travel],
        bi('Đi nước ngoài tạm thời, tôi kiểm gì để vẫn dùng được tài khoản Exness?',
          'What should I check for my Exness account during temporary travel abroad?'),
        bi('Theo Exness, khi đi tạm thời hãy kiểm còn dùng được phương thức bảo mật đang hoạt động để xác nhận nạp hoặc rút. Giấy tờ địa chỉ vẫn phải khớp nơi cư trú lâu dài.',
          'For temporary travel, Exness says to keep access to the active security method needed to verify deposits and withdrawals. Proof of address still has to match permanent residence.')),
      item('residence-exness-permanent-move', [travel, address],
        bi('Khi chuyển quốc gia cư trú lâu dài, tôi cập nhật ngay trong khu vực cá nhân Exness cũ được không?',
          'Can I change the country in my existing Exness Personal Area after a permanent move?'),
        bi('Exness nêu quốc gia đăng ký không đổi trong cùng khu vực cá nhân. Nếu nơi mới được phục vụ, hướng dẫn yêu cầu đăng ký tài khoản mới và xác minh địa chỉ tại quốc gia đó.',
          'Exness says the registration country cannot change within the same Personal Area. If the new country is served, its guidance requires a new account and valid proof of address there.')),
      item('residence-exness-verified-home-address', [address],
        bi('Tài khoản Exness đã xác minh cần đổi địa chỉ trong cùng quốc gia thì bắt đầu ở đâu?',
          'Where do I start an Exness address update within the same country for a verified account?'),
        bi('Mở yêu cầu trong Support Hub từ khu vực cá nhân và chuẩn bị giấy tờ địa chỉ mới. Dùng kênh hỗ trợ trong tài khoản để cung cấp đúng thông tin họ yêu cầu.',
          'Open a Support Hub ticket from the Personal Area and prepare updated proof of address. Use the official account support channel for the details it requests.')),
      item('residence-exness-poi-versus-poa-country', [requirements],
        bi('Giấy tờ nhận dạng Exness và giấy tờ địa chỉ có phải được cấp ở cùng nước không?',
          'Do Exness proof of identity and proof of address have to be issued by the same country?'),
        bi('Exness cho phép giấy tờ nhận dạng từ quốc gia được chấp nhận. Giấy xác minh địa chỉ phải chứng minh địa chỉ tại cùng quốc gia đăng ký tài khoản.',
          'Exness accepts identity documents from eligible issuing countries. Proof of address must confirm an address in the account’s country of registration.')),
      item('residence-exness-id-showing-home-address', [requirements],
        bi('Thẻ căn cước có ghi địa chỉ dùng thay giấy tờ xác minh địa chỉ Exness được không?',
          'Can an identity card showing my address substitute for Exness proof of address?'),
        bi('Trang yêu cầu giấy tờ Exness loại giấy tờ nhận dạng khỏi nhóm được dùng làm chứng từ địa chỉ. Chọn loại giấy tờ địa chỉ được khu vực cá nhân chấp nhận.',
          'The Exness document requirements exclude identity documents as proof of address, even if they show an address. Use a proof-of-address document accepted in the Personal Area.')),
      item('residence-exness-proof-age-conflict', [requirements, instructions],
        bi('Tôi dùng mốc nào khi hai hướng dẫn Exness nêu tuổi chứng từ địa chỉ khác nhau?',
          'What should I do when two Exness guides give different ages for proof-of-address documents?'),
        bi('Hướng dẫn xác minh chung nêu trong sáu tháng, còn trang yêu cầu giấy tờ nêu trong một năm. Kiểm hướng dẫn hiển thị theo quốc gia và loại giấy tờ trong khu vực cá nhân.',
          'The verification overview mentions six months, while the document requirements mention one year. Check the instruction shown for your country and document type in the Personal Area.')),
      item('residence-vantage-swap-free-option', [vantage],
        bi('Nếu không thấy tùy chọn Swap-Free khi mở tài khoản Vantage thì kiểm ở đâu?',
          'Where can I verify Vantage Swap-Free availability if the option is missing?'),
        bi('Vantage hướng dẫn kiểm trong Client Portal hoặc App. Nếu tùy chọn không hiện, hỏi hỗ trợ về khu vực của tài khoản và điều kiện chuyển đổi.',
          'Vantage says to check the Client Portal or app. If the option is absent, ask support about eligibility in the account’s region and the conversion requirements.'),
        bi('Phạm vi: tùy chọn Swap-Free theo khu vực và điều kiện tài khoản Vantage.',
          'Scope: Vantage Swap-Free regional availability and account eligibility.')),
    ],
  },
};
