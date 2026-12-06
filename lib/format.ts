/** Formatage pour l'affichage (français). */

/** Espace insécable fine, séparateur des milliers en français. */
const ESPACE_FINE = " ";

export function formaterPrix(montant: number | string | null | undefined, devise = "XOF"): string {
  if (montant === null || montant === undefined || montant === "") return "";
  const n = typeof montant === "string" ? Number(montant) : montant;
  // Franc CFA : écriture fixée ici, car le symbole varie selon le moteur (« FCFA » dans
  // certains navigateurs, « F CFA » côté serveur). Toujours « 10 000 F CFA », sans coupure.
  if (devise === "XOF" || devise === "XAF") {
    const chiffres = Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ESPACE_FINE);
    return `${chiffres} F CFA`;
  }
  try {
    return new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: devise,
      maximumFractionDigits: devise === "XOF" || devise === "XAF" ? 0 : 2,
    }).format(n);
  } catch {
    return `${n} ${devise}`;
  }
}

/** 45 → « 45 min », 90 → « 1 h 30 », 120 → « 2 h » */
export function formaterDuree(minutes: number | null | undefined): string {
  if (!minutes) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${String(m).padStart(2, "0")}`;
}
