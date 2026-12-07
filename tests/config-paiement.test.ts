import { describe, expect, it } from "vitest";
import { comptesConfigures, comptesPaiementAffiches } from "@/lib/config-paiement";

describe("numéros de paiement de l'abonnement", () => {
  it("valeurs par défaut : MTN et Moov, numéros normalisés, titulaire", () => {
    const comptes = comptesConfigures({});
    expect(comptes.map((c) => [c.moyen, c.numero])).toEqual([
      ["mtn_momo", "+2290157866959"],
      ["moov_money", "+2290198353885"],
    ]);
    expect(comptes.every((c) => c.beneficiaire === "YEMADJE ELFRIDA MELVINE FLEUR SEDJRO")).toBe(true);
  });

  it("les variables d'environnement remplacent les valeurs par défaut", () => {
    const comptes = comptesConfigures({
      PAIEMENT_TITULAIRE: "Brendly SARL",
      PAIEMENT_MTN_NUMERO: "", // vide : MTN retiré
      PAIEMENT_CELTIIS_NUMERO: "01 40 00 00 00",
      PAIEMENT_CELTIIS_USSD: "pas un code",
    });
    expect(comptes.map((c) => c.moyen)).toEqual(["moov_money", "celtiis_cash"]);
    expect(comptes[1]).toEqual({ moyen: "celtiis_cash", numero: "+2290140000000", beneficiaire: "Brendly SARL", ussd: null });
  });

  it("les comptes saisis par l'admin priment ; sinon la configuration", () => {
    const admin = [{ moyen: "mtn_momo" as const, numero: "+2290100000000", beneficiaire: "X", ussd: null }];
    expect(comptesPaiementAffiches(admin, {})).toBe(admin);
    expect(comptesPaiementAffiches([], {})).toHaveLength(2);
  });

  it("aucun numéro configuré : liste vide (message de repli sur la page)", () => {
    expect(comptesPaiementAffiches([], { PAIEMENT_MTN_NUMERO: "", PAIEMENT_MOOV_NUMERO: "" })).toEqual([]);
  });
});
