import { urlSite } from "@/lib/site";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { BoutonAction } from "@/components/bouton-action";
import { BoutonSupprimer } from "@/components/bouton-supprimer";
import { EditeurHoraires } from "@/components/editeur-horaires";
import { Alerte, Carte, LienRetour } from "@/components/ui";
import { lireCompteRelie } from "@/lib/equipe";
import { normaliserHeure, trierPlages, type Plage } from "@/lib/horaires";
import { estUuid, exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import {
  creerInvitation,
  enregistrerCoiffeur,
  enregistrerHorairesCoiffeur,
  retirerAcces,
  revoquerInvitation,
  supprimerCoiffeur,
} from "../actions";
import { FormulaireCoiffeur, type CoiffeurEdite } from "../formulaire";
import { LienInvitation } from "../lien-invitation";
import { ListeIndisponibilites } from "../liste-indisponibilites";

export const metadata: Metadata = { title: t.equipe.modifier };

type Horaire = { jour_semaine: number; heure_debut: string; heure_fin: string };
type Invitation = { token: string; expire_le: string };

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
    .select("nom, specialites, photo_url, actif, profile_id")
    .eq("id", coiffeurId)
    .eq("salon_id", salon.id)
    .maybeSingle<CoiffeurEdite & { profile_id: string | null }>();
  if (!coiffeur) notFound();

  const [{ data: services }, { data: liaisons }, { data: horaires }, { data: invitation }, compte] = await Promise.all([
    supabase.from("services").select("id, nom").eq("salon_id", salon.id).order("nom"),
    supabase.from("coiffeurs_services").select("service_id").eq("salon_id", salon.id).eq("coiffeur_id", coiffeurId),
    supabase
      .from("horaires_coiffeurs")
      .select("jour_semaine, heure_debut, heure_fin")
      .eq("coiffeur_id", coiffeurId)
      .returns<Horaire[]>(),
    supabase
      .from("invitations_coiffeurs")
      .select("token, expire_le")
      .eq("salon_id", salon.id)
      .eq("coiffeur_id", coiffeurId)
      .maybeSingle<Invitation>(),
    // Propriété du salon vérifiée ci-dessus (exigerSalon + filtre salon_id).
    coiffeur.profile_id ? lireCompteRelie(coiffeur.profile_id) : Promise.resolve(null),
  ]);

  const plages: Plage[] = trierPlages(
    (horaires ?? []).map((h) => ({
      jour: h.jour_semaine,
      debut: normaliserHeure(h.heure_debut),
      fin: normaliserHeure(h.heure_fin),
    })),
  );
  const fuseau = salon.fuseau_horaire;
  const ta = t.acces;
  const invitationValide = invitation && new Date(invitation.expire_le) > new Date();
  const lienInvitation = invitation ? `${urlSite()}/invitation/${invitation.token}` : "";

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

      <ListeIndisponibilites supabase={supabase} salonId={salon.id} fuseau={fuseau} coiffeurId={coiffeurId} />

      {/* Accès du coiffeur à son planning (F1.5) */}
      <Carte className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-bold">{ta.titre}</h2>
          <p className="text-sm text-attenue">{ta.description}</p>
        </div>
        {coiffeur.profile_id ? (
          <>
            <div className="flex flex-col gap-0.5 rounded-xl bg-fond px-4 py-3 text-sm">
              <span className="text-attenue">{ta.relieA}</span>
              <span className="font-medium">{compte?.nom ?? "—"}</span>
              {compte?.email && <span className="text-attenue">{compte.email}</span>}
            </div>
            <BoutonSupprimer
              action={retirerAcces.bind(null, salon.id, coiffeurId)}
              libelle={ta.retirer}
              confirmation={ta.confirmerRetrait}
            />
          </>
        ) : invitation && invitationValide ? (
          <>
            <LienInvitation lien={lienInvitation} message={ta.messageInvitation(salon.nom, lienInvitation)} />
            <p className="text-xs text-attenue">
              {ta.lienAide(formatInTimeZone(invitation.expire_le, fuseau, "d MMMM 'à' HH:mm", { locale: fr }))}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <BoutonAction action={creerInvitation.bind(null, salon.id, coiffeurId)} libelle={ta.nouveauLien} />
              <BoutonSupprimer
                action={revoquerInvitation.bind(null, salon.id, coiffeurId)}
                libelle={ta.revoquer}
                confirmation={ta.confirmerRevocation}
                compact
              />
            </div>
          </>
        ) : (
          <>
            {invitation && <Alerte type="erreur">{ta.expiree}</Alerte>}
            <BoutonAction
              action={creerInvitation.bind(null, salon.id, coiffeurId)}
              libelle={invitation ? ta.nouveauLien : ta.inviter}
              variante="plein"
            />
          </>
        )}
      </Carte>

      <BoutonSupprimer
        action={supprimerCoiffeur.bind(null, salon.id, coiffeurId)}
        libelle={t.equipe.supprimer}
        confirmation={t.equipe.confirmerSuppression}
      />
    </div>
  );
}
