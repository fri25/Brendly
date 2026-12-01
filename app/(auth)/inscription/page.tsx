import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Carte } from "@/components/ui";
import { t } from "@/lib/textes";
import { FormulaireInscription } from "./formulaire";

export const metadata: Metadata = { title: t.auth.inscriptionTitre };

export default function PageInscription() {
  return (
    <Carte className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">{t.auth.inscriptionTitre}</h1>
      {/* Le formulaire lit ?suite=… (donnée de requête) : il doit être dans un Suspense. */}
      <Suspense fallback={<div className="h-80" />}>
        <FormulaireInscription />
      </Suspense>
      <p className="text-center text-sm text-attenue">
        {t.auth.dejaInscrit}{" "}
        <Link href="/connexion" className="font-semibold text-accent underline-offset-4 hover:underline">
          {t.auth.lienConnexion}
        </Link>
      </p>
    </Carte>
  );
}
