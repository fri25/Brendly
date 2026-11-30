import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { BoutonSupprimer } from "@/components/bouton-supprimer";
import { EditeurHoraires } from "@/components/editeur-horaires";
import { Carte, LienRetour } from "@/components/ui";
import { normaliserHeure, trierPlages, type Plage } from "@/lib/horaires";
import { estUuid, exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import {
  ajouterIndisponibilite,
  enregistrerCoiffeur,
  enregistrerHorairesCoiffeur,
  supprimerCoiffeur,
  supprimerIndisponibilite,
} from "../actions";
import { FormulaireCoiffeur, type CoiffeurEdite } from "../formulaire";
import { FormulaireIndisponibilite } from "../indisponibilites";

export const metadata: Metadata = { title: t.equipe.modifier };

type Horaire = { jour_semaine: number; heure_debut: string; heure_fin: string };
type Indispo = { id: string; debut: string; fin: string; motif: string | null };

export default async function PageCoiffeur({
  params,
}: {
  params: Promise<{ salonId: string; coiffeurId: string }>;
}) {
  const { salonId, coiffeurId } = await params;
  if (!estUuid(coiffeurId)) notFound();
  const { salon, supabase } = await exigerSalon(salonId);

  const { data: coiffeur } = await supabase
    .from("coiffeurs")
    .select("nom, specialites, photo_url, actif")
    .eq("id", coiffeurId)
    .eq("salon_id", salon.id)
    .maybeSingle<CoiffeurEdite>();
  if (!coiffeur) notFound();

  const maintenant = new Date();
  const [{ data: services }, { data: liaisons }, { data: horaires }, { data: indispos }] = await Promise.all([
    supabase.from("services").select("id, nom").eq("salon_id", salon.id).order("nom"),
    supabase.from("coiffeurs_services").select("service_id").eq("salon_id", salon.id).eq("coiffeur_id", coiffeurId),
    supabase
      .from("horaires_coiffeurs")
      .select("jour_semaine, heure_debut, heure_fin")
      .eq("coiffeur_id", coiffeurId)
      .returns<Horaire[]>(),
    supabase
      .from("indisponibilites")
      .select("id, debut, fin, motif")
      .eq("coiffeur_id", coiffeurId)
      .gte("fin", maintenant.toISOString())
      .order("debut")
      .returns<Indispo[]>(),
  ]);

  const plages: Plage[] = trierPlages(
    (horaires ?? []).map((h) => ({
      jour: h.jour_semaine,
      debut: normaliserHeure(h.heure_debut),
      fin: normaliserHeure(h.heure_fin),
    })),
  );
  const fuseau = salon.fuseau_horaire;
  const formater = (iso: string) => formatInTimeZone(iso, fuseau, "EEE d MMM yyyy, HH:mm", { locale: fr });

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
      <LienRetour href={`/dashboard/${salon.id}/equipe`} />

      <Carte className="flex flex-col gap-6">
        <h1 className="text-2xl font-bold">{coiffeur.nom}</h1>
        <FormulaireCoiffeur
          action={enregistrerCoiffeur.bind(null, salon.id, coiffeurId)}
          salonId={salon.id}
          coiffeur={coiffeur}
          services={services ?? []}
          servicesChoisis={(liaisons ?? []).map((l) => l.service_id as string)}
        />
      </Carte>

      <Carte className="flex flex-col gap-4">
        <h2 className="text-lg font-bold">{t.horaires.titreCoiffeur}</h2>
        <EditeurHoraires
          plagesInitiales={plages}
          action={enregistrerHorairesCoiffeur.bind(null, salon.id, coiffeurId)}
        />
      </Carte>

      <Carte className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-bold">{t.indisponibilites.titre}</h2>
          <p className="text-sm text-attenue">{t.indisponibilites.description}</p>
        </div>
        {(indispos ?? []).length === 0 ? (
          <p className="text-sm text-attenue">{t.indisponibilites.aucune}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-bordure">
            {(indispos ?? []).map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 py-3">
                <span className="flex flex-col text-sm">
                  <span>
                    {formater(i.debut)} → {formater(i.fin)}
                  </span>
                  {i.motif && <span className="text-attenue">{i.motif}</span>}
                </span>
                <BoutonSupprimer
                  compact
                  action={supprimerIndisponibilite.bind(null, salon.id, coiffeurId, i.id)}
                  libelle={t.indisponibilites.supprimer}
                  confirmation={`${t.indisponibilites.supprimer} ?`}
                />
              </li>
            ))}
          </ul>
        )}
        <FormulaireIndisponibilite
          action={ajouterIndisponibilite.bind(null, salon.id, coiffeurId)}
          aujourdhui={formatInTimeZone(maintenant, fuseau, "yyyy-MM-dd")}
        />
      </Carte>

      <BoutonSupprimer
        action={supprimerCoiffeur.bind(null, salon.id, coiffeurId)}
        libelle={t.equipe.supprimer}
        confirmation={t.equipe.confirmerSuppression}
      />
    </div>
  );
}
