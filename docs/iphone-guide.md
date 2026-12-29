# iPhone guide

Date: 28 Dec 2026. iPhone support is PWA-only. There is **no native iOS app, no Mac build, and no paid Apple Developer account** in the plan.

## What the app shows on iPhone

When PocketPilot opens in Safari on iPhone or iPad (not already added to the Home Screen), it shows a skippable guide once. "Skip for now", the close button and "Done" all close it and remember the choice on this device. The guide opens again from Settings -> iPhone guide.

The guide has three parts:

1. **Add to Home Screen** - open PocketPilot in Safari, tap Share, scroll down, tap Add to Home Screen, then Add.
2. **Siri shortcut** - works without an iCloud link. The guide shows the steps to make the shortcut on the iPhone: Open Shortcuts, tap +, add "Dictate Text", add "Open URLs" with `<site>/#q=<Dictated Text>`, name it "PocketPilot". There is an "Open Shortcuts" button and a "Copy PocketPilot link" button. If the owner later gives an iCloud shortcut link, build the web UI with `VITE_ICLOUD_SHORTCUT_URL` set to it and the guide shows the direct "Add Siri shortcut" button instead.
3. **Apple's Voice Control** - steps to turn on Apple's own Voice Control and use it with PocketPilot:
   1. Open Settings.
   2. Tap Accessibility.
   3. Tap Voice Control.
   4. Turn on Voice Control and follow the setup to choose a language.
   5. Say "Open PocketPilot" to open the app.
   6. Say "Show numbers" to see tappable numbers, then say a number or a button name.
   7. In PocketPilot, say "Tap Talk" to start. Say "Tap Talk" again to send. A hold also works.
   8. Voice Control can open apps, go back, go to the Home Screen, tap items and swipe on iPhone by voice (for example "Open Maps", "Go home", "Go back", "Swipe up"). Say "Show commands" to see more.
   9. You can turn Voice Control off at any time in Settings.

   Voice Control is Apple's built-in feature. PocketPilot cannot turn it on or send Voice Control commands for the user. PocketPilot can open safe links and drafts when the user allows a step.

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
