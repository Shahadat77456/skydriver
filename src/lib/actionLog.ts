import * as db from "./db";

/** One line in the device action log: what was proposed, approved, handed off, cancelled or failed. */
export type ActionLogStatus =
  | "proposed"
  | "approved"
  | "cancelled"
  | "expired"
  | "handed_off"
  | "failed";

export type ActionLogEntry = {
  id: string;
  at: number;
  tool: string;
  title: string;
  status: ActionLogStatus;
};

export const ACTION_LOG_LIMIT = 100;
const LOG_KEY = "actionLog";

/** Append one entry and keep only the newest entries. Pure function. */
export function appendActionLog(
  list: readonly ActionLogEntry[],
  entry: ActionLogEntry,
  limit = ACTION_LOG_LIMIT,
): ActionLogEntry[] {
  const next = [...list, entry];
  return next.length > limit ? next.slice(next.length - limit) : next;
}

export async function loadActionLog(): Promise<ActionLogEntry[]> {
  try {
    const saved = await db.getKv<ActionLogEntry[]>(LOG_KEY);
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

/** Save one log line on this device. Never blocks the chat if storage fails. */
export async function recordAction(entry: ActionLogEntry): Promise<void> {
  try {
    const list = await loadActionLog();
    await db.setKv(LOG_KEY, appendActionLog(list, entry));
  } catch {
    // Logging is best effort.
  }
}
