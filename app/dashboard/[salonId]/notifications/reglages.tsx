"use client";

import { useFormulaireAction } from "@/components/formulaire-action";
import { Alerte, Bouton, CaseACocher, Selecteur } from "@/components/ui";
import type { EtatAction } from "@/lib/etat-action";
import { t } from "@/lib/textes";
import { DELAIS_RAPPEL_H } from "@/lib/validation";

export function ReglagesNotifications({
  action,
  delaiRappelH,
  notifierSalonSms,
}: {
  action: (etat: EtatAction, formData: FormData) => Promise<EtatAction>;
  delaiRappelH: number;
  notifierSalonSms: boolean;
}) {
  const { etat, enCours, onSubmit } = useFormulaireAction(action);
  const tn = t.notifications;

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}
      {etat.succes && <Alerte type="succes">{etat.succes}</Alerte>}
      <Selecteur label={tn.delaiRappel} name="delaiRappelH" defaultValue={String(delaiRappelH)}>
        {DELAIS_RAPPEL_H.map((h) => (
          <option key={h} value={h}>
            {tn.delaiRappelOption(h)}
          </option>
        ))}
      </Selecteur>
      <CaseACocher label={tn.smsSalon} name="notifierSalonSms" defaultChecked={notifierSalonSms} />
      <Bouton type="submit" variante="contour" disabled={enCours}>
        {enCours ? t.commun.enCours : t.commun.enregistrer}
      </Bouton>
    </form>
  );
}
