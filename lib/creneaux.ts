/**
 * Calcul des créneaux disponibles (IMPLEMENTATION.md §7).
 *
 * Fonction PURE : aucune lecture en base, tout est passé en paramètre,
 * ce qui la rend testable et réutilisable (réservation, déplacement, API).
 * Le serveur reste la seule source de vérité : le navigateur ne fait
 * qu'afficher ce que renvoie /api/creneaux.
 *
 * Toutes les comparaisons se font en UTC (millisecondes depuis l'époque) ;
 * les plages horaires « HH:MM » sont converties depuis le fuseau du salon
 * avec date-fns-tz, ce qui gère les changements d'heure.
 */
import { fromZonedTime } from "date-fns-tz";
import type { Plage } from "@/lib/horaires";

/** Écart entre deux débuts de créneaux possibles (validé : 30 minutes). */
export const PAS_MIN = 30;

export type Intervalle = { debut: number; fin: number };
export type Periode = { debut: Date | string; fin: Date | string };

export type CoiffeurDispo = {
  id: string;
  /** Horaires hebdomadaires du coiffeur. */
  horaires: Plage[];
  /** Indisponibilités + rendez-vous en_attente/confirme qui touchent la journée. */
  occupations: Periode[];
};

export type ParametresCreneaux = {
  /** Jour demandé, en date locale du salon : « 2030-01-15 ». */
  date: string;
  fuseau: string;
  dureeMin: number;
  pasMin?: number;
  maintenant: Date;
  /** Délais du salon ; null = pas de contrainte (rendez-vous saisi par le salon). */
  delaiMinH?: number | null;
  delaiMaxJ?: number | null;
  /** Horaires d'ouverture ; vide = jamais configurés, donc salon fermé (aucun créneau). */
  horairesSalon: Plage[];
  fermetures: { date_debut: string; date_fin: string }[];
  coiffeurs: CoiffeurDispo[];
};

export type Creneau = { debut: Date; fin: Date; coiffeurId: string };

const MINUTE = 60_000;
const HEURE = 60 * MINUTE;
const JOUR = 24 * HEURE;

