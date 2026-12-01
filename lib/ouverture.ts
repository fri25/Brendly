/**
 * « Ouvert maintenant » d'après les horaires d'ouverture et les fermetures
 * exceptionnelles du salon, dans le fuseau du salon.
 */
import { addDays, format, parseISO } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import { JOURS, enMinutes, type Plage } from "@/lib/horaires";

export type EtatOuverture =
  | { ouvert: true; fermeA: string }
  | { ouvert: false; prochaine: { jour: string; heure: string } | null };

const NOM_JOUR = new Map(JOURS.map((j) => [j.valeur, j.nom.toLowerCase()]));

export function etatOuverture(
  horaires: Plage[],
  fermetures: { date_debut: string; date_fin: string }[],
  fuseau: string,
  maintenant: Date,
): EtatOuverture {
  const aujourdhui = formatInTimeZone(maintenant, fuseau, "yyyy-MM-dd");
  const minutes = enMinutes(formatInTimeZone(maintenant, fuseau, "HH:mm"));
  const ferme = (date: string) => fermetures.some((f) => date >= f.date_debut && date <= f.date_fin);
  const plagesDu = (date: string) => {
    const jour = parseISO(date).getDay();
    return horaires.filter((p) => p.jour === jour).sort((a, b) => enMinutes(a.debut) - enMinutes(b.debut));
  };

  if (!ferme(aujourdhui)) {
    const enCours = plagesDu(aujourdhui).find((p) => minutes >= enMinutes(p.debut) && minutes < enMinutes(p.fin));
    if (enCours) return { ouvert: true, fermeA: enCours.fin };
    const plusTard = plagesDu(aujourdhui).find((p) => enMinutes(p.debut) > minutes);
    if (plusTard) return { ouvert: false, prochaine: { jour: "aujourd'hui", heure: plusTard.debut } };
  }

  // Prochaine ouverture dans les 14 jours.
  for (let i = 1; i <= 14; i++) {
    const date = format(addDays(parseISO(aujourdhui), i), "yyyy-MM-dd");
    if (ferme(date)) continue;
    const premiere = plagesDu(date)[0];
    if (premiere) {
      const jour = i === 1 ? "demain" : NOM_JOUR.get(parseISO(date).getDay()) ?? "";
      return { ouvert: false, prochaine: { jour, heure: premiere.debut } };
    }
  }
  return { ouvert: false, prochaine: null };
}
