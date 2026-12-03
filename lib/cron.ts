import "server-only";

/**
 * Tâches planifiées (route /api/cron/rappels, à appeler toutes les 15 minutes).
 * Idempotentes : relancer la tâche n'envoie jamais deux fois le même SMS.
 */
import { timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { notifierRdv, relancerEchecs, type ResultatNotification } from "@/lib/notifications";
import type { FournisseurSms } from "@/lib/sms";

const HEURE = 3600_000;
/** Délai entre la fin d'un rendez-vous terminé et la demande d'avis. */
export const DELAI_AVIS_H = 1;
/** Au-delà, on ne demande plus d'avis (rendez-vous trop ancien). */
export const FENETRE_AVIS_H = 48;
export const CONSERVATION_TENTATIVES_J = 7;
const LOT = 200;

/** Autorise l'appel si l'en-tête vaut « Bearer CRON_SECRET » (format de Vercel Cron). */
export function autoriserCron(entete: string | null, secret = process.env.CRON_SECRET): boolean {
  if (!secret || !entete) return false;
  const attendu = Buffer.from(`Bearer ${secret}`);
  const recu = Buffer.from(entete);
  return attendu.length === recu.length && timingSafeEqual(attendu, recu);
}

type Bilan = Record<ResultatNotification, number>;
const bilanVide = (): Bilan => ({ envoye: 0, ignore: 0, echec: 0, deja_fait: 0, introuvable: 0 });

/** Identifiants de rendez-vous qui ont déjà une notification de ce type pour le client. */
async function dejaNotifies(admin: SupabaseClient, ids: string[], type: string): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const { data } = await admin
    .from("notifications")
    .select("rendez_vous_id")
    .eq("type", type)
    .eq("destinataire", "client")
    .in("rendez_vous_id", ids);
  return new Set((data ?? []).map((n) => n.rendez_vous_id as string));
}

/**
 * Rappels : rendez-vous CONFIRMÉS qui commencent dans le délai de rappel du
 * salon (24 h par défaut). Un rendez-vous pris alors que la fenêtre était déjà
 * ouverte (ex. réservé 3 h avant) n'a pas de rappel : la confirmation suffit.
 */
export async function envoyerRappels(admin: SupabaseClient, maintenant: Date, fournisseur?: FournisseurSms): Promise<Bilan> {
  const { data } = await admin
    .from("rendez_vous")
    .select("id, debut, created_at, salons!inner(delai_rappel_h)")
    .eq("statut", "confirme")
    .gt("debut", maintenant.toISOString())
    .lte("debut", new Date(maintenant.getTime() + 72 * HEURE).toISOString())
    .order("debut")
    .limit(LOT);

  const candidats = (data ?? []).filter((r) => {
    const delai = (r.salons as unknown as { delai_rappel_h: number }).delai_rappel_h * HEURE;
    const debut = new Date(r.debut).getTime();
    return debut - maintenant.getTime() <= delai && new Date(r.created_at).getTime() <= debut - delai;
  });

  const faits = await dejaNotifies(admin, candidats.map((r) => r.id), "rappel");
  const bilan = bilanVide();
  for (const r of candidats.filter((c) => !faits.has(c.id))) {
    bilan[await notifierRdv(admin, r.id, "client", "rappel", fournisseur)]++;
  }
  return bilan;
}

/** Demandes d'avis : rendez-vous terminés depuis au moins 1 h (et au plus 48 h). */
export async function envoyerDemandesAvis(admin: SupabaseClient, maintenant: Date, fournisseur?: FournisseurSms): Promise<Bilan> {
  const { data } = await admin
    .from("rendez_vous")
    .select("id")
    .eq("statut", "termine")
    .lte("fin", new Date(maintenant.getTime() - DELAI_AVIS_H * HEURE).toISOString())
    .gte("fin", new Date(maintenant.getTime() - FENETRE_AVIS_H * HEURE).toISOString())
    .limit(LOT);

  const ids = (data ?? []).map((r) => r.id as string);
  const faits = await dejaNotifies(admin, ids, "avis");
  const bilan = bilanVide();
  for (const id of ids.filter((i) => !faits.has(i))) {
    bilan[await notifierRdv(admin, id, "client", "avis", fournisseur)]++;
  }
  return bilan;
}

export async function executerTachesPlanifiees(admin: SupabaseClient, maintenant = new Date(), fournisseur?: FournisseurSms) {
  const rappels = await envoyerRappels(admin, maintenant, fournisseur);
  const avis = await envoyerDemandesAvis(admin, maintenant, fournisseur);
  const relances = await relancerEchecs(admin, maintenant, fournisseur);

  const { count: purges } = await admin
    .from("tentatives_reservation")
    .delete({ count: "exact" })
    .lt("created_at", new Date(maintenant.getTime() - CONSERVATION_TENTATIVES_J * 24 * HEURE).toISOString());

  await admin
    .from("demandes_mot_de_passe")
    .delete()
    .lt("created_at", new Date(maintenant.getTime() - CONSERVATION_TENTATIVES_J * 24 * HEURE).toISOString());

  return { rappels, avis, relances, tentativesPurgees: purges ?? 0 };
}
