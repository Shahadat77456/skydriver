import { test, expect } from "@playwright/test";

test("readability extraction works end to end in a real browser", async ({ page }) => {
  await page.goto("https://localhost:3001/readability-test.html");
  await page.waitForSelector("#status", { timeout: 30_000 });
  await expect(page.locator("#status")).toHaveText("ok", { timeout: 30_000 });

  const resultText = await page.locator("#result").textContent();
  const result = JSON.parse(resultText || "{}");
  expect(result.ok).toBe(true);
  expect(result.title).toContain("End-to-End Readability Test Article");
  expect(result.text).toContain("PocketPilot fetches a web page");
  expect(result.text).toContain("extraction works end to end");
  // Nav/ads/footer should not be in the extracted article text.
  expect(result.text).not.toContain("Buy now");
  expect(result.text).not.toContain("Copyright 2026");
  expect(result.source).toContain("/fixtures/article.html");
});
