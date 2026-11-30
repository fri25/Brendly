import { describe, expect, it } from "vitest";
import {
  dateSuspension,
  joursRestants,
  nouvellePeriode,
  rappelEcheanceDu,
  statutAttendu,
  type EtatAbonnement,
} from "@/lib/abonnement";

const GRACE = 5;
const j = (iso: string) => new Date(iso);
const essai = (fin: string): EtatAbonnement => ({ statut: "essai", essai_fin: fin, periode_fin: null });
const actif = (fin: string): EtatAbonnement => ({ statut: "actif", essai_fin: "2030-01-01T00:00:00Z", periode_fin: fin });

describe("statutAttendu", () => {
  it("essai en cours : inchangé", () => {
    expect(statutAttendu(essai("2030-02-01T00:00:00Z"), j("2030-01-20T00:00:00Z"), GRACE)).toBe("essai");
  });

  it("fin de l'essai : en retard pendant la grâce, puis suspendu", () => {
    const a = essai("2030-02-01T00:00:00Z");
    expect(statutAttendu(a, j("2030-02-01T00:00:00Z"), GRACE)).toBe("en_retard");
    expect(statutAttendu(a, j("2030-02-05T23:59:00Z"), GRACE)).toBe("en_retard");
    expect(statutAttendu(a, j("2030-02-06T00:00:00Z"), GRACE)).toBe("suspendu");
  });

  it("rattrape un cron manqué : essai expiré depuis longtemps → suspendu directement", () => {
    expect(statutAttendu(essai("2030-02-01T00:00:00Z"), j("2030-03-01T00:00:00Z"), GRACE)).toBe("suspendu");
  });

  it("période payée : même chemin", () => {
    const a = actif("2030-03-01T00:00:00Z");
    expect(statutAttendu(a, j("2030-02-15T00:00:00Z"), GRACE)).toBe("actif");
    expect(statutAttendu({ ...a, statut: "en_retard" }, j("2030-03-02T00:00:00Z"), GRACE)).toBe("en_retard");
    expect(statutAttendu({ ...a, statut: "en_retard" }, j("2030-03-07T00:00:00Z"), GRACE)).toBe("suspendu");
  });

  it("échéance repoussée pendant le retard : retour à l'essai (jamais payé) ou à l'actif", () => {
    const maintenant = j("2030-02-03T00:00:00Z");
    expect(statutAttendu({ ...essai("2030-02-20T00:00:00Z"), statut: "en_retard" }, maintenant, GRACE)).toBe("essai");
    expect(statutAttendu({ ...actif("2030-02-20T00:00:00Z"), statut: "en_retard" }, maintenant, GRACE)).toBe("actif");
  });

  it("une suspension n'est levée que par un paiement", () => {
    expect(statutAttendu({ ...actif("2031-01-01T00:00:00Z"), statut: "suspendu" }, j("2030-01-01T00:00:00Z"), GRACE)).toBe("suspendu");
  });

  it("délai de grâce paramétrable (0 jour = suspension immédiate)", () => {
    expect(statutAttendu(essai("2030-02-01T00:00:00Z"), j("2030-02-01T00:00:00Z"), 0)).toBe("suspendu");
  });

  it("date de suspension", () => {
    expect(dateSuspension(essai("2030-02-01T00:00:00Z"), GRACE)?.toISOString()).toBe("2030-02-06T00:00:00.000Z");
  });
});

describe("rappel d'échéance (J-3)", () => {
  const a = essai("2030-02-10T00:00:00Z");
  it("dans les 3 jours avant l'échéance seulement", () => {
    expect(rappelEcheanceDu(a, j("2030-02-06T00:00:00Z"))).toBe(false);
    expect(rappelEcheanceDu(a, j("2030-02-07T00:00:00Z"))).toBe(true);
    expect(rappelEcheanceDu(a, j("2030-02-09T23:00:00Z"))).toBe(true);
    expect(rappelEcheanceDu(a, j("2030-02-10T00:00:00Z"))).toBe(false);
  });
  it("pas pour un salon déjà en retard ou suspendu", () => {
    expect(rappelEcheanceDu({ ...a, statut: "en_retard" }, j("2030-02-08T00:00:00Z"))).toBe(false);
  });
});

describe("nouvellePeriode", () => {
  const maintenant = j("2030-01-20T10:00:00Z");

  it("pendant l'essai : la période payée commence à la fin de l'essai", () => {
    const p = nouvellePeriode(essai("2030-01-31T00:00:00Z"), maintenant);
    expect(p.debut.toISOString()).toBe("2030-01-31T00:00:00.000Z");
    expect(p.fin.toISOString()).toBe("2030-02-28T00:00:00.000Z"); // fin de mois gérée
  });

  it("abonnement actif payé en avance : prolonge la période en cours", () => {
    const p = nouvellePeriode(actif("2030-02-15T00:00:00Z"), maintenant);
    expect(p.debut.toISOString()).toBe("2030-02-15T00:00:00.000Z");
    expect(p.fin.toISOString()).toBe("2030-03-15T00:00:00.000Z");
  });

  it("en retard : repart de l'échéance passée (la grâce n'est pas offerte)", () => {
    const p = nouvellePeriode({ ...actif("2030-01-17T00:00:00Z"), statut: "en_retard" }, maintenant);
    expect(p.debut.toISOString()).toBe("2030-01-17T00:00:00.000Z");
    expect(p.fin.toISOString()).toBe("2030-02-17T00:00:00.000Z");
  });

  it("suspendu : repart d'aujourd'hui", () => {
    const p = nouvellePeriode({ ...actif("2029-12-01T00:00:00Z"), statut: "suspendu" }, maintenant);
    expect(p.debut).toEqual(maintenant);
    expect(p.fin.toISOString()).toBe("2030-02-20T10:00:00.000Z");
  });

  it("essai déjà expiré mais pas encore traité par le cron : repart d'aujourd'hui", () => {
    const p = nouvellePeriode(essai("2030-01-10T00:00:00Z"), maintenant);
    expect(p.debut).toEqual(maintenant);
  });
});

describe("joursRestants", () => {
  it("arrondi au jour supérieur, jamais négatif", () => {
    expect(joursRestants(essai("2030-01-22T00:00:00Z"), j("2030-01-20T10:00:00Z"))).toBe(2);
    expect(joursRestants(essai("2030-01-10T00:00:00Z"), j("2030-01-20T10:00:00Z"))).toBe(0);
  });
});
