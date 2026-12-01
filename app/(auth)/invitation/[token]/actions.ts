"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { EtatAction } from "@/lib/etat-action";
import { creerClientServeur } from "@/lib/supabase/server";
import { t } from "@/lib/textes";

type Resultat = { statut: "ok" | "invalide" | "deja_lie" | "proprietaire" | "deja_membre"; salon_id?: string };

/**
 * Accepte une invitation pour le compte connecté. Toute la vérification
 * (lien valide, fiche libre, pas déjà membre) est faite en base, de façon
 * atomique, par accepter_invitation_coiffeur.
 */
export async function accepterInvitation(token: string): Promise<EtatAction> {
  if (!z.uuid().safeParse(token).success) return { message: t.invitation.invalide };

  const supabase = await creerClientServeur();
  const { data: session } = await supabase.auth.getUser();
  if (!session.user) redirect(`/connexion?suite=${encodeURIComponent(`/invitation/${token}`)}`);

  const { data, error } = await supabase.rpc("accepter_invitation_coiffeur", { p_token: token });
  if (error || !data) return { message: t.commun.erreur };

  const res = data as Resultat;
  if (res.statut === "ok") redirect(`/dashboard/${res.salon_id}`);
  switch (res.statut) {
    case "deja_lie":
      return { message: t.invitation.dejaLie };
    case "proprietaire":
      return { message: t.invitation.proprietaire };
    case "deja_membre":
      return { message: t.invitation.dejaMembre };
    default:
      return { message: t.invitation.invalide };
  }
}
