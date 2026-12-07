"use server";

import { refresh } from "next/cache";
import {
  enregistrerPaiementAdmin,
  leverSuspension,
  modererAvis,
  offrirJours,
  refuserPaiement,
  suspendre,
  validerPaiement,
  type ResultatAdmin,
} from "@/lib/abonnement-serveur";
import { exigerSuperAdmin } from "@/lib/admin";
import { reussite, type EtatAction } from "@/lib/etat-action";
import { invaliderSitemap, invaliderTarifs, invaliderVitrine } from "@/lib/invalidation";
import { estUuid } from "@/lib/salon";
import { creerClientAdmin } from "@/lib/supabase/admin";
import { creerClientServeur } from "@/lib/supabase/server";
import { t } from "@/lib/textes";
import {
  erreursParChamp,
  MOYENS_MOBILE_MONEY,
  schemaJoursOfferts,
  schemaPaiementAdmin,
  schemaParametres,
  texte,
} from "@/lib/validation";

/**
 * Actions de l'espace super-admin. Chacune revérifie le rôle côté serveur
 * (exigerSuperAdmin) avant d'utiliser le client admin. Tout changement de statut
 * rafraîchit la vitrine du salon (suspension = page publique désactivée).
 */
function conclure(r: ResultatAdmin): EtatAction {
  if (!r.ok) {
    const message =
      r.erreur === "deja_traite" ? t.admin.paiementTraite
      : r.erreur === "reference_utilisee" ? t.abonnement.referenceUtilisee
      : r.erreur === "introuvable" ? t.commun.introuvable
      : t.commun.erreur;
    return { message };
  }
  invaliderVitrine(r.salonId);
  // Suspension ou réactivation : le salon sort du sitemap ou y revient.
  invaliderSitemap();
  refresh();
  return reussite(t.admin.action);
}

export async function validerPaiementAction(paiementId: string): Promise<EtatAction> {
  const admin = await exigerSuperAdmin();
  if (!estUuid(paiementId)) return { message: t.commun.introuvable };
  return conclure(await validerPaiement(creerClientAdmin(), paiementId, admin.id));
}

export async function refuserPaiementAction(paiementId: string, _: EtatAction, formData: FormData): Promise<EtatAction> {
  const admin = await exigerSuperAdmin();
  if (!estUuid(paiementId)) return { message: t.commun.introuvable };
  const motif = texte(formData, "motif").trim().slice(0, 500) || null;
  return conclure(await refuserPaiement(creerClientAdmin(), paiementId, admin.id, motif));
}

export async function enregistrerPaiementAction(salonId: string, _: EtatAction, formData: FormData): Promise<EtatAction> {
  const admin = await exigerSuperAdmin();
  if (!estUuid(salonId)) return { message: t.commun.introuvable };
  const res = schemaPaiementAdmin.safeParse({
    moyen: texte(formData, "moyen"),
    reference: texte(formData, "reference"),
    montant: texte(formData, "montant"),
  });
  if (!res.success) return { erreurs: erreursParChamp(res.error) };
  return conclure(await enregistrerPaiementAdmin(creerClientAdmin(), salonId, admin.id, res.data));
}

export async function offrirJoursAction(salonId: string, _: EtatAction, formData: FormData): Promise<EtatAction> {
  await exigerSuperAdmin();
  if (!estUuid(salonId)) return { message: t.commun.introuvable };
  const jours = schemaJoursOfferts.safeParse(texte(formData, "jours"));
  if (!jours.success) return { erreurs: { jours: t.commun.erreur } };
  return conclure(await offrirJours(creerClientAdmin(), salonId, jours.data));
}

export async function suspendreAction(salonId: string): Promise<EtatAction> {
  await exigerSuperAdmin();
  if (!estUuid(salonId)) return { message: t.commun.introuvable };
  return conclure(await suspendre(creerClientAdmin(), salonId));
}

export async function leverSuspensionAction(salonId: string): Promise<EtatAction> {
  await exigerSuperAdmin();
  if (!estUuid(salonId)) return { message: t.commun.introuvable };
  return conclure(await leverSuspension(creerClientAdmin(), salonId));
}

export async function modererAvisAction(avisId: string, decision: "masquer" | "conserver" | "afficher"): Promise<EtatAction> {
  await exigerSuperAdmin();
  if (!estUuid(avisId) || !["masquer", "conserver", "afficher"].includes(decision)) return { message: t.commun.introuvable };
  return conclure(await modererAvis(creerClientAdmin(), avisId, decision));
}

export async function enregistrerParametresAction(_: EtatAction, formData: FormData): Promise<EtatAction> {
  await exigerSuperAdmin();
  const res = schemaParametres.safeParse({
    prixMensuel: texte(formData, "prixMensuel"),
    essaiJours: texte(formData, "essaiJours"),
    graceJours: texte(formData, "graceJours"),
    instructionsPaiement: texte(formData, "instructionsPaiement"),
    comptes: MOYENS_MOBILE_MONEY.map((moyen) => ({
      moyen,
      numero: texte(formData, `${moyen}.numero`),
      beneficiaire: texte(formData, `${moyen}.beneficiaire`),
      ussd: texte(formData, `${moyen}.ussd`),
    })),
  });
  if (!res.success) {
    // Erreurs des comptes rattachées à leur champ : « mtn_momo.numero »…
    const erreurs = erreursParChamp(res.error);
    for (const issue of res.error.issues) {
      const [racine, index, champ] = issue.path;
      if (racine === "comptes" && typeof index === "number") erreurs[`${MOYENS_MOBILE_MONEY[index]}.${String(champ)}`] ??= issue.message;
    }
    return { erreurs };
  }

  // Client de l'utilisateur : la RLS revérifie le rôle super_admin.
  const supabase = await creerClientServeur();
  const { data, error } = await supabase
    .from("parametres_plateforme")
    .update({
      prix_mensuel: res.data.prixMensuel,
      essai_jours: res.data.essaiJours,
      grace_jours: res.data.graceJours,
      instructions_paiement: res.data.instructionsPaiement,
      // Seuls les moyens renseignés sont affichés aux salons.
      comptes_paiement: res.data.comptes.filter((c) => c.numero),
      modifie_le: new Date().toISOString(),
    })
    .eq("id", true)
    .select("id");
  if (error || !data?.length) return { message: t.commun.erreur };

  invaliderTarifs();
  refresh();
  return reussite(t.commun.enregistre);
}
