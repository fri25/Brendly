import { describe, expect, it } from "vitest";
import { genererIcs, lienGoogleAgenda } from "@/lib/calendrier";
import { CLES_COULEURS, COULEURS, contraste, teinte } from "@/lib/couleurs";
import { etatOuverture } from "@/lib/ouverture";
import { formaterTelephone, lienWhatsApp } from "@/lib/telephone";
import { schemaProfilSalon } from "@/lib/validation";
import { grouperParCategorie } from "@/lib/vitrine";

// Fonds de app/globals.css sur lesquels du texte coloré peut apparaître.
const FOND_CLAIR = "#F6F5FF";
const SABLE_CLAIR = "#ECEBFB";
const FOND_SOMBRE = "#05000C";
const SURFACE_SOMBRE = "#120B20";
const SABLE_SOMBRE = "#1C1430";
const BLANC = "#FFFFFF";

describe("palette des salons : lisibilité (WCAG AA, 4,5:1)", () => {
  for (const cle of CLES_COULEURS) {
    const c = COULEURS[cle];
    it(`${c.nom}`, () => {
      expect(contraste(BLANC, c.clair), "texte blanc sur bouton (clair)").toBeGreaterThanOrEqual(4.5);
      expect(contraste(BLANC, c.fonce), "texte blanc sur bouton survolé").toBeGreaterThanOrEqual(4.5);
      expect(contraste(BLANC, c.sombre), "texte blanc sur bouton (sombre)").toBeGreaterThanOrEqual(4.5);
      expect(contraste(c.clair, FOND_CLAIR), "texte coloré sur fond clair").toBeGreaterThanOrEqual(4.5);
      expect(contraste(c.clair, SABLE_CLAIR), "texte coloré sur fond sable").toBeGreaterThanOrEqual(4.5);
      for (const fond of [FOND_SOMBRE, SURFACE_SOMBRE, SABLE_SOMBRE]) {
        expect(contraste(c.texteSombre, fond), `texte coloré sur ${fond} (sombre)`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }

  it("couleur Brendly du dashboard en thème sombre (texte)", () => {
    for (const fond of [FOND_SOMBRE, SURFACE_SOMBRE, SABLE_SOMBRE]) {
      expect(contraste("#B9A2F7", fond)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("une clé inconnue retombe sur la couleur par défaut", () => {
    expect(teinte("fuchsia-fluo")).toBe(COULEURS.brendly);
    expect(teinte(null)).toBe(COULEURS.brendly);
  });
});

describe("ouvert maintenant", () => {
  // Lundi-vendredi 08:00-12:30 et 13:30-19:00, samedi 08:00-17:00. Fuseau UTC+1.
  const horaires = [
    ...[1, 2, 3, 4, 5].flatMap((jour) => [
      { jour, debut: "08:00", fin: "12:30" },
      { jour, debut: "13:30", fin: "19:00" },
    ]),
    { jour: 6, debut: "08:00", fin: "17:00" },
  ];
  const F = "Africa/Porto-Novo";
  // 2030-01-14 est un lundi ; 10:00 locale = 09:00 UTC.
  const a = (iso: string, fermetures: { date_debut: string; date_fin: string }[] = []) => etatOuverture(horaires, fermetures, F, new Date(iso));

  it("ouvert : indique l'heure de fermeture de la plage en cours", () => {
    expect(a("2030-01-14T09:00:00Z")).toEqual({ ouvert: true, fermeA: "12:30" });
  });
  it("pause de midi : rouvre aujourd'hui", () => {
    expect(a("2030-01-14T12:00:00Z")).toEqual({ ouvert: false, prochaine: { jour: "aujourd'hui", heure: "13:30" } });
  });
  it("le soir : rouvre demain", () => {
    expect(a("2030-01-14T19:30:00Z")).toEqual({ ouvert: false, prochaine: { jour: "demain", heure: "08:00" } });
  });
  it("samedi soir : rouvre lundi (dimanche fermé)", () => {
    expect(a("2030-01-19T17:00:00Z")).toEqual({ ouvert: false, prochaine: { jour: "lundi", heure: "08:00" } });
  });
  it("fermeture exceptionnelle aujourd'hui", () => {
    expect(a("2030-01-14T09:00:00Z", [{ date_debut: "2030-01-14", date_fin: "2030-01-15" }])).toEqual({
      ouvert: false,
      prochaine: { jour: "mercredi", heure: "08:00" },
    });
  });
  it("aucun horaire : fermé, sans prochaine ouverture", () => {
    expect(etatOuverture([], [], F, new Date())).toEqual({ ouvert: false, prochaine: null });
  });
});

describe("calendrier", () => {
  const evenement = {
    uid: "abc",
    debut: "2030-01-14T08:00:00Z",
    fin: "2030-01-14T09:00:00Z",
    titre: "Knotless, braids ; chez Awa",
    lieu: "Rue 12, Fidjrossè, Cotonou",
    description: "Annuler ou déplacer : https://brendly.bj/salon-awa/rdv/abc",
  };

  it("fichier .ics valide : CRLF, dates UTC, texte échappé, lignes pliées", () => {
    const ics = genererIcs(evenement, new Date("2030-01-01T00:00:00Z"));
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART:20300114T080000Z");
    expect(ics).toContain("SUMMARY:Knotless\\, braids \\; chez Awa");
    for (const ligne of ics.split("\r\n")) expect(new TextEncoder().encode(ligne).length).toBeLessThanOrEqual(75);
  });

  it("lien Google Agenda", () => {
    const url = new URL(lienGoogleAgenda(evenement));
    expect(url.searchParams.get("dates")).toBe("20300114T080000Z/20300114T090000Z");
    expect(url.searchParams.get("text")).toBe(evenement.titre);
  });
});

describe("page « Mon salon »", () => {
  const base = {
    nom: "Maison Nadia",
    description: "",
    adresse: "",
    ville: "Cotonou",
    telephone: "01 66 55 44 33",
    whatsapp: "",
    couleur: "terracotta",
    logo: "",
    couverture: "",
    ordreCategories: ["Tresses", "Locks"],
  };

  it("normalise les numéros, WhatsApp facultatif", () => {
    const r = schemaProfilSalon.parse(base);
    expect(r.telephone).toBe("+2290166554433");
    expect(r.whatsapp).toBeNull();
    expect(schemaProfilSalon.parse({ ...base, whatsapp: "01 66 55 44 33" }).whatsapp).toBe("+2290166554433");
  });

  it("refuse une couleur hors palette et un WhatsApp invalide", () => {
    expect(schemaProfilSalon.safeParse({ ...base, couleur: "#ff00ff" }).success).toBe(false);
    expect(schemaProfilSalon.safeParse({ ...base, whatsapp: "abc" }).success).toBe(false);
  });

  it("ordre des catégories : celui du salon, puis l'alphabet, « Autres » en dernier", () => {
    const services = ["Coupes", "Soins", null, "Tresses", "Locks"].map((categorie) => ({ categorie }));
    expect(grouperParCategorie(services, ["Tresses", "Locks"], "Autres").map(([c]) => c)).toEqual([
      "Tresses",
      "Locks",
      "Coupes",
      "Soins",
      "Autres",
    ]);
  });
});

describe("téléphone et WhatsApp", () => {
  it("formatage lisible des numéros béninois", () => {
    expect(formaterTelephone("+2290197000000")).toBe("+229 01 97 00 00 00");
    expect(formaterTelephone("+33612345678")).toBe("+33612345678");
    expect(formaterTelephone(null)).toBe("");
  });
  it("lien wa.me sans le « + », message encodé", () => {
    expect(lienWhatsApp("+2290197000000")).toBe("https://wa.me/2290197000000");
    expect(lienWhatsApp("+2290197000000", "Bonjour !")).toBe("https://wa.me/2290197000000?text=Bonjour%20!");
  });
});
