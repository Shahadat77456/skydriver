import { registerPlugin } from "@capacitor/core";
import { isNativeShell } from "./api";

export type PhoneStatus = {
  accessibilityEnabled: boolean;
  serviceConnected: boolean;
  packageName: string;
};

export type PhoneElement = {
  id: number;
  text: string;
  desc: string;
  className: string;
  clickable: boolean;
  editable: boolean;
  scrollable: boolean;
  bounds: { left: number; top: number; right: number; bottom: number };
};

export type PhoneScreen = {
  packageName: string;
  elements: PhoneElement[];
};

type SkydriverPhonePlugin = {
  getStatus: () => Promise<PhoneStatus>;
  openAccessibilitySettings: () => Promise<void>;
  openAppSettings: () => Promise<void>;
  openTestScreen: () => Promise<void>;
  readScreen: () => Promise<PhoneScreen>;
  tap: (options: { id: number }) => Promise<void>;
  type: (options: { id?: number; text: string }) => Promise<void>;
  scroll: (options: { id?: number; direction?: "forward" | "backward" }) => Promise<void>;
  back: () => Promise<void>;
  openApp: (options: { packageName: string }) => Promise<void>;
};

const SkydriverPhone = registerPlugin<SkydriverPhonePlugin>("SkydriverPhone");

/** Phone control exists only in the native Android app. */
export function isPhoneControlPlatform(): boolean {
  return isNativeShell();
}

export async function getPhoneStatus(): Promise<PhoneStatus> {
  return SkydriverPhone.getStatus();
}

export async function openAccessibilitySettings(): Promise<void> {
  await SkydriverPhone.openAccessibilitySettings();
}

export async function openAppSettings(): Promise<void> {
  await SkydriverPhone.openAppSettings();
}

export async function openPhoneTestScreen(): Promise<void> {
  await SkydriverPhone.openTestScreen();
}

export async function readPhoneScreen(): Promise<PhoneScreen> {
  const raw = await SkydriverPhone.readScreen();
  const elements = Array.isArray(raw?.elements) ? raw.elements : [];
  return { packageName: String(raw?.packageName ?? ""), elements };
}

export async function tapPhoneElement(id: number): Promise<void> {
  await SkydriverPhone.tap({ id });
}

export async function typeOnPhone(text: string, id?: number): Promise<void> {
  await SkydriverPhone.type(id === undefined ? { text } : { id, text });
}

export async function scrollPhone(direction: "forward" | "backward", id?: number): Promise<void> {
  await SkydriverPhone.scroll(id === undefined ? { direction } : { id, direction });
}

export async function phoneBack(): Promise<void> {
  await SkydriverPhone.back();
}

export async function openPhoneApp(packageName: string): Promise<void> {
  const pkg = packageName.trim();
  if (!pkg) throw new Error("app_not_found");
  await SkydriverPhone.openApp({ packageName: pkg });
}

/** Build the numbered text list shown to the user (and later to the model). */
export function formatPhoneScreen(screen: PhoneScreen): string[] {
  return screen.elements.map((el) => {
    const label = el.text
      ? `"${el.text}"`
      : el.desc
        ? `desc "${el.desc}"`
        : "";
    const tags: string[] = [];
    if (el.clickable) tags.push("button");
    if (el.editable) tags.push("field");
    if (el.scrollable) tags.push("scroll");
    const kind = el.className.split(".").pop() ?? "";
    return `${el.id}.${label ? ` ${label}` : ""}${tags.length ? ` [${tags.join(", ")}]` : ""}${kind ? ` (${kind})` : ""}`;
  });
}

/** Map a native phone-control error to a locale key. */
export function phoneErrorKey(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (message.includes("service_off")) return "phone.error.serviceOff";
  if (message.includes("no_screen")) return "phone.error.noScreen";
  if (message.includes("bad_element")) return "phone.error.badElement";
  if (message.includes("app_not_found")) return "phone.error.appNotFound";
  if (message.includes("settings_failed")) return "phone.error.settings";
  return "phone.error.failed";
}
