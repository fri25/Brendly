import { describe, expect, it } from "vitest";
import { formatInTimeZone } from "date-fns-tz";
import {
  calculerCreneaux,
  choisirSansPreference,
  intersecter,
  soustraire,
  type ParametresCreneaux,
} from "@/lib/creneaux";
import { normaliserTelephone } from "@/lib/telephone";

// 2030-01-14 est un lundi (jour 1). Africa/Porto-Novo = UTC+1, sans heure d'été.
const LUNDI = "2030-01-14";
const FUSEAU = "Africa/Porto-Novo";
const AVANT = new Date("2030-01-01T00:00:00Z");
/** Salon ouvert toute la journée, tous les jours : seuls les horaires des coiffeurs comptent. */
const TOUJOURS_OUVERT = Array.from({ length: 7 }, (_, jour) => ({ jour, debut: "00:00", fin: "23:59" }));

function heures(params: Partial<ParametresCreneaux> & Pick<ParametresCreneaux, "coiffeurs">, fuseau = FUSEAU) {
  return calculerCreneaux({
    date: LUNDI,
    fuseau,
    dureeMin: 60,
    maintenant: AVANT,
    horairesSalon: TOUJOURS_OUVERT,
    fermetures: [],
    ...params,
  }).map((c) => `${c.coiffeurId}@${formatInTimeZone(c.debut, fuseau, "HH:mm")}`);
}

const awa = (occupations: ParametresCreneaux["coiffeurs"][number]["occupations"] = [], debut = "09:00", fin = "12:00") => ({
  id: "awa",
  horaires: [{ jour: 1, debut, fin }],
  occupations,
});

describe("calculerCreneaux", () => {
  it("journée vide : créneaux toutes les 30 min, le dernier finit à la fermeture", () => {
    expect(heures({ coiffeurs: [awa()] })).toEqual(["awa@09:00", "awa@09:30", "awa@10:00", "awa@10:30", "awa@11:00"]);
  });

  it("salon sans aucun horaire d'ouverture : aucun créneau, même si le coiffeur travaille", () => {
    expect(heures({ horairesSalon: [], coiffeurs: [awa()] })).toEqual([]);
  });

  it("aucun horaire ce jour-là : aucun créneau", () => {
    expect(heures({ date: "2030-01-15", coiffeurs: [awa()] })).toEqual([]);
  });

  it("pause (indisponibilité) au milieu de la matinée", () => {
    // 10:00-10:30 heure locale = 09:00-09:30 UTC
    const pause = { debut: "2030-01-14T09:00:00Z", fin: "2030-01-14T09:30:00Z" };
    expect(heures({ coiffeurs: [awa([pause])] })).toEqual(["awa@09:00", "awa@10:30", "awa@11:00"]);
  });

  it("congé sur toute la journée", () => {
    const conge = { debut: "2030-01-13T23:00:00Z", fin: "2030-01-15T23:00:00Z" };
    expect(heures({ coiffeurs: [awa([conge])] })).toEqual([]);
  });

  it("rendez-vous existant : le créneau suivant démarre juste après", () => {
    // rdv 09:00-09:45 local
    const rdv = { debut: "2030-01-14T08:00:00Z", fin: "2030-01-14T08:45:00Z" };
    expect(heures({ coiffeurs: [awa([rdv])] })).toEqual(["awa@09:45", "awa@10:00", "awa@10:30", "awa@11:00"]);
  });

  it("service plus long que le temps restant", () => {
    expect(heures({ dureeMin: 150, coiffeurs: [awa()] })).toEqual(["awa@09:00", "awa@09:30"]);
    expect(heures({ dureeMin: 240, coiffeurs: [awa()] })).toEqual([]);
  });

  it("plusieurs plages dans la journée", () => {
    const c = { id: "awa", horaires: [{ jour: 1, debut: "09:00", fin: "10:00" }, { jour: 1, debut: "14:00", fin: "15:30" }], occupations: [] };
    expect(heures({ coiffeurs: [c] })).toEqual(["awa@09:00", "awa@14:00", "awa@14:30"]);
  });

  it("limité aux horaires d'ouverture du salon", () => {
    expect(heures({ horairesSalon: [{ jour: 1, debut: "10:00", fin: "18:00" }], coiffeurs: [awa()] })).toEqual([
      "awa@10:00",
      "awa@10:30",
      "awa@11:00",
    ]);
  });

  it("salon fermé ce jour-là par ses horaires d'ouverture", () => {
    expect(heures({ horairesSalon: [{ jour: 2, debut: "09:00", fin: "18:00" }], coiffeurs: [awa()] })).toEqual([]);
  });

  it("fermeture exceptionnelle du salon", () => {
    expect(heures({ fermetures: [{ date_debut: "2030-01-13", date_fin: "2030-01-14" }], coiffeurs: [awa()] })).toEqual([]);
  });

  it("délai minimum de réservation", () => {
    // maintenant = 07:30 local (06:30 UTC), délai 2 h → premier créneau à 09:30
    expect(
      heures({ maintenant: new Date("2030-01-14T06:30:00Z"), delaiMinH: 2, coiffeurs: [awa()] }),
    ).toEqual(["awa@09:30", "awa@10:00", "awa@10:30", "awa@11:00"]);
  });

  it("jamais de créneau dans le passé, même sans délai (saisie par le salon)", () => {
    expect(heures({ maintenant: new Date("2030-01-14T09:10:00Z"), coiffeurs: [awa()] })).toEqual(["awa@10:30", "awa@11:00"]);
  });

  it("délai maximum de réservation", () => {
    expect(heures({ maintenant: new Date("2030-01-01T00:00:00Z"), delaiMaxJ: 7, coiffeurs: [awa()] })).toEqual([]);
    expect(heures({ maintenant: new Date("2030-01-01T00:00:00Z"), delaiMaxJ: 60, coiffeurs: [awa()] })).toHaveLength(5);
  });

  it("changement d'heure (Europe/Paris, passage à l'heure d'été le 31 mars 2030)", () => {
    const dimanche = { id: "awa", horaires: [{ jour: 0, debut: "09:00", fin: "11:00" }], occupations: [] };
    const creneaux = calculerCreneaux({
      date: "2030-03-31",
      fuseau: "Europe/Paris",
      dureeMin: 60,
      maintenant: AVANT,
      horairesSalon: TOUJOURS_OUVERT,
      fermetures: [],
      coiffeurs: [dimanche],
    });
    // 09:00 heure d'été = 07:00 UTC (et non 08:00)
    expect(creneaux.map((c) => c.debut.toISOString())).toEqual([
      "2030-03-31T07:00:00.000Z",
      "2030-03-31T07:30:00.000Z",
      "2030-03-31T08:00:00.000Z",
    ]);
  });
});

