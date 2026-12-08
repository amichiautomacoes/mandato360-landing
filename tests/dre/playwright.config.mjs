import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";

const cwd = fileURLToPath(new URL("../../", import.meta.url));

export default defineConfig({
  testDir: ".", testMatch: "dre.spec.mjs", workers: 1, timeout: 30_000,
  outputDir: "../../.qa/dre/results", reporter: "list",
  use: { baseURL: "http://127.0.0.1:3183", channel: process.env.PLAYWRIGHT_CHANNEL || "chrome", headless: true, locale: "pt-BR" },
  webServer: [
    { cwd, command: "node tests/dre/mock-api.mjs", url: "http://127.0.0.1:3184/api/v1/candidatos", reuseExistingServer: !process.env.CI },
    { cwd, command: "node .next/standalone/server.js", url: "http://127.0.0.1:3183/api/health", timeout: 45_000,
      env: { PORT: "3183", HOSTNAME: "127.0.0.1", MANDATO360_API_URL: "http://127.0.0.1:3184", MANDATO360_API_KEY: "local-browser-fixture" }, reuseExistingServer: !process.env.CI },
  ],
});
