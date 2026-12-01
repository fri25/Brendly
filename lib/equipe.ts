import "server-only";

import { creerClientAdmin } from "@/lib/supabase/admin";

/**
 * Compte relié à une fiche coiffeur (nom + email), pour l'affichage côté propriétaire.
 * Les profils des autres ne sont pas lisibles via la RLS : lecture serveur.
 * À n'appeler qu'APRÈS avoir vérifié que l'utilisateur possède le salon de la fiche.
 */
export async function lireCompteRelie(profileId: string): Promise<{ nom: string; email: string | null } | null> {
  const admin = creerClientAdmin();
  const [{ data: profil }, { data: compte }] = await Promise.all([
    admin.from("profiles").select("nom").eq("id", profileId).maybeSingle<{ nom: string }>(),
    admin.auth.admin.getUserById(profileId),
  ]);
  if (!profil) return null;
  return { nom: profil.nom, email: compte?.user?.email ?? null };
}

export type ApercuInvitation = {
  etat: "valide" | "expiree";
  salonId: string;
  salon: string;
  coiffeur: string;
  expireLe: string;
};

/** Aperçu public d'une invitation (page /invitation/[token]) ; null si inconnue. */
export async function apercuInvitation(token: string): Promise<ApercuInvitation | null> {
  const { data } = await creerClientAdmin()
    .from("invitations_coiffeurs")
    .select("salon_id, expire_le, salons(nom), coiffeurs(nom)")
    .eq("token", token)
    .maybeSingle<{ salon_id: string; expire_le: string; salons: { nom: string } | null; coiffeurs: { nom: string } | null }>();
  if (!data?.salons || !data.coiffeurs) return null;
  return {
    etat: new Date(data.expire_le) > new Date() ? "valide" : "expiree",
    salonId: data.salon_id,
    salon: data.salons.nom,
    coiffeur: data.coiffeurs.nom,
    expireLe: data.expire_le,
  };
}
