"use client";

import { useState } from "react";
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
  montantAttendu,
}: {
  action: Action;
  montantParDefaut: number;
  referenceObligatoire?: boolean;
  libelle: string;
  /** Prix de l'abonnement : prévient si la somme déclarée est différente. */
  montantAttendu?: { valeur: number; libelle: string };
}) {
  const [montant, setMontant] = useState(String(montantParDefaut));
  // « 15 000 », « 15000 » ou « 15 000,00 » : on compare les nombres (\s couvre aussi les espaces insécables).
  const saisi = Number(montant.replace(/\s/g, "").replace(",", "."));
  const different = montantAttendu && montant.trim() !== "" && Number.isFinite(saisi) && saisi !== montantAttendu.valeur;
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
      <Champ
        label={ta.montant}
        name="montant"
        inputMode="decimal"
        required
        value={montant}
        onChange={(ev) => setMontant(ev.target.value)}
        aide={different ? ta.montantDifferent(montantAttendu.libelle) : undefined}
        erreur={e.montant}
      />
      <Bouton type="submit" disabled={enCours}>
        {enCours ? t.commun.enCours : libelle}
      </Bouton>
    </form>
  );
}
