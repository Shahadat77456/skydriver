import { handleAgent } from "./agent";
import { checkUserText, isFactSuspicious } from "./policy";
import {
  addFacts,
  backupToR2,
  clearMemory,
  deleteBackup,
  deleteFact,
  extractFactsWithGemini,
  isMemoryEnabled,
  listFacts,
  listSummaries,
  maybeSummarize,
  memoryContextFromFacts,
  recallFacts,
  setMemoryEnabled,
} from "./memory";
import {
  DEVICE_TOKEN_PATTERN,
  OWN_KEY_PATTERN,
  consumeBackupLimit,
  consumeDailyLimit,
  hashToken,
  recordAgentOutcome,
  type AgentOutcome,
  type LimitsEnv,
} from "./limits";
import {
  mintShotToken,
  consumeShotToken,
  analyzeScreenshot,
  storeSharedImage,
  loadSharedImage,
  type ShotEnv,
} from "./shot";

export interface Env extends LimitsEnv {
  ASSETS: Fetcher;
  FILES?: R2Bucket;
  GEMINI_MODEL?: string;
  GEMINI_FALLBACK_MODELS?: string;
  GEMINI_API_KEY?: string;
  GEMINI_CYBERWEAR_API?: string;
  OPENROUTER_API_KEY?: string;
  GROQ_API_KEY?: string;
  ALIBABA_API_KEY?: string;
  ALIBABA_MODEL?: string;
  ALIBABA_BASE_URL?: string;
  ALIBABA_BACKUP_ENABLED?: string;
  ADMIN_SECRET?: string;
}

// --- Paid export entitlements (server-side gate) ---
const ENTITLEMENT_SCHEMA = [
  "CREATE TABLE IF NOT EXISTS entitlements (device_hash TEXT PRIMARY KEY, paid INTEGER NOT NULL DEFAULT 0, paid_until INTEGER, provider TEXT, provider_ref TEXT, updated_at INTEGER NOT NULL)",
];
const entitlementSchemaReady = new WeakSet<object>();

async function ensureEntitlementSchema(db: D1Database): Promise<void> {
  if (entitlementSchemaReady.has(db)) return;
  for (const sql of ENTITLEMENT_SCHEMA) {
    try {
      await db.prepare(sql).run();
    } catch {
      // ignore
    }
  }
  entitlementSchemaReady.add(db);
}

async function checkExportEntitlement(env: Env, token: string): Promise<{ allowed: boolean; paidUntil?: number }> {
  const db = env.DB;
  if (!db) return { allowed: false };
  try {
    await ensureEntitlementSchema(db);
    const hash = await hashToken(token);
    const row = await db
      .prepare("SELECT paid, paid_until FROM entitlements WHERE device_hash = ?1")
      .bind(hash)
      .first<{ paid: number; paid_until: number | null }>();
    if (!row || row.paid !== 1) return { allowed: false };
    if (row.paid_until && Date.now() > row.paid_until) return { allowed: false };
    return { allowed: true, paidUntil: row.paid_until ?? undefined };
  } catch {
    return { allowed: false };
  }
}

