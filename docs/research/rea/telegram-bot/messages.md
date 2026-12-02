# Telegram: UI strings, bot texts, commands, notification types (old app.backcom.io + admin)

Static evidence only (captured bundles and i18n). Paths are relative to `docs/research/rea/`.
`app/i18n-*.json` keys are given as `namespace:key`. Admin strings are hard-coded Vietnamese in the bundle
(admin i18n files are a later translation map: `admin/i18n-admin-{vi,en}.json`).

## 1. Bot identity

| Item | Value | Evidence |
|---|---|---|
| Bot username | `@BackcomOfficialBot` | `app/pretty/pages_dashboard_settings_telegram-*.js` L227 `APP_DEEPLINK:"https://t.me/BackcomOfficialBot"`; docs `dashboard/docs:sections.10.lead` |
| Deep link used by the client | `https://t.me/BackcomOfficialBot?startapp=<token>` (Mini App start param, not `?start=`) | settings_telegram L280 |
| Mini App entry URL | app root `/` (page reads `tgWebAppStartParam`, `startapp`, `#tgWebAppData=`) | `app/pretty/pages_index-*.js` L39-L53 |
| Mini App SDK | `https://telegram.org/js/telegram-web-app.js?59` | pages_index L148; `app/endpoints.json` L2402 |
| Bot tokens (server env) | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_GROUP_BOT_TOKEN` | `admin/pretty/pages_admin_settings-*.js` L463 |
| Groups/channels named in data | `https://t.me/backcom_vietnam`, `https://t.me/BackcomTradingClub` (channels, type `social`), `https://t.me/BackcomTradingChat` (group, type `join_telegram_group`, 50000 points, `is_check:true`); group name "Backcom.io Global"; admin workspace group "Telegram Backcom Workspace" | `app/endpoints.json` L1310-L1363; docs `sections.10.blocks.24`; `admin/pretty/pages_admin_consult-*.js` L569 |

## 2. Bot commands (from the in-app user docs, `dashboard/docs:sections.10.blocks.16`)

| Command | EN description | VI description |
|---|---|---|
| `/start` | a welcome message with the **Open App** button and links to the community channels. | lời chào, nút **Open App** mở Mini App và link các kênh cộng đồng. |
| `/launch` | sends the **Open App** button again. | gửi lại nút **Open App**. |
| `/checkin` | your daily check-in. It shares one streak with Reward Hub, so you can check in once a day, either in the bot or on the web. Requires a linked Telegram and a verified email. | điểm danh hằng ngày. Dùng chung chuỗi điểm danh với Reward Hub nên mỗi ngày chỉ điểm danh được một lần, dù ở bot hay trên web. Cần Telegram đã liên kết và email đã xác minh. |
| `/danhsach` | lists the open price-prediction events with their rewards and end times. | xem các sự kiện dự đoán giá đang mở, phần thưởng và giờ kết thúc. |
| `/dudoan [coin] [price]` | submits a prediction, for example /dudoan BTC 65000. Each event accepts one prediction per account and per Telegram account, and it can't be changed once sent. | gửi dự đoán, ví dụ /dudoan BTC 65000. Mỗi sự kiện chỉ nhận một dự đoán cho mỗi tài khoản và mỗi Telegram; gửi rồi thì không sửa được. |
| `/leaderboard` | this week's top 10 most active members. | top 10 thành viên hoạt động sôi nổi nhất tuần. |
| `/help` | the command list, support contacts and community links. | danh sách lệnh, liên hệ hỗ trợ và link nhóm cộng đồng. |

Language note (`sections.10.blocks.17`): EN "The **/start** welcome is in English, while check-in, prediction and leaderboard
replies are currently in Vietnamese. Without a linked Telegram, **/checkin** and **/dudoan** only reply with a sign-up prompt."
VI "Tin chào của **/start** bằng tiếng Anh; các lệnh điểm danh, dự đoán và bảng xếp hạng trả lời bằng tiếng Việt. Chưa liên kết
Telegram thì **/checkin** và **/dudoan** chỉ trả về lời nhắc đăng ký."

Prediction rules (`dashboard/docs:sections.9.blocks.13.items.0`): `/dudoan` is posted **in the group** (example `/dudoan btc 65000`);
nearest guess to the closing price wins, tie goes to the earlier guess; settled daily at 14:00 UTC (VI text: 21:00 giờ Việt Nam).

