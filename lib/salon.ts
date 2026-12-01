import "server-only";

import { cache } from "react";
import { notFound } from "next/navigation";
import { z } from "zod";
import { exigerUtilisateur } from "@/lib/auth";
import { creerClientServeur } from "@/lib/supabase/server";

export type SalonCourant = {
  id: string;
  nom: string;
  slug: string;
  fuseau_horaire: string;
  devise: string;
};

/**
 * Couche d'accès « salon » : vérifie que le salon existe ET appartient à
 * l'utilisateur connecté, sinon 404. À appeler dans chaque page et chaque
 * Server Action sous /dashboard/[salonId] : l'identifiant vient de l'URL ou
 * d'un argument lié côté client, il n'est donc jamais digne de confiance.
 */
export const exigerSalon = cache(async (salonId: string) => {
  if (!z.uuid().safeParse(salonId).success) notFound();

  const utilisateur = await exigerUtilisateur();
  const supabase = await creerClientServeur();

  const { data: salon } = await supabase
    .from("salons")
    .select("id, nom, slug, fuseau_horaire, devise")
    .eq("id", salonId)
    .eq("proprietaire_id", utilisateur.id)
    .maybeSingle<SalonCourant>();

  if (!salon) notFound();
  return { utilisateur, salon, supabase };
});

export type AccesSalon = Awaited<ReturnType<typeof exigerSalon>> &
  ({ role: "proprietaire"; coiffeurId: null } | { role: "coiffeur"; coiffeurId: string });

/**
 * Couche d'accès « équipe » : propriétaire OU coiffeur relié au salon (F1.5).
 * Réservée aux rares écrans ouverts aux coiffeurs (planning, rendez-vous,
 * indisponibilités) ; tout le reste utilise exigerSalon (propriétaire seul).
 * Pour un coiffeur, `coiffeurId` est SA fiche : ne jamais en accepter une autre du client.
 */
export const exigerAccesSalon = cache(async (salonId: string): Promise<AccesSalon> => {
  if (!z.uuid().safeParse(salonId).success) notFound();

  const utilisateur = await exigerUtilisateur();
  const supabase = await creerClientServeur();

  const [{ data: salon }, { data: fiche }] = await Promise.all([
    supabase
      .from("salons")
      .select("id, nom, slug, fuseau_horaire, devise, proprietaire_id")
      .eq("id", salonId)
      .maybeSingle<SalonCourant & { proprietaire_id: string }>(),
    supabase
      .from("coiffeurs")
      .select("id")
      .eq("salon_id", salonId)
      .eq("profile_id", utilisateur.id)
      .maybeSingle<{ id: string }>(),
  ]);
  if (!salon) notFound();

  const { proprietaire_id, ...courant } = salon;
  if (proprietaire_id === utilisateur.id) {
    return { utilisateur, salon: courant, supabase, role: "proprietaire", coiffeurId: null };
  }
  if (fiche) return { utilisateur, salon: courant, supabase, role: "coiffeur", coiffeurId: fiche.id };
  notFound();
});

/** Vérifie qu'un identifiant (coiffeur, service, modèle…) est un uuid valide. */
export function estUuid(id: string): boolean {
  return z.uuid().safeParse(id).success;
}
