# Admin state machines (app.backcom.io)

Reconstructed from the public admin chunks. Evidence paths are relative to `docs/research/rea/admin/` (`pretty/…:line`
is the readable copy, `src/chunks/…:1:col` the minified original). Where a transition is done by the server and only
seen indirectly in the UI, it is marked **(server, inferred)**.

## 1. Withdrawal (transaction `type=withdraw`)

```
             user POST /api/user/transactions  (+ OTP verify: /api/user/withdraw/verify-otp)
                              │  wallet balance is held (ledger: "− Rút (chờ / đã duyệt / hoàn tất)")
                              ▼
                         ┌─────────┐  admin PATCH /admin/transactions/{id}/status {status:"rejected", note}
                         │ pending │ ─────────────────────────────────────────────► rejected   (wallet refunded,
                         └─────────┘                                                            user notified)
                              │ admin PATCH … {status:"approved", onchain_transaction_id, note?}
                              ▼
                         ┌──────────┐   (server, inferred: payout confirmed / internal transfer done)
                         │ approved │ ───────────────────────────────────────────► completed
                         └──────────┘
```

- Statuses and labels: `pending` Chờ duyệt · `approved` Đã duyệt · `completed` Hoàn tất · `rejected` Từ chối
  (`pretty/pages_admin_requests-a6bab3f41fb5e7c0.js:786-795`).
- Approve and reject buttons render only when `status === "pending"` (`pretty/pages_admin_requests-a6bab3f41fb5e7c0.js:976`).
- Approve dialog (shared module 4105): `onchain_transaction_id` required, 1–255 chars; `note` ≤ 1000
  (`pretty/4105-7b9c7682f621be47.js:8-9`). Reject dialog: free-text reason, sent as `note`, shown to the user.
- Transactions page confirm copy: "Rejected withdrawals are refunded to the user's wallet. This cannot be undone."
- Bulk approve/reject loops the same call per id and skips rows not in `pending`
  ("Bỏ qua N giao dịch không ở trạng thái chờ").
- Guards before approval (settings `withdraw.*`, `pretty/pages_admin_settings-c9067375919ba80b.js`):
  - **Mandatory audit** (`withdraw.audit`): a withdrawal at or above an amount, or at or above a risk score, can be
    approved only from `/admin/requests/[id]`. That page loads `GET /admin/payout-audit/{id}?mark=1`, which records
    the audit.
  - **Limits** (`withdraw.limits`): max pending requests per user (1 = must wait), max per request, max per 24 h
    (pending + approved), and "only to a connected exchange UID".
  - **Networks** (`withdraw.networks`): per network enabled, code, label, chain, minimum, fee (fee < minimum), image.
  - **On-chain wallet review** (`withdraw.review`): an on-chain address can receive a withdrawal only after its
    wallet review is approved (see §3).
- Risk score (audit file): each flag High +30, Medium +12, Low +4, capped at 100. Levels `high|medium|low`.

## 2. UID link — crypto (`user_exchanges.status`)

```
 user POST /api/user/user-exchanges {exchange_id, uid,…} ──► pending
 pending  ──admin PATCH /admin/user-exchanges/{id}/status {status:"approved"}──►  approved
 pending  ──admin PATCH … {status:"rejected", reject_reason}─────────────────►  rejected  (reason shown to user)
 approved ──(server, inferred: account left the IB / API lost)──────────────►  inactive  ("Ngừng")
 rejected ──user POST /api/user/user-exchanges/{id}/reconnect {uid}─────────►  pending   (inferred from reconnect)
 any      ──admin DELETE /admin/user-exchanges/{id} (confirm)───────────────►  (deleted)
```

- Labels: `pending` Chờ duyệt, `approved` Đã duyệt, `rejected` Từ chối, `inactive` Ngừng
  (`digest/pages_admin_user-exchanges-…txt`).
- The reject dialog requires a reason, 1–1000 chars (`pretty/81-1da157c5b681ab18.js:8-9`).
- `connection_type`: `manual` (Thủ công) or `auto` (Tự động, API-key).
- Per-link Binance override: `spot_rate`/`futures_rate` (empty = default; Binance adds 20% on spot by itself).

## 3. On-chain wallet review (`wallet_reviews.status`)

```
 user POST /api/user/wallet-reviews ─► awaiting_video ("Chờ khách quay")
 awaiting_video ─user POST …/{id}/video (Google Drive upload)─► pending ("Chờ duyệt")     [also auto-opens a support ticket]
 pending ─reviewer POST /admin/wallet-reviews/{id}/decide {approve:true}──────────► approved
 pending ─reviewer POST … {approve:false, reason}─────────────────────────────────► rejected (reason shown to customer)
 awaiting_video|pending ─user creates a new request / gives up────────────────────► expired ("Bỏ dở")
 approved|rejected ─(server) after retention days──► video deleted from Drive
```

