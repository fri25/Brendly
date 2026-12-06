/**
 * Un salon n'est réservable en ligne que si au moins un coiffeur ACTIF réalise
 * un service ACTIF et a des horaires, et si le salon a des horaires d'ouverture.
 * Sinon, aucun créneau ne peut exister.
 * Cette fonction dit au propriétaire ce qui bloque, dans l'ordre où le régler.
 */
export type Blocage = "service" | "coiffeur" | "liaison" | "horaires" | "ouverture";

export type EtatEquipe = {
  servicesActifs: string[];
  coiffeurs: { actif: boolean; services: string[]; nbPlages: number }[];
  /** Nombre de plages d'ouverture du salon (toute la semaine). */
  nbPlagesSalon: number;
};

export function blocageReservation({ servicesActifs, coiffeurs, nbPlagesSalon }: EtatEquipe): Blocage | null {
  if (servicesActifs.length === 0) return "service";
  const actifs = coiffeurs.filter((c) => c.actif);
  if (actifs.length === 0) return "coiffeur";
  const actifsSet = new Set(servicesActifs);
  const qualifies = actifs.filter((c) => c.services.some((s) => actifsSet.has(s)));
  if (qualifies.length === 0) return "liaison";
  if (qualifies.every((c) => c.nbPlages === 0)) return "horaires";
  if (nbPlagesSalon === 0) return "ouverture";
  return null;
}
