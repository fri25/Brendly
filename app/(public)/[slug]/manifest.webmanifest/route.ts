import { teinte } from "@/lib/couleurs";
import { FOND, ICONES_PWA } from "@/lib/pwa";
import { chargerVitrine } from "@/lib/vitrine";

/**
 * Manifest propre à chaque salon : un client qui installe la page de son salon
 * sur son téléphone retrouve CE salon (nom, couleur), pas l'espace Brendly.
 * Salon inconnu, inactif ou suspendu : 404 (même règle que la vitrine).
 */
export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const vitrine = /^[a-z0-9-]{1,80}$/.test(slug) ? await chargerVitrine(slug) : null;
  if (!vitrine) return new Response(null, { status: 404 });

  const { salon } = vitrine;
  const racine = `/${salon.slug}`;
  const manifest = {
    id: racine,
    name: salon.nom,
    // L'écran d'accueil tronque au-delà d'une douzaine de caractères.
    short_name: salon.nom.length > 12 ? `${salon.nom.slice(0, 11).trimEnd()}…` : salon.nom,
    description: salon.description ?? `${salon.nom} : prestations, prix et rendez-vous.`,
    lang: "fr",
    start_url: racine,
    scope: racine,
    display: "standalone",
    orientation: "portrait",
    background_color: FOND,
    theme_color: teinte(salon.couleur).clair,
    icons: ICONES_PWA,
  };

  return Response.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
