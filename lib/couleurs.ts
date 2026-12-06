/**
 * Palette des couleurs principales qu'un salon peut choisir.
 * Une palette fermée (plutôt qu'une couleur libre) garantit la lisibilité :
 * chaque teinte est testée (tests/identite.test.ts) pour un contraste d'au
 * moins 4,5:1 (WCAG AA) :
 *   - texte blanc sur la couleur (boutons), en thème clair comme sombre ;
 *   - la couleur en texte sur le fond clair du thème clair.
 */
export type CleCouleur = "brendly" | "framboise" | "bordeaux" | "terracotta" | "ocre" | "emeraude" | "petrole" | "indigo" | "prune";

export type Teinte = {
  nom: string;
  /** Thème clair : boutons et liens. */
  clair: string;
  /** Survol en thème clair. */
  fonce: string;
  /** Thème sombre : un ton plus lumineux, toujours lisible avec du texte blanc. */
  sombre: string;
  /** Thème sombre : liens et textes colorés sur fond sombre (teinte claire). */
  texteSombre: string;
};

export const COULEURS: Record<CleCouleur, Teinte> = {
  // Violet du logo Brendly : couleur par défaut des salons.
  brendly: { nom: "Violet Brendly", clair: "#2D026A", fonce: "#1F004B", sombre: "#6A3FD0", texteSombre: "#B9A2F7" },
  framboise: { nom: "Framboise", clair: "#A61E4D", fonce: "#861A3F", sombre: "#C92A60", texteSombre: "#F27AA0" },
  bordeaux: { nom: "Bordeaux", clair: "#7F1D2D", fonce: "#651523", sombre: "#B83A4E", texteSombre: "#F08A99" },
  terracotta: { nom: "Terracotta", clair: "#9E3F26", fonce: "#80321E", sombre: "#BA4B2D", texteSombre: "#F0966F" },
  ocre: { nom: "Ocre", clair: "#835600", fonce: "#694400", sombre: "#996500", texteSombre: "#E2B04F" },
  emeraude: { nom: "Émeraude", clair: "#0F6B4F", fonce: "#0B5640", sombre: "#167D5E", texteSombre: "#4FD1A5" },
  petrole: { nom: "Pétrole", clair: "#155E75", fonce: "#104B5E", sombre: "#1B7290", texteSombre: "#5CC3E0" },
  indigo: { nom: "Indigo", clair: "#3730A3", fonce: "#2C2683", sombre: "#5A52D5", texteSombre: "#A9A4F7" },
  prune: { nom: "Prune", clair: "#6B2D5C", fonce: "#55234A", sombre: "#9B4A88", texteSombre: "#DB95CB" },
};

export const CLES_COULEURS = Object.keys(COULEURS) as CleCouleur[];

export function teinte(cle: string | null | undefined): Teinte {
  return COULEURS[(cle ?? "") as CleCouleur] ?? COULEURS.brendly;
}

/** Luminance relative (WCAG 2.x) d'une couleur « #RRGGBB ». */
export function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contraste(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}
