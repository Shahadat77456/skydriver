# PROGRESS

App name: PocketPilot (new brand 27 Dec 2026; old names Skydriver and Sidekick). Source of truth: `masterbuild.md` (owner's build file).
Owner rule: do one phase at a time, stop at the gate, wait for `next`.

**Brand + Step 2/4/5 planning batch (27 Dec 2026):** Visible brand renamed Skydriver -> PocketPilot with a new phone/paper-plane icon (`public/icons/source.svg`, PNGs regenerated, Android adaptive vector icon injected by `android-shell/scripts/patch-android.mjs`). User-visible strings, PWA manifest, `index.html`, system prompt, memory label, export text and native test-screen text updated; internal ids (`com.skydriver.app`, API, plugins, storage keys, preview host, release asset names) stay `skydriver` so existing installs and data keep working. Preview deployed `brand-pocketpilot-20261227-0412a` (live title/manifest show PocketPilot). GitHub commit `a0ff35b` updated the workflow, CI shell config and patch scripts; the workflow now supports a signed release APK via GitHub secrets (owner action; `scripts/make-keystore.sh`, `docs/android-signing.md`). Plans/deploy kit written: `docs/brand-pocketpilot.md`, `docs/obscura-hosting.md` + `deploy/obscura/` (Oracle Always Free primary, Google e2-micro fallback, owner PC + Cloudflare Tunnel zero-card fallback; pinned Obscura v0.1.9), `docs/ios-accessibility.md`, `docs/cloud-phone-test.md`, `docs/sales-payments.md`. GitHub Actions run `52055797912` succeeded (commit `a0ff35b`, debug path; signing steps skipped without secrets): release `android-debug-latest` has `skydriver-debug.apk` (4,965,071 bytes, SHA-256 `dfba2c5748389e1a418f74f6716e1f7d8fec8e30251889384babece121d54d64`). Checks: typecheck 0, 129 tests pass, `build:site` 0, local patch script 0. Not done yet: signed build (needs keystore secrets), Obscura on a live VM, Worker browsing bridge, iOS shell (needs Mac + Apple fee), sales provider wiring, cloud-phone emulator workflow, install page.

## Current phase

Phase 6 / 6b / 6c / export+AI UI are built in code. Phase 6b memory was deployed earlier (`phase6b-20261226-1`) but the newer UI/export/Drive Option B changes were not deployed yet; this turn deploys the current build to preview.

**Android-first plan now active (27 Dec 2026, Stage 1 App):** `masterbuild.md` rewritten for the owner's stage order (app, phone control, AI, safety, one approved WhatsApp send; wait for OK after each stage; use test screens until safety is done). Stage 1 has Capacitor 9.2.1 shell, local `android/` project, native API base + CORS allowlist, and a Kotlin Android speech recognition plugin (`SkydriverSpeech`) with MediaRecorder fallback. Final workflow run `52042508369` succeeded; release `android-debug-latest` has `skydriver-debug.apk` (4,915,773 bytes, SHA-256 `dad16ebc63be95c7a26f76c1d437c24d79224ffe27c8c38c48f1c792ff81cd2c`). Gate pending: owner installs and tests text, Android voice recognition, and STOP on a real Android phone. Stage 2 (Phone control) built 27 Dec 2026 at the owner's request while the Stage 1 phone test waits: Android `AccessibilityService` + `SkydriverPhone` Capacitor plugin (numbered text screen elements, max 80, no screenshots, password fields hidden; `tap`, `type`, `scroll`, `back`, `open_app`), native test screen, consent + "Allow restricted settings" help + test panel in Settings ("Phone control (Android, test)"), CI injection. Preview deployed `android-shell-20261227-0245a`. GitHub Actions run `52047324203` succeeded; release `android-debug-latest` has `skydriver-debug.apk` (4,938,598 bytes, SHA-256 `b8a86766b2b74d99e7d9e4afa69bd7386ee310bc8776a69fc03839fa676510df`). Stage 2 phone test pending; Stage 3 waits for owner OK. The owner also sent a new 7-step plan (OpenUltron/Obscura audit, Android signed APK, backend, Obscura browsing, iOS TestFlight, first jobs, install page); it starts after this stage gate, one step at a time.

**Earlier master plan phase (Phase 7 — Screen help without native code):** built in code and deployed to preview (`phase7-start-20261226-1`, 26 Dec 2026); UI tidy redeploy `ui-fix-20261226-2258a` (header orb, responsive memory section) also deployed. Gate pending: real phone tests (Android share target, iOS Shortcut + token).

Open gates (owner phone tests): Android Step 1 debug APK install/chat/voice (T-11), Phase 4 voice/image (T-2), Phase 5 web actions (T-16), Phase 6 limits/own key/privacy (T-19), Phase 6b memory UI/phone check.

Paid export + AI Team (code, 26 Dec 2026): ZIP export of memory + chat history behind a server-side paid gate (`/api/export/check`, `/api/admin/grant-entitlement`); AI Team settings section. Freemius and Google Drive are not fully set up (owner action).

Google Drive Option B + UI (code, 26 Dec 2026): Apps Script proxy upload path (`uploadToAppsScript`); save URL in Settings; sample `docs/gdrive-apps-script.gs`. Features modal, floating purple orb, back/forward/features buttons. AI Team links to Rakazo web app.
UI/UX repo-study polish (code, 26 Dec 2026, not deployed): mobile-native CSS fixes (hover gated, tap feedback, 16px inputs, overscroll containment, tabular step count), viewport/theme-color meta, Features modal cleanup/Escape. Checks passed; automated browser mobile-width check recorded in `record.md`.
Running pending-task list and build log: `record.md` (see "Quick pending list").

## Owner requirements (keep for all phases)

- Publish link should look like `Skydriver.freebuff.com` (subdomain of freebuff.com). Check how to set this at deploy time; if not possible, tell the owner and use the Cloudflare URL.
- Ask the owner for any needed platform API key or account, with steps, and never in chat.
- No paid services, no credit card.
- Do not claim phone behavior works; give tap-by-tap test steps.
- No fake or mock data in the shipped app: every feature must be real-time and functional. If a secret, account, binding or external service is needed, ask the owner with step-by-step guidance.

## Phase 1 checklist

- [x] Clone `https://github.com/saadkamal/opensky.git` into `reference/` (git-ignored).
- [x] Read README.md, PRODUCT.md, DESIGN.md, SECURITY.md and the agent loop in `app/`.
- [x] Write `NOTES.md` (ideas to reuse, desktop-only parts).
- [x] Write `THIRD_PARTY.md` (MIT notice kept; no code copied).
- [x] Scaffold stack from section 3: Vite + React + TypeScript + `vite-plugin-pwa` + plain CSS + IndexedDB (IndexedDB comes in Phase 2); Cloudflare Worker serving static PWA and `/api/*`; D1 binding commented until Phase 6; `zod`; `vitest`.
- [x] Gate: dev server runs; `npm run typecheck && npm test && npm run build` pass.
  - typecheck: exit 0
  - test: 4 passed (worker health, method, 404, assets pass-through)
  - build: exit 0, PWA service worker generated (`dist/sw.js`)
  - `vite` dev on port 3000: GET / -> 200; GET /api/health through proxy -> `{"ok":true,"name":"skydriver"}` (the name string was `sidekick` before the 25 Dec rename)
  - `wrangler dev` on 8787: GET /api/health -> 200

## Phase 2 checklist

- [x] Mobile-first UI: chat thread, empty state with example chips, text box, image picker and camera inputs (image downscaled to max 1024 px), large hold-to-talk button, always-visible STOP button.
- [x] Action card component with Allow and Cancel (ready; nothing triggers it until Phase 4/5).
- [x] Settings sheet: appearance (system/light/dark), mute spoken replies, language (English), clear history with confirm.
- [x] History saved on the device in IndexedDB (`skydriver` database, `messages` and `kv` stores; renamed from `sidekick` on 25 Dec 2026, so old local test history is not carried over).
- [x] Manifest (3 icons, standalone), our own icons in `public/icons/` made by `scripts/make-icons.mjs`, service worker (precache + navigation fallback, `/api/` excluded), offline banner, safe-area padding, 48 px touch targets, light and dark themes, iOS "Share, then Add to Home Screen" hint.
- [x] UI text in `src/locales/en.json`; `tr()` supports `{name}` placeholders.
- [x] Checks: typecheck exit 0; 4 tests pass; build exit 0; preview build (port 3000) serves `/`, `/manifest.webmanifest`, `/sw.js` with 200; service worker active in the browser.
- [x] Browser check at 390 x 844: title and empty state correct, send text works, history survives reload, dark/light switch works, settings opens and closes with Escape, no horizontal overflow, all buttons at least 48 px, no console errors. Screenshots reviewed.
- [x] Accessibility audit with axe-core (same engine Lighthouse uses), 390 x 844, 5 states (empty light, thread light, settings open, thread dark, settings dark): 0 violations.
- [ ] Lighthouse CLI score not measured: the VM has no Chrome and no root to install its libraries. Run Lighthouse on a real phone or desktop Chrome later.
- Note: `vite preview` (production build) runs on port 3000 for the preview panel; use `npm run dev` for live reload during development.
- Known gap by design: hold-to-talk, send text and images only show a "comes in Phase 4" status; there is no brain yet. Action card is not triggered yet.

## Phase 3 checklist

- [x] Rename app from Sidekick to Skydriver: page title and description, web manifest, icons labels, locale strings, IndexedDB name, dismiss key, health check name, package name, Wrangler worker name, docs.
- [x] `npm run check:key` (`scripts/check-gemini.mjs`): reads `GEMINI_API_KEY` from the environment or `.dev.vars` (never prints it), lists models, picks `GEMINI_MODEL` or the first free Flash model that supports `generateContent`, and sends one small function-calling test call. Confirmed it fails cleanly when the key is missing.
- [x] Key check on 25 Dec 2026: the owner saved the key as a **preview site secret** named `GEMINI_CYBERWEAR_API` (seen in `sites inspect`, value never readable by us). It does not reach project commands. I verified it with a temporary `/api/check-key` route on the preview Worker (route removed after the test): model list OK, `gemini-3.8-flash` found with `generateContent`, plain reply `OK` in 2.6 s, forced function call `check_ok` OK in 17.4 s with `thinkingConfig: { thinkingLevel: "LOW" }`. Without `thinkingLevel: "LOW"` the function-call request ran longer than 50 s and timed out. Phase 4 must set `thinkingLevel: "LOW"` and use a longer client timeout.
- [x] Local key check script `npm run check:key` works for local keys: without a key it prints a clear instruction (exit 1); with a fake key Google replies 400 "API key not valid" and the key is not printed.
- [ ] Owner action (optional, for local checks): save the key in Freebuff Settings -> Project settings -> Secrets as `GEMINI_API_KEY` (the script accepts that name and `GEMINI_CYBERWEAR_API`). The Worker already reads `GEMINI_CYBERWEAR_API` from the site secret; no need to duplicate it in Sites unless the owner prefers the name `GEMINI_API_KEY`.
- [ ] Owner action: in Sites -> Skydriver -> Manage site -> Variables add `GEMINI_MODEL` = `gemini-3.8-flash`, so Phase 4 has the model name.
- Model facts checked in Google docs on 25 Dec 2026: `gemini-3.8-flash` takes text, image, video, audio and PDF input, supports function calling and structured outputs, and is free of charge on the Free tier; free limits are per project and shown at https://aistudio.google.com/rate-limit.
- [x] Memory and storage plan written in `MEMORY_PLAN.md`: Hy-Memory and SimpleMem are Python programs and cannot run inside our Worker; we take their ideas (atomic facts, layers, reconciliation, recall) and build a small memory layer in our Worker with D1 + R2 after Phase 6. No memory code added yet.

## Phase 4 checklist

- [x] `POST /api/agent` (`worker/agent.ts`) calls Gemini `generateContent` with the model from `GEMINI_MODEL` and the key from `GEMINI_API_KEY` (fallback `GEMINI_CYBERWEAR_API`). Low thinking (`thinkingLevel: "LOW"`), `maxOutputTokens: 2048`, 45 s server timeout, 60 s client timeout.
- [x] Tools from section 4 (web only, 10): `ask_user`, `finish`, `open_url`, `dial`, `draft_sms`, `draft_whatsapp`, `draft_email`, `open_maps`, `create_calendar_file`, `save_note`. Every tool call is validated with zod (`worker/tools.ts`); phone numbers are normalized; links must be https.
- [x] One model call per request; one validated tool call or text returned. More than one tool call, unknown tool, bad args, blocked prompt, empty reply, timeout and 429 give clear error codes. 429 passes to the user and is never retried. Google error bodies and the key are never sent to the client.
- [x] Limits: text 2000 chars, history 12 items (text only), image/audio 2 MB each, body 6 MB. No audio or image is stored by the Worker.
- [x] Model name is cleaned (trim, quotes, `models/`, lower case). Missing/invalid model, rejected key and unknown model return 503 with clear codes.
- [x] App flow: text, image (downscaled JPEG) and voice (hold to talk, MediaRecorder picks a supported type; WebM/OGG/Opus/WAV sent as recorded; `audio/mp4` converted to 16 kHz WAV on the phone; 30 s and 2 MB limits) go to `/api/agent`.
- [x] Replies show in the thread and are spoken with `speechSynthesis` (mute switch in Settings). `ask_user` shows the question; `finish` ends the task.
- [x] Action tools show the confirm card. Allow on `dial` opens `tel:<number>` with the number filled in (no automatic call), then sends the result back to the model; Cancel reports back too. Max 15 steps per task; STOP aborts the request, cancels the mic and speech, resets the step counter; a new task expires old pending cards.
- [x] Unit tests with a mocked model: 25 brain tests + 6 worker route tests (31 total). typecheck 0, build 0, `wrangler deploy --dry-run` 0.
- [x] Preview deployed: `skydriver-preview-20261226-phase4b`. Live checks: `/api/health` 200, `GET /api/agent` 405, `POST /api/agent` 503 `model_not_configured` (owner must fix `GEMINI_MODEL`).
- [x] Browser check at 390 x 844 with a mocked `/api/agent`: "Call 0780000000" shows the card "Call 0780000000 / Phone dialer / 0780000000"; Allow marks it Allowed, clicks the `tel:0780000000` link, shows the notice, then the `finish` reply. No page errors, no horizontal overflow.
- [x] Real live gate (26 Dec 2026): `GEMINI_MODEL` fixed with `sites_setup`. `gemini-3.8-flash` gave HTTP 503 UNAVAILABLE ("high demand") from Google; `gemini-helium` gave the `dial` tool call in 4.55 s. Cloud browser live: card -> Allow -> `tel:0780000000` link clicked -> notice -> model reply "I opened the dialer...".
- [ ] Phone check: real dialer, microphone recording (Android WebM, iPhone MP4 -> WAV), image input. The VM cannot test these.
- Note: a short temporary diagnostic exposed Google's error text (deploys `debug1` to `debug3`, removed in `phase4b`; one more diagnostic `debug4` on 26 Dec, removed in `phase4c`); it showed the `GEMINI_MODEL` secret held a key-like value. See O-1 and O-3 in `record.md`.

## 3D UI redesign (26 Dec 2026)

- [x] Applied the 3D handover (`skydriver-3d-ui-combo.txt`): `src/styles/tokens.css`, `src/styles/spatial3d.css`, `Orb3D`, `ActionCard3D`, glass topbar with step badge and always-visible STOP, aurora backdrop + grid floor, chat bubbles, command dock, glass settings modal, new icons. Real brain and device history kept; handover mock brain and second IndexedDB not used.
- [x] Checks: typecheck 0, 96 tests pass, build 0, `build:site` 0. Cloud browser 390 x 844: light and dark, settings, 48 px targets, no horizontal overflow; screenshots checked.
- [ ] Not built from the handover (T-15): bn/rw/sw locales, 18+ privacy modal (Phase 6), multi-session history drawer.

## Phase 5 checklist

- [x] `src/lib/policy.ts`: pure policy engine for section 4 rules: blocked text (payments, money transfers, PIN/password/OTP/CVV/banking details, banking apps, security settings), tool risk (automatic/confirm/blocked, unknown tool blocked, non-https link blocked), hostile text check (`checkUntrustedText`; Phase 7 screenshots will use it), safe URI check (https, tel, sms, mailto), URI builders, `.ics` builder, tool result wording that never says "sent".
- [x] `src/lib/actions.ts`: real web actions: dial, open_url, draft_sms, draft_whatsapp, draft_email, open_maps, create_calendar_file (.ics download), save_note (device notes in IndexedDB). Nothing sends or pays.
- [x] `src/lib/actionLog.ts`: device action log (proposed, approved, cancelled, expired, handed_off, failed; newest 100).
- [x] App wiring: blocked user text stops before the model; second policy check at Allow; card failure state; notices; result back to the model. Worker prompt: never claim a message was sent or a call made.
- [x] 65 new policy tests in `src/lib/policy.test.ts`; total 96 tests pass. typecheck 0, build 0, `build:site` 0.
- [x] Preview `skydriver-preview-20261226-phase5b`. Cloud browser checks: blocked text (0 API calls, orb "Policy Shield Triggered"), live WhatsApp draft (Allow -> `wa.me` link -> notice -> reply), live note (note saved in IndexedDB; follow-up model call timed out once).
- [ ] Phone test (T-16): real dialer tap, SMS/WhatsApp/email draft open, maps, calendar download, note. Re-check 26 Dec 2026 at 390 x 844 touch viewport with mocked `/api/agent`: all 8 action links built correctly and notices shown; blocked text used 0 API calls. Live shared-key call in the mobile browser returned 429 `rate_limited`, so live action checks did not run.
- [x] T-17 checked: after a burst of test calls the free tier throttled answers (45 s timeouts), then returned fast 429 `rate_limited`. The Worker passes 429 to the user and never retries. Temporary 90 s timeout deploy (`debug5-timeout`) got the 429 at once; reverted to 45 s, clean preview `phase5c`. Keep test calls spaced out and check https://aistudio.google.com/rate-limit in Phase 6.

## Phase 6 checklist

- [x] D1 `DB` and R2 `FILES` bindings added to preview with `sites_setup add_storage` (26 Dec 2026); deploy attaches them. R2 unused until Phase 6b.
- [x] `worker/limits.ts`: device token SHA-256 hash only; D1 tables `devices`, `usage` (created on first use); per-device daily limit default 20, global daily limit default 200; atomic upserts; UTC day reset; `retry-after` seconds; optional env limits `DEVICE_DAILY_LIMIT` / `GLOBAL_DAILY_LIMIT`.
- [x] `worker/index.ts`: `POST /api/agent` gate: same-origin, device token required, own key header (`x-gemini-key`) skips shared counter, limits run after request/config checks and before the model call; 429 `device_limit` / `global_limit`; 503 `storage_unavailable` if D1 missing or fails.
- [x] App: device token (`src/lib/device.ts`), own key saved on the phone only (`src/lib/ownKey.ts`, IndexedDB `kv` `geminiKey`), Settings own-key section with Google AI Studio link, first-run 18+ privacy notice (`PrivacyModal.tsx`) also readable from Settings, new error texts and locale keys, CSS.
- [x] No audio or image storage added; upstream error text and keys are never sent to the client.
- [x] Tests: 113 pass (agent 28, worker route 12, limits 8, policy 65). typecheck 0, build 0, `build:site` 0.
- [x] T-7: Sites manifest has no cron field; no cron needed yet; protected `/api/cron` fallback noted for Phase 6b if the owner wants scheduled backups.
- [ ] Phone test (owner): first-run 18+ modal, save an own free Gemini key in Settings and send a task, remove the key, check history/privacy text. VM cannot test a real phone. Re-check 26 Dec 2026 at 390 x 844 touch viewport: privacy modal, Accept + reload, Settings invalid/save/prefill/Remove, privacy review modal, mocked `device_limit` message, and `x-gemini-key` header without key in body all passed; no overflow, no page errors. Real own key call and real phone still open.
- [x] Live preview check after deploy (`phase6d`, bundle `index-B-CLL7Se.js`): `sites inspect` shows `DB`, `FILES`, `GEMINI_API_KEY`, `GEMINI_MODEL`, published; curl: no token 400 `device_token_required`, other origin 403 `forbidden_origin`, bad own key 400 `bad_request`, shared-key call 200 `dial` tool call in 21.6 s; root and manifest 200. Browser: privacy modal on first load, Accept + reload, Settings own-key invalid/save/prefilled/remove, privacy review modal, 48 px targets, no overflow, no page errors.
- Note: `IDEA_SCOPE.md` records what we took from the screenshots (BYOK, pause window, budgets, hashed device id) and what needs native code (Phase 7/8). T-18 notes the later free LLM fallback keys.

## Files created in Phase 1

Runtime: `package.json`, `package-lock.json`, `index.html`, `vite.config.ts`, `vitest.config.ts`, `tsconfig.json`, `tsconfig.worker.json`, `wrangler.toml`, `.gitignore`.
App: `src/main.tsx`, `src/App.tsx`, `src/i18n.ts`, `src/locales/en.json`, `src/styles.css`.
Worker: `worker/index.ts`, `worker/index.test.ts`.
Docs: `NOTES.md`, `THIRD_PARTY.md`, `PROGRESS.md`.

## Hosting (Freebuff Sites)

- Site name: Skydriver. Site ID: `7cd547df-5cce-4086-9022-b18fb0bc3601` (do not lose it; kept in this file only).
- Preview URL: https://skydriver-itl0eo-preview.freebuff.site (deployed and published 22 Dec 2026; Phase 2 build deployed 22 Dec 2026, requestId `skydriver-preview-20261222-phase2`; renamed build deployed 25 Dec 2026, requestId `skydriver-preview-20261225-rename`; clean Phase 3 build deployed 25 Dec 2026, still `published: true`).
- Preview secrets (26 Dec 2026): `GEMINI_API_KEY` (secret, created 25 Dec 2026) and `GEMINI_MODEL` (stored as a secret by the owner 26 Dec 2026, but currently holds a key-like value instead of the model id; fix per O-1 in `record.md`). `GEMINI_CYBERWEAR_API` was deleted by the owner on 26 Dec 2026. Production has no secrets yet.
- Phase 4 preview deploy: `skydriver-preview-20261226-phase4b` (26 Dec 2026). Temporary diagnostic deploys `debug1` to `debug3` were replaced by `phase4b`.
- Live preview check after the Phase 2 deploy: `/` 200 with the new app assets, `/sw.js` 200, `/manifest.webmanifest` 200, `/api/health` -> `{"ok":true,"name":"sidekick"}`, `/api/nope` 404. In the browser tab (before the 25 Dec rename): title "Sidekick", PWA UI shown, service worker registered.
- Production URL (not deployed yet): https://skydriver-itl0eo.freebuff.site
- Freebuff Sites does not deploy Wrangler `[vars]`. Removed from `wrangler.toml`. Runtime values like `GEMINI_MODEL` go in Sites -> Manage site -> Variables. Secrets go in Sites -> Secrets.
- Deploy manifest: `freebuff-site.json` (entrypoint `site-dist/index.js`, assets `dist/`). Rebuild with `npm run build:site` before a Sites deploy. `site-dist/` is git-ignored.
- Preview is on the free plan; the owner wanted a link like `Skydriver.freebuff.com`. Freebuff Sites gives `skydriver-<random>.freebuff.site`; a custom subdomain cannot be chosen here.
- Phase 6 storage (26 Dec 2026, preview): D1 binding `DB` and R2 binding `FILES` added with `sites_setup add_storage`; the next deploy attaches them. Preview secrets: `GEMINI_API_KEY`, `GEMINI_MODEL` = `gemini-helium`. Optional env limits: `DEVICE_DAILY_LIMIT` (default 20), `GLOBAL_DAILY_LIMIT` (default 200). No secrets are needed for D1/R2.

## Android-first plan checklists

### Step 1: Foundation (27 Dec 2026)

- [x] `masterbuild.md` created (source of truth for the Android-first five-step plan; it was missing before).
- [x] Capacitor 9.2.1 added (`@capacitor/core`, `@capacitor/android`, `@capacitor/cli`); root `capacitor.config.ts` (`com.skydriver.app`, `webDir: "dist"`); local `android/` generated (minSdk 26, targetSdk 37, AGP 9.4.1, Gradle 9.8.2).
- [x] Web UI native API support: `src/lib/api.ts` (`window.SKYDRIVER_API_BASE` -> `VITE_API_BASE` -> same origin; native header `x-skydriver-client: native`); service worker skipped in native shell; all client `/api` fetches use `apiFetch`.
- [x] Worker native CORS allowlist for Capacitor local origins with the native header; preflight 204; token/daily limits unchanged; 4 new tests (129 total pass).
- [x] Android manifest microphone permissions (`RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, optional mic feature); runtime request handled by Capacitor's WebChromeClient.
- [x] Local build/sync checks: typecheck 0, 129 tests pass, build 0, build:site 0, `VITE_API_BASE=... npm run build && npx cap sync android` 0.
- [x] Preview redeployed (`android-shell-20261227-0150a`) with native API base + CORS; live health 200, native preflight 204, native POST 400+CORS, unmarked localhost 403.
- [x] GitHub Actions workflow `.github/workflows/android-debug.yml` builds the debug APK, uploads artifact, publishes release `android-debug-latest`. Final run `52040895903` succeeded; APK 4,907,637 bytes, SHA-256 `e8a0279cc2eb69c27bdc011c26cacfb639eb8a832c9fcf3133ca613c75e7952c`. Download: https://github.com/Shahadat77456/skydriver/releases/download/android-debug-latest/skydriver-debug.apk
- [ ] Owner real-phone test: install the debug APK, check loading/greeting, consent popup, one text task, mic permission prompt, one voice task, STOP. Report phone model, Android version, pass/fail.
- [ ] Step 2 (Phone control: Kotlin `AccessibilityService` plugin) starts only after owner reports Step 1 pass and sends `next`.
- Note: repo has only `masterbuild.md`, workflow, and `android-shell/` committed via GitHub integration. Full source and root `android/` are local/uncommitted; the CI shell fetches the deployed web build (`SKYDRIVER_WEB_URL`) and injects the API base. No paid tools used; debug APK only.

## Phases

- Phase 1: Skeleton and study — gate passed (22 Dec 2026), waiting for `next`.
- Phase 2: PWA interface — done (22 Dec 2026), axe 0 violations; Lighthouse CLI pending. Phase 2 build deployed to the preview site on 22 Dec 2026.
- Phase 3: AI key (owner action) — gate passed (25 Dec 2026): key in preview site secret `GEMINI_CYBERWEAR_API` works, model `gemini-3.8-flash`, function calling OK.
- Phase 4: Brain (`POST /api/agent`) — gate passed (26 Dec 2026) with `gemini-helium`; `gemini-3.8-flash` returned 503 high demand.
- Phase 5: Policy engine and web actions — built and on preview (26 Dec 2026); gate pending owner phone test.
- Phase 6: Limits, own key, privacy — built and on preview (`phase6d`, 26 Dec 2026); gate pending owner test (T-19).
- Phase 6b: Memory (facts, summaries, events, device settings, R2 backup) — built in code (26 Dec 2026); not deployed yet; tests pass. Plan: `MEMORY_PLAN.md`.
- Later (paid): persona studio and memory export — not started. Plan: `record.md` (T-9).
- Phase 7: Screen help without native code — not started.
- Phase 8 / Android-first Stage 1 App: shell, Android speech recognition plugin, and debug APK published by GitHub Actions (27 Dec 2026); real-phone gate pending. Stages 2-5 (phone control, AI action loop, code-enforced safety, WhatsApp job) not started; average stage gate waits for owner OK.
- Phase 9: Recipes — built 28 Dec 2026 (device-only recipes, replay without AI, Allow every step); owner phone test pending.
- Phase 10: Test and publish — not started; waits for owner OK. Checklist in `masterbuild.md`.

## Secrets

No key in this workspace on 25 Dec 2026 (no `.dev.vars`, no Gemini/cyberwear variable in the command environment). The key is stored as a preview **site secret** `GEMINI_CYBERWEAR_API` on Skydriver (created 25 Dec 2026). Never put keys in chat, in the repo, or in `wrangler.toml`.

## Extra plan requested by the owner (25 Dec 2026)

Memory built on the ideas of Hy-Memory and SimpleMem, with Cloudflare Workers + D1 + R2 and no Supabase. Full plan: `MEMORY_PLAN.md`. It is scheduled for Phase 6 (storage) and a new Phase 6b (memory). Nothing is built yet.

## AI reliability and limits (27 Dec 2026)

- Root cause of slow and failed shared-key calls: Google's free Gemini tier throttling (2.8 s `502 upstream`, one 32.6 s success, then 20 s timeouts and `429 rate_limited` in a burst). Not our code.
- Worker: 20 s timeout per model attempt, one safe retry on timeout, network error or 500/502/503/504; no retry on 429/4xx; only the read-only model planning call is retried. App messages for `timeout` and `upstream` are clear and say nothing was sent or paid.
- Limits: new per-network daily cap in D1 (IP hash, default 60/day, `IP_DAILY_LIMIT`) stops new device tokens on one network from bypassing the limit; new error `ip_limit` (429). Blocked requests (origin, token, policy, device/IP/global limit) are covered by tests that assert the model is never called.
- Qwen backup: disabled by default (`ALIBABA_BACKUP_ENABLED=true` needed); only used on shared-key failure; hard daily backup cap `QWEN_BACKUP_DAILY_LIMIT` (default 20) in D1 before any backup call. Secrets to add in Sites -> Skydriver -> Secrets: `ALIBABA_API_KEY`; variables: `ALIBABA_BACKUP_ENABLED=true`, optional `ALIBABA_MODEL`.
- Stage 0 safety fixes (27 Dec 2026, preview `stage0-safety-20261227-1`): live `DEVICE_DAILY_LIMIT=1` test passed (request 1 reached the model, request 2 got `429 device_limit` with `retry-after`). Fixed the Qwen backup so it never runs after our own device/IP/global limit; Qwen/OpenRouter/Groq now use the same PocketPilot safety prompt as Gemini; Qwen backup is one 15 s attempt so total stays inside the 60 s app limit. Typecheck 0, 165 tests pass, `build:site` 0. Owner: remove `DEVICE_DAILY_LIMIT` from preview (normal limit 20).
- Live preview (`ai-reliability-20261227-1`): 2 requests after deploy: 200 in 37.1 s (retry succeeded), 504 in 41.2 s. Ten back-to-back harmless requests: 1x 502, 1x 504, 8x 429 `rate_limited` (Google free-tier throttle); 0 successes.
- `DEVICE_DAILY_LIMIT=1` not present on preview (second request still reached Gemini); owner to add it under preview Variables before the 429 `device_limit` live test.

**AI layer staged work (28 Dec 2026):** Stage 0 safety fixes built and deployed to preview (`stage0-safety-20261227-1`); live `DEVICE_DAILY_LIMIT=1` test passed (owner must remove that preview secret to restore limit 20). Stage 1 study of deepseek-harness done, no code changes: see `docs/harness-study.md` for the comparison and the proposed Stage 2 upgrades (one tool registry, shorter context, safe resume, per-task logs). Waiting for owner OK before Stage 2.

**Stage 2 upgrades built (28 Dec 2026, preview `stage2-upgrades-20261228-1`):** A one tool registry (`shared/toolCatalog.ts`), D per-task logs (response headers + local task log + D1 daily provider/outcome counters), B shorter context (12 items / 6000 chars + on-device summary, server 8000-char trim), C safe resume (on-device task journal, pending cards expire on reload, Continue sends only the recorded result). Worker now ignores the leftover preview secret `DEVICE_DAILY_LIMIT` (override renamed `DEVICE_DAILY_LIMIT_OVERRIDE`), so normal limit 20 is back. Typecheck 0, 189 tests pass, `build:site` 0. Live: health 200, new bundle, two requests same token gave `rate_limited` twice (not `device_limit` 1). Not phone-tested. Waiting for owner OK before Stage 3.

**28 Dec 2026 batch (Stage 5 plan, cleanup, limits, iPhone guide, Phase 9 recipes, backup/build):** Stage 5 plan written in `masterbuild.md` (not built; WhatsApp waits for owner approval after Stage 4 phone pass). Cleanup: blood-browser and Obscura docs/VM tasks removed; no browser server; Android uses the app WebView + `@mozilla/readability` with Capacitor's native HTTP bridge; Apple fee/Mac/native iOS app removed from the plan; sales and paid export left for later. Limits: shared-key 429 gets one short wait + one retry then safe stop with a clear message; own-key 429 rotates without Worker retry; AI calls counted per task (header badge + task log); Qwen stays optional/off. iPhone: skippable guide (Add to Home Screen, Siri shortcut hidden until iCloud link, Apple's Voice Control); `#q=` fills the input only, never sends, then clears. Phase 9 recipes: save a finished task's steps, replay in Settings without AI, every step still needs Allow; phone steps stay test-screen-only. Checks: typecheck 0, 214 tests pass (11 files), build 0, secret scan clean; full source pushed to the private repo `main` (snapshot commit `74b654b`, workflows commit `f104aeb`); APK rebuilt from the pushed commit by run `52233707450` (success): `skydriver-debug.apk` 4,917,619 bytes, SHA-256 `10400982ce3ce4089565771f0facdb8592cc8c1e07e6cc95b5c15c41906ebb2a`. Owner phone tests pending: Stages 1-4, iPhone guide, recipes. Tasks 6 (header toggle) and 7 (floating assistant) wait for the owner's phone pass and OK. No production deploy.

**Stages 3 + 4 built (28 Dec 2026, preview `stage3-safety-20261228-2`):** Stage 3 AI phone action loop: 5 phone tools in the shared catalog (`phone_open_app`, `phone_tap`, `phone_type`, `phone_scroll`, `phone_back`) offered only when the Android app sends `phoneControl: true`; new Settings toggle "Let chat use phone control (test screen only)", off by default; current screen sent as numbered text data; after Allow `phoneRunner` verifies the fresh screen and element, runs one step, reads again; stop after 15 steps or 2 failures. Stage 4 code safety: phone tools blocked when toggle is off; only the built-in test screen package allowed; banking/payment apps blocked; password/PIN/OTP/card screens, hidden password fields and credential typing blocked; screens with instruction-like text blocked; STOP drops a step result if tapped mid-step; local action log and journal cover phone steps. Tests: typecheck 0, 197 pass, `build:site` 0. Live: health 200, final bundle `index-TSIHOOCa.js`; phoneControl request reached Google and returned `rate_limited` (free-tier throttle). Owner phone test of Stages 1-4 pending. Stage 5 (first approved WhatsApp message) not started and waits for owner OK after Stage 4 phone test. Product-direction map and phase cross-check added to `NOTES.md`; full phase report in `record.md` build log (28 Dec 2026).
