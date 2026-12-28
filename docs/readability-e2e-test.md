# End-to-end readability extraction test

Date: 27 Dec 2026 (updated 28 Dec 2026). Verifies that `src/lib/browse.ts` extracts article text correctly in a real browser engine, the same engine family used by the Android WebView.

## Browsing today (28 Dec 2026)

- **No browser server, no VM.** The blood-browser bridge, Obscura kit and their VM/secrets tasks are removed.
- **Android app:** the page HTML is loaded through Capacitor's native HTTP bridge (`CapacitorHttp` enabled in the Capacitor config). The app's WebView runs `DOMParser` + `@mozilla/readability` and returns the title and main text. Rules: https only, private hosts blocked (including after redirects), 20k-char cap, 30s timeout, no cookies sent.
- **Web version:** the browser blocks most cross-site page reads (CORS). The web app can open https links in a new browser tab (the `open_url` tool), and the Readability helper only works for a page that allows cross-origin reads. It cannot fetch and read other sites' page text or compare prices. No page text leaves the phone through a browsing server.

## What is tested

- `browseUrl` fetches an HTTPS page, runs Mozilla Readability, and returns title + text.
- The extracted text contains the article body.
- Navigation, ads and footer are excluded.
- HTTPS-only, private-host and redirect rules are covered by `src/lib/browse.test.ts` (jsdom).

## Local run

1. Install Playwright (already in devDependencies after this change): `npm install`.
2. Install the Chromium browser: `npx playwright install chromium`.
3. Run: `npx playwright test`.

The Playwright config starts Vite on HTTPS (self-signed) via `vite.test.config.ts` and ignores certificate errors. The fixture is `public/fixtures/article.html`; the harness is `public/readability-test.html`.

## Cloud run (GitHub Actions)

A workflow can run the same command on `ubuntu-latest`:

```yaml
- uses: actions/setup-node@v4
  with: { node-version: "24" }
- run: npm ci
- run: npx playwright install chromium
- run: npx playwright test
```

## Cloud device (Android)

- Android: extend `.github/workflows/android-cloud-test.yml` to install the APK, launch it, and read extracted text via a debug hook. The unit tests already cover the logic; a device run would check that the WebView's DOMParser and Readability bundle load.
- iPhone: the native iOS app and its macOS workflow are removed from the plan. The PWA uses Safari. There is no iPhone device run for page reading.

## Notes

- The VM could not run the Playwright web server in this session because a stale Vite process held port 3000. The test files and config are in place; run them in CI or locally.
- `@playwright/test` added to devDependencies.
