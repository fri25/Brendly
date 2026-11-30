import "server-only";

/**
 * Notifications SMS liées à un rendez-vous (M7), avec journal (F7.5).
 *
 * Règles :
 *   - jamais de SMS à un client sans consentement (cahier §6) → statut « ignore »
 *   - SMS au salon seulement si activé et si le salon a un numéro
 *   - un même message n'est envoyé qu'une fois par rendez-vous : la ligne du
 *     journal est créée AVANT l'envoi, et un index unique refuse le doublon
 *     (deux déclenchements simultanés ne produisent qu'un SMS)
 *   - un échec reste dans le journal et est retenté par le cron (3 essais)
 * Toujours appelé côté serveur avec le client admin (le journal n'a pas de
 * policy d'écriture).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { formaterPrix } from "@/lib/format";
import { composerMessage, messageEcheance, type CleMessage } from "@/lib/messages";
import { sendSms, type FournisseurSms, type ResultatEnvoi } from "@/lib/sms";
import { normaliserTelephone } from "@/lib/telephone";

export type Evenement =
  | "demande"
  | "confirmation"
  | "rappel"
  | "annulation"
  | "deplacement"
  | "avis"
  | "nouvelle_reservation";
export type Destinataire = "client" | "salon";
export type ResultatNotification = "envoye" | "ignore" | "echec" | "deja_fait" | "introuvable";

const MODELES: Partial<Record<`${Destinataire}:${Evenement}`, CleMessage>> = {
  "client:demande": "demande",
  "client:confirmation": "confirmation",
  "client:rappel": "rappel",
  "client:annulation": "annulation_client",
  "client:deplacement": "deplacement_client",
  "client:avis": "avis",
  "salon:nouvelle_reservation": "nouvelle_reservation_salon",
  "salon:annulation": "annulation_salon",
  "salon:deplacement": "deplacement_salon",
};

export const TENTATIVES_MAX = 3;

export function urlApp(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
}

type RdvNotification = {
  id: string;
  salon_id: string;
  debut: string;
  token_public: string;
  clients: { nom: string; telephone: string; consentement_sms: boolean } | null;
  services: { nom: string } | null;
  coiffeurs: { nom: string } | null;
  salons: { nom: string; slug: string; fuseau_horaire: string; telephone: string | null; notifier_salon_sms: boolean } | null;
};

export async function notifierRdv(
  admin: SupabaseClient,
  rdvId: string,
  destinataire: Destinataire,
  evenement: Evenement,
  fournisseur?: FournisseurSms,
): Promise<ResultatNotification> {
  const modele = MODELES[`${destinataire}:${evenement}`];
  if (!modele) throw new Error(`Pas de message « ${evenement} » pour le ${destinataire}`);

  const { data: rdv } = await admin
    .from("rendez_vous")
    .select(
      "id, salon_id, debut, token_public, clients(nom, telephone, consentement_sms), services(nom), coiffeurs(nom), salons(nom, slug, fuseau_horaire, telephone, notifier_salon_sms)",
    )
    .eq("id", rdvId)
    .maybeSingle<RdvNotification>();
  if (!rdv?.salons || !rdv.clients) return "introuvable";
  const salon = rdv.salons;

  // Destinataire et éventuelle raison de ne pas envoyer.
  let numero: string | null = null;
  let raison: string | null = null;
  if (destinataire === "client") {
    if (rdv.clients.consentement_sms) numero = rdv.clients.telephone;
    else raison = "Pas de consentement SMS du client";
  } else if (!salon.notifier_salon_sms) {
    raison = "SMS au salon désactivés";
  } else {
    numero = salon.telephone ? normaliserTelephone(salon.telephone) : null;
    if (!numero) raison = "Numéro du salon manquant ou invalide";
  }

  const page = evenement === "avis" ? "avis" : "rdv";
  const contenu = composerMessage(modele, {
    salon: salon.nom,
    fuseau: salon.fuseau_horaire,
    debut: rdv.debut,
    service: rdv.services?.nom ?? "",
    coiffeur: rdv.coiffeurs?.nom,
    client: rdv.clients.nom,
    lien: `${urlApp()}/${salon.slug}/${page}/${rdv.token_public}`,
  });

  const { data: ligne, error } = await admin
    .from("notifications")
    .insert({
      salon_id: rdv.salon_id,
      rendez_vous_id: rdv.id,
      canal: "sms",
      type: evenement,
      destinataire,
      telephone: numero,
      contenu,
      statut: numero ? "en_attente" : "ignore",
      erreur: raison,
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return "deja_fait";
    throw error;
  }
  if (!numero) return "ignore";

  return envoyer(admin, ligne.id as string, numero, contenu, 0, fournisseur);
}

async function envoyer(
  admin: SupabaseClient,
  notificationId: string,
  numero: string,
  contenu: string,
  tentativesPrecedentes: number,
  fournisseur?: FournisseurSms,
): Promise<"envoye" | "echec"> {
  let r: ResultatEnvoi;
  try {
    r = await sendSms(numero, contenu, fournisseur);
  } catch (e) {
    r = { ok: false, erreur: e instanceof Error ? e.message : String(e) };
  }

  await admin
    .from("notifications")
    .update({
      statut: r.ok ? "envoye" : "echec",
      envoye_le: r.ok ? new Date().toISOString() : null,
      tentatives: tentativesPrecedentes + 1,
      fournisseur_id: r.ok ? r.id : null,
      erreur: r.ok ? null : r.erreur.slice(0, 500),
    })
    .eq("id", notificationId);
  return r.ok ? "envoye" : "echec";
}

/**
 * Rappel d'échéance d'abonnement au salon (F9.4). Une seule fois par échéance
 * (clé « echeance:<date> »). Envoyé même si les SMS de réservation au salon
 * sont désactivés : c'est un message de service.
 */
