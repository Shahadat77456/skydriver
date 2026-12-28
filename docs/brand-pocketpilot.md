# Brand: PocketPilot

Date: 27 Dec 2026. Owner asked for a new creative name based on the core features, so people understand what the app does.

## Name and promise

- **Name:** PocketPilot
- **Tagline:** "Speak it. Your phone does it."
- **Old name:** Skydriver (renamed 25 Dec 2026; replaced 27 Dec 2026).

Why this name: "Pocket" means the phone in your pocket. "Pilot" means something that takes the controls and does the steps for you. Together they say the core feature in two words: a voice helper that works your phone. People who never heard of the app can guess what it does.

## Core features in plain words (used in the app text)

1. **Talk or type a task.** Hold the button and speak, or type.
2. **Your phone does the steps.** On Android, PocketPilot can open apps and tap, type, scroll and go back on the screen (with your permission, on test screens until Stage 4 is done).
3. **You stay in control.** STOP is always visible. Send, pay, delete, post and install need your OK. Banking, password and payment blocks stay on.
4. **Look it up.** Search the web, open pages, read and compare prices with source links (Step 4, Obscura server).
5. **Remember only what you allow.** Memory is off by default.

## Visual identity

- App icon: white phone with a paper plane (pilot) on an indigo-to-cyan gradient. Files: `public/icons/source.svg` plus PNGs made by `scripts/make-icons.mjs`; Android adaptive icon is injected by `android-shell/scripts/patch-android.mjs`.
- Main colours: deep indigo `#2B1E8F`, violet `#5B3DF5`, cyan `#16B8E8`, dark screen `#0E1438`.
- Splash/tagline in app: "Your phone robot system now loading..." (kept).

## What changed

- User-visible text in `src/locales/en.json`, `index.html`, `vite.config.ts` (PWA manifest), `capacitor.config.ts`, `android-shell/capacitor.config.json`, `worker/agent.ts` (system prompt), `worker/memory.ts`, `src/lib/export.ts`, `native/android/SkydriverTestActivity.kt`, Android strings, and the release title in the GitHub workflow.
- PWA icons regenerated from the new `public/icons/source.svg`.

## What stays "skydriver" on purpose (internal names only)

Package id `com.skydriver.app`, API paths, plugin names (`SkydriverSpeech`, `SkydriverPhone`), storage keys (`skydriver.*`), IndexedDB name, local file names (`skydriver-event.ics`), the preview host `skydriver-itl0eo-preview.freebuff.site`, the Worker name, and the existing release asset names. These are not shown as the brand. Changing them would break installs, saved data and existing links; a later version can move them together if the owner wants a new package id (that needs a fresh install and a new signing key setup).
