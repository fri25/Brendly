"use client";

import { useFormulaireAction } from "@/components/formulaire-action";
import { Alerte, Bouton, Champ, Selecteur } from "@/components/ui";
import type { EtatAction } from "@/lib/etat-action";
import { formaterDuree } from "@/lib/format";
import { t } from "@/lib/textes";

type Action = (etat: EtatAction, formData: FormData) => Promise<EtatAction>;
const ta = t.agenda;

export function FormulaireRdvManuel({
  action,
  services,
  coiffeurs,
  date,
}: {
  action: Action;
  services: { id: string; nom: string; duree_min: number }[];
  coiffeurs: { id: string; nom: string }[];
  date: string;
}) {
  const { etat, enCours, onSubmit } = useFormulaireAction(action);
  const e = etat.erreurs ?? {};

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}
      <Champ label={ta.telephoneClient} name="telephone" type="tel" inputMode="tel" required erreur={e.telephone} />
      <Champ label={ta.nomClient} name="nom" aide={ta.nomClientAide} erreur={e.nom} />
      <Selecteur label={ta.service} name="serviceId" required defaultValue="" erreur={e.serviceId}>
        <option value="" disabled>
          —
        </option>
        {services.map((s) => (
          <option key={s.id} value={s.id}>
            {s.nom} ({formaterDuree(s.duree_min)})
          </option>
        ))}
      </Selecteur>
      <Selecteur label={ta.coiffeur} name="coiffeurId" required defaultValue={coiffeurs.length === 1 ? coiffeurs[0].id : ""} erreur={e.coiffeurId}>
        <option value="" disabled>
          —
        </option>
        {coiffeurs.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nom}
          </option>
        ))}
      </Selecteur>
      <div className="grid grid-cols-2 gap-3">
        <Champ label={ta.date} name="date" type="date" required defaultValue={date} erreur={e.date} />
        <Champ label={ta.heure} name="heure" type="time" step={900} required defaultValue="09:00" erreur={e.heure} />
      </div>
      <Bouton type="submit" disabled={enCours}>
        {enCours ? t.commun.enCours : ta.creer}
      </Bouton>
    </form>
  );
}

export function FormulaireDeplacement({
  action,
  coiffeurs,
  coiffeurId,
  date,
  heure,
}: {
  action: Action;
  coiffeurs: { id: string; nom: string }[];
  coiffeurId: string;
  date: string;
  heure: string;
}) {
  const { etat, enCours, onSubmit } = useFormulaireAction(action);
  const e = etat.erreurs ?? {};

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}
      <Selecteur label={ta.coiffeur} name="coiffeurId" defaultValue={coiffeurId} erreur={e.coiffeurId}>
        {coiffeurs.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nom}
          </option>
        ))}
      </Selecteur>
      <div className="grid grid-cols-2 gap-3">
        <Champ label={ta.date} id="deplacement-date" name="date" type="date" required defaultValue={date} erreur={e.date} />
        <Champ label={ta.heure} id="deplacement-heure" name="heure" type="time" step={900} required defaultValue={heure} erreur={e.heure} />
      </div>
      <Bouton type="submit" variante="contour" disabled={enCours}>
        {enCours ? t.commun.enCours : ta.enregistrerDeplacement}
      </Bouton>
    </form>
  );
}

/** Bouton de changement de statut (affiche l'éventuel refus du serveur). */
export function BoutonStatut({ action, libelle, variante = "contour" }: { action: Action; libelle: string; variante?: "plein" | "contour" }) {
  const { etat, enCours, onSubmit } = useFormulaireAction(action);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2">
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}
      <Bouton type="submit" variante={variante} disabled={enCours}>
        {enCours ? t.commun.enCours : libelle}
      </Bouton>
    </form>
  );
}
