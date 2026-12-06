"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Alerte, Bouton, CaseACocher, Champ } from "@/components/ui";
import { ChampMotDePasse } from "@/components/champ-mot-de-passe";
import { t } from "@/lib/textes";
import { inscrire, type EtatFormulaire } from "../actions";

export function FormulaireInscription() {
  const suite = useSearchParams().get("suite") ?? "";
  const [etat, action, enCours] = useActionState<EtatFormulaire, FormData>(inscrire, {});

  if (etat.succes) return <Alerte type="succes">{etat.succes}</Alerte>;

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}
      <input type="hidden" name="suite" value={suite} />
      <Champ
        label={t.auth.nom}
        name="nom"
        autoComplete="name"
        required
        defaultValue={etat.valeurs?.nom}
        erreur={etat.erreurs?.nom}
      />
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
        autoComplete="new-password"
        minLength={8}
        required
        aide={t.auth.motDePasseAide}
        erreur={etat.erreurs?.motDePasse}
      />
      <CaseACocher
        name="cgu"
        required
        erreur={etat.erreurs?.cgu}
        label={
          <>
            {t.auth.accepteCgu}{" "}
            <Link href="/cgu" target="_blank" className="font-semibold text-accent underline">
              {t.auth.lienCgu}
            </Link>{" "}
            {t.auth.etLa}{" "}
            <Link href="/confidentialite" target="_blank" className="font-semibold text-accent underline">
              {t.auth.lienConfidentialite}
            </Link>
          </>
        }
      />
      <Bouton type="submit" disabled={enCours}>
        {enCours ? t.commun.enCours : t.auth.boutonInscription}
      </Bouton>
    </form>
  );
}