async function grantExportEntitlement(
  env: Env,
  token: string,
  provider: string,
  providerRef: string,
  days: number,
): Promise<boolean> {
  const db = env.DB;
  if (!db) return false;
  try {
    await ensureEntitlementSchema(db);
    const hash = await hashToken(token);
    const now = Date.now();
    const paidUntil = now + days * 24 * 60 * 60 * 1000;
    await db
      .prepare(
        "INSERT INTO entitlements (device_hash, paid, paid_until, provider, provider_ref, updated_at) VALUES (?1, 1, ?2, ?3, ?4, ?5) ON CONFLICT(device_hash) DO UPDATE SET paid = 1, paid_until = ?2, provider = ?3, provider_ref = ?4, updated_at = ?5",
      )
      .bind(hash, paidUntil, provider, providerRef, now)
      .run();
    return true;
  } catch {
    return false;
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

// Capacitor serves the bundled web UI from a local origin inside the APK.
// Only requests that carry the native client marker may use these origins.
const NATIVE_APP_ORIGINS = new Set([
  "https://localhost",
  "http://localhost",
  "capacitor://localhost",
]);

function nativeAppOrigin(request: Request): string | null {
  const origin = request.headers.get("origin");
  if (!origin) return null;
  if (request.headers.get("x-skydriver-client") !== "native") return null;
  return NATIVE_APP_ORIGINS.has(origin) ? origin : null;
}

function isAllowedOrigin(request: Request, url: URL): boolean {
  const origin = request.headers.get("origin");
  if (!origin || origin === url.origin) return true;
  return nativeAppOrigin(request) === origin;
}

function nativeCorsHeaders(origin: string): Record<string, string> {
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers":
      "content-type, x-device-token, x-provider, x-provider-key, x-provider-model, x-gemini-key, x-shot-token, x-skydriver-client",
    "access-control-expose-headers":
      "x-agent-model, x-agent-provider, x-agent-attempts, x-agent-duration-ms, x-agent-tokens-in, x-agent-tokens-out",
    "access-control-max-age": "600",
    vary: "Origin",
  };
}

const ALLOWED_PROVIDERS = new Set(["gemini", "openrouter", "groq", "qwen"]);

// Model ids for OpenAI-compatible providers can contain slashes and colons.
const PROVIDER_MODEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,119}$/;

/**
 * Gate for POST /api/agent:
 * - same-origin only (block cross-site browser calls),
 * - anonymous device token required (random id kept on the phone),
 * - own free key in a header skips the shared daily limit,
 * - shared use counts one request per device and one for the whole site in D1.
 */
async function routeAgent(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return json({ ok: false, error: "method" }, 405);

  const url = new URL(request.url);
  if (!isAllowedOrigin(request, url)) return json({ ok: false, error: "forbidden_origin" }, 403);

  const providerRaw = (request.headers.get("x-provider") ?? "gemini").trim().toLowerCase();
  const provider = ALLOWED_PROVIDERS.has(providerRaw) ? providerRaw : "gemini";

  const keyRaw = (
    request.headers.get("x-provider-key") ??
    request.headers.get("x-gemini-key") ??
    ""
  ).trim();
  if (keyRaw && !OWN_KEY_PATTERN.test(keyRaw)) {
    return json({ ok: false, error: "bad_request" }, 400);
  }

  const modelRaw = (request.headers.get("x-provider-model") ?? "").trim();
  if (modelRaw && !PROVIDER_MODEL_PATTERN.test(modelRaw)) {
    return json({ ok: false, error: "bad_request" }, 400);
  }

  const token = (request.headers.get("x-device-token") ?? "").trim();
  if (!DEVICE_TOKEN_PATTERN.test(token)) {
    return json({ ok: false, error: "device_token_required" }, 400);
  }

  const ownKey = keyRaw || undefined;
  // The Qwen backup cannot use audio. Do not replace a slow audio answer with it.
  let inputHasAudio = false;

  // Read the request body to check user text before the model.
  // We need to clone the request since handleAgent will read it again.
  // Instead, check the text from a cloned request.
  try {
    const cloned = request.clone();
    const raw = await cloned.text();
    let parsed: unknown = null;
    try { parsed = JSON.parse(raw); } catch { parsed = null; }
    const input = (parsed && typeof parsed === "object" ? parsed : {}) as Record<string, unknown>;
    inputHasAudio = Boolean(input.audio && typeof input.audio === "object");
    const text = typeof input.text === "string" ? input.text : "";
    if (text) {
      const check = checkUserText(text);
      if (check.blocked) {
        return json({ ok: false, error: "blocked" }, 422);
      }
    }
  } catch {
    // If we can't read the body, let handleAgent handle it.
  }

  // Recall memory facts for this device (only if memory is on) and inject into the prompt.
  let memoryContext: string | undefined;
  if (await isMemoryEnabled(env, token)) {
    const facts = await recallFacts(env, token, 6, 600);
    const ctx = memoryContextFromFacts(facts);
    if (ctx) memoryContext = ctx;
  }

  const primaryRequest = request.clone();
  // True when our own gate stopped the request (device/IP/global limit or storage).
  // The Qwen backup must never run in that case, or it would bypass the daily limits.
  let limitBlocked = false;
  const deps = {
    provider,
    model: modelRaw || undefined,
    ownKey,
    memoryContext,
    beforeModel: ownKey
      ? undefined
      : async () => {
          const clientIp = (request.headers.get("cf-connecting-ip") ?? "").trim() || undefined;
          const outcome = await consumeDailyLimit(env, token, Date.now(), clientIp);
          if (outcome.ok) return null;
          limitBlocked = true;
          if (outcome.error === "storage_unavailable") {
            return json({ ok: false, error: "storage_unavailable" }, 503);
          }
          const res = json({ ok: false, error: outcome.error, limit: outcome.limit }, 429);
          res.headers.set("retry-after", String(outcome.retryAfterSeconds));
          return res;
        },
  };
  const primaryRes = await handleAgent(primaryRequest, env, deps);

  // Backup path: try Alibaba Qwen once when the primary shared-key call fails.
  // Disabled unless ALIBABA_BACKUP_ENABLED=true and a key is set, to avoid paid use.
  const backupEnabled = (env.ALIBABA_BACKUP_ENABLED ?? "").trim().toLowerCase() === "true";
  const backupKey = (env.ALIBABA_API_KEY ?? "").trim();
  const canBackup =
    backupEnabled && Boolean(backupKey) && !ownKey && provider !== "qwen" && !limitBlocked && !inputHasAudio;
  const fallbackStatuses = new Set([429, 500, 502, 503, 504]);
  let finalRes = primaryRes;
  let finalProvider = provider;
  if (canBackup && fallbackStatuses.has(primaryRes.status)) {
    // Hard daily cap on backup calls in D1: stop before paid use even when enabled.
    if (await consumeBackupLimit(env)) {
      try {
        const backupRes = await handleAgent(request.clone(), env, {
          provider: "qwen",
          model: (env.ALIBABA_MODEL ?? "").trim() || "qwen4-35b-a3b",
          ownKey: undefined,
          memoryContext,
          beforeModel: undefined,
          // One attempt of 15 s: primary worst case (~41 s) + backup stays inside the app's 75 s limit.
          maxAttempts: 1,
          timeoutMs: 15_000,
        });
        finalRes = backupRes;
        finalProvider = "qwen";
      } catch {
        // Fall through to the primary error response.
      }
    }
  }
  await recordAgentOutcome(env, finalProvider, agentOutcome(finalRes.status, limitBlocked));
  return finalRes;
}

