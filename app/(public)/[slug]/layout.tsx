import type { Metadata } from "next";
import { chargerVitrine } from "@/lib/vitrine";

type Props = { children: React.ReactNode; params: Promise<{ slug: string }> };

/**
 * Pages publiques d'un salon (vitrine, réservation, lien client, avis) :
 * installées sur l'écran d'accueil, elles deviennent « l'appli » du salon.
 */
export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { slug } = await params;
  const vitrine = await chargerVitrine(slug);
  if (!vitrine) return {};
  return {
    manifest: `/${vitrine.salon.slug}/manifest.webmanifest`,
    appleWebApp: { capable: true, title: vitrine.salon.nom, statusBarStyle: "default" },
  };
}

// Pas de generateViewport ici : une couleur de thème lue depuis les paramètres
// bloquerait le rendu de toute la page (Cache Components). Elle est appliquée
// côté navigateur par <CadreSalon> (components/couleur-theme.tsx).

export default function LayoutSalonPublic({ children }: Props) {
  return children;
}
