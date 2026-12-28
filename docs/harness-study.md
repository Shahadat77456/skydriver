# Stage 1: DeepSeek Harness study and comparison

Date: 28 December 2026. Study only; no code changed.

Status: owner approved A, D, B, C on 28 Dec 2026. All four are built and deployed to preview (`stage2-upgrades-20261228-1`); see `record.md` for the build entry.
Source: https://github.com/deepseek-ai/deepseek-harness (master, read on 28 Dec 2026).

## 1. What deepseek-harness is

- Open-source agent harness by DeepSeek AI, built on the Cordis plugin framework:
  "everything is a plugin" (model adapter, tool registry, session log, agent loop).
- It is a developer preview. The README warns of breaking changes.
  `SAFETY.md` says it has no security audit, can execute model-generated code,
  load third-party plugins, and access files, network and credentials.
- Desktop Node/Electron app, local Web UI (127.0.0.1:3080), TypeScript and
  Python SDK. Not a phone app.
- License: MIT, "Copyright (c) 2026 DeepSeek". The notice must stay in any
  copy of the code or large parts of it.

## 2. How it works (only the four areas we care about)

### Plugins
- A profile is an ordered stack of bundles; each bundle adds config rows that
  mount plugins on a shared context.
- Registrations are effects that unwind when the plugin unloads. Plugins can
  add tools, model adapters, prompt sections, policy listeners and UI.
- Extension points are events (`agent/*`, `tools/*`, `fs/*`, `session/*`).
- Plugin manager installs external plugins with pnpm; desktop ships signed
  runtime resources.

### Tools and approvals
- One scoped tool registry. Each tool definition has the model-facing schema,
  its own input validation, an output schema, the execute body, an optional
  timeout, and UI presenters. The registry strips host-only fields before a
  request (`projectToolSchema`).
- Call order: model tool call -> log `tool/call` -> policy waterfall
  `tools/pre-execute` (allow / deny / cancel / ask) -> approval -> monotonic
  guards (can only deny) -> `tools/execute` wrapper (timeout, retry, metrics)
  -> tool body -> result rewrite -> log `tool/result` -> UI card.
- Approval is one-shot and fail-closed: only `allowed-once` proceeds;
  `rejected`, `cancelled` and `unavailable` all deny. A missing or broken
  answerer becomes `unavailable`.
- Per-session approval policy is `ask` or `never`; `never` rejects without
  asking anyone. Every ask/decide pair is logged for audit and kept out of
  the model transcript.
- If the model calls a tool the scope cannot see, the call fails as
  `UNKNOWN_TOOL` before policy, approval or execution.

### Context
- A session is an append-only event log; the model message history is
  derived from that log, never stored separately ("model-visible means logged").
- A turn has steps; a step is one model request plus the tools it calls.
  Retries keep the same step; failed attempts are logged as
  `assistant/attempt` and do not enter model history.
- System prompt is built from ordered sections plus dynamic context snapshots;
  the latest scope wins.
- Compaction replaces a balanced span of history (tool call and result stay
  paired) with one summary message. Large tool results can be pruned; images
  can be offloaded. A token meter estimates request pressure and triggers
  compaction on pressure or context overflow.

### Task state and logs
- Durable session log with sequence numbers, crash recovery, fork and resume.
  A resumed session re-derives history from the log and continues the queue;
  it does not replay a settled tool call.
- A durable todo list (`todo/write`, whole list replaced) shows task state.
- Logs: request header (provider, model, tools), usage tokens per attempt,
  start and end time, finish reason, failed-attempt records.

## 3. Side-by-side with our code

| Area | deepseek-harness | PocketPilot today | Gap |
| --- | --- | --- | --- |
| Tool list | One registry; model schema is projected from the definition | `worker/tools.ts` has zod schemas (`toolArgs`) and a separate hand-written `TOOL_DECLARATIONS` list; `src/lib/policy.ts` has separate `AUTOMATIC_TOOLS` / `CONFIRM_TOOLS` sets; `src/lib/actions.ts` has a `switch` per tool; `src/lib/agent.ts` has `toolToProposal` cases | Same tool is described in 4 to 5 places and can drift |
| Policy and approval | Pre-execute policy, fail-closed one-shot approval, monotonic guards, audit pair | Worker checks user text and zod-validates the tool call; phone checks `classifyToolCall` before showing the card and again at Allow; user taps Allow; local `actionLog` (newest 100) records proposed / approved / cancelled / expired / handed_off / failed | Good shape already. No request id linking the card, decision and result; no single-use token on the card |
| Context | Event log, derived history, compaction summary, pruning, token meter | Phone builds history from IndexedDB messages: last 12 text messages, no cap on total characters; images, audio, action cards not replayed. Worker adds up to 6 memory facts (600 chars). | Long chats or big pasted text can still be large; old turns are dropped with no summary; no total char cap |
| Task state / resume | Durable log; resume continues without re-running settled calls; todo list | Task state lives in React memory (`runRef`: id, steps, controller). Messages are saved in IndexedDB. On reload a pending card is still pending and the step counter resets to 0. The action log is for display only. | After a reload or crash in the middle of a task, the model loses the step count and the action history; a card can be handled twice with no record |
| Logs | Per attempt: model, usage tokens, start/end, finish reason, failure record | None on the Worker (errors go back to the phone but are not recorded). Phone has no time, token or failure record per task. Action log only. | Cannot measure slow replies, retries, token use or failure rate |
| Plugins / sandbox | Dynamic plugin tree, subprocess sandbox, desktop filesystem | Closed allowlist of phone tools; PHONE CONTROL is behind a toggle and test screen only | None needed; loading third-party code is a risk we should not take |

