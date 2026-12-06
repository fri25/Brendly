"use client";

import { useEffect, useRef, useState } from "react";
import { addDays, format, parseISO } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { t } from "@/lib/textes";

export type CreneauApi = { debut: string; fin: string; coiffeurId: string };

const JOURS_AFFICHES_MAX = 21;

/** Moments de la journée (heure du salon) : une longue grille d'heures devient trois blocs lisibles. */
const MOMENTS = [
  { libelle: t.parcours.matin, avant: 12 },
  { libelle: t.parcours.apresMidi, avant: 17 },
  { libelle: t.parcours.soir, avant: 24 },
] as const;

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
  delaiModificationH,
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
  /** Délai d'annulation du salon (heures) : les créneaux plus proches sont signalés comme non modifiables. */
  delaiModificationH?: number;
}) {
  const jours = Array.from({ length: Math.min(joursMax, JOURS_AFFICHES_MAX) + 1 }, (_, i) =>
    format(addDays(parseISO(aujourdhui), i), "yyyy-MM-dd"),
  );
  const [date, setDate] = useState(dateInitiale && jours.includes(dateInitiale) ? dateInitiale : jours[0]);
  // Le client n'a pas encore touché à la date : on peut l'amener sur le premier jour qui a des créneaux.
  const dateImposee = useRef(Boolean(dateInitiale && jours.includes(dateInitiale)));

  // Jours qui ont au moins un créneau : les autres (fermés, complets) sont grisés.
  const requeteJours = new URLSearchParams({ slug, date: jours[0], jours: String(jours.length), ...requete }).toString();
  const cleJours = `${requeteJours}#${version}`;
  const [disponibles, setDisponibles] = useState<{ cle: string; jours: Set<string> } | null>(null);
  const joursConnus = disponibles?.cle === cleJours ? disponibles.jours : null;

  useEffect(() => {
    let annule = false;
    fetch(`/api/creneaux?${requeteJours}`, { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok || annule) return;
        const { disponibles: liste } = (await r.json()) as { disponibles: string[] };
        const ensemble = new Set(liste);
        setDisponibles({ cle: cleJours, jours: ensemble });
        if (!dateImposee.current && liste.length > 0) {
          setDate((actuelle) => (ensemble.has(actuelle) ? actuelle : liste[0]));
        }
      })
      .catch(() => {
        // Sans cette information, tous les jours restent cliquables : rien de bloquant.
      });
    return () => {
      annule = true;
    };
  }, [cleJours, requeteJours]);

  const parametres = new URLSearchParams({ slug, date, ...requete }).toString();
  const cle = `${parametres}#${version}`;
  const [resultat, setResultat] = useState<{ cle: string; creneaux: CreneauApi[]; erreur?: string; recuLe?: number } | null>(null);
  const chargement = resultat?.cle !== cle;
  const bandeJours = useRef<HTMLDivElement>(null);

  // Jour choisi plus loin dans la bande (retour sur l'étape, premier jour libre) : on le ramène à l'écran.
  useEffect(() => {
    bandeJours.current?.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [date]);

  // Créneaux trop proches pour être encore modifiables en ligne après la réservation.
  const limite = delaiModificationH && resultat?.recuLe ? resultat.recuLe + delaiModificationH * 3600_000 : null;
  const proche = (c: CreneauApi) => limite !== null && new Date(c.debut).getTime() < limite;
  const avecProches = Boolean(resultat?.creneaux.some(proche));

  const parMoment = MOMENTS.map((m, i) => ({
    libelle: m.libelle,
    creneaux: (resultat?.creneaux ?? []).filter((c) => {
      const h = Number(formatInTimeZone(c.debut, fuseau, "H"));
      return h < m.avant && (i === 0 || h >= MOMENTS[i - 1].avant);
    }),
  })).filter((m) => m.creneaux.length > 0);

  useEffect(() => {
    let annule = false;
    fetch(`/api/creneaux?${parametres}`, { cache: "no-store" })
      .then(async (r) => {
        const corps = await r.json();
        if (!annule) setResultat({ cle, creneaux: r.ok ? corps.creneaux : [], erreur: r.ok ? undefined : corps.erreur, recuLe: Date.now() });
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
      <div className="flex items-center gap-1">
        <FlecheBande sens={-1} bande={bandeJours} />
      {/* Barre de défilement masquée (blanche et criarde en thème sombre) ; un fondu sur les bords signale la suite. */}
      <div
        ref={bandeJours}
        className="min-w-0 flex-1 overflow-x-auto scroll-smooth px-1 py-0.5 [mask-image:linear-gradient(to_right,transparent,black_0.75rem,black_calc(100%-1.5rem),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="radiogroup"
        aria-label={t.agenda.date}
      >
        <div className="flex gap-2 pr-4">
          {jours.map((j) => {
            const d = parseISO(j);
            const actif = j === date;
            const complet = joursConnus !== null && !joursConnus.has(j);
            return (
              <button
                key={j}
                type="button"
                role="radio"
                aria-checked={actif}
                aria-disabled={complet || undefined}
                aria-label={complet ? `${format(d, "EEEE d MMMM", { locale: fr })}, ${t.parcours.jourComplet}` : undefined}
                onClick={() => {
                  if (complet) return;
                  dateImposee.current = true;
                  setDate(j);
                  onChangerDate?.();
                }}
                className={`flex w-16 shrink-0 flex-col items-center rounded-xl border py-2 text-sm transition ${
                  actif
                    ? "border-marque bg-marque text-white shadow-sm"
                    : complet
                      ? "cursor-not-allowed border-dashed border-bordure bg-transparent text-attenue line-through decoration-1"
                      : "border-bordure bg-surface hover:border-marque"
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
        <FlecheBande sens={1} bande={bandeJours} />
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
        <div className="flex flex-col gap-4" role="radiogroup" aria-label={t.agenda.heure}>
          {parMoment.map((moment) => (
            <div key={moment.libelle} className="flex flex-col gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-attenue">{moment.libelle}</p>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                {moment.creneaux.map((c) => {
                  const actif = c.debut === choisi;
                  const nonModifiable = proche(c);
                  return (
                    <button
                      key={`${c.debut}-${c.coiffeurId}`}
                      type="button"
                      role="radio"
                      aria-checked={actif}
                      onClick={() => onChoisir(c)}
                      className={`relative h-11 rounded-xl border text-sm font-semibold tabular-nums transition ${
                        actif ? "border-marque bg-marque text-white" : "border-bordure bg-surface hover:border-marque hover:bg-marque/5"
                      }`}
                    >
                      {formatInTimeZone(c.debut, fuseau, "HH:mm")}
                      {nonModifiable && (
                        <span aria-hidden className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-amber-500" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {avecProches && delaiModificationH && (
            <p className="flex items-start gap-2 text-sm text-attenue">
              <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-amber-500" />
              {t.parcours.nonModifiableLegende(delaiModificationH)}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** Flèche de défilement de la bande des jours (souris, grand écran) ; au doigt, on fait glisser. */
function FlecheBande({ sens, bande }: { sens: 1 | -1; bande: React.RefObject<HTMLDivElement | null> }) {
  return (
    <button
      type="button"
      aria-label={sens === 1 ? t.parcours.joursSuivants : t.parcours.joursPrecedents}
      onClick={() => bande.current?.scrollBy({ left: sens * 280 })}
      className="hidden size-9 shrink-0 items-center justify-center rounded-full border border-bordure bg-surface text-lg text-attenue hover:border-marque hover:text-texte sm:flex"
    >
      {sens === 1 ? "›" : "‹"}
    </button>
  );
}
