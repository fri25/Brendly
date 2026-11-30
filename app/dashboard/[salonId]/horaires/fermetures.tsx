"use client";

import { Alerte, Bouton, Champ } from "@/components/ui";
import { useFormulaireAction } from "@/components/formulaire-action";
import type { EtatAction } from "@/lib/etat-action";
import { t } from "@/lib/textes";

export function FormulaireFermeture({
  action,
  aujourdhui,
}: {
  action: (etat: EtatAction, formData: FormData) => Promise<EtatAction>;
  aujourdhui: string;
}) {
  const { etat, enCours, onSubmit, refFormulaire } = useFormulaireAction(action, { viderApresSucces: true });
  const e = etat.erreurs ?? {};
  const tf = t.fermetures;

  return (
    <form ref={refFormulaire} onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}
      <div className="grid grid-cols-2 gap-3">
        <Champ label={tf.du} id="fermeture-debut" name="dateDebut" type="date" required min={aujourdhui} defaultValue={aujourdhui} erreur={e.dateDebut} />
        <Champ label={tf.au} id="fermeture-fin" name="dateFin" type="date" required min={aujourdhui} defaultValue={aujourdhui} erreur={e.dateFin} />
      </div>
      <Champ label={tf.motif} id="fermeture-motif" name="motif" maxLength={200} erreur={e.motif} />
      <Bouton type="submit" variante="contour" disabled={enCours}>
        {enCours ? t.commun.enCours : tf.ajouter}
      </Bouton>
    </form>
  );
}
