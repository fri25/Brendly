"use client";

import { startTransition, useActionState, useEffect, useRef, type FormEvent } from "react";
import type { EtatAction } from "@/lib/etat-action";

type ActionFormulaire = (etat: EtatAction, formData: FormData) => Promise<EtatAction>;

/**
 * Branche une Server Action sur un formulaire SANS la réinitialisation
 * automatique de React 19 : en cas d'erreur, la saisie est conservée.
 * Avec `viderApresSucces`, le formulaire est vidé après chaque réussite.
 */
export function useFormulaireAction(action: ActionFormulaire, { viderApresSucces = false } = {}) {
  const [etat, envoyer, enCours] = useActionState(action, {});
  const refFormulaire = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (viderApresSucces && etat.cle) refFormulaire.current?.reset();
  }, [etat.cle, viderApresSucces]);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(() => envoyer(formData));
  }

  return { etat, enCours, onSubmit, refFormulaire, action: envoyer };
}
