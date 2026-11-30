"use client";

import { Alerte, Bouton, CaseACocher, Champ, Selecteur, ZoneTexte } from "@/components/ui";
import { useFormulaireAction } from "@/components/formulaire-action";
import { TeleversementPhotos } from "@/components/televersement-photos";
import type { EtatAction } from "@/lib/etat-action";
import { formaterDuree, formaterPrix } from "@/lib/format";
import { PHOTOS_MAX_PAR_MODELE } from "@/lib/photos";
import { t } from "@/lib/textes";

export type ModeleEdite = {
  titre: string;
  description: string | null;
  service_id: string | null;
  prix: number | null;
  duree_min: number | null;
  actif: boolean;
  photos: string[];
};

export type ServiceOption = { id: string; nom: string; prix: number; duree_min: number };

export function FormulaireModele({
  action,
  salonId,
  devise,
  modele,
  services,
}: {
  action: (etat: EtatAction, formData: FormData) => Promise<EtatAction>;
  salonId: string;
  devise: string;
  modele?: ModeleEdite;
  services: ServiceOption[];
}) {
  const { etat, enCours, onSubmit } = useFormulaireAction(action);
  const e = etat.erreurs ?? {};
  const tm = t.modeles;

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}
      <Champ label={tm.titreChamp} name="titre" required defaultValue={modele?.titre} erreur={e.titre} />
      <TeleversementPhotos
        salonId={salonId}
        dossier="modeles"
        name="photos"
        label={tm.photos}
        initiales={modele?.photos ?? []}
        max={PHOTOS_MAX_PAR_MODELE}
        erreur={e.photos}
      />
      <Selecteur label={tm.service} name="serviceId" defaultValue={modele?.service_id ?? ""} erreur={e.serviceId}>
        <option value="">{tm.aucunServiceChoisi}</option>
        {services.map((s) => (
          <option key={s.id} value={s.id}>
            {s.nom} ({formaterDuree(s.duree_min)}, {formaterPrix(s.prix, devise)})
          </option>
        ))}
      </Selecteur>
      <div className="grid grid-cols-2 gap-3">
        <Champ
          label={tm.prix}
          name="prix"
          inputMode="decimal"
          defaultValue={modele?.prix != null ? String(modele.prix) : ""}
          aide={tm.prixAide}
          erreur={e.prix}
        />
        <Champ
          label={tm.duree}
          name="dureeMin"
          type="number"
          inputMode="numeric"
          min={5}
          max={720}
          step={5}
          defaultValue={modele?.duree_min ?? ""}
          aide={tm.dureeAide}
          erreur={e.dureeMin}
        />
      </div>
      <ZoneTexte label={tm.description} name="description" defaultValue={modele?.description ?? ""} erreur={e.description} />
      <CaseACocher label={tm.actif} name="actif" defaultChecked={modele?.actif ?? true} />
      <Bouton type="submit" disabled={enCours}>
        {enCours ? t.commun.enCours : t.commun.enregistrer}
      </Bouton>
    </form>
  );
}
