# Step 1 audit: OpenUltron and Obscura

Date: 27 Dec 2026. No code changed. Sources: GitHub repos, LICENSE, NOTICE, CREDITS, SECURITY files, Android docs, Obscura release v0.1.9.

## 1. OpenUltron (https://github.com/codeWithNitish01/OpenUltron)

### What it is
- Voice assistant for Windows and Android. Pilot controls the PC or phone: reads button/field names as text, asks an AI for the next step, then taps, types or scrolls. Asks before risky actions; stops with STOP; auto-off after 5 quiet minutes or on phone lock.
- Built on Stanford OpenJarvis (Python server, agents, tools), plus an Android app (Tauri UI + Kotlin `PilotService.kt`, `CommandPlugin.kt`), OmniRoute free model router, optional on-phone Gemma (2.5 GB), optional link to PC over Tailscale.
- Android 11+ for Pilot. Test APK about 38 MB, arm64.

### License and credits (if we reuse code)
- OpenUltron: Apache License 2.0, Copyright 2026 Nitish. Keep LICENSE, NOTICE, and add a notice to modified files.
- Based on OpenJarvis (Apache 2.0, The OpenJarvis Authors, Stanford Hazy Research / Scaling Intelligence Lab). Keep their NOTICE text.
- Pilot on Android builds on OpenPhoneUse (MIT, Copyright 2026 joungminsung). Keep the MIT text in android/CREDITS.md.
- Instant commands adapted from Vikas Kashyap's Ultron phone app (keep credit).
- Optional assets not needed by us: WeSpeaker voiceprint model (CC BY 4.0), Lee Perry-Smith head scan (CC BY 3.0), three.js (MIT).
- If we copy or adapt any file, we copy these notices into our repo and app notices screen. If we only use design ideas, we still add a credit line.

### Parts we can reuse (design and code)
| Part | Use for Skydriver | How |
| --- | --- | --- |
| Pilot loop: screen text -> AI picks one step -> act -> re-read screen | Stage 3 AI routing and action loop | Adapt the idea to Worker brain; write our own loop; credit |
| Approval bar before send/buy/delete/install | Stage 4 safety | Our confirm cards + code-enforced gate; add STOP bar on top of other apps |
| Block banking/payment/wallet/password apps and boxes | Stage 4 safety | Text labels only; no screenshots; block list + field flags |
| Secret redaction before cloud (cards, OTP, keys) | Stage 3 Worker + Stage 4 | Redaction in app before sending screen text; Worker second pass |
| Untrusted data wrapper for screen and web text | Stage 3/4 | Wrap screen text as data; prompt forbids following it |
| Action log | Stage 4 | Local log in app |
| Restricted settings help + phone-brand table | Stage 2 polish | Use brand table in our help screen |
| Auto-off after 5 quiet minutes, stop on lock | Stage 4 | Timer and lock listener in service |
| Model fallback chain (free key 1, free key 2) | Stage 3 | Worker tries primary, then backup |
| Android speech plugin pattern (Android `SpeechRecognizer`) | Already have | Our Stage 1 plugin is the same idea |
| Instant commands, routines, teach-a-task | Later, not in 7-step plan | Do not build now |
| Keys in Android Keystore | Not needed | Keys stay on Worker |

### Security risks (OpenUltron)
- Pilot sends on-screen words to a cloud AI. Card numbers and OTPs are hidden first, but other private text still leaves the phone.
- Screen text can contain instructions (prompt injection). They wrap it as untrusted data; risk remains if the model ignores the guard.
- Accessibility service can mis-tap. It can click the wrong button.
- Using accessibility for autonomous action breaks Google Play policy. Sideload only.
- Linked-PC mode copies PC AI keys to the phone and opens a port through Tailscale. We skip this.
- Audit notes: low items only (exposed API docs on localhost, two Python dependency advisories: `setuptools`, `diskcache`; `diskcache` is local-cache only).
- They removed PostHog, Supabase leaderboard and update pings. Default search DuckDuckGo (keyless), Wikipedia, Google News, Open-Meteo.

