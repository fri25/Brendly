import type { Metadata } from "next";
import Link from "next/link";
import { Carte } from "@/components/ui";
import { t } from "@/lib/textes";
import { FormulaireDemande } from "./formulaire";

export const metadata: Metadata = { title: t.motDePasse.titre };

export default function PageMotDePasseOublie() {
  return (
    <Carte className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">{t.motDePasse.titre}</h1>
      <p className="text-attenue">{t.motDePasse.explication}</p>
      <FormulaireDemande />
      <Link href="/connexion" className="text-center text-sm font-semibold text-accent underline-offset-4 hover:underline">
        {t.auth.lienConnexion}
      </Link>
    </Carte>
  );
}
