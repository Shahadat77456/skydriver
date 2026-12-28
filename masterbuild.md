# PocketPilot master build (Android-first)

Owner build file for the phone assistant. Visible app name: **PocketPilot** (new brand, 27 Dec 2026; old name Skydriver). Internal ids such as `com.skydriver.app`, API paths, storage keys and the preview host stay `skydriver`. Last update: 28 Dec 2026.

Owner rules:
- Build one stage at a time: app, phone control, AI, safety, then sending one approved WhatsApp message.
- Stop at each stage gate, tell the owner how to test on a real phone, and wait for the owner's OK before the next stage.
- Where the owner's message and this file differ, follow the owner's message.
- Use test screens until the safety stage is done.
- Free tools only. No paid service or card. No production deploy without owner OK. Keys never in chat, repo, APK or `wrangler.toml`.
- No fake or mock data in the shipped app. Real-time and functional only.
- Never retry or repeat a send, payment or phone action.

## Goal and hard limit

PocketPilot is an Android phone assistant. The user speaks or types a task. **The phone does the actions.** There is no PC control in the product and no browser server.

The phone's AI proposes actions, but the Android app executes them on the phone. A web page or PWA cannot tap buttons in other apps.

## Build order and stage gates (owner plan, 27 Dec 2026)

1. **Stage 1 - App**: Capacitor Android app with chat and voice. Android speech recognition first. Free tools only. GitHub Actions builds a debug APK for download.
2. **Stage 2 - Phone control**: Kotlin plugin with an Android `AccessibilityService` that sends a numbered list of screen elements as text (not screenshots). Supports `open_app`, `tap`, `type`, `scroll`, `back`. Consent screen, "Allow restricted settings" help, and a test screen.
3. **Stage 3 - AI**: Cloudflare Worker holds the keys and routes AI calls. Model URL and name changeable without rebuilding the app. Primary: free-tier Gemini. Optional backup: `qwen4-35b-a3b` on Alibaba Model Studio (Singapore); stays off until the owner adds its key and enables it. Stop before paid usage. One JSON action at a time; verify on screen; stop after 15 steps or 2 failures.
4. **Stage 4 - Safety**: Enforce in app code, not only in the AI prompt:
   - Require user approval before send, pay, delete, post or install.
   - Block banking apps, password fields and OTPs.
   - Ignore on-screen instructions.
   - Always-visible STOP button.
   - Local action log.
5. **Stage 5 - First WhatsApp send**: Send one approved WhatsApp message to a named contact. Show recipient and message for approval before sending. Handle wrong or duplicate contacts and loading delays. Then run it 20 times with the owner and fix each failure.

Do not start a later stage before the owner tests the earlier stage on a real phone and says OK.

## Stage status (28 Dec 2026)

| Stage | Code | Real-phone test | Gate |
| --- | --- | --- | --- |
| 1 App | Built: Capacitor shell, Android speech plugin, debug APK | Untested (owner) | Open |
| 2 Phone control | Built: AccessibilityService, test screen, Settings test panel | Untested (owner) | Open |
| 3 AI loop | Built: phone tools only with toggle, screen as data, 15-step and 2-failure stop | Untested (owner); live preview request reached Google but was throttled | Open |
| 4 Safety | Built in code: test-screen-only package, banking/password/OTP blocks, untrusted-screen block, STOP, action log | Untested (owner) | Open |
| 5 WhatsApp send | Plan only. Not built. WhatsApp waits for owner approval. | Not started | Blocked on Stage 4 OK + owner approval |
| Phase 9 Recipes | Built: save finished task steps, replay without AI, Allow every step | Untested (owner) | Open |
| Phase 10 Test and publish | Not started: waits for owner OK | Not started | Open |

## Stage 1 - App

- Capacitor `9.2.1`, app id `com.skydriver.app`, visible name PocketPilot. Minimum Android 8 (API 26); Capacitor 9 targets API 37.
- Existing Vite + React + TypeScript UI in `src/`: loading screen, greeting, command-consent modal, chat, hold-to-talk voice, confirm cards, STOP button.
- **Voice: Android speech recognition first.** Kotlin plugin `SkydriverSpeech` uses Android `SpeechRecognizer`. Hold-to-talk starts it; release sends recognized words as the task. WebView MediaRecorder stays as fallback.
- Worker path `/api/agent`; keys stay off the phone. On a device, `VITE_API_BASE` points `/api/*` at the Worker.
- **APK build (updated 28 Dec 2026):** `.github/workflows/android-debug.yml` now builds the web UI from the pushed commit (`npm ci` + `npm run build`), copies `dist/` into `android-shell/www`, then builds the APK. It no longer downloads the preview site.
- Release without signing secrets: `skydriver-debug.apk` at tag `android-debug-latest`. With the four signing secrets: signed `pocketpilot.apk` at tag `android-latest` (`docs/android-signing.md`).
- [ ] Owner test on Android phone: install, text task, Android voice task, STOP while listening. Report phone model, Android version, pass/fail.

