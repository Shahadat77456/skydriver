// Client-side browsing. No backend browser server, no VM.
// Android app: the page HTML is loaded through Capacitor's native HTTP bridge
// and the app's WebView runs the extraction with @mozilla/readability.
// Web version: the browser blocks most cross-site page reads (CORS). The web
// version can open https links in a new browser tab (open_url tool), but it
// cannot read the page text unless the site allows cross-origin reads.

import { CapacitorHttp } from "@capacitor/core";
import { Readability } from "@mozilla/readability";
import { isNativeShell } from "./api";

export interface BrowseResult {
  ok: true;
  url: string;
  title: string;
  text: string;
  truncated: boolean;
  source: string;
}

export interface BrowseError {
  ok: false;
  error: string;
}

export type BrowseOutcome = BrowseResult | BrowseError;

const MAX_TEXT_CHARS = 20_000;
const FETCH_TIMEOUT_MS = 30_000;

export function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host === "0.0.0.0" || host === "::1") return true;
  if (host.endsWith(".localhost")) return true;
  // IPv4 checks.
  const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 0) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    return false;
  }
  // IPv6 private ranges (best effort).
  if (host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80")) return true;
  return false;
}

export function validateBrowseUrl(raw: string): { ok: true; url: string } | { ok: false; error: string } {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return { ok: false, error: "bad_url" };
  }
  if (parsed.protocol !== "https:") return { ok: false, error: "https_only" };
  if (!parsed.hostname) return { ok: false, error: "bad_url" };
  if (isPrivateHost(parsed.hostname)) return { ok: false, error: "private_host" };
  // Drop fragments; keep the rest.
  parsed.hash = "";
  return { ok: true, url: parsed.toString() };
}

function extractText(doc: Document): { title: string; text: string } {
  try {
    const clone = doc.cloneNode(true) as Document;
    const article = new Readability(clone).parse();
    if (article && (article.textContent || article.content)) {
      const title = (article.title ?? "").trim().slice(0, 200);
      const text = (article.textContent ?? article.content ?? "").trim();
      return { title: title || doc.title || "", text };
    }
  } catch {
    // Fall through to plain text extraction.
  }
  // Fallback: gather visible text from the body.
  const title = (doc.title || "").trim().slice(0, 200);
  const body = doc.body;
  const text = body ? (body.textContent ?? "").replace(/\s+/g, " ").trim() : "";
  return { title, text };
}

type PageResult = {
  status: number;
  ok: boolean;
  url: string;
  text: () => Promise<string>;
};

/** Android native path: no CORS, runs through the Capacitor native HTTP bridge. */
async function nativeGetPage(url: string, timeoutMs: number): Promise<PageResult> {
  const res = await CapacitorHttp.get({
    url,
    responseType: "text",
    connectTimeout: timeoutMs,
    readTimeout: timeoutMs,
    headers: { accept: "text/html,application/xhtml+xml" },
  });
  const finalUrl = typeof res.url === "string" && res.url ? res.url : url;
  const data =
    typeof res.data === "string" ? res.data : res.data == null ? "" : JSON.stringify(res.data);
  return {
    status: res.status,
    ok: res.status >= 200 && res.status < 300,
    url: finalUrl,
    text: async () => data,
  };
}

async function webGetPage(url: string, signal: AbortSignal): Promise<PageResult> {
  const res = await fetch(url, {
    method: "GET",
    redirect: "follow",
    signal,
    // Do not send credentials; treat page as untrusted.
    credentials: "omit",
  });
  return { status: res.status, ok: res.ok, url: res.url || url, text: () => res.text() };
}

export async function browseUrl(
  url: string,
  fetchFn?: (input: string, init?: RequestInit) => Promise<Response>,
  timeoutMs: number = FETCH_TIMEOUT_MS,
): Promise<BrowseOutcome> {
  const checked = validateBrowseUrl(url);
  if (!checked.ok) return { ok: false, error: checked.error };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let page: PageResult;
    if (fetchFn) {
      const res = await fetchFn(checked.url, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        credentials: "omit",
      });
      page = { status: res.status, ok: res.ok, url: res.url || checked.url, text: () => res.text() };
    } else if (isNativeShell()) {
      page = await nativeGetPage(checked.url, timeoutMs);
    } else {
      page = await webGetPage(checked.url, controller.signal);
    }
    clearTimeout(timer);

    // Always check the final URL: a redirect must stay https and public.
    let finalUrl = checked.url;
    try {
      const parsed = new URL(page.url);
      if (parsed.protocol !== "https:") return { ok: false, error: "https_only" };
      if (isPrivateHost(parsed.hostname)) return { ok: false, error: "private_host" };
      parsed.hash = "";
      finalUrl = parsed.toString();
    } catch {
      return { ok: false, error: "bad_url" };
    }

    if (!page.ok) return { ok: false, error: `upstream_${page.status}` };

    const html = await page.text();
    if (!html.trim()) return { ok: false, error: "empty_page" };

    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");

    const { title, text } = extractText(doc);
    const cleaned = text.trim();
    if (!cleaned) return { ok: false, error: "empty_page" };

    const truncated = cleaned.length > MAX_TEXT_CHARS;
    const finalText = truncated ? cleaned.slice(0, MAX_TEXT_CHARS) : cleaned;

    return {
      ok: true,
      url: finalUrl,
      title: title || new URL(finalUrl).hostname,
      text: finalText,
      truncated,
      source: finalUrl,
    };
  } catch {
    clearTimeout(timer);
    if (controller.signal.aborted) return { ok: false, error: "timeout" };
    return { ok: false, error: "upstream" };
  }
}
