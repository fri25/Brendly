import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BoutonSupprimer } from "@/components/bouton-supprimer";
import { Carte, LienRetour } from "@/components/ui";
import { estUuid, exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import { enregistrerModele, supprimerModele } from "../actions";
import { FormulaireModele, type ModeleEdite, type ServiceOption } from "../formulaire";

export const metadata: Metadata = { title: t.modeles.modifier };

export default async function PageModele({
  params,
}: {
  params: Promise<{ salonId: string; modeleId: string }>;
}) {
  const { salonId, modeleId } = await params;
  if (!estUuid(modeleId)) notFound();
  const { salon, supabase } = await exigerSalon(salonId);

  const [{ data: modele }, { data: services }] = await Promise.all([
    supabase
      .from("modeles")
      .select("titre, description, service_id, prix, duree_min, actif, photos")
      .eq("id", modeleId)
      .eq("salon_id", salon.id)
      .maybeSingle<ModeleEdite>(),
    supabase
      .from("services")
      .select("id, nom, prix, duree_min")
      .eq("salon_id", salon.id)
      .order("nom")
      .returns<ServiceOption[]>(),
  ]);
  if (!modele) notFound();

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
      <LienRetour href={`/dashboard/${salon.id}/modeles`} />
      <Carte className="flex flex-col gap-6">
        <h1 className="text-2xl font-bold">{t.modeles.modifier}</h1>
        <FormulaireModele
          action={enregistrerModele.bind(null, salon.id, modeleId)}
          salonId={salon.id}
          devise={salon.devise}
          modele={modele}
          services={services ?? []}
        />
      </Carte>
      <BoutonSupprimer
        action={supprimerModele.bind(null, salon.id, modeleId)}
        libelle={t.modeles.supprimer}
        confirmation={t.modeles.confirmerSuppression}
      />
    </div>
  );
}
