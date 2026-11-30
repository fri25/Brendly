/**
 * Cycle de vie de l'abonnement (IMPLEMENTATION.md §8), en fonctions PURES.
 *
 *   création du salon  → essai (essai_fin = création + 30 j, paramétrable)
 *   paiement validé    → actif jusqu'à fin de la période payée (+1 mois)
 *   échéance dépassée  → en_retard (délai de grâce : 5 j, paramétrable)
 *   fin de la grâce    → suspendu (lecture seule, page publique désactivée)
 *   paiement validé    → actif immédiatement (F9.7)
 *
 * Choix validés : la fin de l'essai suit le même chemin que la fin d'une période
 * payée ; un paiement prolonge la période en cours au lieu de repartir du jour
 * du paiement (payer en avance ne fait perdre aucun jour).
 */
import { addMonths } from "date-fns";

export type StatutAbonnement = "essai" | "actif" | "en_retard" | "suspendu";

export type EtatAbonnement = {
  statut: StatutAbonnement;
  essai_fin: string | null;
  periode_fin: string | null;
};

const JOUR = 86_400_000;
export const RAPPEL_ECHEANCE_JOURS = 3;

/** Date à laquelle l'accès payé (ou l'essai) se termine. */
export function echeance(a: EtatAbonnement): Date | null {
  const valeur = a.periode_fin ?? a.essai_fin;
  return valeur ? new Date(valeur) : null;
}

/** Date de suspension si rien n'est payé d'ici là. */
export function dateSuspension(a: EtatAbonnement, graceJours: number): Date | null {
  const e = echeance(a);
  return e ? new Date(e.getTime() + graceJours * JOUR) : null;
}

/**
 * Statut attendu à l'instant `maintenant`. Rattrape aussi un cron manqué
 * (essai expiré depuis plus que la grâce → directement suspendu).
 * Une suspension n'est jamais levée ici : seul un paiement validé la lève.
 */
export function statutAttendu(a: EtatAbonnement, maintenant: Date, graceJours: number): StatutAbonnement {
  if (a.statut === "suspendu") return "suspendu";
  const e = echeance(a);
  if (!e) return a.statut;
  const t = maintenant.getTime();
  // Échéance repoussée (paiement, jours offerts) : retour à l'essai ou à l'actif.
  if (t < e.getTime()) return a.statut === "en_retard" ? (a.periode_fin ? "actif" : "essai") : a.statut;
  if (t < e.getTime() + graceJours * JOUR) return "en_retard";
  return "suspendu";
}

/** Vrai si un rappel d'échéance (J-3) doit partir. */
export function rappelEcheanceDu(a: EtatAbonnement, maintenant: Date): boolean {
  if (a.statut !== "essai" && a.statut !== "actif") return false;
  const e = echeance(a);
  if (!e) return false;
  const reste = e.getTime() - maintenant.getTime();
  return reste > 0 && reste <= RAPPEL_ECHEANCE_JOURS * JOUR;
}

/**
 * Période couverte par un nouveau paiement (1 mois) :
 *   - essai ou période en cours : à la suite de l'échéance (aucun jour perdu)
 *   - en retard : depuis l'échéance passée (les jours de grâce ne sont pas offerts)
 *   - suspendu  : à partir d'aujourd'hui (accès coupé, rien à rattraper)
 */
export function nouvellePeriode(a: EtatAbonnement, maintenant: Date, mois = 1): { debut: Date; fin: Date } {
  const e = echeance(a);
  let debut: Date;
  if (a.statut === "suspendu" || !e) debut = maintenant;
  else if (a.statut === "en_retard") debut = e;
  else debut = e.getTime() > maintenant.getTime() ? e : maintenant;
  return { debut, fin: addMonths(debut, mois) };
}

/** Jours restants avant l'échéance (arrondi au jour supérieur, 0 si passée). */
export function joursRestants(a: EtatAbonnement, maintenant: Date): number {
  const e = echeance(a);
  if (!e) return 0;
  return Math.max(0, Math.ceil((e.getTime() - maintenant.getTime()) / JOUR));
}