describe("sans préférence", () => {
  it("attribue le coiffeur le moins chargé, un créneau par heure", () => {
    const coiffeurs = [awa(), { id: "binta", horaires: [{ jour: 1, debut: "09:00", fin: "11:00" }], occupations: [] }];
    const creneaux = calculerCreneaux({
      date: LUNDI, fuseau: FUSEAU, dureeMin: 60, maintenant: AVANT, horairesSalon: TOUJOURS_OUVERT, fermetures: [], coiffeurs,
    });
    const choisis = choisirSansPreference(creneaux, new Map([["awa", 3], ["binta", 1]]));
    expect(choisis.map((c) => `${c.coiffeurId}@${formatInTimeZone(c.debut, FUSEAU, "HH:mm")}`)).toEqual([
      "binta@09:00",
      "binta@09:30",
      "binta@10:00",
      "awa@10:30", // binta n'est plus disponible pour 1 h
      "awa@11:00",
    ]);
  });
});

describe("opérations sur les intervalles", () => {
  it("intersection et soustraction", () => {
    expect(intersecter([{ debut: 0, fin: 10 }], [{ debut: 5, fin: 20 }])).toEqual([{ debut: 5, fin: 10 }]);
    expect(soustraire([{ debut: 0, fin: 10 }], [{ debut: 2, fin: 4 }, { debut: 8, fin: 12 }])).toEqual([
      { debut: 0, fin: 2 },
      { debut: 4, fin: 8 },
    ]);
  });
});

describe("normaliserTelephone", () => {
  it("ajoute l'indicatif +229 aux numéros locaux", () => {
    expect(normaliserTelephone("01 23 45 67 89")).toBe("+2290123456789");
    expect(normaliserTelephone("+229 01 23 45 67 89")).toBe("+2290123456789");
    expect(normaliserTelephone("00229 0123456789")).toBe("+2290123456789");
    expect(normaliserTelephone("+33 6 12 34 56 78")).toBe("+33612345678");
  });
  it("refuse les saisies invalides", () => {
    expect(normaliserTelephone("abc")).toBeNull();
    expect(normaliserTelephone("12")).toBeNull();
  });
});
