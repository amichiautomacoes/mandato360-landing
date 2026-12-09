import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";
const cwd = fileURLToPath(new URL("../../", import.meta.url));
export default defineConfig({
  testDir: ".", testMatch: "impact.spec.mjs", workers: 1, timeout: 45_000,
  outputDir: "../../.qa/impact/results", reporter: "list",
  use: { baseURL: "http://127.0.0.1:3203", channel: process.env.PLAYWRIGHT_CHANNEL || "chrome", headless: true, locale: "pt-BR" },
  webServer: [
    { cwd, command: "node tests/impact/mock-api.mjs", url: "http://127.0.0.1:3204/api/v1/candidatos", reuseExistingServer: !process.env.CI },
    { cwd, command: "node .next/standalone/server.js", url: "http://127.0.0.1:3203/api/health", timeout: 45_000,
      env: { PORT: "3203", HOSTNAME: "127.0.0.1", MANDATO360_API_URL: "http://127.0.0.1:3204", MANDATO360_API_KEY: "local-browser-fixture" }, reuseExistingServer: !process.env.CI },
  ],
});
