export function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua);
  // iPadOS 13+ reports a Mac user agent but has touch points.
  return ios || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const display = window.matchMedia?.("(display-mode: standalone)").matches ?? false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return display || nav.standalone === true;
}

export function isIosBrowserTab(): boolean {
  return isIos() && !isStandalone();
}

const DEVICE_TOKEN_KEY = "skydriver.deviceToken";
const TOKEN_PATTERN = /^[a-f0-9]{64}$/;

let cachedToken = "";

function randomHex(bytes: number): string {
  const arr = new Uint8Array(bytes);
  if (typeof crypto !== "undefined" && "getRandomValues" in crypto) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < bytes; i += 1) arr[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Anonymous device token for the daily free limit.
 * Random, kept only on this phone; the server stores only its SHA-256 hash.
 */
export function getDeviceToken(): string {
  if (cachedToken) return cachedToken;
  try {
    const saved = localStorage.getItem(DEVICE_TOKEN_KEY);
    if (saved && TOKEN_PATTERN.test(saved)) {
      cachedToken = saved;
      return saved;
    }
  } catch {
    // Storage blocked: keep the token in memory for this visit.
  }
  const token = randomHex(32);
  cachedToken = token;
  try {
    localStorage.setItem(DEVICE_TOKEN_KEY, token);
  } catch {
    // Memory only.
  }
  return token;
}
