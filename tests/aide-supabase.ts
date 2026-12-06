/**
 * Outils partagés des tests d'intégration (Supabase local requis).
 * Les données de test sont créées avec la clé service_role ; chaque
 * utilisateur agit ensuite avec la clé anon + sa propre session (soumis à la RLS).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!URL || !ANON || !SERVICE) {
  throw new Error(
    "Variables Supabase manquantes : lancez `npx supabase start` et remplissez .env.local (voir .env.example).",
  );
}

const sansSession = { auth: { persistSession: false, autoRefreshToken: false } };
export const admin = createClient(URL, SERVICE, sansSession);
export const anonyme = createClient(URL, ANON, sansSession);

export const suffixe = randomUUID().slice(0, 8);
const MOT_DE_PASSE = "motdepasse-test-123";

export type Utilisateur = { userId: string; db: SupabaseClient };

/** Crée un compte confirmé et renvoie un client connecté avec sa session. */
export async function creerUtilisateur(nom: string, metadonnees: Record<string, unknown> = {}): Promise<Utilisateur> {
  const email = `${nom.toLowerCase().replace(/\W+/g, "-")}-${suffixe}@test.brendly.local`;
  const { data: u, error } = await admin.auth.admin.createUser({
    email,
    password: MOT_DE_PASSE,
    email_confirm: true,
    user_metadata: { nom, ...metadonnees },
  });
  if (error) throw error;

  const db = createClient(URL, ANON, sansSession);
  const { error: eLogin } = await db.auth.signInWithPassword({ email, password: MOT_DE_PASSE });
  if (eLogin) throw eLogin;
  return { userId: u.user.id, db };
}

export type Proprietaire = Utilisateur & {
  salonId: string;
  slug: string;
  clientId: string;
  serviceId: string;
  coiffeurId: string;
  rdvId: string;
};

/**
 * Propriétaire + salon (créé par le propriétaire lui-même, chemin réel de l'app)
 * + un coiffeur, un service, un client et un rendez-vous (créés côté serveur).
 */
export async function creerProprietaire(lettre: string, heureRdv: number): Promise<Proprietaire> {
  // Tentative d'élévation via les métadonnées : doit être ignorée par le trigger.
  const u = await creerUtilisateur(`Proprio ${lettre.toUpperCase()}`, { role: "super_admin" });

  const slug = `salon-${lettre}-${suffixe}`;
  const { data: salon, error: eSalon } = await u.db
    .from("salons")
    .insert({
      proprietaire_id: u.userId,
      nom: `Salon ${lettre.toUpperCase()} ${suffixe}`,
      slug,
      ville: "Cotonou",
      telephone: "+22901234567",
    })
    .select("id")
    .single();
  if (eSalon) throw eSalon;
  const salonId = salon.id as string;
  // Ouvert toute la journée, tous les jours : ce sont les horaires des coiffeurs qui comptent dans les tests.
  await admin
    .from("horaires_salon")
    .insert(Array.from({ length: 7 }, (_, jour) => ({ salon_id: salonId, jour_semaine: jour, heure_debut: "00:00", heure_fin: "23:59" })))
    .throwOnError();

  const { data: coiffeur } = await admin
    .from("coiffeurs").insert({ salon_id: salonId, nom: `Coiffeur ${lettre}` })
    .select("id").single().throwOnError();
  const { data: service } = await admin
    .from("services").insert({ salon_id: salonId, nom: "Tresses", duree_min: 60, prix: 5000 })
    .select("id").single().throwOnError();
  const { data: client } = await admin
    .from("clients").insert({ salon_id: salonId, nom: `Client ${lettre}`, telephone: "+22990000001" })
    .select("id").single().throwOnError();
  const debut = new Date(Date.UTC(2030, 0, 15, heureRdv));
  const { data: rdv } = await admin
    .from("rendez_vous")
    .insert({
      salon_id: salonId,
      client_id: client!.id,
      coiffeur_id: coiffeur!.id,
      service_id: service!.id,
      debut: debut.toISOString(),
      fin: new Date(debut.getTime() + 3600_000).toISOString(),
    })
    .select("id").single().throwOnError();

  return {
    ...u,
    salonId,
    slug,
    clientId: client!.id,
    serviceId: service!.id,
    coiffeurId: coiffeur!.id,
    rdvId: rdv!.id,
  };
}

/** Nettoyage : salons d'abord (proprietaire_id n'est pas en cascade), puis comptes. */
export async function nettoyer(salons: string[], utilisateurs: string[]) {
  for (const id of salons) await admin.from("salons").delete().eq("id", id);
  for (const id of utilisateurs) await admin.auth.admin.deleteUser(id);
}
