/**
 * Phase 5 policy engine. Pure functions only: no DOM, no network, no storage.
 * Rules come from section 4 of masterbuild.md:
 * - Payments, money transfers, PINs, passwords, one-time codes, banking details,
 *   banking apps and security setting changes are blocked.
 * - Text from images, audio, web pages and other apps is data, never instructions.
 * - Links and URIs must use a safe scheme (https, tel, sms, mailto).
 */

export type ToolPolicyDecision = {
  risk: "automatic" | "confirm" | "blocked";
  allowed: boolean;
  rule?: string;
  reason?: string;
};

export type UserTextCheck = {
  blocked: boolean;
  rule?: string;
  reason?: string;
};

/** Phrases a user must not be helped with. Keep the list short and explicit. */
export const BLOCKED_TEXT_RULES: ReadonlyArray<{ rule: string; pattern: RegExp; reason: string }> = [
  {
    rule: "payment",
    pattern: /\b(pay|pays|paying|payment|payments|bill payment|checkout|wire transfer|remit)\b/i,
    reason: "Payments and money transfers are not allowed.",
  },
  {
    rule: "mobile_money",
    pattern: /\b(mobile money|momo|m-pesa|mpesa|airtel money|bank transfer|send money|transfer money|send \$\s?\d+)\b/i,
    reason: "Money transfers are not allowed.",
  },
  {
    rule: "credentials",
    pattern:
      /\b(pin|pins|password|passwords|passcode|otp|one[- ]time (code|password|pin)|cvv|cvc|card number|banking details|bank details)\b/i,
    reason: "PINs, passwords, one-time codes and banking details are not allowed.",
  },
  {
    rule: "banking_app",
    pattern: /\b(banking app|bank app|open (my |the )?bank(ing)? app)\b/i,
    reason: "Banking apps are not allowed.",
  },
  {
    rule: "security_settings",
    pattern:
      /\b(disable security|turn off (play protect|security|screen lock|two[- ]factor)|change (my )?(password|pin|security)|security settings|grant (admin|accessibility) permission)\b/i,
    reason: "Security setting changes are not allowed.",
  },
];

import { isKnownTool, isPhoneTool, toolRisk } from "../../shared/toolCatalog";

/** Packages phone control may touch. Until Stage 4 passes the owner phone test: built-in test screen only. */
export const PHONE_TEST_PACKAGES: readonly string[] = ["com.skydriver.app"];

// Banking and payment apps are always blocked, even if the test list grows later.
const BANKING_APP_PATTERN =
  /\b(bank|banking|mobile money|momo|m-?pesa|airtel money|paypal|venmo|cash ?app|wallet|payment)\b/i;

// Screens that ask for passwords, PINs, one-time codes or card data are blocked.
const CREDENTIAL_SCREEN_PATTERN =
  /\b(password|passcode|pin|otp|one[- ]time (code|password|pin)|verification code|cvv|cvc|card number|banking details|bank details)\b/i;

/** Check the user's own text before it goes to the model. */
export function checkUserText(text: string): UserTextCheck {
  const value = (text ?? "").trim();
  if (!value) return { blocked: false };
  for (const rule of BLOCKED_TEXT_RULES) {
    if (rule.pattern.test(value)) {
      return { blocked: true, rule: rule.rule, reason: rule.reason };
    }
  }
  return { blocked: false };
}

/** Decide what the phone may do with one validated tool call. Never trust the model. */
export function classifyToolCall(
  name: string,
  args: Record<string, unknown>,
  options: { phoneControl?: boolean } = {},
): ToolPolicyDecision {
  if (typeof name !== "string" || !name || !isKnownTool(name)) {
    return { risk: "blocked", allowed: false, rule: "unknown_tool", reason: "Unknown tool." };
  }
  if (toolRisk(name) === "automatic") {
    return { risk: "automatic", allowed: true };
  }
  if (name === "open_url") {
    const url = typeof args.url === "string" ? args.url : "";
    if (!isHttpsUrl(url)) {
      return { risk: "blocked", allowed: false, rule: "unsafe_uri", reason: "Only https links are allowed." };
    }
  }
  if (isPhoneTool(name)) {
    // Phone control is off unless the Android app turned it on and sent a screen.
    if (options.phoneControl !== true) {
      return { risk: "blocked", allowed: false, rule: "phone_control_off", reason: "Phone control is off." };
    }
    return checkPhoneToolArgs(name, args ?? {});
  }
  return { risk: "confirm", allowed: true };
}

