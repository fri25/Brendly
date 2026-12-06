import "server-only";

/**
 * Opérations serveur sur les abonnements : paiements, actions du super-admin,
 * tâche planifiée nocturne. Client admin (service_role) : chaque fonction
 * filtre explicitement par salon / abonnement / paiement.
 */
import type { ComptePaiement } from "@/lib/validation";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  echeance,
  nouvellePeriode,
  rappelEcheanceDu,
  statutAttendu,
  type EtatAbonnement,
  type StatutAbonnement,
} from "@/lib/abonnement";
import { notifierEcheance, type ResultatNotification } from "@/lib/notifications";
import type { FournisseurSms } from "@/lib/sms";

export type Parametres = {
  prix_mensuel: number;
  devise: string;
  essai_jours: number;
  grace_jours: number;
  instructions_paiement: string | null;
  comptes_paiement: ComptePaiement[];
};

export async function lireParametres(client: SupabaseClient): Promise<Parametres> {
  const { data } = await client
    .from("parametres_plateforme")
    .select("prix_mensuel, devise, essai_jours, grace_jours, instructions_paiement, comptes_paiement")
    .single();
  return (data as Parametres | null) ?? {
    prix_mensuel: 15000,
    devise: "XOF",
    essai_jours: 30,
    grace_jours: 5,
    instructions_paiement: null,
    comptes_paiement: [],
  };
}

type Abonnement = EtatAbonnement & { id: string; salon_id: string };
const COLONNES = "id, salon_id, statut, essai_fin, periode_fin";

async function abonnementDuSalon(admin: SupabaseClient, salonId: string): Promise<Abonnement | null> {
  const { data } = await admin.from("abonnements").select(COLONNES).eq("salon_id", salonId).maybeSingle();
  return data as Abonnement | null;
}

export type ResultatAdmin = { ok: true; salonId: string } | { ok: false; erreur: "introuvable" | "deja_traite" | "reference_utilisee" | "erreur" };

// -----------------------------------------------------------------------------
// Paiements
// -----------------------------------------------------------------------------

/** Valide un paiement en attente : abonnement actif, période prolongée d'un mois (F9.3, F9.7). */
export async function validerPaiement(
  admin: SupabaseClient,
  paiementId: string,
  adminId: string,
  maintenant = new Date(),
): Promise<ResultatAdmin> {
  const { data: paiement } = await admin
    .from("paiements_abonnement")
    .select("id, statut, abonnements!inner(id, salon_id, statut, essai_fin, periode_fin)")
    .eq("id", paiementId)
    .maybeSingle();
  if (!paiement) return { ok: false, erreur: "introuvable" };
  if (paiement.statut !== "en_attente") return { ok: false, erreur: "deja_traite" };

  const abo = paiement.abonnements as unknown as Abonnement;
  const { debut, fin } = nouvellePeriode(abo, maintenant);
  const { error } = await admin.rpc("valider_paiement", {
    p_paiement_id: paiementId,
    p_debut: debut.toISOString(),
    p_fin: fin.toISOString(),
    p_valide_par: adminId,
  });
  if (error) return { ok: false, erreur: error.code === "P0002" ? "deja_traite" : "erreur" };
  return { ok: true, salonId: abo.salon_id };
}

export async function refuserPaiement(
  admin: SupabaseClient,
  paiementId: string,
  adminId: string,
  motif: string | null,
): Promise<ResultatAdmin> {
  const { data } = await admin
    .from("paiements_abonnement")
    .update({ statut: "echoue", valide_par: adminId, valide_le: new Date().toISOString(), motif_refus: motif })
    .eq("id", paiementId)
    .eq("statut", "en_attente")
    .select("abonnements!inner(salon_id)")
    .maybeSingle();
  if (!data) return { ok: false, erreur: "deja_traite" };
  return { ok: true, salonId: (data.abonnements as unknown as { salon_id: string }).salon_id };
}

/** Paiement reçu hors application (espèces, virement…) : enregistré et validé d'un coup. */
export async function enregistrerPaiementAdmin(
  admin: SupabaseClient,
  salonId: string,
  adminId: string,
  p: { montant: number; moyen: string; reference: string | null },
  maintenant = new Date(),
): Promise<ResultatAdmin> {
  const abo = await abonnementDuSalon(admin, salonId);
  if (!abo) return { ok: false, erreur: "introuvable" };
  const parametres = await lireParametres(admin);

  const { data, error } = await admin
    .from("paiements_abonnement")
    .insert({
      abonnement_id: abo.id,
      montant: p.montant,
      devise: parametres.devise,
      moyen: p.moyen,
      reference: p.reference,
      declare_par: adminId,
    })
    .select("id")
    .single();
  if (error) return { ok: false, erreur: error.code === "23505" ? "reference_utilisee" : "erreur" };
  return validerPaiement(admin, data.id as string, adminId, maintenant);
}

// -----------------------------------------------------------------------------
// Actions du super-admin sur un salon
// -----------------------------------------------------------------------------

