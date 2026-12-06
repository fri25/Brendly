"use client";

import { useFormulaireAction } from "@/components/formulaire-action";
import { Alerte, Bouton, Champ, ZoneTexte } from "@/components/ui";
import type { EtatAction } from "@/lib/etat-action";
import { formaterTelephone } from "@/lib/telephone";
import { t } from "@/lib/textes";
import { MOYENS_MOBILE_MONEY, type ComptePaiement } from "@/lib/validation";

type Action = (etat: EtatAction, formData: FormData) => Promise<EtatAction>;
const ta = t.admin;

export function FormulaireRefus({ action }: { action: Action }) {
  const { etat, enCours, onSubmit } = useFormulaireAction(action);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2">
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}
      <Champ label={ta.motifRefus} name="motif" maxLength={500} />
      <Bouton type="submit" variante="danger" disabled={enCours}>
        {enCours ? t.commun.enCours : ta.refuser}
      </Bouton>
    </form>
  );
}

export function FormulaireJours({ action }: { action: Action }) {
  const { etat, enCours, onSubmit } = useFormulaireAction(action);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2">
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}
      {etat.succes && <Alerte type="succes">{etat.succes}</Alerte>}
      <Champ label={ta.nombreJours} name="jours" type="number" inputMode="numeric" min={1} max={365} defaultValue={7} required />
      <Bouton type="submit" variante="contour" disabled={enCours}>
        {enCours ? t.commun.enCours : ta.offrirJours}
      </Bouton>
    </form>
  );
}

export function FormulaireParametres({
  action,
  valeurs,
}: {
  action: Action;
  valeurs: { prix: number; essai: number; grace: number; instructions: string | null; comptes: ComptePaiement[] };
}) {
  const { etat, enCours, onSubmit } = useFormulaireAction(action);
  const e = etat.erreurs ?? {};
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}
      {etat.succes && <Alerte type="succes">{etat.succes}</Alerte>}
      <Champ label={ta.prixMensuel} name="prixMensuel" inputMode="decimal" required defaultValue={String(valeurs.prix)} erreur={e.prixMensuel} />
      <div className="grid grid-cols-2 gap-3">
        <Champ label={ta.essaiJours} name="essaiJours" type="number" min={0} max={365} required defaultValue={valeurs.essai} erreur={e.essaiJours} />
        <Champ label={ta.graceJours} name="graceJours" type="number" min={0} max={60} required defaultValue={valeurs.grace} erreur={e.graceJours} />
      </div>
      <fieldset className="flex flex-col gap-3">
        <legend className="text-sm font-semibold">{ta.comptesPaiement}</legend>
        <p className="text-sm text-attenue">{ta.comptesPaiementAide}</p>
        {MOYENS_MOBILE_MONEY.map((moyen) => {
          const c = valeurs.comptes.find((x) => x.moyen === moyen);
          return (
            <div key={moyen} className="flex flex-col gap-3 rounded-xl border border-bordure p-4">
              <p className="font-semibold">{t.moyensPaiement[moyen]}</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <Champ
                  label={ta.numero}
                  name={`${moyen}.numero`}
                  type="tel"
                  inputMode="tel"
                  defaultValue={c ? formaterTelephone(c.numero) : ""}
                  erreur={e[`${moyen}.numero`]}
                />
                <Champ label={ta.beneficiaire} name={`${moyen}.beneficiaire`} defaultValue={c?.beneficiaire ?? ""} erreur={e[`${moyen}.beneficiaire`]} />
                <Champ label={ta.ussd} name={`${moyen}.ussd`} defaultValue={c?.ussd ?? ""} placeholder="*880#" erreur={e[`${moyen}.ussd`]} />
              </div>
            </div>
          );
        })}
      </fieldset>
      <ZoneTexte
        label={ta.instructionsPaiement}
        name="instructionsPaiement"
        defaultValue={valeurs.instructions ?? ""}
        aide={ta.instructionsAide}
        erreur={e.instructionsPaiement}
      />
      <Bouton type="submit" disabled={enCours}>
        {enCours ? t.commun.enCours : t.commun.enregistrer}
      </Bouton>
    </form>
  );
}
