"use client";

import { Alerte, Bouton } from "@/components/ui";
import { useFormulaireAction } from "@/components/formulaire-action";
import type { EtatAction } from "@/lib/etat-action";
import { t } from "@/lib/textes";

/** Bouton de suppression avec confirmation et affichage de l'éventuel refus. */
export function BoutonSupprimer({
  action,
  libelle,
  confirmation,
  compact = false,
}: {
  action: (etat: EtatAction, formData: FormData) => Promise<EtatAction>;
  libelle: string;
  confirmation: string;
  compact?: boolean;
}) {
  const { etat, enCours, onSubmit } = useFormulaireAction(action);

  return (
    <form
      onSubmit={(e) => {
        if (!window.confirm(confirmation)) {
          e.preventDefault();
          return;
        }
        onSubmit(e);
      }}
      className="flex flex-col gap-2"
    >
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}
      {compact ? (
        <button
          type="submit"
          disabled={enCours}
          className="h-10 rounded-lg px-3 text-sm font-medium text-erreur hover:bg-erreur/10 disabled:opacity-60"
        >
          {enCours ? t.commun.enCours : libelle}
        </button>
      ) : (
        <Bouton type="submit" variante="danger" disabled={enCours}>
          {enCours ? t.commun.enCours : libelle}
        </Bouton>
      )}
    </form>
  );
}
