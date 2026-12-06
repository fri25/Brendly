import { describe, expect, it } from "vitest";
import { harmoniserCategorie } from "@/lib/categories";

describe("harmoniserCategorie", () => {
  it("reprend l'écriture existante malgré casse, accents et pluriel", () => {
    expect(harmoniserCategorie("tresse", ["Tresses", "Coupes"])).toBe("Tresses");
    expect(harmoniserCategorie("COUPE", ["Tresses", "Coupes"])).toBe("Coupes");
    expect(harmoniserCategorie("Soins du visagé", ["Soins du visage"])).toBe("Soins du visage");
  });

  it("garde une nouvelle catégorie telle quelle, et l'absence de catégorie", () => {
    expect(harmoniserCategorie("Barbe", ["Tresses"])).toBe("Barbe");
    expect(harmoniserCategorie(null, ["Tresses"])).toBeNull();
  });
});
