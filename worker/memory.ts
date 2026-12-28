// Phase 6b: device memory in D1 (facts, summaries, events, settings) + R2 JSON backup.
// Keys and facts are scoped to the hashed device token, so devices stay apart.

import { hashToken } from "./limits";
import { isFactSuspicious } from "./policy";

export interface MemoryEnv {
  DB?: D1Database;
  FILES?: R2Bucket;
  GEMINI_MODEL?: string;
  GEMINI_API_KEY?: string;
  GEMINI_CYBERWEAR_API?: string;
}

export type Fact = {
  id: string;
  text: string;
  source: string;
  createdAt: number;
  active: boolean;
};

export type Summary = {
  id: string;
  text: string;
  factIds: string[];
  createdAt: number;
};

const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS device_settings (device_hash TEXT PRIMARY KEY, memory_enabled INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS facts (id TEXT PRIMARY KEY, device_hash TEXT NOT NULL, text TEXT NOT NULL, source TEXT, created_at INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1, replaced_by TEXT)",
  "CREATE TABLE IF NOT EXISTS summaries (id TEXT PRIMARY KEY, device_hash TEXT NOT NULL, text TEXT NOT NULL, fact_ids TEXT, created_at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS memory_events (id TEXT PRIMARY KEY, device_hash TEXT NOT NULL, event_type TEXT NOT NULL, target_id TEXT, reason TEXT, created_at INTEGER NOT NULL)",
];

const schemaReady = new WeakSet<object>();

async function ensureSchema(db: D1Database): Promise<void> {
  if (schemaReady.has(db)) return;
  for (const sql of SCHEMA) {
    await db.prepare(sql).run();
  }
  // Best-effort indexes (ignore errors if unsupported).
  try {
    await db.prepare("CREATE INDEX IF NOT EXISTS facts_device_active ON facts(device_hash, active)").run();
  } catch {
    // ignore
  }
  schemaReady.add(db);
}