- Approve is enabled only after the video was played, which is logged, and all four checks are ticked: one
  continuous take; exchange profile page with a UID that matches one of the customer's connected UIDs; the deposit
  page on the right network with the address identical character for character; the verification code visible.
- Only emails listed in `WALLET_REVIEWERS` (env) can open the page. The settings carry the max video MB (5–100),
  max seconds and retention days.

## 4. Crypto rebate batch (`crypto_payouts`)

```
 cron Monday 09:00 VN (10:00 for "late-closing" exchanges) or admin POST /admin/crypto-payouts {exchange}
     ─► pending ("Chờ duyệt")   rows: credited|duplicate_period|skipped|error|held|recorded
 pending ─POST …/{id} {action:"rebuild"}─► pending (re-totalled)
 pending ─root: POST …/{id}/approve-code, then POST …/{id} {action:"approve", email_code}─► approved ("Đã cộng tiền", Backcom share credited)
 pending ─POST …/{id} {action:"reject"}─► rejected ("Đã từ chối"; locked, period payable only via manual import)
 exchange mode "auto" (e.g. BingX) ─► rows "recorded" (Đã ghi — sàn tự hoàn), no wallet credit, no approval
```

Row status labels: Đã cộng / Trùng kỳ / Bỏ qua / Lỗi / Giữ lại — kiểm tay / Đã ghi (sàn tự hoàn).
Fee = commission × 100 / divisor. The split is exchange % plus Backcom %.

## 5. Exness Turbo period (monthly)

```
 calculating ("Đang tính") ─period ends─► ended ("Hết kỳ — chờ chốt")
 ended ─(≥1 day after end) action:"lock"─► locked ("Đã chốt — chờ trả")   rows generated: provisional→awaiting
 locked ─action:"reopen" (only if nothing paid)─► calculating
 locked ─root: pay-code + action:"pay", email_code─► paid ("Đã trả")
 row: awaiting ⇄ held  (action:"hold" {payout_id, reason} / action:"release" {payout_id})
 row below the minimum payout ─► carried ("Cộng dồn") into the next period
```

Flags: `big` (reward ≥ $100) and `ultra_short` (≥ 50% of orders held ≤ 5 s). Tiers: hold ≤1:00 5%, ≤2:00 4%,
≤3:00 3%, ≤4:00 2%, ≤5:00 1%.

## 6. Reward redemption (`reward_histories.status`)

```
 user POST /api/user/redemption/redeem ─► Pending
 Pending ─admin PATCH /admin/reward-histories/{id} {status:"Delivery", note}─► Delivery
 Delivery ─PATCH {status:"Complete"}─► Complete
```

- Values are capitalised in the source (`["Pending","Delivery","Complete"]`, tone map `pending→warn, delivery→info,
  complete→success`, `pretty/pages_admin_reward-histories-5ce6ebeeaba52cf8.js:523-525`).
- The inline editor allows any value; the order above is the intended flow.
- `type`: `swag` (physical, delivered) or `cash` (USDT voucher credited to the wallet; it shows in the audit ledger as
  "+ Đổi thưởng Rewards Hub").

## 7. Event (`events.status`) and user claim

- Admin status: `active` ⇄ `inactive`, set one by one in the form or in bulk
  (`POST /admin/events/bulk-update-status {event_ids, status}`).
- The time phase is derived, not stored: `upcoming` (now < start_date), `ongoing` (between), `ended` (> end_date);
  invalid dates give "Ngày lỗi" (labels in shared module 84059).
- User claim: `GET /api/user/events?group_by=claim_status`, then `POST /api/user/events/{id}/claim`. When
  `is_check=true` the server verifies the condition before awarding `reward_point` (for example Telegram membership via
  `config.telegram.chat_id`).

## 8. Support ticket

`open` (Chờ trả lời) → staff reply → `pending` (Chờ khách) → customer reply → `open` …; a reply with `close: true`, or
`PUT {status:"closed"}`, gives `closed` (Đã xong). Wallet-verification tickets also show the linked wallet review
status.

## 9. Consult / FB lead

`new` (Mới) → `contacted` (Đã Liên Hệ) → `done` (Xong); any status → `spam`; "Về Mới" sends it back to `new`.
`PATCH /admin/consult/{id} {status|note}`.

## 10. Account (user)

- `status`: `active | inactive | suspended | pending | deleted`. Labels: Đang hoạt động / Ngưng / Đã khoá / Chờ /
  Đã xoá.
- Ban is a separate record: `POST /admin/users/{id}/ban {action:"ban"|"unban", reason, note}` keeps a history and
  shows `ban:{reason, at}` on the row.
- `role`: `user | admin | editor`. Editor is granted by the root admin and sees only `/admin/site/*`.
- `tier`: `basic | vip1 | vip2 | vip3`.

## 11. Site CMS content

`draft` ⇄ `published` for bonuses, account types, videos and posts. Editors can save drafts only; publishing, money
fields, links and codes are reserved to the main admin. A published account type can be edited only by the main
admin.
