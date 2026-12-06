import type { Metadata } from "next";
import { Carte, LienRetour } from "@/components/ui";
import { exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import { enregistrerService } from "../actions";
import { FormulaireService } from "../formulaire";

export const metadata: Metadata = { title: t.services.nouveau };

export default async function PageNouveauService({ params }: { params: Promise<{ salonId: string }> }) {
  const { salonId } = await params;
  const { salon, supabase } = await exigerSalon(salonId);

  const [{ data: coiffeurs }, { data: services }] = await Promise.all([
    supabase.from("coiffeurs").select("id, nom").eq("salon_id", salon.id).order("nom"),
    supabase.from("services").select("categorie").eq("salon_id", salon.id).not("categorie", "is", null),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
      <LienRetour href={`/dashboard/${salon.id}/services`} />
      <Carte className="flex flex-col gap-6">
        <h1 className="text-2xl font-bold">{t.services.nouveau}</h1>
        <FormulaireService
          action={enregistrerService.bind(null, salon.id, null)}
          coiffeurs={coiffeurs ?? []}
          // Salon à un seul coiffeur : il réalise forcément ce service.
          coiffeursChoisis={coiffeurs?.length === 1 ? [coiffeurs[0].id as string] : []}
          categories={[...new Set((services ?? []).map((s) => s.categorie as string))]}
        />
      </Carte>
    </div>
  );
}
