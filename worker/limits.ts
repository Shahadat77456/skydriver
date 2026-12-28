// Phase 6: anonymous device token hashing and daily limits in D1.
// No accounts: the phone keeps a random token; D1 keeps only its SHA-256 hash.

export interface LimitsEnv {
  DB?: D1Database;
  /** Test override for the per-device limit. The old name DEVICE_DAILY_LIMIT is ignored on purpose. */
  DEVICE_DAILY_LIMIT_OVERRIDE?: string;
  GLOBAL_DAILY_LIMIT?: string;
  IP_DAILY_LIMIT?: string;
  QWEN_BACKUP_DAILY_LIMIT?: string;
}

export const DEFAULT_DEVICE_DAILY_LIMIT = 20;
export const DEFAULT_GLOBAL_DAILY_LIMIT = 200;
// Same network (IP hash) cap: stops limit bypass by minting new device tokens.
export const DEFAULT_IP_DAILY_LIMIT = 60;
// Hard cap on backup-model calls per day, even when the backup key is enabled.
export const DEFAULT_QWEN_BACKUP_DAILY_LIMIT = 20;

// Same shape the phone sends: random hex or base64url token, 16 to 128 chars.
export const DEVICE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;
// "Use my own free Gemini key" header value: typical Google AI Studio keys are 39 chars.
export const OWN_KEY_PATTERN = /^[A-Za-z0-9_-]{20,128}$/;

const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS devices (token_hash TEXT PRIMARY KEY, created_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS usage (day TEXT NOT NULL, scope TEXT NOT NULL, id TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (day, scope, id))",
];

const schemaReady = new WeakSet<object>();

async function ensureSchema(db: D1Database): Promise<void> {
  if (schemaReady.has(db)) return;
  for (const sql of SCHEMA) {
    await db.prepare(sql).run();
  }
  schemaReady.add(db);
}

