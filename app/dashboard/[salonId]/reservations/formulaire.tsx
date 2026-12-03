"use client";

import { useFormulaireAction } from "@/components/formulaire-action";
import { Alerte, Bouton, CaseACocher, Champ } from "@/components/ui";
import type { EtatAction } from "@/lib/etat-action";
import { t } from "@/lib/textes";

export type ReglagesReservation = {
  confirmation_auto: boolean;
  delai_min_reservation_h: number;
  delai_max_reservation_j: number;
  delai_annulation_h: number;
};

export function FormulaireReglages({
  action,
  reglages,
}: {
  action: (etat: EtatAction, formData: FormData) => Promise<EtatAction>;
  reglages: ReglagesReservation;
}) {
  const { etat, enCours, onSubmit } = useFormulaireAction(action);
  const tr = t.reglagesReservation;
  const e = etat.erreurs ?? {};

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}
      <div className="flex flex-col gap-1.5">
        <CaseACocher label={tr.confirmationAuto} name="confirmationAuto" defaultChecked={reglages.confirmation_auto} />
        <p className="text-sm text-attenue">{tr.confirmationAutoAide}</p>
      </div>
      <Champ
        label={tr.delaiMin}
        name="delaiMinH"
        type="number"
        inputMode="numeric"
        min={0}
        max={168}
        defaultValue={reglages.delai_min_reservation_h}
        aide={tr.delaiMinAide}
        erreur={e.delaiMinH}
      />
      <Champ
        label={tr.delaiMax}
        name="delaiMaxJ"
        type="number"
        inputMode="numeric"
        min={1}
        max={365}
        defaultValue={reglages.delai_max_reservation_j}
        aide={tr.delaiMaxAide}
        erreur={e.delaiMaxJ}
      />
      <Champ
        label={tr.delaiAnnulation}
        name="delaiAnnulationH"
        type="number"
        inputMode="numeric"
        min={0}
        max={168}
        defaultValue={reglages.delai_annulation_h}
        aide={tr.delaiAnnulationAide}
        erreur={e.delaiAnnulationH}
      />
      {etat.succes && <Alerte type="succes">{etat.succes}</Alerte>}
      <Bouton type="submit" disabled={enCours}>
        {enCours ? t.commun.enCours : t.commun.enregistrer}
      </Bouton>
    </form>
  );
}
