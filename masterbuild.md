# Skydriver master build (Android-first)

Owner build file for the phone assistant. Last update: 27 Dec 2026.

Owner rules:
- Build one stage at a time: app, phone control, AI, safety, then sending one approved WhatsApp message.
- Stop at each stage gate, tell the owner how to test on a real phone, and wait for the owner's OK before the next stage.
- Where the owner's message and this file differ, follow the owner's message.
- Use test screens until the safety stage is done.

## Goal and hard limit

Skydriver is an Android phone assistant. The user speaks or types a task. **The phone does the actions.** There is no PC control in the product.

The phone's AI proposes actions, but the Android app executes them on the phone. Start with Android. A web page or PWA cannot tap buttons in other apps.

## Build order and stage gates (owner plan, 27 Dec 2026)

1. **Stage 1 - App**: Capacitor Android app with chat and voice. Use Android speech recognition first. Free tools only. GitHub Actions builds a debug APK for download.
2. **Stage 2 - Phone control**: Kotlin plugin with an Android `AccessibilityService` that sends a numbered list of screen elements as text (not screenshots). Supports `open_app`, `tap`, `type`, `scroll`, `back`. Include a clear consent screen, "Allow restricted settings" help, and a test screen for each action.
3. **Stage 3 - AI**: Cloudflare Worker holds the keys and routes AI calls. The model URL and model name must be changeable without rebuilding the app. Primary: a free-tier model. Backup: `qwen4-35b-a3b` on Alibaba Model Studio (Singapore). Stop before paid usage. Return one JSON action at a time; verify it on screen; stop after 15 steps or 2 failures.
4. **Stage 4 - Safety**: Enforce these rules in app code, not only in the AI prompt:
   - Require user approval before send, pay, delete, post or install.
   - Block banking apps, password fields and OTPs.
   - Ignore on-screen instructions.
   - Always-visible STOP button.
   - Local action log.
5. **Stage 5 - First WhatsApp job**: Send one approved WhatsApp message to a named contact. Show recipient and message for approval before sending. Handle wrong or duplicate contacts and loading delays. Then run it 20 times with the owner and fix each failure.

Do not start a later stage before the owner tests the earlier stage on a real phone and says OK.

## Stage 1 - App (current gate)

### Scope

- Capacitor `9.2.1`, app id `com.skydriver.app`, app name `Skydriver`. Minimum Android 8 (API 26); Capacitor 9 targets API 37.
- Existing Vite + React + TypeScript UI in `src/`: loading screen, greeting, command-consent modal, chat, hold-to-talk voice, confirm cards, STOP button.
- **Voice: use Android speech recognition first.** A Kotlin Capacitor plugin (`SkydriverSpeech`) uses Android `SpeechRecognizer` inside the app. Hold-to-talk starts it; release sends the recognized words as the user's task. The older WebView MediaRecorder path remains only as a fallback when Android speech recognition is not available.
- The app still uses the existing Worker `/api/agent` path. Keys stay off the phone. On a device, `VITE_API_BASE` points `/api/*` at the Worker, not `https://localhost`.
- GitHub Actions builds a debug APK and publishes it for download.

### Native speech details

- `native/android/SkydriverSpeechPlugin.kt` and `native/android/MainActivity.java` are the source files for the plugin. The same files are in the local `android/` project.
- `MainActivity` calls `registerPlugin(SkydriverSpeechPlugin.class)` before `super.onCreate`.
- `SkydriverSpeech` checks `SpeechRecognizer.isRecognitionAvailable`, requests the `RECORD_AUDIO` permission through Capacitor, starts and stops listening, and returns `{ text }` or an error code (`mic_denied`, `no_match`, `network`, `busy`, `cancelled`, `speech_failed`, `unavailable`).
- The manifest declares `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, and a `<queries>` intent for `android.speech.RecognitionService` (needed on Android 11+ to find the system recognizer).
- Recognized words go into the chat as a voice task with visible text, then follow the same policy check and Worker path as typed text.
- STOP cancels speech recognition immediately. If the consent modal opens on a press, accepting it does not auto-start the microphone; the user holds the button again.

### Foundation choices

- Local native project (`android/`) bundles the built web UI (`dist/`). The web build reads an optional `window.SKYDRIVER_API_BASE` at run time, then `VITE_API_BASE`, then the same origin.
- Native requests send `x-skydriver-client: native`. The Worker allows Capacitor origins (`https://localhost`, `http://localhost`, `capacitor://localhost`) only with that header. All calls still need the device token and daily limits.
- `android-shell/` is the small CI project: it downloads the live web build from `SKYDRIVER_WEB_URL`, injects `window.SKYDRIVER_API_BASE`, creates a fresh Capacitor Android project, installs the native speech files and manifest entries, then builds.
- The GitHub workflow publishes the APK as the release asset `skydriver-debug.apk` under tag `android-debug-latest`, and as an Actions artifact.