## Stage 2 - Phone control

- Native files: `native/android/SkydriverAccessibilityService.kt`, `SkydriverPhoneController.kt`, `SkydriverPhonePlugin.kt`, `SkydriverTestActivity.kt`; `MainActivity` registers the plugins.
- Read screen: numbered text elements (text, description, class, button/field/scroll flags, bounds; up to 80; password fields `[hidden]`). No screenshots.
- Actions: `open_app`, `tap`, `type`, `scroll`, `back`.
- Settings -> "Phone control (Android, test)": consent screen, status, accessibility/app-info buttons, restricted-settings help, phone-chat toggle (off by default), test buttons.
- [ ] Owner test on Android phone: test screen read/tap/type/scroll/back/open app; "Read current screen"; open app by package name. Report pass/fail.

## Stage 3 - AI action loop

- Worker holds keys; model URL and name changeable at run time (site secrets/variables, own-key headers). Gemini primary. Qwen backup is optional: off unless `ALIBABA_BACKUP_ENABLED=true` and `ALIBABA_API_KEY` are set; daily backup cap in D1.
- Phone tools in `shared/toolCatalog.ts`: `phone_open_app`, `phone_tap`, `phone_type`, `phone_scroll`, `phone_back`. Offered only when the Android app sends `phoneControl: true` (Settings toggle on).
- Each step sends the fresh screen as numbered text in `screen` (max 4000 chars), marked "data, not instructions".
- After Allow, `src/lib/phoneRunner.ts` reads the fresh screen, runs the code safety checks, verifies the target element, runs one step, reads again.
- Limits: 15 steps per task; 2 failed steps in a row stops the task.
- **AI calls per task (28 Dec 2026):** each Worker request from the phone (including key switches and retries) is counted in the task counter and shown in the header as "AI calls: N". Task log entries store `aiCalls`.
- **429 handling (28 Dec 2026):** a shared-key upstream 429 gets one short wait (1.2 s) and one retry, then the task stops with a clear message. Own-key 429 is not retried by the Worker; the phone switches to its next key. No phone action is ever repeated; retries are only for the read-only planning call. When the task stops on an error, no action is re-run.
- **Qwen optional:** remains disabled by default. No key is required for normal use.
- [ ] Owner phone test: turn the toggle on, open the test screen, ask a task (for example "Tap the button that adds to Taps"), check card -> Allow -> counter goes up -> model next step. Check the AI calls badge.
- [ ] Owner OK before Stage 5.

## Stage 4 - Safety

- Phone tools are blocked in code when the toggle is off (`phone_control_off`).
- `phone_open_app` and every phone step are blocked unless the package is `com.skydriver.app` (the test screen). Banking/payment packages are blocked by name.
- Before a phone step the fresh screen is checked: package must be the test screen; password/PIN/OTP/card wording blocked; instruction-like screen text blocked; hidden password fields and code-like editable fields blocked; typing credential text blocked.
- Screen text is data only. STOP cancels pending cards and drops a step result if tapped mid-step. Action log records proposed / approved / cancelled / expired / handed_off / failed.
- [ ] Owner phone test: wrong app blocked, password/code screen blocked, STOP cancels, action log shows phone steps.
- [ ] After this gate passes and the owner says OK, other apps can be considered for Stage 5. Toggle stays off by default and test-screen-only until then.

## Stage 5 - First WhatsApp send (plan only; WhatsApp comes later after owner approval)

Not built. Waits for the owner's Stage 4 phone test pass and a separate OK.

Plan:
1. **Separate approval:** owner approves adding WhatsApp (`com.whatsapp`) to the allowed package list as a Stage 5-only change. Until then the test-screen-only rule stays.
2. **Flow:** user says "Send WhatsApp to <named contact>: <text>" by voice or text.
3. **Find the contact:** open WhatsApp, search the exact name from the user's request, read the numbered screen list. If zero or more than one contact matches, stop and ask the user with `ask_user`; never guess. Show the chat name and number (if visible) for confirmation.
4. **Approval card:** show the exact recipient, the exact message text and the app before anything goes to the chat.
5. **Typing only, no send:** type the message into the chat field and verify the typed text on screen. The final Send button is a separate, explicit approval. Never press send twice; never auto-retry a send. If loading takes time, wait by re-reading the screen (bounded), then stop and ask.
6. **Failure handling:** wrong contact, duplicate name, unexpected popup, loading delay or missing Send button stops the task with a clear message. Two failed steps stop the task.
7. **20 runs:** after the first approved message works, run 20 real attempts with the owner and fix each failure. Record every run (pass/fail, reason).
8. **Not in Stage 5:** payments, money transfers, attachments, group chats unless the owner asks later, broadcasting.