Activity ranking: `sections.9.blocks.13.items.1` says the top 10 most active group members over the past 30 days are paid on the
1st of each month (minimum activity and number of active days). `/leaderboard` says "this week's top 10". The period differs
between the two texts; both are copied as found.

No bot reply text itself (welcome wording, button labels other than "Open App", check-in reply) is present in the client.

## 3. Group moderation rules (bot moderates "Backcom.io Global", `sections.10.blocks.25`)

| Rule | EN | VI |
|---|---|---|
| Captcha | new members can't post until they tap the right answer to a simple sum (for example 4 + 7 = ?) within **5 minutes**. A wrong answer or no answer removes you from the group; just rejoin and try again. | thành viên mới bị khoá chat và phải bấm đúng đáp án một phép cộng (ví dụ 4 + 7 = ?) trong **5 phút**. Chọn sai hoặc quá giờ sẽ bị mời ra; vào lại nhóm để thử lần nữa. |
| Links | links to other sites (except tradingview.com), invite links to other groups, exchange referral links or codes, and forwarded messages are deleted with a warning. **3 warnings** within 30 days gets you banned. | link trang khác (trừ tradingview.com), link mời vào nhóm khác, link hay mã giới thiệu sàn và tin chuyển tiếp (forward) sẽ bị xoá kèm một lần cảnh cáo. Đủ **3 lần cảnh cáo** trong 30 ngày sẽ bị cấm khỏi nhóm. |
| Scam phrases | instant ban: "dm me", "guaranteed profit", "connect your wallet", "fund recovery" | cấm ngay: "dm me", "guaranteed profit", "connect your wallet", "fund recovery"… |
| Flood | more than 5 messages in 10 seconds mutes you for 1 hour. | gửi hơn 5 tin trong 10 giây sẽ bị khoá chat 1 giờ. |
| Raid | admins can temporarily block new members from joining for a few hours. | admin có thể tạm chặn người mới vào nhóm trong vài giờ. |
| Captcha buttons | "Only the person who just joined can use those buttons." (`blocks.31.items.4.a`) | "Nút captcha chỉ dùng được bởi chính người vừa vào." |

## 4. Notification types sent by the bot to a user (DM)

From `dashboard/docs:sections.10.blocks.19-21` and `blocks.31.items.3.a`:

| Type | Trigger | Content stated |
|---|---|---|
| Security alert | 2FA turned on, 2FA turned off, recovery codes viewed, recovery codes regenerated, password changed (security docs `sections.7.blocks.23.items.1` also lists password reset via Forgot password) | includes the IP address; same alert also emailed (email shows time UTC + IP, never password or reset link) |
| Prediction win | user wins a price-prediction event | congratulations with closing price, the user's prediction and reward points |

Stated as **not** sent over Telegram: exchange approvals, rebates, withdrawals ("not sent over Telegram yet").
No user-side Telegram notification toggle exists; the only preference is `email_notifications` (profile field) and the
Settings > Email page. Unlinking stops DMs (`sections.10.blocks.30`).

Group/admin messages (not DMs):
- Check-in reminder message with an image (`telegram.content.checkin_reminder_image_url`, admin settings L466).
- Every consult lead is posted to the "Telegram Backcom Workspace" group (`admin/pretty/pages_admin_consult-*.js` L569).
- Admin routing topics (see section 7) name the other admin feeds: new user, exchange connection, payout, referral reward,
  transaction approved, affiliate import, consult, support ticket.

## 5. Points ledger and task types tied to Telegram (user app)

| Type / reason | UI text EN | UI text VI | Evidence |
|---|---|---|---|
| ledger `type: "telegram_activity"` | `dashboard/rewards:v2.led_telegram` = "Telegram group activity" | "Hoạt động nhóm Telegram" | `app/pretty/pages_dashboard_rewards-*.js` L519, icon `/images/email/social/telegram.png` L559 |
| ledger `type: "checkin"` (web or `/checkin`) | `v2.led_checkin` | | rewards L519 |
| event `type: "join_telegram_group"` | `dashboard/tasks:join_telegram_group_required` = "Please join our Telegram group first" | "Vui lòng tham gia nhóm Telegram trước" | i18n |
| claim reason `"Telegram not linked"` | `dashboard/tasks:v2.r_tg_link` = "Link your Telegram account first, then join the group." + CTA `v2.cta_tg_link` = "Link Telegram" -> `/dashboard/settings/telegram` | "Cần liên kết tài khoản Telegram trước, sau đó tham gia nhóm." / "Liên kết Telegram" | `app/pretty/pages_dashboard_tasks-*.js` L258-L261 |
| claim reason `"Please join our Telegram group"` | `v2.r_tg_join` = "Join the group with your linked Telegram account, then press Check again." + join link (event `social_link`) + Recheck | "Tham gia nhóm bằng tài khoản Telegram đã liên kết, rồi bấm Kiểm tra lại." | tasks L262-L263 |

