"use client";

import { useActionState } from "react";
import { Alerte, Bouton, Champ } from "@/components/ui";
import { t } from "@/lib/textes";
import { creerSalon, type EtatSalon } from "../actions";

export function FormulaireSalon() {
  const [etat, action, enCours] = useActionState<EtatSalon, FormData>(creerSalon, {});

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}
      <Champ
        label={t.salon.nom}
        name="nom"
        autoComplete="organization"
        required
        defaultValue={etat.valeurs?.nom}
        erreur={etat.erreurs?.nom}
      />
      <Champ
        label={t.salon.ville}
        name="ville"
        autoComplete="address-level2"
        required
        defaultValue={etat.valeurs?.ville}
        erreur={etat.erreurs?.ville}
      />
      <Champ
        label={t.salon.telephone}
        name="telephone"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        required
        aide={t.salon.telephoneAide}
        defaultValue={etat.valeurs?.telephone}
        erreur={etat.erreurs?.telephone}
      />
      <Bouton type="submit" disabled={enCours}>
        {enCours ? t.commun.enCours : t.salon.bouton}
      </Bouton>
    </form>
  );
}