### Data that leaves the phone (OpenUltron)
- Request text and tool results -> chosen AI provider (NVIDIA / OpenRouter / Google / paid if enabled). Stays on phone with Gemma.
- Pilot: screen element names -> chosen AI provider.
- Searches -> DuckDuckGo or Wikipedia; news -> Google News; weather city -> Open-Meteo.
- Voice -> phone's own speech service.
- Keys -> only to their own AI service; encrypted with Android Keystore, out of backups.

### Hosting and cost (OpenUltron)
- No server needed for the app itself. Free AI keys: NVIDIA (free, rate-limited), OpenRouter `:free` models, Google AI Studio free tier (may use data to improve products). No card for OpenRouter/Google.
- PC mode needs Windows + Python + Node + optional Ollama; not part of our product.

## 2. Obscura (https://github.com/h4ckf0r0day/obscura)

### What it is
- Headless browser engine in Rust for AI agents and scraping. Runs page JavaScript in V8, no Chromium process.
- CLI: `obscura fetch <url> --dump html|text|links|markdown|assets|original`, `--eval`, `--selector`, `--wait-until`, `--timeout`, `-s/--screenshot`, `--output`.
- `obscura serve`: Chrome DevTools Protocol (CDP) WebSocket server for Puppeteer/Playwright; supports targets, contexts (`createBrowserContext`, `disposeBrowserContext`), navigate, screenshot, PDF, DOM query, network, input (mouse/key), cookies, markdown dump.
- `obscura mcp` (stdio or HTTP): tools browser_navigate, browser_snapshot, browser_screenshot, browser_pdf, browser_click, browser_fill, browser_type, browser_press_key, browser_select_option, browser_evaluate.
- `obscura scrape` for parallel URLs with `--concurrency`.
- Docker image `h4ckf0r0day/obscura`, distroless, nonroot uid 65532, ~57 MB compressed. Linux x86_64, Linux arm64, macOS, Windows x86_64.
- Latest pinned release: v0.1.9 (24 Jun 2026, commit 3a5d977).
- Does not honor HTTP_PROXY/HTTPS_PROXY; use `--proxy` or `OBSCURA_PROXY`.

### License and credits
- Apache License 2.0 (h4ckf0r0day/obscura). Our repo keeps its LICENSE text and adds a credit in NOTICE and the app's open-source notices.
- We run the official pinned binary as a separate program; no source copied into our repo. Some CLI/MCP tool names and docs wording come from their docs; credit them.

### Parts we can reuse (for Step 4 Browsing)
| Owner need | Obscura part |
| --- | --- |
| open URL, read text | `fetch --dump text` or `--dump markdown` (CLI) or `browser_navigate` + `browser_snapshot` (MCP) |
| search | we call a search page (DuckDuckGo HTML) or search API from Worker; then open result URLs |
| links and sources | `--dump links` or snapshot element list |
| click / type / scroll | MCP `browser_click`, `browser_fill`, `browser_type`, `browser_press_key` or CDP input |
| screenshot | `--screenshot` or `browser_screenshot` or CDP `Page.captureScreenshot` |
| compare pages | Worker loops: open each URL, summarize, compare in AI |
| delete user session | CDP `createBrowserContext` / `disposeBrowserContext` per task; temp `--storage-dir` deleted after job |
| block private addresses | default SSRF guard (blocks loopback, RFC1918, link-local incl. 169.254.169.254, IPv6 ULA; checks at DNS time). Never set `--allow-private-network` / `OBSCURA_ALLOW_PRIVATE_NETWORK` |
| token protection | `OBSCURA_CDP_TOKEN` (>=32 bytes required for non-loopback bind) or `OBSCURA_MCP_TOKEN`; bind service to loopback/reverse proxy; Worker holds token |
| stealth off | run without `--stealth`; use plain render build, not `-stealth` archive |
| limits | `OBSCURA_NAV_TIMEOUT_MS` (default 30000), `OBSCURA_NAV_CHAIN_LIMIT` (10), `OBSCURA_SCRIPT_DEADLINE_MS` (30000), `OBSCURA_CDP_COMMAND_TIMEOUT_MS` (60000), `OBSCURA_FETCH_TIMEOUT_MS` (30000) |

