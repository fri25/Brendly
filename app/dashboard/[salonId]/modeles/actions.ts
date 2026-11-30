"use server";

import { redirect } from "next/navigation";
import { invaliderVitrine } from "@/lib/invalidation";
import type { EtatAction } from "@/lib/etat-action";
import { BUCKET_PHOTOS, estCheminPhotoValide } from "@/lib/photos";
import { estUuid, exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import { caseCochee, erreursParChamp, json, schemaModele, texte } from "@/lib/validation";

export async function enregistrerModele(
  salonId: string,
  modeleId: string | null,
  _: EtatAction,
  formData: FormData,
): Promise<EtatAction> {
  const { salon, supabase } = await exigerSalon(salonId);
  if (modeleId !== null && !estUuid(modeleId)) return { message: t.commun.introuvable };

  const res = schemaModele.safeParse({
    titre: texte(formData, "titre"),
    description: texte(formData, "description"),
    serviceId: texte(formData, "serviceId"),
    prix: texte(formData, "prix"),
    dureeMin: texte(formData, "dureeMin"),
    actif: caseCochee(formData, "actif"),
    photos: json(formData, "photos", []),
  });
  if (!res.success) return { erreurs: erreursParChamp(res.error) };

  const photos = [...new Set(res.data.photos)];
  if (photos.some((p) => !estCheminPhotoValide(p, salon.id, "modeles"))) {
    return { erreurs: { photos: t.validation.photoInvalide } };
  }

  if (res.data.serviceId) {
    const { data: service } = await supabase
      .from("services")
      .select("id")
      .eq("id", res.data.serviceId)
      .eq("salon_id", salon.id)
      .maybeSingle();
    if (!service) return { erreurs: { serviceId: t.validation.serviceInconnu } };
  }

  const ligne = {
    titre: res.data.titre,
    description: res.data.description,
    service_id: res.data.serviceId,
    prix: res.data.prix,
    duree_min: res.data.dureeMin,
    actif: res.data.actif,
    photos,
  };

  if (modeleId) {
    const { data: existant } = await supabase
      .from("modeles")
      .select("photos")
      .eq("id", modeleId)
      .eq("salon_id", salon.id)
      .maybeSingle<{ photos: string[] }>();
    if (!existant) return { message: t.commun.introuvable };

    const { error } = await supabase.from("modeles").update(ligne).eq("id", modeleId).eq("salon_id", salon.id);
    if (error) return { message: t.commun.erreur };

    // Photos retirées : suppression des fichiers (au mieux).
    const retirees = existant.photos.filter((p) => !photos.includes(p));
    if (retirees.length) await supabase.storage.from(BUCKET_PHOTOS).remove(retirees);
  } else {
    const { error } = await supabase.from("modeles").insert({ ...ligne, salon_id: salon.id });
    if (error) return { message: t.commun.erreur };
  }

  invaliderVitrine(salon.id);
  redirect(`/dashboard/${salon.id}/modeles`);
}

export async function supprimerModele(salonId: string, modeleId: string): Promise<EtatAction> {
  const { salon, supabase } = await exigerSalon(salonId);
  if (!estUuid(modeleId)) return { message: t.commun.introuvable };

  const { data: modele } = await supabase
    .from("modeles")
    .delete()
    .eq("id", modeleId)
    .eq("salon_id", salon.id)
    .select("photos")
    .maybeSingle<{ photos: string[] }>();
  if (!modele) return { message: t.commun.introuvable };

  if (modele.photos.length) await supabase.storage.from(BUCKET_PHOTOS).remove(modele.photos);
  invaliderVitrine(salon.id);
  redirect(`/dashboard/${salon.id}/modeles`);
}
