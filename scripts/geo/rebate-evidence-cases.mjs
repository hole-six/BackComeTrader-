const bi = (vi, en) => ({ vi, en });
const ref = (id, url, label, entity) => ({ id, url, label, entity });
const guide = ref('case-bct-closed-volume-proof', 'https://backcomtrader.vn/vi/library/articles/khi-nao-nhan-hoan-phi-forex',
  'BackComTrader · Rebate reconciliation example', 'backcomtrader');
const mt5 = ref('case-mt5-period-commission-proof', 'https://www.metatrader5.com/en/terminal/help/trading/performing_deals',
  'MetaTrader 5 · Commission and balance operations', 'metatrader');
const vantage = ref('case-vantage-entity-proof', 'https://www.vantagemarkets.com/regulations/',
  'Vantage · Regulations and licences', 'vantage');
const item = (id, refs, question, answer, condition) => ({ id, refs, question, answer, condition });

export const rebateEvidenceCases = {
  'rebate-evidence-worked-cases': {
    title: bi('Ví dụ đối chiếu bằng chứng về hoàn phí và chi phí', 'Worked cases for checking rebate and trading-cost evidence'),
    lead: bi('Xác định chứng cứ cần xem khi lệch khoản hoàn, commission hoặc phạm vi pháp nhân.',
      'Identify the evidence to check when rebates, commission or account-entity coverage differ.'),
    items: [
      item('rebate-proof-four-lots-three-credited', [guide],
        bi('Dự kiến 12 USD nhưng nhận 9 USD, cần rà bao nhiêu lot nếu mức giả định là 3 USD/lot?',
          'At an assumed USD 3 per lot, how much volume should I check if I expected USD 12 and received USD 9?'),
        bi('Chênh 3 USD tương ứng 1 lot theo mức giả định. Ghép lịch sử lệnh đóng với từng dòng sao kê để kiểm lot nào chuyển kỳ hoặc bị loại.',
          'The USD 3 difference corresponds to one lot at the assumed rate. Match closed trades with statement rows to see which lot moved to another period or was excluded.'),
        bi('Ví dụ giả định dùng cùng mức cho 4 lot, trước khi xác minh lệnh đủ điều kiện.',
          'Worked example using the same assumed rate for four lots before verifying trade eligibility.')),
      item('rebate-proof-mt5-end-of-period-commission', [mt5],
        bi('Nếu Deal MT5 không ghi commission nhưng số dư bị trừ cuối tháng, đối chiếu ở đâu?',
          'Where should I check if an MT5 deal shows no commission but the balance is debited at month end?'),
        bi('Mở History và tìm bút toán số dư của kỳ. MT5 có thể ghi phí ngay trên Deal hoặc chốt phí cuối kỳ bằng một bút toán số dư riêng, tùy cách sàn thu.',
          'Look for the period’s balance operation in History. Depending on the broker’s fee method, MT5 may show commission on the deal or settle it through a separate balance entry.'),
        bi('Phạm vi: phần commission tích lũy rồi được sàn chốt theo kỳ.',
          'Scope: commission accrued and settled periodically by the broker.')),
      item('rebate-proof-vantage-international-entity', [vantage],
        bi('Nếu thấy logo Vantage ở trang quốc tế, dùng tài liệu nào để kiểm có thuộc pháp nhân FCA tại Anh không?',
          'If I see Vantage branding on the international site, how do I verify whether the account is with the UK FCA-regulated entity?'),
        bi('Đọc tên bên ký trong thỏa thuận khách hàng và khớp với pháp nhân được nêu trên trang quy định. Vantage phân biệt trang quốc tế với trang Anh do Vantage Global Prime LLP vận hành.',
          'Read the contracting party in the client agreement and match it to the entity named in the regulatory notice. Vantage distinguishes its international site from the UK site operated by Vantage Global Prime LLP.'),
        bi('Ví dụ kiểm pháp nhân: xem thỏa thuận của đúng tài khoản và đúng kênh đăng ký.',
          'Entity-check example: use the agreement for the exact account and signup route.')),
    ],
  },
};
