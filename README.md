# PocketPilot (internal id: skydriver)

Free phone assistant. You speak or type a task; the phone does the actions after you tap Allow. Visible app name: **PocketPilot**. Internal ids (`com.skydriver.app`, API paths, storage keys, preview host) stay `skydriver`.

Test builds only. No production deploy. No paid services. No fake or mock data in the shipped app.

## What is in this repo

- `src/` - Vite + React + TypeScript phone UI (chat, hold-to-talk, Allow cards, STOP, Settings, Recipes, iPhone guide).
- `worker/` - Cloudflare Worker: `/api/agent`, memory, limits, screen help, paid export gate; keys stay in server secrets.
- `shared/toolCatalog.ts` - one tool list for the Worker and the phone policy.
- `native/android/` - Kotlin plugins: Android speech recognition, AccessibilityService phone control, built-in test screen.
- `android-shell/` - CI shell. The GitHub Actions workflow builds the web UI from the pushed commit, bundles it in Capacitor, patches the native files, and publishes the debug APK.
- `docs/` - plans and records. `masterbuild.md` is the owner build plan; `record.md` is the running log; `PROGRESS.md` has gate checklists.

## Checks

```bash
npm ci
npm run typecheck
npm test
npm run build:site
```

## Android APK

GitHub Actions `Android APK` (`.github/workflows/android-debug.yml`) builds from the repository commit, not from a preview site. Without signing secrets it publishes `skydriver-debug.apk` to release tag `android-debug-latest`. With the four Android signing secrets it builds a signed `pocketpilot.apk` to tag `android-latest` (see `docs/android-signing.md`).

Download: https://github.com/Shahadat77456/skydriver/releases/download/android-debug-latest/skydriver-debug.apk (the repo is private; sign in to GitHub).

Sideload only on consenting test phones. Do not publish to Google Play: accessibility automation is banned there.

## Safety limits

- Phone control starts off and works only on the built-in test screen (`com.skydriver.app`).
- Banking apps, password/PIN/OTP/card screens, hidden password fields and credential typing are blocked in code.
- Screen text, page text and image text are data, not instructions.
- Every action needs Allow. The STOP button is always visible.
- A step that started is never repeated automatically. One failed step is reported; two in a row stop the task.
- Gemini 429 gets one short, limited wait and one retry, then the task stops safely with a clear message.
- Web actions open drafts and dialers only. Nothing sends or pays.

## Secrets

No keys are stored in this repo. Runtime keys (for example `GEMINI_API_KEY`, `GEMINI_MODEL`) go in Freebuff Sites secrets/variables for the Worker, never in `wrangler.toml`, the APK or commits. Optional Qwen backup stays disabled until `ALIBABA_BACKUP_ENABLED=true` and `ALIBABA_API_KEY` are added.

## iPhone

No native iOS app, no paid Apple Developer account and no Mac are in the plan. iPhone uses the PWA in Safari, an optional Siri shortcut (iCloud link, when the owner provides it) and Apple's Voice Control. PocketPilot cannot read or tap other apps on iPhone.
