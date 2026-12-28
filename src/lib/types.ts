export type Role = "user" | "agent" | "system";

export type ActionState = "pending" | "allowed" | "cancelled" | "expired" | "failed";

export type RiskLevel = "automatic" | "confirm" | "blocked";

/** Visual state of the 3D orb. */
export type AgentVisualState =
  | "idle"
  | "listening"
  | "thinking"
  | "confirming"
  | "blocked"
  | "stopped";

export type ActionProposal = {
  /** Short name, for example "Call 0780 000 000" */
  title: string;
  /** Target app, for example "Phone dialer" */
  app: string;
  /** Exact content that will be used */
  detail: string;
  /** Tool name behind this step, for example "dial". */
  tool: string;
  /** Risk level shown on the card. Every action needs a tap on Allow. */
  risk: RiskLevel;
};

/** One validated tool call from the Worker. */
export type ToolCall = {
  name: string;
  args: Record<string, unknown>;
};

export type MessageKind = "text" | "image" | "action" | "voice";

export type Message = {
  id: string;
  role: Role;
  kind: MessageKind;
  text: string;
  /** Data URL of a downscaled image. Never sent anywhere by itself. */
  image?: string;
  action?: ActionProposal;
  actionState?: ActionState;
  /** Tool call behind an action card. */
  tool?: ToolCall;
  at: number;
};

export type Theme = "system" | "light" | "dark";

export type Settings = {
  theme: Theme;
  mute: boolean;
  language: "en";
};

export const DEFAULT_SETTINGS: Settings = {
  theme: "system",
  mute: false,
  language: "en",
};

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
