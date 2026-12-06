import type { MetadataRoute } from "next";

/** Couleurs de l'application installée (cf. --marque et --fond dans app/globals.css). */
export const MARQUE = "#2d026a";
export const FOND = "#f6f5ff";

/** Icônes générées par scripts/generer-icones.mjs. */
export const ICONES_PWA: NonNullable<MetadataRoute.Manifest["icons"]> = [
  { src: "/icones/icone-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
  { src: "/icones/icone-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
  { src: "/icones/icone-masquable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
];
