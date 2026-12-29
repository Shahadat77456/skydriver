import { describe, expect, it, vi } from "vitest";
import worker, { type Env } from "./index";
import { FakeD1 } from "./fakeD1";

const TOKEN = "a".repeat(64);
const BASE_ENV = {
  ASSETS: { fetch: async () => new Response("asset", { status: 200 }) },
  GEMINI_MODEL: "",
};

function env(extra: Partial<Env> = {}): Env {
  return { ...BASE_ENV, ...extra } as unknown as Env;
}

function postAgent(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request("https://example.com/api/agent", {
    method: "POST",
    headers: { "content-type": "application/json", "x-device-token": TOKEN, ...headers },
    body: JSON.stringify(body),
  });
}

describe("worker", () => {
  it("blocks blocked user text before the model", async () => {
    const fake = new FakeD1();
    const res = await worker.fetch(
      postAgent({ text: "Pay my electricity bill" }),
      env({ GEMINI_MODEL: "gemini-helium", GEMINI_API_KEY: "server-key", DB: fake.asD1() }),
    );
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ ok: false, error: "blocked" });
  });

  it("answers GET /api/health", async () => {
    const res = await worker.fetch(new Request("https://example.com/api/health"), env());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, name: "skydriver" });
  });

  it("rejects other methods on /api/health", async () => {
    const res = await worker.fetch(
      new Request("https://example.com/api/health", { method: "POST" }),
      env(),
    );
    expect(res.status).toBe(405);
  });

  it("returns 404 JSON for unknown api routes", async () => {
    const res = await worker.fetch(new Request("https://example.com/api/nope"), env());
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ ok: false, error: "not_found" });
  });

  it("routes POST /api/agent and answers 503 model_not_configured until GEMINI_MODEL is set", async () => {
    const res = await worker.fetch(postAgent({ text: "Call 0780000000" }), env());
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, error: "model_not_configured" });
  });

  it("rejects GET on /api/agent", async () => {
    const res = await worker.fetch(new Request("https://example.com/api/agent"), env());
    expect(res.status).toBe(405);
  });

  it("blocks requests from another origin", async () => {
    const res = await worker.fetch(
      postAgent({ text: "Hi" }, { origin: "https://evil.example" }),
      env(),
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ ok: false, error: "forbidden_origin" });
  });

  it("allows a Capacitor native preflight from https://localhost with the native marker", async () => {
    const res = await worker.fetch(
      new Request("https://example.com/api/agent", {
        method: "OPTIONS",
        headers: {
          origin: "https://localhost",
          "x-skydriver-client": "native",
          "access-control-request-method": "POST",
          "access-control-request-headers": "content-type,x-device-token",
        },
      }),
      env(),
    );
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe("https://localhost");
    expect(res.headers.get("access-control-allow-headers")).toContain("x-device-token");
  });

  it("returns native CORS headers on an allowed API response", async () => {
    const res = await worker.fetch(
      postAgent({ text: "Hi" }, { origin: "https://localhost", "x-skydriver-client": "native" }),
      env(),
    );
    expect(res.status).toBe(503);
    expect(res.headers.get("access-control-allow-origin")).toBe("https://localhost");
    expect(await res.json()).toEqual({ ok: false, error: "model_not_configured" });
  });

  it("rejects https://localhost without the native marker", async () => {
    const preflight = await worker.fetch(
      new Request("https://example.com/api/agent", {
        method: "OPTIONS",
        headers: { origin: "https://localhost", "access-control-request-method": "POST" },
      }),
      env(),
    );
    expect(preflight.status).toBe(403);
    const res = await worker.fetch(postAgent({ text: "Hi" }, { origin: "https://localhost" }), env());
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ ok: false, error: "forbidden_origin" });
  });

  it("rejects the native marker from an unrelated origin", async () => {
    const res = await worker.fetch(
      postAgent({ text: "Hi" }, { origin: "https://evil.example", "x-skydriver-client": "native" }),
      env(),
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ ok: false, error: "forbidden_origin" });
  });

  it("requires a valid anonymous device token", async () => {
    for (const token of ["", "short", "has space", "x".repeat(129)]) {
      const res = await worker.fetch(
        postAgent({ text: "Hi" }, { "x-device-token": token }),
        env(),
      );
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ ok: false, error: "device_token_required" });
    }
  });

  it("rejects a malformed own key header", async () => {
    const res = await worker.fetch(
      postAgent({ text: "Hi" }, { "x-gemini-key": "bad key!" }),
      env({ GEMINI_MODEL: "gemini-helium", GEMINI_API_KEY: "server-key" }),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, error: "bad_request" });
  });

  it("answers 503 storage_unavailable when no DB binding is present", async () => {
    const res = await worker.fetch(
      postAgent({ text: "Hi" }),
      env({ GEMINI_MODEL: "gemini-helium", GEMINI_API_KEY: "server-key" }),
    );
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, error: "storage_unavailable" });
  });

  it("returns 429 device_limit with retry-after after 20 requests, before any model call", async () => {
    const fake = new FakeD1();
    const shareEnv = env({
      GEMINI_MODEL: "gemini-helium",
      GEMINI_API_KEY: "server-key",
      DB: fake.asD1(),
    });
    const modelFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    const realFetch = globalThis.fetch;
    globalThis.fetch = modelFetch as unknown as typeof fetch;
    try {
      for (let i = 0; i < 20; i += 1) {
        const ok = await worker.fetch(postAgent({ text: "Hi" }), shareEnv);
        expect(ok.status).toBe(200);
      }
      const before = modelFetch.mock.calls.length;
      const res = await worker.fetch(postAgent({ text: "Hi" }), shareEnv);
      expect(res.status).toBe(429);
      expect(await res.json()).toEqual({ ok: false, error: "device_limit", limit: 20 });
      expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
      expect(modelFetch.mock.calls.length).toBe(before);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it("lets a request with its own Gemini key skip the shared device counter", async () => {
    const fake = new FakeD1();
    const shareEnv = env({
      GEMINI_MODEL: "gemini-helium",
      GEMINI_API_KEY: "server-key",
      DB: fake.asD1(),
    });
    const modelFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    const realFetch = globalThis.fetch;
    globalThis.fetch = modelFetch as unknown as typeof fetch;
    try {
      const res = await worker.fetch(
        postAgent({ text: "Hi" }, { "x-gemini-key": "own-key-1234567890abcdefghij" }),
        shareEnv,
      );
      expect(res.status).toBe(200);
      // The shared device/IP/global counters are untouched; only the agent outcome row is added.
      expect(Array.from(fake.usage.keys()).filter((k) => !k.includes("|agent|"))).toEqual([]);
      const headers = modelFetch.mock.calls[0] as unknown as [string, RequestInit];
      expect((headers[1].headers as Record<string, string>)["x-goog-api-key"]).toBe(
        "own-key-1234567890abcdefghij",
      );
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it("requires a device token even when an own key is supplied", async () => {
    // Override device token to invalid by rebuilding request without token.
    const req = new Request("https://example.com/api/agent", {
      method: "POST",
      headers: { "content-type": "application/json", "x-gemini-key": "own-key-1234567890abcdefghij" },
      body: JSON.stringify({ text: "Hi" }),
    });
    const res2 = await worker.fetch(req, env({ GEMINI_MODEL: "gemini-helium", GEMINI_API_KEY: "server-key", DB: new FakeD1().asD1() }));
    expect(res2.status).toBe(400);
    expect(await res2.json()).toEqual({ ok: false, error: "device_token_required" });
  });

  it("returns 503 key_not_configured for qwen when no ALIBABA_API_KEY is set", async () => {
    const fake = new FakeD1();
    const res = await worker.fetch(
      postAgent({ text: "Hi" }, { "x-provider": "qwen" }),
      env({ GEMINI_MODEL: "gemini-helium", GEMINI_API_KEY: "server-key", DB: fake.asD1() }),
    );
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, error: "key_not_configured" });
  });

  it("stops new device tokens from one network after the IP daily limit, before any model call", async () => {
    const fake = new FakeD1();
    const shareEnv = env({
      GEMINI_MODEL: "gemini-helium",
      GEMINI_API_KEY: "server-key",
      DB: fake.asD1(),
      IP_DAILY_LIMIT: "2",
      DEVICE_DAILY_LIMIT_OVERRIDE: "10",
      GLOBAL_DAILY_LIMIT: "10",
    });
    const modelFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    const realFetch = globalThis.fetch;
    globalThis.fetch = modelFetch as unknown as typeof fetch;
    try {
      // Fresh token on every request (the bypass attempt), same client IP.
      for (const t of ["a", "b"]) {
        const res = await worker.fetch(
          postAgent({ text: "Hi" }, { "x-device-token": t.repeat(64), "cf-connecting-ip": "203.0.113.9" }),
          shareEnv,
        );
        expect(res.status).toBe(200);
      }
      const callsBefore = modelFetch.mock.calls.length;
      const blocked = await worker.fetch(
        postAgent({ text: "Hi" }, { "x-device-token": "c".repeat(64), "cf-connecting-ip": "203.0.113.9" }),
        shareEnv,
      );
      expect(blocked.status).toBe(429);
      expect(await blocked.json()).toEqual({ ok: false, error: "ip_limit", limit: 2 });
      expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
      expect(modelFetch.mock.calls.length).toBe(callsBefore);
      // Another network with a fresh token still works.
      const otherIp = await worker.fetch(
        postAgent({ text: "Hi" }, { "x-device-token": "d".repeat(64), "cf-connecting-ip": "203.0.113.10" }),
        shareEnv,
      );
      expect(otherIp.status).toBe(200);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it("never calls the model for bad origin, missing token or blocked text", async () => {
    const fake = new FakeD1();
    const shareEnv = env({
      GEMINI_MODEL: "gemini-helium",
      GEMINI_API_KEY: "server-key",
      DB: fake.asD1(),
    });
    const modelFetch = vi.fn(async () => new Response("{}", { status: 200 }));
    const realFetch = globalThis.fetch;
    globalThis.fetch = modelFetch as unknown as typeof fetch;
    try {
      const badOrigin = await worker.fetch(
        postAgent({ text: "Hi" }, { origin: "https://evil.example" }),
        shareEnv,
      );
      expect(badOrigin.status).toBe(403);
      const noToken = await worker.fetch(
        new Request("https://example.com/api/agent", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text: "Hi" }),
        }),
        shareEnv,
      );
      expect(noToken.status).toBe(400);
      const blockedText = await worker.fetch(postAgent({ text: "Pay my electricity bill" }), shareEnv);
      expect(blockedText.status).toBe(422);
      expect(modelFetch).not.toHaveBeenCalled();
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it("uses the Qwen backup only when enabled, only on primary failure, and stops at the daily backup cap", async () => {
    const okChat = () =>
      new Response(JSON.stringify({ choices: [{ message: { content: "Backup ok." } }] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    const primaryLimited = () => new Response("{}", { status: 429 });
    const makeFetch = () =>
      vi.fn(async (url: string) =>
        url.includes("dashscope") || url.includes("aliyuncs") ? okChat() : primaryLimited(),
      );
    const realFetch = globalThis.fetch;
    try {
      // Disabled by default: primary error is returned, Qwen is never called.
      const offFetch = makeFetch();
      globalThis.fetch = offFetch as unknown as typeof fetch;
      const offEnv = env({
        GEMINI_MODEL: "gemini-helium",
        GEMINI_API_KEY: "server-key",
        DB: new FakeD1().asD1(),
        ALIBABA_API_KEY: "alibaba-key-1234567890abcdef",
      });
      const offRes = await worker.fetch(postAgent({ text: "Hi" }), offEnv);
      expect(offRes.status).toBe(429);
      expect(await offRes.json()).toEqual({ ok: false, error: "rate_limited" });
      // Two tries on the main model and one short try on each free fallback model,
      // then stop. No Qwen call.
      expect(offFetch).toHaveBeenCalledTimes(4);

      // Enabled: backup answers once, then the daily backup cap blocks more calls.
      const onFetch = makeFetch();
      globalThis.fetch = onFetch as unknown as typeof fetch;
      const onEnv = env({
        GEMINI_MODEL: "gemini-helium",
        GEMINI_API_KEY: "server-key",
        DB: new FakeD1().asD1(),
        ALIBABA_API_KEY: "alibaba-key-1234567890abcdef",
        ALIBABA_BACKUP_ENABLED: "true",
        QWEN_BACKUP_DAILY_LIMIT: "1",
        IP_DAILY_LIMIT: "10",
      });
      const first = await worker.fetch(postAgent({ text: "Hi" }), onEnv);
      expect(first.status).toBe(200);
      expect(await first.json()).toEqual({ ok: true, text: "Backup ok." });
      // Two main-model attempts, two free fallback attempts, then one Qwen backup.
      expect(onFetch).toHaveBeenCalledTimes(5);
      const backupUrls = onFetch.mock.calls.map((c) => String(c[0]));
      expect(backupUrls[4]).toContain("dashscope-intl.aliyuncs.com");

      const second = await worker.fetch(
        postAgent({ text: "Hi" }, { "x-device-token": "b".repeat(64) }),
        onEnv,
      );
      expect(second.status).toBe(429);
      expect(await second.json()).toEqual({ ok: false, error: "rate_limited" });
      expect(onFetch).toHaveBeenCalledTimes(9);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it("never uses the Qwen backup when our own daily limit blocked the request", async () => {
    const okChat = () =>
      new Response(JSON.stringify({ choices: [{ message: { content: "Backup ok." } }] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    const failing = () => new Response("{}", { status: 429 });
    const modelFetch = vi.fn(async (url: string) =>
      url.includes("aliyuncs") ? okChat() : failing(),
    );
    const realFetch = globalThis.fetch;
    globalThis.fetch = modelFetch as unknown as typeof fetch;
    try {
      const shareEnv = env({
        GEMINI_MODEL: "gemini-helium",
        GEMINI_API_KEY: "server-key",
        DB: new FakeD1().asD1(),
        ALIBABA_API_KEY: "alibaba-key-1234567890abcdef",
        ALIBABA_BACKUP_ENABLED: "true",
        DEVICE_DAILY_LIMIT_OVERRIDE: "1",
        IP_DAILY_LIMIT: "10",
        GLOBAL_DAILY_LIMIT: "10",
      });
      const first = await worker.fetch(postAgent({ text: "Hi" }), shareEnv);
      expect(first.status).toBe(200);
      // Primary 429 + limited retry + two free fallback attempts + one Qwen backup.
      expect(modelFetch).toHaveBeenCalledTimes(5);
      const second = await worker.fetch(postAgent({ text: "Hi" }), shareEnv);
      expect(second.status).toBe(429);
      expect(await second.json()).toEqual({ ok: false, error: "device_limit", limit: 1 });
      expect(modelFetch).toHaveBeenCalledTimes(5);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it("gives the Qwen backup one attempt only, inside the app time limit", async () => {
    const failing = () => new Response("{}", { status: 503 });
    const modelFetch = vi.fn(async (_url: string) => failing());
    const realFetch = globalThis.fetch;
    globalThis.fetch = modelFetch as unknown as typeof fetch;
    try {
      const shareEnv = env({
        GEMINI_MODEL: "gemini-helium",
        GEMINI_API_KEY: "server-key",
        DB: new FakeD1().asD1(),
        ALIBABA_API_KEY: "alibaba-key-1234567890abcdef",
        ALIBABA_BACKUP_ENABLED: "true",
      });
      const res = await worker.fetch(postAgent({ text: "Hi" }), shareEnv);
      expect(res.status).toBe(502);
      expect(await res.json()).toEqual({ ok: false, error: "upstream" });
      const urls = modelFetch.mock.calls.map((c) => String(c[0]));
      expect(urls.filter((u) => u.includes("aliyuncs")).length).toBe(1);
      expect(urls.filter((u) => u.includes("generativelanguage")).length).toBe(4);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it("counts each finished request per provider and outcome in D1", async () => {
    const fake = new FakeD1();
    const modelFetch = vi.fn(async () =>
      new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const realFetch = globalThis.fetch;
    globalThis.fetch = modelFetch as unknown as typeof fetch;
    try {
      const shareEnv = env({
        GEMINI_MODEL: "gemini-helium",
        GEMINI_API_KEY: "server-key",
        DB: fake.asD1(),
      });
      const ok = await worker.fetch(postAgent({ text: "Hi" }), shareEnv);
      expect(ok.status).toBe(200);
      const limited = await worker.fetch(
        postAgent({ text: "Hi" }, { "x-device-token": "z".repeat(64), "cf-connecting-ip": "203.0.113.5" }),
        env({ ...shareEnv, IP_DAILY_LIMIT: "1" }),
      );
      expect(limited.status).toBe(200);
      const agentRows = Array.from(fake.usage.entries()).filter(([k]) => k.includes("|agent|"));
      expect(agentRows.length).toBeGreaterThan(0);
      expect(agentRows.some(([k, v]) => k.endsWith("|gemini:ok") && v === 2)).toBe(true);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it("exposes the task-log headers to the native app", async () => {
    const res = await worker.fetch(
      new Request("https://example.com/api/agent", {
        method: "OPTIONS",
        headers: {
          origin: "https://localhost",
          "x-skydriver-client": "native",
          "access-control-request-method": "POST",
        },
      }),
      env(),
    );
    expect(res.headers.get("access-control-expose-headers")).toContain("x-agent-model");
    expect(res.headers.get("access-control-expose-headers")).toContain("x-agent-duration-ms");
  });

  it("hands non-api requests to the static assets", async () => {
    const res = await worker.fetch(new Request("https://example.com/"), env());
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("asset");
  });
});
