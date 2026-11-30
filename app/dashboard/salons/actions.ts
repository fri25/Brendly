"use server";

import { redirect } from "next/navigation";
import { exigerUtilisateur } from "@/lib/auth";
import { invaliderSlug } from "@/lib/invalidation";
import { premierSlugLibre, slugifier } from "@/lib/slug";
import { creerClientServeur } from "@/lib/supabase/server";
import { t } from "@/lib/textes";
import { erreursParChamp, schemaSalon } from "@/lib/validation";

export type EtatSalon = {
  erreurs?: Record<string, string>;
  message?: string;
  valeurs?: Record<string, string>;
};

const VIOLATION_UNICITE = "23505";
const TENTATIVES_MAX = 5;

/**
 * Crée un salon pour l'utilisateur connecté.
 * L'abonnement d'essai (30 jours) est créé par le trigger `initialiser_salon`.
 */
export async function creerSalon(_: EtatSalon, formData: FormData): Promise<EtatSalon> {
  const utilisateur = await exigerUtilisateur();

  const brut = {
    nom: String(formData.get("nom") ?? ""),
    ville: String(formData.get("ville") ?? ""),
    telephone: String(formData.get("telephone") ?? ""),
  };
  const res = schemaSalon.safeParse(brut);
  if (!res.success) return { erreurs: erreursParChamp(res.error), valeurs: brut };

  const supabase = await creerClientServeur();
  const base = slugifier(res.data.nom);

  // Slugs déjà pris visibles (salons actifs + les siens). Un salon inactif d'un
  // autre propriétaire reste invisible : la contrainte unique en base tranche,
  // et l'on réessaie avec le suffixe suivant.
  const { data: existants } = await supabase.from("salons").select("slug").like("slug", `${base}%`);
  const pris = new Set((existants ?? []).map((s) => s.slug as string));

  for (let tentative = 0; tentative < TENTATIVES_MAX; tentative++) {
    const slug =
      tentative < TENTATIVES_MAX - 1
        ? premierSlugLibre(base, pris)
        : `${base}-${crypto.randomUUID().slice(0, 6)}`;

    const { data: salon, error } = await supabase
      .from("salons")
      .insert({
        proprietaire_id: utilisateur.id,
        nom: res.data.nom,
        ville: res.data.ville,
        telephone: res.data.telephone,
        slug,
      })
      .select("id")
      .single();

    // Premier pas de la configuration : les services.
    if (!error) {
      // Une page « introuvable » a pu être mise en cache pour ce slug.
      invaliderSlug(slug);
      redirect(`/dashboard/${salon.id}/services`);
    }
    if (error.code !== VIOLATION_UNICITE) {
      console.error("Création de salon :", error);
      return { message: t.salon.erreurCreation, valeurs: brut };
    }
    pris.add(slug);
  }

  return { message: t.salon.erreurCreation, valeurs: brut };
}
