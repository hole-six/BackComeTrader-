# Telegram bot (@BackcomOfficialBot) - obligation ledger (Phase 1, static)

Scope: how the old app.backcom.io and its admin use Telegram, reconstructed from captured bundles, i18n and endpoint maps
only. Nothing was sent to Telegram or to backcom.io. Paths are relative to `docs/research/rea/`.
`pretty/settings_telegram` = `app/pretty/pages_dashboard_settings_telegram-adabab79c4507898.js`,
`pretty/index` = `app/pretty/pages_index-9dd373c828bb2959.js`, `pretty/dashboard` = `app/pretty/pages_dashboard-ae1f98c4a9919afd.js`,
`pretty/admin_settings` = `admin/pretty/pages_admin_settings-c9067375919ba80b.js`, `docs10` = `app/i18n-{en,vi}.json`
`dashboard/docs.sections[10]` (the in-app "Telegram" help article).

Confidence: **E** = exact from executable client code; **D** = stated in the old site's own user docs/admin copy (server
behaviour described by the operator, not verified); **I** = inferred.

REA evidence (this folder, `ev/`): application analysis `ev/rea-tg-app-analysis.json`
(`ev_4f2d67ad…`, parent graph `ev_7dfff35ce231296541d94ecb2c5fbd2e605407c59d4593c92660c9ba12f1244a`, 7 selected app chunks),
feature traces in `ev/trace/*.result.json`, index `ev/rea-tg-trace-index.json`. Trace ids used below:
`T-token` ev_ab3a28d2… (create-telegram-link-token), `T-unlink` ev_4e6f958d… (unlink-telegram),
`T-withtoken` ev_df441307… (link-telegram-with-token), `T-login` ev_b5865e9e… (telegram-login),
`T-startapp` ev_8d3c19cf… (startapp), `T-tguser` ev_751af2d1… (localStorage telegram_user).
Seeds `tg_link_prompt_snooze_until`, `BackcomOfficialBot`, `Telegram not linked` returned `no-match` (they sit in
variables / object literals REA's string-seed matcher does not index); those rows rely on direct reads.
Existing admin traces reused: `admin/trace/admin-settings.result.json` (ev_00849829…), `admin-consult` (ev_878c42af…),
`admin-users` (ev_0f354f5c…), `admin-events` (ev_8e01778b…).

## A. Linking and login

| ID | Behaviour | Evidence | Conf |
|---|---|---|---|
| TG-1 | Bot username is `BackcomOfficialBot`; client constant `APP_DEEPLINK = "https://t.me/BackcomOfficialBot"`. | pretty/settings_telegram L227; docs10 lead, blocks.1 | E |
| TG-2 | Settings > Telegram reads link state from `GET /api/user/profile` once on mount: connected iff `data.telegram_id` truthy; shows `@telegram_username`, `UID telegram_id`, `avatar`. | pretty/settings_telegram L233-L237; `app/endpoints.json` L22, L53-L54 | E |
| TG-3 | Connect opens a modal; its button calls `POST /api/auth/create-telegram-link-token` with no body and reads only `data.token`. | pretty/settings_telegram L280, service L426-L438 (service module 15574 starts L357); `T-token` | E |
| TG-4 | On success the client navigates the same tab to `https://t.me/BackcomOfficialBot?startapp=<urlencoded token>` (Mini App deep link, **not** `?start=`). Failure toast `tabs.notifications.telegram.toast.token_failed`. `app/endpoints.json` L2344 says `?start=`; the bundle wins. | pretty/settings_telegram L280; `T-startapp` | E |
| TG-5 | The link token is a UUID: the Mini App treats `start_param` as a link token only if it matches `/^[0-9a-f]{8}-…-[0-9a-f]{12}$/i`; otherwise it runs Telegram login. | pretty/index L53-L56, L69 | E |
| TG-6 | Token is single-use, valid **10 minutes**, a new code cancels the old one. | docs10 blocks.5.items.0, blocks.6.caption, blocks.9.items.0, blocks.31.items.0.a | D |
| TG-7 | Mini App entry is the app root `/`: detects `?tgWebAppStartParam`, `?startapp`, `#tgWebAppData=` or `Telegram.WebApp.initData`; loads `telegram-web-app.js?59`, waits up to 5 s (50 x 100 ms), calls `ready()` + `expand()`. Outside Telegram it redirects to `/dashboard` or `/login`. | pretty/index L38-L51, L104-L107, L148 | E |
| TG-8 | Link call: `POST /api/auth/link-telegram-with-token {id, first_name, last_name, username, photo_url, auth_date, hash, tgWebAppData, token}` (id/auth_date as strings, tgWebAppData = raw initData). | pretty/index L15, L69-L73, L110-L116; settings service L398; `T-withtoken` | E |
| TG-9 | Two-step confirm: if response `data.requires_confirmation`, show `WebApp.showConfirm` with masked `data.account_email`; on OK resend with `confirm:true`; cancel => "Linking cancelled." / "Đã huỷ liên kết." | pretty/index L14-L30; docs10 blocks.7.items.0 | E |
| TG-10 | Successful link returns a session: `data.access_token` (stored, remember) + `data.user` (`localStorage.user_info`), then `/dashboard`. `data.two_factor_required + temp_token` => `sessionStorage.pending_2fa_token`, `/login?skipIntro=true`. | pretty/index L77-L85, L118-L126 | E |
| TG-11 | Link error mapping by server message substring: "Token expired" => token_expired, "already linked" => already_linked, "Invalid token" => invalid_token; otherwise `link_failed` + message. | pretty/index L89, L130 | E |
| TG-12 | Server rules: one Telegram per account and vice versa ("This Telegram account is already linked to another user"); account with a Telegram must unlink first to switch; suspended and admin accounts cannot link. | docs10 blocks.9.items.1-3 | D |
| TG-13 | **No status polling.** After the user opens the bot the web page does nothing; the user reloads (docs step 4). No `setInterval`, websocket or `message` listener on the settings page; captured page load shows only profile/notifications/ticker GETs. | pretty/settings_telegram (whole module); docs10 blocks.7.items.1; `app/routes.json` L980-L984; `app/ev/pages/dashboard_settings_telegram.json` | E |
| TG-14 | Telegram login (Mini App, no token): `POST /api/auth/telegram-login {id, first_name, last_name, username, photo_url, auth_date, hash, tgWebAppData}`. Branches: 2FA (`two_factor_required`, `temp_token`), session (`access_token`, `user`), or `requires_registration` (+ `telegram_user`). | pretty/index L74-L99, L117-L141, index service L161-L173; `T-login` | E |
| TG-15 | Unregistered Telegram user: `localStorage.telegram_user = {id, first_name, last_name, username, photo_url, init_data}` then `/register?skipIntro=true`; register prefills names, shows `form.telegram_notice {telegramId}`, hides Google, and sends `telegram_id` + `tgWebAppData` (+ `telegram_username`) in `POST /api/auth/register`; removes `telegram_user` on success. | pretty/index L85-L96, L127-L137; `app/pretty/pages_register-*.js` L532, L555-L556, L604-L609; `T-tguser` | E |
| TG-16 | Telegram sign-in exists only inside the Mini App; the web login page has no Telegram button. Admin accounts sign in only with email + password + 2FA. Bans block Telegram login. | docs10 blocks.13, blocks.14.items.3; `admin/api-admin.json` L332; `admin/pretty/pages_admin_users-*.js` L1675 | D |
| TG-17 | Legacy widget link: `/dashboard/settings/telegram?mode=link#tgAuthResult=<base64 JSON>` => `POST /api/auth/link-telegram {id, first_name, last_name, username, photo_url, auth_date, hash}`; on success reads `data.user.telegram_*`, toasts `toast.linked`, posts `{type:"TELEGRAM_LINKED_SUCCESS"}` to `window.opener` and closes after 2 s. `/dashboard/settings` preserves the `#tgAuthResult` hash and maps `tab=telegram|notifications`. No initiator or listener in captured code. | pretty/settings_telegram L238-L277; `app/pretty/pages_dashboard_settings-*.js` L150-L158 | E |
| TG-18 | Dormant service methods: `POST /api/auth/link-telegram-id {telegram_id}` (matches unused i18n `dashboard/notifications:telegram_modal.*` "Enter your Telegram UID") and `POST /api/auth/complete-telegram-registration` (no caller found). | settings service L411-L425, L372-L384; `app/i18n-en.json` `dashboard/notifications.telegram_modal` | E |

## B. Unlink

| ID | Behaviour | Evidence | Conf |
|---|---|---|---|
| TG-19 | Disconnect opens a confirm dialog with a current-password field; confirm calls `POST /api/auth/unlink-telegram {password}`; success resets card + toast `toast.disconnected`; failure toast = server message or `toast.disconnect_failed`. | pretty/settings_telegram L285-L298, L341-L352, service L439-L453; `T-unlink` | E |
| TG-20 | Wrong password => nothing unlinked; Google-only users set a password via Forgot password first; after unlink the Telegram can no longer sign in and DMs stop; relink any time with a new code. | docs10 blocks.28.items.1, blocks.30, blocks.31.items.2 | D |

## C. Dashboard prompt

| ID | Behaviour | Evidence | Conf |
|---|---|---|---|
| TG-21 | Prompt opens when the auth user has no `telegram_id` and `Number(localStorage.tg_link_prompt_snooze_until||0) <= Date.now()`. | pretty/dashboard L207, L593-L601; `app/LEDGER.md` APP-80 | E |
| TG-22 | "Maybe later" sets `tg_link_prompt_snooze_until = Date.now() + 259200000` (**3 days**); X/Escape/overlay close without snooze; "Link Now" pushes `/dashboard/settings/telegram`. | pretty/dashboard L276-L288; docs10 blocks.10 | E |
| TG-23 | Prompt content: Telegram logo, `common:telegram_link.title/description`, rows `quick_login`, `benefit_1`, `benefit_2`. A success toast handler (`telegram_link.success`) is wired but never called. | pretty/dashboard L207-L290, L765-L769 | E |

## D. Notifications and points

| ID | Behaviour | Evidence | Conf |
|---|---|---|---|
| TG-24 | Bot DMs a linked user on security changes: 2FA on/off, recovery codes viewed/regenerated, password changed (security docs also list password reset). Message includes IP; same alert is emailed. | docs10 blocks.20.items.0; `dashboard/docs.sections[7].blocks[23].items[1]`, `blocks[34].items[3]` | D |
| TG-25 | Bot DMs a prediction winner: closing price, the user's guess, reward points. | docs10 blocks.20.items.1 | D |
| TG-26 | Not sent over Telegram: exchange (UID) approvals, rebates, withdrawals; email is the main channel. | docs10 blocks.21, blocks.31.items.3.a | D |
| TG-27 | No user-side Telegram notification preference exists; only `email_notifications` / Settings > Email. | `app/endpoints.json` L52; `app/pretty/pages_dashboard_settings_emails-*.js` (Telegram only in nav) | E |
| TG-28 | Points ledger type `telegram_activity` renders "Telegram group activity" / "Hoạt động nhóm Telegram" with the Telegram icon; `join_telegram_group` rows also use the Telegram icon; `checkin` covers web and `/checkin`. | `app/pretty/pages_dashboard_rewards-*.js` L519, L559; docs `sections[9].blocks[5].items[3]` | E |
| TG-29 | Join-group task: event `type:"join_telegram_group"`, `is_check:true`, `social_link` = group URL, admin `config.telegram.chat_id`; claim `POST /api/user/events/{id}/claim`; server checks membership with Telegram; one claim per Telegram account. Reasons "Telegram not linked" (CTA to settings) and "Please join our Telegram group" (join link + recheck). | `app/endpoints.json` L1340-L1363, L1376; `app/pretty/pages_dashboard_tasks-*.js` L258-L263; `admin/pretty/4703-*.js` L313-L361; docs `sections[9].blocks[13].items[2]` | E/D |
| TG-30 | Group activity reward: monthly (1st) top 10 over 30 days with minimum activity; amounts from admin `rewards.telegram {base_reward, top_reward}`. `/leaderboard` text says weekly top 10 (inconsistent period in source docs). | docs `sections[9].blocks[13].items[1]`; docs10 blocks.16.items.5; pretty/admin_settings L439-L452 | D/E |

## E. Bot commands and group (server-side, documented)

| ID | Behaviour | Evidence | Conf |
|---|---|---|---|
| TG-31 | Commands: `/start` (EN welcome, Open App button, community links), `/launch` (Open App again), `/checkin`, `/danhsach`, `/dudoan [coin] [price]`, `/leaderboard`, `/help` (commands, support, community links). | docs10 blocks.16 | D |
| TG-32 | Reply language: `/start` English; check-in, prediction and leaderboard replies Vietnamese; unlinked users get only a sign-up prompt for `/checkin` and `/dudoan`. `/start` image per language from `telegram.content.start_image_{vi,en}_url`; VI bot "Cộng Đồng" button uses `group_url`. | docs10 blocks.17; pretty/admin_settings L466 | D/E |
| TG-33 | `/checkin` shares the web streak (`GET /api/user/checkin/config` `{max_streak:7, points_per_day}`, `POST /api/user/checkin`); needs linked Telegram + verified email. Check-in reminder message with image `checkin_reminder_image_url`. | docs10 blocks.16.items.2; `app/endpoints.json` L1235-L1290; pretty/admin_settings L466 | D/E |
| TG-34 | Predictions: `/dudoan` in the group, one guess per event per account and per Telegram, immutable; nearest to close wins, tie -> earlier; settled daily 14:00 UTC. No prediction UI or API exists in the app or admin bundles. | docs `sections[9].blocks[13].items[0]`; docs10 blocks.16.items.3-4 | D |
| TG-35 | Group "Backcom.io Global" moderated by the bot: join captcha (sum, 5 min, kick on fail; only the joiner can press), link filter (allow backcom.io and tradingview.com; delete + warn, 3 warnings in 30 days = ban), scam phrases instant ban, flood >5 msgs/10 s = 1 h mute, raid mode blocks joins for hours. | docs10 blocks.24-25, blocks.31.items.4 | D |
| TG-36 | Two bot tokens: `TELEGRAM_BOT_TOKEN` and `TELEGRAM_GROUP_BOT_TOKEN` (env only, not editable in admin). | pretty/admin_settings L131, L463 | E |

## F. Admin

| ID | Behaviour | Evidence | Conf |
|---|---|---|---|
| TG-37 | Settings API: `GET /api/admin/settings` -> `data.settings[{key, value, default, customized, updated_at, updated_by}]`; `PUT /api/admin/settings {key, value}`; `DELETE /api/admin/settings {key}` (reset to default, confirm). Effective within 30 s, audited. | pretty/admin_settings L549-L600, L612; `admin/api-admin.json` L1786-L1827; admin trace ev_00849829… | E |
| TG-38 | `telegram.routing` fields: `chat_id` (main notify chat, system messages), `group_chat_id` (community group: check-in, membership checks), `group_topic_id`, `topic_new_user`, `topic_exchange`, `topic_payout`, `topic_referral_reward`, `topic_transaction_approved`, `topic_affiliate_import`, `topic_consult` (empty = topic_new_user), `topic_support` (empty = General). Empty = `.env` value. | pretty/admin_settings L453-L464 | E |
| TG-39 | `telegram.content` fields: `community_url`, `group_url`, `vn_channel_url`, `start_image_vi_url`, `start_image_en_url`, `checkin_reminder_image_url`. | pretty/admin_settings L465-L467 | E |
| TG-40 | `rewards.telegram` fields: `base_reward`, `top_reward` (points). | pretty/admin_settings L439-L452 | E |
| TG-41 | Admin feeds routed to Telegram topics (implied by routing keys): new users, exchange connections, payouts, referral rewards, approved transactions, affiliate imports, consult leads, support tickets; consult leads explicitly "also posted to the Telegram Backcom Workspace group". | pretty/admin_settings L454; `admin/pretty/pages_admin_consult-*.js` L569; `admin/api-admin.json` L1763 | E/I |
| TG-42 | Users admin shows `telegram_id` / `telegram_username`, `t.me/<username>` contact link, overview stat `telegram` (linked count), signup attribution `method: email|google|telegram`. | `admin/pretty/pages_admin_users-*.js` L663, L1005-L1013, L1393-L1404, L1543; `admin/api-admin.json` L238, L286; admin trace ev_0f354f5c… | E |
| TG-43 | Marketing: contacts carry `telegram: bool` (audience column); segment preset `telegram_linked is_true`. No Telegram broadcast channel (email only). | `admin/pretty/pages_admin_marketing_audience-*.js` L434-L437; `pages_admin_marketing_segments-*.js` L267-L269 | E |
| TG-44 | Consult lead `telegram` handle links to `https://t.me/<h>` only if `/^[A-Za-z][A-Za-z0-9_]{4,31}$/` after stripping `@`. | `admin/pretty/pages_admin_consult-*.js` L406-L407; admin trace ev_878c42af… | E |
| TG-45 | No admin integrations page, Telegram test-send, or Telegram broadcast UI in the captured admin bundle; `admin/data-model.md` L253-L255 key names (`main_chat`, `community_group`, `topics.*`, `normal/top`) are a paraphrase, not the wire names. | `admin/pretty` file list; pretty/admin_settings | E |

## G. Cross-check against our rebuilt client (for the server agent; not evidence)

- `assets/js/app/settings.js` L557-L560 and `assets/js/app/mock/settings.json` L1178-L1184 use `?start=<token>` and a
  `bot_url` field; the old client used `?startapp=<token>` (Mini App) and read only `data.token` (TG-3/TG-4). Either works
  if our bot handles `/start <token>`; `startapp` requires a Mini App.
- `assets/js/admin/mock.js` L231-L232 shapes `telegram.routing` as `{main_chat, community_group, topics:{new_users,
  connections, payouts, consult, tickets}}` and `rewards.telegram` as `{normal, top}`; the old admin used the flat keys in
  TG-38/TG-40. The integrations card (mock.js L736, env `TELEGRAM_CHAT_ID`) has no counterpart in the old admin.
- `assets/js/app/dashboard.js` L395-L403 matches TG-21/TG-22 (3-day snooze).

## Server-side and unobservable

Not present in any client bundle; only the operator's docs describe some of it:
- Bot reply texts: `/start` welcome wording and images, `/help` text, support contacts, check-in reply, prediction
  confirmation and errors, leaderboard format, sign-up prompt for unlinked users, captcha message, warnings/ban notices.
- Inline keyboards / menus: only "Open App" (web_app button) and a VI "Cộng Đồng" button are named; menu button setup,
  BotFather command list registration and the Mini App URL are unknown.
- What the bot does on `/start <payload>` (if anything) - the old flow puts the token in `startapp`, so it never reaches `/start`.
- Security alert and prediction-win DM wording; admin topic message wording for each feed.
- Link token TTL and storage: 10 min / single use / newest wins come from docs only; the token format (UUID) is from code.
- Server validation of `hash` / `tgWebAppData` (initData HMAC), `auth_date` max age, masking rule for `account_email`.
- Exact server error messages beyond the substrings "Token expired", "already linked", "Invalid token",
  "Telegram not linked", "Please join our Telegram group".
- Webhook vs long polling, webhook URL/secret, rate limits, retry on 403 (user blocked the bot).
- Group activity scoring formula, minimum thresholds, monthly/weekly schedule, reward table per rank.
- Which events actually post to which admin topic, and message formats; how `chat_id` (main) differs from the group bot.
- `complete-telegram-registration` and `link-telegram-id` server behaviour (dormant in client).

## What a live session would add

With a test Telegram account linked to a test Backcom account (not done now), one could observe:
- The `create-telegram-link-token` response body (`token` only, or also expiry), and the exact TTL/one-use behaviour.
- The Mini App URL the bot opens, the `start_param` handling, the `requires_confirmation` payload and masked email format.
- `/start`, `/help`, `/launch` messages: text, images (VI/EN), inline keyboard layout, and whether the bot language follows
  the Telegram client language.
- `/checkin` replies (success, already checked in, unverified email, unlinked) and streak sync with the web.
- `/danhsach` / `/dudoan` / `/leaderboard` reply formats in the group, error cases (duplicate guess, closed event).
- Security-alert DM wording (toggle 2FA or change password on the test account) and the IP formatting.
- Group join captcha message, buttons, kick timing; link/forward deletion warnings.
- `unlink-telegram` error messages (wrong/empty password) and whether a DM is sent on link/unlink.
- The BotFather command menu (visible in the Telegram client's "/" menu) and the bot's description/about text.

## H. Our rebuild (BackComTrader bot, Phase 2) against this ledger

Code: `server/lib/telegram-bot.mjs`, `server/lib/telegram.mjs`, `server/routes/telegram.mjs`, `server/telegram-setup.mjs`,
migration `server/db/migrations/0005_telegram.sql`; client `assets/js/app/settings.js` (initTelegram),
`assets/js/app/dashboard.js` (prompt), `assets/js/admin/screens/extra.js` (Integrations panel). Tests:
`server/test/telegram.test.mjs` (mocked Bot API).

| Source | Ours | Why |
|---|---|---|
| TG-1 bot `@BackcomOfficialBot` | Our own bot, username from `TELEGRAM_BOT_USERNAME` (filled by `getMe`); the old handle is gone from the client | Owner: no old identity |
| TG-3 `create-telegram-link-token` → `data.token` | Same path; also returns `bot_url`, `expires_in`, `expires_at` | Client opens `bot_url` |
| TG-4/5/7/8 Mini App `?startapp=<uuid>` + `link-telegram-with-token` | `t.me/<bot>?start=<token>` → bot `/start <token>` (32-char base64url, sha256 stored) | Owner spec; no Mini App to host |
| TG-6 10 min, single use, newest wins | Same, enforced server-side | |
| TG-9/10 confirm step, link returns a session | No confirm (the token proves the web session); linking never signs anyone in | No Telegram login |
| TG-12 one Telegram per account | Same; linking the Telegram to another user moves it | |
| TG-13 no polling | Settings polls `GET /api/user/telegram` every 3 s while the dialog is open | Saves the reload |
| TG-14..18 Telegram login / register / widget | Not built (`/api/auth/telegram-login` etc. answer 404) | Out of scope |
| TG-19/20 unlink with password | Same path and body; Google-only accounts (no password) unlink without one; bot `/unlink` with confirm buttons | |
| TG-21..23 dashboard prompt, 3-day snooze | Same key and duration; shown only while the bot is configured; copy describes our bot | |
| TG-24..27 security + prediction DMs only; no rebate/withdraw/UID DMs; no toggle | Rebate, withdrawal, account link/wallet, ticket reply, reward, announcement DMs with per-category toggles (`users.telegram_prefs`) | Owner spec |
| TG-28..30, 33..35 points, check-in, predictions, group moderation | Not built | Not requested |
| TG-31/32 commands `/start /launch /checkin /danhsach /dudoan /leaderboard /help` | `/start /help /balance /rebates /accounts /withdraw /ref /support /lang /unlink` (+ `/id`), VI/EN, inline menu, 20/min per chat | Owner spec |
| TG-36 two bot tokens | One token | One bot |
| TG-37..41 `telegram.routing` topics in admin settings | `TELEGRAM_ADMIN_CHAT_ID` (one or more chat ids, no topics); alerts: leads, withdrawals, UID/forex links, tickets, wallet reviews, imports, batches, failed jobs, failed mail | Simpler; topics can come later |
| TG-45 no integrations page / test send / broadcast | /admin Integrations: status, "Đặt webhook", "Gửi thử", chat-id finder, Telegram broadcast | Owner spec |
