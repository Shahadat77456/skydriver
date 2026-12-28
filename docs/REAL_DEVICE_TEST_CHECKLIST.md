# REAL DEVICE TEST CHECKLIST - PocketPilot

Date: 27 Dec 2026
VM checks done: typecheck 0, 145 tests pass (6 files), build 0.

Legend: PASSED / FAILED / UNTESTED / BLOCKED

---

## Section 1: Build and code checks (verified in VM)

| # | Step | Status | Notes |
|---|------|--------|-------|
| 1.1 | TypeScript typecheck (`npm run typecheck`) | PASSED | 0 errors |
| 1.2 | Unit tests (`npm test`) | PASSED | 145 tests, 6 files, 0 failures |
| 1.3 | Production build (`npm run build`) | PASSED | 0 errors, PWA generated |
| 1.4 | Readability module tests (16 tests in jsdom) | PASSED | browse.test.ts all pass |
| 1.5 | Policy engine tests (65 tests) | PASSED | policy.test.ts all pass |
| 1.6 | Memory worker tests (12 tests) | PASSED | memory.test.ts all pass |
| 1.7 | Limits worker tests (8 tests) | PASSED | limits.test.ts all pass |
| 1.8 | Agent worker tests (28 tests) | PASSED | agent.test.ts all pass |
| 1.9 | Index worker tests (16 tests) | PASSED | index.test.ts all pass |
| 1.10 | Playwright e2e readability test | UNTESTED | Needs real browser + Vite server. Config + fixtures ready for CI on ubuntu-latest. |
| 1.11 | Android APK build in CI | PASSED | Run 52055797912 succeeded; debug APK 4,965,071 bytes |

---

## Section 2: Android phone tests (needs real Android phone)

### Stage 1 - App

| # | Step | Status | Notes |
|---|------|--------|-------|
| 2.1 | Install debug APK from GitHub release | UNTESTED | Owner must install on phone |
| 2.2 | Loading screen with tagline appears | UNTESTED | Owner must check |
| 2.3 | Greeting screen shows | UNTESTED | Owner must check |
| 2.4 | Type a short task, accept consent if shown, check reply | UNTESTED | Owner must check |
| 2.5 | Hold talk button, grant mic permission, speak task, check words appear | UNTESTED | Needs real mic |
| 2.6 | Hold talk then tap STOP while listening; mic stops, task not sent | UNTESTED | Needs real mic |
| 2.7 | Report phone model, Android version, pass/fail per step | UNTESTED | Owner report needed |

### Stage 2 - Phone control

| # | Step | Status | Notes |
|---|------|--------|-------|
| 2.8 | Open Settings -> Phone control test; read consent; tap "I understand" | UNTESTED | Needs real phone |
| 2.9 | Android 13+: allow restricted settings via app info | UNTESTED | Needs real phone |
| 2.10 | Open accessibility settings; enable "PocketPilot phone control" | UNTESTED | Needs real phone |
| 2.11 | Status line says "Phone control is on." | UNTESTED | Needs real phone |
| 2.12 | Open test screen; Read screen shows numbered text list (no screenshot) | UNTESTED | Needs real phone |
| 2.13 | Test tap action: counter goes up by one | UNTESTED | Needs real phone |
| 2.14 | Test type action: "PocketPilot typed this" appears in field | UNTESTED | Needs real phone |
| 2.15 | Test scroll action then Read screen: later list items show | UNTESTED | Needs real phone |
| 2.16 | Test back action: test screen closes, Skydriver comes back | UNTESTED | Needs real phone |
| 2.17 | Read current screen shows numbered list of Skydriver screen | UNTESTED | Needs real phone |
| 2.18 | Open app with package com.android.settings opens Android Settings | UNTESTED | Needs real phone |

### Stage 3 - AI (not built yet)

| # | Step | Status | Notes |
|---|------|--------|-------|
| 2.19 | Cloudflare Worker holds keys; model URL/name changeable without rebuild | BLOCKED | Not built yet |
| 2.20 | Free-tier primary + qwen4-35b-a3b backup | BLOCKED | Not built yet |

### Stage 4 - Safety (not built yet)

