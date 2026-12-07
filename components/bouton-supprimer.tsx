"use client";

import { startTransition, useId, useRef } from "react";
import { Alerte, Bouton } from "@/components/ui";
import { useFormulaireAction } from "@/components/formulaire-action";
import type { EtatAction } from "@/lib/etat-action";
import { t } from "@/lib/textes";

/**
 * Bouton de suppression / d'annulation : demande confirmation dans une fenêtre
 * intégrée à la page (<dialog> modal : focus piégé, Échap pour fermer), puis
 * affiche l'éventuel refus.
 */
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
  const { etat, enCours, refFormulaire, action: envoyer } = useFormulaireAction(action);
  const refDialogue = useRef<HTMLDialogElement>(null);
  const idTexte = useId();

  function confirmer() {
    refDialogue.current?.close();
    const formulaire = refFormulaire.current;
    if (formulaire) startTransition(() => envoyer(new FormData(formulaire)));
  }

  return (
    <form
      ref={refFormulaire}
      onSubmit={(e) => {
        e.preventDefault();
        refDialogue.current?.showModal();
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

      <dialog
        ref={refDialogue}
        aria-describedby={idTexte}
        // Un clic sur le fond (hors de la fenêtre) ferme sans rien faire.
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
        className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-2xl border border-bordure bg-surface p-0 text-texte shadow-xl backdrop:bg-black/40"
      >
        <div className="flex flex-col gap-5 p-6">
          <p id={idTexte} className="text-base font-semibold">
            {confirmation}
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Bouton type="button" variante="contour" autoFocus onClick={() => refDialogue.current?.close()}>
              {t.commun.retour}
            </Bouton>
            <Bouton type="button" variante="danger" onClick={confirmer}>
              {libelle}
            </Bouton>
          </div>
        </div>
      </dialog>
    </form>
  );
}
