"use server";

import { refresh } from "next/cache";
import { reussite, type EtatAction } from "@/lib/etat-action";
import { annulerParToken, deplacerParToken } from "@/lib/reservation";
import { creerClientAdmin } from "@/lib/supabase/admin";
import { t } from "@/lib/textes";
import { texte } from "@/lib/validation";

/**
 * Actions du lien client. Le token (secret, non devinable) est l'unique preuve :
 * lib/reservation.ts revérifie le salon (slug), le statut et le délai d'annulation.
 */
export async function annulerRdv(slug: string, token: string): Promise<EtatAction> {
  const r = await annulerParToken(creerClientAdmin(), slug, token);
  if (!r.ok) return { message: t.erreursReservation[r.erreur] };
  refresh();
  return {};
}

export async function deplacerRdv(slug: string, token: string, _: EtatAction, formData: FormData): Promise<EtatAction> {
  const r = await deplacerParToken(creerClientAdmin(), slug, token, texte(formData, "debut"));
  if (!r.ok) return { message: t.erreursReservation[r.erreur] };
  refresh();
  return reussite(t.rdvClient.deplace);
}
