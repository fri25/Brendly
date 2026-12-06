"use client";

import { Alerte, Bouton, CaseACocher, Champ, Selecteur, ZoneTexte } from "@/components/ui";
import { useFormulaireAction } from "@/components/formulaire-action";
import type { EtatAction } from "@/lib/etat-action";
import { t } from "@/lib/textes";

export type ServiceEdite = {
  nom: string;
  categorie: string | null;
  description: string | null;
  duree_min: number;
  prix: number;
  actif: boolean;
};

export function FormulaireService({
  action,
  service,
  coiffeurs,
  coiffeursChoisis,
  categories,
}: {
  action: (etat: EtatAction, formData: FormData) => Promise<EtatAction>;
  service?: ServiceEdite;
  coiffeurs: { id: string; nom: string }[];
  coiffeursChoisis: string[];
  categories: string[];
}) {
  const { etat, enCours, onSubmit } = useFormulaireAction(action);
  const e = etat.erreurs ?? {};
  const suggestions = [...new Set([...categories, ...t.services.categoriesSuggerees])];
  const duree = service?.duree_min ?? 60;
  // Pas de 5 min ; une durée existante hors pas (ancienne saisie) reste sélectionnable.
  const minutes = [...new Set([...Array.from({ length: 12 }, (_, i) => i * 5), duree % 60])].sort((a, b) => a - b);

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}
      <Champ label={t.services.nom} name="nom" required defaultValue={service?.nom} erreur={e.nom} />
      <Champ
        label={t.services.categorie}
        name="categorie"
        list="categories-services"
        defaultValue={service?.categorie ?? ""}
        aide={t.services.categorieAide}
        erreur={e.categorie}
      />
      <datalist id="categories-services">
        {suggestions.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      {/* Durée en heures + minutes : « 3 h 30 » se saisit plus naturellement que « 210 minutes ». */}
      <fieldset className="flex flex-col gap-1.5" aria-describedby={e.dureeMin ? "dureeMin-erreur" : undefined}>
        <legend className="mb-1.5 text-sm font-medium text-texte">{t.services.duree}</legend>
        <div className="grid grid-cols-2 gap-3">
          <Selecteur label={t.services.dureeHeures} name="dureeHeures" defaultValue={String(Math.floor(duree / 60))}>
            {Array.from({ length: 13 }, (_, h) => (
              <option key={h} value={h}>
                {h} h
              </option>
            ))}
          </Selecteur>
          <Selecteur label={t.services.dureeMinutes} name="dureeMinutes" defaultValue={String(duree % 60)}>
            {minutes.map((m) => (
              <option key={m} value={m}>
                {String(m).padStart(2, "0")} min
              </option>
            ))}
          </Selecteur>
        </div>
        {e.dureeMin && (
          <p id="dureeMin-erreur" className="text-sm text-erreur">
            {e.dureeMin}
          </p>
        )}
      </fieldset>
      <Champ
        label={t.services.prix}
        name="prix"
        inputMode="decimal"
        required
        defaultValue={service ? String(service.prix) : ""}
        erreur={e.prix}
      />
      <ZoneTexte
        label={t.services.description}
        name="description"
        defaultValue={service?.description ?? ""}
        erreur={e.description}
      />
      <CaseACocher label={t.services.actif} name="actif" defaultChecked={service?.actif ?? true} />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{t.services.coiffeurs}</legend>
        {coiffeurs.length === 0 ? (
          <p className="text-sm text-attenue">{t.services.aucunCoiffeur}</p>
        ) : (
          coiffeurs.map((c) => (
            <CaseACocher
              key={c.id}
              label={c.nom}
              name="coiffeurs"
              value={c.id}
              defaultChecked={coiffeursChoisis.includes(c.id)}
            />
          ))
        )}
      </fieldset>

      <Bouton type="submit" disabled={enCours}>
        {enCours ? t.commun.enCours : t.commun.enregistrer}
      </Bouton>
    </form>
  );
}
