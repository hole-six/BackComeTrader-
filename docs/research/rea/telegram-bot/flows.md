# Telegram flows (old app.backcom.io + admin), static reconstruction

All paths relative to `docs/research/rea/`. The API base is `/api` (client calls `/auth/...`, axios base adds `/api`;
`app/endpoints.json` lists them as `/api/auth/...`). Every response uses the envelope `{success, message, data}`; the
client service (module 15574) treats HTTP 200 as success and reads `res.data.data || res.data`. None of the Telegram
writes were exercised in the capture (`app/endpoints.json` L2293-L2356: `"observed": false`), so response bodies below
are what the client reads, not observed payloads.

## F1. Link from the web (Settings > Telegram, bot deep link + Mini App)

Source: `app/pretty/pages_dashboard_settings_telegram-adabab79c4507898.js` (module 13107 L201-L356, service 15574 L357-L455; deep link L227/L280, profile L233, unlink L287, password input L350),
`app/pretty/pages_index-9dd373c828bb2959.js` (Mini App entry, L14-L143).

1. Page mount: `GET /api/user/profile` once. If `data.telegram_id` is truthy the card shows connected
   (`username = data.telegram_username`, `uid = String(data.telegram_id)`, `avatar = data.avatar`); otherwise "not connected".
   Profile fields: `telegram_id: number|null`, `telegram_username: string|null` (`app/endpoints.json` L53-L54).
2. Not connected: benefits box (`common:telegram_link.quick_login|benefit_1|benefit_2`) and **Connect** button.
   Click -> modal state `connecting`, modal opens.
3. Modal button "Open Telegram to link" calls:
   `POST /api/auth/create-telegram-link-token` with **no body**.
   Expected response: `{success:true, data:{token:"<uuid>"}}`. Only `data.token` is read.
4. If `success && data.token`: close modal, then **same-tab navigation**
   `window.location.href = "https://t.me/BackcomOfficialBot?startapp=" + encodeURIComponent(token)`.
   Else toast `tabs.notifications.telegram.toast.token_failed`.
5. Telegram opens the bot's Mini App (main Mini App configured server-side at BotFather) at the app root `/` with
   `start_param = token`. The entry page loads `telegram-web-app.js?59`, waits for `window.Telegram.WebApp`
   (polls every 100 ms, max 50 tries = 5 s), calls `WebApp.ready()` and `WebApp.expand()`.
6. Mode detection: `start_param` matching UUID regex
   `/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i` => mode `link`, else mode `login` (F3).
   So the link token is a UUID.
7. Link request: `POST /api/auth/link-telegram-with-token`
   ```
   { id:"<tg user id as string>", first_name, last_name, username, photo_url,
     auth_date:"<string>", hash:"<initData hash>", tgWebAppData:"<raw initData string>", token:"<uuid>" }
   ```
   No app session is needed for this call in the Mini App (the user is identified by the token).
8. If the response is success with `data.requires_confirmation === true`, the page shows
   `Telegram.WebApp.showConfirm(...)` (fallback `window.confirm`) with `data.account_email` (masked email, per docs
   `sections.10.blocks.7.items.0`): "Link this Telegram account to the Backcom account {account_email}? Only continue if this is
   your own account." On OK it repeats the same POST with `confirm:true` added. On cancel: result
   `{success:false, message:"Linking cancelled."}`.
9. Final response handling (mode link):
   - `data.two_factor_required && data.temp_token` -> `sessionStorage.pending_2fa_token = temp_token`, go to `/login?skipIntro=true` (2FA step).
   - success -> store `data.access_token` (remember=true), `localStorage.user_info = JSON(data.user)`, refresh user, `replace('/dashboard')`.
     So **linking also signs the Mini App into the dashboard**.
   - failure -> message `auth:telegram.errors.link_failed` + server message, mapped by substring:
     `"Token expired"` -> token_expired, `"already linked"` -> already_linked, `"Invalid token"` -> invalid_token.
10. Back on the web: **no polling, no websocket, no postMessage listener**. The settings page fetches the profile only on mount;
    docs step 4 tells the user to "go back to the Telegram page on the web and reload it" (`sections.10.blocks.7.items.1`).
    Captured page load shows `GET /api/user/profile` x2, `/api/user/notifications`, `/api/market/ticker` only
    (`app/ev/pages/dashboard_settings_telegram.json`, `app/routes.json` L980-L984).

Token rules (docs, server-side): single use, expires after **10 minutes**, a new code cancels the old one
(`dashboard/docs:sections.10.blocks.5.items.0`, `blocks.9.items.0`, `blocks.31.items.0.a`). One Telegram per account and one
account per Telegram; suspended and admin accounts cannot link (`blocks.9.items.1-3`).

## F2. Link via Telegram Login Widget redirect (legacy path, still in code)

Source: settings_telegram L265-L277 (handler), L238-L262 (link + postMessage L251) and `app/pretty/pages_dashboard_settings-*.js` L150-L158 (redirector).

