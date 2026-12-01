import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { BoutonSupprimer } from "@/components/bouton-supprimer";
import { Carte } from "@/components/ui";
import type { AccesSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import { ajouterIndisponibilite, supprimerIndisponibilite } from "./actions";
import { FormulaireIndisponibilite } from "./indisponibilites";

type Indispo = { id: string; debut: string; fin: string; motif: string | null };

/**
 * Indisponibilités à venir d'un coiffeur + formulaire d'ajout.
 * Utilisé par la fiche coiffeur (propriétaire) et par « Mes indisponibilités »
 * (coiffeur relié). L'appelant a déjà vérifié l'accès à ce coiffeur ; les
 * actions le revérifient.
 */
export async function ListeIndisponibilites({
  supabase,
  salonId,
  fuseau,
  coiffeurId,
  description = t.indisponibilites.description,
}: {
  supabase: AccesSalon["supabase"];
  salonId: string;
  fuseau: string;
  coiffeurId: string;
  description?: string;
}) {
  const maintenant = new Date();
  const { data } = await supabase
    .from("indisponibilites")
    .select("id, debut, fin, motif")
    .eq("coiffeur_id", coiffeurId)
    .gte("fin", maintenant.toISOString())
    .order("debut")
    .returns<Indispo[]>();
  const indispos = data ?? [];
  const formater = (iso: string) => formatInTimeZone(iso, fuseau, "EEE d MMM yyyy, HH:mm", { locale: fr });

  return (
    <Carte className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-bold">{t.indisponibilites.titre}</h2>
        <p className="text-sm text-attenue">{description}</p>
      </div>
      {indispos.length === 0 ? (
        <p className="text-sm text-attenue">{t.indisponibilites.aucune}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-bordure">
          {indispos.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 py-3">
              <span className="flex flex-col text-sm">
                <span>
                  {formater(i.debut)} → {formater(i.fin)}
                </span>
                {i.motif && <span className="text-attenue">{i.motif}</span>}
              </span>
              <BoutonSupprimer
                compact
                action={supprimerIndisponibilite.bind(null, salonId, coiffeurId, i.id)}
                libelle={t.indisponibilites.supprimer}
                confirmation={`${t.indisponibilites.supprimer} ?`}
              />
            </li>
          ))}
        </ul>
      )}
      <FormulaireIndisponibilite
        action={ajouterIndisponibilite.bind(null, salonId, coiffeurId)}
        aujourdhui={formatInTimeZone(maintenant, fuseau, "yyyy-MM-dd")}
      />
    </Carte>
  );
}
