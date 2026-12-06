import "server-only";

/**
 * Notifications (SMS et email) liées à un rendez-vous (M7), avec journal (F7.5).
 *
 * Règles :
 *   - jamais de SMS à un client sans consentement (cahier §6) → statut « ignore »
 *   - SMS au salon seulement si activé et si le salon a un numéro
 *   - email en complément : au client s'il a donné son adresse, au salon à
 *     l'adresse du compte propriétaire ; rien si Gmail n'est pas configuré
 *   - un même message n'est envoyé qu'une fois par rendez-vous : la ligne du
 *     journal est créée AVANT l'envoi, et un index unique refuse le doublon
 *     (deux déclenchements simultanés ne produisent qu'un SMS)
 *   - un échec reste dans le journal et est retenté par le cron (3 essais)
 * Toujours appelé côté serveur avec le client admin (le journal n'a pas de
 * policy d'écriture).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { fournisseurEmail, type Email, type FournisseurEmail } from "@/lib/email";
import { formaterPrix } from "@/lib/format";
import { composerEmail, composerMessage, messageEcheance, type CleMessage } from "@/lib/messages";
import { fournisseurSms, sendSms, type FournisseurSms, type ResultatEnvoi } from "@/lib/sms";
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
  code_court: string;
  clients: { nom: string; telephone: string; email: string | null; consentement_sms: boolean } | null;
  services: { nom: string } | null;
  coiffeurs: { nom: string } | null;
  salons: { nom: string; slug: string; fuseau_horaire: string; telephone: string | null; notifier_salon_sms: boolean; proprietaire_id: string } | null;
};

export async function notifierRdv(
  admin: SupabaseClient,
  rdvId: string,
  destinataire: Destinataire,
  evenement: Evenement,
  fournisseur?: FournisseurSms,
  fournisseurMail: FournisseurEmail | null = fournisseurEmail(),
): Promise<ResultatNotification> {
  const modele = MODELES[`${destinataire}:${evenement}`];
  if (!modele) throw new Error(`Pas de message « ${evenement} » pour le ${destinataire}`);

  const { data: rdv } = await admin
    .from("rendez_vous")
    .select(
      "id, salon_id, debut, code_court, clients(nom, telephone, email, consentement_sms), services(nom), coiffeurs(nom), salons(nom, slug, fuseau_horaire, telephone, notifier_salon_sms, proprietaire_id)",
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

  // Lien court (lib/lien-court.ts) : le lien complet doublerait le prix du SMS.
  const page = evenement === "avis" ? "a" : "r";
  const contexte = {
    salon: salon.nom,
    fuseau: salon.fuseau_horaire,
    debut: rdv.debut,
    service: rdv.services?.nom ?? "",
    coiffeur: rdv.coiffeurs?.nom,
    client: rdv.clients.nom,
    lien: `${urlApp()}/${page}/${rdv.code_court}`,
  };

  // Les deux canaux sont indépendants : l'un peut échouer sans bloquer l'autre.
  const base = { salon_id: rdv.salon_id, rendez_vous_id: rdv.id, type: evenement, destinataire };
  let resultatEmail: ResultatNotification = "ignore";
  if (fournisseurMail) {
    const adresse = destinataire === "client" ? rdv.clients.email : await emailDuCompte(admin, salon.proprietaire_id);
    if (adresse) {
      resultatEmail = await creerEtEnvoyerEmail(
        admin,
        base,
        { destinataire: adresse, ...composerEmail(modele, contexte) },
        fournisseurMail,
      );
    }
  }
  const resultatSms = await creerEtEnvoyerSms(admin, base, numero, raison, composerMessage(modele, contexte), fournisseur);
  return resultatSms === "ignore" || resultatEmail === "envoye" ? resultatEmail : resultatSms;
}

async function emailDuCompte(admin: SupabaseClient, userId: string): Promise<string | null> {
  const { data } = await admin.auth.admin.getUserById(userId);
  return data.user?.email ?? null;
}

type BaseNotification = {
  salon_id: string;
  rendez_vous_id?: string;
  type: string;
  destinataire: Destinataire;
  cle?: string;
};

async function creerEtEnvoyerEmail(
  admin: SupabaseClient,
  base: BaseNotification,
  email: Email,
  fournisseur: FournisseurEmail,
): Promise<ResultatNotification> {
  const { data: ligne, error } = await admin
    .from("notifications")
    .insert({ ...base, canal: "email", email: email.destinataire, objet: email.objet, contenu: email.texte, statut: "en_attente" })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return "deja_fait";
    // Un problème côté email ne doit pas empêcher le SMS.
    console.error("Notification email :", error);
    return "echec";
  }
  return envoyer(admin, ligne.id as string, 0, () => fournisseur.envoyer(email));
}

async function creerEtEnvoyerSms(
  admin: SupabaseClient,
  base: BaseNotification,
  numero: string | null,
  raison: string | null,
  contenu: string,
  fournisseur?: FournisseurSms,
): Promise<ResultatNotification> {
  // Mode journal (aucun fournisseur SMS) : le message est gardé pour info, rien ne part.
  if (numero && !fournisseur && fournisseurSms().nom === "journal") {
    raison = "Aucun fournisseur SMS : message non envoyé";
    numero = null;
  }
  const { data: ligne, error } = await admin
    .from("notifications")
    .insert({
      ...base,
      canal: "sms",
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
  return envoyer(admin, ligne.id as string, 0, () => sendSms(numero, contenu, fournisseur));
}

async function envoyer(
  admin: SupabaseClient,
  notificationId: string,
  tentativesPrecedentes: number,
  expedier: () => Promise<ResultatEnvoi>,
): Promise<"envoye" | "echec"> {
  let r: ResultatEnvoi;
  try {
    r = await expedier();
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
  fournisseurMail: FournisseurEmail | null = fournisseurEmail(),
): Promise<ResultatNotification> {
  const { data: salon } = await admin
    .from("salons")
    .select("telephone, fuseau_horaire, proprietaire_id")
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

  const base = { salon_id: salonId, type: "echeance", destinataire: "salon" as const };
  const date = dateEcheance.toISOString();
  let resultatEmail: ResultatNotification = "ignore";
  if (fournisseurMail) {
    const adresse = await emailDuCompte(admin, salon.proprietaire_id);
    if (adresse) {
      resultatEmail = await creerEtEnvoyerEmail(
        admin,
        { ...base, cle: `echeance-email:${date}` },
        { destinataire: adresse, objet: "Votre abonnement Brendly se termine bientôt", texte: contenu },
        fournisseurMail,
      );
    }
  }
  const resultatSms = await creerEtEnvoyerSms(
    admin,
    { ...base, cle: `echeance:${date}` },
    numero,
    numero ? null : "Numéro du salon manquant ou invalide",
    contenu,
    fournisseur,
  );
  return resultatSms === "ignore" || resultatEmail === "envoye" ? resultatEmail : resultatSms;
}

/** Retente les SMS et emails en échec des dernières 24 h (3 essais au total). */
export async function relancerEchecs(
  admin: SupabaseClient,
  maintenant = new Date(),
  fournisseur?: FournisseurSms,
  fournisseurMail: FournisseurEmail | null = fournisseurEmail(),
): Promise<{ envoye: number; echec: number }> {
  const { data } = await admin
    .from("notifications")
    .select("id, canal, telephone, email, objet, contenu, tentatives")
    .in("canal", fournisseurMail ? ["sms", "email"] : ["sms"])
    .eq("statut", "echec")
    .lt("tentatives", TENTATIVES_MAX)
    .gte("created_at", new Date(maintenant.getTime() - 86400_000).toISOString())
    .limit(100);

  const bilan = { envoye: 0, echec: 0 };
  for (const n of data ?? []) {
    const texte = n.contenu ?? "";
    let expedier: (() => Promise<ResultatEnvoi>) | null = null;
    if (n.canal === "sms" && n.telephone) expedier = () => sendSms(n.telephone, texte, fournisseur);
    if (n.canal === "email" && n.email && fournisseurMail) {
      expedier = () => fournisseurMail.envoyer({ destinataire: n.email, objet: n.objet ?? "Brendly", texte });
    }
    if (expedier) bilan[await envoyer(admin, n.id, n.tentatives, expedier)]++;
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
