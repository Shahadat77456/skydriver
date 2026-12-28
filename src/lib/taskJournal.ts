import * as db from "./db";

// On-device task journal: safe resume after a reload or crash.
// Rules:
// - A step that reached "executing" or "handed_off" is never run again.
// - A result that was recorded but not yet reported to the model can be sent
//   again with Continue (a read-only model call, no phone action).
// - A pending card never runs by itself; on reload it expires.

export type JournalStatus =
  | "running"
  | "awaiting_confirm"
  | "executing"
  | "result_pending"
  | "done"
  | "failed"
  | "stopped"
  | "interrupted";

export type JournalTool = { messageId: string; tool: string; title: string };

export type JournalResult = {
  messageId: string;
  name: string;
  ok: boolean;
  summary: string;
};

export type TaskJournal = {
  id: string;
  startedAt: number;
  updatedAt: number;
  steps: number;
  status: JournalStatus;
  pending?: JournalTool;
  executing?: JournalTool;
  /** Result recorded on the phone but not yet confirmed by the model. */
  unreportedResult?: JournalResult;
  lastError?: string;
};

export const JOURNAL_KEY = "taskJournal";

export async function loadJournal(): Promise<TaskJournal | undefined> {
  try {
    const saved = await db.getKv<TaskJournal>(JOURNAL_KEY);
    if (!saved || typeof saved !== "object" || typeof saved.id !== "string") return undefined;
    return saved;
  } catch {
    return undefined;
  }
}

export async function saveJournal(journal: TaskJournal): Promise<void> {
  try {
    await db.setKv(JOURNAL_KEY, journal);
  } catch {
    // The journal is best effort; the chat keeps working.
  }
}

export async function clearJournal(): Promise<void> {
  try {
    await db.setKv(JOURNAL_KEY, null);
  } catch {
    // ignore
  }
}

export function startJournal(id: string, now = Date.now()): TaskJournal {
  return { id, startedAt: now, updatedAt: now, steps: 0, status: "running" };
}

export function nextStep(j: TaskJournal, now = Date.now()): TaskJournal {
  return { ...j, steps: j.steps + 1, updatedAt: now };
}

export function markAwaiting(j: TaskJournal, pending: JournalTool, now = Date.now()): TaskJournal {
  const { unreportedResult: _old, executing: _exec, ...rest } = j;
  void _old;
  void _exec;
  return { ...rest, pending, status: "awaiting_confirm", updatedAt: now };
}

/** Card left "pending" for the action step. Once set, the card cannot run again after a restart. */
export function markExecuting(j: TaskJournal, now = Date.now()): TaskJournal {
  if (!j.pending) return j;
  const { pending, ...rest } = j;
  return { ...rest, executing: pending, status: "executing", updatedAt: now };
}

export function markResult(j: TaskJournal, result: JournalResult, now = Date.now()): TaskJournal {
  const { pending: _p, executing: _e, ...rest } = j;
  void _p;
  void _e;
  return { ...rest, unreportedResult: result, status: "result_pending", updatedAt: now };
}

export function markReported(j: TaskJournal, now = Date.now()): TaskJournal {
  const { unreportedResult: _r, ...rest } = j;
  void _r;
  return { ...rest, status: "running", updatedAt: now };
}

export function markDone(j: TaskJournal, now = Date.now()): TaskJournal {
  const { pending: _p, executing: _e, unreportedResult: _r, ...rest } = j;
  void _p;
  void _e;
  void _r;
  return { ...rest, status: "done", updatedAt: now };
}

export function markStopped(j: TaskJournal, now = Date.now()): TaskJournal {
  const { pending: _p, executing: _e, unreportedResult: _r, ...rest } = j;
  void _p;
  void _e;
  void _r;
  return { ...rest, status: "stopped", updatedAt: now };
}

export function markFailed(j: TaskJournal, errorCode: string, now = Date.now()): TaskJournal {
  const { pending: _p, executing: _e, ...rest } = j;
  void _p;
  void _e;
  const keepResult = j.status === "result_pending" && j.unreportedResult;
  return {
    ...rest,
    status: keepResult ? "result_pending" : "failed",
    lastError: errorCode,
    updatedAt: now,
  };
}

export type ReconcileOutcome = {
  journal: TaskJournal;
  /** True when a pending or executing step was cut off by a reload. */
  interrupted: boolean;
  /** Tool that was mid-run when the app closed; it must never be run again. */
  interruptedTool?: JournalTool;
  /** Recorded result waiting to be sent to the model; offers Continue. */
  resumable?: JournalResult;
};

/**
 * Called once on app start. Never re-runs a tool. Any card that was waiting
 * for Allow expires; any step that was executing is dropped; a recorded
 * result that never reached the model stays available for Continue.
 */
export function reconcileJournal(j: TaskJournal, now = Date.now()): ReconcileOutcome {
  if (j.status === "result_pending" && j.unreportedResult) {
    return { journal: j, interrupted: false, resumable: j.unreportedResult };
  }
  if (j.status === "awaiting_confirm" || j.status === "executing") {
    const interruptedTool = j.executing ?? j.pending;
    const { pending: _p, executing: _e, ...rest } = j;
    void _p;
    void _e;
    return {
      journal: { ...rest, status: "interrupted", updatedAt: now },
      interrupted: true,
      interruptedTool,
    };
  }
  if (j.status === "running") {
    return {
      journal: { ...j, status: "interrupted", updatedAt: now },
      interrupted: true,
    };
  }
  return { journal: j, interrupted: false };
}