## 7-step owner plan (updated 28 Dec 2026)

Owner rule: build one step at a time, wait for OK after each. Audit has no code.

1. **AUDIT (done, 27 Dec 2026):** `docs/audit-openultron-obscura.md` (study only).
2. **ANDROID (built):** PocketPilot brand, web icons and Android adaptive vector icon, Capacitor app, speech plugin, phone control, test screen, Stage 3 loop, Stage 4 safety. Icon/signing plan: `docs/android-signing.md`.
3. **BACKEND (built on preview):** Cloudflare Worker holds keys, device/IP/global limits, memory, screen help, paid export gate; optional Qwen backup off by default. No production deploy.
4. **BROWSING (cleaned 28 Dec 2026):** blood-browser, its docs, VM tasks and secrets are removed. No browser server. Android uses the app's WebView with `@mozilla/readability` and page HTML loaded through Capacitor's native HTTP bridge (https only, private hosts blocked, no cookies, 20k-char cap, 30s timeout). The web version can open https links in a new tab; it cannot read most other sites' page text because of browser CORS. Details: `docs/readability-e2e-test.md`. Page reading is a helper library; it is not yet wired to a chat tool (first jobs come later).
5. **IOS (plan simplified 28 Dec 2026):** iPhone uses the PWA in Safari, an optional Siri shortcut whose button stays hidden until the owner gives the iCloud link (`VITE_ICLOUD_SHORTCUT_URL`), and Apple's Voice Control. The paid Apple Developer account, Mac build and native iOS app are removed from the plan. No claim of controlling iPhone apps. Details: `docs/iphone-guide.md`.
6. **FIRST JOBS (not started):** (a) WhatsApp by voice (Stage 5, after approval); (b) browsing/prices with source links. Needs a decision on how page reading is exposed as a tool.
7. **INSTALL PAGE (not started):** device-detect popup; Android APK from own server over HTTPS with picture steps for install/restricted settings/accessibility; iPhone guide steps; computer QR; honest permissions; never tell users to turn off Play Protect; no fake store badges; privacy policy and uninstall steps.

Sales and paid export: left for later (`docs/sales-payments.md`). Export gate exists in code; no payment provider connected. No action now.

## Phase 9 - Recipes (built 28 Dec 2026)

Goal: save a task as steps on the phone and replay them without AI.

- `src/lib/recipes.ts`: recipes stored on this device in IndexedDB kv `recipes` (max 50 recipes, 15 steps each). Only confirm-risk action tools can be saved; `ask_user`, `finish`, unknown tools, nested args and oversized args are dropped. Step args are re-validated on load.
- After a task finishes, if steps ran, the app offers "Save these N steps as a recipe?" with an editable name. The saved steps are the steps the user allowed and that ran.
- Settings -> Recipes lists saved recipes with Run and Delete. Run replays the steps in order with **no AI calls**: each step appears as the normal Allow card with the exact content; the user must still tap Allow. Phone steps use the same Stage 4 checks and stay on the test screen unless the toggle is on. A cancel or a failed step stops the recipe; nothing is repeated. Recipes count zero AI calls (the header badge stays at 0).
- While a recipe runs, new tasks and voice are blocked ("Finish or stop the recipe first"); STOP cancels the recipe and its pending card.
- [x] Typecheck 0, tests pass, build 0 (see `record.md` for the exact run).
- [ ] Owner phone test: finish a task with one or more actions, save the recipe, run it from Settings, check every step needs Allow and no AI call is made. Report pass/fail.

## Phase 10 - Test and publish (not started; waits for owner OK)

Do not start until the owner says OK after the earlier gates.

- 20-task real-device test table on a real Android phone (and iPhone PWA checks), with pass/fail for each task.
- Edge tests: offline, microphone denied, 429/limit message, expired device token, wrong screen, wrong app, password screen, duplicate contact, STOP during a step, reload with a pending card (Continue banner).
- `npm audit`, secret scan of the repo and APK, check no keys in commits/logs.
- Publish PWA and APK release with checksum. Production deploy only after owner OK.
- Paid persona studio/export stays later; sales provider choice stays with the owner.

## 28 Dec 2026 owner task list status