### Security risks (Obscura)
- Runs hostile page JavaScript in-process in V8. Their SECURITY.md says V8 hardening is not a sandbox; run under OS isolation (container or VM) with restricted network. A V8 exploit could take over the browser server.
- Per-user container isolation is planned for their hosted service, not present in the open binary. We must run one instance/container (or at least separate contexts and wipe storage) per user/task.
- SSRF guard is default-on, but must never be disabled. Also restrict egress at network level (only public web; no access to Worker or metadata services).
- `OBSCURA_CDP_TOKEN`/`OBSCURA_MCP_TOKEN` is required for non-loopback binds; CDP gives full browser control, so the port must never be open to the public internet. Only the Worker calls it.
- Stealth mode exists but violates owner rule ("stealth off"). Do not use `--stealth`; also do not use its CAPTCHA challenge bypass behavior.
- Truncated sites, long CSS tails, media, WebGL differ from Chrome. WebGL is preview only, not included in standard archives.
- No built-in user login, quotas, password/payment blocking, or CAPTCHA refusal: our Worker must enforce usage limits, block card/password/CAPTCHA steps, treat page text as data, and show sources.
- Their docs mention an "Obscura Cloud" paid hosted service. We do not use it (paid).

### Data that leaves the phone (browsing via Obscura)
- Phone sends the user's browsing task to our Worker (text only).
- Worker sends URL/actions to Obscura on our server; Obscura fetches web pages. The website sees the server's IP, not the phone's.
- Page text comes back to Worker, then to the AI model if summarising or choosing a click, then a short summary to the phone.
- Cookies and session data live on our server per task and are deleted after the task. No phone passwords or payment data are sent.

### Hosting and cost (Obscura)
- Needs a separate Linux server (x86_64 or arm64), Docker or bare binary. Suggested small size: 1–2 vCPU, 1–2 GB RAM (V8 heap cap defaults 4 GB, set lower if needed), about 1 GB disk, Ubuntu 22.04+ (glibc 2.35+) or Docker.
- Cannot run on Cloudflare Workers (Workers cannot run this native binary). Cloudflare Containers and Obscura Cloud are paid; not used.
- Free options without a card: owner's own PC/Linux machine with a Cloudflare Tunnel, or an existing free VPS if the owner has one.

## 3. Cost and accounts summary

| Item | Needed | Cost now | Owner note |
| --- | --- | --- | --- |
| Cloudflare Worker + deploy | Yes (Step 3) | Free plan; existing Worker | No card needed |
| Free AI key (primary) | Yes (Step 3) | Free tier: OpenRouter `:free` or Google AI Studio (Google may use data) or NVIDIA | No card for OpenRouter/Google |
| qwen4-35b-a3b on Alibaba Model Studio (Singapore) | Backup (Step 3) | Must check free quota; stop before paid use | Do not add card |
| Obscura server | Yes (Step 4) | 0 USD only if owner's PC + tunnel or a free VM; VPS later about 4–6 USD/month | Owner chooses; do not pay yet |
| GitHub Actions APK build | Yes (Step 2) | Existing workflow; private repo minutes | Free tier may limit minutes |
| Signing keystore | Yes (Step 2) | Free | Store as GitHub secret; never in repo |
| Apple Developer + TestFlight | Step 5 (iOS) | $99/year paid | Owner must decide; no free TestFlight without it |
| Domain / HTTPS for install page | Step 7 | Existing free host; no purchase | — |

## 4. Open questions for the owner before Step 2 (Android)
1. Obscura server: owner's own PC with Cloudflare Tunnel (free), or a free-tier cloud VM? Needed at Step 4 only.
2. iOS TestFlight needs the 99 USD/year Apple Developer account. Keep iOS in the plan and decide at Step 5, or note it as blocked?
3. Keep the app's current name "Skydriver" and pick an icon, or give a new name/brand? (Step 2 says own name/icon.)
