import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { BoutonSupprimer } from "@/components/bouton-supprimer";
import { Alerte, Badge, Carte } from "@/components/ui";
import { rdvParToken } from "@/lib/reservation";
import { creerClientAdmin } from "@/lib/supabase/admin";
import { t } from "@/lib/textes";
import { annulerRdv, deplacerRdv } from "./actions";
import { Deplacement } from "./deplacement";

// Lien personnel : jamais indexé par les moteurs de recherche.
export const metadata: Metadata = { title: t.rdvClient.titre, robots: { index: false, follow: false } };

type Props = { params: Promise<{ slug: string; token: string }> };

export default async function PageRdvClient({ params }: Props) {
  const { slug, token } = await params;
  await connection();
  const maintenant = new Date();
  const rdv = await rdvParToken(creerClientAdmin(), slug, token, maintenant);
  if (!rdv) notFound();

  const tr = t.rdvClient;
  const fuseau = rdv.salon.fuseau_horaire;
  const actif = rdv.statut === "confirme" || rdv.statut === "en_attente";
  const passe = new Date(rdv.debut) < maintenant;
  const annonce =
    rdv.statut === "annule" ? tr.annule
    : passe ? tr.passe
    : rdv.statut === "en_attente" ? tr.enAttente
    : rdv.statut === "confirme" ? tr.confirme
    : null;

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-6">
      <Link href={`/${rdv.salon.slug}`} className="self-start text-sm text-attenue hover:text-texte">
        ← {rdv.salon.nom}
      </Link>
      <h1 className="text-2xl font-bold">{tr.titre}</h1>

      {annonce && <Alerte type={rdv.statut === "annule" ? "erreur" : "succes"}>{annonce}</Alerte>}

      <Carte className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-lg font-semibold">{rdv.service}</p>
          <Badge ton="marque">{t.statuts[rdv.statut]}</Badge>
        </div>
        <p className="text-lg capitalize">
          {formatInTimeZone(rdv.debut, fuseau, "EEEE d MMMM yyyy", { locale: fr })}
        </p>
        <p className="text-2xl font-bold">
          {formatInTimeZone(rdv.debut, fuseau, "HH:mm")} – {formatInTimeZone(rdv.fin, fuseau, "HH:mm")}
        </p>
        <p className="text-attenue">
          {t.parcours.avec} {rdv.coiffeur} · {rdv.salon.nom}
        </p>
        {(rdv.salon.adresse || rdv.salon.ville) && (
          <p className="text-sm text-attenue">{[rdv.salon.adresse, rdv.salon.ville].filter(Boolean).join(", ")}</p>
        )}
        {rdv.salon.telephone && (
          <a href={`tel:${rdv.salon.telephone}`} className="self-start text-sm font-semibold text-marque hover:underline">
            {t.vitrine.appeler} : {rdv.salon.telephone}
          </a>
        )}
      </Carte>

      {actif && !passe && (
        <>
          <p className="text-sm text-attenue">{tr.conserverLien}</p>
          {rdv.modifiable ? (
            <>
              <p className="text-sm text-attenue">{tr.delai(rdv.delaiAnnulationH)}</p>
              {rdv.reservable && (
                <Deplacement
                  action={deplacerRdv.bind(null, slug, token)}
                  slug={slug}
                  token={token}
                  fuseau={fuseau}
                  aujourdhui={formatInTimeZone(maintenant, fuseau, "yyyy-MM-dd")}
                  joursMax={rdv.delaiMaxJ}
                />
              )}
              <BoutonSupprimer
                action={annulerRdv.bind(null, slug, token)}
                libelle={tr.annuler}
                confirmation={tr.confirmerAnnulation}
              />
            </>
          ) : (
            <Alerte type="erreur">{tr.tropTard}</Alerte>
          )}
        </>
      )}
    </main>
  );
}
