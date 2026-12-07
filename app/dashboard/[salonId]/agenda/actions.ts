"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import type { EtatAction } from "@/lib/etat-action";
import { notifierSansErreur, type Evenement } from "@/lib/notifications";
import { estUuid, exigerAccesSalon, exigerSalon } from "@/lib/salon";
import { creerClientAdmin } from "@/lib/supabase/admin";
import { t } from "@/lib/textes";
import { normaliserTelephone } from "@/lib/telephone";
import type { TypeWhatsApp } from "@/lib/whatsapp";
import { COLONNES_RDV_WHATSAPP, TYPES_WHATSAPP, texteWhatsAppRdv, type RdvWhatsApp } from "@/lib/whatsapp-rdv";
import { caseCochee, erreursParChamp, schemaDeplacementManuel, schemaRdvManuel, texte } from "@/lib/validation";

type Statut = "en_attente" | "confirme" | "annule" | "termine" | "absent";

/** Statut cible → statuts de départ autorisés. */
const TRANSITIONS: Record<Exclude<Statut, "en_attente">, Statut[]> = {
  confirme: ["en_attente", "termine", "absent"],
  termine: ["confirme"],
  absent: ["confirme"],
  annule: ["en_attente", "confirme"],
};

const CHEVAUCHEMENT = "23P01";

/** Seules transitions permises à un coiffeur relié (cf. trigger verifier_modif_rdv_coiffeur). */
const COIFFEUR_PEUT: Statut[] = ["termine", "absent"];

/**
 * SMS au client après une action du salon, envoyé après la réponse.
 * Appelé seulement une fois la propriété du rendez-vous vérifiée (exigerSalon + filtre salon_id).
 * Sans consentement du client, rien n'est envoyé (journalisé « ignore »).
 */
function prevenirClient(rdvId: string, evenement: Evenement) {
  after(() => notifierSansErreur(creerClientAdmin(), [[rdvId, "client", evenement]]));
}

/**
 * Rendez-vous saisi par le salon (client venu sur place ou au téléphone).
 * Pas de contrainte d'horaires ni de délais : le salon décide. Seul le
 * chevauchement pour un même coiffeur est interdit (contrainte en base).
 */
export async function creerRdvManuel(salonId: string, _: EtatAction, formData: FormData): Promise<EtatAction> {
  const { salon, supabase } = await exigerSalon(salonId);

  const res = schemaRdvManuel.safeParse({
    telephone: texte(formData, "telephone"),
    nom: texte(formData, "nom"),
    serviceId: texte(formData, "serviceId"),
    coiffeurId: texte(formData, "coiffeurId"),
    date: texte(formData, "date"),
    heure: texte(formData, "heure"),
  });
  if (!res.success) return { erreurs: erreursParChamp(res.error) };
  const d = res.data;
  const consentement = caseCochee(formData, "consentementSms");
  const maintenant = new Date().toISOString();

  const [{ data: service }, { data: coiffeur }] = await Promise.all([
    supabase.from("services").select("id, duree_min").eq("id", d.serviceId).eq("salon_id", salon.id).maybeSingle(),
    supabase.from("coiffeurs").select("id").eq("id", d.coiffeurId).eq("salon_id", salon.id).maybeSingle(),
  ]);
  if (!service) return { erreurs: { serviceId: t.validation.serviceInconnu } };
  if (!coiffeur) return { erreurs: { coiffeurId: t.validation.coiffeurInconnu } };

  // Fiche client : retrouvée par le numéro, sinon créée (le nom est alors requis).
  let clientId: string;
  const { data: existant } = await supabase
    .from("clients")
    .select("id")
    .eq("salon_id", salon.id)
    .eq("telephone", d.telephone)
    .maybeSingle();
  if (existant) {
    clientId = existant.id as string;
    // Le salon peut recueillir le consentement du client (jamais le retirer ici).
    if (consentement) {
      await supabase
        .from("clients")
        .update({ consentement_sms: true, consentement_sms_le: maintenant })
        .eq("id", clientId)
        .eq("salon_id", salon.id)
        .eq("consentement_sms", false);
    }
  } else {
    if (!d.nom) return { erreurs: { nom: t.agenda.nomRequisNouveau } };
    const { data: nouveau, error } = await supabase
      .from("clients")
      .insert({
        salon_id: salon.id,
        nom: d.nom,
        telephone: d.telephone,
        consentement_sms: consentement,
        consentement_sms_le: consentement ? maintenant : null,
      })
      .select("id")
      .single();
    if (error || !nouveau) return { message: t.commun.erreur };
    clientId = nouveau.id as string;
  }

  const debut = fromZonedTime(`${d.date}T${d.heure}:00`, salon.fuseau_horaire);
  const fin = new Date(debut.getTime() + (service.duree_min as number) * 60_000);

  const { data: rdv, error } = await supabase
    .from("rendez_vous")
    .insert({
      salon_id: salon.id,
      client_id: clientId,
      coiffeur_id: coiffeur.id,
      service_id: service.id,
      debut: debut.toISOString(),
      fin: fin.toISOString(),
      statut: "confirme",
      origine: "salon",
    })
    .select("id")
    .single();
  if (error || !rdv) {
    return error?.code === CHEVAUCHEMENT ? { erreurs: { heure: t.agenda.chevauchement } } : { message: t.commun.erreur };
  }

  prevenirClient(rdv.id as string, "confirmation");
  redirect(`/dashboard/${salon.id}/agenda?date=${d.date}`);
}

