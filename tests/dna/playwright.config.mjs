import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";
const cwd = fileURLToPath(new URL("../../", import.meta.url));
export default defineConfig({
  testDir: ".", testMatch: "dna.spec.mjs", workers: 1, timeout: 45_000,
  outputDir: "../../.qa/dna/results", reporter: "list",
  use: { baseURL: "http://127.0.0.1:3193", channel: process.env.PLAYWRIGHT_CHANNEL || "chrome", headless: true, locale: "pt-BR" },
  webServer: [
    { cwd, command: "node tests/dna/mock-api.mjs", url: "http://127.0.0.1:3194/api/v1/candidatos", reuseExistingServer: !process.env.CI },
    { cwd, command: "node .next/standalone/server.js", url: "http://127.0.0.1:3193/api/health", timeout: 45_000,
      env: { PORT: "3193", HOSTNAME: "127.0.0.1", MANDATO360_API_URL: "http://127.0.0.1:3194", MANDATO360_API_KEY: "local-browser-fixture" }, reuseExistingServer: !process.env.CI },
  ],
});
