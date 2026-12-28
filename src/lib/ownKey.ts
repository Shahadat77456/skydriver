import * as db from "./db";

// Storage key in the device-only IndexedDB `kv` store.
export const OWN_KEY_KV = "geminiKey";

// Google AI Studio keys are usually 39 chars of letters, digits, dash and underscore.
export const OWN_KEY_PATTERN = /^[A-Za-z0-9_-]{20,128}$/;

export function cleanOwnKey(raw: string): string {
  return raw.trim();
}

export function isValidOwnKey(raw: string): boolean {
  return OWN_KEY_PATTERN.test(cleanOwnKey(raw));
}

/** Load the own Gemini key saved on this device. Empty string when none. */
export async function loadOwnKey(): Promise<string> {
  try {
    const value = await db.getKv<string>(OWN_KEY_KV);
    return typeof value === "string" ? value : "";
  } catch {
    return "";
  }
}

export async function saveOwnKey(raw: string): Promise<void> {
  await db.setKv(OWN_KEY_KV, cleanOwnKey(raw));
}

export async function clearOwnKey(): Promise<void> {
  await db.setKv(OWN_KEY_KV, "");
}
