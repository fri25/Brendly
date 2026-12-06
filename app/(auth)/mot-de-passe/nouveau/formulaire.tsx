"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { Alerte, Bouton } from "@/components/ui";
import { ChampMotDePasse } from "@/components/champ-mot-de-passe";
import { t } from "@/lib/textes";
import type { EtatFormulaire } from "../../actions";
import { definirMotDePasse } from "../actions";

export function FormulaireNouveau() {
  const jeton = useSearchParams().get("jeton") ?? "";
  const [etat, action, enCours] = useActionState<EtatFormulaire, FormData>(definirMotDePasse, {});

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {etat.message && (
        <Alerte type="erreur">
          {etat.message}{" "}
          <Link href="/mot-de-passe" className="font-semibold underline">
            {t.motDePasse.redemander}
          </Link>
        </Alerte>
      )}
      <input type="hidden" name="jeton" value={jeton} />
      <ChampMotDePasse
        label={t.motDePasse.nouveau}
        name="motDePasse"
        autoComplete="new-password"
        required
        aide={t.auth.motDePasseAide}
        erreur={etat.erreurs?.motDePasse}
      />
      <ChampMotDePasse
        label={t.motDePasse.confirmation}
        name="confirmation"
        autoComplete="new-password"
        required
        erreur={etat.erreurs?.confirmation}
      />
      <Bouton type="submit" disabled={enCours}>
        {enCours ? t.commun.enCours : t.motDePasse.enregistrer}
      </Bouton>
    </form>
  );
}
