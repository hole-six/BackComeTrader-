# Home + static pages + site chrome: reconstruction ledger (area home-static)

Source: backcom.io (VI + EN), researched 2026-12-01 with REA (rea-agents 7.0.0) on CDP port 9341. This is the checklist a rebuild must satisfy for logic parity. Every obligation cites REA evidence ids (files in this folder) and, where useful, test vectors from `test-vectors.json` (machine-readable) and endpoints from `endpoints.json`.

## How to use

- `test-vectors.json`: `observed:true` vectors were read back from the live site; `observed:false` vectors were computed with exact ports of the minified code (`devtools/rea-home-static-ledger.cjs`). A rebuilt page passes when the same inputs give the same `expected` values.
- Data the logic needs (calculator brokers, form copy, consent copy, partner copy, compare copy) is in `data/*.json`, extracted verbatim from the page RSC payloads.
- Readable per-module source of the original client code: `modules-vi-home/` (site chrome + home) and `modules-pages/` (page-specific chunks), split from REA `export-web-scripts` output in `scripts*/`.
- REA reconstruction ledger output: `rea-ledger.json` (from `build-reconstruction-obligation-ledger`, input `ledger-input.json`, bundle `ledger-evidence-bundle.json`).

## Evidence index

| Evidence id | Operation | File |
|---|---|---|
| `ev_a5c1102911b51cb8635f122519a23e742c1992584adcfeeb22f75d22774e77fc` | analyze_web_bundle /vi | vi-home-bundle.json |
| `ev_53c78e6095f580176194892a4fea7d978baab86413ea6410a1dc7a0c23cc64ae` | analyze_web_bundle /en | bundles/en-bundle.json |
| `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c` | inspect_web_page /vi (scripts, storage) | vi-home-inspect.json |
| `ev_d470086935f2ef17d90c640da252086d1b14d800876bdeb6e243e60a7d8a14f5` | inspect_web_page /vi with consult modal open | vi-home-consult-inspect.json |
| `ev_75eb7dc83c4cc56e6dbfec47900a3b5cac8a988839bdcb6e89665e111d760756` | inspect_web_page /en | bundles/en-inspect.json |
| `ev_5185d4e37156f77550663d1f1f4528869bb3955d6c16acf0406c6ca5c99dcab6` | observe_web_session /vi flow | home-vi-observe.json |
| `ev_47fe52bcca568620333b0fd2cb0a4e62ade6479516be2ee38b222c2e262390c6` | inspect_web_network_capture (HAR of all flows) | har-evidence.json + observed-api.har |
| `ev_5bfa3bd72e425a7d53da4f8e4bff77db25904c5f5e0ef623339a6fff612d67f0` | analyze_javascript_application (consult chunk + GA lite) | app-evidence.json |
| `ev_193e7f2eed40032bbfaa0d29f9fa283eab6940606a7cff11c7f57413adbfc281` | compare_static_and_observed_endpoints | endpoints-compare.json |
| `ev_cc38bc480947e629ccdb578c601079ab729db661e905a4ee3d2a4318143e71a7` | analyze_web_bundle /vi/partner | bundles/vi_partner-bundle.json |
| `ev_e3133590307d4192921641bdb5d4f550df543355ea72b9c11bac35889974fdde` | inspect_web_page /vi/partner | bundles/vi_partner-inspect.json |
| `ev_a7a070530cd05c70ae14a646a74d6ec013d0cd9651a074cd4d4c0c053f14a0a8` | analyze_web_bundle /vi/dang-ky-hoan-phi | bundles/vi_dang-ky-hoan-phi-bundle.json |
| `ev_f0da410234f2df0f52809fe310f652e55ad70d318f2c0fe39e8fe015e199acc9` | inspect_web_page /vi/dang-ky-hoan-phi | bundles/vi_dang-ky-hoan-phi-inspect.json |
| `ev_a5502204e5e9b168085527f9247e8bd478240dc5abd2007ea5cf52c07f56fd0c` | analyze_web_bundle /vi/contact-us | bundles/vi_contact-us-bundle.json |
| `ev_2ccd30778a1cdb5f441455193b60edfa84e5c3c9330a2dd10e8af0879caf3d07` | analyze_web_bundle /vi/about-us | bundles/vi_about-us-bundle.json |
| `ev_e24598adc5ae6bbaa949cbb46e667fde8d38ce25fbca4c9b12f9efa8e8c13119` | analyze_web_bundle /vi/brand-assets | bundles/vi_brand-assets-bundle.json |
| `ev_724adbfb3a0b172801cc7fe6586f5d88d89d2b10bef91ea085617f69cba238b6` | inspect_web_page /vi/brand-assets | bundles/vi_brand-assets-inspect.json |
| `ev_9c176c65183f9a8a238f29d4a487d99cbf17a44f1fc62ae183cfffda788bc72f` | analyze_web_bundle /vi/cong-dong | bundles/vi_cong-dong-bundle.json |
| `ev_eabf1cc7a51580a0ee1050e3bdd0e484d668cbe68a45a320b81db0c7e5d223a4` | inspect_web_page /vi/cong-dong | bundles/vi_cong-dong-inspect.json |
| `ev_74fc3cbebbf566906ba4201a72bdd8ff522db181f49b9a9f67c283b53b4361cd` | analyze_web_bundle /vi/forex | bundles/vi_forex-bundle.json |
| `ev_4ba8b26c4c0426e19324d27e936f8c32c3a9138b24a0beda626fe4b2d7049e5d` | inspect_web_page /vi/forex | bundles/vi_forex-inspect.json |
| `ev_07d4c926706ac710c4fe960e1271bb5771070d0131802e0925f61a4365ea104f` | analyze_web_bundle /vi/privacy-policy | bundles/vi_privacy-policy-bundle.json |
| `ev_d1aa7e6ed26db6ddeea9b2dc82bf7426c892cfaf714235eed936b3df1eccd8b9` | inspect_web_page /vi/privacy-policy | bundles/vi_privacy-policy-inspect.json |
| `ev_989f95fe14bd59804cacb00ab0376c717779ae5b1073db016caa44ddc7b8b4fd` | analyze_web_bundle /vi/vip | bundles/vi_vip-bundle.json |
| `ev_151f85398463b67c40a24683ea9b136eafa9b1dffa0918ae7f9e603e83a82688` | inspect_web_page /vi/vip | bundles/vi_vip-inspect.json |
| `ev_39c4ffb4b45a92d8b520a9a0f06608549afa57c86198168bd9731e92d2da0360` | analyze_web_bundle /vi/chuong-trinh-gioi-thieu | bundles/vi_chuong-trinh-gioi-thieu-bundle.json |
| `ev_addaeacee82e8267247fe88689e6929fc37839291583b630b53f161d3b6b8ef1` | analyze_web_bundle /vi/copy-trading | bundles/vi_copy-trading-bundle.json |
| `ev_10be6859bcba841f96a23b4483fab233f02680a5ca1925ed1e326211211b30cc` | analyze_web_bundle /vi/media-kit | bundles/vi_media-kit-bundle.json |
| `ev_cdc8c78b52bcac0855465101a492c8cbba4c710296702dd9a397bbb77fa90597` | inspect_web_event_listeners CalcRange | listeners/*.json |
| `ev_5c5515a440902990ffec82af272a25dbc218ec7be46234eaeeba8e9bb1863d81` | inspect_web_event_listeners CalcChip | listeners/*.json |
| `ev_44d5503f0e790d97f545a38b68e1721c03b8b8ebb3081e05a3655530c4f1cc96` | inspect_web_event_listeners Disc | listeners/*.json |
| `ev_040128259696e89441efacde07f7e39f6ef7658f5667a89ebdaf6ffcee28fcb6` | inspect_web_event_listeners Risk | listeners/*.json |
| `ev_3a57283bd41d7bc379985eb8ed36d24d2a79519177f87f1cb4280ffa1a61d459` | inspect_web_event_listeners Turbo | listeners/*.json |
| `ev_68696b424622597e121a679489d37bc30c9d5187f470a41aecb7a25fc8001e36` | inspect_web_event_listeners Theme | listeners/*.json |
| `ev_35350469904e753f85d1c63fd79bb0f4e3bfe014b7256f9d2d864ad2fcd443a1` | inspect_web_event_listeners Compare | listeners/*.json |
| `ev_3ed87192002ef6cdc6910310cb12a2c27f1c7cdc797abe25a54d911b945150a3` | inspect_web_event_listeners Tab | listeners/*.json |
| `ev_d070bd94321f70159d0acad12765dbd51a98907ce24ba521f18c1a591faaa0b1` | inspect_web_event_listeners Faq | listeners/*.json |
| `ev_4602aa25972a43600839467641a62dce7383c22bbfbfb5be53eaa53a8f87b339` | inspect_web_event_listeners FaqSum | listeners/*.json |
| `ev_6a25a978cc3f1b0a7d71a4e157798b101e62eb08960c68505748e7798ff7a3c3` | inspect_web_event_listeners Nav | listeners/*.json |
| `ev_522e94238ad720459abc23da6b360251c7290573c3359415f48fc7ddfe8d9d99` | inspect_web_event_listeners Support | listeners/*.json |
| `ev_f4e0082aa410d53e6e194499b5ec0e0b3967955212b64e3c3482e8cf5461f71f` | inspect_web_event_listeners Btt | listeners/*.json |
| `ev_ea4604a0134aea33a8fed96812e1050e1ce257afa06fdfafb8780abb6909c6c0` | inspect_web_event_listeners Cookie | listeners/*.json |
| `ev_31c88e4e3e90674dab670ad7b51a1fe4d2bd6f2f2fb617c2f07c4c2fb48aff46` | inspect_web_event_listeners Doc | listeners/*.json |

Non-REA supporting files: `flows/*.cjs` (scripted user flows), `flows/*.steps.json` (DOM read-backs per step), `flows/*.har` (network), `api-consult-cors.txt` (CORS probe), `data/*.json` (RSC data).

## Obligations

### Site-wide chrome

#### HS-001. Theme initialisation before paint

- [ ] Inline script runs before paint: `s=localStorage.getItem("bc-theme")` (try/catch); `t = s==="light" ? "light" : "dark"`; `document.documentElement.setAttribute("data-theme", t)`; `meta[name=theme-color].content = t==="light" ? "#eff1ea" : "#08090b"`.
- [ ] Default is dark; `prefers-color-scheme` is NOT consulted.
- Test vectors: `TV-THEME`
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/3uav081ov7jhd.js` — inline <script> first child of <body> (RSC); ThemeToggle module 2790
- Evidence: `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`, `ev_68696b424622597e121a679489d37bc30c9d5187f470a41aecb7a25fc8001e36`

#### HS-002. Theme toggle button

- [ ] Button `type=button`, `aria-label`/`title` = VI "Đổi chế độ sáng/tối", EN "Switch light/dark theme"; rendered twice (desktop header and mobile drawer).
- [ ] Click: next = current `data-theme`==="light" ? "dark" : "light"; set attribute; `localStorage.setItem("bc-theme", next)` (try/catch); update meta theme-color as HS-001.
- [ ] Icons: sun (`.bc-theme-sun`) / moon (`.bc-theme-moon`) swapped by CSS on `[data-theme]`.
- [ ] Observed: dark→light stored "light", meta #eff1ea, persists across reload (flows/home-vi.out.steps.json#theme, #reload-persist).
- Test vectors: `TV-THEME`
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/3uav081ov7jhd.js` — module 2790 ThemeToggle
- Evidence: `ev_68696b424622597e121a679489d37bc30c9d5187f470a41aecb7a25fc8001e36`, `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`

#### HS-003. Disclaimer modal (#bcdc) with 30-day TTL

- [ ] Markup SSR with `hidden`; script: if `Date.now() - (+localStorage.bc_disc_v1 || 0) < 2592000000` return (stays hidden).
- [ ] Else: remember `document.activeElement`, `hidden=false`, `style.opacity="1"`, focus the dialog (`preventScroll`) in rAF+setTimeout 0.
- [ ] Keydown: Escape → accept; Tab/Shift+Tab trapped among visible `a[href],button:not([disabled])`.
- [ ] Accept (OK button `#bcdc-ok` or Escape): store `String(Date.now())` in `bc_disc_v1`, opacity reset, `pointer-events:none`, remove key listener, after 220 ms set `hidden=true` and restore focus.
- [ ] Copy VI: title "Miễn Trừ Trách Nhiệm", OK "ĐỒNG Ý", link "/vi/risk-disclaimer" "Đọc Thông báo Rủi ro đầy đủ"; EN title "Disclaimer". z-index 100002.
- Test vectors: `TV-DISC-TTL`
- Source: `scripts-vi-home/files/isolated/source-5-084616b2d850cb44a9ab7a1075d86a15d6e60db85594313b6af95b8b76aa3696.js` — inline script (isolated source-5)
- Evidence: `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`, `ev_44d5503f0e790d97f545a38b68e1721c03b8b8ebb3081e05a3655530c4f1cc96`, `ev_75eb7dc83c4cc56e6dbfec47900a3b5cac8a988839bdcb6e89665e111d760756`

#### HS-004. Cookie consent banner and preferences panel

- [ ] Props: `required:true` on VI and EN (data/cookie-copy-*.json). Storage key `bc_consent_v1` = `{"rev":2,"ts":<ms>,"analytics":bool,"marketing":bool}`; valid only when rev===2, ts number, `now-ts <= 31536e6` and `ts <= now+6e4`.
- [ ] Bar is shown when (required && no valid consent) or `?cookie-preview` is in the URL; if `#bcdc` is visible the bar waits (MutationObserver on its `hidden` attribute) until the disclaimer closes.
- [ ] Bar buttons: Customize (opens panel), Reject → {analytics:false,marketing:false}, Accept → {true,true}.
- [ ] Panel (`role=dialog aria-modal`): Necessary row "Luôn bật"; switch rows for categories analytics, marketing; draft defaults to stored choice or {analytics:true, marketing:false}; footer Reject all / Accept all / Save (saves draft). Escape, close button, or mousedown on scrim closes without saving and restores focus; Tab trapped; `html.style.overflow="hidden"` while open; first focusable is focused on open.
- [ ] Saving: write storage (not in preview mode), gtag consent update (analytics_storage, ad_storage/ad_user_data/ad_personalization from marketing), `fbq("consent", marketing?"grant":"revoke")`, and if analytics went true→false delete cookies matching `/^_ga($|_)|^_gid$|^_gat/` for every parent domain; dispatch `window` CustomEvent `bc:consent` with detail {analytics,marketing}; hide bar and panel.
- [ ] Re-open: any click on `[data-cookie-settings]` (footer button "Cài Đặt Cookie"), or location.hash `#cai-dat-cookie` / `#cookie-settings` (on load and hashchange).
- [ ] Observed sequence in flows/static-vi.out.steps.json (cookie-*) incl. _ga cookie deletion on Reject all.
- Test vectors: `TV-CONSENT-VALID`, `TV-CONSENT-FLOW`
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/3uav081ov7jhd.js` — module 85315 CookieConsent
- Evidence: `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`, `ev_ea4604a0134aea33a8fed96812e1050e1ce257afa06fdfafb8780abb6909c6c0`, `ev_a5c1102911b51cb8635f122519a23e742c1992584adcfeeb22f75d22774e77fc`

#### HS-005. Consent defaults and tag loading (gtag consent, Meta Pixel)

- [ ] Before any tag: `gtag("consent","default",{analytics_storage:"granted",ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied",wait_for_update:500})` and a second default with everything denied for region list AT,BE,BG,HR,CY,CZ,DK,EE,FI,FR,DE,GR,HU,IS,IE,IT,LV,LI,LT,LU,MT,NL,NO,PL,PT,RO,SK,SI,ES,SE,GB,CH; then apply a valid stored `bc_consent_v1` (same validity minus the future-ts check).
- [ ] Meta Pixel id `1043666184690051` (fbevents.js, `init` + `PageView`) loads only if stored consent has marketing===true or on a later `bc:consent` event with marketing true.
- Source: `scripts-vi-home/files/isolated/source-1-25fccb0c01ae8b518a4b330955614d5f59c61cfd709875a017c47be80df5e6dd.js` — inline scripts source-1 and source-17
- Evidence: `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`, `ev_a5c1102911b51cb8635f122519a23e742c1992584adcfeeb22f75d22774e77fc`

#### HS-006. GA4 lite tracker (optional analytics) (optional)

- [ ] Measurement id `G-8NLTVFVY00`; cookies `_ga` (GA1.1.<cid>) and `_ga_8NLTVFVY00` (GS2.1.s..$o..$g..$t..$j..$l..$h..) with max-age 63072000 on the registrable domain, only when analytics consent is granted.
- [ ] Hits via `navigator.sendBeacon` (fallback fetch POST no-cors keepalive) to `https://www.google-analytics.com/g/collect` with v=2, gcs/gcd consent strings, cid, sid, sct, seg, dl, dr, dt, en, _et.
- [ ] Events: page_view (and SPA navigations), view_search_results (q|s|search|query|keyword param), form_start (first input in a form), form_submit, click (outbound), file_download (by extension), user_engagement (on hide).
- [ ] When a region default exists and no update yet: fetch `/cdn-cgi/trace`, parse `loc=XX`, 2000 ms timeout, then start.
- [ ] Rebuild may keep or drop analytics (product decision); it must never block page logic.
- Source: `scripts-vi-home/files/isolated/source-15-fa284f2f4460b96b9d6f6c6c5adbcce2709ef1dcc66b96cba91c678185d40894.js` — inline script source-15
- Evidence: `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`, `ev_47fe52bcca568620333b0fd2cb0a4e62ade6479516be2ee38b222c2e262390c6`, `ev_193e7f2eed40032bbfaa0d29f9fa283eab6940606a7cff11c7f57413adbfc281`

#### HS-007. Risk warning bar (#bc-rb)

- [ ] Shown on VI and EN unless `localStorage.bc_riskbar_v1==="1"`: `hidden=false`, `style.translate="none"`.
- [ ] Padding sync (ResizeObserver, fallback resize): `h = bar.offsetHeight + parseFloat(getComputedStyle(bar).bottom)` (0 when hidden); `html.style.paddingBottom = h+"px"` and `--bc-rb-h = h+"px"` (78px observed at 1440x900). Other fixed widgets (support FAB, sticky CTA) offset by `var(--bc-rb-h,0px)`.
- [ ] Close `#bc-rb-x` (aria-label "Đóng cảnh báo"/EN "Close warning"): store "1", reset translate (slides out via CSS transition 300ms), clear padding, `--bc-rb-h:0px`, `hidden=true` after 320 ms.
- [ ] Text VI: "Cảnh báo Rủi ro: Có rủi ro vốn. Các sản phẩm có đòn bẩy có thể không phù hợp với tất cả mọi người. Hãy đọc kỹ Thông báo Rủi ro của chúng tôi." linking `/vi/canh-bao-rui-ro` (EN `/en/risk-warning`).
- Test vectors: `TV-RISKBAR`
- Source: `scripts-vi-home/files/isolated/source-16-b2d936806bb3a7509e10b433b040f0ea3c827f19e326fba780238713c8cfb659.js` — inline script source-16
- Evidence: `ev_040128259696e89441efacde07f7e39f6ef7658f5667a89ebdaf6ffcee28fcb6`, `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`

#### HS-008. Exness Turbo announcement bar (#ldtb)

- [ ] Pre-paint script: `u=parseInt(localStorage.bc_turbo_bar_until||"0",10); if (u>Date.now() || Date.now()>Date.parse("2027-04-28T23:59:59Z")) html.classList.add("ldtb-off")` (CSS hides the bar).
- [ ] Bar: `data-start="2026-10-01T00:00:00+07:00"`, `data-end="2027-04-28T23:59:59Z"`, link `/vi/exness-turbo` (EN `/en/exness-turbo`), text "Thưởng thêm tới +5% hoa hồng cho lệnh Exness đóng trong 5 phút", short text "+5% hoa hồng lệnh ≤ 5 phút", CTA "Xem Chi Tiết".
- [ ] Close (`#ldtbClose`, document-level delegated click, preventDefault+stopPropagation): add `ldtb-off`, clear timer, store `String(Date.now()+7*864e5)`.
- [ ] Countdown variant (only when `#ldtb-cd` exists; not present in the current turbo variant): every 1000 ms set `data-cd` = prefix + (d>0 ? d+L.d : "") + hh:mm:ss toward start (before) or end (live); after end → `ldtb-off`.
- Test vectors: `TV-TURBO`
- Source: `scripts-vi-home/files/isolated/source-18-44165a168763451d63eb10657e1d660ec0f4848b72eb1ae20e623f7445f4bfb8.js` — inline scripts (pre-paint + source-18)
- Evidence: `ev_3a57283bd41d7bc379985eb8ed36d24d2a79519177f87f1cb4280ffa1a61d459`, `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`

#### HS-009. Header mega menus (details[data-bcnav])

- [ ] Bar items are `<details data-bcnav data-bcnav-bar>`: Backcom, Sản Phẩm, Công Cụ, Liên Hệ (+ plain links Trang Chủ, Blog). Menu content/links: docs/research/T0-foundation/nav-vi.json / nav-en.json.
- [ ] Hover (only when `(hover: hover) and (pointer: fine)`): mouseover opens the bar item; mouseout to outside schedules close after 180 ms unless still `:hover` or containing focus.
- [ ] Opening one `details[data-bcnav]` (toggle event) closes all others that are not ancestors/descendants.
- [ ] pointerdown outside any open menu closes it; Escape closes all open menus and focuses the summary of the menu that contained focus (or the last open).
- [ ] Mega panel `.bc-mega`: hovering/focusing an item `[data-sub]` sets `.bc-mega[data-active]=<sub>` (immediately on focusin or when none active; 150 ms delay on hover when another is active) to switch the preview column.
- [ ] Observed: hover on "Sản Phẩm" opened it, Escape closed all (flows/home-vi.out.steps.json#mega-hover, #locale-escape).
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/3uav081ov7jhd.js` — module 91785 MenuBehaviour
- Evidence: `ev_6a25a978cc3f1b0a7d71a4e157798b101e62eb08960c68505748e7798ff7a3c3`, `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`

#### HS-010. Language switcher

- [ ] `<details data-bcnav>`; summary aria-label "Ngôn ngữ: Tiếng Việt" / "Language: English"; flag from `/brand/lang/{locale}.svg`.
- [ ] Order: en, vi, ko, then expansion locales fr,id,th,ja,ms,ar,pt,uz,hi,ur,bn,am (15 entries → 2-col grid, 3-col ≥sm, width 33rem; ≤4 entries → simple list w-40).
- [ ] Current locale item has `aria-current="page"`. Targets come from the static slug table (chinh-sach-cookie↔cookie-policy, canh-bao-rui-ro↔risk-warning, cong-dong↔community, dang-ky-hoan-phi↔rebate-signup, dang-ky-hoan-phi-giao-dich-thanh-cong↔rebate-signup-success, chuong-trinh-gioi-thieu↔refer-a-friend, brand-assets, exness-turbo, lamboea) and from `<link rel=alternate hreflang>` in `<head>`; pages without a counterpart render the locale as disabled text (e.g. /vi/forex has only vi + x-default).
- [ ] In the VI/EN rebuild only vi/en targets that exist in docs/routes.json are required; other locales may be omitted or disabled (product decision).
- Test vectors: `TV-LOCALE-MAP`
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/3uav081ov7jhd.js` — module 28876 LocaleSwitcher
- Evidence: `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`, `ev_75eb7dc83c4cc56e6dbfec47900a3b5cac8a988839bdcb6e89665e111d760756`

#### HS-011. Mobile drawer menu

- [ ] Below 1024px the bar is replaced by `<details class="lg:hidden">` with summary "Menu"; items: Trang Chủ, Backcom, Sản Phẩm, Công Cụ, Blog, Liên Hệ; groups are nested `details[data-bcnav]` (accordion, only one open via the toggle rule of HS-009).
- [ ] Escape closes the drawer; outside pointerdown closes it (HS-009). Observed in flows/home-vi.out.steps.json#drawer-*.
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/3uav081ov7jhd.js` — header details.lg:hidden + module 91785
- Evidence: `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`

#### HS-012. Floating support button (chat links)

- [ ] Fixed `.bc-support` at right-4 (sm:right-7), bottom `calc(1.5rem + var(--bc-rb-h,0px))`, z 1000.
- [ ] Links: VI `/vi/go/telegram`, `/vi/go/zalo`, `/vi/go/whatsapp`; EN `/en/go/telegram`, `mailto:support%40backcom.io`, `/en/go/whatsapp` (target _blank). `/go/*` 302 → t.me/TM_Backcom, zalo.me/0358360365, wa.me/backcomio.
- [ ] Toggle button only < 640px (`sm:hidden`): aria-expanded, aria-controls=bc-support-links, label "Liên hệ hỗ trợ"/"Contact support" ↔ close label; toggles `data-open` on `.bc-support`; outside pointerdown or Escape closes and refocuses the button.
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/3uav081ov7jhd.js` — module 59102 SupportToggle
- Evidence: `ev_522e94238ad720459abc23da6b360251c7290573c3359415f48fc7ddfe8d9d99`, `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`

#### HS-013. Back-to-top button

- [ ] Visible when `window.scrollY > 500` (passive scroll listener): opacity/translate classes, `aria-hidden` false, focusable; hidden state `tabIndex=-1`, pointer-events none.
- [ ] Click: `scrollTo({top:0, behavior: reduced-motion ? "auto" : "smooth"})`. Label "Lên đầu trang" / "Back to top".
- Test vectors: `TV-BTT`
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/3uav081ov7jhd.js` — module 44100 BackToTop
- Evidence: `ev_f4e0082aa410d53e6e194499b5ec0e0b3967955212b64e3c3482e8cf5461f71f`

#### HS-014. Consult modal intercepting signup links

- [ ] Capture-phase document click: if not defaultPrevented, left button, no modifier keys, the closest `a[href]` is same-origin with pathname matching `SIGNUP_PATH_RE = /^\/(?:(?:vi|en|ko)\/(?:dang-ky-hoan-phi|rebate-signup)|[a-z]{2}\/rebate-signup)\/?$/`, target empty or `_self`, no `download`, current page is not itself a signup page, and the link is not inside `.bc-consult` → preventDefault and open the modal (no navigation; confirmed by observe-web-session).
- [ ] pointerover/focusin on such a link prefetches the form code (lazy chunk 219lbt_71_hsb.js).
- [ ] Open: html overflow hidden + paddingRight = scrollbar width; focus dialog; Tab trap over visible focusables; Escape, backdrop click or close button closes; focus returns to the opener link.
- [ ] Content (data/consult-modal-copy-*.json): mascot `/brand/mascot-consult-128.webp`, team "Đội Ngũ Backcom.io", tag "Tư vấn 1-1 miễn phí", title "Đăng Ký Tư Vấn Hoàn Phí", intro, ConsultForm (source "popup", ids `bcf-p-*`), chat channels Zalo/Telegram/WhatsApp (data-track-id consult_<name>), trust line "10K+ Trader Đã Tham Gia · $8.2M+ Đã Hoàn Lại".
- Test vectors: `TV-SIGNUP-RE`
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/3uav081ov7jhd.js` — module 38332 ConsultModal
- Evidence: `ev_d470086935f2ef17d90c640da252086d1b14d800876bdeb6e243e60a7d8a14f5`, `ev_5185d4e37156f77550663d1f1f4528869bb3955d6c16acf0406c6ca5c99dcab6`, `ev_a5c1102911b51cb8635f122519a23e742c1992584adcfeeb22f75d22774e77fc`

#### HS-015. Consult form client validation

- [ ] Form `.bcf-form` noValidate; fields in order name (text, autocomplete name), email (email, inputmode email), phone (tel, half width), telegram (text, optional, half width), exchange (select: placeholder "", optgroups "Sàn Forex"/"Sàn Crypto" (EN "Forex Brokers"/"Crypto Exchanges", EN adds Gate.io), last option "Sàn Khác"/"Other Exchange"), hidden honeypot `website` (tabIndex -1, aria-hidden wrapper `.bcf-hp`). Ids `bcf-g-<field>` on pages, `bcf-p-<field>` in popup.
- [ ] Rules (trimmed values): name required, ≤80 chars, must not match `/(https?:\/\/|www\.|<|>)/i`; email required, ≤191, `/^[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[A-Za-z]{2,}$/`; phone required, `/^\+?[0-9 ().-]+$/`, digits 6–15, length ≤32; telegram optional: strip `^(https?://)?(t.me|telegram.me)/` then ≤64 and no link chars; exchange NOT validated client-side.
- [ ] On error: each field gets `aria-invalid`, `aria-describedby=<id>-msg` and a `<p class=bcf-msg>` with the copy (data/consult-form-*.json `errors`); focus goes to the first errored field in field order; typing in a field clears only that field's error.
- [ ] Observed: flows/signup-vi.out.steps.json (submit-empty, submit-invalid, submit-invalid-2).
- Test vectors: `TV-CF-01`, `TV-CF-02`, `TV-CF-03`, `TV-CF-04`, `TV-CF-05`, `TV-CF-06`, `TV-CF-07`, `TV-CF-08`
- Source: `scripts-vi-home-consult/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/219lbt_71_hsb.js` — module 19052 ConsultForm
- Evidence: `ev_d470086935f2ef17d90c640da252086d1b14d800876bdeb6e243e60a7d8a14f5`, `ev_f0da410234f2df0f52809fe310f652e55ad70d318f2c0fe39e8fe015e199acc9`, `ev_a7a070530cd05c70ae14a646a74d6ec013d0cd9651a074cd4d4c0c053f14a0a8`

#### HS-016. Consult form submission and result handling

- [ ] Ignore while sending; set sending: button disabled, label "Đang Gửi…"/"Sending…", form aria-busy.
- [ ] `fetch("/api/consult",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,email,phone,telegram (trimmed),exchange,website,locale,source,page:location.pathname,fillMs:Math.round(performance.now()-mount)})})`.
- [ ] 200/201 → `location.assign(thanksHref ?? signupThanksPath(locale))` (vi `/vi/dang-ky-hoan-phi-giao-dich-thanh-cong`, else `/en/rebate-signup-success`); 429 → alert tooMany; 422 → field errors from `body.errors` keys (name,email,phone,telegram,exchange) and alert tooFast if key `fillMs`; anything else / network error → alert failed (role=alert `.bcf-alert`).
- [ ] Endpoint contract and CORS in endpoints.json EP-CONSULT.
- Test vectors: `TV-CF-PAYLOAD`, `TV-CF-RESPONSE`, `TV-THANKS-PATH`
- Source: `scripts-vi-home-consult/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/219lbt_71_hsb.js` — module 19052 function o() fetch /api/consult
- Evidence: `ev_5bfa3bd72e425a7d53da4f8e4bff77db25904c5f5e0ef623339a6fff612d67f0`, `ev_47fe52bcca568620333b0fd2cb0a4e62ade6479516be2ee38b222c2e262390c6`, `ev_193e7f2eed40032bbfaa0d29f9fa283eab6940606a7cff11c7f57413adbfc281`, `ev_f0da410234f2df0f52809fe310f652e55ad70d318f2c0fe39e8fe015e199acc9`

#### HS-017. /api/consult server contract and CORS

- [ ] Observed responses: GET → 405; malformed JSON → 400 `{"success":false,"message":"badJson","data":null}`; empty/{} → 400 `badBody`; invalid fields → 422 `{"success":false,"message":"Thông tin đăng ký chưa hợp lệ.","errors":{"email":["invalid"],"phone":["invalid"],"telegram":["invalid"],"fillMs":["too_fast"]},"data":null}`.
- [ ] Preflight from a foreign Origin → 204 `allow: OPTIONS, POST` with NO `Access-Control-Allow-Origin`; POST responses also lack ACAO → cross-origin browser calls are blocked (api-consult-cors.txt).
- [ ] Rebuild: the static clone cannot submit to backcom.io from another origin; implement a same-origin `/api/consult` on the future server (DECISIONS.md dynamic phase) with the same request/response shapes, or degrade to the chat channels until then.
- Test vectors: `TV-CF-RESPONSE`
- Source: `scripts-vi-home-consult/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/219lbt_71_hsb.js` — POST /api/consult
- Evidence: `ev_47fe52bcca568620333b0fd2cb0a4e62ade6479516be2ee38b222c2e262390c6`, `ev_193e7f2eed40032bbfaa0d29f9fa283eab6940606a7cff11c7f57413adbfc281`, `ev_5bfa3bd72e425a7d53da4f8e4bff77db25904c5f5e0ef623339a6fff612d67f0`

#### HS-018. Thank-you page after signup

- [ ] `/vi/dang-ky-hoan-phi-giao-dich-thanh-cong` (EN `/en/rebate-signup-success`): `meta robots="noindex, follow"`, H1 "Cảm Ơn Bạn!", Zalo 0358.360.365, Telegram chat, bot link https://t.me/BackcomOfficialBot, community links, "Quay Về Trang Chủ".
- [ ] Routes are NOT in docs/routes.json (gap) but are navigation targets of HS-016 and of the locale switcher.
- Test vectors: `TV-THANKS-PATH`
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/3uav081ov7jhd.js` — /vi/dang-ky-hoan-phi-giao-dich-thanh-cong
- Evidence: `ev_47fe52bcca568620333b0fd2cb0a4e62ade6479516be2ee38b222c2e262390c6`

#### HS-019. Partner application form

- [ ] Native validation (`form.reportValidity()`): radio group `partnerType` (kol, community, ib, edu, other; first radio `required`), name (required, maxLength 80), email (type email, required, 191), phone (tel, required, maxLength 32, pattern `[+0-9 .\(\)\-]{6,32}`), telegram (optional, 64), honeypot `website` in `.bc-pt-hp`.
- [ ] Submit: ignore while sending; state sending (button disabled, aria-busy, label "Đang Gửi…"); wait until ≥2100 ms after mount; POST /api/consult with `exchange = (exchangePrefix + " · " + typeLabel).slice(0,64)` ("Đối tác · IB / Sub-IB"), `source:"page"`, `locale` from copy.
- [ ] Results: res.ok → success panel (role=status, focused) with okTitle/okText/okMore (link /vi/go/telegram); 400/422 → errInvalid; 429 → errTooMany; else → errFailed (role=alert). Copy: data/partner-copy-*.json.
- Test vectors: `TV-PARTNER-PAYLOAD`, `TV-PARTNER-NATIVE`
- Source: `scripts/vi_about-us/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/2beq1v7fjgu9m.js` — module 61547 PartnerForm
- Evidence: `ev_cc38bc480947e629ccdb578c601079ab729db661e905a4ee3d2a4318143e71a7`, `ev_e3133590307d4192921641bdb5d4f550df543355ea72b9c11bac35889974fdde`

#### HS-020. Click tracking and ad-source attribution (optional)

- [ ] Capture click: element `[data-track]` → event name = data-track, params = other `data-track-*` attributes (camelCase without prefix); else infer from link href (TV-TRACK-INFER). Adds `section` (closest section h1/h2 text, ≤60 chars) and `page` (pathname); pushes to dataLayer, gtag event, fbq Lead (broker_signup) or trackCustom.
- [ ] Attribution: on idle, read utm_source, utm_medium, utm_campaign, utm_content, utm_term, utm_id, fbclid from the URL; if utm_source||utm_campaign||fbclid store `{luc:Date.now(), ...}` (values trimmed, ≤500 chars) in `sessionStorage.bc_ad_src`.
- [ ] On click/auxclick/contextmenu of a link: rewrite href — exness campaign map `{"exness-1111":"44806"}` (go.backcom.io/exness → https://one.toexness.com/a/backcomio/?campaign=<id>); for app.backcom.io links without utm_* append the stored utm_* params.
- [ ] Analytics are optional for the static clone, but the attribution rewrite changes outbound partner URLs and should be kept if analytics/attribution is kept.
- Test vectors: `TV-TRACK-INFER`, `TV-UTM`
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/3uav081ov7jhd.js` — module 13409 TrackClicks
- Evidence: `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`, `ev_a5c1102911b51cb8635f122519a23e742c1992584adcfeeb22f75d22774e77fc`

#### HS-021. Scroll reveal ([data-rv]) and loop pausing ([data-loop])

- [ ] Skipped entirely under reduced motion or without IntersectionObserver.
- [ ] Elements `[data-rv]` already visible on first observation (top < 0.94*innerHeight) get `rv-in rv-done` immediately; later entries (rootMargin `0px 0px -8% 0px`, threshold 0.06) are batched per frame, sorted by row (top/24) then left, and get `--rv-d = 70*min(index,6) ms`, `rv-in`, then `rv-done` after delay+950 ms. `html.bc-rv` is added after the first batch.
- [ ] `[data-loop]` elements get `data-off` when out of view (rootMargin 160px) to pause CSS loops.
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/1_awaa7i1ulfb.js` — module 55355 RevealRoot
- Evidence: `ev_a5c1102911b51cb8635f122519a23e742c1992584adcfeeb22f75d22774e77fc`, `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`

#### HS-022. Spotlight hover effect

- [ ] Only when `(hover: hover)`; pointermove (non-touch) on `.bc-spot, .vtp-whycard, .vtp-trust-card, .bca-card, .bca-member` sets `--fx-x`/`--fx-y` = rounded pointer offset inside the card (CSS draws the glow).
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/3uav081ov7jhd.js` — module 68760 SpotlightRoot
- Evidence: `ev_a5c1102911b51cb8635f122519a23e742c1992584adcfeeb22f75d22774e77fc`

#### HS-023. CountUp numbers

- [ ] Value regex `/^([^\d]*)([\d.,]+)(.*)$/` → prefix, number, suffix; separators by locale prop (default "en": thousands ",", decimal "."; "vi": "." and ","); decimals = digits after the decimal separator.
- [ ] IntersectionObserver thresholds [0,0.4]: if the very first callback happens after performance.now()>1200 with the element already visible, show final value without animating; otherwise when ≥40% visible animate 1400 ms with easeOutCubic `h*(1-(1-a)^3)`; format with toLocaleString when the source had a thousands separator, else toFixed(decimals).
- [ ] sr-only span always holds the final value; reduced motion → no animation.
- [ ] Used on home ("10+" VI / "19+" EN, "+$398" twice) and VIP ("100+", "$200K+", "98.6%").
- Test vectors: `TV-COUNTUP`
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/1_awaa7i1ulfb.js` — module 9753 CountUp
- Evidence: `ev_a5c1102911b51cb8635f122519a23e742c1992584adcfeeb22f75d22774e77fc`, `ev_989f95fe14bd59804cacb00ab0376c717779ae5b1073db016caa44ddc7b8b4fd`, `ev_151f85398463b67c40a24683ea9b136eafa9b1dffa0918ae7f9e603e83a82688`

#### HS-024. Copy referral-code chip

- [ ] copyText: `navigator.clipboard.writeText` → fallback hidden readonly textarea + `document.execCommand("copy")`; returns success boolean.
- [ ] Button `data-track="copy_code" data-track-code=<code>`, aria-label "<label> <code>"; on success label switches to copied for COPIED_MS=1600 ms; copy word mapping: ui.copied "Đã Chép" is shown as "Đã Sao Chép"; EN "Copy"/"Copied".
- [ ] Also delegated `[data-copy]` handler inside picker articles toggles `.is-done` for 1600 ms.
- [ ] Observed: "Sao Chép" → "Đã Sao Chép" → reset (flows/home-vi.out.steps.json#copy-code*).
- Test vectors: `TV-COPY`
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/2mxgsw9uqsdo_.js` — module 19125 CodeChip + 9752 copyText
- Evidence: `ev_a5c1102911b51cb8635f122519a23e742c1992584adcfeeb22f75d22774e77fc`, `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`

#### HS-025. Footer

- [ ] Column headings with ids `ftnav-ft-col-forex`, `ftnav-ft-col-products`, `ftnav-ft-col-about`, `ftnav-ft-col-legal` (EN adds `ftnav-ft-col-crypto`) (accordion-free lists); "Cài Đặt Cookie" button has `[data-cookie-settings]` (HS-004). Content: T0 nav/footer captures in docs/research/T0-foundation/src/*-footer.html.
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/3uav081ov7jhd.js` — footer
- Evidence: `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`

### Homepage

#### HS-030. Home rebate calculator: data and mode

- [ ] Data `calc` (data/calc-vi.json, data/calc-en.json): feeForex 7, feeCrypto 0.0005, labels, and brokers {name, market, rebate, perLot, url, logo}. VI: 10 forex brokers (Exness 7.96, XM 18, Vantage 18, HFM 18, ECMarkets 38, IC Markets 4, VTMarkets 12.8, Ultima 22.4, Tickmill 16, TMGM 18.4). EN adds 9 crypto brokers (OKX 50%, Bybit 50, BingX 50, Binance 30, Bitget 50, MEXC 50, Gate.io 60, Kucoin 60, Bitunix 60).
- [ ] Mode: `locale !== "vi" && cryptoBrokers.length ? "crypto" : "forex"` → VI forex, EN crypto. Chip list = forex brokers with perLot (forex) or crypto brokers with rebate>0 (crypto); selected index default 0.
- [ ] Chip buttons `.bcx-chip` `aria-pressed`, logo 22px, pointer/focus hover index for line highlight; header badge forex `$<perLot>/lot`, crypto `<rebate>% <ofFees>` ("phí"/"of fees").
- Test vectors: `TV-CALC-DEFAULTS`
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/2mxgsw9uqsdo_.js` — module 93692 RebateCalc
- Evidence: `ev_a5c1102911b51cb8635f122519a23e742c1992584adcfeeb22f75d22774e77fc`, `ev_53c78e6095f580176194892a4fea7d978baab86413ea6410a1dc7a0c23cc64ae`, `ev_cdc8c78b52bcac0855465101a492c8cbba4c710296702dd9a397bbb77fa90597`, `ev_5c5515a440902990ffec82af272a25dbc218ec7be46234eaeeba8e9bb1863d81`

#### HS-031. Home calculator forex formula and slider

- [ ] `<input id=bc-calc-lots type=range min=1 max=500 step=1>` default 50; label `labelForex` + "<N> <suffixForex>"; fill `--p = (N-1)/499*100 + "%"`.
- [ ] Monthly `O = N * perLot`; yearly `12*O`; display `"$" + v.toLocaleString(vi?"vi-VN":"en-US",{maximumFractionDigits:0})` (VI "$3.980", EN "$3,980").
- [ ] Estimate note `estF("$<perLot>/lot")`: VI "Ước tính theo mức hoàn $7.96/lot. Số thực tế tùy cặp tiền và loại tài khoản.", EN "Estimate at $7.96/lot. Actual amount depends on symbol and account type."
- [ ] Native range keyboard (Home/End/Arrows/PageUp/PageDown) must work; observed values in TV-CALC-VI-*.
- Test vectors: `TV-CALC-VI-01`, `TV-CALC-VI-02`, `TV-CALC-VI-03`, `TV-CALC-VI-04`, `TV-CALC-VI-05`, `TV-CALC-VI-06`, `TV-CALC-VI-07`, `TV-CALC-VI-08`, `TV-CALC-VI-09`, `TV-CALC-EN-10`
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/2mxgsw9uqsdo_.js` — module 93692 RebateCalc (forex branch)
- Evidence: `ev_cdc8c78b52bcac0855465101a492c8cbba4c710296702dd9a397bbb77fa90597`, `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`

#### HS-032. Home calculator crypto formula and slider (EN)

- [ ] Range `min=0 max=100 step=1`, default `M = round(log(100)/log(2000)*100) = 61`; `--p = M + "%"`.
- [ ] Volume: `g = 1e4 * 2000^(M/100); f = 10^(floor(log10 g) - 1); L = round(g/f)*f` ($10K at 0, $1M at 61, $20M at 100).
- [ ] Label/aria-valuetext: `"$" + Intl.NumberFormat(en-US,{notation:"compact",maximumFractionDigits:1}).format(L)` ("$480K", "$1M").
- [ ] Monthly `O = L * feeCrypto * rebate/100` (feeCrypto 0.0005); note `estC("0.05%", "<rebate>%")` with `(100*feeCrypto).toLocaleString(...,{maximumFractionDigits:3})`.
- Test vectors: `TV-CALC-EN-01`, `TV-CALC-EN-02`, `TV-CALC-EN-03`, `TV-CALC-EN-04`, `TV-CALC-EN-05`, `TV-CALC-EN-06`, `TV-CALC-EN-07`, `TV-CALC-EN-08`, `TV-CALC-EN-09`, `TV-CALC-VOLUME-TABLE`
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/2mxgsw9uqsdo_.js` — module 93692 RebateCalc (crypto branch)
- Evidence: `ev_53c78e6095f580176194892a4fea7d978baab86413ea6410a1dc7a0c23cc64ae`, `ev_75eb7dc83c4cc56e6dbfec47900a3b5cac8a988839bdcb6e89665e111d760756`

#### HS-033. Home calculator CTA and tracking attributes

- [ ] `<a href=broker.url target=_blank rel="nofollow noopener" data-track=broker_signup data-track-broker=<name> data-track-lots=<N | "vol:"+round(L)>>`; text `O>0 ? ctaWith(x(O), name) : ui.calcCta` — VI "Nhận ~$398/tháng với Exness", EN "Get ~$250/month with OKX".
- [ ] Broker URLs keep the exact `utm_source=web-vi|web-en&utm_medium=home_calc&utm_campaign=broker-<slug>` query (data/calc-*.json).
- Test vectors: `TV-CALC-VI-01`, `TV-CALC-EN-01`
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/2mxgsw9uqsdo_.js` — module 93692 RebateCalc CTA
- Evidence: `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`, `ev_75eb7dc83c4cc56e6dbfec47900a3b5cac8a988839bdcb6e89665e111d760756`

#### HS-034. Animated result numbers (SpinNumber)

- [ ] On value change animate from previous to new over 700 ms: `v = from + (to-from)*(1-(1-d)^3)`, text formatted each frame; `skewX(-maxSkew*(1-d)^2 deg)` (12° month, 10° year) and SVG feGaussianBlur stdDeviation `maxBlur*(1-d)^2` horizontal (7 month, 4 year); reset at end.
- [ ] Reduced motion or unchanged value → set final text immediately. An sr-only `aria-live=polite` span holds the final formatted value.
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/2mxgsw9uqsdo_.js` — module 93692 function s()
- Evidence: `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`

#### HS-035. Calculator circuit-line animation timings

- [ ] SVG paths route from each chip (`[data-chip]`) to the hub ("Backcom.io" pill) with rounded orthogonal lanes (recomputed on resize via ResizeObserver; geometry may be re-implemented visually).
- [ ] Speed tier `W = crypto ? M/100 : (N-1)/499`; `K = [90,130,175,230][W<.1?0:W<.3?1:W<.6?2:3]`; selected line run duration `0.22*len/K` s, others `len/60` s, delay `-(0.37*index % 1)*duration` s; selected drawn last with glow.
- [ ] Payout pulse `--pay = max(0.5, min(1.6, 1.6 - 0.32*log10(1+O))) s` (e.g. 0.77s at $398, 0.50s at ≥$3,582).
- [ ] Container gets `data-paused` when scrolled out of view (IntersectionObserver).
- Test vectors: `TV-CALC-VI-01`, `TV-CALC-EN-01`
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/2mxgsw9uqsdo_.js` — module 93692 lines layout + timings
- Evidence: `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`

#### HS-036. Compare rows (Backcom vs Direct/KOL)

- [ ] Tiers `[10,50,200]` lots, default index 1; radiogroup (aria-label = month label) with roving tabindex; Arrow keys wrap (TV-CMP-KEYS).
- [ ] perLot = first forex broker with perLot in calc (Exness 7.96); `N = tier*perLot`; `$` + Intl.NumberFormat(vi-VN|en-US, maxFrac 0); Backcom column "N/tháng" + "≈ 12N mỗi năm"; KOL column "$0" + "Bỏ lỡ ≈ N mỗi tháng" (text-down).
- [ ] Caption "<scale[i]> · <tier> lot<per>"; 4 criteria rows from data/compare-*.json items (with "→" rendered as an arrow icon); CTA row `data-track=cta_click data-track-id=compare`.
- Test vectors: `TV-CMP-VI-0`, `TV-CMP-VI-1`, `TV-CMP-VI-2`, `TV-CMP-EN-0`, `TV-CMP-EN-1`, `TV-CMP-EN-2`, `TV-CMP-KEYS`
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/2mxgsw9uqsdo_.js` — module 30164 CompareRows
- Evidence: `ev_35350469904e753f85d1c63fd79bb0f4e3bfe014b7256f9d2d864ad2fcd443a1`, `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`, `ev_75eb7dc83c4cc56e6dbfec47900a3b5cac8a988839bdcb6e89665e111d760756`

#### HS-037. Exchange section market tabs

- [ ] VI: tabs in data order (Forex 10, Crypto), default forex; EN: crypto tab sorted first and default crypto (Crypto 9, Forex 10). Count badge = cards in the group.
- [ ] VI Crypto panel shows notice "Sàn Crypto Không Có Sẵn Ở Bản Tiếng Việt" + html; panels use `hidden`.
- [ ] Link "Tất Cả Sàn" → /vi/broker (EN /en/exchange or /en/broker per data).
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/2mxgsw9uqsdo_.js` — module 19125 ExchangeSection
- Evidence: `ev_3ed87192002ef6cdc6910310cb12a2c27f1c7cdc797abe25a54d911b945150a3`, `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`, `ev_75eb7dc83c4cc56e6dbfec47900a3b5cac8a988839bdcb6e89665e111d760756`

#### HS-038. Broker picker (vertical tabs + guide card)

- [ ] Vertical `role=tablist aria-orientation=vertical`: ArrowDown/ArrowRight next, ArrowUp/ArrowLeft previous (wrap), Home/End; roving tabindex; each tab shows logo, name, highlighted row value (or payout) and cashback value.
- [ ] Only the selected card renders fully; others render `<article hidden>` with a link to the broker guide (SEO).
- [ ] Card: logo 56px, name, "Đối Tác Ưu Tiên" badge, rating "★ 4.8 · 1,250+ Đã Tham Gia", cashback value + "hoa hồng IB"/"phí giao dịch", facts dl (max rebate, payout, paid to; crypto lists rows), platforms.
- [ ] Guide tabs "Chưa có tài khoản"/"Đã có tài khoản" (fresh default); steps list with sign-up CTA + referral code chip in the first step; notes; "Xem hướng dẫn chi tiết" link; risk note html.
- [ ] Video guide button opens `<dialog>` via showModal; iframe `https://www.youtube-nocookie.com/embed/<id>?autoplay=1&rel=0` mounted only after opening; backdrop click/close closes; video differs for fresh/have.
- [ ] Brokers with ≥2 link types (ECMarkets, Ultima): "Đăng Ký <name>" opens link-type dialog (columns Loại Link/Spread/Mã/Hoàn Phí, "Hoàn cao nhất" badge, copy-code chips, per-link sign-up with data-track-link, note "Mức hoàn tính trên vàng (XAUUSD).").
- [ ] "Have" tab: if `guide.openNew` → message + button "Xem Các Bước Mở Tài Khoản" switching to fresh; if multiple link codes/IB codes → radiogroup "Chọn loại link:" that substitutes the selected code into the guide text; "Vì sao cần Backcom App?" dialog where a step mentions Backcom App.
- [ ] Observed: flows/home-vi.out.steps.json#picker-*, flows/home-dialogs-vi.out.steps.json.
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/2mxgsw9uqsdo_.js` — module 19125 function C()
- Evidence: `ev_3ed87192002ef6cdc6910310cb12a2c27f1c7cdc797abe25a54d911b945150a3`, `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`

#### HS-039. FAQ accordion with "show more"

- [ ] 14 `<details>` (first open), numbered 01–14; independent (no `name` grouping).
- [ ] Hidden checkbox `#bc-faq-more` (peer sr-only) + label "Xem thêm 8 câu hỏi": items 7–14 hidden until checked; label hides itself when checked (pure CSS, no JS).
- [ ] Observed: 14 visible after click; opening #2 keeps #1 open.
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/2mxgsw9uqsdo_.js` — server-rendered details + CSS peer
- Evidence: `ev_d070bd94321f70159d0acad12765dbd51a98907ce24ba521f18c1a591faaa0b1`, `ev_4602aa25972a43600839467641a62dce7383c22bbfbfb5be53eaa53a8f87b339`, `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`

#### HS-040. Sticky mobile CTA

- [ ] Rendered `lg:hidden`, fixed bottom `calc(1.5rem + var(--bc-rb-h,0px))`, left 16px, right 76px, z 999.
- [ ] Visible when hero `#bc-hero` is NOT intersecting AND list `#san` is NOT intersecting; hidden state aria-hidden, tabIndex -1, translate-y-4 opacity-0.
- [ ] Link `href="#san"`, `data-track=cta_click data-track-id=sticky_mobile`, label "Chọn Sàn & Nhận Hoàn Phí".
- Test vectors: `TV-STICKY`
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/2mxgsw9uqsdo_.js` — module 947 StickyCta
- Evidence: `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`

#### HS-041. Testimonials vertical marquee (TwTrack)

- [ ] Only when `(min-width:1024px) and (prefers-reduced-motion:no-preference)`; starts once the parent is within 800px of the viewport.
- [ ] Clones all children (aria-hidden, inert, `data-tw-clone`) until `scrollHeight >= parentHeight(default 620) + shift`, where shift = first clone offsetTop - first child offsetTop (max 20 extra rounds).
- [ ] Sets `--tw-shift: -shift px`, `--tw-dur: shift/28 s`, `data-run`; re-runs on resize (debounced 150 ms) and media change; removes clones below 1024px.
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/2mxgsw9uqsdo_.js` — module 93616 TwTrack
- Evidence: `ev_a5c1102911b51cb8635f122519a23e742c1992584adcfeeb22f75d22774e77fc`

#### HS-042. Home hero, stats and section anchors

- [ ] Hero `#bc-hero`: eyebrow "10K+ trader tin dùng Backcom.io", H1, CTAs `#san` and `/vi/dang-ky-hoan-phi` (opens consult modal HS-014); stats Sàn Hỗ Trợ 10+, Đã Hoàn Lại $8.2M+, Khách Hàng Hài Lòng 98.6% (EN differs, e.g. 19+ supported).
- [ ] Sections in order (VI): hero+calculator, "Backcom Là Gì?" with cycle diagram (+$398 CountUp), "Chọn Sàn Của Bạn" (#san), compare rows, testimonials, FAQ, final CTA; full texts in docs/research/T1-home-static/raw/vi.main.txt / en.main.txt.
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/2mxgsw9uqsdo_.js` — server-rendered
- Evidence: `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`, `ev_75eb7dc83c4cc56e6dbfec47900a3b5cac8a988839bdcb6e89665e111d760756`

### Static pages, routes, incident

#### HS-050. /vi/forex Elementor runtime: popups

- [ ] Links `a[href^="#elementor-action"]`: decode href, `popup:close` closes; else id = JSON.parse(atob(settings)).id → show `#elementor-popup-modal-<id>` (style.display="", inner `[data-elementor-type=popup]` display block), focus it. Three popups (10794, 11666 ECMarkets link types, 10762 Ultima link types).
- [ ] Close on Escape, `.dialog-close-button`, or click on the modal backdrop itself.
- [ ] wireModals: while a popup is open `#main` gets z-index 100001, focus moves to close button, Tab trapped, focus restored to the opener on close.
- [ ] Popup content is static HTML from the migrated page (link tables No Markup / Markup 1 / Markup 2 with Backcom $ per lot).
- Source: `scripts/vi_forex/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/0m8nmpi5wemqo.js` — module 23535 ElementorRuntime + 2b7oy7lru9kcs 41808 wireModals
- Evidence: `ev_74fc3cbebbf566906ba4201a72bdd8ff522db181f49b9a9f67c283b53b4361cd`, `ev_4ba8b26c4c0426e19324d27e936f8c32c3a9138b24a0beda626fe4b2d7049e5d`

#### HS-051. /vi/forex Elementor runtime: carousel, tabs, accordion, countdown

- [ ] Carousel (`.elementor-widget-n-carousel/loop-carousel`, settings JSON in data-settings): wrapper becomes flex, overflow-x auto, scroll-snap x mandatory, gap = spacing; slide width `(clientWidth - gap*(n-1) - offset)/n` per breakpoint suffix (`_mobile` ≤767px, `_tablet` ≤1024px, else none, falling back to base keys when value missing/0); recomputed on resize.
- [ ] Arrows scroll by one slide (wrap to start/end); generated pagination bullets (role=button, "Go to slide N") track `round(scrollLeft/width)`; autoplay every `autoplay_speed` (5000) unless hovered (pause_on_hover), interacted (pause_on_interaction) or document hidden.
- [ ] Also supported by the runtime (not present on the page today): nested tabs `.e-n-tabs` (aria-selected, ArrowLeft/Right), EAEL accordions (role=button, Enter/Space), countdowns with evergreen storage keys `<elementId>-evergreen_interval` / `<elementId>-evergreen_due_date`, and lazy Elementor forms.
- [ ] Re-executes inline scripts inside `.bc-elx` once (data-bc-ran).
- Test vectors: `TV-CAROUSEL`
- Source: `scripts/vi_forex/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/0m8nmpi5wemqo.js` — module 23535 + 36152 startCountdowns
- Evidence: `ev_74fc3cbebbf566906ba4201a72bdd8ff522db181f49b9a9f67c283b53b4361cd`, `ev_4ba8b26c4c0426e19324d27e936f8c32c3a9138b24a0beda626fe4b2d7049e5d`

#### HS-052. Legal pages print button and TOC

- [ ] Privacy, cookie policy, risk disclaimer, terms: `.bc-ldoc-btn` "In Hoặc Lưu PDF" calls `window.print()` (observed once).
- [ ] In-page TOC anchors `#pp-1…#pp-19` (privacy) and one `<details>` (mobile TOC); content static (raw/*.main.html).
- Source: `scripts/vi_privacy-policy/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/20ksgfo551tv7.js` — module 5168 PrintButton
- Evidence: `ev_07d4c926706ac710c4fe960e1271bb5771070d0131802e0925f61a4365ea104f`, `ev_d1aa7e6ed26db6ddeea9b2dc82bf7426c892cfaf714235eed936b3df1eccd8b9`

#### HS-053. Brand assets copy buttons and downloads

- [ ] CopyButton: clipboard API then execCommand fallback; state done/failed for 2000 ms then idle; visible text idle "Sao Chép" / done "Đã Chép" / failed text from props; sr-only role=status announces non-idle state; border accent on done, warn on failed.
- [ ] Buttons for colours (Lime #8DFF08, Mint #08FFB5, Nền Tối #090A08, Chữ Sáng #F4F6F0, Xanh Đậm #071400, Lime Trên Nền Sáng #3A7D00), gradient, short bios.
- [ ] Downloads `/brand/kit/*.png|svg|zip` (29 files, list in flows/static-vi.out.steps.json#brand) each with `data-track=cta_click data-track-id=brand_<asset>_<fmt>`.
- Test vectors: `TV-COPY`
- Source: `scripts/vi_brand-assets/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/25c0khjavbmnl.js` — module 76343 CopyButton
- Evidence: `ev_e24598adc5ae6bbaa949cbb46e667fde8d38ce25fbca4c9b12f9efa8e8c13119`, `ev_724adbfb3a0b172801cc7fe6586f5d88d89d2b10bef91ea085617f69cba238b6`

#### HS-054. Community page TikTok click-to-load embeds

- [ ] Each channel card shows a skeleton and a "Xem Video Mới Nhất" button (`data-track-id=community_tiktok_load`); no third-party request until clicked.
- [ ] Click (any) → state loaded for all cards: inject `<script src="https://www.tiktok.com/embed.js" async>` (removed on unmount) and render `<blockquote class="tiktok-embed" cite=<href> data-unique-id=<handle without @> data-embed-type="creator" style="max-width:780px;min-width:288px;margin:0 auto"><section><a target=_blank rel=noopener href="<href>?refer=creator_embed"><handle></a></section></blockquote>` (attribute values HTML-escaped).
- [ ] Observed: 3 iframes @backcom.io, @traderphongtro, @cgdudinh after load. Privacy note + policy link shown only before loading.
- Source: `scripts/vi_cong-dong/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/155clhd_tln8j.js` — module 4383 TikTokFeeds
- Evidence: `ev_9c176c65183f9a8a238f29d4a487d99cbf17a44f1fc62ae183cfffda788bc72f`, `ev_eabf1cc7a51580a0ee1050e3bdd0e484d668cbe68a45a320b81db0c7e5d223a4`

#### HS-055. Static content pages without page-specific scripts

- [ ] about-us, contact-us (4 FAQ details, channel cards with data-track-id contact_*), chuong-trinh-gioi-thieu (link https://app.backcom.io/dashboard/referral), copy-trading ("Sắp Ra Mắt"), media-kit (Google Drive link), vip (CountUp HS-023, Telegram https://t.me/TM_Backcom): only site-wide chrome behaviour + static HTML; every `data-track`/`data-track-id` attribute must be kept (list in flows/static-vi.out.steps.json).
- [ ] Every page includes the global chrome (HS-001…HS-025) and the consult modal.
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/3uav081ov7jhd.js` — server-rendered
- Evidence: `ev_2ccd30778a1cdb5f441455193b60edfa84e5c3c9330a2dd10e8af0879caf3d07`, `ev_a5502204e5e9b168085527f9247e8bd478240dc5abd2007ea5cf52c07f56fd0c`, `ev_39c4ffb4b45a92d8b520a9a0f06608549afa57c86198168bd9731e92d2da0360`, `ev_addaeacee82e8267247fe88689e6929fc37839291583b630b53f161d3b6b8ef1`, `ev_10be6859bcba841f96a23b4483fab233f02680a5ca1925ed1e326211211b30cc`, `ev_989f95fe14bd59804cacb00ab0376c717779ae5b1073db016caa44ddc7b8b4fd`

#### HS-056. Page metadata, canonical and hreflang

- [ ] Each page: `<title>`, canonical `https://backcom.io/<path>`, `link rel=alternate hreflang` for available locales + x-default (EN for most, VI for /vi/forex); `html lang="vi-VN"` on VI. Titles per page are listed in flows/static-vi.out.steps.json (summary.title).
- [ ] Server sets cookie `NEXT_LOCALE=<locale>` (observed); not needed for a static rebuild.
- Test vectors: `TV-LOCALE-MAP`
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/3uav081ov7jhd.js` — <head>
- Evidence: `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`, `ev_2ccd30778a1cdb5f441455193b60edfa84e5c3c9330a2dd10e8af0879caf3d07`, `ev_a7a070530cd05c70ae14a646a74d6ec013d0cd9651a074cd4d4c0c053f14a0a8`

#### HS-057. Responsive breakpoints for chrome and home widgets

- [ ] <1024: header bar → drawer (HS-011); sticky CTA visible rules (HS-040); TwTrack off (HS-041).
- [ ] <640: support toggle button shown and links collapsed (HS-012); locale menu fixed inset-x-3.
- [ ] Language name in switcher summary shown sm..lg and ≥xl only (`hidden sm:inline lg:hidden xl:inline`).
- [ ] Mega menu width `min(720px, 100vw - 48px)`; compare rows grid `grid-cols-2` → `md:grid-cols-[1.15fr_1fr_1fr]`.
- Test vectors: `TV-STICKY`
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/3uav081ov7jhd.js` — Tailwind breakpoints sm 640 / md 768 / lg 1024 / xl 1280
- Evidence: `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`

#### HS-058. Routes referenced by area pages but missing from docs/routes.json [blocked]

- [ ] Live on source but absent from routes.json: `/en/refer-a-friend`, `/en/rebate-signup`, `/en/rebate-signup-success`, `/vi/dang-ky-hoan-phi-giao-dich-thanh-cong`, `/vi/canh-bao-rui-ro` (risk bar link, 200), `/en/risk-warning` (200), `/{vi,en}/go/{telegram,zalo,whatsapp}` (302), `/vi/exness-turbo`, `/en/exness-turbo` (200).
- [ ] Decision needed (orchestrator): add these routes or rewrite links to existing equivalents (e.g. risk bar → /vi/risk-disclaimer, /go/* → external targets).
- Source: `scripts/en/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/3uav081ov7jhd.js` — navigation targets
- Evidence: `ev_47fe52bcca568620333b0fd2cb0a4e62ade6479516be2ee38b222c2e262390c6`, `ev_3a64d0ce9b574fb12485f52ed89f0a7897afd52998baa50b8b011b149185981c`

#### HS-059. INCIDENT: one real test lead was submitted during research [out-of-scope]

- [ ] At about 2026-12-01 10:44 (UTC+7) the validation flow accidentally passed all client rules and POSTed name "Nguyen Van A", email "x@y.co", phone "+84 1234 5678 90123", telegram "https://t.me/someuser", exchange "" from /vi/dang-ky-hoan-phi; the site redirected to the thank-you page (=200/201). The owner should delete this lead. The flow file was fixed so it can never submit (flows/signup-vi.cjs SAFETY step).
- Test vectors: `TV-CF-05`
- Source: `scripts-vi-home-consult/files/origins/49aa8f6c665b5222e5085a816c60dec574af0b0fe2a1e4d89b3f312175113166/_next/static/chunks/219lbt_71_hsb.js` — POST /api/consult
- Evidence: `ev_47fe52bcca568620333b0fd2cb0a4e62ade6479516be2ee38b222c2e262390c6`

## Key test vectors (excerpt; full set in test-vectors.json)

| Vector | Inputs | Expected |
|---|---|---|
| TV-CALC-VI-01 | {"broker":"Exness","lots":50} | month $398, year $4.776, CTA "Nhận ~$398/tháng với Exness" |
| TV-CALC-VI-04 | {"broker":"Exness","lots":500} | month $3.980, year $47.760, CTA "Nhận ~$3.980/tháng với Exness" |
| TV-CALC-VI-06 | {"broker":"XM","lots":450} | month $8.100, year $97.200, CTA "Nhận ~$8.100/tháng với XM" |
| TV-CALC-EN-01 | {"broker":"OKX","sliderM":61} | month $250, year $3,000, CTA "Get ~$250/month with OKX" |
| TV-CALC-EN-04 | {"broker":"OKX","sliderM":51} | month $120, year $1,440, CTA "Get ~$120/month with OKX" |
| TV-CALC-EN-07 | {"broker":"Gate.io","sliderM":100} | month $6,000, year $72,000, CTA "Get ~$6,000/month with Gate.io" |
| TV-CMP-VI-2 | {"tierIndex":2,"lots":200} | Trader chuyên nghiệp · 200 lot/tháng: $1.592/tháng, ≈ $19.104 mỗi năm |
| TV-CMP-EN-0 | {"tierIndex":0,"lots":10} | Casual trader · 10 lot/mo: $80/mo, ≈ $955 per year |

## localStorage / sessionStorage / cookies

| Key | Store | Value | Written by | TTL / rule |
|---|---|---|---|---|
| `bc-theme` | localStorage | "light" \| "dark" | HS-002 | none (default dark) |
| `bc_disc_v1` | localStorage | String(Date.now()) | HS-003 | 30 days (2592000000 ms) |
| `bc_consent_v1` | localStorage | {"rev":2,"ts","analytics","marketing"} | HS-004 | 1 year (31536e6 ms), ts ≤ now+60s |
| `bc_riskbar_v1` | localStorage | "1" | HS-007 | forever |
| `bc_turbo_bar_until` | localStorage | String(Date.now()+7 days) | HS-008 | until timestamp; bar ends 2027-04-28T23:59:59Z |
| `<id>-evergreen_interval`, `<id>-evergreen_due_date` | localStorage | seconds / ms | HS-051 | Elementor countdowns (not used today) |
| `bc_ad_src` | sessionStorage | {"luc",utm_*,fbclid} | HS-020 | session |
| `_ga`, `_ga_8NLTVFVY00` | cookie | GA1.1.<cid> / GS2.1... | HS-006 | 2 years; deleted on analytics opt-out |
| `_fbp` | cookie | Meta Pixel | HS-005 | only after marketing consent |
| `NEXT_LOCALE` | cookie | vi \| en | server | not needed in static rebuild |

## Timers and animations

- Disclaimer fade-out 220 ms; risk bar hide 320 ms; turbo countdown tick 1000 ms; copy feedback 1600 ms (picker) / 2000 ms (brand assets); mega-menu close delay 180 ms, sub-panel switch 150 ms; SpinNumber 700 ms easeOutCubic; CountUp 1400 ms; reveal stagger 70 ms × min(i,6), done after +950 ms; TwTrack duration shift/28 s; forex carousel autoplay 5000 ms; partner form minimum 2100 ms before POST; GA-lite geo timeout 2000 ms.

## REA obligation ledger result

- Evidence `ev_ea9afdf2be41dae2c24e9e5e83bb8594bb60056594a8f38629410d7d0c29eb98` (`rea-ledger.json`), ledger `rol_7cec1fffed605325958975aee6137b07560e5dee743cd354c4d5d03ace532557`, status unknown, coverage partial.
- Totals: 50 obligations (48 required, 0 verified, 1 blocked, 1 out-of-scope). Reviewed obligations are "unowned" because no rebuilt module is bound yet; after T1 builds the pages, add manifest bindings (module path, symbol, sha256, verifier = a runner over test-vectors.json) and rerun to move them to implemented/verified.
- REA generated 2 extra endpoint obligations from the static/HAR comparison: `/api/consult`, `/cdn-cgi/trace` (covered by HS-016/HS-017 and HS-006).

## REA run notes and gaps

- `capture-browser-scenario` failed in this install (provider error without diagnostics; REA CLI install is missing its `playwright-core@1.65.1` dependency, and a resolve-hook to devtools' 1.61.1 copy did not fix it). User flows were therefore driven with Playwright over the same CDP browser (`devtools/rea-home-static-drive.cjs`), recorded as HAR, wrapped with REA `inspect-web-network-capture`, and navigation was recorded with REA `observe-web-session`.
- `recover-javascript-sources` needs a Wakaru Linux binary (not installed); modules were split with `devtools/rea-home-static-split.cjs` instead. `trace-javascript-semantics` was not used (needs semantic application evidence; the full-semantics evidence for the chunks was 99 MB and over REA's projection budget for the endpoint comparison).
- `compare-static-and-observed-endpoints` ran on a reduced application (consult chunk + GA lite, structure-only); `/api/consult` matched with an ambiguous static method; `/cdn-cgi/trace` observed without a static match (fetch through an alias).
- 429 response of /api/consult not observed (not provoked on purpose).
