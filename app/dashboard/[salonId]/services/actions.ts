"use server";

import { redirect } from "next/navigation";
import { harmoniserCategorie } from "@/lib/categories";
import { invaliderVitrine } from "@/lib/invalidation";
import type { EtatAction } from "@/lib/etat-action";
import { synchroniserCoiffeursServices } from "@/lib/liaisons";
import { estUuid, exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import { caseCochee, erreursParChamp, liste, schemaService, texte } from "@/lib/validation";

/** Crée (serviceId = null) ou modifie un service, puis met à jour ses coiffeurs. */
/** Durée saisie en heures + minutes (formulaire), ramenée en minutes ; vide si illisible (erreur de validation). */
function dureeSaisie(formData: FormData): string {
  const h = Number(texte(formData, "dureeHeures") || 0);
  const m = Number(texte(formData, "dureeMinutes") || 0);
  return Number.isInteger(h) && Number.isInteger(m) && h >= 0 && m >= 0 && m < 60 ? String(h * 60 + m) : "";
}

export async function enregistrerService(
  salonId: string,
  serviceId: string | null,
  _: EtatAction,
  formData: FormData,
): Promise<EtatAction> {
  const { salon, supabase } = await exigerSalon(salonId);
  if (serviceId !== null && !estUuid(serviceId)) return { message: t.commun.introuvable };

  const res = schemaService.safeParse({
    nom: texte(formData, "nom"),
    categorie: texte(formData, "categorie"),
    description: texte(formData, "description"),
    dureeMin: dureeSaisie(formData),
    prix: texte(formData, "prix"),
    actif: caseCochee(formData, "actif"),
    coiffeurs: liste(formData, "coiffeurs"),
  });
  if (!res.success) return { erreurs: erreursParChamp(res.error) };

  // Ne garder que les coiffeurs de CE salon.
  const { data: coiffeursSalon } = await supabase.from("coiffeurs").select("id").eq("salon_id", salon.id);
  const idsSalon = new Set((coiffeursSalon ?? []).map((c) => c.id as string));
  if (res.data.coiffeurs.some((id) => !idsSalon.has(id))) return { message: t.validation.coiffeurInconnu };

  // « tresse » saisi alors que « Tresses » existe : même catégorie, pas une seconde.
  const { data: autres } = await supabase.from("services").select("categorie").eq("salon_id", salon.id).neq("id", serviceId ?? "00000000-0000-0000-0000-000000000000");
  const categorie = harmoniserCategorie(res.data.categorie, (autres ?? []).map((s) => s.categorie as string | null));

  const ligne = {
    nom: res.data.nom,
    categorie,
    description: res.data.description,
    duree_min: res.data.dureeMin,
    prix: res.data.prix,
    actif: res.data.actif,
  };

  let id = serviceId;
  if (id) {
    const { data, error } = await supabase
      .from("services")
      .update(ligne)
      .eq("id", id)
      .eq("salon_id", salon.id)
      .select("id")
      .maybeSingle();
    if (error) return { message: t.commun.erreur };
    if (!data) return { message: t.commun.introuvable };
  } else {
    const { data, error } = await supabase
      .from("services")
      .insert({ ...ligne, salon_id: salon.id })
      .select("id")
      .single();
    if (error || !data) return { message: t.commun.erreur };
    id = data.id as string;
  }

  const { error: eLiaisons } = await synchroniserCoiffeursServices(supabase, salon.id, "service", id, res.data.coiffeurs);
  if (eLiaisons) return { message: t.commun.erreur };

  invaliderVitrine(salon.id);
  redirect(`/dashboard/${salon.id}/services`);
}

/** Supprime un service jamais réservé ; sinon, invite à le désactiver. */
export async function supprimerService(salonId: string, serviceId: string): Promise<EtatAction> {
  const { salon, supabase } = await exigerSalon(salonId);
  if (!estUuid(serviceId)) return { message: t.commun.introuvable };

  const { count } = await supabase
    .from("rendez_vous")
    .select("id", { count: "exact", head: true })
    .eq("salon_id", salon.id)
    .eq("service_id", serviceId);
  if ((count ?? 0) > 0) return { message: t.services.suppressionImpossible };

  const { error } = await supabase.from("services").delete().eq("id", serviceId).eq("salon_id", salon.id);
  if (error) {
    // 23503 : encore référencé (rendez-vous créé entre-temps)
    return { message: error.code === "23503" ? t.services.suppressionImpossible : t.commun.erreur };
  }
  invaliderVitrine(salon.id);
  redirect(`/dashboard/${salon.id}/services`);
}
