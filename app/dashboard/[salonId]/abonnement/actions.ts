"use server";

import { refresh } from "next/cache";
import { reussite, type EtatAction } from "@/lib/etat-action";
import { exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import { erreursParChamp, schemaDeclarationPaiement, texte } from "@/lib/validation";

/**
 * Le propriétaire déclare un paiement Mobile Money (F9.3, MVP) : il reste
 * « en attente » jusqu'à la validation par le super-admin. La RLS impose ce
 * statut et l'auteur ; possible même quand le salon est suspendu.
 */
export async function declarerPaiement(salonId: string, _: EtatAction, formData: FormData): Promise<EtatAction> {
  const { salon, supabase, utilisateur } = await exigerSalon(salonId);

  const res = schemaDeclarationPaiement.safeParse({
    moyen: texte(formData, "moyen"),
    reference: texte(formData, "reference"),
    montant: texte(formData, "montant"),
  });
  if (!res.success) return { erreurs: erreursParChamp(res.error) };

  const { data: abonnement } = await supabase.from("abonnements").select("id").eq("salon_id", salon.id).maybeSingle();
  if (!abonnement) return { message: t.commun.introuvable };

  const { error } = await supabase.from("paiements_abonnement").insert({
    abonnement_id: abonnement.id,
    montant: res.data.montant,
    devise: salon.devise,
    moyen: res.data.moyen,
    reference: res.data.reference,
    declare_par: utilisateur.id,
  });
  if (error) {
    return error.code === "23505" ? { erreurs: { reference: t.abonnement.referenceUtilisee } } : { message: t.commun.erreur };
  }

  refresh();
  return reussite(t.abonnement.declarationEnvoyee);
}