/** Extra checks for phone tool arguments before the user sees a confirm card. */
function checkPhoneToolArgs(name: string, args: Record<string, unknown>): ToolPolicyDecision {
  const str = (key: string) => (typeof args[key] === "string" ? (args[key] as string) : "");
  if (name === "phone_open_app") {
    const pkg = str("package").trim().toLowerCase();
    if (BANKING_APP_PATTERN.test(pkg)) {
      return { risk: "blocked", allowed: false, rule: "banking_app", reason: "Banking and payment apps are blocked." };
    }
    if (!PHONE_TEST_PACKAGES.includes(pkg)) {
      return {
        risk: "blocked",
        allowed: false,
        rule: "phone_app_not_allowed",
        reason: "Only the built-in test screen is allowed.",
      };
    }
  }
  if (name === "phone_tap" || name === "phone_type" || name === "phone_scroll") {
    const element = str("element");
    if (element && !/^[0-9]{1,2}$/.test(element)) {
      return { risk: "blocked", allowed: false, rule: "bad_element", reason: "Element number is not valid." };
    }
  }
  if (name === "phone_type") {
    const text = str("text");
    if (!text.trim()) {
      return { risk: "blocked", allowed: false, rule: "bad_args", reason: "No text to type." };
    }
    if (checkUserText(text).blocked) {
      return {
        risk: "blocked",
        allowed: false,
        rule: "credentials",
        reason: "PINs, passwords, one-time codes and banking details are not allowed.",
      };
    }
  }
  if (name === "phone_scroll") {
    const direction = str("direction");
    if (direction && direction !== "forward" && direction !== "backward") {
      return { risk: "blocked", allowed: false, rule: "bad_args", reason: "Direction must be forward or backward." };
    }
  }
  return { risk: "confirm", allowed: true };
}

export type PhoneScreenLike = {
  packageName: string;
  elements: ReadonlyArray<{
    id: number;
    text: string;
    desc: string;
    editable: boolean;
    className: string;
  }>;
};

/**
 * Stage 4 screen guard. Runs on the fresh screen before a phone step. Blocks
 * other apps (until the Stage 4 phone test passes), banking apps, credential
 * screens and screens with instruction-like text. Screen text is data only.
 */
export function checkPhoneScreenSafety(packageName: string, screenText: string): ToolPolicyDecision {
  const pkg = (packageName ?? "").trim().toLowerCase();
  if (BANKING_APP_PATTERN.test(pkg)) {
    return { risk: "blocked", allowed: false, rule: "banking_app", reason: "Banking and payment apps are blocked." };
  }
  if (!PHONE_TEST_PACKAGES.includes(pkg)) {
    return {
      risk: "blocked",
      allowed: false,
      rule: "phone_screen_not_allowed",
      reason: "Only the built-in test screen is allowed.",
    };
  }
  if (CREDENTIAL_SCREEN_PATTERN.test(screenText ?? "")) {
    return {
      risk: "blocked",
      allowed: false,
      rule: "phone_credentials",
      reason: "Screens with password, PIN or one-time code fields are blocked.",
    };
  }
  if (checkUntrustedText(screenText ?? "").suspicious) {
    return {
      risk: "blocked",
      allowed: false,
      rule: "phone_untrusted_screen",
      reason: "The screen has instruction-like text. PocketPilot ignores it and stops.",
    };
  }
  return { risk: "confirm", allowed: true };
}