## 6. User app UI strings

### 6.1 Dashboard prompt (`common:telegram_link.*`), `app/pretty/pages_dashboard-*.js` L207-L290

| Key | EN | VI |
|---|---|---|
| `common:telegram_link.title` | Link Telegram Account | Liên kết Telegram |
| `common:telegram_link.description` | Sign in from Telegram in one tap and get account security alerts. | Đăng nhập nhanh từ Telegram và nhận cảnh báo bảo mật tài khoản. |
| `common:telegram_link.quick_login` | One-tap login via Telegram | Đăng nhập 1 chạm qua Telegram |
| `common:telegram_link.benefit_1` | Security alerts on Telegram | Cảnh báo bảo mật qua Telegram |
| `common:telegram_link.benefit_2` | Check-in & price prediction rewards | Điểm danh, dự đoán giá nhận thưởng |
| `common:telegram_link.benefits_title` | Benefits of linking: | Lợi ích khi liên kết |
| `common:telegram_link.link_button` | Link Now | Kết nối |
| `common:telegram_link.later` | Maybe later (code default "Maybe later") | Để sau |
| `common:telegram_link.success` | Telegram account linked successfully! | Liên kết Telegram thành công! |
| (aria) close | `common:close` default "Close" | |

### 6.2 Settings > Telegram (`dashboard/settings:*`), `app/pretty/pages_dashboard_settings_telegram-*.js`

| Key | EN | VI |
|---|---|---|
| `nav.telegram` | Telegram | Telegram |
| `nav.telegram_desc` | Link Telegram for login and alerts | Liên kết Telegram để đăng nhập và nhận thông báo |
| `tabs.notifications.telegram.title` | Telegram Notifications | Liên kết Telegram |
| `tabs.notifications.telegram.description` | Sign in fast through the Telegram Mini App and get account security alerts | Liên kết Telegram để đăng nhập nhanh qua Telegram Mini App và nhận cảnh báo bảo mật tài khoản |
| `telegram_connected` | Connected | Đã kết nối |
| `tabs.notifications.telegram.status.connect` | Connect | Kết nối |
| `tabs.notifications.telegram.status.connected` | Connected | Đã kết nối |
| `tabs.notifications.telegram.status.disconnect` | Disconnect | Ngắt kết nối |
| `modals.telegram.title` | Connect Telegram | Kết nối Telegram |
| `modals.telegram.heading` (unused in bundle) | Connect with Telegram | Kết nối bằng Telegram |
| `modals.telegram.description` | Tap the button below to open the Backcom Mini App in Telegram. The Telegram account you're using will be linked to Backcom. | Bấm nút bên dưới để mở Backcom Mini App trong Telegram. Tài khoản Telegram bạn đang dùng sẽ được liên kết với Backcom. |
| `modals.telegram.link` | Open Telegram to link | Mở Telegram để liên kết |
| `modals.telegram.linking` | Linking... | Đang liên kết... |
| `modals.telegram.error` | Failed to connect to Telegram. Please try again. | Không kết nối được Telegram. Vui lòng thử lại. |
| `modals.telegram.retry` | Retry | Thử lại |
| `buttons.close` | (modal close) | |
| `tabs.notifications.telegram.disconnect.confirm.title` | Confirm Disconnection | Xác nhận ngắt kết nối |
| `tabs.notifications.telegram.disconnect.confirm.message` | Are you sure you want to disconnect your Telegram account? You will no longer receive notifications via Telegram. | Bạn có chắc muốn ngắt kết nối Telegram? Bạn sẽ không nhận được thông báo qua Telegram nữa |
| `tabs.notifications.telegram.disconnect.confirm.button` | Disconnect | Ngắt kết nối |
| `tabs.notifications.telegram.disconnect.password` | Current password (code default) | Mật khẩu hiện tại |
| `common:cancel` | Cancel button of the confirm dialog | |
| `tabs.notifications.telegram.toast.linked` | Telegram connected! | Đã liên kết Telegram! |
| `tabs.notifications.telegram.toast.link_failed` | Couldn't link your Telegram account | Không liên kết được tài khoản Telegram |
| `tabs.notifications.telegram.toast.link_error` | Couldn't link your Telegram account. Please try again. | Không liên kết được tài khoản Telegram. Vui lòng thử lại. |
| `tabs.notifications.telegram.toast.token_failed` | Couldn't create the Telegram link. Please try again. | Không tạo được liên kết mở Telegram. Vui lòng thử lại. |
| `tabs.notifications.telegram.toast.disconnected` | Telegram disconnected | Đã ngắt kết nối Telegram |
| `tabs.notifications.telegram.toast.disconnect_failed` | Couldn't disconnect Telegram | Không ngắt kết nối được Telegram |
| Connected card | `@{telegram_username}` and `UID {telegram_id}`, avatar from profile `avatar` | (literal) |

