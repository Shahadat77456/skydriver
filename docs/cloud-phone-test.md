# Cloud phone test plan

Date: 27 Dec 2026. The owner asked to test the built app on a cloud phone.

## Recommended free option: Android emulator on GitHub Actions

The repo already uses GitHub Actions to build the APK. GitHub's Ubuntu runners can run the Android emulator with hardware acceleration, and the free `reactivecircus/android-emulator-runner` action handles setup. This is a real Android system (AOSP image) in the cloud, free within the private repo Actions allowance, with no new account and no card.

Planned workflow (next Android step):

1. Check out the repo and install JDK 21 + Android SDK.
2. Use the emulator runner with an API 35/36 phone profile (Pixel 7 class), boot animation off.
3. Install the debug APK.
4. Smoke test with `adb`: launch PocketPilot, wait for the web UI, take a screenshot, check for crashes in `logcat`.
5. Enable the accessibility service with `adb shell settings put secure enabled_accessibility_services com.skydriver.app/com.skydriver.app.SkydriverAccessibilityService` and start the test screen; check "Phone control is on".
6. Save screenshots and logs as workflow artifacts (for example `pocketpilot-cloud-phone.png`).

Limits of an emulator: no real microphone speech, no real WhatsApp/contacts, no real phone hardware. Those still need the owner's real phone. The emulator checks that the APK installs, the UI renders with the new brand, and the accessibility service binds.

## Other services (need accounts, check quota before use)

- **Firebase Test Lab** (Google): runs a real cloud device; needs a Google/Firebase project and its free daily quota can change. Not set up.
- **BrowserStack App Live / LambdaTest / Appetize.io:** real or streamed phones with free trial minutes; sign-up needed and limits vary. Not set up.
- None of these can be created by the agent without the owner's login. The GitHub Actions emulator is the only option that uses the existing GitHub account.

## Status

- Plan written. Workflow not added yet.
