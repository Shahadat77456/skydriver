# Features from Freefall and OpenAI Skydive that fit Skydriver on a phone

Date: 26 Dec 2026.

## What we copied or already had (phone-safe)
- Bring your own key (BYOK): the user pastes free API keys; keys stay on the phone only.
- Pause before risky steps: confirm card (Allow/Cancel) plus always-visible STOP, a second policy check at Allow, drafts that never send.
- Harness budgets: per-device and global daily limits in D1; own keys skip the shared limit.
- No hidden data store: audio and images are not stored by the Worker; device id is only a hash; history stays on the phone.
- 18+ privacy notice before first use.

## Built now: multi-key vault with auto fallback
- Up to 10 keys per phone, each with provider (Gemini, OpenRouter, Groq), label, key, model.
- Green light = key ready today; red light = daily limit reached or key not accepted.
- Daily use counter per key, reset at 00:00 UTC.
- When a key returns a limit or key error, Skydriver switches to the next key without interrupting the user.
- First-run popup offers to add a free key; can be skipped.
- Keys are stored only on the phone (IndexedDB). The server never stores them.

## OpenAI Skydive / Freefall ideas that do NOT fit a browser tab
These need native OS access and stay in later phases:
- Reading another app's screen and tapping its buttons (Phase 7 screenshot share, Phase 8 Android companion).
- Live video of the screen and real-time voice while acting (needs native capture).
- Overlay drawings/annotations on top of other apps.

## Small phone-safe ideas to consider later (not built now)
- Instant commands with no model call for very simple tasks (scroll, open a known app) — only if measured.
- A "dry run" preview that shows planned steps without acting.
- Spoken replies (already planned; off by default).

## Not applicable
- Quantum computing services, QPU access, GPS-free navigation, post-quantum cryptography. We keep data minimisation and layered checks only.
EOF