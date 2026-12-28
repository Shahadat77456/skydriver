// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { validateBrowseUrl, browseUrl, isPrivateHost } from "./browse";

function mockFetch(response: Response | (() => Promise<Response>)) {
  return vi.fn(async () => (typeof response === "function" ? response() : response));
}

describe("validateBrowseUrl", () => {
  it("accepts https URLs", () => {
    const r = validateBrowseUrl("https://example.com/page");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.url).toBe("https://example.com/page");
  });

  it("rejects non-https protocols", () => {
    expect(validateBrowseUrl("http://example.com").ok).toBe(false);
    expect(validateBrowseUrl("ftp://example.com").ok).toBe(false);
    expect(validateBrowseUrl("javascript:alert(1)").ok).toBe(false);
  });

  it("rejects private hosts", () => {
    for (const host of ["localhost", "127.0.0.1", "10.0.0.1", "192.168.1.1", "172.16.0.1", "[::1]"]) {
      const r = validateBrowseUrl(`https://${host}/`);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toBe("private_host");
    }
  });

  it("rejects bad URLs", () => {
    expect(validateBrowseUrl("not a url").ok).toBe(false);
    expect(validateBrowseUrl("").ok).toBe(false);
  });

  it("strips fragments", () => {
    const r = validateBrowseUrl("https://example.com/page#section");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.url).toBe("https://example.com/page");
  });
});

describe("isPrivateHost", () => {
  it("blocks link-local and CGNAT", () => {
    expect(isPrivateHost("169.254.1.1")).toBe(true);
    expect(isPrivateHost("100.64.0.1")).toBe(true);
    expect(isPrivateHost("100.127.255.255")).toBe(true);
  });

  it("allows public hosts", () => {
    expect(isPrivateHost("example.com")).toBe(false);
    expect(isPrivateHost("8.8.8.8")).toBe(false);
  });
});

describe("browseUrl", () => {
  const html = `<!DOCTYPE html><html><head><title>Test Article</title></head><body>
    <article>
      <h1>Test Article Title</h1>
      <p>This is the main content of the article. It has enough text to be readable by the readability library.</p>
      <p>Here is another paragraph with more details about the topic being discussed.</p>
    </article>
  </body></html>`;

  it("extracts title and text from a page", async () => {
    const fetchMock = mockFetch(
      new Response(html, { status: 200, headers: { "content-type": "text/html" } }),
    );
    const r = await browseUrl("https://example.com/article", fetchMock);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.title).toContain("Test Article");
      expect(r.text).toContain("main content");
      expect(r.source).toBe("https://example.com/article");
    }
  });

  it("rejects non-https URLs before fetching", async () => {
    const fetchMock = mockFetch(new Response(html, { status: 200 }));
    const r = await browseUrl("http://example.com/article", fetchMock);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe("https_only");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects private hosts before fetching", async () => {
    const fetchMock = mockFetch(new Response(html, { status: 200 }));
    const r = await browseUrl("https://127.0.0.1/article", fetchMock);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe("private_host");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("blocks redirects to private hosts", async () => {
    // Override the response to simulate redirect.
    const redirectRes = new Response(html, { status: 200, headers: { "content-type": "text/html" } });
    Object.defineProperty(redirectRes, "redirected", { value: true });
    Object.defineProperty(redirectRes, "url", { value: "https://127.0.0.1/secret" });
    const fetchMock2 = mockFetch(redirectRes);
    const r = await browseUrl("https://example.com/redirect", fetchMock2);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe("private_host");
  });

  it("blocks redirects to non-https", async () => {
    const redirectRes = new Response(html, { status: 200, headers: { "content-type": "text/html" } });
    Object.defineProperty(redirectRes, "redirected", { value: true });
    Object.defineProperty(redirectRes, "url", { value: "http://example.com/page" });
    const fetchMock = mockFetch(redirectRes);
    const r = await browseUrl("https://example.com/redirect", fetchMock);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe("https_only");
  });

  it("returns error for empty page", async () => {
    const fetchMock = mockFetch(new Response("", { status: 200 }));
    const r = await browseUrl("https://example.com/empty", fetchMock);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe("empty_page");
  });

  it("returns error for non-200 response", async () => {
    const fetchMock = mockFetch(new Response("not found", { status: 404 }));
    const r = await browseUrl("https://example.com/missing", fetchMock);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe("upstream_404");
  });

  it("truncates long text", async () => {
    const longText = "A".repeat(25_000);
    const longHtml = `<html><body><article><p>${longText}</p></article></body></html>`;
    const fetchMock = mockFetch(new Response(longHtml, { status: 200, headers: { "content-type": "text/html" } }));
    const r = await browseUrl("https://example.com/long", fetchMock);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.truncated).toBe(true);
      expect(r.text.length).toBe(20_000);
    }
  });

  it("returns timeout on abort", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("aborted", "AbortError"));
        });
      });
    });
    const r = await browseUrl("https://example.com/slow", fetchMock, 50);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe("timeout");
  });
});