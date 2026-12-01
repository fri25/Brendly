import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { CadreSalon } from "@/components/cadre-salon";
import { EnTeteSalon } from "@/components/entete-salon";
import { Alerte } from "@/components/ui";
import { contexteAvis } from "@/lib/avis";
import { creerClientAdmin } from "@/lib/supabase/admin";
import { t } from "@/lib/textes";
import { envoyerAvis } from "./actions";
import { FormulaireAvis } from "./formulaire";

// Lien personnel reçu par SMS : jamais indexé.
export const metadata: Metadata = { title: t.avis.deposerTitre, robots: { index: false, follow: false } };

export default async function PageAvis({ params }: { params: Promise<{ slug: string; token: string }> }) {
  const { slug, token } = await params;
  await connection();
  const ctx = await contexteAvis(creerClientAdmin(), slug, token);
  if (!ctx) notFound();

  return (
    <CadreSalon couleur={ctx.couleur}>
      <main className="mx-auto flex w-full max-w-md flex-col gap-6 px-5 py-6">
        <EnTeteSalon nom={ctx.salon} slug={ctx.slug} logo={ctx.logo_url} />
        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold tracking-[0.2em] text-accent uppercase">{t.avis.deposerTitre}</p>
          <h1 className="font-display text-3xl leading-tight">{t.avis.question(ctx.salon)}</h1>
          <p className="text-attenue first-letter:uppercase">
            {ctx.service} · {formatInTimeZone(ctx.debut, ctx.fuseau, "EEEE d MMMM", { locale: fr })}
          </p>
        </div>
        <div className="rounded-3xl border border-bordure bg-surface p-5">
          {ctx.etat === "possible" ? (
            <FormulaireAvis action={envoyerAvis.bind(null, slug, token)} />
          ) : (
            <Alerte type={ctx.etat === "deja_donne" ? "succes" : "erreur"}>
              {ctx.etat === "deja_donne" ? t.avis.dejaDonne : t.avis.nonTermine}
            </Alerte>
          )}
        </div>
        <Link href={`/${ctx.slug}`} className="self-start text-sm font-semibold text-accent hover:underline">
          {t.avis.voirSalon} →
        </Link>
      </main>
    </CadreSalon>
  );
}
