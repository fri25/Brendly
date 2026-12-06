import type { Metadata } from "next";
import { Carte, EnTetePage } from "@/components/ui";
import { lireParametres } from "@/lib/abonnement-serveur";
import { exigerSuperAdmin } from "@/lib/admin";
import { creerClientServeur } from "@/lib/supabase/server";
import { t } from "@/lib/textes";
import { enregistrerParametresAction } from "../actions";
import { FormulaireParametres } from "../formulaires";

export const metadata: Metadata = { title: t.admin.parametres };

export default async function PageAdminParametres() {
  await exigerSuperAdmin();
  const p = await lireParametres(await creerClientServeur());

  return (
    <>
      <EnTetePage titre={t.admin.parametres} />
      <Carte>
        <FormulaireParametres
          action={enregistrerParametresAction}
          valeurs={{ prix: p.prix_mensuel, essai: p.essai_jours, grace: p.grace_jours, instructions: p.instructions_paiement, comptes: p.comptes_paiement }}
        />
      </Carte>
    </>
  );
}
