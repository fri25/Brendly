"use client";

import { useFormulaireAction } from "@/components/formulaire-action";
import { Alerte, Bouton, Champ, Selecteur } from "@/components/ui";
import type { EtatAction } from "@/lib/etat-action";
import { t } from "@/lib/textes";
import { MOYENS_PAIEMENT } from "@/lib/validation";

type Action = (etat: EtatAction, formData: FormData) => Promise<EtatAction>;

/** Formulaire de paiement : déclaration (propriétaire) ou enregistrement direct (super-admin). */
export function FormulairePaiement({
  action,
  montantParDefaut,
  referenceObligatoire = true,
  libelle,
}: {
  action: Action;
  montantParDefaut: number;
  referenceObligatoire?: boolean;
  libelle: string;
}) {
  const { etat, enCours, onSubmit } = useFormulaireAction(action, { viderApresSucces: true });
  const e = etat.erreurs ?? {};
  const ta = t.abonnement;

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}
      {etat.succes && <Alerte type="succes">{etat.succes}</Alerte>}
      <Selecteur label={ta.moyen} name="moyen" defaultValue="mtn_momo" erreur={e.moyen}>
        {MOYENS_PAIEMENT.map((m) => (
          <option key={m} value={m}>
            {t.moyensPaiement[m]}
          </option>
        ))}
      </Selecteur>
      <Champ
        label={ta.reference}
        name="reference"
        required={referenceObligatoire}
        autoComplete="off"
        aide={ta.referenceAide}
        erreur={e.reference}
      />
      <Champ label={ta.montant} name="montant" inputMode="decimal" required defaultValue={String(montantParDefaut)} erreur={e.montant} />
      <Bouton type="submit" disabled={enCours}>
        {enCours ? t.commun.enCours : libelle}
      </Bouton>
    </form>
  );
}
