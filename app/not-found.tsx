import type { Metadata } from "next";
import Link from "next/link";
import { t } from "@/lib/textes";

export const metadata: Metadata = { title: t.introuvable.titre, robots: { index: false, follow: false } };

/** Page 404 de toute l'application (salon inconnu ou suspendu, lien invalide, page réservée…). */
export default function Introuvable() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <p className="text-5xl font-bold text-accent">404</p>
      <h1 className="text-2xl font-bold">{t.introuvable.titre}</h1>
      <p className="text-attenue">{t.introuvable.description}</p>
      <Link
        href="/"
        className="mt-2 inline-flex h-12 items-center rounded-xl bg-marque px-5 font-semibold text-white hover:bg-marque-fonce"
      >
        {t.introuvable.accueil}
      </Link>
    </main>
  );
}
