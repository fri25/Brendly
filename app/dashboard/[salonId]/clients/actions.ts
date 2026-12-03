"use server";

import { redirect } from "next/navigation";
import type { EtatAction } from "@/lib/etat-action";
import { invaliderVitrine } from "@/lib/invalidation";
import { estUuid, exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";

/**
 * Efface les données personnelles d'un client (cahier §6). Définitif.
 * La base revérifie la propriété du salon. Possible même pour un salon suspendu :
 * le droit du client ne dépend pas de l'abonnement du salon.
 */
export async function supprimerDonneesClient(salonId: string, clientId: string): Promise<EtatAction> {
  const { salon, supabase } = await exigerSalon(salonId);
  if (!estUuid(clientId)) return { message: t.commun.introuvable };

  const { data: client } = await supabase.from("clients").select("id").eq("id", clientId).eq("salon_id", salon.id).maybeSingle();
  if (!client) return { message: t.commun.introuvable };

  const { data: resultat, error } = await supabase.rpc("supprimer_donnees_client", { p_client_id: clientId });
  if (error) return { message: t.commun.erreur };
  if (resultat === "rdv_a_venir") return { message: t.clients.rdvAVenir };
  if (resultat !== "ok") return { message: t.commun.introuvable };

  // Le commentaire d'avis disparaît de la page publique.
  invaliderVitrine(salon.id);
  redirect(`/dashboard/${salon.id}/clients`);
}
