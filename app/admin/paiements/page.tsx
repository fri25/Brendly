import type { Metadata } from "next";
import Link from "next/link";
import { BoutonAction } from "@/components/bouton-action";
import { HistoriquePaiements, type Paiement } from "@/components/historique-paiements";
import { Carte, EnTetePage, Vide } from "@/components/ui";
import { exigerSuperAdmin } from "@/lib/admin";
import { creerClientServeur } from "@/lib/supabase/server";
import { t } from "@/lib/textes";
import { refuserPaiementAction, validerPaiementAction } from "../actions";
import { FormulaireRefus } from "../formulaires";

export const metadata: Metadata = { title: t.admin.paiements };

type PaiementSalon = Paiement & { abonnements: { salons: { id: string; nom: string; fuseau_horaire: string } | null } | null };

export default async function PageAdminPaiements() {
  await exigerSuperAdmin();
  const supabase = await creerClientServeur();
  const { data } = await supabase
    .from("paiements_abonnement")
    .select("id, montant, devise, moyen, reference, statut, motif_refus, periode_debut, periode_fin, created_at, abonnements(salons(id, nom, fuseau_horaire))")
    .eq("statut", "en_attente")
    .order("created_at")
    .returns<PaiementSalon[]>();
  const paiements = data ?? [];

  return (
    <>
      <EnTetePage titre={t.admin.paiements} />
      {paiements.length === 0 ? (
        <Vide>{t.admin.aucunPaiementAttente}</Vide>
      ) : (
        <ul className="flex flex-col gap-3">
          {paiements.map((p) => {
            const salon = p.abonnements?.salons;
            return (
              <li key={p.id}>
                <Carte className="flex flex-col gap-1 p-4 sm:p-5">
                  {salon && (
                    <Link href={`/admin/salons/${salon.id}`} className="font-semibold hover:text-marque">
                      {salon.nom} →
                    </Link>
                  )}
                  <HistoriquePaiements
                    paiements={[p]}
                    fuseau={salon?.fuseau_horaire ?? "Africa/Porto-Novo"}
                    actions={(x) => (
                      <div className="mt-2 grid gap-3 sm:grid-cols-2">
                        <BoutonAction action={validerPaiementAction.bind(null, x.id)} libelle={t.admin.valider} variante="plein" />
                        <FormulaireRefus action={refuserPaiementAction.bind(null, x.id)} />
                      </div>
                    )}
                  />
                </Carte>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
