# AI assistant "Lisa" (owner request 2026-12-23)

An AI customer-care assistant on every page, with a different role per page (public site, blog, broker pages, the app,
Bot EA, the chart hub, signals, the admin). It answers from a RAG memory: every public page of the site (the `.md`
twin the build writes next to each page) plus knowledge the team writes in Admin → Trợ Lý AI, including corrected
answers ("dạy lại"), so the whole team improves it together. When it cannot help it hands over to a person (the
existing support chat).

Provider: Deploy (OpenAI-compatible), model `deepseek-ai/deepseek-v4.1-flash-1214`,
`POST https://api-cdn.deploy.com/api/v1/chat/completions`, `Authorization: Bearer $DEPLOY_API_KEY`.
Price (USD per 1M tokens): input 0.10, output 0.35, cache read 0.003 (docs.deploy.com/models-and-pricing).
No embeddings API: retrieval is SQLite FTS5 (BM25, `unicode61 remove_diacritics 2`, so "hoan phi" finds "hoàn phí").

## Budget (owner rule)
- Budget default **20 USD** (`ai.settings.budget_usd`, editable in the admin).
- **Shown spend = real provider cost × multiplier**, multiplier default **2** (owner: real 0.15 → shown 0.30).
  The budget is checked against the shown spend, so 20 USD budget = 10 USD of real cost. The admin settings show the
  multiplier and the real cost next to it (no hidden numbers).
- When shown spend ≥ budget the assistant stops answering (`402 ai_budget_reached`) and offers the support chat.

## Secrets
`DEPLOY_API_KEY` lives only in `/etc/backcomtrader/api.env` (mode 600) / `server/.env` locally. Never in git, never in
logs, never sent to the browser. Optional env: `AI_CHAT_MODEL`, `AI_CHAT=off`.

## Scopes (page roles)
The server resolves the scope from the page path (one table in `server/lib/ai/scopes.mjs`):

| scope    | pages                                                        | role |
|----------|--------------------------------------------------------------|------|
| `admin`  | `/admin…`, `/en/admin…`                                       | helps staff use the admin (staff knowledge allowed) |
| `chart`  | chart hub pages (`/vi/bieu-do…`, hub tabs)                   | explains the chart, tools, indicators on the chart |
| `signal` | signal pages / signal tab                                    | explains signals, entries/SL/TP wording, risk (no advice) |
| `bot_ea` | `/app/bot-ea`, `/chi-bao`, indicator & Bot EA pages           | install / activation / use of the bots and indicators |
| `app`    | `/vi/app…`, `/app…` (customer area)                           | account, linking broker accounts, checks, support |
| `broker` | `/vi/broker…`, broker review pages                            | broker facts from our pages, how to open under our link |
| `blog`   | articles, academy, library                                    | explains the article, related reading |
| `site`   | everything else                                               | general BackComTrader help |

## HTTP API (contract shared by server, widget and admin screen)
All JSON responses use the site envelope `{ success, message, data }`.

Public / user (cookie session optional):
- `GET /api/ai/config?path=<pathname>` → `{ enabled, name, avatar, scope, title, greeting, suggestions: [string],
  handoff: true, lang }`. `enabled:false` → the widget does not render.
- `POST /api/ai/chat` `{ path, title?, lang: 'vi'|'en', conversation_id?: string, message: string (≤1500),
  context?: object (≤1000 chars JSON: symbol, timeframe…) }` →
  `{ conversation_id, message: { id, role: 'assistant', content (Markdown subset of assets/js/app/indicator-md.js),
  sources: [{ title, url }], followups: [string] (2 next questions) }, handoff_suggested: bool }`.
  Links in an answer are checked: only our pages that exist, app/admin routes and the support channels stay links.
  Errors: `429 too_many_requests` (data.retry_after), `402 ai_budget_reached`, `503 ai_unavailable`, `422 validation_failed`.