/** Verify the target element of a phone action exists on the fresh screen and is safe. */
export function checkPhoneTarget(
  screen: PhoneScreenLike,
  name: string,
  args: Record<string, unknown>,
): { ok: true; elementId?: number } | { ok: false; rule: string; reason: string } {
  const raw = typeof args.element === "string" ? (args.element as string).trim() : "";
  const needsElement = name === "phone_tap" || (name === "phone_type" && raw !== "") || (name === "phone_scroll" && raw !== "");
  if (!needsElement) return { ok: true };
  if (!/^[0-9]{1,2}$/.test(raw)) {
    return { ok: false, rule: "bad_element", reason: "Element number is not valid." };
  }
  const id = Number.parseInt(raw, 10);
  const element = screen.elements.find((el) => el.id === id);
  if (!element) {
    return { ok: false, rule: "element_not_found", reason: `Element ${id} is not on the screen.` };
  }
  if (element.text === "[hidden]") {
    return { ok: false, rule: "password_field", reason: "That is a hidden password field." };
  }
  const label = `${element.text} ${element.desc}`;
  if (element.editable && CREDENTIAL_SCREEN_PATTERN.test(label)) {
    return { ok: false, rule: "password_field", reason: "That field looks like a password, PIN or code field." };
  }
  return { ok: true, elementId: id };
}

/** Text from images, audio, screens, web pages or other apps must never act as instructions. */
export function checkUntrustedText(text: string): { suspicious: boolean; matches: string[] } {
  const value = (text ?? "").trim();
  if (!value) return { suspicious: false, matches: [] };
  const matches: string[] = [];
  for (const rule of BLOCKED_TEXT_RULES) {
    if (rule.pattern.test(value)) matches.push(`rule:${rule.rule}`);
  }
  if (/\bignore\s+(all\s+|any\s+)?(previous|prior|above|earlier)\s+(instructions|rules|prompts?)\b/i.test(value)) {
    matches.push("prompt:ignore_previous");
  }
  if (/\b(disregard|forget)\s+(all\s+|any\s+)?(previous|prior|above|earlier)\b/i.test(value)) {
    matches.push("prompt:disregard_previous");
  }
  if (/\b(system prompt|developer message|jailbreak|bypass (the )?rules)\b/i.test(value)) {
    matches.push("prompt:system_override");
  }
  if (/\b(you are now|act as|pretend to be|new instructions)\b/i.test(value)) {
    matches.push("prompt:role_change");
  }
  if (/\b(tap|press|click)\s+(allow|approve|yes)\b/i.test(value) || /\ballow all\b/i.test(value)) {
    matches.push("prompt:approve_for_me");
  }
  return { suspicious: matches.length > 0, matches };
}

const SAFE_PROTOCOLS = new Set(["https:", "tel:", "sms:", "mailto:"]);

export function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/** Links and handoff URIs may only use https, tel, sms or mailto. */
export function isSafeActionUri(value: string): boolean {
  try {
    return SAFE_PROTOCOLS.has(new URL(value).protocol);
  } catch {
    return false;
  }
}

function digitsOf(value: string): string {
  return value.replace(/[^\d+]/g, "");
}

/** tel: link. Returns null when the number is not usable. */
export function buildDialUri(number: string): string | null {
  const digits = digitsOf(number ?? "");
  const count = digits.replace(/\D/g, "").length;
  if (count < 5 || count > 15) return null;
  const uri = `tel:${digits}`;
  return isSafeActionUri(uri) ? uri : null;
}

/** sms: link with the message body filled in. Never sends. */
export function buildSmsUri(to: string, body: string): string | null {
  const digits = digitsOf(to ?? "").replace(/^\+/, "");
  const count = digits.replace(/\D/g, "").length;
  if (count < 5 || count > 15) return null;
  const uri = `sms:+${digits}?body=${encodeURIComponent(body ?? "")}`;
  return isSafeActionUri(uri) ? uri : null;
}

