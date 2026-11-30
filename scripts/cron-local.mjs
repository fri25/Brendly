// Lance les tâches planifiées en local : `npm run cron` (le serveur Next doit tourner).
//   /api/cron/rappels     : rappels, demandes d'avis, relances SMS (toutes les 15 min en production)
//   /api/cron/abonnements : statuts d'abonnement, rappels d'échéance (chaque nuit en production)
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

const base = process.env.APP_URL || env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
let ok = true;
for (const tache of ["rappels", "abonnements"]) {
  const reponse = await fetch(`${base}/api/cron/${tache}`, { headers: { Authorization: `Bearer ${env.CRON_SECRET}` } });
  ok &&= reponse.ok;
  console.log(`${tache} → ${reponse.status}`, JSON.stringify(await reponse.json(), null, 2));
}
process.exit(ok ? 0 : 1);