/** UTC day key, for example 2026-12-26. Limits reset at 00:00 UTC. */
export function utcDay(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

/** Read a positive whole number from an optional env value; fall back on bad input. */
export function limitFromEnv(raw: string | undefined, fallback: number): number {
  const text = (raw ?? "").trim();
  if (!/^[0-9]{1,6}$/.test(text)) return fallback;
  const value = Number.parseInt(text, 10);
  return value > 0 ? value : fallback;
}

/** SHA-256 hex of a device token. The raw token is never stored on the server. */
export async function hashToken(token: string): Promise<string> {
  const bytes = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export type LimitOutcome =
  | { ok: true; day: string; deviceCount: number; remainingDevice: number; globalCount: number }
  | {
      ok: false;
      error: "device_limit" | "ip_limit" | "global_limit";
      limit: number;
      retryAfterSeconds: number;
    }
  | { ok: false; error: "storage_unavailable" };

/**
 * Count one shared-key request for this device and for the whole site.
 * Both counters are single atomic upserts; the WHERE clause stops the update at the limit,
 * so two requests at the same moment cannot both pass the last slot.
 */
export async function consumeDailyLimit(
  env: LimitsEnv,
  token: string,
  now = Date.now(),
  clientIp?: string,
): Promise<LimitOutcome> {
  const db = env.DB;
  if (!db) return { ok: false, error: "storage_unavailable" };
  try {
    await ensureSchema(db);
  } catch {
    return { ok: false, error: "storage_unavailable" };
  }

  const day = utcDay(now);
  const tokenHash = await hashToken(token);
  const deviceLimit = limitFromEnv(env.DEVICE_DAILY_LIMIT_OVERRIDE, DEFAULT_DEVICE_DAILY_LIMIT);
  const ipLimit = limitFromEnv(env.IP_DAILY_LIMIT, DEFAULT_IP_DAILY_LIMIT);
  const globalLimit = limitFromEnv(env.GLOBAL_DAILY_LIMIT, DEFAULT_GLOBAL_DAILY_LIMIT);
  const nextDayStart = Date.parse(`${day}T00:00:00Z`) + 86_400_000;
  const retryAfterSeconds = Math.max(1, Math.ceil((nextDayStart - now) / 1000));

  try {
    await db
      .prepare(
        "INSERT INTO devices (token_hash, created_at, last_seen_at) VALUES (?1, ?2, ?2) ON CONFLICT(token_hash) DO UPDATE SET last_seen_at = ?2",
      )
      .bind(tokenHash, now)
      .run();

    const device = await db
      .prepare(
        "INSERT INTO usage (day, scope, id, count) VALUES (?1, 'device', ?2, 1) ON CONFLICT(day, scope, id) DO UPDATE SET count = usage.count + 1 WHERE usage.count < ?3 RETURNING count",
      )
      .bind(day, tokenHash, deviceLimit)
      .first<{ count: number }>();
    if (!device) {
      return { ok: false, error: "device_limit", limit: deviceLimit, retryAfterSeconds };
    }

    // Same network: a new device token on the same IP shares this daily counter.
    // Only the SHA-256 hash of the IP is stored.
    const ip = clientIp ? clientIp.trim() : "";
    if (ip) {
      const ipHash = await hashToken(ip);
      const ipRow = await db
        .prepare(
          "INSERT INTO usage (day, scope, id, count) VALUES (?1, 'ip', ?2, 1) ON CONFLICT(day, scope, id) DO UPDATE SET count = usage.count + 1 WHERE usage.count < ?3 RETURNING count",
        )
        .bind(day, ipHash, ipLimit)
        .first<{ count: number }>();
      if (!ipRow) {
        return { ok: false, error: "ip_limit", limit: ipLimit, retryAfterSeconds };
      }
    }

    const global = await db
      .prepare(
        "INSERT INTO usage (day, scope, id, count) VALUES (?1, 'global', 'all', 1) ON CONFLICT(day, scope, id) DO UPDATE SET count = usage.count + 1 WHERE usage.count < ?2 RETURNING count",
      )
      .bind(day, globalLimit)
      .first<{ count: number }>();
    if (!global) {
      return { ok: false, error: "global_limit", limit: globalLimit, retryAfterSeconds };
    }

    return {
      ok: true,
      day,
      deviceCount: device.count,
      remainingDevice: Math.max(0, deviceLimit - device.count),
      globalCount: global.count,
    };
  } catch {
    return { ok: false, error: "storage_unavailable" };
  }
}

/**
 * Count one backup-model (Qwen) call for the whole site today.
 * Returns false when D1 is missing, fails, or the daily backup cap is reached.
 */
export async function consumeBackupLimit(env: LimitsEnv, now = Date.now()): Promise<boolean> {
  const db = env.DB;
  if (!db) return false;
  const limit = limitFromEnv(env.QWEN_BACKUP_DAILY_LIMIT, DEFAULT_QWEN_BACKUP_DAILY_LIMIT);
  try {
    await ensureSchema(db);
    const row = await db
      .prepare(
        "INSERT INTO usage (day, scope, id, count) VALUES (?1, 'backup', 'qwen', 1) ON CONFLICT(day, scope, id) DO UPDATE SET count = usage.count + 1 WHERE usage.count < ?2 RETURNING count",
      )
      .bind(utcDay(now), limit)
      .first<{ count: number }>();
    return Boolean(row);
  } catch {
    return false;
  }
}

export type AgentOutcome = "ok" | "limit" | "limited" | "rejected" | "timeout" | "upstream" | "config" | "error";

// Daily counters only: provider and outcome, no prompt text, no device or IP id.
const AGENT_LOG_RETENTION_DAYS = 7;
let lastPrunedDay = "";

/** Count one finished agent request per provider and outcome. Best effort; never breaks the reply. */
export async function recordAgentOutcome(
  env: LimitsEnv,
  provider: string,
  outcome: AgentOutcome,
  now = Date.now(),
): Promise<void> {
  const db = env.DB;
  if (!db) return;
  const safeProvider = provider.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 16) || "unknown";
  try {
    await ensureSchema(db);
    const day = utcDay(now);
    await db
      .prepare(
        "INSERT INTO usage (day, scope, id, count) VALUES (?1, 'agent', ?2, 1) ON CONFLICT(day, scope, id) DO UPDATE SET count = usage.count + 1",
      )
      .bind(day, `${safeProvider}:${outcome}`)
      .run();
    if (lastPrunedDay !== day) {
      lastPrunedDay = day;
      const cutoff = utcDay(now - AGENT_LOG_RETENTION_DAYS * 86_400_000);
      await db
        .prepare("DELETE FROM usage WHERE scope = 'agent' AND day < ?1")
        .bind(cutoff)
        .run();
    }
  } catch {
    // Counting is best effort.
  }
}
