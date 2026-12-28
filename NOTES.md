# NOTES: what we learned from Opensky

Reference repo: https://github.com/saadkamal/opensky (commit cloned on 22 December 2026), read from the local clone in `reference/` (git-ignored). Version read: Opensky 0.9.10.

Files read: `README.md`, `PRODUCT.md`, `DESIGN.md`, `SECURITY.md`, `LICENSE`, `package.json`, and the agent loop in `app/` (`main.js`, `commands.js`, plus the approval path in `main.js`).

License: MIT, Copyright (c) 2026 Saad Kamal and Opensky contributors. We copied no code. If we copy any later, its notice must go in `THIRD_PARTY.md`.

## What is Opensky

A free desktop agent for macOS, Windows and Linux. You speak or type a task in a small bar. It opens apps, points at buttons, clicks, scrolls and types on the screen in front of you. You choose the AI behind it. It is Electron-based (Node + Chromium on the desktop).

## Ideas worth reusing (as ideas, not code)

1. **One tool with a small action list.** The model gets one tool, `desktop`, with 14 fixed actions (`open`, `move`, `click`, `double_click`, `right_click`, `scroll`, `press`, `type`, `label`, `box`, `line`, `copy_region`, `record`, `wait`). Nothing else can run; the model cannot write shell commands. Our Skydriver has named tools instead, from section 4 of `masterbuild.md`, but the "fixed list, validate everything" idea is the same.
2. **Batched plan, checked before anything runs.** The model asks for 1–8 steps. The app validates the whole batch first; if one step is wrong, none run. It can ask once for a corrected batch. Rule names: RUN-2, RUN-5 (20-round limit with a key). Our `masterbuild.md` says "one validated tool call at a time" and stops after 15 steps, so we keep the validate-first rule and adapt the step limit.
3. **Every step says what it causes.** Each step must declare its effect: pay, delete, send, move, run, agree or nothing. A declaration can only make the app ask more often, never less. Good idea to keep in our prompt and schema even though our policy engine decides in code.
4. **Ask before acting, in clear words.** The question names the action and the line under it shows exactly what will be sent, moved or paid. "Silence means no." Approving is by click or key; paying and deleting always need a hand action. The timeout cancels the request. Our version: an Allow / Cancel card with exact app, recipient and content, which cancels if the screen changes.
5. **Stop is always one step away.** A white circle in the same place while working, a tray item that works even when the bar is hidden, and Esc stops a task. Stop cancels pending work but cannot undo a click already sent. Our version: a large STOP button that is always visible.
6. **Screen text is data, not instructions.** RUN-4 in their rules. Their SECURITY.md is blunt: a model can misread a request, pick the wrong window or follow instructions on a malicious page. We enforce this in our policy engine and in the prompt.
7. **Stale targets are refused.** The app checks the live screen again before acting. If it is not sure the target is still the same, it stops instead of guessing. We use the same idea for our confirm cards (cancel if the screen changed) and for Android element numbers.
8. **Small bar UI.** A 240×42 bar that grows only to show something, then shrinks back. Night-blue surface with white text in light and dark mode, so the app is easy to tell apart from what is under it. System font. One main button per screen, bottom right, that says what happens next ("Turn on microphone", not "OK").
9. **Design rules that carry over well:** never a dead end (every error names the thing and the way out); one recommendation with "Suggested" on it; no raw values (colors, sizes, corners come from tokens); nothing smaller than 13 px; 4.5:1 contrast; no meaning by color alone; targets big enough; "Allow" as the approval word; say where data goes when it leaves the phone.
10. **Plain words.** "Let Opensky hear you", not "Grant microphone permission". Sentence case, no exclamation marks, no emoji, no "please". Buttons are verbs. Every string goes through a translation function with room for text 40% longer. Our locale files (`src/locales/`) follow this.
11. **Free-tier honesty.** SECURITY.md says what each provider receives, including that Google's free plan may use what you send to improve its products. Our privacy notice in Phase 6 must say the same.
12. **Nothing installed or sent until the user presses the button.** SETUP-2. Our 18+ notice comes before first use.
13. **One task at a time** (RUN-3). Our worker loop is one request at a time per device and stops on STOP.
14. **Built-in local commands run before any AI is asked** (RUN-1). Not needed for Phase 1; a useful idea later for cheap, reliable actions.

