import type { Metadata } from "next";
import Link from "next/link";
import { Carte } from "@/components/ui";
import { t } from "@/lib/textes";
import { FormulaireSalon } from "./formulaire";

export const metadata: Metadata = { title: t.salon.nouveauTitre };

export default function PageNouveauSalon() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4">
      <Link href="/dashboard" className="text-sm font-medium text-attenue hover:text-texte">
        ← {t.commun.retour}
      </Link>
      <Carte className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-bold">{t.salon.nouveauTitre}</h1>
          <p className="text-attenue">{t.salon.nouveauDescription}</p>
        </div>
        <FormulaireSalon />
      </Carte>
    </div>
  );
}