export async function notifierEcheance(
  admin: SupabaseClient,
  salonId: string,
  dateEcheance: Date,
  essai: boolean,
  prix: number,
  devise: string,
  fournisseur?: FournisseurSms,
): Promise<ResultatNotification> {
  const { data: salon } = await admin
    .from("salons")
    .select("telephone, fuseau_horaire")
    .eq("id", salonId)
    .maybeSingle();
  if (!salon) return "introuvable";

  const numero = salon.telephone ? normaliserTelephone(salon.telephone) : null;
  const contenu = messageEcheance({
    essai,
    echeance: dateEcheance,
    fuseau: salon.fuseau_horaire,
    prix: formaterPrix(prix, devise),
    lien: `${urlApp()}/dashboard/${salonId}/abonnement`,
  });

  const { data: ligne, error } = await admin
    .from("notifications")
    .insert({
      salon_id: salonId,
      canal: "sms",
      type: "echeance",
      destinataire: "salon",
      cle: `echeance:${dateEcheance.toISOString()}`,
      telephone: numero,
      contenu,
      statut: numero ? "en_attente" : "ignore",
      erreur: numero ? null : "Numéro du salon manquant ou invalide",
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return "deja_fait";
    throw error;
  }
  if (!numero) return "ignore";
  return envoyer(admin, ligne.id as string, numero, contenu, 0, fournisseur);
}

/** Retente les SMS en échec des dernières 24 h (3 essais au total). */
export async function relancerEchecs(
  admin: SupabaseClient,
  maintenant = new Date(),
  fournisseur?: FournisseurSms,
): Promise<{ envoye: number; echec: number }> {
  const { data } = await admin
    .from("notifications")
    .select("id, telephone, contenu, tentatives")
    .eq("canal", "sms")
    .eq("statut", "echec")
    .lt("tentatives", TENTATIVES_MAX)
    .gte("created_at", new Date(maintenant.getTime() - 86400_000).toISOString())
    .not("telephone", "is", null)
    .limit(100);

  const bilan = { envoye: 0, echec: 0 };
  for (const n of data ?? []) {
    bilan[await envoyer(admin, n.id, n.telephone, n.contenu ?? "", n.tentatives, fournisseur)]++;
  }
  return bilan;
}

/**
 * Pour les déclenchements après une action (réservation, annulation…) :
 * une notification qui échoue ne doit jamais faire échouer l'action elle-même.
 */
export async function notifierSansErreur(
  admin: SupabaseClient,
  envois: [rdvId: string, destinataire: Destinataire, evenement: Evenement][],
): Promise<void> {
  for (const [rdvId, destinataire, evenement] of envois) {
    try {
      await notifierRdv(admin, rdvId, destinataire, evenement);
    } catch (e) {
      console.error(`Notification ${evenement} (${destinataire}) du rdv ${rdvId} :`, e);
    }
  }
}