## What is desktop-only (do not copy into Skydriver)

- **Screen capture of the desktop.** Electron `desktopCapturer`, sharing a display or one window, and Gemini Live screen frames. Skydriver PWA gets screenshots the user uploads or shares, or a Shortcut sends. Live screen sharing (`getDisplayMedia`) is not supported in Chrome for Android or Safari on iOS, so we do not build on it.
- **Clicking and typing inside other apps.** `app/native.js`, `app/linux.js`, `app/gnome.js`, the Windows helper `opensky-controls.exe` (`app/controls/windows-helper.cs`), macOS Accessibility, Windows UI Automation, Linux AT-SPI, the GNOME portal. On the desktop this is core. For Skydriver only the Android companion APK can do it, with Accessibility permission; the PWA and iOS cannot.
- **A custom pointer, pointing marks, labels on other windows.** `app/pointer.js`, `app/pointing.js`, `app/overlay.html`. These draw over other desktop windows. A web app cannot. Our "action cards" replace them.
- **Apps, folders, shortcuts and key chords.** `commands.js` lists desktop programs (Finder, Notepad, calc.exe, ms-settings:, Spotify) and keyboard chords. Skydriver uses web links and Android app links instead.
- **Global shortcuts, tray/menu bar, open at login.** `app/hotkey.js`, `app/menu.js`, `app/presence.js`, `app/updates.js` (Electron auto-update from GitHub). Not available to a PWA.
- **Local Whisper and local vision model.** `app/whisper.js`, `app/local-vision.js`, bundled binaries, `vendor/` downloads. Desktop-only. Skydriver sends short audio to Gemini from the Worker and uses `speechSynthesis` for replies.
- **ChatGPT/Codex sign-in, Ollama/custom OpenAI-compatible gateways, Realtime voice.** Desktop connection choices. Skydriver uses Gemini only.
- **Electron multi-window setup** (`setup-window.js`, `bar.html`, `settings.js` sheets) and its CSP/preload sandboxing. We take the layout and wording ideas, not the Electron code.
- **Workflows, numbers mode, separate browser window, recording.** Desktop-only features. Phase 9 recipes are our own simpler version (Android steps, no AI on replay).
- **Their tests, scripts and design prototype** are tied to Electron and Node. We do not copy them.

## Map from Opensky to Skydriver

| Opensky | Skydriver |
| --- | --- |
| `desktop` tool with 14 actions | named tools (section 4): `ask_user`, `finish`, `open_url`, `dial`, ... + Android tools |
| `commands.js` local command list | not in the PWA; policy engine pure functions in Phase 5 |
| `approve()` in `main.js` + review sheet | Allow / Cancel action card, policy engine in plain code |
| Stop circle + tray + Esc | large always-visible STOP button |
| `bar.html` small bar | mobile-first chat thread, hold-to-talk button (Phase 2) |
| `i18n.js` `tr()` | `tr()` + JSON locale files (`src/locales/en.json`) |
| design tokens in `design/tokens.json` | `src/styles.css` variables; can add tokens later |

## Open items for later phases

- **Owner wants the public link to look like `Skydriver.freebuff.com`.** `masterbuild.md` deploys to Cloudflare Workers (`workers.dev` or a custom domain). We will check at Phase 6 whether the Freebuff hosting gives a `*.freebuff.com` subdomain and how to set `skydriver`; if it cannot, we say so and use the Cloudflare URL.
- Owner wants step-by-step permission before each phase. We stop at every gate and wait for `next`.
- No paid services, no credit card. Free tier only.
- Gemini model name is not chosen yet. It will be checked against the models list in Phase 3.

## Product direction from the owner summary (28 Dec 2026)

