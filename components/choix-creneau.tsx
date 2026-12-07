"use client";

import { useEffect, useRef, useState } from "react";
import { addDays, format, parseISO } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { t } from "@/lib/textes";

export type CreneauApi = { debut: string; fin: string; coiffeurId: string };

const JOURS_AFFICHES_MAX = 21;

type Ouverture = { disponibles: string[]; date: string; creneaux: CreneauApi[] };

/** Requête d'ouverture : jours libres + jour à afficher et ses créneaux, en un seul appel. */
export function urlOuverture(slug: string, date: string, nbJours: number, requete: Record<string, string>): string {
  return `/api/creneaux?${new URLSearchParams({ slug, date, jours: String(nbJours), premier: "1", ...requete })}`;
}

/** Nombre de jours de la bande (aujourd'hui compris). */
export function nbJoursBande(joursMax: number): number {
  return Math.min(joursMax, JOURS_AFFICHES_MAX) + 1;
}

// Préchargement (dès l'étape « Coiffeur ») : la réponse attend ici d'être utilisée, 30 s au plus.
const DUREE_PRECHARGEMENT_MS = 30_000;
const precharges = new Map<string, { promesse: Promise<Ouverture | null>; le: number }>();

function chargerOuverture(url: string): Promise<Ouverture | null> {
  return fetch(url, { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<Ouverture>) : null))
    .catch(() => null);
}

/** Lance la requête d'ouverture en avance ; ChoixCreneau la reprendra si elle est encore fraîche. */
export function prechargerCreneaux(url: string): void {
  const existant = precharges.get(url);
  if (existant && Date.now() - existant.le < DUREE_PRECHARGEMENT_MS) return;
  precharges.set(url, { promesse: chargerOuverture(url), le: Date.now() });
}

/** Réponse préchargée (une seule fois) ou nouvelle requête. */
function ouverture(url: string): Promise<Ouverture | null> {
  const p = precharges.get(url);
  precharges.delete(url);
  return p && Date.now() - p.le < DUREE_PRECHARGEMENT_MS ? p.promesse : chargerOuverture(url);
}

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
 *
 * À l'ouverture, un seul appel ramène les jours libres ET les créneaux du jour à
 * afficher (le premier jour libre si aujourd'hui est complet) ; ensuite, chaque
 * jour touché est chargé seul.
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
  /** Jour affiché à l'ouverture (ex. celui déjà choisi), sinon le premier jour libre. */
  dateInitiale?: string | null;
  /** Délai d'annulation du salon (heures) : les créneaux plus proches sont signalés comme non modifiables. */
  delaiModificationH?: number;
}) {
  const jours = Array.from({ length: nbJoursBande(joursMax) }, (_, i) => format(addDays(parseISO(aujourdhui), i), "yyyy-MM-dd"));
  const dateImposee = Boolean(dateInitiale && jours.includes(dateInitiale));
  const [date, setDate] = useState(dateImposee ? dateInitiale! : jours[0]);
  // Jour touché par le client avant la réponse d'ouverture : il prime, on ne le déplace plus.
  const jourTouche = useRef<string | null>(null);

  // Ouverture : jours libres (les autres, fermés ou complets, sont grisés) + créneaux du premier jour utile.
  const urlDOuverture = urlOuverture(slug, dateImposee ? dateInitiale! : jours[0], jours.length, requete);
  const cleOuverture = `${urlDOuverture}#${version}`;
  const [disponibles, setDisponibles] = useState<{ cle: string; jours: Set<string> | null } | null>(null);
  const ouvertureFaite = disponibles?.cle === cleOuverture;
  const joursConnus = ouvertureFaite ? disponibles.jours : null;

  const parametres = new URLSearchParams({ slug, date, ...requete }).toString();
  const cle = `${parametres}#${version}`;
  const [resultat, setResultat] = useState<{ cle: string; creneaux: CreneauApi[]; erreur?: string; recuLe?: number } | null>(null);
  const chargement = resultat?.cle !== cle;
  const bandeJours = useRef<HTMLDivElement>(null);
  const cleDuJour = (j: string) => `${new URLSearchParams({ slug, date: j, ...requete })}#${version}`;

  useEffect(() => {
    let annule = false;
    ouverture(urlDOuverture).then((o) => {
      if (annule) return;
      // Échec : tous les jours restent cliquables et le jour affiché est chargé seul (effet suivant).
      setDisponibles({ cle: cleOuverture, jours: o ? new Set(o.disponibles) : null });
      if (!o) return;
      const recuLe = Date.now();
      const touche = jourTouche.current;
      if (touche) {
        // Le client a déjà choisi un autre jour : ses créneaux arrivent par l'effet suivant.
        if (touche === o.date) setResultat({ cle: cleDuJour(o.date), creneaux: o.creneaux, recuLe });
      } else if (dateImposee && o.date !== dateInitiale) {
        // Jour imposé (retour sur l'étape, créneau pris) devenu complet : on le montre vide.
        setResultat({ cle: cleDuJour(dateInitiale!), creneaux: [], recuLe });
      } else {
        setDate(o.date);
        setResultat({ cle: cleDuJour(o.date), creneaux: o.creneaux, recuLe });
      }
    });
    return () => {
      annule = true;
    };
    // cleOuverture résume toutes les dépendances (URL d'ouverture + version).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleOuverture]);

  // Jour touché par le client (ou ouverture en échec) : chargement de ce seul jour.
  const dejaCharge = resultat?.cle === cle;
  useEffect(() => {
    if (!ouvertureFaite || dejaCharge) return;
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
  }, [cle, parametres, ouvertureFaite, dejaCharge]);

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
                  jourTouche.current = j;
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
        <SqueletteCreneaux />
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

/** Pendant le chargement : la forme de la grille des heures, plutôt qu'un texte seul. */
function SqueletteCreneaux() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <p className="sr-only" role="status">
        {t.parcours.chargement}
      </p>
      {[8, 4].map((n, i) => (
        <div key={i} className="flex flex-col gap-2" aria-hidden>
          <span className="h-3 w-20 animate-pulse rounded bg-bordure/60" />
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
            {Array.from({ length: n }, (_, k) => (
              <span key={k} className="h-11 animate-pulse rounded-xl border border-bordure bg-bordure/40" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
