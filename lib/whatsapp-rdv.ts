import "server-only";

/**
 * Liens WhatsApp des rendez-vous (côté serveur) : message selon le statut,
 * lien de suivi court (/r/<code>) et trace des messages déjà ouverts.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { urlSite } from "@/lib/site";
import { buildWhatsAppLink, messageWhatsApp, type TypeWhatsApp } from "@/lib/whatsapp";

export const COLONNES_RDV_WHATSAPP = "id, debut, statut, code_court, clients(nom, telephone), services(nom), coiffeurs(nom)";

export type RdvWhatsApp = {
  id: string;
  debut: string;
  statut: string;
  code_court: string;
  clients: { nom: string; telephone: string } | null;
  services: { nom: string } | null;
  coiffeurs: { nom: string } | null;
};

export type SalonWhatsApp = { nom: string; fuseau_horaire: string; adresse: string | null; ville: string | null };

export const TYPES_WHATSAPP: readonly TypeWhatsApp[] = ["demande", "confirmation", "rappel"];

export function texteWhatsAppRdv(rdv: RdvWhatsApp, salon: SalonWhatsApp, type: TypeWhatsApp, maintenant = new Date()): string {
  return messageWhatsApp(type, {
    client: rdv.clients?.nom ?? "",
    salon: salon.nom,
    service: rdv.services?.nom ?? "",
    coiffeur: rdv.coiffeurs?.nom,
    debut: rdv.debut,
    fuseau: salon.fuseau_horaire,
    lien: `${urlSite()}/r/${rdv.code_court}`,
    adresse: salon.adresse,
    ville: salon.ville,
    maintenant,
  });
}

/** Lien wa.me prêt à ouvrir ; null si le client n'a pas de numéro exploitable. */
export function lienWhatsAppRdv(rdv: RdvWhatsApp, salon: SalonWhatsApp, type: TypeWhatsApp, maintenant = new Date()): string | null {
  return buildWhatsAppLink(rdv.clients?.telephone, texteWhatsAppRdv(rdv, salon, type, maintenant));
}

/**
 * Messages déjà partis (ou ouverts sur WhatsApp) par rendez-vous :
 * rdvId → types (« confirmation », « rappel »…), tous canaux confondus.
 * Journal lisible par le seul propriétaire (RLS).
 */
export async function messagesFaits(supabase: SupabaseClient, rdvIds: string[]): Promise<Map<string, Set<string>>> {
  const faits = new Map<string, Set<string>>();
  if (rdvIds.length === 0) return faits;
  const { data } = await supabase
    .from("notifications")
    .select("rendez_vous_id, type")
    .in("rendez_vous_id", rdvIds)
    .in("type", TYPES_WHATSAPP as string[])
    .eq("statut", "envoye");
  for (const n of data ?? []) {
    const id = n.rendez_vous_id as string;
    if (!faits.has(id)) faits.set(id, new Set());
    faits.get(id)!.add(n.type as string);
  }
  return faits;
}
