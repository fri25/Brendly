import type { Metadata } from "next";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { BoutonCopier } from "@/components/bouton-copier";
import { HistoriquePaiements, type Paiement } from "@/components/historique-paiements";
import { Alerte, Badge, Carte, EnTetePage } from "@/components/ui";
import { dateSuspension, echeance, joursRestants, type EtatAbonnement } from "@/lib/abonnement";
import { lireParametres } from "@/lib/abonnement-serveur";
import { comptesPaiementAffiches } from "@/lib/config-paiement";
import { formaterPrix } from "@/lib/format";
import { exigerSalon } from "@/lib/salon";
import { formaterTelephone } from "@/lib/telephone";
import { t } from "@/lib/textes";
import { declarerPaiement } from "./actions";
import { FormulairePaiement } from "./formulaire";

export const metadata: Metadata = { title: t.abonnement.titre };

export default async function PageAbonnement({ params }: { params: Promise<{ salonId: string }> }) {
  const { salonId } = await params;
  const { salon, supabase } = await exigerSalon(salonId);

  const [{ data: abonnement }, parametres] = await Promise.all([
    supabase.from("abonnements").select("id, statut, essai_fin, periode_fin").eq("salon_id", salon.id).single<EtatAbonnement & { id: string }>(),
    lireParametres(supabase),
  ]);
  const { data: paiements } = abonnement
    ? await supabase
        .from("paiements_abonnement")
        .select("id, montant, devise, moyen, reference, statut, motif_refus, periode_debut, periode_fin, created_at")
        .eq("abonnement_id", abonnement.id)
        .order("created_at", { ascending: false })
        .returns<Paiement[]>()
    : { data: [] as Paiement[] };

  const ta = t.abonnement;
  const maintenant = new Date();
  const date = (d: Date | null) => (d ? formatInTimeZone(d, salon.fuseau_horaire, "d MMMM yyyy", { locale: fr }) : "—");
  const prix = formaterPrix(parametres.prix_mensuel, parametres.devise);
  const comptes = comptesPaiementAffiches(parametres.comptes_paiement);

  let situation: React.ReactNode = null;
  if (abonnement) {
    const e = echeance(abonnement);
    situation =
      abonnement.statut === "essai" ? ta.essaiJusquau(date(e), joursRestants(abonnement, maintenant))
      : abonnement.statut === "actif" ? ta.actifJusquau(date(e))
      : abonnement.statut === "en_retard" ? ta.enRetard(date(dateSuspension(abonnement, parametres.grace_jours)))
      : ta.suspenduTexte;
  }

  return (
    <>
      <EnTetePage titre={ta.titre} />

      {abonnement && (
        <Carte className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">{ta.votreAbonnement}</h2>
            <Badge ton={abonnement.statut === "actif" || abonnement.statut === "essai" ? "neutre" : "marque"}>{ta[abonnement.statut]}</Badge>
          </div>
          {abonnement.statut === "suspendu" || abonnement.statut === "en_retard" ? (
            <Alerte type="erreur">{situation}</Alerte>
          ) : (
            <p>{situation}</p>
          )}
          <p className="text-sm text-attenue">{ta.formule(prix)}</p>
        </Carte>
      )}

      <Carte className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-bold">{ta.commentPayer}</h2>
          <p className="text-sm">{comptes.length ? ta.payerSur(prix) : ta.aucunCompte}</p>
          {comptes.length > 0 && <p className="text-sm text-attenue">{ta.consigneMotif}</p>}
        </div>
        {comptes.length > 0 && (
          <ul className="flex flex-col gap-2">
            {comptes.map((c) => (
              <li key={c.moyen} className="flex flex-col gap-3 rounded-xl border border-bordure bg-fond p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold uppercase tracking-wide text-attenue">{t.moyensPaiement[c.moyen]}</span>
                  <span className="font-mono text-lg font-bold tabular-nums">{formaterTelephone(c.numero)}</span>
                  <span className="text-sm text-attenue">
                    {ta.beneficiaire} : <span className="font-medium text-texte break-words">{c.beneficiaire}</span>
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <BoutonCopier texte={c.numero} libelle={ta.copierNumero} libelleCopie={ta.numeroCopie} />
                  {c.ussd && (
                    // « # » doit être encodé dans un lien tel: pour être composé.
                    <a
                      href={`tel:${c.ussd.replaceAll("#", "%23")}`}
                      className="inline-flex h-10 items-center justify-center rounded-xl bg-marque px-3 text-sm font-semibold text-white hover:bg-marque-fonce"
                    >
                      {ta.composerUssd(c.ussd)}
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {parametres.instructions_paiement && <p className="whitespace-pre-line text-sm">{parametres.instructions_paiement}</p>}
        <p className="text-sm text-attenue">{ta.declarerAide}</p>
        <FormulairePaiement
          action={declarerPaiement.bind(null, salon.id)}
          montantParDefaut={parametres.prix_mensuel}
          montantAttendu={{ valeur: parametres.prix_mensuel, libelle: prix }}
          libelle={ta.envoyerDeclaration}
        />
      </Carte>

      <Carte className="flex flex-col gap-2">
        <h2 className="text-lg font-bold">{ta.historique}</h2>
        <HistoriquePaiements paiements={paiements ?? []} fuseau={salon.fuseau_horaire} />
      </Carte>
    </>
  );
}
