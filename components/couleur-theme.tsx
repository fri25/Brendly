"use client";

import { useEffect } from "react";

/**
 * Applique la couleur du salon à la barre du navigateur / de l'appli installée
 * (balise meta theme-color), puis rétablit la couleur Brendly en quittant la page.
 */
export function CouleurTheme({ couleur }: { couleur: string }) {
  useEffect(() => {
    const balises = Array.from(document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'));
    const avant = balises.map((b) => b.content);
    balises.forEach((b) => (b.content = couleur));
    return () => balises.forEach((b, i) => (b.content = avant[i]));
  }, [couleur]);
  return null;
}
