// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { runWebAction } from "./actions";
import { classifyToolCall } from "./policy";

describe("runWebAction policy", () => {
  it("blocks unknown tools", async () => {
    const outcome = await runWebAction({ name: "open_bank", args: {} });
    expect(outcome.ok).toBe(false);
    expect(outcome.summary).toContain("Blocked");
  });

  it("blocks unsafe URLs", async () => {
    const outcome = await runWebAction({ name: "open_url", args: { url: "http://example.com" } });
    expect(outcome.ok).toBe(false);
  });

  it("blocks javascript URIs", async () => {
    const outcome = await runWebAction({ name: "open_url", args: { url: "javascript:alert(1)" } });
    expect(outcome.ok).toBe(false);
  });

  it("allows https links", async () => {
    const outcome = await runWebAction({ name: "open_url", args: { url: "https://example.com" } });
    expect(outcome.ok).toBe(true);
  });

  it("blocks dial with bad numbers", async () => {
    const outcome = await runWebAction({ name: "dial", args: { number: "123" } });
    expect(outcome.ok).toBe(false);
  });

  it("allows dial with valid numbers", async () => {
    const outcome = await runWebAction({ name: "dial", args: { number: "0780000000" } });
    expect(outcome.ok).toBe(true);
  });

  it("classifies all tools as confirm", () => {
    const decision = classifyToolCall("dial", { number: "0780000000" });
    expect(decision.risk).toBe("confirm");
    expect(decision.allowed).toBe(true);
  });

  it("blocks unknown tools in classifyToolCall", () => {
    const decision = classifyToolCall("tap", { x: 1, y: 2 });
    expect(decision.allowed).toBe(false);
  });
});
