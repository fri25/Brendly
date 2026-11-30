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

/** Vérifie qu'un identifiant (coiffeur, service, modèle…) est un uuid valide. */
export function estUuid(id: string): boolean {
  return z.uuid().safeParse(id).success;
}
