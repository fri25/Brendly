/**
 * Abonnement et super-admin (étape 5) contre Supabase local : paiements,
 * lecture seule d'un salon suspendu, tâche nocturne, actions du super-admin.
 * Le cron traite TOUS les salons : on travaille avec l'heure réelle, et les
 * fichiers de test s'exécutent l'un après l'autre (vitest.config.mts).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import {
  enregistrerPaiementAdmin,
  leverSuspension,
  mettreAJourAbonnements,
  modererAvis,
  offrirJours,
  refuserPaiement,
  suspendre,
  validerPaiement,
} from "@/lib/abonnement-serveur";
import type { FournisseurSms } from "@/lib/sms";
import { admin, anonyme, creerProprietaire, creerUtilisateur, nettoyer, type Proprietaire, type Utilisateur } from "./aide-supabase";

const JOUR = 86_400_000;
const dans = (jours: number) => new Date(Date.now() + jours * JOUR).toISOString();

let A: Proprietaire;
let B: Proprietaire;
let C: Proprietaire; // dédié à la tâche nocturne
let superAdmin: Utilisateur;
let aboA: string;
let aboB: string;
const envois: string[] = [];
const fauxSms: FournisseurSms = { nom: "test", envoyer: async (_n, texte) => (envois.push(texte), { ok: true, id: "x" }) };

const reference = () => `TX-${randomUUID().slice(0, 12)}`;
const abonnement = async (salonId: string) =>
  (await admin.from("abonnements").select("statut, essai_fin, periode_debut, periode_fin").eq("salon_id", salonId).single()).data!;

async function declarer(p: Proprietaire, aboId: string, ref = reference()) {
  return p.db
    .from("paiements_abonnement")
    .insert({ abonnement_id: aboId, montant: 15000, moyen: "mtn_momo", reference: ref, declare_par: p.userId })
    .select("id")
    .single();
}

// Les tests posent les paramètres dont ils dépendent (prix, essai, grâce) et remettent
// ensuite ceux de la base locale tels qu'ils étaient (ils ont pu être modifiés dans /admin).
const PARAMETRES_TEST = { prix_mensuel: 15000, essai_jours: 30, grace_jours: 5 };
let parametresAvant: Record<string, unknown> | null = null;

beforeAll(async () => {
  parametresAvant = (await admin.from("parametres_plateforme").select("prix_mensuel, essai_jours, grace_jours").single()).data;
  await admin.from("parametres_plateforme").update(PARAMETRES_TEST).eq("id", true).throwOnError();
  A = await creerProprietaire("k", 9);
  B = await creerProprietaire("l", 9);
  C = await creerProprietaire("m", 9);
  superAdmin = await creerUtilisateur("Super Admin");
  await admin.from("profiles").update({ role: "super_admin" }).eq("id", superAdmin.userId).throwOnError();
  aboA = (await admin.from("abonnements").select("id").eq("salon_id", A.salonId).single()).data!.id;
  aboB = (await admin.from("abonnements").select("id").eq("salon_id", B.salonId).single()).data!.id;
});

afterAll(async () => {
  if (parametresAvant) await admin.from("parametres_plateforme").update(parametresAvant).eq("id", true);
  const proprios = [A, B, C].filter(Boolean);
  await nettoyer(
    proprios.map((p) => p.salonId),
    [...proprios.map((p) => p.userId), superAdmin?.userId].filter(Boolean) as string[],
  );
});

describe("paramètres de la plateforme", () => {
  it("prix 15 000 FCFA, lisible publiquement, modifiable par le super-admin seulement", async () => {
    const { data } = await anonyme.from("parametres_plateforme").select("prix_mensuel, essai_jours, grace_jours").single();
    expect(data).toEqual({ prix_mensuel: 15000, essai_jours: 30, grace_jours: 5 });

    const { data: refus } = await A.db.from("parametres_plateforme").update({ prix_mensuel: 1 }).eq("id", true).select();
    expect(refus).toEqual([]);

    const { data: ok } = await superAdmin.db.from("parametres_plateforme").update({ grace_jours: 5 }).eq("id", true).select("grace_jours");
    expect(ok).toEqual([{ grace_jours: 5 }]);
  });

  it("la durée d'essai d'un nouveau salon suit le paramètre (F9.1)", async () => {
    await admin.from("parametres_plateforme").update({ essai_jours: 10 }).eq("id", true).throwOnError();
    const { data: salon } = await A.db
      .from("salons").insert({ proprietaire_id: A.userId, nom: "Essai court", slug: `essai-court-${randomUUID().slice(0, 8)}` })
      .select("id").single();
    await admin.from("parametres_plateforme").update({ essai_jours: PARAMETRES_TEST.essai_jours }).eq("id", true).throwOnError();

    const abo = await abonnement(salon!.id);
    const jours = (new Date(abo.essai_fin!).getTime() - Date.now()) / JOUR;
    await admin.from("salons").delete().eq("id", salon!.id);
    expect(jours).toBeGreaterThan(9.9);
    expect(jours).toBeLessThanOrEqual(10);
  });
});

describe("déclaration de paiement par le propriétaire", () => {
  it("le paiement déclaré est en attente", async () => {
    const { data, error } = await declarer(A, aboA);
    expect(error).toBeNull();
    const { data: p } = await admin.from("paiements_abonnement").select("statut, declare_par").eq("id", data!.id).single();
    expect(p).toEqual({ statut: "en_attente", declare_par: A.userId });
  });

  it("refuse un paiement déclaré « validé », pour un autre salon ou au nom d'un autre", async () => {
    const valide = await A.db
      .from("paiements_abonnement")
      .insert({ abonnement_id: aboA, montant: 15000, moyen: "mtn_momo", reference: reference(), declare_par: A.userId, statut: "valide" });
    expect(valide.error).not.toBeNull();

    expect((await declarer(A, aboB)).error).not.toBeNull();

    const usurpation = await A.db
      .from("paiements_abonnement")
      .insert({ abonnement_id: aboA, montant: 15000, moyen: "mtn_momo", reference: reference(), declare_par: B.userId });
    expect(usurpation.error).not.toBeNull();
  });

  it("une référence de transaction ne sert qu'une fois", async () => {
    const ref = reference();
    expect((await declarer(A, aboA, ref)).error).toBeNull();
    const doublon = await declarer(B, aboB, ref.toLowerCase());
    expect(doublon.error?.code).toBe("23505");
  });

  it("le propriétaire ne peut ni valider son paiement, ni modifier son abonnement", async () => {
    const { data } = await declarer(A, aboA);
    const rpc = await A.db.rpc("valider_paiement", {
      p_paiement_id: data!.id, p_debut: dans(0), p_fin: dans(30), p_valide_par: A.userId,
    });
    expect(rpc.error).not.toBeNull();
    expect((await A.db.from("paiements_abonnement").update({ statut: "valide" }).eq("id", data!.id).select()).data).toEqual([]);
    expect((await A.db.from("abonnements").update({ statut: "actif" }).eq("id", aboA).select()).data).toEqual([]);
  });
});

describe("validation par le super-admin", () => {
  it("pendant l'essai : actif, la période commence à la fin de l'essai", async () => {
    const avant = await abonnement(A.salonId);
    const { data } = await declarer(A, aboA);
    expect(await validerPaiement(admin, data!.id, superAdmin.userId)).toEqual({ ok: true, salonId: A.salonId });

    const apres = await abonnement(A.salonId);
    expect(apres.statut).toBe("actif");
    expect(new Date(apres.periode_debut!).getTime()).toBe(new Date(avant.essai_fin!).getTime());
    const p = (await admin.from("paiements_abonnement").select("statut, valide_par").eq("id", data!.id).single()).data;
    expect(p).toEqual({ statut: "valide", valide_par: superAdmin.userId });

    expect(await validerPaiement(admin, data!.id, superAdmin.userId)).toEqual({ ok: false, erreur: "deja_traite" });
  });

  it("un second paiement prolonge la période d'un mois", async () => {
    const avant = await abonnement(A.salonId);
    const { data } = await declarer(A, aboA);
    await validerPaiement(admin, data!.id, superAdmin.userId);
    const apres = await abonnement(A.salonId);
    expect(new Date(apres.periode_debut!).getTime()).toBe(new Date(avant.periode_fin!).getTime());
  });

  it("refus : le paiement est échoué et sa référence redevient utilisable", async () => {
    const ref = reference();
    const { data } = await declarer(B, aboB, ref);
    expect((await refuserPaiement(admin, data!.id, superAdmin.userId, "Référence introuvable")).ok).toBe(true);
    expect((await admin.from("paiements_abonnement").select("statut, motif_refus").eq("id", data!.id).single()).data).toEqual({
      statut: "echoue",
      motif_refus: "Référence introuvable",
    });
    expect((await declarer(B, aboB, ref)).error).toBeNull();
  });

  it("paiement enregistré directement par le super-admin (espèces)", async () => {
    const r = await enregistrerPaiementAdmin(admin, B.salonId, superAdmin.userId, { montant: 15000, moyen: "especes", reference: null });
    expect(r.ok).toBe(true);
    expect((await abonnement(B.salonId)).statut).toBe("actif");
  });
});

describe("salon suspendu : lecture seule imposée par la base (F9.6)", () => {
  beforeAll(async () => {
    expect((await suspendre(admin, A.salonId)).ok).toBe(true);
  });

  it("plus aucune écriture : services, rendez-vous, horaires, photos, salon", async () => {
    expect((await A.db.from("services").insert({ salon_id: A.salonId, nom: "Nouveau", duree_min: 30, prix: 1000 })).error).not.toBeNull();
    expect((await A.db.from("rendez_vous").update({ statut: "annule" }).eq("id", A.rdvId).select()).data).toEqual([]);
    await A.db.from("rendez_vous").delete().eq("id", A.rdvId);
    expect((await admin.from("rendez_vous").select("statut").eq("id", A.rdvId).single()).data?.statut).toBe("confirme");
    // Liste vide comprise : sans refus explicite, la suppression filtrée « réussirait » en silence.
    expect((await A.db.rpc("remplacer_horaires_coiffeur", { p_coiffeur_id: A.coiffeurId, p_plages: [] })).error?.code).toBe("42501");
    expect((await A.db.rpc("remplacer_horaires_salon", { p_salon_id: A.salonId, p_plages: [] })).error?.code).toBe("42501");
    expect((await A.db.from("salons").update({ nom: "Renommé" }).eq("id", A.salonId).select()).data).toEqual([]);
    const photo = await A.db.storage
      .from("salons")
      .upload(`${A.salonId}/modeles/${randomUUID()}.webp`, new Blob([new Uint8Array([1, 2, 3])], { type: "image/webp" }), { contentType: "image/webp" });
    expect(photo.error).not.toBeNull();
  });

  it("tout reste lisible (R5) et le propriétaire peut déclarer un paiement", async () => {
    expect((await A.db.from("rendez_vous").select("id").eq("id", A.rdvId)).data).toHaveLength(1);
    expect((await A.db.from("clients").select("id").eq("salon_id", A.salonId)).data?.length).toBeGreaterThan(0);
    expect((await declarer(A, aboA)).error).toBeNull();
  });

  it("le super-admin peut toujours intervenir", async () => {
    const { error } = await superAdmin.db.from("services").insert({ salon_id: A.salonId, nom: "Par l'admin", duree_min: 30, prix: 0 });
    expect(error).toBeNull();
  });

  it("un salon non suspendu n'est pas concerné", async () => {
    expect((await B.db.from("services").insert({ salon_id: B.salonId, nom: "Libre", duree_min: 30, prix: 1000 })).error).toBeNull();
  });

  it("paiement validé : réactivation immédiate (F9.7)", async () => {
    const { data } = await declarer(A, aboA);
    await validerPaiement(admin, data!.id, superAdmin.userId);
    expect((await abonnement(A.salonId)).statut).toBe("actif");
    expect((await A.db.from("services").insert({ salon_id: A.salonId, nom: "Après paiement", duree_min: 30, prix: 1000 })).error).toBeNull();
  });
});

describe("tâche nocturne", () => {
  const fixer = (essaiFinJours: number, statut = "essai") =>
    admin.from("abonnements").update({ statut, essai_fin: dans(essaiFinJours), periode_debut: null, periode_fin: null }).eq("salon_id", C.salonId).throwOnError();

  it("essai terminé depuis 2 jours : en retard", async () => {
    await fixer(-2);
    const bilan = await mettreAJourAbonnements(admin, new Date(), fauxSms);
    expect(bilan.transitions).toContainEqual({ salonId: C.salonId, de: "essai", vers: "en_retard" });
    expect((await abonnement(C.salonId)).statut).toBe("en_retard");
  });

  it("grâce de 5 jours écoulée : suspendu, et signalé pour retirer la vitrine", async () => {
    await fixer(-6, "en_retard");
    const bilan = await mettreAJourAbonnements(admin, new Date(), fauxSms);
    expect(bilan.suspendus).toContain(C.salonId);
    expect((await abonnement(C.salonId)).statut).toBe("suspendu");
  });

  it("rappel d'échéance J-3 au salon, une seule fois", async () => {
    await fixer(2);
    envois.length = 0;
    await mettreAJourAbonnements(admin, new Date(), fauxSms);
    await mettreAJourAbonnements(admin, new Date(), fauxSms);
    const { data } = await admin.from("notifications").select("statut, contenu").eq("salon_id", C.salonId).eq("type", "echeance");
    expect(data).toHaveLength(1);
    expect(data![0].statut).toBe("envoye");
    expect(data![0].contenu).toMatch(/essai gratuit se termine le .*15 000/);
    expect(envois.filter((t) => t.includes("essai gratuit"))).toHaveLength(1);
  });

  it("ne touche pas aux salons en règle", async () => {
    await fixer(20);
    const bilan = await mettreAJourAbonnements(admin, new Date(), fauxSms);
    expect(bilan.transitions.filter((t) => t.salonId === C.salonId)).toEqual([]);
  });
});

describe("actions du super-admin", () => {
  it("offrir des jours rétablit l'accès d'un salon suspendu", async () => {
    await admin.from("abonnements").update({ statut: "suspendu", essai_fin: dans(-40), periode_fin: null }).eq("salon_id", C.salonId).throwOnError();
    expect((await offrirJours(admin, C.salonId, 10)).ok).toBe(true);
    const abo = await abonnement(C.salonId);
    expect(abo.statut).toBe("essai");
    expect(new Date(abo.essai_fin!).getTime()).toBeGreaterThan(Date.now() + 9.9 * JOUR);
  });

  it("lever une suspension aux dates dépassées : en retard (le cron resuspendra sans paiement)", async () => {
    await admin.from("abonnements").update({ statut: "suspendu", essai_fin: dans(-40), periode_fin: null }).eq("salon_id", C.salonId).throwOnError();
    expect((await leverSuspension(admin, C.salonId)).ok).toBe(true);
    expect((await abonnement(C.salonId)).statut).toBe("en_retard");
  });

  it("modération : masquer un avis signalé le retire de la page publique", async () => {
    await admin.from("rendez_vous").update({ statut: "termine" }).eq("id", B.rdvId).throwOnError();
    const { data: avis } = await admin
      .from("avis").insert({ salon_id: B.salonId, rendez_vous_id: B.rdvId, note: 1, commentaire: "Insultant", signale: true })
      .select("id").single().throwOnError();
    expect((await modererAvis(admin, avis!.id, "masquer")).ok).toBe(true);
    expect((await anonyme.from("avis").select("id").eq("id", avis!.id)).data).toEqual([]);
  });

  it("le super-admin lit les données de tous les salons ; un propriétaire, non", async () => {
    expect((await superAdmin.db.from("clients").select("id").eq("salon_id", A.salonId)).data?.length).toBeGreaterThan(0);
    expect((await superAdmin.db.from("paiements_abonnement").select("id").eq("abonnement_id", aboA)).data?.length).toBeGreaterThan(0);
    expect((await B.db.from("paiements_abonnement").select("id").eq("abonnement_id", aboA)).data).toEqual([]);
  });
});
