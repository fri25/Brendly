"use client";

import { useState } from "react";
import { lienWhatsApp } from "@/lib/telephone";
import { t } from "@/lib/textes";

/** Lien d'invitation affiché au propriétaire : copie en un geste ou envoi par WhatsApp. */
export function LienInvitation({ lien, message }: { lien: string; message: string }) {
  const [copie, setCopie] = useState(false);
  const ta = t.acces;

  async function copier() {
    try {
      await navigator.clipboard.writeText(lien);
      setCopie(true);
      setTimeout(() => setCopie(false), 2000);
    } catch {
      // Presse-papiers indisponible (HTTP, navigateur ancien) : le lien reste sélectionnable.
    }
  }

  const bouton =
    "inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-bordure bg-surface px-4 text-sm font-semibold hover:border-marque";

  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {ta.lien}
        <input
          readOnly
          value={lien}
          onFocus={(e) => e.currentTarget.select()}
          className="h-11 rounded-xl border border-bordure bg-fond px-3 font-mono text-xs font-normal"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={copier} className={bouton} aria-live="polite">
          {copie ? `✓ ${ta.copie}` : ta.copier}
        </button>
        <a href={lienWhatsApp("", message)} target="_blank" rel="noopener noreferrer" className={bouton}>
          {ta.partagerWhatsApp}
        </a>
      </div>
    </div>
  );
}
