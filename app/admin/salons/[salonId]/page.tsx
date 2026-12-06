import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { BoutonAction } from "@/components/bouton-action";
import { BoutonSupprimer } from "@/components/bouton-supprimer";
import { HistoriquePaiements, type Paiement } from "@/components/historique-paiements";
import { Badge, Carte, LienRetour } from "@/components/ui";
import { dateSuspension, echeance, type EtatAbonnement } from "@/lib/abonnement";
import { lireParametres } from "@/lib/abonnement-serveur";
import { exigerSuperAdmin } from "@/lib/admin";
import { estUuid } from "@/lib/salon";
import { creerClientAdmin } from "@/lib/supabase/admin";
import { creerClientServeur } from "@/lib/supabase/server";
import { formaterTelephone } from "@/lib/telephone";
import { t } from "@/lib/textes";
import { FormulairePaiement } from "@/app/dashboard/[salonId]/abonnement/formulaire";
import {
  enregistrerPaiementAction,
  leverSuspensionAction,
  offrirJoursAction,
  refuserPaiementAction,
  suspendreAction,
  validerPaiementAction,
} from "../../actions";
import { FormulaireJours, FormulaireRefus } from "../../formulaires";

export const metadata: Metadata = { title: t.admin.titre };

type Salon = {
  id: string;
  nom: string;
  slug: string;
  ville: string | null;
  telephone: string | null;
  fuseau_horaire: string;
  proprietaire_id: string;
  created_at: string;
  profiles: { nom: string; telephone: string | null } | null;
  abonnements: (EtatAbonnement & { id: string; periode_debut: string | null }) | null;
};

export default async function PageAdminSalon({ params }: { params: Promise<{ salonId: string }> }) {
  await exigerSuperAdmin();
  const { salonId } = await params;
  if (!estUuid(salonId)) notFound();

  const supabase = await creerClientServeur();
  const { data: salon } = await supabase
    .from("salons")
    .select("id, nom, slug, ville, telephone, fuseau_horaire, proprietaire_id, created_at, profiles(nom, telephone), abonnements(id, statut, essai_fin, periode_debut, periode_fin)")
    .eq("id", salonId)
    .maybeSingle<Salon>();
  if (!salon) notFound();

  const abo = salon.abonnements;
  const [{ data: paiements }, parametres, { data: compte }] = await Promise.all([
    abo
      ? supabase
          .from("paiements_abonnement")
          .select("id, montant, devise, moyen, reference, statut, motif_refus, periode_debut, periode_fin, created_at")
          .eq("abonnement_id", abo.id)
          .order("created_at", { ascending: false })
          .returns<Paiement[]>()
      : Promise.resolve({ data: [] as Paiement[] }),
    lireParametres(supabase),
    // L'email du propriétaire n'est lisible que par l'API d'administration de Supabase Auth.
    creerClientAdmin().auth.admin.getUserById(salon.proprietaire_id),
  ]);

  const fuseau = salon.fuseau_horaire;
  const date = (d: Date | string | null) => (d ? formatInTimeZone(d, fuseau, "d MMM yyyy", { locale: fr }) : "—");
  const ta = t.admin;

  return (
    <>
      <LienRetour href="/admin" />
      <Carte className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">{salon.nom}</h1>
          {abo && <Badge ton={abo.statut === "en_retard" || abo.statut === "suspendu" ? "marque" : "neutre"}>{t.abonnement[abo.statut]}</Badge>}
        </div>
        <p className="text-sm text-attenue">
          {[salon.ville, formaterTelephone(salon.telephone), `créé le ${date(salon.created_at)}`].filter(Boolean).join(" · ")}
        </p>
        <p className="text-sm">
          {ta.proprietaire} : {salon.profiles?.nom}
          {compte?.user?.email && <> · <a className="text-accent hover:underline" href={`mailto:${compte.user.email}`}>{compte.user.email}</a></>}
          {salon.profiles?.telephone && ` · ${formaterTelephone(salon.profiles.telephone)}`}
        </p>
        {abo && (
          <p className="text-sm">
            {ta.echeance} : <strong>{date(echeance(abo))}</strong>
            {abo.statut === "en_retard" && ` · suspension le ${date(dateSuspension(abo, parametres.grace_jours))}`}
          </p>
        )}
        <Link href={`/${salon.slug}`} className="self-start text-sm font-semibold text-accent hover:underline">
          {ta.voirPagePublique} →
        </Link>
      </Carte>

      <Carte className="flex flex-col gap-2">
        <h2 className="text-lg font-bold">{t.abonnement.historique}</h2>
        <HistoriquePaiements
          paiements={paiements ?? []}
          fuseau={fuseau}
          actions={(p) => (
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <BoutonAction action={validerPaiementAction.bind(null, p.id)} libelle={ta.valider} variante="plein" />
              <FormulaireRefus action={refuserPaiementAction.bind(null, p.id)} />
            </div>
          )}
        />
      </Carte>

      <Carte className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-bold">{ta.enregistrerPaiement}</h2>
          <p className="text-sm text-attenue">{ta.enregistrerPaiementAide}</p>
        </div>
        <FormulairePaiement
          action={enregistrerPaiementAction.bind(null, salon.id)}
          montantParDefaut={parametres.prix_mensuel}
          referenceObligatoire={false}
          libelle={ta.enregistrerPaiement}
        />
      </Carte>

      <Carte className="flex flex-col gap-4">
        <h2 className="text-lg font-bold">{ta.offrirJours}</h2>
        <FormulaireJours action={offrirJoursAction.bind(null, salon.id)} />
      </Carte>

      {abo?.statut === "suspendu" ? (
        <Carte className="flex flex-col gap-3">
          <p className="text-sm text-attenue">{ta.leverSuspensionAide}</p>
          <BoutonAction action={leverSuspensionAction.bind(null, salon.id)} libelle={ta.leverSuspension} />
        </Carte>
      ) : (
        <BoutonSupprimer action={suspendreAction.bind(null, salon.id)} libelle={ta.suspendre} confirmation={ta.confirmerSuspension} />
      )}
    </>
  );
}
