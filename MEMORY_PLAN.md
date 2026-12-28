# Memory and storage plan

Written 25 December 2026. This is a plan for later phases. It is not built yet.

The owner asked to add an agentic self-memory system based on two repos, with
Cloudflare R2 and Cloudflare Workers as the storage and runtime, and no Supabase.

Sources read on 25 December 2026 (READMEs only, no code copied):

- Hy-Memory: https://github.com/Tencent-Hunyuan/Hy-Memory (Apache-2.0)
- SimpleMem: https://github.com/aiming-lab/SimpleMem (MIT)

## What the two repos are

### Hy-Memory

- A Python SDK (`pip install hy-memory`, version 2.0.x) by Tencent Hunyuan for
  "dual-system cognitive memory" for LLM agents.
- Needs an LLM and an embedding endpoint (any OpenAI-compatible API) and local
  stores: ChromaDB + Kuzu by default (SQLite for working/coding memory), with
  optional Qdrant, FAISS, Neo4j or PostgreSQL.
- Three scenes: `chat` (hierarchical memory L0-L7: raw dialogue, atomic facts,
  summaries, schemas, intentions), `working` (session facts + reusable
  experiences), `coding` (same plus a code version chain).
- Modes: `lite` (raw vector search, no LLM calls), `pro` (LLM extraction and
  reconciliation), `ultra` (schema induction and evolution, needs a graph DB).
- "Self-evolving" means it reorganizes and consolidates memories (System 2), not
  training the base model.
- MemHub is a local desktop/CLI app built on top of it.

### SimpleMem

- A Python 3.10+ package (`pip install simplemem`) for lifelong agent memory.
- Text pipeline: structured compression into atomic facts (resolved references,
  absolute timestamps), online synthesis of related memories, and intent-aware
  retrieval planning. Uses an OpenAI-compatible LLM + embedding key and LanceDB.
- Omni-SimpleMem adds image, audio and video memory (Python only).
- EvolveMem tunes retrieval settings offline with an LLM-driven loop.
- Also ships a cloud MCP server (mcp.simplemem.cloud, token auth) and a
  self-host Docker MCP/REST server. Multimodal memory and `optimize()` are not
  in the MCP server yet (per its README roadmap).

## What does NOT fit our stack (be clear)

- Both are **Python** programs. Our runtime is one Cloudflare Worker in
  TypeScript (Vite PWA + Worker). A Worker does not run Python packages, native
  vector databases or a local filesystem.
- We cannot install `hy-memory` or `simplemem` inside the Worker. Running them
  would need a second Python server (VPS, Docker, or a paid host), which breaks
  the "one free Worker, no paid services" rule.
- SimpleMem's cloud MCP server is a separate hosted service with its own token
  and data terms. We will not add it unless the owner asks, after checking its
  price and privacy terms.
- No model training or fine-tuning on user data. "Self memory" here means the
  app saves and recalls facts the user allows it to keep. That is enough and it
  matches our privacy promise.

## What we CAN take (ideas, in our own TypeScript code)

1. **Atomic facts with source and time.** Save short, self-contained facts
   ("The user's sister is called Amina"), with the date, the device, and the
   message they came from.
2. **Layers.** Keep raw messages as the base layer. Above them, small summaries
   and facts. Do not send the whole history to Gemini every turn.
3. **Conflict handling.** If a new fact contradicts an old one, mark the old one
   replaced and keep the history. Ask the user when it is unclear.
4. **Recall by intent.** Search facts by meaning, not only by keyword. Start
   with D1 full-text or simple keyword scoring. Add Gemini embeddings only if the
   free tier allows it and the key works.
5. **Prospective memory.** Save "tomorrow at 9 call Sam" as a reminder-like item
   with an expiry, if Phase 4 chat supports it.
6. **User controls.** Memory is off by default. The user can view, delete one
   item, clear all memory, and turn memory off. History stays on the device as it
   is today.

## Where it goes in the phase plan (step by step)

- **Phase 4 (brain):** no long-term memory yet. The Worker sends only the
  current conversation plus the system prompt. Keep `/api/agent` stateless.
- **Phase 6 (accounts, storage, limits, deploy):** turn on storage in Freebuff
  Sites:
  - D1 (`DB`): devices, usage counters, future memory facts and summaries.
  - R2 (`FILES`): raw conversation archive, memory backups, later shared images.
  - Observed Freebuff Sites quotas from `sites inspect`: D1 200 MB storage and
    20,000 row writes per day; R2 2 GB storage. Check these numbers again before
    we rely on them.
- **New step after Phase 6, before Phase 7 (call it "Phase 6b: memory"):**
  1. D1 tables: `facts`, `summaries`, `memory_events` (who changed what and why).
  2. After a chat turn, ask Gemini (cheap, batched, or on demand) for new facts.
     Save only if memory is on.
  3. Recall: top few facts for the user before each turn, inside a token cap.
  4. R2: nightly or on-demand backup of the user's memory as JSON.
  5. Settings UI: "Memory" section with view, delete and off switch.
  6. Tests: isolation between devices/accounts, opt-out works, deletion removes
     facts and the R2 backup copy.
- **Embeddings later:** only after D1 keyword recall works. Use the Gemini
  embedding model on the free tier if available; store vectors in D1 as JSON if
  the size stays small. If that is not enough, review then; do not promise it now.

## Cloudflare R2, Workers and "daily ping"

- Workers and Sites run on demand. There is no server that sleeps, so the app
  does not need a daily ping to stay live. Free-tier request limits still apply.
- A scheduled daily job needs a Cloudflare Cron Trigger. Our Sites deploy
  manifest (`freebuff-site.json`) has no cron field today. We will check at
  Phase 6 whether Sites allows a cron trigger. Fallback if it does not: a small
  protected `/api/cron` endpoint called by a free external scheduler. Do not
  add one until a real task needs it (for example memory backups or reminders).
- R2 is the backup and archive store. D1 is the primary small database. Do not
  mirror everything twice by default; back up memory and raw history that the
  user chooses to keep.
- "Cloudflare agentic system": our agent loop is plain Worker code (section 4 of
  `masterbuild.md`). If we later want Cloudflare's Agents SDK, check its docs
  and free-plan limits first. Do not add a framework because of its name.

## Paid feature later: persona studio and memory export

Owner request (25 Dec 2026): users can build and train their own agent memory
and persona as a human-like character, so the agent talks with the user
naturally. Building a persona and exporting the persona + memory are paid
features only. Plan only, not built, no payment service chosen. Details and
timing are in `record.md` (task T-9). It uses the same memory tables and D1/R2
storage, adds a persona profile per account, and "train" means the profile and
memory grow from user data the user allows, not model fine-tuning.

## Privacy notes (also for the Phase 6 notice)

- Google's free Gemini tier may use what we send to improve its products (per
  Google's pricing page). Our notice must say this.
- Memory is opt-in, per device/account, and can be erased.
- Facts and summaries sent to Gemini for recall count as data sent to Google.
  Keep them short and show the user what is stored.
