/** État renvoyé par les Server Actions de formulaire. */
export type EtatAction = {
  /** Erreurs par champ. */
  erreurs?: Record<string, string>;
  /** Erreur générale. */
  message?: string;
  /** Message de réussite. */
  succes?: string;
  /** Change à chaque réussite : permet de vider le formulaire côté client. */
  cle?: number;
};

export const ETAT_INITIAL: EtatAction = {};

export function reussite(succes: string): EtatAction {
  return { succes, cle: Date.now() };
}
