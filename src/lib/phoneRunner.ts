import type { ActionOutcome, WebToolCall } from "./actions";
import {
  checkPhoneScreenSafety,
  checkPhoneTarget,
  classifyToolCall,
  toolResultSummary,
} from "./policy";
import {
  formatPhoneScreen,
  openPhoneApp,
  openPhoneTestScreen,
  phoneBack,
  readPhoneScreen,
  scrollPhone,
  tapPhoneElement,
  typeOnPhone,
} from "./phone";

export type PhoneOutcome = ActionOutcome & {
  /** Fresh numbered screen text after the step, for the next model call. */
  screenText?: string;
};

function blocked(summary: string): PhoneOutcome {
  return { ok: false, noticeKey: "policy.blockedTool", summary };
}

function fail(summary: string): PhoneOutcome {
  return { ok: false, noticeKey: "status.actionFailed", summary };
}

/**
 * Stage 3 phone action runner. Runs only after the user taps Allow and only on
 * the built-in test screen. Reads the fresh screen, checks it with the Stage 4
 * safety rules, verifies the target element, runs one step, then reads again.
 */
export async function runPhoneAction(tool: WebToolCall): Promise<PhoneOutcome> {
  const args = tool.args ?? {};
  const decision = classifyToolCall(tool.name, args, { phoneControl: true });
  if (!decision.allowed) {
    return blocked(`Blocked by the safety policy (${decision.rule ?? "rule"}). Nothing ran.`);
  }

  let snapshot;
  try {
    snapshot = await readPhoneScreen();
  } catch {
    return fail("Phone control is off or no screen was found. Nothing ran.");
  }

  const text = formatPhoneScreen(snapshot).join("\n").slice(0, 4000);
  const screenDecision = checkPhoneScreenSafety(snapshot.packageName, text);
  if (!screenDecision.allowed) {
    return blocked(`Blocked by the safety policy (${screenDecision.rule ?? "screen"}). Nothing ran.`);
  }

  const target = checkPhoneTarget(snapshot, tool.name, args);
  if (!target.ok) {
    return blocked(`Blocked by the safety policy (${target.rule}). Nothing ran.`);
  }

  try {
    switch (tool.name) {
      case "phone_open_app": {
        const pkg = String(args.package ?? "").trim();
        // Our own package means the built-in test screen (native activity).
        if (pkg === "com.skydriver.app") await openPhoneTestScreen();
        else await openPhoneApp(pkg);
        break;
      }
      case "phone_tap":
        if (target.elementId === undefined) return fail("No element to tap. Nothing ran.");
        await tapPhoneElement(target.elementId);
        break;
      case "phone_type":
        await typeOnPhone(String(args.text ?? ""), target.elementId);
        break;
      case "phone_scroll":
        await scrollPhone(args.direction === "backward" ? "backward" : "forward", target.elementId);
        break;
      case "phone_back":
        await phoneBack();
        break;
      default:
        return fail("Unknown phone step. Nothing ran.");
    }
  } catch {
    return fail("The phone step did not run. Try again.");
  }

  // Read the screen again so the next model step sees the result.
  let nextText: string | undefined;
  try {
    const next = await readPhoneScreen();
    nextText = formatPhoneScreen(next).join("\n").slice(0, 4000);
  } catch {
    nextText = undefined;
  }

  return {
    ok: true,
    noticeKey: "phone.step.done",
    summary: toolResultSummary(tool.name, args),
    screenText: nextText,
  };
}
