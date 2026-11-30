"use client";

import { Alerte, Bouton, Champ } from "@/components/ui";
import { useFormulaireAction } from "@/components/formulaire-action";
import type { EtatAction } from "@/lib/etat-action";
import { t } from "@/lib/textes";

/** Ajout d'une indisponibilité (dates et heures dans le fuseau du salon). */
export function FormulaireIndisponibilite({
  action,
  aujourdhui,
}: {
  action: (etat: EtatAction, formData: FormData) => Promise<EtatAction>;
  aujourdhui: string;
}) {
  const { etat, enCours, onSubmit, refFormulaire } = useFormulaireAction(action, { viderApresSucces: true });
  const e = etat.erreurs ?? {};
  const ti = t.indisponibilites;

  return (
    <form ref={refFormulaire} onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}
      <fieldset className="grid grid-cols-2 gap-3">
        <legend className="mb-1 text-sm font-semibold">{ti.debut}</legend>
        <Champ label={ti.date} id="indispo-date-debut" name="dateDebut" type="date" required defaultValue={aujourdhui} erreur={e.dateDebut} />
        <Champ label={ti.heure} id="indispo-heure-debut" name="heureDebut" type="time" step={900} required defaultValue="12:00" erreur={e.heureDebut} />
      </fieldset>
      <fieldset className="grid grid-cols-2 gap-3">
        <legend className="mb-1 text-sm font-semibold">{ti.fin}</legend>
        <Champ label={ti.date} id="indispo-date-fin" name="dateFin" type="date" required defaultValue={aujourdhui} erreur={e.dateFin} />
        <Champ label={ti.heure} id="indispo-heure-fin" name="heureFin" type="time" step={900} required defaultValue="13:00" erreur={e.heureFin} />
      </fieldset>
      <Champ label={ti.motif} id="indispo-motif" name="motif" maxLength={200} erreur={e.motif} />
      <Bouton type="submit" variante="contour" disabled={enCours}>
        {enCours ? t.commun.enCours : ti.ajouter}
      </Bouton>
    </form>
  );
}
