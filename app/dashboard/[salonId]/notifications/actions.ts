"use server";

import { refresh } from "next/cache";
import { reussite, type EtatAction } from "@/lib/etat-action";
import { exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import { caseCochee, schemaReglagesNotifications, texte } from "@/lib/validation";

export async function enregistrerReglagesNotifications(
  salonId: string,
  _: EtatAction,
  formData: FormData,
): Promise<EtatAction> {
  const { salon, supabase } = await exigerSalon(salonId);

  const res = schemaReglagesNotifications.safeParse({
    delaiRappelH: texte(formData, "delaiRappelH"),
    notifierSalonSms: caseCochee(formData, "notifierSalonSms"),
  });
  if (!res.success) return { message: t.commun.erreur };

  const { error } = await supabase
    .from("salons")
    .update({ delai_rappel_h: res.data.delaiRappelH, notifier_salon_sms: res.data.notifierSalonSms })
    .eq("id", salon.id);
  if (error) return { message: t.commun.erreur };

  refresh();
  return reussite(t.commun.enregistre);
}
