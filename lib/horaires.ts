/**
 * Plages horaires hebdomadaires (coiffeurs et salon).
 * jour : 0 = dimanche … 6 = samedi (comme en base et comme Date.getDay()).
 */

export type Plage = { jour: number; debut: string; fin: string };

/** Ordre d'affichage : la semaine commence le lundi. */
export const JOURS: { valeur: number; nom: string }[] = [
  { valeur: 1, nom: "Lundi" },
  { valeur: 2, nom: "Mardi" },
  { valeur: 3, nom: "Mercredi" },
  { valeur: 4, nom: "Jeudi" },
  { valeur: 5, nom: "Vendredi" },
  { valeur: 6, nom: "Samedi" },
  { valeur: 0, nom: "Dimanche" },
];

export const HEURE_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

/** « 09:30 » → 570 */
export function enMinutes(heure: string): number {
  const [h, m] = heure.split(":").map(Number);
  return h * 60 + m;
}

/** « 09:30:00 » (format Postgres) → « 09:30 » */
export function normaliserHeure(heure: string): string {
  return heure.slice(0, 5);
}

/**
 * Renvoie la première paire de plages qui se chevauchent le même jour, ou null.
 * Des plages qui se touchent (12:00-14:00 et 14:00-18:00) ne se chevauchent pas.
 */
export function premierChevauchement(plages: Plage[]): [Plage, Plage] | null {
  const parJour = new Map<number, Plage[]>();
  for (const p of plages) {
    const liste = parJour.get(p.jour) ?? [];
    liste.push(p);
    parJour.set(p.jour, liste);
  }
  for (const liste of parJour.values()) {
    const triees = [...liste].sort((a, b) => enMinutes(a.debut) - enMinutes(b.debut));
    for (let i = 1; i < triees.length; i++) {
      if (enMinutes(triees[i].debut) < enMinutes(triees[i - 1].fin)) {
        return [triees[i - 1], triees[i]];
      }
    }
  }
  return null;
}

/** Trie par jour (lundi d'abord) puis par heure de début. */
export function trierPlages(plages: Plage[]): Plage[] {
  const rang = (jour: number) => (jour + 6) % 7; // lundi = 0 … dimanche = 6
  return [...plages].sort(
    (a, b) => rang(a.jour) - rang(b.jour) || enMinutes(a.debut) - enMinutes(b.debut),
  );
}
