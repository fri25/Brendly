"use client";

import { useEffect, useState } from "react";
import { addDays, format, parseISO } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { t } from "@/lib/textes";

export type CreneauApi = { debut: string; fin: string; coiffeurId: string };

const JOURS_AFFICHES_MAX = 21;

/**
 * Choix d'une date puis d'un créneau. Les créneaux viennent TOUJOURS de
 * /api/creneaux (le serveur est la seule source de vérité) ; les heures sont
 * affichées dans le fuseau du salon, quel que soit celui du téléphone.
 */
export function ChoixCreneau({
  slug,
  fuseau,
  aujourdhui,
  joursMax,
  requete,
  choisi,
  onChoisir,
  onChangerDate,
  version = 0,
  dateInitiale = null,
}: {
  slug: string;
  fuseau: string;
  /** Date du jour dans le fuseau du salon (calculée côté serveur). */
  aujourdhui: string;
  joursMax: number;
  /** service / modele / coiffeur / token */
  requete: Record<string, string>;
  choisi: string | null;
  onChoisir: (c: CreneauApi) => void;
  /** Appelé quand le client change de jour (le créneau choisi n'est plus valable). */
  onChangerDate?: () => void;
  /** Incrémenter pour forcer un nouveau chargement (créneau pris entre-temps). */
  version?: number;
  /** Jour affiché à l'ouverture (ex. celui déjà choisi), sinon aujourd'hui. */
  dateInitiale?: string | null;
}) {
  const jours = Array.from({ length: Math.min(joursMax, JOURS_AFFICHES_MAX) + 1 }, (_, i) =>
    format(addDays(parseISO(aujourdhui), i), "yyyy-MM-dd"),
  );
  const [date, setDate] = useState(dateInitiale && jours.includes(dateInitiale) ? dateInitiale : jours[0]);

  const parametres = new URLSearchParams({ slug, date, ...requete }).toString();
  const cle = `${parametres}#${version}`;
  const [resultat, setResultat] = useState<{ cle: string; creneaux: CreneauApi[]; erreur?: string } | null>(null);
  const chargement = resultat?.cle !== cle;

  useEffect(() => {
    let annule = false;
    fetch(`/api/creneaux?${parametres}`, { cache: "no-store" })
      .then(async (r) => {
        const corps = await r.json();
        if (!annule) setResultat({ cle, creneaux: r.ok ? corps.creneaux : [], erreur: r.ok ? undefined : corps.erreur });
      })
      .catch(() => {
        if (!annule) setResultat({ cle, creneaux: [], erreur: t.commun.erreur });
      });
    return () => {
      annule = true;
    };
  }, [cle, parametres]);

  return (
    <div className="flex flex-col gap-4">
      <div className="-mx-4 overflow-x-auto px-4" role="radiogroup" aria-label={t.agenda.date}>
        <div className="flex gap-2">
          {jours.map((j) => {
            const d = parseISO(j);
            const actif = j === date;
            return (
              <button
                key={j}
                type="button"
                role="radio"
                aria-checked={actif}
                onClick={() => {
                  setDate(j);
                  onChangerDate?.();
                }}
                className={`flex w-16 shrink-0 flex-col items-center rounded-xl border py-2 text-sm transition ${
                  actif ? "border-marque bg-marque text-white" : "border-bordure bg-surface hover:border-marque"
                }`}
              >
                <span className="capitalize">{format(d, "EEE", { locale: fr })}</span>
                <span className="text-lg font-bold">{format(d, "d")}</span>
                <span className="text-xs">{format(d, "MMM", { locale: fr })}</span>
              </button>
            );
          })}
        </div>
      </div>

      {chargement ? (
        <p className="text-sm text-attenue" aria-live="polite">
          {t.parcours.chargement}
        </p>
      ) : resultat?.erreur ? (
        <p className="text-sm text-erreur">{resultat.erreur}</p>
      ) : resultat && resultat.creneaux.length === 0 ? (
        <p className="text-sm text-attenue">{t.parcours.aucunCreneau}</p>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="radiogroup" aria-label={t.agenda.heure}>
          {resultat?.creneaux.map((c) => {
            const actif = c.debut === choisi;
            return (
              <button
                key={`${c.debut}-${c.coiffeurId}`}
                type="button"
                role="radio"
                aria-checked={actif}
                onClick={() => onChoisir(c)}
                className={`h-12 rounded-xl border text-base font-semibold transition ${
                  actif ? "border-marque bg-marque text-white" : "border-bordure bg-surface hover:border-marque"
                }`}
              >
                {formatInTimeZone(c.debut, fuseau, "HH:mm")}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
