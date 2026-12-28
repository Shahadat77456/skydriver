import * as db from "./db";

/** One line per model step: time, model, attempts, tokens and outcome. No prompt text, no keys. */
export type TaskLogEntry = {
  id: string;
  at: number;
  durationMs: number;
  steps: number;
  /** AI requests made in the task so far, including retries and key switches. */
  aiCalls?: number;
  outcome: "ok" | "tool" | "error";
  provider?: string;
  model?: string;
  attempts?: number;
  inputTokens?: number;
  outputTokens?: number;
  errorCode?: string;
};

export const TASK_LOG_LIMIT = 50;
const LOG_KEY = "taskLog";

/** Append one entry and keep only the newest entries. Pure function. */
export function appendTaskLog(
  list: readonly TaskLogEntry[],
  entry: TaskLogEntry,
  limit = TASK_LOG_LIMIT,
): TaskLogEntry[] {
  const next = [...list, entry];
  return next.length > limit ? next.slice(next.length - limit) : next;
}

export async function loadTaskLog(): Promise<TaskLogEntry[]> {
  try {
    const saved = await db.getKv<TaskLogEntry[]>(LOG_KEY);
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

/** Save one log line on this device. Best effort; never blocks the chat. */
export async function recordTask(entry: TaskLogEntry): Promise<void> {
  try {
    const list = await loadTaskLog();
    await db.setKv(LOG_KEY, appendTaskLog(list, entry));
  } catch {
    // Logging is best effort.
  }
}