1. Something external redirects to `/dashboard/settings?…#tgAuthResult=<base64 JSON>` or
   `/dashboard/settings/telegram?mode=link#tgAuthResult=...`. The `/dashboard/settings` redirector keeps a `#tgAuthResult`
   hash and also maps `?tab=` / hash `telegram|notifications` to `/dashboard/settings/telegram`.
2. With `query.mode === "link"` and a `#tgAuthResult=` hash, the page decodes `JSON.parse(atob(...))` and, if `id`,
   `first_name`, `auth_date`, `hash` exist, calls `POST /api/auth/link-telegram` with
   `{id, first_name, last_name, username, photo_url, auth_date, hash}` (all strings for id/auth_date).
3. Success: reads `data.user.{telegram_username, telegram_id, telegram_avatar|telegram_photo_url}`, sets connected,
   toast `toast.linked`, then if opened as a popup: `window.opener.postMessage({type:"TELEGRAM_LINKED_SUCCESS"}, origin)` and
   `window.close()` after 2 s. Failure: toast server message or `toast.link_failed`; exception: `toast.link_error`.
4. Then `router.replace('/dashboard/settings/telegram')` (shallow) to drop the hash.

No widget script (`telegram-widget.js`, `oauth.telegram.org`) and no listener for `TELEGRAM_LINKED_SUCCESS` exist in the
captured bundles, so nothing in the current client starts this flow.

## F3. Sign in / sign up inside the Mini App (no token)

Source: `app/pretty/pages_index-*.js` L39-L141, `app/pretty/pages_register-*.js` L530-L556.

1. User opens `@BackcomOfficialBot`, sends `/start`, taps **Open App** (docs `sections.10.blocks.13`). Entry page `/`
   detects Telegram by `?tgWebAppStartParam`, `?startapp`, `#tgWebAppData=` or `Telegram.WebApp.initData`.
   Outside Telegram it just redirects to `/dashboard` (authenticated) or `/login`.
2. `POST /api/auth/telegram-login` with `{id, first_name, last_name, username, photo_url, auth_date, hash, tgWebAppData}`.
   (`app/endpoints.json` L2297 says `{ init_data }`; the bundle sends the object above.)
3. Response branches:
   - `data.two_factor_required && data.temp_token` -> `sessionStorage.pending_2fa_token`, `/login?skipIntro=true`.
   - success with `data.access_token` (+ `data.user`) -> signed in, `/dashboard`.
   - success with `data.requires_registration` -> `localStorage.telegram_user = {...data.telegram_user, init_data: tgWebAppData}`,
     `replace('/register?skipIntro=true')`.
   - failure (not link mode) -> same `telegram_user` from the Telegram user (`{id, first_name, last_name, username, photo_url, init_data}`) and go to register.
4. Register page reads `localStorage.telegram_user`: prefills first/last name, remembers `id`, `username`, `init_data`,
   toasts `common:telegram.info_loaded`, shows `form.telegram_notice {telegramId}`, hides the Google button.
5. Submit `POST /api/auth/register` with the normal fields plus `telegram_username` (typed or from Telegram) and, when both
   exist, `telegram_id` + `tgWebAppData` (raw initData, server re-verifies). On success `telegram_user` is removed, token stored,
   then `/dashboard` or `/auth/verify-email`.
6. `POST /api/auth/complete-telegram-registration` exists in the service (body passed through, 200/201 success) but no caller
   was found in the captured pages; `/auth/complete-profile` (name, country, birth, gender) is the old follow-up for
   Telegram-registered users (`app/routes.json` L111).
7. Admin accounts cannot sign in with Telegram; banned users are blocked from Telegram login too
   (`dashboard/docs:sections.10.blocks.14.items.3`; `admin/api-admin.json` L332).

## F4. Unlink

Source: settings_telegram L285-L298, L341-L352, service L439-L453.

1. Connected card -> red **Disconnect** -> confirm dialog (title/message/button i18n) with a password input
   (`type=password`, `autocomplete=current-password`).
2. `POST /api/auth/unlink-telegram` body `{password:"<current password>"}` (empty string if left blank; no client validation).
3. Success -> card resets to not connected, toast `toast.disconnected`. Failure -> toast server `message` or
   `toast.disconnect_failed`. Dialog closes and the password field clears either way.
4. Server rules (docs): wrong password => nothing unlinked; Google-only accounts must set a password via Forgot password first;
   after unlink that Telegram can no longer sign in and the bot stops DMs (`sections.10.blocks.28-31`).

## F5. Dashboard link prompt

Source: `app/pretty/pages_dashboard-ae1f98c4a9919afd.js` L207-L290 (dialog `P`, snooze write L282), L593-L604 (trigger), L765-L769 (mount).

1. When the auth user object is available: if `user.telegram_id` is falsy **and** not snoozed
   (`Number(localStorage.tg_link_prompt_snooze_until || 0) > Date.now()` is false), open the dialog.
   In the same effect it always calls `GET /api/user/profile` for `email_verified_at` (independent of telegram_id).