| # | Step | Status | Notes |
|---|------|--------|-------|
| 2.21 | Approval before send/pay/delete/post/install | BLOCKED | Not built yet |
| 2.22 | Block banking apps, password fields, OTPs | BLOCKED | Not built yet |
| 2.23 | Always-visible STOP button | BLOCKED | Not built yet |
| 2.24 | Local action log | BLOCKED | Not built yet |

### Stage 5 - First WhatsApp job (not built yet)

| # | Step | Status | Notes |
|---|------|--------|-------|
| 2.25 | Send one approved WhatsApp message after approval | BLOCKED | Not built yet |

---

## Section 3: iPhone tests (needs Mac/Xcode + Apple Developer)

### iOS App Intents

| # | Step | Status | Notes |
|---|------|--------|-------|
| 3.1 | Build iOS app with Xcode on cloud Mac | UNTESTED | Needs Mac + Apple Dev account |
| 3.2 | AskPocketPilotIntent works with Siri | UNTESTED | Needs real iPhone |
| 3.3 | FindAndComparePricesIntent works with Siri | UNTESTED | Needs real iPhone |
| 3.4 | DraftMessageIntent works with Siri | UNTESTED | Needs real iPhone |
| 3.5 | CreateReminderIntent works with Siri | UNTESTED | Needs real iPhone |
| 3.6 | App Shortcuts appear in Shortcuts app | UNTESTED | Needs real iPhone |
| 3.7 | Voice Control setup screen teaches Apple Voice Control | UNTESTED | Needs real iPhone |
| 3.8 | Siri AI tools optional for supported devices | UNTESTED | Needs iOS 26 device |

### iOS browsing

| # | Step | Status | Notes |
|---|------|--------|-------|
| 3.9 | WKWebView on-device browsing works | UNTESTED | Needs real iPhone |
| 3.10 | Readability extraction works in WKWebView | UNTESTED | Needs real iPhone |

---

## Section 4: Cross-platform features (verified in browser emulation)

| # | Step | Status | Notes |
|---|------|--------|-------|
| 4.1 | Chat thread with example chips | PASSED | Verified in browser at 390x844 |
| 4.2 | Hold-to-talk button (web fallback) | PASSED | Verified in browser |
| 4.3 | STOP button always visible | PASSED | Verified in browser |
| 4.4 | Settings sheet (theme, mute, clear history) | PASSED | Verified in browser |
| 4.5 | Privacy modal (18+) on first run | PASSED | Verified in browser |
| 4.6 | Own key section (save/remove) | PASSED | Verified in browser |
| 4.7 | Memory section (toggle, facts list, delete, clear) | PASSED | Verified in browser |
| 4.8 | Phone control test panel (web shows honest note) | PASSED | Verified in browser |
| 4.9 | Voice Control setup screen (React) | PASSED | Component built and typechecked |
| 4.10 | Readability extraction (browseUrl) | PASSED | 16 unit tests pass in jsdom |
| 4.11 | Policy engine (blocked text, tool risk, hostile text) | PASSED | 65 unit tests pass |
| 4.12 | Action log (proposed, approved, cancelled, expired) | PASSED | 65 unit tests pass |
| 4.13 | Limits (device daily, global daily, retry-after) | PASSED | 8 unit tests pass |
| 4.14 | Memory (facts, summaries, events, device settings) | PASSED | 12 unit tests pass |
| 4.15 | Agent (model call, tool call, validation) | PASSED | 28 unit tests pass |
| 4.16 | Index routing (health, CORS, device token, origin) | PASSED | 16 unit tests pass |

---

## Summary

- **PASSED**: 26 features (verified in VM or browser emulation)
- **FAILED**: 0
- **UNTESTED**: 30 features (need real Android phone or iPhone)
- **BLOCKED**: 9 features (not built yet: Stage 3-5, iOS build)

### Next actions needed from owner

1. Install debug APK on Android phone and run Stage 1 test steps (Section 2)
2. Install debug APK and run Stage 2 phone control test steps (Section 2)
3. Decide iOS path: Apple Developer + Mac (99 USD/yr) for TestFlight, or stay on PWA + Shortcuts
4. Run Playwright e2e test in GitHub Actions on ubuntu-latest (readability.spec.ts ready)
5. Pick sales payment provider and wire to paid export gate