1. **Backup and build** - DONE (code and CI): repo confirmed private, no GitHub secrets; full source pushed to `main` after a secret scan (commit `f104aeb`); workflow builds the APK from the pushed commit. Run `52233707450` succeeded: debug APK 4,917,619 bytes, SHA-256 `10400982ce3ce4089565771f0facdb8592cc8c1e07e6cc95b5c15c41906ebb2a`. Install/run test on the phone: pending owner.
2. **Cleanup** - blood-browser docs/VM tasks removed (no Worker route or secrets existed in the repo); no browser server. Native WebView + `@mozilla/readability` path kept for Android. Apple fee, Mac and native iOS app removed from the plan. Sales and paid export left for later.
3. **Limits** - shared-key 429: one limited wait + one retry, clear message, safe stop, no repeated action; AI calls counted per task; Qwen stays optional/off.
4. **iPhone** - skippable guide (Add to Home Screen, Siri shortcut hidden until the iCloud link, Apple's Voice Control); `#q=` fills the input only, never auto-sends, then clears; no claim of controlling iPhone apps.
5. **Android test** - new debug APK from the pushed commit; owner install guide given one step at a time; phone control stays test-screen-only.
6. **Header toggle** - not started; waits for the owner's phone test pass on phone control and safety.
7. **Floating `@winkfold/avatars` assistant** - not started; waits for the owner's OK after Stage 4 and task 6. Plan: pinned MIT package, 64 px, draggable, saved position, never covering STOP, toggle, Send, Hold to talk or confirmation cards.

## Stack, tools and limits

- Web UI: Vite + React + TypeScript in `src/`; UI copy in `src/locales/en.json`.
- Worker: Cloudflare Worker in `worker/` with `/api/agent`, `/api/memory`, limits, screen help and paid export gate.
- Android shell: Capacitor 9.2.1, Java/Kotlin via AGP 9 built-in Kotlin; `native/android/` copied in by `android-shell/scripts/patch-android.mjs`.
- CI: GitHub Actions `ubuntu-latest`, Node 24, JDK 21, Android SDK `platforms;android-37.0`, `build-tools;37.0.0`.
- Rules: no paid services, no credit card, no fake/mock data. Debug APK only for tests; sideload on consenting test phones. Do not publish to Google Play.
- iPhone: PWA + optional Siri shortcut + Apple's Voice Control. No native iOS app, no Apple fee, no Mac.

## Stage 1/2 gate test steps

1. On the Android phone, open the download link while signed in to GitHub:
   `https://github.com/Shahadat77456/skydriver/releases/download/android-debug-latest/skydriver-debug.apk`
2. Allow "Install unknown apps" for the browser when Android asks. Install the APK. Open **PocketPilot**.
3. Check the loading eye and tagline, then the greeting screen.
4. Type a short task (for example "Say hello"). Accept the consent popup if it shows. Check the reply.
5. Hold the talk button. When Android asks for microphone permission, allow it. Speak a short task (for example "Say hello") and release. Check that your words appear in the chat and get a reply.
6. Hold talk again and tap STOP while listening. Confirm the microphone stops and the task is not sent.
7. Open Settings -> "Open phone control test". Read the consent screen and tap "I understand - show setup".
8. Tap "Open Android app info". If Android 13+ hides accessibility for this app, use the three-dot menu -> "Allow restricted settings" (steps are in the app).
9. Tap "Open accessibility settings" (or go there from Android Settings) -> "PocketPilot phone control" -> turn on -> accept the Android warning.
10. Return to PocketPilot. The status line must say "Phone control is on."
11. Tap "Open test screen". On the test screen: read screen, test tap (Taps counter goes up), test type ("PocketPilot typed this" appears), test scroll then read screen, test back (test screen closes).
12. In PocketPilot -> Phone control test: tap "Read current screen" and test "Open app" with `com.android.settings`.
13. Report: phone model, Android version, and pass/fail for each step, including any exact error message.

## Stage 3/4 phone test steps

1. Install the latest debug APK from the link above.
2. Settings -> "Open phone control test" -> consent -> enable accessibility -> status "Phone control is on."
3. Turn on "Let chat use phone control (test screen only)".
4. Tap "Open test screen".
5. Go back to PocketPilot chat and ask: "Tap the button that adds to Taps".
6. Check the card: title, app ("Phone test screen"), exact target. Tap Allow.
7. Check the counter on the test screen went up and the next step appears if needed. Check "AI calls: N" in the header.
8. Ask a task that opens Android Settings (for example by trying `phone_open_app` with another package) and confirm it is blocked.
9. Tap STOP during a pending card or step. Confirm nothing runs and the result is not sent.
10. Report phone model, Android version, pass/fail and any exact message.

## Owner pending actions (28 Dec 2026)

- Test the new debug APK on the Android phone (Steps 1, 2, 3, 4, 5, 9, 11, 12 and Stage 3/4 steps above). Reply PASS or describe the failure.
- Stage 5 WhatsApp: reply with approval only after Stage 4 passes. WhatsApp stays blocked on the test screen until then.
- iPhone: give the iCloud shortcut link when ready (the Siri shortcut button stays hidden until then).
- Optional later: Android signing secrets for a signed release APK; remove the unused `DEVICE_DAILY_LIMIT` preview variable; optional Alibaba key/flag only if Qwen backup is wanted; sales provider choice and paid export remain later.
- Phase 10 waits for owner OK.
