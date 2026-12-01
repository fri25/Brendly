"use client";

import { useState, type ReactNode } from "react";
import { useFormulaireAction } from "@/components/formulaire-action";
import { TeleversementPhotos } from "@/components/televersement-photos";
import { Alerte, Bouton, Champ, ZoneTexte } from "@/components/ui";
import { CLES_COULEURS, COULEURS, type CleCouleur } from "@/lib/couleurs";
import type { EtatAction } from "@/lib/etat-action";
import { t } from "@/lib/textes";

export type ProfilSalon = {
  nom: string;
  description: string | null;
  adresse: string | null;
  ville: string | null;
  telephone: string | null;
  whatsapp: string | null;
  couleur: CleCouleur;
  logo_url: string | null;
  couverture_url: string | null;
};

const tp = t.profilSalon;

function Bloc({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4 border-t border-bordure pt-5 first:border-0 first:pt-0">
      <legend className="sr-only">{titre}</legend>
      <h2 className="text-lg font-bold">{titre}</h2>
      {children}
    </fieldset>
  );
}

export function FormulaireProfilSalon({
  action,
  salonId,
  profil,
  categories,
}: {
  action: (etat: EtatAction, formData: FormData) => Promise<EtatAction>;
  salonId: string;
  profil: ProfilSalon;
  /** Catégories existantes, dans l'ordre actuel. */
  categories: string[];
}) {
  const { etat, enCours, onSubmit } = useFormulaireAction(action);
  const e = etat.erreurs ?? {};
  const [couleur, setCouleur] = useState<CleCouleur>(profil.couleur);
  const [ordre, setOrdre] = useState(categories);

  function deplacer(i: number, sens: -1 | 1) {
    setOrdre((o) => {
      const copie = [...o];
      [copie[i], copie[i + sens]] = [copie[i + sens], copie[i]];
      return copie;
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6" noValidate>
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}

      <Bloc titre={tp.identite}>
        <Champ label={tp.nom} name="nom" required defaultValue={profil.nom} erreur={e.nom} />
        <ZoneTexte
          label={tp.presentation}
          name="description"
          maxLength={600}
          defaultValue={profil.description ?? ""}
          aide={tp.presentationAide}
          erreur={e.description}
        />
      </Bloc>

      <Bloc titre={tp.coordonnees}>
        <Champ label={tp.adresse} name="adresse" defaultValue={profil.adresse ?? ""} aide={tp.adresseAide} erreur={e.adresse} />
        <Champ label={tp.ville} name="ville" required defaultValue={profil.ville ?? ""} erreur={e.ville} />
        <Champ label={tp.telephone} name="telephone" type="tel" inputMode="tel" required defaultValue={profil.telephone ?? ""} erreur={e.telephone} />
        <Champ
          label={tp.whatsapp}
          name="whatsapp"
          type="tel"
          inputMode="tel"
          defaultValue={profil.whatsapp ?? ""}
          aide={tp.whatsappAide}
          erreur={e.whatsapp}
        />
      </Bloc>

      <Bloc titre={tp.apparence}>
        <TeleversementPhotos
          salonId={salonId}
          dossier="salon"
          name="couverture"
          label={tp.couverture}
          initiales={profil.couverture_url ? [profil.couverture_url] : []}
          max={1}
          erreur={e.couverture}
        />
        <p className="-mt-2 text-sm text-attenue">{tp.couvertureAide}</p>
        <TeleversementPhotos
          salonId={salonId}
          dossier="salon"
          name="logo"
          label={tp.logo}
          initiales={profil.logo_url ? [profil.logo_url] : []}
          max={1}
          erreur={e.logo}
        />

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">{tp.couleur}</legend>
          <p className="text-sm text-attenue">{tp.couleurAide}</p>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            {CLES_COULEURS.map((cle) => (
              <label key={cle} className="flex cursor-pointer flex-col items-center gap-1.5">
                <input
                  type="radio"
                  name="couleur"
                  value={cle}
                  checked={couleur === cle}
                  onChange={() => setCouleur(cle)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden
                  className="size-11 rounded-full ring-offset-2 ring-offset-surface transition peer-checked:ring-2 peer-checked:ring-texte peer-focus-visible:ring-2 peer-focus-visible:ring-texte"
                  style={{ background: COULEURS[cle].clair }}
                />
                <span className="text-xs">{COULEURS[cle].nom}</span>
              </label>
            ))}
          </div>
          <div className="mt-2 flex items-center gap-3 text-sm text-attenue">
            {tp.apercu}
            <span className="rounded-full px-5 py-2.5 font-semibold text-white" style={{ background: COULEURS[couleur].clair }}>
              {t.vitrine.reserverRdv}
            </span>
          </div>
        </fieldset>
      </Bloc>

      <Bloc titre={tp.ordre}>
        <p className="-mt-2 text-sm text-attenue">{tp.ordreAide}</p>
        <input type="hidden" name="ordreCategories" value={JSON.stringify(ordre)} />
        {ordre.length === 0 ? (
          <p className="text-sm text-attenue">{tp.aucuneCategorie}</p>
        ) : (
          <ol className="flex flex-col divide-y divide-bordure rounded-xl border border-bordure">
            {ordre.map((cat, i) => (
              <li key={cat} className="flex items-center justify-between gap-2 px-4 py-2">
                <span>
                  <span className="mr-2 text-attenue">{i + 1}.</span>
                  {cat}
                </span>
                <span className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => deplacer(i, -1)}
                    disabled={i === 0}
                    aria-label={`${tp.monter} ${cat}`}
                    className="size-10 rounded-lg text-lg hover:bg-fond disabled:opacity-30"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => deplacer(i, 1)}
                    disabled={i === ordre.length - 1}
                    aria-label={`${tp.descendre} ${cat}`}
                    className="size-10 rounded-lg text-lg hover:bg-fond disabled:opacity-30"
                  >
                    ↓
                  </button>
                </span>
              </li>
            ))}
          </ol>
        )}
      </Bloc>

      {etat.succes && <Alerte type="succes">{etat.succes}</Alerte>}
      <Bouton type="submit" disabled={enCours}>
        {enCours ? t.commun.enCours : t.commun.enregistrer}
      </Bouton>
    </form>
  );
}
