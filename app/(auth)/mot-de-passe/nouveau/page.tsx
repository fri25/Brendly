import type { Metadata } from "next";
import { Suspense } from "react";
import { Carte } from "@/components/ui";
import { t } from "@/lib/textes";
import { FormulaireNouveau } from "./formulaire";

// Le jeton est dans l'adresse : il ne doit pas sortir par l'en-tête Referer.
export const metadata: Metadata = { title: t.motDePasse.nouveau, referrer: "no-referrer", robots: { index: false } };

export default function PageNouveauMotDePasse() {
  return (
    <Carte className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">{t.motDePasse.nouveau}</h1>
      <Suspense fallback={<div className="h-64" />}>
        <FormulaireNouveau />
      </Suspense>
    </Carte>
  );
}