- `GET /api/ai/suggest?path=<pathname>&section=<heading text, optional>&lang=vi|en` → `{ section, questions: [string] (3) }`.
  Section-aware suggested questions (owner 2026-12-23: "đi tới đâu sẽ có câu hỏi gợi ý từng phần đến đó"). The server
  finds the page section in the knowledge base (the page's `.md` twin, split by headings), asks the model once for 3
  short questions a reader of that section would ask, and caches them (table `ai_suggestions`, per path + section +
  lang); later visitors get them free. Without a section, or for app/admin pages with no `.md` twin, it returns the
  scope's default suggestions. Cheap and cached: `Cache-Control: public, max-age=3600`.
- Chat `context.section`: the heading of the part of the page the reader is looking at (the widget tracks the h2/h3 in
  view); the server boosts that section in retrieval and the answer starts from it.
- `GET /api/ai/conversations/:conversation_id` → `{ conversation_id, scope, messages: [{ id, role, content, sources, vote }] }`
  (the id is a random 32-char token: knowing it is the access right; it expires after 7 days without activity).
- `POST /api/ai/feedback` `{ conversation_id, message_id, vote: 1|-1, note? }` → `{ vote }`.

Admin (requireAdmin; reads `settings.read`, writes `settings.write`):
- `GET /api/admin/ai/overview` → `{ status: 'on'|'off'|'no_key'|'budget_reached', key_set, model, budget_usd,
  spent_usd (shown = real × multiplier), remaining_usd, real_usd, multiplier, questions_total,
  today: { questions, spent_usd }, days: [{ date: 'YYYY-MM-DD', questions, spent_usd }] (last 30, Asia/Ho_Chi_Minh),
  by_scope: [{ scope, questions, spent_usd }], kb: { docs, chunks, site_pages, manual, indexed_at },
  feedback: { up, down } }`
- `GET /api/admin/ai/settings` / `PUT /api/admin/ai/settings` → `{ enabled, name, budget_usd, multiplier, model,
  max_answer_tokens, scopes: { <scope>: { enabled, title, greeting, instructions, suggestions: [string] } } }`
  (PUT accepts a partial object).
- `GET /api/admin/ai/conversations?scope=&q=&vote=down|up&page=` → `{ items: [{ id, scope, path, user: {id,name,email}|null,
  first_question, messages, spent_usd, votes: {up, down}, last_at }], meta: { page, per_page, total } }`
- `GET /api/admin/ai/conversations/:id` → `{ id, scope, path, user, created_at, messages: [{ id, role, content, sources,
  vote, note, spent_usd, tokens: { input, cached, output }, created_at }] }`
- `GET /api/admin/ai/knowledge?q=&source=manual|site&page=` → `{ items: [{ id, source, title, url, body (≤300 chars
  preview for site pages), audience: 'public'|'staff', scopes: [scope]|['all'], enabled, updated_at }], meta }`
- `GET /api/admin/ai/knowledge/:id` → full entry.
- `POST /api/admin/ai/knowledge` `{ title, body (≤8000), audience, scopes, enabled }`; `PUT /api/admin/ai/knowledge/:id`;
  `DELETE /api/admin/ai/knowledge/:id` (manual entries only; site pages can only be switched off).
- `POST /api/admin/ai/knowledge/from-message` `{ message_id, question, answer }` → a manual entry "Hỏi: … / Đáp: …"
  built from a conversation (the "dạy lại" button).
- `POST /api/admin/ai/reindex` → re-reads the site pages → `{ site_pages, chunks, ms }`.
- `POST /api/admin/ai/test` `{ path, message }` → same shape as `/api/ai/chat` (counted in the spend, scope as resolved).

## Files
- Server: `server/lib/ai/provider.mjs` (HTTP client + cost), `server/lib/ai/kb.mjs` (FTS store, site indexer, search),
  `server/lib/ai/scopes.mjs` (scopes, default roles), `server/lib/ai/prompt.mjs` (system prompt), `server/routes/ai.mjs`
  (tables + routes), `server/test/ai.test.mjs`.
- Widget: `assets/js/ai-chat.js`, `assets/css/ai-chat.css`, bot logo `assets/img/brand/ai-bot.svg`; loaded by
  `src/layout/layout.mjs` (public), `src/pages/app/_shell.mjs` (app), `src/pages/admin/index.mjs` (admin).
- Admin screen: `assets/js/admin/screens/ai.js`, route `/admin/ai` in `assets/js/admin/routes.js`.

## Widget behaviour added 2026-12-23
- A small speech bubble next to the closed launcher: "Thắc mắc gì hỏi tớ nhé 👋" (EN "Any question? Ask me 👋") shortly
  after load; when the reader scrolls into a new h2/h3 section of an article page, the bubble changes to a question about
  that section (first of `/api/ai/suggest` for that section) — tap = open the panel and ask it. Close (×) hides the bubble
  for the visit. Never covers content on phones (tiny, dismissible, appears at most every 20 s).
- Inside the open panel the suggestion chips follow the section in view ("tới đâu hiện đến đấy").
- Conversation memory: the server keeps the conversation (last 12 turns go to the model) and a running summary of the key
  facts (`ai_conversations.summary`, shown in the admin list as "Ý chính").

## Answer rules (system prompt)
Vietnamese by default (the page language). Only facts from the retrieved knowledge or the page; say "chưa có thông tin"
instead of guessing, and offer the support chat. BackComTrader first (Exness, XM, Vantage are the supported brokers). No
investment advice, no promises of profit, no buy/sell calls; signals are explained, not recommended. Never ask for
passwords, OTP, card or ID numbers. Never show refund amounts or lots of a customer account. Short answers with links
to our pages.
