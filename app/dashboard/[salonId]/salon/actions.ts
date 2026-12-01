"use server";

import { refresh } from "next/cache";
import { reussite, type EtatAction } from "@/lib/etat-action";
import { invaliderVitrine } from "@/lib/invalidation";
import { BUCKET_PHOTOS, estCheminPhotoValide } from "@/lib/photos";
import { exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import { erreursParChamp, json, schemaProfilSalon, texte } from "@/lib/validation";

/** Identité publique du salon : textes, contacts, logo, couverture, couleur, ordre des catégories. */
export async function enregistrerProfilSalon(salonId: string, _: EtatAction, formData: FormData): Promise<EtatAction> {
  const { salon, supabase } = await exigerSalon(salonId);

  const res = schemaProfilSalon.safeParse({
    nom: texte(formData, "nom"),
    description: texte(formData, "description"),
    adresse: texte(formData, "adresse"),
    ville: texte(formData, "ville"),
    telephone: texte(formData, "telephone"),
    whatsapp: texte(formData, "whatsapp"),
    couleur: texte(formData, "couleur"),
    logo: texte(formData, "logo"),
    couverture: texte(formData, "couverture"),
    ordreCategories: json(formData, "ordreCategories", []),
  });
  if (!res.success) return { erreurs: erreursParChamp(res.error) };
  const d = res.data;

  // Les photos doivent venir du dossier de CE salon.
  for (const [champ, chemin] of [["logo", d.logo], ["couverture", d.couverture]] as const) {
    if (chemin && !estCheminPhotoValide(chemin, salon.id, "salon")) return { erreurs: { [champ]: t.validation.photoInvalide } };
  }

  const { data: avant } = await supabase.from("salons").select("logo_url, couverture_url").eq("id", salon.id).single();

  const { data, error } = await supabase
    .from("salons")
    .update({
      nom: d.nom,
      description: d.description,
      adresse: d.adresse,
      ville: d.ville,
      telephone: d.telephone,
      whatsapp: d.whatsapp,
      couleur: d.couleur,
      logo_url: d.logo,
      couverture_url: d.couverture,
      ordre_categories: [...new Set(d.ordreCategories)],
    })
    .eq("id", salon.id)
    .select("id");
  if (error || !data?.length) return { message: t.commun.erreur };

  // Anciennes photos remplacées ou retirées : suppression des fichiers (au mieux).
  const obsoletes = [
    avant?.logo_url !== d.logo ? avant?.logo_url : null,
    avant?.couverture_url !== d.couverture ? avant?.couverture_url : null,
  ].filter((c): c is string => Boolean(c));
  if (obsoletes.length) await supabase.storage.from(BUCKET_PHOTOS).remove(obsoletes);

  invaliderVitrine(salon.id);
  refresh();
  return reussite(t.commun.enregistre);
}
