// iPhone deep links and the Siri shortcut link.
// #q=<text> only fills the task input. It is never sent automatically,
// and the hash is cleared after the text is placed in the input.

export const MAX_QUERY_TEXT = 2000;

/** Read the text from a "#q=..." hash. Returns null when there is no usable text. */
export function parseQueryHash(hash: string): string | null {
  if (!hash.startsWith("#q=")) return null;
  const raw = hash.slice(3);
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw.replace(/\+/g, " "));
  } catch {
    decoded = raw;
  }
  const text = decoded.replace(/\s+/g, " ").trim().slice(0, MAX_QUERY_TEXT);
  return text || null;
}

/**
 * Take #q= text into the input only, then clear the hash.
 * Never sends the task. Returns the text (or null when the hash is not #q=).
 */
export function takeQueryHash(): string | null {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash || "";
  if (!hash.startsWith("#q=")) return null;
  const text = parseQueryHash(hash);
  try {
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  } catch {
    // Clearing is best effort; the input still gets the text.
  }
  return text;
}

/**
 * Base link for the Siri shortcut: the shortcut appends dictated text after
 * "#q=". That text only fills the input; the user still taps Send.
 */
export function shortcutLinkPrefix(): string {
  if (typeof window === "undefined") return "/#q=";
  return `${window.location.origin}/#q=`;
}

/**
 * iCloud shortcut link the owner provides. When it is set, the guide shows the
 * direct Add Siri shortcut button. Without it, the guide shows the steps to
 * make the shortcut on the iPhone.
 */
export function icloudShortcutUrl(): string {
  const raw = String(import.meta.env?.VITE_ICLOUD_SHORTCUT_URL ?? "").trim();
  if (!raw) return "";
  try {
    return new URL(raw).protocol === "https:" ? raw : "";
  } catch {
    return "";
  }
}
