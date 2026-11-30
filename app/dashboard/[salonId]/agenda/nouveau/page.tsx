import type { Metadata } from "next";
import { formatInTimeZone } from "date-fns-tz";
import { Carte, LienRetour } from "@/components/ui";
import { exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import { creerRdvManuel } from "../actions";
import { FormulaireRdvManuel } from "../formulaires";

export const metadata: Metadata = { title: t.agenda.nouveau };

type Props = { params: Promise<{ salonId: string }>; searchParams: Promise<{ date?: string }> };

export default async function PageNouveauRdv({ params, searchParams }: Props) {
  const [{ salonId }, { date }] = await Promise.all([params, searchParams]);
  const { salon, supabase } = await exigerSalon(salonId);

  const [{ data: services }, { data: coiffeurs }] = await Promise.all([
    supabase.from("services").select("id, nom, duree_min").eq("salon_id", salon.id).eq("actif", true).order("nom"),
    supabase.from("coiffeurs").select("id, nom").eq("salon_id", salon.id).eq("actif", true).order("nom"),
  ]);
  const jour =
    typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? date
      : formatInTimeZone(new Date(), salon.fuseau_horaire, "yyyy-MM-dd");

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
      <LienRetour href={`/dashboard/${salon.id}/agenda?date=${jour}`} />
      <Carte className="flex flex-col gap-6">
        <h1 className="text-2xl font-bold">{t.agenda.nouveau}</h1>
        <FormulaireRdvManuel
          action={creerRdvManuel.bind(null, salon.id)}
          services={services ?? []}
          coiffeurs={coiffeurs ?? []}
          date={jour}
        />
      </Carte>
    </div>
  );
}
