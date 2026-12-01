import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EnTetePage } from "@/components/ui";
import { exigerAccesSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import { ListeIndisponibilites } from "../equipe/liste-indisponibilites";

export const metadata: Metadata = { title: t.nav.mesIndisponibilites };

/** « Mes indisponibilités » : page du coiffeur relié (cahier §3, F1.5). */
export default async function PageMesIndisponibilites({ params }: { params: Promise<{ salonId: string }> }) {
  const { salonId } = await params;
  const { salon, supabase, role, coiffeurId } = await exigerAccesSalon(salonId);
  // Le propriétaire gère les indisponibilités depuis la fiche de chaque coiffeur.
  if (role !== "coiffeur") redirect(`/dashboard/${salon.id}/equipe`);

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
      <EnTetePage titre={t.nav.mesIndisponibilites} />
      <ListeIndisponibilites
        supabase={supabase}
        salonId={salon.id}
        fuseau={salon.fuseau_horaire}
        coiffeurId={coiffeurId}
        description={t.indisponibilites.descriptionCoiffeur}
      />
    </div>
  );
}
