/**
 * Génération des slugs de salon (adresse publique /{slug}).
 * Les règles doivent rester identiques aux contraintes de la table `salons`
 * (supabase/migrations/0001_schema.sql).
 */

/** Slugs interdits car ils masqueraient une route de l'application. */
export const SLUGS_RESERVES = new Set([
  "admin",
  "api",
  "dashboard",
  "connexion",
  "inscription",
  "deconnexion",
  "auth",
  "rdv",
  "reserver",
  "salons",
  "aide",
  "contact",
  "tarifs",
  "cgu",
  "confidentialite",
  "brendly",
  "www",
  "app",
  "static",
  "public",
  // Ajoutés par 0009_liens_courts.sql (/r et /a sont trop courts pour être des slugs)
  "invitation",
  "icones",
  "hors-ligne",
  "lien-invalide",
  // Ajouté par 0011
  "mot-de-passe",
  // Ajouté par 0014
  "mentions-legales",
]);

export const SLUG_LONGUEUR_MIN = 3;
export const SLUG_LONGUEUR_MAX = 60;
export const SLUG_REGEX = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Transforme un nom libre en slug : « Salon Belle Époque » → « salon-belle-epoque ». */
export function slugifier(texte: string): string {
  const base = texte
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // retire les accents
    .toLowerCase()
    .replace(/[œ]/g, "oe")
    .replace(/[æ]/g, "ae")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_LONGUEUR_MAX - 4) // garde de la place pour un suffixe « -999 »
    .replace(/-+$/g, "");

  let slug = base;
  if (slug.length < SLUG_LONGUEUR_MIN) slug = `salon-${slug}`.replace(/-+$/g, "");
  if (slug.length < SLUG_LONGUEUR_MIN) slug = "salon";
  if (SLUGS_RESERVES.has(slug)) slug = `salon-${slug}`;
  return slug;
}

export function estSlugValide(slug: string): boolean {
  return (
    slug.length >= SLUG_LONGUEUR_MIN &&
    slug.length <= SLUG_LONGUEUR_MAX &&
    SLUG_REGEX.test(slug) &&
    !SLUGS_RESERVES.has(slug)
  );
}

/**
 * Choisit le premier slug libre : base, base-2, base-3…
 * `existants` = slugs déjà pris qui commencent par la base.
 */
export function premierSlugLibre(base: string, existants: Iterable<string>): string {
  const pris = new Set(existants);
  if (!pris.has(base)) return base;
  for (let i = 2; ; i++) {
    const candidat = `${base}-${i}`;
    if (!pris.has(candidat)) return candidat;
  }
}
