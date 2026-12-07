/**
 * Réservation publique (lib/reservation.ts) contre Supabase local.
 * « maintenant » est figé pour des résultats stables.
 * 2030-01-14 = lundi ; 2030-01-16 = mercredi ; fuseau Africa/Porto-Novo (UTC+1).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { formatInTimeZone } from "date-fns-tz";
import {
  annulerParToken,
  creerReservation,
  deplacerParToken,
  rdvParToken,
  rechercherCreneaux,
  rechercherJoursDisponibles,
  rechercherJoursEtCreneaux,
  type DemandeReservation,
} from "@/lib/reservation";
import { admin, creerProprietaire, nettoyer, type Proprietaire } from "./aide-supabase";

const MAINTENANT = new Date("2030-01-10T08:00:00Z");
const FUSEAU = "Africa/Porto-Novo";
const local = (iso: string | Date) => formatInTimeZone(iso, FUSEAU, "EEE HH:mm");
const ip = () => `ip-${randomUUID()}`;

let A: Proprietaire;
let B: Proprietaire;
let binta: string; // second coiffeur de A

function demande(d: Partial<DemandeReservation> = {}): DemandeReservation {
  return {
    slug: A.slug,
    serviceId: A.serviceId,
    modeleId: null,
    coiffeurId: null,
    debut: "2030-01-14T08:00:00Z", // lundi 09:00 local
    nom: "Fatou",
    telephone: `+2290${Math.floor(Math.random() * 1e9)}`,
    email: null,
    consentementSms: true,
    ...d,
  };
}

beforeAll(async () => {
  A = await creerProprietaire("e", 9);
  B = await creerProprietaire("f", 9);

  const { data } = await admin
    .from("coiffeurs").insert({ salon_id: A.salonId, nom: "Binta" })
    .select("id").single().throwOnError();
  binta = data!.id;

  // Lundi 09:00-12:00 pour les deux coiffeurs ; mercredi 09:00-18:00 pour le coiffeur principal.
  await admin.from("horaires_coiffeurs").insert([
    { coiffeur_id: A.coiffeurId, jour_semaine: 1, heure_debut: "09:00", heure_fin: "12:00" },
    { coiffeur_id: A.coiffeurId, jour_semaine: 3, heure_debut: "09:00", heure_fin: "18:00" },
    // Vendredi réservé aux tests du lien client.
    { coiffeur_id: A.coiffeurId, jour_semaine: 5, heure_debut: "09:00", heure_fin: "18:00" },
    { coiffeur_id: binta, jour_semaine: 1, heure_debut: "09:00", heure_fin: "12:00" },
  ]).throwOnError();
  await admin.from("coiffeurs_services").insert([
    { salon_id: A.salonId, coiffeur_id: A.coiffeurId, service_id: A.serviceId },
    { salon_id: A.salonId, coiffeur_id: binta, service_id: A.serviceId },
  ]).throwOnError();
});

afterAll(async () => {
  const proprios = [A, B].filter(Boolean);
  await nettoyer(proprios.map((p) => p.salonId), proprios.map((p) => p.userId));
});

describe("recherche de créneaux", () => {
  it("lundi, sans préférence : un créneau par demi-heure", async () => {
    const r = await rechercherCreneaux(admin, { slug: A.slug, serviceId: A.serviceId, modeleId: null, coiffeurId: null, date: "2030-01-14" }, MAINTENANT);
    expect(r.ok && r.valeur.map((c) => local(c.debut))).toEqual(["Mon 09:00", "Mon 09:30", "Mon 10:00", "Mon 10:30", "Mon 11:00"]);
  });

  it("au-delà du délai maximum : aucun créneau", async () => {
    const r = await rechercherCreneaux(admin, { slug: A.slug, serviceId: A.serviceId, modeleId: null, coiffeurId: null, date: "2030-06-03" }, MAINTENANT);
    expect(r).toEqual({ ok: true, valeur: [] });
  });

  it("refuse le service d'un autre salon et un coiffeur non rattaché", async () => {
    const autreService = await rechercherCreneaux(admin, { slug: A.slug, serviceId: B.serviceId, modeleId: null, coiffeurId: null, date: "2030-01-14" }, MAINTENANT);
    expect(autreService).toEqual({ ok: false, erreur: "prestation_inconnue" });

    const autreCoiffeur = await rechercherCreneaux(admin, { slug: A.slug, serviceId: A.serviceId, modeleId: null, coiffeurId: B.coiffeurId, date: "2030-01-14" }, MAINTENANT);
    expect(autreCoiffeur).toEqual({ ok: false, erreur: "coiffeur_inconnu" });
  });

  it("la durée d'un modèle remplace celle du service", async () => {
    const { data: modele } = await admin
      .from("modeles").insert({ salon_id: A.salonId, titre: "Knotless longues", service_id: A.serviceId, duree_min: 150 })
      .select("id").single().throwOnError();
    const r = await rechercherCreneaux(admin, { slug: A.slug, serviceId: null, modeleId: modele!.id, coiffeurId: A.coiffeurId, date: "2030-01-14" }, MAINTENANT);
    expect(r.ok && r.valeur.map((c) => local(c.debut))).toEqual(["Mon 09:00", "Mon 09:30"]);
  });

  it("jours disponibles : seuls les jours travaillés, cohérents avec la recherche jour par jour", async () => {
    const base = { slug: A.slug, serviceId: A.serviceId, modeleId: null, coiffeurId: null };
    // Du dimanche 13 au samedi 19 janvier 2030 : le coiffeur travaille lundi, mercredi et vendredi.
    const r = await rechercherJoursDisponibles(admin, { ...base, date: "2030-01-13" }, 7, MAINTENANT);
    expect(r).toEqual({ ok: true, valeur: ["2030-01-14", "2030-01-16", "2030-01-18"] });

    for (const date of ["2030-01-13", "2030-01-14", "2030-01-15", "2030-01-16", "2030-01-17", "2030-01-18", "2030-01-19"]) {
      const jour = await rechercherCreneaux(admin, { ...base, date }, MAINTENANT);
      expect(jour.ok && jour.valeur.length > 0).toBe(r.ok && r.valeur.includes(date));
    }

    // Coiffeur qui ne travaille que le lundi.
    const seule = await rechercherJoursDisponibles(admin, { ...base, coiffeurId: binta, date: "2030-01-13" }, 7, MAINTENANT);
    expect(seule).toEqual({ ok: true, valeur: ["2030-01-14"] });
  });
  it("jours + créneaux en une requête : premier jour libre et ses créneaux, identiques à la recherche du jour", async () => {
    const base = { slug: A.slug, serviceId: A.serviceId, modeleId: null, coiffeurId: null };
    // Dimanche 13 : fermé → on affiche directement lundi 14.
    const r = await rechercherJoursEtCreneaux(admin, { ...base, date: "2030-01-13" }, 7, MAINTENANT);
    expect(r.ok && r.valeur.date).toBe("2030-01-14");
    expect(r.ok && r.valeur.disponibles).toEqual(["2030-01-14", "2030-01-16", "2030-01-18"]);
    const jour = await rechercherCreneaux(admin, { ...base, date: "2030-01-14" }, MAINTENANT);
    expect(r.ok && r.valeur.creneaux).toEqual(jour.ok && jour.valeur);

    // Jour demandé disponible (retour sur l'étape) : on le garde.
    const garde = await rechercherJoursEtCreneaux(admin, { ...base, date: "2030-01-16" }, 3, MAINTENANT);
    expect(garde.ok && garde.valeur.date).toBe("2030-01-16");
  });

  it("un coiffeur désactivé n'est plus proposé", async () => {
    await admin.from("coiffeurs").update({ actif: false }).eq("id", binta).throwOnError();
    try {
      const base = { slug: A.slug, serviceId: A.serviceId, modeleId: null, date: "2030-01-14" };
      expect(await rechercherCreneaux(admin, { ...base, coiffeurId: binta }, MAINTENANT)).toEqual({ ok: false, erreur: "coiffeur_inconnu" });
      const r = await rechercherCreneaux(admin, { ...base, coiffeurId: null }, MAINTENANT);
      expect(r.ok && r.valeur.every((c) => c.coiffeurId === A.coiffeurId)).toBe(true);
    } finally {
      await admin.from("coiffeurs").update({ actif: true }).eq("id", binta).throwOnError();
    }
  });

  it("refuse le modèle d'un autre salon ; les rendez-vous d'un autre salon ne bloquent rien", async () => {
    const { data: modeleB } = await admin
      .from("modeles").insert({ salon_id: B.salonId, titre: "Modèle de B", service_id: B.serviceId, duree_min: 60 })
      .select("id").single().throwOnError();
    const r = await rechercherCreneaux(admin, { slug: A.slug, serviceId: null, modeleId: modeleB!.id, coiffeurId: null, date: "2030-01-14" }, MAINTENANT);
    expect(r).toEqual({ ok: false, erreur: "prestation_inconnue" });
    expect(await rechercherCreneaux(admin, { slug: "salon-qui-n-existe-pas", serviceId: A.serviceId, modeleId: null, coiffeurId: null, date: "2030-01-14" }, MAINTENANT))
      .toEqual({ ok: false, erreur: "salon_indisponible" });
  });
});

describe("création d'une réservation", () => {
  it("nouveau numéro : rendez-vous en attente (numéro non vérifié) et fiche client avec consentement", async () => {
    const d = demande({ coiffeurId: A.coiffeurId });
    const r = await creerReservation(admin, d, ip(), MAINTENANT);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valeur.statut).toBe("en_attente");

    const { data: client } = await admin.from("clients").select("nom, consentement_sms").eq("salon_id", A.salonId).eq("telephone", d.telephone).single();
    expect(client).toEqual({ nom: "Fatou", consentement_sms: true });
  });

  it("un créneau pris n'est plus proposé ; « sans préférence » passe au coiffeur libre", async () => {
    const meme = await creerReservation(admin, demande({ coiffeurId: A.coiffeurId }), ip(), MAINTENANT);
    expect(meme).toEqual({ ok: false, erreur: "creneau_indisponible" });

    const r = await creerReservation(admin, demande(), ip(), MAINTENANT);
    expect(r.ok).toBe(true);
    const { data } = await admin.from("rendez_vous").select("coiffeur_id").eq("token_public", r.ok ? r.valeur.token : "").single();
    expect(data?.coiffeur_id).toBe(binta);
  });

  it("deux réservations simultanées du même créneau : une seule réussit", async () => {
    const debut = "2030-01-14T10:00:00Z"; // lundi 11:00
    const resultats = await Promise.all([
      creerReservation(admin, demande({ coiffeurId: A.coiffeurId, debut }), ip(), MAINTENANT),
      creerReservation(admin, demande({ coiffeurId: A.coiffeurId, debut }), ip(), MAINTENANT),
    ]);
    expect(resultats.filter((r) => r.ok)).toHaveLength(1);
    const perdant = resultats.find((r) => !r.ok);
    expect(["creneau_pris", "creneau_indisponible"]).toContain(perdant && !perdant.ok ? perdant.erreur : "");
  });

  it("refuse un horaire hors des plages du coiffeur", async () => {
    const r = await creerReservation(admin, demande({ coiffeurId: A.coiffeurId, debut: "2030-01-14T12:00:00Z" }), ip(), MAINTENANT);
    expect(r).toEqual({ ok: false, erreur: "creneau_indisponible" });
  });

  it("client déjà venu (rendez-vous terminé) : confirmé automatiquement", async () => {
    const telephone = `+2290${Math.floor(Math.random() * 1e9)}`;
    const { data: c } = await admin.from("clients").insert({ salon_id: A.salonId, nom: "Habituée", telephone }).select("id").single().throwOnError();
    const passe = new Date("2029-12-01T09:00:00Z");
    await admin.from("rendez_vous").insert({
      salon_id: A.salonId, client_id: c!.id, coiffeur_id: A.coiffeurId, service_id: A.serviceId,
      debut: passe.toISOString(), fin: new Date(passe.getTime() + 3600_000).toISOString(), statut: "termine",
    }).throwOnError();
    const r = await creerReservation(admin, demande({ coiffeurId: A.coiffeurId, debut: "2030-01-16T15:00:00Z", telephone }), ip(), MAINTENANT);
    expect(r.ok && r.valeur.statut).toBe("confirme");
  });

  it("validation manuelle : le rendez-vous est en attente", async () => {
    await admin.from("salons").update({ confirmation_auto: false }).eq("id", A.salonId).throwOnError();
    const r = await creerReservation(admin, demande({ coiffeurId: A.coiffeurId, debut: "2030-01-16T08:00:00Z" }), ip(), MAINTENANT);
    await admin.from("salons").update({ confirmation_auto: true }).eq("id", A.salonId).throwOnError();
    expect(r.ok && r.valeur.statut).toBe("en_attente");
  });

  it("ne remplace pas le nom d'un client déjà connu du salon", async () => {
    // « Client e » (+22990000001) a été créé par le salon dans creerProprietaire.
    const r = await creerReservation(
      admin,
      demande({ coiffeurId: A.coiffeurId, debut: "2030-01-16T09:00:00Z", telephone: "+22990000001", nom: "Autre nom" }),
      ip(),
      MAINTENANT,
    );
    expect(r.ok).toBe(true);
    const { data } = await admin.from("clients").select("nom").eq("id", A.clientId).single();
    expect(data?.nom).toBe("Client e");
  });
});

describe("salon indisponible", () => {
  it("abonnement suspendu : ni créneaux ni réservation", async () => {
    await admin.from("abonnements").update({ statut: "suspendu" }).eq("salon_id", A.salonId).throwOnError();
    const recherche = await rechercherCreneaux(admin, { slug: A.slug, serviceId: A.serviceId, modeleId: null, coiffeurId: null, date: "2030-01-16" }, MAINTENANT);
    const reservation = await creerReservation(admin, demande({ debut: "2030-01-16T13:00:00Z" }), ip(), MAINTENANT);
    await admin.from("abonnements").update({ statut: "essai" }).eq("salon_id", A.salonId).throwOnError();

    expect(recherche).toEqual({ ok: false, erreur: "salon_indisponible" });
    expect(reservation).toEqual({ ok: false, erreur: "salon_indisponible" });
  });

  it("salon désactivé", async () => {
    await admin.from("salons").update({ actif: false }).eq("id", A.salonId).throwOnError();
    const r = await creerReservation(admin, demande({ debut: "2030-01-16T13:00:00Z" }), ip(), MAINTENANT);
    await admin.from("salons").update({ actif: true }).eq("id", A.salonId).throwOnError();
    expect(r).toEqual({ ok: false, erreur: "salon_indisponible" });
  });
});

describe("anti-spam", () => {
  it("au-delà de 10 tentatives par heure depuis la même IP", async () => {
    const meme = ip();
    await admin.from("tentatives_reservation").insert(
      Array.from({ length: 10 }, () => ({ salon_id: A.salonId, ip_hash: meme, created_at: MAINTENANT.toISOString() })),
    ).throwOnError();
    const r = await creerReservation(admin, demande({ debut: "2030-01-16T13:00:00Z" }), meme, MAINTENANT);
    expect(r).toEqual({ ok: false, erreur: "trop_de_tentatives" });
  });

  it("au-delà de 3 rendez-vous à venir pour le même numéro", async () => {
    const telephone = "+2290199887766";
    for (const heure of ["T10:00", "T11:00", "T12:00"]) {
      const r = await creerReservation(admin, demande({ coiffeurId: A.coiffeurId, telephone, debut: `2030-01-16${heure}:00Z` }), ip(), MAINTENANT);
      expect(r.ok).toBe(true);
    }
    const r = await creerReservation(admin, demande({ coiffeurId: A.coiffeurId, telephone, debut: "2030-01-16T14:00:00Z" }), ip(), MAINTENANT);
    expect(r).toEqual({ ok: false, erreur: "trop_de_rendez_vous" });
  });
});

describe("lien client (token)", () => {
  // Vendredi 2030-01-18, coiffeur principal 09:00-18:00 local (08:00-17:00 UTC).
  async function reserver(debut: string) {
    const r = await creerReservation(admin, demande({ coiffeurId: A.coiffeurId, debut }), ip(), MAINTENANT);
    if (!r.ok) throw new Error(r.erreur);
    return r.valeur.token;
  }

  it("le lien n'est valable qu'avec l'adresse de son salon", async () => {
    const token = await reserver("2030-01-18T08:00:00Z");
    expect((await rdvParToken(admin, A.slug, token, MAINTENANT))?.service).toBe("Tresses");
    expect(await rdvParToken(admin, B.slug, token, MAINTENANT)).toBeNull();
    expect(await rdvParToken(admin, A.slug, randomUUID(), MAINTENANT)).toBeNull();
    expect(await rdvParToken(admin, A.slug, "pas-un-uuid", MAINTENANT)).toBeNull();
  });

  it("annulation, puis plus rien à annuler", async () => {
    const token = await reserver("2030-01-18T10:00:00Z");
    expect((await annulerParToken(admin, A.slug, token, MAINTENANT)).ok).toBe(true);
    expect(await annulerParToken(admin, A.slug, token, MAINTENANT)).toEqual({ ok: false, erreur: "rdv_introuvable" });
    expect((await rdvParToken(admin, A.slug, token, MAINTENANT))?.statut).toBe("annule");
  });

  it("refuse l'annulation moins de 6 h avant le rendez-vous", async () => {
    const token = await reserver("2030-01-18T12:00:00Z");
    const troisHeuresAvant = new Date("2030-01-18T09:00:00Z");
    expect(await annulerParToken(admin, A.slug, token, troisHeuresAvant)).toEqual({ ok: false, erreur: "modification_impossible" });
    expect((await rdvParToken(admin, A.slug, token, troisHeuresAvant))?.modifiable).toBe(false);
  });

  it("déplacement vers un créneau libre, y compris en chevauchant l'ancien horaire", async () => {
    // 15:00-16:00 local, déplacé à 15:30-16:30 : chevauche son propre ancien horaire.
    const token = await reserver("2030-01-18T14:00:00Z");
    const r = await deplacerParToken(admin, A.slug, token, "2030-01-18T14:30:00Z", MAINTENANT);
    expect(r.ok && local(r.valeur.debut)).toBe("Fri 15:30");
  });

  it("refuse un déplacement vers un créneau occupé ou hors horaires", async () => {
    const token = await reserver("2030-01-18T16:00:00Z"); // 17:00-18:00 local
    // 09:00 local est pris par le premier test de ce groupe.
    expect(await deplacerParToken(admin, A.slug, token, "2030-01-18T08:00:00Z", MAINTENANT)).toEqual({
      ok: false,
      erreur: "creneau_indisponible",
    });
    expect(await deplacerParToken(admin, A.slug, token, "2030-01-18T20:00:00Z", MAINTENANT)).toEqual({
      ok: false,
      erreur: "creneau_indisponible",
    });
  });
});
