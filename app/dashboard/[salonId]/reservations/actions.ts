"use server";

import { refresh } from "next/cache";
import { reussite, type EtatAction } from "@/lib/etat-action";
import { invaliderVitrine } from "@/lib/invalidation";
import { exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import { caseCochee, erreursParChamp, schemaReglagesReservation, texte } from "@/lib/validation";

export async function enregistrerReglagesReservation(salonId: string, _: EtatAction, formData: FormData): Promise<EtatAction> {
  const { salon, supabase } = await exigerSalon(salonId);

  const res = schemaReglagesReservation.safeParse({
    confirmationAuto: caseCochee(formData, "confirmationAuto"),
    delaiMinH: texte(formData, "delaiMinH"),
    delaiMaxJ: texte(formData, "delaiMaxJ"),
    delaiAnnulationH: texte(formData, "delaiAnnulationH"),
  });
  if (!res.success) return { erreurs: erreursParChamp(res.error) };

  const { data, error } = await supabase
    .from("salons")
    .update({
      confirmation_auto: res.data.confirmationAuto,
      delai_min_reservation_h: res.data.delaiMinH,
      delai_max_reservation_j: res.data.delaiMaxJ,
      delai_annulation_h: res.data.delaiAnnulationH,
    })
    .eq("id", salon.id)
    .select("id");
  // Aucune ligne : salon suspendu (lecture seule).
  if (error || !data?.length) return { message: t.commun.erreur };

  invaliderVitrine(salon.id);
  refresh();
  return reussite(t.commun.enregistre);
}