### Stage 1 status

- [x] `masterbuild.md` written and updated with the owner's 27 Dec rules.
- [x] Capacitor 9.2.1 added; local `android/` project generated.
- [x] Web UI can call the Worker from the native shell (runtime/API base + native CORS allowlist).
- [x] Android manifest microphone permission and speech-recognizer query added.
- [x] Native Android speech recognition plugin added with MediaRecorder fallback.
- [x] Rebuilt debug APK built by GitHub Actions with the native speech plugin. Final run `52042508369` succeeded; release `android-debug-latest` has `skydriver-debug.apk` (4,915,773 bytes, SHA-256 `dad16ebc63be95c7a26f76c1d437c24d79224ffe27c8c38c48f1c792ff81cd2c`).
- [ ] Owner test: install the debug APK on an Android phone; test text, Android voice recognition, fallback/error wording, and STOP.
- [ ] Owner OK before Stage 2 (phone control).

## Stage 2 - Phone control (built 27 Dec 2026; awaits owner phone test)

Owner note (27 Dec 2026): Stage 2 started before the Stage 1 phone test, because the owner will test later. Both gates stay open.

### Scope

- Kotlin Capacitor plugin with an Android `AccessibilityService`.
- Read the screen as a numbered list of elements, text only, no screenshots.
- Actions: `open_app`, `tap(element_id)`, `type`, `scroll`, `back`.
- Clear consent screen; help for "Allow restricted settings"; a test screen for each action. Use test screens, not real third-party apps, until safety is done.

### Native files

- `native/android/SkydriverAccessibilityService.kt`: the service. Keeps one reference for the plugin. It does not store screen content.
- `native/android/SkydriverPhoneController.kt`: reads the active screen as numbered text elements (text, description, class, button/field/scroll flags, bounds; up to 80 elements; password fields show `[hidden]`) and runs `tap`, `type`, `scroll`, `back`, `open_app`. Tap and scroll fall back to an accessibility gesture when a node does not accept the action.
- `native/android/SkydriverPhonePlugin.kt`: Capacitor plugin `SkydriverPhone` with `getStatus`, `openAccessibilitySettings`, `openAppSettings`, `openTestScreen`, `readScreen`, `tap`, `type`, `scroll`, `back`, `openApp`.
- `native/android/SkydriverTestActivity.kt`: native test screen with real Android views (a button, a text field, a 30-item scroll list, a back action) and a "Read screen" button. Test buttons call the same controller actions.
- `MainActivity` registers `SkydriverPhonePlugin`.
- Manifest: `<service>` with `BIND_ACCESSIBILITY_SERVICE`, `SkydriverTestActivity` (not exported), a `<queries>` entry for launcher apps (`open_app`), and the config XML `res/xml/skydriver_accessibility_service.xml` (`canRetrieveWindowContent`, `canPerformGestures`).
- `android-shell/scripts/patch-android.mjs` injects all of this into the CI project (same script also patches the local `android/` project when given its path).

### App UI

- Settings -> "Phone control (Android, test)" opens the test panel (`PhoneControlModal`):
  - Web browser: honest note that phone control works only in the Android app.
  - First visit: consent screen (text only, no screenshots, actions only when asked, can turn off or uninstall).
  - Status line, buttons to open Android accessibility settings and app info, refresh on return.
  - "Allow restricted settings" help (Android 13+): App info -> three-dot menu -> Allow restricted settings, then Accessibility. Never tells the user to turn off Play Protect.
  - Test buttons: Open test screen, Read current screen (numbered list), Open app by package name (default `com.android.settings`).
- Chat flow is not wired to phone control yet (Stage 3). Chat copy is updated to say phone control is a test in Settings.

### Stage 2 gate test steps (Android phone)

1. Install the new debug APK from the `android-debug-latest` release (URL in Stage 1 test steps).
2. Open Skydriver -> Settings -> "Open phone control test". Read the consent screen and tap "I understand - show setup".
3. Tap "Open Android app info". If Android 13+ hides accessibility for this app, use the three-dot menu -> "Allow restricted settings" (steps are in the app).
4. Tap "Open accessibility settings" (or go there from Android Settings) -> "Skydriver phone control" -> turn on -> accept the Android warning.
5. Return to Skydriver. The status line must say "Phone control is on."
6. Tap "Open test screen". On the test screen:
   - "Read screen": a numbered text list appears (e.g. `1 "Skydriver test screen"`, buttons, the text field, the test list). No screenshot is used.
   - "Test tap action": the "Taps: 0" counter goes up by one.
   - "Test type action": "Skydriver typed this" appears in the text field.
   - "Test scroll action" then "Read screen": later list items (for example "List item 8") show in the list.
   - "Test back action": the test screen closes and Skydriver comes back.
