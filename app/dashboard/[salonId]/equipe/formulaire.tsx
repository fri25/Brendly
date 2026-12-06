"use client";

import { Alerte, Bouton, CaseACocher, Champ } from "@/components/ui";
import { useFormulaireAction } from "@/components/formulaire-action";
import { TeleversementPhotos } from "@/components/televersement-photos";
import type { EtatAction } from "@/lib/etat-action";
import { t } from "@/lib/textes";

export type CoiffeurEdite = {
  nom: string;
  specialites: string[];
  photo_url: string | null;
  actif: boolean;
};

export function FormulaireCoiffeur({
  action,
  salonId,
  coiffeur,
  services,
  servicesChoisis,
  proposerHorairesSalon = false,
}: {
  action: (etat: EtatAction, formData: FormData) => Promise<EtatAction>;
  salonId: string;
  coiffeur?: CoiffeurEdite;
  services: { id: string; nom: string }[];
  servicesChoisis: string[];
  /** Création : proposer de reprendre les horaires d'ouverture du salon (évite la double saisie). */
  proposerHorairesSalon?: boolean;
}) {
  const { etat, enCours, onSubmit } = useFormulaireAction(action);
  const e = etat.erreurs ?? {};

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}
      {etat.succes && <Alerte type="succes">{etat.succes}</Alerte>}
      <Champ label={t.equipe.nom} name="nom" required defaultValue={coiffeur?.nom} erreur={e.nom} />
      <Champ
        label={t.equipe.specialites}
        name="specialites"
        defaultValue={coiffeur?.specialites.join(", ") ?? ""}
        aide={t.equipe.specialitesAide}
        erreur={e.specialites}
      />
      <TeleversementPhotos
        salonId={salonId}
        dossier="coiffeurs"
        name="photo"
        label={t.equipe.photo}
        initiales={coiffeur?.photo_url ? [coiffeur.photo_url] : []}
        max={1}
        erreur={e.photo}
      />
      <CaseACocher label={t.equipe.actif} name="actif" defaultChecked={coiffeur?.actif ?? true} />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{t.equipe.services}</legend>
        {services.length === 0 ? (
          <p className="text-sm text-attenue">{t.equipe.aucunService}</p>
        ) : (
          services.map((s) => (
            <CaseACocher
              key={s.id}
              label={s.nom}
              name="services"
              value={s.id}
              defaultChecked={servicesChoisis.includes(s.id)}
            />
          ))
        )}
      </fieldset>

      {proposerHorairesSalon && (
        <div className="flex flex-col gap-1.5">
          <CaseACocher label={t.equipe.reprendreHoraires} name="horairesSalon" defaultChecked />
          <p className="text-sm text-attenue">{t.equipe.reprendreHorairesAide}</p>
        </div>
      )}

      <Bouton type="submit" disabled={enCours}>
        {enCours ? t.commun.enCours : t.commun.enregistrer}
      </Bouton>
    </form>
  );
}
