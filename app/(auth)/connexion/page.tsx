import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Carte } from "@/components/ui";
import { t } from "@/lib/textes";
import { FormulaireConnexion } from "./formulaire";

export const metadata: Metadata = { title: t.auth.connexionTitre };

export default function PageConnexion() {
  return (
    <Carte className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">{t.auth.connexionTitre}</h1>
      {/* Le formulaire lit ?suite=… (donnée de requête) : il doit être dans un Suspense. */}
      <Suspense fallback={<div className="h-64" />}>
        <FormulaireConnexion />
      </Suspense>
      <Link href="/mot-de-passe" className="text-center text-sm font-semibold text-accent underline-offset-4 hover:underline">
        {t.motDePasse.lien}
      </Link>
      <p className="text-center text-sm text-attenue">
        {t.auth.pasEncoreInscrit}{" "}
        <Link href="/inscription" className="font-semibold text-accent underline-offset-4 hover:underline">
          {t.auth.lienInscription}
        </Link>
      </p>
    </Carte>
  );
}
