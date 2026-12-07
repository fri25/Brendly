import { describe, expect, it } from "vitest";
import { buildWhatsAppLink, messageWhatsApp, normaliserNumeroWhatsApp, quandRelatif, typeSelonStatut } from "@/lib/whatsapp";

describe("normaliserNumeroWhatsApp", () => {
  it("numéro local béninois à 10 chiffres", () => {
    expect(normaliserNumeroWhatsApp("01 57 86 69 59")).toBe("2290157866959");
    expect(normaliserNumeroWhatsApp("0157866959")).toBe("2290157866959");
    expect(normaliserNumeroWhatsApp("01.57.86.69.59")).toBe("2290157866959");
  });

  it("numéro déjà préfixé par +229, 00229 ou 229", () => {
    expect(normaliserNumeroWhatsApp("+229 01 98 35 38 85")).toBe("2290198353885");
    expect(normaliserNumeroWhatsApp("+229 0198353885")).toBe("2290198353885");
    expect(normaliserNumeroWhatsApp("00229 01 98 35 38 85")).toBe("2290198353885");
    expect(normaliserNumeroWhatsApp("2290198353885")).toBe("2290198353885");
  });

  it("ancien numéro à 8 chiffres : « 01 » ajouté devant", () => {
    expect(normaliserNumeroWhatsApp("97 00 00 00")).toBe("2290197000000");
    expect(normaliserNumeroWhatsApp("+229 97 00 00 00")).toBe("2290197000000");
    expect(normaliserNumeroWhatsApp("22997000000")).toBe("2290197000000");
  });

  it("numéro étranger conservé", () => {
    expect(normaliserNumeroWhatsApp("+33 6 12 34 56 78")).toBe("33612345678");
  });

  it("refuse les saisies inexploitables", () => {
    expect(normaliserNumeroWhatsApp("")).toBeNull();
    expect(normaliserNumeroWhatsApp(null)).toBeNull();
    expect(normaliserNumeroWhatsApp("abc")).toBeNull();
    expect(normaliserNumeroWhatsApp("12345")).toBeNull();
    expect(normaliserNumeroWhatsApp("02 57 86 69 59")).toBeNull();
  });
});

describe("buildWhatsAppLink", () => {
  it("encode le message", () => {
    expect(buildWhatsAppLink("01 57 86 69 59", "Bonjour Awa, à demain ? & merci")).toBe(
      "https://wa.me/2290157866959?text=Bonjour%20Awa%2C%20%C3%A0%20demain%20%3F%20%26%20merci",
    );
  });
  it("null si le numéro est invalide", () => {
    expect(buildWhatsAppLink("abc", "x")).toBeNull();
  });
});

describe("messages WhatsApp", () => {
  // Samedi 12 décembre 2026, 10:00 à Cotonou (UTC+1).
  const base = {
    client: "Fatou Bintou Kossi",
    salon: "Awa Beauté",
    service: "Tresses africaines (test)",
    coiffeur: "Awa",
    debut: "2026-12-12T09:00:00Z",
    fuseau: "Africa/Porto-Novo",
    lien: "https://brendly.vercel.app/r/k7mq2xpa9c4z",
    adresse: "Rue 123, Akpakpa",
    ville: "Cotonou",
  };

  it("confirmation : prénom, date, heure, coiffeur, lien, accents", () => {
    expect(messageWhatsApp("confirmation", base)).toBe(
      "Bonjour Fatou, votre rendez-vous chez Awa Beauté est confirmé ✅ : Tresses africaines (test) le samedi 12 décembre à 10h00 avec Awa. " +
        "Pour annuler ou déplacer : https://brendly.vercel.app/r/k7mq2xpa9c4z. À bientôt !",
    );
  });

  it("rappel : demain / aujourd'hui selon le fuseau du salon, avec l'adresse", () => {
    const veille = messageWhatsApp("rappel", { ...base, maintenant: new Date("2026-12-11T20:00:00Z") });
    expect(veille).toContain("rendez-vous demain à 10h00 chez Awa Beauté pour Tresses africaines (test).");
    expect(veille).toContain("Adresse : Rue 123, Akpakpa, Cotonou.");
    expect(veille).toContain("Un empêchement ? https://brendly.vercel.app/r/k7mq2xpa9c4z");
    // 23h30 UTC le 11 = 00h30 le 12 à Cotonou : c'est déjà le jour même.
    expect(quandRelatif({ ...base, maintenant: new Date("2026-12-11T23:30:00Z") })).toBe("aujourd'hui");
    expect(quandRelatif({ ...base, maintenant: new Date("2026-12-08T10:00:00Z") })).toBe("le samedi 12 décembre");
  });

  it("rappel sans adresse : pas de ligne vide", () => {
    const texte = messageWhatsApp("rappel", { ...base, adresse: null, ville: null, maintenant: new Date("2026-12-11T20:00:00Z") });
    expect(texte).not.toContain("Adresse");
  });

  it("demande en attente", () => {
    expect(messageWhatsApp("demande", base)).toBe(
      "Bonjour Fatou, nous avons bien reçu votre demande pour Tresses africaines (test) le samedi 12 décembre à 10h00. " +
        "Nous vous confirmons très vite. Suivi : https://brendly.vercel.app/r/k7mq2xpa9c4z",
    );
  });

  it("client sans nom : « Bonjour » seul", () => {
    expect(messageWhatsApp("demande", { ...base, client: "  " })).toMatch(/^Bonjour, nous avons/);
  });

  it("message choisi selon le statut", () => {
    expect(typeSelonStatut("en_attente")).toBe("demande");
    expect(typeSelonStatut("confirme")).toBe("rappel");
    expect(typeSelonStatut("annule")).toBeNull();
  });
});
