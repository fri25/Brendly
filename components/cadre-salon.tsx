import type { CSSProperties, ReactNode } from "react";
import { Fraunces } from "next/font/google";
import { CouleurTheme } from "@/components/couleur-theme";
import { teinte } from "@/lib/couleurs";

/** Police des titres de l'interface client (style éditorial). */
const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
});

/**
 * Enveloppe des pages publiques d'un salon : applique sa couleur principale
 * (boutons, liens, sélections) et la police des titres. Les composants
 * existants utilisent la couleur « marque », redéfinie ici (app/globals.css).
 */
export function CadreSalon({ couleur, children, className = "" }: { couleur: string; children: ReactNode; className?: string }) {
  const t = teinte(couleur);
  const style = {
    "--salon-clair": t.clair,
    "--salon-fonce": t.fonce,
    "--salon-sombre": t.sombre,
    "--salon-texte-sombre": t.texteSombre,
  } as CSSProperties;

  return (
    <div className={`cadre-salon ${fraunces.variable} flex min-h-full flex-1 flex-col ${className}`} style={style}>
      <CouleurTheme couleur={t.clair} />
      {children}
    </div>
  );
}
