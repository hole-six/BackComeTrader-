# KEYS.md: khoá và thông tin đăng nhập chỉ chủ site lấy được / Owner keys guide

Tiếng Việt ở trên, **English below** (phần "English").

Tài liệu này liệt kê mọi khoá, mật khẩu ứng dụng và ID mà chỉ chủ site (owner) mới lấy được. Mỗi mục ghi rõ: mở khoá
tính năng gì, lấy ở đâu (đường dẫn trong console + URL), nhập giá trị gì, tên biến môi trường, cách dán an toàn, chi phí
và cách kiểm tra. Tên biến khớp với `server/lib/config.mjs` và `.env.example`.

Nhãn trạng thái (giống `.env.example`):

- **[v1]**: server đang đọc biến này ngay hôm nay.
- **[PLANNED]**: tên đã được giữ chỗ cho tính năng chưa có trong backend v1. Server bỏ qua cho tới khi tính năng ra mắt.
  Điền sớm cũng không sao.
- **[BUILD]**: giá trị công khai dùng khi build site tĩnh (GitHub Actions repository *Variable*), API không đọc.

Site production: `https://backcomtrader.vn`, VPS `14.225.255.110`. API chạy bằng Node 24 riêng tại
`/opt/node24/bin/node`. **Không bao giờ dùng lệnh `node` của hệ thống trên VPS** (đó là Node 18 của các site khác).

---

## Tóm tắt

| # | Mục | Mở khoá gì | Biến | Bắt buộc? | Chi phí |
|---|---|---|---|---|---|
| 1 | Google OAuth client | Đăng nhập bằng Google ở /app | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Nên có ngay [v1] | Miễn phí |
| 2 | Gmail App Password | Mọi e-mail: xác minh, quên mật khẩu, lead tư vấn, thông báo | `SMTP_USER`, `SMTP_APP_PASSWORD` | Nên có ngay [v1] | Miễn phí (~500 người nhận/ngày) |
| 3 | Cloudflare Turnstile | Captcha cho kiểm tra tài khoản, đánh giá sàn, tạo nhóm sync chart | `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Khi các tính năng đó chạy [PLANNED] | Miễn phí |
| 4 | Telegram bot | Khách liên kết Telegram, lệnh /balance /rebates..., thông báo hoàn phí/rút tiền, cảnh báo admin | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_CHAT_ID` (`TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET` do lệnh cài đặt tự điền) | Khi muốn dùng bot [v1] | Miễn phí |
| 4b | OANDA (chart gold/FX) | Giá XAUUSD, XAGUSD, FX (và CFD OANDA) trên /vi/tools/chart khớp mã OANDA:* của TradingView | `OANDA_API_TOKEN`, `OANDA_ACCOUNT_ID`, `OANDA_ENV` (lệnh cài đặt tự điền 2 biến sau) | Tuỳ chọn [v1] | Miễn phí (tài khoản Practice/demo) |
| 4c | Claude API (tóm tắt vĩ mô bằng AI) | Tiêu đề + đoạn tóm tắt do AI viết trên thẻ "Nhận định vĩ mô" (Phân tích → Vĩ mô); không có khoá thì vẫn chạy bằng văn bản quy tắc | `ANTHROPIC_API_KEY` (`OUTLOOK_AI_MODEL`, `OUTLOOK_AI_BUDGET_USD` do lệnh cài đặt điền) | Tuỳ chọn | ≈ 6–7 USD/tháng (Sonnet 5.5), trần mặc định 10 USD |
| 4d | CoinMarketCap API (Fear & Greed) | Chỉ số Sợ hãi & Tham lam (cùng chỉ số Binance hiển thị) lấy bằng khoá riêng thay vì API công khai không khoá; không có khoá vẫn chạy y hệt | `CMC_API_KEY` | Tuỳ chọn | Miễn phí (gói Basic 10 000 credit/tháng; dùng ≈ 3 000) |
| 4e | Deploy API (DeepSeek V4.1 Flash) — trợ lý AI Lisa | Trợ lý chăm sóc khách hàng trên mọi trang + trang quản trị (docs/ai-assistant.md) | `DEPLOY_API_KEY` (tuỳ chọn `AI_CHAT_MODEL`, `AI_CHAT=off`) | Tuỳ chọn | ≈ 0,0005–0,001 USD/câu trả lời; ngân sách đặt trong Admin → Trợ Lý AI (mặc định 20 USD, "đã chi" = chi phí thực × 2) |
| 5 | Cổng IB/partner các sàn forex | Đồng bộ/nhập hoa hồng để hoàn phí cho khách | `EXNESS_PARTNER_API_KEY`, `EXNESS_PARTNER_API_SECRET` (các sàn khác: nhập file) | [PLANNED] | Miễn phí |
| 6 | Affiliate API các sàn crypto | Đồng bộ UID được mời + hoa hồng | `OKX_AFF_*`, `BYBIT_AFF_*`, `BINANCE_AFF_*`, `BITGET_AFF_*`, `BINGX_AFF_*`, `MEXC_AFF_*`, `GATE_AFF_*`, `KUCOIN_AFF_*` | [PLANNED] | Miễn phí |
| 7 | Phương thức chi trả rút tiền | Chi trả rút tiền cho khách | `PAYOUT_MODE` (+ `PAYOUT_*` nếu tự động) | [PLANNED] | Phí mạng/sàn |
| 8 | GA4 + Meta Pixel | Đo lường (tuỳ chọn) | `GA4_MEASUREMENT_ID`, `META_PIXEL_ID` | Tuỳ chọn [BUILD] | Miễn phí |
| 9 | GitHub secret `VPS_SSH_KEY` | Tự động deploy khi push lên `main` | (GitHub secret) | Cho CI/CD | Miễn phí |

Không cần đi lấy ở đâu (server tự tạo hoặc chủ site tự quyết): `SESSION_SECRET` (setup.mjs tự sinh), `ADMIN_EMAILS`,
`ROOT_ADMIN_EMAILS`, `WALLET_REVIEWERS`, `VAPID_*` (sinh bằng công cụ web-push khi tính năng ra mắt), `PORT`,
`APP_ORIGIN`, `DB_PATH`.

---

## 0. Quy tắc dán khoá an toàn (đọc trước)

1. **Không bao giờ** dán khoá/mật khẩu vào chat (kể cả chat với AI), issue, commit, ảnh chụp màn hình hay file trong
   repo. File cấu hình thật chỉ nằm ở `/etc/backcomtrader/api.env` trên VPS (root:root, mode 600). `server/.env` dùng cho
   máy dev và đã bị git-ignore.
2. **Cách chính: `setup.mjs`** (hỏi Google + Gmail, che ký tự khi gõ secret, tự sinh `SESSION_SECRET`, ghi file mode 600,
   và **giữ nguyên** mọi biến khác đã có trong file):

   ```bash
   ssh root@14.225.255.110          # hoặc user có sudo
   sudo /opt/node24/bin/node /var/www/backcomtrader/api/setup.mjs
   sudo chown root:root /etc/backcomtrader/api.env && sudo chmod 600 /etc/backcomtrader/api.env
   sudo systemctl restart backcomtrader-api
   ```

   Chạy lại bao nhiêu lần cũng được: nhấn Enter để giữ giá trị cũ. `--print-google` chỉ in các giá trị cần nhập vào
   Google Console. `--rotate-secret` đổi `SESSION_SECRET` (mọi người bị đăng xuất).
3. **Telegram** có lệnh cài đặt riêng (mục 4.4: `telegram-setup.mjs`). **Biến [PLANNED] (Turnstile, API sàn...)**: setup.mjs chưa hỏi các biến này. Thêm bằng một trong hai cách:
   - Mở file bằng trình soạn thảo trên server: `sudo nano /etc/backcomtrader/api.env`, thêm dòng `TEN_BIEN=giatri`,
     lưu (Ctrl+O, Enter, Ctrl+X).
   - Hoặc gõ ẩn để secret không lọt vào lịch sử shell (thay `TEN_BIEN`):

     ```bash
     read -rs -p 'TEN_BIEN: ' V; echo; echo "TEN_BIEN=$V" | sudo tee -a /etc/backcomtrader/api.env >/dev/null; unset V
     sudo grep -c '^TEN_BIEN=' /etc/backcomtrader/api.env   # phải là 1; nếu 2 thì xoá dòng cũ bằng nano
     ```

   Nếu giá trị có dấu cách, `#` hoặc ký tự đặc biệt, đặt trong ngoặc kép: `TEN_BIEN="gia tri"`.
   Sau đó `sudo systemctl restart backcomtrader-api`.
4. **Không truyền secret làm đối số dòng lệnh** (ví dụ `curl -d secret=...` gõ thẳng) vì nó vào `~/.bash_history` và
   danh sách tiến trình. Các lệnh kiểm tra bên dưới dùng `read -rs` để tránh việc đó.
5. **Nếu lỡ lộ** một khoá: thu hồi ngay ở nơi cấp (Google: reset secret; Gmail: xoá App Password; BotFather: `/revoke`;
   sàn: xoá API key), tạo khoá mới, dán lại bằng các bước trên.
6. Kiểm tra chung sau mỗi lần đổi:

   ```bash
   systemctl status backcomtrader-api --no-pager
   systemctl cat backcomtrader-api | grep ExecStart        # phải là /opt/node24/bin/node ..., không phải /usr/bin/node
   curl -s http://127.0.0.1:4700/api/health                # google / mail: "configured"
   journalctl -u backcomtrader-api -n 50 --no-pager
   ```

---

## 1. Google OAuth client (đăng nhập bằng Google) [v1]

**Mở khoá:** nút "Đăng nhập bằng Google" ở /app (`/api/auth/google` → Google → `/api/auth/google/callback`). Thiếu khoá
thì route trả `503 google_not_configured`, đăng nhập e-mail/mật khẩu vẫn chạy.

**Lấy ở đâu:** https://console.cloud.google.com/ (đăng nhập bằng tài khoản Google sẽ sở hữu ứng dụng).

