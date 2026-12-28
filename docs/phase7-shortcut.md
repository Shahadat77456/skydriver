# Phase 7: Screen help (iOS Shortcut steps)

Android: share a screenshot to Skydriver. The app opens with the image and explains it.

iOS: build a Shortcut that posts the screenshot to the server. The server replies with an explanation.

## Build the Shortcut (owner does this once)

1. Open the Shortcuts app and tap "+" to create a new Shortcut.
2. Add action "Take Screenshot".
3. Add action "Get Contents of URL".
4. Set URL to: `https://skydriver-itl0eo-preview.freebuff.site/api/shot`
   (use your deployed preview or production URL).
5. Set Method to POST.
6. Set Request Body to Form.
7. Add a file field named `file` and set its value to the Screenshot from step 2.
8. Add a header `x-shot-token` with the pairing token from Skydriver Settings -> Screen help.
9. Add action "Show Result" (or "Copy to Clipboard") to display the answer.

## Notes

- Each pairing token works once. Create a new token in Settings when it is used or expired.
- Tokens expire after 24 hours.
- Max image size: 5 MB.
- The server uses its shared AI key. No key is stored on the phone for this.

## Android Web Share Target

Install Skydriver to the home screen. Then share any screenshot to "Skydriver". The app opens with the image and sends it to the AI for an explanation.
PY
echo done