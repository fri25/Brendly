// Lance la tâche planifiée en local : `npm run cron` (le serveur Next doit tourner).
// Lit CRON_SECRET et NEXT_PUBLIC_APP_URL dans .env.local.
import { readFileSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => {
      const [cle, ...reste] = l.split("=");
      return [cle, reste.join("=").replace(/\s+#.*$/, "").trim()];
    }),
);

if (!env.CRON_SECRET) {
  console.error("CRON_SECRET manquant dans .env.local");
  process.exit(1);
}
const url = `${env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/api/cron/rappels`;
const reponse = await fetch(url, { headers: { Authorization: `Bearer ${env.CRON_SECRET}` } });
console.log(reponse.status, JSON.stringify(await reponse.json(), null, 2));
process.exit(reponse.ok ? 0 : 1);
