"use client";

import { useState } from "react";
import { useFormulaireAction } from "@/components/formulaire-action";
import { Alerte, Bouton, ZoneTexte } from "@/components/ui";
import type { EtatAction } from "@/lib/etat-action";
import { t } from "@/lib/textes";

export function FormulaireAvis({ action }: { action: (etat: EtatAction, formData: FormData) => Promise<EtatAction> }) {
  const { etat, enCours, onSubmit } = useFormulaireAction(action);
  const [note, setNote] = useState(0);

  if (etat.succes) return <Alerte type="succes">{etat.succes}</Alerte>;

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{t.avis.note}</legend>
        {/* Vrais boutons radio (clavier, lecteurs d'écran), affichés en étoiles. */}
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer">
              <input
                type="radio"
                name="note"
                value={n}
                checked={note === n}
                onChange={() => setNote(n)}
                className="peer sr-only"
                aria-label={t.avis.etoiles(n)}
              />
              <span
                aria-hidden
                className={`flex size-12 items-center justify-center rounded-xl text-4xl leading-none transition peer-focus-visible:ring-2 peer-focus-visible:ring-marque ${
                  n <= note ? "text-accent" : "text-bordure"
                }`}
              >
                ★
              </span>
            </label>
          ))}
        </div>
        {etat.erreurs?.note && <p className="text-sm text-erreur">{etat.erreurs.note}</p>}
      </fieldset>
      <ZoneTexte label={t.avis.commentaire} name="commentaire" maxLength={1000} erreur={etat.erreurs?.commentaire} />
      <Bouton type="submit" disabled={enCours || note === 0}>
        {enCours ? t.commun.enCours : t.avis.envoyer}
      </Bouton>
    </form>
  );
}