1. Thanh trên cùng → chọn project → **New project** → tên `BackComTrader` → Create → chọn project đó.
2. Menu ☰ → **APIs & Services → OAuth consent screen** (giao diện mới: **Google Auth Platform → Get started**,
   https://console.cloud.google.com/auth/overview):
   - App name: `BackComTrader`; User support email: e-mail của bạn.
   - Audience: **External**; Contact email: e-mail của bạn → đồng ý chính sách → **Create**.
3. **Branding** (https://console.cloud.google.com/auth/branding):
   - App home page: `https://backcomtrader.vn/vi`
   - Privacy policy: `https://backcomtrader.vn/vi/privacy-policy`
   - Terms of service: `https://backcomtrader.vn/vi/term-of-service`
   - Authorized domains: `wavestore.id.vn` → Save.
   - Logo: không bắt buộc; tải logo lên sẽ kích hoạt xác minh thương hiệu của Google (mất vài ngày). Bỏ qua nếu muốn chạy
     ngay.
4. **Data access** (https://console.cloud.google.com/auth/scopes) → Add or remove scopes: `openid`,
   `.../auth/userinfo.email`, `.../auth/userinfo.profile` → Update → Save. Đây là scope không nhạy cảm, không cần Google
   duyệt.
5. **Audience** (https://console.cloud.google.com/auth/audience): khi đang "Testing" chỉ test user đăng nhập được. Thêm
   Gmail của bạn làm test user để thử, rồi bấm **Publish app** (In production) để mọi người dùng Google đăng nhập được.
6. **Clients** (https://console.cloud.google.com/auth/clients) → **Create client** (giao diện cũ: APIs & Services →
   Credentials → Create credentials → OAuth client ID):
   - Application type: **Web application**; Name: `BackComTrader web`.
   - **Authorized JavaScript origins:**
     - `https://backcomtrader.vn`
     - `http://localhost:4700` (tuỳ chọn, cho máy dev)
   - **Authorized redirect URIs** (phải khớp tuyệt đối: scheme, host, port, path, không có `/` cuối):
     - `https://backcomtrader.vn/api/auth/google/callback`
     - `http://localhost:4700/api/auth/google/callback` (tuỳ chọn, dev)
   - **Create**.
7. Sao chép **Client ID** (đuôi `.apps.googleusercontent.com`) và **Client secret** (bắt đầu `GOCSPX-`). Console mới chỉ
   hiện secret **một lần**: bấm Download JSON và cất ở nơi an toàn (trình quản lý mật khẩu), không để trong repo.

**Biến:** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (SECRET), `GOOGLE_REDIRECT_URI`
(= `https://backcomtrader.vn/api/auth/google/callback`; setup.mjs tự đặt theo `APP_ORIGIN`).

**Dán:** `sudo /opt/node24/bin/node /var/www/backcomtrader/api/setup.mjs` → nhập Client ID, rồi Client secret (ô che `*`).

**Chi phí:** miễn phí, không cần thẻ.

**Kiểm tra:**
- `curl -s http://127.0.0.1:4700/api/health` → trường google = `configured`.
- Mở `https://backcomtrader.vn/api/auth/google?next=/app/dashboard` → hiện màn chọn tài khoản Google → quay về
  /app đã đăng nhập.
- Lỗi `redirect_uri_mismatch`: redirect URI trong client khác `GOOGLE_REDIRECT_URI` (thừa `/`, sai http/https).
  Lỗi `access_denied`/"app chưa được xác minh": app còn ở Testing và tài khoản chưa là test user → Publish app.

**Khi đổi tên miền:** thêm origin + `https://<tên-miền-mới>/api/auth/google/callback` vào cùng client, thêm authorized
domain mới, chạy lại setup.mjs với `APP_ORIGIN` mới.

### 1.6 (Sau này, tuỳ chọn) Google Drive cho video duyệt ví [PLANNED]

Admin lưu video duyệt ví trên Google Drive. Nếu bật: trong cùng project, **APIs & Services → Library**
→ bật **Google Drive API**; Data access thêm scope `.../auth/drive.file` (scope này không cần duyệt bảo mật nặng); tạo
một client **Web application** thứ hai tên `BackComTrader drive` với redirect URI
`https://backcomtrader.vn/api/admin/integrations/gdrive/callback`. Biến: `GDRIVE_CLIENT_ID`, `GDRIVE_CLIENT_SECRET`.
Để trống thì video lưu trên server. Đường dẫn callback chính xác sẽ được xác nhận khi tính năng ra mắt.

---

## 2. Gmail App Password (gửi e-mail) [v1]

**Mở khoá:** e-mail xác minh, chào mừng, cảnh báo đăng nhập, đặt lại mật khẩu, lead tư vấn gửi về `ADMIN_EMAILS`,
thông báo admin, hoàn phí đã cộng, trạng thái rút tiền. Thiếu khoá: đăng ký / quên mật khẩu / admin notify trả `503
mail_not_configured`; đăng nhập vẫn chạy, lead vẫn được lưu.

**Điều kiện:** tài khoản Google phải bật **Xác minh 2 bước** (2-Step Verification). Không bật thì không có App Password.

1. Dùng một Gmail riêng để gửi (nên tạo mới, ví dụ `backcomtrader.noreply@gmail.com`). Đây là địa chỉ From.
2. Bật 2FA: https://myaccount.google.com/signinoptions/two-step-verification (Bảo mật → Xác minh 2 bước → Bắt đầu; dùng
   app Authenticator hoặc số điện thoại).
3. Mở https://myaccount.google.com/apppasswords → App name: `BackComTrader server` → **Create**.
4. Google hiện 16 chữ cái dạng `abcd efgh ijkl mnop`, **chỉ hiện một lần**. Dấu cách không quan trọng (server tự bỏ).
   Đây không phải mật khẩu Gmail thường.
5. Lưu ý:
   - Đổi mật khẩu tài khoản Google sẽ thu hồi mọi App Password → tạo cái mới và dán lại.
   - Nếu trang báo "The setting you are looking for is not available": tài khoản chưa bật 2FA, hoặc là tài khoản
     Workspace mà admin chưa cho phép, hoặc đang bật Advanced Protection.
   - Gmail thường giới hạn khoảng 500 người nhận/ngày: đủ cho mail giao dịch, không dùng để gửi hàng loạt.

**Biến:** `SMTP_USER` (địa chỉ Gmail), `SMTP_APP_PASSWORD` (SECRET). Giữ mặc định `SMTP_HOST=smtp.gmail.com`,
`SMTP_PORT=465`, `MAIL_FROM_NAME=BackComTrader`. Đặt luôn `ADMIN_EMAILS` (người nhận lead, có quyền admin).

**Dán:** chạy setup.mjs → `SMTP_USER`, rồi `SMTP_APP_PASSWORD` (ô che `*`, kiểm tra đúng 16 chữ cái).

**Chi phí:** miễn phí.

**Kiểm tra:**

```bash
curl -s http://127.0.0.1:4700/api/health                                       # mail: "configured"
sudo /opt/node24/bin/node /var/www/backcomtrader/api/mail/test.mjs ban@gmail.com   # thư test phải tới
```

Lỗi `535 Username and Password not accepted`: dán nhầm mật khẩu thường, hoặc App Password đã bị thu hồi. Lỗi timeout:
nhà cung cấp VPS chặn cổng ra 465 → mở ticket nhờ mở cổng SMTP (hoặc thử `SMTP_PORT=587`).

**Nhịp gửi email hàng loạt (không để Gmail khoá tài khoản):** email tự động + chiến dịch được gửi từng thư một, chỉ
08:00–21:00 giờ VN, cách nhau ngẫu nhiên 60–180 giây, tối đa 30 thư/giờ, mỗi khách tối đa 1 thư/48 giờ và 3 thư/tuần.
Giới hạn ngày khởi động ở 100 thư rồi tăng 25/ngày (ngày nào gửi không lỗi) tới `MAIL_DAILY_LIMIT` trừ phần để dành
cho email giao dịch. Gmail báo "chậm lại" (421/450/451/452/454, 5.4.5, rate/quota) hoặc nhiều địa chỉ bị trả về → tự
tạm dừng 6 giờ, rồi 12 giờ, 24 giờ, báo owner qua Telegram + email; email giao dịch vẫn đi (chậm). Biến (tuỳ chọn,
Admin → Chiến Dịch Email → "Cài đặt nhịp gửi" chỉnh được mà không cần sửa file): `MAIL_DAILY_LIMIT=300` (tổng/ngày, gồm
giao dịch), `MAIL_TRANSACTIONAL_RESERVE=100`, `MAIL_HOURLY_CAP=30`, `MAIL_WARMUP_START=100`, `MAIL_WARMUP_STEP=25`.

**Khi lượng mail lớn: chuyển sang dịch vụ gửi mail giao dịch (chỉ đổi biến môi trường, không sửa code).** Tạo tài khoản,
xác minh tên miền backcomtrader.vn (bản ghi SPF/DKIM/DMARC họ đưa), lấy thông tin SMTP rồi đặt trong
`/etc/backcomtrader/api.env` và khởi động lại API:

| Dịch vụ | `SMTP_HOST` | `SMTP_PORT` | `SMTP_USER` | `SMTP_APP_PASSWORD` |
|---|---|---|---|---|
| Brevo | `smtp-relay.brevo.com` | `587` | login SMTP Brevo | SMTP key (SECRET) |
| Amazon SES | `email-smtp.<region>.amazonaws.com` | `465` | SMTP username (AKIA…) | SMTP password (SECRET) |
| Resend | `smtp.resend.com` | `465` | `resend` | API key (SECRET) |

Đặt thêm `MAIL_FROM=no-reply@backcomtrader.vn` (địa chỉ gửi đã xác minh; với Gmail để trống = `SMTP_USER`) và nâng
`MAIL_DAILY_LIMIT` / `MAIL_HOURLY_CAP` theo gói (VD 2000 / 300). Port 587 tự dùng STARTTLS; ép TLS bằng `SMTP_SECURE=true`.

---

## 3. Cloudflare Turnstile (captcha) [PLANNED]

**Mở khoá:** captcha chống bot cho `POST /api/account-check` (công cụ kiểm tra tài khoản, action `account_check`),
`POST /api/reviews` (form đánh giá sàn) và tạo nhóm sync của chart. Site key cũ trong `assets/js/pages/tools-account.js` không
thuộc về chúng ta và không chạy trên backcomtrader.vn, nên cần key riêng.

**Không cần chuyển DNS sang Cloudflare để dùng Turnstile.** Chỉ cần một tài khoản Cloudflare miễn phí.

1. Đăng ký/đăng nhập https://dash.cloudflare.com/sign-up.
2. Menu trái → **Turnstile** (https://dash.cloudflare.com/?to=/:account/turnstile) → **Add widget**.
3. Widget name: `BackComTrader`. **Hostname management** → Add hostnames: `backcomtrader.vn` (thêm `localhost` nếu
   muốn thử ở máy dev; sau này thêm tên miền mới).
4. Widget mode: **Managed**. Pre-clearance: **No**. → **Create**.
5. Sao chép **Site Key** (công khai, bắt đầu `0x4AAAA...`) và **Secret Key** (bí mật).

**Biến:**
- `TURNSTILE_SECRET_KEY` (SECRET) trong `/etc/backcomtrader/api.env`. Server gửi nó tới
  `https://challenges.cloudflare.com/turnstile/v0/siteverify`.
- `TURNSTILE_SITE_KEY` (PUBLIC): cũng ghi vào api.env, **và** đặt làm GitHub repository Variable cùng tên (Settings →
  Secrets and variables → Actions → Variables) để front-end dùng khi build. Site key được phép công khai, có thể gửi cho
  dev.
- Máy dev: cặp key test luôn-qua của Cloudflare: site `1x00000000000000000000AA`, secret
  `1x0000000000000000000000000000000AA`.

**Dán:** `sudo nano /etc/backcomtrader/api.env` hoặc lệnh `read -rs` ở mục 0.

**Chi phí:** miễn phí, không giới hạn lượt xác minh (gói Free tối đa 20 widget, 10 hostname mỗi widget).

**Kiểm tra secret** (không để secret vào lịch sử shell):

```bash
read -rs -p 'Turnstile secret: ' S; echo
curl -s https://challenges.cloudflare.com/turnstile/v0/siteverify --data-urlencode "secret=$S" -d response=test; echo; unset S
```

Kết quả `"error-codes":["invalid-input-response"]` = secret đúng (token test sai là bình thường).
`"invalid-input-secret"` = secret sai. Trên site: mở công cụ kiểm tra tài khoản, widget hiện/tự qua, request
`/api/account-check` không bị 403 captcha.

### 3.1 (Tuỳ chọn) Chuyển DNS của wavestore.id.vn sang Cloudflare

Không bắt buộc. Lợi ích: CDN cache file tĩnh, chống DDoS, ẩn IP VPS, SSL miễn phí ở biên. Rủi ro: **tên miền
wavestore.id.vn còn phục vụ các site khác**, đổi nameserver ảnh hưởng tất cả; sai một bản ghi là site khác sập.

1. Cloudflare → **Add a domain** → `wavestore.id.vn` → gói **Free** → Cloudflare quét bản ghi DNS.
2. So sánh từng bản ghi với DNS hiện tại (A, CNAME, MX, TXT, nhất là MX/SPF/DKIM nếu có mail). Bản ghi `trade` phải là
   `A 14.225.255.110`. Lúc đầu để mọi bản ghi **DNS only** (mây xám) để hành vi y như cũ.
3. Vào trang quản lý tên miền ở nhà đăng ký `.id.vn` (đơn vị bạn đã mua), thay nameserver bằng 2 nameserver Cloudflare
   đưa ra. Chờ trạng thái **Active** (vài phút tới 24 giờ).
4. Khi đã ổn, mới bật **Proxied** (mây cam) cho `trade`, và đặt **SSL/TLS → Full (strict)** (VPS đã có chứng chỉ Let's
   Encrypt; Let's Encrypt HTTP-01 vẫn gia hạn được qua proxy).
5. Khi proxy bật, nginx thấy IP Cloudflare thay vì IP khách: phải cấu hình nginx `set_real_ip_from <các dải IP
   Cloudflare>; real_ip_header CF-Connecting-IP;` để `X-Real-IP` gửi cho API là IP thật, nếu không giới hạn tốc độ và
   log IP sẽ sai. Báo dev làm bước này trước khi bật mây cam.

Kiểm tra: `dig +short backcomtrader.vn` (mây xám ra 14.225.255.110; mây cam ra IP Cloudflare), site và các site
khác vẫn mở bình thường.

---

## 4. Telegram bot [v1: đã có trong code, chỉ cần token]

**Mở khoá:** bot Telegram riêng của BackComTrader:
- **Khách liên kết Telegram** trong /app → Cài đặt → Telegram → "Liên kết Telegram" (mở `t.me/<bot>?start=<mã>`, mã dùng
  một lần trong 10 phút). Settings hiện trạng thái, các công tắc thông báo và nút "Hủy liên kết".
- **Lệnh** (tiếng Việt, hoặc tiếng Anh theo ngôn ngữ khách / `/lang`): `/start`, `/help`, `/balance` (có thể rút, đang
  rút, đã rút), `/rebates` (7 và 30 ngày theo Exness, XM, Vantage), `/accounts`, `/withdraw` (trạng thái, không thao
  tác tiền), `/ref`, `/support`, `/lang`, `/unlink`, và `/id` (hiện chat id). Có menu nút bấm và giới hạn tốc độ.
- **Thông báo cho khách đã liên kết** (khách tự tắt từng loại): hoàn phí được cộng, trạng thái rút tiền, duyệt/từ chối
  tài khoản sàn và ví, phản hồi ticket, cập nhật đổi thưởng, thông báo chung của admin.
- **Cảnh báo admin** vào `TELEGRAM_ADMIN_CHAT_ID`: lead tư vấn mới, yêu cầu rút tiền mới, yêu cầu liên kết UID/tài khoản
  mới, ticket mới, ví chờ xác minh, tác vụ nền lỗi, mail gửi thất bại.
- Chưa có token: mọi thứ khác vẫn chạy, `/api/health` báo `telegram: "not_configured"`, nút liên kết trong App báo "đang
  được thiết lập", lời nhắc liên kết trên dashboard không hiện.

### 4.1 Tạo bot với @BotFather (trên điện thoại hoặc máy tính)

1. Mở Telegram → tìm **@BotFather** (có dấu tích xanh) → **Start**.
2. Gửi `/newbot`.
   - Tên hiển thị: `BackComTrader`.
   - Username (phải kết thúc bằng `bot`): ví dụ `backcomtrader_bot`; nếu đã có người lấy thì thử `backcomtradervn_bot`.
3. BotFather trả **token** dạng `123456789:AAH...`. Giữ kín: ai có token là điều khiển được bot. Không gửi token qua
   chat, không dán vào đâu ngoài lệnh cài đặt ở bước 4.4.
4. Tuỳ chọn trong BotFather: `/setuserpic` (logo BackComTrader). Mô tả và menu lệnh do lệnh cài đặt tự đặt (VI + EN).
5. Không dùng lại bot của trang cũ: nó không phải của chúng ta. Luôn dùng bot mới tạo ở trên.

### 4.2 Chat nhận cảnh báo admin (lấy chat id)

Chọn một trong hai:
- **Chat riêng của bạn:** nhắn bất kỳ tin nào cho bot (ví dụ `/start`).
- **Nhóm vận hành** (nên dùng nếu nhiều người cùng xem): tạo nhóm "BCT Ops", thêm bot vào nhóm, gửi `/id` trong nhóm.

Lấy chat id bằng một trong ba cách (không cần gõ lệnh curl):
1. Ngay trong lệnh cài đặt (bước 4.4): khi được hỏi `TELEGRAM_ADMIN_CHAT_ID`, nhắn bot trước rồi nhấn Enter; lệnh liệt kê
   các chat đã nhắn để bạn chọn.
2. Sau khi bot chạy: gửi `/id` cho bot (trong chat riêng hoặc trong nhóm), bot trả `Chat ID: -100...`.
3. Trong /admin → **Tích Hợp & Khoá** → ô **Telegram Bot** → **Lấy chat id**: danh sách các chat vừa nhắn bot, có nút
   chép id.

Nhiều chat thì ngăn cách bằng dấu phẩy, ví dụ `TELEGRAM_ADMIN_CHAT_ID=123456789,-1001234567890`.

### 4.3 (Tuỳ chọn) Bot làm admin kênh t.me/backcomtradervn

Chỉ cần nếu sau này muốn bot đăng bài lên kênh. Mở kênh → **Quản lý kênh → Administrators → Add Admin** → chọn bot →
chỉ bật **Post messages**, tắt mọi quyền khác → Save. Bản hiện tại chưa tự đăng lên kênh.

### 4.4 Chạy lệnh cài đặt trên server

SSH vào VPS rồi chạy:

```bash
sudo /opt/node24/bin/node /var/www/backcomtrader/api/telegram-setup.mjs
```

Lệnh sẽ:
1. hỏi `TELEGRAM_BOT_TOKEN` (gõ ẩn, hiện dấu `*`; lần sau nhấn Enter để giữ token cũ) và kiểm tra với Telegram (`getMe`),
   tự điền `TELEGRAM_BOT_USERNAME`;
2. tự sinh `TELEGRAM_WEBHOOK_SECRET` (giữ nguyên ở các lần chạy sau);
3. hỏi `TELEGRAM_ADMIN_CHAT_ID` (xem 4.2; gõ `skip` để bỏ qua, điền sau cũng được);
4. ghi vào `/etc/backcomtrader/api.env` (mode 600, các biến khác giữ nguyên), khởi động lại `backcomtrader-api`;
5. đăng ký webhook `https://backcomtrader.vn/api/telegram/webhook/<đường dẫn bí mật>` kèm secret header, đặt menu lệnh
   và mô tả bot (VI + EN).

Token và secret **không bao giờ** được in ra. Chạy lại bao nhiêu lần cũng được (ví dụ để thêm chat id sau).

**Biến:** `TELEGRAM_BOT_TOKEN` (SECRET), `TELEGRAM_BOT_USERNAME` (không có @), `TELEGRAM_WEBHOOK_SECRET` (SECRET, tự
sinh), `TELEGRAM_ADMIN_CHAT_ID` (một hoặc nhiều id, phẩy ngăn cách). Tuỳ chọn khi phát triển trên máy: `TELEGRAM_MODE=polling`
(bot tự hỏi Telegram, không cần webhook công khai). **Chi phí:** miễn phí.

### 4.5 Trả lời tự động cho tài khoản hỗ trợ

Đặt `TELEGRAM_SUPPORT_USERNAME=SP_BackComTrader` cho dịch vụ API. Bật chế độ cho phép kết nối tài khoản của bot,
rồi đăng nhập tài khoản hỗ trợ và cấp quyền trả lời cho bot trong **Cài đặt → Tự động hóa chat**. Chọn các chat khách
hàng mà bot được phép xử lý. Khi kết nối mới, bot chờ lệnh kích hoạt trong chat riêng với tài khoản hỗ trợ.

- `/vangmat` bật thủ công và `/online` tắt trả lời.
- `/giohotro 08:00 18:00` trả lời ngoài khung giờ hỗ trợ hằng ngày đã chọn theo giờ Việt Nam.
- `/chaokhach` chào khách kể cả khi nhân viên đang online.
- `/trangthaihotro` xem chế độ đang chạy. Mỗi chat nhận tối đa một tin tự động trong 24 giờ.

### 4.6 Kiểm tra

1. `curl -s https://backcomtrader.vn/api/health` → `"telegram":"configured"`.
2. /admin → **Tích Hợp & Khoá** → ô **Telegram Bot**: Token "Đã có", tên bot `@...`, Webhook "Đã đặt". Bấm **Gửi thử** →
   tin "Tin thử từ BackComTrader" tới chat admin. Nếu Webhook chưa đặt, bấm **Đặt webhook**.
3. Đăng nhập /app bằng tài khoản của bạn → **Cài đặt → Telegram → Liên kết Telegram** → **Mở Telegram** → **Start**.
   Trang tự chuyển sang "Đã kết nối". Gõ `/balance` trong bot.
4. Lộ token: BotFather → `/revoke` → chọn bot → chạy lại lệnh ở 4.4 với token mới.

---

## 4b. OANDA (chart gold/FX) [v1, tuỳ chọn]

**Mở khoá:** chart `/vi/tools/chart` lấy giá XAUUSD, XAGUSD, các cặp FX (EURUSD, GBPUSD, USDJPY, AUDUSD, …) và CFD OANDA
(SPX500, NAS100, US30, DE30, JP225, WTI, Brent nếu tài khoản có) từ OANDA v20: cùng nguồn với mã mặc định `OANDA:XAUUSD`
trên TradingView, nến ngày chốt 17:00 New York, giá trực tiếp qua một luồng giá OANDA duy nhất trên server. Chú thích nguồn
trên chart đổi thành **"OANDA · trực tiếp"**. Token chỉ nằm trên server; trình duyệt không bao giờ thấy nó.

Chưa có token thì chart vẫn chạy: XAUUSD/XAGUSD lấy giá trực tiếp từ Swissquote (giá giao ngay, thường lệch < 0,05% so với
OANDA) và nến lịch sử từ Hyperliquid; FX lấy từ Yahoo/Hyperliquid như trước.

### 4b.1 Lấy token (trên máy của bạn)

1. Mở tài khoản **fxTrade Practice** (demo, miễn phí) tại https://www.oanda.com (Đăng ký → Demo/Practice). Tài khoản live
   cũng dùng được, nhưng demo là đủ cho dữ liệu giá.
2. Đăng nhập → **My Account** (hoặc **Tools → API**) → **Manage API Access** → **Generate** (tạo personal access token).
   Token là một chuỗi dài dạng `xxxxxxxx…-xxxxxxxx…`. Token của Practice chỉ dùng cho Practice, của live chỉ cho live.
3. **Không** dán token vào chat, e-mail, issue hay file trong repo (xem mục 0). Chỉ dán vào lệnh ở 4b.2.

### 4b.2 Chạy lệnh cài đặt trên server

SSH vào VPS rồi chạy:

```bash
sudo /opt/node24/bin/node /var/www/backcomtrader/api/oanda-setup.mjs
```

Lệnh sẽ:
1. hỏi `OANDA_API_TOKEN` (gõ ẩn, hiện dấu `*`; lần sau nhấn Enter để giữ token cũ);
2. hỏi môi trường: `practice` (mặc định, tài khoản demo) hoặc `live`;
3. tự tìm số tài khoản (`GET /v3/accounts`; nếu token thấy nhiều tài khoản thì hỏi chọn, chỉ hiện 4 ký tự cuối);
4. thử lấy giá XAU_USD rồi in đúng một dòng `ok: account …1234 (practice), XAU_USD bid/ask …/…`;
5. ghi `OANDA_API_TOKEN`, `OANDA_ACCOUNT_ID`, `OANDA_ENV` vào `/etc/backcomtrader/api.env` (mode 600, các biến khác giữ
   nguyên) và khởi động lại `backcomtrader-api`.

Token **không bao giờ** được in ra. `--help` xem tuỳ chọn (`--env=practice|live`, `--no-restart`, `--file=…`).

**Biến:** `OANDA_API_TOKEN` (SECRET), `OANDA_ACCOUNT_ID` (tự điền), `OANDA_ENV` (`practice` | `live`). Tuỳ chọn:
`OANDA_PRICE=BA` (mặc định `M` = giá giữa bid/ask). **Chi phí:** miễn phí.

### 4b.3 Kiểm tra

1. `curl -s https://backcomtrader.vn/api/health` → `"oanda":"configured"`.
2. `curl -s https://backcomtrader.vn/api/market/sources` → `"on":true` và danh sách mã (FX:XAUUSD, FX:EURUSD, …) trong
   khoảng 1 phút sau khi khởi động lại.
3. Mở /vi/tools/chart → XAUUSD: chú thích nguồn là **OANDA · trực tiếp**; so với `OANDA:XAUUSD` trên TradingView.
4. Lộ token: oanda.com → Manage API Access → **Revoke** → tạo token mới → chạy lại lệnh ở 4b.2.
5. Gỡ: xoá 3 dòng `OANDA_*` trong `/etc/backcomtrader/api.env` rồi `sudo systemctl restart backcomtrader-api`; chart tự
   quay lại Swissquote/Hyperliquid/Yahoo.

**Điều khoản:** API OANDA cấp cho chính chủ tài khoản. Hiển thị giá OANDA cho khách truy cập website có thể cần OANDA cho
phép; đây là quyết định của chủ site (xem docs/DECISIONS.md).

---

## 4c. Claude API — tóm tắt vĩ mô bằng AI [tuỳ chọn]

**Mở khoá:** thẻ "Nhận định vĩ mô" (Phân tích → Vĩ mô và dòng vĩ mô ở Signal) có tiêu đề + đoạn tóm tắt do AI viết, gắn
nhãn **"Tóm tắt do AI viết từ dữ liệu"**. AI chỉ viết lại 2 phần đó từ số liệu của bộ quy tắc (và tối đa 8 tiêu đề tin gần
nhất trong nguồn tin của mình); phần "Vì sao", "Nhận định sai nếu", "Ngành", lịch sử thay đổi luôn là của bộ quy tắc. Máy chủ
kiểm tra câu trả lời (độ dài, tiếng Việt có dấu, có đúng nhãn nhận định, **không có con số nào ngoài dữ liệu đã đưa**); sai
một điều là dùng lại văn bản quy tắc. **Chưa có khoá thì mọi thứ vẫn chạy**, chỉ là không có đoạn do AI viết.

1. Đăng nhập https://console.anthropic.com → **Settings → Billing**: nạp tiền (ví dụ 10–20 USD) → **Settings → API keys →
   Create key**. Khoá có dạng `sk-ant-…`. **Không** dán khoá vào chat, e-mail hay file trong repo (mục 0).
2. SSH vào VPS rồi chạy:

```bash
sudo /opt/node24/bin/node /var/www/backcomtrader/api/ai-setup.mjs
```

   Lệnh hỏi khoá (gõ ẩn, hiện `*`), model (Enter = `claude-sonnet-5-5`) và trần chi tiêu mỗi tháng (Enter = 10 USD),
   kiểm tra khoá bằng một yêu cầu miễn phí (`GET /v1/models/<model>`, không tính token), in một dòng `ok: key …abcd works …`
   kèm ước tính chi phí, ghi 3 biến vào `/etc/backcomtrader/api.env` (mode 600) rồi khởi động lại `backcomtrader-api`.
3. Lần chạy kế tiếp (08:00, 15:30 hoặc sau tin quan trọng của Mỹ) sẽ có đoạn AI. Kiểm tra:
   `curl -s https://backcomtrader.vn/data/analysis/outlook/index.json` → `"ai":{"model":…,"ok":6,…}`.

**Chi phí:** tối đa 1 lần gọi cho mỗi tài sản mỗi lần chạy (6 tài sản × ~2,5 lần/ngày ≈ 450 lần/tháng; ≈ 3 000 token vào +
800 token ra mỗi lần) ≈ **6–7 USD/tháng** với Sonnet 5.5 (2 USD / 10 USD mỗi triệu token vào/ra). Máy chủ cộng chi phí thật
theo số token API trả về và **dừng gọi** trong tháng khi chạm trần `OUTLOOK_AI_BUDGET_USD`.
**Tắt:** đặt `OUTLOOK_AI=off` (hoặc xoá `ANTHROPIC_API_KEY`) trong `/etc/backcomtrader/api.env` rồi
`sudo systemctl restart backcomtrader-api`. Lộ khoá: Console → API keys → **Delete**, tạo khoá mới, chạy lại lệnh trên.

## 4d. CoinMarketCap API — chỉ số Sợ hãi & Tham lam [tuỳ chọn]

**Để làm gì:** công cụ "Chỉ số Sợ hãi và Tham lam" (/vi/tools/chi-so-so-hai-tham-lam, trong app và ô Sợ hãi/Tham lam ở
Signal) dùng **CMC Crypto Fear and Greed Index** của CoinMarketCap — đúng chỉ số Binance hiển thị. Máy chủ hỏi API chính thức
của CMC ~15 phút/lần. **Không có khoá vẫn chạy** (API công khai không khoá của CMC, cùng số liệu); khoá riêng chỉ cho giới
hạn tần suất riêng, không phụ thuộc IP dùng chung. Chi tiết + so khớp với Binance: docs/research/fear-greed/README.md.

1. Đăng ký miễn phí https://pro.coinmarketcap.com/signup (gói **Basic**, không cần thẻ) → Dashboard → **API Key → Copy**.
   **Không** dán khoá vào chat, e-mail hay file trong repo (mục 0).
2. SSH vào VPS rồi chạy:

```bash
sudo /opt/node24/bin/node /var/www/backcomtrader/api/cmc-setup.mjs
```

   Lệnh hỏi khoá (gõ ẩn, hiện `*`), kiểm tra bằng `GET /v1/key/info` (gói + số credit đã dùng) + một lần lấy chỉ số (1 credit), in
   `ok: key …abcd, plan 10000 credits/month …, Fear & Greed now N`, ghi `CMC_API_KEY` vào `/etc/backcomtrader/api.env`
   (mode 600) rồi khởi động lại `backcomtrader-api`.
3. Kiểm tra sau ≤ 15 phút: `curl -s https://backcomtrader.vn/data/sentiment/fear-greed.json | head -c 200` → `"api":"key"`.

**Chi phí:** 0 đồng. Mỗi lần lấy số mới = 1 credit (≤ 4 lần/giờ ≈ 2 900/tháng) + lịch sử 1 năm mỗi 6 giờ (1 credit/lần ≈
120/tháng) ≈ 3 000 / 10 000 credit. Khoá hết credit hoặc bị từ chối → máy chủ tự quay về API không khoá, trang không gián đoạn.
**Tắt / lộ khoá:** xoá `CMC_API_KEY` trong `/etc/backcomtrader/api.env` rồi `sudo systemctl restart backcomtrader-api`;
lộ khoá thì vào Dashboard → API Key → tạo khoá mới và chạy lại lệnh trên.

## 4e. Deploy API — trợ lý AI Lisa [tuỳ chọn]

Trợ lý chăm sóc khách hàng (docs/ai-assistant.md). Khoá lấy ở tài khoản Deploy (docs.deploy.com), model `deepseek-ai/deepseek-v4.1-flash-1214`.
Đặt `DEPLOY_API_KEY=<khoá>` trong `/etc/backcomtrader/api.env` (mode 600) rồi `sudo systemctl restart backcomtrader-api`. Không có khoá thì
trợ lý không hiện. Ngân sách, hệ số tính phí (mặc định ×2), bật/tắt từng trang: Admin → Trợ Lý AI → Cài đặt. Tắt hẳn: `AI_CHAT=off`.

## 5. Cổng IB/partner của các sàn forex [PLANNED]

**Mở khoá:** đối soát hoa hồng IB của từng tài khoản khách để cộng hoàn phí vào ví (nguồn `api_batch` hoặc
`file_import`). Theo `src/data/brokers.json` có 10 sàn forex. Hiện **chỉ Exness công bố Partnership API**; các sàn còn
lại xuất báo cáo từ cổng IB rồi nhập ở **/admin → Affiliate Import**.

### 5.1 Bảng các sàn

| Sàn | Cổng partner/IB (đăng nhập) | API | Báo cáo cần xuất |
|---|---|---|---|
| Exness | https://my.exness.com → Partnership (Personal Area của partner) | **Có**: Partnership API (https://www.exness-api.com/, mục 5.2) | Partnership → Reports → Clients report (theo tài khoản, khoảng ngày) |
| XM | Partner area của XM (www.xm.com → Partners → Login) | Không công khai | Reports → commission/trading theo tài khoản MT |
| Vantage | IB portal của Vantage (www.vantagemarkets.com → Partners → IB Portal) | Không công khai | IB report → Commission / Rebate report |
| HFM | myHF (www.hfm.com → Partners → Login) | Không công khai | Partner reports → Commissions by account |
| EC Markets | Client/IB portal (www.ecmarkets.sc → Login) | Không công khai | IB commission report |
| IC Markets | Secure Client Area → IB (www.icmarkets.com → Login) | Không công khai | IB → Reports → Commission / Client trading |
| VT Markets | IB portal (www.vtmarkets.com → Partners) | Không công khai | IB → Rebate/Commission report |
| Ultima Markets | IB portal (www.ultimamarkets.com → Partners) | Không công khai | IB → Commission report |
| Tickmill | IB Room (www.tickmill.com → Partners → Login) | Không công khai | IB Room → Reports → Commission |
| TMGM | IB portal (www.tmgm.com → Partners) | Không công khai | IB → Commission report |

Đường dẫn trong cổng IB thay đổi theo thời gian; nếu khác, tìm mục "Reports"/"Báo cáo" có cột số tài khoản, khối lượng
(lot) và hoa hồng. Nếu quản lý partner (account manager) của sàn nào cấp API, gửi tên sàn cho dev để thêm adapter; tên
biến sẽ theo mẫu `<SAN>_PARTNER_API_KEY` / `_SECRET`.

### 5.2 Exness Partnership API

**Mở khoá:** (1) khách gắn tài khoản Exness → máy chủ hỏi API xem có thuộc mã **bc1000 / doitacsan** không, admin thấy
ngay "Thuộc mã bc1000 ✓" / "Không thuộc IB ✗" ở màn duyệt; (2) khách đăng ký Exness qua link của bạn và có tài khoản web
cùng e-mail đã xác minh → **tự tạo liên kết** (chờ duyệt, nhãn "Đã xác minh qua API"); (3) **hoàn phí Exness tự cộng mỗi
ngày** từ hoa hồng từng tài khoản, không cần nhập file. Tài liệu chính thức: https://www.exness-api.com/ (ghi chú kỹ thuật:
docs/research/exness-api/README.md). Khi chưa chạy lệnh cài khoá ở bước 3, **không có gì chạy** và nhập file (mục 5.3) vẫn
dùng như cũ.

**1. Tạo khoá trong Exness** (Personal Area của tài khoản đối tác → **Key Management / Khóa API** → **Khóa API mới**):

| Ô trên form | Chọn |
|---|---|
| Tên | `backcomtrader` |
| Giao dịch | để trống (đang bị khoá) |
| **Quan hệ đối tác** | tick, mở ra chọn **Chỉ đọc** (Read-only = `partnership.all:read`). **Không** chọn "Toàn quyền" (Full access) |
| Chuyển tiền | **không tick** mục nào (kể cả "Chuyển tiền đối tác") |
| Ngày hết hạn | lựa chọn **xa nhất** có trong danh sách; ghi lại ngày này |
| IP được phép | `14.225.255.110` (chỉ một IP này) |
| Khoá công khai | **Tạo khóa cho tôi** |

Bấm tạo. Exness hiện **API key id** (dạng `exnsk-…`) và **private key** (128 ký tự hex, chỉ hiện/tải **một lần**): lưu cả
hai vào trình quản lý mật khẩu hoặc tải file khoá về máy. Trong cùng trang, **widget DNS** hiện **host của API** (dạng
`https://….exness…`): chép lại. **Không** dán key id, private key vào chat, e-mail, Zalo hay file trong repo (mục 0).

**2. (Chỉ khi dùng file tải về)** chép file lên VPS rồi nhớ đường dẫn, ví dụ:
`scp -i ~/.ssh/backcomtrader_deploy <file-khoa-tai-ve> root@14.225.255.110:/root/exness.key`

**3. Cài khoá trên VPS:**

```bash
sudo /opt/node24/bin/node /var/www/backcomtrader/api/exness-setup.mjs
```

Lệnh hỏi (gõ/dán ẩn, chỉ hiện `*`): API key id → private key (dán 128 ký tự hex, **hoặc** dán cả khối PEM, **hoặc** gõ
đường dẫn file như `/root/exness.key`) → host API (từ widget DNS) → ngày hết hạn `YYYY-MM-DD`. Lệnh gọi thử **chỉ đọc**
rồi in đúng một dòng `ok: N clients, last reward date …`, ghi `EXNESS_PARTNER_API_KEY`, `EXNESS_PARTNER_API_SECRET`,
`EXNESS_PARTNER_API_BASE`, `EXNESS_PARTNER_KEY_EXPIRES` vào `/etc/backcomtrader/api.env` (mode 600) và khởi động lại
`backcomtrader-api`. Gọi thử lỗi thì **không ghi gì** và in gợi ý (sai cặp key id/private key, thiếu quyền Chỉ đọc, IP,
host, giờ máy chủ). Dùng file thì xoá sau khi xong: `shred -u /root/exness.key`.

**4. Kiểm tra và bật dần** (/admin → **Tích Hợp & Khoá** → thẻ **Exness Partnership API**):
1. **Kiểm tra kết nối** → "OK: N khách, hoa hồng gần nhất …" (N khớp số khách trong khu vực đối tác).
2. **Chạy thử (dry-run)** cho hôm qua / vài ngày → bảng từng tài khoản: Sẽ cộng / Chưa liên kết / Đã có (nhập tay) / 0.
   So vài dòng với báo cáo Rewards trong khu vực đối tác.
3. Đúng rồi thì **Cài đặt → tắt "Chế độ thử: chỉ xem, không cộng tiền"** (chỉ root admin). Từ đó mỗi ngày sau
   **09:00 giờ VN** máy chủ cộng hoàn phí của ngày hôm trước (ngày UTC của Exness), tự bù các ngày bị lỡ (tối đa 7 ngày,
   đổi được), đọc lại 2 ngày trước để bắt dòng báo cáo về muộn. Nút **Đồng bộ ngay** chạy cho khoảng ngày tự chọn.
4. Tuỳ chọn: bật **"Tự duyệt khi khớp mã"** (mặc định TẮT) để liên kết khớp mã và đã chứng minh e-mail được duyệt luôn.

**Cách hệ thống làm việc:**
- **Kiểm tra liên kết:** khách nhập số tài khoản MT → tra báo cáo tài khoản (lấy mã link bc1000/doitacsan); khách nhập
  e-mail Exness → `POST /affiliation` (trả các số tài khoản). Kết quả hiện ở /admin → Forex (nút khiên để kiểm tra lại).
  Tự duyệt chỉ khi khách đã chứng minh sở hữu (mã xác minh e-mail, hoặc e-mail Exness = e-mail đăng nhập).
- **Tự nhận diện khách đăng ký qua link** (mỗi 20 phút, bật sẵn, tắt được trong Cài đặt): API Exness **không trả e-mail**
  khách và **không có sub-ID/click-ID theo từng khách** (tag chỉ có ở báo cáo conversion tổng hợp), nên không làm "link mở
  tài khoản riêng cho từng người" được. Thay vào đó máy chủ hỏi `POST /affiliation` bằng **e-mail đã xác minh** của khách
  web chưa có liên kết Exness (khách mới hỏi trước; tối đa 30 khách mỗi lượt, cách nhau 0,65 giây, dưới giới hạn 100 lần/phút).
  Khớp → tạo liên kết với số tài khoản, báo khách "Đã nhận diện tài khoản Exness …" và báo admin. Tài khoản đã thuộc người
  khác → không tạo, báo admin kiểm tra. Khách đã có bất kỳ liên kết Exness nào (kể cả bị từ chối) thì không bị đụng lại.
  Khách Exness mới (báo cáo Clients) không khớp ai → danh sách **"Khách Exness chưa có tài khoản web"** (client UID, ngày
  đăng ký, KYC/nạp đầu). Không gửi thư mời tự động được vì API không có e-mail: liên hệ qua khu vực đối tác (chia sẻ
  liên hệ) hoặc nhắc khách đăng ký web bằng đúng e-mail Exness.
- **Hoàn phí:** hoa hồng (`reward_usd`) mỗi tài khoản mỗi ngày → liên kết đã duyệt (số MT, client UID, hoặc tài khoản API
  trả cho e-mail) → công thức Exness hiện hành (100% hoa hồng IB) → ví, nguồn `api_batch`, khoá chống trùng
  **giống hệt nhập file** `aff:{sàn}:{tài khoản}:{từ}:{đến}`. Ngày nào của tài khoản nào đã nhập tay (bất kỳ kỳ nào chồng
  lên) thì API bỏ qua, và nhập tay một kỳ chứa ngày API đã cộng sẽ bị báo "Duplicate Period" cho tài khoản đó: không bao giờ
  cộng hai lần. Lưu ý: đã để API cộng ngày nào thì nhập tay cho tài khoản đó phải theo kỳ không chồng (ví dụ theo ngày).
- **Lỗi:** 429 chờ theo `Retry-After`, lỗi 5xx thử lại 1-2-4 giây; cả lượt lỗi thì lần sau thử lại sau 30 phút, 1 giờ,
  2 giờ… tối đa 6 giờ, báo Telegram admin. Khoá không bao giờ in ra log, trang admin hay thông báo lỗi.
- **Hết hạn khoá:** trang admin báo đỏ từ **14 ngày** trước ngày hết hạn đã nhập. Tạo khoá mới theo bước 1 rồi chạy lại bước 3.

**Biến:** `EXNESS_PARTNER_API_KEY`, `EXNESS_PARTNER_API_SECRET` (SECRET), `EXNESS_PARTNER_API_BASE`,
`EXNESS_PARTNER_KEY_EXPIRES`, tuỳ chọn `EXNESS_PARTNER_CODES` (mặc định `bc1000,doitacsan`). **Chi phí:** miễn phí.
**Tắt / lộ khoá:** Key Management → xoá (revoke) khoá; xoá 4 dòng `EXNESS_PARTNER_*` trong `/etc/backcomtrader/api.env`
rồi `sudo systemctl restart backcomtrader-api` (hệ thống quay về nhập file). Lộ khoá: revoke ngay, tạo khoá mới, chạy lại
bước 3. Khoá chỉ đọc + khoá IP nên kẻ lấy được khoá cũng không chuyển được tiền.

### 5.3 Định dạng file nhập (Affiliate Import)

Trang Affiliate Import của admin: chọn **sàn** và khoảng **Import Time From / To** trên form, tải
lên **.xlsx, .xls hoặc .csv, tối đa 10 MB**, bấm Preview rồi Import (xác nhận bằng mã 6 số gửi e-mail, chỉ root admin).
Một dòng = một tài khoản/UID trong kỳ đó. Kỳ trùng với kỳ đã nhập của cùng UID bị báo "Duplicate Period".

| Cột (tiêu đề dòng 1) | Bắt buộc | Ý nghĩa |
|---|---|---|
| `uid` | có | Forex: số tài khoản MT4/MT5 (Exness có thể dùng client UID). Crypto: UID khách trên sàn. |
| `trading_volume` | có | Forex: số lot. Crypto: khối lượng USD(T). |
| `fee_profit` | có | Hoa hồng IB/affiliate bạn nhận cho dòng đó, USD. |
| `acc_fee` | không | Tổng phí giao dịch khách trả (nếu báo cáo có). |
| `cashback` | không | Số tiền hoàn cho khách nếu bạn muốn ghi đè công thức của hệ thống. |
| `currency` | không | Mặc định `USD`. |

Quy tắc: CSV UTF-8, dấu chấm thập phân, không dấu phân cách hàng nghìn, không dòng tổng cuối file. Xoá các cột khác
(tên, e-mail...) nếu không cần. Ví dụ:

```csv
uid,trading_volume,fee_profit
51234567,15.30,76.50
51234568,2.10,10.50
```

### 5.4a XM: API kiểm tài khoản (Trader Verification, có từ 09/12/2026)

XM cấp cho mỗi tài khoản đối tác một token, gửi làm hai nửa (nửa 1 riêng, nửa 2 qua e-mail); token = nửa 1 + nửa 2. Có hai tài khoản đối tác: **khách** (link affs.click/oetd7, mã BACKCOMTRADER) và **IB** (link PipAffiliates). API duy nhất: `GET https://mypartners.xm.com/api/traders/{số tài khoản}` với `Authorization: Bearer <token>`, trả 200 (thuộc mình), 404 (không thấy), 401 (token sai, hoặc không được xem).

Cài trên VPS (nhập ẩn bốn nửa; nhập lẫn nửa 1 của hai tài khoản cũng được, lệnh tự hỏi XM để ghép đúng):

```
sudo /opt/node24/bin/node /var/www/backcomtrader/api/xm-api-setup.mjs
sudo /opt/node24/bin/node /var/www/backcomtrader/api/xm-api-setup.mjs --login=<số TK XM chắc chắn của mình>   # nếu lần đầu chưa xác nhận được
```

Sau khi cài: mỗi yêu cầu liên kết XM mới được hỏi XM tự động; trang Admin > Forex links hiện "Thuộc XM (tài khoản khách/IB)" hoặc "Không thuộc"; không duyệt được tài khoản XM không thuộc mình. Token coi như mật khẩu: không gửi qua chat; nếu đã lộ, xin XM cấp lại rồi chạy lại lệnh trên.

**Đối chiếu tài liệu XM (đã gọi thật 14/12/2026):** URL, header `Authorization: Bearer`, các trường trả về (`campaignID, serverName, loginID, archived, validated, campaignName, accountType, activationDate, signupDate`) và mã 200/400/401/404 khớp tài liệu "API Information" của XM; tài khoản lạ trả **404** (cả hai token). Ví dụ trong PDF có thêm `GET /api/trader-statistics/trader-list?startTime=YYYY-MM-DD&endTime=YYYY-MM-DD` (không nằm trong danh sách API chính thức nhưng chạy được, trả `clientId, traderId, tradingPlatform, accountType, signUpDate, valid, activationDate, country, campaignId, campaign, referralUrl, archived`): có thể dùng để tự nhận diện khách XM mới, chưa làm.

### 5.4b Google Sheets: báo cáo người dùng, khách / IB theo sàn (từ 11/12/2026)

Web tự ghi vào Google Sheet của chủ (tự cập nhật mỗi phút, chỉ ghi lại khi dữ liệu đổi; trình bày như bảng mẫu: tiêu đề tím, dòng xen màu, ô trạng thái có màu, nút lọc; nút "Đồng bộ ngay" ghi và trình bày lại toàn bộ): tab Tổng quan, Người dùng (email, SĐT, Zalo, Telegram, trạng thái từng sàn, người giới thiệu, hoàn phí, số dư), mỗi sàn tách Khách / IB (Exness theo mã doitacsan, XM theo kết quả API XM; Vantage chung link nên một tab), Chưa kết nối, Ai giới thiệu ai. Các tab khác trong sheet giữ nguyên.

1. Google Cloud Console → dự án → APIs & Services → Library → bật **Google Sheets API**.
2. IAM & Admin → Service Accounts → Create → Done → mở tài khoản → Keys → Add key → JSON (tải về file .json).
3. Admin → Tích Hợp & Khoá → khung **Google Sheets** → **Tải file khoá** → chọn file .json (điện thoại cũng được). Khoá được lưu mã hoá, không hiện lại.
4. Mở Google Sheet → Chia sẻ → dán email tài khoản dịch vụ hiện trong khung → **Người chỉnh sửa**.
5. Bấm **Đồng bộ ngay**.

Sheet chứa email, SĐT của khách: chỉ chia sẻ cho người cần xem.

### 5.4 XM: postback + hộp thư báo cáo (XM không có API công khai)

**Sự thật:** XM không công bố tài liệu API. Trung tâm trợ giúp đối tác của XM ghi "có tích hợp API" và "có tích hợp
Webhook" nhưng phải xin **Partner Relations Manager** (quản lý đối tác của bạn). XM luôn gửi e-mail cho bạn mỗi khi có
khách mở tài khoản qua link. Chi tiết + nguồn: docs/research/broker-apis/XM-VANTAGE.md.

**Báo cáo để nhập (hôm nay, không cần gì thêm):** đăng nhập Partners Platform (partners.xm.com) → **Reports** →
**Lot Rebate Statistics** → chọn khoảng thời gian → **RUN REPORT** → xuất file (Excel/CSV). Theo từng lệnh:
Reports → **Trader Transactions**. Danh sách khách: Reports → **Trader List**.

**Bước 1 — gửi tin nhắn cho quản lý đối tác XM** (e-mail hoặc chat trong Partners Platform), dán nguyên văn:

> Chào anh/chị, tôi là đối tác XM mã **DOITACSAN**. Website của tôi hoàn phí cho khách nên tôi cần tự động hoá đối soát.
> Nhờ anh/chị: (1) bật **Webhook** cho tài khoản đối tác này, gửi giúp tôi danh sách sự kiện (đăng ký, nạp lần đầu…)
> và các trường trong payload (số tài khoản MT4/MT5, e-mail khách, quốc gia), cùng **tham số trên link giới thiệu được
> gửi lại trong webhook** (ví dụ `sub1`) để tôi gắn mã riêng cho từng khách; (2) cho tôi **tài liệu API** báo cáo
> lot rebate theo từng tài khoản theo ngày (nếu có) và cách cấp khoá chỉ-đọc; (3) nếu được, gửi **báo cáo Lot Rebate
> Statistics hằng ngày** qua e-mail (file .xlsx hoặc .csv). Địa chỉ nhận webhook tôi sẽ gửi sau. Cảm ơn anh/chị.

English version (if the manager writes in English):

> Hello, I am XM partner **DOITACSAN**. My website pays rebates to the clients I refer, so I need to automate the
> reconciliation. Could you please: (1) enable **Webhook integration** for this partner account and send me the list of
> events (registration, first deposit, …) and the payload fields (MT4/MT5 login, client e-mail, country), plus the
> **tracking-link parameter that is passed back in the webhook** (for example `sub1`) so I can tag each client;
> (2) send the **API documentation** for per-account daily lot-rebate reporting, if available, and how to get a
> read-only key; (3) if possible, e-mail me the **Lot Rebate Statistics report daily** (.xlsx or .csv). I will send the
> webhook URL separately. Thank you.

**Bước 2 — chạy lệnh cài đặt trên server** (tạo mã bí mật cho địa chỉ webhook + hộp thư báo cáo §5.6):

```bash
sudo /opt/node24/bin/node /var/www/backcomtrader/api/xm-setup.mjs            # thêm --dry-run để thử, không ghi
sudo cat /etc/backcomtrader/xm-postback-url.txt                               # địa chỉ webhook để gửi cho XM
```

Lệnh tự sinh `XM_POSTBACK_TOKEN` (không hiện ra màn hình), hỏi `XM_SUBID_PARAM` (tham số XM trả lời ở bước 1; để
trống nếu chưa biết), và hỏi hộp thư báo cáo (§5.6). Chỉ gửi địa chỉ trong file `xm-postback-url.txt` cho XM, không
đăng ở đâu khác. Muốn đổi mã (địa chỉ cũ hết hiệu lực): thêm `--rotate`.

**Khi đã bật:** khách đăng ký XM qua link → XM gọi webhook → web tìm khách theo mã riêng (sub-ID = mã giới thiệu
của khách) hoặc e-mail đã xác minh → tạo liên kết tài khoản XM **chờ duyệt** có nhãn **"Đã xác minh"**, báo khách +
admin. Tự duyệt: Admin → Affiliate Import → ô "Tự duyệt tài khoản XM nhận diện qua postback" (mặc định TẮT). Khách
của XM chưa có tài khoản web hiện trong cùng trang để mời. Postback không cộng tiền; hoa hồng vẫn từ báo cáo.

**Biến:** `XM_POSTBACK_TOKEN` (SECRET, lệnh tự sinh), `XM_SUBID_PARAM`, tuỳ chọn `XM_POSTBACK_ACCOUNT_FIELD` (tên trường
số tài khoản nếu XM dùng tên lạ). **Chi phí:** miễn phí.

### 5.5 Vantage: IB Portal (không API) + postback Cellxpert + hộp thư báo cáo

**Sự thật:** IB Portal của Vantage (chương trình IB của bạn, IB **32360186**, mã **backcomtrader**) không có API hay
postback được công bố. Chương trình **CPA / Hybrid** của Vantage dùng nền tảng **Cellxpert**: có postback S2S khi khách
đăng ký / nạp lần đầu, mang theo mã riêng `afp`, và có API báo cáo khi quản lý bật cho bạn.

**Báo cáo để nhập (hôm nay):** đăng nhập IB Portal (partners.vantagemarkets.com → Login) → **Rebate Report** → chọn
số tài khoản (hoặc tất cả) và khoảng ngày → **Apply** → xuất file. Danh sách khách: **IB Accounts** / **IB Report**.

**Bước 1 — gửi tin nhắn cho quản lý IB của Vantage** (partnerships@vantagemarkets.com hoặc quản lý riêng):

> Chào anh/chị, tôi là IB Vantage số **32360186** (mã **backcomtrader**). Website của tôi hoàn phí cho khách nên tôi cần
> tự động hoá: (1) IB Portal có **API hoặc postback/webhook** khi khách đăng ký / nạp tiền qua link của tôi không? Nếu
> có, nhờ gửi tài liệu, các trường (số tài khoản MT, e-mail, quốc gia) và **tham số trên link được gửi lại** để tôi gắn
> mã riêng từng khách; (2) nếu IB Portal không có, nhờ chuyển tôi sang **Hybrid** (giữ IB rebate, thêm Cellxpert) và
> bật **postback S2S** (sự kiện đăng ký + FTD, có macro `[afp]`) và **API Cellxpert**; (3) nếu được, gửi **Rebate
> Report hằng ngày** qua e-mail (.xlsx/.csv). Địa chỉ nhận postback tôi gửi sau. Cảm ơn anh/chị.

English version:

> Hello, I am Vantage IB **32360186** (code **backcomtrader**). My website pays rebates to my clients, so I need to
> automate: (1) does the IB Portal offer an **API or a postback/webhook** when a client registers or deposits through
> my link? If so, please send the documentation, the fields (MT account number, e-mail, country) and the **link
> parameter that is passed back**, so I can tag each client; (2) if the IB Portal has none, could my account be moved
> to **Hybrid** (keeping IB rebates, adding Cellxpert) with **S2S postbacks** enabled (registration + FTD, `[afp]`
> macro) and **Cellxpert API** access; (3) if possible, e-mail me the **Rebate Report daily** (.xlsx/.csv). I will send
> the postback URL separately. Thank you.

**Bước 2 — chạy lệnh cài đặt:**

```bash
sudo /opt/node24/bin/node /var/www/backcomtrader/api/vantage-setup.mjs        # --dry-run để thử
sudo cat /etc/backcomtrader/vantage-postback-url.txt
```

Với Cellxpert: khi lệnh hỏi tham số sub-ID, gõ `afp`; địa chỉ postback gửi cho Vantage có dạng
`<nội dung file>?event=registration&afp=[afp]&trader_id=[TraderID]&email=[Email]&country=[IsoCountry]` (macro chính xác
theo danh sách Cellxpert của Vantage gửi; web nhận cả GET lẫn POST, tên trường linh hoạt). Mỗi khách trên web sẽ có
link riêng `…&afp=<mã giới thiệu>` (API `GET /api/user/partner/links`).

**Biến:** `VANTAGE_POSTBACK_TOKEN` (SECRET, tự sinh), `VANTAGE_SUBID_PARAM` (Cellxpert: `afp`), tuỳ chọn
`VANTAGE_POSTBACK_ACCOUNT_FIELD`. **Chi phí:** miễn phí.

### 5.6 Hộp thư báo cáo (XM + Vantage): nhận file qua e-mail, bạn bấm xác nhận

Dùng **một Gmail riêng** chỉ để nhận báo cáo (ví dụ `backcomtrader.reports@gmail.com`), không dùng hộp thư chính.

1. Tạo Gmail mới → bật **Xác minh 2 bước** (myaccount.google.com → Bảo mật) → **Mật khẩu ứng dụng** → tạo một mật khẩu
   tên "BackComTrader reports" (16 chữ). Gmail mặc định đã bật IMAP.
2. Chạy `xm-setup.mjs` hoặc `vantage-setup.mjs` (một lần là đủ cho cả hai sàn), trả lời "y" ở mục 2, nhập địa chỉ Gmail
   đó và dán mật khẩu ứng dụng (ô nhập bị ẩn). Lệnh đăng nhập thử IMAP trước khi ghi.
3. Gửi báo cáo tới hộp thư này: **chuyển tiếp** e-mail báo cáo của sàn, hoặc tự gửi file vừa xuất. Tiêu đề nên có
   **[XM]** hoặc **[Vantage]** và **kỳ** dạng `2026-12-01 2026-12-07` (một ngày: `2026-12-03`). Ví dụ:
   `[XM] Lot Rebate 2026-12-01 2026-12-07`. Nếu sàn đồng ý gửi báo cáo hằng ngày, cho họ địa chỉ này.
4. Mỗi 15 phút web đọc thư mới: chỉ nhận từ e-mail của bạn, e-mail admin và tên miền XM/Vantage (thêm người gửi khác
   bằng `REPORT_INBOX_ALLOWED_FROM`), bỏ thư giả mạo (SPF/DKIM/DMARC hỏng). Web xem trước ở **chế độ thử** và nhắn
   Telegram + e-mail: "Báo cáo XM … : N dòng, M khớp khách, cộng X USDT. Xác nhận: <link>".
5. Bấm link → Admin → Affiliate Import → "Xem & nhập" → kiểm tra → nhận mã 6 số qua e-mail → **Nhập & cộng tiền**.
   Cùng quy tắc với nhập tay (chỉ root admin, mã gắn với file + kỳ + số tiền; không bao giờ cộng hai lần cùng kỳ).
   Thiếu kỳ hoặc sàn thì trang hỏi bạn chọn.

**Biến:** `REPORT_INBOX_USER`, `REPORT_INBOX_APP_PASSWORD` (SECRET), `REPORT_INBOX_HOST` (mặc định `imap.gmail.com`),
tuỳ chọn `REPORT_INBOX_ALLOWED_FROM`, `REPORT_INBOX_FOLDER`. **Chi phí:** miễn phí. **Kiểm tra:** Admin → Affiliate
Import hiện thẻ "Hộp thư báo cáo XM / Vantage" với giờ đọc gần nhất; nút "Đọc hộp thư ngay".

---

## 6. Chương trình affiliate/broker của các sàn crypto [PLANNED]

**Mở khoá:** đồng bộ tự động danh sách UID khách đăng ký qua link của bạn và hoa hồng theo kỳ, để duyệt hoàn phí
(admin: crypto payouts, đóng kỳ thứ Hai). Sàn nào không có API thì dùng file theo mục 5.3.

**Quy tắc bắt buộc cho mọi khoá:**
- Tạo trên **tài khoản affiliate chính** (tài khoản nhận hoa hồng).
- Chỉ quyền **Đọc** (Read). **Không** bật Trade, Transfer, Withdraw, Margin, Earn...
- **Giới hạn IP** về `14.225.255.110`.
- Mỗi sàn một khoá riêng, chỉ server này dùng. Đặt nhãn `backcomtrader-readonly`.
- Không có quyền Withdraw thì kể cả lộ khoá, kẻ xấu cũng không rút được tiền; vẫn phải xoá và tạo lại ngay.

| Sàn | Chương trình | Tạo API key ở | Quyền | Endpoint (đã có tài liệu) | Biến |
|---|---|---|---|---|---|
| OKX | https://www.okx.com/affiliate | okx.com → ảnh đại diện → **API** → Create V5 API key | Read + IP + passphrase | `/api/v5/affiliate/invitee/detail` (chỉ tài khoản affiliate) | `OKX_AFF_API_KEY`, `OKX_AFF_API_SECRET`, `OKX_AFF_API_PASSPHRASE` |
| Bybit | https://www.bybit.com/en/affiliates | https://www.bybit.com/app/user/api-management → Create New Key → System-generated | **Chỉ** quyền "Affiliate" (Bybit bắt buộc không kèm quyền khác) + IP | `GET /v5/user/aff-customer-info` | `BYBIT_AFF_API_KEY`, `BYBIT_AFF_API_SECRET` |
| Binance | https://www.binance.com/en/activity/affiliate | https://www.binance.com/en/my/settings/api-management → Create API → System generated | Chỉ "Enable Reading" + IP | `/sapi/v1/apiReferral/*` chỉ cho đối tác **Binance Link** (https://www.binance.com/en/link). Affiliate thường: xuất file từ dashboard affiliate, để trống biến | `BINANCE_AFF_API_KEY`, `BINANCE_AFF_API_SECRET` |
| Bitget | https://partner.bitget.com | https://www.bitget.com/account/newapi → Create API → System-generated | Read-only + IP + passphrase | `POST /api/v2/broker/customer-list` và các endpoint Affiliate (customer trade volume, commissions) | `BITGET_AFF_API_KEY`, `BITGET_AFF_API_SECRET`, `BITGET_AFF_API_PASSPHRASE` |
| BingX | https://bingx.com/en/partner | https://bingx.com/en/account/api → Create API | Read only + IP | `/openApi/agent/*` (nhờ quản lý affiliate BingX bật quyền agent API) | `BINGX_AFF_API_KEY`, `BINGX_AFF_API_SECRET` |
| MEXC | https://www.mexc.com/affiliate | https://www.mexc.com/user/openapi → Create | Chỉ quyền xem (SPOT_ACCOUNT_READ) + IP | `GET /api/v3/rebate/affiliate/commission` | `MEXC_AFF_API_KEY`, `MEXC_AFF_API_SECRET` |
| Gate | https://www.gate.com/affiliate | https://www.gate.com/myaccount/api_key_manage → Create API Key | Read only + IP | `/rebate/partner/*`, `/rebate/user/sub_relation` | `GATE_AFF_API_KEY`, `GATE_AFF_API_SECRET` |
| KuCoin | https://www.kucoin.com/affiliate | https://www.kucoin.com/account/api → Create API | Chỉ "General" + IP + passphrase | `GET /api/v2/affiliate/queryInvitees`, `/queryMyCommission` (KuCoin đang chuyển một số endpoint affiliate sang "abandoned"; dev kiểm tra lại khi viết adapter) | `KUCOIN_AFF_API_KEY`, `KUCOIN_AFF_API_SECRET`, `KUCOIN_AFF_API_PASSPHRASE` |
| Bitunix | https://www.bitunix.com/affiliate | — | — | Chưa có API affiliate công khai (2026-12) → xuất file | (không có) |

Giao diện các sàn đổi thường xuyên; nếu menu khác, tìm "API Management". Một số endpoint affiliate chỉ trả dữ liệu khi
tài khoản đã được duyệt affiliate/agent; nếu trả lỗi quyền, hỏi quản lý affiliate của sàn.

**Dán:** mục 0, bước 3 (ghi cả passphrase cho OKX, Bitget, KuCoin). **Chi phí:** miễn phí.

**Kiểm tra:** trong trang API của sàn, khoá hiện đúng một quyền Read (Bybit: Affiliate), có IP `14.225.255.110`. Khi
adapter ra mắt, /admin → Integrations hiện trạng thái kết nối và số UID khớp với dashboard affiliate của sàn.

---

## 7. Phương thức chi trả rút tiền [PLANNED]

**Mở khoá:** chi tiền cho yêu cầu rút của khách (USDT qua TRC20/BEP20... hoặc chuyển nội bộ về UID sàn đã kết nối).

**Tuyệt đối không** đặt private key, seed phrase hay file keystore của ví nóng lên server, vào `api.env`, vào repo hay
gửi cho bất kỳ ai. Lý do: server web là nơi dễ bị tấn công nhất; chỉ một lỗ hổng (thư viện, cấu hình, mật khẩu SSH) là
mất toàn bộ ví, giao dịch on-chain không đảo ngược được.

### 7.1 Khuyến nghị: chi trả thủ công (`PAYOUT_MODE=manual`, mặc định)

1. Khách tạo yêu cầu rút → admin xem ở /admin (kiểm tra audit, địa chỉ whitelist đã duyệt video, giới hạn).
2. Root admin bấm duyệt (xác nhận mã e-mail).
3. Chủ site tự gửi tiền từ ví/sàn của mình (ứng dụng sàn có 2FA, hoặc ví cứng).
4. Quay lại /admin đánh dấu hoàn tất, nhập txid hoặc mã chuyển nội bộ → khách nhận e-mail trạng thái rút.

Ưu: không khoá nào có quyền chuyển tiền nằm trên server. Nhược: tốn công mỗi lần chi. Phù hợp giai đoạn đầu.

### 7.2 Tuỳ chọn sau này: sub-account sàn với rút tiền chỉ về whitelist (`PAYOUT_MODE=exchange`)

1. Trên một sàn (OKX, Binance, Bybit hoặc Bitget), tạo **sub-account riêng** chỉ để chi trả; chỉ nạp vào đó số dư đủ
   chi vài ngày.
2. Bật **Withdrawal whitelist / Address book** (chỉ rút được tới địa chỉ đã lưu, thêm địa chỉ mới phải chờ và xác nhận
   2FA).
3. Tạo API key trên sub-account: chỉ quyền **Withdraw**, **không** Trade/Transfer, **giới hạn IP** `14.225.255.110`.
   (Một số sàn chỉ cho rút qua API từ tài khoản chính hoặc yêu cầu thêm địa chỉ vào whitelist thủ công trên app; kiểm
   tra khi bật.)
4. Server kiểm tra hạn mức trước mỗi lần chi tự động: `PAYOUT_MAX_PER_REQUEST_USD` (mặc định 200),
   `PAYOUT_MAX_PER_DAY_USD` (mặc định 1000). Vượt hạn mức → chờ duyệt tay.

Rủi ro còn lại: khoá lộ + địa chỉ kẻ xấu đã vào whitelist (ví dụ địa chỉ của chính khách gian lận) → mất tối đa số dư
sub-account; lỗi logic trùng lệnh chi; sàn khoá API/đổi quy định. Vì vậy: số dư nhỏ, hạn mức thấp, audit log, Telegram
báo mỗi lần chi, kiểm tra đối soát hằng tuần.

**Biến:** `PAYOUT_MODE` (`manual` | `exchange`), `PAYOUT_EXCHANGE`, `PAYOUT_API_KEY`, `PAYOUT_API_SECRET`,
`PAYOUT_API_PASSPHRASE`, `PAYOUT_MAX_PER_REQUEST_USD`, `PAYOUT_MAX_PER_DAY_USD`.

**Chi phí:** phí mạng/phí rút của sàn (chuyển nội bộ cùng sàn thường miễn phí).
**Kiểm tra:** chạy một lệnh rút nhỏ (ví dụ 1 USDT) tới địa chỉ whitelist của chính bạn; thử một địa chỉ ngoài whitelist
→ sàn phải từ chối.

---

## 8. GA4 và Meta Pixel (tuỳ chọn) [BUILD]

**GA4** (Google Analytics 4):
1. https://analytics.google.com/ → **Admin** (bánh răng) → **Create → Property** → tên `BackComTrader`, múi giờ Việt
   Nam, tiền tệ USD → Business details → Create.
2. **Data streams → Add stream → Web** → URL `https://backcomtrader.vn`, tên `BackComTrader web` → Create.
3. Sao chép **Measurement ID** `G-XXXXXXXXXX`.

**Meta Pixel:**
1. https://business.facebook.com/events_manager → **Connect data sources → Web** → đặt tên `BackComTrader` →
   Create → (website `https://backcomtrader.vn`) → chọn cài thủ công.
2. Sao chép **Pixel ID** (dãy số 15–16 chữ số).

**Biến:** `GA4_MEASUREMENT_ID`, `META_PIXEL_ID`. Đây là giá trị **công khai**: đặt ở GitHub → repo → Settings → Secrets
and variables → Actions → tab **Variables** → New repository variable. Không cần đặt trên server.

Lưu ý hiện trạng: GA4 chưa được gắn vào trang; pixel cũ (không phải của chúng ta) đã được gỡ khỏi
`assets/js/core.js`; Meta Pixel chỉ tải khi trang có `<meta name="bc-meta-pixel" content="<ID>">` và khách đồng ý cookie "marketing". Thẻ meta được build tự thêm khi có biến
`META_PIXEL_ID` (GA4 `GA4_MEASUREMENT_ID` vẫn cần dev gắn). Cả hai chỉ chạy sau khi khách đồng ý trên thanh cookie.

**Chi phí:** miễn phí.
**Kiểm tra:** GA4 → Reports → **Realtime** (mở site, đồng ý analytics); Meta: tiện ích Chrome **Meta Pixel Helper** hoặc
Events Manager → **Test events** (đồng ý marketing trước).

---

## 9. GitHub Actions secret `VPS_SSH_KEY`

**Mở khoá:** `.github/workflows/deploy.yml` tự build và deploy site lên VPS mỗi khi push lên `main`. Không có secret thì
build vẫn chạy, bước deploy bị bỏ qua (thông báo "VPS_SSH_KEY secret is not set yet").

1. Trên máy của bạn tạo khoá ed25519 **không passphrase** (CI không gõ được passphrase):

   ```bash
   ssh-keygen -t ed25519 -C "github-deploy-backcomtrader" -f ~/.ssh/backcomtrader_deploy -N ""
   ```

2. Đưa **khoá công khai** lên VPS cho user `deploy`:

   ```bash
   ssh root@14.225.255.110 'h=$(getent passwd deploy | cut -d: -f6); mkdir -p $h/.ssh && cat >> $h/.ssh/authorized_keys && chown -R deploy:deploy $h/.ssh && chmod 700 $h/.ssh && chmod 600 $h/.ssh/authorized_keys' < ~/.ssh/backcomtrader_deploy.pub
   ```

3. User `deploy` cần shell đăng nhập được (`/bin/bash`, không phải `/usr/sbin/nologin`) và sudo không mật khẩu chỉ cho
   hai lệnh, trong `/etc/sudoers.d/deploy` (sửa bằng `visudo -f`):

   ```
   deploy ALL=(root) NOPASSWD: /usr/sbin/nginx -t, /usr/bin/systemctl reload nginx
   ```

4. GitHub → repo → **Settings → Secrets and variables → Actions → Secrets → New repository secret**:
   Name `VPS_SSH_KEY`, Secret = **toàn bộ** nội dung file `~/.ssh/backcomtrader_deploy` (khoá riêng), gồm cả dòng
   `-----BEGIN OPENSSH PRIVATE KEY-----` và `-----END OPENSSH PRIVATE KEY-----`.
5. Tuỳ chọn, tab Variables: `VPS_HOST` (mặc định `14.225.255.110`), `SITE_URL` (mặc định
   `https://backcomtrader.vn`).
6. Xoá bản khoá riêng trên máy nếu không cần nữa (hoặc cất vào trình quản lý mật khẩu).

**Chi phí:** miễn phí (repo private có 2.000 phút Actions/tháng).
**Kiểm tra:** Actions → **Build & Deploy → Run workflow**; bước "SSH setup" in `ssh-ok as deploy`, bước "Smoke test" ra
200 cho mọi trang.

**Xử lý sự cố:**

| Thông báo | Nguyên nhân | Cách sửa |
|---|---|---|
| `VPS_SSH_KEY secret is not set yet — deploy skipped` | Chưa có secret, hoặc đặt nhầm thành Variable / environment khác | Tạo lại ở tab **Secrets**, tên đúng `VPS_SSH_KEY` |
| `VPS_SSH_KEY is not a valid private key` | Dán file `.pub`, thiếu dòng BEGIN/END, hoặc khoá có passphrase | Dán lại toàn bộ file khoá riêng; tạo khoá mới với `-N ""` |
| Vân tay khoá khác `SHA256:Hu7d7OJ3...ZWI` | Dùng khoá khác khoá đã cài trên VPS | Hoặc cài khoá công khai mới (bước 2), hoặc dán đúng khoá cũ |
| `Permission denied (publickey)` | Khoá công khai chưa có trong `authorized_keys` của `deploy`; sai quyền thư mục (`.ssh` 700, file 600, chủ sở hữu `deploy`) | Làm lại bước 2; xem `sudo tail -f /var/log/auth.log` khi chạy lại |
| `This account is currently not available` | Shell của `deploy` là nologin | `sudo usermod -s /bin/bash deploy` |
| `Host key verification failed` | VPS đổi host key (cài lại OS) | Chạy `ssh-keyscan -t ed25519 14.225.255.110`, cập nhật `KNOWN_HOST` trong workflow (chỉ sau khi xác nhận đúng máy của bạn) |
| `sudo: a password is required` | Thiếu dòng sudoers ở bước 3 | Thêm bằng `visudo -f /etc/sudoers.d/deploy` |
| `Connection timed out` | Firewall/cổng SSH đổi, VPS tắt | Kiểm tra `ufw status`, cổng 22, nhà cung cấp VPS |
| Smoke test lỗi rồi tự rollback | Release mới thiếu trang/nginx lỗi | Xem log bước Smoke test; site đã tự quay về bản trước |

---
---

# English

This document lists every key, app password and ID that only the site owner can obtain. For each item it states what it
unlocks, where to get it (console path and URL), the exact values to enter, the environment variable, how to paste it
safely, the cost and how to verify it. Variable names match `server/lib/config.mjs` and `.env.example`.

Status tags (same as `.env.example`):

- **[v1]**: read by the server today.
- **[PLANNED]**: name reserved for a feature not in backend v1 yet. The server ignores it until the feature ships;
  filling it early is harmless.
- **[BUILD]**: public value used when building the static site (GitHub Actions repository *variable*); not read by the API.

Production: `https://backcomtrader.vn`, VPS `14.225.255.110`. The API runs on its own Node 24 at
`/opt/node24/bin/node`. **Never use the system `node` on the VPS** (that is Node 18 for other sites).

## Summary

| # | Item | Unlocks | Variables | Needed? | Cost |
|---|---|---|---|---|---|
| 1 | Google OAuth client | "Sign in with Google" on /app | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Now [v1] | Free |
| 2 | Gmail App Password | All e-mail: verify, reset, consult leads, notices | `SMTP_USER`, `SMTP_APP_PASSWORD` | Now [v1] | Free (~500 recipients/day) |
| 3 | Cloudflare Turnstile | Captcha for account checker, broker reviews, chart sync groups | `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | When those ship [PLANNED] | Free |
| 4 | Telegram bot | Customer Telegram linking, /balance /rebates... commands, rebate/withdrawal notifications, admin alerts | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_CHAT_ID` (`TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET` filled by the setup command) | When you want the bot [v1] | Free |
| 4b | OANDA (chart gold/FX) | XAUUSD, XAGUSD, FX (and OANDA CFDs) on /vi/tools/chart priced like TradingView's OANDA:* symbols | `OANDA_API_TOKEN`, `OANDA_ACCOUNT_ID`, `OANDA_ENV` (the last two filled by the setup command) | Optional [v1] | Free (Practice/demo account) |
| 4c | Claude API (AI macro summary) | AI-written headline + summary on the "Macro outlook" card (Analysis → Macro); without a key the rule-based text is shown | `ANTHROPIC_API_KEY` (`OUTLOOK_AI_MODEL`, `OUTLOOK_AI_BUDGET_USD` filled by the setup command) | Optional | ≈ 6–7 USD/month (Sonnet 5.5), default cap 10 USD |
| 4d | CoinMarketCap API (Fear & Greed) | The Fear & Greed index (the one Binance shows) fetched with our own key instead of the keyless public API; works the same without a key | `CMC_API_KEY` | Optional | Free (Basic plan 10,000 credits/month; uses ≈ 3,000) |
| 4e | Deploy API (DeepSeek V4.1 Flash) — AI assistant Lisa | Customer-care assistant on every page + the admin (docs/ai-assistant.md) | `DEPLOY_API_KEY` (optional `AI_CHAT_MODEL`, `AI_CHAT=off`) | Optional | ≈ 0.0005–0.001 USD per answer; budget set in Admin → Trợ Lý AI (default 20 USD, shown spend = real cost × 2) |
| 5 | Forex broker IB portals | Commission sync/import for rebates | `EXNESS_PARTNER_API_KEY`, `EXNESS_PARTNER_API_SECRET` (others: file import) | [PLANNED] | Free |
| 6 | Crypto affiliate APIs | Invitee UIDs + commissions sync | `OKX_AFF_*`, `BYBIT_AFF_*`, `BINANCE_AFF_*`, `BITGET_AFF_*`, `BINGX_AFF_*`, `MEXC_AFF_*`, `GATE_AFF_*`, `KUCOIN_AFF_*` | [PLANNED] | Free |
| 7 | Payout method | Paying out withdrawals | `PAYOUT_MODE` (+ `PAYOUT_*` if automatic) | [PLANNED] | Network/exchange fees |
| 8 | GA4 + Meta Pixel | Analytics (optional) | `GA4_MEASUREMENT_ID`, `META_PIXEL_ID` | Optional [BUILD] | Free |
| 9 | GitHub secret `VPS_SSH_KEY` | Auto-deploy on push to `main` | (GitHub secret) | For CI/CD | Free |

Nothing to obtain (generated or owner's choice): `SESSION_SECRET` (setup.mjs generates it), `ADMIN_EMAILS`,
`ROOT_ADMIN_EMAILS`, `WALLET_REVIEWERS`, `VAPID_*` (generated with the web-push tool when that feature ships), `PORT`,
`APP_ORIGIN`, `DB_PATH`.

## 0. Pasting keys safely (read first)

1. **Never** paste a key or password into chat (including chat with an AI), issues, commits, screenshots or any file in
   the repo. The real config lives only in `/etc/backcomtrader/api.env` on the VPS (root:root, mode 600). `server/.env`
   is for dev machines and is git-ignored.
2. **Main path: `setup.mjs`**. It asks for the Google and Gmail values, masks secrets while you type, generates
   `SESSION_SECRET`, writes the file with mode 600 and **keeps** every other variable already in the file:

   ```bash
   ssh root@14.225.255.110          # or a sudo user
   sudo /opt/node24/bin/node /var/www/backcomtrader/api/setup.mjs
   sudo chown root:root /etc/backcomtrader/api.env && sudo chmod 600 /etc/backcomtrader/api.env
   sudo systemctl restart backcomtrader-api
   ```

   Re-run it any time; press Enter to keep a value. `--print-google` only prints the Google Console values.
   `--rotate-secret` replaces `SESSION_SECRET` (signs everyone out).
3. **Telegram** has its own setup command (section 4.4: `telegram-setup.mjs`). **[PLANNED] variables (Turnstile, exchange APIs...)**: setup.mjs does not ask for these yet. Add them with:
   - an editor on the server: `sudo nano /etc/backcomtrader/api.env`, add `NAME=value`, save (Ctrl+O, Enter, Ctrl+X); or
   - a hidden prompt, so the secret never reaches your shell history (replace `NAME`):

     ```bash
     read -rs -p 'NAME: ' V; echo; echo "NAME=$V" | sudo tee -a /etc/backcomtrader/api.env >/dev/null; unset V
     sudo grep -c '^NAME=' /etc/backcomtrader/api.env   # must be 1; if 2, delete the old line with nano
     ```

   Quote values that contain spaces, `#` or special characters: `NAME="some value"`. Then
   `sudo systemctl restart backcomtrader-api`.
4. **Do not pass secrets as command-line arguments** (for example typing `curl -d secret=...`); they land in
   `~/.bash_history` and the process list. The checks below use `read -rs` instead.
5. **If a key leaks:** revoke it at the issuer (Google: reset secret; Gmail: delete the App Password; BotFather:
   `/revoke`; exchanges: delete the API key), create a new one and paste it again as above.
6. General check after any change:

   ```bash
   systemctl status backcomtrader-api --no-pager
   systemctl cat backcomtrader-api | grep ExecStart        # must be /opt/node24/bin/node ..., not /usr/bin/node
   curl -s http://127.0.0.1:4700/api/health                # google / mail: "configured"
   journalctl -u backcomtrader-api -n 50 --no-pager
   ```

## 1. Google OAuth client (Google sign-in) [v1]

**Unlocks:** "Sign in with Google" on /app (`/api/auth/google` → Google → `/api/auth/google/callback`). Without it the
route answers `503 google_not_configured`; e-mail/password login still works.

**Where:** https://console.cloud.google.com/ (signed in as the Google account that should own the app).

1. Top bar → project picker → **New project** → `BackComTrader` → Create → select it.
2. ☰ → **APIs & Services → OAuth consent screen** (new UI: **Google Auth Platform → Get started**,
   https://console.cloud.google.com/auth/overview):
   - App name `BackComTrader`; User support email: yours.
   - Audience **External**; Contact email: yours → accept the policy → **Create**.
3. **Branding** (https://console.cloud.google.com/auth/branding):
   - App home page `https://backcomtrader.vn/vi`
   - Privacy policy `https://backcomtrader.vn/vi/privacy-policy`
   - Terms of service `https://backcomtrader.vn/vi/term-of-service`
   - Authorized domains: `wavestore.id.vn` → Save.
   - A logo is optional and triggers Google's brand verification (days). Skip it to go live immediately.
4. **Data access** (https://console.cloud.google.com/auth/scopes) → Add or remove scopes: `openid`,
   `.../auth/userinfo.email`, `.../auth/userinfo.profile` → Update → Save. Non-sensitive: no Google review.
5. **Audience** (https://console.cloud.google.com/auth/audience): in "Testing" only test users can sign in. Add your Gmail
   as a test user to try it, then **Publish app** (In production) so every Google user can sign in.
6. **Clients** (https://console.cloud.google.com/auth/clients) → **Create client** (old UI: APIs & Services → Credentials
   → Create credentials → OAuth client ID):
   - Application type **Web application**; Name `BackComTrader web`.
   - **Authorized JavaScript origins:** `https://backcomtrader.vn`; optionally `http://localhost:4700` (dev).
   - **Authorized redirect URIs** (exact match: scheme, host, port, path, no trailing slash):
     `https://backcomtrader.vn/api/auth/google/callback`; optionally
     `http://localhost:4700/api/auth/google/callback` (dev).
   - **Create**.
7. Copy the **Client ID** (ends `.apps.googleusercontent.com`) and **Client secret** (starts `GOCSPX-`). The new console
   shows the secret **once**: download the JSON and keep it in a password manager, never in the repo.

**Variables:** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (SECRET), `GOOGLE_REDIRECT_URI`
(= `https://backcomtrader.vn/api/auth/google/callback`; setup.mjs derives it from `APP_ORIGIN`).

**Paste:** `sudo /opt/node24/bin/node /var/www/backcomtrader/api/setup.mjs` → Client ID, then the secret (masked).

**Cost:** free, no card.

**Verify:**
- `curl -s http://127.0.0.1:4700/api/health` → google `configured`.
- Open `https://backcomtrader.vn/api/auth/google?next=/app/dashboard` → Google account chooser → back on /app,
  signed in.
- `redirect_uri_mismatch`: the client's redirect URI differs from `GOOGLE_REDIRECT_URI` (trailing slash, http vs https).
  `access_denied` / "app not verified": app still in Testing and the account is not a test user → Publish app.

**Domain change later:** add the new origin and `https://<new-domain>/api/auth/google/callback` to the same client, add
the authorized domain, re-run setup.mjs with the new `APP_ORIGIN`.

### 1.6 (Later, optional) Google Drive for wallet-review videos [PLANNED]

The admin stores wallet-review videos in Google Drive. To enable: same project, **APIs & Services →
Library** → enable **Google Drive API**; Data access → add `.../auth/drive.file`; create a second **Web application**
client `BackComTrader drive` with redirect URI `https://backcomtrader.vn/api/admin/integrations/gdrive/callback`.
Variables `GDRIVE_CLIENT_ID`, `GDRIVE_CLIENT_SECRET`. Empty → videos stay on the server. The exact callback path is
confirmed when the feature ships.

## 2. Gmail App Password (sending mail) [v1]

**Unlocks:** verify, welcome, login alert, password reset, consult leads to `ADMIN_EMAILS`, admin notices, rebate
credited, withdrawal status. Without it register / forgot / admin notify answer `503 mail_not_configured`; login still
works and leads are still stored.

**Prerequisite:** **2-Step Verification** on the Google account. App Passwords do not exist without it.

1. Use a dedicated sending Gmail (a new one is recommended, e.g. `backcomtrader.noreply@gmail.com`). It is the From
   address.
2. Turn on 2FA: https://myaccount.google.com/signinoptions/two-step-verification (Security → 2-Step Verification → Get
   started; Authenticator app or phone).
3. Open https://myaccount.google.com/apppasswords → App name `BackComTrader server` → **Create**.
4. Google shows 16 letters such as `abcd efgh ijkl mnop`, **once**. Spaces do not matter (the server strips them). This
   is not your normal Gmail password.
5. Notes:
   - Changing the Google account password revokes every App Password → create a new one and paste it again.
   - "The setting you are looking for is not available": 2FA is off, or a Workspace admin has not allowed it, or Advanced
     Protection is on.
   - A normal Gmail account sends to about 500 recipients/day: fine for transactional mail, not for bulk.

**Variables:** `SMTP_USER` (the Gmail address), `SMTP_APP_PASSWORD` (SECRET). Keep the defaults
`SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `MAIL_FROM_NAME=BackComTrader`. Set `ADMIN_EMAILS` too (lead recipients,
admin role).

**Paste:** setup.mjs → `SMTP_USER`, then `SMTP_APP_PASSWORD` (masked, checked to be 16 letters).

**Cost:** free.

**Verify:**

```bash
curl -s http://127.0.0.1:4700/api/health                                         # mail: "configured"
sudo /opt/node24/bin/node /var/www/backcomtrader/api/mail/test.mjs you@gmail.com     # a test mail arrives
```

`535 Username and Password not accepted`: the normal password was pasted, or the App Password was revoked. Timeout: the
VPS host blocks outbound 465 → ask the provider to open SMTP (or try `SMTP_PORT=587`).

**Pacing of bulk mail (so Gmail never blocks the account):** automations and campaigns go out one message at a time,
08:00–21:00 ICT only, 60–180 s random gap, at most 30/hour, and at most 1 mail per customer per 48 h and 3 per week.
The daily cap warms up from 100 (+25 per clean sending day) to `MAIL_DAILY_LIMIT` minus the transactional reserve.
A throttling answer (421/450/451/452/454, 5.4.5, rate/quota) or a bounce spike pauses bulk sending 6 h, then 12 h, then
24 h and alerts the owner (Telegram + mail); transactional mail keeps going, slowly. Optional variables (also editable in
Admin → Email Campaigns → pacing settings): `MAIL_DAILY_LIMIT=300` (total/day incl. transactional),
`MAIL_TRANSACTIONAL_RESERVE=100`, `MAIL_HOURLY_CAP=30`, `MAIL_WARMUP_START=100`, `MAIL_WARMUP_STEP=25`.

**When volume grows: switch to a transactional provider (environment only, no code change).** Create an account, verify
backcomtrader.vn (the SPF/DKIM/DMARC records they give you), then set in `/etc/backcomtrader/api.env` and restart the API:

| Provider | `SMTP_HOST` | `SMTP_PORT` | `SMTP_USER` | `SMTP_APP_PASSWORD` |
|---|---|---|---|---|
| Brevo | `smtp-relay.brevo.com` | `587` | Brevo SMTP login | SMTP key (SECRET) |
| Amazon SES | `email-smtp.<region>.amazonaws.com` | `465` | SMTP username (AKIA…) | SMTP password (SECRET) |
| Resend | `smtp.resend.com` | `465` | `resend` | API key (SECRET) |

Also set `MAIL_FROM=no-reply@backcomtrader.vn` (the verified sender; empty = `SMTP_USER`, right for Gmail) and raise
`MAIL_DAILY_LIMIT` / `MAIL_HOURLY_CAP` to the plan (e.g. 2000 / 300). Port 587 uses STARTTLS; force TLS with
`SMTP_SECURE=true`.

## 3. Cloudflare Turnstile (captcha) [PLANNED]

**Unlocks:** anti-bot captcha for `POST /api/account-check` (account checker, action `account_check`),
`POST /api/reviews` (broker review form) and chart sync group creation. The old site key in
`assets/js/pages/tools-account.js` is not ours and does not work on backcomtrader.vn, so it needs its own key.

**Turnstile does not require moving DNS to Cloudflare.** A free Cloudflare account is enough.

1. Sign up / sign in: https://dash.cloudflare.com/sign-up.
2. Left menu → **Turnstile** (https://dash.cloudflare.com/?to=/:account/turnstile) → **Add widget**.
3. Widget name `BackComTrader`. **Hostname management** → add `backcomtrader.vn` (plus `localhost` for dev; add the
   new domain later).
4. Widget mode **Managed**; Pre-clearance **No** → **Create**.
5. Copy the **Site Key** (public, starts `0x4AAAA...`) and the **Secret Key** (secret).

**Variables:**
- `TURNSTILE_SECRET_KEY` (SECRET) in `/etc/backcomtrader/api.env`. The server posts it to
  `https://challenges.cloudflare.com/turnstile/v0/siteverify`.
- `TURNSTILE_SITE_KEY` (PUBLIC): also in api.env, **and** as a GitHub repository Variable of the same name (Settings →
  Secrets and variables → Actions → Variables) for the front-end build. The site key may be shared with developers.
- Dev: Cloudflare's always-pass test pair: site `1x00000000000000000000AA`, secret `1x0000000000000000000000000000000AA`.

**Paste:** `sudo nano /etc/backcomtrader/api.env` or the `read -rs` command in section 0.

**Cost:** free, unlimited verifications (Free plan: up to 20 widgets, 10 hostnames each).

**Verify the secret** (kept out of shell history):

```bash
read -rs -p 'Turnstile secret: ' S; echo
curl -s https://challenges.cloudflare.com/turnstile/v0/siteverify --data-urlencode "secret=$S" -d response=test; echo; unset S
```

`"error-codes":["invalid-input-response"]` = the secret is valid (the dummy token is rejected, as expected).
`"invalid-input-secret"` = wrong secret. On the site: open the account checker; the widget appears or passes silently,
and `/api/account-check` is not rejected for captcha.

### 3.1 (Optional) Moving wavestore.id.vn DNS to Cloudflare

Not required. Benefits: CDN caching, DDoS protection, hidden VPS IP, free edge TLS. Risk: **wavestore.id.vn also serves
other sites**; changing nameservers affects all of them, and one wrong record takes another site down.

1. Cloudflare → **Add a domain** → `wavestore.id.vn` → **Free** plan → Cloudflare scans the DNS records.
2. Compare every record with the current DNS (A, CNAME, MX, TXT; especially MX/SPF/DKIM if mail is used). `trade` must
   be `A 14.225.255.110`. Start with every record **DNS only** (grey cloud) so behaviour is unchanged.
3. At the `.id.vn` registrar where you bought the domain, replace the nameservers with the two Cloudflare nameservers.
   Wait for **Active** (minutes to 24 h).
4. Only then switch `trade` to **Proxied** (orange cloud) and set **SSL/TLS → Full (strict)** (the VPS already has a
   Let's Encrypt certificate; HTTP-01 renewal still works through the proxy).
5. With the proxy on, nginx sees Cloudflare IPs instead of visitors: nginx needs `set_real_ip_from <Cloudflare ranges>;
   real_ip_header CF-Connecting-IP;` so the `X-Real-IP` sent to the API is the real visitor, otherwise rate limits and
   IP logs break. Ask the developer to do this before turning the orange cloud on.

Verify: `dig +short backcomtrader.vn` (grey → 14.225.255.110; orange → Cloudflare IPs); this site and the other
sites still load.

## 4. Telegram bot [v1: in the code, needs only the token]

**Unlocks:** BackComTrader's own Telegram bot:
- **Customers link Telegram** in /app → Settings → Telegram → "Link Telegram" (opens `t.me/<bot>?start=<code>`; the code
  works once, for 10 minutes). Settings shows the status, notification switches and an "Unlink" button.
- **Commands** (Vietnamese, or English by the customer's locale / `/lang`): `/start`, `/help`, `/balance` (available,
  withdrawing, withdrawn), `/rebates` (7 and 30 days for Exness, XM, Vantage), `/accounts`, `/withdraw` (status only, no
  money actions), `/ref`, `/support`, `/lang`, `/unlink`, plus `/id` (shows the chat id). Inline button menu and rate
  limiting.
- **Notifications to linked customers** (each type can be switched off): rebate credited, withdrawal status, broker
  account and wallet approved/rejected, ticket replies, reward redemption updates, admin announcements.
- **Admin alerts** to `TELEGRAM_ADMIN_CHAT_ID`: new consult lead, new withdrawal request, new UID/account link request,
  new ticket, wallet review waiting, failed background job, failed mail.
- Without a token everything else keeps working: `/api/health` reports `telegram: "not_configured"`, the App's link
  button says the bot is being set up, and the dashboard link prompt stays hidden.

### 4.1 Create the bot with @BotFather (phone or desktop)

1. In Telegram open **@BotFather** (blue check) → **Start**.
2. Send `/newbot`.
   - Display name: `BackComTrader`.
   - Username (must end in `bot`): e.g. `backcomtrader_bot`; if taken, try `backcomtradervn_bot`.
3. BotFather replies with the **token** `123456789:AAH...`. Keep it secret: whoever has it controls the bot. Do not send
   it in a chat; paste it only into the setup command in 4.4.
4. Optional in BotFather: `/setuserpic` (BackComTrader logo). The setup command sets the description and command menu
   (VI + EN) itself.
5. Do not reuse the old site's bot: it is not ours. Always use the new bot above.

### 4.2 The admin alert chat (find the chat id)

Pick one:
- **Your private chat:** send the bot any message (e.g. `/start`).
- **An ops group** (better when several people watch): create "BCT Ops", add the bot, send `/id` in the group.

Find the chat id in any of three ways (no curl needed):
1. Inside the setup command (4.4): when it asks for `TELEGRAM_ADMIN_CHAT_ID`, message the bot first, then press Enter; it
   lists the chats that messaged the bot so you can pick.
2. Once the bot runs: send `/id` to the bot (private chat or group); it answers `Chat ID: -100...`.
3. /admin → **Integrations & Keys** → **Telegram Bot** → **Find a chat id**: the chats that recently messaged the bot,
   with a copy button.

Several chats: comma-separated, e.g. `TELEGRAM_ADMIN_CHAT_ID=123456789,-1001234567890`.

### 4.3 (Optional) Bot as admin of the t.me/backcomtradervn channel

Only needed if the bot should post to the channel later. Channel → **Manage channel → Administrators → Add Admin** →
pick the bot → enable only **Post messages** → Save. The current version does not post to the channel yet.

### 4.4 Run the setup command on the server

SSH to the VPS and run:

```bash
sudo /opt/node24/bin/node /var/www/backcomtrader/api/telegram-setup.mjs
```

It:
1. asks for `TELEGRAM_BOT_TOKEN` (hidden input shown as `*`; Enter keeps the current token on later runs), checks it with
   Telegram (`getMe`) and fills `TELEGRAM_BOT_USERNAME`;
2. generates `TELEGRAM_WEBHOOK_SECRET` (kept on later runs);
3. asks for `TELEGRAM_ADMIN_CHAT_ID` (see 4.2; type `skip` to leave it for later);
4. writes `/etc/backcomtrader/api.env` (mode 600, other keys untouched) and restarts `backcomtrader-api`;
5. registers the webhook `https://backcomtrader.vn/api/telegram/webhook/<secret path>` with the secret header, and sets
   the command menu and bot description (VI + EN).

The token and the secret are **never** printed. Re-run it any time (for example to add a chat id later).

**Variables:** `TELEGRAM_BOT_TOKEN` (SECRET), `TELEGRAM_BOT_USERNAME` (no @), `TELEGRAM_WEBHOOK_SECRET` (SECRET,
generated), `TELEGRAM_ADMIN_CHAT_ID` (one or more ids, comma-separated). Local development only: `TELEGRAM_MODE=polling`
(the API long-polls Telegram, no public webhook needed). **Cost:** free.

### 4.5 Check

1. `curl -s https://backcomtrader.vn/api/health` → `"telegram":"configured"`.
2. /admin → **Integrations & Keys** → **Telegram Bot**: token "Set", bot `@...`, webhook "Set". Click **Send test** → a
   "Tin thử từ BackComTrader" message reaches the admin chat. If the webhook is not set, click **Set webhook**.
3. Sign in to /app with your account → **Settings → Telegram → Link Telegram** → **Open Telegram** → **Start**. The page
   switches to "Connected" by itself. Type `/balance` in the bot.
4. Token leaked: BotFather → `/revoke` → pick the bot → re-run 4.4 with the new token.

---

## 4b. OANDA (chart gold/FX) [v1, optional]

**Unlocks:** `/vi/tools/chart` prices XAUUSD, XAGUSD, FX pairs (EURUSD, GBPUSD, USDJPY, AUDUSD, …) and OANDA CFDs (SPX500,
NAS100, US30, DE30, JP225, WTI, Brent when the account has them) from OANDA v20: the same source as TradingView's default
`OANDA:XAUUSD`, daily bars rolling at 17:00 New York, live prices from one OANDA price stream on the server. The chart's
source badge becomes **"OANDA · trực tiếp"**. The token stays on the server; browsers never see it.

Without a token the chart still works: XAUUSD/XAGUSD take their live price from Swissquote (spot, usually < 0.05% from
OANDA) with Hyperliquid history candles; FX keeps Yahoo/Hyperliquid.

### 4b.1 Get the token (on your own computer)

1. Open an **fxTrade Practice** (demo, free) account at https://www.oanda.com (Sign up → Demo/Practice). A live account
   works too, but demo is enough for price data.
2. Sign in → **My Account** (or **Tools → API**) → **Manage API Access** → **Generate** (personal access token). It is a
   long `xxxxxxxx…-xxxxxxxx…` string. A Practice token works only on Practice, a live token only on live.
3. **Do not** paste the token into chat, e-mail, issues or any repo file (see section 0). Only into the command in 4b.2.

### 4b.2 Run the setup command on the server

SSH to the VPS and run:

```bash
sudo /opt/node24/bin/node /var/www/backcomtrader/api/oanda-setup.mjs
```

It:
1. asks for `OANDA_API_TOKEN` (hidden input shown as `*`; Enter keeps the current token on later runs);
2. asks for the environment: `practice` (default, demo account) or `live`;
3. finds the account id (`GET /v3/accounts`; asks which one when the token sees several, showing the last 4 characters);
4. test-prices XAU_USD and prints one line `ok: account …1234 (practice), XAU_USD bid/ask …/…`;
5. writes `OANDA_API_TOKEN`, `OANDA_ACCOUNT_ID`, `OANDA_ENV` to `/etc/backcomtrader/api.env` (mode 600, other keys
   untouched) and restarts `backcomtrader-api`.

The token is **never** printed. `--help` lists the options (`--env=practice|live`, `--no-restart`, `--file=…`).

**Variables:** `OANDA_API_TOKEN` (SECRET), `OANDA_ACCOUNT_ID` (filled in), `OANDA_ENV` (`practice` | `live`). Optional:
`OANDA_PRICE=BA` (default `M` = bid/ask mid). **Cost:** free.

### 4b.3 Check

1. `curl -s https://backcomtrader.vn/api/health` → `"oanda":"configured"`.
2. `curl -s https://backcomtrader.vn/api/market/sources` → `"on":true` and the ids (FX:XAUUSD, FX:EURUSD, …) within
   about a minute of the restart.
3. Open /vi/tools/chart → XAUUSD: the source badge reads **OANDA · trực tiếp**; compare with `OANDA:XAUUSD` on TradingView.
4. Token leaked: oanda.com → Manage API Access → **Revoke** → generate a new one → re-run 4b.2.
5. Remove: delete the three `OANDA_*` lines from `/etc/backcomtrader/api.env` and `sudo systemctl restart backcomtrader-api`;
   the chart falls back to Swissquote/Hyperliquid/Yahoo by itself.

**Terms:** OANDA's API terms cover the account holder's own use. Showing OANDA prices to site visitors may need OANDA's
permission; that is the owner's decision (see docs/DECISIONS.md).

---

## 4c. Claude API — AI macro summary [optional]

**Unlocks:** an AI-written headline + summary on the "Macro outlook" card (Analysis → Macro, and the macro line in Signal),
labelled **"Tóm tắt do AI viết từ dữ liệu"**. The model only rewrites those two parts from the rule engine's numbers (plus at
most 8 recent headlines from our own feed); "why", "wrong if", sectors and the change log always stay rule-based. The server
validates every answer (length, Vietnamese diacritics, the verdict label, **no number that is not in the facts given**) and
falls back to the rule text on any failure. **Everything works without a key**, just without the AI paragraph.

1. Sign in at https://console.anthropic.com → **Settings → Billing**: add credit (e.g. 10–20 USD) → **Settings → API keys →
   Create key** (`sk-ant-…`). Never paste it into chat, e-mail or the repo (section 0).
2. On the VPS: `sudo /opt/node24/bin/node /var/www/backcomtrader/api/ai-setup.mjs` — asks for the key (hidden), the model
   (Enter = `claude-sonnet-5-5`) and a monthly cap (Enter = 10 USD), checks the key with a free call, writes the three
   variables to `/etc/backcomtrader/api.env` (mode 600) and restarts the API.
3. The next run (08:00, 15:30 ICT or after a major US release) carries the AI text; `/data/analysis/outlook/index.json`
   then shows `"ai":{"model":…,"ok":6,…}`.

**Cost:** ≤ 1 call per asset per run (≈ 450 calls/month, ≈ 3,000 input + 800 output tokens each) ≈ **6–7 USD/month** on
Sonnet 5.5; real spend is tracked from the API's token counts and calls stop for the month at `OUTLOOK_AI_BUDGET_USD`.
**Off:** `OUTLOOK_AI=off` (or remove `ANTHROPIC_API_KEY`) and restart.

## 4d. CoinMarketCap API — Fear & Greed index [optional]

**What for:** the "Fear & Greed Index" tool (/en/tools/fear-greed-index, the in-app tool, the Fear/Greed cell in Signal) shows
CoinMarketCap's **CMC Crypto Fear and Greed Index**, the same index Binance shows, polled from CMC's official API about every
15 min. **It works without a key** (CMC's keyless public API, same numbers); a key only gives us our own rate limit instead
of the shared per-IP pool. Details and the Binance match: docs/research/fear-greed/README.md.

1. Free sign-up at https://pro.coinmarketcap.com/signup (**Basic** plan, no card) → Dashboard → **API Key → Copy**. Do
   **not** paste the key into chat, e-mail or a repo file (section 0).
2. SSH to the VPS and run:

```bash
sudo /opt/node24/bin/node /var/www/backcomtrader/api/cmc-setup.mjs
```

   It asks for the key (hidden, shows `*`), checks it with `GET /v1/key/info` (plan + credits used) and one index request (1 credit),
   prints `ok: key …abcd, plan 10000 credits/month …, Fear & Greed now N`, writes `CMC_API_KEY` to
   `/etc/backcomtrader/api.env` (mode 600) and restarts `backcomtrader-api`.
3. Check after ≤ 15 min: `curl -s https://backcomtrader.vn/data/sentiment/fear-greed.json | head -c 200` → `"api":"key"`.

**Cost:** free. Each new reading = 1 credit (≤ 4 per hour ≈ 2,900/month) + the 1-year history every 6 h (1 credit ≈
120/month) ≈ 3,000 of 10,000 credits. A rejected or exhausted key falls back to the keyless API automatically.
**Disable / leaked key:** remove `CMC_API_KEY` from `/etc/backcomtrader/api.env` and `sudo systemctl restart
backcomtrader-api`; if leaked, create a new key in the Dashboard and run the command again.

## 4e. Deploy API — AI assistant Lisa [optional]

Customer-care assistant (docs/ai-assistant.md). Key from the Deploy account (docs.deploy.com), model `deepseek-ai/deepseek-v4.1-flash-1214`.
Put `DEPLOY_API_KEY=<key>` in `/etc/backcomtrader/api.env` (mode 600) and `sudo systemctl restart backcomtrader-api`. Without a key the
assistant is not shown. Budget, billing multiplier (default ×2), per-page on/off: Admin → Trợ Lý AI → Cài đặt. Off for good: `AI_CHAT=off`.

## 5. Forex broker IB / partner portals [PLANNED]

**Unlocks:** reconciling IB commission per client account to credit rebates (source `api_batch` or `file_import`).
`src/data/brokers.json` has 10 forex brokers. Today **only Exness publishes a Partnership API**; the others are exported
from the IB portal and imported in **/admin → Affiliate Import**.

### 5.1 Brokers

| Broker | Partner/IB portal (login) | API | Report to export |
|---|---|---|---|
| Exness | https://my.exness.com → Partnership (partner Personal Area) | **Yes**: Partnership API (docs in the partner area / exness-api) | Partnership → Reports → Clients report (per account, date range) |
| XM | XM partner area (www.xm.com → Partners → Login) | Not public | Reports → commission/trading per MT account |
| Vantage | Vantage IB portal (www.vantagemarkets.com → Partners → IB Portal) | Not public | IB report → Commission / Rebate report |
| HFM | myHF (www.hfm.com → Partners → Login) | Not public | Partner reports → Commissions by account |
| EC Markets | Client/IB portal (www.ecmarkets.sc → Login) | Not public | IB commission report |
| IC Markets | Secure Client Area → IB (www.icmarkets.com → Login) | Not public | IB → Reports → Commission / Client trading |
| VT Markets | IB portal (www.vtmarkets.com → Partners) | Not public | IB → Rebate/Commission report |
| Ultima Markets | IB portal (www.ultimamarkets.com → Partners) | Not public | IB → Commission report |
| Tickmill | IB Room (www.tickmill.com → Partners → Login) | Not public | IB Room → Reports → Commission |
| TMGM | IB portal (www.tmgm.com → Partners) | Not public | IB → Commission report |

Portal menus change; if they differ, look for "Reports" with account number, volume (lots) and commission columns. If a
broker's partner manager grants API access, send the broker name to the developer for an adapter; the variables will
follow `<BROKER>_PARTNER_API_KEY` / `_SECRET`.

### 5.2 Exness Partnership API

Official docs: https://www.exness-api.com/ (notes: docs/research/exness-api/README.md). Nothing runs until step 3.

1. Partner Personal Area → **Key Management** → **New API key**: name `backcomtrader`; Trading: none (disabled);
   **Partnership: Read-only** (`partnership.all:read`, never Full access); Transfers: **none**; expiry: the **longest**
   option (note the date); allowed IP: `14.225.255.110`; public key: **Generate for me**. Save the **API key id**
   (`exnsk-…`) and the **private key** (128 hex characters, shown/downloadable once), and copy the **API host** from the
   DNS widget. Never paste them into chat, mail or the repo.
2. (Downloaded file only) `scp -i ~/.ssh/backcomtrader_deploy <file> root@14.225.255.110:/root/exness.key`.
3. On the VPS: `sudo /opt/node24/bin/node /var/www/backcomtrader/api/exness-setup.mjs` (hidden prompts: key id, private
   key as hex / PEM / file path, host, expiry). A read-only test prints `ok: N clients, last reward date …`, then
   `EXNESS_PARTNER_API_KEY`, `_SECRET`, `_BASE`, `EXNESS_PARTNER_KEY_EXPIRES` go to `/etc/backcomtrader/api.env`
   (mode 600) and the API restarts. Then `shred -u /root/exness.key`.
4. /admin → Integrations & Keys → Exness card: **Test connection**, **Dry run**, compare with the partner area, then (root)
   switch dry run off. Daily after 09:00 ICT the previous UTC day is credited (catch-up up to 7 days, 2-day look-back),
   with the same idempotency key as file imports (`aff:{exchange}:{account}:{from}:{to}`), so nothing is credited twice.
   Auto-approve (default off) and auto-detection (default on: verified users' e-mails checked with `POST /affiliation`,
   a match creates a pending link) are toggles in the same card. The API exposes no client e-mail and no per-client
   sub-ID, so personal sign-up links and automatic invitation e-mails are not possible.

**Variables:** `EXNESS_PARTNER_API_KEY`, `EXNESS_PARTNER_API_SECRET` (SECRET), `EXNESS_PARTNER_API_BASE`,
`EXNESS_PARTNER_KEY_EXPIRES`, optional `EXNESS_PARTNER_CODES` (default `bc1000,doitacsan`). **Cost:** free.
**Revoke:** delete the key in Key Management, remove the `EXNESS_PARTNER_*` lines, restart the API (file import remains).

### 5.3 Import file format (Affiliate Import)

Admin Affiliate Import: pick the **broker/exchange** and **Import Time From / To** in the form,
upload **.xlsx, .xls or .csv, max 10 MB**, Preview, then Import (confirmed with a 6-digit e-mail code; root admins only).
One row = one account/UID for that period. A period that overlaps one already imported for the same UID is reported as
"Duplicate Period".

| Column (row-1 header) | Required | Meaning |
|---|---|---|
| `uid` | yes | Forex: MT4/MT5 account number (Exness may use the client UID). Crypto: the client's exchange UID. |
| `trading_volume` | yes | Forex: lots. Crypto: USD(T) volume. |
| `fee_profit` | yes | The IB/affiliate commission you earned for that row, USD. |
| `acc_fee` | no | Total trading fees the client paid (if the report has it). |
| `cashback` | no | Client rebate amount, if you want to override the system formula. |
| `currency` | no | Default `USD`. |

Rules: UTF-8 CSV, dot decimal separator, no thousands separators, no totals row. Remove other columns (names, e-mails)
if not needed. Example:

```csv
uid,trading_volume,fee_profit
51234567,15.30,76.50
51234568,2.10,10.50
```

### 5.4 XM: postback + report mailbox (XM has no public API)

**Facts:** XM publishes no API documentation. Its partner help centre says API and Webhook integration are available:
ask your **Partner Relations Manager**. XM e-mails you whenever a client opens an account through your link. Details and
sources: docs/research/broker-apis/XM-VANTAGE.md.

**Report to import (today):** Partners Platform (partners.xm.com) → **Reports** → **Lot Rebate Statistics** → time
frame → **RUN REPORT** → export (Excel/CSV). Per trade: Reports → **Trader Transactions**. Clients: Reports → **Trader
List**.

**Step 1 — message your XM Partner Relations Manager** (ready-to-send text in English and Vietnamese: see the Vietnamese
§5.4 above).

**Step 2 — run the setup on the server:**

```bash
sudo /opt/node24/bin/node /var/www/backcomtrader/api/xm-setup.mjs            # --dry-run: test, write nothing
sudo cat /etc/backcomtrader/xm-postback-url.txt                               # webhook URL to give XM
```

It generates `XM_POSTBACK_TOKEN` (never printed), asks for `XM_SUBID_PARAM` (from XM's answer; blank if unknown) and
the report mailbox (§5.6). Give the URL in `xm-postback-url.txt` to XM only. `--rotate` replaces the token.

**Once on:** a client registers at XM through the link → XM calls the webhook → the site finds the user by personal
sub-ID (= their referral code) or verified e-mail → creates the XM link **pending** with a **"Đã xác minh"** badge and
notifies the user + admins. Auto-approve: Admin → Affiliate Import → "Auto-approve XM accounts recognised by postback"
(default OFF). XM clients without a website account are listed on the same page to invite. Postbacks never credit money.

**Variables:** `XM_POSTBACK_TOKEN` (SECRET, generated), `XM_SUBID_PARAM`, optional `XM_POSTBACK_ACCOUNT_FIELD`. **Cost:** free.

### 5.5 Vantage: IB Portal (no API) + Cellxpert postback + report mailbox

**Facts:** Vantage's IB Portal (your program: IB **32360186**, code **backcomtrader**) has no published API or postback.
Vantage **CPA / Hybrid** partners use **Cellxpert**: S2S postbacks on registration / first deposit carrying the `afp`
sub-ID, and a reporting API when the manager enables it.

**Report to import (today):** IB Portal → **Rebate Report** → account number(s) + dates → **Apply** → export. Clients:
**IB Accounts** / **IB Report**.

**Step 1 — message your Vantage IB manager** (partnerships@vantagemarkets.com; text in English and Vietnamese in the
Vietnamese §5.5 above).

**Step 2 — run** `sudo /opt/node24/bin/node /var/www/backcomtrader/api/vantage-setup.mjs`, then
`sudo cat /etc/backcomtrader/vantage-postback-url.txt`. For Cellxpert answer `afp` for the sub-ID parameter and give
Vantage `<URL>?event=registration&afp=[afp]&trader_id=[TraderID]&email=[Email]&country=[IsoCountry]` (use the exact
macro names Vantage's Cellxpert lists; GET or POST, field names are matched loosely). Each user then gets a personal link
`…&afp=<referral code>` (`GET /api/user/partner/links`).

**Variables:** `VANTAGE_POSTBACK_TOKEN` (SECRET, generated), `VANTAGE_SUBID_PARAM` (Cellxpert: `afp`), optional
`VANTAGE_POSTBACK_ACCOUNT_FIELD`. **Cost:** free.

### 5.6 Report mailbox (XM + Vantage): reports by e-mail, you confirm

Use a **separate Gmail** only for reports. (1) Turn on 2-Step Verification → App passwords → create one. (2) Run
`xm-setup.mjs` or `vantage-setup.mjs` once, answer "y" to part 2, enter the address and paste the app password (hidden);
the IMAP login is tested before anything is written. (3) Forward the brokers' report mails, or mail the exported file,
with **[XM]** or **[Vantage]** and the **period** (`2026-12-01 2026-12-07`) in the subject; give the address to the broker
if they agree to send daily reports. (4) Every 15 min the server reads new mail (only from you, the admins and the XM /
Vantage domains, plus `REPORT_INBOX_ALLOWED_FROM`; spoofed mail is dropped), previews in **dry-run** and notifies you
(Telegram + e-mail). (5) Admin → Affiliate Import → "Review & import" → 6-digit e-mailed code → **Import & credit**: the
same rules as a manual import (root admin, code bound to file + period + amount, never twice for the same period).

**Variables:** `REPORT_INBOX_USER`, `REPORT_INBOX_APP_PASSWORD` (SECRET), `REPORT_INBOX_HOST` (default
`imap.gmail.com`), optional `REPORT_INBOX_ALLOWED_FROM`, `REPORT_INBOX_FOLDER`. **Cost:** free.

## 6. Crypto exchange affiliate / broker programs [PLANNED]

**Unlocks:** automatic sync of the UIDs that signed up through your links and their commissions per period, for rebate
approval (admin crypto payouts, Monday close). Exchanges without an API use the section 5.3 file import.

**Mandatory rules for every key:**
- Create it on the **main affiliate account** (the one that earns the commission).
- **Read** permission only. **No** Trade, Transfer, Withdraw, Margin, Earn...
- **IP-restrict** to `14.225.255.110`.
- One key per exchange, used only by this server. Label it `backcomtrader-readonly`.
- Without Withdraw permission a leaked key cannot move funds; still delete and recreate it at once.

| Exchange | Program | Create the key at | Permission | Documented endpoints | Variables |
|---|---|---|---|---|---|
| OKX | https://www.okx.com/affiliate | okx.com → avatar → **API** → Create V5 API key | Read + IP + passphrase | `/api/v5/affiliate/invitee/detail` (affiliate accounts only) | `OKX_AFF_API_KEY`, `OKX_AFF_API_SECRET`, `OKX_AFF_API_PASSPHRASE` |
| Bybit | https://www.bybit.com/en/affiliates | https://www.bybit.com/app/user/api-management → Create New Key → System-generated | **Only** "Affiliate" (Bybit requires no other permission) + IP | `GET /v5/user/aff-customer-info` | `BYBIT_AFF_API_KEY`, `BYBIT_AFF_API_SECRET` |
| Binance | https://www.binance.com/en/activity/affiliate | https://www.binance.com/en/my/settings/api-management → Create API → System generated | "Enable Reading" only + IP | `/sapi/v1/apiReferral/*` only for **Binance Link** partners (https://www.binance.com/en/link). Normal affiliates: export the affiliate dashboard and leave these empty | `BINANCE_AFF_API_KEY`, `BINANCE_AFF_API_SECRET` |
| Bitget | https://partner.bitget.com | https://www.bitget.com/account/newapi → Create API → System-generated | Read-only + IP + passphrase | `POST /api/v2/broker/customer-list` and the Affiliate endpoints (customer trade volume, commissions) | `BITGET_AFF_API_KEY`, `BITGET_AFF_API_SECRET`, `BITGET_AFF_API_PASSPHRASE` |
| BingX | https://bingx.com/en/partner | https://bingx.com/en/account/api → Create API | Read only + IP | `/openApi/agent/*` (ask the BingX affiliate manager to enable agent API access) | `BINGX_AFF_API_KEY`, `BINGX_AFF_API_SECRET` |
| MEXC | https://www.mexc.com/affiliate | https://www.mexc.com/user/openapi → Create | View only (SPOT_ACCOUNT_READ) + IP | `GET /api/v3/rebate/affiliate/commission` | `MEXC_AFF_API_KEY`, `MEXC_AFF_API_SECRET` |
| Gate | https://www.gate.com/affiliate | https://www.gate.com/myaccount/api_key_manage → Create API Key | Read only + IP | `/rebate/partner/*`, `/rebate/user/sub_relation` | `GATE_AFF_API_KEY`, `GATE_AFF_API_SECRET` |
| KuCoin | https://www.kucoin.com/affiliate | https://www.kucoin.com/account/api → Create API | "General" only + IP + passphrase | `GET /api/v2/affiliate/queryInvitees`, `/queryMyCommission` (KuCoin lists some affiliate endpoints as abandoned; the developer re-checks when writing the adapter) | `KUCOIN_AFF_API_KEY`, `KUCOIN_AFF_API_SECRET`, `KUCOIN_AFF_API_PASSPHRASE` |
| Bitunix | https://www.bitunix.com/affiliate | — | — | No public affiliate API (2026-12) → file export | (none) |

Exchange UIs change often; if a menu differs, look for "API Management". Some affiliate endpoints return data only once
the account is an approved affiliate/agent; on a permission error ask the exchange's affiliate manager.

**Paste:** section 0, step 3 (include the passphrase for OKX, Bitget, KuCoin). **Cost:** free.

**Verify:** on the exchange's API page the key shows exactly one Read permission (Bybit: Affiliate) and IP
`14.225.255.110`. Once adapters ship, /admin → Integrations shows the connection state and UID counts matching the
exchange's affiliate dashboard.

## 7. Payout method for withdrawals [PLANNED]

**Unlocks:** paying out client withdrawal requests (USDT over TRC20/BEP20... or internal transfer to a connected
exchange UID).

**Never** put a hot-wallet private key, seed phrase or keystore on the server, in `api.env`, in the repo, or send it to
anyone. The web server is the most exposed machine; one vulnerability (a library, a config mistake, an SSH password)
drains the whole wallet, and on-chain transfers cannot be reversed.

### 7.1 Recommended: manual payouts (`PAYOUT_MODE=manual`, default)

1. The client requests a withdrawal → an admin reviews it in /admin (audit, whitelist address with approved video,
   limits).
2. A root admin approves (e-mail code confirmation).
3. The owner sends the funds from their own wallet/exchange (exchange app with 2FA, or a hardware wallet).
4. Back in /admin, mark it completed with the txid or internal-transfer id → the client gets the withdrawal-status
   e-mail.

Pro: no key that can move money lives on the server. Con: manual work per payout. Right for the first phase.

### 7.2 Optional later: exchange sub-account with withdraw-to-whitelist only (`PAYOUT_MODE=exchange`)

1. On one exchange (OKX, Binance, Bybit or Bitget) create a **dedicated sub-account** for payouts; fund it with only a
   few days of payouts.
2. Turn on the **withdrawal whitelist / address book** (withdrawals only to saved addresses; new addresses need a delay
   and 2FA).
3. Create an API key on that sub-account: **Withdraw** only, **no** Trade/Transfer, **IP-restricted** to `14.225.255.110`.
   (Some exchanges allow API withdrawals only from the main account or require whitelisting addresses manually in the
   app; check when enabling.)
4. The server checks caps before every automatic payout: `PAYOUT_MAX_PER_REQUEST_USD` (default 200),
   `PAYOUT_MAX_PER_DAY_USD` (default 1000). Above the caps → manual approval.

Residual risks: a leaked key plus an attacker address already on the whitelist (for example a fraudulent client's own
address) loses up to the sub-account balance; a logic bug double-paying; the exchange freezing the API or changing rules.
Hence: small balance, low caps, audit log, a Telegram message per payout, weekly reconciliation.

**Variables:** `PAYOUT_MODE` (`manual` | `exchange`), `PAYOUT_EXCHANGE`, `PAYOUT_API_KEY`, `PAYOUT_API_SECRET`,
`PAYOUT_API_PASSPHRASE`, `PAYOUT_MAX_PER_REQUEST_USD`, `PAYOUT_MAX_PER_DAY_USD`.

**Cost:** network / exchange withdrawal fees (same-exchange internal transfers are usually free).
**Verify:** send a small payout (e.g. 1 USDT) to your own whitelisted address; try an address outside the whitelist → the
exchange must refuse it.

## 8. GA4 and Meta Pixel (optional) [BUILD]

**GA4:**
1. https://analytics.google.com/ → **Admin** (gear) → **Create → Property** → `BackComTrader`, Vietnam time zone, USD →
   Business details → Create.
2. **Data streams → Add stream → Web** → URL `https://backcomtrader.vn`, name `BackComTrader web` → Create.
3. Copy the **Measurement ID** `G-XXXXXXXXXX`.

**Meta Pixel:**
1. https://business.facebook.com/events_manager → **Connect data sources → Web** → name `BackComTrader` → Create →
   (website `https://backcomtrader.vn`) → install manually.
2. Copy the **Pixel ID** (15–16 digits).

**Variables:** `GA4_MEASUREMENT_ID`, `META_PIXEL_ID`. These are **public**: GitHub → repo → Settings → Secrets and
variables → Actions → **Variables** tab → New repository variable. Nothing goes on the server.

Current state: GA4 is not wired into the pages; the old pixel (not ours) was removed from
`assets/js/core.js`; the Meta Pixel loads only when the page carries `<meta name="bc-meta-pixel" content="<ID>">` and the visitor gave "marketing" consent. The build adds that meta tag when
`META_PIXEL_ID` is set (GA4 `GA4_MEASUREMENT_ID` still needs wiring). Both run only after the visitor consents in the cookie bar.

**Cost:** free.
**Verify:** GA4 → Reports → **Realtime** (open the site, accept analytics); Meta: the **Meta Pixel Helper** Chrome
extension or Events Manager → **Test events** (accept marketing first).

## 9. GitHub Actions secret `VPS_SSH_KEY`

**Unlocks:** `.github/workflows/deploy.yml` builds and deploys the site to the VPS on every push to `main`. Without the
secret the build still runs and the deploy job is skipped ("VPS_SSH_KEY secret is not set yet").

1. On your computer create an ed25519 key **without a passphrase** (CI cannot type one):

   ```bash
   ssh-keygen -t ed25519 -C "github-deploy-backcomtrader" -f ~/.ssh/backcomtrader_deploy -N ""
   ```

2. Install the **public key** for the `deploy` user on the VPS:

   ```bash
   ssh root@14.225.255.110 'h=$(getent passwd deploy | cut -d: -f6); mkdir -p $h/.ssh && cat >> $h/.ssh/authorized_keys && chown -R deploy:deploy $h/.ssh && chmod 700 $h/.ssh && chmod 600 $h/.ssh/authorized_keys' < ~/.ssh/backcomtrader_deploy.pub
   ```

3. `deploy` needs a login shell (`/bin/bash`, not `/usr/sbin/nologin`) and passwordless sudo for exactly two commands, in
   `/etc/sudoers.d/deploy` (edit with `visudo -f`):

   ```
   deploy ALL=(root) NOPASSWD: /usr/sbin/nginx -t, /usr/bin/systemctl reload nginx
   ```

4. GitHub → repo → **Settings → Secrets and variables → Actions → Secrets → New repository secret**: Name `VPS_SSH_KEY`,
   Secret = the **whole** content of `~/.ssh/backcomtrader_deploy` (the private key) including the
   `-----BEGIN OPENSSH PRIVATE KEY-----` and `-----END OPENSSH PRIVATE KEY-----` lines.
5. Optional, Variables tab: `VPS_HOST` (default `14.225.255.110`), `SITE_URL` (default `https://backcomtrader.vn`).
6. Delete the local private key if you no longer need it (or keep it in a password manager).

**Cost:** free (private repos get 2,000 Actions minutes/month).
**Verify:** Actions → **Build & Deploy → Run workflow**; "SSH setup" prints `ssh-ok as deploy`, "Smoke test" shows 200
for every page.

**Troubleshooting:**

| Message | Cause | Fix |
|---|---|---|
| `VPS_SSH_KEY secret is not set yet — deploy skipped` | No secret, or it was created as a Variable / in another environment | Create it under **Secrets**, name exactly `VPS_SSH_KEY` |
| `VPS_SSH_KEY is not a valid private key` | The `.pub` file was pasted, BEGIN/END lines missing, or the key has a passphrase | Paste the whole private key file; create a new key with `-N ""` |
| Fingerprint differs from `SHA256:Hu7d7OJ3...ZWI` | A different key than the one installed on the VPS | Install the new public key (step 2) or paste the original key |
| `Permission denied (publickey)` | Public key not in `deploy`'s `authorized_keys`; wrong permissions (`.ssh` 700, file 600, owner `deploy`) | Redo step 2; watch `sudo tail -f /var/log/auth.log` while re-running |
| `This account is currently not available` | `deploy` has a nologin shell | `sudo usermod -s /bin/bash deploy` |
| `Host key verification failed` | The VPS host key changed (OS reinstall) | Run `ssh-keyscan -t ed25519 14.225.255.110` and update `KNOWN_HOST` in the workflow (only after confirming it is your machine) |
| `sudo: a password is required` | The sudoers line from step 3 is missing | Add it with `visudo -f /etc/sudoers.d/deploy` |
| `Connection timed out` | Firewall/SSH port changed, VPS down | Check `ufw status`, port 22, the VPS provider |
| Smoke test fails, then automatic rollback | The new release lacks a page or nginx failed | Read the Smoke test log; the site is already back on the previous release |

## Chart hub notifications (Web Push for "Khác → Bật thông báo") [DONE — no key needed]

**VI:** Mở khoá thông báo đẩy của thanh tab trên `/tools/chart` (tín hiệu, giá, chỉ báo, thanh lý, cá mập, sự kiện) khi
đã đóng trang. Hôm nay trình duyệt đã lưu lựa chọn trên máy (`bc_hub_notif_v1`); nút Lưu báo "máy chủ thông báo đẩy
chưa được bật" cho tới khi có khoá và backend.

**EN:** Unlocks the chart hub's push notifications on `/tools/chart` (signals, price, indicators, liquidations,
whales, events) while the page is closed. Today the browser keeps the choices on the device (`bc_hub_notif_v1`); Save
reports "the push server is not enabled yet" until the keys and the backend exist.

- **Nothing to do (2026-12-03):** the API generates its own VAPID key pair on first start and keeps it in its database
  (table `hub_kv`, key `vapid`). Back up the database as usual: a new key pair would make every browser subscribe again.
- **Optional override variables:** `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (base64url raw P-256), `VAPID_SUBJECT`
  (default `https://backcomtrader.vn`); one key pair serves the chart alerts (`src/api/chart.md` §1) and the hub (`src/api/hub.md` §1).
  `HUB_ALERTS=off` stops the alert engine; `HUB_ALERTS_INTERVAL_MS` (default 30000); `HUB_DATA_DIR` (default
  `/var/lib/backcomtrader/data`) is where it reads the liquidation / whale / GEX files.
- **Only if you want your own pair:** on any machine with Node, run `npx web-push generate-vapid-keys` and copy
  the two lines. `VAPID_SUBJECT` is `mailto:<the owner's support address>` or `https://backcomtrader.vn`.
- **Paste safely:** run `node server/setup.mjs` on the VPS (or edit `/etc/backcomtrader/api.env` with `sudo`), never in
  git. The public key is not secret (the browser receives it); the private key is.
- **Code:** `server/integrations/hub-push.mjs`, `server/lib/hub-alerts.mjs`, `server/lib/webpush.mjs`, routes
  `server/routes/hub.mjs`, service worker `public/sw-hub.js` (see `src/api/hub.md` §1).
- **Verify:** `GET /api/hub/push/vapid` returns the public key; in the chart page, Khác → Bật thông báo → tick a symbol →
  Lưu shows "Đã lưu. Thông báo đã bật." and the row turns into "Thông báo".
- **Cost:** free (browser push services do not charge).

## Chart hub feedback and device sync ("Khác → Cài đặt") [PLANNED]

**VI:** "Báo lỗi / Góp ý" trên `/tools/chart` gửi phản hồi về nhóm vận hành. Hôm nay chưa có máy chủ: trình duyệt sao
chép nội dung và mở Telegram https://t.me/backcomtradervn để người dùng dán vào. "Sync thiết bị" đã chạy không cần máy
chủ bằng mã cài đặt (sao chép trên máy này, dán ở máy kia); nhóm đồng bộ tự động là phần backend làm sau, không cần khoá.

**EN:** "Report a bug / feedback" on `/tools/chart` sends feedback to the ops team. Until the route exists the browser
copies the message and opens https://t.me/backcomtradervn so the user can paste it. "Sync devices" already works
without a server through a settings code (copy here, paste there); automatic sync groups are later backend work and need
no key.

- **Variables:** `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_CHAT_ID` (the same bot and ops chat as §4 Telegram bot; nothing new
  to create).
- **How to get them:** follow §4.1 (BotFather token) and the ops-group chat id step of §4.
- **Paste safely:** `node server/setup.mjs` on the VPS (or `sudo` edit `/etc/backcomtrader/api.env`), never in git.
- **Code waiting for them:** `server/integrations/hub-report.mjs` (stub; `normalizeReport()` + `relayText()` are ready, a
  `POST /api/hub/report` route with a rate limit still has to be added). Sync: `server/integrations/hub-sync.mjs` (needs a
  route and a table, no key). Contract: `src/api/hub.md` "Khác: Wiki, settings, device sync, feedback, notify module".
- **Verify:** Khác → Cài đặt → Báo lỗi / Góp ý → write 10+ characters → Gửi shows "Đã gửi. Cảm ơn bạn!" and the message
  arrives in the ops chat.
- **Cost:** free.

## Chart hub Training/Quant feed (FX, gold, indices intraday) [DONE — no key needed]

**VI:** Training và Quant đã có Forex, vàng/bạc/dầu (hợp đồng tương lai COMEX/NYMEX kỳ hạn gần), chỉ số, cổ phiếu VN và Mỹ
qua máy chủ của chúng ta (`/api/hub/replay/*`, nguồn công khai Yahoo Finance + VNDirect, không cần khoá). Nến 5 phút có
từ ngày máy chủ bắt đầu lưu (2026-12-03) và dài thêm mỗi ngày; nến 1 giờ ~2 năm, nến ngày nhiều năm. Chỉ khi muốn có
nến 5 phút **nhiều năm về trước** hoặc vàng **giao ngay** (không phải hợp đồng tương lai) mới cần nguồn có bản quyền.

**EN:** Training and Quant now have forex, gold/silver/oil (front-month COMEX/NYMEX futures), indices, VN and US stocks
through our own server (`/api/hub/replay/*`, public Yahoo Finance + VNDirect sources, no key). 5-minute bars start when
our server began storing them (2026-12-03) and grow every day; 1-hour bars cover ~2 years, daily bars many years. A
licensed feed is only needed for **years** of 5-minute history or **spot** gold instead of futures.

- **Variables:** none. Optional: `HUB_REPLAY_DIR` (default `/var/lib/backcomtrader/replay`), `HUB_DATA=off` stops every
  hub data job.
- **Optional later (deep 5m history / spot):** OANDA v20 (`OANDA_API_TOKEN` + `OANDA_ENV`) or Twelve Data
  (`TWELVEDATA_API_KEY`) with redistribution rights; the stub `server/integrations/hub-replay-feed.mjs` lists them. Not
  wired: the free path above is live.
- **Verify:** `curl https://backcomtrader.vn/api/hub/replay/bars?sym=EURUSD&tf=5m&limit=10` returns 10 rows; Training's
  symbol list shows Forex / Indices / VN / US groups.
- **Cost:** free.

## Chart hub Analysis / News / Real-estate data [DONE — no key needed]

**VI:** Các tab Phân tích, News và Khác → BĐS trên `/tools/chart` hôm nay chạy bằng dữ liệu công khai không cần khoá
(crypto: DefiLlama + CoinGecko; tin: MarketWatch RSS, GitHub; dự đoán: Polymarket; lịch vĩ mô: lịch kinh tế của chúng
tôi; vĩ mô: World Bank, Fear & Greed). Cổ phiếu Việt Nam (báo cáo tài chính, giá trong phiên) và giá rao bất động sản
cần nguồn dữ liệu có giấy phép; khi chưa có, trang hiện thông báo trung thực thay vì số liệu. Cổ phiếu Mỹ chỉ cần khai
báo một User-Agent cho SEC (miễn phí).

**EN:** The Analysis, News and More → Real-estate tabs on `/tools/chart` run on keyless public data today (crypto:
DefiLlama + CoinGecko; news: MarketWatch RSS, GitHub; predictions: Polymarket; macro calendar: our economic calendar;
macro: World Bank, Fear & Greed). Vietnamese stocks (financial statements, intraday prices) and real-estate asking
prices need licensed data; until then the pages show an honest notice instead of numbers. US stocks only need an SEC
User-Agent (free).

- **Variables:**
  - **Built 2026-12-03, no key:** the hub data jobs in `server/lib/hubdata/` write every `/data/analysis/*` file
    (index P/E, macro, crypto, US stocks from SEC EDGAR, VN prices + fundamentals + ticker news + corporate actions from
    VNDirect finfo's public API — see docs/DECISIONS.md "Chart hub Analysis data").
  - `SEC_USER_AGENT` — optional. SEC EDGAR asks clients to identify themselves; today it accepts our default
    `BackComTrader/1.0 (+https://backcomtrader.vn)`. If SEC starts refusing it (HTTP 403 in the `us_fund` job log), set
    `SEC_USER_AGENT="BackComTrader data job <an ops e-mail you own>"` in `/etc/backcomtrader/api.env`.
  - `VN_DATA_PROVIDER` + `VN_DATA_API_KEY` (FiinGroup / Vietstock / SSI FastConnect) — optional, only if you want a
    licensed feed instead of VNDirect's public API (e.g. if VNDirect objects or for official display rights).
  - Real estate (Khác → BĐS): **no key** since 2026-12-03 — the nightly job `bds` (`server/integrations/hub-bds.mjs`)
    aggregates public asking prices from Cho Tot Nhà + Mogi.vn (see docs/DECISIONS.md "Chart hub BĐS data"). Optional:
    `BDS_CRAWL=off` (rebuild files from stored aggregates only), `BDS_DB_PATH` (default `/var/lib/backcomtrader/bds.db`).
  - Optional: `FRED_API_KEY` (FRED JSON API; the CSV used by default needs no key), `INDEX_PE_PROVIDER` +
    `INDEX_PE_API_KEY` (DAX / Nikkei P/E from a licensed vendor; Nasdaq-100 is computed by us from SEC filings, DAX is
    omitted and Nikkei's site refuses our server), `NEWS_USER_AGENT` (identifies our
    RSS fetcher), `KALSHI_API_KEY_ID` + `KALSHI_PRIVATE_KEY_PEM` (only if Kalshi keeps refusing anonymous reads).
- **How to get them:**
  - SEC: nothing to sign up for; write a User-Agent with a real contact address (sec.gov "Accessing EDGAR Data").
  - VN data: contact FiinGroup (FiinPro-X API), VietstockFinance or SSI (FastConnect Data at iboard.ssi.com.vn →
    API service registration) and ask for a licence that allows **public display** on a website; they send the key or
    consumer id/secret.
  - Real estate: nothing to get. If a portal objects to the aggregate crawl, a licensed export (batdongsan.com.vn market
    data, DKRA, Savills, CBRE) can replace it behind the same files.
  - FRED: fredaccount.stlouisfed.org → API Keys (free). Kalshi: kalshi.com → Account → API keys (free).
  - Index P/E: an index-data vendor licence (e.g. Nasdaq Data Link, Deutsche Börse/STOXX data) — optional.
- **Paste safely:** `node server/setup.mjs` on the VPS (or `sudo` edit `/etc/backcomtrader/api.env`), never in git.
- **Code:** Analysis jobs in `server/lib/hubdata/` (scheduler `index.mjs`: index_pe, macro, crypto, us_fund, us_stocks,
  vn_prices, vn_tick, vn_ohlc, vn_fund, vn_stocks, vn_news, vn_events, replay_sync); News and BĐS jobs in
  `server/integrations/hub-news.mjs` / `hub-bds.mjs`. Files are listed in `src/api/hub.md` "Analysis, News, Real estate".
- **Verify:** `/data/analysis/vn-stocks.json` returns rows → Phân tích → Cổ phiếu shows "N mã" instead of the licence
  notice; `/data/bds/summary.json` exists → Khác → BĐS colours the province map; `/data/analysis/us-stocks.json` →
  Cổ phiếu Mỹ lists stocks with the DCF card.
- **Per-symbol and per-district pages (same keys, no new ones):** `SEC_USER_AGENT` also feeds
  `/data/analysis/us/<SYM>.json` (US stock page charts); the VN licence also feeds `/data/analysis/vn/<SYM>.json`
  (VN ticker page: 15-year charts, valuation, ratios); `/data/analysis/vn-ohlc/<SYM>.json` (5-year technical chart)
  needs a ToS check of the daily-price source; the real-estate licence also feeds `/data/bds/district/<slug>.json`
  (quarterly district chart; a second source for the dashed comparison line needs its own licence). Verify: a VN
  screener row click opens `a_v=ticker-<SYM>` with charts instead of the licence notice.
- **Cost:** SEC, FRED, World Bank, RSS and Kalshi are free. VN fundamentals/intraday and real-estate data are paid
  licences (ask each vendor; public-display rights cost more than internal use).

## Chart hub Signal / Market Structure data [PLANNED]

**VI:** Tab Signal và Market Structure trên `/tools/chart` hôm nay chạy hoàn toàn bằng dữ liệu công khai không cần khoá
(Hyperliquid, Binance, Bybit, OKX, Coinbase, Deribit, alternative.me) và bộ máy tín hiệu, GEX, vùng thanh lý của chính
BackComTrader chạy trong trình duyệt. Big Tape, footprint, thanh lý đã xảy ra và CVD trực tiếp chỉ có dữ liệu từ lúc mở
trang cho tới khi máy chủ có bộ thu giao dịch. GEX cho SPY/QQQ/GLD/SLV/USO, cổ phiếu Việt Nam/VN30F1M, cổ phiếu Mỹ và
sổ vị thế OANDA cần nguồn dữ liệu có khoá; khi chưa có, trang hiện thông báo trung thực thay vì số liệu.

**EN:** The Signal and Market Structure tabs on `/tools/chart` run entirely on keyless public data today (Hyperliquid,
Binance, Bybit, OKX, Coinbase, Deribit, alternative.me) with BackComTrader's own signal, GEX and liquidation-zone engines
in the browser. Big Tape, footprint, realized liquidations and live CVD only cover the time since the page was opened
until the server runs the trade collector. GEX for SPY/QQQ/GLD/SLV/USO, Vietnamese stocks/VN30F1M, US stocks and the
OANDA position book need keyed data; until then the pages show an honest notice instead of numbers.

- **Variables:**
  - `HUB_COLLECTOR_ENABLED=1` — turns on the trade + liquidation collector (public WebSockets, no key; needs disk for
    30 days of history under `/data/hub`).
  - `OPTIONS_FEED_PROVIDER` (`cboe` | `polygon` | `tradier`) + `OPTIONS_FEED_API_KEY` — option chains for SPY, QQQ, GLD,
    SLV, USO (crypto GEX uses Deribit, no key).
  - `VN_DATA_PROVIDER` + `VN_DATA_API_KEY` — VN stock and VN30F1M daily bars for the board (same vendor as the Analysis
    tab's section above can be reused).
  - `US_EOD_PROVIDER` + `US_EOD_API_KEY` — US stock daily bars for the board's US table.
  - Optional: `FRED_API_KEY` (the CSV used by default needs no key), `OANDA_API_TOKEN` (retail position book for gold,
    silver and FX in the positioning card).
- **How to get them:**
  - Options: Cboe DataShop / LiveVol, Polygon.io (Options plan) or Tradier (brokerage account → API access); check the
    plan allows **public display** of derived numbers (we show GEX levels, not raw quotes).
  - VN data: FiinGroup, VietstockFinance or SSI FastConnect (see "Chart hub Analysis / News / Real-estate data").
  - US EOD: Polygon.io, Tiingo or EODHD → Dashboard → API key (free tiers are rate-limited; check redistribution terms).
  - OANDA: oanda.com → My Account → Manage API Access → Generate token. FRED: fredaccount.stlouisfed.org → API Keys.
  - CFTC COT needs no key, only a real User-Agent on the server request (plain clients get 403).
- **Paste safely:** `node server/setup.mjs` on the VPS (or `sudo` edit `/etc/backcomtrader/api.env`), never in git.
- **Code waiting for them:** `server/integrations/hub-market.mjs` (stub; `status()` lists what is missing, `gexCrypto()`
  and `signalEntry()` already work keyless with the shared browser cores). The jobs still have to be added to
  `server/jobs.mjs`; they write the files listed in `src/api/hub.md` "Signal + Market Structure".
- **Verify:** `/data/hub/signals/bundle.json` exists → the Signal board's VN30F1M row shows a side instead of the server
  notice; `/data/hub/gex/SPY/today.json` exists → Market Structure → SPY shows GEX levels; with the collector on, Big
  Tape lists trades older than the page load.
- **Cost:** collector, Deribit, CFTC and FRED are free (VPS disk/bandwidth only). Option chains and VN/US EOD data are
  paid plans (roughly USD 30–200/month depending on vendor and display rights).