/** Low-cardinality result label for the daily agent counters. */
function agentOutcome(status: number, limitBlocked: boolean): AgentOutcome {
  if (limitBlocked) return "limit";
  if (status === 200) return "ok";
  if (status === 429) return "limited";
  if (status === 504) return "timeout";
  if (status === 503) return "config";
  if (status === 502 || status >= 500) return "upstream";
  if (status >= 400) return "rejected";
  return "error";
}

async function routeMemory(request: Request, env: Env, pathname: string): Promise<Response> {
  const url = new URL(request.url);
  if (!isAllowedOrigin(request, url)) return json({ ok: false, error: "forbidden_origin" }, 403);

  const token = (request.headers.get("x-device-token") ?? "").trim();
  if (!DEVICE_TOKEN_PATTERN.test(token)) {
    return json({ ok: false, error: "device_token_required" }, 400);
  }

  if (request.method === "GET") {
    if (pathname !== "/api/memory") return json({ ok: false, error: "not_found" }, 404);
    const enabled = await isMemoryEnabled(env, token);
    const facts = await listFacts(env, token);
    const summaries = await listSummaries(env, token);
    return json({ ok: true, enabled, facts, summaries });
  }

  if (request.method !== "POST") return json({ ok: false, error: "method" }, 405);

  let raw = "";
  try {
    raw = await request.text();
  } catch {
    return json({ ok: false, error: "bad_request" }, 400);
  }
  let parsed: unknown = {};
  if (raw.trim()) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return json({ ok: false, error: "bad_request" }, 400);
    }
  }
  const body = (parsed && typeof parsed === "object" ? parsed : {}) as Record<string, unknown>;

  if (pathname === "/api/memory/extract") {
    const userText = typeof body.text === "string" ? body.text : "";
    const replyText = typeof body.reply === "string" ? body.reply : "";
    if (!userText && !replyText) return json({ ok: false, error: "bad_request" }, 400);
    if (!(await isMemoryEnabled(env, token))) {
      return json({ ok: true, extracted: 0, saved: [] });
    }
    const extracted = await extractFactsWithGemini(env, (u, i) => fetch(u, i), userText, replyText);
    // Filter through policy engine before saving.
    const safeExtracted = extracted.filter((t) => !isFactSuspicious(t));
    const saved = await addFacts(
      env,
      token,
      safeExtracted.map((t) => ({ text: t, source: "turn" })),
    );
    // Best-effort: summarize older facts and back up to R2.
    try {
      await maybeSummarize(env, token, (u, i) => fetch(u, i));
    } catch {
      // ignore
    }
    await backupToR2(env, token);
    return json({ ok: true, extracted: extracted.length, saved });
  }

  const action = typeof body.action === "string" ? body.action : "";

  if (action === "set_enabled") {
    const enabled = body.enabled === true;
    await setMemoryEnabled(env, token, enabled);
    if (enabled) await backupToR2(env, token);
    else await deleteBackup(env, token);
    return json({ ok: true, enabled });
  }

  if (action === "delete_fact") {
    const id = typeof body.id === "string" ? body.id : "";
    if (!id) return json({ ok: false, error: "bad_request" }, 400);
    const ok = await deleteFact(env, token, id);
    await backupToR2(env, token);
    return json({ ok: true, deleted: ok });
  }

  if (action === "clear") {
    await clearMemory(env, token);
    await deleteBackup(env, token);
    return json({ ok: true, cleared: true });
  }

  if (action === "backup") {
    await backupToR2(env, token);
    return json({ ok: true, backedUp: true });
  }

  return json({ ok: false, error: "bad_request" }, 400);
}

