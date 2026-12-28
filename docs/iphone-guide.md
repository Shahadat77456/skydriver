# iPhone guide

Date: 28 Dec 2026. iPhone support is PWA-only. There is **no native iOS app, no Mac build, and no paid Apple Developer account** in the plan.

## What the app shows on iPhone

When PocketPilot opens in Safari on iPhone or iPad (not already added to the Home Screen), it shows a skippable guide once. "Skip for now", the close button and "Done" all close it and remember the choice on this device. The guide opens again from Settings -> iPhone guide.

The guide has three parts:

1. **Add to Home Screen** - open PocketPilot in Safari, tap Share, scroll down, tap Add to Home Screen, then Add.
2. **Siri shortcut** - the button is hidden until the owner gives the iCloud shortcut link. To enable it, build the web UI with the build variable `VITE_ICLOUD_SHORTCUT_URL` set to the shortcut's https iCloud link. The shortcut should open PocketPilot with `#q=<text>`.
3. **Apple's Voice Control** - steps to turn on Apple's own Voice Control:
   1. Open Settings.
   2. Tap Accessibility.
   3. Tap Voice Control.
   4. Turn on Voice Control and follow the setup to choose a language.
   5. In any app, say "Show numbers" to see tappable numbers.
   6. You can turn Voice Control off at any time in Settings.

   Voice Control is Apple's setting. PocketPilot cannot turn it on for the user and does not use it for the user.

## `#q=` links

A link such as `https://<site>/#q=Call%20Sam` puts the decoded text into the task input only.

- It never sends the task.
- It never starts the microphone.
- After the text is placed, the app clears the `#q=` part from the address bar.
- The text is capped at 2000 characters. Other hashes are left alone.

The logic is in `src/lib/deeplink.ts` with tests in `src/lib/deeplink.test.ts`.

## What iPhone cannot do

PocketPilot cannot read or tap buttons in other apps on iPhone, and it cannot send WhatsApp, SMS or email for the user. It does not claim to control iPhone apps. Apple gives no public API for one app to control another app; VoiceOver and Voice Control belong to the user, not to PocketPilot.

## Files

- `src/components/IphoneGuide.tsx` - the skippable guide.
- `src/lib/deeplink.ts` - `#q=` parsing, clearing and the iCloud shortcut link check.
- `src/locales/en.json` - `iphone.*` strings.
