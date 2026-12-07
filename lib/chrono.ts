/**
 * Mesure des étapes d'une requête serveur, restituée dans l'en-tête standard
 * « Server-Timing » (visible dans l'onglet Réseau du navigateur, et par curl -I)
 * et dans les logs Vercel quand la requête est lente.
 */
export class Chrono {
  private readonly depart = performance.now();
  private dernier = this.depart;
  private readonly etapes: { nom: string; ms: number }[] = [];

  /** Clôt l'étape en cours sous le nom donné. */
  etape(nom: string): void {
    const maintenant = performance.now();
    this.etapes.push({ nom, ms: maintenant - this.dernier });
    this.dernier = maintenant;
  }

  total(): number {
    return performance.now() - this.depart;
  }

  /** « salon;dur=12.3, donnees;dur=40.1, total;dur=55.0 » */
  entete(): string {
    return [...this.etapes, { nom: "total", ms: this.total() }].map((e) => `${e.nom};dur=${e.ms.toFixed(1)}`).join(", ");
  }

  /** Écrit le détail dans les logs si la requête a dépassé `seuilMs`. */
  journaliserSiLent(contexte: string, seuilMs = 800): void {
    if (this.total() >= seuilMs) console.info(`[lent] ${contexte} ${this.entete()}`);
  }
}
