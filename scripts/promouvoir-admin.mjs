// Nomme un super-admin : `npm run admin:promouvoir -- email@exemple.com`
// L'application ne permet à personne de se nommer super-admin (verrou de l'étape 1) :
// ce script, exécuté par l'équipe sur une machine de confiance, utilise la clé service_role.
// Lit NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY dans .env.local.
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const email = (process.argv[2] ?? "").trim().toLowerCase();
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error("Usage : npm run admin:promouvoir -- email@exemple.com");
  process.exit(1);
}

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => {
      const [cle, ...reste] = l.split("=");
      return [cle, reste.join("=").replace(/\s+#.*$/, "").trim()];
    }),
);
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

let utilisateur = null;
for (let page = 1; !utilisateur; page++) {
  const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw error;
  utilisateur = data.users.find((u) => u.email?.toLowerCase() === email) ?? null;
  if (data.users.length < 1000) break;
}
if (!utilisateur) {
  console.error(`Aucun compte pour ${email} : créez d'abord le compte via /inscription.`);
  process.exit(1);
}

const { error } = await admin.from("profiles").update({ role: "super_admin" }).eq("id", utilisateur.id);
if (error) throw error;
console.log(`${email} est maintenant super-admin. Espace : /admin`);
