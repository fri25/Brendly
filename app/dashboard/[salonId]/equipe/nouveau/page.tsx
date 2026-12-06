import type { Metadata } from "next";
import { Carte, LienRetour } from "@/components/ui";
import { exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import { enregistrerCoiffeur } from "../actions";
import { FormulaireCoiffeur } from "../formulaire";

export const metadata: Metadata = { title: t.equipe.nouveau };

export default async function PageNouveauCoiffeur({ params }: { params: Promise<{ salonId: string }> }) {
  const { salonId } = await params;
  const { salon, supabase } = await exigerSalon(salonId);
  const [{ data: services }, { count: plagesSalon }] = await Promise.all([
    supabase.from("services").select("id, nom").eq("salon_id", salon.id).order("nom"),
    supabase.from("horaires_salon").select("salon_id", { count: "exact", head: true }).eq("salon_id", salon.id),
  ]);
  const liste = services ?? [];

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
      <LienRetour href={`/dashboard/${salon.id}/equipe`} />
      <Carte className="flex flex-col gap-6">
        <h1 className="text-2xl font-bold">{t.equipe.nouveau}</h1>
        <FormulaireCoiffeur
          action={enregistrerCoiffeur.bind(null, salon.id, null)}
          salonId={salon.id}
          services={liste}
          // Un seul service : c'est forcément celui-là (évite un coiffeur non réservable par oubli).
          servicesChoisis={liste.length === 1 ? [liste[0].id] : []}
          proposerHorairesSalon={(plagesSalon ?? 0) > 0}
        />
      </Carte>
    </div>
  );
}
