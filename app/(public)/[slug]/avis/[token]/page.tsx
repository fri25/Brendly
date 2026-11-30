import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { Alerte, Carte } from "@/components/ui";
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
    <main className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-8">
      <h1 className="text-2xl font-bold">{t.avis.question(ctx.salon)}</h1>
      <p className="text-attenue">
        {ctx.service} · {formatInTimeZone(ctx.debut, ctx.fuseau, "EEEE d MMMM", { locale: fr })}
      </p>
      <Carte>
        {ctx.etat === "possible" ? (
          <FormulaireAvis action={envoyerAvis.bind(null, slug, token)} />
        ) : (
          <Alerte type={ctx.etat === "deja_donne" ? "succes" : "erreur"}>
            {ctx.etat === "deja_donne" ? t.avis.dejaDonne : t.avis.nonTermine}
          </Alerte>
        )}
      </Carte>
      <Link href={`/${ctx.slug}`} className="self-start text-sm font-semibold text-marque hover:underline">
        {t.avis.voirSalon}
      </Link>
    </main>
  );
}
