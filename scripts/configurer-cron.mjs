// Branche les tâches planifiées de la base (migration 0012) sur le site.
//
//   En local :      npm run cron:configurer
//   En production : npm run cron:configurer -- https://adresse-du-site
//
// Lit NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY et CRON_SECRET dans
// .env.local (pour la production, mettre ceux de la base en ligne).
// En local, la base tourne dans Docker : elle joint le site via host.docker.internal.
import { createClient } from "@supabase/supabase-js";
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

for (const cle of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "CRON_SECRET"]) {
  if (!env[cle]) {
    console.error(`${cle} manquant dans .env.local`);
    process.exit(1);
  }
}

const url = process.argv[2] ?? "http://host.docker.internal:3000";
if (!/^https?:\/\//.test(url)) {
  console.error("Usage : npm run cron:configurer -- https://adresse-du-site");
  process.exit(1);
}

const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { error } = await admin.rpc("configurer_taches", { p_url: url, p_secret: env.CRON_SECRET });
if (error) {
  console.error("Échec :", error.message);
  process.exit(1);
}
console.log(`Tâches planifiées branchées sur ${url} (rappels toutes les 15 min, abonnements chaque nuit).`);
