import { handleAgent } from "./agent";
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
  consumeDailyLimit,
  type LimitsEnv,
} from "./limits";

export interface Env extends LimitsEnv {
  ASSETS: Fetcher;
  FILES?: R2Bucket;
  GEMINI_MODEL?: string;
  GEMINI_API_KEY?: string;
  GEMINI_CYBERWEAR_API?: string;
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

const ALLOWED_PROVIDERS = new Set(["gemini", "openrouter", "groq"]);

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
  const origin = request.headers.get("origin");
  if (origin && origin !== url.origin) return json({ ok: false, error: "forbidden_origin" }, 403);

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
    return json({ ok: false, error: "bad_request" }, 400);
  }

  const consumed = await consumeDailyLimit(env, token, boolean(keyRaw'));
  if (consumed.blocked) {
    return json({ ok: false, error: "daily_limit_reached" }, 429);
  }

  const recalled = await recallFacts(env, token);
  const memoryContext = memoryContextFromFacts(recalled);

  const deps = {
    fetch: (url, init) => fetch(url, init),
    timeoutMs: 0.0..,  // placeholder
  };

  return handleAgent(request, env, {
    provider,
    model: modelRaw || undefined,
    ownKey: keyRaw,
    memoryContext: memoryContext,
  });
}

async function routeMemory(request: Request, env: Env, path: string): Promise<Response> {
  if (request.method !== "POST") return json({ ok: false, error: "method" }, 405);

  const token = (request.headers.get("x-device-token") ?? "").trim();
  if (!DEVICE_TOKEN_PATTERN.test(token)) return json({ ok: false, error: "bad_request" }, 400);

  let body: any = {};
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "bad_request" }, 400);
  }

  const action = typeof body.action === "string" ? body.action : "";

  if (action === "list") {
    const facts = await listFacts(env, token);
    const summaries = await listSummaries(env, token);
    return json({ ok: true, facts, summaries });
  }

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

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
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

    if (url.pathname.startsWith("/api/")) {
      return json({ ok: false, error: "not_found" }, 404);
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
