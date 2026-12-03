import { defineConfig, loadEnv } from "vite";
import path from "node:path";

export default defineConfig(({ mode }) => ({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "."),
      "server-only": path.resolve(import.meta.dirname, "tests/stub-server-only.ts"),
    },
  },
  test: {
    // Charge .env, .env.local, .env.test, .env.test.local
    // Gmail neutralisé : les tests n'envoient jamais de vrai email.
    env: { ...loadEnv(mode, process.cwd(), ""), GMAIL_USER: "", GMAIL_APP_PASSWORD: "" },
    include: ["tests/**/*.test.ts"],
    // Une seule base locale partagée, et des traitements globaux (cron des
    // abonnements, paramètres de la plateforme) : fichiers exécutés l'un après l'autre.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
}));
