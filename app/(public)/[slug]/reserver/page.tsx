import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { formatInTimeZone } from "date-fns-tz";
import { CadreSalon } from "@/components/cadre-salon";
import { EnTeteSalon } from "@/components/entete-salon";
import { t } from "@/lib/textes";
import { chargerVitrine } from "@/lib/vitrine";
import { ParcoursReservation } from "./parcours";

export const metadata: Metadata = { title: t.parcours.titre };

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ service?: string; modele?: string }>;
};

export default async function PageReserver({ params, searchParams }: Props) {
  const [{ slug }, { service, modele }] = await Promise.all([params, searchParams]);
  const vitrine = await chargerVitrine(slug);
  if (!vitrine) notFound();

  // Date du jour dans le fuseau du salon, calculée à la requête.
  await connection();
  const aujourdhui = formatInTimeZone(new Date(), vitrine.salon.fuseau_horaire, "yyyy-MM-dd");

  return (
    <CadreSalon couleur={vitrine.salon.couleur}>
      <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-5 py-6 lg:max-w-5xl lg:py-10">
        <EnTeteSalon nom={vitrine.salon.nom} slug={slug} logo={vitrine.salon.logo_url} />
        <h1 className="font-display text-4xl leading-tight lg:text-5xl">{t.parcours.titre}</h1>
        <ParcoursReservation
          vitrine={vitrine}
          aujourdhui={aujourdhui}
          serviceInitial={typeof service === "string" ? service : null}
          modeleInitial={typeof modele === "string" ? modele : null}
        />
      </main>
    </CadreSalon>
  );
}
