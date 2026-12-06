/**
 * Regroupe des prestations par catégorie, dans l'ordre choisi par le salon ;
 * les catégories non classées suivent par ordre alphabétique, « Autres » en dernier.
 */
export function grouperParCategorie<T extends { categorie: string | null }>(
  services: T[],
  ordre: string[],
  sansCategorie: string,
): [string, T[]][] {
  const groupes = new Map<string, T[]>();
  for (const s of services) {
    const cat = s.categorie ?? sansCategorie;
    groupes.set(cat, [...(groupes.get(cat) ?? []), s]);
  }
  const rang = (cat: string) => {
    if (cat === sansCategorie) return Number.MAX_SAFE_INTEGER;
    const i = ordre.indexOf(cat);
    return i === -1 ? ordre.length : i;
  };
  return [...groupes].sort(([a], [b]) => rang(a) - rang(b) || a.localeCompare(b, "fr"));
}

/** Clé de comparaison : « Tresses », « tresse » et « TRESSÉS » désignent la même catégorie. */
function cleCategorie(nom: string): string {
  return nom
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/(s|x)$/, "");
}

/**
 * Reprend l'écriture d'une catégorie déjà utilisée par le salon si la saisie
 * n'en diffère que par la casse, les accents ou le pluriel ; sinon garde la saisie.
 */
export function harmoniserCategorie(saisie: string | null, existantes: (string | null)[]): string | null {
  if (!saisie) return saisie;
  const cle = cleCategorie(saisie);
  return existantes.find((c): c is string => Boolean(c) && cleCategorie(c as string) === cle) ?? saisie;
}
