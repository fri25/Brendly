import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { Carte } from "@/components/ui";
import type { StatutAbonnement } from "@/lib/abonnement";
import { exigerUtilisateur } from "@/lib/auth";
import { creerClientServeur } from "@/lib/supabase/server";
import { t } from "@/lib/textes";

export const metadata: Metadata = { title: t.dashboard.titre };

export default function PageDashboard() {
  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">{t.dashboard.titre}</h1>
        <Link
          href="/dashboard/salons/nouveau"
          className="inline-flex h-11 items-center rounded-xl bg-marque px-4 text-sm font-semibold text-white hover:bg-marque-fonce"
        >
          + {t.dashboard.creerSalon}
        </Link>
      </div>
      {/* Lecture de session : obligatoirement derrière un Suspense (Cache Components). */}
      <Suspense fallback={<div className="h-32 animate-pulse rounded-2xl bg-bordure/50" />}>
        <ListeSalons />
      </Suspense>
    </>
  );
}

type SalonAvecAbonnement = {
  id: string;
  nom: string;
  slug: string;
  ville: string | null;
  fuseau_horaire: string;
  abonnements: { statut: StatutAbonnement; essai_fin: string | null } | null;
};

async function ListeSalons() {
  const utilisateur = await exigerUtilisateur();
  const supabase = await creerClientServeur();

  // Filtre explicite sur le propriétaire, en plus de la RLS
  // (sinon la lecture publique renverrait aussi les salons des autres).
  const { data } = await supabase
    .from("salons")
    .select("id, nom, slug, ville, fuseau_horaire, abonnements(statut, essai_fin)")
    .eq("proprietaire_id", utilisateur.id)
    .order("created_at", { ascending: true })
    .returns<SalonAvecAbonnement[]>();

  const salons = data ?? [];
  const lienAdmin =
    utilisateur.role === "super_admin" ? (
      <Link href="/admin" className="self-start text-sm font-semibold text-marque hover:underline">
        {t.admin.titre} →
      </Link>
    ) : null;

  if (salons.length === 0) {
    return (
      <>
      {lienAdmin}
      <Carte className="flex flex-col items-center gap-4 text-center">
        <p className="text-attenue">{t.dashboard.aucunSalon}</p>
        <Link
          href="/dashboard/salons/nouveau"
          className="inline-flex h-12 items-center rounded-xl bg-marque px-5 font-semibold text-white hover:bg-marque-fonce"
        >
          {t.dashboard.creerSalon}
        </Link>
      </Carte>
      </>
    );
  }

  return (
    <>
    {lienAdmin}
    <ul className="flex flex-col gap-3">
      {salons.map((s) => {
        const abo = s.abonnements;
        return (
          <li key={s.id}>
            <Link href={`/dashboard/${s.id}/services`} className="block rounded-2xl hover:ring-2 hover:ring-marque/40">
            <Carte className="flex flex-col gap-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="text-lg font-semibold">{s.nom}</h2>
                {abo && (
                  <span className="rounded-full bg-marque/10 px-3 py-1 text-xs font-semibold text-marque">
                    {t.abonnement[abo.statut]}
                  </span>
                )}
              </div>
              {s.ville && <p className="text-sm text-attenue">{s.ville}</p>}
              <p className="text-sm">
                <span className="text-attenue">{t.dashboard.adressePublique} : </span>
                <span className="font-mono break-all">/{s.slug}</span>
              </p>
              {abo?.statut === "essai" && abo.essai_fin && (
                <p className="text-sm text-attenue">
                  {t.dashboard.essaiJusquau}{" "}
                  {formatInTimeZone(abo.essai_fin, s.fuseau_horaire, "d MMMM yyyy", { locale: fr })}
                </p>
              )}
            </Carte>
            </Link>
          </li>
        );
      })}
    </ul>
    </>
  );
}
