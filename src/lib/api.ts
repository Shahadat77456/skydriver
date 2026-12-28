type SkydriverWindow = Window & {
  SKYDRIVER_API_BASE?: unknown;
  Capacitor?: {
    isNativePlatform?: () => boolean;
    isNative?: boolean;
  };
};

/** Base URL for the Worker API. Empty means same origin (normal web/PWA build). */
export function apiBase(): string {
  if (typeof window !== "undefined") {
    const runtime = (window as SkydriverWindow).SKYDRIVER_API_BASE;
    if (typeof runtime === "string" && runtime.trim()) return runtime.trim();
  }
  const build = import.meta.env?.VITE_API_BASE;
  return typeof build === "string" ? build.trim() : "";
}

/** True when the page runs inside the Capacitor Android/iOS shell. */
export function isNativeShell(): boolean {
  if (typeof window === "undefined") return false;
  const cap = (window as SkydriverWindow).Capacitor;
  try {
    if (typeof cap?.isNativePlatform === "function") return cap.isNativePlatform();
    return cap?.isNative === true;
  } catch {
    return false;
  }
}

/** Build an API URL. Absolute when a base is configured; relative on the web. */
export function apiUrl(path: string): string {
  const base = apiBase().replace(/\/+$/, "");
  if (!base) return path;
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * Fetch a Worker route. Native shell requests add the client marker that lets
 * the Worker allow the Capacitor origin (https://localhost). Auth still needs
 * the device token.
 */
export function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (isNativeShell() && !headers.has("x-skydriver-client")) {
    headers.set("x-skydriver-client", "native");
  }
  return fetch(apiUrl(path), { ...init, headers });
}
