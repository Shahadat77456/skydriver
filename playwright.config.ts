import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  use: {
    ignoreHTTPSErrors: true,
    headless: true,
  },
  webServer: {
    command: "npx vite --config vite.test.config.ts --bypass-lock",
    url: "https://localhost:3001",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