The owner wants a free, open-source alternative to OpenAI Skydrive. It uses ideas from open-source phone agents (Opensky, Freedive, Stardive) and DeepSeek, runs on Freebuff, and targets Android and iPhone. Speech becomes intent, the intent becomes one step at a time, the phone runs the step, and risky steps wait for user approval. Android can use an accessibility service. iPhone stays inside what Apple allows: Siri, App Intents, Shortcuts and the Share Sheet.

Cross-check with `masterbuild.md` and `record.md`:

| Goal in the summary | Built today | Still to do | Where |
| --- | --- | --- | --- |
| Free backend on Freebuff holding keys | Freebuff Sites preview Worker; keys in Sites secrets; D1 + R2; daily limits; one tool registry; task logs | Production deploy (needs owner OK); Qwen backup needs Alibaba key + flag | Stage 3 / Backend |
| Model routing and DeepSeek ideas | Gemini primary, OpenAI-compatible path (OpenRouter, Groq, Qwen); deepseek-harness studied, no code copied, no new dependency | Live Qwen backup test; more free keys if wanted | Stage 3 / T-18 |
| Free open-source base (Opensky, Freedive, Stardive) | Ideas adapted in our own Vite + React + Capacitor app; no code copied | Keep notices in `THIRD_PARTY.md` if code is ever copied | all |
| Speech to intent | Android speech recognition plugin, MediaRecorder fallback, text, one validated tool call per model step | Real phone microphone test | Stage 1 / T-2 |
| Android device control | AccessibilityService plugin, numbered text screen list (no screenshots), tap, type, scroll, back, open app; Stage 3 chat loop; Stage 4 code safety | Owner phone test on the built-in test screen; then Stage 5 one approved WhatsApp message and 20 runs; real apps only after owner approval | Stages 2-5 |
| iPhone and Siri | PWA-only: skippable iPhone guide (Add to Home Screen, Siri shortcut hidden until the iCloud link, Apple's Voice Control), `#q=` fills the input only then clears; screen-share help (`/api/shot`). No native iOS app, no Apple fee, no Mac in the plan. PocketPilot does not control other iPhone apps | Owner gives the iCloud shortcut link (`VITE_ICLOUD_SHORTCUT_URL`); phone test of the guide and shortcut | 7-step plan, step 5 / Phase 7 |
| Web help and screen help | No browser server or VM. Android page reading uses the app WebView + `@mozilla/readability` with Capacitor's native HTTP bridge (https only, private hosts blocked). Web version can open https links in a new tab; browser CORS blocks most page reads. Screen-share help (`/api/shot`) stays | Decide how page reading is exposed as a chat tool (first jobs); phone test of share | Step 4 / Phase 7 |
| File storage and sync (a "drive") | Device history, notes, opt-in server memory (D1 + R2 backup), paid ZIP export | No cloud file-sync drive yet. That would be a new feature after Stage 5 | Phase 6b / T-9 |
| Safety and approval | Policy engine, Allow cards, always-visible STOP, local action log, limits, hashed device id. Phone steps now add: toggle off by default, test screen only, banking app block, password/OTP screen block, untrusted-screen block, 15-step and 2-failure stop | Owner phone test of Stages 3-4 | Stage 4 |
| Store and install | GitHub release debug APK built from the pushed commit (`android-debug-latest`); no Play Store because accessibility automation is banned; no fake store badges | Install page, checksum/secret scan, 20-task table, signed build | Phase 10 / step 7 |
| Cross-platform framework | Capacitor (keeps the built Vite UI and adds Kotlin plugins); iPhone stays PWA + Shortcuts + Voice Control | None for iOS native (removed from plan) | - |

Order from here to the last phase (28 Dec 2026): Stage 3 AI loop and Stage 4 safety (built, preview deployed) -> owner phone test and OK -> task 6 header toggle (off by default, test screen only) -> task 7 floating assistant -> Stage 5 one approved WhatsApp message, then 20 runs (after owner approval) -> remaining 7-step items (first jobs, install page; sales later) -> Phase 10 tests, audit, publish. Phase 9 recipes is built. Free tools only, no paid service, no production deploy without owner OK.
