import { describe, expect, it } from "vitest";
import { estSlugValide, premierSlugLibre, slugifier, SLUGS_RESERVES } from "@/lib/slug";

describe("slugifier", () => {
  it("retire accents, espaces et ponctuation", () => {
    expect(slugifier("Salon Belle Époque")).toBe("salon-belle-epoque");
    expect(slugifier("  Chez Aïcha & Co !! ")).toBe("chez-aicha-co");
    expect(slugifier("Cœur de Tresses")).toBe("coeur-de-tresses");
  });

  it("produit toujours un slug valide", () => {
    for (const nom of ["A", "!!", "Dashboard", "admin", "Été 2026", "x".repeat(200)]) {
      const s = slugifier(nom);
      expect(estSlugValide(s), `${nom} → ${s}`).toBe(true);
    }
  });

  it("évite les slugs réservés", () => {
    expect(slugifier("Dashboard")).toBe("salon-dashboard");
    expect(SLUGS_RESERVES.has(slugifier("API"))).toBe(false);
  });
});

describe("premierSlugLibre", () => {
  it("garde la base si elle est libre", () => {
    expect(premierSlugLibre("salon-awa", [])).toBe("salon-awa");
  });
  it("ajoute un suffixe numérique", () => {
    expect(premierSlugLibre("salon-awa", ["salon-awa"])).toBe("salon-awa-2");
    expect(premierSlugLibre("salon-awa", ["salon-awa", "salon-awa-2", "salon-awa-3"])).toBe(
      "salon-awa-4",
    );
  });
});