Toast precedence: on a non-success response the client shows the server `message` first, then the i18n fallback
(`link_failed`, `disconnect_failed`). Service fallbacks (English, hard-coded in the service module 15574) are:
"Link token created successfully" / "Failed to create link token" / "Error creating link token";
"Telegram account disconnected successfully" / "Failed to disconnect Telegram account" / "Error during Telegram account disconnection";
"Telegram account linked successfully" / "Telegram account linking failed" / "Error during Telegram account linking";
"Telegram ID linked successfully" / "Telegram ID linking failed" / "Error during Telegram ID linking";
"Telegram login successful" / "Telegram login failed" / "Error during Telegram login";
"Registration completed successfully" / "Registration failed" / "Error during registration".

### 6.3 Mini App entry page (`/`), `app/pretty/pages_index-*.js`

The `auth:telegram.*` keys below are not in the captured i18n (no `auth` namespace in `app/i18n-*.json`), so the VI
defaults in the code are what renders. EN equivalents are not in the client except where shown.

| Key | Code default (VI) |
|---|---|
| `auth:telegram.loading.processing` / `.linking` / `.authenticating` / `.link_success` / `.login_success` / `.redirect_to_register` / `.loading` | (no default; key shown) |
| `auth:telegram.success.link_success` | Liên kết Telegram thành công! Đang chuyển hướng... |
| `auth:telegram.success.login_success` | Đăng nhập thành công! Đang chuyển hướng... |
| `auth:telegram.success.need_registration` | Cần đăng ký tài khoản. Đang chuyển hướng... |
| `auth:telegram.success.redirect_to_register` | Chuyển hướng đến trang đăng ký... |
| `auth:telegram.errors.link_failed` | Liên kết Telegram thất bại: (+ server message or `unknown_error` "Lỗi không xác định") |
| `auth:telegram.errors.token_expired` (server message contains "Token expired") | Token đã hết hạn. Vui lòng thử lại. |
| `auth:telegram.errors.already_linked` (contains "already linked") | Tài khoản Telegram này đã được liên kết với người dùng khác. |
| `auth:telegram.errors.invalid_token` (contains "Invalid token") | Token không hợp lệ. Vui lòng thử lại. |
| `auth:telegram.errors.no_data_in_hash` | Không tìm thấy dữ liệu Telegram trong hash |
| `auth:telegram.errors.no_user_data` | Không tìm thấy thông tin user trong dữ liệu Telegram |
| `auth:telegram.errors.no_telegram_data` | Không tìm thấy dữ liệu từ Telegram |
| `auth:telegram.errors.processing_error` | Có lỗi xảy ra khi xử lý dữ liệu Telegram: |
| `auth:telegram.errors.login_error` | Có lỗi xảy ra khi đăng nhập: |

Link confirmation (Telegram `WebApp.showConfirm`, fallback `window.confirm`), language from `navigator.language`:
- VI: "Gắn tài khoản Telegram này vào tài khoản Backcom {account_email}?\n\nChỉ đồng ý nếu đây là tài khoản của chính bạn."
- EN: "Link this Telegram account to the Backcom account {account_email}?\n\nOnly continue if this is your own account."
- Cancel result: VI "Đã huỷ liên kết." / EN "Linking cancelled."

Page `<title>`: "Backcom App".

### 6.4 Legacy Telegram login page strings (`common:telegram.*`), present in i18n, page not in captured bundle list

