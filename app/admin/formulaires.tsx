"use client";

import { useFormulaireAction } from "@/components/formulaire-action";
import { Alerte, Bouton, Champ, ZoneTexte } from "@/components/ui";
import type { EtatAction } from "@/lib/etat-action";
import { t } from "@/lib/textes";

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
  valeurs: { prix: number; essai: number; grace: number; instructions: string | null };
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
