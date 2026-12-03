/**
 * Outils partagés des tests de bout en bout.
 * Les données de départ sont créées directement en base (clé service_role) pour
 * que chaque test ne parcoure à l'écran que ce qu'il vérifie. Tous les salons de
 * test ont un slug « e2e-… » et sont supprimés à la fin (cascade : rendez-vous,
 * clients, journal anti-spam…).
 */
import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !SERVICE) {
  throw new Error("Variables Supabase manquantes : lancez `npm run db:start` et remplissez .env.local.");
}

export const admin = createClient(URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
export const MOT_DE_PASSE = "motdepasse-e2e-123";
export const FUSEAU_SALON = "Africa/Porto-Novo";

export const court = () => randomUUID().slice(0, 8);

/** Date « yyyy-MM-dd » dans le fuseau du salon, `decalage` jours après aujourd'hui. */
export function jourSalon(decalage = 0): string {
  const d = new Date(Date.now() + decalage * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSEAU_SALON }).format(d);
}

/** Instant UTC correspondant à `heure` (« HH:MM ») ce jour-là, heure du salon (UTC+1, sans heure d'été). */
export function instantSalon(jour: string, heure: string): Date {
  return new Date(`${jour}T${heure}:00+01:00`);
}

export type Compte = { userId: string; email: string; nom: string };

export async function creerCompte(nom: string): Promise<Compte> {
  const email = `e2e-${nom.toLowerCase().replace(/\W+/g, "-")}-${court()}@test.brendly.local`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: MOT_DE_PASSE,
    email_confirm: true,
    user_metadata: { nom },
  });
  if (error) throw error;
  return { userId: data.user.id, email, nom };
}

export type SalonTest = {
  salonId: string;
  slug: string;
  nom: string;
  proprietaire: Compte;
  service: { id: string; nom: string };
  coiffeurs: { id: string; nom: string }[];
};

/**
 * Salon prêt à réserver : un service d'1 h, des coiffeurs qui le réalisent et
 * travaillent tous les jours de 08:00 à 20:00.
 */
export async function creerSalon({ coiffeurs = 1 }: { coiffeurs?: number } = {}): Promise<SalonTest> {
  const id = court();
  const proprietaire = await creerCompte(`Proprio ${id}`);
  const nom = `Salon E2E ${id}`;
  const slug = `e2e-${id}`;

  const { data: salon } = await admin
    .from("salons")
    .insert({ proprietaire_id: proprietaire.userId, nom, slug, ville: "Cotonou", telephone: "+22901020304" })
    .select("id")
    .single()
    .throwOnError();
  const salonId = salon!.id as string;

  const { data: service } = await admin
    .from("services")
    .insert({ salon_id: salonId, nom: "Tresses africaines", duree_min: 60, prix: 5000 })
    .select("id, nom")
    .single()
    .throwOnError();

  if (coiffeurs === 0) {
    return { salonId, slug, nom, proprietaire, service: service as { id: string; nom: string }, coiffeurs: [] };
  }

  const { data: equipe } = await admin
    .from("coiffeurs")
    .insert(Array.from({ length: coiffeurs }, (_, i) => ({ salon_id: salonId, nom: `Coiffeuse ${i + 1}` })))
    .select("id, nom")
    .throwOnError();

  await admin
    .from("coiffeurs_services")
    .insert(equipe!.map((c) => ({ salon_id: salonId, coiffeur_id: c.id, service_id: service!.id })))
    .throwOnError();
  await admin
    .from("horaires_coiffeurs")
    .insert(
      equipe!.flatMap((c) =>
        Array.from({ length: 7 }, (_, jour) => ({ coiffeur_id: c.id, jour_semaine: jour, heure_debut: "08:00", heure_fin: "20:00" })),
      ),
    )
    .throwOnError();

  return {
    salonId,
    slug,
    nom,
    proprietaire,
    service: service as { id: string; nom: string },
    coiffeurs: equipe as { id: string; nom: string }[],
  };
}

/** Rendez-vous créé directement en base (sans passer par le quota anti-spam). */
export async function creerRdv(salon: SalonTest, debut: Date, client = { nom: "Awa Test", telephone: "+22997000001" }) {
  const { data: c } = await admin
    .from("clients")
    .upsert({ salon_id: salon.salonId, ...client }, { onConflict: "salon_id,telephone" })
    .select("id")
    .single()
    .throwOnError();
  const { data: rdv } = await admin
    .from("rendez_vous")
    .insert({
      salon_id: salon.salonId,
      client_id: c!.id,
      coiffeur_id: salon.coiffeurs[0].id,
      service_id: salon.service.id,
      debut: debut.toISOString(),
      fin: new Date(debut.getTime() + 3600_000).toISOString(),
    })
    .select("id, token_public")
    .single()
    .throwOnError();
  return { rdvId: rdv!.id as string, token: rdv!.token_public as string };
}

/** Supprime les salons de test (cascade) puis les comptes. */
export async function nettoyer(salons: (SalonTest | undefined)[], comptes: (Compte | undefined)[] = []) {
  for (const s of salons) if (s) await admin.from("salons").delete().eq("id", s.salonId);
  for (const c of [...salons.map((s) => s?.proprietaire), ...comptes]) if (c) await admin.auth.admin.deleteUser(c.userId);
}

/**
 * Page « introuvable ». Avec le rendu en streaming (Cache Components), un
 * notFound() déclenché sous un Suspense arrive après l'envoi des en-têtes : le
 * statut HTTP reste 200 (Next ajoute alors « noindex »). On vérifie donc ce que
 * voit l'utilisateur, et que la page n'est pas indexable.
 */
export async function attendreIntrouvable(page: Page, chemin: string) {
  await page.goto(chemin);
  await expect(page.getByRole("heading", { name: "Page introuvable" }), chemin).toBeVisible();
  await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
}

/** Connexion par le vrai formulaire. */
export async function seConnecter(page: Page, compte: Compte, suite?: string) {
  await page.goto(suite ? `/connexion?suite=${encodeURIComponent(suite)}` : "/connexion");
  await page.getByLabel("Adresse email").fill(compte.email);
  await page.getByLabel("Mot de passe").fill(MOT_DE_PASSE);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).not.toHaveURL(/\/connexion/);
}
