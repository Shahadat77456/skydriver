import { describe, expect, it } from "vitest";
import {
  clearJournal,
  loadJournal,
  markAwaiting,
  markDone,
  markExecuting,
  markFailed,
  markReported,
  markResult,
  markStopped,
  nextStep,
  reconcileJournal,
  saveJournal,
  startJournal,
} from "./taskJournal";

const T0 = 1_700_000_000_000;

describe("task journal: safe resume", () => {
  it("counts steps and keeps the task id", () => {
    const j = nextStep(nextStep(startJournal("task-1", T0), T0 + 1), T0 + 2);
    expect(j.id).toBe("task-1");
    expect(j.steps).toBe(2);
    expect(j.status).toBe("running");
  });

  it("moves a card from pending to executing to a recorded result", () => {
    const running = startJournal("t", T0);
    const awaiting = markAwaiting(running, { messageId: "m1", tool: "dial", title: "Call" }, T0 + 1);
    expect(awaiting.status).toBe("awaiting_confirm");
    const executing = markExecuting(awaiting, T0 + 2);
    expect(executing.status).toBe("executing");
    expect(executing.executing?.messageId).toBe("m1");
    expect(executing.pending).toBeUndefined();
    const result = markResult(
      executing,
      { messageId: "m1", name: "dial", ok: true, summary: "Opened the dialer." },
      T0 + 3,
    );
    expect(result.status).toBe("result_pending");
    expect(result.unreportedResult?.summary).toBe("Opened the dialer.");
    const reported = markReported(result, T0 + 4);
    expect(reported.status).toBe("running");
    expect(reported.unreportedResult).toBeUndefined();
  });

  it("does not create an executing step without a pending card", () => {
    const j = startJournal("t", T0);
    expect(markExecuting(j, T0 + 1)).toEqual(j);
  });

  it("expires a waiting card on reload and never runs it", () => {
    const awaiting = markAwaiting(startJournal("t", T0), { messageId: "m1", tool: "dial", title: "Call" }, T0 + 1);
    const out = reconcileJournal(awaiting, T0 + 9);
    expect(out.interrupted).toBe(true);
    expect(out.journal.status).toBe("interrupted");
    expect(out.journal.pending).toBeUndefined();
    expect(out.journal.executing).toBeUndefined();
    expect(out.interruptedTool?.messageId).toBe("m1");
    expect(out.resumable).toBeUndefined();
  });

  it("drops an executing step on reload without a result and does not re-run it", () => {
    const executing = markExecuting(
      markAwaiting(startJournal("t", T0), { messageId: "m1", tool: "dial", title: "Call" }, T0 + 1),
      T0 + 2,
    );
    const out = reconcileJournal(executing, T0 + 9);
    expect(out.interrupted).toBe(true);
    expect(out.journal.status).toBe("interrupted");
    expect(out.journal.executing).toBeUndefined();
    expect(out.resumable).toBeUndefined();
    expect(out.interruptedTool?.messageId).toBe("m1");
  });

  it("offers Continue for a recorded result that never reached the model", () => {
    const result = markResult(
      startJournal("t", T0),
      { messageId: "m1", name: "dial", ok: true, summary: "Opened the dialer." },
      T0 + 2,
    );
    const out = reconcileJournal(result, T0 + 9);
    expect(out.interrupted).toBe(false);
    expect(out.resumable).toEqual({ messageId: "m1", name: "dial", ok: true, summary: "Opened the dialer." });
    expect(out.journal.status).toBe("result_pending");
  });

  it("keeps the recorded result when the follow-up model call fails", () => {
    const result = markResult(
      startJournal("t", T0),
      { messageId: "m1", name: "dial", ok: true, summary: "Opened the dialer." },
      T0 + 2,
    );
    const failed = markFailed(result, "timeout", T0 + 3);
    expect(failed.status).toBe("result_pending");
    expect(failed.unreportedResult?.name).toBe("dial");
    expect(failed.lastError).toBe("timeout");

    const plainFailed = markFailed(startJournal("t", T0), "upstream", T0 + 3);
    expect(plainFailed.status).toBe("failed");
  });

  it("closes the task on done and stop and clears the resume data", () => {
    const awaiting = markAwaiting(startJournal("t", T0), { messageId: "m1", tool: "dial", title: "Call" }, T0 + 1);
    const done = markDone(awaiting, T0 + 2);
    expect(done.status).toBe("done");
    expect(done.pending).toBeUndefined();
    const stopped = markStopped(awaiting, T0 + 2);
    expect(stopped.status).toBe("stopped");
    expect(stopped.pending).toBeUndefined();
  });

  it("saves and loads the journal on the device store", async () => {
    await clearJournal();
    expect(await loadJournal()).toBeUndefined();
    const j = markAwaiting(startJournal("saved-task", T0), { messageId: "m1", tool: "dial", title: "Call" }, T0 + 1);
    await saveJournal(j);
    expect(await loadJournal()).toEqual(j);
    await clearJournal();
    expect(await loadJournal()).toBeUndefined();
  });
});
