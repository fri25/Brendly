/** Formatage pour l'affichage (français). */

export function formaterPrix(montant: number | string | null | undefined, devise = "XOF"): string {
  if (montant === null || montant === undefined || montant === "") return "";
  const n = typeof montant === "string" ? Number(montant) : montant;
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
