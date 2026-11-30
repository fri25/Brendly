import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BoutonSupprimer } from "@/components/bouton-supprimer";
import { Carte, LienRetour } from "@/components/ui";
import { estUuid, exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import { enregistrerService, supprimerService } from "../actions";
import { FormulaireService, type ServiceEdite } from "../formulaire";

export const metadata: Metadata = { title: t.services.modifier };

export default async function PageService({
  params,
}: {
  params: Promise<{ salonId: string; serviceId: string }>;
}) {
  const { salonId, serviceId } = await params;
  if (!estUuid(serviceId)) notFound();
  const { salon, supabase } = await exigerSalon(salonId);

  const [{ data: service }, { data: coiffeurs }, { data: liaisons }, { data: services }] = await Promise.all([
    supabase
      .from("services")
      .select("nom, categorie, description, duree_min, prix, actif")
      .eq("id", serviceId)
      .eq("salon_id", salon.id)
      .maybeSingle<ServiceEdite>(),
    supabase.from("coiffeurs").select("id, nom").eq("salon_id", salon.id).order("nom"),
    supabase.from("coiffeurs_services").select("coiffeur_id").eq("salon_id", salon.id).eq("service_id", serviceId),
    supabase.from("services").select("categorie").eq("salon_id", salon.id).not("categorie", "is", null),
  ]);
  if (!service) notFound();

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
      <LienRetour href={`/dashboard/${salon.id}/services`} />
      <Carte className="flex flex-col gap-6">
        <h1 className="text-2xl font-bold">{t.services.modifier}</h1>
        <FormulaireService
          action={enregistrerService.bind(null, salon.id, serviceId)}
          service={service}
          coiffeurs={coiffeurs ?? []}
          coiffeursChoisis={(liaisons ?? []).map((l) => l.coiffeur_id as string)}
          categories={[...new Set((services ?? []).map((s) => s.categorie as string))]}
        />
      </Carte>
      <BoutonSupprimer
        action={supprimerService.bind(null, salon.id, serviceId)}
        libelle={t.services.supprimer}
        confirmation={t.services.confirmerSuppression}
      />
    </div>
  );
}
