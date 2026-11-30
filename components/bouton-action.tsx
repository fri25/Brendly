"use client";

import { useFormulaireAction } from "@/components/formulaire-action";
import { Alerte, Bouton } from "@/components/ui";
import type { EtatAction } from "@/lib/etat-action";
import { t } from "@/lib/textes";

/** Bouton qui déclenche une Server Action liée et affiche l'éventuel refus du serveur. */
export function BoutonAction({
  action,
  libelle,
  variante = "contour",
}: {
  action: (etat: EtatAction, formData: FormData) => Promise<EtatAction>;
  libelle: string;
  variante?: "plein" | "contour";
}) {
  const { etat, enCours, onSubmit } = useFormulaireAction(action);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2">
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}
      <Bouton type="submit" variante={variante} disabled={enCours}>
        {enCours ? t.commun.enCours : libelle}
      </Bouton>
    </form>
  );
}
