/**
 * Identité de l'éditeur, reprise par les pages légales (/cgu, /mentions-legales, /confidentialite).
 *
 * À COMPLÉTER avant l'ouverture : tant qu'une valeur commence par « [À compléter », elle
 * s'affiche telle quelle sur les pages publiques. Les textes légaux sont un modèle de départ :
 * à faire relire par un juriste au fait du Code du numérique béninois.
 */
export const EDITEUR = {
  nom: "Brendly",
  forme: "[À compléter : forme juridique et raison sociale, ou nom de l'entrepreneur individuel]",
  rccm: "[À compléter : numéro RCCM]",
  ifu: "[À compléter : numéro IFU]",
  adresse: "[À compléter : adresse du siège], Cotonou, Bénin",
  email: "[À compléter : adresse email de contact]",
  telephone: "[À compléter : téléphone de contact]",
  directeurPublication: "[À compléter : nom du directeur de la publication]",
  hebergeur: "[À compléter : hébergeur du site (nom, adresse)]",
  /** Date de dernière mise à jour des textes, affichée en tête de chaque page. */
  miseAJour: "4 décembre 2026",
} as const;

export const LIENS_LEGAUX = [
  { href: "/cgu", libelle: "Conditions d'utilisation" },
  { href: "/confidentialite", libelle: "Confidentialité" },
  { href: "/mentions-legales", libelle: "Mentions légales" },
] as const;
