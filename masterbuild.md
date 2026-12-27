# Skydriver master build (Android-first)

Owner build file for the phone-robot path. Last update: 27 Dec 2026.

Owner rule: one step at a time. Stop at each gate and wait for `next` after a real-phone test.

Where a step prompt from the owner and this file differ, follow the step prompt.

## Goal

Skydriver is a phone robot. The user speaks or types a task. The app does the task on the phone.

Start with Android. A pure PWA cannot tap buttons in other apps. iPhone control stays limited to Shortcuts for now.

## Build order (owner plan, 27 Dec 2026)

1. **Foundation**: Android-first app with Capacitor. Chat and voice web UI inside a native shell. Free tools only. GitHub Actions builds a debug APK for download.
2. **Phone control**: Capacitor plugin in Kotlin with an `AccessibilityService`. Read the screen as a list of elements. Support `open_app`, `tap(element_id)`, `type`, `scroll`, `back`. Add a clear consent screen, "Allow restricted settings" help, and a test screen for each action.
3. **AI brain**: Cloudflare Worker calls a free-tier LLM and keeps the API key off the phone. Send it the task and screen elements. Return one JSON action at a time. Re-read the screen after each action to verify it. Stop after 15 steps or 2 failures and ask the user.
4. **Safety**: Enforce rules in app code, not only in the AI prompt. Require user approval before sending, posting, paying, deleting or installing. Block banking apps, password fields and OTPs. Ignore instructions found on screen. Add an always-visible STOP button and a local action log.
5. **First client job**: Make "Send a WhatsApp message to a named contact" reliable. Show recipient and message for approval before sending. Handle wrong or duplicate contacts and loading delays. Run it 20 times with the owner and fix each failure.

Do not start a later step before the earlier gate is tested on a real phone.

## Stack and free tools

- **Web UI**: existing Vite + React + TypeScript PWA in `src/` (chat, voice, consent, confirm cards, loading screen).
- **Brain**: existing Cloudflare Worker in `worker/` with `/api/agent`, `/api/memory`, limits and safety policy. Free Gemini key stays in Sites secrets. Never put keys in the APK, repo or `wrangler.toml`.
- **Android shell**: Capacitor `9.2.1`, app id `com.skydriver.app`, app name `Skydriver`. Minimum Android 8 (API 26); Capacitor 9 targets API 37.
- **CI build**: GitHub Actions on `ubuntu-latest` with Node 24, JDK 21, Android SDK `platforms;android-37.0` and `build-tools;37.0.0`.
- **Rules**: no paid services and no credit card. Debug APK only. Install the APK directly on consenting clients' phones.
- **No fake data**: every feature stays real. If a secret, account or binding is needed, ask the owner with simple steps.

## Foundation choices (27 Dec 2026)

- The local native project (`android/`) bundles the built web UI (`dist/`) into the APK. Set `VITE_API_BASE` to the Worker URL when building for a device so `/api/*` goes to the server, not to `https://localhost`.
- Native requests send `x-skydriver-client: native`. The Worker allows Capacitor origins (`https://localhost`, `http://localhost`, `capacitor://localhost`) only with that header. All calls still need the device token and daily limits.
- The web build reads an optional `window.SKYDRIVER_API_BASE` at run time, then `VITE_API_BASE`, then the same origin.
- Android manifest asks for `INTERNET`, `RECORD_AUDIO` and `MODIFY_AUDIO_SETTINGS`. Capacitor asks the runtime microphone permission when hold-to-talk starts.
- `android-shell/` is the small CI project for the first APK. It downloads the live web build from `SKYDRIVER_WEB_URL`, injects `window.SKYDRIVER_API_BASE`, and bundles it in a fresh Capacitor Android project. This makes the first shell APK before the full source is pushed to GitHub.
- The GitHub workflow publishes the APK as the release asset `skydriver-debug.apk` under tag `android-debug-latest`, and as an Actions artifact.

## Limits to keep true

- A web page or PWA cannot tap buttons in other apps and cannot read a private Gmail inbox. Device control needs the Android AccessibilityService step. Gmail deletion needs a real Gmail connection or the native step.
- Google Play bans accessibility apps that plan and execute actions on their own. Test by installing the APK directly on a few consenting clients' phones. Clients must allow restricted settings. Some countries require a verified developer.
- A debug APK is for testing only. Do not publish it to Google Play.
- Before step 4, only the existing confirm cards and STOP button apply. After step 4, approval, blocks and the action log must be enforced in app code.

## Current gate: Step 1 Foundation

- [x] `masterbuild.md` written.
- [x] Capacitor 9.2.1 added; local `android/` project generated.
- [x] Web UI can call the Worker from the native shell (runtime/API base + native CORS allowlist).
- [x] Android manifest microphone permission added.
- [x] GitHub Actions workflow builds a debug APK and publishes it for download.
- [ ] Owner test: download and install the debug APK on an Android phone; open chat, allow microphone, send one text task and one voice task; report pass/fail, phone model and Android version.
- [ ] Real-phone test must pass before Step 2 (`next`).

## First-gate phone test steps

1. On the Android phone, open the download link while signed in to GitHub:
   `https://github.com/Shahadat77456/skydriver/releases/download/android-debug-latest/skydriver-debug.apk`
2. Allow "Install unknown apps" for the browser when Android asks. Install the APK. Open **Skydriver**.
3. Check the loading eye and tagline, then the greeting screen.
4. Type a short task (for example "Say hello"). Accept the consent popup if it shows. Check the reply.
5. Hold the talk button. Allow the microphone permission when Android asks. Speak a short task and release. Check the reply.
6. Tap STOP and confirm it stops.
7. Report: phone model, Android version, and pass/fail for each step.