/** Jour de la semaine (0 = dimanche) d'une date calendaire, indépendamment du fuseau. */
export function jourSemaine(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

/** Plages hebdomadaires du jour → intervalles UTC. */
export function plagesDuJour(plages: Plage[], date: string, fuseau: string): Intervalle[] {
  const jour = jourSemaine(date);
  return plages
    .filter((p) => p.jour === jour)
    .map((p) => ({
      debut: fromZonedTime(`${date}T${p.debut}:00`, fuseau).getTime(),
      fin: fromZonedTime(`${date}T${p.fin}:00`, fuseau).getTime(),
    }))
    .filter((i) => i.fin > i.debut);
}

/** Trie et fusionne les intervalles qui se chevauchent ou se touchent. */
export function fusionner(intervalles: Intervalle[]): Intervalle[] {
  const tries = [...intervalles].filter((i) => i.fin > i.debut).sort((a, b) => a.debut - b.debut);
  const res: Intervalle[] = [];
  for (const i of tries) {
    const dernier = res.at(-1);
    if (dernier && i.debut <= dernier.fin) dernier.fin = Math.max(dernier.fin, i.fin);
    else res.push({ ...i });
  }
  return res;
}

/** Intersection de deux listes d'intervalles fusionnés. */
export function intersecter(a: Intervalle[], b: Intervalle[]): Intervalle[] {
  const res: Intervalle[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const debut = Math.max(a[i].debut, b[j].debut);
    const fin = Math.min(a[i].fin, b[j].fin);
    if (fin > debut) res.push({ debut, fin });
    if (a[i].fin < b[j].fin) i++;
    else j++;
  }
  return res;
}

/** Retire les périodes occupées des intervalles libres (listes fusionnées). */
export function soustraire(libres: Intervalle[], occupes: Intervalle[]): Intervalle[] {
  const res: Intervalle[] = [];
  for (const l of libres) {
    let curseur = l.debut;
    for (const o of occupes) {
      if (o.fin <= curseur || o.debut >= l.fin) continue;
      if (o.debut > curseur) res.push({ debut: curseur, fin: o.debut });
      curseur = Math.max(curseur, o.fin);
      if (curseur >= l.fin) break;
    }
    if (curseur < l.fin) res.push({ debut: curseur, fin: l.fin });
  }
  return res;
}

function versIntervalle(p: Periode): Intervalle {
  return { debut: new Date(p.debut).getTime(), fin: new Date(p.fin).getTime() };
}

/** Vrai si la date locale tombe dans une fermeture du salon (bornes incluses). */
export function estFerme(date: string, fermetures: ParametresCreneaux["fermetures"]): boolean {
  return fermetures.some((f) => date >= f.date_debut && date <= f.date_fin);
}

/**
 * Créneaux libres de chaque coiffeur pour la journée demandée.
 * Les débuts possibles sont : le début de chaque intervalle libre (juste après
 * un rendez-vous, par exemple) + la grille alignée sur le pas depuis minuit local.
 */
export function calculerCreneaux(p: ParametresCreneaux): Creneau[] {
  // Sans horaires d'ouverture, le salon est « Fermé » partout (page publique, page Horaires) :
  // on ne propose rien plutôt que de prendre des clients un jour de fermeture.
  if (p.horairesSalon.length === 0 || estFerme(p.date, p.fermetures)) return [];

  const duree = p.dureeMin * MINUTE;
  const pas = (p.pasMin ?? PAS_MIN) * MINUTE;
  const maintenant = p.maintenant.getTime();
  const borneMin = maintenant + (p.delaiMinH ?? 0) * HEURE;
  const borneMax = p.delaiMaxJ != null ? maintenant + p.delaiMaxJ * JOUR : Number.POSITIVE_INFINITY;
  const minuitLocal = fromZonedTime(`${p.date}T00:00:00`, p.fuseau).getTime();
  const ouverture = fusionner(plagesDuJour(p.horairesSalon, p.date, p.fuseau));

  const res: Creneau[] = [];
  for (const coiffeur of p.coiffeurs) {
    let libres = fusionner(plagesDuJour(coiffeur.horaires, p.date, p.fuseau));
    libres = intersecter(libres, ouverture);
    libres = soustraire(libres, fusionner(coiffeur.occupations.map(versIntervalle)));

    for (const intervalle of libres) {
      const departs = new Set<number>([intervalle.debut]);
      const premierAligne = minuitLocal + Math.ceil((intervalle.debut - minuitLocal) / pas) * pas;
      for (let d = premierAligne; d + duree <= intervalle.fin; d += pas) departs.add(d);

      for (const debut of [...departs].sort((a, b) => a - b)) {
        if (debut + duree > intervalle.fin) continue;
        if (debut < borneMin || debut > borneMax) continue;
        res.push({ debut: new Date(debut), fin: new Date(debut + duree), coiffeurId: coiffeur.id });
      }
    }
  }

  return res.sort((a, b) => a.debut.getTime() - b.debut.getTime() || a.coiffeurId.localeCompare(b.coiffeurId));
}

/**
 * « Sans préférence » : un seul créneau par heure de début, attribué au coiffeur
 * libre le moins chargé de la journée (à égalité : ordre stable par identifiant).
 */
export function choisirSansPreference(creneaux: Creneau[], charge: Map<string, number>): Creneau[] {
  const parDebut = new Map<number, Creneau>();
  for (const c of creneaux) {
    const cle = c.debut.getTime();
    const actuel = parDebut.get(cle);
    if (!actuel) {
      parDebut.set(cle, c);
      continue;
    }
    const chargeC = charge.get(c.coiffeurId) ?? 0;
    const chargeActuel = charge.get(actuel.coiffeurId) ?? 0;
    if (chargeC < chargeActuel || (chargeC === chargeActuel && c.coiffeurId < actuel.coiffeurId)) {
      parDebut.set(cle, c);
    }
  }
  return [...parDebut.values()].sort((a, b) => a.debut.getTime() - b.debut.getTime());
}
