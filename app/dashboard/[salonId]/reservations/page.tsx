import type { Metadata } from "next";
import { Carte, EnTetePage } from "@/components/ui";
import { exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import { enregistrerReglagesReservation } from "./actions";
import { FormulaireReglages, type ReglagesReservation } from "./formulaire";

export const metadata: Metadata = { title: t.reglagesReservation.titre };

export default async function PageReglagesReservation({ params }: { params: Promise<{ salonId: string }> }) {
  const { salonId } = await params;
  const { salon, supabase } = await exigerSalon(salonId);
  const { data: reglages } = await supabase
    .from("salons")
    .select("confirmation_auto, delai_min_reservation_h, delai_max_reservation_j, delai_annulation_h")
    .eq("id", salon.id)
    .single<ReglagesReservation>();
  if (!reglages) return null;

  return (
    <>
      <EnTetePage titre={t.reglagesReservation.titre} />
      <Carte>
        <FormulaireReglages action={enregistrerReglagesReservation.bind(null, salon.id)} reglages={reglages} />
      </Carte>
    </>
  );
}
