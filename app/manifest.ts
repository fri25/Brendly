import type { MetadataRoute } from "next";
import { ICONES_PWA, MARQUE, FOND } from "@/lib/pwa";
import { t } from "@/lib/textes";

/**
 * Manifest de l'application Brendly (espace des salons) : installée depuis
 * l'écran d'accueil, elle s'ouvre directement sur « Mes salons ».
 * Les pages publiques d'un salon ont leur propre manifest (/{slug}/manifest.webmanifest).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/dashboard",
    name: t.app.nom,
    short_name: t.app.nom,
    description: t.app.slogan,
    lang: "fr",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: FOND,
    theme_color: MARQUE,
    categories: ["business", "productivity"],
    icons: ICONES_PWA,
  };
}
