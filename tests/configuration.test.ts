import { describe, expect, it } from "vitest";
import { formaterDuree, formaterPrix } from "@/lib/format";
import { premierChevauchement, trierPlages } from "@/lib/horaires";
import { estCheminPhotoValide } from "@/lib/photos";
import {
  schemaCoiffeur,
  schemaFermeture,
  schemaIndisponibilite,
  schemaModele,
  schemaPlages,
  schemaService,
} from "@/lib/validation";

const SALON = "11111111-1111-4111-8111-111111111111";
const AUTRE = "22222222-2222-4222-8222-222222222222";
const FICHIER = "33333333-3333-4333-8333-333333333333";

describe("plages horaires", () => {
  it("détecte un chevauchement le même jour", () => {
    expect(
      premierChevauchement([
        { jour: 1, debut: "09:00", fin: "13:00" },
        { jour: 1, debut: "12:00", fin: "18:00" },
      ]),
    ).not.toBeNull();
  });

  it("accepte des plages qui se touchent ou des jours différents", () => {
    expect(
      premierChevauchement([
        { jour: 1, debut: "09:00", fin: "12:00" },
        { jour: 1, debut: "12:00", fin: "18:00" },
        { jour: 2, debut: "10:00", fin: "11:00" },
      ]),
    ).toBeNull();
  });

  it("trie du lundi au dimanche", () => {
    const triees = trierPlages([
      { jour: 0, debut: "10:00", fin: "12:00" },
      { jour: 1, debut: "14:00", fin: "18:00" },
      { jour: 1, debut: "09:00", fin: "12:00" },
    ]);
    expect(triees.map((p) => `${p.jour}-${p.debut}`)).toEqual(["1-09:00", "1-14:00", "0-10:00"]);
  });

  it("le schéma refuse une plage inversée, une heure invalide et un chevauchement", () => {
    expect(schemaPlages.safeParse([{ jour: 1, debut: "18:00", fin: "09:00" }]).success).toBe(false);
    expect(schemaPlages.safeParse([{ jour: 1, debut: "25:00", fin: "26:00" }]).success).toBe(false);
    expect(schemaPlages.safeParse([{ jour: 7, debut: "09:00", fin: "10:00" }]).success).toBe(false);
    expect(
      schemaPlages.safeParse([
        { jour: 1, debut: "09:00", fin: "13:00" },
        { jour: 1, debut: "12:00", fin: "18:00" },
      ]).success,
    ).toBe(false);
    expect(schemaPlages.safeParse([]).success).toBe(true);
  });
});

describe("schéma service", () => {
  const base = { nom: "Tresses", categorie: "", description: "", dureeMin: "90", prix: "5 000", actif: true, coiffeurs: [] };

  it("accepte un prix saisi en français et vide les champs facultatifs", () => {
    const r = schemaService.parse(base);
    expect(r.prix).toBe(5000);
    expect(r.dureeMin).toBe(90);
    expect(r.categorie).toBeNull();
    expect(schemaService.parse({ ...base, prix: "2500,50" }).prix).toBe(2500.5);
  });

  it("refuse une durée hors limites, un prix négatif ou un coiffeur non uuid", () => {
    expect(schemaService.safeParse({ ...base, dureeMin: "0" }).success).toBe(false);
    expect(schemaService.safeParse({ ...base, dureeMin: "1000" }).success).toBe(false);
    expect(schemaService.safeParse({ ...base, prix: "-5" }).success).toBe(false);
    expect(schemaService.safeParse({ ...base, prix: "abc" }).success).toBe(false);
    expect(schemaService.safeParse({ ...base, coiffeurs: ["1 or 1=1"] }).success).toBe(false);
  });
});

describe("schéma coiffeur", () => {
  it("découpe et dédoublonne les spécialités", () => {
    const r = schemaCoiffeur.parse({
      nom: "Awa",
      specialites: "tresses, locks , tresses,,",
      photo: "",
      actif: true,
      services: [],
    });
    expect(r.specialites).toEqual(["tresses", "locks"]);
    expect(r.photo).toBeNull();
  });
});

describe("schéma modèle", () => {
  const base = { titre: "Knotless", description: "", serviceId: "", prix: "", dureeMin: "", actif: true, photos: [] };

  it("prix et durée facultatifs", () => {
    const r = schemaModele.parse(base);
    expect(r.prix).toBeNull();
    expect(r.dureeMin).toBeNull();
    expect(r.serviceId).toBeNull();
  });

  it("refuse plus de 6 photos", () => {
    expect(schemaModele.safeParse({ ...base, photos: Array(7).fill("x") }).success).toBe(false);
  });
});

describe("indisponibilités et fermetures", () => {
  it("la fin doit être après le début", () => {
    const ok = { dateDebut: "2030-01-10", heureDebut: "12:00", dateFin: "2030-01-10", heureFin: "13:00", motif: "" };
    expect(schemaIndisponibilite.safeParse(ok).success).toBe(true);
    expect(schemaIndisponibilite.safeParse({ ...ok, heureFin: "11:00" }).success).toBe(false);
    expect(schemaIndisponibilite.safeParse({ ...ok, dateFin: "2030-01-12", heureFin: "08:00" }).success).toBe(true);
  });

  it("une fermeture d'un seul jour est valide", () => {
    expect(schemaFermeture.safeParse({ dateDebut: "2030-08-01", dateFin: "2030-08-01", motif: "" }).success).toBe(true);
    expect(schemaFermeture.safeParse({ dateDebut: "2030-08-02", dateFin: "2030-08-01", motif: "" }).success).toBe(false);
  });
});

describe("chemins de photos", () => {
  it("n'accepte que le dossier du salon et le bon sous-dossier", () => {
    expect(estCheminPhotoValide(`${SALON}/modeles/${FICHIER}.webp`, SALON, "modeles")).toBe(true);
    expect(estCheminPhotoValide(`${AUTRE}/modeles/${FICHIER}.webp`, SALON, "modeles")).toBe(false);
    expect(estCheminPhotoValide(`${SALON}/coiffeurs/${FICHIER}.webp`, SALON, "modeles")).toBe(false);
    expect(estCheminPhotoValide(`${SALON}/modeles/../${AUTRE}/x.webp`, SALON, "modeles")).toBe(false);
    expect(estCheminPhotoValide(`${SALON}/modeles/${FICHIER}.html`, SALON, "modeles")).toBe(false);
  });
});

describe("formatage", () => {
  it("formate les durées", () => {
    expect(formaterDuree(45)).toBe("45 min");
    expect(formaterDuree(90)).toBe("1 h 30");
    expect(formaterDuree(120)).toBe("2 h");
  });

  it("formate les prix en FCFA sans décimales", () => {
    expect(formaterPrix(5000, "XOF").replace(/\s/g, " ")).toMatch(/5 000/);
    expect(formaterPrix(null)).toBe("");
  });
});