export async function changerStatut(
  salonId: string,
  rdvId: string,
  cible: keyof typeof TRANSITIONS,
): Promise<EtatAction> {
  const { salon, supabase, role, coiffeurId } = await exigerAccesSalon(salonId);
  if (!estUuid(rdvId) || !(cible in TRANSITIONS)) return { message: t.commun.introuvable };
  // Un coiffeur relié ne fait que clore SES rendez-vous (F1.5 ; la base l'impose aussi).
  if (role === "coiffeur" && !COIFFEUR_PEUT.includes(cible)) return { message: t.commun.introuvable };

  let lecture = supabase.from("rendez_vous").select("statut, debut").eq("id", rdvId).eq("salon_id", salon.id);
  if (coiffeurId) lecture = lecture.eq("coiffeur_id", coiffeurId);
  const { data: actuel } = await lecture.maybeSingle<{ statut: Statut; debut: string }>();
  if (!actuel || !TRANSITIONS[cible].includes(actuel.statut)) return { message: t.commun.introuvable };
  // « Terminé » ou « Absent » n'ont de sens qu'une fois l'heure du rendez-vous arrivée.
  if ((cible === "termine" || cible === "absent") && new Date(actuel.debut) > new Date()) {
    return { message: t.agenda.pasEncoreCommence };
  }

  // Mise à jour conditionnée au statut lu : deux clics concurrents ne passent pas.
  let maj = supabase
    .from("rendez_vous")
    .update({ statut: cible })
    .eq("id", rdvId)
    .eq("salon_id", salon.id)
    .eq("statut", actuel.statut);
  if (coiffeurId) maj = maj.eq("coiffeur_id", coiffeurId);
  const { data, error } = await maj.select("id").maybeSingle();
  if (error) return { message: error.code === CHEVAUCHEMENT ? t.agenda.chevauchement : t.commun.erreur };
  if (!data) return { message: t.commun.introuvable };

  // Demande en ligne validée, ou annulation par le salon : le client est prévenu.
  // (« terminé » déclenche la demande d'avis via le cron, 1 h après la fin.)
  if (cible === "confirme" && actuel.statut === "en_attente") prevenirClient(rdvId, "confirmation");
  if (cible === "annule") prevenirClient(rdvId, "annulation");

  refresh();
  return {};
}

