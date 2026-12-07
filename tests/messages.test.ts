import { describe, expect, it } from "vitest";
import { MESSAGES, composerMessage, court, estGsm7, messageEcheance, nombreSegments, versGsm7, type CleMessage } from "@/lib/messages";

describe("versGsm7", () => {
  it("conserve é, è, à, ù et remplace les caractères hors GSM-7", () => {
    expect(versGsm7("Confirmé à l'heure, où ?")).toBe("Confirmé à l'heure, où ?");
    // Dans « côté », seul le ô sort de GSM-7 : le é est conservé.
    expect(versGsm7("Reçu, fenêtre, maître, côté, cœur")).toBe("Recu, fenetre, maitre, coté, coeur");
    expect(versGsm7("« Salon Âme » – 10 €")).toBe('" Salon Ame " - 10 ');
    expect(versGsm7("Prêt à")).toBe("Pret à");
  });

  it("le résultat est toujours en GSM-7", () => {
    expect(estGsm7(versGsm7("Ŝalon Ĉoiffure 日本 💇‍♀️ Æsthétique"))).toBe(true);
  });
});

describe("court", () => {
  it("laisse un nom court intact", () => {
    expect(court("Coupe", 20)).toBe("Coupe");
    expect(court("Tresses africaines (test)", 25)).toBe("Tresses africaines (test)");
  });
  it("coupe au dernier mot entier, avec « … »", () => {
    expect(court("Tresses africaines (test)", 20)).toBe("Tresses africaines…");
    expect(court("Coupe - brushing et soin profond", 10)).toBe("Coupe…");
    expect(court("Coupe (enfant) et brushing complet", 20)).toBe("Coupe (enfant) et…");
  });
  it("jamais de parenthèse ouverte ni de ponctuation orpheline", () => {
    expect(court("Tresses (longues avec mèches)", 20)).toBe("Tresses…");
    expect(court("Tresses africaines .", 19)).toBe("Tresses africaines…");
    const noms = ["Tresses africaines (test)", "Nattes (collées, enfant) + perles", "Coupe homme (dégradé) - barbe", "Soin (kératine)"];
    for (const nom of noms) {
      for (let max = 6; max <= 35; max++) {
        const r = court(nom, max);
        expect(r.length, r).toBeLessThanOrEqual(max);
        expect((r.match(/\(/g) ?? []).length, r).toBe((r.match(/\)/g) ?? []).length);
        expect(r, r).not.toMatch(/[\s.,(\-–]…$|\s\.$/);
      }
    }
  });
  it("mot unique trop long : coupé au milieu", () => {
    expect(court("Knotlessboxbraidslongues", 10)).toBe("Knotlessb…");
  });
});

describe("nombreSegments", () => {
  it("160 caractères = 1 SMS, au-delà 153 par segment", () => {
    expect(nombreSegments("a".repeat(160))).toBe(1);
    expect(nombreSegments("a".repeat(161))).toBe(2);
    expect(nombreSegments("a".repeat(306))).toBe(2);
    expect(nombreSegments("a".repeat(307))).toBe(3);
  });
});

describe("modèles de messages", () => {
  // Cas défavorable : noms longs et nom de domaine long.
  const contexte = {
    salon: "Institut de Beauté Chez Maman Aïcha et Filles",
    fuseau: "Africa/Porto-Novo",
    debut: "2030-01-14T08:00:00Z",
    service: "Tresses knotless longues avec mèches",
    coiffeur: "Marie-Françoise Houngbédji",
    client: "Fatoumata Bintou Kossi-Adjovi",
    lien: "https://brendly.africa/r/k7mq2xpa9c4z",
  };

  for (const cle of Object.keys(MESSAGES) as CleMessage[]) {
    it(`${cle} : GSM-7 et un seul SMS`, () => {
      const texte = composerMessage(cle, contexte);
      expect(estGsm7(texte), texte).toBe(true);
      expect(nombreSegments(texte), `${texte.length} caractères : ${texte}`).toBe(1);
    });
  }

  it("nom de service avec parenthèses : complet, après un tiret, sans parenthèses imbriquées", () => {
    const court = { ...contexte, salon: "Awa Beauté", service: "Tresses africaines (test)" };
    // Email : accents conservés.
    expect(MESSAGES.demande(court)).toContain("Awa Beauté : demande reçue, RDV le lun. 14/01 à 09:00 – Tresses africaines (test). Le salon va confirmer.");
    // SMS : GSM-7 (ç → c, – → -), un seul SMS.
    const sms = composerMessage("demande", court);
    expect(sms).toContain("demande recue, RDV le lun. 14/01 à 09:00 - Tresses africaines (test). Le salon");
    expect(nombreSegments(sms)).toBe(1);
  });

  it("nom de service trop long : coupé au mot avec « … », sans « …. »", () => {
    const texte = MESSAGES.confirmation({ ...contexte, service: "Tresses knotless longues avec mèches et perles dorées (forfait)" });
    expect(texte).toMatch(/– Tresses knotless[^()]*… Annuler ou déplacer/);
    expect(texte).not.toContain("….");
  });

  it("domaine réel plus long (brendly.vercel.app) : toujours un seul SMS", () => {
    const vercel = { ...contexte, lien: "https://brendly.vercel.app/r/k7mq2xpa9c4z" };
    for (const cle of Object.keys(MESSAGES) as CleMessage[]) {
      expect(nombreSegments(composerMessage(cle, vercel)), cle).toBe(1);
    }
  });

  it("affiche l'heure locale du salon", () => {
    expect(composerMessage("confirmation", contexte)).toContain("lun. 14/01 à 09:00");
  });

  it("rappel d'échéance d'abonnement : GSM-7 et un seul SMS", () => {
    const texte = messageEcheance({
      essai: true,
      echeance: "2030-01-31T12:00:00Z",
      fuseau: "Africa/Porto-Novo",
      prix: "15 000 F CFA",
      lien: "https://brendly.bj/dashboard/0f5b2c1e-8d3a-4b6f-9a7e-123456789abc/abonnement",
    });
    expect(texte).toContain("essai gratuit se termine le 31/01");
    expect(texte).toContain("15 000 F CFA/mois");
    expect(estGsm7(texte)).toBe(true);
    expect(nombreSegments(texte)).toBe(1);
  });

  it("les messages au salon tiennent en un seul SMS", () => {
    for (const cle of ["nouvelle_reservation_salon", "annulation_salon", "deplacement_salon"] as const) {
      expect(nombreSegments(composerMessage(cle, contexte))).toBe(1);
    }
  });
});
