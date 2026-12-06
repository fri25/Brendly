"use client";

import { useRef, useState } from "react";
import { Alerte, Bouton } from "@/components/ui";
import { useFormulaireAction } from "@/components/formulaire-action";
import type { EtatAction } from "@/lib/etat-action";
import { JOURS, enMinutes, premierChevauchement, type Plage } from "@/lib/horaires";
import { t } from "@/lib/textes";

type PlageEditee = Plage & { cle: number };

/** Ajoute une heure à « HH:MM », plafonné à 23:45. */
function plus(heure: string, minutes: number): string {
  const total = Math.min(enMinutes(heure) + minutes, 23 * 60 + 45);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/**
 * Éditeur des horaires hebdomadaires : plusieurs plages par jour.
 * Les plages sont envoyées en JSON dans le champ caché « plages ».
 */
export function EditeurHoraires({
  plagesInitiales,
  action,
}: {
  plagesInitiales: Plage[];
  action: (etat: EtatAction, formData: FormData) => Promise<EtatAction>;
}) {
  // Clés stables pour React : les plages initiales prennent 0…n-1, les nouvelles continuent.
  const [plages, setPlages] = useState<PlageEditee[]>(() =>
    plagesInitiales.map((p, i) => ({ ...p, cle: i })),
  );
  const compteur = useRef(plagesInitiales.length);
  const nouvelleCle = () => compteur.current++;
  const { etat, enCours, onSubmit } = useFormulaireAction(action);

  const conflit = premierChevauchement(plages);
  const inversee = plages.some((p) => enMinutes(p.fin) <= enMinutes(p.debut));

  function ajouter(jour: number) {
    const duJour = plages.filter((p) => p.jour === jour).sort((a, b) => enMinutes(a.fin) - enMinutes(b.fin));
    const derniere = duJour.at(-1);
    const debut = derniere ? plus(derniere.fin, 60) : "09:00";
    const fin = derniere ? plus(debut, 4 * 60) : "18:00";
    setPlages((ps) => [...ps, { jour, debut, fin, cle: nouvelleCle() }]);
  }

  function modifier(cle: number, champ: "debut" | "fin", valeur: string) {
    setPlages((ps) => ps.map((p) => (p.cle === cle ? { ...p, [champ]: valeur } : p)));
  }

  /** Applique les plages de ce jour à toute la semaine (les autres jours sont remplacés). */
  function copierPartout(jour: number) {
    const modeles = plages.filter((p) => p.jour === jour);
    setPlages(JOURS.flatMap(({ valeur }) =>
      valeur === jour ? modeles : modeles.map((p) => ({ jour: valeur, debut: p.debut, fin: p.fin, cle: nouvelleCle() })),
    ));
  }

  function retirer(cle: number) {
    setPlages((ps) => ps.filter((p) => p.cle !== cle));
  }

  const serialise = JSON.stringify(plages.map(({ jour, debut, fin }) => ({ jour, debut, fin })));

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <input type="hidden" name="plages" value={serialise} />
      <ul className="flex flex-col divide-y divide-bordure">
        {JOURS.map(({ valeur, nom }) => {
          const duJour = plages.filter((p) => p.jour === valeur);
          return (
            <li key={valeur} className="flex flex-col gap-2 py-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{nom}</span>
                {duJour.length === 0 && <span className="text-sm text-attenue">{t.horaires.ferme}</span>}
              </div>
              {duJour.map((p) => (
                <div key={p.cle} className="flex flex-wrap items-center gap-2">
                  <span className="sr-only">{t.horaires.de}</span>
                  <input
                    type="time"
                    step={900}
                    required
                    value={p.debut}
                    onChange={(e) => modifier(p.cle, "debut", e.target.value)}
                    aria-label={`${nom} : début`}
                    className="h-11 rounded-lg border border-bordure bg-surface px-3"
                  />
                  <span aria-hidden className="text-attenue">
                    –
                  </span>
                  <input
                    type="time"
                    step={900}
                    required
                    value={p.fin}
                    onChange={(e) => modifier(p.cle, "fin", e.target.value)}
                    aria-label={`${nom} : fin`}
                    className="h-11 rounded-lg border border-bordure bg-surface px-3"
                  />
                  <button
                    type="button"
                    onClick={() => retirer(p.cle)}
                    className="h-11 rounded-lg px-3 text-sm font-medium text-erreur hover:bg-erreur/10"
                  >
                    {t.horaires.retirerPlage}
                  </button>
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <button
                  type="button"
                  onClick={() => ajouter(valeur)}
                  className="rounded-lg py-1 text-sm font-semibold text-accent hover:underline"
                >
                  + {t.horaires.ajouterPlage}
                </button>
                {duJour.length > 0 && (
                  <button
                    type="button"
                    onClick={() => copierPartout(valeur)}
                    className="rounded-lg py-1 text-sm font-medium text-attenue hover:text-texte hover:underline"
                  >
                    {t.horaires.copierPartout}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {conflit && <Alerte type="erreur">{t.validation.plagesChevauchent}</Alerte>}
      {inversee && <Alerte type="erreur">{t.validation.plageInversee}</Alerte>}
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}
      {etat.succes && <Alerte type="succes">{etat.succes}</Alerte>}

      <Bouton type="submit" disabled={enCours || Boolean(conflit) || inversee}>
        {enCours ? t.commun.enCours : t.horaires.enregistrer}
      </Bouton>
    </form>
  );
}
