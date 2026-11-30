"use server";

import { refresh } from "next/cache";
import type { EtatAction } from "@/lib/etat-action";
import { estUuid, exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";

/**
 * Signale (ou retire le signalement d'un) avis abusif (F8.3).
 * Un avis signalé RESTE visible : seul le super-admin peut le masquer (étape 5).
 * Les droits de colonne n'autorisent que signale / signale_le pour le propriétaire.
 */
export async function signalerAvis(salonId: string, avisId: string, signale: boolean): Promise<EtatAction> {
  const { salon, supabase } = await exigerSalon(salonId);
  if (!estUuid(avisId)) return { message: t.commun.introuvable };

  const { data, error } = await supabase
    .from("avis")
    .update({ signale, signale_le: signale ? new Date().toISOString() : null })
    .eq("id", avisId)
    .eq("salon_id", salon.id)
    .select("id")
    .maybeSingle();
  if (error) return { message: t.commun.erreur };
  if (!data) return { message: t.commun.introuvable };

  refresh();
  return {};
}
