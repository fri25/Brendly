"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { reussite, type EtatAction } from "@/lib/etat-action";
import { notifierSansErreur } from "@/lib/notifications";
import { annulerParToken, deplacerParToken } from "@/lib/reservation";
import { creerClientAdmin } from "@/lib/supabase/admin";
import { t } from "@/lib/textes";
import { texte } from "@/lib/validation";

/**
 * Actions du lien client. Le token (secret, non devinable) est l'unique preuve :
 * lib/reservation.ts revérifie le salon (slug), le statut et le délai d'annulation.
 * Le salon est prévenu par SMS ; le client, qui vient d'agir, voit déjà le résultat.
 */
export async function annulerRdv(slug: string, token: string): Promise<EtatAction> {
  const admin = creerClientAdmin();
  const r = await annulerParToken(admin, slug, token);
  if (!r.ok) return { message: t.erreursReservation[r.erreur] };
  after(() => notifierSansErreur(admin, [[r.valeur.rdvId, "salon", "annulation"]]));
  refresh();
  return {};
}

export async function deplacerRdv(slug: string, token: string, _: EtatAction, formData: FormData): Promise<EtatAction> {
  const admin = creerClientAdmin();
  const r = await deplacerParToken(admin, slug, token, texte(formData, "debut"));
  if (!r.ok) return { message: t.erreursReservation[r.erreur] };
  after(() => notifierSansErreur(admin, [[r.valeur.rdvId, "salon", "deplacement"]]));
  refresh();
  return reussite(t.rdvClient.deplace);
}
