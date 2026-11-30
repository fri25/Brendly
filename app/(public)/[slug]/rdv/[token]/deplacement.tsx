"use client";

import { useState } from "react";
import { ChoixCreneau, type CreneauApi } from "@/components/choix-creneau";
import { useFormulaireAction } from "@/components/formulaire-action";
import { Alerte, Bouton } from "@/components/ui";
import type { EtatAction } from "@/lib/etat-action";
import { t } from "@/lib/textes";

export function Deplacement({
  action,
  slug,
  token,
  fuseau,
  aujourdhui,
  joursMax,
}: {
  action: (etat: EtatAction, formData: FormData) => Promise<EtatAction>;
  slug: string;
  token: string;
  fuseau: string;
  aujourdhui: string;
  joursMax: number;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [creneau, setCreneau] = useState<CreneauApi | null>(null);
  const { etat, enCours, onSubmit } = useFormulaireAction(action);

  if (!ouvert) {
    return (
      <div className="flex flex-col gap-2">
        {etat.succes && <Alerte type="succes">{etat.succes}</Alerte>}
        <Bouton type="button" variante="contour" onClick={() => setOuvert(true)}>
          {t.rdvClient.deplacer}
        </Bouton>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        onSubmit(e);
        setOuvert(false);
        setCreneau(null);
      }}
      className="flex flex-col gap-4 rounded-2xl border border-bordure bg-surface p-4"
    >
      <h2 className="font-semibold">{t.rdvClient.choisirNouveau}</h2>
      <input type="hidden" name="debut" value={creneau?.debut ?? ""} />
      <ChoixCreneau
        slug={slug}
        fuseau={fuseau}
        aujourdhui={aujourdhui}
        joursMax={joursMax}
        requete={{ token }}
        choisi={creneau?.debut ?? null}
        onChoisir={setCreneau}
        onChangerDate={() => setCreneau(null)}
      />
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}
      <div className="grid grid-cols-2 gap-3">
        <Bouton type="button" variante="contour" onClick={() => setOuvert(false)}>
          {t.commun.annuler}
        </Bouton>
        <Bouton type="submit" disabled={!creneau || enCours}>
          {enCours ? t.commun.enCours : t.rdvClient.valider}
        </Bouton>
      </div>
    </form>
  );
}