| Key | EN | VI |
|---|---|---|
| `common:telegram.title` / `page_title` | Telegram Login | Đăng nhập Telegram |
| `common:telegram.page_description` | Login with Telegram | Đăng nhập bằng Telegram |
| `common:telegram.subtitle` | Verify your account through Telegram | Xác thực tài khoản của bạn qua Telegram |
| `common:telegram.processing` | Processing... | Đang xử lý... |
| `common:telegram.success` | Success! | Thành công! |
| `common:telegram.error` | An error occurred | Có lỗi xảy ra |
| `common:telegram.login_success` | Login successful! Redirecting... | Đăng nhập thành công! Đang chuyển hướng... |
| `common:telegram.login_failed` | Login failed | Đăng nhập thất bại |
| `common:telegram.login_error` | An error occurred during login | Có lỗi xảy ra trong quá trình đăng nhập |
| `common:telegram.login_with_email` | Login with email | Đăng nhập bằng email |
| `common:telegram.missing_data` | Missing authentication data from Telegram | Thiếu thông tin xác thực từ Telegram |
| `common:telegram.no_data` | No authentication data found from Telegram | Không tìm thấy thông tin xác thực từ Telegram |
| `common:telegram.registration_required` | Registration required! Redirecting to sign up... | Cần đăng ký! Đang chuyển hướng đến trang đăng ký... |
| `common:telegram.registration_notice` | Telegram Registration: Your Telegram account (ID: {{id}}) will be linked to this account. | Đăng ký Telegram: Tài khoản Telegram của bạn (ID: {{id}}) sẽ được liên kết với tài khoản này. |
| `common:telegram.info_loaded` (used by /register prefill toast) | Telegram information loaded! Please complete your registration. | Đã tải thông tin Telegram! Vui lòng hoàn thành đăng ký. |
| `common:telegram.close_window` | Close window | Đóng cửa sổ |

Register page: `auth/register:form.telegram_username.label/placeholder` (optional field, `@` stripped) and
`form.telegram_notice` with `{telegramId}` (shown when a Telegram id came from the Mini App). The `auth/register`
namespace is not in the captured i18n.

### 6.5 Legacy UID modal (`dashboard/notifications:telegram_modal.*`), no consumer in captured bundles

| Key | EN | VI |
|---|---|---|
| `telegram_modal.title` | Connect Telegram | Kết nối Telegram |
| `telegram_modal.bot.open` | Open Telegram Bot | Mở Bot Telegram |
| `telegram_modal.uid.label` | Enter your Telegram UID | Nhập UID Telegram của bạn |
| `telegram_modal.uid.placeholder` | e.g. 123456789 | ví dụ: 123456789 |
| `telegram_modal.uid.verify` | Verify UID | Xác thực UID |
| `telegram_modal.error.title` | Failed to connect to Telegram. Please try again. | Không thể kết nối với Telegram. Vui lòng thử lại. |
| `telegram_modal.error.retry` | Retry | Thử lại |
| `telegram_modal.close` | Close | Đóng |

These match the service method `linkTelegramById` -> `POST /auth/link-telegram-id {telegram_id}`.

### 6.6 In-app docs article (`dashboard/docs:sections.10.*`)

Full text (headings: Link Your Account, Sign In or Sign Up With Telegram, Bot Commands, Telegram Notifications,
Community Group, Unlink Telegram, FAQ) is in `app/i18n-en.json` / `app/i18n-vi.json` under `dashboard/docs.sections[10]`.
Notable lines not already quoted:
- Code expired or already used: "go back to the web page and press **Connect** again for a fresh code. A new code cancels the old one." (VI "Mã mới làm mã cũ hết hiệu lực.")
- "\"This Telegram account is already linked to another user\": one Telegram account can be linked to only one Backcom account."
- "Your account already has a Telegram linked: to switch to a different Telegram account, unlink the current one first."
- "Suspended accounts and admin accounts can't link Telegram." / "Admin accounts sign in only with email, password and 2FA."
- Unlink: "Type your current Backcom password and press **Disconnect**. With a wrong password, nothing is unlinked."
- Google-only accounts: use Forgot password to set a password, then unlink.
- Phishing FAQ: "The Mini App wants to link me to an email that isn't mine." -> "Cancel. Someone sent you a link code from their own account..."
- Docs button label "Link with Telegram Widget" (VI "Liên kết bằng Telegram Widget") differs from the live i18n label `modals.telegram.link` "Open Telegram to link".

## 7. Admin strings (hard-coded VI in `admin/pretty/pages_admin_settings-*.js` L129-L467)

