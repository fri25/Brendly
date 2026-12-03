import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

/**
 * Tests de bout en bout (navigateur réel) : `npm run test:e2e`.
 * Prérequis : Supabase local démarré (`npm run db:start`) et .env.local rempli.
 *
 * L'application est testée telle qu'elle sera servie (build de production),
 * sur un téléphone simulé : la majorité des clients réservent depuis un mobile.
 */
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const PORT = Number(process.env.E2E_PORT ?? 3100);
const URL_BASE = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "e2e",
  // Une seule base locale partagée et un quota anti-spam par IP : un test à la fois.
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: URL_BASE,
    ...devices["Pixel 7"],
    locale: "fr-FR",
    // Fuseau du téléphone ≠ fuseau du salon : les heures affichées doivent rester celles du salon.
    timezoneId: "Europe/Paris",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: `npm run build && npx next start -p ${PORT}`,
    url: URL_BASE,
    // Gmail neutralisé : les tests n'envoient jamais de vrai email.
    env: { GMAIL_USER: "", GMAIL_APP_PASSWORD: "" },
    // En local, un serveur déjà lancé sur ce port est réutilisé (pas de rebuild).
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    stdout: "ignore",
    stderr: "pipe",
  },
});
