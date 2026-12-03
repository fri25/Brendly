"use client";

import { useActionState } from "react";
import { Alerte, Bouton, Champ } from "@/components/ui";
import { t } from "@/lib/textes";
import type { EtatFormulaire } from "../actions";
import { demanderLien } from "./actions";

export function FormulaireDemande() {
  const [etat, action, enCours] = useActionState<EtatFormulaire, FormData>(demanderLien, {});
  if (etat.succes) return <Alerte type="succes">{etat.succes}</Alerte>;

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}
      <Champ
        label={t.auth.email}
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        defaultValue={etat.valeurs?.email}
        erreur={etat.erreurs?.email}
      />
      <Bouton type="submit" disabled={enCours}>
        {enCours ? t.commun.enCours : t.motDePasse.envoyer}
      </Bouton>
    </form>
  );
}