2. Dialog: Telegram logo, `common:telegram_link.title`, `.description`, 3 rows (`quick_login`, `benefit_1`, `benefit_2`).
3. **Link Now** -> `router.push('/dashboard/settings/telegram')` (does not close/snooze).
4. **Maybe later** -> `localStorage.tg_link_prompt_snooze_until = String(Date.now() + 259200000)` (**3 days**), close.
5. X button, Escape or overlay -> close only, no snooze (prompt returns on the next dashboard mount).
6. An `onSuccess` prop (toast `common:telegram_link.success`) is wired but the dialog never calls it.

## F6. Bot-side user features (documented, server-side)

Docs `dashboard/docs:sections.10.blocks.16-25`, `sections.9.blocks.13`:
1. `/start` (welcome EN + Open App button + community links), `/launch` (Open App again), `/help`.
2. `/checkin` -> same streak as web `POST /api/user/checkin` (config `GET /api/user/checkin/config` =
   `{max_streak:7, points_per_day:{1:1000,…,7:10000}}`); needs linked Telegram + verified email; ledger type `checkin`.
3. `/danhsach`, `/dudoan <coin> <price>` (group), one guess per event per account and per Telegram; daily settlement
   14:00 UTC; win => points + DM.
4. Group activity scoring -> monthly top 10 => ledger type `telegram_activity` ("Telegram group activity");
   `/leaderboard` weekly top 10. Admin amounts: `rewards.telegram {base_reward, top_reward}`.
5. Join-group tasks: event `type:"join_telegram_group"`, `is_check:true`, `config.telegram.chat_id`; claim
   `POST /api/user/events/{id}/claim`; server checks membership via the Bot API; reasons `"Telegram not linked"` and
   `"Please join our Telegram group"`; one claim per Telegram account. The Reward Hub task list filters out non-volume
   kinds, so these show only where rendered (`app/LEDGER.md` L869-L871).
6. Group moderation (captcha 5 min, link filter with 3 warnings / 30 days, scam phrases, flood 5 msgs / 10 s -> 1 h mute).

## F7. Admin: Telegram settings

Source: `admin/pretty/pages_admin_settings-c9067375919ba80b.js` L124-L140, L439-L467, L541-L600; `admin/api-admin.json` L1786-L1827.

1. `GET /api/admin/settings` -> `data.settings: [{key, value, default, customized, updated_at, updated_by}]`.
   Group "Telegram" shows keys `telegram.routing`, `telegram.content`; group "Thưởng" includes `rewards.telegram`.
2. Edit fields locally; **Lưu** -> `PUT /api/admin/settings {key, value}` (value = whole object for that key);
   toast "Đã lưu: {title}". **Về mặc định** -> confirm, `DELETE /api/admin/settings` with body `{key}`.
3. Effective within 30 s without deploy; every save goes to the admin audit log (page intro L612).
4. Value shapes (empty field = fall back to `.env`):
   ```
   telegram.routing = { chat_id, group_chat_id, group_topic_id,
     topic_new_user, topic_exchange, topic_payout, topic_referral_reward,
     topic_transaction_approved, topic_affiliate_import,
     topic_consult  /* empty = topic_new_user */,
     topic_support  /* empty = General topic */ }        // numeric strings, e.g. "-1001234567890"
   telegram.content = { community_url, group_url, vn_channel_url,
     start_image_vi_url, start_image_en_url, checkin_reminder_image_url }
   rewards.telegram = { base_reward, top_reward }        // points
   ```
   Bot tokens stay in env: `TELEGRAM_BOT_TOKEN` (main/login bot), `TELEGRAM_GROUP_BOT_TOKEN` (group bot).
   Note `admin/data-model.md` L253-L255 paraphrases these keys (`main_chat`, `community_group`, `topics.*`, `normal/top`);
   the bundle field names above are authoritative.

## F8. Admin: other Telegram touchpoints

1. Consult leads: each lead from the backcom.io "Đăng Ký Tư Vấn" popup is also posted to the "Telegram Backcom Workspace"
   group (topic `topic_consult`); list `GET /api/admin/consult?q=` searches name/email/phone/telegram
   (`admin/api-admin.json` L1755-L1763).
2. Users: detail shows `telegram_id`, `telegram_username`; contact link `https://t.me/<username>`; stats
   `GET /api/admin/users/overview` returns `telegram` (count linked) next to `verified`, `twofa` (`api-admin.json` L238);
   attribution `method: email|google|telegram` (L286); ban blocks Telegram login (L332).
3. Marketing: contacts rows have `telegram: bool` (audience column); segment preset rule `telegram_linked is_true`.
4. Events editor: `config` JSON with `telegram.chat_id` used by `is_check` events (membership check).
5. No admin page for broadcasting to Telegram, no integrations page and no Telegram test/send endpoint exist in the captured
   admin bundle (`admin/pretty` has no `integrations` page; the only admin Telegram API surface is `/api/admin/settings`).