function newId(): string {
  const arr = new Uint8Array(12);
  if (typeof crypto !== "undefined" && "getRandomValues" in crypto) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < 12; i += 1) arr[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function deviceHash(token: string): Promise<string> {
  return hashToken(token);
}

export async function isMemoryEnabled(env: MemoryEnv, token: string): Promise<boolean> {
  const db = env.DB;
  if (!db) return false;
  try {
    await ensureSchema(db);
    const hash = await deviceHash(token);
    const row = await db
      .prepare("SELECT memory_enabled FROM device_settings WHERE device_hash = ?1")
      .bind(hash)
      .first<{ memory_enabled: number }>();
    return row?.memory_enabled === 1;
  } catch {
    return false;
  }
}

export async function setMemoryEnabled(
  env: MemoryEnv,
  token: string,
  enabled: boolean,
): Promise<void> {
  const db = env.DB;
  if (!db) return;
  await ensureSchema(db);
  const hash = await deviceHash(token);
  const now = Date.now();
  await db
    .prepare(
      "INSERT INTO device_settings (device_hash, memory_enabled, updated_at) VALUES (?1, ?2, ?3) ON CONFLICT(device_hash) DO UPDATE SET memory_enabled = ?2, updated_at = ?3",
    )
    .bind(hash, enabled ? 1 : 0, now)
    .run();
  await db
    .prepare(
      "INSERT INTO memory_events (id, device_hash, event_type, target_id, reason, created_at) VALUES (?1, ?2, 'toggled', NULL, ?3, ?4)",
    )
    .bind(newId(), hash, enabled ? "on" : "off", now)
    .run();
  if (!enabled) {
    // Turning memory off keeps facts but marks the event; data stays until cleared.
  }
}

export async function recallFacts(
  env: MemoryEnv,
  token: string,
  limit = 6,
  maxChars = 600,
): Promise<Fact[]> {
  const db = env.DB;
  if (!db) return [];
  try {
    await ensureSchema(db);
    const hash = await deviceHash(token);
    const rows = await db
      .prepare(
        "SELECT id, text, source, created_at FROM facts WHERE device_hash = ?1 AND active = 1 ORDER BY created_at DESC LIMIT ?2",
      )
      .bind(hash, limit)
      .all<{ id: string; text: string; source: string; created_at: number }>();
    const out: Fact[] = [];
    let used = 0;
    for (const r of rows.results ?? []) {
      if (isFactSuspicious(r.text)) continue;
      if (used + r.text.length > maxChars) break;
      out.push({ id: r.id, text: r.text, source: r.source ?? "turn", createdAt: r.created_at, active: true });
      used += r.text.length;
    }
    return out;
  } catch {
    return [];
  }
}

export async function listFacts(env: MemoryEnv, token: string): Promise<Fact[]> {
  const db = env.DB;
  if (!db) return [];
  await ensureSchema(db);
  const hash = await deviceHash(token);
  const rows = await db
    .prepare(
      "SELECT id, text, source, created_at, active FROM facts WHERE device_hash = ?1 ORDER BY created_at DESC",
    )
    .bind(hash)
    .all<{ id: string; text: string; source: string; created_at: number; active: number }>();
  return (rows.results ?? []).map((r) => ({
    id: r.id,
    text: r.text,
    source: r.source ?? "turn",
    createdAt: r.created_at,
    active: r.active === 1,
  }));
}

export async function listSummaries(env: MemoryEnv, token: string): Promise<Summary[]> {
  const db = env.DB;
  if (!db) return [];
  try {
    await ensureSchema(db);
    const hash = await deviceHash(token);
    const rows = await db
      .prepare("SELECT id, text, fact_ids, created_at FROM summaries WHERE device_hash = ?1 ORDER BY created_at DESC")
      .bind(hash)
      .all<{ id: string; text: string; fact_ids: string; created_at: number }>();
    return (rows.results ?? []).map((r) => ({
      id: r.id,
      text: r.text,
      factIds: safeParseArray(r.fact_ids),
      createdAt: r.created_at,
    }));
  } catch {
    return [];
  }
}

function safeParseArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export async function addFacts(
  env: MemoryEnv,
  token: string,
  facts: { text: string; source?: string }[],
): Promise<string[]> {
  const db = env.DB;
  if (!db || facts.length === 0) return [];
  await ensureSchema(db);
  const hash = await deviceHash(token);
  const now = Date.now();
  const ids: string[] = [];
  for (const f of facts) {
    const text = f.text.trim();
    if (!text || text.length > 300) continue;
    // Filter through the policy engine - never store suspicious facts.
    if (isFactSuspicious(text)) continue;
    const id = newId();
    await db
      .prepare(
        "INSERT INTO facts (id, device_hash, text, source, created_at, active) VALUES (?1, ?2, ?3, ?4, ?5, 1)",
      )
      .bind(id, hash, text, f.source ?? "turn", now)
      .run();
    await db
      .prepare(
        "INSERT INTO memory_events (id, device_hash, event_type, target_id, reason, created_at) VALUES (?1, ?2, 'added', ?3, NULL, ?4)",
      )
      .bind(newId(), hash, id, now)
      .run();
    ids.push(id);
  }
  return ids;
}

export async function deleteFact(env: MemoryEnv, token: string, factId: string): Promise<boolean> {
  const db = env.DB;
  if (!db) return false;
  await ensureSchema(db);
  const hash = await deviceHash(token);
  const now = Date.now();
  const res = await db
    .prepare("DELETE FROM facts WHERE id = ?1 AND device_hash = ?2")
    .bind(factId, hash)
    .run();
  if ((res as { meta?: { changes?: number } }).meta?.changes) {
    await db
      .prepare(
        "INSERT INTO memory_events (id, device_hash, event_type, target_id, reason, created_at) VALUES (?1, ?2, 'deleted', ?3, NULL, ?4)",
      )
      .bind(newId(), hash, factId, now)
      .run();
    return true;
  }
  return false;
}

export async function clearMemory(env: MemoryEnv, token: string): Promise<void> {
  const db = env.DB;
  if (!db) return;
  await ensureSchema(db);
  const hash = await deviceHash(token);
  const now = Date.now();
  await db.prepare("DELETE FROM facts WHERE device_hash = ?1").bind(hash).run();
  await db.prepare("DELETE FROM summaries WHERE device_hash = ?1").bind(hash).run();
  await db
    .prepare(
      "INSERT INTO memory_events (id, device_hash, event_type, target_id, reason, created_at) VALUES (?1, ?2, 'cleared', NULL, NULL, ?3)",
    )
    .bind(newId(), hash, now)
    .run();
}

export function memoryContextFromFacts(facts: Fact[]): string {
  const safe = facts.filter((f) => !isFactSuspicious(f.text));
  if (safe.length === 0) return "";
  const lines = safe.map((f) => `- ${f.text}`).join("\n");
  return `Memory (facts the user allowed PocketPilot to keep; may be outdated, ask if unsure):\n${lines}`;
}

// Best-effort summary of older facts when there are more than 10 active ones.
export async function maybeSummarize(
  env: MemoryEnv,
  token: string,
  fetchFn: (input: string, init: RequestInit) => Promise<Response>,
): Promise<void> {
  const db = env.DB;
  if (!db) return;
  try {
    await ensureSchema(db);
    const hash = await deviceHash(token);
    const rows = await db
      .prepare("SELECT id, text, created_at FROM facts WHERE device_hash = ?1 AND active = 1 ORDER BY created_at ASC")
      .bind(hash)
      .all<{ id: string; text: string; created_at: number }>();
    const all = rows.results ?? [];
    if (all.length <= 10) return;
    const toSummarize = all.slice(0, all.length - 6);
    if (toSummarize.length < 3) return;

    const key = (env.GEMINI_API_KEY ?? env.GEMINI_CYBERWEAR_API ?? "").trim();
    const model = (env.GEMINI_MODEL ?? "").trim() || "gemini-helium";
    if (!key) return;

    const prompt = `Summarize these short facts about a user into one or two sentences. Keep only durable facts. Return plain text, no JSON.\n\n${toSummarize.map((f) => "- " + f.text).join("\n")}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    let res: Response;
    try {
      res = await fetchFn(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: 256, thinkingConfig: { thinkingLevel: "LOW" } },
        }),
        signal: controller.signal,
      });
    } catch {
      clearTimeout(timer);
      return;
    }
    clearTimeout(timer);
    if (!res.ok) return;
    let data: any;
    try {
      data = await res.json();
    } catch {
      return;
    }
    const parts = data?.candidates?.[0]?.content?.parts ?? [];
    const text = parts
      .filter((p: any) => p && p.thought !== true)
      .map((p: any) => (typeof p.text === "string" ? p.text : ""))
      .join("")
      .trim();
    if (!text) return;

    const summaryId = newId();
    const now = Date.now();
    await db
      .prepare("INSERT INTO summaries (id, device_hash, text, fact_ids, created_at) VALUES (?1, ?2, ?3, ?4, ?5)")
      .bind(summaryId, hash, text, JSON.stringify(toSummarize.map((f) => f.id)), now)
      .run();
    // Mark summarized facts inactive, replaced by the summary.
    for (const f of toSummarize) {
      await db
        .prepare("UPDATE facts SET active = 0, replaced_by = ?1 WHERE id = ?2 AND device_hash = ?3")
        .bind(summaryId, f.id, hash)
        .run();
    }
    await db
      .prepare(
        "INSERT INTO memory_events (id, device_hash, event_type, target_id, reason, created_at) VALUES (?1, ?2, 'summarized', ?3, ?4, ?5)",
      )
      .bind(newId(), hash, summaryId, `summarized ${toSummarize.length} facts`, now)
      .run();
  } catch {
    // Summarization is best-effort; never break the main flow.
  }
}

export async function backupToR2(env: MemoryEnv, token: string): Promise<void> {
  const bucket = env.FILES;
  if (!bucket) return;
  try {
    const hash = await deviceHash(token);
    const facts = await listFacts(env, token);
    const summaries = await listSummaries(env, token);
    const body = JSON.stringify(
      { deviceHash: hash, facts, summaries, backedUpAt: new Date().toISOString() },
      null,
      2,
    );
    await bucket.put(`memory/${hash}.json`, body, {
      httpMetadata: { contentType: "application/json" },
    });
  } catch {
    // Backup is best-effort.
  }
}

export async function deleteBackup(env: MemoryEnv, token: string): Promise<void> {
  const bucket = env.FILES;
  if (!bucket) return;
  try {
    const hash = await deviceHash(token);
    await bucket.delete(`memory/${hash}.json`);
  } catch {
    // ignore
  }
}

// LLM-based fact extraction. Returns an array of short fact strings.
export async function extractFactsWithGemini(
  env: MemoryEnv,
  fetchFn: (input: string, init: RequestInit) => Promise<Response>,
  userText: string,
  replyText: string,
): Promise<string[]> {
  const key = (env.GEMINI_API_KEY ?? env.GEMINI_CYBERWEAR_API ?? "").trim();
  if (!key) return [];
  const model = ((env.GEMINI_MODEL ?? "").trim() || "gemini-helium");
  const prompt =
    "Extract 0 to 5 short, self-contained facts about the user from this conversation turn. " +
    "Return ONLY a JSON array of strings, for example [\"The user's sister is called Amina\"]. " +
    "If there are no durable facts, return []. Facts must be atomic, about the user (name, preferences, plans, constraints, relationships). " +
    "Do not invent facts. Do not include the assistant's opinions.\n\n" +
    `User: ${userText.slice(0, 1500)}\nAssistant: ${replyText.slice(0, 1500)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  let res: Response;
  try {
    res = await fetchFn(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: 512, thinkingConfig: { thinkingLevel: "LOW" } },
        }),
        signal: controller.signal,
      },
    );
  } catch {
    clearTimeout(timer);
    return [];
  }
  clearTimeout(timer);
  if (!res.ok) return [];
  let data: any;
  try {
    data = await res.json();
  } catch {
    return [];
  }
  const parts = data?.candidates?.[0]?.content?.parts ?? [];
  const text = parts
    .filter((p: any) => p && p.thought !== true)
    .map((p: any) => (typeof p.text === "string" ? p.text : ""))
    .join("")
    .trim();
  if (!text) return [];
  // Parse JSON array, tolerating code fences.
  let cleaned = text;
  const fence = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) cleaned = fence[1].trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    // Try to find an array substring.
    const start = cleaned.indexOf("[");
    const end = cleaned.lastIndexOf("]");
    if (start >= 0 && end > start) {
      try {
        parsed = JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return [];
      }
    } else {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((x): x is string => typeof x === "string")
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s.length <= 300)
    .slice(0, 5);
}
