# Idea scope from the two screenshots (26 Dec 2026)

What the owner asked: read the two screenshots, say which technology ideas can make
Skydriver stronger (the owner wrote "RTI, AGI harness technology"), find the scope,
apply what fits now, note the later free LLM fallback keys, then start Phase 6.

## Screenshot 1: quantum-computing companies table

Companies: SandboxAQ (quantum-physics AI models + post-quantum security), IonQ
(trapped-ion QPUs + hybrid quantum-AI cloud), Multiverse Computing (quantum-inspired
tensor networks, LLM compression), D-Wave (quantum annealing + hybrid solvers),
Q-CTRL (quantum error-control firmware, GPS-free navigation).

Honest read:

- These are hardware and deep-tech companies with paid enterprise customers. A free
  phone PWA cannot use a quantum computer or sell quantum services.
- What transfers to us is small and practical:
  - **Smaller context / compressed models** (from Multiverse's LLM compression idea):
    keep prompts short, cap history and output tokens, and only test a smaller free
    model later if we measure quality and speed. No change without a measurement.
  - **Strong one-way ids instead of stored secrets** (from the post-quantum security
    theme): the phone's device id is random, the server stores only a SHA-256 hash.
    This is not "post-quantum cryptography"; it is data minimisation.
  - **Layered checks around the model** (like Q-CTRL's error-control idea): the Worker
    validates every tool call, passes 429 straight through, never retries, and keeps
    upstream error text away from the client.
- Not applicable now: quantum models, QPU access, GPS-free navigation, real
  post-quantum crypto. Do not add buzzwords without a use.

## Screenshot 2: Stardive (iOS) and Freedive (Android) vs OpenAI Skydive

Stardive is an open-source iOS voice agent (iOS 27) that reads the screen, opens apps,
taps and types. It has a pause window before sending messages or paying. It uses
Bring-Your-Own-Key (BYOK) so the user plugs in any model key. It is not on the App
Store; it must be built with Xcode on a Mac.

Freedive is an open-source Android screen agent (accessibility service) that taps,
scrolls and answers questions about the screen.

Honest read:

- A web app / PWA **cannot read other apps' screens or tap their buttons**. Both
  projects use native OS permissions (iOS accessibility APIs, Android
  AccessibilityService). We cannot copy that into a browser tab.
- Our route for that ability is already planned: Phase 7 (share a screenshot to
  Skydriver, with the hostile-text check from Phase 5) and Phase 8 (Android
  companion with an AccessibilityService plugin). Keep those phases for it.
- What fits **now** (this is the "agent harness" around the model):
  1. **BYOK: use my own free Gemini key** - saved only on the phone, sent as a header
     to our Worker, used for the Google call, never stored on the server. With an own
     key the user skips the shared daily limit. Built in Phase 6.
  2. **Pause window before risky steps** - already the confirm card (Allow / Cancel)
     plus the always-visible STOP, a second policy check at Allow, and drafts that
     never send. Phase 6 adds the 18+ plain privacy notice.
  3. **Harness budgets** - per-device daily limit (default 20) and a global daily
     limit (default 200) in D1 so the free key is not burned by one device or an
     abuser. Built in Phase 6.
  4. **No hidden data store** - audio and images are not stored by the Worker; the
     device id is only a hash; history stays on the phone.
- "RTI" is not in the screenshots. We read it as the real-time loop (think -> act ->
  check -> ask the user) and "AGI harness" as the tools, guardrails, budgets and
  memory around the model. That is exactly how the Worker and app are built.

## What was applied in Phase 6

- Worker gate on `POST /api/agent`: same-origin check, anonymous device token,
  optional own Gemini key header (`x-gemini-key`), D1 daily counters (`devices`,
  `usage`), 429 `device_limit` / `global_limit` with `retry-after`.
- D1 `DB` and R2 `FILES` bindings added to the preview site (R2 is for Phase 6b
  memory backups; not used by code yet).
- Settings: "Use my own free Gemini key" (saved on this phone only) and a link to
  Google AI Studio.
- First-run 18+ / privacy notice modal (also readable again from Settings).
- Pending task T-18: add more free LLM model keys as a fallback chain later to raise
  the shared rate limit. Not built now.

## Later (do not build now)

- Free LLM fallback chain (T-18): several free keys/providers, try the next on 429
  or 503, keys only in Sites Secrets, never on the phone unless the user brings one.
- Phase 7 screenshot share; Phase 8 Android screen control (the real Stardive /
  Freedive ability).
- Phase 6b memory with D1 + R2 backup; Phase 9 recipes; paid persona studio (T-9).
