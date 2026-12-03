import { describe, expect, it } from "vitest";
import { blocageReservation } from "@/lib/preparation";

const coiffeur = (services: string[], nbPlages = 6, actif = true) => ({ actif, services, nbPlages });

describe("blocageReservation", () => {
  it("salon vide : il faut d'abord un service", () => {
    expect(blocageReservation({ servicesActifs: [], coiffeurs: [] })).toBe("service");
  });

  it("des services mais aucun coiffeur actif", () => {
    expect(blocageReservation({ servicesActifs: ["s1"], coiffeurs: [] })).toBe("coiffeur");
    expect(blocageReservation({ servicesActifs: ["s1"], coiffeurs: [coiffeur(["s1"], 6, false)] })).toBe("coiffeur");
  });

  it("des coiffeurs actifs mais aucun ne réalise un service actif", () => {
    expect(blocageReservation({ servicesActifs: ["s1"], coiffeurs: [coiffeur([])] })).toBe("liaison");
    expect(blocageReservation({ servicesActifs: ["s1"], coiffeurs: [coiffeur(["s-inactif"])] })).toBe("liaison");
  });

  it("le coiffeur qui réalise le service n'a pas d'horaires", () => {
    expect(blocageReservation({ servicesActifs: ["s1"], coiffeurs: [coiffeur(["s1"], 0), coiffeur([], 6)] })).toBe("horaires");
  });

  it("au moins un coiffeur actif, qualifié et avec des horaires : réservable", () => {
    expect(blocageReservation({ servicesActifs: ["s1"], coiffeurs: [coiffeur(["s1"], 0), coiffeur(["s1"], 3)] })).toBeNull();
  });
});
