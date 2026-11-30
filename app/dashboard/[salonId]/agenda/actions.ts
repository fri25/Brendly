"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import type { EtatAction } from "@/lib/etat-action";
import { estUuid, exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import { erreursParChamp, schemaDeplacementManuel, schemaRdvManuel, texte } from "@/lib/validation";

type Statut = "en_attente" | "confirme" | "annule" | "termine" | "absent";

/** Statut cible → statuts de départ autorisés. */
const TRANSITIONS: Record<Exclude<Statut, "en_attente">, Statut[]> = {
  confirme: ["en_attente", "termine", "absent"],
  termine: ["confirme"],
  absent: ["confirme"],
  annule: ["en_attente", "confirme"],
};

const CHEVAUCHEMENT = "23P01";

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
  } else {
    if (!d.nom) return { erreurs: { nom: t.agenda.nomRequisNouveau } };
    const { data: nouveau, error } = await supabase
      .from("clients")
      .insert({ salon_id: salon.id, nom: d.nom, telephone: d.telephone })
      .select("id")
      .single();
    if (error || !nouveau) return { message: t.commun.erreur };
    clientId = nouveau.id as string;
  }

  const debut = fromZonedTime(`${d.date}T${d.heure}:00`, salon.fuseau_horaire);
  const fin = new Date(debut.getTime() + (service.duree_min as number) * 60_000);

  const { error } = await supabase.from("rendez_vous").insert({
    salon_id: salon.id,
    client_id: clientId,
    coiffeur_id: coiffeur.id,
    service_id: service.id,
    debut: debut.toISOString(),
    fin: fin.toISOString(),
    statut: "confirme",
    origine: "salon",
  });
  if (error) {
    return error.code === CHEVAUCHEMENT ? { erreurs: { heure: t.agenda.chevauchement } } : { message: t.commun.erreur };
  }

  redirect(`/dashboard/${salon.id}/agenda?date=${d.date}`);
}

export async function changerStatut(
  salonId: string,
  rdvId: string,
  cible: keyof typeof TRANSITIONS,
): Promise<EtatAction> {
  const { salon, supabase } = await exigerSalon(salonId);
  if (!estUuid(rdvId) || !(cible in TRANSITIONS)) return { message: t.commun.introuvable };

  const { data, error } = await supabase
    .from("rendez_vous")
    .update({ statut: cible })
    .eq("id", rdvId)
    .eq("salon_id", salon.id)
    .in("statut", TRANSITIONS[cible])
    .select("id")
    .maybeSingle();
  if (error) return { message: error.code === CHEVAUCHEMENT ? t.agenda.chevauchement : t.commun.erreur };
  if (!data) return { message: t.commun.introuvable };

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

  redirect(`/dashboard/${salon.id}/agenda?date=${formatInTimeZone(debut, salon.fuseau_horaire, "yyyy-MM-dd")}`);
}
