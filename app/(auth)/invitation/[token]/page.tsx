import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { z } from "zod";
import { BoutonAction } from "@/components/bouton-action";
import { Alerte, Carte, LienBouton, Squelette } from "@/components/ui";
import { apercuInvitation } from "@/lib/equipe";
import { creerClientServeur } from "@/lib/supabase/server";
import { t } from "@/lib/textes";
import { accepterInvitation } from "./actions";

// Lien personnel envoyé par le salon : jamais indexé.
export const metadata: Metadata = { title: t.invitation.titre, robots: { index: false, follow: false } };

type Props = { params: Promise<{ token: string }> };

export default function PageInvitation({ params }: Props) {
  return (
    // Le jeton et la session sont des données de requête : derrière un Suspense (Cache Components).
    <Suspense fallback={<Squelette className="h-64" />}>
      <Invitation params={params} />
    </Suspense>
  );
}

async function Invitation({ params }: Props) {
  const { token } = await params;
  await connection();
  const ti = t.invitation;

  const apercu = z.uuid().safeParse(token).success ? await apercuInvitation(token) : null;
  if (!apercu || apercu.etat === "expiree") {
    return (
      <Carte className="flex flex-col gap-4">
        <h1 className="text-2xl font-bold">{ti.titre}</h1>
        <Alerte type="erreur">{apercu ? ti.expiree : ti.invalide}</Alerte>
        <Link href="/" className="text-sm font-semibold text-accent hover:underline">
          {t.app.nom} →
        </Link>
      </Carte>
    );
  }

  const supabase = await creerClientServeur();
  const { data: session } = await supabase.auth.getUser();
  let nomConnecte: string | null = null;
  if (session.user) {
    const { data: profil } = await supabase.from("profiles").select("nom").eq("id", session.user.id).maybeSingle();
    nomConnecte = (profil?.nom as string | undefined) || session.user.email || "";
  }
  const suite = encodeURIComponent(`/invitation/${token}`);

  return (
    <Carte className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <p className="text-xs font-semibold tracking-[0.2em] text-accent uppercase">{ti.titre}</p>
        <h1 className="text-2xl font-bold">{ti.rejoindre(apercu.salon)}</h1>
        <p className="text-attenue">{ti.pourQui(apercu.coiffeur)}</p>
        <p className="text-sm text-attenue">{ti.ceQueVousVerrez}</p>
      </div>

      {nomConnecte !== null ? (
        <>
          <p className="text-sm">{ti.connecteEnTantQue(nomConnecte)}</p>
          <BoutonAction action={accepterInvitation.bind(null, token)} libelle={ti.accepter} variante="plein" />
        </>
      ) : (
        <div className="flex flex-col gap-3">
          <LienBouton href={`/inscription?suite=${suite}`}>{ti.creerCompte}</LienBouton>
          <Link
            href={`/connexion?suite=${suite}`}
            className="text-center text-sm font-semibold text-accent underline-offset-4 hover:underline"
          >
            {ti.seConnecter}
          </Link>
        </div>
      )}
    </Carte>
  );
}
