"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { Alerte, Bouton, Champ } from "@/components/ui";
import { ChampMotDePasse } from "@/components/champ-mot-de-passe";
import { t } from "@/lib/textes";
import { connecter, type EtatFormulaire } from "../actions";

export function FormulaireConnexion() {
  const parametres = useSearchParams();
  const suite = parametres.get("suite") ?? "";
  const lienInvalide = parametres.get("lien") === "invalide";
  const [etat, action, enCours] = useActionState<EtatFormulaire, FormData>(connecter, {});

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {etat.message ? <Alerte type="erreur">{etat.message}</Alerte> : lienInvalide && <Alerte type="erreur">{t.auth.lienConfirmationInvalide}</Alerte>}
      <input type="hidden" name="suite" value={suite} />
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
      <ChampMotDePasse
        label={t.auth.motDePasse}
        name="motDePasse"
        autoComplete="current-password"
        required
        erreur={etat.erreurs?.motDePasse}
      />
      <Bouton type="submit" disabled={enCours}>
        {enCours ? t.commun.enCours : t.auth.boutonConnexion}
      </Bouton>
    </form>
  );
}
