/**
 * Identité de l'éditeur, reprise par les pages légales (/cgu, /mentions-legales, /confidentialite).
 *
 * Une valeur `null` n'est pas encore connue : la ligne correspondante est masquée sur les
 * pages publiques. La renseigner suffit à l'afficher. Les textes légaux sont un modèle de départ :
 * à faire relire par un juriste au fait du Code du numérique béninois.
 */
export const EDITEUR: {
  nom: string;
  forme: string | null;
  rccm: string | null;
  ifu: string | null;
  adresse: string | null;
  email: string;
  telephone: string | null;
  directeurPublication: string | null;
  hebergeur: string | null;
  miseAJour: string;
} = {
  nom: "Brendly",
  forme: null,
  rccm: null,
  ifu: null,
  adresse: null,
  email: "contact.brendly@gmail.com",
  telephone: null,
  directeurPublication: null,
  hebergeur: null,
  /** Date de dernière mise à jour des textes, affichée en tête de chaque page. */
  miseAJour: "6 décembre 2026",
};

export const LIENS_LEGAUX = [
  { href: "/cgu", libelle: "Conditions d'utilisation" },
  { href: "/confidentialite", libelle: "Confidentialité" },
  { href: "/mentions-legales", libelle: "Mentions légales" },
] as const;
