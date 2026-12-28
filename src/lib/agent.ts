import { tr } from "../i18n";
import { apiFetch } from "./api";
import { getDeviceToken } from "./device";
import type { ActionProposal } from "./types";
import type { VaultKey } from "./keyVault";

export type HistoryItem = { role: "user" | "model"; text: string };

export type AgentToolCall = { name: string; args: Record<string, unknown> };

export type AgentMeta = {
  model?: string;
  provider?: string;
  attempts?: number;
  durationMs?: number;
  inputTokens?: number;
  outputTokens?: number;
};

export type AgentReply = { text: string; toolCall?: AgentToolCall; model?: string; meta?: AgentMeta };

export type AgentInput = {
  text?: string;
  image?: { mime: string; data: string };
  audio?: { mime: string; data: string };
  toolResult?: { name: string; ok: boolean; summary: string };
  history?: HistoryItem[];
  /** Short summary of older turns that no longer fit in history. */
  summary?: string;
  /** Phone control tools are offered only when this is true (Android test screen). */
  phoneControl?: boolean;
  /** Numbered text list of the current Android screen. Data only, never instructions. */
  screen?: string;
  /** Own free key from this device's vault. Sent as headers, never in the body. */
  key?: Pick<VaultKey, "provider" | "key" | "model">;
};

export type AgentErrorCode =
  | "bad_request"
  | "too_large"
  | "rate_limited"
  | "timeout"
  | "blocked"
  | "bad_tool_call"
  | "too_many_tools"
  | "empty_reply"
  | "model_not_configured"
  | "key_not_configured"
  | "upstream"
  | "network"
  | "device_limit"
  | "ip_limit"
  | "global_limit"
  | "device_token_required"
  | "forbidden_origin"
  | "storage_unavailable"
  | "key_limited"
  | "key_invalid"
  | "model_not_found"
  | "unsupported_provider"
  | "generic";

const KNOWN_CODES: readonly AgentErrorCode[] = [
  "bad_request",
  "too_large",
  "rate_limited",
  "timeout",
  "blocked",
  "bad_tool_call",
  "too_many_tools",
  "empty_reply",
  "model_not_configured",
  "key_not_configured",
  "upstream",
  "network",
  "device_limit",
  "ip_limit",
  "global_limit",
  "device_token_required",
  "forbidden_origin",
  "storage_unavailable",
  "key_limited",
  "key_invalid",
  "model_not_found",
  "unsupported_provider",
  "generic",
];

export class AgentError extends Error {
  readonly code: AgentErrorCode;
  readonly status: number;

  constructor(code: AgentErrorCode, status = 0) {
    super(code);
    this.name = "AgentError";
    this.code = code;
    this.status = status;
  }
}

function toCode(value: unknown): AgentErrorCode {
  return typeof value === "string" && (KNOWN_CODES as readonly string[]).includes(value)
    ? (value as AgentErrorCode)
    : "generic";
}

/** Send one request to the Worker brain. Never retries here; the caller decides. */
export async function askAgent(
  input: AgentInput,
  signal?: AbortSignal,
  onCall?: () => void,
): Promise<AgentReply> {
  const { key, ...payload } = input;
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-device-token": getDeviceToken(),
  };
  if (key?.key?.trim()) {
    headers["x-provider-key"] = key.key.trim();
    headers["x-provider"] = key.provider;
    if (key.model && key.model.trim()) headers["x-provider-model"] = key.model.trim();
    // Legacy header kept for older worker/preview compatibility.
    if (key.provider === "gemini") headers["x-gemini-key"] = key.key.trim();
  }
  let res: Response;
  onCall?.();
  try {
    res = await apiFetch("/api/agent", {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) {
      throw new AgentError(signal.reason === "timeout" ? "timeout" : "generic");
    }
    void error;
    throw new AgentError("network");
  }

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  const obj = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;

  if (!res.ok || obj.ok !== true) {
    throw new AgentError(toCode(obj.error), res.status);
  }

  const text = typeof obj.text === "string" ? obj.text : "";
  // Per-task meta comes in response headers so the JSON body stays small and unchanged.
  const num = (name: string): number | undefined => {
    const raw = res.headers.get(name);
    if (!raw || !/^[0-9]{1,9}$/.test(raw)) return undefined;
    return Number.parseInt(raw, 10);
  };
  const headerModel = res.headers.get("x-agent-model") || undefined;
  const meta: AgentMeta = {
    model: headerModel,
    provider: res.headers.get("x-agent-provider") || undefined,
    attempts: num("x-agent-attempts"),
    durationMs: num("x-agent-duration-ms"),
    inputTokens: num("x-agent-tokens-in"),
    outputTokens: num("x-agent-tokens-out"),
  };
  const model = typeof obj.model === "string" ? obj.model : headerModel;
  let toolCall: AgentToolCall | undefined;
  const rawCall = obj.toolCall as { name?: unknown; args?: unknown } | undefined;
  if (rawCall && typeof rawCall.name === "string") {
    toolCall = {
      name: rawCall.name,
      args:
        rawCall.args && typeof rawCall.args === "object"
          ? (rawCall.args as Record<string, unknown>)
          : {},
    };
  }
  return { text, toolCall, model, meta };
}

