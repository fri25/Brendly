import type { Metadata } from "next";
import { Carte, LienRetour } from "@/components/ui";
import { exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import { enregistrerModele } from "../actions";
import { FormulaireModele, type ServiceOption } from "../formulaire";

export const metadata: Metadata = { title: t.modeles.nouveau };

export default async function PageNouveauModele({ params }: { params: Promise<{ salonId: string }> }) {
  const { salonId } = await params;
  const { salon, supabase } = await exigerSalon(salonId);
  const { data: services } = await supabase
    .from("services")
    .select("id, nom, prix, duree_min")
    .eq("salon_id", salon.id)
    .order("nom")
    .returns<ServiceOption[]>();

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
      <LienRetour href={`/dashboard/${salon.id}/modeles`} />
      <Carte className="flex flex-col gap-6">
        <h1 className="text-2xl font-bold">{t.modeles.nouveau}</h1>
        <FormulaireModele
          action={enregistrerModele.bind(null, salon.id, null)}
          salonId={salon.id}
          devise={salon.devise}
          services={services ?? []}
        />
      </Carte>
    </div>
  );
}