export async function deplacerRdvSalon(
  salonId: string,
  rdvId: string,
  _: EtatAction,
  formData: FormData,
): Promise<EtatAction> {
  const { salon, supabase } = await exigerSalon(salonId);
  if (!estUuid(rdvId)) return { message: t.commun.introuvable };

  const res = schemaDeplacementManuel.safeParse({
    coiffeurId: texte(formData, "coiffeurId"),
    date: texte(formData, "date"),
    heure: texte(formData, "heure"),
  });
  if (!res.success) return { erreurs: erreursParChamp(res.error) };

  const [{ data: rdv }, { data: coiffeur }] = await Promise.all([
    supabase
      .from("rendez_vous")
      .select("debut, fin")
      .eq("id", rdvId)
      .eq("salon_id", salon.id)
      .in("statut", ["en_attente", "confirme"])
      .maybeSingle(),
    supabase.from("coiffeurs").select("id").eq("id", res.data.coiffeurId).eq("salon_id", salon.id).maybeSingle(),
  ]);
  if (!rdv) return { message: t.commun.introuvable };
  if (!coiffeur) return { erreurs: { coiffeurId: t.validation.coiffeurInconnu } };

  const duree = new Date(rdv.fin).getTime() - new Date(rdv.debut).getTime();
  const debut = fromZonedTime(`${res.data.date}T${res.data.heure}:00`, salon.fuseau_horaire);

  const { error } = await supabase
    .from("rendez_vous")
    .update({
      coiffeur_id: coiffeur.id,
      debut: debut.toISOString(),
      fin: new Date(debut.getTime() + duree).toISOString(),
    })
    .eq("id", rdvId)
    .eq("salon_id", salon.id);
  if (error) {
    return error.code === CHEVAUCHEMENT ? { erreurs: { heure: t.agenda.chevauchement } } : { message: t.commun.erreur };
  }

  prevenirClient(rdvId, "deplacement");
  redirect(`/dashboard/${salon.id}/agenda?date=${formatInTimeZone(debut, salon.fuseau_horaire, "yyyy-MM-dd")}`);
}

/**
 * Note dans le journal qu'un message WhatsApp a été ouvert par le salon
 * (canal « whatsapp_manuel ») : badge « Rappel envoyé », encart « À rappeler ».
 * Réservé au propriétaire (seul à lire le journal). Le texte est recomposé ici :
 * rien de ce que le navigateur envoie n'est enregistré tel quel.
 */
export async function noterWhatsApp(salonId: string, rdvId: string, type: TypeWhatsApp): Promise<void> {
  const { salon, supabase } = await exigerSalon(salonId);
  if (!estUuid(rdvId) || !TYPES_WHATSAPP.includes(type)) return;

  const [{ data: rdv }, { data: infos }] = await Promise.all([
    supabase.from("rendez_vous").select(COLONNES_RDV_WHATSAPP).eq("id", rdvId).eq("salon_id", salon.id).maybeSingle<RdvWhatsApp>(),
    supabase.from("salons").select("adresse, ville").eq("id", salon.id).single<{ adresse: string | null; ville: string | null }>(),
  ]);
  if (!rdv) return;

  const maintenant = new Date().toISOString();
  const ligne = {
    salon_id: salon.id,
    rendez_vous_id: rdv.id,
    canal: "whatsapp_manuel",
    type,
    destinataire: "client",
    telephone: normaliserTelephone(rdv.clients?.telephone ?? ""),
    contenu: texteWhatsAppRdv(rdv, { ...salon, adresse: infos?.adresse ?? null, ville: infos?.ville ?? null }, type),
    statut: "envoye",
    envoye_le: maintenant,
  };
  // Journal sans policy d'écriture : client admin, après vérification de la propriété ci-dessus.
  const admin = creerClientAdmin();
  const { error } = await admin.from("notifications").insert(ligne);
  if (error?.code === "23505") {
    // Déjà ouvert une fois (index unique par rendez-vous, type et canal) : on note la dernière ouverture.
    await admin
      .from("notifications")
      .update({ contenu: ligne.contenu, envoye_le: maintenant, created_at: maintenant })
      .eq("rendez_vous_id", rdv.id)
      .eq("salon_id", salon.id)
      .eq("canal", "whatsapp_manuel")
      .eq("type", type);
  } else if (error) {
    console.error("Journal WhatsApp :", error);
  }
  refresh();
}
