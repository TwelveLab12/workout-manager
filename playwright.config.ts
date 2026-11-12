// @next/env est un module CommonJS empaqueté : Node n'en détecte pas les exports nommés en ESM.
import nextEnv from "@next/env";
import { defineConfig, devices } from "@playwright/test";

const { loadEnvConfig } = nextEnv;

const PORT = 3000;
const isCI = !!process.env.CI;

// Les specs lisent la configuration que voit l'application testée (ADR 0041) : les fichiers `.env*`
// sont chargés comme Next le fait, en mode dev pour `pnpm dev`, en mode production pour le build.
// Une variable déjà présente dans l'environnement (CI) n'est jamais remplacée.
loadEnvConfig(process.cwd(), !isCI, { info: () => {}, error: console.error });

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 1 : undefined,
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // CI runs e2e against the production build (the `build` step runs before); locally, reuse a
  // running dev server when there is one.
  webServer: {
    command: isCI ? "pnpm start" : "pnpm dev",
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !isCI,
    timeout: 120_000,
  },
});
