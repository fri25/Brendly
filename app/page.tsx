import Link from "next/link";
import { t } from "@/lib/textes";

export default function Accueil() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-8 px-4 py-12">
      <p className="text-lg font-bold text-accent">{t.app.nom}</p>
      <h1 className="text-3xl font-bold leading-tight sm:text-4xl">{t.accueil.titre}</h1>
      <p className="text-lg text-attenue">{t.accueil.description}</p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Link
          href="/inscription"
          className="inline-flex h-12 flex-1 items-center justify-center rounded-xl bg-marque px-5 font-semibold text-white hover:bg-marque-fonce"
        >
          {t.accueil.ctaInscription}
        </Link>
        <Link
          href="/connexion"
          className="inline-flex h-12 flex-1 items-center justify-center rounded-xl border border-bordure bg-surface px-5 font-semibold hover:bg-fond"
        >
          {t.accueil.ctaConnexion}
        </Link>
      </div>
    </main>
  );
}