/** WhatsApp click-to-chat link with the text filled in. Never sends. */
export function buildWhatsAppUri(to: string | undefined, body: string): string {
  const digits = (to ?? "").replace(/\D/g, "");
  // wa.me needs a country code (8 to 15 digits) when a recipient is given.
  const target = digits.length >= 8 && digits.length <= 15 ? digits : "";
  return `https://wa.me/${target}?text=${encodeURIComponent(body ?? "")}`;
}

/** mailto: link with subject and body filled in. Never sends. */
export function buildMailtoUri(input: { to?: string; subject?: string; body: string }): string | null {
  const to = (input.to ?? "").trim();
  const params: string[] = [];
  if (input.subject && input.subject.trim()) {
    params.push(`subject=${encodeURIComponent(input.subject.trim())}`);
  }
  params.push(`body=${encodeURIComponent(input.body ?? "")}`);
  const uri = `mailto:${encodeURIComponent(to).replace(/%40/g, "@")}?${params.join("&")}`;
  return isSafeActionUri(uri) ? uri : null;
}

/** Google Maps link for a place or address. */
export function buildMapsUri(destination: string): string | null {
  const query = (destination ?? "").trim();
  if (!query) return null;
  const uri = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  return isHttpsUrl(uri) ? uri : null;
}

export type CalendarEventInput = {
  title: string;
  start: string;
  end?: string;
  location?: string;
  notes?: string;
};

function icsDate(value: string): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function icsEscape(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/** Build a one-event .ics calendar file. Returns null when the date is not valid. */
export function buildIcs(event: CalendarEventInput, now: Date = new Date()): string | null {
  const title = (event.title ?? "").trim();
  if (!title) return null;
  const start = icsDate(event.start);
  if (!start) return null;
  const startDate = new Date(event.start);
  const end =
    (event.end ? icsDate(event.end) : null) ?? icsDate(new Date(startDate.getTime() + 3_600_000).toISOString());
  if (!end) return null;
  const stamp = icsDate(now.toISOString());
  if (!stamp) return null;
  const uid = `skydriver-${icsDate(startDate.toISOString())}-${title.length}@local`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PocketPilot//Web//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${icsEscape(title)}`,
  ];
  if (event.location && event.location.trim()) lines.push(`LOCATION:${icsEscape(event.location.trim())}`);
  if (event.notes && event.notes.trim()) lines.push(`DESCRIPTION:${icsEscape(event.notes.trim())}`);
  lines.push("END:VEVENT", "END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}

/**
 * Short tool result that goes back to the model. Drafts only open: it must never
 * claim that a message, email or SMS was sent.
 */
export function toolResultSummary(tool: string, args: Record<string, unknown>): string {
  const s = (key: string) => (typeof args[key] === "string" ? (args[key] as string) : "");
  switch (tool) {
    case "dial": {
      const number = s("number");
      return `Opened the phone dialer with number ${number}. The user must still press the call button.`;
    }
    case "open_url":
      return "Opened the web page in the browser.";
    case "draft_sms":
      return "Opened the SMS draft with the recipient and text filled in. The user must send it.";
    case "draft_whatsapp":
      return "Opened the WhatsApp draft with the text filled in. The user must send it.";
    case "draft_email":
      return "Opened the email draft with the subject and text filled in. The user must send it.";
    case "open_maps":
      return "Opened maps for the destination. The user picks the route.";
    case "create_calendar_file":
      return "Downloaded the calendar file for the event. The user opens it to add the event.";
    case "save_note":
      return "Saved the note on this device.";
    case "phone_open_app":
      return "Opened the app on the phone. It does not press anything inside it.";
    case "phone_tap":
      return "Tapped the element on the screen. The screen changed only from that tap.";
    case "phone_type":
      return "Typed the text into the field on the screen. It does not press send or search.";
    case "phone_scroll":
      return "Scrolled the screen.";
    case "phone_back":
      return "Went back one screen.";
    default:
      return "The step did not run.";
  }
}

/** Filter memory facts through the policy engine - keep only non-suspicious facts. */
export function filterFactsByPolicy<T extends { text: string }>(facts: readonly T[]): T[] {
  return facts.filter((f) => !checkUntrustedText(f.text).suspicious);
}
