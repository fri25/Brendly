"use client";

import { useState } from "react";

/** Copie un texte en un geste ; le libellé confirme la copie pendant 2 s. */
export function BoutonCopier({
  texte,
  libelle,
  libelleCopie,
  className = "",
}: {
  texte: string;
  libelle: string;
  libelleCopie: string;
  className?: string;
}) {
  const [copie, setCopie] = useState(false);

  async function copier() {
    try {
      await navigator.clipboard.writeText(texte);
      setCopie(true);
      setTimeout(() => setCopie(false), 2000);
    } catch {
      // Presse-papiers indisponible (HTTP, navigateur ancien) : le texte reste affiché et sélectionnable.
    }
  }

  return (
    <button
      type="button"
      onClick={copier}
      aria-live="polite"
      className={`inline-flex h-10 items-center justify-center rounded-xl border border-bordure bg-surface px-3 text-sm font-semibold hover:border-marque ${className}`}
    >
      {copie ? `✓ ${libelleCopie}` : libelle}
    </button>
  );
}
