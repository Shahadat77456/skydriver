// Single source of truth for PocketPilot's tools.
// The Worker builds the model declarations (Gemini and OpenAI-compatible) from
// this list, and the phone builds its policy list from it. Add or change a tool
// here, then add its zod schema in worker/tools.ts (the type check enforces it)
// and its runner case in src/lib/actions.ts.
// No DOM, no network, no runtime dependencies: safe for both builds.

export type ToolRisk = "automatic" | "confirm";

export type ToolParam = {
  name: string;
  type: "STRING";
  description: string;
  required: boolean;
};

export type ToolMeta = {
  name: string;
  description: string;
  risk: ToolRisk;
  /** True for Android phone-control tools. Only offered when phone control is on. */
  phone?: boolean;
  params: readonly ToolParam[];
};

function p(name: string, description: string, required = true): ToolParam {
  return { name, type: "STRING", description, required };
}

export const TOOL_CATALOG = [
  {
    name: "ask_user",
    description: "Ask the user one short question and wait for the answer. Use only when a needed detail is missing.",
    risk: "automatic",
    params: [p("question", "The short question for the user.")],
  },
  {
    name: "finish",
    description: "End the task and tell the user the result in one short message.",
    risk: "automatic",
    params: [p("message", "The final message for the user.")],
  },
  {
    name: "open_url",
    description: "Open a web page in the browser. Only https links are allowed.",
    risk: "confirm",
    params: [p("url", "A full https link.")],
  },
  {
    name: "dial",
    description: "Open the phone dialer with a number filled in. It does not press call.",
    risk: "confirm",
    params: [p("number", "Phone number, for example 0780000000 or +250780000000.")],
  },
  {
    name: "draft_sms",
    description: "Open a new SMS draft with a recipient and text. It does not send.",
    risk: "confirm",
    params: [p("to", "Recipient phone number."), p("body", "The message text.")],
  },
  {
    name: "draft_whatsapp",
    description: "Open a WhatsApp chat draft with text. It does not send.",
    risk: "confirm",
    params: [
      p("to", "Phone number with country code, if the user gave one.", false),
      p("body", "The message text."),
    ],
  },
  {
    name: "draft_email",
    description: "Open an email draft. It does not send.",
    risk: "confirm",
    params: [
      p("to", "Email address, if the user gave one.", false),
      p("subject", "Email subject.", false),
      p("body", "The email text."),
    ],
  },
  {
    name: "open_maps",
    description: "Open a maps app or page for a place or address the user asked for.",
    risk: "confirm",
    params: [p("destination", "Place name or address, for example Kigali.")],
  },
  {
    name: "create_calendar_file",
    description: "Create a calendar file for one event the user asked for.",
    risk: "confirm",
    params: [
      p("title", "Event title."),
      p("start", "Start time in ISO 8601, for example 2026-12-26T09:00:00."),
      p("end", "End time in ISO 8601, if known.", false),
      p("location", "Place, if given.", false),
      p("notes", "Extra notes, if any.", false),
    ],
  },
  {
    name: "save_note",
    description: "Save a short note on the user's device, only when the user asks to save something.",
    risk: "confirm",
    params: [p("title", "Short note title."), p("body", "Note text.")],
  },
  {
    name: "phone_open_app",
    description:
      "Android only, test screen only: open the PocketPilot test screen. The user must approve it.",
    risk: "confirm",
    phone: true,
    params: [p("package", "Android package name. Only com.skydriver.app (the built-in test screen) is allowed.")],
  },
  {
    name: "phone_tap",
    description: "Android only, test screen only: tap one numbered element on the current screen. The user must approve it.",
    risk: "confirm",
    phone: true,
    params: [p("element", "Element number from the current screen list, for example 3.")],
  },
  {
    name: "phone_type",
    description:
      "Android only, test screen only: type text into a field on the current screen. It does not press send or search. The user must approve it.",
    risk: "confirm",
    phone: true,
    params: [
      p("text", "Text to type. Never passwords, PINs, one-time codes or banking details."),
      p("element", "Element number of the text field, if known.", false),
    ],
  },
  {
    name: "phone_scroll",
    description: "Android only, test screen only: scroll the current screen forward or backward. The user must approve it.",
    risk: "confirm",
    phone: true,
    params: [
      p("direction", "forward or backward. Default forward.", false),
      p("element", "Scroll list element number, if known.", false),
    ],
  },
  {
    name: "phone_back",
    description: "Android only, test screen only: go back one screen. The user must approve it.",
    risk: "confirm",
    phone: true,
    params: [],
  },
] as const satisfies readonly ToolMeta[];

export type ToolName = (typeof TOOL_CATALOG)[number]["name"];

export const TOOL_NAMES: ToolName[] = TOOL_CATALOG.map((t) => t.name);

export function isKnownTool(name: unknown): name is ToolName {
  return typeof name === "string" && TOOL_CATALOG.some((t) => t.name === name);
}

/** Risk class for a known tool; unknown tools are blocked by the caller. */
export function toolRisk(name: ToolName): ToolRisk {
  return TOOL_CATALOG.find((t) => t.name === name)!.risk;
}

/** True for Android phone-control tools (offered only when phone control is on). */
export function isPhoneTool(name: unknown): boolean {
  return (
    typeof name === "string" &&
    TOOL_CATALOG.some((t) => t.name === name && "phone" in t && t.phone === true)
  );
}

/** Tools offered to the model: web tools always, phone tools only when phone control is on. */
export function toolsForModel(phoneControl: boolean): readonly ToolMeta[] {
  return TOOL_CATALOG.filter((t) => phoneControl || !("phone" in t && t.phone === true));
}