/** Turn an error code from the Worker into a short sentence for the user. */
export function agentErrorText(code: string): string {
  return (KNOWN_CODES as readonly string[]).includes(code)
    ? tr(`agent.error.${code}`)
    : tr("agent.error.generic");
}

/** Build the confirm card fields for a validated tool call. */
export function toolToProposal(tc: AgentToolCall): ActionProposal {
  const a = tc.args;
  const s = (key: string) => (typeof a[key] === "string" ? (a[key] as string) : "");
  const lines = (...values: string[]) => values.filter((v) => v.trim() !== "").join("\n");

  switch (tc.name) {
    case "dial":
      return {
        title: tr("action.dial.title", { number: s("number") }),
        app: tr("action.dial.app"),
        detail: s("number"),
        tool: tc.name,
        risk: "confirm",
      };
    case "open_url":
      return {
        title: tr("action.open_url.title"),
        app: tr("action.open_url.app"),
        detail: s("url"),
        tool: tc.name,
        risk: "confirm",
      };
    case "draft_sms":
      return {
        title: tr("action.draft_sms.title"),
        app: tr("action.draft_sms.app"),
        detail: lines(s("to"), s("body")),
        tool: tc.name,
        risk: "confirm",
      };
    case "draft_whatsapp":
      return {
        title: tr("action.draft_whatsapp.title"),
        app: tr("action.draft_whatsapp.app"),
        detail: lines(s("to"), s("body")),
        tool: tc.name,
        risk: "confirm",
      };
    case "draft_email":
      return {
        title: tr("action.draft_email.title"),
        app: tr("action.draft_email.app"),
        detail: lines(s("to"), s("subject"), s("body")),
        tool: tc.name,
        risk: "confirm",
      };
    case "open_maps":
      return {
        title: tr("action.open_maps.title"),
        app: tr("action.open_maps.app"),
        detail: s("destination"),
        tool: tc.name,
        risk: "confirm",
      };
    case "create_calendar_file":
      return {
        title: tr("action.create_calendar_file.title"),
        app: tr("action.create_calendar_file.app"),
        detail: lines(s("title"), s("start"), s("end")),
        tool: tc.name,
        risk: "confirm",
      };
    case "save_note":
      return {
        title: tr("action.save_note.title"),
        app: tr("action.save_note.app"),
        detail: lines(s("title"), s("body")),
        tool: tc.name,
        risk: "confirm",
      };
    case "phone_open_app":
      return {
        title: tr("action.phone_open_app.title"),
        app: tr("action.phone.app"),
        detail: s("package"),
        tool: tc.name,
        risk: "confirm",
      };
    case "phone_tap":
      return {
        title: tr("action.phone_tap.title", { element: s("element") }),
        app: tr("action.phone.app"),
        detail: lines(`Element ${s("element")}`),
        tool: tc.name,
        risk: "confirm",
      };
    case "phone_type":
      return {
        title: tr("action.phone_type.title"),
        app: tr("action.phone.app"),
        detail: lines(s("element") ? `Element ${s("element")}` : "", s("text")),
        tool: tc.name,
        risk: "confirm",
      };
    case "phone_scroll":
      return {
        title: tr("action.phone_scroll.title", { direction: s("direction") || "forward" }),
        app: tr("action.phone.app"),
        detail: lines(s("element") ? `Element ${s("element")}` : s("direction") || "forward"),
        tool: tc.name,
        risk: "confirm",
      };
    case "phone_back":
      return {
        title: tr("action.phone_back.title"),
        app: tr("action.phone.app"),
        detail: tr("action.phone_back.detail"),
        tool: tc.name,
        risk: "confirm",
      };
    default:
      return {
        title: tc.name,
        app: tr("app.name"),
        detail: JSON.stringify(a),
        tool: tc.name,
        risk: "confirm",
      };
  }
}