## 4. What may be copied or adapted for Android and iOS

May adapt (ideas, rewritten in our own code):
1. One tool registry: each tool defined once with name, description, zod
   args, risk class (`automatic` / `confirm`); Gemini declarations, OpenAI
   tools and the phone policy list all derive from it. This fits Stage 3,
   where phone tools must join the same registry behind the toggle.
2. Fail-closed, single-use approval: one approval id per card; the decision
   and the tool result carry that id; a card that was already allowed,
   cancelled or expired cannot run again. Keep our "every action needs Allow"
   rule; do not add a `never` policy for phone actions.
3. Shorter context: keep the newest messages but cap total characters; add a
   small on-device task/session summary when old turns are dropped; prune
   long tool-result notices first. Works the same in the Android WebView and
   on iOS (PWA or native).
4. Safe resume: journal task state on the phone (task id, step number, tool
   call, state, result) before and after each step. On reload, mark the task
   interrupted, never auto-run a card, never re-trigger a tool that already
   reached `handed_off`; offer to send the recorded result to the model or
   let the user start again. This is the strongest guard for "never retry or
   repeat an action".
5. Per-task logs: Worker returns the model, attempt count, duration and the
   provider's usage tokens (Gemini `usageMetadata`, OpenAI `usage`) in the
   response; the phone stores one small record per task (time, steps, model,
   duration, error code, tokens). Optional D1 daily counters per provider and
   outcome (no prompt text, no raw token, no IP), deleted after 7 days.

Do not copy:
- Cordis, the profile/bundle plugin loader, the plugin manager, Electron
  desktop host, terminal/shell/subprocess/sandbox, PTC `run_code`
  (model-written code execution), filesystem tools, full event-sourcing with
  projections, route-based token pricing, image offload.
- These are desktop/server features, or add attack surface we do not need on
  a phone. The repo is also in developer preview with breaking changes, so we
  should not add `@deepseek-ai/dsh` as a dependency.

License: if we ever copy code or text (not just the idea), paste the full
MIT notice for deepseek-harness into `THIRD_PARTY.md` and name the files.
Right now: no code copied.

iOS note: iOS gives no API to read or tap other apps, so tools stay the same
on both platforms (dialer, drafts, links, maps, calendar, note); the phone
control tools are Android-only and stay behind the toggle and test screen.

## 5. Proposed Stage 2 upgrades (for owner approval, not built)

| # | Upgrade | Benefit | Effort | Risk |
| --- | --- | --- | --- | --- |
| A | One tool registry in `worker/tools.ts`; derive Gemini and OpenAI declarations and the phone policy lists from it | One place to add or change a tool; no drift between model tools, validator and policy; ready for Stage 3 phone tools | Medium (about 1 to 2 hours, mostly tests that the model-facing lists are identical) | Low: refactor only; tests must show the same declarations and same validation results |
| B | Shorter context: cap history by total characters (for example 6000) as well as 12 items; drop long system notices first; add a compact on-device summary of older turns | Fewer tokens per request; faster replies; less Google free-tier 429 pressure; keeps useful context longer | Medium | Low to medium: the model can miss old detail; keep the summary visible and test with real tasks |
| C | Safe resume: on-device task journal in IndexedDB; task id, step count, state; pending cards expire on reload; never re-run a `handed_off` tool; offer "continue" that sends the recorded result | Stops a reload or crash from repeating or losing a step; honest state after restart; keeps our "never repeat a send or payment" rule | Medium to high (client state machine and tests) | Medium: state-machine bugs; must be covered by tests with a fake storage; phone test needed |
| D | Per-task logs: Worker response includes provider, model, attempts, duration ms and usage tokens; phone keeps a small task log (local only); optional D1 daily counters per provider/outcome, no prompt text, 7-day retention | Real numbers for slow replies, retries, token use and failure rate; supports debugging the Qwen backup and Google throttling | Low to medium | Low: privacy safe if only counters; D1 write quota is small (about 52/day now, 20k/day cap) |

Recommended order: A and D first (small, low risk, help testing), then B,
then C (needs the most care). Stop before any paid use; no production
deploy; preview only.