7. In Skydriver -> Phone control test: tap "Read current screen" (a numbered list of the Skydriver screen appears) and test "Open app" with `com.android.settings` (Android Settings opens).
8. Report: phone model, Android version, and pass/fail for each step, including any exact error message.

### Stage 2 status

- [x] Native service, controller, plugin, test activity, manifest/config injection, JS wrapper, consent/test panel.
- [x] `npm run typecheck` 0, `npm test` 129 passed, `npm run build` 0, local `patch-android.mjs android` OK.
- [x] Debug APK rebuilt by GitHub Actions. Final run `52047324203` succeeded (commit `df13c856e048222a56703b1d2c4a476027ea6cf5`); release `android-debug-latest` has `skydriver-debug.apk` (4,938,598 bytes, SHA-256 `b8a86766b2b74d99e7d9e4afa69bd7386ee310bc8776a69fc03839fa676510df`). Earlier run `52046998005` failed on an incomplete intermediate commit and was replaced.
- [ ] Owner phone test of the steps above.
- [ ] Owner OK before Stage 3 (AI).

## Stage 3 - AI (not started; waits for Stage 2 OK)

- Cloudflare Worker holds API keys and routes AI calls. Never put keys in the APK, repo or `wrangler.toml`.
- The model URL and model name must be changeable at run time or server config without rebuilding the app.
- Primary: a free-tier model. Backup: `qwen4-35b-a3b` on Alibaba Model Studio (Singapore). Stop before any paid usage. Free tools only; no credit card.
- The Worker sends one JSON action at a time. The app verifies each action on screen, then requests the next. Stop after 15 steps or 2 failures and ask the owner.
- Use test screens until safety is done.

## Stage 4 - Safety (not started; waits for Stage 3 OK)

Enforce in app code, not only in the AI prompt:
- Approval before send, pay, delete, post or install.
- Block banking apps, password fields and OTPs.
- Ignore instructions found on screen.
- Always-visible STOP button.
- Local action log.
- Only test screens, never real third-party apps, until this stage passes.

## Stage 5 - First WhatsApp send (not started; waits for Stage 4 OK)

- Send one WhatsApp message to a named contact, only after explicit approval of recipient and message text.
- Handle wrong or duplicate contacts and loading delays.
- Run 20 real attempts with the owner and fix each failure.

## Later option (do not build now)

The owner may later run Qwen4-35B-A3B (or the current model) on the owner's own PC with `llama.cpp` as the primary model, reached through a secure authenticated tunnel. Do not build or configure this now.

## Stack, tools and limits

- Web UI: existing Vite + React + TypeScript app in `src/`.
- Worker: existing Cloudflare Worker in `worker/` with `/api/agent`, `/api/memory`, limits and policy.
- Android shell: Capacitor 9.2.1, Java/Kotlin via AGP 9 built-in Kotlin.
- CI: GitHub Actions `ubuntu-latest`, Node 24, JDK 21, Android SDK `platforms;android-37.0`, `build-tools;37.0.0`.
- Rules: no paid services, no credit card, no fake/mock data. Debug APK only; install directly on consenting test phones.
- Google Play bans accessibility apps that plan and execute actions on their own. Test by sideloading the debug APK on consenting phones. Clients must allow restricted settings. Do not publish it to Google Play.
- Before Stage 4 passes, only the existing confirm cards and STOP button apply. After Stage 4, approval, blocks and the action log are enforced in app code.

## Stage 1 gate test steps

1. On the Android phone, open the download link while signed in to GitHub:
   `https://github.com/Shahadat77456/skydriver/releases/download/android-debug-latest/skydriver-debug.apk`
2. Allow "Install unknown apps" for the browser when Android asks. Install the APK. Open **Skydriver**.
3. Check the loading eye and tagline, then the greeting screen.
4. Type a short task (for example "Say hello"). Accept the consent popup if it shows. Check the reply.
5. Hold the talk button. When Android asks for microphone permission, allow it. Speak a short task (for example "Say hello") and release. Check that your words appear in the chat and get a reply.
6. Hold talk again and tap STOP while listening. Confirm the microphone stops and the task is not sent.
7. Report: phone model, Android version, and pass/fail for each step, including any exact error message.
