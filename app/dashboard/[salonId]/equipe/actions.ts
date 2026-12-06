"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { fromZonedTime } from "date-fns-tz";
import { invaliderVitrine } from "@/lib/invalidation";
import { reussite, type EtatAction } from "@/lib/etat-action";
import { synchroniserCoiffeursServices } from "@/lib/liaisons";
import { BUCKET_PHOTOS, estCheminPhotoValide } from "@/lib/photos";
import { estUuid, exigerAccesSalon, exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import {
  caseCochee,
  erreursParChamp,
  json,
  liste,
  schemaCoiffeur,
  schemaIndisponibilite,
  schemaPlages,
  texte,
} from "@/lib/validation";

/**
 * Indisponibilités : le propriétaire gère toute son équipe, un coiffeur relié
 * uniquement sa propre fiche (cahier §3). Renvoie le contexte, ou null si refusé.
 */
async function accesIndisponibilites(salonId: string, coiffeurId: string) {
  const acces = await exigerAccesSalon(salonId);
  if (acces.role === "coiffeur") return acces.coiffeurId === coiffeurId ? acces : null;
  return (await coiffeurDuSalon(acces.supabase, acces.salon.id, coiffeurId)) ? acces : null;
}

/** Vérifie que le coiffeur appartient au salon ; renvoie sa ligne ou null. */
async function coiffeurDuSalon(
  supabase: Awaited<ReturnType<typeof exigerSalon>>["supabase"],
  salonId: string,
  coiffeurId: string,
) {
  if (!estUuid(coiffeurId)) return null;
  const { data } = await supabase
    .from("coiffeurs")
    .select("id, photo_url")
    .eq("id", coiffeurId)
    .eq("salon_id", salonId)
    .maybeSingle();
  return data as { id: string; photo_url: string | null } | null;
}

// -----------------------------------------------------------------------------
// Fiche coiffeur
// -----------------------------------------------------------------------------

export async function enregistrerCoiffeur(
  salonId: string,
  coiffeurId: string | null,
  _: EtatAction,
  formData: FormData,
): Promise<EtatAction> {
  const { salon, supabase } = await exigerSalon(salonId);

  const res = schemaCoiffeur.safeParse({
    nom: texte(formData, "nom"),
    specialites: texte(formData, "specialites"),
    photo: texte(formData, "photo"),
    actif: caseCochee(formData, "actif"),
    services: liste(formData, "services"),
  });
  if (!res.success) return { erreurs: erreursParChamp(res.error) };

  const { photo } = res.data;
  if (photo && !estCheminPhotoValide(photo, salon.id, "coiffeurs")) {
    return { erreurs: { photo: t.validation.photoInvalide } };
  }

  const { data: servicesSalon } = await supabase.from("services").select("id").eq("salon_id", salon.id);
  const idsSalon = new Set((servicesSalon ?? []).map((s) => s.id as string));
  if (res.data.services.some((id) => !idsSalon.has(id))) return { message: t.validation.serviceInconnu };

  const ligne = {
    nom: res.data.nom,
    specialites: res.data.specialites,
    photo_url: photo,
    actif: res.data.actif,
  };

  let id = coiffeurId;
  let anciennePhoto: string | null = null;
  if (id) {
    const existant = await coiffeurDuSalon(supabase, salon.id, id);
    if (!existant) return { message: t.commun.introuvable };
    anciennePhoto = existant.photo_url;
    const { error } = await supabase.from("coiffeurs").update(ligne).eq("id", id).eq("salon_id", salon.id);
    if (error) return { message: t.commun.erreur };
  } else {
    const { data, error } = await supabase
      .from("coiffeurs")
      .insert({ ...ligne, salon_id: salon.id })
      .select("id")
      .single();
    if (error || !data) return { message: t.commun.erreur };
    id = data.id as string;

    // Nouveau coiffeur : mêmes horaires que le salon si demandé (modifiables ensuite sur sa fiche).
    if (caseCochee(formData, "horairesSalon")) {
      const { data: plages } = await supabase
        .from("horaires_salon")
        .select("jour_semaine, heure_debut, heure_fin")
        .eq("salon_id", salon.id);
      if (plages?.length) {
        await supabase.rpc("remplacer_horaires_coiffeur", {
          p_coiffeur_id: id,
          p_plages: plages.map((p) => ({ jour: p.jour_semaine, debut: p.heure_debut, fin: p.heure_fin })),
        });
      }
    }
  }

  const { error: eLiaisons } = await synchroniserCoiffeursServices(supabase, salon.id, "coiffeur", id, res.data.services);
  if (eLiaisons) return { message: t.commun.erreur };

  // Photo remplacée ou retirée : on supprime l'ancien fichier (au mieux).
  if (anciennePhoto && anciennePhoto !== photo) {
    await supabase.storage.from(BUCKET_PHOTOS).remove([anciennePhoto]);
  }

  invaliderVitrine(salon.id);
  if (coiffeurId) {
    refresh();
    return reussite(t.commun.enregistre);
  }
  // Après création : on ouvre la fiche pour saisir les horaires.
  redirect(`/dashboard/${salon.id}/equipe/${id}`);
}

export async function supprimerCoiffeur(salonId: string, coiffeurId: string): Promise<EtatAction> {
  const { salon, supabase } = await exigerSalon(salonId);
  const coiffeur = await coiffeurDuSalon(supabase, salon.id, coiffeurId);
  if (!coiffeur) return { message: t.commun.introuvable };

  const { count } = await supabase
    .from("rendez_vous")
    .select("id", { count: "exact", head: true })
    .eq("salon_id", salon.id)
    .eq("coiffeur_id", coiffeurId);
  if ((count ?? 0) > 0) return { message: t.equipe.suppressionImpossible };

  const { error } = await supabase.from("coiffeurs").delete().eq("id", coiffeurId).eq("salon_id", salon.id);
  if (error) return { message: error.code === "23503" ? t.equipe.suppressionImpossible : t.commun.erreur };

  if (coiffeur.photo_url) await supabase.storage.from(BUCKET_PHOTOS).remove([coiffeur.photo_url]);
  invaliderVitrine(salon.id);
  redirect(`/dashboard/${salon.id}/equipe`);
}

// -----------------------------------------------------------------------------
// Horaires hebdomadaires
// -----------------------------------------------------------------------------

export async function enregistrerHorairesCoiffeur(
  salonId: string,
  coiffeurId: string,
  _: EtatAction,
  formData: FormData,
): Promise<EtatAction> {
  const { salon, supabase } = await exigerSalon(salonId);
  if (!(await coiffeurDuSalon(supabase, salon.id, coiffeurId))) return { message: t.commun.introuvable };

  const res = schemaPlages.safeParse(json(formData, "plages", []));
  if (!res.success) return { message: res.error.issues[0]?.message ?? t.commun.erreur };

  const { error } = await supabase.rpc("remplacer_horaires_coiffeur", {
    p_coiffeur_id: coiffeurId,
    p_plages: res.data,
  });
  if (error) {
    return { message: error.code === "23P01" ? t.validation.plagesChevauchent : t.commun.erreur };
  }

  refresh();
  return reussite(t.horaires.enregistre);
}

// -----------------------------------------------------------------------------
// Indisponibilités (saisies dans le fuseau du salon, stockées en UTC)
// -----------------------------------------------------------------------------

export async function ajouterIndisponibilite(
  salonId: string,
  coiffeurId: string,
  _: EtatAction,
  formData: FormData,
): Promise<EtatAction> {
  const acces = await accesIndisponibilites(salonId, coiffeurId);
  if (!acces) return { message: t.commun.introuvable };
  const { salon, supabase } = acces;

  const res = schemaIndisponibilite.safeParse({
    dateDebut: texte(formData, "dateDebut"),
    heureDebut: texte(formData, "heureDebut"),
    dateFin: texte(formData, "dateFin"),
    heureFin: texte(formData, "heureFin"),
    motif: texte(formData, "motif"),
  });
  if (!res.success) return { erreurs: erreursParChamp(res.error) };

  const d = res.data;
  const debut = fromZonedTime(`${d.dateDebut}T${d.heureDebut}:00`, salon.fuseau_horaire);
  const fin = fromZonedTime(`${d.dateFin}T${d.heureFin}:00`, salon.fuseau_horaire);

  const { error } = await supabase.from("indisponibilites").insert({
    coiffeur_id: coiffeurId,
    debut: debut.toISOString(),
    fin: fin.toISOString(),
    motif: d.motif,
  });
  if (error) return { message: t.commun.erreur };

  refresh();
  return reussite(t.commun.enregistre);
}

export async function supprimerIndisponibilite(
  salonId: string,
  coiffeurId: string,
  indisponibiliteId: string,
): Promise<EtatAction> {
  if (!estUuid(indisponibiliteId)) return { message: t.commun.introuvable };
  const acces = await accesIndisponibilites(salonId, coiffeurId);
  if (!acces) return { message: t.commun.introuvable };
  const { supabase } = acces;

  const { error } = await supabase
    .from("indisponibilites")
    .delete()
    .eq("id", indisponibiliteId)
    .eq("coiffeur_id", coiffeurId);
  if (error) return { message: t.commun.erreur };

  refresh();
  return {};
}

// -----------------------------------------------------------------------------
// Accès des coiffeurs à Brendly (F1.5) : lien d'invitation à usage unique
// -----------------------------------------------------------------------------

/** Crée (ou remplace) le lien d'invitation d'un coiffeur pas encore relié à un compte. */
export async function creerInvitation(salonId: string, coiffeurId: string): Promise<EtatAction> {
  const { salon, supabase } = await exigerSalon(salonId);
  if (!estUuid(coiffeurId)) return { message: t.commun.introuvable };

  const { data: fiche } = await supabase
    .from("coiffeurs")
    .select("profile_id")
    .eq("id", coiffeurId)
    .eq("salon_id", salon.id)
    .maybeSingle<{ profile_id: string | null }>();
  if (!fiche) return { message: t.commun.introuvable };
  if (fiche.profile_id) return { message: t.acces.dejaRelie };

  // Un nouveau lien invalide l'ancien (une seule invitation par fiche).
  const { error: eSuppr } = await supabase
    .from("invitations_coiffeurs")
    .delete()
    .eq("salon_id", salon.id)
    .eq("coiffeur_id", coiffeurId);
  if (eSuppr) return { message: t.commun.erreur };
  const { error } = await supabase.from("invitations_coiffeurs").insert({ salon_id: salon.id, coiffeur_id: coiffeurId });
  if (error) return { message: t.commun.erreur };

  refresh();
  return {};
}

export async function revoquerInvitation(salonId: string, coiffeurId: string): Promise<EtatAction> {
  const { salon, supabase } = await exigerSalon(salonId);
  if (!estUuid(coiffeurId)) return { message: t.commun.introuvable };
  const { error } = await supabase
    .from("invitations_coiffeurs")
    .delete()
    .eq("salon_id", salon.id)
    .eq("coiffeur_id", coiffeurId);
  if (error) return { message: t.commun.erreur };
  refresh();
  return {};
}

/** Détache le compte de la fiche : l'accès est coupé immédiatement, l'historique reste. */
export async function retirerAcces(salonId: string, coiffeurId: string): Promise<EtatAction> {
  const { salon, supabase } = await exigerSalon(salonId);
  if (!estUuid(coiffeurId)) return { message: t.commun.introuvable };
  const { data, error } = await supabase
    .from("coiffeurs")
    .update({ profile_id: null })
    .eq("id", coiffeurId)
    .eq("salon_id", salon.id)
    .select("id")
    .maybeSingle();
  if (error) return { message: t.commun.erreur };
  if (!data) return { message: t.commun.introuvable };
  refresh();
  return {};
}

