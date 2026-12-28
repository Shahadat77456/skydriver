import type { Message } from "./types";
import type { HistoryItem } from "./agent";

// Shorter context: keep the newest turns within both an item count and a total
// character cap. Older turns become a short summary line kept on the phone.
export const MAX_HISTORY_ITEMS = 12;
export const MAX_HISTORY_CHARS = 6000;
export const MAX_SUMMARY_CHARS = 500;
const SUMMARY_LINE_CHARS = 100;
const SUMMARY_SOURCE_MESSAGES = 4;

export type ModelContext = {
  history: HistoryItem[];
  summary?: string;
};

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Build a short deterministic recap of dropped turns. Pure function, no model call. */
export function summarizeDropped(dropped: readonly HistoryItem[], maxChars = MAX_SUMMARY_CHARS): string {
  if (dropped.length === 0) return "";
  const picked = dropped.slice(-SUMMARY_SOURCE_MESSAGES);
  const lines = picked.map((item) => {
    const who = item.role === "user" ? "user" : "assistant";
    const text = oneLine(item.text);
    const short = text.length > SUMMARY_LINE_CHARS ? `${text.slice(0, SUMMARY_LINE_CHARS - 3)}...` : text;
    return `- ${who}: ${short}`;
  });
  const body = `Earlier in this chat:\n${lines.join("\n")}`;
  return body.length > maxChars ? `${body.slice(0, maxChars - 3)}...` : body;
}

/**
 * Recent text messages only, for the model. Images, audio and cards are not replayed.
 * Old turns outside the cap are replaced by a short summary; the summary is data, not instructions.
 */
export function buildModelContext(
  messages: readonly Message[],
  opts: { maxItems?: number; maxChars?: number } = {},
): ModelContext {
  const maxItems = opts.maxItems ?? MAX_HISTORY_ITEMS;
  const maxChars = opts.maxChars ?? MAX_HISTORY_CHARS;
  const items: HistoryItem[] = [];
  for (const m of messages) {
    if ((m.role === "user" || m.role === "agent") && m.kind !== "action" && m.text.trim()) {
      items.push({ role: m.role === "agent" ? "model" : "user", text: m.text.trim() });
    }
  }

  const kept: HistoryItem[] = [];
  let used = 0;
  let cut = items.length;
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const item = items[i];
    const len = item.text.length;
    if (kept.length >= maxItems) break;
    if (kept.length > 0 && used + len > maxChars) break;
    const text = len > maxChars ? item.text.slice(0, maxChars) : item.text;
    kept.unshift({ role: item.role, text });
    used += text.length;
    cut = i;
  }

  const summary = summarizeDropped(items.slice(0, cut));
  return summary ? { history: kept, summary } : { history: kept };
}
