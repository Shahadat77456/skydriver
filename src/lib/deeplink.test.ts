// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { parseQueryHash, shortcutLinkPrefix, takeQueryHash } from "./deeplink";

describe("parseQueryHash", () => {
  it("reads text from #q=", () => {
    expect(parseQueryHash("#q=Call%200780000000")).toBe("Call 0780000000");
  });

  it("turns plus signs into spaces and trims", () => {
    expect(parseQueryHash("#q=%20Draft+a+note%20")).toBe("Draft a note");
  });

  it("ignores an empty value or another hash", () => {
    expect(parseQueryHash("#q=")).toBeNull();
    expect(parseQueryHash("#section")).toBeNull();
    expect(parseQueryHash("")).toBeNull();
  });

  it("survives bad percent encoding", () => {
    expect(parseQueryHash("#q=100%")).toBe("100%");
  });

  it("caps very long text", () => {
    const long = `#q=${"a".repeat(3000)}`;
    expect(parseQueryHash(long)?.length).toBe(2000);
  });
});

describe("shortcutLinkPrefix", () => {
  it("builds a #q= link on the current site", () => {
    expect(shortcutLinkPrefix()).toBe(`${window.location.origin}/#q=`);
  });
});

describe("takeQueryHash", () => {
  it("puts the text in the input and clears the hash, without sending", () => {
    window.history.replaceState(null, "", "/?from=shortcut#q=Save%20a%20note%3A%20buy%20milk");
    const text = takeQueryHash();
    expect(text).toBe("Save a note: buy milk");
    expect(window.location.hash).toBe("");
    expect(window.location.search).toBe("?from=shortcut");
  });

  it("leaves other hashes alone", () => {
    window.history.replaceState(null, "", "/#section-2");
    expect(takeQueryHash()).toBeNull();
    expect(window.location.hash).toBe("#section-2");
  });
});