Group nav: `Telegram` - hint "Group và chủ đề nhận từng loại tin; link và ảnh của bot. Token bot vẫn ở .env."
Rewards group hint: "Điểm danh, thưởng giới thiệu, thưởng hoạt động Telegram."

| Setting key | Card title | Field key | Label | Hint |
|---|---|---|---|---|
| `rewards.telegram` | Thưởng hoạt động Telegram (EN map: "Telegram activity reward") | `base_reward` | Thưởng thường (điểm) | |
| | | `top_reward` | Thưởng top (điểm) | |
| `telegram.routing` | Nơi nhận tin | `chat_id` | Chat thông báo chính | nhận tin hệ thống |
| | | `group_chat_id` | Group cộng đồng | điểm danh, kiểm tra thành viên |
| | | `group_topic_id` | Topic trong group | |
| | | `topic_new_user` | Topic: khách mới | |
| | | `topic_exchange` | Topic: kết nối sàn | |
| | | `topic_payout` | Topic: chi trả | |
| | | `topic_referral_reward` | Topic: thưởng giới thiệu | |
| | | `topic_transaction_approved` | Topic: duyệt giao dịch | |
| | | `topic_affiliate_import` | Topic: import affiliate | |
| | | `topic_consult` | Topic: đăng ký tư vấn | trống = topic khách mới |
| | | `topic_support` | Topic: ticket hỗ trợ | trống = topic General |
| | | (all) placeholder | "số, vd -1001234567890" | footer "Để trống = dùng giá trị trong .env. Token của bot vẫn đặt trong .env (TELEGRAM_BOT_TOKEN, TELEGRAM_GROUP_BOT_TOKEN)." |
| `telegram.content` | Link & ảnh của bot | `community_url` | Link cộng đồng | |
| | | `group_url` | Link group (nút Cộng Đồng, bot tiếng Việt) | |
| | | `vn_channel_url` | Link kênh tiếng Việt | |
| | | `start_image_vi_url` | Ảnh /start tiếng Việt (trống = ảnh mặc định) | |
| | | `start_image_en_url` | Ảnh /start tiếng Anh (trống = ảnh mặc định) | |
| | | `checkin_reminder_image_url` | Ảnh tin nhắc điểm danh | placeholder "https://…" |

Settings page intro (L612): "Chỉnh có hiệu lực trong vòng 30 giây, không cần deploy. Mỗi lần lưu được ghi vào nhật ký admin."
Save toast "Đã lưu: {title}", reset confirm 'Đưa "{title}" về mặc định?', reset toast "Đã về mặc định", errors "Không lưu được",
"Không thực hiện được", "Không tải được cài đặt".

Other admin Telegram strings:
- Consult page (`pages_admin_consult-*.js` L569/L573): "Khách để lại liên hệ ở popup “Đăng Ký Tư Vấn” trên backcom.io. Mỗi lượt cũng báo về nhóm Telegram Backcom Workspace." Search: "Tìm theo tên, email, số điện thoại hoặc Telegram". Lead `telegram` handle becomes a link `https://t.me/<handle>` only if it matches `/^[A-Za-z][A-Za-z0-9_]{4,31}$/` after stripping `@` (L406-L407).
- Users page: "Telegram ID", "Telegram Username" (detail, `N/A` when empty), contact icon link `https://t.me/<telegram_username>` with tip `@<username>` (L1393-L1404); stats card "Xác minh & bảo mật" row "Liên kết Telegram" (`stats.telegram` of `stats.total`, L1543); signup method label map `email/google/telegram` (L663); ban dialog "…không đăng nhập lại được bằng mật khẩu, Google hay Telegram…" (L1675); change-email dialog "…Telegram, ví và kết nối sàn giữ nguyên…" (L758).
- Marketing audience: Telegram column icon, title "Đã liên kết Telegram" / sr-only "Chưa liên kết Telegram" (L434-L437). Marketing segments preset `id:"telegram"`, "Đã liên kết Telegram", "Khách đã liên kết tài khoản Telegram.", rule `{field:"telegram_linked", op:"is_true"}` (L267-L269).
- Event editor (`4703-*.js` L313-L361): config key placeholder `telegram.chat_id`, value placeholder `-1001234567890`, JSON placeholder `{"telegram": {"chat_id": "-1001234567890"}}`, "Requires Check" checkbox (`is_check`).
- Source/attribution label map includes `telegram:"Telegram"` (`648-*.js` L332, short-links L78).
