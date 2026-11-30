import type { Metadata } from "next";
import { format, parseISO } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { BoutonSupprimer } from "@/components/bouton-supprimer";
import { EditeurHoraires } from "@/components/editeur-horaires";
import { Carte, EnTetePage } from "@/components/ui";
import { normaliserHeure, trierPlages } from "@/lib/horaires";
import { exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import { ajouterFermeture, enregistrerHorairesSalon, supprimerFermeture } from "./actions";
import { FormulaireFermeture } from "./fermetures";

export const metadata: Metadata = { title: t.nav.horaires };

type Horaire = { jour_semaine: number; heure_debut: string; heure_fin: string };
type Fermeture = { id: string; date_debut: string; date_fin: string; motif: string | null };

export default async function PageHorairesSalon({ params }: { params: Promise<{ salonId: string }> }) {
  const { salonId } = await params;
  const { salon, supabase } = await exigerSalon(salonId);
  const aujourdhui = formatInTimeZone(new Date(), salon.fuseau_horaire, "yyyy-MM-dd");

  const [{ data: horaires }, { data: fermetures }] = await Promise.all([
    supabase
      .from("horaires_salon")
      .select("jour_semaine, heure_debut, heure_fin")
      .eq("salon_id", salon.id)
      .returns<Horaire[]>(),
    supabase
      .from("fermetures_salon")
      .select("id, date_debut, date_fin, motif")
      .eq("salon_id", salon.id)
      .gte("date_fin", aujourdhui)
      .order("date_debut")
      .returns<Fermeture[]>(),
  ]);

  const plages = trierPlages(
    (horaires ?? []).map((h) => ({
      jour: h.jour_semaine,
      debut: normaliserHeure(h.heure_debut),
      fin: normaliserHeure(h.heure_fin),
    })),
  );
  // Dates locales du salon (type date) : pas de conversion de fuseau.
  const formaterDate = (d: string) => format(parseISO(d), "EEE d MMM yyyy", { locale: fr });

  return (
    <>
      <EnTetePage titre={t.horaires.titreSalon} />

      <Carte className="flex flex-col gap-4">
        <p className="text-sm text-attenue">{t.horaires.descriptionSalon}</p>
        <EditeurHoraires plagesInitiales={plages} action={enregistrerHorairesSalon.bind(null, salon.id)} />
      </Carte>

      <Carte className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-bold">{t.fermetures.titre}</h2>
          <p className="text-sm text-attenue">{t.fermetures.description}</p>
        </div>
        {(fermetures ?? []).length === 0 ? (
          <p className="text-sm text-attenue">{t.fermetures.aucune}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-bordure">
            {(fermetures ?? []).map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-3 py-3">
                <span className="flex flex-col text-sm">
                  <span>
                    {f.date_debut === f.date_fin
                      ? formaterDate(f.date_debut)
                      : `${formaterDate(f.date_debut)} → ${formaterDate(f.date_fin)}`}
                  </span>
                  {f.motif && <span className="text-attenue">{f.motif}</span>}
                </span>
                <BoutonSupprimer
                  compact
                  action={supprimerFermeture.bind(null, salon.id, f.id)}
                  libelle={t.fermetures.supprimer}
                  confirmation={`${t.fermetures.supprimer} ?`}
                />
              </li>
            ))}
          </ul>
        )}
        <FormulaireFermeture action={ajouterFermeture.bind(null, salon.id)} aujourdhui={aujourdhui} />
      </Carte>
    </>
  );
}
