import { describe, expect, it } from "vitest";
import { FakeD1 } from "./fakeD1";
import {
  DEFAULT_DEVICE_DAILY_LIMIT,
  recordAgentOutcome,
  DEFAULT_GLOBAL_DAILY_LIMIT,
  consumeDailyLimit,
  hashToken,
  limitFromEnv,
  utcDay,
} from "./limits";

const TOKEN_A = "a".repeat(64);
const TOKEN_B = "b".repeat(64);
const NOON_UTC = Date.parse("2026-12-26T12:00:00Z");

describe("limit helpers", () => {
  it("hashes a device token with SHA-256 and never returns the token itself", async () => {
    const hash = await hashToken(TOKEN_A);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toContain(TOKEN_A);
    expect(await hashToken(TOKEN_A)).toBe(hash);
    expect(await hashToken(TOKEN_B)).not.toBe(hash);
  });

  it("uses the UTC day key and defaults", () => {
    expect(utcDay(NOON_UTC)).toBe("2026-12-26");
    expect(DEFAULT_DEVICE_DAILY_LIMIT).toBe(20);
    expect(DEFAULT_GLOBAL_DAILY_LIMIT).toBe(200);
  });

  it("reads limits from env and ignores bad values", () => {
    expect(limitFromEnv("5", 20)).toBe(5);
    expect(limitFromEnv(" 7 ", 20)).toBe(7);
    for (const bad of [undefined, "", "0", "-3", "abc", "2.5", "9999999999"]) {
      expect(limitFromEnv(bad, 20)).toBe(20);
    }
  });
});

describe("consumeDailyLimit", () => {
  it("reports storage_unavailable without a DB binding", async () => {
    expect(await consumeDailyLimit({}, TOKEN_A, NOON_UTC)).toEqual({
      ok: false,
      error: "storage_unavailable",
    });
  });

  it("allows 20 requests for one device, then blocks the 21st with a retry time", async () => {
    const fake = new FakeD1();
    const env = { DB: fake.asD1() };
    for (let i = 1; i <= 20; i += 1) {
      const out = await consumeDailyLimit(env, TOKEN_A, NOON_UTC);
      expect(out.ok).toBe(true);
      if (out.ok) {
        expect(out.deviceCount).toBe(i);
        expect(out.remainingDevice).toBe(20 - i);
      }
    }
    const blocked = await consumeDailyLimit(env, TOKEN_A, NOON_UTC);
    expect(blocked).toEqual({ ok: false, error: "device_limit", limit: 20, retryAfterSeconds: 43200 });
    // Only the hashed token is stored, never the raw token.
    expect(fake.devices.has(await hashToken(TOKEN_A))).toBe(true);
    expect(fake.devices.has(TOKEN_A)).toBe(false);
  });

  it("keeps devices apart and stops at the global limit", async () => {
    const fake = new FakeD1();
    const env = { DB: fake.asD1(), GLOBAL_DAILY_LIMIT: "3", DEVICE_DAILY_LIMIT_OVERRIDE: "5" };
    expect((await consumeDailyLimit(env, TOKEN_A, NOON_UTC)).ok).toBe(true);
    expect((await consumeDailyLimit(env, TOKEN_A, NOON_UTC)).ok).toBe(true);
    const other = await consumeDailyLimit(env, TOKEN_B, NOON_UTC);
    expect(other.ok).toBe(true);
    if (other.ok) expect(other.deviceCount).toBe(1);
    const blocked = await consumeDailyLimit(env, TOKEN_B, NOON_UTC);
    expect(blocked).toEqual({ ok: false, error: "global_limit", limit: 3, retryAfterSeconds: 43200 });
  });

  it("resets counters on the next UTC day", async () => {
    const fake = new FakeD1();
    const env = { DB: fake.asD1(), DEVICE_DAILY_LIMIT_OVERRIDE: "1" };
    expect((await consumeDailyLimit(env, TOKEN_A, NOON_UTC)).ok).toBe(true);
    expect((await consumeDailyLimit(env, TOKEN_A, NOON_UTC)).ok).toBe(false);
    const nextDay = Date.parse("2026-12-27T00:00:01Z");
    expect((await consumeDailyLimit(env, TOKEN_A, nextDay)).ok).toBe(true);
  });

  it("ignores the old DEVICE_DAILY_LIMIT name and keeps the default of 20", async () => {
    const fake = new FakeD1();
    // A leftover preview secret named DEVICE_DAILY_LIMIT must not lower the limit.
    const env = { DB: fake.asD1(), DEVICE_DAILY_LIMIT: "1" };
    for (let i = 0; i < 2; i += 1) {
      expect((await consumeDailyLimit(env, TOKEN_A, NOON_UTC)).ok).toBe(true);
    }
    expect(await consumeDailyLimit({ DB: fake.asD1() }, TOKEN_B, NOON_UTC)).toEqual({
      ok: true,
      day: "2026-12-26",
      deviceCount: 1,
      remainingDevice: 19,
      globalCount: 3,
    });
  });

  it("counts agent outcomes by provider and outcome, without prompt text", async () => {
    const fake = new FakeD1();
    const env = { DB: fake.asD1() };
    await recordAgentOutcome(env, "gemini", "ok", NOON_UTC);
    await recordAgentOutcome(env, "gemini", "ok", NOON_UTC);
    await recordAgentOutcome(env, "qwen", "timeout", NOON_UTC);
    expect(fake.usage.get("2026-12-26|agent|gemini:ok")).toBe(2);
    expect(fake.usage.get("2026-12-26|agent|qwen:timeout")).toBe(1);
    // No device, IP or global counter is touched by outcome counting.
    expect(Array.from(fake.usage.keys()).every((k) => k.includes("|agent|"))).toBe(true);
  });

  it("fails closed when D1 throws", async () => {
    const fake = new FakeD1();
    fake.failNext = true;
    expect(await consumeDailyLimit({ DB: fake.asD1() }, TOKEN_A, NOON_UTC)).toEqual({
      ok: false,
      error: "storage_unavailable",
    });
  });
});
