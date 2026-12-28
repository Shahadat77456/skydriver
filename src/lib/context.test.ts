import { describe, expect, it } from "vitest";
import { buildModelContext, summarizeDropped } from "./context";
import type { Message } from "./types";

function msg(role: "user" | "agent", text: string, kind: Message["kind"] = "text"): Message {
  return { id: `${role}-${text.slice(0, 8)}-${Math.random()}`, role, kind, text, at: 1 };
}

describe("shorter model context", () => {
  it("keeps recent text messages and ignores cards and system notices", () => {
    const messages: Message[] = [
      msg("user", "Call Sam"),
      { id: "card", role: "agent", kind: "action", text: "", at: 1 },
      { id: "note", role: "system", kind: "text", text: "You allowed: Call", at: 1 },
      msg("agent", "Opening the dialer."),
    ];
    const ctx = buildModelContext(messages);
    expect(ctx.history).toEqual([
      { role: "user", text: "Call Sam" },
      { role: "model", text: "Opening the dialer." },
    ]);
    expect(ctx.summary).toBeUndefined();
  });

  it("drops old turns beyond the item cap and makes a short summary", () => {
    const messages: Message[] = [];
    for (let i = 0; i < 10; i += 1) {
      messages.push(msg("user", `question ${i}`));
      messages.push(msg("agent", `answer ${i}`));
    }
    const ctx = buildModelContext(messages, { maxItems: 4 });
    expect(ctx.history.length).toBe(4);
    expect(ctx.history[0].text).toBe("question 8");
    expect(ctx.history.at(-1)?.text).toBe("answer 9");
    expect(ctx.summary).toContain("Earlier in this chat:");
    expect(ctx.summary).toContain("answer 7");
  });

  it("caps total characters and keeps the newest message even if it is large", () => {
    const big = "a".repeat(900);
    const messages: Message[] = [];
    for (let i = 0; i < 12; i += 1) messages.push(msg("user", `${i}-${big}`));
    const ctx = buildModelContext(messages, { maxChars: 3000 });
    expect(ctx.history.length).toBeLessThan(12);
    expect(ctx.history.reduce((n, h) => n + h.text.length, 0)).toBeLessThanOrEqual(3000);
    expect(ctx.history.at(-1)?.text.startsWith("11-")).toBe(true);
    expect(ctx.summary).toBeTruthy();

    const huge = buildModelContext([msg("user", "b".repeat(7000))], { maxChars: 3000 });
    expect(huge.history[0].text.length).toBe(3000);
  });

  it("keeps the summary within its character limit", () => {
    const dropped = Array.from({ length: 20 }, (_, i) => ({
      role: "user" as const,
      text: `${i} ${"word ".repeat(60)}`,
    }));
    const summary = summarizeDropped(dropped, 500);
    expect(summary.length).toBeLessThanOrEqual(500);
    expect(summary.endsWith("...")).toBe(true);
  });

  it("returns no summary when nothing was dropped", () => {
    expect(summarizeDropped([])).toBe("");
  });
});
