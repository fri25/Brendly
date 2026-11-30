"use server";

import { refresh } from "next/cache";
import { invaliderVitrine } from "@/lib/invalidation";
import { reussite, type EtatAction } from "@/lib/etat-action";
import { estUuid, exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import { erreursParChamp, json, schemaFermeture, schemaPlages, texte } from "@/lib/validation";

export async function enregistrerHorairesSalon(
  salonId: string,
  _: EtatAction,
  formData: FormData,
): Promise<EtatAction> {
  const { salon, supabase } = await exigerSalon(salonId);

  const res = schemaPlages.safeParse(json(formData, "plages", []));
  if (!res.success) return { message: res.error.issues[0]?.message ?? t.commun.erreur };

  const { error } = await supabase.rpc("remplacer_horaires_salon", {
    p_salon_id: salon.id,
    p_plages: res.data,
  });
  if (error) {
    return { message: error.code === "23P01" ? t.validation.plagesChevauchent : t.commun.erreur };
  }

  invaliderVitrine(salon.id);
  refresh();
  return reussite(t.horaires.enregistre);
}

export async function ajouterFermeture(salonId: string, _: EtatAction, formData: FormData): Promise<EtatAction> {
  const { salon, supabase } = await exigerSalon(salonId);

  const res = schemaFermeture.safeParse({
    dateDebut: texte(formData, "dateDebut"),
    dateFin: texte(formData, "dateFin"),
    motif: texte(formData, "motif"),
  });
  if (!res.success) return { erreurs: erreursParChamp(res.error) };

  const { error } = await supabase.from("fermetures_salon").insert({
    salon_id: salon.id,
    date_debut: res.data.dateDebut,
    date_fin: res.data.dateFin,
    motif: res.data.motif,
  });
  if (error) return { message: t.commun.erreur };

  refresh();
  return reussite(t.commun.enregistre);
}

export async function supprimerFermeture(salonId: string, fermetureId: string): Promise<EtatAction> {
  const { salon, supabase } = await exigerSalon(salonId);
  if (!estUuid(fermetureId)) return { message: t.commun.introuvable };

  const { error } = await supabase.from("fermetures_salon").delete().eq("id", fermetureId).eq("salon_id", salon.id);
  if (error) return { message: t.commun.erreur };

  refresh();
  return {};
}