async function route(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      if (request.method !== "GET") return json({ ok: false, error: "method" }, 405);
      return json({ ok: true, name: "skydriver" });
    }

    if (url.pathname === "/api/agent") {
      return routeAgent(request, env);
    }

    if (url.pathname === "/api/memory" || url.pathname === "/api/memory/extract") {
      return routeMemory(request, env, url.pathname);
    }

    if (url.pathname === "/api/export/check") {
      if (request.method !== "GET") return json({ ok: false, error: "method" }, 405);
      if (!isAllowedOrigin(request, url)) return json({ ok: false, error: "forbidden_origin" }, 403);
      const token = (request.headers.get("x-device-token") ?? "").trim();
      if (!DEVICE_TOKEN_PATTERN.test(token)) {
        return json({ ok: false, error: "device_token_required" }, 400);
      }
      const result = await checkExportEntitlement(env, token);
      return json({ ok: true, allowed: result.allowed, paidUntil: result.paidUntil });
    }

    if (url.pathname === "/api/admin/grant-entitlement") {
      if (request.method !== "POST") return json({ ok: false, error: "method" }, 405);
      // Protected by ADMIN_SECRET. Freemius webhook will call this later.
      const secret = (request.headers.get("x-admin-secret") ?? "").trim();
      if (!env.ADMIN_SECRET || secret !== env.ADMIN_SECRET) {
        return json({ ok: false, error: "forbidden" }, 403);
      }
      let raw = "";
      try { raw = await request.text(); } catch { return json({ ok: false, error: "bad_request" }, 400); }
      let parsed: unknown = {};
      if (raw.trim()) {
        try { parsed = JSON.parse(raw); } catch { return json({ ok: false, error: "bad_request" }, 400); }
      }
      const body = (parsed && typeof parsed === "object" ? parsed : {}) as Record<string, unknown>;
      const token = typeof body.deviceToken === "string" ? body.deviceToken.trim() : "";
      const days = typeof body.days === "number" ? body.days : 30;
      if (!DEVICE_TOKEN_PATTERN.test(token)) {
        return json({ ok: false, error: "bad_request" }, 400);
      }
      const ok = await grantExportEntitlement(env, token, "manual", "admin-grant", days);
      return json({ ok, granted: ok });
    }

    // --- Phase 7: screen help ---
    if (url.pathname === "/api/shot/pair") {
      if (request.method !== "POST") return json({ ok: false, error: "method" }, 405);
      if (!isAllowedOrigin(request, url)) return json({ ok: false, error: "forbidden_origin" }, 403);
      const token = (request.headers.get("x-device-token") ?? "").trim();
      if (!DEVICE_TOKEN_PATTERN.test(token)) {
        return json({ ok: false, error: "device_token_required" }, 400);
      }
      const result = await mintShotToken(env as ShotEnv, token);
      if (!result) return json({ ok: false, error: "storage_unavailable" }, 503);
      return json({ ok: true, token: result.token, expiresAt: result.expiresAt });
    }

    if (url.pathname === "/api/shot") {
      if (request.method !== "POST") return json({ ok: false, error: "method" }, 405);
      const cl = request.headers.get("content-length");
      if (cl && Number(cl) > 6 * 1024 * 1024) return json({ ok: false, error: "too_large" }, 413);
      const shotToken = (request.headers.get("x-shot-token") ?? "").trim();
      if (!shotToken) return json({ ok: false, error: "token_required" }, 400);
      const v = await consumeShotToken(env as ShotEnv, shotToken);
      if (!v.ok) return json({ ok: false, error: v.reason }, 403);
      let form: FormData;
      try {
        form = await request.formData();
      } catch {
        return json({ ok: false, error: "bad_request" }, 400);
      }
      const fileField = form.get("file") ?? form.get("screenshot") ?? form.get("image");
      if (!(fileField instanceof File)) return json({ ok: false, error: "no_file" }, 400);
      if (fileField.size > 5 * 1024 * 1024) return json({ ok: false, error: "too_large" }, 413);
      if (!fileField.type.startsWith("image/")) return json({ ok: false, error: "not_image" }, 400);
      const bytes = new Uint8Array(await fileField.arrayBuffer());
      const text = await analyzeScreenshot(env as ShotEnv, bytes, fileField.type);
      return json({ ok: true, text });
    }

    if (url.pathname === "/api/share") {
      if (request.method !== "POST") return json({ ok: false, error: "method" }, 405);
      const cl = request.headers.get("content-length");
      if (cl && Number(cl) > 9 * 1024 * 1024) return json({ ok: false, error: "too_large" }, 413);
      let form: FormData;
      try {
        form = await request.formData();
      } catch {
        return json({ ok: false, error: "bad_request" }, 400);
      }
      const fileField = form.get("file") ?? form.get("screenshot") ?? form.get("image");
      if (!(fileField instanceof File)) return json({ ok: false, error: "no_file" }, 400);
      if (fileField.size > 8 * 1024 * 1024) return json({ ok: false, error: "too_large" }, 413);
      if (!fileField.type.startsWith("image/")) return json({ ok: false, error: "not_image" }, 400);
      const bytes = new Uint8Array(await fileField.arrayBuffer());
      const id = await storeSharedImage(env as ShotEnv, bytes, fileField.type);
      if (!id) return json({ ok: false, error: "storage_unavailable" }, 503);
      return Response.redirect(`${url.origin}/?shared=${id}`, 303);
    }

    const shareMatch = url.pathname.match(/^\/api\/share\/([a-f0-9]{24,48})$/);
    if (shareMatch && request.method === "GET") {
      const img = await loadSharedImage(env as ShotEnv, shareMatch[1]);
      if (!img) return json({ ok: false, error: "not_found" }, 404);
      return new Response(img.bytes, {
        headers: { "content-type": img.mime, "cache-control": "no-store" },
      });
    }

    if (url.pathname.startsWith("/api/")) {
      return json({ ok: false, error: "not_found" }, 404);
    }

    return env.ASSETS.fetch(request);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const isApi = url.pathname.startsWith("/api/");
    const nativeOrigin = isApi ? nativeAppOrigin(request) : null;

    if (isApi && request.method === "OPTIONS") {
      if (!nativeOrigin) return json({ ok: false, error: "forbidden_origin" }, 403);
      return new Response(null, { status: 204, headers: nativeCorsHeaders(nativeOrigin) });
    }

    const response = await route(request, env);
    if (!nativeOrigin) return response;

    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(nativeCorsHeaders(nativeOrigin))) {
      headers.set(name, value);
    }
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
} satisfies ExportedHandler<Env>;