/**
 * Offre des jours : repousse l'échéance (fin d'essai ou de période) et, si elle
 * redevient future, rétablit l'accès (essai ou actif), y compris après suspension.
 */
export async function offrirJours(admin: SupabaseClient, salonId: string, jours: number, maintenant = new Date()): Promise<ResultatAdmin> {
  const abo = await abonnementDuSalon(admin, salonId);
  if (!abo) return { ok: false, erreur: "introuvable" };

  const base = Math.max(echeance(abo)?.getTime() ?? 0, maintenant.getTime());
  const nouvelle = new Date(base + jours * 86_400_000).toISOString();
  const maj = abo.periode_fin
    ? { periode_fin: nouvelle, statut: "actif" as StatutAbonnement }
    : { essai_fin: nouvelle, statut: "essai" as StatutAbonnement };

  const { error } = await admin.from("abonnements").update(maj).eq("id", abo.id);
  return error ? { ok: false, erreur: "erreur" } : { ok: true, salonId };
}

export async function suspendre(admin: SupabaseClient, salonId: string): Promise<ResultatAdmin> {
  const { data } = await admin
    .from("abonnements")
    .update({ statut: "suspendu" })
    .eq("salon_id", salonId)
    .select("id")
    .maybeSingle();
  return data ? { ok: true, salonId } : { ok: false, erreur: "introuvable" };
}

/**
 * Lève une suspension manuelle : le statut est recalculé d'après les dates.
 * Si l'échéance est passée depuis plus que la grâce, le salon repasse « en
 * retard » et sera resuspendu par le cron : il faut alors un paiement ou des jours offerts.
 */
export async function leverSuspension(admin: SupabaseClient, salonId: string, maintenant = new Date()): Promise<ResultatAdmin> {
  const abo = await abonnementDuSalon(admin, salonId);
  if (!abo || abo.statut !== "suspendu") return { ok: false, erreur: "introuvable" };
  const { grace_jours } = await lireParametres(admin);
  const recalcule = statutAttendu({ ...abo, statut: abo.periode_fin ? "actif" : "essai" }, maintenant, grace_jours);
  const statut: StatutAbonnement = recalcule === "suspendu" ? "en_retard" : recalcule;

  const { error } = await admin.from("abonnements").update({ statut }).eq("id", abo.id).eq("statut", "suspendu");
  return error ? { ok: false, erreur: "erreur" } : { ok: true, salonId };
}

/** Modération (étape 4) : masquer un avis signalé, ou le conserver (signalement rejeté). */
export async function modererAvis(admin: SupabaseClient, avisId: string, decision: "masquer" | "conserver" | "afficher"): Promise<ResultatAdmin> {
  const maj =
    decision === "masquer" ? { masque: true } : decision === "afficher" ? { masque: false } : { signale: false, signale_le: null };
  const { data } = await admin.from("avis").update(maj).eq("id", avisId).select("salon_id").maybeSingle();
  return data ? { ok: true, salonId: data.salon_id as string } : { ok: false, erreur: "introuvable" };
}

// -----------------------------------------------------------------------------
// Tâche planifiée (nuit)
// -----------------------------------------------------------------------------

export type BilanAbonnements = {
  transitions: { salonId: string; de: StatutAbonnement; vers: StatutAbonnement }[];
  rappels: Record<ResultatNotification, number>;
  /** Salons nouvellement suspendus : leur vitrine doit être retirée du cache. */
  suspendus: string[];
};

export async function mettreAJourAbonnements(
  admin: SupabaseClient,
  maintenant = new Date(),
  fournisseur?: FournisseurSms,
): Promise<BilanAbonnements> {
  const { grace_jours, prix_mensuel, devise } = await lireParametres(admin);
  const { data } = await admin.from("abonnements").select(COLONNES).in("statut", ["essai", "actif", "en_retard"]);

  const bilan: BilanAbonnements = {
    transitions: [],
    rappels: { envoye: 0, ignore: 0, echec: 0, deja_fait: 0, introuvable: 0 },
    suspendus: [],
  };

  for (const abo of (data ?? []) as Abonnement[]) {
    const vers = statutAttendu(abo, maintenant, grace_jours);
    if (vers !== abo.statut) {
      // Condition sur l'ancien statut : une validation de paiement simultanée l'emporte.
      const { data: maj } = await admin
        .from("abonnements")
        .update({ statut: vers })
        .eq("id", abo.id)
        .eq("statut", abo.statut)
        .select("id")
        .maybeSingle();
      if (maj) {
        bilan.transitions.push({ salonId: abo.salon_id, de: abo.statut, vers });
        if (vers === "suspendu") bilan.suspendus.push(abo.salon_id);
      }
    }

    if (rappelEcheanceDu({ ...abo, statut: vers }, maintenant)) {
      const e = echeance(abo)!;
      bilan.rappels[await notifierEcheance(admin, abo.salon_id, e, abo.statut === "essai", prix_mensuel, devise, fournisseur)]++;
    }
  }
  return bilan;
}
